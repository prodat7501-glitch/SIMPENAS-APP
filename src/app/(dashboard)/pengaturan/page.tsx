"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CornerDownRight, Edit3, Hash, RefreshCw, Save, X } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { LoadingOverlay } from "@/components/ui/loading-overlay";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useAuth } from "@/hooks/useAuth";
import {
  documentTypes,
  type DocumentType,
  type NumberHistory,
  type NumberStatus,
  type NumberingConfig,
} from "@/modules/pengaturan/penomoran.schema";
import { applyExistingNumberingService } from "@/modules/pengaturan/apply-existing-numbering.service";
import {
  formatDateDisplay,
  getLocalTodayIso,
  penomoranService,
} from "@/modules/pengaturan/penomoran.service";
import { usePenomoran } from "@/modules/pengaturan/usePenomoran";
import { notaDinasService } from "@/modules/nota-dinas/nota-dinas.service";
import { sptService } from "@/modules/spt/spt.service";
import { sppdService } from "@/modules/sppd/sppd.service";
import { SPPD_QUERY_KEY } from "@/modules/sppd/sppd.constants";
import { formatTableDateTime } from "@/lib/formatters";

type BookingForm = {
  documentType: DocumentType;
  date: string;
  sequence: string;
  bookedFor: string;
  note: string;
};

type InsertForm = {
  documentType: DocumentType;
  date: string;
  baseSequence: string;
  bookedFor: string;
  note: string;
};

const managedNumberTypes: DocumentType[] = [...documentTypes];
const insertDocumentTypes: DocumentType[] = ["Nota Dinas", "SPT", "SPPD"];
const today = () => getLocalTodayIso();

const getStatusVariant = (status?: NumberStatus) => {
  if (status === "Booking") return "warning";
  if (status === "Sisipan") return "info";
  if (status === "Dibatalkan") return "default";
  return "success";
};

const getStoredNumbersForType = (type: DocumentType): string[] => {
  if (type === "Nota Dinas") {
    return notaDinasService.getAll().map((item) => item.nomor);
  }
  if (type === "SPT") {
    return sptService.getAll().map((item) => item.nomor);
  }
  if (type === "SPPD") {
    return sppdService.getAllSync().map((item) => item.nomor);
  }
  return [];
};

