"use client";

import React, { useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { userAccountService } from "@/modules/user-account/user-account.service";
import { useNotaDinas } from "@/modules/nota-dinas/useNotaDinas";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { sortByPegawaiOrder } from "@/modules/pegawai/pegawai-order";
import { useJabatan } from "@/modules/jabatan/useJabatan";
import { usePenandatangan } from "@/modules/penandatangan/usePenandatangan";
import { useSbm } from "@/modules/sbm/useSbm";
import { useSpt } from "@/modules/spt/useSpt";
import { useSppd } from "@/modules/sppd/useSppd";
import { useDipa } from "@/modules/dipa/useDipa";
import { NotaDinasTable } from "@/modules/nota-dinas/components/NotaDinasTable";
import { NotaDinasForm } from "@/modules/nota-dinas/components/NotaDinasForm";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ExportDataButton } from "@/components/ui/export-data-button";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Plus, X, FileDiff, History, Printer } from "lucide-react";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import {
  NotaDinas,
  type NotaDinasRevision,
} from "@/modules/nota-dinas/nota-dinas.schema";
import {
  getLampiranCostLines,
  type LampiranCostLine,
} from "@/modules/nota-dinas/nota-dinas-calculation";
import type { NotaDinasTravelConflict } from "@/modules/nota-dinas/nota-dinas.service";
import { getDipaBudgetAvailability } from "@/modules/nota-dinas/nota-dinas-budget";
import {
  TemplateFooter,
  TemplateHeader,
  useTemplateDocumentStyle,
} from "@/components/document/DocumentTemplate";
import { PrintExportActions } from "@/components/ui/print-export-actions";
import { PrintPageSetup } from "@/components/ui/print-preview";
import { useActivityStore } from "@/stores/activity.store";
import { useNotificationStore } from "@/stores/notification.store";
import {
  getNotaDinasApprovalDestination,
  isKasubbagSigner,
  isPenandatanganAvailable,
  resolveNotaDinasApprover,
  snapshotToPenandatangan,
} from "@/modules/penandatangan/penandatangan.service";

const formatTanggal = (value: string) => {
  const parts = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const date = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
};

const normalizeName = (value: unknown) =>
  String(value || "").trim().toLocaleLowerCase("id-ID");

const normalizeNip = (value: unknown) =>
  String(value || "").replace(/\D/g, "");

const getPrintableCostColumns = (item: NotaDinas): LampiranCostLine[] => {
  const columns = new Map<LampiranCostLine["key"], LampiranCostLine>();
  const list = Array.isArray(item.lampiran) ? item.lampiran : [];
  list.forEach((row) => {
    if (row && typeof row === "object") {
      getLampiranCostLines(row, item.jenis).forEach((line) => {
        if (line && line.subtotal > 0 && !columns.has(line.key)) {
          columns.set(line.key, line);
        }
      });
    }
  });
  return Array.from(columns.values());
};

