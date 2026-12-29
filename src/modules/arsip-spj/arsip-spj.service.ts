import {
  arsipSpjSchema,
  MAX_ARSIP_SPJ_SIZE_MB,
  type ArsipSpj,
  type ArsipSpjRecord,
} from "./arsip-spj.schema";
import type { UploadArsipSpjInput } from "./arsip-spj.types";
import { apiClient, withApiFallback } from "@/services/api";

const DATABASE_NAME = "simpenas-arsip-spj";
const DATABASE_VERSION = 1;
const STORE_NAME = "arsip";

const sanitizeFilePart = (value: string, maxLen = 60, fallback = "-") => {
  const cleaned = String(value || "")
    .replace(/[\\/:*?"<>|\r\n\t]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-")
    .replace(/^[-\s_.]+|[-\s_.]+$/g, "")
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
};

const extractDateIso = (dateStr?: string): string => {
  const raw = String(dateStr || "").trim();
  const match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) {
    return `${match[1]}-${match[2].padStart(2, "0")}-${match[3].padStart(2, "0")}`;
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export const getArsipSpjFolderName = (tanggalSpt?: string): string => {
  const iso = extractDateIso(tanggalSpt);
  return iso.slice(0, 7); // Format Tahun-Bulan (YYYY-MM)
};

export const buildArsipSpjFileName = (input: {
  nomorSpt?: string;
  tanggalSpt?: string;
  namaKegiatan?: string;
  lokasiPerjalanan?: string;
}): string => {
  const nomor = sanitizeFilePart(input.nomorSpt || "TanpaNomorSPT", 45, "TanpaNomorSPT");
  const tanggal = extractDateIso(input.tanggalSpt);
  const kegiatan = sanitizeFilePart(input.namaKegiatan || "Kegiatan", 60, "Kegiatan");
  const lokasi = sanitizeFilePart(input.lokasiPerjalanan || "Lokasi", 45, "Lokasi");
  return `${nomor}_${tanggal}_${kegiatan}_${lokasi}.pdf`;
};

const normalizeArsipSpj = (raw: unknown): ArsipSpj => {
  const item =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const notaDinasId = String(
    item.notaDinasId ?? item.nota_dinas_id ?? item.sppdId ?? item.sppd_id ?? "",
  ).trim();
  const namaFile = String(
    item.namaFile ?? item.nama_file ?? "arsip-spj.pdf",
  ).trim();
  const ukuranRaw = Number(item.ukuranFile ?? item.file_size ?? 0);
  const driveFileId = item.driveFileId ?? item.drive_file_id;
  const urlFile = item.urlFile ?? item.url_file ?? item.viewUrl ?? item.view_url;
  const downloadUrl = item.downloadUrl ?? item.download_url;
  const folderName = item.folderName ?? item.folder_name;
  const nomorSpt = item.nomorSpt ?? item.nomor_spt;
  const tanggalSpt = item.tanggalSpt ?? item.tanggal_spt;
  const namaKegiatan = item.namaKegiatan ?? item.nama_kegiatan;
  const lokasiPerjalanan = item.lokasiPerjalanan ?? item.lokasi_perjalanan;

  return arsipSpjSchema.parse({
    id: String(item.id || `arsip-spj-${Date.now()}`),
    notaDinasId: notaDinasId || "unknown",
    namaFile,
    ukuranFile: Number.isFinite(ukuranRaw) && ukuranRaw >= 0 ? ukuranRaw : 0,
    tipeFile: "application/pdf",
    diunggahPada: String(
      item.diunggahPada ??
        item.updated_at ??
        item.created_at ??
        new Date().toISOString(),
    ),
    diunggahOleh: String(
      item.diunggahOleh ?? item.uploaded_by ?? "Sub Bagian Keuangan",
    ),
    driveFileId: driveFileId ? String(driveFileId) : undefined,
    urlFile: urlFile ? String(urlFile) : undefined,
    downloadUrl: downloadUrl ? String(downloadUrl) : undefined,
    folderName: folderName ? String(folderName) : undefined,
    nomorSpt: nomorSpt ? String(nomorSpt) : undefined,
    tanggalSpt: tanggalSpt ? String(tanggalSpt) : undefined,
    namaKegiatan: namaKegiatan ? String(namaKegiatan) : undefined,
    lokasiPerjalanan: lokasiPerjalanan ? String(lokasiPerjalanan) : undefined,
  });
};

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca file PDF."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca file PDF."));
    reader.readAsDataURL(file);
  });

