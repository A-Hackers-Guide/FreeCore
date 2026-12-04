// FreeCore <-> FreeMessenger integration (FreeCore side). See core/README.md,
// "Messenger integration", for the whole protocol.
//
//   Cards     makeCard / validateCard / cardToText / cardUrl / shareCard:
//             a small, text-only description of one thing in a Free app (a
//             place, a station, a game challenge, an event...) plus the hash
//             route that opens it. Sent through FreeMessenger's existing
//             ?share= route, so old messenger builds still get readable text
//             and a link; new builds also read &card= and show a rich card.
//   Bridge    messengerStatus / onMessengerStatus: the ONLY thing FreeCore
//             reads from FreeMessenger: signed in or not, unread count and
//             (if the user allows it) names + avatars of up to 8 recent chats.
//             FreeCore never reads FreeMessenger's own storage (its fm.* keys).
//   Pick      isPicking / returnCard / cancelPick (app side) and requestPick
//             (opener side): FreeMessenger opens an app with
//             ?pick=1&return=messenger&pid=<id>, the user chooses something,
//             and the app hands one card back. The user confirms the send in
//             FreeMessenger. FreeCore never sends a message itself.
//
// No network calls, no DOM at import time, nothing from core.js at import
// time (core.js re-exports this file; UI is loaded on demand).
import { ALL_APPS, ORIGIN } from "./apps.js";

export const CARD_VERSION = 1;
export const CARD_LIMITS = Object.freeze({ raw: 4096, json: 2048, title: 120, subtitle: 160, route: 512, kind: 24, dataKeys: 16, dataString: 200 });
// Apps a card can point at: every Free app except FreeMessenger itself.
export const CARD_APPS = Object.freeze(ALL_APPS.filter((a) => a.id !== "messenger").map((a) => a.id));
// Suggested kinds (any lowercase id is accepted; the messenger picks an icon by kind and falls back to the app's).
export const CARD_KINDS = Object.freeze(["link", "place", "location", "route", "station", "song", "playlist", "listen", "video", "watch",
  "game", "challenge", "note", "event", "task", "album", "photo", "weather", "book", "quote", "worksheet", "practice", "tool", "result"]);

const MESSENGER = (ALL_APPS.find((a) => a.id === "messenger") || { path: "/FreeMessenger/" }).path;
const appById = (id) => ALL_APPS.find((a) => a.id === id) || null;
const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v);
const loc = () => (typeof location !== "undefined" ? location : null);
const localHost = () => { const l = loc(); return !!l && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(l.hostname || ""); };
// Links in message text point at the public site, or at this dev server when running locally.
const siteBase = () => (localHost() ? loc().origin : ORIGIN);

/* ------------------------------------------------------------------ text */

// Control characters, invisible format characters and direction overrides are
// removed (a name can't hide or reorder the text around it). ZWJ stays (emoji).
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufe00-\ufe0e\ufeff\ufff0-\ufffb]/g;
const HAS_INVISIBLE = new RegExp(INVISIBLE.source);
export function cleanText(v, max) {
  if (typeof v !== "string") return "";
  let s = v.replace(/[\r\n\t\v\f]+/g, " ").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  const cps = Array.from(s);
  if (cps.length > max) s = cps.slice(0, Math.max(0, max - 1)).join("").trimEnd() + "…";
  return s;
}

/* ----------------------------------------------------------------- routes */

