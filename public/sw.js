// Offline shell for the installed PWA (iOS, Android and desktop). Financial data (/api) is never
// cached: it stays on the server and is always fetched fresh. A queued money write is never replayed
// from the browser; the server stays authoritative.
const CACHE = "penny-v3-pwa-3";
const OFFLINE_URL = "/offline.html";
const OFFLINE_SCRIPT = "/offline.js";
const PRECACHE = [
  OFFLINE_URL,
  OFFLINE_SCRIPT,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        // One missing icon must not block the whole offline shell.
        Promise.allSettled(PRECACHE.map((url) => cache.add(url))),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
        ),
      // Prune hashed build assets from the previous deployment; this build's chunks are fetched
      // on demand and re-cached, so old _next/static entries never accumulate.
      caches.open(CACHE).then((cache) =>
        cache
          .keys()
          .then((keys) => {
            const stale = keys.filter((request) => {
              try {
                return new URL(request.url).pathname.startsWith("/_next/static/");
              } catch {
                return false;
              }
            });
            return Promise.all(stale.map((request) => cache.delete(request)));
          })
          .catch(() => undefined),
      ),
      self.registration.navigationPreload?.enable?.(),
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Never cache or intercept financial API responses, non-GET requests or other origins.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  // Pages: network first, never cached (HTML can contain household data). Follow redirects so
  // the lock screen, onboarding and /markets redirects behave normally; the offline shell is shown
  // only when the network is unreachable, never for an HTTP error or redirect response.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          let response = await event.preloadResponse?.catch?.(() => undefined);
          if (
            !response ||
            response.type === "opaqueredirect" ||
            (response.status >= 300 && response.status < 400)
          ) {
            // A navigate Request cannot be fetched with a different redirect mode, so follow
            // redirects through a plain same-origin request (keeps cookies, returns the final page).
            response = await fetch(request.url, {
              credentials: "include",
              redirect: "follow",
              headers: {
                accept: request.headers.get("accept") ?? "text/html,application/xhtml+xml",
              },
            });
          }
          if (response) return response;
          return (await caches.match(OFFLINE_URL)) ?? Response.error();
        } catch {
          return (await caches.match(OFFLINE_URL)) ?? Response.error();
        }
      })(),
    );
    return;
  }

  // The manifest changes when the locale/runtime changes: network first, cached copy as fallback.
  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? Response.error()),
    );
    return;
  }

  // Hashed build assets, icons and the offline shell never change under the same URL: cache first.
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === OFFLINE_URL ||
    url.pathname === OFFLINE_SCRIPT
  ) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok && response.type === "basic") {
              const copy = response.clone();
              void caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("push", (event) => {
  let payload = { title: "Penny", body: "You have an update", url: "" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // A plain-text push is still a valid notification.
    if (event.data) payload.body = event.data.text();
  }
  event.waitUntil(
    (async () => {
      if (!payload.url) {
        // The server sends a url for v3 pushes; when it is missing, point an open v3 client at /v3
        // and keep the v2.2 start route otherwise.
        try {
          const clients = await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true,
          });
          const v3Open = clients.some((client) => new URL(client.url).pathname.startsWith("/v3"));
          payload.url = v3Open ? "/v3" : "/";
        } catch {
          payload.url = "/";
        }
      }
      await self.registration.showNotification(payload.title, {
        body: payload.body,
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        data: { url: payload.url },
        tag: payload.tag,
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existing = clients.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (existing) {
        existing.focus();
        return existing.navigate(target);
      }
      return self.clients.openWindow(target);
    }),
  );
});
