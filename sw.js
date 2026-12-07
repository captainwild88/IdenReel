const CACHE = "idenreel-v1";
const FILES = [
  "./index.html",
  "./404.html",
  "./manifest.webmanifest",
  "./robots.txt",
  "./css/app.css",
  "./js/config.js",
  "./js/dom.js",
  "./js/queue.js",
  "./js/store.js",
  "./js/actions.js",
  "./js/speech.js",
  "./js/content.js",
  "./js/feed.js",
  "./js/sheets.js",
  "./js/views.js",
  "./js/app.js",
  "./data/ideas.json",
  "./assets/favicon.svg",
  "./assets/og.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon-32.png",
  "./assets/icons/mark.svg",
  "./assets/fonts/outfit-latin-400-normal.woff2",
  "./assets/fonts/outfit-latin-500-normal.woff2",
  "./assets/fonts/outfit-latin-600-normal.woff2",
  "./assets/fonts/outfit-latin-700-normal.woff2",
  "./assets/fonts/fraunces-latin-600-normal.woff2",
  "./assets/fonts/fraunces-latin-700-normal.woff2",
  "./assets/fonts/fraunces-latin-600-italic.woff2",
  "./assets/fonts/OFL-Outfit.txt",
  "./assets/fonts/OFL-Fraunces.txt",
  "./sw.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const scope = self.registration.scope;
    for (const path of FILES) {
      const url = new URL(path, scope).toString();
      const response = await fetch(url, { cache: "reload" });
      if (!response.ok) throw new Error(`Precache failed ${url} ${response.status}`);
      await cache.put(url, response);
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        if (fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch {
        const cached = await cache.match(request);
        if (cached) return cached;
        const index = await cache.match(new URL("index.html", self.registration.scope).toString());
        if (index) return index;
        return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    const network = fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => null);
    if (cached) return cached;
    const fresh = await network;
    if (fresh) return fresh;
    return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
  })());
});
