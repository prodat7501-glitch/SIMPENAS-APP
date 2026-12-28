import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ApprovalHistory } from "@/modules/approval/approval.schema";
import { apiClient, withApiFallback } from "@/services/api";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
  createdAt: Date;
  recipientPegawaiId?: string;
  eventKey?: string;
  actionUrl?: string;
}

export interface NotificationMetadata {
  recipientPegawaiId?: string;
  eventKey?: string;
  actionUrl?: string;
}

export interface NotificationUpsertInput extends NotificationMetadata {
  title: string;
  message: string;
  type?: NotificationItem["type"];
}

interface NotificationState {
  notifications: NotificationItem[];
  unreadCount: number;
  load: () => Promise<void>;
  syncFromApprovalHistory: (
    historyItems: ApprovalHistory[],
    recipientPegawaiId?: string,
  ) => void;
  addNotification: (
    title: string,
    message: string,
    type?: NotificationItem["type"],
    metadata?: NotificationMetadata,
  ) => Promise<void>;
  upsertNotification: (input: NotificationUpsertInput) => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: (recipientPegawaiId?: string) => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  clearAll: (recipientPegawaiId?: string) => Promise<void>;
}

const seedNotifications: NotificationItem[] = [];

const countUnread = (notifications: NotificationItem[]) =>
  notifications.filter((item) => !item.read).length;

export const isNotificationVisibleFor = (
  notification: NotificationItem,
  recipientPegawaiId?: string,
) =>
  !notification.recipientPegawaiId ||
  notification.recipientPegawaiId === recipientPegawaiId;

const isNotificationInRecipientScope = (
  notification: NotificationItem,
  recipientPegawaiId?: string,
) =>
  recipientPegawaiId
    ? isNotificationVisibleFor(notification, recipientPegawaiId)
    : !notification.recipientPegawaiId;

const createNotificationId = () => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `notif-${crypto.randomUUID()}`;
  }

  return `notif-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const toNotificationType = (value: unknown): NotificationItem["type"] => {
  const s = String(value ?? "").toLowerCase();
  if (s === "success" || s === "warning" || s === "error") return s;
  return "info";
};

const toValidDate = (value: unknown): Date => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const parsed = new Date(String(value ?? ""));
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

const normalizeNotification = (raw: unknown): NotificationItem => {
  const item =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawRead = item.read ?? item.is_read ?? false;
  const read =
    rawRead === true ||
    rawRead === "true" ||
    rawRead === 1 ||
    rawRead === "1";
  const recipientRaw =
    item.recipientPegawaiId ?? item.recipient_pegawai_id ?? undefined;
  const eventKeyRaw = item.eventKey ?? item.event_key ?? undefined;
  const actionUrlRaw = item.actionUrl ?? item.action_url ?? item.link ?? undefined;

  return {
    id: String(item.id || createNotificationId()),
    title: String(item.title || "Notifikasi"),
    message: String(item.message || ""),
    type: toNotificationType(item.type),
    read,
    createdAt: toValidDate(item.createdAt ?? item.created_at),
    recipientPegawaiId: recipientRaw ? String(recipientRaw) : undefined,
    eventKey: eventKeyRaw ? String(eventKeyRaw) : undefined,
    actionUrl: actionUrlRaw ? String(actionUrlRaw) : undefined,
  };
};

const toApiPayload = (item: NotificationItem) => ({
  ...item,
  createdAt: item.createdAt.toISOString(),
  created_at: item.createdAt.toISOString(),
  is_read: item.read,
  recipient_pegawai_id: item.recipientPegawaiId ?? "",
  user_id: item.recipientPegawaiId ?? "",
  event_key: item.eventKey ?? "",
  action_url: item.actionUrl ?? "",
  link: item.actionUrl ?? "",
});

const sortAndDedupeNotifications = (items: NotificationItem[]) => {
  const byKey = new Map<string, NotificationItem>();
  for (const item of items) {
    const key =
      item.eventKey
        ? `ek:${item.eventKey}:${item.recipientPegawaiId ?? ""}`
        : `id:${item.id}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
    } else {
      byKey.set(key, {
        ...existing,
        ...item,
        read: existing.read || item.read,
        createdAt:
          item.createdAt.getTime() >= existing.createdAt.getTime()
            ? item.createdAt
            : existing.createdAt,
      });
    }
  }
  return Array.from(byKey.values())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 200);
};

