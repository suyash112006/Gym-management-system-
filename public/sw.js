// Plexus Fitness OS — Service Worker for PWA Installability & Web Push Notifications
// Network-first (no-store) for HTML navigations AND Next.js RSC payloads so
// installed mobile apps always receive every Vercel deployment immediately.

const CACHE_NAME = "plexus-shell-v5";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(["/icon.svg", "/icons/icon-192.png"]))
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // Always fetch fresh HTML pages AND Next.js App Router RSC payloads from network.
  const isRsc =
    url.searchParams.has("_rsc") ||
    request.headers.get("rsc") === "1" ||
    request.headers.get("next-router-state-tree") !== null;

  if (request.mode === "navigate" || isRsc) {
    event.respondWith(
      fetch(request, { cache: "no-store" }).catch(async () => {
        const cached = await caches.match(request);
        return cached || Response.error();
      }),
    );
    return;
  }

  event.respondWith(
    fetch(request).catch(async () => {
      const cached = await caches.match(request);
      return cached || Response.error();
    }),
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "Plexus Fitness OS",
    body: "You have a new gym notification.",
    url: "/dashboard",
    tag: "plexus-general",
    timestamp: Date.now(),
    requireInteraction: false,
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    try {
      if (event.data) {
        payload.body = event.data.text();
      }
    } catch {
      // keep default body
    }
  }

  const iconUrl = new URL("/icons/icon-192.png", self.location.origin).href;

  event.waitUntil(
    self.registration.showNotification(payload.title || "Plexus Fitness OS", {
      body: payload.body || "You have a new gym notification.",
      icon: iconUrl,
      badge: iconUrl,
      tag: payload.tag || `plexus-${Date.now()}`,
      renotify: true,
      silent: false,
      requireInteraction: Boolean(payload.requireInteraction),
      timestamp: typeof payload.timestamp === "number" ? payload.timestamp : Date.now(),
      vibrate: [200, 100, 200],
      data: { url: payload.url || "/dashboard" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/dashboard";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) {
            return client.navigate(targetUrl);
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
