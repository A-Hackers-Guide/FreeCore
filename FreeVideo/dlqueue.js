// Round 9: the download queue. Downloads used to all start at once (a whole
// collection could open dozens of connections and run out of space half way).
// Now at most `parallel` run together and the rest wait in order; the queue can
// be paused, reordered and checked against free space first. Pure (no DOM),
// unit-tested in tests/v9.test.mjs; downloads.js does the fetching.

export const PARALLEL_CHOICES = [1, 2, 3];
export const clampParallel = (n) => (PARALLEL_CHOICES.includes(+n) ? +n : 2);

export function makeDlQueue() {
  let waiting = []; // [{ key, title, size, rec }]
  let paused = false;
  const idx = (key) => waiting.findIndex((x) => x.key === key);
  return {
    list: () => waiting.slice(),
    size: () => waiting.length,
    has: (key) => idx(key) >= 0,
    paused: () => paused,
    setPaused(v) { paused = !!v; },
    // Adds at the end (or at the front with `first`); a key already waiting stays where it is.
    add(rec, { first = false } = {}) {
      if (!rec || !rec.key || idx(rec.key) >= 0) return false;
      const it = { key: rec.key, title: String(rec.title || ""), size: +((rec.quality && rec.quality.size) || 0) || 0, rec };
      waiting = first ? [it, ...waiting] : [...waiting, it];
      return true;
    },
    remove(key) { const n = waiting.length; waiting = waiting.filter((x) => x.key !== key); return waiting.length !== n; },
    move(key, dir) {
      const i = idx(key), j = i + dir;
      if (i < 0 || j < 0 || j >= waiting.length) return false;
      const l = waiting.slice(); [l[i], l[j]] = [l[j], l[i]]; waiting = l;
      return true;
    },
    clear() { waiting = []; },
    // The records to start now, given how many are running.
    take(running, parallel) {
      if (paused) return [];
      const free = Math.max(0, clampParallel(parallel) - Math.max(0, running | 0));
      const out = waiting.slice(0, free);
      waiting = waiting.slice(out.length);
      return out.map((x) => x.rec);
    },
  };
}

// Will the waiting downloads fit? sizes of 0 are unknown.
// est: { quota, usage } from navigator.storage.estimate() (or null).
// -> { need, known, unknown, free, fits: true | false | null (can't tell), short }
export function queueFits(items = [], est = null, running = 0) {
  const known = items.filter((x) => x.size > 0);
  const need = known.reduce((s, x) => s + x.size, 0) + Math.max(0, +running || 0);
  const unknown = items.length - known.length;
  if (!est || !(est.quota > 0)) return { need, known: known.length, unknown, free: null, fits: null, short: 0 };
  const free = Math.max(0, est.quota - (est.usage || 0));
  const fits = need * 1.05 <= free;
  return { need, known: known.length, unknown, free, fits, short: fits ? 0 : Math.round(need * 1.05 - free) };
}