const reviveNotifications = (notifications: unknown[]) =>
  sortAndDedupeNotifications(
    notifications
      .map(normalizeNotification)
      // Bersihkan seed lama yang bukan notifikasi nyata
      .filter((n) => n.id !== "notif-1" && n.id !== "notif-2"),
  );

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set, get) => ({
      notifications: seedNotifications,
      unreadCount: 0,
      load: async () => {
        const loaded = await withApiFallback(
          async () => {
            const res = await apiClient.get<
              | NotificationItem[]
              | { data?: NotificationItem[]; items?: NotificationItem[] }
            >("/api/v1/notifikasi");
            const list = Array.isArray(res)
              ? res
              : res.data || res.items || [];
            if (list.length === 0) {
              return reviveNotifications(get().notifications);
            }
            return sortAndDedupeNotifications([
              ...reviveNotifications(list),
              ...reviveNotifications(get().notifications),
            ]);
          },
          () => reviveNotifications(get().notifications),
        );
        set({
          notifications: loaded,
          unreadCount: countUnread(loaded),
        });
      },
      syncFromApprovalHistory: (historyItems, recipientPegawaiId) => {
        if (!Array.isArray(historyItems) || historyItems.length === 0) return;
        const current = reviveNotifications(get().notifications);
        const derived: NotificationItem[] = [];

        for (const h of historyItems) {
          if (h.status !== "Disetujui" && h.status !== "Perlu Revisi") continue;
          if (
            recipientPegawaiId &&
            h.recipientPegawaiId &&
            h.recipientPegawaiId !== recipientPegawaiId
          ) {
            continue;
          }
          const eventKey = `approval:${h.documentType}:${h.documentId}:${h.status}`;
          const alreadyExists = current.some(
            (n) =>
              n.eventKey === eventKey &&
              (n.recipientPegawaiId ?? "") === (h.recipientPegawaiId ?? ""),
          );
          if (alreadyExists) continue;

          derived.push({
            id: `notif-apprv-${h.id}`,
            title: `${h.documentType} ${h.status}`,
            message:
              h.status === "Perlu Revisi"
                ? `${h.nomorDokumen} perlu direvisi.${h.catatan ? ` Catatan: ${h.catatan}` : ""}`
                : `${h.nomorDokumen} telah disetujui oleh ${h.approver}.`,
            type: h.status === "Disetujui" ? "success" : "warning",
            read: false,
            createdAt: toValidDate(h.tanggal),
            recipientPegawaiId: h.recipientPegawaiId,
            eventKey,
            actionUrl: h.documentType === "SPT" ? "/spt" : "/nota-dinas",
          });
        }

        if (derived.length === 0) return;
        const merged = sortAndDedupeNotifications([...derived, ...current]);
        set({
          notifications: merged,
          unreadCount: countUnread(merged),
        });
      },
      addNotification: async (title, message, type = "info", metadata = {}) => {
        const newNotif: NotificationItem = {
          id: createNotificationId(),
          title,
          message,
          type,
          read: false,
          createdAt: new Date(),
          ...metadata,
        };
        const updated = sortAndDedupeNotifications([
          newNotif,
          ...get().notifications,
        ]);
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
        await withApiFallback(
          async () => {
            await apiClient.post("/api/v1/notifikasi", toApiPayload(newNotif));
            return newNotif;
          },
          () => newNotif,
        );
      },
      upsertNotification: async ({
        title,
        message,
        type = "info",
        recipientPegawaiId,
        eventKey,
        actionUrl,
      }) => {
        const state = get();
        const existingIndex = eventKey
          ? state.notifications.findIndex(
              (item) =>
                item.eventKey === eventKey &&
                item.recipientPegawaiId === recipientPegawaiId,
            )
          : -1;

        if (existingIndex >= 0) {
          const updated = state.notifications.map((item, index) =>
            index === existingIndex
              ? {
                  ...item,
                  title,
                  message,
                  type,
                  recipientPegawaiId,
                  eventKey,
                  actionUrl,
                }
              : item,
          );
          set({
            notifications: updated,
            unreadCount: countUnread(updated),
          });
          const target = updated[existingIndex];
          if (target) {
            await withApiFallback(
              async () => {
                await apiClient.put(
                  `/api/v1/notifikasi/${target.id}`,
                  toApiPayload(target),
                );
                return target;
              },
              () => target,
            );
          }
          return;
        }

        const newNotif: NotificationItem = {
          id: createNotificationId(),
          title,
          message,
          type,
          read: false,
          createdAt: new Date(),
          recipientPegawaiId,
          eventKey,
          actionUrl,
        };
        const updated = sortAndDedupeNotifications([
          newNotif,
          ...state.notifications,
        ]);
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
        await withApiFallback(
          async () => {
            await apiClient.post("/api/v1/notifikasi", toApiPayload(newNotif));
            return newNotif;
          },
          () => newNotif,
        );
      },
      markAsRead: async (id) => {
        const updated = get().notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n,
        );
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
        await withApiFallback(
          async () => {
            await apiClient.put(`/api/v1/notifikasi/${id}`, {
              read: true,
              is_read: true,
            });
            return true;
          },
          () => true,
        );
      },
      markAllAsRead: async (recipientPegawaiId) => {
        const toUpdate = get().notifications.filter(
          (notification) =>
            !notification.read &&
            isNotificationInRecipientScope(notification, recipientPegawaiId),
        );
        const updated = get().notifications.map((notification) =>
          isNotificationInRecipientScope(notification, recipientPegawaiId)
            ? { ...notification, read: true }
            : notification,
        );
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
        if (toUpdate.length > 0) {
          await Promise.allSettled(
            toUpdate
              .filter((item) => !item.id.startsWith("notif-apprv-"))
              .map((item) =>
                apiClient.put(`/api/v1/notifikasi/${item.id}`, {
                  read: true,
                  is_read: true,
                }),
              ),
          );
        }
      },
      removeNotification: async (id) => {
        const updated = get().notifications.filter((item) => item.id !== id);
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
        if (!id.startsWith("notif-apprv-")) {
          await withApiFallback(
            async () => {
              await apiClient.delete(`/api/v1/notifikasi/${id}`);
              return true;
            },
            () => true,
          );
        }
      },
      clearAll: async (recipientPegawaiId) => {
        const updated = recipientPegawaiId
          ? get().notifications.filter(
              (notification) =>
                !isNotificationInRecipientScope(
                  notification,
                  recipientPegawaiId,
                ),
            )
          : get().notifications.filter(
              (notification) => notification.recipientPegawaiId,
            );
        set({
          notifications: updated,
          unreadCount: countUnread(updated),
        });
      },
    }),
    {
      name: "simpenas-notifications",
      merge: (persisted, current) => {
        const saved = persisted as Partial<NotificationState>;
        const notifications = saved.notifications?.length
          ? reviveNotifications(saved.notifications)
          : current.notifications;

        return {
          ...current,
          ...saved,
          notifications,
          unreadCount: countUnread(notifications),
        };
      },
      partialize: (state) => ({
        notifications: state.notifications,
        unreadCount: state.unreadCount,
      }),
    },
  ),
);
