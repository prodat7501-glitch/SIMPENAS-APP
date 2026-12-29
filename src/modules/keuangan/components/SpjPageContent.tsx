"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { ClipboardCheck, Eye, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { Stepper } from "@/components/ui/stepper";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import { useDipa } from "@/modules/dipa/useDipa";
import {
  canAccessSpjByNotaDinas,
  isFinanceUnitUser,
  resolveCurrentPegawai,
} from "@/lib/document-access";
import { useLaporan } from "@/modules/laporan/useLaporan";
import { useNotaDinas } from "@/modules/nota-dinas/useNotaDinas";
import {
  getLampiranCostBreakdown,
  getLampiranCostLines,
} from "@/modules/nota-dinas/nota-dinas-calculation";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { sortByPegawaiOrder } from "@/modules/pegawai/pegawai-order";
import { useSppd } from "@/modules/sppd/useSppd";
import { useSpt } from "@/modules/spt/useSpt";
import { useUnitKerja } from "@/modules/unit-kerja/useUnitKerja";
import { formatRupiah, formatTableDate } from "@/lib/formatters";
import { notifyPegawaiPush } from "@/lib/push-client";
import type {
  RealisasiBiaya,
  RealisasiLineItem,
  Spj,
} from "../keuangan.schema";
import { useKeuangan } from "../useKeuangan";

const steps = [
  { label: "SPJ Diterima" },
  { label: "Validasi SPJ" },
  { label: "Validasi Selesai" },
  { label: "Proses Pembayaran" },
  { label: "Pembayaran Selesai" },
];
const step = (status: Spj["status"]) =>
  ({
    "SPJ Diterima": 0,
    "Validasi SPJ": 1,
    "Validasi Selesai": 2,
    "Proses Pembayaran": 3,
    "Pembayaran Selesai": 4,
  })[status];
const isCompletedStep = (status: Spj["status"]) =>
  status === "Validasi Selesai" || status === "Pembayaran Selesai";
const statusTone = (status: Spj["status"]) => {
  if (status === "Validasi Selesai" || status === "Pembayaran Selesai") {
    return "success" as const;
  }
  if (status === "Proses Pembayaran") return "info" as const;
  return "warning" as const;
};
const isReturnedForCompletion = (item: Spj) =>
  item.status === "SPJ Diterima" && Boolean(item.catatan.trim());

type RealisasiAmountField =
  | "uangTransportHarian"
  | "penginapan"
  | "tiketPesawat"
  | "transportBandaraAsal"
  | "transportBandaraTujuan";

const REALISASI_COLUMNS: Array<{
  field: RealisasiAmountField;
  label: string;
}> = [
  { field: "tiketPesawat", label: "Tiket Pesawat" },
  { field: "transportBandaraAsal", label: "Transport Bandara Asal" },
  { field: "transportBandaraTujuan", label: "Transport Bandara Tujuan" },
  { field: "uangTransportHarian", label: "Uang Transport Harian" },
  { field: "penginapan", label: "Penginapan" },
];

const sumLineItems = (items: RealisasiLineItem[]) =>
  items.reduce(
    (sum, item) => sum + Math.max(0, item.volume || 0) * Math.max(0, item.satuan || 0),
    0,
  );

const makeLineItemId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

const REALISASI_SIMPLE_FIELDS: Array<{
  field: "transportBandaraAsal" | "transportBandaraTujuan" | "uangTransportHarian";
  proposedKey: "transportBandaraAsal" | "transportBandaraTujuan" | "uangTransport";
  volumeField:
    | "transportBandaraAsalVolume"
    | "transportBandaraTujuanVolume"
    | "uangTransportHarianVolume";
  satuanField:
    | "transportBandaraAsalSatuan"
    | "transportBandaraTujuanSatuan"
    | "uangTransportHarianSatuan";
  label: string;
  unit: string;
  defaultVolume: number;
}> = [
  {
    field: "transportBandaraAsal",
    proposedKey: "transportBandaraAsal",
    volumeField: "transportBandaraAsalVolume",
    satuanField: "transportBandaraAsalSatuan",
    label: "Transport Bandara Asal",
    unit: "kali",
    defaultVolume: 2,
  },
  {
    field: "transportBandaraTujuan",
    proposedKey: "transportBandaraTujuan",
    volumeField: "transportBandaraTujuanVolume",
    satuanField: "transportBandaraTujuanSatuan",
    label: "Transport Bandara Tujuan",
    unit: "kali",
    defaultVolume: 2,
  },
  {
    field: "uangTransportHarian",
    proposedKey: "uangTransport",
    volumeField: "uangTransportHarianVolume",
    satuanField: "uangTransportHarianSatuan",
    label: "Uang Transport Harian",
    unit: "hari",
    defaultVolume: 1,
  },
];

