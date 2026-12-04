import { makeDiary } from "./diary.js";
import { makeQueue } from "./queue.js";
import { makeSpeeds } from "./study.js";
import { addHourly } from "./insights.js";

// Local state: resume positions, watch history, watch later, preferences.
// Takes any store with get(key, def) / set(key, value) (core makeStore in the
// app, a Map-backed fake in tests), so the logic is unit-testable in node.

export const PREF_DEFAULTS = {
  autoplayNext: true,
  speed: 1,
  subSize: "m",        // s | m | l | xl
  subBg: "semi",       // none | semi | solid
  subColor: "white",   // white | yellow
  quality: "auto",     // auto | high | low
  dataSaver: false,
  volume: 1,
  muted: false,
  theater: false,
  subLang: "",         // last chosen subtitle language ("" = off)
  subsAlways: false,   // turn subtitles on whenever a track exists (round 6)
  subPos: "bottom",    // bottom | raised | top
  autoSkipIntro: false,
  miniPlayer: true,    // keep playing in a small player while browsing
  seekPreview: true,   // thumbnails over the seek bar
  gestures: true,      // phone swipes for volume / brightness, pinch to zoom
  castFromStart: false,
  autoPiP: false,      // picture-in-picture when switching tabs / apps
  keymap: null,        // { actionId: combo } overrides for player keys
  miniGeom: null,      // { r, b, w } desktop mini-player position and width
  ambient: true,       // ambient glow behind the player (off on low-end devices / TVs)
  subFont: "default",  // see a11y.js SUB_FONTS
  subEdge: "default",  // see a11y.js SUB_EDGES
  smartDownloads: false, // finishing a downloaded episode downloads the next one
  smartDelete: false,  // ...and deletes the one you finished
  heroPreview: true,   // muted preview in the home page's featured banner
  diaryAuto: true,     // finishing a video logs it in the diary (no rating)
  loudNorm: false,     // loudness normaliser (WebAudio compressor) where sound can be processed
  // Round 7
  rememberSpeed: true, // each video (and series) keeps the speed you chose
  abCount: 0,          // A-B loop: repeats before playing on (0 = forever)
  abGap: 0,            // A-B loop: seconds of pause between repeats
  skipSilence: false,  // lectures: quiet parts play fast (where sound can be processed)
  mono: false,         // mix stereo to mono (one earbud / one ear)
  timeMode: "elapsed", // elapsed | remaining | endsAt
};

const RESUME_MAX = 300, HISTORY_MAX = 300;
// Below this we don't bother saving; within END_MARGIN of the end it's "watched".
export const MIN_RESUME = 8;
export const isFinished = (pos, dur) => dur > 0 && (pos >= dur - Math.min(60, Math.max(15, dur * 0.05)) || pos / dur >= 0.97);

