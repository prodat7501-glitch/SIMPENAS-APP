import { Jabatan } from "./jabatan.schema";
import { apiClient, withApiFallback } from "@/services/api";
import { toProperCase } from "@/lib/text-format";

const STORAGE_KEY = "simpenas_jabatan";

const defaultJabatan: Jabatan[] = [
  { id: "j1", kode: "JAB001", nama: "Sekretaris KPU" },
  { id: "j2", kode: "JAB002", nama: "Kepala Sub Bagian Keuangan" },
  { id: "j3", kode: "JAB003", nama: "Kepala Sub Bagian Teknis dan Hukum" },
  { id: "j4", kode: "JAB004", nama: "Staf Pelaksana" },
  { id: "j5", kode: "JAB005", nama: "Ketua KPU" },
  { id: "j6", kode: "JAB006", nama: "Anggota KPU" },
];

export const normalizeJabatan = (raw: unknown): Jabatan => {
  if (!raw || typeof raw !== "object") {
    return { id: "", kode: "", nama: "" };
  }
  const item = raw as Record<string, unknown>;
  const id = String(item.id || "");
  const nama = toProperCase(String(item.nama || item.nama_jabatan || ""));
  const rawKode = item.kode ? String(item.kode).trim() : "";
  const numPart = String(item.urutan || id.replace(/\D/g, "") || "1");
  const kode = rawKode || `JAB${numPart.padStart(3, "0")}`;
  return { id, kode, nama };
};

export const generateNextJabatanKode = (items: Jabatan[]): string => {
  const maxNumber = items.reduce((max, item) => {
    const match = (item.kode || "").match(/(\d+)$/);
    const num = match ? Number(match[1]) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);
  return `JAB${String(maxNumber + 1).padStart(3, "0")}`;
};

const sortJabatan = (list: Jabatan[]): Jabatan[] => {
  return [...list].sort((a, b) => {
    const codeA = a.kode || "";
    const codeB = b.kode || "";
    if (codeA !== codeB) {
      return codeA.localeCompare(codeB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    }
    return (a.id || "").localeCompare(b.id || "", undefined, {
      numeric: true,
      sensitivity: "base",
    });
  });
};

export const jabatanService = {
  getAll: (): Jabatan[] => {
    if (typeof window === "undefined") return sortJabatan(defaultJabatan);
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultJabatan));
      return sortJabatan(defaultJabatan);
    }
    try {
      const parsed = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sortJabatan(parsed.map(normalizeJabatan));
      }
      return sortJabatan(defaultJabatan);
    } catch {
      return sortJabatan(defaultJabatan);
    }
  },
  saveAll: (data: Jabatan[]) => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  },
  // REST API Integration (/api/v1/jabatan)
  apiGetAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<Jabatan[]> => {
    return withApiFallback(
      async () => {
        const queryParams = { limit: 100, ...params };
        const res = await apiClient.get<
          Jabatan[] | { data?: Jabatan[]; items?: Jabatan[] }
        >("/api/v1/jabatan", queryParams);
        const list = Array.isArray(res) ? res : res.data || res.items || [];
        const normalized = list.map(normalizeJabatan);
        if (normalized.length > 0) {
          jabatanService.saveAll(normalized);
        }
        return sortJabatan(normalized);
      },
      () => jabatanService.getAll(),
    );
  },
  apiGetById: async (id: string): Promise<Jabatan | null> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<Jabatan | { data?: Jabatan }>(
          `/api/v1/jabatan/${id}`,
        );
        return (res as { data?: Jabatan }).data || (res as Jabatan) || null;
      },
      () => jabatanService.getAll().find((j) => j.id === id) || null,
    );
  },
  apiCreate: async (data: Partial<Jabatan>): Promise<Jabatan> => {
    const items = jabatanService.getAll();
    const kode = data.kode?.trim() || generateNextJabatanKode(items);
    const nama = toProperCase(data.nama || "");
    const payload = { id: data.id || `j-${Date.now()}`, ...data, kode, nama };
    return withApiFallback(
      async () => {
        const res = await apiClient.post<Jabatan | { data?: Jabatan }>(
          "/api/v1/jabatan",
          payload,
        );
        return (res as { data?: Jabatan }).data || (res as Jabatan);
      },
      async () => {
        const newItem = { ...payload } as Jabatan;
        jabatanService.saveAll([...items, newItem]);
        return newItem;
      },
    );
  },
  apiUpdate: async (id: string, data: Partial<Jabatan>): Promise<Jabatan> => {
    const normalizedData: Partial<Jabatan> = {
      ...data,
      ...(data.nama !== undefined ? { nama: toProperCase(data.nama) } : {}),
    };
    return withApiFallback(
      async () => {
        const res = await apiClient.put<Jabatan | { data?: Jabatan }>(
          `/api/v1/jabatan/${id}`,
          normalizedData,
        );
        const unwrapped = (res as { data?: Jabatan }).data || (res as Jabatan);
        return normalizeJabatan(unwrapped);
      },
      async () => {
        const items = jabatanService.getAll();
        const updated = items.map((item) =>
          item.id === id ? { ...item, ...normalizedData } : item,
        );
        jabatanService.saveAll(updated);
        return updated.find((i) => i.id === id)!;
      },
    );
  },
  apiDelete: async (id: string): Promise<boolean> => {
    return withApiFallback(
      async () => {
        await apiClient.delete(`/api/v1/jabatan/${id}`);
        return true;
      },
      async () => {
        const items = jabatanService.getAll();
        jabatanService.saveAll(items.filter((item) => item.id !== id));
        return true;
      },
    );
  },
  apiBulkCreate: async (data: Partial<Jabatan>[]): Promise<Jabatan[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<Jabatan[] | { data?: Jabatan[] }>(
          "/api/v1/jabatan",
          data,
        );
        return Array.isArray(res) ? res : res.data || [];
      },
      async () => {
        const items = jabatanService.getAll();
        const map = new Map(items.map((i) => [i.id || i.nama.toLowerCase(), i]));
        (data as Jabatan[]).forEach((item) => {
          if (item) map.set(item.id || item.nama.toLowerCase(), item);
        });
        const merged = Array.from(map.values());
        jabatanService.saveAll(merged);
        return merged;
      },
    );
  },
};
