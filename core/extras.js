// FreeCore extras: small optional helpers that several Free apps were
// re-implementing on their own. Everything is opt-in; nothing here runs until
// an app calls it. core.js re-exports all of it, so apps keep importing one file:
//   import { plural, formatList, notify, confetti, onboarding, readShareTarget, storageByApp } from "../core/core.js";
//
// UI primitives (h, dialog, toast, icon) come in via initExtras() from core.js
// to avoid an import cycle (same pattern as suite.js).

let U = null;
export function initExtras(ui) { U = ui; }

const reduced = () => {
  const r = document.documentElement;
  return r.hasAttribute("data-reducemotion") || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
};

/* ------------------------------------------------------------------ i18n */

// plural(3, "song") -> "3 songs"; plural(1, "child", "children") -> "1 child".
// Uses Intl.PluralRules for the user's language (so 0 is "0 songs", and the
// number is formatted with the locale's separators: "12,500 songs").
// { num: false } returns just the word: plural(n, "file", "files", { num: false }).
export function plural(n, one, other, { num = true, locale } = {}) {
  const many = other == null ? one + "s" : other;
  let cat = "other";
  try { cat = new Intl.PluralRules(locale).select(Number(n)); } catch { cat = Number(n) === 1 ? "one" : "other"; }
  const word = cat === "one" ? one : many;
  if (!num) return word;
  let shown = String(n);
  try { shown = new Intl.NumberFormat(locale).format(n); } catch {}
  return shown + " " + word;
}

// formatList(["Radio", "Podcasts", "Books"]) -> "Radio, Podcasts, and Books" (in the user's language).
// type: "conjunction" (and) | "disjunction" (or) | "unit"; style: "long" | "short" | "narrow".
export function formatList(items, { type = "conjunction", style = "long", locale } = {}) {
  const list = Array.from(items || [], String);
  try { return new Intl.ListFormat(locale, { type, style }).format(list); }
  catch {
    if (list.length < 2) return list.join("");
    return list.slice(0, -1).join(", ") + (type === "disjunction" ? " or " : " and ") + list[list.length - 1];
  }
}

/* ---------------------------------------------------------- notifications */

// notifyPermission() -> "granted" | "denied" | "default" | "unsupported"
export function notifyPermission() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

// askNotify({ why }) explains first (in our own dialog), then shows the
// browser's permission prompt only if the person says yes. Never nags: a "Not
// now" is remembered for 30 days per app. Resolves true when allowed.
export async function askNotify({ why = "so we can remind you", app = document.documentElement.dataset.app || "app", force = false } = {}) {
  const p = notifyPermission();
  if (p === "granted") return true;
  if (p === "denied" || p === "unsupported") {
    if (force && U) U.toast(p === "denied" ? "Notifications are blocked for this site. Allow them in your browser's site settings." : "This browser can't show notifications.");
    return false;
  }
  const key = "freecore.notify.later." + app;
  let later = 0;
  try { later = +localStorage.getItem(key) || 0; } catch {}
  if (!force && Date.now() - later < 30 * 864e5) return false;
  if (U) {
    const ok = await U.dialog({ title: "Turn on notifications?", body: `Allow notifications ${why}. They're created on this device; nothing is sent to a server.`,
      actions: [{ label: "Not now", value: false }, { label: "Allow", value: true, primary: true }] });
    if (!ok) { try { localStorage.setItem(key, String(Date.now())); } catch {} return false; }
  }
  try { return (await Notification.requestPermission()) === "granted"; } catch { return false; }
}

// notify(title, { body, tag, icon, url, silent, requireInteraction, data, ask, why, onclick })
// Shows a notification (through the service worker when there is one, which is
// required on Android). With `ask: true` it runs askNotify() first when needed.
// Falls back to a toast when notifications aren't allowed. Resolves true if a
// system notification was shown.
export async function notify(title, opts = {}) {
  const { ask = false, why, onclick, fallback = true, url: rawUrl, ...rest } = opts;
  // Only ever navigate to a web page (never a javascript:/data: URL taken from stored data).
  const url = rawUrl ? navUrl(rawUrl) : "";
  let allowed = notifyPermission() === "granted";
  if (!allowed && ask) allowed = await askNotify({ why });
  if (!allowed) {
    if (fallback && U) U.toast(rest.body ? `${title}: ${rest.body}` : title, url ? { action: "Open", onAction: () => { location.href = url; } } : {});
    return false;
  }
  const options = { icon: rest.icon || appIconUrl(), badge: rest.badge || appIconUrl(), ...rest, data: { ...(rest.data || {}), url: url || location.href } };
  try {
    const reg = navigator.serviceWorker && (await Promise.race([navigator.serviceWorker.getRegistration(), new Promise((r) => setTimeout(r, 800))]));
    if (reg && reg.showNotification && !onclick) { await reg.showNotification(title, options); return true; }
  } catch {}
  try {
    const n = new Notification(title, options);
    n.onclick = () => { try { window.focus(); } catch {} if (onclick) onclick(n); else if (url) location.href = url; n.close(); };
    return true;
  } catch { return false; }
}
const navUrl = (u) => { try { const x = new URL(String(u), location.href); return x.protocol === "https:" || x.protocol === "http:" ? x.href : ""; } catch { return ""; } };
const appIconUrl = () => { const l = document.querySelector('link[rel="apple-touch-icon"], link[rel="icon"]'); return l ? l.href : undefined; };