const openDatabase = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Penyimpanan arsip tidak tersedia pada browser ini."));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "notaDinasId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Gagal membuka penyimpanan arsip."));
  });

const runRequest = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Operasi arsip SPJ gagal."));
  });

const validatePdf = (file: File) => {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) throw new Error("Dokumen arsip wajib berupa file PDF.");
  if (file.size <= 0) throw new Error("File PDF yang dipilih kosong.");
  if (file.size > MAX_ARSIP_SPJ_SIZE_MB * 1024 * 1024) {
    throw new Error(`Ukuran PDF maksimal ${MAX_ARSIP_SPJ_SIZE_MB} MB.`);
  }
};

const toMetadata = (record: ArsipSpjRecord): ArsipSpj =>
  normalizeArsipSpj({
    id: record.id,
    notaDinasId: record.notaDinasId,
    namaFile: record.namaFile,
    ukuranFile: record.ukuranFile,
    tipeFile: "application/pdf",
    diunggahPada: record.diunggahPada,
    diunggahOleh: record.diunggahOleh,
    driveFileId: record.driveFileId,
    urlFile: record.urlFile,
    downloadUrl: record.downloadUrl,
    folderName: record.folderName,
    nomorSpt: record.nomorSpt,
    tanggalSpt: record.tanggalSpt,
    namaKegiatan: record.namaKegiatan,
    lokasiPerjalanan: record.lokasiPerjalanan,
  });

const localList = async (): Promise<ArsipSpj[]> => {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const records = await runRequest(
      transaction.objectStore(STORE_NAME).getAll() as IDBRequest<
        ArsipSpjRecord[]
      >,
    );
    return records
      .map(toMetadata)
      .sort((a, b) => b.diunggahPada.localeCompare(a.diunggahPada));
  } finally {
    database.close();
  }
};

