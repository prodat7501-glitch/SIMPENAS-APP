import { create } from "zustand";
import { NotaDinas } from "./nota-dinas.schema";
import { notaDinasService } from "./nota-dinas.service";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";

interface NotaDinasState {
  items: NotaDinas[];
  isLoading: boolean;
  error: string | null;
  load: () => Promise<void>;
  add: (item: Omit<NotaDinas, "id">) => Promise<NotaDinas>;
  update: (id: string, item: Omit<NotaDinas, "id">) => Promise<NotaDinas>;
  remove: (id: string) => Promise<void>;
  generateNomor: (date: string) => string;
}

export const useNotaDinasStore = create<NotaDinasState>((set, get) => ({
  items: [],
  isLoading: false,
  error: null,
  load: async () => {
    set({ isLoading: true, error: null });
    try {
      const items = await notaDinasService.apiGetAll();
      set({ items, isLoading: false, error: null });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memuat Nota Dinas dari server backend.";
      set({ isLoading: false, error: message });
    }
  },
  add: async (newItem) => {
    const created = await notaDinasService.apiCreate(newItem);
    set((state) => {
      const updated = [...state.items, created];
      notaDinasService.saveAll(updated);
      return { items: updated, error: null };
    });
    return created;
  },
  update: async (id, updatedItem) => {
    const updated = await notaDinasService.apiUpdate(id, updatedItem);
    set((state) => {
      const items = state.items.map((item) =>
        item.id === id ? { ...item, ...updated } : item,
      );
      notaDinasService.saveAll(items);
      return { items, error: null };
    });
    return updated;
  },
  remove: async (id) => {
    const target = get().items.find((item) => item.id === id);
    await notaDinasService.apiDelete(id);
    set((state) => {
      const updated = state.items.filter((item) => item.id !== id);
      return { items: notaDinasService.saveAll(updated), error: null };
    });
    if (target?.nomor) {
      const released = penomoranService.releaseNumber(
        "Nota Dinas",
        target.nomor,
        "Nomor dilepas karena Nota Dinas telah dihapus.",
      );
      if (released) {
        void penomoranService.apiSyncHistoryEntries([released]);
        void penomoranService.apiSyncConfigs(penomoranService.list());
      }
    }
  },
  generateNomor: (date) => {
    return notaDinasService.generateNomor(date);
  },
}));
