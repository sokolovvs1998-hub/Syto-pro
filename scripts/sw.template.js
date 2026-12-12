const CACHE = "syto-pro-v03-__HASH__";
const SCOPE = self.registration.scope;
const LANDING = new URL("./index.html", SCOPE).href;
const ASSETS = __ASSETS__;
const URLS = new Set(ASSETS.map((path) => new URL(path, SCOPE).href));

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const existed=await caches.has(CACHE),cache=await caches.open(CACHE);
      try{
        // Wait for every transfer in the current batch before cleaning a failed staging cache.
        for(let i=0;i<ASSETS.length;i+=16){
          const batch=await Promise.allSettled(ASSETS.slice(i,i+16).map(async path=>{
            const request=new Request(new URL(path,SCOPE),{cache:"reload"});
            if(/\/regional-v2\/pack-[a-f0-9]{64}\.json$/.test(path)){
              const existing=await caches.match(request);
              if(existing&&existing.ok){await cache.put(request,existing);return;}
            }
            await cache.add(request);
          }));
          const failure=batch.find(r=>r.status==="rejected");
          if(failure)throw failure.reason;
        }
      }catch(error){
        // Never discard an existing cache or the active version on a failed install.
        if(!existed)await caches.delete(CACHE);
        throw error;
      }
    })(),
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