export function makeState(store, now = () => Date.now()) {
  const prefs = {
    get: (k) => { const v = store.get("pref." + k, undefined); return v === undefined ? PREF_DEFAULTS[k] : v; },
    set: (k, v) => store.set("pref." + k, v),
    on: (k, f) => store.on && store.on("pref." + k, f),
  };

  const resume = {
    all: () => store.get("resume", {}),
    get(key) { const e = resume.all()[key]; return e || null; },
    // Saves a position. Returns "saved" | "finished" | "skipped".
    save(key, pos, dur, info = {}) {
      if (!key || !isFinite(pos)) return "skipped";
      const all = resume.all();
      if (isFinished(pos, dur)) {
        delete all[key];
        store.set("resume", all);
        const w = store.get("watched", {});
        w[key] = now();
        const ks = Object.keys(w);
        if (ks.length > 2000) for (const k of ks.sort((a, b) => w[a] - w[b]).slice(0, ks.length - 2000)) delete w[k];
        store.set("watched", w);
        return "finished";
      }
      if (pos < MIN_RESUME) {
        if (all[key]) { delete all[key]; store.set("resume", all); }
        return "skipped";
      }
      all[key] = { ...(all[key] || {}), ...info, key, pos: Math.round(pos * 10) / 10, dur: isFinite(dur) ? Math.round(dur) : 0, at: now() };
      const ks = Object.keys(all);
      if (ks.length > RESUME_MAX) for (const k of ks.sort((a, b) => all[a].at - all[b].at).slice(0, ks.length - RESUME_MAX)) delete all[k];
      store.set("resume", all);
      return "saved";
    },
    remove(key) { const all = resume.all(); delete all[key]; store.set("resume", all); },
    clear() { store.set("resume", {}); store.set("watched", {}); },
    list() { return Object.values(resume.all()).sort((a, b) => b.at - a.at); },
    progress(key) { const e = resume.get(key); return e && e.dur ? Math.min(1, e.pos / e.dur) : 0; },
    watched: (key) => !!store.get("watched", {})[key],
  };

  const history = {
    list: () => store.get("history", []),
    add(entry) {
      const l = history.list().filter((e) => e.key !== entry.key);
      l.unshift({ ...entry, at: now() });
      store.set("history", l.slice(0, HISTORY_MAX));
    },
    remove(key) { store.set("history", history.list().filter((e) => e.key !== key)); },
    clear() { store.set("history", []); },
  };

  // Watch later holds item references: { source, id, title, poster, year, sub, ratio }
  const later = {
    list: () => store.get("later", []),
    has: (source, id) => later.list().some((e) => e.source === source && e.id === id),
    add(item) {
      if (later.has(item.source, item.id)) return;
      store.set("later", [{ source: item.source, id: item.id, title: item.title, poster: item.poster || "", year: item.year || "", sub: item.sub || "", ratio: item.ratio || "", type: item.type || "", runtime: Math.max(0, Math.round(+item.runtime || 0)) || 0, at: now() }, ...later.list()]);
    },
    remove(source, id) { store.set("later", later.list().filter((e) => !(e.source === source && e.id === id))); },
    toggle(item) { if (later.has(item.source, item.id)) { later.remove(item.source, item.id); return false; } later.add(item); return true; },
  };

  // Thumbs up / down per item (key "source:id").
  const ratings = {
    all: () => store.get("ratings", {}),
    get: (key) => ratings.all()[key] || 0,
    set(key, v) { const all = ratings.all(); if (v) all[key] = v > 0 ? 1 : -1; else delete all[key]; store.set("ratings", all); return all[key] || 0; },
    toggle(key, v) { return ratings.set(key, ratings.get(key) === v ? 0 : v); },
  };

  // Collections / playlists of item cards. Items: { source, id, ep?, title, poster, sub }
  const itemKey = (it) => `${it.source}:${it.id}${it.ep ? "#" + it.ep : ""}`;
  const playlists = {
    list: () => store.get("playlists", []),
    get: (id) => playlists.list().find((p) => p.id === id) || null,
    save(l) { store.set("playlists", l); },
    create(name, items = []) {
      const p = { id: "pl" + now().toString(36) + Math.random().toString(36).slice(2, 6), name: String(name || "My collection").slice(0, 80), items, at: now(), updated: now() };
      playlists.save([p, ...playlists.list()]);
      return p;
    },
    update(id, fn) { const l = playlists.list(); const p = l.find((x) => x.id === id); if (!p) return null; fn(p); p.updated = now(); playlists.save(l); return p; },
    rename(id, name) { return playlists.update(id, (p) => { p.name = String(name).slice(0, 80); }); },
    remove(id) { playlists.save(playlists.list().filter((p) => p.id !== id)); },
    itemKey,
    has(id, it) { const p = playlists.get(id); return !!p && p.items.some((x) => itemKey(x) === itemKey(it)); },
    add(id, it) { return playlists.update(id, (p) => { if (!p.items.some((x) => itemKey(x) === itemKey(it))) p.items.push({ source: it.source, id: it.id, ep: it.ep || "", title: it.title || "", poster: it.poster || "", sub: it.sub || "" }); }); },
    removeAt(id, i) { return playlists.update(id, (p) => { p.items.splice(i, 1); }); },
    move(id, from, to) { return playlists.update(id, (p) => { if (to < 0 || to >= p.items.length) return; const [x] = p.items.splice(from, 1); p.items.splice(to, 0, x); }); },
  };

  // Watch-time statistics: seconds per day and per source, finished count.
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const emptyStats = () => ({ days: {}, sources: {}, finished: 0, sessions: 0 });
  const stats = {
    raw: () => store.get("stats", null) || emptyStats(),
    addWatch(source, sec) {
      if (!(sec > 0) || sec > 600) return; // ignore jumps (seeks, clock changes)
      const s = stats.raw();
      const k = dayKey(now());
      s.days[k] = Math.round(((s.days[k] || 0) + sec) * 10) / 10;
      s.sources[source] = Math.round(((s.sources[source] || 0) + sec) * 10) / 10;
      addHourly(s, sec, now()); // round 9: hour of day / day of week (watch insights)
      const ks = Object.keys(s.days).sort();
      if (ks.length > 400) for (const d of ks.slice(0, ks.length - 400)) delete s.days[d];
      store.set("stats", s);
    },
    addFinished() { const s = stats.raw(); s.finished = (s.finished || 0) + 1; store.set("stats", s); },
    addSession() { const s = stats.raw(); s.sessions = (s.sessions || 0) + 1; store.set("stats", s); },
    clear() { store.set("stats", emptyStats()); },
    summary() {
      const s = stats.raw();
      const total = Object.values(s.days).reduce((a, b) => a + b, 0);
      // streak: consecutive days up to today (or yesterday) with any watching
      let streak = 0;
      const d = new Date(now());
      if (!s.days[dayKey(d.getTime())]) d.setDate(d.getDate() - 1);
      while (s.days[dayKey(d.getTime())] > 0) { streak++; d.setDate(d.getDate() - 1); }
      const last7 = [];
      for (let i = 6; i >= 0; i--) { const x = new Date(now()); x.setDate(x.getDate() - i); const k = dayKey(x.getTime()); last7.push({ day: k, sec: s.days[k] || 0 }); }
      return { total, sources: { ...s.sources }, finished: s.finished || 0, sessions: s.sessions || 0, streak, last7, days: Object.keys(s.days).length };
    },
  };

  // Per-video and per-series marks: intro range, chapter markers, subtitle offset.
  const marks = {
    intro: (series) => (store.get("intro", {})[series] || null),
    setIntro(series, patch) {
      const all = store.get("intro", {});
      const v = patch === null ? null : { ...(all[series] || {}), ...patch };
      if (!v || (!(v.end > 0) && !(v.start > 0))) delete all[series]; else all[series] = v;
      store.set("intro", all);
      return all[series] || null;
    },
    markers: (key) => (store.get("markers", {})[key] || []),
    allMarkers: () => store.get("markers", {}), // round 9: the Bookmarks page
    addMarker(key, start, title, thumb = "") {
      const all = store.get("markers", {});
      const l = (all[key] || []).filter((m) => Math.abs(m.start - start) > 1);
      const m = { start: Math.round(start * 10) / 10, title: String(title || "").slice(0, 80) };
      // A small JPEG data URL (bookmark with thumbnail); at most 40 per video keep one.
      if (typeof thumb === "string" && thumb.startsWith("data:image/") && thumb.length < 12000 && l.filter((x) => x.thumb).length < 40) m.thumb = thumb;
      l.push(m);
      l.sort((a, b) => a.start - b.start);
      all[key] = l;
      store.set("markers", all);
      return l;
    },
    renameMarker(key, start, title) {
      const all = store.get("markers", {});
      const m = (all[key] || []).find((x) => x.start === start);
      if (!m) return all[key] || [];
      m.title = String(title || "").slice(0, 80);
      store.set("markers", all);
      return all[key];
    },
    // Replaces all markers of a video (chapter editor, auto chapters).
    setMarkers(key, list) {
      const all = store.get("markers", {});
      const l = (list || []).filter((m) => m && Number.isFinite(+m.start) && +m.start >= 0).map((m) => {
        const o = { start: Math.round(+m.start * 10) / 10, title: String(m.title || "").slice(0, 80) };
        if (typeof m.thumb === "string" && m.thumb.startsWith("data:image/") && m.thumb.length < 12000) o.thumb = m.thumb;
        return o;
      }).sort((a, b) => a.start - b.start).filter((m, i, arr) => i === 0 || m.start - arr[i - 1].start > 0.5).slice(0, 200);
      if (l.length) all[key] = l; else delete all[key];
      store.set("markers", all);
      return l;
    },
    removeMarker(key, start) {
      const all = store.get("markers", {});
      all[key] = (all[key] || []).filter((m) => m.start !== start);
      if (!all[key].length) delete all[key];
      store.set("markers", all);
      return all[key] || [];
    },
    subDelay: (key) => (store.get("subDelay", {})[key] || 0),
    setSubDelay(key, d) { const all = store.get("subDelay", {}); if (d) all[key] = d; else delete all[key]; store.set("subDelay", all); },
  };

  // Timestamped notes per video (key "source:id[#ep]"): [{ t, text, at }]
  const NOTE_MAX = 500;
  const notes = {
    all: () => store.get("notes", {}),
    list: (key) => (notes.all()[key] || []).slice().sort((a, b) => a.t - b.t),
    add(key, t, text) {
      const s = String(text || "").trim().slice(0, 4000);
      if (!key || !s) return null;
      const all = notes.all();
      let at = now();
      while ((all[key] || []).some((x) => x.at === at)) at++; // `at` identifies a note
      const n = { t: Math.max(0, Math.round((+t || 0) * 10) / 10), text: s, at };
      all[key] = [...(all[key] || []), n].slice(-NOTE_MAX);
      store.set("notes", all);
      return n;
    },
    update(key, at, text) { const all = notes.all(); const n = (all[key] || []).find((x) => x.at === at); if (!n) return; n.text = String(text).trim().slice(0, 4000); store.set("notes", all); },
    remove(key, at) { const all = notes.all(); all[key] = (all[key] || []).filter((x) => x.at !== at); if (!all[key].length) delete all[key]; store.set("notes", all); },
    count: (key) => (notes.all()[key] || []).length,
  };

  // Wellbeing bookkeeping: extra minutes granted per day, bedtime override.
  const wb = {
    extra: (day) => +(store.get("wbExtra", {})[day] || 0),
    addExtra(day, min) { const all = store.get("wbExtra", {}); for (const k of Object.keys(all)) if (k !== day) delete all[k]; all[day] = (+all[day] || 0) + min; store.set("wbExtra", all); return all[day]; },
    bedOkUntil: () => +store.get("wbBedOk", 0) || 0,
    allowBedtime(min) { store.set("wbBedOk", now() + min * 60000); },
    today: () => stats.raw().days[dayKey(now())] || 0,
  };

  // Per-item watch time with a two-week half-life: the "Top 10 on this
  // device" row. { key: { key, sec, w, n, at, source, id, ep, title, poster, sub, href } }
  const PLAYS_MAX = 400, HALF = 14 * 86400000;
  const decayed = (e, t = now()) => (e.w || 0) * Math.pow(0.5, Math.max(0, t - (e.at || t)) / HALF);
  const plays = {
    all: () => store.get("plays", {}),
    add(key, sec, info = {}) {
      if (!key || !(sec > 0) || sec > 600) return;
      const all = plays.all();
      const e = all[key] || { key, sec: 0, w: 0, n: 0 };
      e.w = Math.round((decayed(e) + sec) * 10) / 10;
      e.sec = Math.round((e.sec + sec) * 10) / 10;
      for (const k of ["source", "id", "ep", "title", "poster", "sub", "href"]) if (info[k] != null && info[k] !== "") e[k] = info[k];
      e.at = now();
      all[key] = e;
      const ks = Object.keys(all);
      if (ks.length > PLAYS_MAX) for (const k of ks.sort((a, b) => decayed(all[a]) - decayed(all[b])).slice(0, ks.length - PLAYS_MAX)) delete all[k];
      store.set("plays", all);
    },
    started(key) { const all = plays.all(); if (all[key]) { all[key].n = (all[key].n || 0) + 1; store.set("plays", all); } },
    // The n most-watched items lately (at least `minSec` watched).
    top(n = 10, { minSec = 120 } = {}) {
      const t = now();
      return Object.values(plays.all()).filter((e) => e.sec >= minSec && e.title).map((e) => ({ ...e, score: decayed(e, t) }))
        .filter((e) => e.score > minSec / 8).sort((a, b) => b.score - a.score).slice(0, n);
    },
    remove(key) { const all = plays.all(); delete all[key]; store.set("plays", all); },
    clear() { store.set("plays", {}); },
  };

  // Replay heatmaps ("most replayed") from your own viewing:
  // 100 bins per video counting how often each part was played.
  const HEAT_MAX = 150;
  const heat = {
    get: (key) => (store.get("heat", {})[key] || null),
    merge(key, bins) {
      if (!key || !bins || !bins.some((x) => x > 0)) return;
      const all = store.get("heat", {});
      const cur = all[key] && all[key].b && all[key].b.length === bins.length ? all[key].b : new Array(bins.length).fill(0);
      all[key] = { b: cur.map((x, i) => Math.min(999, x + (bins[i] || 0))), at: now() };
      const ks = Object.keys(all);
      if (ks.length > HEAT_MAX) for (const k of ks.sort((a, b) => all[a].at - all[b].at).slice(0, ks.length - HEAT_MAX)) delete all[k];
      store.set("heat", all);
    },
    clear() { store.set("heat", {}); },
  };

  // A weekly watch goal (Kanopy / Nebula-style learning habit): minutes per week.
  const goal = {
    get: () => store.get("goal", null) || { weeklyMin: 0, learnOnly: false },
    set: (g) => store.set("goal", { weeklyMin: Math.max(0, Math.min(5000, Math.round(+g.weeklyMin || 0))), learnOnly: !!g.learnOnly }),
    progress: () => weekProgress(stats.raw().days, goal.get().weeklyMin, now()),
  };

  const finishedMap = () => store.get("watched", {});
  const diary = makeDiary(store, now);
  const queue = makeQueue(store), speeds = makeSpeeds(store, now);
  return { prefs, resume, history, later, ratings, playlists, stats, marks, notes, wb, plays, heat, goal, finishedMap, diary, queue, speeds };
}

