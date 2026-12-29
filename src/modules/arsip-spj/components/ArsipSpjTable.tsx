"use client";

import {
  Download,
  ExternalLink,
  FileCheck2,
  FileUp,
  FolderOpen,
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
import type { ArsipSpjRow } from "../arsip-spj.types";

interface ArsipSpjTableProps {
  rows: ArsipSpjRow[];
  canUpload: boolean;
  onUpload: (row: ArsipSpjRow) => void;
  onDownload: (row: ArsipSpjRow) => void;
}

const formatSize = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

export function ArsipSpjTable({
  rows,
  canUpload,
  onUpload,
  onDownload,
}: ArsipSpjTableProps) {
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
          {rows.map((row, index) => (
            <TableRow key={row.notaDinasId}>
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
                  {row.arsip?.urlFile && (
                    <a
                      href={row.arsip.urlFile}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Lihat
                    </a>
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
                      className="max-w-[260px] truncate mx-auto font-mono"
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
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