/* ------------------------------------------------------------ celebration */

// confetti({ colors, count, origin: {x, y} (0..1 of the viewport), duration })
// A short burst of confetti on a throwaway canvas. Does nothing with reduced
// motion or on low-end / data-saver devices (returns false), so it's always safe to call.
export function confetti({ colors, count = 90, origin = { x: 0.5, y: 0.35 }, duration = 2200 } = {}) {
  if (reduced()) return false;
  const root = document.documentElement;
  if (root.hasAttribute("data-lowend")) count = Math.min(count, 24);
  const accent = getComputedStyle(root).getPropertyValue("--accent").trim() || "#2f6fed";
  const cols = colors || [accent, "#e0405e", "#1f9d6b", "#f5a524", "#7a4dff", "#0b8fd6", "#e5484d"];
  const dpr = Math.min(2, devicePixelRatio || 1);
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.className = "fc-confetti";
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  Object.assign(c.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", pointerEvents: "none", zIndex: "2000" });
  (document.fullscreenElement || document.body).append(c);
  const g = c.getContext("2d");
  if (!g) { c.remove(); return false; }
  const ox = origin.x * c.width, oy = origin.y * c.height;
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = (4 + Math.random() * 9) * dpr;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6 * dpr, s: (5 + Math.random() * 6) * dpr, c: cols[(Math.random() * cols.length) | 0], r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35 };
  });
  const t0 = performance.now();
  return new Promise((done) => {
    const step = (t) => {
      const k = (t - t0) / duration;
      g.clearRect(0, 0, c.width, c.height);
      g.globalAlpha = Math.max(0, 1 - Math.max(0, k - 0.7) / 0.3);
      for (const p of parts) {
        p.vy += 0.35 * dpr; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore();
      }
      if (k < 1) requestAnimationFrame(step); else { c.remove(); done(true); }
    };
    requestAnimationFrame(step);
  });
}

// celebrate(message, opts) = confetti + a toast + a success vibration where allowed.
export function celebrate(message, opts = {}) {
  confetti(opts);
  try { if (navigator.vibrate && document.documentElement.dataset.input === "touch") navigator.vibrate([12, 40, 18]); } catch {}
  if (message && U) U.toast(message, opts.toast || {});
}

/* ------------------------------------------------------------- onboarding */

