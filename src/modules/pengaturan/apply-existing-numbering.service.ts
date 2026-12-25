import { notaDinasService } from "@/modules/nota-dinas/nota-dinas.service";
import { sppdService } from "@/modules/sppd/sppd.service";
import { sptService } from "@/modules/spt/spt.service";
import { useActivityStore } from "@/stores/activity.store";
import { penomoranService } from "./penomoran.service";

const getSequenceFromNumber = (nomor: string, fallback: number) => {
  const firstPart = nomor.split("/")[0]?.trim();
  const parsed = Number(firstPart);
  return Number.isFinite(parsed) && parsed > 0 && Number.isInteger(parsed)
    ? parsed
    : fallback;
};

const isDecimalInsert = (nomor: string) =>
  /^\d+\.\d+\//.test(nomor.trim());

export const applyExistingNumberingService = {
  applySptAndSppd: () => {
    const notas = notaDinasService.getAll();
    const spts = sptService.getAll();
    const sppds = sppdService.getAllSync();
    const oldToNew: Array<{
      documentType: "Nota Dinas" | "SPT" | "SPPD";
      id: string;
      oldNumber: string;
      newNumber: string;
    }> = [];

    const updatedNotas = notas.map((item, index) => {
      if (!item.nomor || isDecimalInsert(item.nomor)) return item;
      const sequence = getSequenceFromNumber(item.nomor, index + 1);
      const newNumber = penomoranService.formatNumber(
        "Nota Dinas",
        sequence,
        item.tanggal,
      );
      if (item.nomor !== newNumber) {
        oldToNew.push({
          documentType: "Nota Dinas",
          id: item.id ?? "",
          oldNumber: item.nomor,
          newNumber,
        });
      }
      return { ...item, nomor: newNumber };
    });

    const updatedSpts = spts.map((item, index) => {
      if (!item.nomor || isDecimalInsert(item.nomor)) return item;
      const sequence = getSequenceFromNumber(item.nomor, index + 1);
      const newNumber = penomoranService.formatNumber(
        "SPT",
        sequence,
        item.tanggalMulai,
      );
      if (item.nomor !== newNumber) {
        oldToNew.push({
          documentType: "SPT",
          id: item.id ?? "",
          oldNumber: item.nomor,
          newNumber,
        });
      }
      return { ...item, nomor: newNumber };
    });

    const usedSppdSequencesByYear = new Map<number, Set<number>>();
    const updatedSppds = sppds.map((item, index) => {
      if (!item.nomor || isDecimalInsert(item.nomor)) return item;
      const date = new Date(item.tanggalBerangkat);
      const year = Number.isNaN(date.getTime())
        ? new Date().getFullYear()
        : date.getFullYear();
      const usedSequences = usedSppdSequencesByYear.get(year) ?? new Set();
      let sequence = getSequenceFromNumber(item.nomor, index + 1);
      while (usedSequences.has(sequence)) sequence += 1;
      usedSequences.add(sequence);
      usedSppdSequencesByYear.set(year, usedSequences);
      const newNumber = penomoranService.formatNumber(
        "SPPD",
        sequence,
        item.tanggalBerangkat,
      );
      if (item.nomor !== newNumber) {
        oldToNew.push({
          documentType: "SPPD",
          id: item.id ?? "",
          oldNumber: item.nomor,
          newNumber,
        });
      }
      return { ...item, nomor: newNumber };
    });

    if (oldToNew.some((entry) => entry.documentType === "Nota Dinas")) {
      notaDinasService.saveAll(updatedNotas);
      void notaDinasService.apiBulkCreate(updatedNotas);
    }
    if (oldToNew.some((entry) => entry.documentType === "SPT")) {
      sptService.saveAll(updatedSpts);
      void sptService.apiBulkCreate(updatedSpts);
    }
    if (oldToNew.some((entry) => entry.documentType === "SPPD")) {
      sppdService.saveAll(updatedSppds);
      void sppdService.apiBulkCreate(updatedSppds);
    }

    useActivityStore.getState().add({
      action: "Update",
      module: "Pengaturan Penomoran",
      description: `Menerapkan ulang format nomor existing (Nota Dinas, SPT, SPPD): ${oldToNew.length} dokumen terdampak`,
      user: "Administrator",
    });

    return oldToNew;
  },
};
