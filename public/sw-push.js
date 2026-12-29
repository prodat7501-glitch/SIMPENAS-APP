// Dedicated lightweight Service Worker for ESPINAS Web Push Notifications
// Zero precaching so activation is instant (<100ms) on mobile & slow connections.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "ESPINAS",
    body: "Ada pembaruan jadwal perjalanan dinas Anda.",
    url: "/notifikasi",
    tag: "espinas-general",
    icon: "/icons/icon-maskable-192.png",
    badge: "/icons/icon-192.png",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon || "/icons/icon-maskable-192.png",
    badge: payload.badge || "/icons/icon-192.png",
    tag: payload.tag || "espinas-general",
    renotify: true,
    vibrate: [150, 80, 150],
    data: {
      url: payload.url || "/notifikasi",
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/notifikasi";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if ("navigate" in client && targetUrl) {
              return client.navigate(targetUrl).catch(() => client);
            }
            return client;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
