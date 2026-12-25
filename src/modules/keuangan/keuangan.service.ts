import type { Laporan } from "@/modules/laporan/laporan.schema";
import type { NotaDinas } from "@/modules/nota-dinas/nota-dinas.schema";
import {
  getLampiranCostBreakdown,
  getLampiranCostLines,
} from "@/modules/nota-dinas/nota-dinas-calculation";
import type { Sppd } from "@/modules/sppd/sppd.schema";
import type { Spt } from "@/modules/spt/spt.schema";
import type { DIPA } from "@/modules/dipa/dipa.schema";
import type {
  Spj,
  JenisDokumen,
  RincianKeuangan,
  RincianDetailItem,
  RealisasiBiaya,
  RealisasiLineItem,
  DokumenKeuangan,
  PaymentCompletionInput,
} from "./keuangan.schema";
import {
  paymentCompletionInputSchema,
  realisasiBiayaSchema,
} from "./keuangan.schema";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import {
  createPenandatanganSnapshots,
  penandatanganService,
} from "@/modules/penandatangan/penandatangan.service";
import { apiClient, withApiFallback } from "@/services/api";

const KEY = "simpenas_keuangan";
const get = (): Spj[] =>
  typeof window === "undefined"
    ? []
    : (JSON.parse(localStorage.getItem(KEY) ?? "[]") as Spj[]);
const put = (items: Spj[]) => {
  if (typeof window !== "undefined")
    localStorage.setItem(KEY, JSON.stringify(items));
};
const id = (prefix: string) =>
  `${prefix}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Date.now()}`;
const nextSequence = (items: Spj[], type: JenisDokumen, year: number) =>
  items
    .flatMap((item) => item.dokumen)
    .filter(
      (document) => document.jenis === type && document.tahun === String(year),
    )
    .reduce((highest, document) => {
      const parsed = Number(document.nomor.trim().split("/")[0]);
      return Number.isInteger(parsed) && parsed > 0
        ? Math.max(highest, parsed)
        : highest;
    }, 0) + 1;
const prerequisite: Partial<Record<JenisDokumen, JenisDokumen>> = {
  "Daftar Nominatif": "SPBY",
  "Tanda Terima": "Daftar Nominatif",
  Kuitansi: "Tanda Terima",
};
const INDIVIDUAL_DOCUMENT_TYPES = new Set<JenisDokumen>([
  "SPBY",
  "Tanda Terima",
  "Kuitansi",
]);
const isIndividualDocument = (jenis: JenisDokumen) =>
  INDIVIDUAL_DOCUMENT_TYPES.has(jenis);
type ChainContext = {
  reports: Laporan[];
  sppds: Sppd[];
  spts: Spt[];
  notas: NotaDinas[];
  dipas: DIPA[];
};

type SpjSourceContext = Pick<ChainContext, "sppds" | "spts" | "notas">;

