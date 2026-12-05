// FreeCore runtime — the shared foundation every Free app is built on.
// Plain ES modules, no framework, no build step. Import what you need:
//   import { h, shell, toast, db, store, router } from "../core/core.js";
import { icon } from "./icons.js";
import { durationText } from "./pure.js";
export { icon };

/* ------------------------------------------------------------------ DOM */

// Free apps build UI with `cond ? node : null`. Native append/replaceChildren
// would print those as the text "null"/"false", so skip them suite-wide.
for (const proto of [Element.prototype, DocumentFragment.prototype]) {
  for (const name of ["append", "prepend", "replaceChildren"]) {
    const orig = proto[name];
    if (!orig || orig.__fc) continue;
    const wrapped = function (...nodes) { return orig.apply(this, nodes.filter((n) => n != null && n !== false)); };
    wrapped.__fc = true;
    proto[name] = wrapped;
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* --------------------------------------------------------- safe markup */
// Stored data can come from anywhere (a restored backup, an imported file, a
// shared link), so h() never lets it run code:
//   - `html` / `innerHTML` go through safeHTML(): scripts, frames, plugins,
//     <base>/<meta>/<link>, on* handler attributes, srcdoc and javascript:/
//     vbscript:/data: (non-image) URLs are removed. Ordinary markup (icons,
//     formatted text, images, tables, inline styles) is untouched.
//   - on<event> attributes are only ever listeners (a string is ignored).
//   - URL attributes (href, src, action, ...) refuse script URLs.
//   - outerHTML / srcdoc can't be set through h() at all.
// This matters because h(tag, value) treats a plain-object `value` as attrs:
// a restored record whose "title" is { html: "<img onerror=...>" } would
// otherwise become markup.
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "data", "background", "cite", "longdesc", "lowsrc", "dynsrc", "ping", "codebase", "manifest", "icon"]);
const BLOCKED_PROPS = new Set(["outerhtml", "srcdoc", "insertadjacenthtml", "sethtmlunsafe", "__proto__", "constructor", "prototype"]);
const DROP_TAGS = new Set(["SCRIPT", "IFRAME", "FRAME", "FRAMESET", "OBJECT", "EMBED", "APPLET", "BASE", "META", "LINK", "NOSCRIPT", "PORTAL", "FENCEDFRAME"]);
// Anything that could possibly carry script. Strings without it (icons, plain
// formatting) skip the clean-up walk, so the common case costs nothing extra.
const RISKY_HTML = /<\s*\/?\s*(script|iframe|frame|object|embed|applet|base|meta|link|noscript|portal|fencedframe|set|animate)\b|\bon[a-z]+\s*=|script|srcdoc|data\s*:|formaction|&#|&[a-z]+;/i;
// isSafeUrl("https://x") -> true; "javascript:..." / "vbscript:..." / "data:text/html,..." -> false.
// Relative URLs, #hashes, http(s), blob:, mailto:, tel:, data:image/... are fine.
export function isSafeUrl(url) {
  // Browsers ignore whitespace and control characters inside a scheme ("java\tscript:").
  const s = squash(url);
  if (SCRIPT_URL.test(s)) return false;
  return !/^data:(text\/html|application\/xhtml|text\/xml|application\/xml|multipart\/)/.test(s);
}
const SCRIPT_URL = /^(javascript|vbscript|livescript|mocha|jscript):/;
const squash = (v) => String(v ?? "").replace(/[\x00-\x20\x7f-\xa0]/g, "").toLowerCase();
// Should this attribute be dropped? (on* handlers, srcdoc, script URLs anywhere.)
function badAttr(name, value) {
  const n = String(name).toLowerCase();
  if (n.startsWith("on") || n === "srcdoc") return true;
  if (URL_ATTRS.has(n) || n.endsWith(":href")) return !isSafeUrl(value);
  return SCRIPT_URL.test(squash(value));
}
// Strips everything executable from a parsed tree (a DocumentFragment or Element).
export function cleanTree(root) {
  const all = root.querySelectorAll ? Array.from(root.querySelectorAll("*")) : [];
  for (const el of all) {
    const tag = String(el.tagName).toUpperCase();
    // SVG <set>/<animate> can rewrite an href to a script URL after the fact.
    if (DROP_TAGS.has(tag) || (/^(SET|ANIMATE|ANIMATEMOTION|ANIMATETRANSFORM)$/.test(tag) && /href/i.test(el.getAttribute("attributeName") || ""))) { el.remove(); continue; }
    // A nested <template> keeps its own (inert) fragment; clean that too.
    if (el.content && el.content.querySelectorAll) cleanTree(el.content);
    for (const a of Array.from(el.attributes || [])) if (badAttr(a.name, a.value)) el.removeAttribute(a.name);
  }
  return root;
}
// safeHTML(string) -> DocumentFragment with the markup minus anything that could run.
export function safeHTML(html) {
  const t = document.createElement("template");
  t.innerHTML = String(html ?? "");
  return cleanTree(t.content);
}
// Sets an element's markup safely (same result as innerHTML for ordinary markup).
export function setHTML(el, html) {
  const s = String(html ?? "");
  // Text-only elements (textarea, title, style...) parse markup as text anyway.
  if (!RISKY_HTML.test(s) || /^(TEXTAREA|TITLE|STYLE|XMP|PLAINTEXT|NOEMBED|NOFRAMES)$/.test(el.tagName)) { el.innerHTML = s; return el; }
  el.replaceChildren(safeHTML(s));
  return el;
}