const hydrateRealisasiRowForModal = (
  row: RealisasiBiaya,
  nota?: ReturnType<typeof useNotaDinas>["items"][number],
): RealisasiBiaya => {
  const indexed = nota?.lampiran[row.lampiranIndex];
  const lampiran =
    indexed?.pegawaiId === row.pegawaiId
      ? indexed
      : nota?.lampiran.find((item) => item.pegawaiId === row.pegawaiId);
  const lines = lampiran && nota ? getLampiranCostLines(lampiran, nota.jenis) : [];
  const getProposed = (key: string) => lines.find((line) => line.key === key);

  const proposedPenginapan = getProposed("penginapan");
  const penginapanItems: RealisasiLineItem[] =
    row.penginapanItems && row.penginapanItems.length > 0
      ? row.penginapanItems
      : [
          {
            id: "penginapan-1",
            label: "Penginapan",
            volume:
              proposedPenginapan && proposedPenginapan.quantity > 0
                ? proposedPenginapan.quantity
                : 1,
            satuan:
              row.penginapan > 0
                ? Math.round(
                    row.penginapan /
                      (proposedPenginapan && proposedPenginapan.quantity > 0
                        ? proposedPenginapan.quantity
                        : 1),
                  )
                : 0,
          },
        ];

  const tiketPesawatItems: RealisasiLineItem[] =
    row.tiketPesawatItems && row.tiketPesawatItems.length > 0
      ? row.tiketPesawatItems
      : row.tiketPesawat > 0
        ? [
            {
              id: "tiket-1",
              label: "Tiket Pesawat",
              volume: 1,
              satuan: row.tiketPesawat,
            },
          ]
        : [
            {
              id: "tiket-pergi",
              label: "Tiket Pesawat Pergi",
              volume: 1,
              satuan: 0,
            },
            {
              id: "tiket-pulang",
              label: "Tiket Pesawat Pulang",
              volume: 1,
              satuan: 0,
            },
          ];

  const proposedAsal = getProposed("transportBandaraAsal");
  const transportBandaraAsalVolume =
    row.transportBandaraAsalVolume ??
    (proposedAsal && proposedAsal.quantity > 0 ? proposedAsal.quantity : 2);
  const transportBandaraAsalSatuan =
    row.transportBandaraAsalSatuan ??
    (row.transportBandaraAsal > 0
      ? Math.round(row.transportBandaraAsal / Math.max(1, transportBandaraAsalVolume))
      : 0);

  const proposedTujuan = getProposed("transportBandaraTujuan");
  const transportBandaraTujuanVolume =
    row.transportBandaraTujuanVolume ??
    (proposedTujuan && proposedTujuan.quantity > 0 ? proposedTujuan.quantity : 2);
  const transportBandaraTujuanSatuan =
    row.transportBandaraTujuanSatuan ??
    (row.transportBandaraTujuan > 0
      ? Math.round(row.transportBandaraTujuan / Math.max(1, transportBandaraTujuanVolume))
      : 0);

  const proposedTransport = getProposed("uangTransport");
  const uangTransportHarianVolume =
    row.uangTransportHarianVolume ??
    (proposedTransport && proposedTransport.quantity > 0
      ? proposedTransport.quantity
      : 1);
  const uangTransportHarianSatuan =
    row.uangTransportHarianSatuan ??
    (row.uangTransportHarian > 0
      ? Math.round(row.uangTransportHarian / Math.max(1, uangTransportHarianVolume))
      : 0);

  return {
    ...row,
    penginapanItems,
    tiketPesawatItems,
    transportBandaraAsalVolume,
    transportBandaraAsalSatuan,
    transportBandaraTujuanVolume,
    transportBandaraTujuanSatuan,
    uangTransportHarianVolume,
    uangTransportHarianSatuan,
  };
};

const openValidationHelper = (
  item: Spj,
  reports: ReturnType<typeof useLaporan>["items"],
  sppds: ReturnType<typeof useSppd>["items"],
  spts: ReturnType<typeof useSpt>["items"],
  notas: ReturnType<typeof useNotaDinas>["items"],
) => {
  const laporan = reports.find((r) => r.id === item.laporanId);
  const sppd = sppds.find((s) => s.id === item.sppdId);
  const spt = spts.find(
    (s) => s.id === laporan?.sptId || s.id === sppd?.sptId,
  );
  const nota = notas.find((n) => n.id === spt?.notaDinasId);
  return item.realisasiBiaya.map((row) => hydrateRealisasiRowForModal(row, nota));
};

