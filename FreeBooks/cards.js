// FreeMessenger cards for FreeBooks (core/messenger.js, README "Messenger
// integration"). Pure: no DOM at import time (tests/share-cards.test.mjs).
//
//   bookCard(rec)          { kind: "book",  route: "#/book/<key>" }
//   quoteCard(text, rec)   { kind: "quote", title: <excerpt ≤ 200>, subtitle: <book title>, route: "#/book/<key>" }
//   publicKey(rec | key)   the public catalogue key ("g1342", "se:<slug>", "ia:<id>") or ""
//
// Only books with a public catalogue key become cards: a friend's FreeBooks can
// open those. A book imported from a file ("local:…") has none unless its
// record says which catalogue it came from; its quotes go as plain text.
import { makeCard, cleanText, isPicking, returnCard } from "../core/messenger.js";
import { routes, openIn, actionsFor } from "../core/intents.js";

// The same shapes sources.js itemByKey() opens and safe.js normSource() keeps.
const KEY_RE = /^(?:g[1-9]\d{0,8}|se:[a-z0-9][\w./-]{0,199}|ia:[\w.-]{1,120})$/i;
const okKey = (k) => typeof k === "string" && KEY_RE.test(k) && !k.includes("..");
export function publicKey(x) {
  if (typeof x === "string") return okKey(x) ? x : "";
  if (!x || typeof x !== "object") return "";
  if (okKey(x.id)) return x.id;
  const s = x.source && typeof x.source === "object" ? x.source : null;
  if (!s) return "";
  // An imported copy of a catalogue book (its record keeps the catalogue id).
  if (Number.isInteger(s.gid) && s.gid > 0 && okKey("g" + s.gid)) return "g" + s.gid;
  if (typeof s.slug === "string" && okKey("se:" + s.slug)) return "se:" + s.slug;
  if (typeof s.ia === "string" && okKey("ia:" + s.ia)) return "ia:" + s.ia;
  return "";
}

const tryCard = (o) => { try { return makeCard(o); } catch { return null; } };
// Cleaned and pre-trimmed: core refuses raw cards over 4 KB before trimming them itself.
const str = (v) => cleanText(v, 300);
const bookRoute = (key) => "#/book/" + encodeURIComponent(key);
const byline = (rec) => { const a = str(rec.author) || (Array.isArray(rec.authors) && rec.authors[0] ? str(rec.authors[0].name) : ""); return a; };

export function bookCard(rec) {
  const key = publicKey(rec);
  if (!key) return null;
  return tryCard({ app: "books", kind: "book", title: str(rec.title) || "A free book", subtitle: byline(rec) || undefined, route: bookRoute(key), data: { key } });
}

// The quote's first characters, by code point, cut on a word boundary when one
// is close. Core caps a card title at 120 characters, so the title holds the
// first 118 (plus quote marks) and data.quote the first 200.
export const QUOTE_MAX = 200, QUOTE_TITLE_MAX = 118;
export function excerpt(text, max = QUOTE_MAX) {
  const s = str(text).replace(/\s+/g, " ").trim();
  const cps = Array.from(s);
  if (cps.length <= max) return s;
  let cut = cps.slice(0, max - 1).join("");
  const sp = cut.lastIndexOf(" ");
  if (sp > max * 0.6) cut = cut.slice(0, sp);
  return cut.replace(/[\s,;:.–—-]+$/, "") + "…";
}
export function quoteCard(text, rec) {
  const key = publicKey(rec);
  const q = excerpt(text, QUOTE_TITLE_MAX);
  if (!key || !q) return null;
  return tryCard({ app: "books", kind: "quote", title: "“" + q + "”", subtitle: [str(rec.title), byline(rec)].filter(Boolean).join(" · ") || undefined, route: bookRoute(key), data: { key, quote: excerpt(text, QUOTE_MAX) } });
}

/* ------------------------------------------------------------------ UI */

export const picking = () => isPicking();
export const sendLabel = () => (isPicking() ? "Send to chat" : "Send in FreeMessenger");

// Sends the card (in pick mode: hands it back to FreeMessenger). Without a
// card, `text` goes as plain text; in pick mode there's nothing to hand back.
// -> true when something was sent.
export async function sendCard(card, text = "") {
  const core = await import("../core/core.js");
  if (isPicking()) {
    if (card) return returnCard(card);
    core.toast("This book is only on this device, so it can't be sent to a chat. Copy the quote instead.");
    return false;
  }
  if (card) return !!(await core.sendToMessenger({ card }));
  if (text) return !!core.sendToMessenger({ text });
  return false;
}

// Palette command for the screen on show (book page or reader).
let current = null;
export function offerCard(make) { current = typeof make === "function" && typeof location !== "undefined" ? { hash: location.hash.split("?")[0], make } : null; }
const currentCard = () => (current && typeof location !== "undefined" && location.hash.split("?")[0] === current.hash ? current.make() : null);
export function cardCommand() {
  return {
    id: "books:card", icon: "chat", keywords: ["books", "message", "chat", "friend", "send", "share", "pick"],
    label: () => (isPicking() ? "Send this book to chat" : "Send this book in FreeMessenger"),
    when: () => !!currentCard(),
    run: () => sendCard(currentCard()),
  };
}

/* ------------------------------------------- cross-app (core/intents.js) */

// "Save to FreeNotes": the highlighted text (not the private note on it) and
// the book's title and author, as a FreeNotes import route. FreeNotes shows it
// and saves nothing until the user taps "Save note".
export function saveQuoteRoute(text, rec) {
  const t = typeof text === "string" ? text : "";
  if (!t.trim()) return null;
  const r = rec && typeof rec === "object" ? rec : {};
  return routes.notesImport({ kind: "quote", text: t, source: [str(r.title), byline(r)].filter(Boolean).join(" · "), from: "books" });
}
export function saveQuoteToNotes(text, rec) { const r = saveQuoteRoute(text, rec); return r ? openIn("notes", r) : null; }
// An author on a book page → "Audiobooks" (FreeMusic's LibriVox search) and
// "Films & readings" (FreeVideo search). Only the author's name travels.
export function authorActions(name) {
  const n = cleanText(typeof name === "string" ? name : "", 120);
  if (!n) return [];
  return actionsFor({ v: 1, app: "books", kind: "author", title: n, route: "#/search", data: { author: n } })
    .filter((a) => a.id === "music:audiobooks" || a.id === "video:search");
}
// Palette commands for the author on the book page on show (views.js offerAuthor).
let shownAuthor = null;
export function offerAuthor(name) { shownAuthor = typeof location !== "undefined" && name ? { hash: location.hash.split("?")[0], name } : null; }
const authorNow = () => (shownAuthor && typeof location !== "undefined" && location.hash.split("?")[0] === shownAuthor.hash ? shownAuthor.name : "");
export function authorCommands() {
  return [["music:audiobooks", "Audiobooks by this author (FreeMusic)", "music"], ["video:search", "Films & readings of this author (FreeVideo)", "movie"]].map(([id, label, icon]) => ({
    id: "books:x-" + id.replace(":", "-"), label, icon, keywords: ["author", "listen", "watch", "librivox", "film"],
    when: () => !!authorNow() && authorActions(authorNow()).some((a) => a.id === id),
    run: () => { const a = authorActions(authorNow()).find((x) => x.id === id); if (a) a.run(); },
  }));
}
