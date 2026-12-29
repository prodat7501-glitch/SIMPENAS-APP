"use client";

import { useMemo, useState } from "react";
import { Archive, Search } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import { useNotaDinas } from "@/modules/nota-dinas/useNotaDinas";
import { useSpt } from "@/modules/spt/useSpt";
import { useSppd } from "@/modules/sppd/useSppd";
import { usePegawai } from "@/modules/pegawai/usePegawai";
import { sortByPegawaiOrder } from "@/modules/pegawai/pegawai-order";
import {
  buildArsipSpjFileName,
  getArsipSpjFolderName,
} from "@/modules/arsip-spj/arsip-spj.service";
import { useArsipSpj } from "@/modules/arsip-spj/useArsipSpj";
import type { ArsipSpjRow } from "@/modules/arsip-spj/arsip-spj.types";
import { ArsipSpjTable } from "@/modules/arsip-spj/components/ArsipSpjTable";
import { ArsipSpjUploadDialog } from "@/modules/arsip-spj/components/ArsipSpjUploadDialog";

export default function ArsipSpjPage() {
  const { user, hasPermission } = useAuth();
  const { items: notaDinasItems } = useNotaDinas();
  const { items: spts } = useSpt();
  const { items: sppds, isLoading: isSppdLoading } = useSppd();
  const { items: pegawais } = usePegawai();
  const {
    items: archives,
    isLoading,
    error,
    isUploading,
    upload,
    download,
  } = useArsipSpj();
  const { addToast } = useToast();
  const [search, setSearch] = useState("");
  const [selectedRow, setSelectedRow] = useState<ArsipSpjRow | null>(null);

  const canRead = hasPermission("Arsip SPJ", "R");
  const canUpload =
    (user?.role === "Administrator" ||
      user?.role === "Sub Bagian Keuangan") &&
    hasPermission("Arsip SPJ", "U");

  const rows = useMemo<ArsipSpjRow[]>(() => {
    const archiveByNota = new Map(
      archives.map((archive) => [archive.notaDinasId, archive]),
    );
    return notaDinasItems
      .filter((nota) => Boolean(nota.id))
      .map((nota) => {
        const relatedSpts = spts.filter((spt) => spt.notaDinasId === nota.id);
        const primarySpt = relatedSpts[0];
        const relatedSptIds = new Set(
          relatedSpts.map((spt) => spt.id).filter(Boolean),
        );
        const relatedSppds = sppds.filter((sppd) =>
          relatedSptIds.has(sppd.sptId),
        );
        const primarySppd = relatedSppds[0];
        const personilIds = Array.from(
          new Set(nota.lampiran.map((item) => item.pegawaiId)),
        );
        const nomorSptList = Array.from(
          new Set(relatedSpts.map((item) => item.nomor).filter(Boolean)),
        );
        const tanggalSpt = primarySpt?.tanggalMulai || nota.tanggal || "";
        const namaKegiatan =
          nota.perihal ||
          primarySpt?.untuk?.[0]?.text ||
          primarySppd?.maksud ||
          "Kegiatan";
        const lokasiPerjalanan =
          nota.lokasiTujuan || primarySppd?.tempatTujuan || "Lokasi";
        const folderName = getArsipSpjFolderName(tanggalSpt);
        const suggestedFileName = buildArsipSpjFileName({
          nomorSpt: nomorSptList[0] || nota.nomor,
          tanggalSpt,
          namaKegiatan,
          lokasiPerjalanan,
        });

        return {
          notaDinasId: nota.id!,
          nomorNotaDinas: nota.nomor,
          nomorSpt: nomorSptList,
          nomorSppd: Array.from(
            new Set(relatedSppds.map((item) => item.nomor).filter(Boolean)),
          ),
          tanggalSpt,
          namaKegiatan,
          lokasiPerjalanan,
          personil: sortByPegawaiOrder(personilIds, (id) => id, pegawais).map(
            (id) => pegawais.find((pegawai) => pegawai.id === id)?.nama ?? id,
          ),
          folderName,
          suggestedFileName,
          arsip: archiveByNota.get(nota.id!),
        };
      })
      .reverse();
  }, [archives, notaDinasItems, pegawais, sppds, spts]);

  const filteredRows = rows.filter((row) => {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [
      row.nomorNotaDinas,
      ...row.nomorSpt,
      ...row.nomorSppd,
      ...row.personil,
      row.namaKegiatan,
      row.lokasiPerjalanan,
      row.folderName,
    ].some((value) => value.toLowerCase().includes(needle));
  });

  if (!canRead) {
    return (
      <div className="p-6">
        <Alert variant="error" title="Akses Ditolak">
          Anda tidak memiliki izin untuk melihat Arsip SPJ.
        </Alert>
      </div>
    );
  }

  const handleUpload = async (file: File) => {
    if (!selectedRow || !canUpload) return;
    const saved = await upload({
      notaDinasId: selectedRow.notaDinasId,
      file,
      diunggahOleh: user?.name ?? "Sub Bagian Keuangan",
      nomorSpt: selectedRow.nomorSpt[0] || selectedRow.nomorNotaDinas,
      tanggalSpt: selectedRow.tanggalSpt,
      namaKegiatan: selectedRow.namaKegiatan,
      lokasiPerjalanan: selectedRow.lokasiPerjalanan,
      existingDriveFileId: selectedRow.arsip?.driveFileId,
      existingArchiveId: selectedRow.arsip?.id,
    });
    addToast(
      `Arsip PDF berhasil disimpan ke folder ${saved.folderName || selectedRow.folderName}.`,
      "success",
    );
    setSelectedRow(null);
  };

  const handleDownload = async (row: ArsipSpjRow) => {
    try {
      await download(row.notaDinasId, row.arsip);
    } catch (downloadError) {
      addToast(
        downloadError instanceof Error
          ? downloadError.message
          : "Dokumen arsip gagal diunduh",
        "error",
      );
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Archive className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-black">Arsip SPJ</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Arsip PDF hasil scan dokumen fisik SPJ (maks. 2 MB), otomatis
            tersimpan per folder Tahun-Bulan.
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nomor, kegiatan, lokasi, atau personil..."
            className="pl-9"
          />
        </div>
      </div>

      {!canUpload && (
        <Alert variant="info" title="Akses baca">
          Upload atau penggantian PDF hanya dapat dilakukan oleh Administrator
          atau akun Sub Bagian Keuangan.
        </Alert>
      )}
      {error && (
        <Alert variant="error" title="Arsip tidak dapat dimuat">
          {error instanceof Error ? error.message : "Terjadi kesalahan."}
        </Alert>
      )}
      {isLoading || isSppdLoading ? (
        <div className="rounded-xl border border-border p-10 text-center text-sm text-muted-foreground">
          Memuat riwayat Arsip SPJ...
        </div>
      ) : (
        <ArsipSpjTable
          rows={filteredRows}
          canUpload={canUpload}
          onUpload={setSelectedRow}
          onDownload={handleDownload}
        />
      )}

      <ArsipSpjUploadDialog
        isOpen={Boolean(selectedRow)}
        row={selectedRow}
        isUploading={isUploading}
        onClose={() => setSelectedRow(null)}
        onUpload={handleUpload}
      />
    </div>
  );
}
