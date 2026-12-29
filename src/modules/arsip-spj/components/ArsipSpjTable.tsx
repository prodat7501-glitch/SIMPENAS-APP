"use client";

import { Fragment, useEffect, useState } from "react";
import {
  ChevronUp,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FileUp,
  FolderOpen,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatTableDateTime } from "@/lib/formatters";
import { arsipSpjService } from "../arsip-spj.service";
import type { ArsipSpjRow } from "../arsip-spj.types";

interface ArsipSpjTableProps {
  rows: ArsipSpjRow[];
  canUpload: boolean;
  onUpload: (row: ArsipSpjRow) => void;
  onDownload: (row: ArsipSpjRow) => void;
}

const formatSize = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

const resolveEmbedUrl = (row: ArsipSpjRow): string | null => {
  const driveId = row.arsip?.driveFileId;
  if (driveId) {
    return `https://drive.google.com/file/d/${driveId}/preview`;
  }
  const url = row.arsip?.urlFile?.trim();
  if (!url) return null;
  if (url.includes("drive.google.com/file/d/")) {
    return url.replace(/\/view(\?.*)?$/, "/preview");
  }
  return url;
};

export function ArsipSpjTable({
  rows,
  canUpload,
  onUpload,
  onDownload,
}: ArsipSpjTableProps) {
  const [previewNotaId, setPreviewNotaId] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<{
    notaDinasId: string;
    url: string | null;
    error: string;
    loading: boolean;
  }>({ notaDinasId: "", url: null, error: "", loading: false });

  // Revoke object URL saat pratinjau berganti atau komponen ditutup
  useEffect(() => {
    const currentUrl = localPreview.url;
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [localPreview.url]);

  const activeRow =
    rows.find((row) => row.notaDinasId === previewNotaId) ?? null;
  const activeEmbedUrl = activeRow ? resolveEmbedUrl(activeRow) : null;
  const isCurrentLocal =
    activeRow && localPreview.notaDinasId === activeRow.notaDinasId;
  const localPreviewUrl = isCurrentLocal ? localPreview.url : null;
  const previewError = isCurrentLocal ? localPreview.error : "";
  const isLoadingLocal = isCurrentLocal ? localPreview.loading : false;

  const togglePreview = (row: ArsipSpjRow) => {
    if (previewNotaId === row.notaDinasId) {
      setPreviewNotaId(null);
      return;
    }
    setPreviewNotaId(row.notaDinasId);
    if (resolveEmbedUrl(row)) {
      return;
    }
    // Fallback jika arsip hanya ada di cache browser (tanpa URL embed server)
    setLocalPreview({
      notaDinasId: row.notaDinasId,
      url: null,
      error: "",
      loading: true,
    });
    arsipSpjService
      .getFile(row.notaDinasId)
      .then((record) => {
        const objectUrl = URL.createObjectURL(record.file);
        setLocalPreview({
          notaDinasId: row.notaDinasId,
          url: objectUrl,
          error: "",
          loading: false,
        });
      })
      .catch((err) => {
        setLocalPreview({
          notaDinasId: row.notaDinasId,
          url: null,
          error:
            err instanceof Error
              ? err.message
              : "Pratinjau dokumen PDF tidak dapat dimuat.",
          loading: false,
        });
      });
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-10 text-center">
        <FileCheck2 className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
        <p className="text-sm font-bold">Belum ada riwayat perjalanan dinas</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Arsip akan tersedia setelah Nota Dinas dibuat.
        </p>
      </div>
    );
  }

  return (
    <TableContainer>
      <Table className="min-w-[1160px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-14 text-center">No.</TableHead>
            <TableHead>Nomor Nota Dinas</TableHead>
            <TableHead>Nomor SPT</TableHead>
            <TableHead>Nomor SPPD</TableHead>
            <TableHead>Personil yang Ditugaskan</TableHead>
            <TableHead className="w-72 text-center">Aksi Arsip PDF</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => {
            const isPreviewOpen = previewNotaId === row.notaDinasId;
            const iframeSrc = isPreviewOpen
              ? activeEmbedUrl || localPreviewUrl
              : null;

            return (
              <Fragment key={row.notaDinasId}>
                <TableRow
                  className={
                    isPreviewOpen ? "bg-orange-50/45 transition-colors" : ""
                  }
                >
                  <TableCell className="text-center">{index + 1}</TableCell>
                  <TableCell className="font-bold font-mono text-xs">
                    {row.nomorNotaDinas}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.nomorSpt.length > 0 ? row.nomorSpt.join(", ") : "-"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {row.nomorSppd.length > 0 ? row.nomorSppd.join(", ") : "-"}
                  </TableCell>
                  <TableCell>
                    {row.personil.length > 0 ? (
                      <ol className="list-decimal space-y-1 pl-4">
                        {row.personil.map((nama, personilIndex) => (
                          <li key={`${nama}-${personilIndex}`}>{nama}</li>
                        ))}
                      </ol>
                    ) : (
                      "-"
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {canUpload && (
                        <Button
                          size="sm"
                          variant={row.arsip ? "outline" : "default"}
                          onClick={() => onUpload(row)}
                        >
                          <FileUp />
                          {row.arsip ? "Ganti PDF" : "Upload PDF"}
                        </Button>
                      )}
                      {row.arsip && (
                        <Button
                          size="sm"
                          variant={isPreviewOpen ? "default" : "outline"}
                          onClick={() => togglePreview(row)}
                        >
                          {isPreviewOpen ? (
                            <>
                              <ChevronUp className="h-3.5 w-3.5" />
                              Tutup
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Lihat
                            </>
                          )}
                        </Button>
                      )}
                      {row.arsip && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onDownload(row)}
                        >
                          <Download />
                          Unduh
                        </Button>
                      )}
                    </div>
                    {row.arsip ? (
                      <div className="mt-2 space-y-1 text-center text-[10px] text-muted-foreground">
                        {row.arsip.folderName && (
                          <div className="flex justify-center">
                            <Badge
                              variant="outline"
                              className="gap-1 px-1.5 py-0 font-mono text-[10px]"
                            >
                              <FolderOpen className="h-2.5 w-2.5 text-primary" />
                              {row.arsip.folderName}
                            </Badge>
                          </div>
                        )}
                        <p
                          className="mx-auto max-w-[260px] truncate font-mono"
                          title={row.arsip.namaFile}
                        >
                          {row.arsip.namaFile}
                        </p>
                        <p>
                          {formatSize(row.arsip.ukuranFile)} ·{" "}
                          {formatTableDateTime(row.arsip.diunggahPada)}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-center text-[10px] text-muted-foreground">
                        Belum diunggah
                      </p>
                    )}
                  </TableCell>
                </TableRow>

                {isPreviewOpen && row.arsip && (
                  <TableRow className="bg-muted/25 hover:bg-muted/25">
                    <TableCell colSpan={6} className="p-3 sm:p-4">
                      <div className="overflow-hidden rounded-xl border border-orange-200/90 bg-card shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-orange-50/60 px-4 py-2.5 dark:bg-orange-950/25">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FileText className="h-4 w-4 shrink-0 text-primary" />
                            <div className="min-w-0">
                              <p
                                className="truncate font-mono text-xs font-bold text-foreground"
                                title={row.arsip.namaFile}
                              >
                                {row.arsip.namaFile}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-muted-foreground">
                                {row.arsip.folderName && (
                                  <span className="inline-flex items-center gap-1 font-mono font-semibold text-foreground/80">
                                    <FolderOpen className="h-3 w-3 text-primary" />
                                    {row.arsip.folderName}
                                  </span>
                                )}
                                <span>{formatSize(row.arsip.ukuranFile)}</span>
                                <span>
                                  Diunggah{" "}
                                  {formatTableDateTime(row.arsip.diunggahPada)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onDownload(row)}
                            >
                              <Download className="h-3.5 w-3.5" />
                              Unduh PDF
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewNotaId(null)}
                              aria-label="Tutup pratinjau PDF"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>

                        <div className="relative bg-slate-100 dark:bg-slate-900">
                          {isLoadingLocal ? (
                            <div className="flex h-[420px] items-center justify-center text-xs text-muted-foreground">
                              Memuat pratinjau dokumen PDF...
                            </div>
                          ) : previewError ? (
                            <div className="flex h-[240px] flex-col items-center justify-center gap-2 px-4 text-center text-xs text-danger">
                              <p className="font-semibold">{previewError}</p>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onDownload(row)}
                              >
                                <Download className="h-3.5 w-3.5" />
                                Unduh File PDF
                              </Button>
                            </div>
                          ) : iframeSrc ? (
                            <>
                              <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">
                                Memuat pratinjau dokumen PDF...
                              </p>
                              <iframe
                                key={iframeSrc}
                                src={iframeSrc}
                                title={`Pratinjau ${row.arsip.namaFile}`}
                                className="relative z-10 h-[440px] w-full border-0 bg-white sm:h-[560px]"
                                allow="autoplay"
                              />
                            </>
                          ) : (
                            <div className="flex h-[240px] items-center justify-center text-xs text-muted-foreground">
                              Pratinjau dokumen belum tersedia. Silakan klik
                              Unduh PDF.
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