// h("button.btn.primary", { onclick, title }, "Text", childNode, [more])
// Special attrs: html (sanitised markup, see safeHTML), style (object or string), dataset (object),
// class (string), on<event> (listener). null/false children are skipped.
export function h(tag, attrs, ...kids) {
  if (attrs == null || typeof attrs !== "object" || attrs instanceof Node || Array.isArray(attrs)) {
    if (attrs != null) kids.unshift(attrs);
    attrs = {};
  }
  // "tag#id.a.b" or "tag.a#id.b": #id and .classes may come in any order.
  let id = null;
  const [name, ...classes] = tag.replace(/#([\w-]+)/, (_, x) => { id = x; return ""; }).split(".");
  const el = document.createElement(name || "div");
  if (id) el.id = id;
  if (classes.length) el.className = classes.join(" ");
  let selValue;
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    const lk = k.toLowerCase();
    if (k === "html" || lk === "innerhtml") { setHTML(el, v); continue; }
    if (lk.startsWith("on") && typeof v !== "function") continue; // never an inline handler string
    if (BLOCKED_PROPS.has(lk)) continue;
    if ((URL_ATTRS.has(lk) || lk.endsWith(":href")) && !isSafeUrl(v)) continue;
    if (k === "class") el.className = (el.className ? el.className + " " : "") + v;
    else if (k === "style" && typeof v === "object") {
      for (const [p, val] of Object.entries(v)) {
        if (val == null) continue;
        if (p.startsWith("--") || p.includes("-")) el.style.setProperty(p, val); else el.style[p] = val;
      }
    }
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    // A textarea/select ignores a value *attribute*; set the property (select after its options exist).
    else if (k === "value" && (el.tagName === "TEXTAREA" || el.tagName === "SELECT")) selValue = v;
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, kids);
  if (selValue !== undefined) el.value = selValue;
  return el;
}
function append(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k instanceof Node ? k : String(k));
  }
}
// An element holding an icon: ic("play") or ic("play", "btn class")
export const ic = (name) => h("span", { html: icon(name), style: "display:contents" });
export const iconBtn = (name, label, onclick, cls = "") =>
  h("button.icon-btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", title: label, "aria-label": label, onclick, html: icon(name) });

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const clear = (el) => { while (el.firstChild) el.firstChild.remove(); return el; };

// Keeps a range input's filled-track colour in sync (--pct).
export function rangeFill(input) {
  const set = () => {
    const min = +input.min || 0, max = +input.max || 100;
    input.style.setProperty("--pct", ((+input.value - min) / (max - min || 1)) * 100 + "%");
  };
  input.addEventListener("input", set);
  set();
  return set;
}

/* -------------------------------------------------------------- utilities */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function debounce(fn, ms = 250) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
export function throttle(fn, ms = 250) {
  let last = 0, t;
  return (...a) => {
    const now = Date.now();
    clearTimeout(t);
    if (now - last >= ms) { last = now; fn(...a); }
    else t = setTimeout(() => { last = Date.now(); fn(...a); }, ms - (now - last));
  };
}
export function shuffleArray(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const fmt = {
  time(sec) {
    if (!isFinite(sec) || sec < 0) return "--:--";
    sec = Math.floor(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
  },
  bytes(n) {
    if (!n && n !== 0) return "";
    const u = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
    return (i ? n.toFixed(n < 10 ? 1 : 0) : n) + " " + u[i];
  },
  num(n) { return new Intl.NumberFormat(undefined, { notation: n >= 10000 ? "compact" : "standard" }).format(n || 0); },
  distance(m, units = settings.get("units")) {
    if (units === "imperial") {
      const ft = m * 3.28084;
      return ft < 1000 ? Math.round(ft / 10) * 10 + " ft" : (m / 1609.344).toFixed(m < 16093 ? 1 : 0) + " mi";
    }
    return m < 1000 ? Math.round(m / 5) * 5 + " m" : (m / 1000).toFixed(m < 10000 ? 1 : 0) + " km";
  },
  speed(mps, units = settings.get("units")) {
    return units === "imperial" ? Math.round(mps * 2.23694) + " mph" : Math.round(mps * 3.6) + " km/h";
  },
  duration: durationText, // 42 -> "42 s", 600 -> "10 min", 5400 -> "1 h 30 min" (3599 -> "1 h 0 min")
  ago(ts) {
    const s = (Date.now() - ts) / 1000;
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
    if (s < 60) return rtf.format(-Math.round(s), "second");
    if (s < 3600) return rtf.format(-Math.round(s / 60), "minute");
    if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
    if (s < 2592000) return rtf.format(-Math.round(s / 86400), "day");
    return new Date(ts).toLocaleDateString();
  },
  clock(d = new Date()) { return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); },
};

/* ---------------------------------------------------------------- network */

// fetch with a timeout, retries (on network errors / 5xx / 429) and JSON parsing.
export async function fetchJSON(url, opts = {}) {
  const { timeout = 15000, retries = 1, ...init } = opts;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    if (init.signal) { if (init.signal.aborted) ctl.abort(); else init.signal.addEventListener("abort", () => ctl.abort(), { once: true }); }
    try {
      const r = await fetch(url, { ...init, signal: ctl.signal });
      if (r.status === 429 || r.status >= 500) throw Object.assign(new Error("HTTP " + r.status), { retry: true });
      if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
      return await r.json();
    } catch (e) {
      lastErr = e;
      if (init.signal && init.signal.aborted) throw e;
      if (attempt < retries && (e.retry || e.name === "AbortError" || e instanceof TypeError)) { await sleep(600 * (attempt + 1)); continue; }
      throw e;
    } finally { clearTimeout(t); }
  }
  throw lastErr;
}

// A tiny memo cache for API calls, kept in sessionStorage for a while.
export async function cached(key, ttlMs, fn) {
  const k = "fc.cache." + key;
  try {
    const hit = JSON.parse(sessionStorage.getItem(k) || "null");
    if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  } catch {}
  const v = await fn();
  try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), v })); } catch {}
  return v;
}

export const online = () => navigator.onLine !== false;

/* ---------------------------------------------------------------- storage */

// store: namespaced localStorage JSON. Every app gets its own namespace; the
// "freecore" namespace is shared by the whole suite (theme, units, ...).
export function makeStore(ns) {
  const key = (k) => ns + "." + k;
  const subs = new Map();
  const s = {
    get(k, def) {
      try { const v = localStorage.getItem(key(k)); return v == null ? def : JSON.parse(v); } catch { return def; }
    },
    set(k, v) {
      try { localStorage.setItem(key(k), JSON.stringify(v)); } catch {}
      (subs.get(k) || []).forEach((f) => f(v));
    },
    remove(k) { try { localStorage.removeItem(key(k)); } catch {} },
    update(k, def, fn) { const v = fn(s.get(k, def)); s.set(k, v); return v; },
    on(k, f) { if (!subs.has(k)) subs.set(k, []); subs.get(k).push(f); },
  };
  window.addEventListener("storage", (e) => {
    if (!e.key || !e.key.startsWith(ns + ".")) return;
    const k = e.key.slice(ns.length + 1);
    (subs.get(k) || []).forEach((f) => f(s.get(k)));
  });
  return s;
}
export const shared = makeStore("freecore");

