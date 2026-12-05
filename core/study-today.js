// The hub's "Today's study" card, as pure data (no DOM, no storage, no imports).
// The hub reads a few things read-only (FreeBooks flashcards due via core/decks.js dueCount(), a FreeArithmetic profile,
// FreeMusic's Study Mix position) and hands them here; this decides what the card says and where each line links.
// Tests: tools/test-study-today.test.mjs
//
//   studyCardModel({ books, math, mix }) -> { total, rows: [{ id, app, title, sub, route }] } | null
//     books  { total, decks: [{ bookId, title, due }] }          (dueCount())
//     math   { due, streak, warmDone, name } from mathStudy()    (FreeArithmetic)
//     mix    { bookId, title, ch (0-based), at } from mixCandidates() + a title lookup
//   `route` is a hash route inside `app` (hub: byId[app].path + route). null = nothing due: the card stays hidden.
//   A Study Mix "continue" line only rides along when something is due; it never makes the card appear on its own.

const enc = encodeURIComponent;
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Local "YYYY-MM-DD", the day key FreeArithmetic uses. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const shiftDay = (key, n) => { const [y, m, d] = key.split("-").map(Number); return dayKey(new Date(y, m - 1, d + n)); };

/**
 * A stored FreeArithmetic profile -> what the card needs. Same rules as FreeArithmetic/engine/spaced.js
 * (dueCount: an entry is due when its due day is today or earlier; warmStreak: alive when the last warm-up was today or yesterday).
 * Reads only; `profile` is never modified.
 */
export function mathStudy(profile, day = dayKey()) {
  if (!profile || typeof profile !== "object") return { due: 0, streak: 0, warmDone: false, name: "" };
  let due = 0;
  const missed = profile.missed && typeof profile.missed === "object" ? profile.missed : {};
  let seen = 0;
  for (const k of Object.keys(missed)) {
    if (++seen > 500) break;
    const e = missed[k];
    if (e && typeof e === "object" && typeof e.due === "string" && DAY.test(e.due) && e.due <= day) due++;
  }
  const w = profile.warm && typeof profile.warm === "object" ? profile.warm : null;
  const last = w && typeof w.last === "string" && DAY.test(w.last) ? w.last : null;
  const alive = last && (last === day || last === shiftDay(day, -1));
  return { due, streak: alive ? Math.max(0, Math.floor(num(w.streak))) : 0, warmDone: last === day, name: typeof profile.name === "string" ? profile.name.slice(0, 40) : "" };
}

/** FreeMusic's saved Study Mix positions ({ pos: { [bookId]: { ch, seg, at } } }) -> [{ bookId, ch, at }], newest first (at most `max`). */
export function mixCandidates(saved, max = 5) {
  const pos = saved && typeof saved === "object" && saved.pos && typeof saved.pos === "object" ? saved.pos : null;
  if (!pos) return [];
  const out = [];
  for (const id of Object.keys(pos).slice(0, 200)) {
    const p = pos[id];
    if (!id || id.length > 200 || !p || typeof p !== "object" || !Number.isFinite(p.ch) || p.ch < 0 || p.ch > 9998 || !Number.isFinite(p.at)) continue;
    out.push({ bookId: id, ch: p.ch | 0, at: p.at });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, max);
}

/** The card, or null when nothing is due. */
export function studyCardModel({ books, math, mix } = {}) {
  const rows = [];
  const bd = books && Array.isArray(books.decks) ? books.decks.filter((d) => d && num(d.due) > 0) : [];
  const booksTotal = bd.reduce((n, d) => n + num(d.due), 0);
  if (booksTotal > 0) {
    rows.push({
      id: "books", app: "books", title: plural(booksTotal, "flashcard") + " due",
      sub: bd.length === 1 ? String(bd[0].title || "") : "across " + plural(bd.length, "deck"),
      route: bd.length === 1 && bd[0].bookId ? "#/study/" + enc(String(bd[0].bookId)) : "#/study",
    });
  }
  const m = math || {};
  const due = Math.max(0, Math.floor(num(m.due))), streak = Math.max(0, Math.floor(num(m.streak)));
  if (due > 0) {
    rows.push({ id: "math", app: "math", title: plural(due, "maths review") + " due", sub: streak ? "Warm-up streak: " + plural(streak, "day") : "", route: "#/spaced" });
  } else if (streak > 0 && !m.warmDone) {
    rows.push({ id: "warmup", app: "math", title: "Keep your warm-up streak", sub: plural(streak, "day") + " so far, today's warm-up isn't done", route: "#/warmup" });
  }
  if (!rows.length) return null;
  if (mix && typeof mix.bookId === "string" && mix.bookId) {
    rows.push({ id: "mix", app: "music", title: "Continue Study Mix", sub: [mix.title ? String(mix.title) : "", "chapter " + (Math.max(0, mix.ch | 0) + 1)].filter(Boolean).join(" · "),
      route: "#/studymix?book=" + enc(mix.bookId) + "&ch=" + (Math.max(0, mix.ch | 0) + 1) });
  }
  return { total: booksTotal + due, rows };
}
