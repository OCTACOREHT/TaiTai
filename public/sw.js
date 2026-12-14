self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Requis par certains navigateurs Chromium pour valider l'installabilité PWA
self.addEventListener("fetch", () => {
  // Laisse passer toutes les requêtes réseau normalement sans bloquer Next.js
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "TaïTaï — Carte Fidélité",
    body: "Vous avez une nouvelle notification TaïTaï !",
    url: "/fidelite/carte",
    tag: "taitai-loyalty",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "TaïTaï", {
      body: payload.body,
      icon: "/icons/pwa-192x192.png",
      badge: "/icons/pwa-192x192.png",
      tag: payload.tag || "taitai-loyalty",
      renotify: true,
      vibrate: [180, 80, 180],
      data: { url: payload.url || "/fidelite/carte" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification.data && event.notification.data.url) || "/fidelite/carte";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url === targetUrl && "focus" in client) {
            return client.focus();
          }
        }
        for (const client of windowClients) {
          if (
            client.url.startsWith(self.location.origin) &&
            "focus" in client &&
            "navigate" in client
          ) {
            return client.navigate(targetUrl).then((c) => (c ? c.focus() : null));
          }
        }
        return self.clients.openWindow(targetUrl);
      }),
  );
});