const DEFAULTS = { theme: "auto", units: guessUnits(), reduceData: false, autoplay: true, font: "system", accent: "", clean: true };
function guessUnits() {
  const r = (navigator.language || "en-US").split("-")[1];
  return ["US", "LR", "MM", "GB"].includes(r) ? "imperial" : "metric";
}
export const settings = {
  get: (k) => shared.get(k, DEFAULTS[k]),
  set: (k, v) => shared.set(k, v),
  on: (k, f) => shared.on(k, f),
};

// IndexedDB with one or more key-value object stores. Values can be anything
// structured-cloneable, including Blobs and FileSystem handles.
//   const db = openDB("freemusic", ["tracks", "playlists"]);
//   await db.put("tracks", id, value); await db.all("tracks");
export function openDB(name, stores, version = 1) {
  let p;
  const conn = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open(name, version);
    r.onupgradeneeded = () => { for (const s of stores) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => {
      // Let a newer version in another tab upgrade instead of hanging it.
      r.result.onversionchange = () => { r.result.close(); p = null; };
      res(r.result);
    };
    r.onerror = () => { p = null; rej(r.error); };
    r.onblocked = () => toast("Close FreeCore's other tabs to finish updating.");
  }));
  const tx = async (store, mode, fn) => {
    const d = await conn();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const os = t.objectStore(store);
      let out;
      Promise.resolve(fn(os)).then((v) => { out = v; });
      t.oncomplete = () => res(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  };
  const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return {
    async get(store, key) { const d = await conn(); return req(d.transaction(store).objectStore(store).get(key)); },
    async put(store, key, val) { return tx(store, "readwrite", (os) => { os.put(val, key); }); },
    async del(store, key) { return tx(store, "readwrite", (os) => { os.delete(key); }); },
    async clear(store) { return tx(store, "readwrite", (os) => { os.clear(); }); },
    async keys(store) { const d = await conn(); return req(d.transaction(store).objectStore(store).getAllKeys()); },
    async all(store) { const d = await conn(); return req(d.transaction(store).objectStore(store).getAll()); },
    async entries(store) {
      const d = await conn();
      const os = d.transaction(store).objectStore(store);
      const [k, v] = await Promise.all([req(os.getAllKeys()), req(os.getAll())]);
      return k.map((key, i) => [key, v[i]]);
    },
    async putMany(store, pairs) { return tx(store, "readwrite", (os) => { for (const [k, v] of pairs) os.put(v, k); }); },
  };
}

/* ------------------------------------------------------------------ theme */

const THEMES = ["auto", "light", "dark", "black", "contrast"];
const FONTS = ["system", "readable", "mono"];
// "#2f6fed" / "#abc" / "#2f6fed80" -> the colour; anything else -> "".
export const safeColor = (c) => (typeof c === "string" && /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c.trim()) ? c.trim() : "");
export function applyTheme() {
  const t = settings.get("theme"), root = document.documentElement;
  if (t === "auto" || !THEMES.includes(t)) root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", t);
  const font = settings.get("font");
  root.dataset.font = FONTS.includes(font) ? font : "system";
  // Only a plain colour: a restored "accent" of url(https://...) would make every
  // button fetch a remote image (and a custom property accepts anything).
  const acc = safeColor(settings.get("accent"));
  if (acc) root.style.setProperty("--accent", acc); else root.style.removeProperty("--accent");
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--panel").trim() || "#fff";
}
settings.on("theme", applyTheme);
settings.on("font", applyTheme);
settings.on("accent", applyTheme);

/* --------------------------------------------------------------- overlays */

let toastBox;
// toast(msg, { action, onAction, ms, id })
// Toasts queue politely: the same message isn't shown twice at once (its timer
// restarts instead), at most 3 are on screen (oldest plain ones leave first),
// an `id` replaces the earlier toast with that id, and hovering or focusing a
// toast pauses its timer so it can be read or its button reached.
const TOAST_MAX = 3;
// Plain objects passed where text is expected (a record's "title" from a file) become their String().
const textish = (v) => (v != null && typeof v === "object" && !(v instanceof Node) && !Array.isArray(v) ? String(v) : v);
export function toast(msg, opts = {}) {
  if (!toastBox) toastBox = h("div.toasts", { role: "status", "aria-live": "polite" });
  if (toastBox.parentNode !== overlayRoot()) overlayRoot().append(toastBox);
  const live = Array.from(toastBox.children);
  if (typeof msg === "string" && !opts.action) {
    const same = live.find((x) => x._fcMsg === msg && !x._fcAction);
    if (same) { same._fcArm(opts.ms || 3200); return same; }
  }
  if (opts.id) live.filter((x) => x._fcId === opts.id).forEach((x) => x._fcDrop());
  // A message is text (or a Node an app built); a stray object from stored data is never read as attributes.
  const t = h("div.toast", h("span", textish(msg)));
  t._fcMsg = typeof msg === "string" ? msg : null;
  t._fcAction = !!opts.action;
  t._fcId = opts.id || null;
  let timer = 0, left = 0, until = 0;
  t._fcDrop = () => { clearTimeout(timer); t.remove(); };
  t._fcArm = (ms) => { clearTimeout(timer); left = ms; until = Date.now() + ms; timer = setTimeout(t._fcDrop, ms); };
  const pause = () => { clearTimeout(timer); left = Math.max(1200, until - Date.now()); };
  const resume = () => t._fcArm(left);
  t.addEventListener("mouseenter", pause); t.addEventListener("mouseleave", resume);
  t.addEventListener("focusin", pause); t.addEventListener("focusout", resume);
  if (opts.action) t.append(h("button", { type: "button", onclick: () => { opts.onAction && opts.onAction(); t._fcDrop(); } }, opts.action));
  toastBox.append(t);
  const now = Array.from(toastBox.children);
  if (now.length > TOAST_MAX) {
    const extra = now.length - TOAST_MAX;
    const order = now.filter((x) => x !== t && !x._fcAction).concat(now.filter((x) => x !== t && x._fcAction));
    order.slice(0, extra).forEach((x) => x._fcDrop());
  }
  t._fcArm(opts.ms || 3200);
  return t;
}

