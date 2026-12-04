// FreeCore service-worker library. An app's sw.js does:
//   importScripts("../core/sw-lib.js");
//   freecoreSW({ name: "freemusic", version: 1, shell: ["./", "index.html", ...], runtime: [/tile\.openstreetmap/] });
//
// - App + core files: network first (updates show at once), saved copy offline.
// - Cross-origin GETs matching `runtime` (artwork, map tiles): cache first,
//   kept in a size-capped cache so offline browsing still shows what you saw.
// - Media (audio/video, range requests) is never cached.

/* global self, caches */
function freecoreSW({ name, version = 1, shell = [], core = true, runtime = [], runtimeMax = 600 }) {
  const CACHE = `${name}-v${version}`;
  const RUNTIME = `${name}-runtime`;
  const CORE = core ? ["../core/core.js", "../core/core.css", "../core/icons.js", "../core/apps.js", "../core/device.js", "../core/install.js", "../core/spatial.js", "../core/suite.js", "../core/extras.js", "../core/links.js", "../core/pure.js", "../core/qr.js"] : [];

  self.addEventListener("install", (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(shell.concat(CORE))).catch(() => {}).then(() => self.skipWaiting()));
  });
  self.addEventListener("activate", (e) => {
    e.waitUntil(caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith(name + "-v") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
  });

  let trimming = false;
  async function trim() {
    if (trimming) return;
    trimming = true;
    try {
      const c = await caches.open(RUNTIME);
      const ks = await c.keys();
      for (let i = 0; i < ks.length - runtimeMax; i++) await c.delete(ks[i]);
    } finally { trimming = false; }
  }

  self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET" || req.headers.has("range")) return;
    const url = new URL(req.url);
    const dest = req.destination;
    if (dest === "audio" || dest === "video") return;
    if (url.origin === self.location.origin) {
      e.respondWith(
        fetch(req, { cache: "no-cache" }).then((res) => {
          if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        }).catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" })
          .then((hit) => hit || (req.mode === "navigate" ? caches.match("index.html") || caches.match("./") : Response.error()))),
      );
      return;
    }
    if (runtime.some((re) => re.test(req.url))) {
      e.respondWith(caches.open(RUNTIME).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === "opaque") { c.put(req, res.clone()); trim(); }
        return res;
      }))));
    }
  });
}
self.freecoreSW = freecoreSW;
