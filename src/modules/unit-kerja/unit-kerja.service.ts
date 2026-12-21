import { UnitKerja } from "./unit-kerja.schema";
import { apiClient, withApiFallback } from "@/services/api";

const STORAGE_KEY = "simpenas_unit_kerja";

const defaultUnitKerja: UnitKerja[] = [
  { id: "u1", kode: "UN001", nama: "Sekretariat KPU" },
  { id: "u2", kode: "UN002", nama: "Sub Bagian Teknis Penyelenggaraan" },
  { id: "u3", kode: "UN003", nama: "Sub Bagian Perencanaan, Data & Informasi" },
  { id: "u4", kode: "UN004", nama: "Sub Bagian Keuangan, Umum & Logistik" },
  { id: "u5", kode: "UN005", nama: "Sub Bagian Hukum & SDM" },
];

export const generateNextUnitKerjaKode = (items: UnitKerja[]): string => {
  const maxNumber = items.reduce((max, item) => {
    const match = (item.kode || "").match(/(\d+)$/);
    const num = match ? Number(match[1]) : 0;
    return Number.isFinite(num) && num > max ? num : max;
  }, 0);
  return `UN${String(maxNumber + 1).padStart(3, "0")}`;
};

export const unitKerjaService = {
  getAll: (): UnitKerja[] => {
    if (typeof window === "undefined") return defaultUnitKerja;
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultUnitKerja));
      return defaultUnitKerja;
    }
    return JSON.parse(stored);
  },
  saveAll: (data: UnitKerja[]) => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }
  },
  // REST API Integration (/api/v1/unit-kerja)
  apiGetAll: async (params?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<UnitKerja[]> => {
    return withApiFallback(
      async () => {
        const queryParams = { limit: 100, ...params };
        const res = await apiClient.get<
          UnitKerja[] | { data?: UnitKerja[]; items?: UnitKerja[] }
        >("/api/v1/unit-kerja", queryParams);
        return Array.isArray(res) ? res : res.data || res.items || [];
      },
      () => unitKerjaService.getAll(),
    );
  },
  apiGetById: async (id: string): Promise<UnitKerja | null> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.get<UnitKerja | { data?: UnitKerja }>(
          `/api/v1/unit-kerja/${id}`,
        );
        return (res as { data?: UnitKerja }).data || (res as UnitKerja) || null;
      },
      () => unitKerjaService.getAll().find((u) => u.id === id) || null,
    );
  },
  apiCreate: async (data: Partial<UnitKerja>): Promise<UnitKerja> => {
    const items = unitKerjaService.getAll();
    const kode = data.kode?.trim() || generateNextUnitKerjaKode(items);
    const payload = { id: data.id || `u-${Date.now()}`, ...data, kode };
    return withApiFallback(
      async () => {
        const res = await apiClient.post<UnitKerja | { data?: UnitKerja }>(
          "/api/v1/unit-kerja",
          payload,
        );
        return (res as { data?: UnitKerja }).data || (res as UnitKerja);
      },
      async () => {
        const newItem = { ...payload } as UnitKerja;
        unitKerjaService.saveAll([...items, newItem]);
        return newItem;
      },
    );
  },
  apiUpdate: async (
    id: string,
    data: Partial<UnitKerja>,
  ): Promise<UnitKerja> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.put<UnitKerja | { data?: UnitKerja }>(
          `/api/v1/unit-kerja/${id}`,
          data,
        );
        return (res as { data?: UnitKerja }).data || (res as UnitKerja);
      },
      async () => {
        const items = unitKerjaService.getAll();
        const updated = items.map((item) =>
          item.id === id ? { ...item, ...data } : item,
        );
        unitKerjaService.saveAll(updated);
        return updated.find((i) => i.id === id)!;
      },
    );
  },
  apiDelete: async (id: string): Promise<boolean> => {
    return withApiFallback(
      async () => {
        await apiClient.delete(`/api/v1/unit-kerja/${id}`);
        return true;
      },
      async () => {
        const items = unitKerjaService.getAll();
        unitKerjaService.saveAll(items.filter((item) => item.id !== id));
        return true;
      },
    );
  },
  apiBulkCreate: async (data: Partial<UnitKerja>[]): Promise<UnitKerja[]> => {
    return withApiFallback(
      async () => {
        const res = await apiClient.bulkPost<
          UnitKerja[] | { data?: UnitKerja[] }
        >("/api/v1/unit-kerja", data);
        return Array.isArray(res) ? res : res.data || [];
      },
      async () => {
        const items = unitKerjaService.getAll();
        const map = new Map(items.map((i) => [i.id || i.nama.toLowerCase(), i]));
        (data as UnitKerja[]).forEach((item) => {
          if (item) map.set(item.id || item.nama.toLowerCase(), item);
        });
        const merged = Array.from(map.values());
        unitKerjaService.saveAll(merged);
        return merged;
      },
    );
  },
};
