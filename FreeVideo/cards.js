// FreeMessenger cards for FreeVideo (core/messenger.js, README "Messenger
// integration"). Pure: no DOM at import time, so tests/share-cards.test.mjs runs
// it in node. The buttons are built by sendButton() (DOM, on demand).
//
//   videoCard(info)            { kind: "video", route: "#/item/<source>/<id>" }
//   watchCard(info, t, at)     { kind: "watch", route: "#/watch/<source>/<id>?t=<pos>&at=<ms>", data: { at } }
//                              a "start together" link (party.js applySyncedStart)
//   syncedAt(v, now)           the receiving side: ?at= -> a start time in a sane window, or 0
//   liveWatchCard(info, sid, t){ kind: "watch", route: "#/watch/<source>/<id>?t=<pos>&sync=<sid>", data: { sync, live } }
//                              live watch together over a chat (livesync.js)
//
// Only public catalogue items can be cards: files on this device, the media
// server and pasted stream links can't be opened by a friend (null). A profile
// limited to some sources (allow.js) can't send the others either.
import { makeCard, cleanText, isPicking, returnCard } from "../core/messenger.js";
import { sourceAllowed } from "./allow.js";

export const CARD_SOURCES = Object.freeze(["archive", "nasa", "commons", "peertube", "loc"]);
const LABEL = { archive: "Internet Archive", nasa: "NASA", commons: "Wikimedia Commons", peertube: "PeerTube", loc: "Library of Congress" };
const ID_MAX = 300, EP_MAX = 300;
const CTRL = /[\u0000-\u001f\u007f-\u009f]/;
const okId = (v, max) => typeof v === "string" && v.length > 0 && v.length <= max && !CTRL.test(v);

// Can this item be sent at all (and by this profile)? -> "" or the reason.
export function cardBlocked(info, profile) {
  if (!info || typeof info !== "object") return "Nothing to send.";
  if (!CARD_SOURCES.includes(info.source)) return "This video is on your device, your media server or a pasted link, so a friend can't open it. Use Watch together with a code instead.";
  if (!sourceAllowed(profile, info.source)) return "This profile can't share videos from " + (LABEL[info.source] || "this source") + ".";
  if (!okId(info.id, ID_MAX)) return "This video can't be sent.";
  return "";
}

const tryCard = (o) => { try { return makeCard(o); } catch { return null; } };
const enc = encodeURIComponent;
// Cleaned and pre-trimmed: core refuses raw cards over 4 KB before trimming them itself.
const str = (v) => cleanText(v, 300);

// kind "video": opens the item page on the friend's side. With a start
// position (the Share dialog's "Start at" switch) it opens the player there.
export function videoCard(info, profile, t = 0) {
  if (cardBlocked(info, profile)) return null;
  const sub = str(info.sub) || LABEL[info.source];
  const pos = Math.max(0, Math.min(1e7, Math.floor(Number(t) || 0)));
  const ep = okId(info.ep, EP_MAX) ? "ep=" + enc(info.ep) : "";
  const route = pos > 0 ? `#/watch/${info.source}/${enc(info.id)}?${ep ? ep + "&" : ""}t=${pos}` : `#/item/${info.source}/${enc(info.id)}`;
  return tryCard({ app: "video", kind: "video", title: str(info.title) || "A video", subtitle: pos > 0 ? `${sub} · from ${fmtPos(pos)}` : sub, route, data: { source: info.source } });
}

