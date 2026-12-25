"use client";

import React, { useEffect } from "react";
import { AlertTriangle, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Dashboard runtime error:", error);
  }, [error]);

  const handleHardReload = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((reg) => reg.unregister()));
      }
    } catch {
      // ignore cleanup errors
    }
    window.location.reload();
  };

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning/15 text-warning">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-foreground">
            Halaman Gagal Dimuat
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Terjadi gangguan saat memuat komponen atau cache versi aplikasi lama
            masih tersimpan di browser. Silakan muat ulang halaman.
          </p>
        </div>
        {error?.message && (
          <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-left font-mono text-[10px] text-muted-foreground break-words">
            {error.message}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Button type="button" onClick={handleHardReload} className="gap-1.5">
            <RefreshCw className="h-4 w-4" />
            Muat Ulang Bersih
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => reset()}
            className="gap-1.5"
          >
            Coba Lagi
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              window.location.href = "/dashboard";
            }}
            className="gap-1.5"
          >
            <Home className="h-4 w-4" />
            Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
