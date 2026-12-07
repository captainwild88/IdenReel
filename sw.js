/* IdenReel service worker.
   Network-first for HTML, JS, CSS, and JSON so a phone that saved a 404
   (or an old copy) recovers on the next load. Cache is only a fallback,
   and only when the saved response looks like the right kind of file.
   Fetch by URL string, not by the original Request: WebKit can leave
   fetch(event.request) unsettled when the page used a non-default cache mode. */
const CACHE = "idenreel-v2";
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
  "./js/guard.js",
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

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function cleanUrl(input) {
  const url = new URL(input, self.registration.scope);
  url.searchParams.delete("idenreel-fresh");
  url.searchParams.delete("precache");
  return url;
}

function wantsBypass(input) {
  const url = new URL(input, self.registration.scope);
  return url.searchParams.has("idenreel-fresh") || url.searchParams.has("precache");
}

function kind(pathname) {
  if (pathname.endsWith(".js")) return "js";
  if (pathname.endsWith(".json")) return "json";
  if (pathname.endsWith(".css")) return "css";
  if (pathname.endsWith(".html") || pathname.endsWith("/")) return "html";
  return "other";
}

function acceptable(response, url) {
  if (!response || !response.ok) return false;
  const type = (response.headers.get("content-type") || "").toLowerCase();
  const file = kind(url.pathname);
  if (file === "js") return type.includes("javascript") || type.includes("ecmascript");
  if (file === "json") return type.includes("json");
  if (file === "css") return type.includes("css");
  if (file === "html") return type.includes("html");
  return true;
}

function networkFirst(url) {
  const file = kind(url.pathname);
  return file === "html" || file === "js" || file === "json" || file === "css";
}

async function fromNetwork(url) {
  const bust = new URL(url.toString());
  if (networkFirst(bust)) bust.searchParams.set("idenreel-net", String(Date.now()));
  return withTimeout(fetch(bust.toString()), 8000);
}

async function fromCache(cache, url) {
  const cached = await cache.match(url.toString());
  if (cached && acceptable(cached, url)) return cached;
  return null;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (path) => {
      const stored = new URL(path, self.registration.scope);
      try {
        const response = await fromNetwork(stored);
        if (acceptable(response, stored)) await cache.put(stored.toString(), response);
      } catch {
        /* A missing file must not keep this worker from replacing a broken one. */
      }
    }));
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
  let url;
  try {
    url = cleanUrl(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const bypass = wantsBypass(request.url);
    const navigation = request.mode === "navigate";

    if (bypass || navigation || networkFirst(url)) {
      try {
        const fresh = await fromNetwork(url);
        const html = (fresh.headers.get("content-type") || "").toLowerCase().includes("html");
        const good = navigation ? fresh.ok && html : acceptable(fresh, url);
        if (good) {
          try {
            await cache.put(url.toString(), fresh.clone());
            if (navigation) {
              await cache.put(new URL("index.html", self.registration.scope).toString(), fresh.clone());
            }
          } catch {
            /* A redirected response cannot be stored. The network copy is still usable. */
          }
          return fresh;
        }
      } catch {
        /* Network failed or timed out. Fall through to cache. */
      }
      if (!bypass) {
        const cached = await fromCache(cache, url);
        if (cached) return cached;
        if (navigation) {
          const index = await fromCache(cache, new URL("index.html", self.registration.scope));
          if (index) return index;
        }
      }
      return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }

    const cached = await fromCache(cache, url);
    if (cached) {
      fromNetwork(url).then((fresh) => {
        if (acceptable(fresh, url)) cache.put(url.toString(), fresh);
      }).catch(() => {});
      return cached;
    }
    try {
      const fresh = await fromNetwork(url);
      if (fresh && fresh.ok) cache.put(url.toString(), fresh.clone());
      return fresh;
    } catch {
      return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  })().catch(() => new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } })));
});
