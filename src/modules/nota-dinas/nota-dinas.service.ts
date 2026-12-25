import type {
  LampiranItem,
  NotaDinas,
  NotaDinasRevision,
} from "./nota-dinas.schema";
import { calculateLampiranTotal } from "./nota-dinas-calculation";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import type { Spt } from "@/modules/spt/spt.schema";
import type { Sppd } from "@/modules/sppd/sppd.schema";
import {
  createPenandatanganSnapshot,
  penandatanganService,
} from "@/modules/penandatangan/penandatangan.service";
import { apiClient, withApiFallback } from "@/services/api";
import { cleanDateString } from "@/lib/formatters";

const STORAGE_KEY = "simpenas_nota_dinas";

type LegacyLampiranItem = Omit<
  LampiranItem,
  | "volumeUangHarian"
  | "uangHarianFull"
  | "volumeUangHarianPaketMeeting"
  | "volumeUangHarianFull"
  | "volumeUangTransport"
  | "volumePenginapan"
  | "volumeTiketPesawat"
  | "volumeTransportBandaraAsal"
  | "volumeTransportBandaraTujuan"
> &
  Partial<
    Pick<
      LampiranItem,
      | "volumeUangHarian"
      | "uangHarianFull"
      | "volumeUangHarianPaketMeeting"
      | "volumeUangHarianFull"
      | "volumeUangTransport"
      | "volumePenginapan"
      | "volumeTiketPesawat"
      | "volumeTransportBandaraAsal"
      | "volumeTransportBandaraTujuan"
    >
  >;

type LegacyNotaDinas = Omit<
  NotaDinas,
  | "tanggalBerangkat"
  | "tanggalKembali"
  | "lokasiTujuan"
  | "createdByPegawaiId"
  | "catatanRevisi"
  | "dipaId"
  | "penandatanganSnapshot"
  | "travelConflicts"
  | "versiRevisi"
  | "alasanRevisiTerakhir"
  | "riwayatRevisi"
  | "lampiran"
> &
  Partial<
    Pick<
      NotaDinas,
      | "tanggalBerangkat"
      | "tanggalKembali"
      | "lokasiTujuan"
      | "createdByPegawaiId"
      | "catatanRevisi"
      | "dipaId"
      | "penandatanganSnapshot"
      | "travelConflicts"
      | "versiRevisi"
      | "alasanRevisiTerakhir"
      | "riwayatRevisi"
    >
  > & {
    lampiran: LegacyLampiranItem[];
  };

export interface NotaDinasTravelConflict {
  pegawaiId: string;
  notaDinasId?: string;
  nomorNotaDinas: string;
  tanggalBerangkat: string;
  tanggalKembali: string;
  lokasiTujuan: string;
  status?: NotaDinas["status"];
  severity?: "blocking" | "warning";
}

export interface FindNotaDinasTravelConflictsInput {
  pegawaiId: string;
  tanggalBerangkat: string;
  tanggalKembali: string;
  excludeNotaDinasId?: string;
  includePending?: boolean;
  notas: NotaDinas[];
  spts: Spt[];
  sppds: Sppd[];
}

interface TravelPeriod {
  tanggalBerangkat: string;
  tanggalKembali: string;
  lokasiTujuan: string;
}

const APPROVED_NOTA_STATUSES = new Set<NotaDinas["status"]>([
  "Disetujui",
  "Selesai",
]);
const PENDING_NOTA_STATUSES = new Set<NotaDinas["status"]>([
  "Menunggu Approval",
]);

const findUnpersistedNumberReservation = (items: NotaDinas[]) => {
  const storedNumbers = new Set(
    items.map((item) => item.nomor.trim()).filter(Boolean),
  );
  return penomoranService
    .history()
    .find(
      (entry) =>
        entry.documentType === "Nota Dinas" &&
        entry.status === "Terpakai" &&
        !storedNumbers.has(entry.number),
    );
};

