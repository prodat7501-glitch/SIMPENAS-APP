"use client";

import { useState } from "react";
import { FileUp, FolderOpen } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Upload } from "@/components/ui/upload";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { MAX_ARSIP_SPJ_SIZE_MB } from "../arsip-spj.schema";
import type { ArsipSpjRow } from "../arsip-spj.types";

interface ArsipSpjUploadDialogProps {
  isOpen: boolean;
  row: ArsipSpjRow | null;
  isUploading: boolean;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
}

export function ArsipSpjUploadDialog({
  isOpen,
  row,
  isUploading,
  onClose,
  onUpload,
}: ArsipSpjUploadDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");

  const closeDialog = () => {
    setFile(null);
    setError("");
    onClose();
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Pilih satu file PDF terlebih dahulu.");
      return;
    }
    if (file.size > MAX_ARSIP_SPJ_SIZE_MB * 1024 * 1024) {
      setError(`Ukuran file PDF maksimal ${MAX_ARSIP_SPJ_SIZE_MB} MB.`);
      return;
    }
    try {
      setError("");
      await onUpload(file);
      setFile(null);
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Upload arsip SPJ gagal. Silakan ulangi proses.",
      );
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={closeDialog}
      title={
        row?.arsip ? "Ganti Dokumen Fisik SPJ" : "Upload Dokumen Fisik SPJ"
      }
      className="max-w-xl"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-muted/20 p-3.5 space-y-2.5">
          <div>
            <p className="text-[10px] font-bold uppercase text-muted-foreground">
              Nomor Nota Dinas
            </p>
            <p className="mt-0.5 text-sm font-bold text-foreground font-mono">
              {row?.nomorNotaDinas ?? "-"}
            </p>
          </div>
          <div className="grid gap-2 border-t border-border/70 pt-2.5 text-xs">
            <div className="flex items-start gap-2">
              <FolderOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                  Folder Tujuan Otomatis (Tahun-Bulan)
                </span>
                <span className="font-mono font-bold text-foreground">
                  ESPINAS_ARSIP_SPJ / {row?.folderName || "-"}
                </span>
              </div>
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase text-muted-foreground block">
                Nama File Otomatis
              </span>
              <span className="font-mono text-[11px] font-semibold text-foreground break-all">
                {row?.suggestedFileName || "-"}
              </span>
            </div>
          </div>
        </div>
        {row?.arsip && (
          <Alert variant="warning" title="Arsip sudah tersedia">
            Upload baru akan mengganti dan menimpa file PDF sebelumnya untuk
            Nota Dinas ini.
          </Alert>
        )}
        <Upload
          accept="application/pdf,.pdf"
          maxSizeMb={MAX_ARSIP_SPJ_SIZE_MB}
          description={`PDF hasil pemindaian dokumen fisik yang telah ditandatangani (maksimal ${MAX_ARSIP_SPJ_SIZE_MB} MB)`}
          onFileSelect={(files) => {
            setFile(files[0] ?? null);
            setError("");
          }}
          onFileRejected={(message) => {
            setFile(null);
            setError(message);
          }}
        />
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={closeDialog}
            disabled={isUploading}
          >
            Batal
          </Button>
          <Button
            type="button"
            onClick={handleUpload}
            disabled={!file || isUploading}
          >
            <FileUp />
            {isUploading ? "Mengunggah..." : "Simpan PDF"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
