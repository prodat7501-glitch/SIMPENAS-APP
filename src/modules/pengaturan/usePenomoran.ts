"use client";
import { useCallback, useEffect, useState } from "react";
import type { NumberingConfig } from "./penomoran.schema";
import { penomoranService } from "./penomoran.service";
import { notaDinasService } from "@/modules/nota-dinas/nota-dinas.service";
import { keuanganService } from "@/modules/keuangan/keuangan.service";
import type { JenisDokumen } from "@/modules/keuangan/keuangan.schema";

const financialDocumentTypes = new Set<JenisDokumen>([
  "SPBY",
  "Daftar Nominatif",
  "Tanda Terima",
  "Kuitansi",
]);

export function usePenomoran() {
  const initial = () => {
    try {
      return {
        configs: penomoranService.list(),
        history: penomoranService.history(),
        error: "",
      };
    } catch {
      return {
        configs: [] as NumberingConfig[],
        history: [],
        error: "Pengaturan penomoran gagal dimuat.",
      };
    }
  };
  const [state, setState] = useState(initial);
  const [syncing, setSyncing] = useState(false);

  const refresh = useCallback(() => {
    try {
      setState({
        configs: penomoranService.list(),
        history: penomoranService.history(),
        error: "",
      });
    } catch {
      setState({
        configs: [],
        history: [],
        error: "Pengaturan penomoran gagal dimuat.",
      });
    }
  }, []);

  const syncFromServer = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await penomoranService.apiPullAndMerge();
      refresh();
      return result;
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  useEffect(() => {
    let active = true;
    penomoranService.apiPullAndMerge().then(() => {
      if (active) {
        setState({
          configs: penomoranService.list(),
          history: penomoranService.history(),
          error: "",
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const getPersistedNumbers = useCallback((value: NumberingConfig) => {
    if (value.documentType === "Nota Dinas") {
      return notaDinasService.getAll().map((item) => item.nomor);
    }
    if (financialDocumentTypes.has(value.documentType as JenisDokumen)) {
      return keuanganService.getDocumentNumbers(
        value.documentType as JenisDokumen,
        new Date().getFullYear(),
      );
    }
    return undefined;
  }, []);
  const previewNext = useCallback(
    (value: NumberingConfig) =>
      penomoranService.preview(value, new Date(), getPersistedNumbers(value)),
    [getPersistedNumbers],
  );
  const save = (value: NumberingConfig) => {
    const persistedNumbers = getPersistedNumbers(value);
    const reconciled = persistedNumbers
      ? penomoranService.reconcileUsedNumbers(
          value.documentType,
          persistedNumbers,
          "Riwayat Terpakai dibatalkan saat Administrator menetapkan Nomor Berikutnya.",
        )
      : [];
    const config = penomoranService.update(value);
    refresh();
    return { config, reconciledCount: reconciled.length };
  };
  return {
    configs: state.configs,
    history: state.history,
    loading: false,
    syncing,
    error: state.error,
    save,
    refresh,
    syncFromServer,
    previewNext,
  };
}
