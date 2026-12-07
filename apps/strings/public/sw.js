/* Offline support: precache the app shell and serve cached assets when offline. */
const CACHE = "strings-portal-v2";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(async () => {
          if (hit) return hit;
          if (req.mode === "navigate") {
            return (
              (await cache.match("./")) ||
              (await cache.match("./index.html")) ||
              new Response("Offline", { status: 503, statusText: "Offline" })
            );
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        });
      return hit || net;
    }),
  );
});
