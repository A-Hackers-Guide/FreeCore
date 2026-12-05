// FreeCore: read-only access to the flashcard decks FreeBooks keeps on this device
// (IndexedDB "freebooks" -> store "decks", one record per book id; DB version 2).
//
//   import { listDecks, getCards } from "../core/decks.js";
//   const decks = await listDecks();        // [{ bookId, title, author, count }], [] when there is nothing
//   const cards = await getCards(bookId);   // [{ id, type, front, back, extra }], [] when missing
//   const due = await dueCount();           // { total, decks: [{ bookId, title, due }] }: cards due now, counted read-only
//
// Strictly read-only and never creates anything: the database is opened WITHOUT a version
// number, so it is never upgraded; if it (or the store) doesn't exist, the open is aborted
// and the answer is an empty list. Nothing here writes, so spaced-repetition schedules
// (ease, interval, due) stay exactly as FreeBooks left them: cards come back without them. dueCount()
// reads `due` only to COUNT due cards; the dates are never returned.
// Pure module: no imports. `idb` can be a fake IndexedDB factory (tests).

export const DECK_DB = "freebooks";
export const DECK_STORE = "decks";
const MAX_CARDS = 2000;
const clip = (v, n) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n) : "");

/** One stored card -> { id, type, front, back, extra } or null when it has no question / answer. */
export function normCard(c) {
  if (!c || typeof c !== "object") return null;
  const front = clip(c.front, 1200), back = clip(c.back, 2000);
  if (!front || !back) return null;
  const type = ["def", "cloze", "num", "hl", "custom"].includes(c.type) ? c.type : "custom";
  return { id: clip(typeof c.id === "number" ? String(c.id) : c.id, 80), type, front, back, extra: clip(c.extra, 1200) };
}
/** A stored deck record -> the playable cards (deduplicated by id, capped). Scheduling fields are dropped. */
export function normCards(deck) {
  const seen = new Set(), out = [];
  for (const raw of Array.isArray(deck && deck.cards) ? deck.cards.slice(0, MAX_CARDS) : []) {
    const c = normCard(raw);
    if (!c) continue;
    if (!c.id) c.id = "c" + out.length;
    if (seen.has(c.id)) continue;
    seen.add(c.id); out.push(c);
  }
  return out;
}
/** A stored deck record -> { bookId, title, author, count } or null when it has no playable cards. */
export function deckInfo(deck, bookId) {
  if (!deck || typeof deck !== "object") return null;
  const count = normCards(deck).length;
  if (!count) return null;
  return { bookId: clip(String(bookId == null ? deck.bookId : bookId), 300), title: clip(deck.title, 300) || "Untitled deck", author: clip(deck.author, 300), count };
}

// Opens the existing database for reading; resolves null when it, or the store, isn't there.
function openExisting(idb) {
  return new Promise((resolve) => {
    let req, created = false;
    try { if (!idb) return resolve(null); req = idb.open(DECK_DB); } catch { return resolve(null); }
    req.onupgradeneeded = () => { created = true; try { req.transaction.abort(); } catch {} }; // it didn't exist: leave nothing behind
    req.onerror = req.onblocked = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      try { db.onversionchange = () => db.close(); } catch {}
      if (created || !db.objectStoreNames.contains(DECK_STORE)) { try { db.close(); } catch {} return resolve(null); }
      resolve(db);
    };
  });
}
function readStore(idb, fn) {
  return openExisting(idb).then((db) => new Promise((resolve) => {
    if (!db) return resolve(undefined);
    const done = (v) => { try { db.close(); } catch {} resolve(v); };
    try {
      const os = db.transaction(DECK_STORE, "readonly").objectStore(DECK_STORE);
      fn(os, done);
    } catch { done(undefined); }
  }));
}

/** Every deck that has cards: [{ bookId, title, author, count }], sorted by title. [] when FreeBooks has no decks. */
export function listDecks({ idb = globalThis.indexedDB } = {}) {
  return readStore(idb, (os, done) => {
    const ks = os.getAllKeys(), vs = os.getAll();
    vs.onsuccess = () => done((ks.result || []).map((k, i) => deckInfo(vs.result[i], k)).filter(Boolean).sort((a, b) => a.title.localeCompare(b.title)));
    vs.onerror = () => done(undefined);
  }).then((v) => v || []);
}
/** The playable cards of one deck (question, answer, type, id). [] when the deck doesn't exist. */
export function getCards(bookId, { idb = globalThis.indexedDB } = {}) {
  if (bookId == null || bookId === "") return Promise.resolve([]);
  return readStore(idb, (os, done) => {
    const r = os.get(bookId);
    r.onsuccess = () => done(normCards(r.result));
    r.onerror = () => done(undefined);
  }).then((v) => v || []);
}

/** Playable cards of a stored deck that are due at `now`. Same rule as FreeBooks (a card with no due date is due). Counts only. */
export function dueIn(deck, now = Date.now()) {
  const seen = new Set();
  let n = 0, k = 0;
  for (const raw of Array.isArray(deck && deck.cards) ? deck.cards.slice(0, MAX_CARDS) : []) {
    const c = normCard(raw);
    if (!c) continue;
    const id = c.id || "c" + k;
    k++;
    if (seen.has(id)) continue;
    seen.add(id);
    if ((Number.isFinite(raw.due) ? raw.due : 0) <= now) n++;
  }
  return n;
}
/** Cards due now, without exposing or touching the schedule: { total, decks: [{ bookId, title, due }] } (decks with something due, most due first). */
export function dueCount({ idb = globalThis.indexedDB, now = Date.now() } = {}) {
  return readStore(idb, (os, done) => {
    const ks = os.getAllKeys(), vs = os.getAll();
    vs.onsuccess = () => done((ks.result || []).map((k, i) => {
      const info = deckInfo(vs.result[i], k);
      return info && { bookId: info.bookId, title: info.title, due: dueIn(vs.result[i], now) };
    }).filter((d) => d && d.due > 0).sort((a, b) => b.due - a.due || a.title.localeCompare(b.title)));
    vs.onerror = () => done(undefined);
  }).then((decks) => ({ total: (decks || []).reduce((n, d) => n + d.due, 0), decks: decks || [] }));
}