// onboarding(id, steps, { force }) -> Promise<"done" | "skipped" | "seen">
// A tiny first-run tour. Each step: { target: selector | Element (optional), title, text }.
// Shown once per id (remembered in localStorage "freecore.tour.<id>"); steps whose
// target is missing or hidden are skipped. Keyboard: Enter / → next, ← back, Esc skip.
export function onboarding(id, steps, { force = false } = {}) {
  const key = "freecore.tour." + id;
  try { if (!force && localStorage.getItem(key)) return Promise.resolve("seen"); } catch {}
  if (!U || !steps || !steps.length) return Promise.resolve("skipped");
  const { h } = U;
  const visible = (el) => el && el.getClientRects().length > 0;
  const list = steps.map((s) => ({ ...s, el: typeof s.target === "string" ? document.querySelector(s.target) : s.target || null }))
    .filter((s) => !s.target || visible(s.el));
  if (!list.length) return Promise.resolve("skipped");
  return new Promise((resolve) => {
    const prev = document.activeElement;
    let i = 0;
    const ring = h("div.fc-tour-ring", { "aria-hidden": "true" });
    const title = h("h3"), text = h("p"), count = h("span.small.muted");
    const backBtn = h("button.btn.ghost.sm", { type: "button", onclick: () => go(i - 1) }, "Back");
    const nextBtn = h("button.btn.primary.sm", { type: "button", onclick: () => go(i + 1) }, "Next");
    const bubble = h("div.fc-tour", { role: "dialog", "aria-modal": "false", "aria-live": "polite", tabindex: "-1" },
      title, text, h("div.row", count, h("span.grow"), h("button.btn.ghost.sm", { type: "button", onclick: () => end("skipped") }, "Skip"), backBtn, nextBtn));
    const layer = h("div.fc-tour-layer", ring, bubble);
    const end = (how) => {
      try { localStorage.setItem(key, String(Date.now())); } catch {}
      layer.remove();
      removeEventListener("keydown", onKey, true); removeEventListener("resize", place);
      if (prev && prev.focus) prev.focus();
      resolve(how);
    };
    const place = () => {
      const s = list[i], el = s.el;
      if (el && visible(el)) {
        el.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" });
        const r = el.getBoundingClientRect(), pad = 6;
        Object.assign(ring.style, { display: "block", left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
        const bw = Math.min(340, innerWidth - 24), below = r.bottom + 14 + 170 < innerHeight;
        Object.assign(bubble.style, { width: bw + "px", left: Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2)) + "px",
          top: below ? r.bottom + 14 + "px" : "auto", bottom: below ? "auto" : innerHeight - r.top + 14 + "px", transform: "none" });
      } else {
        ring.style.display = "none";
        Object.assign(bubble.style, { width: Math.min(380, innerWidth - 24) + "px", left: "50%", top: "50%", bottom: "auto", transform: "translate(-50%, -50%)" });
      }
    };
    const go = (n) => {
      if (n < 0) return;
      if (n >= list.length) return end("done");
      i = n;
      title.textContent = list[i].title || "";
      text.textContent = list[i].text || "";
      count.textContent = `${i + 1} of ${list.length}`;
      backBtn.style.visibility = i ? "visible" : "hidden";
      nextBtn.textContent = i === list.length - 1 ? "Done" : "Next";
      place();
      nextBtn.focus({ preventScroll: true });
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end("skipped"); }
      else if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); go(i + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(i - 1); }
    };
    addEventListener("keydown", onKey, true);
    addEventListener("resize", place);
    (document.fullscreenElement || document.body).append(layer);
    go(0);
  });
}
export function resetOnboarding(id) { try { localStorage.removeItem("freecore.tour." + id); } catch {} }

/* ------------------------------------------------------------ share target */

// For a manifest "share_target" with method GET (params title/text/url):
// readShareTarget() -> { title, text, url } or null. A link shared from apps that
// only fill `text` is pulled out into `url`. With { clean: true } (default) the
// query is removed from the address bar so a reload doesn't share again.
// The query is untrusted (anyone can send a link with ?url=javascript:...), so
// `url` is only ever an http(s) address; anything else stays in `text` as plain
// words. Each field is capped at SHARE_MAX characters.
const SHARE_MAX = 8192;
export const webUrl = (u) => {
  const s = String(u || "").trim();
  try { const x = new URL(s); return x.protocol === "https:" || x.protocol === "http:" ? s : ""; } catch { return ""; }
};
export function readShareTarget({ clean = true, params = { title: "title", text: "text", url: "url" } } = {}) {
  const q = new URLSearchParams(location.search);
  const get = (k) => String(q.get(k) || "").slice(0, SHARE_MAX);
  const out = { title: get(params.title), text: get(params.text), url: get(params.url) };
  if (!out.title && !out.text && !out.url) return null;
  if (out.url && !webUrl(out.url)) { out.text = [out.text, out.url].filter(Boolean).join(" "); out.url = ""; }
  else if (out.url) out.url = webUrl(out.url);
  if (!out.url) { const m = out.text.match(/https?:\/\/\S+/); if (m && webUrl(m[0])) { out.url = webUrl(m[0]); out.text = out.text.replace(m[0], "").trim(); } }
  if (clean) {
    for (const k of Object.values(params)) q.delete(k);
    const qs = q.toString();
    try { history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } catch {}
  }
  return out;
}
// canShareFiles(files) -> true when the system share sheet can take these files.
export function canShareFiles(files) {
  try { return !!(navigator.canShare && navigator.canShare({ files: Array.from(files || []) })); } catch { return false; }
}

/* ------------------------------------------------------- storage by app */