export default function PengaturanPage() {
  const { user, hasPermission } = useAuth();
  const isAdmin = user?.role === "Administrator";
  const {
    configs,
    history,
    loading,
    syncing,
    error,
    save,
    refresh,
    syncFromServer,
    previewNext,
  } = usePenomoran();
  const [editing, setEditing] = useState<NumberingConfig | null>(null);
  const [editScrollTrigger, setEditScrollTrigger] = useState(0);
  const [historyScrollTrigger, setHistoryScrollTrigger] = useState(0);
  const [highlightedPanel, setHighlightedPanel] = useState<
    "edit" | "history" | null
  >(null);
  const editPanelRef = useRef<HTMLDivElement>(null);
  const editFirstInputRef = useRef<HTMLInputElement>(null);
  const historyPanelRef = useRef<HTMLDivElement>(null);
  const [configSaving, setConfigSaving] = useState(false);
  const [bookingSaving, setBookingSaving] = useState(false);
  const [insertSaving, setInsertSaving] = useState(false);
  const [booking, setBooking] = useState<BookingForm>({
    documentType: "SPT",
    date: today(),
    sequence: "",
    bookedFor: "",
    note: "",
  });
  const [insertForm, setInsertForm] = useState<InsertForm>({
    documentType: "Nota Dinas",
    date: today(),
    baseSequence: "",
    bookedFor: "",
    note: "",
  });
  const todayIso = today();
  const isBookingDateBackdated = Boolean(booking.date && booking.date < todayIso);
  const insertPreview = useMemo(() => {
    const seq = Number(insertForm.baseSequence);
    if (!insertForm.baseSequence || !Number.isInteger(seq) || seq <= 0) {
      return null;
    }
    return penomoranService.previewInsertNumber({
      documentType: insertForm.documentType,
      date: insertForm.date || todayIso,
      baseSequence: seq,
      persistedNumbers: getStoredNumbersForType(insertForm.documentType),
    });
  }, [
    insertForm.baseSequence,
    insertForm.date,
    insertForm.documentType,
    todayIso,
  ]);
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();
  const canUpdate = hasPermission("Pengaturan Penomoran", "U");

  // Auto-scroll, fokus input pertama, dan sorot panel Ubah Format HANYA saat tombol Ubah diklik
  useEffect(() => {
    if (editScrollTrigger === 0) return;
    let focusTimer: number | undefined;
    let clearTimer: number | undefined;
    const raf = window.requestAnimationFrame(() => {
      if (!editPanelRef.current) return;
      editPanelRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      setHighlightedPanel("edit");
      focusTimer = window.setTimeout(() => {
        editFirstInputRef.current?.focus({ preventScroll: true });
      }, 280);
      clearTimer = window.setTimeout(() => {
        setHighlightedPanel((current) => (current === "edit" ? null : current));
      }, 1800);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (focusTimer) window.clearTimeout(focusTimer);
      if (clearTimer) window.clearTimeout(clearTimer);
    };
  }, [editScrollTrigger]);

  // Auto-scroll ke tabel Riwayat dan Status Nomor setelah Booking/Sisipan berhasil
  useEffect(() => {
    if (historyScrollTrigger === 0) return;
    let clearTimer: number | undefined;
    const raf = window.requestAnimationFrame(() => {
      historyPanelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      setHighlightedPanel("history");
      clearTimer = window.setTimeout(() => {
        setHighlightedPanel((current) =>
          current === "history" ? null : current,
        );
      }, 1800);
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (clearTimer) window.clearTimeout(clearTimer);
    };
  }, [historyScrollTrigger]);
  const preview = useMemo(
    () => (editing ? previewNext(editing) : ""),
    [editing, previewNext],
  );
  const managedHistory = history.filter((item) =>
    managedNumberTypes.includes(item.documentType),
  );

  const handleApplyExistingNumbers = async () => {
    if (!canUpdate) return;
    const ok = await confirm({
      title: "Terapkan Format Penomoran",
      message:
        "Terapkan format nomor terbaru ke Nota Dinas, SPT, dan SPPD existing? Nomor lama akan diganti sesuai format saat ini (nomor sisipan desimal tetap dipertahankan sebagai sub-nomor).",
      variant: "warning",
      confirmText: "Ya, Terapkan",
    });
    if (!ok) return;
    try {
      const changes = applyExistingNumberingService.applySptAndSppd();
      addToast(
        `${changes.length} dokumen existing diperbarui dengan format nomor terbaru.`,
        "success",
      );
      refresh();
      void queryClient.invalidateQueries({ queryKey: SPPD_QUERY_KEY });
    } catch (e) {
      addToast(
        e instanceof Error
          ? e.message
          : "Gagal menerapkan format nomor ke dokumen existing.",
        "error",
      );
    }
  };

  const handleBookNumber = async () => {
    if (!canUpdate || bookingSaving) return;
    if (isBookingDateBackdated) {
      addToast(
        `Tanggal booking tidak boleh sebelum hari ini (${formatDateDisplay(todayIso)}). Pilih hari ini atau tanggal berikutnya.`,
        "error",
      );
      return;
    }
    setBookingSaving(true);
    const prevSnapshot = penomoranService.snapshotLocalState();
    try {
      const entry = penomoranService.bookNumber({
        documentType: booking.documentType,
        date: booking.date,
        sequence: booking.sequence ? Number(booking.sequence) : undefined,
        bookedFor: booking.bookedFor,
        note: booking.note,
      });
      const syncResult = await penomoranService.apiSyncHistoryEntries([entry]);
      if (!syncResult.synced) {
        penomoranService.restoreLocalState(prevSnapshot);
        refresh();
        addToast(
          `Booking dibatalkan karena gagal terhubung ke Google Sheet: ${syncResult.error || "Periksa koneksi."}. Silakan ulangi.`,
          "error",
        );
        return;
      }
      addToast(
        `Nomor ${entry.number} berhasil dibooking & langsung tersimpan di Google Sheet.`,
        "success",
      );
      setBooking((current) => ({
        ...current,
        sequence: "",
        bookedFor: "",
        note: "",
      }));
      refresh();
      setHistoryScrollTrigger((count) => count + 1);
    } catch (e) {
      penomoranService.restoreLocalState(prevSnapshot);
      refresh();
      addToast(e instanceof Error ? e.message : "Booking nomor gagal", "error");
    } finally {
      setBookingSaving(false);
    }
  };

  const handleInsertNumber = async () => {
    if (!isAdmin || insertSaving) return;
    setInsertSaving(true);
    const prevSnapshot = penomoranService.snapshotLocalState();
    try {
      const entry = penomoranService.insertDecimalNumber({
        documentType: insertForm.documentType,
        date: insertForm.date,
        baseSequence: Number(insertForm.baseSequence),
        bookedFor: insertForm.bookedFor,
        note: insertForm.note,
        isAdmin,
        persistedNumbers: getStoredNumbersForType(insertForm.documentType),
      });
      const syncResult = await penomoranService.apiSyncHistoryEntries([entry]);
      if (!syncResult.synced) {
        penomoranService.restoreLocalState(prevSnapshot);
        refresh();
        addToast(
          `Nomor sisipan dibatalkan karena gagal terhubung ke Google Sheet: ${syncResult.error || "Periksa koneksi."}. Silakan ulangi.`,
          "error",
        );
        return;
      }
      addToast(
        `Nomor sisipan ${entry.number} diterbitkan & langsung tersimpan di Google Sheet.`,
        "success",
      );
      setInsertForm((current) => ({
        ...current,
        baseSequence: "",
        bookedFor: "",
        note: "",
      }));
      refresh();
      setHistoryScrollTrigger((count) => count + 1);
    } catch (e) {
      penomoranService.restoreLocalState(prevSnapshot);
      refresh();
      addToast(
        e instanceof Error ? e.message : "Gagal menerbitkan nomor sisipan",
        "error",
      );
    } finally {
      setInsertSaving(false);
    }
  };

  const handleCancelBooking = async (item: NumberHistory) => {
    if (!canUpdate) return;
    const label = item.status === "Sisipan" ? "Nomor Sisipan" : "Booking Nomor";
    const ok = await confirm({
      title: `Batalkan ${label}`,
      message: `Batalkan ${label.toLowerCase()} ${item.number}?`,
      variant: "warning",
      confirmText: "Ya, Batalkan",
    });
    if (!ok) return;
    const prevSnapshot = penomoranService.snapshotLocalState();
    try {
      const cancelled = penomoranService.cancelBooking(
        item.id,
        `${label} dibatalkan oleh Administrator.`,
      );
      const syncResult = await penomoranService.apiSyncHistoryEntries([
        cancelled,
      ]);
      if (!syncResult.synced) {
        penomoranService.restoreLocalState(prevSnapshot);
        refresh();
        addToast(
          `Pembatalan gagal dikirim ke Google Sheet: ${syncResult.error || "Periksa koneksi."}. Silakan ulangi.`,
          "error",
        );
        return;
      }
      refresh();
      addToast(
        `${label} ${item.number} dibatalkan & langsung tersimpan di Google Sheet.`,
        "success",
      );
    } catch (e) {
      penomoranService.restoreLocalState(prevSnapshot);
      refresh();
      addToast(
        e instanceof Error ? e.message : `Gagal membatalkan ${label.toLowerCase()}`,
        "error",
      );
    }
  };

  const handleSyncNow = async () => {
    const result = await syncFromServer();
    if (result.synced) {
      const expiredMsg = result.expiredCount
        ? ` ${result.expiredCount} booking lewat tanggal otomatis dibatalkan.`
        : "";
      addToast(
        `Data penomoran tersinkron dengan Google Sheet.${expiredMsg}`,
        "success",
      );
    } else {
      addToast(
        `Gagal menyinkronkan ke Google Sheet: ${result.error || "Periksa koneksi."}`,
        "warning",
      );
    }
  };

  if (!hasPermission("Pengaturan Penomoran", "R"))
    return (
      <Alert variant="error" title="Akses Ditolak">
        Anda tidak memiliki izin Pengaturan Penomoran.
      </Alert>
    );
  if (loading)
    return <LoadingOverlay isOpen message="Memuat pengaturan penomoran..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 className="text-xl font-extrabold">Pengaturan Penomoran</h1>
          <p className="text-xs text-muted-foreground">
            Master format, running number, booking, dan pengembalian nomor
            dokumen resmi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={syncing}
            onClick={() => void handleSyncNow()}
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />{" "}
            {syncing ? "Menyinkronkan..." : "Sinkron Google Sheet"}
          </Button>
          {canUpdate && (
            <Button variant="outline" onClick={handleApplyExistingNumbers}>
              <RefreshCw className="h-4 w-4" /> Terapkan ke Dokumen Existing
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="error" title="Gagal Memuat">
          {error}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {configs.map((item) => {
          const isCardEditing = editing?.documentType === item.documentType;
          return (
            <Card
              key={item.documentType}
              className={
                isCardEditing
                  ? "border-primary ring-2 ring-primary/25 transition-all"
                  : "transition-all"
              }
            >
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Hash className="h-4 w-4" />
                  {item.documentType}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p>
                  <span className="text-muted-foreground">Format</span>
                  <br />
                  <code className="break-all">{item.format}</code>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <p>
                    <span className="text-muted-foreground">
                      Nomor Berikutnya
                    </span>
                    <br />
                    <b>{item.runningNumber}</b>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Tahun</span>
                    <br />
                    <b>{item.year}</b>
                  </p>
                </div>
                <p className="rounded bg-muted p-2">
                  <span className="text-muted-foreground">
                    Nomor yang akan diterbitkan
                  </span>
                  <br />
                  <b>{previewNext(item)}</b>
                </p>
                {canUpdate && (
                  <Button
                    variant={isCardEditing ? "default" : "outline"}
                    className="w-full"
                    onClick={() => {
                      setEditing({ ...item });
                      setEditScrollTrigger((count) => count + 1);
                    }}
                  >
                    <Edit3 className="h-4 w-4" />{" "}
                    {isCardEditing ? "Sedang Diubah" : "Ubah"}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {editing && (
        <div ref={editPanelRef} className="scroll-mt-4">
          <Card
            className={
              highlightedPanel === "edit"
                ? "border-primary ring-4 ring-primary/20 shadow-lg transition-all duration-300"
                : "border-primary/60 shadow-md transition-all duration-300"
            }
          >
            <CardHeader>
              <CardTitle className="text-sm text-primary">
                Ubah Format {editing.documentType}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Field label="Format">
                <Input
                  ref={editFirstInputRef}
                  value={editing.format}
                  onChange={(e) =>
                    setEditing({ ...editing, format: e.target.value })
                  }
                />
              </Field>
              <Field label="Prefix">
                <Input
                  value={editing.prefix}
                  onChange={(e) =>
                    setEditing({ ...editing, prefix: e.target.value })
                  }
                />
              </Field>
              <Field label="Suffix">
                <Input
                  value={editing.suffix}
                  onChange={(e) =>
                    setEditing({ ...editing, suffix: e.target.value })
                  }
                />
              </Field>
              <Field label="Tahun">
                <Input
                  type="number"
                  value={editing.year}
                  onChange={(e) =>
                    setEditing({ ...editing, year: Number(e.target.value) })
                  }
                />
              </Field>
              <Field label="Nomor Berikutnya">
                <div className="space-y-1">
                  <Input
                    type="number"
                    min={1}
                    value={editing.runningNumber}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        runningNumber: Number(e.target.value),
                      })
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Nilai 1 menerbitkan 001. Setelah dipakai, sistem otomatis
                    melanjutkan ke 002 dan seterusnya.
                  </p>
                </div>
              </Field>
              <Field label="Jumlah Digit">
                <Input
                  type="number"
                  min={1}
                  max={8}
                  value={editing.padding}
                  onChange={(e) =>
                    setEditing({ ...editing, padding: Number(e.target.value) })
                  }
                />
              </Field>
              <div className="rounded bg-muted p-3 text-sm md:col-span-2">
                <span className="text-muted-foreground">
                  Nomor yang benar-benar akan diterbitkan:
                </span>{" "}
                <b>{preview}</b>
                <p className="mt-1 text-xs text-muted-foreground">
                  Riwayat Booking tetap dipertahankan dan akan dilewati otomatis.
                  Riwayat Terpakai tanpa dokumen sumber direkonsiliasi saat
                  pengaturan jenis dokumen yang didukung disimpan.
                </p>
              </div>
              <div className="flex gap-2 md:col-span-2">
                <Button
                  disabled={configSaving}
                  onClick={() => {
                    void (async () => {
                      setConfigSaving(true);
                      const prevSnapshot = penomoranService.snapshotLocalState();
                      try {
                        const result = save(editing);
                        const actualNumber = previewNext(result.config);
                        const syncRes = await penomoranService.apiSyncConfigs([
                          result.config,
                        ]);
                        if (!syncRes.synced) {
                          penomoranService.restoreLocalState(prevSnapshot);
                          refresh();
                          addToast(
                            `Gagal menyimpan format ke Google Sheet: ${syncRes.error || "Periksa koneksi."}. Perubahan dibatalkan agar tetap real-time — silakan ulangi.`,
                            "error",
                          );
                          return;
                        }
                        setEditing(null);
                        addToast(
                          `Pengaturan disimpan & tersinkron ke Google Sheet. Nomor berikutnya: ${actualNumber}.${
                            result.reconciledCount
                              ? ` ${result.reconciledCount} riwayat Terpakai tanpa dokumen dibatalkan.`
                              : ""
                          }`,
                          "success",
                        );
                      } catch (e) {
                        penomoranService.restoreLocalState(prevSnapshot);
                        refresh();
                        addToast(
                          e instanceof Error ? e.message : "Data tidak valid",
                          "error",
                        );
                      } finally {
                        setConfigSaving(false);
                      }
                    })();
                  }}
                >
                  <Save className="h-4 w-4" />{" "}
                  {configSaving ? "Menyimpan..." : "Simpan"}
                </Button>
                <Button variant="outline" onClick={() => setEditing(null)}>
                  <X className="h-4 w-4" /> Batal
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {!configs.length && !error && (
        <EmptyState
          title="Pengaturan belum tersedia"
          description="Belum ada jenis dokumen yang dikonfigurasi."
        />
      )}

      {canUpdate && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Kelola Nomor Admin - Seluruh Dokumen Bernomor
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-5">
              <Field label="Jenis Dokumen">
                <Select
                  value={booking.documentType}
                  onChange={(e) =>
                    setBooking({
                      ...booking,
                      documentType: e.target.value as DocumentType,
                    })
                  }
                >
                  {managedNumberTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tanggal Nomor">
                <Input
                  type="date"
                  min={todayIso}
                  value={booking.date}
                  onChange={(e) =>
                    setBooking({ ...booking, date: e.target.value })
                  }
                />
              </Field>
              <Field label="Nomor Urut">
                <Input
                  type="number"
                  min={1}
                  placeholder="Kosong = otomatis"
                  value={booking.sequence}
                  onChange={(e) =>
                    setBooking({ ...booking, sequence: e.target.value })
                  }
                />
              </Field>
              <Field label="Dibooking Untuk">
                <Input
                  placeholder="Contoh: Si A"
                  value={booking.bookedFor}
                  onChange={(e) =>
                    setBooking({ ...booking, bookedFor: e.target.value })
                  }
                />
              </Field>
              <Field label="Catatan">
                <Input
                  placeholder="Keperluan booking"
                  value={booking.note}
                  onChange={(e) =>
                    setBooking({ ...booking, note: e.target.value })
                  }
                />
              </Field>
            </div>
            {isBookingDateBackdated && (
              <Alert variant="warning" title="Tanggal Booking Tidak Diperbolehkan">
                Booking nomor hanya dapat dilakukan untuk{" "}
                <b>hari ini ({formatDateDisplay(todayIso)}) ke atas</b>. Anda
                tidak dapat memilih tanggal yang sudah lewat (
                {formatDateDisplay(booking.date)}).
              </Alert>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted p-3 text-xs">
              <div className="space-y-1">
                <p>
                  Booking berlaku untuk tanggal <b>hari ini ke atas</b> dan
                  langsung disinkronkan ke <b>Google Sheet</b> saat disimpan.
                </p>
                <p className="text-muted-foreground">
                  Nomor kosong sebelum nomor booking tetap diambil berurutan
                  (mis. 4, 5, 6), dan nomor booking yang tidak dipakai hingga
                  tanggalnya lewat akan <b>dibatalkan otomatis</b> agar kembali
                  tersedia.
                </p>
              </div>
              <Button
                disabled={bookingSaving || isBookingDateBackdated}
                onClick={() => void handleBookNumber()}
              >
                <Save className="h-4 w-4" />{" "}
                {bookingSaving
                  ? "Menyimpan & Sinkron..."
                  : "Booking Nomor"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <Card className="border-violet-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-violet-900">
              <CornerDownRight className="h-4 w-4 text-violet-700" />
              Sisipkan Nomor Dokumen (Format Desimal — Khusus Admin)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-5">
              <Field label="Jenis Dokumen">
                <Select
                  value={insertForm.documentType}
                  onChange={(e) =>
                    setInsertForm({
                      ...insertForm,
                      documentType: e.target.value as DocumentType,
                    })
                  }
                >
                  {insertDocumentTypes.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Tanggal Dokumen">
                <Input
                  type="date"
                  value={insertForm.date}
                  onChange={(e) =>
                    setInsertForm({ ...insertForm, date: e.target.value })
                  }
                />
              </Field>
              <Field label="Nomor Induk (Dasar)">
                <Input
                  type="number"
                  min={1}
                  placeholder="Contoh: 20"
                  value={insertForm.baseSequence}
                  onChange={(e) =>
                    setInsertForm({
                      ...insertForm,
                      baseSequence: e.target.value,
                    })
                  }
                />
              </Field>
              <Field label="Untuk Pegawai / Kasubbag">
                <Input
                  placeholder="Opsional: nama penerima"
                  value={insertForm.bookedFor}
                  onChange={(e) =>
                    setInsertForm({ ...insertForm, bookedFor: e.target.value })
                  }
                />
              </Field>
              <Field label="Alasan Sisipan (Wajib)">
                <Input
                  placeholder="Mis. Perjalanan dinas mendadak"
                  value={insertForm.note}
                  onChange={(e) =>
                    setInsertForm({ ...insertForm, note: e.target.value })
                  }
                />
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-xs text-violet-950">
              <div className="space-y-1">
                <p>
                  {insertPreview ? (
                    <>
                      Nomor sisipan yang akan diterbitkan:{" "}
                      <b className="font-mono text-sm text-violet-900">
                        {insertPreview.number}
                      </b>
                    </>
                  ) : (
                    <>
                      Isi <b>Nomor Induk</b> (contoh: <b>20</b>) untuk melihat
                      pratinjau format desimal otomatis (<b>020.1</b>,{" "}
                      <b>020.2</b>, dst.).
                    </>
                  )}
                </p>
                <p className="text-[11px] text-violet-800">
                  Khusus perjalanan dinas mendadak/susulan. Tidak menggeser
                  nomor yang sudah terbit dan tidak mengubah <b>Nomor Berikutnya</b>.
                  Tidak kedaluwarsa otomatis dan langsung tersinkron ke{" "}
                  <b>Google Sheet</b>.
                </p>
              </div>
              <Button
                disabled={
                  insertSaving ||
                  !insertPreview ||
                  insertForm.note.trim().length < 5
                }
                onClick={() => void handleInsertNumber()}
              >
                <CornerDownRight className="h-4 w-4" />{" "}
                {insertSaving
                  ? "Menyimpan & Sinkron..."
                  : "Sisipkan Nomor"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div ref={historyPanelRef} className="scroll-mt-4">
        <Card
          className={
            highlightedPanel === "history"
              ? "border-primary ring-4 ring-primary/20 shadow-lg transition-all duration-300"
              : "transition-all duration-300"
          }
        >
          <CardHeader>
            <CardTitle className="text-sm">Riwayat dan Status Nomor</CardTitle>
          </CardHeader>
          <CardContent>
            {!history.length ? (
              <EmptyState
                title="Belum ada riwayat"
                description="Riwayat akan muncul setelah tombol Ambil Nomor atau Booking Nomor digunakan."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b">
                      <th className="p-3">Dokumen</th>
                      <th className="p-3">Nomor</th>
                      <th className="p-3">Urut</th>
                      <th className="p-3">Tgl Target / Dok</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Peruntukan</th>
                      <th className="p-3">Catatan / Alasan</th>
                      <th className="p-3">Waktu</th>
                      {canUpdate && <th className="p-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {managedHistory.map((row) => (
                      <tr className="border-b" key={row.id}>
                        <td className="p-3">{row.documentType}</td>
                        <td className="p-3 font-medium">{row.number}</td>
                        <td className="p-3">
                          {row.subSequence
                            ? `${row.sequence}.${row.subSequence}`
                            : row.sequence}
                        </td>
                        <td className="p-3">
                          {row.bookingDate
                            ? formatDateDisplay(row.bookingDate)
                            : "-"}
                        </td>
                        <td className="p-3">
                          <Badge variant={getStatusVariant(row.status)}>
                            {row.status ?? "Terpakai"}
                          </Badge>
                        </td>
                        <td className="p-3">{row.bookedFor ?? "-"}</td>
                        <td className="p-3">{row.note ?? "-"}</td>
                        <td className="p-3">
                          {formatTableDateTime(row.updatedAt ?? row.createdAt)}
                        </td>
                        {canUpdate && (
                          <td className="p-3 text-right">
                            {row.status === "Booking" ||
                              row.status === "Sisipan" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCancelBooking(row)}
                              >
                                Batalkan
                              </Button>
                            ) : (
                              <span className="text-muted-foreground">-</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="space-y-1 text-xs">
      <span className="font-bold">{label}</span>
      {children}
    </label>
  );
}