export default function NotaDinasPage() {
  const { user, hasPermission } = useAuth();
  const {
    items,
    add,
    update,
    remove,
    generateNomor,
    releaseNomor,
    findTravelConflicts,
  } = useNotaDinas();
  const { items: pegawais } = usePegawai();
  const { items: jabatans } = useJabatan();
  const { items: penandatangans } = usePenandatangan();
  const { items: sbms } = useSbm();
  const { items: spts } = useSpt();
  const { items: sppds } = useSppd();
  const { items: dipas } = useDipa();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const addActivity = useActivityStore((state) => state.add);
  const addNotification = useNotificationStore(
    (state) => state.addNotification,
  );
  const templateStyle = useTemplateDocumentStyle();

  const normalizedUserName = user?.name ? normalizeName(user.name) : "";
  const normalizedUserLoginName = user?.username
    ? user.username.toLowerCase().trim()
    : "";

  // Ambil data akun pengguna tersimpan untuk menghubungkan session dengan Master Pegawai
  const userAccounts = useMemo(() => userAccountService.getAll(), []);
  const matchedUserAccount = useMemo(() => {
    if (!user) return null;
    const userLogin = String(user.username || "").toLowerCase().trim();
    return (
      userAccounts.find((acc) => acc.id === user.id) ??
      userAccounts.find(
        (acc) =>
          acc.username &&
          acc.username.toLowerCase().trim() === userLogin,
      ) ??
      null
    );
  }, [user, userAccounts]);

  const effectivePegawaiId = user?.pegawaiId || matchedUserAccount?.pegawaiId;

  // Cek apakah akun yang sedang login adalah Kasubbag / Sub Bagian Keuangan
  const isUserKasubbagRole =
    user?.role === "Sub Bagian Keuangan" ||
    isKasubbagSigner(user?.role || "") ||
    isKasubbagSigner(user?.username || "") ||
    isKasubbagSigner(user?.name || "") ||
    isKasubbagSigner(matchedUserAccount?.role || "") ||
    isKasubbagSigner(matchedUserAccount?.name || "");

  const currentPegawai = useMemo(() => {
    if (effectivePegawaiId) {
      const found = pegawais.find((p) => p.id === effectivePegawaiId);
      if (found) return found;
    }
    if (normalizedUserName) {
      const found = pegawais.find(
        (p) => normalizeName(p.nama) === normalizedUserName,
      );
      if (found) return found;
    }
    if (normalizedUserLoginName) {
      const found = pegawais.find((p) => {
        const pNip = normalizeNip(p.nip);
        const pNama = (p.nama || "").toLowerCase();
        return (
          (pNip && pNip === normalizedUserLoginName) ||
          pNama.includes(normalizedUserLoginName) ||
          normalizedUserLoginName.includes(pNama)
        );
      });
      if (found) return found;
    }
    // Jika login sebagai Kasubbag, cari pegawai yang memiliki jabatan Kasubbag
    if (isUserKasubbagRole) {
      const found = pegawais.find((p) => {
        const jab = jabatans.find((j) => j.id === p.jabatanId)?.nama || "";
        return isKasubbagSigner(jab);
      });
      if (found) return found;
    }
    return null;
  }, [
    effectivePegawaiId,
    normalizedUserName,
    normalizedUserLoginName,
    isUserKasubbagRole,
    pegawais,
    jabatans,
  ]);

  const currentPegawaiNip = normalizeNip(currentPegawai?.nip ?? "");
  const currentPegawaiJabatan = currentPegawai?.jabatanId
    ? jabatans.find((j) => j.id === currentPegawai.jabatanId)?.nama || ""
    : "";

  const isUserKasubbag =
    isUserKasubbagRole ||
    isKasubbagSigner(currentPegawaiJabatan) ||
    isKasubbagSigner(currentPegawai?.nama || "");

  // Daftar seluruh pejabat penandatangan Kasubbag aktif
  const kasubbagPenandatangans = useMemo(() => {
    return penandatangans.filter((item) => {
      const signerIdentity = `${item.jabatanPenandatangan || ""} ${item.peran || ""}`;
      return (
        isKasubbagSigner(signerIdentity) &&
        (item.status === "Aktif" || !item.status)
      );
    });
  }, [penandatangans]);

  const currentNotaDinasPenandatangan = useMemo(() => {
    if (kasubbagPenandatangans.length === 0) return null;

    // 1. Cocokkan ID Pegawai secara tepat
    const targetPegId = currentPegawai?.id || effectivePegawaiId;
    if (targetPegId) {
      const matched = kasubbagPenandatangans.find(
        (item) => item.pegawaiId && item.pegawaiId === targetPegId,
      );
      if (matched) return matched;
    }

    // 2. Cocokkan NIP pejabat
    if (currentPegawaiNip) {
      const matched = kasubbagPenandatangans.find(
        (item) => normalizeNip(item.nip) === currentPegawaiNip,
      );
      if (matched) return matched;
    }

    // 3. Cocokkan Nama pejabat
    if (normalizedUserName) {
      const matched = kasubbagPenandatangans.find((item) => {
        const signName = normalizeName(item.nama);
        return (
          signName === normalizedUserName ||
          signName.includes(normalizedUserName) ||
          normalizedUserName.includes(signName)
        );
      });
      if (matched) return matched;
    }

    if (currentPegawai?.nama) {
      const pName = normalizeName(currentPegawai.nama);
      const matched = kasubbagPenandatangans.find((item) => {
        const signName = normalizeName(item.nama);
        return (
          signName === pName ||
          signName.includes(pName) ||
          pName.includes(signName)
        );
      });
      if (matched) return matched;
    }

    // 4. Jika pengguna yang login adalah akun Kasubbag / Sub Bagian Keuangan / Administrator:
    // Hubungkan secara otomatis ke Pejabat Penandatangan Kasubbag yang terdaftar
    if (isUserKasubbag || user?.role === "Administrator" || user?.role === "Supervisor") {
      if (currentPegawaiJabatan) {
        const matched = kasubbagPenandatangans.find((item) => {
          const j1 = normalizeName(item.jabatanPenandatangan);
          const j2 = normalizeName(currentPegawaiJabatan);
          return j1.includes(j2) || j2.includes(j1);
        });
        if (matched) return matched;
      }
      return kasubbagPenandatangans[0];
    }

    return kasubbagPenandatangans[0] || null;
  }, [
    kasubbagPenandatangans,
    currentPegawai,
    effectivePegawaiId,
    currentPegawaiNip,
    normalizedUserName,
    isUserKasubbag,
    user?.role,
    currentPegawaiJabatan,
  ]);

  const defaultPengirimJabatan =
    jabatans.find((jabatan) => jabatan.id === currentPegawai?.jabatanId)
      ?.nama ??
    (currentNotaDinasPenandatangan?.jabatanPenandatangan || "");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<NotaDinas | null>(null);
  const [previewItem, setPreviewItem] = useState<NotaDinas | null>(null);
  const [previewRevisionLabel, setPreviewRevisionLabel] = useState<
    string | null
  >(null);
  const [pendingNumber, setPendingNumber] = useState<string | null>(null);
  const [addendumTarget, setAddendumTarget] = useState<NotaDinas | null>(null);
  const [addendumReason, setAddendumReason] = useState("");
  const [pendingAddendum, setPendingAddendum] = useState<{
    source: NotaDinas;
    reason: string;
  } | null>(null);
  const [historyItem, setHistoryItem] = useState<NotaDinas | null>(null);

  // RBAC checks
  const canRead = hasPermission("Nota Dinas", "R");
  const canCreate = hasPermission("Nota Dinas", "C");
  const canUpdate = hasPermission("Nota Dinas", "U");
  const canDelete = hasPermission("Nota Dinas", "D");

  if (!canRead) {
    return (
      <div className="p-6">
        <Alert variant="error" title="Akses Ditolak">
          Anda tidak memiliki izin untuk mengakses halaman transaksi Nota Dinas.
        </Alert>
      </div>
    );
  }

  const handleEdit = (item: NotaDinas) => {
    if (!canUpdate) {
      addToast("Anda tidak memiliki izin untuk memperbarui data", "error");
      return;
    }
    const ownerPegawaiId = item.createdByPegawaiId;
    const isOwner =
      user?.role === "Administrator" ||
      (Boolean(currentPegawai?.id) && ownerPegawaiId === currentPegawai?.id) ||
      (Boolean(effectivePegawaiId) && ownerPegawaiId === effectivePegawaiId) ||
      item.penandatanganId === currentNotaDinasPenandatangan?.id ||
      (!ownerPegawaiId &&
        item.penandatanganId === currentNotaDinasPenandatangan?.id);
    if (!isOwner) {
      addToast(
        "Nota Dinas hanya dapat diperbaiki oleh Kasubbag pembuatnya.",
        "error",
      );
      return;
    }
    setEditingItem(item);
    setPendingAddendum(null);
    setPendingNumber(null);
    setModalOpen(true);
  };

  const handleOpenAddendum = (item: NotaDinas) => {
    if (!canUpdate) {
      addToast("Anda tidak memiliki izin untuk mengajukan perubahan", "error");
      return;
    }
    setAddendumTarget(item);
    setAddendumReason("");
  };

  const handleConfirmAddendum = () => {
    if (!addendumTarget) return;
    const reason = addendumReason.trim();
    if (reason.length < 5) {
      addToast(
        "Alasan perubahan / addendum wajib diisi minimal 5 karakter.",
        "error",
      );
      return;
    }
    setPendingAddendum({ source: addendumTarget, reason });
    setEditingItem({
      ...addendumTarget,
      status: "Menunggu Approval",
    });
    setAddendumTarget(null);
    setPendingNumber(null);
    setModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) {
      addToast("Hanya Administrator yang dapat menghapus Nota Dinas", "error");
      return;
    }
    const isConfirmed = await confirm({
      title: "Hapus Transaksi Nota Dinas",
      message: "Apakah Anda yakin ingin menghapus transaksi Nota Dinas ini? Tindakan ini bersifat permanen.",
      variant: "danger",
      confirmText: "Ya, Hapus Data",
    });
    if (isConfirmed) {
      try {
        await remove(id);
        addToast("Nota Dinas berhasil dihapus dari server backend.", "success");
      } catch (e) {
        addToast(
          e instanceof Error
            ? e.message
            : "Gagal menghapus Nota Dinas dari server backend. Silakan ulangi.",
          "error",
        );
      }
    }
  };

  const handleFormSubmit = async (data: Omit<NotaDinas, "id">) => {
    // Hard guard: blokir simpan (termasuk status Draft) bila ada personel bentrok dengan ND yang sudah disetujui
    const submitConflicts = (data.lampiran || []).flatMap((item) =>
      findTravelConflicts({
        pegawaiId: item.pegawaiId,
        tanggalBerangkat: data.tanggalBerangkat,
        tanggalKembali: data.tanggalKembali,
        excludeNotaDinasId: editingItem?.id,
        includePending: false,
        spts,
        sppds,
      }),
    );
    if (submitConflicts.length > 0) {
      handleTravelConflictsDetected(submitConflicts);
      const first = submitConflicts[0];
      const conflictPegawai =
        pegawais.find((p) => p.id === first.pegawaiId)?.nama || "Personel";
      addToast(
        `Tidak dapat menyimpan: ${conflictPegawai} sudah ditugaskan pada Nota Dinas ${first.nomorNotaDinas} (${formatTanggal(first.tanggalBerangkat)} s.d. ${formatTanggal(first.tanggalKembali)}).`,
        "error",
      );
      return;
    }

    const authoritativePenandatanganId =
      data.penandatanganId ||
      editingItem?.penandatanganId ||
      currentNotaDinasPenandatangan?.id ||
      kasubbagPenandatangans[0]?.id;
    if (!authoritativePenandatanganId) {
      addToast(
        "Belum ada data Pejabat Kasubbag aktif di Master Penandatangan",
        "error",
      );
      return;
    }
    const isAddendum = Boolean(
      pendingAddendum &&
      editingItem?.id &&
      pendingAddendum.source.id === editingItem.id,
    );
    const prevRevisionList = editingItem?.riwayatRevisi ?? [];
    const nextRevisionVersion =
      (editingItem?.versiRevisi ?? prevRevisionList.length) + 1;
    const revisionEntry: NotaDinasRevision | null = isAddendum && pendingAddendum
      ? {
        versi: nextRevisionVersion,
        alasan: pendingAddendum.reason,
        diajukanOleh: user?.name || "Pengguna aktif",
        diajukanPada: new Date().toISOString(),
        tanggalBerangkatSebelumnya: pendingAddendum.source.tanggalBerangkat,
        tanggalKembaliSebelumnya: pendingAddendum.source.tanggalKembali,
        totalBiayaSebelumnya: pendingAddendum.source.totalBiaya,
        statusSebelumnya: pendingAddendum.source.status,
        catatanApprovalSebelumnya: pendingAddendum.source.catatanRevisi || "",
        lampiranSebelumnya: pendingAddendum.source.lampiran,
      }
      : null;

    const securedData: Omit<NotaDinas, "id"> = {
      ...data,
      status: isAddendum ? "Menunggu Approval" : data.status,
      createdByPegawaiId:
        editingItem?.createdByPegawaiId ||
        currentPegawai?.id ||
        effectivePegawaiId ||
        currentNotaDinasPenandatangan?.pegawaiId ||
        "",
      catatanRevisi: isAddendum
        ? `Addendum v${nextRevisionVersion}: ${pendingAddendum!.reason}`
        : (editingItem?.catatanRevisi ?? data.catatanRevisi ?? ""),
      versiRevisi: isAddendum
        ? nextRevisionVersion
        : (editingItem?.versiRevisi ?? 0),
      alasanRevisiTerakhir: isAddendum
        ? pendingAddendum!.reason
        : (editingItem?.alasanRevisiTerakhir ?? ""),
      riwayatRevisi: revisionEntry
        ? [revisionEntry, ...prevRevisionList]
        : prevRevisionList,
      penandatanganId: authoritativePenandatanganId,
      penandatanganSnapshot:
        editingItem?.penandatanganSnapshot ??
        data.penandatanganSnapshot ??
        null,
    };

    if (securedData.status === "Menunggu Approval") {
      const selectedDipa = dipas.find((dipa) => dipa.id === securedData.dipaId);
      const budget = getDipaBudgetAvailability({
        dipa: selectedDipa,
        notas: items,
        currentTotal: securedData.totalBiaya,
        excludeNotaDinasId: editingItem?.id,
      });
      if (!selectedDipa || budget.exceeded) {
        addToast(
          !selectedDipa
            ? "Sumber Anggaran DIPA wajib dipilih sebelum Nota Dinas dikirim."
            : `Pagu ${selectedDipa.kodeDipa} tidak mencukupi. Sisa tersedia ${formatRupiah(budget.available)}.`,
          "error",
        );
        return;
      }
    }

    try {
      if (editingItem) {
        await update(editingItem.id!, securedData);
        if (isAddendum) {
          const hasLinkedSpt = spts.some(
            (spt) => spt.notaDinasId === editingItem.id,
          );
          addToast(
            hasLinkedSpt
              ? `Addendum v${securedData.versiRevisi} diajukan untuk approval ulang. Periksa kembali kesesuaian tanggal/rincian pada SPT/SPPD terkait.`
              : `Addendum v${securedData.versiRevisi} berhasil diajukan untuk persetujuan ulang pimpinan.`,
            "success",
          );
        } else {
          addToast("Nota Dinas berhasil diperbarui di server backend.", "success");
        }
      } else {
        await add(securedData);
        if (securedData.nomor) {
          const usedInsert = penomoranService.markInsertNumberUsed(
            "Nota Dinas",
            securedData.nomor,
          );
          if (usedInsert) {
            void penomoranService.apiSyncHistoryEntries([usedInsert]);
          }
        }
        addToast("Nota Dinas berhasil disimpan ke server backend.", "success");
      }
    } catch (e) {
      addToast(
        e instanceof Error
          ? e.message
          : "Gagal menyimpan Nota Dinas ke server backend. Silakan ulangi proses.",
        "error",
      );
      return;
    }
    if (securedData.status === "Menunggu Approval") {
      const approvalDestination = getNotaDinasApprovalDestination(
        resolveNotaDinasApprover(penandatangans, securedData.tanggal),
      );
      addNotification(
        isAddendum
          ? `Addendum Nota Dinas v${securedData.versiRevisi} Menunggu Approval`
          : "Nota Dinas Menunggu Approval",
        isAddendum
          ? `${securedData.nomor} (Addendum v${securedData.versiRevisi}: ${securedData.alasanRevisiTerakhir}) diajukan ulang kepada ${approvalDestination}.`
          : `${securedData.nomor} telah diajukan kepada ${approvalDestination}.`,
        isAddendum ? "warning" : "info",
        { actionUrl: "/approval" },
      );
      addActivity({
        action: "Approval",
        module: "Nota Dinas",
        description: isAddendum
          ? `Mengajukan Addendum v${securedData.versiRevisi} ${securedData.nomor} (${securedData.alasanRevisiTerakhir}) — biaya ${formatRupiah(pendingAddendum!.source.totalBiaya)} → ${formatRupiah(securedData.totalBiaya)}`
          : `Mengajukan ${securedData.nomor} kepada ${approvalDestination} untuk approval`,
        user: user?.name || "Pengguna aktif",
      });
    }
    setPendingAddendum(null);
    setPendingNumber(null);
    setModalOpen(false);
    setEditingItem(null);
  };

  const handleCancel = () => {
    if (!editingItem && pendingNumber) {
      releaseNomor(pendingNumber);
    }
    setPendingAddendum(null);
    setPendingNumber(null);
    setModalOpen(false);
    setEditingItem(null);
  };

  const handleTravelConflictsDetected = (
    conflicts: NotaDinasTravelConflict[],
  ) => {
    const detail = conflicts
      .map((conflict) => {
        const namaPegawai =
          pegawais.find((pegawai) => pegawai.id === conflict.pegawaiId)?.nama ||
          "Personel";
        return `${namaPegawai}: Nota Dinas ${conflict.nomorNotaDinas}, ${formatTanggal(conflict.tanggalBerangkat)} s.d. ${formatTanggal(conflict.tanggalKembali)}, ${conflict.lokasiTujuan}`;
      })
      .join(" | ");

    addNotification("Potensi Perjalanan Dinas Ganda", detail, "error");
    addToast(
      `${conflicts.length} benturan jadwal ditemukan. Nota Dinas tetap disimpan dengan peringatan.`,
      "error",
    );
  };

  const getPegawaiNameAndNip = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    return p ? `${p.nama} / NIP. ${p.nip || "-"}` : "-";
  };

  const getPegawaiJabatan = (id: string) => {
    const p = pegawais.find((x) => x.id === id);
    if (!p) return "-";
    const j = jabatans.find((x) => x.id === p.jabatanId);
    return j ? j.nama : "-";
  };

  const getPenandatanganDetail = (id: string, item?: NotaDinas | null) => {
    if (item?.penandatanganSnapshot) {
      return snapshotToPenandatangan(item.penandatanganSnapshot);
    }
    const p = penandatangans.find((x) => x.id === id);
    return p ? p : null;
  };

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(val);
  };

  const previewCostColumns = previewItem
    ? getPrintableCostColumns(previewItem)
    : [];

  return (
    <div className="space-y-6">
      {/* Hide controls during printing */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Transaksi Nota Dinas
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Buat dan cetak nota dinas usulan perjalanan dinas pegawai.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportDataButton
            title="Data Nota Dinas"
            module="Nota Dinas"
            rows={items}
            defaultFileName={`data-nota-dinas-${new Date().toISOString().slice(0, 10)}`}
            columns={[
              {
                header: "No",
                value: (_, index) => index + 1,
                type: "number",
                width: 45,
              },
              { header: "Nomor", value: (item) => item.nomor, width: 180 },
              { header: "Perihal", value: (item) => item.perihal, width: 260 },
              {
                header: "Tanggal",
                value: (item) => formatTanggal(item.tanggal),
                width: 100,
              },
              { header: "Pengirim", value: (item) => item.dari, width: 180 },
              { header: "Tipe Dinas", value: (item) => item.jenis, width: 95 },
              {
                header: "Personil",
                value: (item) =>
                  (Array.isArray(item.lampiran) ? item.lampiran : [])
                    .map(
                      (row) =>
                      (row && row.pegawaiId
                        ? pegawais.find((pegawai) => pegawai.id === row.pegawaiId)?.nama ?? row.pegawaiId
                        : "-"),
                    )
                    .join(", "),
                width: 240,
              },
              {
                header: "Total Biaya",
                value: (item) => item.totalBiaya,
                type: "currency",
                width: 110,
              },
              { header: "Status", value: (item) => item.status, width: 110 },
            ]}
          />
          {canCreate && (
            <Button
              onClick={() => {
                if (kasubbagPenandatangans.length === 0) {
                  addToast(
                    "Belum ada data Pejabat Kasubbag aktif di Master Penandatangan. Silakan daftarkan pejabat Kasubbag terlebih dahulu di menu Master Penandatangan.",
                    "error",
                  );
                  return;
                }
                setEditingItem(null);
                setPendingNumber(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Buat Nota Dinas
            </Button>
          )}
        </div>
      </div>

      <div className="no-print">
        <NotaDinasTable
          items={items}
          onEdit={handleEdit}
          onRequestAddendum={handleOpenAddendum}
          onViewHistory={(item) => setHistoryItem(item)}
          onDelete={handleDelete}
          onPreview={(item) => {
            setPreviewRevisionLabel(null);
            setPreviewItem(item);
          }}
          canEdit={canUpdate}
          canEditItem={(item) =>
            user?.role === "Administrator" ||
            item.createdByPegawaiId === currentPegawai?.id ||
            item.createdByPegawaiId === effectivePegawaiId ||
            item.penandatanganId === currentNotaDinasPenandatangan?.id ||
            (!item.createdByPegawaiId &&
              item.penandatanganId === currentNotaDinasPenandatangan?.id)
          }
          canDelete={canDelete}
          getPegawaiName={(pegawaiId) =>
            pegawais.find((pegawai) => pegawai.id === pegawaiId)?.nama ?? "-"
          }
        />
      </div>

      {/* Main Dialog Form */}
      <Dialog
        isOpen={modalOpen}
        onClose={handleCancel}
        title={
          pendingAddendum
            ? `Addendum / Perubahan Nota Dinas (${pendingAddendum.source.nomor})`
            : editingItem
              ? "Ubah Transaksi Nota Dinas"
              : "Buat Nota Dinas Baru"
        }
        className="flex max-h-[92vh] w-full max-w-[96vw] xl:max-w-7xl 2xl:max-w-[1440px] flex-col"
        bodyClassName="min-h-0 flex-1 overflow-y-auto pr-2"
      >
        {pendingAddendum && (
          <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <p className="font-bold flex items-center gap-1.5">
              <FileDiff className="h-4 w-4" />
              Mode Addendum / Perubahan Berjejak Audit
            </p>
            <p className="mt-1">
              Alasan perubahan: <strong>{pendingAddendum.reason}</strong>. Versi
              sebelumnya ({formatTanggal(pendingAddendum.source.tanggalBerangkat)}{" "}
              s.d. {formatTanggal(pendingAddendum.source.tanggalKembali)} •{" "}
              {formatRupiah(pendingAddendum.source.totalBiaya)}) akan otomatis
              diarsipkan ke riwayat. Saat disimpan, Nota Dinas otomatis dikirim
              ulang untuk persetujuan pimpinan.
            </p>
          </div>
        )}
        <NotaDinasForm
          initialValues={editingItem}
          defaultPengirimJabatan={defaultPengirimJabatan}
          loginPenandatangan={currentNotaDinasPenandatangan}
          pegawais={pegawais}
          penandatangans={penandatangans}
          sbms={sbms}
          dipas={dipas}
          notas={items}
          onSubmit={handleFormSubmit}
          onCancel={handleCancel}
          onGenerateNomor={generateNomor}
          onNumberReserved={setPendingNumber}
          onFindTravelConflicts={(input) =>
            findTravelConflicts({
              ...input,
              excludeNotaDinasId: editingItem?.id,
              includePending: true,
              spts,
              sppds,
            })
          }
          onTravelConflictsDetected={handleTravelConflictsDetected}
        />
      </Dialog>

      {/* Modal Ajukan Perubahan / Addendum */}
      <Dialog
        isOpen={Boolean(addendumTarget)}
        onClose={() => {
          setAddendumTarget(null);
          setAddendumReason("");
        }}
        title="Ajukan Perubahan / Addendum Nota Dinas"
      >
        {addendumTarget && (
          <div className="space-y-4">
            <Alert variant="warning" title="Jejak Audit Tetap Tersimpan">
              Versi Nota Dinas yang sudah disetujui tidak akan hilang. Sistem
              menyimpan snapshot lama ke <strong>Riwayat Perubahan</strong> dan
              mengirimkan versi baru untuk persetujuan ulang pimpinan tanpa
              menggandakan nomor kegiatan.
            </Alert>
            <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
              <p>
                <strong>Nomor:</strong>{" "}
                <span className="font-mono">{addendumTarget.nomor}</span>
              </p>
              <p>
                <strong>Perihal:</strong> {addendumTarget.perihal}
              </p>
              <p>
                <strong>Periode Saat Ini:</strong>{" "}
                {formatTanggal(addendumTarget.tanggalBerangkat)} s.d.{" "}
                {formatTanggal(addendumTarget.tanggalKembali)}
              </p>
              <p>
                <strong>Total Biaya Saat Ini:</strong>{" "}
                <span className="font-bold text-primary">
                  {formatRupiah(addendumTarget.totalBiaya)}
                </span>
              </p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase text-muted-foreground">
                Alasan Perubahan / Addendum <span className="text-danger">*</span>
              </span>
              <Input
                value={addendumReason}
                onChange={(e) => setAddendumReason(e.target.value)}
                placeholder="Contoh: Perpanjangan kegiatan 1 hari sesuai surat lanjutan KPU RI"
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                variant="ghost"
                onClick={() => {
                  setAddendumTarget(null);
                  setAddendumReason("");
                }}
              >
                Batal
              </Button>
              <Button onClick={handleConfirmAddendum}>
                <FileDiff className="h-4 w-4" /> Lanjut Ubah &amp; Ajukan Ulang
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Modal Riwayat Perubahan / Addendum */}
      <Dialog
        isOpen={Boolean(historyItem)}
        onClose={() => setHistoryItem(null)}
        title={`Riwayat Perubahan / Addendum — ${historyItem?.nomor ?? ""}`}
        className="max-w-3xl max-h-[85vh] flex flex-col"
        bodyClassName="overflow-y-auto pr-1 flex-1"
      >
        {historyItem && (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 text-xs space-y-1">
              <p className="font-extrabold text-primary flex items-center gap-1.5">
                <History className="h-4 w-4" />
                Versi Aktif Saat Ini (v{historyItem.versiRevisi ?? 0} •{" "}
                {historyItem.status})
              </p>
              <p>
                <strong>Periode:</strong>{" "}
                {formatTanggal(historyItem.tanggalBerangkat)} s.d.{" "}
                {formatTanggal(historyItem.tanggalKembali)}
              </p>
              <p>
                <strong>Total Biaya:</strong>{" "}
                <span className="font-bold">
                  {formatRupiah(historyItem.totalBiaya)}
                </span>
              </p>
              {historyItem.alasanRevisiTerakhir && (
                <p>
                  <strong>Alasan Perubahan Terakhir:</strong>{" "}
                  {historyItem.alasanRevisiTerakhir}
                </p>
              )}
            </div>

            <div className="space-y-3">
              {(historyItem.riwayatRevisi ?? []).map((rev, idx) => {
                const nextTotal =
                  idx === 0
                    ? historyItem.totalBiaya
                    : historyItem.riwayatRevisi[idx - 1].totalBiayaSebelumnya;
                const diff = nextTotal - rev.totalBiayaSebelumnya;
                return (
                  <div
                    key={`${rev.versi}-${rev.diajukanPada}`}
                    className="rounded-xl border border-border bg-card p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
                      <span className="font-bold text-foreground">
                        Snapshot Sebelum Addendum v{rev.versi}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Diajukan oleh <strong>{rev.diajukanOleh || "-"}</strong>{" "}
                        •{" "}
                        {new Date(rev.diajukanPada).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                    <p>
                      <strong>Alasan:</strong> {rev.alasan}
                    </p>
                    <p>
                      <strong>Periode Sebelumnya:</strong>{" "}
                      {formatTanggal(rev.tanggalBerangkatSebelumnya)} s.d.{" "}
                      {formatTanggal(rev.tanggalKembaliSebelumnya)}
                    </p>
                    <p>
                      <strong>Biaya Sebelumnya:</strong>{" "}
                      {formatRupiah(rev.totalBiayaSebelumnya)}{" "}
                      <span
                        className={
                          diff > 0
                            ? "font-bold text-amber-600"
                            : diff < 0
                              ? "font-bold text-emerald-600"
                              : "text-muted-foreground"
                        }
                      >
                        (
                        {diff > 0
                          ? `+${formatRupiah(diff)}`
                          : diff < 0
                            ? `-${formatRupiah(Math.abs(diff))}`
                            : "Tidak berubah"}
                        )
                      </span>
                    </p>
                    {rev.catatanApprovalSebelumnya && (
                      <p className="text-muted-foreground">
                        <strong>Catatan sebelumnya:</strong>{" "}
                        {rev.catatanApprovalSebelumnya}
                      </p>
                    )}
                    <div className="pt-2 flex justify-end border-t border-border/50 mt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1.5"
                        onClick={() => {
                          const snapshotDoc: NotaDinas = {
                            ...historyItem,
                            tanggalBerangkat: rev.tanggalBerangkatSebelumnya,
                            tanggalKembali: rev.tanggalKembaliSebelumnya,
                            totalBiaya: rev.totalBiayaSebelumnya,
                            status: rev.statusSebelumnya as NotaDinas["status"],
                            catatanRevisi: rev.catatanApprovalSebelumnya,
                            lampiran:
                              rev.lampiranSebelumnya?.length > 0
                                ? rev.lampiranSebelumnya
                                : historyItem.lampiran,
                          };
                          setPreviewRevisionLabel(
                            `Arsip Sebelum Addendum v${rev.versi}`,
                          );
                          setPreviewItem(snapshotDoc);
                        }}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Lihat / Cetak Versi Ini
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Dialog>

      {/* High-Fidelity Printable Document Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto print-direct">
          <div
            style={templateStyle}
            className="bg-white text-black w-full max-w-4xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl shadow-2xl space-y-6 print-container relative my-auto"
          >
            {/* Modal Controls */}
            <div className="absolute top-4 right-4 flex items-center gap-2 no-print">
              <PrintExportActions
                title={
                  previewRevisionLabel
                    ? `Nota Dinas ${previewItem.nomor} (${previewRevisionLabel})`
                    : `Nota Dinas ${previewItem.nomor}`
                }
                module="Nota Dinas"
                description={`Mencetak atau mengekspor Nota Dinas ${previewItem.nomor}${previewRevisionLabel ? ` — ${previewRevisionLabel}` : ""}`}
                printLabel="Cetak Fisik"
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setPreviewItem(null);
                  setPreviewRevisionLabel(null);
                }}
                className="h-8 w-8 text-black hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {previewRevisionLabel && (
              <div className="no-print mx-6 mt-12 rounded-lg border-2 border-amber-500 bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-950">
                Pratinjau {previewRevisionLabel} — Menampilkan data historis
                sebelum perubahan / Addendum.
              </div>
            )}

            {/* Kop Surat Resmi */}
            <TemplateHeader />

            {/* Judul Nota Dinas */}
            <div className="text-center space-y-1">
              <h3 className="text-base font-bold underline tracking-wider uppercase">
                NOTA DINAS
              </h3>
              <p className="text-xs font-mono">Nomor: {previewItem.nomor}</p>
            </div>

            {/* Memo Headers */}
            <div className="grid grid-cols-12 gap-x-2 gap-y-2 text-xs border-b border-black pb-4">
              <div className="col-span-2 font-bold">Kepada</div>
              <div className="col-span-10">: {previewItem.kepada}</div>

              <div className="col-span-2 font-bold">Dari</div>
              <div className="col-span-10">: {previewItem.dari}</div>

              <div className="col-span-2 font-bold">Tanggal</div>
              <div className="col-span-10">
                : {formatTanggal(previewItem.tanggal)}
              </div>

              <div className="col-span-2 font-bold">Sifat</div>
              <div className="col-span-10">: {previewItem.sifat}</div>

              <div className="col-span-2 font-bold">Perihal</div>
              <div className="col-span-10 font-bold uppercase">
                : {previewItem.perihal}
              </div>

              {previewItem.tembusan && (
                <>
                  <div className="col-span-2 font-bold">Tembusan</div>
                  <div className="col-span-10">: {previewItem.tembusan}</div>
                </>
              )}
            </div>

            {/* Isi Ringkasan */}
            <div className="text-xs leading-relaxed space-y-4 min-h-[100px] text-justify whitespace-pre-line">
              {previewItem.isi}
            </div>

            {/* Lampiran Personil & Anggaran (Tabel Resmi) */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase">
                <h4>Lampiran Rincian Personil & Anggaran</h4>
                <p className="normal-case">
                  Sumber Anggaran :{" "}
                  {dipas.find((dipa) => dipa.id === previewItem.dipaId)
                    ?.kodeDipa ?? "-"}
                </p>
              </div>
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full border-collapse border border-black text-[9px] nota-dinas-print-table">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-black p-1.5 text-center w-8">
                        No
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        Nama / NIP
                      </th>
                      <th className="border border-black p-1.5 text-center">
                        Jabatan
                      </th>
                      {previewCostColumns.map((column) => (
                        <th
                          key={column.key}
                          className="border border-black p-1.5 text-center"
                        >
                          {column.label}
                        </th>
                      ))}
                      <th className="border border-black p-1.5 text-center w-28">
                        Total Biaya
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortByPegawaiOrder(
                      previewItem.lampiran || [],
                      (item) => item.pegawaiId,
                      pegawais,
                    ).map((item, idx) => (
                      <tr key={idx}>
                        <td className="border border-black p-1.5 text-center">
                          {idx + 1}
                        </td>
                        <td className="border border-black p-1.5 font-bold">
                          {getPegawaiNameAndNip(item.pegawaiId)}
                        </td>
                        <td className="border border-black p-1.5">
                          {getPegawaiJabatan(item.pegawaiId)}
                        </td>
                        {previewCostColumns.map((column) => {
                          const line = getLampiranCostLines(
                            item,
                            previewItem.jenis,
                          ).find((candidate) => candidate.key === column.key);
                          return (
                            <td
                              key={column.key}
                              className="border border-black p-1.5 text-right"
                            >
                              {line && line.subtotal > 0 ? (
                                <div className="space-y-0.5">
                                  <div>{formatRupiah(line.rate)}</div>
                                  <div>
                                    × {line.quantity} {line.unit}
                                  </div>
                                  <div className="font-bold">
                                    = {formatRupiah(line.subtotal)}
                                  </div>
                                </div>
                              ) : null}
                            </td>
                          );
                        })}
                        <td className="border border-black p-1.5 text-right font-bold">
                          {formatRupiah(item.total)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-bold">
                      <td
                        colSpan={3 + previewCostColumns.length}
                        className="border border-black p-2 text-right uppercase"
                      >
                        Total Anggaran:
                      </td>
                      <td className="border border-black p-2 text-right text-primary">
                        {formatRupiah(previewItem.totalBiaya)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Paraf & Tanda Tangan */}
            <div className="pt-8">
              <div className="flex items-end justify-between gap-6">
                <table className="w-80 border-collapse border border-black text-[9px] nota-dinas-paraf-table">
                  <thead>
                    <tr>
                      <th className="border border-black p-1 text-center">
                        Jabatan
                      </th>
                      <th className="border border-black p-1 text-center">
                        Paraf
                      </th>
                      <th className="border border-black p-1 text-center">
                        Tanggal
                      </th>
                      <th className="border border-black p-1 text-center">
                        Keterangan
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {["Sekretaris (KPA)", "PPK", "PPSPM"].map((jabatan) => (
                      <tr key={jabatan}>
                        <td className="border border-black p-1 h-6">
                          {jabatan}
                        </td>
                        <td className="border border-black p-1 h-6" />
                        <td className="border border-black p-1 h-6" />
                        <td className="border border-black p-1 h-6" />
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="w-72 space-y-16 text-center text-xs">
                  <div className="space-y-1">
                    <p className="font-bold">
                      {getPenandatanganDetail(
                        previewItem.penandatanganId,
                        previewItem,
                      )?.jabatanPenandatangan || previewItem.dari || "-"}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-extrabold underline uppercase">
                      {getPenandatanganDetail(
                        previewItem.penandatanganId,
                        previewItem,
                      )?.nama || "-"}
                    </p>
                    <p className="text-gray-500 font-mono text-[10px]">
                      NIP.{" "}
                      {getPenandatanganDetail(
                        previewItem.penandatanganId,
                        previewItem,
                      )?.nip || "-"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <TemplateFooter />
          </div>
        </div>
      )}

      {/* Global CSS for hiding print wrappers */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          html,
          body {
            width: 210mm;
            min-height: 297mm;
            background: white !important;
          }
          body * {
            visibility: hidden;
          }
          .print-direct,
          .print-direct * {
            visibility: visible;
          }
          .print-direct {
            position: static !important;
            left: 0;
            top: 0;
            width: 100% !important;
            min-height: auto !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            display: block !important;
            overflow: visible !important;
          }
          .print-container {
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            width: auto !important;
            max-width: 100% !important;
            min-height: auto !important;
            max-height: none !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
            font-size: 11px !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          .nota-dinas-print-table {
            table-layout: fixed;
            font-size: 6.5px !important;
            line-height: 1.15 !important;
            page-break-inside: auto;
          }
          .nota-dinas-print-table th,
          .nota-dinas-print-table td {
            padding: 2px !important;
            word-break: break-word;
            vertical-align: top;
          }
          .nota-dinas-print-table tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          .nota-dinas-paraf-table {
            width: 70mm !important;
            font-size: 7.5px !important;
            line-height: 1.1 !important;
          }
          .nota-dinas-paraf-table th,
          .nota-dinas-paraf-table td {
            padding: 2px !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
      {previewItem && <PrintPageSetup printPageSize="210mm 297mm" />}
    </div>
  );
}
