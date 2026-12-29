import * as webpush from "web-push";

export interface StoredPushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  pegawaiId: string;
  userId?: string;
  userName?: string;
  deviceLabel?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

const GAS_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "https://simpenas-api.vercel.app/api/v1"
).replace(/\/+$/, "");

const isGasBackend = () =>
  GAS_BASE_URL.includes("script.google.com/macros/s/");

let vapidInitialized = false;

export const getVapidPublicKey = () =>
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "";

export const isWebPushConfigured = () =>
  Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim(),
  );

const ensureVapid = () => {
  if (vapidInitialized) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:espinas@kpukabgor.go.id";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidInitialized = true;
  return true;
};

export const normalizePushSub = (raw: unknown): StoredPushSubscription | null => {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const endpoint = String(item.endpoint || "").trim();
  const p256dh = String(item.p256dh || "").trim();
  const auth = String(item.auth || "").trim();
  const pegawaiId = String(item.pegawaiId || item.pegawai_id || "").trim();
  if (!endpoint || !p256dh || !auth || !pegawaiId) return null;

  return {
    id: String(item.id || `push-${Date.now()}`),
    endpoint,
    p256dh,
    auth,
    pegawaiId,
    userId: item.userId ? String(item.userId) : item.user_id ? String(item.user_id) : undefined,
    userName: item.userName ? String(item.userName) : item.user_name ? String(item.user_name) : undefined,
    deviceLabel: item.deviceLabel ? String(item.deviceLabel) : item.device_label ? String(item.device_label) : undefined,
    createdAt: item.createdAt ? String(item.createdAt) : item.created_at ? String(item.created_at) : undefined,
    updatedAt: item.updatedAt ? String(item.updatedAt) : item.updated_at ? String(item.updated_at) : undefined,
  };
};

export async function gasRequest<T = unknown>(
  path: string,
  method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
  data?: unknown,
): Promise<T> {
  if (isGasBackend()) {
    const res = await fetch(GAS_BASE_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ path, method, data }),
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`Backend HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: T;
    };
    if (json && json.success === false) {
      throw new Error(json.message || "Permintaan backend gagal.");
    }
    return (json?.data ?? (json as unknown)) as T;
  }

  const res = await fetch(`${GAS_BASE_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(data),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`API HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchAllPushSubscriptions(): Promise<
  StoredPushSubscription[]
> {
  const res = await gasRequest<unknown>("/api/v1/push-subscriptions", "GET");
  const list = Array.isArray(res)
    ? res
    : res && typeof res === "object" && "data" in res && Array.isArray((res as { data: unknown[] }).data)
      ? (res as { data: unknown[] }).data
      : [];
  return list
    .map(normalizePushSub)
    .filter((s): s is StoredPushSubscription => Boolean(s));
}

export async function upsertPushSubscription(sub: StoredPushSubscription) {
  let match: StoredPushSubscription | undefined;
  try {
    const existing = await fetchAllPushSubscriptions();
    match = existing.find((item) => item.endpoint === sub.endpoint);
  } catch {
    // Jika sheet push_subscriptions baru pertama kali dibuat, langsung lakukan POST
    match = undefined;
  }
  const now = new Date().toISOString();
  const payload = {
    id: match?.id || sub.id,
    endpoint: sub.endpoint,
    p256dh: sub.p256dh,
    auth: sub.auth,
    pegawaiId: sub.pegawaiId,
    pegawai_id: sub.pegawaiId,
    userId: sub.userId || "",
    user_id: sub.userId || "",
    userName: sub.userName || "",
    user_name: sub.userName || "",
    deviceLabel: sub.deviceLabel || "",
    device_label: sub.deviceLabel || "",
    createdAt: match?.createdAt || now,
    created_at: match?.createdAt || now,
    updatedAt: now,
    updated_at: now,
  };

  if (match) {
    return gasRequest(`/api/v1/push-subscriptions/${match.id}`, "PUT", payload);
  }
  return gasRequest("/api/v1/push-subscriptions", "POST", payload);
}

export async function deletePushSubscriptionByEndpoint(endpoint: string) {
  const existing = await fetchAllPushSubscriptions();
  const matches = existing.filter((item) => item.endpoint === endpoint);
  await Promise.allSettled(
    matches.map((item) =>
      gasRequest(`/api/v1/push-subscriptions/${item.id}`, "DELETE"),
    ),
  );
  return matches.length;
}

export async function sendPushToSubscriptions(
  subs: StoredPushSubscription[],
  payload: PushNotificationPayload,
): Promise<{ sent: number; failed: number; removed: number }> {
  if (!ensureVapid() || subs.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const bodyString = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || "/notifikasi",
    tag: payload.tag || "espinas-general",
    icon: "/icons/icon-maskable-192.png",
    badge: "/icons/icon-192.png",
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          bodyString,
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          err && typeof err === "object" && "statusCode" in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        }
      }
    }),
  );

  if (expiredIds.length > 0) {
    await Promise.allSettled(
      expiredIds.map((id) =>
        gasRequest(`/api/v1/push-subscriptions/${id}`, "DELETE"),
      ),
    );
  }

  return { sent, failed, removed: expiredIds.length };
}