const getHighestStoredSequence = (items: NotaDinas[]) =>
  items.reduce((highest, item) => {
    const match = item.nomor.trim().match(/^(\d+)/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

const toNonNegativeNumber = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, number) : 0;
};

const normalizeLampiranItem = (
  rawItem: LegacyLampiranItem,
  jenis: NotaDinas["jenis"],
): LampiranItem => {
  const item =
    (typeof rawItem === "object" && rawItem !== null ? rawItem : {}) as LegacyLampiranItem;
  const volume = Math.max(1, Math.trunc(toNonNegativeNumber(item.volume)) || 1);
  const normalized: LampiranItem = {
    ...item,
    uangHarian: toNonNegativeNumber(item.uangHarian),
    volumeUangHarian:
      item.volumeUangHarian === undefined
        ? volume
        : Math.trunc(toNonNegativeNumber(item.volumeUangHarian)),
    volumeUangHarianPaketMeeting:
      item.volumeUangHarianPaketMeeting === undefined
        ? volume
        : Math.trunc(toNonNegativeNumber(item.volumeUangHarianPaketMeeting)),
    uangHarianFull: toNonNegativeNumber(item.uangHarianFull),
    volumeUangHarianFull: Math.trunc(
      toNonNegativeNumber(item.volumeUangHarianFull),
    ),
    uangTransport: toNonNegativeNumber(item.uangTransport),
    volumeUangTransport:
      item.volumeUangTransport === undefined
        ? volume
        : Math.trunc(toNonNegativeNumber(item.volumeUangTransport)),
    penginapan: toNonNegativeNumber(item.penginapan),
    volumePenginapan:
      item.volumePenginapan === undefined
        ? jenis === "Luar Daerah"
          ? Math.max(0, volume - 1)
          : jenis === "Luar Kota"
            ? volume
            : 0
        : Math.trunc(toNonNegativeNumber(item.volumePenginapan)),
    tiketPesawat: toNonNegativeNumber(item.tiketPesawat),
    volumeTiketPesawat:
      item.volumeTiketPesawat === undefined
        ? jenis === "Luar Daerah"
          ? 2
          : 0
        : Math.trunc(toNonNegativeNumber(item.volumeTiketPesawat)),
    transportBandaraAsal: toNonNegativeNumber(item.transportBandaraAsal),
    volumeTransportBandaraAsal:
      item.volumeTransportBandaraAsal === undefined
        ? jenis === "Luar Daerah"
          ? 2
          : 0
        : Math.trunc(toNonNegativeNumber(item.volumeTransportBandaraAsal)),
    transportBandaraTujuan: toNonNegativeNumber(item.transportBandaraTujuan),
    volumeTransportBandaraTujuan:
      item.volumeTransportBandaraTujuan === undefined
        ? jenis === "Luar Daerah"
          ? 2
          : 0
        : Math.trunc(toNonNegativeNumber(item.volumeTransportBandaraTujuan)),
    volume,
    total: 0,
  };

  return {
    ...normalized,
    total: calculateLampiranTotal(normalized, jenis),
  };
};

const normalizeNotaDinas = (raw: unknown): NotaDinas => {
  const item = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;

  // Parse lampiran safely
  let rawLampiran = item.lampiran ?? item.personil_json ?? item.personilJson ?? item.lampiran_json ?? item.lampiranJson;
  if (typeof rawLampiran === "string") {
    try {
      rawLampiran = JSON.parse(rawLampiran);
    } catch {
      rawLampiran = [];
    }
  }
  const lampiranArray: LegacyLampiranItem[] = Array.isArray(rawLampiran)
    ? rawLampiran.filter((r): r is LegacyLampiranItem => Boolean(r && typeof r === "object"))
    : [];

  const jenis = (item.jenis as NotaDinas["jenis"]) || "Luar Kota";
  const penandatanganId = String(item.penandatanganId || item.penandatangan_id || "");
  const signer = penandatanganService
    .getAll()
    .find((candidate) => candidate.id === penandatanganId);

  const lampiran = lampiranArray.map((row) =>
    normalizeLampiranItem(row, jenis),
  );

  const perihal = String(item.perihal || item.hal || "").trim();
  const isi = String(item.isi || item.uraian || "").trim();
  const nomor = String(item.nomor || "").trim();
  const dari = String(item.dari || "").trim();
  const kepada = String(item.kepada || "").trim();
  const tembusan = String(item.tembusan || "").trim();
  const tanggal = cleanDateString(item.tanggal || item.created_at || "");
  const tanggalBerangkat = cleanDateString(item.tanggalBerangkat || item.tanggal_berangkat || "");
  const tanggalKembali = cleanDateString(item.tanggalKembali || item.tanggal_kembali || "");
  const lokasiTujuan = String(item.lokasiTujuan || item.lokasi_tujuan || "").trim();
  const sifat = (item.sifat as NotaDinas["sifat"]) || "Biasa";
  const status = (item.status as NotaDinas["status"]) || "Draft";
  const dipaId = String(item.dipaId || item.dipa_id || item.akun_anggaran || "").trim();
  const createdByPegawaiId = String(item.createdByPegawaiId || item.created_by_pegawai_id || item.created_by || "").trim();
  let catatanRevisi = String(item.catatanRevisi || item.catatan_revisi || "").trim();
  if (!catatanRevisi && typeof window !== "undefined") {
    try {
      const rawHist = localStorage.getItem("simpenas_approval_history");
      if (rawHist) {
        const histList = JSON.parse(rawHist);
        if (Array.isArray(histList)) {
          const cleanNomor = nomor.trim();
          const docId = String(item.id || "").trim();
          const found = histList.find(
            (h: Record<string, unknown>) =>
              ((docId && h.documentId === docId) ||
                (cleanNomor && cleanNomor !== "-" && h.nomorDokumen === cleanNomor)) &&
              (!status || !h.status || h.status === status) &&
              Boolean(h.catatan && String(h.catatan).trim()),
          );
          if (found && found.catatan) {
            catatanRevisi = String(found.catatan).trim();
          }
        }
      }
    } catch {
      // ignore
    }
  }

  let travelConflicts = item.travelConflicts || item.travel_conflicts;
  if (typeof travelConflicts === "string") {
    try {
      travelConflicts = JSON.parse(travelConflicts);
    } catch {
      travelConflicts = [];
    }
  }
  if (!Array.isArray(travelConflicts)) travelConflicts = [];
  const safeTravelConflicts = (travelConflicts as unknown[]).filter(
    (c): c is NotaDinasTravelConflict => Boolean(c && typeof c === "object"),
  );

  let rawSnapshot = item.penandatanganSnapshot ?? item.penandatangan_snapshot;
  if (typeof rawSnapshot === "string") {
    try {
      rawSnapshot = JSON.parse(rawSnapshot);
    } catch {
      rawSnapshot = null;
    }
  }
  const snapshot =
    (typeof rawSnapshot === "object" && rawSnapshot !== null ? rawSnapshot : null) as NotaDinas["penandatanganSnapshot"];

  let rawRiwayat = item.riwayatRevisi ?? item.riwayat_revisi;
  if (typeof rawRiwayat === "string") {
    try {
      rawRiwayat = JSON.parse(rawRiwayat);
    } catch {
      rawRiwayat = [];
    }
  }
  const riwayatRevisi: NotaDinasRevision[] = Array.isArray(rawRiwayat)
    ? rawRiwayat.filter(
        (entry): entry is NotaDinasRevision =>
          Boolean(entry && typeof entry === "object"),
      )
    : [];
  const versiRevisiRaw = Number(item.versiRevisi ?? item.versi_revisi ?? 0);
  const versiRevisi = Number.isFinite(versiRevisiRaw) && versiRevisiRaw >= 0
    ? Math.trunc(versiRevisiRaw)
    : riwayatRevisi.length;
  const alasanRevisiTerakhir = String(
    item.alasanRevisiTerakhir ?? item.alasan_revisi_terakhir ?? "",
  ).trim();

  const calculatedTotal = lampiran.reduce((sum, row) => sum + row.total, 0);
  const totalBiaya = calculatedTotal > 0 ? calculatedTotal : Number(item.totalBiaya || item.total_biaya || 0);

  return {
    id: String(item.id || ""),
    nomor,
    tanggal,
    tanggalBerangkat,
    tanggalKembali,
    lokasiTujuan,
    kepada,
    dari,
    tembusan,
    sifat,
    perihal,
    isi,
    jenis,
    status,
    dipaId,
    penandatanganId,
    createdByPegawaiId,
    catatanRevisi,
    travelConflicts: safeTravelConflicts,
    versiRevisi,
    alasanRevisiTerakhir,
    riwayatRevisi,
    lampiran,
    totalBiaya,
    penandatanganSnapshot:
      snapshot?.penandatanganId === penandatanganId
        ? snapshot
        : signer
          ? createPenandatanganSnapshot(
              signer,
              "Nota Dinas",
              tanggal,
              true,
            )
          : null,
  };
};

const isValidDate = (value: string) => {
  const cleaned = cleanDateString(value);
  if (!cleaned) return false;
  return !Number.isNaN(new Date(`${cleaned}T00:00:00`).getTime());
};

const rangesOverlap = (
  startA: string,
  endA: string,
  startB: string,
  endB: string,
) => {
  const a1 = cleanDateString(startA);
  const a2 = cleanDateString(endA);
  const b1 = cleanDateString(startB);
  const b2 = cleanDateString(endB);
  if (!a1 || !a2 || !b1 || !b2) return false;
  return a1 <= b2 && a2 >= b1;
};

const getTravelPeriods = (
  nota: NotaDinas,
  pegawaiId: string,
  spts: Spt[],
  sppds: Sppd[],
): TravelPeriod[] => {
  if (
    isValidDate(nota.tanggalBerangkat) &&
    isValidDate(nota.tanggalKembali) &&
    nota.lokasiTujuan.trim()
  ) {
    return [
      {
        tanggalBerangkat: nota.tanggalBerangkat,
        tanggalKembali: nota.tanggalKembali,
        lokasiTujuan: nota.lokasiTujuan,
      },
    ];
  }

  const relatedSpts = spts.filter((spt) => spt.notaDinasId === nota.id);
  const relatedSptIds = new Set(
    relatedSpts.map((spt) => spt.id).filter((id): id is string => Boolean(id)),
  );
  const relatedSppds = sppds.filter(
    (sppd) =>
      relatedSptIds.has(sppd.sptId) &&
      sppd.personil.some((personil) => personil.pegawaiId === pegawaiId) &&
      isValidDate(sppd.tanggalBerangkat) &&
      isValidDate(sppd.tanggalKembali),
  );

  if (relatedSppds.length > 0) {
    return relatedSppds.map((sppd) => ({
      tanggalBerangkat: sppd.tanggalBerangkat,
      tanggalKembali: sppd.tanggalKembali,
      lokasiTujuan: sppd.tempatTujuan || "Lokasi belum tersedia",
    }));
  }

  return relatedSpts
    .filter(
      (spt) =>
        spt.personil.some((personil) => personil.pegawaiId === pegawaiId) &&
        isValidDate(spt.tanggalMulai) &&
        isValidDate(spt.tanggalSelesai),
    )
    .map((spt) => ({
      tanggalBerangkat: spt.tanggalMulai,
      tanggalKembali: spt.tanggalSelesai,
      lokasiTujuan: nota.lokasiTujuan || "Lokasi belum tersedia",
    }));
};

const defaultNotaDinas: NotaDinas[] = [
  {
    id: "nd1",
    createdByPegawaiId: "pg2",
    catatanRevisi: "",
    kepada: "Ketua KPU Kabupaten Gorontalo",
    dari: "Kasubag Keuangan, Umum & Logistik",
    tembusan: "Sekretaris KPU Kabupaten Gorontalo",
    nomor: "001/ND-KPU/VII/2026",
    tanggal: "2026-07-10",
    tanggalBerangkat: "2026-07-12",
    tanggalKembali: "2026-07-14",
    lokasiTujuan: "KPU Provinsi Gorontalo",
    sifat: "Penting",
    perihal: "Permohonan Perjalanan Dinas Rapat Koordinasi Evaluasi Pemilu",
    isi: "Sehubungan dengan pelaksanaan Rapat Koordinasi Evaluasi Pemilu Serentak 2026, bersama ini diajukan permohonan pelaksanaan perjalanan dinas bagi staf pelaksana sub bagian keuangan.",
    dipaId: "d1",
    penandatanganId: "pe1",
    penandatanganSnapshot: null,
    jenis: "Luar Kota",
    status: "Disetujui",
    totalBiaya: 1420000,
    travelConflicts: [],
    versiRevisi: 0,
    alasanRevisiTerakhir: "",
    riwayatRevisi: [],
    lampiran: [
      {
        pegawaiId: "pg1",
        uraian: "Mengikuti rakor evaluasi di KPU Provinsi Gorontalo",
        uangHarian: 370000,
        volumeUangHarian: 2,
        volumeUangHarianPaketMeeting: 2,
        uangHarianFull: 0,
        volumeUangHarianFull: 0,
        uangTransport: 250000,
        volumeUangTransport: 2,
        penginapan: 450000,
        volumePenginapan: 2,
        tiketPesawat: 0,
        volumeTiketPesawat: 0,
        transportBandaraAsal: 0,
        volumeTransportBandaraAsal: 0,
        transportBandaraTujuan: 0,
        volumeTransportBandaraTujuan: 0,
        volume: 2,
        total: 1420000,
      },
    ],
  },
];

const withoutSignerSnapshot = (item: NotaDinas) => {
  const rest = { ...item };
  delete rest.penandatanganSnapshot;
  return rest;
};

export const isUnmodifiedNotaDinasDemoSeed = (item: NotaDinas) =>
  defaultNotaDinas.some(
    (seed) =>
      JSON.stringify(withoutSignerSnapshot(item)) ===
      JSON.stringify(withoutSignerSnapshot(seed)),
  );

export const notaDinasService = {
  getAll: (): NotaDinas[] => {
    if (typeof window === "undefined") return [];
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(STORAGE_KEY, "[]");
      return [];
    }
    return (JSON.parse(stored) as LegacyNotaDinas[]).map(normalizeNotaDinas);
  },
  saveAll: (data: NotaDinas[]) => {
    const normalized = data.map((item) => normalizeNotaDinas(item));
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    }
    return normalized;
  },

  generateNomor: (dateStr: string): string => {
    const items = notaDinasService.getAll();
    const storedNumbers = items.map((item) => item.nomor);
    if (items.length === 0) {
      penomoranService.reconcileUsedNumbers(
        "Nota Dinas",
        storedNumbers,
        "Riwayat Terpakai dibatalkan karena tidak memiliki Nota Dinas sumber.",
      );
    }
    const unpersistedReservation = findUnpersistedNumberReservation(items);
    if (unpersistedReservation) {
      throw new Error(
        `Nomor Nota Dinas berikutnya belum dapat diambil. Nomor ${unpersistedReservation.number} masih direservasi pada form yang belum disimpan atau dibatalkan.`,
      );
    }
    return penomoranService.requestNumber(
      "Nota Dinas",
      dateStr,
      getHighestStoredSequence(items),
    );
  },
  releaseNomor: (number: string) =>
    penomoranService.releaseNumber(
      "Nota Dinas",
      number,
      "Nomor dilepas karena form Nota Dinas baru dibatalkan sebelum disimpan.",
    ),
  findTravelConflicts: ({
    pegawaiId,
    tanggalBerangkat,
    tanggalKembali,
    excludeNotaDinasId,
    includePending = false,
    notas,
    spts,
    sppds,
  }: FindNotaDinasTravelConflictsInput): NotaDinasTravelConflict[] => {
    if (
      !pegawaiId ||
      !isValidDate(tanggalBerangkat) ||
      !isValidDate(tanggalKembali) ||
      new Date(tanggalKembali) < new Date(tanggalBerangkat)
    ) {
      return [];
    }

    const conflicts = notas.flatMap((nota) => {
      const isApproved = APPROVED_NOTA_STATUSES.has(nota.status);
      const isPending = includePending && PENDING_NOTA_STATUSES.has(nota.status);
      if (
        nota.id === excludeNotaDinasId ||
        (!isApproved && !isPending) ||
        !nota.lampiran.some((item) => item.pegawaiId === pegawaiId)
      ) {
        return [];
      }

      return getTravelPeriods(nota, pegawaiId, spts, sppds)
        .filter((period) =>
          rangesOverlap(
            tanggalBerangkat,
            tanggalKembali,
            period.tanggalBerangkat,
            period.tanggalKembali,
          ),
        )
        .map((period) => ({
          pegawaiId,
          notaDinasId: nota.id,
          nomorNotaDinas: nota.nomor || "Tanpa Nomor",
          status: nota.status,
          severity: isApproved ? ("blocking" as const) : ("warning" as const),
          ...period,
        }));
    });

    return Array.from(
      new Map(
        conflicts.map((conflict) => [
          [
            conflict.pegawaiId,
            conflict.notaDinasId,
            conflict.tanggalBerangkat,
            conflict.tanggalKembali,
            conflict.lokasiTujuan,
          ].join("|"),
          conflict,
        ]),
      ).values(),
    );
  },

  // REST API Integration (/api/v1/nota-dinas)
  apiGetAll: async (params?: { page?: number; limit?: number; search?: string; sortBy?: string; sortOrder?: string }): Promise<NotaDinas[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NotaDinas[] | { data?: NotaDinas[]; items?: NotaDinas[] }>("/api/v1/nota-dinas", params);
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        const normalized = list.map(normalizeNotaDinas);
        if (normalized.length > 0) {
          notaDinasService.saveAll(normalized);
        }
        return normalized;
      },
      () => notaDinasService.getAll()
    );
  },

  apiGetById: async (id: string): Promise<NotaDinas | null> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<NotaDinas | { data?: NotaDinas }>(`/api/v1/nota-dinas/${id}`);
        const unwrapped = (res as { data?: NotaDinas }).data || (res as NotaDinas);
        return unwrapped ? normalizeNotaDinas(unwrapped) : null;
      },
      () => notaDinasService.getAll().find((n) => n.id === id) || null
    );
  },

  apiCreate: async (data: Partial<NotaDinas>): Promise<NotaDinas> => {
    return withApiFallback(
      async () => {
        const payload = { id: data.id || `nd-${Date.now()}`, ...data };
        const res = await apiClient.post<NotaDinas | { data?: NotaDinas }>("/api/v1/nota-dinas", payload);
        const unwrapped = (res as { data?: NotaDinas }).data || (res as NotaDinas);
        const normalized = normalizeNotaDinas(unwrapped);
        const items = notaDinasService.getAll();
        notaDinasService.saveAll([...items.filter((i) => i.id !== normalized.id), normalized]);
        return normalized;
      },
      async () => {
        const items = notaDinasService.getAll();
        const newItem = normalizeNotaDinas({ ...data, id: data.id || `nd-${Date.now()}` } as NotaDinas);
        notaDinasService.saveAll([...items, newItem]);
        return newItem;
      }
    );
  },

  apiUpdate: async (id: string, data: Partial<NotaDinas>): Promise<NotaDinas> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.put<NotaDinas | { data?: NotaDinas }>(`/api/v1/nota-dinas/${id}`, data);
        const unwrapped = (res as { data?: NotaDinas }).data || (res as NotaDinas);
        const normalized = normalizeNotaDinas(unwrapped);
        const items = notaDinasService.getAll();
        const existing = items.find((i) => i.id === id);
        const merged = existing ? normalizeNotaDinas({ ...existing, ...normalized, ...data }) : normalized;
        const updated = items.map((item) => (item.id === id ? merged : item));
        notaDinasService.saveAll(updated);
        return merged;
      },
      async () => {
        const items = notaDinasService.getAll();
        const updated = items.map((item) => (item.id === id ? normalizeNotaDinas({ ...item, ...data }) : item));
        notaDinasService.saveAll(updated);
        return updated.find((i) => i.id === id)!;
      }
    );
  },

  apiDelete: async (id: string): Promise<boolean> => {
    return withApiFallback(
      async () => {
        await apiClient.delete(`/api/v1/nota-dinas/${id}`);
        return true;
      },
      async () => {
        const items = notaDinasService.getAll();
        notaDinasService.saveAll(items.filter((item) => item.id !== id));
        return true;
      }
    );
  },

  apiBulkCreate: async (data: Partial<NotaDinas>[]): Promise<NotaDinas[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<NotaDinas[] | { data?: NotaDinas[] }>("/api/v1/nota-dinas", data);
        const list = Array.isArray(res) ? res : res.data || [];
        return list.map(normalizeNotaDinas);
      },
      async () => {
        const items = notaDinasService.getAll();
        const normalized = data.map((d) => normalizeNotaDinas(d as NotaDinas));
        const map = new Map(items.map((i) => [i.id || i.nomor, i]));
        normalized.forEach((item) => {
          if (item) map.set(item.id || item.nomor, item);
        });
        const merged = Array.from(map.values());
        notaDinasService.saveAll(merged);
        return merged;
      }
    );
  },
};