// kind "watch": a synced-start link. t = position (s), at = wall-clock start (epoch ms).
export function watchCard(info, t, at, profile) {
  if (cardBlocked(info, profile)) return null;
  const pos = Math.max(0, Math.min(1e7, Math.floor(Number(t) || 0)));
  const when = Math.floor(Number(at));
  if (!Number.isFinite(when) || when <= 0) return null;
  const ep = okId(info.ep, EP_MAX) ? "ep=" + enc(info.ep) + "&" : "";
  const start = new Date(when);
  const hhmm = String(start.getHours()).padStart(2, "0") + ":" + String(start.getMinutes()).padStart(2, "0");
  return tryCard({ app: "video", kind: "watch", title: `Watch “${str(info.title) || "a video"}” together`, subtitle: `Starts at ${hhmm}` + (pos ? ` · from ${fmtPos(pos)}` : ""),
    route: `#/watch/${info.source}/${enc(info.id)}?${ep}t=${pos}&at=${when}`, data: { at: when, t: pos } });
}
// Live "watch together in a chat" (livesync.js): a "watch" card whose route
// carries the session id (?sync=), so FreeVideo on the other side offers Join.
// data.sync tells FreeMessenger which session the card starts (INTEGRATION.md).
export function liveWatchCard(info, sid, t, profile) {
  if (cardBlocked(info, profile) || typeof sid !== "string" || !SYNC_ID.test(sid)) return null;
  const pos = Math.max(0, Math.min(1e7, Math.floor(Number(t) || 0)));
  const ep = okId(info.ep, EP_MAX) ? "ep=" + enc(info.ep) + "&" : "";
  return tryCard({ app: "video", kind: "watch", title: `Watch “${str(info.title) || "a video"}” together`, subtitle: "Live: tap Join to watch in sync",
    route: `#/watch/${info.source}/${enc(info.id)}?${ep}t=${pos}&sync=${sid}`, data: { sync: sid, live: true } });
}
const SYNC_ID = /^[A-Za-z0-9_-]{16,32}$/;
// The item id a live session is about ("archive/<id>[~<ep>]"), the same on both
// sides; long ids are folded into a hash (the sync schema allows 200 characters).
export function liveItem(info) {
  if (!info || !CARD_SOURCES.includes(info.source) || !okId(info.id, ID_MAX)) return "";
  const s = info.source + "/" + enc(info.id) + (okId(info.ep, EP_MAX) ? "~" + enc(info.ep) : "");
  if (s.length <= 200) return s;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return info.source + "/h" + h.toString(36) + "-" + s.length;
}
const fmtPos = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };

// Receiving side. ?at= must be a plain epoch-ms number (13 digits), no more than
// SYNC_AHEAD_MS in the future (the sender offers at most 5 minutes; the rest is
// clock skew) and no more than SYNC_LATE_MS in the past (a late joiner catches
// up). Anything else -> 0 (play normally from ?t=).
export const SYNC_AHEAD_MS = 60 * 60e3, SYNC_LATE_MS = 6 * 3600e3;
export function syncedAt(v, now = Date.now()) {
  if (typeof v !== "string" && typeof v !== "number") return 0;
  const s = String(v);
  if (!/^\d{12,14}$/.test(s)) return 0;
  const at = Number(s);
  if (!Number.isSafeInteger(at) || at - now > SYNC_AHEAD_MS || now - at > SYNC_LATE_MS) return 0;
  return at;
}

/* ------------------------------------------------------------------ UI */

// The label of a share button: "Send to chat" while FreeMessenger is choosing.
export const sendLabel = () => (isPicking() ? "Send to chat" : "Send in FreeMessenger");

// Sends (or, in pick mode, hands back) a card. -> true when something happened.
export async function sendCard(card) {
  if (!card) return false;
  if (isPicking()) return returnCard(card);
  const { sendToMessenger } = await import("../core/core.js");
  return !!(await sendToMessenger({ card }));
}

// The card for the screen on show (item or watch page), for the palette
// command. Tied to the address it was offered on, so it goes stale by itself.
let current = null;
export function offerCard(make) { current = typeof make === "function" && typeof location !== "undefined" ? { hash: location.hash, make } : null; }
const currentCard = () => (current && typeof location !== "undefined" && location.hash === current.hash ? current.make() : null);
export function cardCommand() {
  return {
    id: "video.card", icon: "chat", keywords: ["message", "chat", "friend", "send", "share", "pick"],
    label: () => (isPicking() ? "Send this video to chat" : "Send this video in FreeMessenger"),
    when: () => !!currentCard(),
    run: () => sendCard(currentCard()),
  };
}
