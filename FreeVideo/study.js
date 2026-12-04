// Round 7 pure helpers (no DOM), unit-tested in tests/v7.test.mjs:
// subtitle-line navigation, A-B loop study options, "ends at" times, the
// silence skipper for lectures, per-video speed memory and A/B nudging.

/* ---------------------------------------------------- subtitle lines */

// cues: [{ start, end, text }] sorted by start. t: media time minus the
// subtitle offset. dir: -1 previous line, 0 the current (or last) line, +1 next.
// Returns the cue start to seek to (in cue time), or null.
export function cueNav(cues = [], t = 0, dir = 0) {
  if (!cues.length) return null;
  let cur = -1;                     // last cue that started at or before t
  for (let i = 0; i < cues.length; i++) { if (cues[i].start <= t + 0.05) cur = i; else break; }
  if (dir > 0) return cur + 1 < cues.length ? cues[cur + 1].start : null;
  if (dir === 0) return cur >= 0 ? cues[cur].start : null;
  if (cur < 0) return null;
  // Previous: inside a line for more than 1.5 s goes to its start first (like "previous track").
  const inside = t < cues[cur].end;
  if (inside && t - cues[cur].start > 1.5) return cues[cur].start;
  return cur > 0 ? cues[cur - 1].start : cues[0].start;
}

/* ----------------------------------------------------- A-B loop study */

export const AB_COUNTS = [0, 2, 3, 5, 10];   // 0 = forever
export const AB_GAPS = [0, 1, 2, 3, 5];      // seconds of silence between repeats (shadowing)
// After one pass reached B. opts: { count, gap }, passes: passes done before this one.
// -> { action: "loop" | "stop", passes, pause }
export function abAfterPass(opts = {}, passes = 0) {
  const n = passes + 1;
  const count = Math.max(0, Math.floor(+opts.count || 0));
  if (count && n >= count) return { action: "stop", passes: n, pause: 0 };
  return { action: "loop", passes: n, pause: Math.max(0, Math.min(10, +opts.gap || 0)) };
}
// Move A or B by `delta` seconds, keeping A < B and both inside [0, dur].
export function abNudge(ab, which, delta, dur = Infinity) {
  if (!ab || ab.a == null) return ab;
  const max = isFinite(dur) && dur > 0 ? dur : Infinity;
  const r = (x) => Math.round(x * 100) / 100;
  if (which === "a") {
    const lim = ab.b != null ? ab.b - 0.1 : max;
    return { ...ab, a: r(Math.min(lim, Math.max(0, ab.a + delta))) };
  }
  if (ab.b == null) return ab;
  return { ...ab, b: r(Math.max(ab.a + 0.1, Math.min(max, ab.b + delta))) };
}

/* ------------------------------------------------------------ ends at */

// Wall-clock time (ms) when the video ends at this speed, or null.
export function endsAt(now, remaining, rate = 1) {
  if (!(remaining > 0) || !isFinite(remaining)) return null;
  return now + (remaining / (rate > 0 ? rate : 1)) * 1000;
}
// The time display cycles elapsed -> remaining -> ends at.
export const TIME_MODES = ["elapsed", "remaining", "endsAt"];
export const nextTimeMode = (m) => TIME_MODES[(TIME_MODES.indexOf(m) + 1) % TIME_MODES.length];

/* -------------------------------------------------- silence skipping */

// Lectures: quiet stretches play fast. Called every ~100 ms with the RMS level.
// st: { quiet: seconds below the threshold, fast: bool }. Returns the new state
// and the playback rate to use (base when talking, `fastRate` when quiet).
export const SILENCE = { threshold: 0.012, after: 0.35, fastRate: 3 };
export function silenceStep(st = { quiet: 0, fast: false }, rms, dt, base = 1, opts = SILENCE) {
  const o = { ...SILENCE, ...opts };
  const quietNow = !(rms > o.threshold);
  const quiet = quietNow ? (st.quiet || 0) + Math.max(0, dt) : 0;
  const fast = quiet >= o.after;
  return { st: { quiet, fast }, rate: fast ? Math.max(base, o.fastRate) : base };
}
// Seconds saved: time played fast at `fast` speed instead of `base`.
export const silenceSaved = (fastSec, base = 1, fast = SILENCE.fastRate) => Math.max(0, fastSec * (fast / base - 1));

/* ---------------------------------------------- per-video speed memory */

// Remembers the speed chosen for a video (and its series, so every episode
// of a lecture course plays at the speed you settled on). Speeds equal to
// the default are forgotten. store: get(key, def) / set(key, value).
const SPEED_MAX = 500;
export function makeSpeeds(store, now = () => Date.now()) {
  const all = () => store.get("speeds", {});
  const save = (o) => {
    const ks = Object.keys(o);
    if (ks.length > SPEED_MAX) for (const k of ks.sort((a, b) => o[a].at - o[b].at).slice(0, ks.length - SPEED_MAX)) delete o[k];
    store.set("speeds", o);
  };
  return {
    // The remembered speed for this video, else its series, else null.
    get(key, seriesKey = "") {
      const o = all();
      const e = (key && o["v:" + key]) || (seriesKey && o["s:" + seriesKey]);
      return e && e.r > 0 ? e.r : null;
    },
    set(key, seriesKey, rate, def = 1) {
      if (!key || !(rate > 0)) return;
      const o = all();
      const r = Math.round(rate * 100) / 100;
      for (const k of ["v:" + key, seriesKey ? "s:" + seriesKey : ""]) {
        if (!k) continue;
        if (Math.abs(r - def) < 0.01) delete o[k]; else o[k] = { r, at: now() };
      }
      save(o);
    },
    forget(key, seriesKey = "") { const o = all(); delete o["v:" + key]; if (seriesKey) delete o["s:" + seriesKey]; save(o); },
    count: () => Object.keys(all()).length,
    clear: () => store.set("speeds", {}),
  };
}