const openDialogs = [];
// dialog({ title, body: Node|string, actions: [{ label, value, primary, danger }], wide, sheet })
// Resolves with the clicked action's value (or undefined if dismissed).
export function dialog({ title, body, actions = [{ label: "Close", value: undefined }], wide, sheet = true, onOpen } = {}) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    if (title != null && typeof title !== "string") title = String(title);
    const box = h("div.dialog" + (wide ? ".wide" : ""), { role: "dialog", "aria-modal": "true", "aria-label": title || "Dialog" });
    const bd = h("div.backdrop" + (sheet ? ".sheet" : ""), box);
    const close = (v) => {
      bd.remove();
      openDialogs.splice(openDialogs.indexOf(close), 1);
      document.removeEventListener("keydown", onKey, true);
      if (prev && prev.focus) prev.focus();
      resolve(v);
    };
    const onKey = (e) => { if (e.key === "Escape" && openDialogs[openDialogs.length - 1] === close) { e.stopPropagation(); close(); } };
    if (title) box.append(h("h2", title));
    if (body) box.append(typeof body === "string" ? h("p.muted", body) : body instanceof Node || Array.isArray(body) ? body : h("p.muted", String(body)));
    if (actions.length) {
      box.append(h("div.actions", actions.map((a) => h("button.btn" + (a.primary ? ".primary" : a.danger ? ".danger" : ".ghost"), {
        type: "button", onclick: () => close(typeof a.value === "function" ? a.value() : a.value),
      }, a.label))));
    }
    bd.addEventListener("mousedown", (e) => { if (e.target === bd) close(); });
    document.addEventListener("keydown", onKey, true);
    openDialogs.push(close);
    overlayRoot().append(bd);
    const f = box.querySelector("input, select, textarea, .btn.primary, button");
    if (f) f.focus();
    onOpen && onOpen(box, close);
  });
}
export const closeTopDialog = () => { const c = openDialogs[openDialogs.length - 1]; if (c) { c(); return true; } return false; };

export async function confirmDialog(title, text, okLabel = "OK", danger = false) {
  return !!(await dialog({ title, body: text, actions: [{ label: "Cancel", value: false }, { label: okLabel, value: true, primary: !danger, danger }] }));
}
export async function promptDialog(title, { label = "", value = "", placeholder = "", okLabel = "Save", type = "text" } = {}) {
  const input = h("input.input", { value, placeholder, type, "aria-label": label || title });
  const body = h("form.field", { onsubmit: (e) => { e.preventDefault(); body.closest(".dialog").querySelector(".btn.primary").click(); } },
    label ? h("span", label) : null, input);
  const v = await dialog({ title, body, actions: [{ label: "Cancel", value: null }, { label: okLabel, primary: true, value: () => input.value }] });
  return v == null ? null : v;
}

// menu(event or element, [{ label, icon, onclick, danger } | "-"])
export function menu(at, items) {
  document.querySelectorAll(".menu").forEach((m) => m.remove());
  const m = h("div.menu", { role: "menu" }, items.filter(Boolean).map((it) => it === "-" ? h("hr") :
    h("button", { type: "button", role: "menuitem", class: it.danger ? "danger-text" : "", onclick: () => { m.remove(); it.onclick && it.onclick(); }, html: (it.icon ? (String(it.icon).trim().startsWith("<svg") ? it.icon : icon(it.icon)) : "") + `<span>${escapeHtml(it.label)}</span>` })));
  overlayRoot().append(m);
  let x, y;
  if (at && at.clientX != null && (at.clientX || at.clientY)) { x = at.clientX; y = at.clientY; }
  else {
    const r = (at.currentTarget || at.target || at).getBoundingClientRect();
    x = r.right - m.offsetWidth; y = r.bottom + 4;
  }
  x = clamp(x, 8, innerWidth - m.offsetWidth - 8);
  if (y + m.offsetHeight > innerHeight - 8) y = Math.max(8, y - m.offsetHeight - 8);
  // Still too tall for the space (long menus, short screens): pin it inside the viewport; it scrolls (core.css).
  if (y + m.offsetHeight > innerHeight - 8) y = Math.max(8, innerHeight - m.offsetHeight - 8);
  m.style.left = x + "px"; m.style.top = y + "px";
  const away = (e) => { if (!m.contains(e.target)) { m.remove(); off(); } };
  const esc = (e) => { if (e.key === "Escape") { m.remove(); off(); } };
  const off = () => { document.removeEventListener("mousedown", away, true); document.removeEventListener("keydown", esc, true); };
  setTimeout(() => { document.addEventListener("mousedown", away, true); document.addEventListener("keydown", esc, true); });
  m.querySelector("button") && m.querySelector("button").focus();
  return m;
}

/* ----------------------------------------------------------------- router */

// Hash router: router.add("/artist/:id", (params, query) => node|void)
export function makeRouter(outlet, { notFound } = {}) {
  const routes = [];
  const listeners = [];
  const r = {
    add(pattern, fn) {
      const keys = [];
      const re = new RegExp("^" + pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return "/([^/]+)"; }) + "/?$");
      routes.push({ re, keys, fn });
      return r;
    },
    current() {
      const raw = location.hash.slice(1) || "/";
      const [path, qs] = raw.split("?");
      return { path, query: Object.fromEntries(new URLSearchParams(qs || "")) };
    },
    go(path, replace) { if (replace) history.replaceState(null, "", "#" + path); else location.hash = path; if (replace) r.render(); },
    onChange(f) { listeners.push(f); },
    async render() {
      const { path, query } = r.current();
      for (const rt of routes) {
        const m = path.match(rt.re);
        if (!m) continue;
        // A malformed escape in a shared link ("#/book/%E0") keeps the raw text instead of throwing.
        const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
        const params = Object.fromEntries(rt.keys.map((k, i) => [k, dec(m[i + 1])]));
        listeners.forEach((f) => f(path));
        const token = (r._token = {});
        const out = await rt.fn(params, query, () => token === r._token);
        if (token !== r._token) return;
        if (out instanceof Node) { clear(outlet).append(out); }
        outlet.scrollTop = 0;
        return;
      }
      if (notFound) clear(outlet).append(notFound(path));
    },
  };
  addEventListener("hashchange", () => r.render());
  return r;
}