// A route is a hash route inside the app: "#/" then URL-fragment characters only.
const ROUTE_RE = /^#\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]*$/;
const squash = (s) => s.replace(/[\x00-\x20\x7f-\xa0]/g, "").toLowerCase();
export function cleanRoute(r) {
  if (typeof r !== "string" || r.length > CARD_LIMITS.route || !ROUTE_RE.test(r)) return null;
  if (r.startsWith("#//")) return null; // never anything that reads like a host
  let dec;
  try { dec = decodeURIComponent(r); } catch { return null; } // broken %-escapes
  if (/[\u0000-\u001f\u007f-\u009f\\]/.test(dec) || HAS_INVISIBLE.test(dec)) return null;
  const flat = squash(dec);
  // The route only ever lands in location.hash, but apps read values out of it,
  // so nothing in it may look like a script, data or other-site address.
  if (/(javascript|vbscript|livescript|mocha|data|blob|file|filesystem):/.test(flat) || flat.includes("://")) return null;
  return r;
}
// For card authors: "#/place/Big Ben" -> "#/place/Big%20Ben". Anything outside the route alphabet is %-encoded.
export function encodeRoute(r) {
  if (typeof r !== "string") return "";
  const body = r.replace(/^#?\/?/, "");
  return "#/" + body.replace(/[^A-Za-z0-9\-._~!$&'()*+,;=:@%/?]/g, (c) => encodeURIComponent(c)).replace(/%(?![0-9A-Fa-f]{2})/g, "%25");
}

/* ------------------------------------------------------------------ cards */

const KIND_RE = /^[a-z][a-z0-9-]{0,23}$/;
const DATA_KEY = /^[A-Za-z][A-Za-z0-9_]{0,23}$/;
function cleanData(d) {
  if (!isPlain(d)) return undefined;
  const out = {};
  let n = 0;
  for (const k of Object.keys(d)) {
    if (n >= CARD_LIMITS.dataKeys) break;
    if (!DATA_KEY.test(k) || k in Object.prototype) continue; // no "constructor", "toString", ...
    const v = d[k];
    let c;
    if (typeof v === "string") c = cleanText(v, CARD_LIMITS.dataString);
    else if (typeof v === "number") c = Number.isFinite(v) ? Math.max(-1e15, Math.min(1e15, v)) : undefined;
    else if (typeof v === "boolean" || v === null) c = v;
    if (c === undefined) continue;
    out[k] = c;
    n++;
  }
  return n ? out : undefined;
}
// Anything -> a plain JSON value, or null if it's too big / not JSON.
function parseInput(x) {
  let raw = x;
  if (typeof x !== "string") { try { raw = JSON.stringify(x); } catch { return null; } }
  if (typeof raw !== "string" || raw.length > CARD_LIMITS.raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// validateCard(anything) -> a fresh, clean card, or null. Never throws. Use it
// on every card that crosses a boundary (a URL, a message, a BroadcastChannel).
export function validateCard(x) {
  const o = parseInput(x);
  if (!isPlain(o)) return null;
  if (!own(o, "v") || o.v !== CARD_VERSION) return null;
  const app = own(o, "app") ? o.app : null;
  if (typeof app !== "string" || !CARD_APPS.includes(app)) return null;
  const kind = own(o, "kind") ? o.kind : null;
  if (typeof kind !== "string" || !KIND_RE.test(kind)) return null;
  const title = cleanText(own(o, "title") ? o.title : "", CARD_LIMITS.title);
  if (!title) return null;
  const route = cleanRoute(own(o, "route") ? o.route : null);
  if (!route) return null;
  const card = { v: CARD_VERSION, app, kind, title, route };
  const subtitle = cleanText(own(o, "subtitle") ? o.subtitle : "", CARD_LIMITS.subtitle);
  if (subtitle) card.subtitle = subtitle;
  const data = cleanData(own(o, "data") ? o.data : null);
  if (data) card.data = data;
  if (JSON.stringify(card).length > CARD_LIMITS.json) return null;
  return card;
}

// makeCard({ app, kind, title, subtitle?, route, data? }) for app code: encodes
// the route and trims long text, then validates. Throws with the reason on a
// programming error (unknown app, empty title, unsafe route, too big).
export function makeCard({ app, kind = "link", title, subtitle, route = "#/", data } = {}) {
  const r = typeof route === "string" && !ROUTE_RE.test(route) ? encodeRoute(route) : route;
  const card = validateCard({ v: CARD_VERSION, app, kind, title, subtitle, route: r, data });
  if (card) return card;
  if (!CARD_APPS.includes(app)) throw new Error(`makeCard: unknown app "${app}"`);
  if (typeof kind !== "string" || !KIND_RE.test(kind)) throw new Error(`makeCard: bad kind "${kind}"`);
  if (!cleanText(title, CARD_LIMITS.title)) throw new Error("makeCard: a card needs a title");
  if (!cleanRoute(r)) throw new Error(`makeCard: unsafe or invalid route "${String(route).slice(0, 80)}"`);
  throw new Error("makeCard: card too big");
}

// The page that opens the card: always the registered app's own folder + the route.
export function cardUrl(card, { absolute = true } = {}) {
  const c = validateCard(card);
  if (!c) return null;
  const path = appById(c.app).path + c.route;
  return absolute ? siteBase() + path : path;
}

// Plain text an old FreeMessenger (or any chat app) shows: readable, one link.
export function cardToText(card) {
  const c = validateCard(card);
  if (!c) return "";
  const head = c.subtitle ? `${c.title} · ${c.subtitle}` : c.title;
  return `${head}\nOpen in ${appById(c.app).name}: ${cardUrl(c)}`;
}

// &card= is base64url(UTF-8 JSON). Old messenger builds ignore it.
const b64urlEncode = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export function encodeCardParam(card) { const c = validateCard(card); return c ? b64urlEncode(JSON.stringify(c)) : ""; }
export function decodeCardParam(s) {
  if (typeof s !== "string" || s.length > Math.ceil(CARD_LIMITS.raw * 4 / 3) + 4 || !/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
    return validateCard(json);
  } catch { return null; }
}

// Chat tokens come from the bridge: opaque, meaningless outside FreeMessenger.
const TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/;
// /FreeMessenger/?share=<text>&card=<base64url>[&to=<token>]
export function cardShareUrl(card, { to } = {}) {
  const c = validateCard(card);
  if (!c) return null;
  let url = MESSENGER + "?share=" + encodeURIComponent(cardToText(c)) + "&card=" + encodeCardParam(c);
  if (typeof to === "string" && TOKEN_RE.test(to)) url += "&to=" + to;
  return url;
}

// shareCard(card, { to, choose }) -> the URL opened, or null for an invalid card.
// With recent chats on the bridge (and choose !== false) a "Send to…" list is
// shown first; whatever is picked, FreeMessenger still asks before sending.
export async function shareCard(card, { to, choose = true } = {}) {
  const c = validateCard(card);
  if (!c) return null;
  let target = to;
  if (target === undefined && choose) {
    const st = messengerStatus();
    if (st.signedIn && st.chats.length) {
      target = await chooseChat(c, st.chats);
      if (target === null) return null; // dismissed
    }
  }
  const url = cardShareUrl(c, { to: target });
  try { window.open(url, "freemessenger"); } catch {}
  return url;
}
// -> a chat token, "" for "choose in FreeMessenger", or null if dismissed.
async function chooseChat(card, chats) {
  let core;
  try { core = await import("./core.js"); } catch { return ""; }
  const { h, dialog } = core;
  let closer = null;
  const v = await dialog({
    title: "Send to…",
    body: h("div.stack",
      h("p.muted", card.title),
      h("div.list.fc-send-to", chats.map((ch) => h("button.item", { type: "button", onclick: () => closer && closer(ch.token) },
        avatarEl(h, ch), h("span.meta", h("span.title", ch.name))))),
      h("p.small.muted", "FreeMessenger opens with it ready to check and send.")),
    actions: [{ label: "Cancel" }, { label: "Choose in FreeMessenger", value: "", primary: true }],
    onOpen: (_box, close) => { closer = close; },
  });
  return typeof v === "string" ? v : null;
}
export function avatarEl(h, chat) {
  return chat.avatar ? h("img.fc-avatar", { src: chat.avatar, alt: "", width: 32, height: 32, style: { width: "32px", height: "32px", borderRadius: "50%", objectFit: "cover" } })
    : h("span.fc-avatar", { "aria-hidden": "true", style: { width: "32px", height: "32px", borderRadius: "50%", display: "inline-grid", placeItems: "center", background: "var(--line)", fontWeight: "700" } }, (Array.from(chat.name)[0] || "?").toUpperCase());
}

/* --------------------------------------------------- presence bridge (read-only) */

export const BRIDGE_KEY = "fc-messenger-bridge";
export const BRIDGE_CHANNEL = "fc-messenger-bridge";
const BRIDGE_MAX_RAW = 200000, BRIDGE_STALE_MS = 30 * 86400e3, MAX_CHATS = 8, MAX_UNREAD = 9999, AVATAR_MAX = 24000;
const NONE = Object.freeze({ available: false, signedIn: false, unread: 0, at: 0, chats: Object.freeze([]) });

// Avatars: data:image/(png|jpeg|gif|webp|avif) base64, this origin's blob: URLs,
// or a same-origin path. Never SVG, never another host.
export function safeAvatar(v) {
  if (typeof v !== "string" || !v || v.length > AVATAR_MAX) return "";
  if (/^data:image\/(png|jpeg|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)) return v;
  const l = loc();
  if (!l) return "";
  if (v.startsWith("blob:")) return v.startsWith("blob:" + l.origin + "/") && !/[\s"'<>\\]/.test(v) ? v : "";
  if (/^\/(?![/\\])[A-Za-z0-9\-._~!$&'()*+,;=:@%/]*$/.test(v)) {
    try { return new URL(v, l.href).origin === l.origin ? v : ""; } catch { return ""; }
  }
  return "";
}
function clampUnread(n) {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_UNREAD, Math.floor(n)));
}
// Anything -> { available, signedIn, unread, at, chats: [{ token, name, avatar }] }.
export function cleanStatus(x, now = Date.now()) {
  let o = x;
  if (typeof x === "string") {
    if (x.length > BRIDGE_MAX_RAW) return NONE;
    try { o = JSON.parse(x); } catch { return NONE; }
  }
  if (!isPlain(o) || !own(o, "v") || o.v !== 1 || (own(o, "off") && o.off)) return NONE;
  const at = own(o, "at") && typeof o.at === "number" && Number.isFinite(o.at) ? o.at : 0;
  if (!at || now - at > BRIDGE_STALE_MS || at - now > 86400e3) return NONE;
  const signedIn = own(o, "signedIn") && o.signedIn === true;
  const chats = [];
  if (signedIn && own(o, "chats") && Array.isArray(o.chats)) {
    for (const c of o.chats.slice(0, 32)) {
      if (chats.length >= MAX_CHATS) break;
      if (!isPlain(c)) continue;
      const token = own(c, "t") && typeof c.t === "string" && TOKEN_RE.test(c.t) ? c.t : "";
      const name = cleanText(own(c, "name") ? c.name : "", 40);
      if (!token || !name || chats.some((x) => x.token === token)) continue;
      chats.push({ token, name, avatar: safeAvatar(own(c, "avatar") ? c.avatar : "") });
    }
  }
  return { available: true, signedIn, unread: signedIn ? clampUnread(own(o, "unread") ? o.unread : 0) : 0, at, chats };
}
export function messengerStatus() {
  try { return cleanStatus(localStorage.getItem(BRIDGE_KEY)); } catch { return NONE; }
}
// onMessengerStatus(cb) -> off(). cb(status) runs now and on every change
// (another tab's storage event, or a live post on the bridge channel).
export function onMessengerStatus(cb, { now = true } = {}) {
  if (typeof cb !== "function") return () => {};
  let last = "";
  const emit = (st) => { const k = JSON.stringify(st); if (k === last) return; last = k; try { cb(st); } catch {} };
  const onStorage = (e) => { if (!e || e.key === BRIDGE_KEY || e.key === null) emit(messengerStatus()); };
  let bc = null;
  try { if (typeof BroadcastChannel === "function") { bc = new BroadcastChannel(BRIDGE_CHANNEL); bc.onmessage = (e) => { const d = e && e.data; emit(isPlain(d) && d.type === "status" ? cleanStatus(d.status) : messengerStatus()); }; if (bc.unref) bc.unref(); } } catch { bc = null; }
  try { addEventListener("storage", onStorage); } catch {}
  if (now) emit(messengerStatus());
  return () => { try { removeEventListener("storage", onStorage); } catch {} try { bc && bc.close(); } catch {} };
}
export const unreadLabel = (n) => (n > 99 ? "99+" : String(clampUnread(n)));

/* ------------------------------------------------------------ pick mode */

export const PICK_CHANNEL = "fc-pick";
export const PICK_TIMEOUT_MS = 10 * 60e3;
const PICK_KEY = "freecore.pick"; // sessionStorage: survives in-app navigation, not other tabs
const PID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const ss = () => { try { return typeof sessionStorage !== "undefined" ? sessionStorage : null; } catch { return null; } };

// Reads ?pick=1&return=messenger&pid=<id> once, remembers it for this tab and
// removes it from the address (a reload or a copied link doesn't re-enter it).
function capturePick() {
  const l = loc();
  if (!l || !l.search) return;
  const q = new URLSearchParams(l.search);
  if (q.get("pick") == null) return;
  const pid = q.get("pid") || "";
  if (q.get("pick") === "1" && q.get("return") === "messenger" && PID_RE.test(pid)) {
    try { ss().setItem(PICK_KEY, JSON.stringify({ id: pid, at: Date.now() })); } catch {}
  }
  for (const k of ["pick", "return", "pid"]) q.delete(k);
  const rest = q.toString();
  try { history.replaceState(history.state, "", l.pathname + (rest ? "?" + rest : "") + l.hash); } catch {}
}
export function pickMode() {
  capturePick();
  let p = null;
  try { p = JSON.parse(ss().getItem(PICK_KEY) || "null"); } catch {}
  if (!isPlain(p) || typeof p.id !== "string" || !PID_RE.test(p.id) || typeof p.at !== "number") return { active: false };
  if (Date.now() - p.at > PICK_TIMEOUT_MS || p.at > Date.now() + 60e3) { endPick(); return { active: false }; }
  return { active: true, id: p.id, startedAt: p.at, expiresAt: p.at + PICK_TIMEOUT_MS };
}
export const isPicking = () => pickMode().active;
function endPick() { try { ss().removeItem(PICK_KEY); } catch {} removeBanner(); }
function post(msg) {
  let sent = false;
  try { if (typeof BroadcastChannel === "function") { const bc = new BroadcastChannel(PICK_CHANNEL); bc.postMessage(msg); bc.close(); sent = true; } } catch {}
  try {
    const op = typeof window !== "undefined" ? window.opener : null;
    if (op && !op.closed) { op.postMessage(msg, loc().origin); sent = true; }
  } catch {}
  return sent;
}
function leave() {
  try { window.close(); } catch {}
  // Not a script-opened window (or the browser kept it): go back to the messenger.
  setTimeout(() => { try { if (!window.closed) location.href = MESSENGER; } catch {} }, 400);
}
// returnCard(card) -> true when handed back. Only in pick mode, only a valid card.
export function returnCard(card) {
  const p = pickMode();
  const c = validateCard(card);
  if (!p.active || !c) return false;
  post({ type: "fc-pick", v: 1, id: p.id, card: c });
  endPick();
  leave();
  return true;
}
export function cancelPick() {
  const p = pickMode();
  if (!p.active) return false;
  post({ type: "fc-pick-cancel", v: 1, id: p.id });
  endPick();
  leave();
  return true;
}
// A card for the screen that's open now (a generic fallback until an app offers its own cards).
export function pageCard(app = (typeof document !== "undefined" && document.documentElement.dataset.app) || "") {
  const l = loc();
  const route = l && cleanRoute(l.hash) ? l.hash : "#/";
  const title = cleanText(typeof document !== "undefined" ? String(document.title || "").replace(/\s+[·—-]\s+Free\w+$/, "") : "", CARD_LIMITS.title) || (appById(app) || {}).name || "";
  return validateCard({ v: 1, app, kind: "link", title, route });
}

// Opener side (what FreeMessenger's "Apps" drawer does; also used by tests):
// requestPick("maps", { route }) -> Promise<card | null>. Single use; null on
// cancel, timeout or a closed window. Only a valid card with the right id
// from this origin is accepted.
export function requestPick(appId, { route = "#/", timeoutMs = PICK_TIMEOUT_MS, open = (u) => window.open(u, "_blank") } = {}) {
  const a = appById(appId);
  const r = cleanRoute(route) || "#/";
  if (!a || !CARD_APPS.includes(appId)) return Promise.resolve(null);
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const id = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return new Promise((resolve) => {
    let done = false, bc = null, win = null, poll = 0;
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(timer); clearInterval(poll);
      try { bc && bc.close(); } catch {}
      try { removeEventListener("message", onWin); } catch {}
      resolve(v);
    };
    const handle = (d) => {
      if (!isPlain(d) || d.v !== 1 || d.id !== id) return;
      if (d.type === "fc-pick-cancel") return finish(null);
      if (d.type !== "fc-pick") return;
      const c = validateCard(d.card);
      if (c) finish(c); // an invalid card is ignored; the user can still pick again or cancel
    };
    const onWin = (e) => { if (e && e.origin === loc().origin && (!win || e.source === win)) handle(e.data); };
    try { if (typeof BroadcastChannel === "function") { bc = new BroadcastChannel(PICK_CHANNEL); bc.onmessage = (e) => handle(e && e.data); } } catch {}
    try { addEventListener("message", onWin); } catch {}
    const timer = setTimeout(() => finish(null), Math.max(1, timeoutMs));
    try { win = open(a.path + "?pick=1&return=messenger&pid=" + id + r) || null; } catch { win = null; }
    if (win && "closed" in win) poll = setInterval(() => { try { if (win.closed) setTimeout(() => finish(null), 1500); } catch {} }, 1000);
  });
}

/* --------------------------------------------- pick banner + palette commands */

let banner = null;
function removeBanner() { if (banner) { banner.remove(); banner = null; } }
function showBanner() {
  if (banner || typeof document === "undefined" || !document.body) return;
  const el = (tag, text, attrs = {}) => { const e = document.createElement(tag); if (text) e.textContent = text; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  banner = el("div", "", { class: "fc-pick-banner", role: "region", "aria-label": "Choosing for FreeMessenger" });
  Object.assign(banner.style, { position: "fixed", left: "50%", transform: "translateX(-50%)", top: "calc(8px + env(safe-area-inset-top, 0px))", zIndex: "9000",
    display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", justifyContent: "center", maxWidth: "calc(100vw - 32px)", padding: "8px 12px", borderRadius: "14px",
    background: "var(--panel, #fff)", color: "var(--text, inherit)", border: "1px solid var(--line, #8884)", boxShadow: "0 6px 24px #0003" });
  const send = el("button", "Send this screen", { type: "button", class: "btn primary sm" });
  const cancel = el("button", "Cancel", { type: "button", class: "btn ghost sm" });
  send.addEventListener("click", () => { const c = pageCard(); if (!c || !returnCard(c)) send.textContent = "Can't send this screen"; });
  cancel.addEventListener("click", () => cancelPick());
  banner.append(el("span", "Choose something to send in FreeMessenger"), send, cancel);
  document.body.append(banner);
}

// Called once by boot(): `for (const c of initMessenger()) registerCommand(c)`.
// Enters pick mode if the address asks for it (and shows the banner).
export function initMessenger() {
  const picking = isPicking();
  if (picking) {
    if (typeof document !== "undefined" && document.readyState === "loading") document.addEventListener("DOMContentLoaded", showBanner, { once: true });
    else setTimeout(showBanner, 0);
  }
  return [
    { id: "messenger:new", label: "Message someone in FreeMessenger", icon: "chat", keywords: ["message", "text", "chat", "new"], run: () => { location.href = MESSENGER + "?action=new"; } },
    { id: "messenger:pick-page", label: "Send this screen to FreeMessenger", icon: "chat", keywords: ["pick", "share", "message"], when: isPicking, run: () => { const c = pageCard(); if (c) returnCard(c); } },
    { id: "messenger:pick-cancel", label: "Stop choosing for FreeMessenger", icon: "close", keywords: ["pick", "cancel"], when: isPicking, run: cancelPick },
  ];
}