// How much each Free app stores on this device. Read-only: databases are only
// opened if the browser lists them (so nothing is ever created by looking).
// apps: the registry (APPS). Returns [{ app, local, db, dbs: [{ name, bytes, records, approx }], caches, total }]
// Bytes are estimates (localStorage counted as UTF-16, IndexedDB from record
// sizes, Blobs by their size); `approx` is true when a big store was sampled.
export async function storageByApp(apps, { sampleMax = 4000 } = {}) {
  const prefixesOf = (a) => {
    const folder = (a.path.match(/\/(Free\w+)\/$/) || [])[1];
    const p = new Set();
    if (a.id === "hub") p.add("freecore"); else { p.add("free" + a.id); if (folder) p.add(folder.toLowerCase()); }
    return [...p];
  };
  const rows = apps.map((a) => ({ app: a, prefixes: prefixesOf(a), local: 0, db: 0, dbs: [], caches: 0, total: 0 }));
  const owner = (name) => {
    const n = String(name).toLowerCase();
    return rows.find((r) => r.prefixes.some((p) => n === p || n.startsWith(p + ".") || n.startsWith(p + "-") || n.startsWith(p + ":")));
  };
  // localStorage
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), r = owner(k);
      if (r) r.local += (k.length + (localStorage.getItem(k) || "").length) * 2;
    }
  } catch {}
  // IndexedDB (only databases that already exist)
  let names = [];
  try { if (indexedDB.databases) names = (await indexedDB.databases()).map((d) => d.name).filter(Boolean); } catch {}
  for (const name of names) {
    const r = owner(name);
    if (!r) continue;
    try { const info = await sizeDB(name, sampleMax); r.dbs.push({ name, ...info }); r.db += info.bytes; } catch {}
  }
  // Cache Storage (offline copies of each app): count entries only
  try {
    if (self.caches) for (const k of await caches.keys()) { const r = owner(k); if (r) r.caches += (await (await caches.open(k)).keys()).length; }
  } catch {}
  for (const r of rows) r.total = r.local + r.db;
  return rows.map(({ prefixes, ...r }) => r);
}

function sizeOf(v, depth = 0) {
  if (v == null) return 8;
  if (depth > 30) return 0;
  switch (typeof v) {
    case "string": return v.length * 2;
    case "number": return 8;
    case "boolean": return 4;
    case "object": {
      if (typeof Blob !== "undefined" && v instanceof Blob) return v.size;
      if (v instanceof ArrayBuffer) return v.byteLength;
      if (ArrayBuffer.isView(v)) return v.byteLength;
      if (v instanceof Date) return 8;
      if (Array.isArray(v)) { let n = 16; for (const x of v) n += sizeOf(x, depth + 1); return n; }
      let n = 16;
      for (const k in v) n += k.length * 2 + sizeOf(v[k], depth + 1);
      return n;
    }
    default: return 0;
  }
}

function sizeDB(name, sampleMax) {
  return new Promise((resolve, reject) => {
    let created = false;
    const req = indexedDB.open(name);
    // If it didn't exist after all, abort so we never create an empty database
    // (that would stop the app from creating its stores later).
    req.onupgradeneeded = () => { created = true; try { req.transaction.abort(); } catch {} };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("blocked"));
    req.onsuccess = async () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (created) { db.close(); return resolve({ bytes: 0, records: 0, approx: false }); }
      let bytes = 0, records = 0, approx = false;
      try {
        for (const s of Array.from(db.objectStoreNames)) {
          const out = await new Promise((res) => {
            let n = 0, b = 0, total = 0;
            const tx = db.transaction(s, "readonly"), os = tx.objectStore(s);
            const cnt = os.count();
            cnt.onsuccess = () => { total = cnt.result; };
            const cur = os.openCursor();
            cur.onsuccess = () => {
              const c = cur.result;
              if (!c || n >= sampleMax) return;
              b += sizeOf(c.key) + sizeOf(c.value); n++;
              c.continue();
            };
            tx.oncomplete = () => res({ n, b, total });
            tx.onerror = tx.onabort = () => res({ n, b, total: n });
          });
          records += out.total;
          if (out.total > out.n && out.n) { approx = true; bytes += (out.b / out.n) * out.total; } else bytes += out.b;
        }
      } finally { db.close(); }
      resolve({ bytes: Math.round(bytes), records, approx });
    };
  });
}

// Read from an existing database without creating it (used by the hub's Today view).
// peekDB(name, store, key) -> value; peekDB(name, store) -> all values;
// peekDB(name, store, undefined, { entries: true }) -> [[key, value], ...].
// Resolves undefined when the database/store/key isn't there.
export function peekDB(name, store, key, { entries = false } = {}) {
  return new Promise((resolve) => {
    let created = false;
    let req;
    try { req = indexedDB.open(name); } catch { return resolve(undefined); }
    req.onupgradeneeded = () => { created = true; try { req.transaction.abort(); } catch {} };
    req.onerror = req.onblocked = () => resolve(undefined);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      if (created || !db.objectStoreNames.contains(store)) { db.close(); return resolve(undefined); }
      try {
        const os = db.transaction(store, "readonly").objectStore(store);
        if (entries) {
          const ks = os.getAllKeys(), vs = os.getAll();
          vs.onsuccess = () => { db.close(); resolve((ks.result || []).map((k, i) => [k, vs.result[i]])); };
          vs.onerror = () => { db.close(); resolve(undefined); };
          return;
        }
        const r = key === undefined ? os.getAll() : os.get(key);
        r.onsuccess = () => { db.close(); resolve(r.result); };
        r.onerror = () => { db.close(); resolve(undefined); };
      } catch { db.close(); resolve(undefined); }
    };
  });
}