/* ------------------------------------------------------------ the suite */

// The registry lives in apps.js (side-effect free) so launcher.js can share it.
import { ORIGIN, APPS, ALL_APPS } from "./apps.js";
export { ORIGIN, APPS, ALL_APPS };

export function appIcon(app, size = 52) {
  return h("span.app-icon", { style: { background: app.color, width: size + "px", height: size + "px", borderRadius: size * 0.29 + "px" }, html: icon(app.icon) });
}

export function openSwitcher(here) {
  const grid = h("div.switcher", APPS.map((a) => h("a", { href: a.path, class: a.id === here ? "here" : "" }, appIcon(a), a.name)));
  dialog({ title: "Free apps", body: grid });
}

/* ---------------------------------------------------------------- app PWA */

// Device detection/adaptation, install support and remote/gamepad navigation
// live in their own modules; core re-exports them so apps import one file.
import { device, devicePrefs, setDevicePref, haptic, setBadge, persistStorage, storageInfo, dataSaver } from "./device.js";
import { installGuide, installBanner, installSteps, canPrompt, iosSplash, appleMeta } from "./install.js";
import { gamepadMap, gamepadHelp, enableSpatialNav, move as spatialMove } from "./spatial.js";
export { device, devicePrefs, setDevicePref, haptic, setBadge, persistStorage, storageInfo, dataSaver, installSteps, gamepadMap, gamepadHelp, enableSpatialNav, spatialMove };
export const canInstall = () => canPrompt();
import { initSuite, registerCommand, listCommands, openPalette, backupDialog, makeBackup, restoreBackup, sendToMessenger, messengerLink, appDataPrefixes, appOfKey, backupApps, backupContents, clearAppData, checkBackup, BACKUP_MAX_BYTES } from "./suite.js";
export { registerCommand, listCommands, openPalette, backupDialog, makeBackup, restoreBackup, sendToMessenger, messengerLink, appDataPrefixes, appOfKey, backupApps, backupContents, clearAppData, checkBackup, BACKUP_MAX_BYTES };
import { initExtras, plural, formatList, notify, notifyPermission, askNotify, confetti, celebrate, onboarding, resetOnboarding, readShareTarget, canShareFiles, storageByApp, peekDB, webUrl } from "./extras.js";
export { plural, formatList, notify, notifyPermission, askNotify, confetti, celebrate, onboarding, resetOnboarding, readShareTarget, canShareFiles, storageByApp, peekDB, webUrl };
import { LINKS, STORAGE_LINKS } from "./links.js";
export { LINKS, STORAGE_LINKS };
import { initMessenger } from "./messenger.js";
export { makeCard, validateCard, cardToText, cardUrl, cardShareUrl, shareCard, messengerStatus, onMessengerStatus, unreadLabel, safeAvatar, pickMode, isPicking, returnCard, cancelPick, pageCard, requestPick, CARD_APPS, CARD_KINDS,
  startSync, joinSync, syncMedia, syncDrift, syncBar, syncIdFrom, validateSync,
  startLocShare, joinLocShare, validateLoc, roundLoc, locGate, locDistance, LOC_DURATIONS, LOC_LIMITS,
  startGameSync, joinGameSync, resumeGameSync, validateGame, GAME_IDS } from "./messenger.js";
// Cross-app actions ("Weather here", "Save to FreeNotes"...) and the hub's Today summaries (core/intents.js).
export { openIn, intentUrl, safeRoute, actionsFor, actionFor, routes, ACCEPTS, coordsOf, publishSummary, clearSummary, readSummary, SUMMARY_APPS } from "./intents.js";

// Recently used Free apps (newest first), shared by the hub and the launcher.
const RECENT_KEY = "freecore.recentApps";
export function recentApps() {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}
function markRecent(id) {
  if (!id || id === "hub") return;
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentApps().filter((x) => x !== id)].slice(0, 8))); } catch {}
}
const ui = () => ({ dialog, h, toast, icon });
const metaOf = (app) => ALL_APPS.find((a) => a.id === app) || ALL_APPS.find((a) => a.id === document.documentElement.dataset.app) || APPS[0];
export async function install(app) { return installGuide(metaOf(app), ui()); }

export function registerSW(url = "sw.js") {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  const go = () => {
    navigator.serviceWorker.register(url, { updateViaCache: "none" }).then((reg) => {
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        nw && nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) toast("A new version is ready.", { action: "Reload", onAction: () => location.reload(), ms: 10000 });
        });
      });
    }).catch(() => {});
  };
  // Apps that boot after the page's load event (slow imports) would otherwise never register.
  if (document.readyState === "complete") go(); else addEventListener("load", go);
}

/* ----------------------------------------------------------- shortcuts */

