"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Download,
  FileSpreadsheet,
  RotateCcw,
  Table2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { sanitizeFileName } from "@/lib/download-file";
import {
  exportTableToExcel,
  type ExcelTableColumn,
} from "@/lib/table-excel-export";
import { useActivityStore } from "@/stores/activity.store";

interface ExportDataButtonProps<Row> {
  title: string;
  module: string;
  rows: Row[];
  columns: ExcelTableColumn<Row>[];
  defaultFileName: string;
}

const stripXlsExtension = (name: string) =>
  sanitizeFileName(name).replace(/\.xls$/i, "");

export function ExportDataButton<Row>({
  title,
  module,
  rows,
  columns,
  defaultFileName,
}: ExportDataButtonProps<Row>) {
  const log = useActivityStore((state) => state.add);
  const { addToast } = useToast();
  const [open, setOpen] = useState(false);
  const [fileNameInput, setFileNameInput] = useState(() =>
    stripXlsExtension(defaultFileName),
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const defaultBaseName = stripXlsExtension(defaultFileName);
  const previewFileName = `${stripXlsExtension(fileNameInput || defaultBaseName)}.xls`;

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 60);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const handleOpen = () => {
    setFileNameInput(defaultBaseName);
    setOpen(true);
  };

  const handleConfirmExport = (event: React.FormEvent) => {
    event.preventDefault();
    const exportedName = exportTableToExcel({
      title,
      worksheetName: module,
      columns,
      rows,
      defaultFileName: defaultBaseName,
      fileName: fileNameInput.trim() || defaultBaseName,
    });
    if (!exportedName) return;
    log({
      action: "Export",
      module,
      description: `Export Data ${exportedName} berisi ${rows.length} baris`,
      user: "Pengguna aktif",
    });
    addToast(
      `File ${exportedName} (${rows.length} baris) berhasil diunduh.`,
      "success",
    );
    setOpen(false);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={handleOpen}
        disabled={rows.length === 0}
        className="gap-1.5"
      >
        <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
        Export Data
      </Button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-slate-900/55 backdrop-blur-sm"
            />

            {/* Modern Export Card */}
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-labelledby="export-excel-dialog-title"
              onSubmit={handleConfirmExport}
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 12 }}
              transition={{ type: "spring", duration: 0.28, bounce: 0.18 }}
              className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
            >
              {/* Top accent bar */}
              <div className="h-1 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-primary" />

              {/* Header */}
              <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 shadow-xs">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <h3
                      id="export-excel-dialog-title"
                      className="text-base font-extrabold tracking-tight text-foreground"
                    >
                      Export Data ke Excel
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Tutup dialog export"
                  onClick={() => setOpen(false)}
                  className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="space-y-4 px-6 pb-5">
                {/* Summary metadata */}
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/80 bg-muted/45 p-3 text-center">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Modul
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-foreground">
                      {module}
                    </p>
                  </div>
                  <div className="border-x border-border/70 px-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Data
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-emerald-700">
                      {rows.length} baris
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Kolom
                    </p>
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-foreground">
                      <Table2 className="h-3 w-3 text-muted-foreground" />
                      {columns.length}
                    </p>
                  </div>
                </div>

                {/* File name input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="export-file-name-input"
                      className="text-xs font-bold text-foreground"
                    >
                      Nama File Export
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFileNameInput(defaultBaseName);
                        inputRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground transition-colors hover:text-primary cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Default
                    </button>
                  </div>
                  <div className="flex items-stretch overflow-hidden rounded-xl border border-border bg-background focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20">
                    <Input
                      ref={inputRef}
                      id="export-file-name-input"
                      value={fileNameInput}
                      onChange={(e) => setFileNameInput(e.target.value)}
                      placeholder={defaultBaseName}
                      className="h-10 rounded-none border-0 bg-transparent px-3 text-sm font-medium shadow-none focus-visible:ring-0"
                    />
                    <span className="flex items-center border-l border-border bg-muted/60 px-3 font-mono text-xs font-bold text-emerald-700">
                      .xls
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    File akan disimpan sebagai:{" "}
                    <span className="font-mono font-semibold text-foreground">
                      {previewFileName}
                    </span>
                  </p>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-6 py-3.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Download className="h-4 w-4" />
                  Unduh Excel
                </Button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
