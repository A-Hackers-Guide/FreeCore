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
      store.set("later", [{ source: item.source, id: item.id, title: item.title, poster: item.poster || "", year: item.year || "", sub: item.sub || "", ratio: item.ratio || "", type: item.type || "", at: now() }, ...later.list()]);
    },
    remove(source, id) { store.set("later", later.list().filter((e) => !(e.source === source && e.id === id))); },
    toggle(item) { if (later.has(item.source, item.id)) { later.remove(item.source, item.id); return false; } later.add(item); return true; },
  };

  return { prefs, resume, history, later };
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
