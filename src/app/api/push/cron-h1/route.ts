import { NextRequest, NextResponse } from "next/server";
import {
  fetchAllPushSubscriptions,
  gasRequest,
  isWebPushConfigured,
  sendPushToSubscriptions,
} from "@/lib/web-push-server";

interface GasSptRow {
  id?: string;
  nomor?: string;
  status?: string;
  tanggalMulai?: string;
  tanggal_mulai?: string;
  notaDinasId?: string;
  nota_dinas_id?: string;
  personil?: Array<{ pegawaiId?: string; pegawai_id?: string }>;
  personil_json?: string | Array<{ pegawaiId?: string; pegawai_id?: string }>;
  untuk?: Array<{ text?: string }>;
  untuk_json?: string | Array<{ text?: string }>;
}

interface GasNotaRow {
  id?: string;
  perihal?: string;
  lokasiTujuan?: string;
  lokasi_tujuan?: string;
}

const getTomorrowWitaIso = (): string => {
  const now = new Date();
  // Konversi ke UTC+8 (WITA) lalu tambah 1 hari
  const witaMs = now.getTime() + 8 * 60 * 60 * 1000 + 24 * 60 * 60 * 1000;
  return new Date(witaMs).toISOString().slice(0, 10);
};

const toDateOnly = (raw?: string): string => {
  const match = String(raw || "").trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!match) return "";
  return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
};

const parseArray = <T,>(raw: unknown): T[] => {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
};

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.PUSH_CRON_SECRET?.trim();
    const provided = req.headers.get("x-cron-secret")?.trim();
    if (!secret || provided !== secret) {
      return NextResponse.json(
        { success: false, message: "Tidak diizinkan." },
        { status: 401 },
      );
    }

    if (!isWebPushConfigured()) {
      return NextResponse.json(
        { success: false, message: "Layanan push belum dikonfigurasi." },
        { status: 500 },
      );
    }

    const tomorrowIso = getTomorrowWitaIso();
    const [rawSpts, rawNotas, allSubs] = await Promise.all([
      gasRequest<GasSptRow[]>("/api/v1/spt", "GET"),
      gasRequest<GasNotaRow[]>("/api/v1/nota-dinas", "GET"),
      fetchAllPushSubscriptions(),
    ]);

    const spts = Array.isArray(rawSpts) ? rawSpts : [];
    const notas = Array.isArray(rawNotas) ? rawNotas : [];
    const notaById = new Map(notas.map((n) => [String(n.id || ""), n]));

    const dueSpts = spts.filter((spt) => {
      const status = String(spt.status || "");
      if (status !== "Disetujui" && status !== "Selesai") return false;
      const start = toDateOnly(spt.tanggalMulai || spt.tanggal_mulai);
      return start === tomorrowIso;
    });

    let totalSent = 0;
    let totalFailed = 0;
    let totalRemoved = 0;

    for (const spt of dueSpts) {
      const personil = parseArray<{ pegawaiId?: string; pegawai_id?: string }>(
        spt.personil ?? spt.personil_json,
      );
      const pegawaiIds = Array.from(
        new Set(
          personil
            .map((p) => String(p.pegawaiId || p.pegawai_id || "").trim())
            .filter(Boolean),
        ),
      );
      if (pegawaiIds.length === 0) continue;

      const targets = allSubs.filter((sub) =>
        pegawaiIds.includes(sub.pegawaiId),
      );
      if (targets.length === 0) continue;

      const nota = notaById.get(
        String(spt.notaDinasId || spt.nota_dinas_id || ""),
      );
      const untukList = parseArray<{ text?: string }>(spt.untuk ?? spt.untuk_json);
      const kegiatan =
        nota?.perihal || untukList[0]?.text || "Perjalanan Dinas";
      const lokasi = nota?.lokasiTujuan || nota?.lokasi_tujuan || "";
      const nomor = spt.nomor || "-";

      const res = await sendPushToSubscriptions(targets, {
        title: "Pengingat Perjalanan Dinas Besok",
        body: `SPT ${nomor}: ${kegiatan}${lokasi ? ` ke ${lokasi}` : ""} (${tomorrowIso}).`,
        url: "/spt",
        tag: `h1-${spt.id || nomor}`,
      });
      totalSent += res.sent;
      totalFailed += res.failed;
      totalRemoved += res.removed;
    }

    return NextResponse.json({
      success: true,
      tanggalBesok: tomorrowIso,
      sptDitemukan: dueSpts.length,
      sent: totalSent,
      failed: totalFailed,
      removed: totalRemoved,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Gagal menjalankan pengingat H-1.",
      },
      { status: 500 },
    );
  }
}
