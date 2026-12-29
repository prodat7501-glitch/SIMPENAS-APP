"use client";

import Image from "next/image";
import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useSpt } from "@/modules/spt/useSpt";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { isPegawaiKomisioner as checkIsPegawaiKomisioner } from "@/modules/pegawai/pegawai-order";
import { useJabatan } from "@/modules/jabatan/useJabatan";
import { usePangkat } from "@/modules/pangkat/usePangkat";
import { usePenandatangan } from "@/modules/penandatangan/usePenandatangan";
import { SptTable } from "@/modules/spt/components/SptTable";
import { SptForm } from "@/modules/spt/components/SptForm";
import { SptPrintSheet } from "@/modules/spt/components/SptPrintSheet";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExportDataButton } from "@/components/ui/export-data-button";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Plus, X } from "lucide-react";
import { Spt } from "@/modules/spt/spt.schema";
import { useNotificationStore } from "@/stores/notification.store";
import { useActivityStore } from "@/stores/activity.store";
import { penomoranService } from "@/modules/pengaturan/penomoran.service";
import {
  sptLastTextService,
  type SptLastTextPreset,
} from "@/modules/spt/spt-last-text.service";
import { useNotaDinas } from "@/modules/nota-dinas/useNotaDinas";
import {
  canAccessSptByNotaDinas,
  canInitiateNotaDinasChain,
  isPegawaiInNotaDinas,
  isPegawaiRelatedToNotaDinas,
  resolveCurrentPegawai,
  resolveNotaDinasChainManagerId,
} from "@/lib/document-access";
import { useTemplateDocumentStyle } from "@/components/document/DocumentTemplate";
import { useDocumentTemplate } from "@/providers/TemplateProvider";
import { PrintExportActions } from "@/components/ui/print-export-actions";
import { PrintPageSetup } from "@/components/ui/print-preview";
import type { Penandatangan } from "@/modules/penandatangan/penandatangan.schema";
import {
  isKasubbagSigner,
  snapshotToPenandatangan,
} from "@/modules/penandatangan/penandatangan.service";

const formatTanggalIndonesia = (dateStr: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(dateStr));