const keys = [];
// shortcut(combo, desc, fn, { when }) → returns an `off()` function.
// `when()` (optional) gates the shortcut: if it returns false the key is left
// alone (not prevented), so e.g. player keys only act while a player is open.
// Shortcuts never fire while a dialog is open (except Escape).
export function shortcut(combo, desc, fn, opts = {}) {
  const k = { combo: combo.toLowerCase(), desc, fn, when: opts.when };
  keys.push(k);
  return () => { const i = keys.indexOf(k); if (i >= 0) keys.splice(i, 1); };
}
addEventListener("keydown", (e) => {
  const t = e.target;
  // Ctrl/Cmd+K still opens the palette from a one-line input (many apps autofocus their
  // search box); textareas and rich editors keep Ctrl+K for themselves (e.g. "insert link").
  const paletteKey = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k" && t && t.tagName === "INPUT" && !openDialogs.length;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && e.key !== "Escape" && !paletteKey) return;
  if (openDialogs.length && e.key !== "Escape") return;
  const combo = (e.ctrlKey || e.metaKey ? "ctrl+" : "") + (e.altKey ? "alt+" : "") + (e.shiftKey && e.key.length > 1 ? "shift+" : "") + e.key.toLowerCase();
  const live = (x) => !x.when || x.when();
  // "shift+n" can be bound separately from "n"; without a shift binding, Shift+N still triggers "n".
  const shifted = e.shiftKey && /^[a-z]$/i.test(e.key) ? combo.replace(/([^+]+)$/, "shift+$1") : null;
  const k = (shifted && keys.find((x) => x.combo === shifted && live(x))) ||
    keys.find((x) => (x.combo === combo || (x.combo === " " && e.key === " " && !e.ctrlKey && !e.altKey)) && live(x));
  if (k) { e.preventDefault(); k.fn(e); }
});
const PAD_NAMES = { 2: "X", 3: "Y", 4: "LB", 5: "RB", 6: "LT", 7: "RT", 8: "View", 9: "Menu", 10: "L3", 11: "R3", 16: "Home" };
let helpOpen = false;
// Keyboard + remote/controller help. Opens with "?", the palette, Settings, or
// the controller's View button when the app hasn't mapped it. Apps label their
// mapped controller buttons with gamepadHelp[i] = "What it does".
export function shortcutsHelp() {
  if (helpOpen) return;
  // Split on "+" but keep a literal "+" key (e.g. "+" or "shift++").
  const pretty = (c) => c === " " ? "Space" : (c.match(/\+$|[^+]+/g) || [c]).map((p) => p.length === 1 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1)).join(" + ");
  const rows = (list) => h("div.list", list.map(([k, d]) => h("div.item", h("div.meta", d), h("kbd.badge", k))));
  const kb = keys.filter((k) => k.desc && (!k.when || k.when())).map((k) => [pretty(k.combo), k.desc]);
  const pad = [["A / OK", "Choose"], ["B / Back", "Go back, close"], ["D-pad / left stick", "Move between controls"], ["Right stick", "Scroll"],
    ...Object.entries(gamepadHelp).filter(([i, d]) => d && gamepadMap[i]).map(([i, d]) => [PAD_NAMES[i] || "Button " + i, d]),
    gamepadMap[8] ? null : ["View", "Show this help"]].filter(Boolean);
  const kbSec = kb.length ? [h("h3.help-h", "Keyboard"), rows(kb)] : [];
  const padSec = [h("h3.help-h", "TV remote or game controller"), rows(pad)];
  const padFirst = device.input === "gamepad" || device.form === "tv" || device.form === "vr";
  helpOpen = true;
  Promise.resolve(dialog({ title: "Shortcuts & controls", body: h("div.stack.help-overlay", padFirst ? [padSec, kbSec] : [kbSec, padSec]) })).finally(() => { helpOpen = false; });
}

// QR codes made on this device (the encoder loads only when first used).
// qrSVG(text, { ecl: "M", border: 4, dark, light }) -> Promise<svg string>
export async function qrSVG(text, opts = {}) {
  const { encodeQR, toSVG } = await import("./qr.js");
  return toSVG(encodeQR(String(text), { ecl: opts.ecl || "M" }), opts);
}
// showQR({ url, title, text }): a dialog with a scannable code, the link, copy and save.
export async function showQR({ url, title = "Scan to open", text = "" } = {}) {
  const value = url || text;
  if (!value) return;
  let svg;
  try { svg = await qrSVG(value); } catch (e) { toast(e.message || "That's too long for a QR code."); return; }
  const fileName = (String(title).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "qr") + "-qr.svg";
  return dialog({ title, body: h("div.stack.qr-dialog",
    h("div.qr-box", { role: "img", "aria-label": "QR code for " + value, html: svg }),
    h("p.small.qr-url", value),
    h("p.small.muted", "Made on this device. Point another phone's camera at it to open the same page there."),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: async () => { try { await navigator.clipboard.writeText(value); toast("Copied."); } catch { promptDialog("Copy this", { value, okLabel: "Done" }); } } }, h("span", { html: icon("link"), style: "display:contents" }), "Copy link"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => downloadBlob(new Blob([svg], { type: "image/svg+xml" }), fileName) }, h("span", { html: icon("download"), style: "display:contents" }), "Save image"))) });
}
// Overlays go inside the fullscreen element when there is one, so menus,
// dialogs and toasts stay visible over a fullscreen video or map.
const overlayRoot = () => document.fullscreenElement || document.webkitFullscreenElement || document.body;

/* ------------------------------------------------------------ misc APIs */

export async function shareOrCopy({ title, text, url }) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(url || text); toast("Link copied", { action: "Send in FreeMessenger", onAction: () => sendToMessenger({ text: title || text, url }) }); }
  catch { promptDialog("Copy this link", { value: url || text, okLabel: "Done" }); }
}
export function downloadBlob(blob, name) {
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Screen wake lock, shared by owners: keepAwake(true, "karaoke") ... keepAwake(false, "karaoke").
// The screen stays awake while ANY owner wants it, so features can't switch it off for each other.
let wakeLock = null;
const wakeOwners = new Set();
export async function keepAwake(on, owner = "default") {
  if (on) wakeOwners.add(owner); else wakeOwners.delete(owner);
  keepAwake.want = wakeOwners.size > 0;
  try {
    if (keepAwake.want && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); }
    if (!keepAwake.want && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && keepAwake.want && !wakeLock) keepAwake(true, [...wakeOwners][0]); });
export function pickFiles({ accept = "", multiple = true, directory = false, capture = "" } = {}) {
  return new Promise((res) => {
    const i = h("input", { type: "file", accept, multiple, style: "display:none" });
    if (directory) i.webkitdirectory = true;
    if (capture) i.setAttribute("capture", capture); // "environment" (back camera) or "user"
    i.addEventListener("change", () => { res(Array.from(i.files || [])); i.remove(); });
    i.addEventListener("cancel", () => { res([]); i.remove(); });
    document.body.append(i); i.click();
  });
}
// Lazy image: <img> that loads when near the viewport, with a fallback icon.
const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
  if (e.isIntersecting) { const img = e.target; img.src = img.dataset.src; io.unobserve(img); }
}), { rootMargin: "300px" }) : null;
export function lazyImg(src, alt = "") {
  const img = h("img", { alt, loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => img.remove(), { once: true });
  if (!src) return img;
  if (io) { img.dataset.src = src; io.observe(img); } else img.src = src;
  return img;
}
// Deterministic pastel-ish colour for a string (placeholder art).
export function hashColor(s) {
  let x = 0;
  for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) | 0;
  return `hsl(${Math.abs(x) % 360} 55% 45%)`;
}

