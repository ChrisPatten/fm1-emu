// Service worker: makes the page an offline-capable app. Same-origin files only (the firmwares are
// fetched from their authors' sites by the page itself and kept by persistence.js, untouched here).
// Network first, so a new build is picked up as soon as there is a connection; the cache answers
// when the network fails or takes longer than TIMEOUT.
const CACHE = "fm1-app-v1";
const TIMEOUT = 4000;
const CORE = [
  "./", "index.html", "style.css", "app.css", "app.js", "main.js", "panel3d.js", "persistence.js", "tryout.js",
  "worklet.js", "jit.js", "fwsc.js", "firmwares.json", "fm1_web.wasm", "fm1.glb", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "fonts/archivo-latin.woff2",
  "smk37/", "smk37/index.html", "smk37/firmwares.json", "smk37/manifest.webmanifest",
  "smk37/main.js", "smk37/app.js", "smk37/fm1_web.wasm", "smk37/worklet.js", "smk37/persistence.js",
  "smk37/tryout.js", "smk37/jit.js", "smk37/fwsc.js", "smk37/style.css", "smk37/app.css",
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // one file missing (a build without the SMK-37 page, say) must not stop the rest
    await Promise.all(CORE.map((f) => cache.add(new Request(f, { cache: "reload" })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || req.headers.has("range")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = () => cache.match(req, { ignoreSearch: true });
    try {
      const net = await Promise.race([
        fetch(req),
        new Promise((_, no) => setTimeout(() => no(new Error("slow")), TIMEOUT)),
      ]);
      // (one copy per file: an older build's, under its own ?v=, goes, so offline never mixes builds)
      if (net.ok) { const copy = net.clone(); cache.delete(req, { ignoreSearch: true }).then(() => cache.put(req, copy)).catch(() => {}); }
      return net;
    } catch (e) {
      const hit = await cached();
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await cache.match("index.html", { ignoreSearch: true }); if (home) return home; }
      return fetch(req);   // (the network after all, once more: with no cached copy there is nothing else to give)
    }
  })());
});