export function SpjPageContent() {
  const { user, hasPermission } = useAuth();
  const { addToast } = useToast();
  const { items: reports, isLoading: reportsLoading } = useLaporan();
  const { items: sppds, isLoading: sppdsLoading } = useSppd();
  const [activeStepperSpjId, setActiveStepperSpjId] = useState<string | null>(
    null,
  );
  const { items: spts } = useSpt();
  const { items: notas } = useNotaDinas();
  const { items: dipas } = useDipa();
  const { items: pegawais } = usePegawai();
  const { items: unitKerja } = useUnitKerja();
  const sourcesReady = !reportsLoading && !sppdsLoading;
  const data = useKeuangan(
    reports,
    { sppds, spts, notas, dipas },
    sourcesReady,
  );
  const currentPegawai = resolveCurrentPegawai(user, pegawais);
  const currentPegawaiId = currentPegawai?.id;
  const canValidateSpj = isFinanceUnitUser(user, currentPegawai, unitKerja);
  const visibleItems = canValidateSpj
    ? data.items
    : data.items.filter((item) =>
        canAccessSpjByNotaDinas(
          currentPegawaiId,
          item,
          reports,
          sppds,
          spts,
          notas,
        ),
      );
  const [selected, setSelected] = useState<Spj | null>(null);
  const [checklist, setChecklist] = useState<Spj["checklist"]>({
    laporan: false,
    sppd: false,
    dokumentasi: false,
    tandaTangan: false,
  });
  const [catatan, setCatatan] = useState("");
  const [realisasiBiaya, setRealisasiBiaya] = useState<RealisasiBiaya[]>([]);
  const openValidation = (item: Spj) => {
    setSelected(item);
    setChecklist(item.checklist);
    setRealisasiBiaya(openValidationHelper(item, reports, sppds, spts, notas));
    setCatatan(item.catatan);
  };
  if (!hasPermission("Validasi SPJ dan Pembayaran", "R"))
    return <Alert variant="error">Akses ditolak.</Alert>;
  const act = async (action: "mulai" | "revisi" | "selesai") => {
    if (!selected) return;
    if (!canValidateSpj) {
      addToast(
        "Validasi SPJ dan pembayaran hanya dapat diproses oleh pegawai Unit Sub Bagian Keuangan.",
        "error",
      );
      return;
    }
    try {
      await data.validate({
        id: selected.id,
        checklist,
        realisasiBiaya,
        catatan,
        action,
      });
      const pushTargets = (() => {
        const lap = reports.find((item) => item.id === selected.laporanId);
        const spd = sppds.find((item) => item.id === selected.sppdId);
        const spt = spts.find(
          (item) => item.id === lap?.sptId || item.id === spd?.sptId,
        );
        return (spt?.personil ?? []).map((p) => p.pegawaiId);
      })();
      const sptNum = getSpjSptNumber(selected);
      const statusLabel =
        action === "mulai"
          ? "Sedang Divalidasi"
          : action === "revisi"
            ? "Perlu Dilengkapi"
            : "Validasi Selesai";
      notifyPegawaiPush({
        pegawaiIds: pushTargets,
        title: `Update SPJ: ${statusLabel}`,
        body: `SPT ${sptNum}${action === "revisi" && catatan.trim() ? ` — Catatan: ${catatan.trim()}` : ""}`,
        url: "/spj",
        tag: `spj-${selected.id}-${action}`,
      });
      addToast("Status SPJ berhasil diperbarui", "success");
      setSelected(null);
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Validasi gagal", "error");
    }
  };
  const selectedLaporan = reports.find((item) => item.id === selected?.laporanId);
  const selectedSppd = sppds.find((item) => item.id === selected?.sppdId);
  const selectedSpt = spts.find(
    (item) => item.id === selectedLaporan?.sptId || item.id === selectedSppd?.sptId,
  );
  const selectedNota = notas.find(
    (item) => item.id === selectedSpt?.notaDinasId,
  );
  const validationLocked =
    !canValidateSpj ||
    selected?.status === "Proses Pembayaran" ||
    selected?.status === "Pembayaran Selesai";
  const updateSimpleComponent = (
    pegawaiId: string,
    field: "transportBandaraAsal" | "transportBandaraTujuan" | "uangTransportHarian",
    volumeField:
      | "transportBandaraAsalVolume"
      | "transportBandaraTujuanVolume"
      | "uangTransportHarianVolume",
    satuanField:
      | "transportBandaraAsalSatuan"
      | "transportBandaraTujuanSatuan"
      | "uangTransportHarianSatuan",
    volume: number,
    satuan: number,
  ) => {
    const safeVol = Math.max(0, volume || 0);
    const safeSat = Math.max(0, satuan || 0);
    setRealisasiBiaya((rows) =>
      rows.map((row) =>
        row.pegawaiId === pegawaiId
          ? {
              ...row,
              [volumeField]: safeVol,
              [satuanField]: safeSat,
              [field]: safeVol * safeSat,
            }
          : row,
      ),
    );
  };
  const updateLineItems = (
    pegawaiId: string,
    itemsField: "penginapanItems" | "tiketPesawatItems",
    totalField: "penginapan" | "tiketPesawat",
    updater: (items: RealisasiLineItem[]) => RealisasiLineItem[],
  ) => {
    setRealisasiBiaya((rows) =>
      rows.map((row) => {
        if (row.pegawaiId !== pegawaiId) return row;
        const current = row[itemsField] ?? [];
        const updated = updater(current);
        return {
          ...row,
          [itemsField]: updated,
          [totalField]: sumLineItems(updated),
        };
      }),
    );
  };
  const setRealisasiVerified = (pegawaiId: string, diverifikasi: boolean) => {
    setRealisasiBiaya((rows) =>
      rows.map((row) =>
        row.pegawaiId === pegawaiId ? { ...row, diverifikasi } : row,
      ),
    );
  };
  const getProposalBreakdown = (row: RealisasiBiaya) => {
    const indexed = selectedNota?.lampiran[row.lampiranIndex];
    const lampiran =
      indexed?.pegawaiId === row.pegawaiId
        ? indexed
        : selectedNota?.lampiran.find(
            (item) => item.pegawaiId === row.pegawaiId,
          );
    return lampiran && selectedNota
      ? getLampiranCostBreakdown(lampiran, selectedNota.jenis)
      : null;
  };
  const getProposalLinesForRow = (row: RealisasiBiaya) => {
    const indexed = selectedNota?.lampiran[row.lampiranIndex];
    const lampiran =
      indexed?.pegawaiId === row.pegawaiId
        ? indexed
        : selectedNota?.lampiran.find(
            (item) => item.pegawaiId === row.pegawaiId,
          );
    return lampiran && selectedNota
      ? getLampiranCostLines(lampiran, selectedNota.jenis)
      : [];
  };
  const getProposalLine = (row: RealisasiBiaya, field: RealisasiAmountField) => {
    const key = field === "uangTransportHarian" ? "uangTransport" : field;
    return getProposalLinesForRow(row).find((line) => line.key === key) ?? null;
  };
  const getProposalAmount = (
    row: RealisasiBiaya,
    field: RealisasiAmountField,
  ) => {
    const breakdown = getProposalBreakdown(row);
    if (!breakdown) return 0;
    if (field === "uangTransportHarian") return breakdown.uangTransport;
    return breakdown[field];
  };
  const isColumnActiveForRow = (
    row: RealisasiBiaya,
    field: RealisasiAmountField,
  ) => {
    if (!selectedNota) return true;
    return getProposalAmount(row, field) > 0 || row[field] > 0;
  };
  const getDailyAllowance = (row: RealisasiBiaya) => {
    const breakdown = getProposalBreakdown(row);
    return breakdown
      ? breakdown.uangHarianPaketMeeting + breakdown.uangHarianFull
      : 0;
  };
  const getRealisasiTotal = (row: RealisasiBiaya) =>
    getDailyAllowance(row) +
    REALISASI_COLUMNS.reduce((sum, column) => sum + row[column.field], 0);
  const getSpjSpt = (item: Spj) => {
    const laporan = reports.find((r) => r.id === item.laporanId);
    const sppd = sppds.find((s) => s.id === item.sppdId);
    const sptId = laporan?.sptId || sppd?.sptId;
    return spts.find((s) => s.id === sptId);
  };

  const getSpjSptNumber = (item: Spj) => {
    const spt = getSpjSpt(item);
    if (spt?.nomor) return spt.nomor;
    const laporan = reports.find((r) => r.id === item.laporanId);
    if (laporan?.nomorSuratTugas) return laporan.nomorSuratTugas;
    const sppd = sppds.find((s) => s.id === item.sppdId);
    if (sppd?.sptId) {
      const relatedSpt = spts.find((s) => s.id === sppd.sptId);
      if (relatedSpt?.nomor) return relatedSpt.nomor;
    }
    return "-";
  };

  const getSpjPelaksanaNames = (item: Spj) => {
    const spt = getSpjSpt(item);
    if (spt?.personil?.length) {
      const names = sortByPegawaiOrder(
        spt.personil,
        (person) => person.pegawaiId,
        pegawais,
      )
        .map(
          (p) =>
            pegawais.find((pegawai) => pegawai.id === p.pegawaiId)?.nama,
        )
        .filter(Boolean) as string[];
      if (names.length) return names;
    }

    const relatedSppd = sppds.find((itemSppd) => itemSppd.id === item.sppdId);
    if (relatedSppd?.personil?.length) {
      return relatedSppd.personil.map(
        (person) =>
          pegawais.find((pegawai) => pegawai.id === person.pegawaiId)?.nama ??
          person.pegawaiId,
      );
    }

    return [];
  };
  // Abaikan baris yatim tanpa referensi SPT/SPPD saat menghitung progres Stepper utama
  const linkedVisibleItems = visibleItems.filter((item) => {
    const sptNomor = getSpjSptNumber(item);
    const hasSpt = Boolean(sptNomor && sptNomor !== "-");
    const hasSppd = Boolean(sppds.find((x) => x.id === item.sppdId)?.nomor);
    return hasSpt || hasSppd;
  });
  const stepperItems =
    linkedVisibleItems.length > 0 ? linkedVisibleItems : visibleItems;
  // Kelompokkan seluruh SPJ aktif berdasarkan tahap Stepper masing-masing
  const pendingStepperItems = [...stepperItems]
    .filter((item) => !isCompletedStep(item.status))
    .sort((a, b) => step(a.status) - step(b.status));
  const activeStepIndices = Array.from(
    new Set(pendingStepperItems.map((item) => step(item.status))),
  ).sort((a, b) => a - b);
  const stepperFocusItem =
    pendingStepperItems.find((item) => item.id === activeStepperSpjId) ??
    pendingStepperItems[0] ??
    stepperItems[stepperItems.length - 1] ??
    null;
  const stepperCurrentStep = stepperFocusItem
    ? step(stepperFocusItem.status)
    : 0;
  const stepperCompleted =
    stepperItems.length > 0 && pendingStepperItems.length === 0;

  const getBalloonTone = (item: Spj, isFocused: boolean) => {
    const isReturned = isReturnedForCompletion(item);
    if (isReturned) {
      return {
        pill: isFocused
          ? "border-rose-300 bg-gradient-to-r from-rose-50 via-white to-rose-50 text-rose-800 shadow-[0_6px_18px_-6px_rgba(225,29,72,0.45)] ring-1 ring-rose-200/80"
          : "border-rose-200/90 bg-gradient-to-r from-rose-50/90 via-white to-rose-50/90 text-rose-800 shadow-[0_4px_14px_-6px_rgba(225,29,72,0.28)] hover:border-rose-300",
        caretOuter: isFocused ? "border-t-rose-300" : "border-t-rose-200",
        caretInner: "border-t-rose-50",
        ping: "bg-rose-400",
        dot: "bg-rose-500",
      };
    }
    return {
      pill: isFocused
        ? "border-orange-300 bg-gradient-to-r from-orange-50 via-white to-amber-50 text-slate-900 shadow-[0_6px_18px_-6px_rgba(249,115,22,0.46)] ring-1 ring-orange-200/80"
        : "border-orange-200/90 bg-gradient-to-r from-orange-50/85 via-white to-amber-50/85 text-slate-800 shadow-[0_4px_14px_-6px_rgba(249,115,22,0.3)] hover:border-orange-300",
      caretOuter: isFocused ? "border-t-orange-300" : "border-t-orange-200",
      caretInner: "border-t-orange-50",
      ping: "bg-orange-400",
      dot: "bg-primary",
    };
  };

  const stepBadges = steps.map((_, stageIdx) => {
    const stageItems = pendingStepperItems.filter(
      (item) => step(item.status) === stageIdx,
    );

    if (stageItems.length > 0) {
      return (
        <div key={`stage-${stageIdx}`} className="flex flex-col items-start gap-2">
          {stageItems.map((item, itemIdx) => {
            const sptNomor = getSpjSptNumber(item);
            const pelaksana = getSpjPelaksanaNames(item).join(", ");
            const isReturned = isReturnedForCompletion(item);
            const isFocused = activeStepperSpjId === item.id;
            const isBottomBalloon = itemIdx === stageItems.length - 1;
            const tone = getBalloonTone(item, isFocused);
            const statusText = isReturned ? "Perlu Dilengkapi" : item.status;

            return (
              <motion.button
                key={item.id}
                type="button"
                layout="position"
                onClick={() => {
                  setActiveStepperSpjId(item.id);
                  openValidation(item);
                }}
                onMouseEnter={() => setActiveStepperSpjId(item.id)}
                animate={{ y: [0, -2.5, 0] }}
                transition={{
                  duration: 3.1,
                  delay: (stageIdx * 0.22 + itemIdx * 0.35) % 1.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                title={`${sptNomor} — ${statusText}${pelaksana ? ` (${pelaksana})` : ""}. Klik untuk membuka detail validasi.`}
                className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] leading-none transition-all duration-200 ${tone.pill}`}
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span
                    className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${tone.ping}`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`}
                  />
                </span>
                <span className="font-mono font-bold tracking-tight whitespace-nowrap">
                  {sptNomor}
                </span>
                {isBottomBalloon && (
                  <>
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -bottom-[6px] left-[10px] h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent ${tone.caretOuter}`}
                    />
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute -bottom-[4.5px] left-[11px] h-0 w-0 border-x-[5px] border-t-[5px] border-x-transparent ${tone.caretInner}`}
                    />
                  </>
                )}
              </motion.button>
            );
          })}
        </div>
      );
    }

    if (stepperCompleted && stageIdx === steps.length - 1) {
      return (
        <div
          key="all-done"
          className="relative inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-gradient-to-r from-emerald-50 via-white to-emerald-50 px-2.5 py-1.5 text-[11px] leading-none text-emerald-900 shadow-[0_6px_18px_-6px_rgba(16,185,129,0.34)]"
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="font-bold whitespace-nowrap">
            Semua Selesai ({stepperItems.length} SPT)
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[6px] left-[10px] h-0 w-0 border-x-[6px] border-t-[6px] border-x-transparent border-t-emerald-200"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[4.5px] left-[11px] h-0 w-0 border-x-[5px] border-t-[5px] border-x-transparent border-t-emerald-50"
          />
        </div>
      );
    }

    return null;
  });

  return (
    <div className="space-y-6">
      <LoadingOverlay
        isOpen={reportsLoading || sppdsLoading || data.isLoading || data.isBusy}
        message="Memproses validasi SPJ..."
      />
      <div>
        <h1 className="text-xl font-extrabold">Validasi SPJ dan Pembayaran</h1>
        <p className="text-xs text-muted-foreground mt-1">
          Pantau alur penerimaan SPJ, validasi, proses dokumen keuangan, hingga
          pembayaran selesai.
        </p>
      </div>
      <Stepper
        steps={steps}
        currentStep={stepperCurrentStep}
        activeSteps={activeStepIndices}
        completeCurrentStep={stepperCompleted}
        stepBadges={stepBadges}
      />
      {data.error && <Alert variant="error">Gagal memuat data SPJ.</Alert>}
      {!canValidateSpj && (
        <Alert variant="info" title="Akses Terbatas">
          Anda hanya dapat melihat hasil validasi SPJ untuk dokumen perjalanan
          yang berasal dari Nota Dinas yang mencantumkan Anda sebagai personil.
        </Alert>
      )}
      <TableContainer>
        <Table className="min-w-[1120px]">
          <TableHeader>
            <TableRow>
              <TableHead>Nomor SPT</TableHead>
              <TableHead>Pelaksana</TableHead>
              <TableHead>Tanggal Diterima</TableHead>
              <TableHead>Kelengkapan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Catatan Keuangan</TableHead>
              <TableHead>Dokumen</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleItems.map((item) => {
              const sptNomor = getSpjSptNumber(item);
              const sppdNomor = sppds.find((x) => x.id === item.sppdId)?.nomor;
              const pelaksanaNames = getSpjPelaksanaNames(item);

              return (
                <TableRow
                  key={item.id}
                  className={
                    pendingStepperItems.length > 0 &&
                    stepperFocusItem?.id === item.id
                      ? "bg-orange-50/45 transition-colors"
                      : undefined
                  }
                >
                  <TableCell className="font-mono font-bold">
                    <div className="flex flex-col">
                      <span className="text-foreground">{sptNomor}</span>
                      {sppdNomor && (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          SPPD: {sppdNomor}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="min-w-52 font-semibold">
                    {pelaksanaNames.length > 0 ? pelaksanaNames.join(", ") : "-"}
                  </TableCell>
                  <TableCell>{formatTableDate(item.tanggalDiterima)}</TableCell>
                <TableCell>
                  {Object.values(item.checklist).filter(Boolean).length}/4
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      isReturnedForCompletion(item)
                        ? "danger"
                        : statusTone(item.status)
                    }
                  >
                    {isReturnedForCompletion(item)
                      ? "SPJ Perlu Dilengkapi"
                      : item.status}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-72">
                  {item.catatan.trim() ? (
                    <p
                      className={
                        isReturnedForCompletion(item)
                          ? "text-xs font-semibold text-danger"
                          : "text-xs text-muted-foreground"
                      }
                    >
                      {item.catatan}
                    </p>
                  ) : (
                    <span className="text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {new Set(item.dokumen.map((document) => document.jenis)).size}
                  /4
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openValidation(item)}
                  >
                    <Eye className="w-4 h-4" />
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
            {!visibleItems.length && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground"
                >
                  Belum ada hasil validasi SPJ yang dapat Anda akses.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <Dialog
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        title="Pemeriksaan Kelengkapan SPJ"
        className="max-w-[96vw]"
      >
        <div className="max-h-[80vh] space-y-5 overflow-y-auto pr-1">
          {selected && (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs flex flex-wrap gap-x-6 gap-y-2">
              <div>
                <span className="text-muted-foreground block text-[10px]">Nomor SPT:</span>
                <span className="font-semibold text-foreground">{getSpjSptNumber(selected)}</span>
              </div>
              {selectedSppd?.nomor && (
                <div>
                  <span className="text-muted-foreground block text-[10px]">Nomor SPPD:</span>
                  <span className="font-semibold text-foreground">{selectedSppd.nomor}</span>
                </div>
              )}
              <div>
                <span className="text-muted-foreground block text-[10px]">Pelaksana:</span>
                <span className="font-semibold text-foreground">{getSpjPelaksanaNames(selected).join(", ") || "-"}</span>
              </div>
            </div>
          )}
          <Stepper
            steps={steps}
            currentStep={selected ? step(selected.status) : 0}
            completeCurrentStep={
              selected ? isCompletedStep(selected.status) : false
            }
          />
          {selected && isReturnedForCompletion(selected) && (
            <Alert variant="error" title="SPJ Perlu Dilengkapi">
              Catatan Unit Keuangan: {selected.catatan}
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-3">
            {Object.entries({
              laporan: "Laporan terverifikasi",
              sppd: "Dokumen SPPD",
              dokumentasi: "Dokumentasi kegiatan",
              tandaTangan: "Tanda tangan pelaksana",
            }).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 p-3 border border-border rounded-xl text-foreground"
              >
                <input
                  type="checkbox"
                  checked={checklist[key as keyof typeof checklist]}
                  disabled={validationLocked}
                  onChange={(e) =>
                    setChecklist((x) => ({ ...x, [key]: e.target.checked }))
                  }
                />{" "}
                {label}
              </label>
            ))}
          </div>
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-foreground">
                Realisasi Biaya Berdasarkan Bukti SPJ
              </h3>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Uang Harian mengikuti nilai Nota Dinas. Komponen lainnya diisi
                Unit Keuangan berdasarkan kuitansi, tiket, invoice, atau bukti
                pertanggungjawaban yang diterima.
              </p>
            </div>
            <Alert variant="info" title="Rincian Volume & Harga Satuan">
              Hanya komponen biaya yang tercantum pada lampiran Nota Dinas yang
              dimunculkan. Gunakan <strong>+ Tambah Penginapan</strong> bila
              menginap di lebih dari satu lokasi/hotel, serta rinci{" "}
              <strong>Tiket Pesawat Pergi &amp; Pulang</strong> agar Tanda
              Terima menampilkan volume dan harga satuan secara detail.
            </Alert>
            <div className="space-y-4">
              {realisasiBiaya.map((row) => {
                const pegawaiName =
                  pegawais.find((item) => item.id === row.pegawaiId)?.nama ??
                  "Pegawai tidak ditemukan";
                const showPenginapan = isColumnActiveForRow(row, "penginapan");
                const showTiket = isColumnActiveForRow(row, "tiketPesawat");
                const proposedPenginapan = getProposalLine(row, "penginapan");
                const proposedTiket = getProposalLine(row, "tiketPesawat");
                const activeSimpleFields = REALISASI_SIMPLE_FIELDS.filter(
                  (cfg) => isColumnActiveForRow(row, cfg.field),
                );
                const hasAnyComponent =
                  showPenginapan || showTiket || activeSimpleFields.length > 0;

                return (
                  <div
                    key={row.pegawaiId}
                    className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-4"
                  >
                    {/* Header Personel */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                      <div>
                        <p className="text-sm font-extrabold text-foreground">
                          {pegawaiName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          Uang Harian (dari Nota Dinas):{" "}
                          <span className="font-bold text-primary">
                            {formatRupiah(getDailyAllowance(row))}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <span className="block text-[10px] font-semibold uppercase text-muted-foreground">
                            Total Dibayar
                          </span>
                          <span className="text-sm font-black text-foreground tabular-nums">
                            {formatRupiah(getRealisasiTotal(row))}
                          </span>
                        </div>
                        <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs font-bold text-foreground">
                          <input
                            type="checkbox"
                            checked={row.diverifikasi}
                            disabled={validationLocked}
                            aria-label={`Tandai realisasi ${row.pegawaiId} sudah diperiksa`}
                            onChange={(event) =>
                              setRealisasiVerified(
                                row.pegawaiId,
                                event.target.checked,
                              )
                            }
                            className="h-4 w-4 rounded border-input text-primary"
                          />
                          <span>Sudah Diperiksa</span>
                        </label>
                      </div>
                    </div>

                    {!hasAnyComponent && (
                      <p className="text-xs text-muted-foreground italic">
                        Tidak ada komponen biaya tambahan (tiket pesawat,
                        transport bandara, transport harian, atau penginapan)
                        pada lampiran Nota Dinas personel ini.
                      </p>
                    )}

                    {/* Bagian Tiket Pesawat (Pergi & Pulang / Multi-rute) */}
                    {showTiket && (
                      <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase text-foreground">
                              Tiket Pesawat (Pergi &amp; Pulang)
                            </h4>
                            {proposedTiket && (
                              <p className="text-[10px] text-muted-foreground">
                                Usulan Nota Dinas: {proposedTiket.quantity}{" "}
                                {proposedTiket.unit} ×{" "}
                                {formatRupiah(proposedTiket.rate)} ={" "}
                                {formatRupiah(proposedTiket.subtotal)}
                              </p>
                            )}
                          </div>
                          {!validationLocked && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2.5 text-[11px]"
                              onClick={() =>
                                updateLineItems(
                                  row.pegawaiId,
                                  "tiketPesawatItems",
                                  "tiketPesawat",
                                  (items) => [
                                    ...items,
                                    {
                                      id: makeLineItemId("tiket"),
                                      label: "Tiket Pesawat Tambahan",
                                      volume: 1,
                                      satuan: 0,
                                    },
                                  ],
                                )
                              }
                            >
                              <Plus className="h-3 w-3" /> Tambah Tiket
                            </Button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {(row.tiketPesawatItems ?? []).map((item, idx, arr) => (
                            <div
                              key={item.id}
                              className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_92px_180px_130px_auto] sm:items-center"
                            >
                              <Input
                                value={item.label}
                                disabled={validationLocked}
                                placeholder="Contoh: Tiket Pesawat Pergi"
                                onChange={(e) =>
                                  updateLineItems(
                                    row.pegawaiId,
                                    "tiketPesawatItems",
                                    "tiketPesawat",
                                    (items) =>
                                      items.map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, label: e.target.value }
                                          : entry,
                                      ),
                                  )
                                }
                                className="h-9 text-xs bg-card"
                              />
                              <div className="relative">
                                <Input
                                  type="number"
                                  min={0}
                                  value={item.volume}
                                  disabled={validationLocked}
                                  onChange={(e) =>
                                    updateLineItems(
                                      row.pegawaiId,
                                      "tiketPesawatItems",
                                      "tiketPesawat",
                                      (items) =>
                                        items.map((entry) =>
                                          entry.id === item.id
                                            ? {
                                                ...entry,
                                                volume: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0,
                                                ),
                                              }
                                            : entry,
                                        ),
                                    )
                                  }
                                  className="h-9 pr-9 text-right text-xs font-bold bg-card"
                                />
                                <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-[10px] text-muted-foreground">
                                  x
                                </span>
                              </div>
                              <CurrencyInput
                                value={item.satuan}
                                hideZero={!validationLocked}
                                placeholder="Harga tiket"
                                disabled={validationLocked}
                                onValueChange={(val) =>
                                  updateLineItems(
                                    row.pegawaiId,
                                    "tiketPesawatItems",
                                    "tiketPesawat",
                                    (items) =>
                                      items.map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, satuan: val }
                                          : entry,
                                      ),
                                  )
                                }
                                className="h-9 text-right font-mono text-xs tabular-nums bg-card"
                              />
                              <div className="text-right text-xs font-bold text-foreground tabular-nums">
                                = {formatRupiah(item.volume * item.satuan)}
                              </div>
                              {!validationLocked && arr.length > 1 ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-danger hover:bg-danger/10"
                                  title={`Hapus baris tiket ${idx + 1}`}
                                  onClick={() =>
                                    updateLineItems(
                                      row.pegawaiId,
                                      "tiketPesawatItems",
                                      "tiketPesawat",
                                      (items) =>
                                        items.filter(
                                          (entry) => entry.id !== item.id,
                                        ),
                                    )
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              ) : (
                                <span className="hidden sm:block w-8" />
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="text-right text-[11px] font-bold text-primary tabular-nums">
                          Subtotal Tiket Pesawat: {formatRupiah(row.tiketPesawat)}
                        </div>
                      </div>
                    )}

                    {/* Bagian Penginapan (Multi-lokasi / Multi-baris) */}
                    {showPenginapan && (
                      <div className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h4 className="text-xs font-extrabold uppercase text-foreground">
                              Penginapan / Hotel
                            </h4>
                            {proposedPenginapan && (
                              <p className="text-[10px] text-muted-foreground">
                                Usulan Nota Dinas: {proposedPenginapan.quantity}{" "}
                                {proposedPenginapan.unit} ×{" "}
                                {formatRupiah(proposedPenginapan.rate)} ={" "}
                                {formatRupiah(proposedPenginapan.subtotal)}
                              </p>
                            )}
                          </div>
                          {!validationLocked && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 gap-1 px-2.5 text-[11px]"
                              onClick={() =>
                                updateLineItems(
                                  row.pegawaiId,
                                  "penginapanItems",
                                  "penginapan",
                                  (items) => [
                                    ...items,
                                    {
                                      id: makeLineItemId("penginapan"),
                                      label: `Penginapan ${items.length + 1}`,
                                      volume: 1,
                                      satuan: 0,
                                    },
                                  ],
                                )
                              }
                            >
                              <Plus className="h-3 w-3" /> Tambah Penginapan
                            </Button>
                          )}
                        </div>
                        <div className="space-y-2">
                          {(row.penginapanItems ?? []).map((item, idx, arr) => (
                            <div
                              key={item.id}
                              className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_92px_180px_130px_auto] sm:items-center"
                            >
                              <Input
                                value={item.label}
                                disabled={validationLocked}
                                placeholder="Contoh: Penginapan Hotel A"
                                onChange={(e) =>
                                  updateLineItems(
                                    row.pegawaiId,
                                    "penginapanItems",
                                    "penginapan",
                                    (items) =>
                                      items.map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, label: e.target.value }
                                          : entry,
                                      ),
                                  )
                                }
                                className="h-9 text-xs bg-card"
                              />
                              <div className="relative">
                                <Input
                                  type="number"
                                  min={0}
                                  value={item.volume}
                                  disabled={validationLocked}
                                  onChange={(e) =>
                                    updateLineItems(
                                      row.pegawaiId,
                                      "penginapanItems",
                                      "penginapan",
                                      (items) =>
                                        items.map((entry) =>
                                          entry.id === item.id
                                            ? {
                                                ...entry,
                                                volume: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0,
                                                ),
                                              }
                                            : entry,
                                        ),
                                    )
                                  }
                                  className="h-9 pr-11 text-right text-xs font-bold bg-card"
                                />
                                <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] text-muted-foreground">
                                  mlm
                                </span>
                              </div>
                              <CurrencyInput
                                value={item.satuan}
                                hideZero={!validationLocked}
                                placeholder="Tarif per malam"
                                disabled={validationLocked}
                                onValueChange={(val) =>
                                  updateLineItems(
                                    row.pegawaiId,
                                    "penginapanItems",
                                    "penginapan",
                                    (items) =>
                                      items.map((entry) =>
                                        entry.id === item.id
                                          ? { ...entry, satuan: val }
                                          : entry,
                                      ),
                                  )
                                }
                                className="h-9 text-right font-mono text-xs tabular-nums bg-card"
                              />
                              <div className="text-right text-xs font-bold text-foreground tabular-nums">
                                = {formatRupiah(item.volume * item.satuan)}
                              </div>
                              {!validationLocked && arr.length > 1 ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-danger hover:bg-danger/10"
                                  title={`Hapus baris penginapan ${idx + 1}`}
                                  onClick={() =>
                                    updateLineItems(
                                      row.pegawaiId,
                                      "penginapanItems",
                                      "penginapan",
                                      (items) =>
                                        items.filter(
                                          (entry) => entry.id !== item.id,
                                        ),
                                    )
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              ) : (
                                <span className="hidden sm:block w-8" />
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="text-right text-[11px] font-bold text-primary tabular-nums">
                          Subtotal Penginapan: {formatRupiah(row.penginapan)}
                        </div>
                      </div>
                    )}

                    {/* Bagian Transport Bandara Asal, Tujuan, dan Transport Harian */}
                    {activeSimpleFields.length > 0 && (
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {activeSimpleFields.map((cfg) => {
                          const proposed = getProposalLine(row, cfg.field);
                          const volume =
                            row[cfg.volumeField] ??
                            (proposed && proposed.quantity > 0
                              ? proposed.quantity
                              : cfg.defaultVolume);
                          const satuan =
                            row[cfg.satuanField] ??
                            (row[cfg.field] > 0
                              ? Math.round(
                                  row[cfg.field] / Math.max(1, volume),
                                )
                              : 0);
                          return (
                            <div
                              key={cfg.field}
                              className="space-y-2 rounded-xl border border-border/80 bg-muted/20 p-3"
                            >
                              <div>
                                <h4 className="text-xs font-extrabold uppercase text-foreground">
                                  {cfg.label}
                                </h4>
                                {proposed && (
                                  <p className="text-[10px] text-muted-foreground">
                                    Usulan Nota Dinas: {proposed.quantity}{" "}
                                    {proposed.unit} ×{" "}
                                    {formatRupiah(proposed.rate)} ={" "}
                                    {formatRupiah(proposed.subtotal)}
                                  </p>
                                )}
                              </div>
                              <div className="grid grid-cols-[88px_1fr] gap-2">
                                <div className="relative">
                                  <Input
                                    type="number"
                                    min={0}
                                    value={volume}
                                    disabled={validationLocked}
                                    onChange={(e) =>
                                      updateSimpleComponent(
                                        row.pegawaiId,
                                        cfg.field,
                                        cfg.volumeField,
                                        cfg.satuanField,
                                        Math.max(
                                          0,
                                          Number(e.target.value) || 0,
                                        ),
                                        satuan,
                                      )
                                    }
                                    className="h-9 pr-9 text-right text-xs font-bold bg-card"
                                  />
                                  <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px] text-muted-foreground">
                                    {cfg.unit === "hari" ? "hr" : "x"}
                                  </span>
                                </div>
                                <CurrencyInput
                                  value={satuan}
                                  hideZero={!validationLocked}
                                  placeholder="Tarif satuan"
                                  disabled={validationLocked}
                                  onValueChange={(val) =>
                                    updateSimpleComponent(
                                      row.pegawaiId,
                                      cfg.field,
                                      cfg.volumeField,
                                      cfg.satuanField,
                                      volume,
                                      val,
                                    )
                                  }
                                  className="h-9 text-right font-mono text-xs tabular-nums bg-card"
                                />
                              </div>
                              <div className="text-right text-[11px] font-bold text-primary tabular-nums">
                                Subtotal: {formatRupiah(volume * satuan)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              {realisasiBiaya.length === 0 && (
                <div className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Personel dan referensi Nota Dinas belum tersedia.
                </div>
              )}
            </div>
          </section>
          <label className="block space-y-1">
            <span className="font-bold text-foreground">
              Catatan Pemeriksaan
            </span>
            <Input
              value={catatan}
              disabled={validationLocked}
              onChange={(e) => setCatatan(e.target.value)}
            />
          </label>
          {canValidateSpj &&
          selected?.status !== "Proses Pembayaran" &&
          selected?.status !== "Pembayaran Selesai" ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => act("mulai")}>
                <ClipboardCheck className="w-4 h-4" /> Mulai Validasi
              </Button>
              <Button variant="destructive" onClick={() => act("revisi")}>
                Kembalikan untuk Dilengkapi
              </Button>
              <Button onClick={() => act("selesai")}>Validasi Selesai</Button>
            </div>
          ) : (
            <Alert variant="info">
              {selected?.status === "Proses Pembayaran" ||
              selected?.status === "Pembayaran Selesai"
                ? "Validasi telah dikunci karena proses pembayaran sudah dimulai."
                : "Mode lihat saja. Perubahan status validasi hanya dapat dilakukan oleh Unit Sub Bagian Keuangan."}
            </Alert>
          )}
        </div>
      </Dialog>
    </div>
  );
}