// Smooths replay bins into a 0-1 curve; null until some part was replayed.
export const HEAT_BINS = 100;
export function heatCurve(bins, { smooth = 2, minPeak = 2 } = {}) {
  if (!bins || !bins.length) return null;
  const max0 = Math.max(...bins);
  if (!(max0 >= minPeak)) return null;
  const out = bins.map((_, i) => {
    let s = 0, n = 0;
    for (let k = -smooth; k <= smooth; k++) { const j = i + k; if (j >= 0 && j < bins.length) { const w = smooth + 1 - Math.abs(k); s += bins[j] * w; n += w; } }
    return s / n;
  });
  const lo = Math.min(...out), hi = Math.max(...out);
  return out.map((x) => (hi > lo ? (x - lo) / (hi - lo) : 0));
}
// The bin a position falls in.
export const heatBin = (t, dur, n = HEAT_BINS) => (dur > 0 && t >= 0 ? Math.min(n - 1, Math.floor((t / dur) * n)) : -1);

// Watch time this week (Monday-based) against a goal: { sec, goalSec, pct, days: [{ day, sec }] }
export function weekProgress(days = {}, weeklyMin = 0, now = Date.now()) {
  const d = new Date(now);
  const dow = (d.getDay() + 6) % 7; // 0 = Monday
  const out = [];
  let sec = 0;
  for (let i = 0; i < 7; i++) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow + i);
    const k = x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0");
    const v = i <= dow ? (days[k] || 0) : 0;
    sec += v;
    out.push({ day: k, sec: v, future: i > dow });
  }
  const goalSec = Math.max(0, weeklyMin) * 60;
  return { sec, goalSec, pct: goalSec ? Math.min(1, sec / goalSec) : 0, done: goalSec > 0 && sec >= goalSec, days: out };
}

