const CACHE = "syto-pro-v03-__HASH__";
const SCOPE = self.registration.scope;
const LANDING = new URL("./index.html", SCOPE).href;
const ASSETS = __ASSETS__;
const URLS = new Set(ASSETS.map((path) => new URL(path, SCOPE).href));

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          ASSETS.map((path) => new Request(path, { cache: "reload" })),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("syto-pro-v03-") && key !== CACHE)
              .map((key) => caches.delete(key)),
          ),
        ),
    ]),
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "UPDATE") self.skipWaiting();
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(SCOPE)) return;
  if (request.mode === "navigate") {
    const path = new URL(request.url).pathname;
    if (path !== new URL(SCOPE).pathname && path !== new URL(LANDING).pathname)
      return;
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(LANDING))
        .then((response) => response || fetch(request)),
    );
    return;
  }
  if (URLS.has(request.url)) {
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(request))
        .then((response) => response || fetch(request)),
    );
  }
});