/* ------------------------------------------------------------------ shell */

// shell({ app: "music", nav: [{ href: "#/", label, icon, tab: true }], title, actions: [Node] })
// Builds the responsive app frame: side nav (desktop) / top bar + tab bar
// (phone), a <main> outlet, and a .dock slot for players. Returns the parts.
export function shell({ app, nav, footer = [], topActions = [] }) {
  const meta = ALL_APPS.find((a) => a.id === app) || APPS[0];
  document.documentElement.dataset.app = app;
  applyTheme();
  const brand = () => h("a.brand", { href: "#/" }, h("span.logo", { html: icon(meta.icon) }), meta.name);
  const navLinks = nav.map((n) => n === "-" ? h("div.nav-sep") : n.label && !n.href ? h("div.nav-label", n.label) :
    h("a", { href: n.href, dataset: { route: n.href.slice(1) } }, h("span", { html: icon(n.icon), style: "display:contents" }), h("span.ellipsis", n.label)));
  const sideNav = h("nav.nav", { "aria-label": "Main" }, brand(), navLinks, h("div.spacer"), footer,
    h("div.nav-sep"),
    h("button.nav-item", { type: "button", onclick: () => openSettings(app) }, h("span", { html: icon("settings"), style: "display:contents" }), "Settings"),
    h("button.nav-item", { type: "button", onclick: () => openSwitcher(app) }, h("span", { html: icon("apps"), style: "display:contents" }), "Free apps"));
  const main = h("main", { id: "main", tabindex: "-1" });
  const dock = h("div.dock");
  const topbar = h("header.topbar", brand(), topActions, iconBtn("apps", "Free apps", () => openSwitcher(app)), iconBtn("settings", "Settings", () => openSettings(app)));
  const tabbar = h("nav.tabbar", { "aria-label": "Tabs" }, nav.filter((n) => n.tab).map((n) =>
    h("a", { href: n.href, dataset: { route: n.href.slice(1) } }, h("span", { html: icon(n.icon), style: "display:contents" }), n.short || n.label)));
  // Installed desktop apps with "window controls overlay": our own draggable title bar.
  const titlebar = h("div.titlebar", { "aria-hidden": "true" }, h("span.logo", { html: icon(meta.icon) }), meta.name);
  const root = h("div.shell", titlebar, topbar, sideNav, main, dock, tabbar);
  document.body.append(root);
  const mark = () => {
    const path = (location.hash.slice(1) || "/").split("?")[0];
    $$("[data-route]", root).forEach((a) => {
      const r = a.dataset.route;
      a.classList.toggle("on", r === "/" ? path === "/" : path === r || path.startsWith(r + "/"));
    });
  };
  addEventListener("hashchange", mark);
  mark();
  // Toasts float above the dock (player), which sits below <main> in the grid.
  if ("ResizeObserver" in window) new ResizeObserver(() => document.documentElement.style.setProperty("--player-h", dock.offsetHeight + "px")).observe(dock);
  return { root, main, dock, topbar, sideNav };
}

// "Clean mode" switch (core/clean.js): swear words masked (f***) and bleeped when read aloud, adult-flagged results hidden. On by default.
function cleanToggle() {
  const input = h("input", { type: "checkbox", id: "clean-mode", checked: settings.get("clean") !== false, onchange: () => settings.set("clean", input.checked) });
  return h("label.row", h("span.grow", "Clean mode", h("span.small.muted.block", "Masks swear words (f***), bleeps them when reading aloud, hides adult and explicit results. All Free apps.")), h("span.switch", input, h("i")));
}

// Shared settings dialog. Apps can add their own rows via extraSettings[app].
export const extraSettings = {};
export function openSettings(app) {
  const sel = (key, opts) => {
    const s = h("select.input", { onchange: () => settings.set(key, s.value) }, opts.map(([v, l]) => h("option", { value: v, selected: settings.get(key) === v }, l)));
    return s;
  };
  const meta = ALL_APPS.find((a) => a.id === app) || APPS[0];
  const body = h("div.stack",
    h("label.field", h("span", "Theme (all Free apps)"), sel("theme", [["auto", "Match device"], ["light", "Light"], ["dark", "Dark"], ["black", "Black (OLED)"], ["contrast", "High contrast"]])),
    h("div.row.wrap",
      h("label.field.grow", h("span", "Colour"), sel("accent", [["", "Each app's own"], ["#2f6fed", "Blue"], ["#7a4dff", "Purple"], ["#e0405e", "Pink"], ["#1f9d6b", "Green"], ["#e67e22", "Orange"], ["#d63031", "Red"], ["#00a3a3", "Teal"], ["#6c7a89", "Slate"]])),
      h("label.field.grow", h("span", "Font"), sel("font", [["system", "Standard"], ["readable", "Extra readable"], ["mono", "Monospace"]]))),
    cleanToggle(),
    h("label.field", h("span", "Units"), sel("units", [["metric", "Metric (km, °C)"], ["imperial", "Imperial (mi, °F)"]])),
    extraSettings[app] ? extraSettings[app]() : null,
    deviceSettings(),
    h("div.row.wrap",
      device.standalone ? h("span.badge", "Installed on this device") :
        h("button.btn.ghost.sm", { type: "button", onclick: () => install(app) }, h("span", { html: icon("install"), style: "display:contents" }), "Install " + meta.name),
      h("button.btn.ghost.sm", { type: "button", onclick: backupDialog }, h("span", { html: icon("backup"), style: "display:contents" }), "Backup & move"),
      h("button.btn.ghost.sm", { type: "button", onclick: openPalette }, h("span", { html: icon("command"), style: "display:contents" }), "Search actions"),
      keys.length ? h("button.btn.ghost.sm", { type: "button", onclick: shortcutsHelp }, h("span", { html: icon("keyboard"), style: "display:contents" }), "Shortcuts") : null),
    h("p.muted.small", `${meta.name} is part of FreeCore — free, open source (MIT), no ads, no accounts, no tracking. Everything you save stays on this device.`));
  dialog({ title: "Settings", body });
}

