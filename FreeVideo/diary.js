// Film diary (Letterboxd / Trakt style): what you watched on which day, star
// ratings, private reviews, rewatches, likes and tags, plus yearly stats and a
// Letterboxd-compatible CSV export. Pure (store-backed), unit-tested in node.
// Entry: { id, key, source, vid, ep, title, poster, year, date "YYYY-MM-DD",
//          rating 0-10 (half stars: 7 = ★★★½, 0 = not rated), review, liked,
//          rewatch, tags [], auto (logged automatically), at }

export const DIARY_MAX = 5000;
const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(new Date(s + "T12:00:00").getTime());
const cleanTags = (t) => [...new Set((Array.isArray(t) ? t : String(t || "").split(",")).map((x) => String(x).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);

// ★★★½ for 7, "" for 0.
export function stars(rating) {
  const r = Math.max(0, Math.min(10, Math.round(num(rating))));
  return "★".repeat(Math.floor(r / 2)) + (r % 2 ? "½" : "");
}
export const ratingLabel = (r) => (r > 0 ? `${stars(r)} (${(r / 2).toFixed(r % 2 ? 1 : 0)}/5)` : "Not rated");
export function watchedTimes(n) { return n <= 0 ? "Not watched yet" : n === 1 ? "Watched once" : n === 2 ? "Watched twice" : `Watched ${n} times`; }

function cleanEntry(e, now) {
  const year = String(e.year || "").match(/\d{4}/);
  return {
    id: typeof e.id === "string" && e.id ? e.id : "d" + now.toString(36) + Math.random().toString(36).slice(2, 7),
    key: String(e.key || (e.source && (e.vid || e.id) ? `${e.source}:${e.vid || e.id}` : "")),
    source: String(e.source || ""), vid: String(e.vid || ""), ep: String(e.ep || ""),
    title: String(e.title || "Untitled").slice(0, 200), poster: typeof e.poster === "string" && !e.poster.startsWith("blob:") ? e.poster.slice(0, 500) : "",
    year: year ? year[0] : "",
    date: validDate(e.date) ? e.date : dateKey(now),
    rating: Math.max(0, Math.min(10, Math.round(num(e.rating)))),
    review: String(e.review || "").slice(0, 10000),
    liked: !!e.liked, rewatch: !!e.rewatch, tags: cleanTags(e.tags), auto: !!e.auto,
    at: num(e.at, now),
  };
}

export function makeDiary(store, now = () => Date.now()) {
  const KEY = "diary";
  const raw = () => { const l = store.get(KEY, []); return Array.isArray(l) ? l : []; };
  const save = (l) => store.set(KEY, l.slice(0, DIARY_MAX));
  const sorted = (l) => l.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at));
  const d = {
    list: () => sorted(raw()),
    get: (id) => raw().find((e) => e.id === id) || null,
    forKey: (key) => sorted(raw().filter((e) => e.key === key)),
    count: (key) => raw().filter((e) => e.key === key).length,
    last: (key) => d.forKey(key)[0] || null,
    // Logs a viewing. A second viewing of the same thing is marked as a rewatch.
    add(entry) {
      const t = now();
      const e = cleanEntry({ ...entry, id: undefined, at: t }, t);
      if (entry.rewatch == null && e.key) e.rewatch = raw().some((x) => x.key === e.key && x.date <= e.date);
      save([e, ...raw()]);
      return e;
    },
    update(id, patch) {
      const l = raw();
      const i = l.findIndex((e) => e.id === id);
      if (i < 0) return null;
      const p = { ...patch };
      if ("date" in p && !validDate(p.date)) delete p.date;
      l[i] = cleanEntry({ ...l[i], ...p, id, auto: p.auto ?? false }, l[i].at);
      save(l);
      return l[i];
    },
    remove(id) { save(raw().filter((e) => e.id !== id)); },
    clear() { store.set(KEY, []); },
    // Finishing a video logs it once per day (no rating; you can add one later).
    autoLog(info) {
      const day = dateKey(now());
      if (!info || !info.key || raw().some((e) => e.key === info.key && e.date === day)) return null;
      return d.add({ ...info, date: day, auto: true });
    },
    // Merge an imported list (backup / another device): skips exact duplicates.
    merge(list = []) {
      const l = raw();
      const seen = new Set(l.map((e) => e.key + "|" + e.date + "|" + e.title));
      let added = 0;
      for (const x of list) {
        const e = cleanEntry(x, now());
        const k = e.key + "|" + e.date + "|" + e.title;
        if (seen.has(k)) continue;
        seen.add(k); l.push(e); added++;
      }
      save(sorted(l));
      return added;
    },
  };
  return d;
}

/* -------------------------------------------------------------- stats */

export const yearsOf = (entries = []) => [...new Set(entries.map((e) => +String(e.date).slice(0, 4)).filter(Boolean))].sort((a, b) => b - a);