export const arsipSpjService = {
  list: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<ArsipSpj[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<
          ArsipSpj[] | { data?: ArsipSpj[]; items?: ArsipSpj[] }
        >("/api/v1/arsip-spj", params);
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        return list
          .map((item: unknown) => normalizeArsipSpj(item))
          .filter((item) => item.notaDinasId && item.notaDinasId !== "unknown")
          .sort((a, b) => b.diunggahPada.localeCompare(a.diunggahPada));
      },
      () => localList(),
    );
  },

  apiGetById: async (id: string): Promise<ArsipSpj | null> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<ArsipSpj | { data?: ArsipSpj }>(
          `/api/v1/arsip-spj/${id}`,
        );
        const unwrapped = (res as { data?: ArsipSpj }).data || (res as ArsipSpj);
        return unwrapped ? normalizeArsipSpj(unwrapped) : null;
      },
      async () => {
        const list = await localList();
        return (
          list.find((item) => item.id === id || item.notaDinasId === id) || null
        );
      },
    );
  },

  // Upload langsung ke server penyimpanan (Google Drive Folder Tahun-Bulan) tanpa fallback lokal palsu
  upload: async ({
    notaDinasId,
    file,
    diunggahOleh,
    nomorSpt,
    tanggalSpt,
    namaKegiatan,
    lokasiPerjalanan,
    existingDriveFileId,
    existingArchiveId,
  }: UploadArsipSpjInput): Promise<ArsipSpj> => {
    validatePdf(file);
    const dataUrl = await fileToDataUrl(file);
    const tanggalIso = extractDateIso(tanggalSpt);
    const folderName = getArsipSpjFolderName(tanggalIso);
    const namaFile = buildArsipSpjFileName({
      nomorSpt,
      tanggalSpt: tanggalIso,
      namaKegiatan,
      lokasiPerjalanan,
    });

    const payload = {
      id: existingArchiveId || `arsip-spj-${notaDinasId}`,
      notaDinasId,
      nota_dinas_id: notaDinasId,
      nomorSpt: nomorSpt || "",
      nomor_spt: nomorSpt || "",
      tanggalSpt: tanggalIso,
      tanggal_spt: tanggalIso,
      namaKegiatan: namaKegiatan || "",
      nama_kegiatan: namaKegiatan || "",
      lokasiPerjalanan: lokasiPerjalanan || "",
      lokasi_perjalanan: lokasiPerjalanan || "",
      folderName,
      folder_name: folderName,
      namaFile,
      nama_file: namaFile,
      ukuranFile: file.size,
      file_size: file.size,
      diunggahOleh,
      uploaded_by: diunggahOleh,
      existingDriveFileId: existingDriveFileId || "",
      existing_drive_file_id: existingDriveFileId || "",
      dataUrl,
      data_url: dataUrl,
    };

    const res = await apiClient.post<unknown>(
      "/api/v1/arsip-spj/upload-drive",
      payload,
      { skipTransform: true },
    );
    const unwrapped =
      res && typeof res === "object" && "data" in res
        ? (res as { data: unknown }).data
        : res;
    const saved = normalizeArsipSpj(unwrapped);

    // Simpan cache lokal hanya setelah server mengonfirmasi sukses
    try {
      const database = await openDatabase();
      try {
        const transaction = database.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        await runRequest(store.put({ ...saved, file } satisfies ArsipSpjRecord));
      } finally {
        database.close();
      }
    } catch {
      // Cache lokal opsional; arsip resmi sudah tersimpan di server
    }

    return saved;
  },

  delete: async (id: string): Promise<boolean> => {
    await apiClient.delete(`/api/v1/arsip-spj/${id}`);
    return true;
  },

  apiBulkCreate: async (data: Partial<ArsipSpj>[]): Promise<ArsipSpj[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<
          ArsipSpj[] | { data?: ArsipSpj[] }
        >("/api/v1/arsip-spj", data);
        const list = Array.isArray(res) ? res : res.data || [];
        return list.map((item) => normalizeArsipSpj(item));
      },
      async () => data.map((item) => normalizeArsipSpj(item)),
    );
  },

  getFile: async (notaDinasId: string): Promise<ArsipSpjRecord> => {
    const database = await openDatabase();
    try {
      const transaction = database.transaction(STORE_NAME, "readonly");
      const record = (await runRequest(
        transaction.objectStore(STORE_NAME).get(notaDinasId),
      )) as ArsipSpjRecord | undefined;
      if (!record?.file) throw new Error("File arsip SPJ tidak ditemukan.");
      return record;
    } finally {
      database.close();
    }
  },

  exportRecords: async (): Promise<ArsipSpjRecord[]> => {
    const database = await openDatabase();
    try {
      const transaction = database.transaction(STORE_NAME, "readonly");
      return await runRequest(
        transaction.objectStore(STORE_NAME).getAll() as IDBRequest<
          ArsipSpjRecord[]
        >,
      );
    } finally {
      database.close();
    }
  },

  replaceAll: async (records: ArsipSpjRecord[]): Promise<void> => {
    const validatedRecords = records.map((record) => {
      const metadata = normalizeArsipSpj(record);
      if (!(record.file instanceof Blob) || record.file.size <= 0) {
        throw new Error(`File arsip ${record.namaFile} tidak valid.`);
      }
      if (record.file.size > MAX_ARSIP_SPJ_SIZE_MB * 1024 * 1024) {
        throw new Error(
          `Ukuran arsip ${record.namaFile} melebihi ${MAX_ARSIP_SPJ_SIZE_MB} MB.`,
        );
      }
      return { ...metadata, file: record.file } satisfies ArsipSpjRecord;
    });

    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () =>
          reject(
            transaction.error ?? new Error("Gagal mengganti arsip SPJ."),
          );
        transaction.onabort = () =>
          reject(
            transaction.error ?? new Error("Penggantian arsip SPJ dibatalkan."),
          );
        store.clear();
        validatedRecords.forEach((record) => store.put(record));
      });
    } finally {
      database.close();
    }
  },
};