// Profiles: each profile keeps its own lists/history/ratings under a key
// prefix; the first ("main") profile uses the original keys so existing data
// stays where it was. Preferences stay shared per device.
export const MAIN_PROFILE = "main";
export function scopedStore(store, profileId) {
  if (!profileId || profileId === MAIN_PROFILE) return store;
  const p = "p." + profileId + ".";
  return {
    get: (k, d) => store.get(k.startsWith("pref.") ? k : p + k, d),
    set: (k, v) => store.set(k.startsWith("pref.") ? k : p + k, v),
    remove: (k) => store.remove && store.remove(k.startsWith("pref.") ? k : p + k),
    on: (k, f) => store.on && store.on(k.startsWith("pref.") ? k : p + k, f),
  };
}
export function profileKeys(allKeys, profileId) {
  const p = "p." + profileId + ".";
  return allKeys.filter((k) => k.startsWith(p));
}

// Picks a quality index from [{ height, size, rank }] (best first) for a preference.
// rank: lower = more trustworthy browser playback (h.264 derivative < original).
export function chooseQuality(qs, { quality = "auto", dataSaver = false } = {}) {
  if (!qs || !qs.length) return -1;
  const idx = qs.map((q, i) => ({ q, i }));
  if (dataSaver || quality === "low") {
    const known = idx.filter((x) => x.q.height || x.q.size);
    const pool = known.length ? known : idx;
    return pool.sort((a, b) => ((a.q.height || 9999) - (b.q.height || 9999)) || ((a.q.size || 0) - (b.q.size || 0)) || ((a.q.rank || 0) - (b.q.rank || 0)))[0].i;
  }
  if (quality === "high") {
    return idx.sort((a, b) => ((b.q.height || 0) - (a.q.height || 0)) || ((a.q.rank || 0) - (b.q.rank || 0)))[0].i;
  }
  // auto: the sharpest file up to 1080p among the usual-playable kinds (rank <= 2);
  // if it can't be decoded the player falls back via fallbackQuality().
  const ok = idx.filter((x) => (x.q.rank || 0) <= 2 && (!x.q.height || x.q.height <= 1080));
  const pool = ok.length ? ok : idx;
  return pool.sort((a, b) => ((b.q.height || 0) - (a.q.height || 0)) || ((a.q.rank || 0) - (b.q.rank || 0)))[0].i;
}

// After a decode/format error: the next untried quality, most reliable first.
export function fallbackQuality(qs, tried, code) {
  if (code !== 3 && code !== 4) return -1; // network errors: let the user retry
  const order = qs.map((q, i) => ({ q, i })).filter((x) => !tried.has(x.i))
    .sort((a, b) => ((a.q.rank || 0) - (b.q.rank || 0)) || ((b.q.height || 0) - (a.q.height || 0)));
  return order.length ? order[0].i : -1;
}
