"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, BellRing, Send, Smartphone } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/hooks/useAuth";
import {
  getCurrentPushSubscription,
  getNotificationPermission,
  isIosDevice,
  isPushSupported,
  isStandalonePwa,
  sendTestPushNotification,
  subscribeDeviceToPush,
  unsubscribeDeviceFromPush,
} from "@/lib/push-client";

export function PushNotificationCard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [status, setStatus] = useState<
    "checking" | "unsupported" | "ios-install" | "denied" | "inactive" | "active"
  >("checking");
  const [busy, setBusy] = useState(false);
  const [stepLabel, setStepLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const checkStatus = async () => {
    if (!isPushSupported()) {
      setStatus(
        isIosDevice() && !isStandalonePwa() ? "ios-install" : "unsupported",
      );
      return;
    }
    const permission = getNotificationPermission();
    if (permission === "denied") {
      setStatus("denied");
      return;
    }
    try {
      const sub = await getCurrentPushSubscription();
      setStatus(sub ? "active" : "inactive");
    } catch {
      setStatus("inactive");
    }
  };

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      if (!mounted) return;
      await checkStatus();
    };
    void run();
    return () => {
      mounted = false;
    };
  }, []);

  const handleEnable = async () => {
    if (!user?.pegawaiId) {
      const msg = "Akun ini belum terhubung ke Master Pegawai.";
      setErrorMsg(msg);
      addToast(msg, "error");
      return;
    }
    setBusy(true);
    setErrorMsg("");
    setStepLabel("Mengaktifkan...");
    try {
      await subscribeDeviceToPush(
        {
          pegawaiId: user.pegawaiId,
          userId: user.id,
          userName: user.name,
        },
        (label) => setStepLabel(label),
      );
      setStatus("active");
      setErrorMsg("");
      addToast("Notifikasi HP berlogo ESPINAS berhasil diaktifkan.", "success");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal mengaktifkan notifikasi HP.";
      setErrorMsg(msg);
      addToast(msg, "error");
      if (getNotificationPermission() === "denied") {
        setStatus("denied");
      } else {
        setStatus("inactive");
      }
    } finally {
      setBusy(false);
      setStepLabel("");
    }
  };

  const handleTest = async () => {
    if (!user?.pegawaiId) return;
    setBusy(true);
    setErrorMsg("");
    setStepLabel("Mengirim tes...");
    try {
      const res = await sendTestPushNotification(user.pegawaiId);
      addToast(res.message || "Notifikasi uji coba telah dikirim.", "success");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal mengirim notifikasi uji coba.";
      setErrorMsg(msg);
      addToast(msg, "error");
      if (msg.toLowerCase().includes("belum ada perangkat terdaftar")) {
        setStatus("inactive");
      }
    } finally {
      setBusy(false);
      setStepLabel("");
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    setErrorMsg("");
    try {
      await unsubscribeDeviceFromPush();
      setStatus("inactive");
      addToast("Notifikasi HP pada perangkat ini dinonaktifkan.", "info");
    } finally {
      setBusy(false);
    }
  };

  const badge =
    status === "active"
      ? { label: "Aktif", variant: "success" as const }
      : status === "denied"
        ? { label: "Diblokir", variant: "danger" as const }
        : status === "checking"
          ? { label: "Memeriksa...", variant: "outline" as const }
          : { label: "Belum Aktif", variant: "warning" as const };

  return (
    <Card className="border-orange-200/80 bg-gradient-to-r from-orange-50/50 via-card to-card p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {status === "active" ? (
              <BellRing className="h-5 w-5" />
            ) : status === "denied" ? (
              <BellOff className="h-5 w-5 text-danger" />
            ) : (
              <Smartphone className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-extrabold text-foreground">
                Notifikasi Jadwal di Layar Kunci HP
              </h2>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Terima pemberitahuan berlogo <strong>ESPINAS</strong> langsung di
              HP saat Anda ditugaskan, Nota Dinas/SPT disetujui, pengingat H-1
              keberangkatan, hingga progres SPJ selesai — tanpa perlu membuka
              dashboard.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {status === "active" ? (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={handleTest}
                disabled={busy}
              >
                <Send className="h-3.5 w-3.5" />
                {busy && stepLabel ? stepLabel : "Kirim Tes"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleDisable}
                disabled={busy}
              >
                <BellOff className="h-3.5 w-3.5" />
                Matikan
              </Button>
            </>
          ) : status === "inactive" ? (
            <Button size="sm" onClick={handleEnable} disabled={busy}>
              <Bell className="h-3.5 w-3.5" />
              {busy ? stepLabel || "Mengaktifkan..." : "Aktifkan Notifikasi"}
            </Button>
          ) : null}
        </div>
      </div>

      {errorMsg && (
        <Alert variant="error" className="mt-3">
          {errorMsg}
        </Alert>
      )}
      {status === "ios-install" && (
        <Alert variant="info" className="mt-3">
          Di iPhone/iPad, silakan ketuk tombol <strong>Bagikan (Share)</strong>{" "}
          lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>{" "}
          terlebih dahulu, kemudian buka ESPINAS dari ikon tersebut untuk
          mengaktifkan notifikasi.
        </Alert>
      )}
      {status === "denied" && (
        <Alert variant="warning" className="mt-3">
          Izin notifikasi pada browser/HP sedang diblokir. Aktifkan kembali izin
          notifikasi untuk situs ini di pengaturan browser atau pengaturan HP
          Anda, lalu muat ulang halaman.
        </Alert>
      )}
      {status === "unsupported" && (
        <Alert variant="info" className="mt-3">
          Browser atau perangkat ini belum mendukung notifikasi push PWA.
          Gunakan Chrome atau Edge versi terbaru.
        </Alert>
      )}
    </Card>
  );
}
