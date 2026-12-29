import { create } from "zustand";
import { Spt } from "./spt.schema";
import { sptService } from "./spt.service";

interface SptState {
  items: Spt[];
  isLoading: boolean;
  error: string | null;
  load: () => Promise<void>;
  add: (item: Omit<Spt, "id">) => Promise<Spt>;
  update: (id: string, item: Omit<Spt, "id">) => Promise<Spt>;
  remove: (id: string) => Promise<void>;
  generateNomor: (date: string) => Promise<string>;
}

export const useSptStore = create<SptState>((set, get) => ({
  items: [],
  isLoading: false,
  error: null,
  load: async () => {
    set({ isLoading: true, error: null });
    try {
      const items = await sptService.apiGetAll();
      set({ items, isLoading: false, error: null });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memuat SPT dari server backend.";
      set({ isLoading: false, error: message });
    }
  },
  add: async (newItem) => {
    const created = await sptService.apiCreate(newItem);
    set((state) => {
      const updated = [...state.items, created];
      sptService.saveAll(updated);
      return { items: updated, error: null };
    });
    return created;
  },
  update: async (id, updatedItem) => {
    const updated = await sptService.apiUpdate(id, updatedItem);
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id ? { ...item, ...updated } : item,
      );
      sptService.saveAll(items);
      return { items, error: null };
    });
    return updated;
  },
  remove: async (id) => {
    const target = get().items.find((item) => item.id === id);
    await sptService.apiDelete(id);
    set((state) => {
      const updated = state.items.filter((item) => item.id !== id);
      return { items: sptService.saveAll(updated), error: null };
    });
    if (target?.nomor) {
      void sptService.releaseNomor(
        target.nomor,
        `Nomor dilepas karena SPT berstatus ${target.status} dihapus oleh Administrator.`,
      );
    }
  },
  generateNomor: async (date) => {
    return sptService.generateNomor(date);
  },
}));
