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

export function getNotificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  return Notification.permission;
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms);
    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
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

const PUSH_SW_URL = "/sw-push.js";
const PUSH_SW_SCOPE = "/push-scope/";

async function waitForActiveWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs: number,
): Promise<ServiceWorkerRegistration> {
  if (registration.active) return registration;
  const worker = registration.installing || registration.waiting;
  if (!worker) {
    throw new Error(
      "Layanan notifikasi latar belakang gagal dimuat. Muat ulang halaman dan coba lagi.",
    );
  }
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(
      () =>
        reject(
          new Error(
            "Layanan notifikasi latar belakang terlalu lama merespons. Periksa koneksi lalu coba lagi.",
          ),
        ),
      timeoutMs,
    );
    const onStateChange = () => {
      if (worker.state === "activated") {
        window.clearTimeout(timer);
        worker.removeEventListener("statechange", onStateChange);
        resolve();
      } else if (worker.state === "redundant") {
        window.clearTimeout(timer);
        worker.removeEventListener("statechange", onStateChange);
        reject(
          new Error(
            "Layanan notifikasi gagal dipasang oleh browser. Tutup penuh lalu buka ulang aplikasi.",
          ),
        );
      }
    };
    worker.addEventListener("statechange", onStateChange);
    onStateChange();
  });
  return registration;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration =
    await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export async function subscribeDeviceToPush(
  user: PushSubscribeUser,
  onStep?: (label: string) => void,
) {
  if (!isPushSupported()) {
    throw new Error(
      "Perangkat atau browser ini belum mendukung notifikasi push.",
    );
  }
  if (!user.pegawaiId) {
    throw new Error("Akun ini belum terhubung ke data Master Pegawai.");
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) {
    throw new Error(
      "Kunci notifikasi HP (VAPID) belum aktif di deployment server. Pastikan sudah Redeploy setelah menambahkan Environment Variable.",
    );
  }

  onStep?.("Meminta izin...");
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Izin notifikasi ditolak. Silakan aktifkan izin notifikasi di pengaturan browser/HP.",
    );
  }

  onStep?.("Menyiapkan layanan...");
  let registration =
    await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
  if (!registration) {
    registration = await withTimeout(
      navigator.serviceWorker.register(PUSH_SW_URL, {
        scope: PUSH_SW_SCOPE,
        updateViaCache: "none",
      }),
      8000,
      "Gagal mendaftarkan layanan notifikasi (/sw-push.js).",
    );
  }
  const readyRegistration = await waitForActiveWorker(registration, 8000);

  onStep?.("Mendaftarkan perangkat...");
  const appServerKey = urlBase64ToUint8Array(publicKey);
  let subscription = await readyRegistration.pushManager.getSubscription();
  if (!subscription) {
    try {
      subscription = await withTimeout(
        readyRegistration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        }),
        12000,
        "Waktu pendaftaran push HP habis. Periksa koneksi internet dan layanan Google Play Services, lalu coba lagi.",
      );
    } catch (firstErr) {
      const firstMsg =
        firstErr instanceof Error ? firstErr.message.toLowerCase() : "";
      if (
        firstMsg.includes("push service error") ||
        firstMsg.includes("registration failed")
      ) {
        // Coba bersihkan langganan lama (bila ada) lalu ulangi sekali
        try {
          const oldRootReg = await navigator.serviceWorker.getRegistration("/");
          const oldRootSub = await oldRootReg?.pushManager.getSubscription();
          await oldRootSub?.unsubscribe();
        } catch {
          // abaikan
        }
        await new Promise((r) => window.setTimeout(r, 400));
        try {
          subscription = await withTimeout(
            readyRegistration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: appServerKey,
            }),
            12000,
            "Waktu pendaftaran push HP habis. Periksa koneksi internet dan coba lagi.",
          );
        } catch {
          throw new Error(
            "Layanan Push HP tidak merespons (fcm.googleapis.com). Coba: (1) beralih sementara dari Wi-Fi ke Data Seluler, (2) matikan VPN/DNS Pribadi (AdGuard), (3) pastikan dibuka melalui Google Chrome (bukan Brave/Mi Browser/Incognito), lalu tekan Aktifkan Notifikasi lagi.",
          );
        }
      } else {
        throw firstErr;
      }
    }
  }

  onStep?.("Menyimpan...");
  const json = subscription.toJSON();
  const controller = new AbortController();
  const fetchTimer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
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
      throw new Error(
        data.message || "Gagal menyimpan aktivasi notifikasi HP ke server.",
      );
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(
        "Waktu penyimpanan ke server habis (>15 detik). Pastikan backend terbaru sudah di-deploy ulang, lalu coba lagi.",
      );
    }
    throw err;
  } finally {
    window.clearTimeout(fetchTimer);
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
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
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
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error("Waktu pengiriman tes habis (>15 detik). Coba ulangi.");
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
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
