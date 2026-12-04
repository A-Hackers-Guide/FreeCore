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
//   Sync      startSync / joinSync / syncMedia / syncDrift / validateSync:
//             live watch together (FreeVideo) and listen along (FreeMusic)
//             over a chat. The app tab talks to an open FreeMessenger tab on
//             BroadcastChannel("fc-sync"); the messenger relays the messages
//             to that chat (ephemeral) once the user has sent or joined the
//             session there.
//   Location  startLocShare / joinLocShare / validateLoc / roundLoc / locGate:
//             FreeMaps live location over the same fc-sync relay (app "maps",
//             a "loc" message type). Opt-in, per chat, time-limited (at most
//             8 h), at most one position every 5 s.
//   Games     startGameSync / joinGameSync / resumeGameSync / validateGame:
//             FreeGames' turn-based two-player games played over a chat on the
//             same relay (app "games": "move", "state", "sync", "ctl" types).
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
// returnCard(card, { stay }) -> true when handed back. Only in pick mode, only a
// valid card. stay: true keeps this window open (pick mode still ends), for a
// card whose app has to keep running, e.g. FreeMaps sharing a live location.
export function returnCard(card, { stay = false } = {}) {
  const p = pickMode();
  const c = validateCard(card);
  if (!p.active || !c) return false;
  post({ type: "fc-pick", v: 1, id: p.id, card: c });
  endPick();
  if (!stay) leave();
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
  const name = (appById(app) || {}).name || "";
  let title = cleanText(typeof document !== "undefined" ? String(document.title || "").replace(/\s+[·—-]\s+Free\w+$/, "") : "", CARD_LIMITS.title);
  let subtitle = "";
  // Many screens leave the tab title as just the app's name: then the screen's
  // own heading says what it is ("FreeMaps" alone tells the friend nothing).
  // Not on a home screen, whose heading is a greeting ("Good afternoon").
  if ((!title || title === name) && route !== "#/" && typeof document !== "undefined") {
    const shown = (e) => !e.closest("nav, aside, footer, dialog, [role=dialog], [hidden]") && e.getClientRects().length > 0;
    const head = [...document.querySelectorAll("main h1, [role=main] h1, h1, main h2, [role=main] h2, h2")].find(shown);
    const t = head ? cleanText(head.textContent || "", CARD_LIMITS.title) : "";
    if (t && t !== name) { title = t; subtitle = name; }
  }
  return validateCard({ v: 1, app, kind: "link", title: title || name, ...(subtitle ? { subtitle } : {}), route });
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

// The bottom overlays (the install banner and this pick banner) publish how far
// up from the bottom of the screen they reach as --fc-overlay-b on <html>
// (unset when none is showing), so apps can lift floating buttons and map
// controls clear of them: bottom: max(<usual>, calc(var(--fc-overlay-b, 0px) + 12px)).
export function syncOverlayInset() {
  if (typeof document === "undefined" || !document.documentElement) return;
  let top = innerHeight;
  try {
    for (const e of document.querySelectorAll(".install-banner, .fc-pick-banner")) {
      if (e.hidden || !e.isConnected) continue;
      const r = e.getBoundingClientRect();
      if (r.height > 0) top = Math.min(top, r.top);
    }
  } catch {}
  const v = Math.max(0, Math.ceil(innerHeight - top)), st = document.documentElement.style;
  if (v) st.setProperty("--fc-overlay-b", v + "px"); else st.removeProperty("--fc-overlay-b");
}

let banner = null;
let bannerTimer = 0;
function removeBanner() {
  if (!banner) return;
  banner.remove(); banner = null;
  clearInterval(bannerTimer);
  try { removeEventListener("resize", placeBanner); } catch {}
  const m = typeof document !== "undefined" && document.querySelector(".shell > main");
  if (m) m.style.paddingBottom = "";
  syncOverlayInset();
}
function showBanner() {
  if (banner || typeof document === "undefined" || !document.body) return;
  const el = (tag, text, attrs = {}) => { const e = document.createElement(tag); if (text) e.textContent = text; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  banner = el("div", "", { class: "fc-pick-banner", role: "region", "aria-label": "Choosing for FreeMessenger" });
  // Centred like syncBar: 16 px from both edges, as wide as its content. (left: 50%
  // + translate gave it only half the screen to lay out in, so it wrapped on phones.)
  // At the bottom like syncBar too: at the top it covered the apps' own header
  // (search, Settings, Free apps) on phones. placeBanner() lifts it over a tab bar.
  Object.assign(banner.style, { position: "fixed", left: "16px", right: "16px", margin: "0 auto", width: "fit-content", bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", zIndex: "9000",
    display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", justifyContent: "center", maxWidth: "calc(100vw - 32px)", boxSizing: "border-box", padding: "8px 12px", borderRadius: "14px",
    background: "var(--panel, #fff)", color: "var(--text, inherit)", border: "1px solid var(--line, #8884)", boxShadow: "0 6px 24px #0003", font: "inherit", fontSize: "14px" });
  const send = el("button", "Send this screen", { type: "button", class: "btn primary sm" });
  const cancel = el("button", "Cancel", { type: "button", class: "btn ghost sm" });
  send.addEventListener("click", () => { const c = pageCard(); if (!c || !returnCard(c)) send.textContent = "Can't send this screen"; });
  cancel.addEventListener("click", () => cancelPick());
  banner.append(el("span", "Choose something to send in FreeMessenger"), send, cancel);
  document.body.append(banner);
  placeBanner();
  bannerTimer = setInterval(placeBanner, 1000); // tab bars, players and the install banner come and go
  addEventListener("resize", placeBanner);
}
// The shell's tab bar and player dock (phones), or a bar fixed to the bottom of
// the screen: sit just above them, never over the app's own buttons.
function placeBanner() {
  if (!banner || typeof document.elementsFromPoint !== "function") return;
  let lift = 0;
  try {
    for (const e of document.querySelectorAll(".shell > .tabbar, .shell > .dock, .install-banner")) {
      const r = e.getBoundingClientRect();
      if (r.height > 0 && r.bottom >= innerHeight - 2 - 400 && r.top > innerHeight / 2) lift = Math.max(lift, innerHeight - r.top);
    }
    for (let e of document.elementsFromPoint(innerWidth / 2, innerHeight - 4)) {
      for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        if (banner.contains(e)) break;
        const pos = getComputedStyle(e).position;
        if (pos !== "fixed" && pos !== "sticky") continue;
        const r = e.getBoundingClientRect();
        if (r.bottom >= innerHeight - 2 && r.height > 0 && r.height < 160) lift = Math.max(lift, innerHeight - r.top);
        break;
      }
    }
  } catch {}
  banner.style.bottom = lift ? `${Math.ceil(lift) + 8}px` : "calc(12px + env(safe-area-inset-bottom, 0px))";
  // Room to scroll the end of the screen out from under it.
  const m = document.querySelector(".shell > main");
  if (m) m.style.paddingBottom = `${Math.ceil(banner.getBoundingClientRect().height) + 24}px`;
  syncOverlayInset();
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

/* ------------------------------------- live sync: watch together / listen along */
//
// startSync({ app, item, route }) -> session (this tab is the host)
// joinSync(sid, { app, item })    -> session (this tab follows the host)
//   session.send({ t, playing, rate, track? })   our playback state (host) or a request (guest)
//   session.on(cb) -> off                        cb(msg) for every valid message from the others
//   session.onStatus(cb) -> off                  "connecting" | "no-messenger" | "waiting" | "live" | "lost" | "ended"
//   session.end()
// syncMedia(session, media) keeps a player in step (host authoritative, guests
// nudge their speed for small drift and seek for large drift, and may ask the
// host to pause / play / seek). syncDrift() is the pure decision it uses.
//
// Transport: BroadcastChannel("fc-sync") on this origin. An open FreeMessenger
// tab relays the four message types to the chat the session belongs to as
// ephemeral { kind: "fc-sync", app, sid, m } messages and back, and tells this
// tab whether it is relaying with a local-only { type: "relay" } message. The
// messenger's half of the contract is in FreeMessenger-pages/client/INTEGRATION.md.
// No network calls here: only the channel.

export const SYNC_CHANNEL = "fc-sync";
export const SYNC_VERSION = 1;
export const SYNC_APPS = Object.freeze(["video", "music"]);
export const SYNC_TYPES = Object.freeze(["hello", "join", "state", "leave"]);
export const RELAY_STATUSES = Object.freeze(["ready", "waiting", "ended"]);
export const SYNC_LIMITS = Object.freeze({
  raw: 1024,            // characters of JSON, refused before parsing
  item: 200,            // item id
  tMax: 1e7,            // seconds
  rateMin: 0.25, rateMax: 4,
  trackMax: 9999,
  seqMax: Number.MAX_SAFE_INTEGER,
  skewMs: 10 * 60e3,    // `at` further than this from our clock: dropped
  inPerSec: 30,         // messages accepted per second per session
  outPerSec: 10,        // messages sent per second per session (states coalesce)
  senders: 16,          // distinct senders tracked per session
  helloMs: 5000,        // hello heartbeat
  relayGraceMs: 1500,   // no relay answer this long after starting -> "no-messenger"
  relayStaleMs: 12000,  // relay went quiet this long -> "no-messenger"
  silenceMs: 30000,     // host quiet this long -> "lost"
});
export const SYNC_ID_RE = /^[A-Za-z0-9_-]{16,32}$/;
const FROM_RE = /^[A-Za-z0-9_-]{8,32}$/;
const ITEM_RE = /^[A-Za-z0-9\-._~!$&'()*+,;=:@%/]{1,200}$/;
const COMMON_KEYS = ["v", "type", "sid", "app", "from", "seq", "at", "host"];
const TYPE_KEYS = { hello: ["item", "route"], join: [], leave: [], state: ["t", "playing", "rate", "track"] };
const finite = (n) => typeof n === "number" && Number.isFinite(n);

// Anything -> a plain JSON object no bigger than SYNC_LIMITS.raw, or null.
function syncInput(x) {
  let raw = x;
  if (typeof x !== "string") { try { raw = JSON.stringify(x); } catch { return null; } }
  if (typeof raw !== "string" || raw.length > SYNC_LIMITS.raw) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  return isPlain(o) ? o : null;
}

// validateSync(anything, { now }) -> a fresh, clean message or null. Never throws.
// Strict: unknown keys (so "__proto__", "constructor"...) reject the whole message.
export function validateSync(x, { now } = {}) {
  const o = syncInput(x);
  if (!o) return null;
  const type = own(o, "type") ? o.type : null;
  if (typeof type !== "string" || !SYNC_TYPES.includes(type)) return null;
  const allowed = new Set([...COMMON_KEYS, ...TYPE_KEYS[type]]);
  for (const k of Object.keys(o)) if (!allowed.has(k)) return null;
  if (o.v !== SYNC_VERSION) return null;
  if (typeof o.sid !== "string" || !SYNC_ID_RE.test(o.sid)) return null;
  if (typeof o.app !== "string" || !SYNC_APPS.includes(o.app)) return null;
  if (typeof o.from !== "string" || !FROM_RE.test(o.from)) return null;
  if (!Number.isSafeInteger(o.seq) || o.seq < 0 || o.seq > SYNC_LIMITS.seqMax) return null;
  if (!finite(o.at) || o.at < 1e12 || o.at > 1e14) return null;
  if (finite(now) && Math.abs(o.at - now) > SYNC_LIMITS.skewMs) return null;
  if (own(o, "host") && typeof o.host !== "boolean") return null;
  const m = { v: SYNC_VERSION, type, sid: o.sid, app: o.app, from: o.from, seq: o.seq, at: o.at, host: o.host === true };
  if (type === "state") {
    if (!finite(o.t) || o.t < 0 || o.t > SYNC_LIMITS.tMax) return null;
    if (typeof o.playing !== "boolean") return null;
    if (!finite(o.rate) || o.rate < SYNC_LIMITS.rateMin || o.rate > SYNC_LIMITS.rateMax) return null;
    m.t = o.t; m.playing = o.playing; m.rate = o.rate;
    if (own(o, "track")) {
      if (!Number.isInteger(o.track) || o.track < 0 || o.track > SYNC_LIMITS.trackMax) return null;
      m.track = o.track;
    }
  } else if (type === "hello") {
    if (own(o, "item")) { if (typeof o.item !== "string" || !ITEM_RE.test(o.item)) return null; m.item = o.item; }
    if (own(o, "route")) { const r = cleanRoute(o.route); if (!r) return null; m.route = r; }
  }
  return m;
}

// The messenger tab's local-only answer: { v: 1, type: "relay", sid, app, status }.
// apps: which apps to accept (watch / listen by default; sessions pass their own).
export function validateRelay(x, { apps = SYNC_APPS } = {}) {
  const o = syncInput(x);
  if (!o || o.type !== "relay") return null;
  for (const k of Object.keys(o)) if (!["v", "type", "sid", "app", "status"].includes(k)) return null;
  if (o.v !== SYNC_VERSION || typeof o.sid !== "string" || !SYNC_ID_RE.test(o.sid)) return null;
  if (typeof o.app !== "string" || !apps.includes(o.app) || typeof o.status !== "string" || !RELAY_STATUSES.includes(o.status)) return null;
  return { v: SYNC_VERSION, type: "relay", sid: o.sid, app: o.app, status: o.status };
}

// seqGuard() -> accept(msg): true only for a seq higher than the last one from
// the same sender; at most SYNC_LIMITS.senders senders are tracked.
export function seqGuard(max = SYNC_LIMITS.senders) {
  const last = new Map();
  return (m) => {
    if (!m || typeof m.from !== "string" || !Number.isSafeInteger(m.seq)) return false;
    if (!last.has(m.from)) { if (last.size >= max) return false; last.set(m.from, m.seq); return true; }
    if (m.seq <= last.get(m.from)) return false;
    last.set(m.from, m.seq);
    return true;
  };
}
function windowLimiter(n, ms, now) {
  const times = [];
  const prune = () => { const t = now(); while (times.length && t - times[0] >= ms) times.shift(); return t; };
  return { take() { const t = prune(); if (times.length >= n) return false; times.push(t); return true; },
    wait() { prune(); return times.length < n ? 0 : Math.max(1, ms - (now() - times[0])); } };
}

/* ---------------------------------------------------------- drift (pure) */

export const SYNC_TUNING = Object.freeze({
  seekAbove: 1.0,      // s: further apart than this -> seek
  deadband: 0.05,      // s: closer than this -> play at exactly the host's speed
  gain: 0.25,          // speed change per second of drift
  maxNudge: 0.1,       // at most ±10 % speed change
  pausedTolerance: 0.2,// s: both paused, further apart than this -> seek
  resendAbove: 0.35,   // host: resend when its position left the last sent line by this
  requestSeek: 1.0,    // host: a guest's request further than this from us -> seek
  settleMs: 800,       // guest: ignore play/pause differences this soon after our own action
  pendingMs: 3000,     // guest: wait this long for the host to answer a request
  resyncAbove: 0.25,   // guest: once the host carried out our request, seek if further apart than this
});

// Where a remote player should be at `now`: st = { t, at, playing, rate }.
export function expectedSyncPos(st, now, skew = 0) {
  if (!st) return 0;
  const dt = st.playing ? Math.max(0, (now - (st.at + skew)) / 1000) * (st.rate || 1) : 0;
  return st.t + dt;
}

// syncDrift(local, remote, now, opts) -> { want, drift, play, seek, rate }
//   local  { t, playing, rate }        this player now (rate = its actual speed)
//   remote { t, at, playing, rate }    the host's last state
//   play: true / false / null, seek: seconds or null, rate: a speed to set or null.
// Small drift is corrected by playing slightly faster or slower; large drift by
// seeking. opts: { live, duration, tuning, skew }.
export function syncDrift(local, remote, now, { live = false, duration = Infinity, tuning, skew = 0 } = {}) {
  const T = tuning ? { ...SYNC_TUNING, ...tuning } : SYNC_TUNING;
  const out = { want: 0, drift: 0, play: null, seek: null, rate: null };
  if (!local || !remote) return out;
  const lt = finite(local.t) ? local.t : 0;
  const lr = finite(local.rate) && local.rate > 0 ? local.rate : 1;
  const rr = finite(remote.rate) ? Math.min(SYNC_LIMITS.rateMax, Math.max(SYNC_LIMITS.rateMin, remote.rate)) : 1;
  if (!!local.playing !== !!remote.playing) out.play = !!remote.playing;
  if (live) return out; // a live station: nothing to line up but play / pause
  let want = expectedSyncPos({ ...remote, rate: rr }, now, skew);
  if (finite(duration) && duration > 0) want = Math.min(want, Math.max(0, duration - 0.25));
  want = Math.max(0, want);
  const drift = lt - want;
  out.want = want; out.drift = drift;
  let target = rr;
  if (!remote.playing) {
    if (Math.abs(drift) > T.pausedTolerance) out.seek = want;
  } else if (Math.abs(drift) > T.seekAbove) {
    out.seek = want;
  } else if (Math.abs(drift) > T.deadband) {
    // Ahead (drift > 0) -> a little slower; behind -> a little faster.
    const nudge = Math.max(-T.maxNudge, Math.min(T.maxNudge, drift * T.gain));
    target = Math.round(rr * (1 - nudge) * 1000) / 1000;
    target = Math.min(SYNC_LIMITS.rateMax, Math.max(SYNC_LIMITS.rateMin, target));
  }
  if (Math.abs(lr - target) > 0.0005) out.rate = target;
  return out;
}

/* ------------------------------------------------------------- session */

const REAL_CLOCK = Object.freeze({
  now: () => Date.now(),
  setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (id) => clearTimeout(id),
  setInterval: (f, ms) => setInterval(f, ms), clearInterval: (id) => clearInterval(id),
});
function randomId(bytes = 16) {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const pageApp = () => { try { const a = document.documentElement.dataset.app; return SYNC_APPS.includes(a) ? a : ""; } catch { return ""; } };

class SyncSession {
  constructor({ sid, app, role, item = "", route = "", until = 0, from = "", peerFrom = "" }, { channel, clock } = {}) {
    this.id = sid; this.app = app; this.role = role; this.item = item; this.route = route;
    // Live location (app "maps") and games have their own message rules.
    this.isGame = app === GAME_APP;
    this.check = app === LOC_APP ? validateLoc : this.isGame ? validateGame : validateSync;
    this.until = until;   // epoch ms; 0 = no end time
    this.lastLocAt = -Infinity;
    this.clock = clock || REAL_CLOCK;
    // A game tab that reloads keeps its sender id (resumeGameSync), so the other
    // side still knows it; its seq starts at the clock so it keeps growing.
    this.from = typeof from === "string" && FROM_RE.test(from) ? from : randomId(12);
    this.seq = this.isGame ? Math.max(0, Math.floor(this.clock.now())) : 0;
    // Games, host side: the one opponent this session plays (the first guest heard).
    this.peerFrom = this.isGame && role === "host" && typeof peerFrom === "string" && FROM_RE.test(peerFrom) ? peerFrom : "";
    this.peerAt = 0;
    this.helloExtra = null; // games: () => { r, n, h, first } for the heartbeat
    this.hidden = false;    // games: closed by pagehide (a reload), not by End
    this.relay = "unknown";
    this.status = "connecting";
    this.hostFrom = role === "host" ? this.from : "";
    this.mismatch = false;
    this.ended = false;
    this.peers = new Map();          // from -> last seen (ms)
    this.listeners = new Set();
    this.statusListeners = new Set();
    this.guard = seqGuard();
    const now = () => this.clock.now();
    this.inLimit = windowLimiter(SYNC_LIMITS.inPerSec, 1000, now);
    this.outLimit = windowLimiter(SYNC_LIMITS.outPerSec, 1000, now);
    this.startedAt = now();
    this.lastRelayAt = 0; this.lastHostAt = 0; this.lastHelloAt = 0;
    this.queued = null; this.flushTimer = 0;
    try { this.bc = channel ? channel(SYNC_CHANNEL) : new BroadcastChannel(SYNC_CHANNEL); } catch { this.bc = null; }
    if (this.bc) this.bc.onmessage = (e) => this._receive(e && e.data);
    this.timer = this.clock.setInterval(() => this._tick(), 1000);
    // A game survives a reload (the page resumes it from sessionStorage), so
    // pagehide only closes this tab's end quietly; End / Resign say leave.
    this._onHide = () => { if (this.isGame) { this.hidden = true; this.end({ remote: true }); } else this.end(); };
    try { addEventListener("pagehide", this._onHide); } catch {}
    if (role === "guest") this._post("join");
    this._hello();
  }
  get peerCount() { const n = this.clock.now(); let c = 0; for (const t of this.peers.values()) if (n - t < SYNC_LIMITS.silenceMs) c++; return c; }
  on(cb) { if (typeof cb !== "function") return () => {}; this.listeners.add(cb); return () => this.listeners.delete(cb); }
  onStatus(cb, { now = true } = {}) {
    if (typeof cb !== "function") return () => {};
    this.statusListeners.add(cb);
    if (now) try { cb(this.status, this); } catch {}
    return () => this.statusListeners.delete(cb);
  }
  // send({ t, playing, rate, track? }) -> true when sent or queued. Over the
  // outgoing limit only the newest state is kept and sent when there's room.
  send(state) {
    if (this.ended || !state || typeof state !== "object" || this.isGame) return false;
    if (this.app === LOC_APP) return this._sendLoc(state);
    const extra = { t: state.t, playing: state.playing, rate: state.rate };
    if (state.track !== undefined) extra.track = state.track;
    if (!validateSync(this._msg("state", extra, 0))) return false; // a programming error: refuse, don't clamp
    if (this.outLimit.wait()) {
      this.queued = extra;
      if (!this.flushTimer) this.flushTimer = this.clock.setTimeout(() => { this.flushTimer = 0; const q = this.queued; this.queued = null; if (q && !this.ended) this._post("state", q); }, this.outLimit.wait());
      return true;
    }
    this.queued = null;
    return this._post("state", extra);
  }
  // Live location (host only): { lat, lon, acc|accuracy } is rounded (roundLoc)
  // and sent at most once per LOC_LIMITS.minIntervalMs; in between, only the
  // newest position waits and goes when the time is up.
  _sendLoc(fix) {
    if (this.role !== "host") return false;
    const r = roundLoc(fix);
    if (!r) return false;
    const extra = { ...r, until: this.until };
    if (!this.check(this._msg("loc", extra, 0))) return false;
    const wait = this.lastLocAt + LOC_LIMITS.minIntervalMs - this.clock.now();
    if (wait > 0) {
      this.queued = extra;
      if (!this.flushTimer) this.flushTimer = this.clock.setTimeout(() => { this.flushTimer = 0; const q = this.queued; this.queued = null; if (q && !this.ended) this._postLoc(q); }, wait);
      return true;
    }
    this.queued = null;
    return this._postLoc(extra);
  }
  _postLoc(extra) {
    if (!this._post("loc", extra)) return false;
    this.lastLocAt = this.clock.now();
    this.lastLoc = { lat: extra.lat, lon: extra.lon, acc: extra.acc, at: this.lastLocAt };
    return true;
  }
  // Games: sendGame("move" | "state" | "sync" | "ctl", fields) -> true when
  // posted. Checked with validateGame first (a bad move is a programming error).
  sendGame(type, extra = {}) {
    if (!this.isGame || this.ended || !["move", "state", "sync", "ctl"].includes(type) || !extra || typeof extra !== "object") return false;
    if (!this.check(this._msg(type, { game: this.item, ...extra }, 0))) return false;
    return this._post(type, { game: this.item, ...extra });
  }
  end({ remote = false } = {}) {
    if (this.ended) return;
    if (!remote) this._post("leave");
    this.ended = true;
    this.clock.clearInterval(this.timer);
    if (this.flushTimer) this.clock.clearTimeout(this.flushTimer);
    try { removeEventListener("pagehide", this._onHide); } catch {}
    try { this.bc && this.bc.close(); } catch {}
    this._setStatus("ended");
    this.listeners.clear();
  }
  _msg(type, extra = {}, seq = this.seq + 1) {
    return { v: SYNC_VERSION, type, sid: this.id, app: this.app, from: this.from, seq, at: this.clock.now(), host: this.role === "host", ...extra };
  }
  _post(type, extra) {
    if (!this.bc || (this.ended && type !== "leave")) return false;
    if (type === "hello" || type === "join" || type === "leave") this.outLimit.take(); // counted, never refused (rare, and needed)
    else if (!this.outLimit.take()) return false;
    const m = this._msg(type, extra);
    if (!this.check(m)) return false;
    this.seq = m.seq;
    try { this.bc.postMessage(m); return true; } catch { return false; }
  }
  _hello() {
    this.lastHelloAt = this.clock.now();
    const extra = {};
    if (this.app === LOC_APP) { if (this.role === "host" && this.until) extra.until = this.until; }
    else if (this.isGame) {
      if (this.item) extra.game = this.item;
      let more = null;
      try { more = this.helloExtra ? this.helloExtra() : null; } catch { more = null; }
      if (more && typeof more === "object") for (const k of ["r", "n", "h", "first"]) if (more[k] !== undefined) extra[k] = more[k];
      if (!this.check(this._msg("hello", extra, 0))) { for (const k of ["r", "n", "h", "first"]) delete extra[k]; }
    } else {
      if (this.item) extra.item = this.item;
      if (this.route) extra.route = this.route;
    }
    this._post("hello", extra);
  }
  _tick() {
    if (this.ended) return;
    const n = this.clock.now();
    if (this.until && n >= this.until) { this.end(); return; } // the time is up (both sides)
    if (n - this.lastHelloAt >= SYNC_LIMITS.helloMs) this._hello();
    if (this.lastRelayAt ? n - this.lastRelayAt > SYNC_LIMITS.relayStaleMs : n - this.startedAt >= SYNC_LIMITS.relayGraceMs) this.relay = "none";
    this._updateStatus();
  }
  _receive(d) {
    if (this.ended || !isPlain(d)) return;
    const n = this.clock.now();
    if (d.type === "relay") {
      const r = validateRelay(d, { apps: RELAY_APPS });
      if (!r || r.sid !== this.id || r.app !== this.app) return;
      this.lastRelayAt = n;
      if (r.status === "ended") { this.end({ remote: true }); return; }
      this.relay = r.status;
      this._updateStatus();
      return;
    }
    const m = this.check(d, { now: n });
    if (!m || m.sid !== this.id || m.app !== this.app || m.from === this.from) return;
    if (!this.inLimit.take() || !this.guard(m)) return;
    // Games are two-player: a guest listens only to the host, and the host to
    // one opponent (the first guest heard; another only after that one has
    // been silent for SYNC_LIMITS.silenceMs, e.g. a new tab of the same friend).
    if (this.isGame && !m.host) {
      if (this.role !== "host") return;
      const free = !this.peerFrom || (m.type === "join" && n - this.peerAt >= SYNC_LIMITS.silenceMs);
      if (free && m.from !== this.peerFrom && m.type !== "leave") this.peerFrom = m.from;
      if (m.from !== this.peerFrom) return;
      this.peerAt = n;
    }
    if (m.host) {
      if (this.role === "host") return; // there is one host: this tab
      if (!this.hostFrom) this.hostFrom = m.from;
      else if (m.from !== this.hostFrom) return;
      this.lastHostAt = n;
      const what = this.isGame ? m.game : m.item;
      if (m.type === "hello" && what && this.item) this.mismatch = what !== this.item;
      // The sharer's end time can only shorten ours (a stop, or a card that claimed longer).
      if (m.until && (!this.until || m.until < this.until)) this.until = m.until;
    }
    if (m.type === "leave") this.peers.delete(m.from); else this.peers.set(m.from, n);
    // Someone new: say hello back so they learn who we are (and the host's item) at once.
    if (m.type === "join") this._hello();
    for (const f of [...this.listeners]) try { f(m, this); } catch {}
    if (m.type === "leave" && (m.host || this.isGame)) { this.end({ remote: true }); return; } // the host left, or a game's opponent
    this._updateStatus();
  }
  _updateStatus() {
    if (this.ended) return;
    const n = this.clock.now();
    let s;
    if (this.relay === "none") s = "no-messenger";
    else if (this.relay !== "ready") s = this.relay === "unknown" ? "connecting" : "waiting";
    else if (this.role === "guest" && (!this.hostFrom || this.mismatch)) s = "waiting";
    else if (this.role === "guest" && n - this.lastHostAt > SYNC_LIMITS.silenceMs) s = "lost";
    else if (this.isGame && this.role === "host" && !this.peerFrom) s = "waiting"; // nobody has joined yet
    else if (this.isGame && this.role === "host" && n - this.peerAt > SYNC_LIMITS.silenceMs) s = "lost";
    else s = "live";
    this._setStatus(s);
  }
  _setStatus(s) {
    if (s === this.status) return;
    this.status = s;
    for (const f of [...this.statusListeners]) try { f(s, this); } catch {}
  }
}

// startSync({ app: "video" | "music", item, route }) -> a host session.
// item: a short id of what is playing (checked by guests); route: the app's hash route for it.
export function startSync({ app, item = "", route = "" } = {}, opts = {}) {
  if (!SYNC_APPS.includes(app)) throw new Error(`startSync: app must be one of ${SYNC_APPS.join(", ")}`);
  if (item && (typeof item !== "string" || !ITEM_RE.test(item))) throw new Error("startSync: bad item id");
  const r = route ? cleanRoute(route) : "";
  if (route && !r) throw new Error("startSync: unsafe or invalid route");
  return new SyncSession({ sid: randomId(16), app, role: "host", item, route: r }, opts);
}
// joinSync(sid, { app, item }) -> a guest session, or null for a bad id.
export function joinSync(sid, { app = pageApp(), item = "" } = {}, opts = {}) {
  if (typeof sid !== "string" || !SYNC_ID_RE.test(sid) || !SYNC_APPS.includes(app)) return null;
  return new SyncSession({ sid, app, role: "guest", item: typeof item === "string" && ITEM_RE.test(item) ? item : "" }, opts);
}
// "?sync=<id>" in a hash route -> the id, or "".
export function syncIdFrom(hashOrQuery) {
  const s = String(hashOrQuery || "");
  const q = s.includes("?") ? s.slice(s.indexOf("?") + 1) : s;
  let v = "";
  try { v = new URLSearchParams(q).get("sync") || ""; } catch { return ""; }
  return SYNC_ID_RE.test(v) ? v : "";
}

/* ---------------------------------------------------------- media binding */

// syncMedia(session, media, opts) -> { stop() }. media:
//   get()    -> { t, playing, rate, track? }
//   play(), pause(), seek(t), setRate(r), setTrack?(n, t)
//   onEvent?(cb) -> off    cb("play" | "pause" | "seek" | ...) on user-visible changes
//   live: true for a live stream (only play / pause are kept in step)
//   duration?() -> seconds
// Host: sends its state on every change and every 2 s, and carries out the
// guests' requests (play / pause / seek / track). Guest: follows the host with
// syncDrift() four times a second; its own play / pause / seek / track change
// becomes a request to the host instead of being undone.
export function syncMedia(session, media, { clock, tickMs = 250, heartbeatMs = 2000, tuning, live = !!(media && media.live) } = {}) {
  const C = clock || session.clock || REAL_CLOCK;
  const T = tuning ? { ...SYNC_TUNING, ...tuning } : SYNC_TUNING;
  const now = () => C.now();
  const isHost = session.role === "host";
  const clampRate = (r) => Math.min(SYNC_LIMITS.rateMax, Math.max(SYNC_LIMITS.rateMin, finite(r) && r > 0 ? r : 1));
  const read = () => {
    let s = {};
    try { s = media.get() || {}; } catch {}
    const o = { t: finite(s.t) ? Math.min(SYNC_LIMITS.tMax, Math.max(0, s.t)) : 0, playing: !!s.playing, rate: clampRate(s.rate) };
    if (Number.isInteger(s.track) && s.track >= 0 && s.track <= SYNC_LIMITS.trackMax) o.track = s.track;
    return o;
  };
  const duration = () => { try { const d = media.duration ? media.duration() : Infinity; return finite(d) && d > 0 ? d : Infinity; } catch { return Infinity; } };
  // A player may report the change we just made synchronously (an event fired from
  // inside play()); that report must not re-enter the tick that caused it, or a
  // play() that only takes effect later recurses until the stack runs out.
  let acting = 0;
  const act = (f, ...a) => { acting++; try { const r = f && f.apply(media, a); if (r && typeof r.catch === "function") r.catch(() => {}); } catch {} finally { acting--; } };
  let stopped = false, lastSent = null, lastSentAt = 0, host = null, pending = null, mine = null, ownAt = -1e12, ownSeekAt = -1e12, resync = false;
  // The round trip of a request plus the host's own start-up leaves up to ~1 s
  // between us: line up with one seek when the host confirms, not a slow nudge.
  const T_RESYNC = { ...T, seekAbove: Math.min(T.seekAbove, T.resyncAbove) };

  /* host */
  function hostCheck(force = false) {
    if (stopped) return;
    const l = read(), n = now();
    if (!force && lastSent && n - lastSentAt < heartbeatMs) {
      const same = l.playing === lastSent.playing && l.track === lastSent.track && Math.abs(l.rate - lastSent.rate) < 0.005 &&
        (live || Math.abs(l.t - expectedSyncPos(lastSent, n)) <= T.resendAbove);
      if (same) return;
    }
    const st = { t: live ? 0 : l.t, playing: l.playing, rate: l.rate };
    if (l.track !== undefined) st.track = l.track;
    if (session.send(st)) { lastSent = { ...st, at: n }; lastSentAt = n; }
  }
  function hostRequest(m) {
    const l = read(), n = now();
    if (m.track !== undefined && l.track !== undefined && m.track !== l.track && media.setTrack) act(media.setTrack, m.track, live ? 0 : expectedSyncPos(m, n));
    // A pause request pauses where the guest paused; a seek request seeks there.
    else if (!live && Math.abs(expectedSyncPos(m, n) - l.t) > (m.playing ? T.requestSeek : T.pausedTolerance)) act(media.seek, expectedSyncPos(m, n));
    if (m.playing !== l.playing) act(m.playing ? media.play : media.pause);
    hostCheck(true);
  }

  /* guest */
  const snap = (l, n) => ({ playing: l.playing, t: l.t, track: l.track, at: n, rate: l.rate });
  function request(l) {
    const n = now();
    const st = { t: live ? 0 : l.t, playing: l.playing, rate: host ? host.rate : l.rate };
    if (l.track !== undefined) st.track = l.track;
    session.send(st);
    pending = { at: n, until: n + T.pendingMs, req: { ...st, at: n } };
    mine = snap(l, n);
  }
  // The host has carried out our request (a state sent before it saw the request doesn't count).
  const agrees = (m, req, n) => m.at >= req.at && m.playing === req.playing && (req.track === undefined || m.track === req.track) &&
    (live || Math.abs(expectedSyncPos(m, n) - expectedSyncPos(req, n)) <= T.requestSeek + 0.5);
  function guestTick() {
    if (stopped || !host || session.status === "lost" || session.mismatch) return;
    const n = now(), l = read();
    const settled = n - ownAt >= T.settleMs;
    // The viewer played / paused or picked another track here: ask the host.
    if (mine && settled && (l.playing !== mine.playing || (l.track !== undefined && l.track !== mine.track))) { request(l); return; }
    if (pending) { if (n < pending.until) { mine = snap(l, n); return; } pending = null; }
    if (host.track !== undefined && l.track !== undefined && host.track !== l.track && media.setTrack) {
      if (settled) { ownAt = ownSeekAt = n; act(media.setTrack, host.track, live ? 0 : expectedSyncPos(host, n)); }
      mine = { ...snap(l, n), track: host.track };
      return;
    }
    const d = syncDrift(l, host, n, { live, duration: duration(), tuning: resync ? T_RESYNC : T });
    resync = false;
    if (d.rate != null) act(media.setRate, d.rate);
    if (d.seek != null) { ownSeekAt = n; act(media.seek, d.seek); }
    if (d.play != null) { ownAt = n; act(d.play ? media.play : media.pause); }
    mine = { playing: d.play != null ? d.play : l.playing, t: d.seek != null ? d.seek : l.t, track: l.track, at: n, rate: l.rate };
  }

  const offMsg = session.on((m) => {
    if (stopped) return;
    if (isHost) {
      if (m.host) return;
      if (m.type === "state") hostRequest(m);
      else if (m.type === "join" || m.type === "hello") hostCheck(true);
      return;
    }
    if (!m.host) return;
    if (m.type === "state") {
      host = m;
      if (pending && agrees(m, pending.req, now())) { pending = null; resync = true; }
      guestTick();
    }
  });
  let offEv = () => {};
  if (media.onEvent) {
    try {
      offEv = media.onEvent((kind) => {
        if (stopped || acting) return; // our own act(): the next tick looks again

        if (isHost) { hostCheck(false); return; }
        if (kind === "seek" && host && !live && now() - ownSeekAt > 600) { request(read()); return; }
        guestTick();
      }) || offEv;
    } catch {}
  }
  const timer = C.setInterval(() => (isHost ? hostCheck(false) : guestTick()), tickMs);
  const offStatus = session.onStatus((s) => { if (s === "ended") stop(); }, { now: false });
  if (isHost) hostCheck(true);
  function stop() {
    if (stopped) return;
    stopped = true;
    C.clearInterval(timer);
    try { offEv(); } catch {}
    offMsg(); offStatus();
  }
  return { stop, get hostState() { return host; }, get pending() { return !!pending; } };
}

/* ------------------------------------------------------------ status bar */

// syncBar(session, { what: "watch together" | "listen along", onEnd, endLabel, text })
// -> an element that says what the session is doing, with "Open FreeMessenger"
// when no messenger tab is relaying, and an End button. Removes itself on end.
// text(status, session) -> a label (or null for the default); with it the bar
// redraws every second (a countdown, "updated 5 s ago").
export function syncBar(session, { what = "watch together", onEnd, endLabel = "End", text: custom = null } = {}) {
  if (typeof document === "undefined") return null;
  const el = (tag, text, attrs = {}) => { const e = document.createElement(tag); if (text) e.textContent = text; for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const bar = el("div", "", { class: "fc-sync-bar", role: "status", "aria-live": "polite" });
  Object.assign(bar.style, { position: "fixed", left: "16px", right: "16px", margin: "0 auto", width: "fit-content", bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", zIndex: "8999",
    display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", justifyContent: "center", maxWidth: "calc(100vw - 32px)", boxSizing: "border-box", padding: "8px 12px", borderRadius: "14px",
    background: "var(--panel, #fff)", color: "var(--text, inherit)", border: "1px solid var(--line, #8884)", boxShadow: "0 6px 24px #0003", font: "inherit", fontSize: "14px" });
  const label = el("span", "");
  const open = el("button", "Open FreeMessenger", { type: "button", class: "btn primary sm" });
  const end = el("button", endLabel, { type: "button", class: "btn ghost sm" });
  open.addEventListener("click", () => { try { window.open(MESSENGER, "freemessenger"); } catch {} });
  end.addEventListener("click", () => { session.end(); if (onEnd) try { onEnd(); } catch {} });
  bar.append(label, open, end);
  const host = session.role === "host";
  const Cap = what.charAt(0).toUpperCase() + what.slice(1);
  const text = {
    connecting: "Looking for FreeMessenger…",
    "no-messenger": `Open FreeMessenger to ${what}`,
    waiting: host ? "Send the card in a chat and keep that chat open in FreeMessenger" : session.mismatch ? "Your friend is playing something else" : "Waiting for your friend… keep the chat open in FreeMessenger",
    live: "", lost: "Lost touch with your friend. Keep the chat open in FreeMessenger.", ended: "",
  };
  const draw = (s) => {
    if (s === "ended") { bar.remove(); return; }
    const n = session.peerCount;
    let own = null;
    if (custom) try { own = custom(s, session); } catch {}
    label.textContent = typeof own === "string" && own ? own : s === "live" ? `${Cap} · live${host ? (n ? ` with ${n} ${n === 1 ? "friend" : "friends"}` : ", waiting for friends to join") : ""}` : text[s] || "";
    open.hidden = s !== "no-messenger";
    bar.dataset.status = s;
  };
  // Sit above the app's own bottom bar (tab bar, mini player) instead of covering it.
  const place = () => {
    if (!bar.isConnected) return;
    let lift = 0;
    try {
      bar.style.visibility = "hidden";
      for (const x of [0.25, 0.5, 0.75]) {
        for (let e of document.elementsFromPoint(innerWidth * x, innerHeight - 2)) {
          for (; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.position === "fixed" || cs.position === "sticky") { const r = e.getBoundingClientRect(); if (r.top > innerHeight / 2) lift = Math.max(lift, innerHeight - r.top); break; }
          }
        }
      }
      // The suite shell lays out its dock and tab bar as grid rows after <main>, not as fixed bars.
      const main = document.querySelector(".shell > main");
      for (let s = main && main.nextElementSibling; s; s = s.nextElementSibling) {
        const r = s.getBoundingClientRect();
        if (r.height > 0 && r.top > innerHeight / 2) lift = Math.max(lift, innerHeight - r.top);
      }
    } catch {}
    bar.style.visibility = "";
    bar.style.bottom = `calc(${Math.round(lift) + 12}px + env(safe-area-inset-bottom, 0px))`;
  };
  const placeSoon = () => setTimeout(place, 0); // not rAF: it never fires in a background tab
  addEventListener("resize", placeSoon);
  const tick = setInterval(() => { placeSoon(); if (custom && !session.ended) draw(session.status); }, custom ? 1000 : 2000);
  session.onStatus(draw);
  session.onStatus((s) => { if (s === "ended") { removeEventListener("resize", placeSoon); clearInterval(tick); } else placeSoon(); });
  session.on(() => draw(session.status));
  return bar;
}

/* ------------------------------------------- live location (FreeMaps) */
//
// startLocShare({ durationMs })          -> session (this tab shares its position)
// joinLocShare(sid, { until })           -> session (this tab sees the sharer's)
//   session.send({ lat, lon, acc })      the sharer's position (rounded, ≤ 1 per 5 s)
//   session.on(cb), onStatus(cb), end()  as for startSync / joinSync
// validateLoc(x, { now })                every message of a live location session
// roundLoc(fix) / locGate(last, fix, now) what may be sent, and when
//
// The same channel and relay as watch together: BroadcastChannel("fc-sync"),
// relayed by an open FreeMessenger tab as ephemeral { kind: "fc-sync", app:
// "maps", sid, m } payloads, only for a chat the user sent the card in (or
// joined from). The types are "hello" / "join" / "leave" as for sync, plus
// "loc" (host only). Both sides end the session at `until`; the guest never
// sends its own position. Nothing is stored here.

export const LOC_APP = "maps";
export const LOC_TYPES = Object.freeze(["hello", "join", "loc", "leave"]);
// What FreeMaps offers: 15 min, 1 h, 8 h. startLocShare takes 1 min – 8 h.
export const LOC_DURATIONS = Object.freeze([15 * 60e3, 60 * 60e3, 8 * 3600e3]);
export const LOC_LIMITS = Object.freeze({
  raw: 512,              // characters of JSON, refused before parsing
  decimals: 5,           // lat / lon are rounded to 5 decimals (about 1 m)
  accMin: 5,             // m: the accuracy sent is never finer than this
  accMax: 5000,          // m: a worse fix isn't sent (and is refused)
  maxMs: 8 * 3600e3,     // a share lasts at most this long
  untilSlackMs: 60e3,    // `until` may be this much later than at + maxMs (clock steps)
  minIntervalMs: 5000,   // at most one position every 5 s
  minMoveM: 10,          // ...and only after moving more than 10 m
  refreshMs: 60e3,       // or once a minute while standing still (so "updated" stays true)
});
// Every app whose sessions the relay carries (validateRelay for sessions).
const RELAY_APPS = Object.freeze([...SYNC_APPS, LOC_APP, "games"]);
const LOC_TYPE_KEYS = { hello: ["until"], join: [], leave: [], loc: ["lat", "lon", "acc", "until"] };
const round5 = (v) => { const r = Math.round(v * 1e5) / 1e5; return r === 0 ? 0 : r; }; // no -0

// validateLoc(anything, { now }) -> a fresh, clean message or null. Never throws.
// Strict like validateSync: any other key refuses the whole message.
export function validateLoc(x, { now } = {}) {
  let raw = x;
  if (typeof x !== "string") { try { raw = JSON.stringify(x); } catch { return null; } }
  if (typeof raw !== "string" || raw.length > LOC_LIMITS.raw) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!isPlain(o)) return null;
  const type = own(o, "type") ? o.type : null;
  if (typeof type !== "string" || !LOC_TYPES.includes(type)) return null;
  const allowed = new Set([...COMMON_KEYS, ...LOC_TYPE_KEYS[type]]);
  for (const k of Object.keys(o)) if (!allowed.has(k)) return null;
  if (o.v !== SYNC_VERSION || o.app !== LOC_APP) return null;
  if (typeof o.sid !== "string" || !SYNC_ID_RE.test(o.sid)) return null;
  if (typeof o.from !== "string" || !FROM_RE.test(o.from)) return null;
  if (!Number.isSafeInteger(o.seq) || o.seq < 0 || o.seq > SYNC_LIMITS.seqMax) return null;
  if (!finite(o.at) || o.at < 1e12 || o.at > 1e14) return null;
  if (finite(now) && Math.abs(o.at - now) > SYNC_LIMITS.skewMs) return null;
  if (own(o, "host") && typeof o.host !== "boolean") return null;
  const m = { v: SYNC_VERSION, type, sid: o.sid, app: LOC_APP, from: o.from, seq: o.seq, at: o.at, host: o.host === true };
  if (own(o, "until") || type === "loc") {
    if (!Number.isSafeInteger(o.until) || o.until <= o.at || o.until > o.at + LOC_LIMITS.maxMs + LOC_LIMITS.untilSlackMs) return null;
    m.until = o.until;
  }
  if (type === "loc") {
    if (!m.host) return null; // only the sharer sends a position
    if (!finite(o.lat) || o.lat < -90 || o.lat > 90) return null;
    if (!finite(o.lon) || o.lon < -180 || o.lon > 180) return null;
    if (!finite(o.acc) || o.acc < 0 || o.acc > LOC_LIMITS.accMax) return null;
    m.lat = round5(o.lat); m.lon = round5(o.lon); m.acc = Math.max(LOC_LIMITS.accMin, Math.ceil(o.acc));
  }
  return m;
}

// Everything the fc-sync relay carries: a watch / listen message, a live
// location one or a game one. (What FreeMessenger runs on each message; see
// INTEGRATION.md.)
export function validateRelayed(x, opts) { return validateSync(x, opts) || validateLoc(x, opts) || validateGame(x, opts); }

// A position as it may leave this device: { lat, lon, acc } rounded, or null
// (not a number, off the Earth, or an accuracy worse than LOC_LIMITS.accMax).
// fix: { lat, lon, acc } or a FreeMaps / Geolocation-style { lat, lon, accuracy }.
export function roundLoc(fix) {
  if (!fix || typeof fix !== "object") return null;
  const lat = +fix.lat, lon = +fix.lon;
  const a = fix.acc != null ? +fix.acc : fix.accuracy != null ? +fix.accuracy : NaN;
  if (typeof fix.lat !== "number" || typeof fix.lon !== "number") return null;
  if (!finite(lat) || !finite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  if (!finite(a) || a < 0 || a > LOC_LIMITS.accMax) return null;
  return { lat: round5(lat), lon: round5(lon), acc: Math.max(LOC_LIMITS.accMin, Math.ceil(a)) };
}

// Metres between two { lat, lon } (haversine; FreeMaps has its own for maps).
export function locDistance(a, b) {
  if (!a || !b) return Infinity;
  const R = 6371008.8, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

// locGate(last, fix, now) -> true when `fix` is worth sending: the first one,
// or at least minIntervalMs after the last one sent AND either moved more than
// minMoveM from it or refreshMs old (standing still: a sign of life, same spot).
// last: { lat, lon, at } of the last position sent (or null).
export function locGate(last, fix, now, { minIntervalMs = LOC_LIMITS.minIntervalMs, minMoveM = LOC_LIMITS.minMoveM, refreshMs = LOC_LIMITS.refreshMs } = {}) {
  const r = roundLoc(fix);
  if (!r) return false;
  if (!last || !finite(last.at)) return true;
  const dt = now - last.at;
  if (dt < minIntervalMs) return false;
  return locDistance(last, r) > minMoveM || dt >= refreshMs;
}

// startLocShare({ durationMs }) -> a host session that ends by itself at
// now + durationMs (1 min – 8 h). Send positions with session.send(fix).
export function startLocShare({ durationMs } = {}, opts = {}) {
  if (!finite(durationMs) || durationMs < 60e3 || durationMs > LOC_LIMITS.maxMs) throw new Error("startLocShare: durationMs must be 1 min – 8 h");
  const now = (opts.clock || REAL_CLOCK).now();
  return new SyncSession({ sid: randomId(16), app: LOC_APP, role: "host", until: Math.round(now + durationMs) }, opts);
}
// joinLocShare(sid, { until }) -> a guest session, or null (bad id, or an end
// time that has passed or lies more than 8 h ahead).
export function joinLocShare(sid, { until } = {}, opts = {}) {
  const now = (opts.clock || REAL_CLOCK).now();
  if (typeof sid !== "string" || !SYNC_ID_RE.test(sid)) return null;
  if (!Number.isSafeInteger(until) || until <= now || until > now + LOC_LIMITS.maxMs + SYNC_LIMITS.skewMs) return null;
  return new SyncSession({ sid, app: LOC_APP, role: "guest", until }, opts);
}

/* ------------------------------------- play together (FreeGames) */
//
// startGameSync({ game, first })         -> session (this tab is the host)
// joinGameSync(sid, { game })            -> session (this tab is the guest)
// resumeGameSync({ sid, role, game, from, peerFrom }) -> the same session after a reload
//   session.sendGame("move" | "state" | "sync" | "ctl", fields)
//   session.on(cb), onStatus(cb), end()  as for startSync / joinSync
//   session.helloExtra = () => ({ r, n, h, first })  what the 5 s heartbeat carries
// validateGame(x, { now })               every message of a game session
//
// The same channel and relay as watch together: BroadcastChannel("fc-sync"),
// relayed by FreeMessenger as ephemeral { kind: "fc-sync", app: "games", sid, m }
// payloads, only for the chat the invite card was sent in (or joined from).
// Both players move: each side's messages carry its own `host` flag (true only
// from the card's sender, as the messenger requires), so "move" goes both ways
// with host true or false. Only the host sends a full "state" (resync, host:
// true) and only the guest asks for one ("sync", host: false). The rules of
// each game live in FreeGames (lib/together.js); here only the shape is checked.

export const GAME_APP = "games";
export const GAME_IDS = Object.freeze(["fourup", "flipside", "checkers", "mancala"]);
export const GAME_TYPES = Object.freeze(["hello", "join", "move", "state", "sync", "ctl", "leave"]);
export const GAME_ACTS = Object.freeze(["resign", "rematch", "accept", "decline"]);
export const GAME_SIDES = Object.freeze(["host", "guest"]);
export const GAME_LIMITS = Object.freeze({
  raw: 1024,     // characters of JSON, refused before parsing
  round: 999,    // r: rematch number
  moveNo: 9999,  // n: moves played so far in this round
  mv: 48,        // a move: [0-9a-z] parts joined by "." (a column, a square, a jump path)
  st: 640,       // a position: [0-9a-z] with "," "." ":" separators
});
const GAME_MV_RE = /^[0-9a-z]{1,3}(?:\.[0-9a-z]{1,3}){0,15}$/;
const GAME_ST_RE = /^[0-9a-z,.:]+$/;
const GAME_HASH_RE = /^[0-9a-f]{8}$/;
const GAME_TYPE_KEYS = {
  hello: ["game", "first", "r", "n", "h"], join: ["game"], leave: [],
  move: ["game", "r", "n", "mv", "h"], state: ["game", "r", "n", "st", "h", "first", "resigned"],
  sync: ["game", "r", "n", "h"], ctl: ["game", "r", "act"],
};
const GAME_REQUIRED = { move: ["game", "r", "n", "mv"], state: ["game", "r", "n", "st", "h", "first"], sync: ["game", "r", "n"], ctl: ["game", "r", "act"] };
const intIn = (v, max) => Number.isSafeInteger(v) && v >= 0 && v <= max;

// validateGame(anything, { now }) -> a fresh, clean message or null. Never throws.
// Strict like validateSync: any other key, or a missing required one, refuses it.
export function validateGame(x, { now } = {}) {
  let raw = x;
  if (typeof x !== "string") { try { raw = JSON.stringify(x); } catch { return null; } }
  if (typeof raw !== "string" || raw.length > GAME_LIMITS.raw) return null;
  let o;
  try { o = JSON.parse(raw); } catch { return null; }
  if (!isPlain(o)) return null;
  const type = own(o, "type") ? o.type : null;
  if (typeof type !== "string" || !GAME_TYPES.includes(type)) return null;
  const allowed = new Set([...COMMON_KEYS, ...GAME_TYPE_KEYS[type]]);
  for (const k of Object.keys(o)) if (!allowed.has(k)) return null;
  for (const k of GAME_REQUIRED[type] || []) if (!own(o, k)) return null;
  if (o.v !== SYNC_VERSION || o.app !== GAME_APP) return null;
  if (typeof o.sid !== "string" || !SYNC_ID_RE.test(o.sid)) return null;
  if (typeof o.from !== "string" || !FROM_RE.test(o.from)) return null;
  if (!Number.isSafeInteger(o.seq) || o.seq < 0 || o.seq > SYNC_LIMITS.seqMax) return null;
  if (!finite(o.at) || o.at < 1e12 || o.at > 1e14) return null;
  if (finite(now) && Math.abs(o.at - now) > SYNC_LIMITS.skewMs) return null;
  if (own(o, "host") && typeof o.host !== "boolean") return null;
  const m = { v: SYNC_VERSION, type, sid: o.sid, app: GAME_APP, from: o.from, seq: o.seq, at: o.at, host: o.host === true };
  if (type === "state" && !m.host) return null; // only the host sends a full position
  if (type === "sync" && m.host) return null;   // ...and only the guest asks for one
  if (own(o, "game")) { if (typeof o.game !== "string" || !GAME_IDS.includes(o.game)) return null; m.game = o.game; }
  if (own(o, "r")) { if (!intIn(o.r, GAME_LIMITS.round)) return null; m.r = o.r; }
  if (own(o, "n")) { if (!intIn(o.n, GAME_LIMITS.moveNo)) return null; m.n = o.n; }
  if (own(o, "h")) { if (typeof o.h !== "string" || !GAME_HASH_RE.test(o.h)) return null; m.h = o.h; }
  if (own(o, "first")) { if (typeof o.first !== "string" || !GAME_SIDES.includes(o.first)) return null; m.first = o.first; }
  if (own(o, "mv")) { if (typeof o.mv !== "string" || o.mv.length > GAME_LIMITS.mv || !GAME_MV_RE.test(o.mv)) return null; m.mv = o.mv; }
  if (own(o, "st")) { if (typeof o.st !== "string" || o.st.length > GAME_LIMITS.st || !GAME_ST_RE.test(o.st)) return null; m.st = o.st; }
  if (own(o, "resigned")) { if (typeof o.resigned !== "string" || !GAME_SIDES.includes(o.resigned)) return null; m.resigned = o.resigned; }
  if (own(o, "act")) { if (typeof o.act !== "string" || !GAME_ACTS.includes(o.act)) return null; m.act = o.act; }
  return m;
}

// startGameSync({ game }) -> a host session for one of GAME_IDS.
export function startGameSync({ game } = {}, opts = {}) {
  if (!GAME_IDS.includes(game)) throw new Error(`startGameSync: game must be one of ${GAME_IDS.join(", ")}`);
  return new SyncSession({ sid: randomId(16), app: GAME_APP, role: "host", item: game }, opts);
}
// joinGameSync(sid, { game }) -> a guest session, or null (bad id or game).
export function joinGameSync(sid, { game } = {}, opts = {}) {
  if (typeof sid !== "string" || !SYNC_ID_RE.test(sid) || !GAME_IDS.includes(game)) return null;
  return new SyncSession({ sid, app: GAME_APP, role: "guest", item: game }, opts);
}
// resumeGameSync({ sid, role, game, from, peerFrom }) -> the session again after
// a reload, with the same sender id (so the opponent still accepts it), or null.
// A guest's resumed tab says join again, so the host answers with the position.
export function resumeGameSync({ sid, role, game, from, peerFrom = "" } = {}, opts = {}) {
  if (typeof sid !== "string" || !SYNC_ID_RE.test(sid) || !GAME_IDS.includes(game) || !GAME_SIDES.includes(role)) return null;
  if (typeof from !== "string" || !FROM_RE.test(from)) return null;
  return new SyncSession({ sid, app: GAME_APP, role: role === "host" ? "host" : "guest", item: game, from, peerFrom }, opts);
}
