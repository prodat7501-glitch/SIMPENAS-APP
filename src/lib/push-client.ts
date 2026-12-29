"use client";

export interface PushSubscribeUser {
  pegawaiId: string;
  userId?: string;
  userName?: string;
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function isIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true
  );
}

export function getNotificationPermission(): NotificationPermission | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function getDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Perangkat";
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "HP Android";
  if (/iphone/i.test(ua)) return "iPhone";
  if (/ipad/i.test(ua)) return "iPad";
  if (/windows/i.test(ua)) return "Komputer Windows";
  if (/macintosh/i.test(ua)) return "Mac";
  return "Browser";
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export async function subscribeDeviceToPush(user: PushSubscribeUser) {
  if (!isPushSupported()) {
    throw new Error("Perangkat atau browser ini belum mendukung notifikasi push.");
  }
  if (!user.pegawaiId) {
    throw new Error("Akun ini belum terhubung ke data Master Pegawai.");
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) {
    throw new Error("Layanan notifikasi HP belum diaktifkan oleh Administrator.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Izin notifikasi ditolak. Silakan aktifkan izin notifikasi di pengaturan browser/HP.",
    );
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const json = subscription.toJSON();
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
      pegawaiId: user.pegawaiId,
      userId: user.userId || "",
      userName: user.userName || "",
      deviceLabel: getDeviceLabel(),
    }),
  });
  const data = (await res.json()) as { success?: boolean; message?: string };
  if (!res.ok || data.success === false) {
    throw new Error(data.message || "Gagal menyimpan aktivasi notifikasi HP.");
  }

  return subscription;
}

export async function unsubscribeDeviceFromPush() {
  const subscription = await getCurrentPushSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => undefined);
  await fetch("/api/push/unsubscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}

export async function sendTestPushNotification(pegawaiId: string) {
  const res = await fetch("/api/push/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pegawaiId }),
  });
  const data = (await res.json()) as {
    success?: boolean;
    message?: string;
    sent?: number;
  };
  if (!res.ok || data.success === false) {
    throw new Error(data.message || "Gagal mengirim notifikasi uji coba.");
  }
  return data;
}

/**
 * Pengiriman notifikasi push fire-and-forget dari event aplikasi
 * (tidak pernah memblokir penyimpanan/approval bila layanan push belum dikonfigurasi).
 */
export function notifyPegawaiPush(input: {
  pegawaiIds?: Array<string | undefined>;
  title: string;
  body: string;
  url?: string;
  tag?: string;
}) {
  if (typeof window === "undefined") return;
  const ids = Array.from(
    new Set((input.pegawaiIds || []).filter((id): id is string => Boolean(id))),
  );
  if (ids.length === 0) return;

  void fetch("/api/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      pegawaiIds: ids,
      title: input.title,
      body: input.body,
      url: input.url || "/notifikasi",
      tag: input.tag || "espinas-general",
    }),
  }).catch(() => {
    // Diam-diam abaikan bila jaringan/push belum dikonfigurasi
  });
}