// "This device" section of Settings: what we detected + overrides. Shared by
// every Free app (stored once for the whole suite).
function deviceSettings() {
  const p = devicePrefs();
  const sel = (key, opts) => {
    const s = h("select.input", { onchange: () => { setDevicePref(key, s.value); info.textContent = device.label(); } }, opts.map(([v, l]) => h("option", { value: v, selected: String(p[key]) === v }, l)));
    return s;
  };
  const info = h("span", device.label());
  const scale = h("input.range", { type: "range", min: "0.85", max: "1.6", step: "0.05", value: String(p.textScale || 1), "aria-label": "Text size",
    oninput: () => { setDevicePref("textScale", Number(scale.value)); rangeFill(scale); pct.textContent = Math.round(scale.value * 100) + "%"; } });
  const pct = h("span.small.muted", Math.round((p.textScale || 1) * 100) + "%");
  setTimeout(() => rangeFill(scale));
  const hap = h("input", { type: "checkbox", checked: p.haptics !== false, onchange: () => setDevicePref("haptics", hap.checked) });
  return h("details.device-settings", { open: false },
    h("summary", h("span", { html: icon("devices"), style: "display:contents" }), h("span.grow", "This device"), h("span.small.muted.ellipsis", device.label())),
    h("div.stack",
      h("p.small.muted", "Detected: ", info, ". Every Free app adapts its layout, controls and effects to it. Change anything that doesn't fit."),
      h("label.field", h("span", "Layout"), sel("form", [["auto", "Automatic (" + device.detectedForm + ")"], ["phone", "Phone"], ["tablet", "Tablet"], ["desktop", "Computer"], ["tv", "TV: big text, remote control"], ["vr", "VR headset: large targets"]])),
      h("label.field", h("span", "Text size"), h("div.row", scale, pct)),
      h("label.field", h("span", "Animations"), sel("motion", [["auto", "Automatic"], ["full", "Full"], ["reduce", "Reduced"]])),
      h("label.field", h("span", "Data and effects"), sel("data", [["auto", "Automatic" + (device.lowEnd ? " (saving)" : "")], ["full", "Full quality"], ["saver", "Data saver: lighter images, no effects"]])),
      device.touch ? h("label.row", h("span.grow", "Vibrate on taps"), h("span.switch", hap, h("i"))) : null,
      h("p.small.muted", "Controller or TV remote: arrows / D-pad move, OK / A chooses, Back / B goes back.")));
}

// Call once per app after building the shell.
export function boot(app) {
  applyTheme();
  registerSW();
  const meta = metaOf(app);
  initSuite({ h, icon, dialog, toast, downloadBlob, pickFiles, fmt,
    appName: (id) => id === "hub" ? "FreeCore (suite settings)" : (ALL_APPS.find((a) => a.id === id) || { name: id }).name });
  shortcut("ctrl+k", "Search actions (command palette)", openPalette);
  for (const a of APPS) if (a.id !== app) registerCommand({ id: "app:" + a.id, label: "Open " + a.name, hint: a.desc, icon: a.icon, keywords: ["app", "switch"], run: () => { location.href = a.path; } });
  const themes = [["auto", "Match device"], ["light", "Light"], ["dark", "Dark"], ["black", "Black (OLED)"], ["contrast", "High contrast"]];
  for (const [v, l] of themes) registerCommand({ id: "theme:" + v, label: "Theme: " + l, icon: "contrast", keywords: ["dark mode", "appearance"], run: () => { settings.set("theme", v); applyTheme(); } });
  registerCommand({ id: "core:settings", label: "Settings", icon: "settings", run: () => openSettings(app) });
  registerCommand({ id: "core:backup", label: "Backup & move to a new device", icon: "backup", keywords: ["export", "import", "restore", "transfer"], run: backupDialog });
  registerCommand({ id: "core:install", label: "Install " + meta.name + " as an app", icon: "install", keywords: ["home screen", "dock", "pwa"], run: () => install(app) });
  registerCommand({ id: "core:keys", label: "Keyboard shortcuts", icon: "keyboard", keywords: ["controller", "gamepad", "remote", "help"], run: shortcutsHelp });
  registerCommand({ id: "core:qr", label: "Show a QR code for this page", icon: "share", keywords: ["phone", "scan", "open on another device"], run: () => showQR({ url: location.href, title: document.title }) });
  registerCommand({ id: "core:share", label: "Share this page", icon: "share", run: () => shareOrCopy({ title: document.title, url: location.href }) });
  registerCommand({ id: "core:messenger", label: "Send this page in FreeMessenger", icon: "chat", keywords: ["message", "text"], run: () => sendToMessenger({ text: document.title, url: location.href }) });
  for (const c of initMessenger()) registerCommand(c); // cards, pick mode (?pick=1&return=messenger), "Message someone"
  registerCommand({ id: "core:fullscreen", label: "Toggle full screen", icon: "fullscreen", run: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}) });
  appleMeta(meta);
  iosSplash(meta);
  installBanner(meta, ui());
  document.addEventListener("fc:installed", () => toast(`${meta.name} is installed. Open it from your ${device.mobile ? "Home Screen" : device.apple ? "Dock" : "apps"} any time.`));
  // First launch as an installed app: keep offline data safe from eviction.
  if (device.standalone) persistStorage();
  // Links like /FreeCore/FreeMusic/?install open the install guide (used by the hub).
  if (/[?&]install(=|&|$)/.test(location.search)) addEventListener("load", () => setTimeout(() => install(app), 600), { once: true });
  shortcut("?", "Show keyboard shortcuts", shortcutsHelp);
  addEventListener("fc:gamepadhelp", shortcutsHelp);
  markRecent(app);
  // Suite-wide palette: other apps' main screens, shown only when the user types
  // (so they don't crowd the list), e.g. "radar" or "calendar" from any app.
  for (const [id, hash, label, kw] of LINKS) {
    if (id === app) continue;
    const a = ALL_APPS.find((x) => x.id === id);
    if (!a) continue;
    registerCommand({ id: "link:" + id + ":" + hash, label: label + " (" + a.name + ")", hint: "Open in " + a.name, icon: a.icon, keywords: [a.name, kw || ""], searchOnly: true, run: () => { location.href = a.path + hash; } });
  }
  addEventListener("offline", () => toast("You're offline. Saved things still work."));
  addEventListener("online", () => toast("Back online."));
  document.documentElement.dataset.app = app;
}

initExtras({ h, dialog, toast, icon });
