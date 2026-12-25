"use client";

import React, { useState } from "react";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
  TableContainer,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  AlertTriangle,
  Edit2,
  FileDiff,
  History,
  Trash2,
  Search,
  Inbox,
  Printer,
} from "lucide-react";
import { NotaDinas } from "../nota-dinas.schema";
import { EmptyState } from "@/components/ui/empty-state";
import { formatTableDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { getLatestApprovalNote } from "@/modules/approval/approval.service";

interface NotaDinasTableProps {
  items: NotaDinas[];
  onEdit: (item: NotaDinas) => void;
  onRequestAddendum?: (item: NotaDinas) => void;
  onViewHistory?: (item: NotaDinas) => void;
  onDelete: (id: string) => void;
  onPreview: (item: NotaDinas) => void;
  canEdit: boolean;
  canEditItem?: (item: NotaDinas) => boolean;
  canDelete: boolean;
  getPegawaiName: (pegawaiId: string) => string;
}

export function NotaDinasTable({
  items,
  onEdit,
  onRequestAddendum,
  onViewHistory,
  onDelete,
  onPreview,
  canEdit,
  canEditItem,
  canDelete,
  getPegawaiName,
}: NotaDinasTableProps) {
  const [search, setSearch] = useState("");

  const getPersonilNames = (item: NotaDinas) =>
    Array.from(
      new Set(
        (item.lampiran || [])
          .map((row) => getPegawaiName(row.pegawaiId))
          .filter((name) => Boolean(name && name !== "-")),
      ),
    );

  const filtered = items.filter((item) => {
    const q = search.toLowerCase();
    return (
      (item.perihal || "").toLowerCase().includes(q) ||
      (item.nomor || "").toLowerCase().includes(q) ||
      (item.dari || "").toLowerCase().includes(q) ||
      getPersonilNames(item).some((name) => name.toLowerCase().includes(q))
    );
  });

  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(val);
  };

  const getStatusVariant = (status: NotaDinas["status"]) => {
    if (status === "Draft") return "outline";
    if (status === "Nomor Diambil") return "info";
    if (status === "Menunggu Approval") return "warning";
    if (status === "Perlu Revisi") return "danger";
    return "success";
  };

  const getConflictNames = (item: NotaDinas) => {
    const list = Array.isArray(item.travelConflicts) ? item.travelConflicts : [];
    return Array.from(
      new Set(
        list
          .filter((c) => c && c.pegawaiId)
          .map((conflict) => getPegawaiName(conflict.pegawaiId)),
      ),
    );
  };

  return (
    <div className="space-y-4">
      {/* Search Input */}
      <div className="flex items-center w-full max-w-sm">
        <Input
          placeholder="Cari perihal, nomor, atau nama personil..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leftIcon={<Search className="w-4 h-4" />}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Tidak Ada Nota Dinas"
          description={
            search
              ? "Pencarian tidak menemukan kecocokan."
              : "Data transaksi nota dinas belum terdaftar."
          }
          icon={<Inbox className="w-6 h-6" />}
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">No</TableHead>
                <TableHead className="min-w-48">Nomor</TableHead>
                <TableHead className="min-w-72">Perihal</TableHead>
                <TableHead className="w-28">Tanggal</TableHead>
                <TableHead>Pengirim (Dari)</TableHead>
                <TableHead className="w-32">Tipe Dinas</TableHead>
                <TableHead className="w-24 text-center">Personil</TableHead>
                <TableHead className="min-w-56">Nama Personil</TableHead>
                <TableHead className="w-32">Total Biaya</TableHead>
                <TableHead className="w-32">Status</TableHead>
                <TableHead className="w-36 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item, index) => (
                <TableRow
                  key={item.id}
                  className={
                    getConflictNames(item).length ? "bg-danger/5" : undefined
                  }
                >
                  <TableCell>{index + 1}</TableCell>
                  <TableCell className="font-mono text-[10px]">
                    <div className="space-y-1">
                      {item.nomor ? (
                        <span>{item.nomor}</span>
                      ) : (
                        <span className="font-sans italic text-muted-foreground">
                          Belum diambil
                        </span>
                      )}
                      {(item.versiRevisi ?? 0) > 0 && (
                        <div className="flex flex-wrap items-center gap-1 font-sans">
                          <Badge
                            variant="info"
                            className="px-1.5 py-0 text-[9px] font-bold"
                          >
                            Addendum v{item.versiRevisi}
                          </Badge>
                          {(item.riwayatRevisi?.length ?? 0) > 0 &&
                            onViewHistory && (
                              <button
                                type="button"
                                onClick={() => onViewHistory(item)}
                                className="inline-flex cursor-pointer items-center gap-0.5 rounded px-1 py-0.5 text-[9.5px] font-semibold text-primary hover:bg-primary/10"
                                title="Lihat Riwayat Perubahan / Addendum"
                              >
                                <History className="h-2.5 w-2.5" />
                                Riwayat ({item.riwayatRevisi.length})
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-bold text-foreground line-clamp-1">
                        {item.perihal || "Tanpa Perihal"}
                      </span>
                      {getConflictNames(item).length > 0 && (
                        <span className="mt-1 flex items-start gap-1 text-[10px] font-bold leading-tight text-danger">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          Potensi perjalanan ganda:{" "}
                          {getConflictNames(item).join(", ")}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatTableDate(item.tanggal)}
                  </TableCell>
                  <TableCell className="text-xs">{item.dari || "-"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{item.jenis || "Luar Kota"}</Badge>
                  </TableCell>
                  <TableCell className="text-center font-bold">
                    {(item.lampiran || []).length}
                  </TableCell>
                  <TableCell className="text-xs">
                    {(() => {
                      const names = getPersonilNames(item);
                      if (names.length === 0) return "-";
                      return (
                        <ul className="space-y-0.5 leading-snug">
                          {names.map((name, idx) => (
                            <li
                              key={`${item.id}-p-${idx}`}
                              className="font-semibold text-foreground"
                            >
                              {names.length > 1 ? `${idx + 1}. ` : ""}
                              {name}
                            </li>
                          ))}
                        </ul>
                      );
                    })()}
                  </TableCell>
                  <TableCell className="font-bold text-primary text-xs">
                    {formatRupiah(item.totalBiaya || 0)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      <Badge variant={getStatusVariant(item.status)}>
                        {item.status}
                      </Badge>
                      {(() => {
                        const note =
                          (item.catatanRevisi && item.catatanRevisi.trim()) ||
                          getLatestApprovalNote(
                            item.id,
                            item.nomor,
                            "Nota Dinas",
                            item.status,
                          );
                        if (!note) return null;
                        return (
                          <div
                            className={cn(
                              "max-w-64 text-[10.5px] leading-relaxed rounded-md px-2 py-1 mt-0.5 border break-words",
                              item.status === "Perlu Revisi"
                                ? "bg-danger/10 border-danger/30 text-danger font-medium"
                                : item.status === "Disetujui"
                                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-medium"
                                  : "bg-muted/50 border-border text-muted-foreground",
                            )}
                            title={`Catatan: ${note}`}
                          >
                            <span className="font-semibold block text-[9.5px] uppercase tracking-wider opacity-80">
                              Catatan {item.status === "Disetujui" ? "Persetujuan" : "Revisi"}:
                            </span>
                            {note}
                          </div>
                        );
                      })()}
                      {getConflictNames(item).length > 0 && (
                        <Badge variant="danger">Potensi Ganda</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onPreview(item)}
                        title="Pratinjau & Cetak"
                        className="h-8 w-8 text-muted-foreground hover:bg-muted cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Button>
                      {canEdit &&
                        (canEditItem?.(item) ?? true) &&
                        (item.status === "Disetujui" ||
                          item.status === "Selesai") &&
                        onRequestAddendum && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onRequestAddendum(item)}
                            title="Ajukan Perubahan / Addendum (simpan riwayat versi lama untuk audit)"
                            className="h-8 gap-1 border-amber-500/40 bg-amber-500/10 px-2 text-[11px] font-bold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                          >
                            <FileDiff className="w-3.5 h-3.5" />
                            Addendum
                          </Button>
                        )}
                      {canEdit &&
                        (canEditItem?.(item) ?? true) &&
                        item.status !== "Disetujui" &&
                        item.status !== "Selesai" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onEdit(item)}
                            title="Ubah"
                            className="h-8 w-8 text-primary hover:bg-primary/10 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onDelete(item.id!)}
                          title="Hapus"
                          className="h-8 w-8 text-danger hover:bg-danger/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </div>
  );
}
