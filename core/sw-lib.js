// FreeCore service-worker library. An app's sw.js does:
//   importScripts("../core/sw-lib.js");
//   freecoreSW({ name: "freemusic", version: 1, shell: ["./", "index.html", ...], runtime: [/tile\.openstreetmap/] });
//
// - App + core files: network first (updates show at once), saved copy offline.
//   Only same-origin, GET, complete (200, non-redirected, not "no-store") answers
//   are saved. A page is saved once, without its ?query (share-target text, search
//   terms), so the cache doesn't fill up with copies or keep what was shared.
// - Offline, a page request falls back to this app's own index.html, but only for
//   this app's own folder: a scope that covers other apps' folders (the hub's)
//   never answers for them with its shell.
// - Cross-origin GETs matching `runtime` (artwork, map tiles): cache first,
//   kept in a size-capped cache so offline browsing still shows what you saw.
//   Opaque (no-CORS) answers are NOT kept: the browser counts each one as
//   megabytes of quota. An app can opt in with `opaque: N` (keeps at most N).
// - Media (audio/video, range requests) is never cached.
// - Old "<name>-v<n>" caches are removed when a new version activates.

/* global self, caches */
function freecoreSW({ name, version = 1, shell = [], core = true, runtime = [], runtimeMax = 600, opaque = 0 }) {
  const CACHE = `${name}-v${version}`;
  const RUNTIME = `${name}-runtime`;
  const VENDOR = "freecore-vendor";
  const CORE = core ? ["../core/core.js", "../core/core.css", "../core/icons.js", "../core/apps.js", "../core/device.js", "../core/install.js", "../core/spatial.js", "../core/suite.js", "../core/extras.js", "../core/links.js", "../core/pure.js", "../core/qr.js", "../core/messenger.js", "../core/intents.js", "../core/ocr.js", "../core/books-api.js", "../core/voice.js", "../core/voice-text.js", "../core/voice-worker.js", "../core/voice-picker.js", "../core/clean.js", "../core/study.js", "../core/decks.js"] : [];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Versions are numbers locally and an 8-hex commit stamp on the deployed site ("-v53aa1f05").
  const OLD = new RegExp("^" + esc(name) + "-v(?:\\d+|[0-9a-f]{8})$");
  // This app's own folder ("/FreeCore/FreeMusic/"), from where sw.js lives.
  const HOME = new URL("./", self.location.href).pathname;
  const isHomePage = (url) => url.origin === self.location.origin && (url.pathname === HOME || url.pathname === HOME + "index.html");
  const opaqueMax = Math.max(0, opaque === true ? 40 : Number(opaque) || 0);

  self.addEventListener("install", (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(shell.concat(CORE))).catch(() => {}).then(() => self.skipWaiting()));
  });
  self.addEventListener("activate", (e) => {
    e.waitUntil(caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => OLD.test(k) && k !== CACHE).map((k) => caches.delete(k))))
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
      if (opaqueMax) {
        // Opaque entries have their own, much smaller, cap.
        const op = [];
        for (const k of await c.keys()) { const r = await c.match(k); if (r && r.type === "opaque") op.push(k); }
        for (let i = 0; i < op.length - opaqueMax; i++) await c.delete(op[i]);
      }
    } finally { trimming = false; }
  }
  const storable = (res) => res && res.ok && res.status === 200 && res.type === "basic" && !res.redirected && !/no-store/i.test(res.headers.get("cache-control") || "");
  // Pages are kept under their address without ?query / #hash.
  const keyFor = (req, url) => (req.mode === "navigate" ? url.origin + url.pathname : req);
  const offlinePage = (url) => (isHomePage(url) || url.pathname.startsWith(HOME) && !url.pathname.slice(HOME.length).includes("/")
    ? caches.match(HOME + "index.html").then((r) => r || caches.match(HOME))
    : Promise.resolve(undefined));

  self.addEventListener("fetch", (e) => {
    const req = e.request;
    if (req.method !== "GET" || req.headers.has("range")) return;
    const url = new URL(req.url);
    const dest = req.destination;
    if (dest === "audio" || dest === "video") return;
    // Big vendored engines (OCR, voices): cache first in one shared cache that a
    // version bump never clears, so they download once and work offline. A new
    // vendored build must use a new file name.
    if (url.origin === self.location.origin && url.pathname.includes("/core/vendor/")) {
      e.respondWith(caches.open(VENDOR).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (storable(res)) c.put(req, res.clone()).catch(() => {});
        return res;
      }))).catch(() => fetch(req)));
      return;
    }
    if (url.origin === self.location.origin) {
      e.respondWith(
        fetch(req, { cache: "no-cache" }).then((res) => {
          if (storable(res)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(keyFor(req, url), copy)).catch(() => {}); }
          return res;
        }).catch(() => (req.mode === "navigate"
          ? caches.open(CACHE).then((c) => c.match(url.origin + url.pathname)).then((hit) => hit || caches.match(req, { ignoreSearch: true })).then((hit) => hit || offlinePage(url))
          : caches.match(req))
          .then((hit) => hit || Response.error())),
      );
      return;
    }
    if (runtime.some((re) => re.test(req.url))) {
      e.respondWith(caches.open(RUNTIME).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
        if ((res.ok && res.status === 200) || (opaqueMax && res.type === "opaque")) { c.put(req, res.clone()).then(trim, () => {}); }
        return res;
      }))));
    }
  });
}
self.freecoreSW = freecoreSW;
