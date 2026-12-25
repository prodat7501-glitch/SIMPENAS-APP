"use client";

import { useMemo, useState } from "react";
import { UsersRound } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DashboardEmployeeSummary } from "../dashboard.types";

interface DashboardEmployeePaymentTableProps {
  items: DashboardEmployeeSummary[];
  year: string;
  personal?: boolean;
}

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

export function DashboardEmployeePaymentTable({
  items,
  year,
  personal = false,
}: DashboardEmployeePaymentTableProps) {
  const [onlyActive, setOnlyActive] = useState(false);

  const displayItems = useMemo(() => {
    const sorted = [...items].sort((a, b) => {
      if (b.jumlahDibayarkan !== a.jumlahDibayarkan) {
        return b.jumlahDibayarkan - a.jumlahDibayarkan;
      }
      if (b.jumlahHariSppd !== a.jumlahHariSppd) {
        return b.jumlahHariSppd - a.jumlahHariSppd;
      }
      return 0;
    });
    if (!onlyActive) return sorted;
    return sorted.filter(
      (item) => item.jumlahHariSppd > 0 || item.jumlahDibayarkan > 0,
    );
  }, [items, onlyActive]);

  const activeCount = useMemo(
    () =>
      items.filter(
        (item) => item.jumlahHariSppd > 0 || item.jumlahDibayarkan > 0,
      ).length,
    [items],
  );

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary shrink-0">
            <UsersRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-foreground">
              {personal
                ? "Rekap Perjalanan dan Pembayaran Saya"
                : "Rekap Perjalanan dan Pembayaran Pegawai"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {personal
                ? `Data akun aktif berdasarkan SPPD dan pembayaran selesai tahun ${year}.`
                : `Diurutkan dari pegawai dengan realisasi & hari dinas terbanyak tahun ${year}.`}
            </p>
          </div>
        </div>
        {!personal && activeCount > 0 && (
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 self-start">
            <button
              type="button"
              onClick={() => setOnlyActive(false)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                !onlyActive
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Semua ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyActive(true)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                onlyActive
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Yang Dinas ({activeCount})
            </button>
          </div>
        )}
      </div>

      <TableContainer>
        <Table className="w-full table-fixed min-w-[700px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[72px] text-center">No</TableHead>
              <TableHead className="w-[34%]">Nama</TableHead>
              <TableHead className="w-[24%]">NIP</TableHead>
              <TableHead className="w-[16%] text-right">
                Hari SPPD
              </TableHead>
              <TableHead className="w-[20%] text-right">
                Jumlah Dibayarkan
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayItems.length > 0 ? (
              displayItems.map((item, index) => {
                const hasActivity =
                  item.jumlahHariSppd > 0 || item.jumlahDibayarkan > 0;
                return (
                  <TableRow
                    key={item.pegawaiId}
                    className={`transition-colors hover:bg-primary/5 ${
                      hasActivity
                        ? "bg-emerald-500/[0.04]"
                        : "even:bg-muted/25"
                    }`}
                  >
                    <TableCell className="text-center font-medium text-muted-foreground">
                      {index + 1}
                    </TableCell>
                    <TableCell className="font-bold text-foreground truncate">
                      {item.nama}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {item.nip || "-"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-semibold">
                      {item.jumlahHariSppd}
                    </TableCell>
                    <TableCell
                      className={`text-right font-bold tabular-nums ${
                        item.jumlahDibayarkan > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      }`}
                    >
                      {formatRupiah(item.jumlahDibayarkan)}
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-8 text-center text-muted-foreground"
                >
                  {onlyActive
                    ? "Belum ada pegawai dengan perjalanan dinas atau pembayaran selesai."
                    : "Akun ini belum terhubung dengan data Master Pegawai."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </section>
  );
}