const deduplicateSpjs = (items: Spj[]): Spj[] => {
  const seen = new Set<string>();
  const result: Spj[] = [];
  for (const item of items) {
    if (!item) continue;
    const key = item.laporanId
      ? `lap:${item.laporanId}`
      : item.sppdId
      ? `sppd:${item.sppdId}`
      : `id:${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
};

const areAllPaymentsComplete = (documents: DokumenKeuangan[]) => {
  const expectedRecipients = new Set(
    documents
      .filter((document) => document.jenis === "Tanda Terima")
      .flatMap((document) => document.rincian.map((row) => row.pegawaiId)),
  );
  const paidRecipients = new Set(
    documents
      .filter(
        (document) =>
          document.jenis === "Kuitansi" &&
          document.status === "Selesai" &&
          Boolean(document.pembayaran),
      )
      .flatMap((document) => document.rincian.map((row) => row.pegawaiId)),
  );

  return (
    expectedRecipients.size > 0 &&
    [...expectedRecipients].every((pegawaiId) => paidRecipients.has(pegawaiId))
  );
};

const isReportChainAvailable = (
  report: Laporan,
  context?: SpjSourceContext,
) => {
  if (!context) return true;
  if (!context.spts?.length && !context.notas?.length) {
    return true;
  }
  const sppd = context.sppds.find(
    (item) => item.id === report.sppdId || (report.sptId && item.sptId === report.sptId),
  );
  const spt = context.spts.find(
    (item) => item.id === report.sptId || item.id === sppd?.sptId,
  );
  const nota = context.notas.find((item) => item.id === spt?.notaDinasId);
  return Boolean((sppd || spt) && (nota || !context.notas.length));
};

const normalizeSpjWorkflowStatus = (
  item: Spj,
  documents: DokumenKeuangan[],
): Spj["status"] => {
  const legacyStatus = String(item.status);
  if (areAllPaymentsComplete(documents)) {
    return "Pembayaran Selesai";
  }
  if (documents.length > 0) return "Proses Pembayaran";
  if (
    [
      "Validasi SPJ Selesai",
      "Validasi Selesai",
      "Proses Pembayaran",
      "Pembayaran Selesai",
    ].includes(legacyStatus)
  ) {
    return "Validasi Selesai";
  }
  if (legacyStatus === "Validasi SPJ") return "Validasi SPJ";
  return "SPJ Diterima";
};

const toNonNegativeNumber = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};

const normalizeLineItems = (
  items: RealisasiLineItem[] | undefined,
): RealisasiLineItem[] | undefined => {
  if (!Array.isArray(items)) return undefined;
  return items.map((item, idx) => ({
    id: item.id || `item-${idx + 1}`,
    label: String(item.label ?? "").trim(),
    volume: toNonNegativeNumber(item.volume),
    satuan: toNonNegativeNumber(item.satuan),
  }));
};

const sumLineItems = (items: RealisasiLineItem[]) =>
  items.reduce(
    (sum, item) =>
      sum + toNonNegativeNumber(item.volume) * toNonNegativeNumber(item.satuan),
    0,
  );

const normalizeRealisasiBiaya = (
  row: Partial<RealisasiBiaya> & Pick<RealisasiBiaya, "pegawaiId">,
): RealisasiBiaya => {
  const penginapanItems = normalizeLineItems(row.penginapanItems);
  const tiketPesawatItems = normalizeLineItems(row.tiketPesawatItems);

  const uangTransportHarianVolume =
    row.uangTransportHarianVolume !== undefined
      ? toNonNegativeNumber(row.uangTransportHarianVolume)
      : undefined;
  const uangTransportHarianSatuan =
    row.uangTransportHarianSatuan !== undefined
      ? toNonNegativeNumber(row.uangTransportHarianSatuan)
      : undefined;
  const transportBandaraAsalVolume =
    row.transportBandaraAsalVolume !== undefined
      ? toNonNegativeNumber(row.transportBandaraAsalVolume)
      : undefined;
  const transportBandaraAsalSatuan =
    row.transportBandaraAsalSatuan !== undefined
      ? toNonNegativeNumber(row.transportBandaraAsalSatuan)
      : undefined;
  const transportBandaraTujuanVolume =
    row.transportBandaraTujuanVolume !== undefined
      ? toNonNegativeNumber(row.transportBandaraTujuanVolume)
      : undefined;
  const transportBandaraTujuanSatuan =
    row.transportBandaraTujuanSatuan !== undefined
      ? toNonNegativeNumber(row.transportBandaraTujuanSatuan)
      : undefined;

  const penginapan =
    penginapanItems && penginapanItems.length > 0
      ? sumLineItems(penginapanItems)
      : toNonNegativeNumber(row.penginapan);
  const tiketPesawat =
    tiketPesawatItems && tiketPesawatItems.length > 0
      ? sumLineItems(tiketPesawatItems)
      : toNonNegativeNumber(row.tiketPesawat);
  const uangTransportHarian =
    uangTransportHarianVolume !== undefined &&
    uangTransportHarianSatuan !== undefined
      ? uangTransportHarianVolume * uangTransportHarianSatuan
      : toNonNegativeNumber(row.uangTransportHarian);
  const transportBandaraAsal =
    transportBandaraAsalVolume !== undefined &&
    transportBandaraAsalSatuan !== undefined
      ? transportBandaraAsalVolume * transportBandaraAsalSatuan
      : toNonNegativeNumber(row.transportBandaraAsal);
  const transportBandaraTujuan =
    transportBandaraTujuanVolume !== undefined &&
    transportBandaraTujuanSatuan !== undefined
      ? transportBandaraTujuanVolume * transportBandaraTujuanSatuan
      : toNonNegativeNumber(row.transportBandaraTujuan);

  return {
    pegawaiId: row.pegawaiId,
    notaDinasId: row.notaDinasId ?? "",
    lampiranIndex: row.lampiranIndex ?? -1,
    uangTransportHarian,
    penginapan,
    tiketPesawat,
    transportBandaraAsal,
    transportBandaraTujuan,
    penginapanItems,
    tiketPesawatItems,
    uangTransportHarianVolume,
    uangTransportHarianSatuan,
    transportBandaraAsalVolume,
    transportBandaraAsalSatuan,
    transportBandaraTujuanVolume,
    transportBandaraTujuanSatuan,
    diverifikasi: row.diverifikasi ?? false,
  };
};

const buildDetailRealisasi = (
  realisasi: RealisasiBiaya | undefined,
  proposedLines: ReturnType<typeof getLampiranCostLines>,
): RincianDetailItem[] => {
  if (!realisasi) return [];
  const items: RincianDetailItem[] = [];
  const findProposedQty = (key: string) =>
    proposedLines.find((line) => line.key === key)?.quantity ?? 1;

  // Uang Transport Harian
  if (realisasi.uangTransportHarian > 0) {
    const qty =
      realisasi.uangTransportHarianVolume ?? findProposedQty("uangTransport");
    const safeQty = qty > 0 ? qty : 1;
    const unitAmount =
      realisasi.uangTransportHarianSatuan !== undefined &&
      realisasi.uangTransportHarianSatuan > 0
        ? realisasi.uangTransportHarianSatuan
        : Math.round(realisasi.uangTransportHarian / safeQty);
    items.push({
      key: "uangTransportHarian",
      label: "Uang Transport Harian",
      quantity: safeQty,
      unitAmount,
      total: realisasi.uangTransportHarian,
    });
  }

  // Penginapan (mendukung multi-baris / 2 lokasi hotel berbeda)
  if (realisasi.penginapanItems && realisasi.penginapanItems.length > 0) {
    realisasi.penginapanItems.forEach((line, idx) => {
      const total = line.volume * line.satuan;
      if (total > 0) {
        items.push({
          key: `penginapan-${line.id || idx}`,
          label: line.label.trim() || "Penginapan",
          quantity: line.volume,
          unitAmount: line.satuan,
          total,
        });
      }
    });
  } else if (realisasi.penginapan > 0) {
    const qty = findProposedQty("penginapan");
    const safeQty = qty > 0 ? qty : 1;
    items.push({
      key: "penginapan",
      label: "Penginapan",
      quantity: safeQty,
      unitAmount: Math.round(realisasi.penginapan / safeQty),
      total: realisasi.penginapan,
    });
  }

  // Tiket Pesawat (mendukung Pergi & Pulang terpisah)
  if (realisasi.tiketPesawatItems && realisasi.tiketPesawatItems.length > 0) {
    realisasi.tiketPesawatItems.forEach((line, idx) => {
      const total = line.volume * line.satuan;
      if (total > 0) {
        items.push({
          key: `tiketPesawat-${line.id || idx}`,
          label: line.label.trim() || "Tiket Pesawat",
          quantity: line.volume,
          unitAmount: line.satuan,
          total,
        });
      }
    });
  } else if (realisasi.tiketPesawat > 0) {
    const qty = findProposedQty("tiketPesawat");
    const safeQty = qty > 0 ? qty : 1;
    items.push({
      key: "tiketPesawat",
      label: "Tiket Pesawat",
      quantity: safeQty,
      unitAmount: Math.round(realisasi.tiketPesawat / safeQty),
      total: realisasi.tiketPesawat,
    });
  }

  // Transport Bandara Asal (biasanya 2x PP)
  if (realisasi.transportBandaraAsal > 0) {
    const qty =
      realisasi.transportBandaraAsalVolume ??
      findProposedQty("transportBandaraAsal");
    const safeQty = qty > 0 ? qty : 1;
    const unitAmount =
      realisasi.transportBandaraAsalSatuan !== undefined &&
      realisasi.transportBandaraAsalSatuan > 0
        ? realisasi.transportBandaraAsalSatuan
        : Math.round(realisasi.transportBandaraAsal / safeQty);
    items.push({
      key: "transportBandaraAsal",
      label: "Transport Bandara Asal",
      quantity: safeQty,
      unitAmount,
      total: realisasi.transportBandaraAsal,
    });
  }

  // Transport Bandara Tujuan (biasanya 2x PP)
  if (realisasi.transportBandaraTujuan > 0) {
    const qty =
      realisasi.transportBandaraTujuanVolume ??
      findProposedQty("transportBandaraTujuan");
    const safeQty = qty > 0 ? qty : 1;
    const unitAmount =
      realisasi.transportBandaraTujuanSatuan !== undefined &&
      realisasi.transportBandaraTujuanSatuan > 0
        ? realisasi.transportBandaraTujuanSatuan
        : Math.round(realisasi.transportBandaraTujuan / safeQty);
    items.push({
      key: "transportBandaraTujuan",
      label: "Transport Bandara Tujuan",
      quantity: safeQty,
      unitAmount,
      total: realisasi.transportBandaraTujuan,
    });
  }

  return items;
};

const buildRealisasiBiaya = (
  spj: Spj,
  context?: SpjSourceContext,
): RealisasiBiaya[] => {
  const existing = (spj.realisasiBiaya ?? []).map(normalizeRealisasiBiaya);
  if (!context) return existing;

  const sppd = context.sppds.find((item) => item.id === spj.sppdId);
  const spt = context.spts.find((item) => item.id === sppd?.sptId);
  const nota = context.notas.find((item) => item.id === spt?.notaDinasId);
  if (!spt || !nota) return existing;

  const allowedPegawaiIds = new Set(
    spt.personil.map((person) => person.pegawaiId),
  );
  return nota.lampiran.flatMap((lampiran, lampiranIndex) => {
    if (!allowedPegawaiIds.has(lampiran.pegawaiId)) return [];
    const saved = existing.find((row) => row.pegawaiId === lampiran.pegawaiId);
    return [
      normalizeRealisasiBiaya({
        ...saved,
        pegawaiId: lampiran.pegawaiId,
        notaDinasId: nota.id ?? "",
        lampiranIndex,
      }),
    ];
  });
};

const toRincian = (
  nota: NotaDinas,
  realisasiBiaya: RealisasiBiaya[],
  allowedPegawaiIds?: Set<string>,
): RincianKeuangan[] =>
  nota.lampiran.flatMap((item, index) => {
    if (allowedPegawaiIds && !allowedPegawaiIds.has(item.pegawaiId)) return [];
    const breakdown = getLampiranCostBreakdown(item, nota.jenis);
    const proposedLines = getLampiranCostLines(item, nota.jenis);
    const realisasi = realisasiBiaya.find(
      (row) => row.pegawaiId === item.pegawaiId,
    );
    const detailRealisasi = buildDetailRealisasi(realisasi, proposedLines);
    const uangTransportHarian = realisasi?.uangTransportHarian ?? 0;
    const tiketPesawat = realisasi?.tiketPesawat ?? 0;
    const transportBandaraAsal = realisasi?.transportBandaraAsal ?? 0;
    const transportBandaraTujuan = realisasi?.transportBandaraTujuan ?? 0;
    const penginapan = realisasi?.penginapan ?? 0;
    const uangHarianPaketMeeting = breakdown.uangHarianPaketMeeting;
    const uangHarianFull = breakdown.uangHarianFull;
    const uangHarian = uangHarianPaketMeeting + uangHarianFull;
    const uangTransport =
      uangTransportHarian +
      tiketPesawat +
      transportBandaraAsal +
      transportBandaraTujuan;
    return [
      {
        pegawaiId: item.pegawaiId,
        notaDinasId: nota.id ?? "",
        lampiranIndex: index,
        uangTransport,
        uangHarian,
        penginapan,
        uangHarianPaketMeeting,
        uangHarianFull,
        uangTransportHarian,
        tiketPesawat,
        transportBandaraAsal,
        transportBandaraTujuan,
        detailRealisasi,
        jumlah: uangHarian + uangTransport + penginapan,
      },
    ];
  });

const resolveChain = (spj: Spj, context: ChainContext) => {
  const laporan = context.reports.find((item) => item.id === spj.laporanId);
  const sppd = context.sppds.find((item) => item.id === spj.sppdId);
  const spt = context.spts.find((item) => item.id === sppd?.sptId);
  const nota = context.notas.find((item) => item.id === spt?.notaDinasId);
  const dipa = context.dipas.find((item) => item.id === sppd?.dipaId);

  if (!laporan) throw new Error("Laporan referensi SPJ tidak ditemukan.");
  if (!sppd) throw new Error("SPPD referensi SPJ tidak ditemukan.");
  if (!spt) throw new Error("SPT referensi SPPD tidak ditemukan.");
  if (!nota) throw new Error("Nota Dinas referensi SPT tidak ditemukan.");

  return { laporan, sppd, spt, nota, dipa };
};

const migrateDocument = (spj: Spj, doc: DokumenKeuangan): DokumenKeuangan => ({
  ...doc,
  laporanId: doc.laporanId ?? spj.laporanId,
  sppdId: doc.sppdId ?? spj.sppdId,
  sptId: doc.sptId ?? "",
  notaDinasId: doc.notaDinasId ?? "",
  dipaId: doc.dipaId ?? "",
  parentDocumentId: doc.parentDocumentId ?? null,
  status: doc.pembayaran ? "Selesai" : (doc.status ?? "Dibuat"),
  pembayaran: doc.pembayaran ?? null,
  penandatanganSnapshots:
    doc.penandatanganSnapshots?.length > 0
      ? doc.penandatanganSnapshots
      : createPenandatanganSnapshots(
          penandatanganService.getAll(),
          doc.jenis,
          doc.tanggal,
        ),
  rincian: (doc.rincian || []).map((row, index) => ({
    ...row,
    notaDinasId: row.notaDinasId ?? "",
    lampiranIndex: row.lampiranIndex ?? index,
    uangHarianPaketMeeting: row.uangHarianPaketMeeting ?? row.uangHarian ?? 0,
    uangHarianFull: row.uangHarianFull ?? 0,
    uangTransportHarian: row.uangTransportHarian ?? row.uangTransport ?? 0,
    tiketPesawat: row.tiketPesawat ?? 0,
    transportBandaraAsal: row.transportBandaraAsal ?? 0,
    transportBandaraTujuan: row.transportBandaraTujuan ?? 0,
  })),
});

const migrateIndividualDocuments = (
  spj: Spj,
  document: DokumenKeuangan,
): DokumenKeuangan[] => {
  const migrated = migrateDocument(spj, document);

  if (!isIndividualDocument(migrated.jenis) || migrated.rincian.length <= 1) {
    return [migrated];
  }

  return migrated.rincian.map((row, index) => ({
    ...migrated,
    id: index === 0 ? migrated.id : `${migrated.id}-person-${index + 1}`,
    nomor:
      index === 0
        ? migrated.nomor
        : `${migrated.nomor}-${String(index + 1).padStart(2, "0")}`,
    rincian: [row],
    total: row.jumlah,
  }));
};

const linkIndividualDocumentParents = (
  documents: DokumenKeuangan[],
): DokumenKeuangan[] =>
  documents.map((document) => {
    if (!isIndividualDocument(document.jenis)) return document;

    const required = prerequisite[document.jenis];
    const pegawaiId = document.rincian[0]?.pegawaiId;
    if (!required || !pegawaiId) return document;

    const parent = documents.find(
      (candidate) =>
        candidate.jenis === required &&
        candidate.rincian.some((row) => row.pegawaiId === pegawaiId),
    );

    return parent ? { ...document, parentDocumentId: parent.id } : document;
  });

const reconcileDocumentAmounts = (
  document: DokumenKeuangan,
  realisasiBiaya: RealisasiBiaya[],
  context?: SpjSourceContext,
): DokumenKeuangan => {
  if (!context) return document;
  const nota = context.notas.find((item) => item.id === document.notaDinasId);
  if (!nota) return document;

  const currentPegawaiIds = new Set(
    document.rincian.map((row) => row.pegawaiId),
  );
  const spt = context.spts.find((item) => item.id === document.sptId);
  const allowedPegawaiIds =
    document.jenis === "Daftar Nominatif" && spt
      ? new Set(spt.personil.map((person) => person.pegawaiId))
      : currentPegawaiIds;
  const hasVerifiedRealisasi = [...allowedPegawaiIds].every((pegawaiId) =>
    realisasiBiaya.some(
      (row) => row.pegawaiId === pegawaiId && row.diverifikasi,
    ),
  );
  if (!hasVerifiedRealisasi) return document;
  const reconciledRincian = toRincian(nota, realisasiBiaya, allowedPegawaiIds);
  if (reconciledRincian.length === 0) return document;

  return {
    ...document,
    rincian: reconciledRincian,
    total: reconciledRincian.reduce((sum, row) => sum + row.jumlah, 0),
  };
};

const buildFinancialDocuments = (
  items: Spj[],
  target: Spj,
  spjId: string,
  jenis: JenisDokumen,
  context: ChainContext,
  existingDocuments: DokumenKeuangan[] = [],
): DokumenKeuangan[] => {
  const required = prerequisite[jenis];
  const parent = required
    ? target.dokumen.find((x) => x.jenis === required)
    : null;
  if (required && !parent)
    throw new Error(`${required} harus dibuat terlebih dahulu.`);

  const { sppd, spt, nota, dipa } = resolveChain(target, context);
  const sptPersonilIds = new Set(spt.personil.map((item) => item.pegawaiId));
  const realisasiBiaya = buildRealisasiBiaya(target, context);
  const unverifiedPerson = [...sptPersonilIds].find(
    (pegawaiId) =>
      !realisasiBiaya.some(
        (row) => row.pegawaiId === pegawaiId && row.diverifikasi,
      ),
  );
  if (unverifiedPerson) {
    throw new Error(
      "Realisasi biaya berdasarkan bukti SPJ belum diverifikasi untuk seluruh personel.",
    );
  }
  const scopedRincian = toRincian(nota, realisasiBiaya, sptPersonilIds);
  const rincian = scopedRincian.length
    ? scopedRincian
    : toRincian(nota, realisasiBiaya);
  const date = new Date();
  const baseSequence = nextSequence(items, jenis, date.getFullYear());
  const existingByPegawai = new Map(
    existingDocuments
      .map((doc) => [doc.rincian[0]?.pegawaiId, doc] as const)
      .filter(([pegawaiId]) => !!pegawaiId),
  );

  const createDocument = (
    rows: RincianKeuangan[],
    index = 0,
  ): DokumenKeuangan => {
    const seqNumber = baseSequence + index;
    const existing = existingByPegawai.get(rows[0]?.pegawaiId);
    const pegawaiId = rows[0]?.pegawaiId;
    const rowParent = required
      ? (target.dokumen.find(
          (document) =>
            document.jenis === required &&
            (!isIndividualDocument(jenis) ||
              document.rincian.some((row) => row.pegawaiId === pegawaiId)),
        ) ?? parent)
      : null;
    const rowSppd = isIndividualDocument(jenis)
      ? context.sppds.find(
          (item) =>
            item.sptId === spt.id &&
            item.personil.some((person) => person.pegawaiId === pegawaiId),
        )
      : null;
    return {
      id: existing?.id ?? id("doc"),
      spjId,
      laporanId: target.laporanId,
      sppdId: rowSppd?.id ?? sppd.id ?? target.sppdId,
      sptId: spt.id ?? "",
      notaDinasId: nota.id ?? "",
      parentDocumentId: rowParent?.id ?? null,
      jenis,
      nomor:
        existing?.nomor ??
        penomoranService.requestNumber(
          jenis,
          date.toISOString(),
          seqNumber - 1,
        ),
      tanggal: existing?.tanggal ?? date.toISOString().slice(0, 10),
      tahun: String(date.getFullYear()),
      dipaId: dipa?.id ?? sppd.dipaId ?? "",
      anggaran:
        dipa?.akunPerjalananDinas ?? "Anggaran DIPA KPU Kabupaten Gorontalo",
      mak: dipa?.kodeDipa ?? "-",
      rincian: rows,
      total: rows.reduce((sum, x) => sum + x.jumlah, 0),
      status: existing?.pembayaran
        ? ("Selesai" as const)
        : (existing?.status ?? ("Dibuat" as const)),
      pembayaran: existing?.pembayaran ?? null,
      penandatanganSnapshots:
        (existing?.penandatanganSnapshots?.length ?? 0) > 0
          ? existing!.penandatanganSnapshots
          : createPenandatanganSnapshots(
              penandatanganService.getAll(),
              jenis,
              existing?.tanggal ?? date.toISOString().slice(0, 10),
            ),
    };
  };

  return isIndividualDocument(jenis)
    ? rincian.map((row, index) => createDocument([row], index))
    : [createDocument(rincian)];
};

export const keuanganService = {
  getCompletedPaymentTotalsByDipa: (): {
    byId: Record<string, number>;
    byLegacyAccount: Record<string, number>;
  } =>
    get()
      .flatMap((item) => item.dokumen)
      .filter(
        (document) =>
          document.jenis === "Kuitansi" &&
          document.status === "Selesai" &&
          Boolean(document.pembayaran),
      )
      .reduce<{
        byId: Record<string, number>;
        byLegacyAccount: Record<string, number>;
      }>(
        (totals, document) => {
          if (document.dipaId) {
            totals.byId[document.dipaId] =
              (totals.byId[document.dipaId] ?? 0) + document.total;
            return totals;
          }

          const legacyKey = `${document.tahun}::${document.mak.trim()}`;
          totals.byLegacyAccount[legacyKey] =
            (totals.byLegacyAccount[legacyKey] ?? 0) + document.total;
          return totals;
        },
        { byId: {}, byLegacyAccount: {} },
      ),
  getDocumentNumbers: (jenis: JenisDokumen, year = new Date().getFullYear()) =>
    get()
      .flatMap((item) => item.dokumen)
      .filter(
        (document) =>
          document.jenis === jenis && document.tahun === String(year),
      )
      .map((document) => document.nomor),
  list: async (
    reports: Laporan[],
    context?: SpjSourceContext,
    params?: { page?: number; limit?: number; search?: string },
  ): Promise<Spj[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<
          Spj[] | { data?: Spj[]; items?: Spj[] }
        >("/api/v1/spj", params);
        const remoteList = Array.isArray(res) ? res : res.data || res.items || [];

        let docs: DokumenKeuangan[] = [];
        try {
          const docsRes = await apiClient.get<
            | DokumenKeuangan[]
            | { data?: DokumenKeuangan[]; items?: DokumenKeuangan[] }
          >("/api/v1/dokumen-keuangan");
          docs = Array.isArray(docsRes)
            ? docsRes
            : docsRes.data || docsRes.items || [];
        } catch {
          docs = [];
        }

        const localCurrent = deduplicateSpjs(get());
        const localById = new Map<string, Spj>();
        const localByLaporanId = new Map<string, Spj>();
        const localBySppdId = new Map<string, Spj>();
        localCurrent.forEach((item) => {
          if (!item) return;
          if (item.id) localById.set(item.id, item);
          if (item.laporanId) localByLaporanId.set(item.laporanId, item);
          if (item.sppdId) localBySppdId.set(item.sppdId, item);
        });

        // Simpan SPJ unik berdasarkan satu primary key (laporanId, sppdId, atau id)
        const mergedByUniqueKey = new Map<string, Spj>();

        const normalizeDocPayment = (doc: DokumenKeuangan): DokumenKeuangan =>
          doc.pembayaran && doc.status !== "Selesai"
            ? { ...doc, status: "Selesai" }
            : doc;

        const mergeDokumenList = (
          primaryDocs: DokumenKeuangan[],
          overlayDocs: DokumenKeuangan[],
        ): DokumenKeuangan[] => {
          const map = new Map<string, DokumenKeuangan>();
          primaryDocs.forEach((doc) => {
            if (!doc?.id) return;
            map.set(doc.id, normalizeDocPayment(doc));
          });
          overlayDocs.forEach((rawDoc) => {
            if (!rawDoc?.id) return;
            const doc = normalizeDocPayment(rawDoc);
            const prev = map.get(doc.id);
            if (!prev) {
              map.set(doc.id, doc);
              return;
            }
            const hasPrevPayment =
              prev.status === "Selesai" || Boolean(prev.pembayaran);
            const hasNextPayment =
              doc.status === "Selesai" || Boolean(doc.pembayaran);
            map.set(doc.id, {
              ...prev,
              ...doc,
              status:
                hasPrevPayment || hasNextPayment ? "Selesai" : doc.status,
              pembayaran: doc.pembayaran ?? prev.pembayaran ?? null,
              rincian:
                Array.isArray(doc.rincian) && doc.rincian.length > 0
                  ? doc.rincian
                  : prev.rincian,
            });
          });
          return Array.from(map.values());
        };

        remoteList.forEach((remote) => {
          if (!remote) return;
          const existing =
            localById.get(remote.id) ||
            (remote.laporanId ? localByLaporanId.get(remote.laporanId) : undefined) ||
            (remote.sppdId ? localBySppdId.get(remote.sppdId) : undefined);

          const matchingRemoteDocs = docs.filter(
            (d) => d.spjId === remote.id || (remote.sppdId && d.sppdId === remote.sppdId),
          );
          const baseDocs = mergeDokumenList(
            Array.isArray(existing?.dokumen) ? existing.dokumen : [],
            Array.isArray(remote.dokumen) ? remote.dokumen : [],
          );
          const combinedDocs = mergeDokumenList(baseDocs, matchingRemoteDocs);

          const key = remote.laporanId
            ? `lap:${remote.laporanId}`
            : remote.sppdId
            ? `sppd:${remote.sppdId}`
            : `id:${remote.id}`;

          mergedByUniqueKey.set(key, {
            ...existing,
            ...remote,
            status: normalizeSpjWorkflowStatus(remote, combinedDocs),
            dokumen: combinedDocs,
          });
        });

        // Tambahkan record lokal yang belum ada di remote
        localCurrent.forEach((local) => {
          if (!local) return;
          const key = local.laporanId
            ? `lap:${local.laporanId}`
            : local.sppdId
            ? `sppd:${local.sppdId}`
            : `id:${local.id}`;

          if (!mergedByUniqueKey.has(key)) {
            mergedByUniqueKey.set(key, local);
          }
        });

        const currentSpjList: Spj[] = deduplicateSpjs(Array.from(mergedByUniqueKey.values()));

        // Sinkronisasi otomatis: Temukan laporan yang sudah Terverifikasi
        const verified = reports.filter(
          (item) =>
            item.status === "Terverifikasi" &&
            item.id &&
            isReportChainAvailable(item, context),
        );

        const additions: Spj[] = [];
        for (const report of verified) {
          const hasSpj = currentSpjList.some(
            (spj) =>
              spj.laporanId === report.id ||
              (report.sppdId && spj.sppdId === report.sppdId),
          );
          if (!hasSpj) {
            const sppdId =
              report.sppdId ||
              context?.sppds.find((s) => s.sptId === report.sptId)?.id ||
              "";
            const newSpj: Spj = {
              id: id("spj"),
              laporanId: report.id!,
              sppdId,
              status: "SPJ Diterima",
              checklist: {
                laporan: true,
                sppd: true,
                dokumentasi: (report.dokumentasi?.length ?? 0) > 0,
                tandaTangan: !!report.tandaTangan,
              },
              realisasiBiaya: [],
              catatan: "",
              tanggalDiterima: new Date().toISOString().slice(0, 10),
              dokumen: [],
            };
            newSpj.realisasiBiaya = buildRealisasiBiaya(newSpj, context);
            additions.push(newSpj);

            // Simpan SPJ ke backend API
            try {
              await apiClient.post("/api/v1/spj", newSpj);
            } catch (err) {
              console.warn("Gagal menyimpan SPJ baru ke API:", err);
            }
          }
        }

        const finalList = deduplicateSpjs([...currentSpjList, ...additions]);
        put(finalList);
        return finalList;
      },
      async () => {
        const current = get();
        const verified = reports.filter(
          (item) =>
            item.status === "Terverifikasi" &&
            item.id &&
            isReportChainAvailable(item, context),
        );
        const verifiedReportIds = new Set(
          verified.map((report) => report.id).filter(Boolean),
        );
        const retained = current.filter((item) =>
          verifiedReportIds.has(item.laporanId),
        );
        const removed = current.filter(
          (item) => !verifiedReportIds.has(item.laporanId),
        );

        removed
          .flatMap((item) => item.dokumen)
          .forEach((document) =>
            penomoranService.releaseNumber(
              document.jenis,
              document.nomor,
              `Nomor ${document.jenis} dilepas karena rantai dokumen sumber SPJ sudah tidak tersedia.`,
            ),
          );

        const migrated = retained.map((item) => {
          const realisasiBiaya = buildRealisasiBiaya(item, context);
          const documents = item.dokumen.flatMap((document) =>
            migrateIndividualDocuments(item, document),
          );
          const linkedDocuments = linkIndividualDocumentParents(documents).map(
            (document) =>
              reconcileDocumentAmounts(document, realisasiBiaya, context),
          );

          return {
            ...item,
            realisasiBiaya,
            status: normalizeSpjWorkflowStatus(item, linkedDocuments),
            dokumen: linkedDocuments,
          };
        });
        const additions: Spj[] = verified
          .filter(
            (report) => !migrated.some((item) => item.laporanId === report.id),
          )
          .map((report) => {
            const spj: Spj = {
              id: id("spj"),
              laporanId: report.id!,
              sppdId: report.sppdId,
              status: "SPJ Diterima",
              checklist: {
                laporan: true,
                sppd: true,
                dokumentasi: report.dokumentasi.length > 0,
                tandaTangan: !!report.tandaTangan,
              },
              realisasiBiaya: [],
              catatan: "",
              tanggalDiterima: new Date().toISOString().slice(0, 10),
              dokumen: [],
            };
            return {
              ...spj,
              realisasiBiaya: buildRealisasiBiaya(spj, context),
            };
          });
        const deduplicatedFallback = deduplicateSpjs([...migrated, ...additions]);
        if (
          removed.length ||
          additions.length ||
          JSON.stringify(current) !== JSON.stringify(deduplicatedFallback)
        )
          put(deduplicatedFallback);
        return deduplicatedFallback;
      },
    );
  },
  validate: async (
    spjId: string,
    checklist: Spj["checklist"],
    realisasiBiaya: Spj["realisasiBiaya"],
    catatan: string,
    action: "mulai" | "revisi" | "selesai",
  ) => {
    return withApiFallback(
      async () => {
        const nextStatus = action === "selesai" ? "Validasi Selesai" : "Validasi SPJ";
        const res = await apiClient.put<Spj | { data?: Spj }>(
          `/api/v1/spj/${spjId}`,
          {
            checklist,
            realisasiBiaya,
            catatan,
            status: nextStatus,
          },
        );
        const unwrapped = (res as { data?: Spj }).data || (res as Spj);
        const items = get();
        const updated: Spj[] = items.map((item) =>
          item.id === spjId
            ? {
                ...item,
                ...unwrapped,
                checklist,
                realisasiBiaya,
                catatan,
                status: nextStatus as Spj["status"],
              }
            : item,
        );
        put(updated);
        return unwrapped;
      },
      async () => {
        const items = get();
        const target = items.find((x) => x.id === spjId);
        if (!target) throw new Error("SPJ tidak ditemukan.");
        if (
          target.status === "Proses Pembayaran" ||
          target.status === "Pembayaran Selesai"
        ) {
          throw new Error(
            "Validasi tidak dapat diubah setelah proses pembayaran dimulai.",
          );
        }
        if (action === "selesai" && !Object.values(checklist).every(Boolean))
          throw new Error("Seluruh persyaratan SPJ wajib lengkap.");
        const normalizedRealisasi = realisasiBiayaSchema
          .array()
          .parse(realisasiBiaya.map(normalizeRealisasiBiaya));
        if (
          action === "selesai" &&
          (normalizedRealisasi.length === 0 ||
            normalizedRealisasi.some((row) => !row.diverifikasi))
        ) {
          throw new Error(
            "Seluruh rincian realisasi biaya wajib diverifikasi sebelum validasi selesai.",
          );
        }
        if (action === "revisi" && catatan.trim().length < 5)
          throw new Error("Catatan revisi wajib diisi minimal 5 karakter.");
        const updated: Spj = {
          ...target,
          checklist,
          realisasiBiaya: normalizedRealisasi,
          catatan: action === "revisi" ? catatan.trim() : "",
          status: action === "selesai" ? "Validasi Selesai" : "Validasi SPJ",
        };
        put(items.map((x) => (x.id === spjId ? updated : x)));
        return updated;
      },
    );
  },
  generate: async (
    spjId: string,
    jenis: JenisDokumen,
    context: ChainContext,
  ): Promise<DokumenKeuangan> => {
    return withApiFallback(
      async () => {
        const items = get();
        const target = items.find((x) => x.id === spjId);
        if (!target) throw new Error("SPJ tidak ditemukan.");
        const existingDocuments = target.dokumen.filter(
          (x) => x.jenis === jenis,
        );
        const retainedDocuments = target.dokumen.filter(
          (x) => x.jenis !== jenis,
        );
        const documents = buildFinancialDocuments(
          items,
          target,
          spjId,
          jenis,
          context,
          existingDocuments,
        );
        const mergedDocuments = [...retainedDocuments, ...documents];
        const updated: Spj = {
          ...target,
          status: areAllPaymentsComplete(mergedDocuments)
            ? ("Pembayaran Selesai" as const)
            : ("Proses Pembayaran" as const),
          dokumen: mergedDocuments,
        };
        put(items.map((x) => (x.id === spjId ? updated : x)));
        for (const doc of documents) {
          try {
            await apiClient.post("/api/v1/dokumen-keuangan", doc);
          } catch (err) {
            console.warn("Gagal menyimpan dokumen keuangan ke API:", err);
          }
        }
        try {
          await apiClient.put(`/api/v1/spj/${spjId}`, {
            status: updated.status,
            dokumen: mergedDocuments,
          });
        } catch (err) {
          console.warn("Gagal menyinkronkan status & dokumen SPJ ke API:", err);
        }
        return documents[0];
      },
      async () => {
        const items = get();
        const target = items.find((x) => x.id === spjId);
        if (!target) throw new Error("SPJ tidak ditemukan.");
        const existingDocuments = target.dokumen.filter(
          (x) => x.jenis === jenis,
        );
        const retainedDocuments = target.dokumen.filter(
          (x) => x.jenis !== jenis,
        );
        const documents = buildFinancialDocuments(
          items,
          target,
          spjId,
          jenis,
          context,
          existingDocuments,
        );
        const updated = {
          ...target,
          status: "Proses Pembayaran" as const,
          dokumen: [...retainedDocuments, ...documents],
        };
        put(items.map((x) => (x.id === spjId ? updated : x)));
        return documents[0];
      },
    );
  },
  regenerate: async (
    spjId: string,
    jenis: JenisDokumen,
    context: ChainContext,
  ): Promise<DokumenKeuangan> => {
    return withApiFallback(
      async () => {
        const items = get();
        const target = items.find((x) => x.id === spjId);
        if (!target) throw new Error("SPJ tidak ditemukan.");
        const existingDocuments = target.dokumen.filter(
          (x) => x.jenis === jenis,
        );
        const retainedDocuments = target.dokumen.filter(
          (x) => x.jenis !== jenis,
        );
        const documents = buildFinancialDocuments(
          items,
          { ...target, dokumen: retainedDocuments },
          spjId,
          jenis,
          context,
          existingDocuments,
        );
        const mergedDocuments = [...retainedDocuments, ...documents];
        const updated: Spj = {
          ...target,
          status: areAllPaymentsComplete(mergedDocuments)
            ? ("Pembayaran Selesai" as const)
            : ("Proses Pembayaran" as const),
          dokumen: mergedDocuments,
        };
        put(items.map((x) => (x.id === spjId ? updated : x)));
        for (const doc of documents) {
          try {
            await apiClient.put(`/api/v1/dokumen-keuangan/${doc.id}`, doc);
          } catch {
            try {
              await apiClient.post("/api/v1/dokumen-keuangan", doc);
            } catch (err) {
              console.warn("Gagal memperbarui dokumen keuangan ke API:", err);
            }
          }
        }
        try {
          await apiClient.put(`/api/v1/spj/${spjId}`, {
            status: updated.status,
            dokumen: mergedDocuments,
          });
        } catch (err) {
          console.warn("Gagal menyinkronkan dokumen SPJ ke API:", err);
        }
        return documents[0];
      },
      async () => {
        const items = get();
        const target = items.find((x) => x.id === spjId);
        if (!target) throw new Error("SPJ tidak ditemukan.");
        const existingDocuments = target.dokumen.filter(
          (x) => x.jenis === jenis,
        );
        const retainedDocuments = target.dokumen.filter(
          (x) => x.jenis !== jenis,
        );
        const documents = buildFinancialDocuments(
          items,
          { ...target, dokumen: retainedDocuments },
          spjId,
          jenis,
          context,
          existingDocuments,
        );
        const updated = {
          ...target,
          status: "Proses Pembayaran" as const,
          dokumen: [...retainedDocuments, ...documents],
        };
        put(items.map((x) => (x.id === spjId ? updated : x)));
        return documents[0];
      },
    );
  },
  createFinancialDocument: (
    spjId: string,
    jenis: JenisDokumen,
    context: ChainContext,
  ): DokumenKeuangan[] => {
    const items = get();
    const target = items.find((x) => x.id === spjId);
    if (!target) throw new Error("SPJ tidak ditemukan.");
    const existingDocuments = target.dokumen.filter(
      (document) => document.jenis === jenis,
    );
    const retainedDocuments = target.dokumen.filter(
      (document) => document.jenis !== jenis,
    );
    const documents = buildFinancialDocuments(
      items,
      target,
      spjId,
      jenis,
      context,
      existingDocuments,
    );
    const updated = {
      ...target,
      status: "Proses Pembayaran" as const,
      dokumen: [...retainedDocuments, ...documents],
    };
    put(items.map((x) => (x.id === spjId ? updated : x)));
    return documents;
  },
  removeDocument: async (documentId: string): Promise<DokumenKeuangan> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.delete<
          DokumenKeuangan | { data?: DokumenKeuangan }
        >(`/api/v1/dokumen-keuangan/${documentId}`);
        const unwrapped =
          (res as { data?: DokumenKeuangan }).data || (res as DokumenKeuangan);
        return unwrapped;
      },
      async () => {
        const items = get();
        const target = items.find((spj) =>
          spj.dokumen.some((document) => document.id === documentId),
        );
        if (!target) throw new Error("Dokumen keuangan tidak ditemukan.");

        const document = target.dokumen.find((item) => item.id === documentId);
        if (!document) throw new Error("Dokumen keuangan tidak ditemukan.");

        const pegawaiId = document.rincian[0]?.pegawaiId;
        const dependent = target.dokumen.find((candidate) => {
          if (candidate.id === document.id) return false;
          if (candidate.parentDocumentId === document.id) return true;
          if (
            document.jenis === "SPBY" &&
            ["Daftar Nominatif", "Tanda Terima", "Kuitansi"].includes(
              candidate.jenis,
            )
          ) {
            return true;
          }
          if (
            document.jenis === "Daftar Nominatif" &&
            ["Tanda Terima", "Kuitansi"].includes(candidate.jenis)
          ) {
            return true;
          }
          return (
            document.jenis === "Tanda Terima" &&
            candidate.jenis === "Kuitansi" &&
            Boolean(pegawaiId) &&
            candidate.rincian.some((row) => row.pegawaiId === pegawaiId)
          );
        });

        if (dependent) {
          throw new Error(
            `${document.jenis} tidak dapat dihapus karena masih menjadi referensi ${dependent.jenis}. Hapus dokumen turunannya terlebih dahulu.`,
          );
        }

        const remainingDocuments = target.dokumen.filter(
          (item) => item.id !== documentId,
        );
        const updated: Spj = {
          ...target,
          status:
            remainingDocuments.length > 0
              ? "Proses Pembayaran"
              : "Validasi Selesai",
          dokumen: remainingDocuments,
        };
        put(items.map((item) => (item.id === target.id ? updated : item)));

        penomoranService.releaseNumber(
          document.jenis,
          document.nomor,
          `Nomor dilepas karena ${document.jenis} telah dihapus oleh Administrator.`,
        );

        return document;
      },
    );
  },
  completePayment: async (
    documentId: string,
    input: PaymentCompletionInput,
  ) => {
    const items = get();
    const target = items.find((spj) =>
      spj.dokumen.some((document) => document.id === documentId),
    );
    if (!target) throw new Error("Dokumen pembayaran tidak ditemukan.");

    const document = target.dokumen.find((item) => item.id === documentId);
    if (!document) throw new Error("Dokumen pembayaran tidak ditemukan.");
    if (document.jenis !== "Kuitansi")
      throw new Error(
        "Penyelesaian pembayaran hanya dapat dilakukan dari Kuitansi.",
      );
    if (document.status === "Selesai")
      throw new Error("Pembayaran Kuitansi ini sudah diselesaikan.");

    const payment = paymentCompletionInputSchema.parse(input);
    const updatedDocument: DokumenKeuangan = {
      ...document,
      status: "Selesai",
      pembayaran: {
        ...payment,
        dikonfirmasiPada: new Date().toISOString(),
      },
    };
    const updatedDocuments = target.dokumen.map((item) =>
      item.id === documentId ? updatedDocument : item,
    );
    const isPaymentComplete = areAllPaymentsComplete(updatedDocuments);
    const updated: Spj = {
      ...target,
      status: isPaymentComplete ? "Pembayaran Selesai" : "Proses Pembayaran",
      dokumen: updatedDocuments,
    };

    // Perbarui cache lokal segera agar refetch query langsung menampilkan status terbaru
    put(items.map((item) => (item.id === target.id ? updated : item)));

    return withApiFallback(
      async () => {
        try {
          await apiClient.put<DokumenKeuangan | { data?: DokumenKeuangan }>(
            `/api/v1/dokumen-keuangan/${documentId}`,
            updatedDocument,
          );
        } catch (updateErr) {
          // Dokumen individual ke-2 dst. pada data lama mungkin belum pernah di-POST ke sheet dokumen_keuangan
          console.warn(
            "PUT dokumen-keuangan gagal, mencoba POST ulang dokumen lengkap:",
            updateErr,
          );
          await apiClient.post("/api/v1/dokumen-keuangan", updatedDocument);
        }
        try {
          await apiClient.put(`/api/v1/spj/${target.id}`, {
            status: updated.status,
            dokumen: updatedDocuments,
          });
        } catch (spjErr) {
          console.warn(
            "Gagal menyinkronkan status Pembayaran Selesai ke SPJ induk:",
            spjErr,
          );
        }
        return updatedDocument;
      },
      async () => updatedDocument,
    );
  },
  apiBulkCreateSpj: async (data: Partial<Spj>[]): Promise<Spj[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<Spj[] | { data?: Spj[] }>(
          "/api/v1/spj",
          data,
        );
        return Array.isArray(res) ? res : res.data || [];
      },
      async () => {
        const items = get();
        put([...items, ...(data as Spj[])]);
        return data as Spj[];
      },
    );
  },
  apiBulkCreateDokumenKeuangan: async (
    data: Partial<DokumenKeuangan>[],
  ): Promise<DokumenKeuangan[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<
          DokumenKeuangan[] | { data?: DokumenKeuangan[] }
        >("/api/v1/dokumen-keuangan", data);
        return Array.isArray(res) ? res : res.data || [];
      },
      async () => data as DokumenKeuangan[],
    );
  },
};