// Stats for one year (or all time with year = 0).
export function diaryStats(entries = [], year = 0) {
  const l = year ? entries.filter((e) => String(e.date).startsWith(year + "-")) : entries.slice();
  const byMonth = new Array(12).fill(0), byWeekday = new Array(7).fill(0), hist = new Array(10).fill(0);
  const bySource = {}, byDecade = {}, perKey = new Map(), tags = {};
  let rated = 0, sum = 0, rewatches = 0, liked = 0, reviews = 0;
  for (const e of l) {
    const d = new Date(e.date + "T12:00:00");
    byMonth[d.getMonth()]++;
    byWeekday[(d.getDay() + 6) % 7]++; // Monday first
    if (e.rating > 0) { rated++; sum += e.rating; hist[e.rating - 1]++; }
    if (e.rewatch) rewatches++;
    if (e.liked) liked++;
    if (e.review && e.review.trim()) reviews++;
    if (e.source) bySource[e.source] = (bySource[e.source] || 0) + 1;
    if (e.year) { const dec = Math.floor(+e.year / 10) * 10; byDecade[dec] = (byDecade[dec] || 0) + 1; }
    for (const t of e.tags || []) tags[t] = (tags[t] || 0) + 1;
    const k = e.key || e.title;
    const p = perKey.get(k) || { key: k, title: e.title, poster: e.poster, source: e.source, vid: e.vid, ep: e.ep, n: 0, best: 0 };
    p.n++; p.best = Math.max(p.best, e.rating || 0);
    perKey.set(k, p);
  }
  // Longest run of consecutive days with something logged.
  const days = [...new Set(l.map((e) => e.date))].sort();
  let streak = 0, run = 0, prev = null;
  for (const s of days) {
    const t = new Date(s + "T12:00:00").getTime();
    run = prev != null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
    prev = t;
  }
  const items = [...perKey.values()];
  return {
    year, count: l.length, titles: items.length, rewatches, liked, reviews, rated,
    avg: rated ? Math.round((sum / rated) * 10) / 10 : 0,
    hist, byMonth, byWeekday, bySource, byDecade, longestStreak: streak, days: days.length,
    topRated: items.filter((x) => x.best > 0).sort((a, b) => b.best - a.best || b.n - a.n).slice(0, 10),
    mostWatched: items.filter((x) => x.n > 1).sort((a, b) => b.n - a.n || b.best - a.best).slice(0, 10),
    topTags: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 10),
    busiestMonth: byMonth.some((x) => x > 0) ? byMonth.indexOf(Math.max(...byMonth)) : -1,
  };
}

// Groups entries by month for the diary list: [{ month: "2026-12", entries }].
export function byMonth(entries = []) {
  const out = [];
  for (const e of entries) {
    const m = String(e.date).slice(0, 7);
    if (!out.length || out[out.length - 1].month !== m) out.push({ month: m, entries: [] });
    out[out.length - 1].entries.push(e);
  }
  return out;
}

/* ---------------------------------------------------------- CSV export */

const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
// Letterboxd's import columns (https://letterboxd.com/about/importing-data/).
export function toCSV(entries = []) {
  const rows = [["Title", "Year", "Rating", "WatchedDate", "Rewatch", "Tags", "Review"]];
  for (const e of entries) rows.push([e.title, e.year || "", e.rating ? (e.rating / 2).toString() : "", e.date, e.rewatch ? "true" : "false", (e.tags || []).join(", "), e.review || ""]);
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

// Minimal CSV reader (quoted cells, "" escapes, newlines in quotes).
export function parseCSV(text = "") {
  const rows = [];
  let row = [], cell = "", q = false;
  const s = String(text).replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x !== ""));
}

// Letterboxd diary.csv / our own export -> entries (keyless: they match by title).
export function fromCSV(text = "") {
  const rows = parseCSV(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((x) => x.trim().toLowerCase());
  const col = (...names) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const cT = col("title", "name"), cY = col("year"), cR = col("rating"), cD = col("watcheddate", "watched date", "date"), cRw = col("rewatch"), cTg = col("tags"), cRv = col("review");
  if (cT < 0) return [];
  return rows.slice(1).map((r) => ({
    title: r[cT], year: cY >= 0 ? r[cY] : "", rating: cR >= 0 && r[cR] ? Math.round(parseFloat(r[cR]) * 2) : 0,
    date: cD >= 0 ? r[cD] : "", rewatch: cRw >= 0 ? /^(true|yes|1)$/i.test(r[cRw]) : false,
    tags: cTg >= 0 ? r[cTg] : "", review: cRv >= 0 ? r[cRv] : "", source: "import", key: "import:" + String(r[cT]).toLowerCase() + (cY >= 0 ? "|" + r[cY] : ""),
  })).filter((e) => e.title);
}