export default function SptPage() {
  const { user, hasPermission } = useAuth();
  const { items, add, update, remove, generateNomor, releaseNomor } = useSpt();
  const { items: pegawais } = usePegawai();
  const { items: jabatans } = useJabatan();
  const { items: pangkats } = usePangkat();
  const { items: penandatangans } = usePenandatangan();
  const { items: notaDinasItems } = useNotaDinas();
  const { addToast } = useToast();
  const { confirm, alert: showAlert } = useConfirm();
  const [numberResetKey, setNumberResetKey] = useState(0);
  const addNotification = useNotificationStore(
    (state) => state.addNotification,
  );
  const addActivity = useActivityStore((state) => state.add);
  const templateStyle = useTemplateDocumentStyle();
  const sptTemplateStyle = {
    ...templateStyle,
    fontFamily: "Tahoma, Geneva, sans-serif",
    fontSize: "12pt",
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Spt | null>(null);
  const [previewItem, setPreviewItem] = useState<Spt | null>(null);
  const [pendingNumber, setPendingNumber] = useState<string | null>(null);
  const [cloudLastTextPreset, setCloudLastTextPreset] =
    useState<SptLastTextPreset | null>(null);

  // RBAC checks
  const canRead = hasPermission("SPT", "R");
  const canCreate = hasPermission("SPT", "C");
  const canUpdate = hasPermission("SPT", "U");
  const canDelete = hasPermission("SPT", "D");
  const currentPegawai = resolveCurrentPegawai(user, pegawais);
  const currentPegawaiId = currentPegawai?.id;
  const scopeToNotaDinas = user?.role === "Pegawai";
  const scopeMutationsToNotaDinas =
    user?.role !== "Administrator" && user?.role !== "Sub Bagian Keuangan";
  const isAdministrator = user?.role === "Administrator";
  const isPegawaiKomisioner = (id: string) => {
    const pegawai = pegawais.find((item) => item.id === id);
    return checkIsPegawaiKomisioner(pegawai, jabatans);
  };
  const getSptGroup = (item: Pick<Spt, "personil">) => {
    const personil = item?.personil || [];
    return personil.length > 0 &&
      personil.some((person) => isPegawaiKomisioner(person?.pegawaiId))
      ? "Komisioner"
      : "Sekretariat";
  };
  const hasUncreatedSptGroup = (notaDinasId: string) => {
    const nota = (notaDinasItems || []).find(
      (item) => item?.id === notaDinasId,
    );
    if (!nota) return false;

    const requiredGroups = new Set(
      (nota.lampiran || []).map((item) =>
        isPegawaiKomisioner(item?.pegawaiId) ? "Komisioner" : "Sekretariat",
      ),
    );
    const existingGroups = new Set(
      (items || [])
        .filter((item) => item?.notaDinasId === notaDinasId)
        .map(getSptGroup),
    );
    return [...requiredGroups].some((group) => !existingGroups.has(group));
  };
  const isPrivilegedUser =
    user?.role === "Administrator" ||
    user?.role === "Supervisor" ||
    user?.role === "Sub Bagian Keuangan" ||
    isKasubbagSigner(user?.role) ||
    isKasubbagSigner(user?.username) ||
    isKasubbagSigner(user?.name);

  const effectiveCurrentPegawaiId = currentPegawaiId || user?.pegawaiId;
  const userPresetKeys = useMemo(
    () =>
      [currentPegawaiId, user?.pegawaiId, user?.id]
        .map((k) => String(k ?? "").trim())
        .filter(Boolean),
    [currentPegawaiId, user?.pegawaiId, user?.id],
  );
  const userPresetKeySignature = userPresetKeys.join("|");

  // Tarik preset Menimbang & Dasar terakhir milik akun ini dari Google Sheets (lintas perangkat)
  useEffect(() => {
    if (userPresetKeys.length === 0) return;
    let active = true;
    sptLastTextService.apiLoad(userPresetKeys).then((preset) => {
      if (active && preset) {
        setCloudLastTextPreset(preset);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userPresetKeySignature]);

  const lastSptTextPreset = useMemo(
    () =>
      sptLastTextService.resolveBestPreset({
        keys: userPresetKeys,
        existingSpts: items || [],
        cloudPreset: cloudLastTextPreset,
      }),
    [userPresetKeys, items, cloudLastTextPreset],
  );

  const accessibleNotaDinasItems = isPrivilegedUser
    ? notaDinasItems || []
    : (notaDinasItems || []).filter((item) =>
        isPegawaiRelatedToNotaDinas(effectiveCurrentPegawaiId, item),
      );
  const visibleSpts = scopeToNotaDinas && !isPrivilegedUser
    ? items.filter((item) =>
        canAccessSptByNotaDinas(effectiveCurrentPegawaiId, item, notaDinasItems),
      )
    : items;
  const approvedAssignedNotaDinasItems = (notaDinasItems || []).filter(
    (item) =>
      item &&
      item.status === "Disetujui" &&
      (isPrivilegedUser ||
        isPegawaiRelatedToNotaDinas(effectiveCurrentPegawaiId, item)),
  );
  const creatableNotaDinasItems = approvedAssignedNotaDinasItems.filter(
    (item) =>
      canInitiateNotaDinasChain(
        effectiveCurrentPegawaiId,
        item,
        items,
        isPrivilegedUser,
      ) && Boolean(item.id && hasUncreatedSptGroup(item.id)),
  );
  const canCreateFromAccessibleNota =
    canCreate && creatableNotaDinasItems.length > 0;
  const canManageSpt = (item: Spt) => {
    // Dokumen SPT yang telah disetujui atau selesai dikunci dari perubahan oleh pembuat (hanya Administrator yang dapat mengelola jika diperlukan)
    if (item.status === "Disetujui" || item.status === "Selesai") {
      return user?.role === "Administrator";
    }

    if (isPrivilegedUser) return true;

    const effectiveUserPegawaiId = currentPegawaiId || user?.pegawaiId;
    const sourceNota = (notaDinasItems || []).find(
      (n) => n.id === item.notaDinasId,
    );
    const chainManagerId = resolveNotaDinasChainManagerId(
      item.notaDinasId,
      items,
    );

    // 1. Pembuat langsung dokumen SPT
    const isDirectCreator =
      Boolean(
        effectiveUserPegawaiId &&
          (item.createdByPegawaiId === effectiveUserPegawaiId ||
            chainManagerId === effectiveUserPegawaiId),
      ) ||
      (Boolean(user?.id) && item.createdByPegawaiId === user?.id) ||
      (Boolean(user?.username) && item.createdByPegawaiId === user?.username);

    if (isDirectCreator) return true;

    // 2. Pembuat Nota Dinas sumber
    const isNotaCreator = Boolean(
      effectiveUserPegawaiId &&
        sourceNota?.createdByPegawaiId === effectiveUserPegawaiId,
    );
    if (isNotaCreator) return true;

    // 3. Khusus SPT yang belum dilakukan Approval (Draft, Nomor Diambil, Menunggu Approval, Perlu Revisi):
    // Personil pembuat atau personil yang tercantum dalam SPT / Nota Dinas tetap berhak mengedit!
    if (!item.createdByPegawaiId) return true;

    const isPersonilInSpt = (item.personil || []).some(
      (p) =>
        Boolean(effectiveUserPegawaiId) &&
        p.pegawaiId === effectiveUserPegawaiId,
    );
    const isPersonilInNota = isPegawaiInNotaDinas(
      effectiveUserPegawaiId,
      sourceNota,
    );

    if (isPersonilInSpt || isPersonilInNota) {
      return true;
    }

    return false;
  };

  if (!canRead) {
    return (
      <div className="p-6">
        <Alert variant="error" title="Akses Ditolak">
          Anda tidak memiliki izin untuk mengakses halaman transaksi Surat
          Perintah Tugas (SPT).
        </Alert>
      </div>
    );
  }

  const handleCreate = () => {
    if (!canCreateFromAccessibleNota) {
      addToast(
        "Belum ada Nota Dinas Disetujui baru yang dapat Anda lanjutkan sebagai pengelola rangkaian.",
        "error",
      );
      return;
    }
    setEditingItem(null);
    setPendingNumber(null);
    setModalOpen(true);
  };

  const handleEdit = (item: Spt) => {
    if (
      (item.status === "Disetujui" || item.status === "Selesai") &&
      user?.role !== "Administrator"
    ) {
      addToast(
        "SPT yang telah disetujui tidak dapat diubah kembali. Dokumen telah resmi disahkan.",
        "warning",
      );
      return;
    }
    if (!canManageSpt(item)) {
      addToast(
        "SPT ini dikelola oleh pegawai pembuatnya. Anda hanya dapat melihat status dan pratinjau.",
        "error",
      );
      return;
    }
    const effectiveUserPegawaiId = currentPegawaiId || user?.pegawaiId;
    if (
      scopeToNotaDinas &&
      !canAccessSptByNotaDinas(effectiveUserPegawaiId, item, notaDinasItems)
    ) {
      addToast("Anda hanya dapat mengubah SPT dari Nota Dinas Anda", "error");
      return;
    }
    if (!canUpdate) {
      addToast("Anda tidak memiliki izin untuk memperbarui data", "error");
      return;
    }
    setEditingItem(item);
    setPendingNumber(null);
    setModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!canDelete) {
      addToast("Hanya Administrator yang dapat menghapus SPT", "error");
      return;
    }
    const target = items.find((item) => item.id === id);
    if (
      target &&
      scopeToNotaDinas &&
      !canAccessSptByNotaDinas(currentPegawaiId, target, notaDinasItems)
    ) {
      addToast("Anda hanya dapat menghapus SPT dari Nota Dinas Anda", "error");
      return;
    }
    const isConfirmed = await confirm({
      title: "Hapus Transaksi SPT",
      message: "Apakah Anda yakin ingin menghapus transaksi Surat Perintah Tugas (SPT) ini? Tindakan ini bersifat permanen.",
      variant: "danger",
      confirmText: "Ya, Hapus Data",
    });
    if (isConfirmed) {
      try {
        await remove(id);
        addToast("SPT berhasil dihapus dari server backend.", "success");
      } catch (e) {
        addToast(
          e instanceof Error
            ? e.message
            : "Gagal menghapus SPT dari server backend. Silakan ulangi.",
          "error",
        );
      }
    }
  };

  const handleFormSubmit = async (
    data: Omit<Spt, "id">,
    options?: { keepOpen?: boolean },
  ) => {
    if (
      !editingItem &&
      !creatableNotaDinasItems.some((item) => item.id === data.notaDinasId)
    ) {
      addToast(
        "Rangkaian Nota Dinas ini sudah dikelola pegawai lain atau seluruh SPT-nya telah diterbitkan.",
        "error",
      );
      return;
    }
    if (
      !editingItem &&
      items.some(
        (item) =>
          item.notaDinasId === data.notaDinasId &&
          getSptGroup(item) === getSptGroup(data),
      )
    ) {
      addToast(
        `SPT ${getSptGroup(data)} untuk Nota Dinas ini sudah diterbitkan.`,
        "error",
      );
      return;
    }
    if (
      items.some(
        (item) =>
          item.id !== editingItem?.id &&
          item.nomor.trim().toLowerCase() === data.nomor.trim().toLowerCase(),
      )
    ) {
      await showAlert({
        title: "Nomor SPT Sudah Diambil",
        message: `Nomor SPT ${data.nomor} telah diambil oleh operator lain. Silakan klik tombol Ambil Nomor lagi untuk mendapatkan nomor berikutnya.`,
        confirmText: "Ambil Nomor Lagi",
        variant: "warning",
      });
      setPendingNumber(null);
      setNumberResetKey((prev) => prev + 1);
      return;
    }
    if (
      editingItem &&
      (editingItem.status === "Disetujui" || editingItem.status === "Selesai") &&
      user?.role !== "Administrator"
    ) {
      addToast(
        "SPT yang telah disetujui tidak dapat diubah kembali.",
        "error",
      );
      return;
    }
    const effectiveUserPegawaiId =
      currentPegawaiId || user?.pegawaiId || user?.id || "";
    const securedData: Omit<Spt, "id"> = {
      ...data,
      createdByPegawaiId:
        editingItem?.createdByPegawaiId || effectiveUserPegawaiId,
      catatanRevisi: editingItem?.catatanRevisi ?? data.catatanRevisi ?? "",
    };
    try {
      if (editingItem) {
        await update(editingItem.id!, securedData);
        addToast("SPT berhasil diperbarui di server backend.", "success");
      } else {
        await add(securedData);
        if (securedData.nomor) {
          const usedInsert = penomoranService.markInsertNumberUsed(
            "SPT",
            securedData.nomor,
          );
          if (usedInsert) {
            void penomoranService.apiSyncHistoryEntries([usedInsert]);
          }
        }
        addToast("SPT berhasil disimpan ke server backend.", "success");
      }
    } catch (e) {
      const dup = penomoranService.isDuplicateNumberError(e);
      if (dup.isDuplicate) {
        const conflictNo = dup.conflictNumber || securedData.nomor;
        await showAlert({
          title: "Nomor SPT Sudah Diambil",
          message: `Nomor SPT ${conflictNo} telah diambil oleh operator lain. Silakan klik tombol Ambil Nomor lagi untuk mendapatkan nomor berikutnya.`,
          confirmText: "Ambil Nomor Lagi",
          variant: "warning",
        });
        setPendingNumber(null);
        setNumberResetKey((prev) => prev + 1);
        return;
      }
      addToast(
        e instanceof Error
          ? e.message
          : "Gagal menyimpan SPT ke server backend. Silakan ulangi proses.",
        "error",
      );
      return;
    }
    void sptLastTextService
      .recordFromSavedSpt({
        spt: { ...securedData, id: editingItem?.id ?? "" },
        pegawaiId: effectiveUserPegawaiId,
        userId: user?.id,
      })
      .then((savedPreset) => {
        if (savedPreset) {
          setCloudLastTextPreset(savedPreset);
        }
      });
    if (securedData.status === "Menunggu Approval") {
      addNotification(
        "SPT Menunggu Approval",
        `${securedData.nomor} telah diajukan kepada Kasubbag pembuat Nota Dinas untuk approval.`,
        "info",
      );
      addActivity({
        action: "Approval",
        module: "SPT",
        description: `Mengajukan ${data.nomor} untuk approval`,
        user: "Pengguna aktif",
      });
    }
    setPendingNumber(null);
    if (!options?.keepOpen) {
      setModalOpen(false);
      setEditingItem(null);
    }
  };

  const handleCancel = () => {
    if (!editingItem && pendingNumber) {
      releaseNomor(pendingNumber);
    }
    setPendingNumber(null);
    setModalOpen(false);
    setEditingItem(null);
  };

  const getPenandatanganDetail = (id: string) => {
    const p = penandatangans.find((x) => x.id === id);
    return p ? p : null;
  };
  const getSptSigningOfficial = (item: Spt): Penandatangan | null => {
    if (item.penandatanganSnapshot) {
      return snapshotToPenandatangan(item.penandatanganSnapshot);
    }
    const signer = getPenandatanganDetail(item.penandatanganId);
    const signerText =
      `${signer?.jabatanPenandatangan ?? ""} ${signer?.peran ?? ""}`.toLowerCase();
    if (!signerText.includes("ketua")) return signer;
    const ketuaPegawai = pegawais.find(
      (pegawai) =>
        checkIsPegawaiKomisioner(pegawai, jabatans) &&
        (pegawai.kategoriPegawai === "Ketua KPU" ||
          (jabatans.find((j) => j.id === pegawai.jabatanId)?.nama || "")
            .toLowerCase()
            .includes("ketua")),
    );
    return ketuaPegawai
      ? {
          id: signer?.id,
          nama: ketuaPegawai.nama,
          nip: ketuaPegawai.nip || "-",
          jabatanPenandatangan:
            signer?.jabatanPenandatangan || "Ketua KPU Kabupaten Gorontalo",
          peran: signer?.peran || "Ketua KPU",
          berlakuMulai: signer?.berlakuMulai || "",
          berlakuSampai: signer?.berlakuSampai || "",
          jenisDokumen: signer?.jenisDokumen || ["SPT"],
          status: signer?.status || "Aktif",
        }
      : signer;
  };
  const isSptKomisioner = (item: Spt) => {
    const signer = getSptSigningOfficial(item);
    const signerText =
      `${signer?.jabatanPenandatangan ?? ""} ${signer?.peran ?? ""}`.toLowerCase();
    if (signerText.includes("ketua")) return true;
    return (
      item.personil.length > 0 &&
      item.personil.some((person) => isPegawaiKomisioner(person.pegawaiId))
    );
  };
  const getNotaDinasNumber = (id: string) =>
    notaDinasItems.find((item) => item.id === id)?.nomor ?? "-";

  return (
    <div className="space-y-6">
      {/* Hide controls during printing */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">
            Surat Perintah Tugas (SPT)
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Kelola pembuatan dan penerbitan Surat Perintah Tugas dinas pegawai
            KPU.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportDataButton
            title="Data Surat Tugas"
            module="SPT"
            rows={visibleSpts}
            defaultFileName={`data-spt-${new Date().toISOString().slice(0, 10)}`}
            columns={[
              {
                header: "No",
                value: (_, index) => index + 1,
                type: "number",
                width: 45,
              },
              { header: "Nomor SPT", value: (item) => item.nomor, width: 190 },
              {
                header: "Nomor Nota Dinas",
                value: (item) => getNotaDinasNumber(item.notaDinasId),
                width: 180,
              },
              {
                header: "Maksud/Kegiatan",
                value: (item) => item.untuk.map((row) => row.text).join("; "),
                width: 280,
              },
              {
                header: "Tanggal Mulai",
                value: (item) => formatTanggalIndonesia(item.tanggalMulai),
                width: 100,
              },
              {
                header: "Tanggal Selesai",
                value: (item) => formatTanggalIndonesia(item.tanggalSelesai),
                width: 100,
              },
              {
                header: "Personil",
                value: (item) =>
                  item.personil
                    .map(
                      (row) =>
                        pegawais.find((pegawai) => pegawai.id === row.pegawaiId)
                          ?.nama ?? row.pegawaiId,
                    )
                    .join(", "),
                width: 240,
              },
              { header: "Status", value: (item) => item.status, width: 110 },
            ]}
          />
          {canCreate && (
            <Button
              onClick={handleCreate}
              disabled={!canCreateFromAccessibleNota}
              title={
                canCreateFromAccessibleNota
                  ? "Buat SPT dari Nota Dinas Disetujui"
                  : "Tidak ada Nota Dinas baru yang dapat dibuatkan SPT"
              }
              className="flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Buat SPT
            </Button>
          )}
        </div>
      </div>

      {canCreate && !canCreateFromAccessibleNota && (
        <Alert variant="info" title="Pembuatan SPT Baru Dinonaktifkan">
          Tidak ada Nota Dinas Disetujui baru yang dapat Anda mulai. Rangkaian
          yang sudah memiliki SPT hanya dapat dilanjutkan oleh pegawai pembuat
          SPT pertama; personel lain tetap dapat melihat status dan pratinjau
          sampai memperoleh Nota Dinas baru yang telah disetujui.
        </Alert>
      )}

      <div className="no-print">
        <SptTable
          items={visibleSpts}
          onEdit={handleEdit}
          onDelete={handleDelete}
          onPreview={(item) => setPreviewItem(item)}
          canEdit={canUpdate}
          canEditItem={canManageSpt}
          canDelete={canDelete}
          getNotaDinasNumber={getNotaDinasNumber}
          isKomisionerSpt={isSptKomisioner}
        />
      </div>

      {/* Main Dialog Form */}
      <Dialog
        isOpen={modalOpen}
        onClose={handleCancel}
        title={editingItem ? "Ubah Transaksi SPT" : "Buat SPT Baru"}
        className="max-w-6xl max-h-[92vh] flex flex-col"
        bodyClassName="overflow-y-auto pr-2"
      >
        <SptForm
          key={editingItem?.id ?? `new-${modalOpen ? "open" : "closed"}`}
          initialValues={editingItem}
          existingSpts={items}
          lastTextPreset={lastSptTextPreset}
          notaDinasItems={
            editingItem
              ? accessibleNotaDinasItems.filter(
                  (item) =>
                    item.status === "Disetujui" ||
                    item.id === editingItem.notaDinasId,
                )
              : creatableNotaDinasItems
          }
          pegawais={pegawais}
          penandatangans={penandatangans}
          onSubmit={handleFormSubmit}
          onCancel={handleCancel}
          onGenerateNomor={generateNomor}
          onNumberReserved={setPendingNumber}
          resetNumberKey={numberResetKey}
        />
      </Dialog>

      {/* High-Fidelity Printable Document Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 flex justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto print-direct">
          <div
            style={sptTemplateStyle}
            className="spt-print-document bg-white text-black w-full max-w-4xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-xl shadow-2xl space-y-6 print-container relative my-auto"
          >
            {/* Modal Controls */}
            <div className="absolute top-4 right-4 flex items-center gap-2 no-print">
              <PrintExportActions
                title={`SPT ${previewItem.nomor}`}
                module="SPT"
                description={`Mencetak atau mengekspor SPT ${previewItem.nomor}`}
                printLabel="Cetak ST Resmi"
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPreviewItem(null)}
                className="h-8 w-8 text-black hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>

            {/* Pratinjau Dokumen Resmi SPT */}
            <SptPrintSheet
              item={previewItem}
              pegawais={pegawais}
              jabatans={jabatans}
              pangkats={pangkats}
              penandatangans={penandatangans}
            />
          </div>
        </div>
      )}

      {/* Global CSS for hiding print wrappers */}
      <style jsx global>{`
        .spt-print-document {
          font-family: Tahoma, Geneva, sans-serif !important;
          font-size: 12pt !important;
          line-height: 1.35 !important;
        }
        .spt-print-document * {
          font-family: Tahoma, Geneva, sans-serif !important;
          font-weight: 400 !important;
        }
        .spt-print-document .spt-kop-title,
        .spt-print-document .spt-kop-title * {
          font-weight: 900 !important;
          font-size: 13.5pt !important;
        }
        @media print {
          body * {
            visibility: hidden;
          }
          .print-direct,
          .print-direct * {
            visibility: visible;
          }
          .print-direct {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            overflow: visible !important;
          }
          .print-container {
            border: none !important;
            box-shadow: none !important;
            width: 100% !important;
            max-width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            max-height: none !important;
            overflow: visible !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>
      {previewItem && <PrintPageSetup printPageSize="215mm 330mm" />}
    </div>
  );
}
