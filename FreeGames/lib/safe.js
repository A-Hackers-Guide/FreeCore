// FreeGames security helpers. Pure (no DOM, no storage), so node tests can import them
// (tests/save-fuzz.test.mjs, tests/security.test.mjs).
//
// Everything FreeGames keeps can come back from a restored backup file, edited by hand. So:
//   - a saved game goes through cleanSave() (the envelope: mode, difficulty, seed, time) and
//     restoreState() (generic guard on the state, the game's own validate(state) hook, create,
//     one test draw) before it is played; anything that fails starts a fresh game instead.
//     A restored instance is wrapped by guardRestored(): if it throws later while playing, the
//     runner drops it and starts fresh, so a bad save can never leave a dead screen.
//   - the rest of the stored data (settings, stats, scores, history, badges, profiles, XP,
//     weekly goals) goes through cleanMem() when it's loaded: right shapes, finite numbers in
//     range, strings for every name, only known game ids as keys.
//   - share / challenge links go through linkOpts(): seed, difficulty, mode and "beat" values
//     are checked against the game, so a link can't ask for a 1e9-cell board.
// A game's create(ctx, saved) may still assume its own shapes; games whose state carries sizes
// or counts that drive loops provide `validate(state, ctx) → true` (see games/*.js).

const CTRL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f‪-‮⁦-⁩]/g;

// A display string: strings / finite numbers only (else fallback), control and bidi characters removed, capped.
export function text(v, max = 200, fallback = "") {
  if (typeof v === "number") v = isFinite(v) ? String(v) : "";
  if (typeof v !== "string") return fallback;
  const s = v.replace(CTRL, "").trim();
  return s ? s.slice(0, max) : fallback;
}
// A finite number clamped to [lo, hi] (fallback when it isn't one). Numeric strings are not accepted.
export function num(v, lo = -1e15, hi = 1e15, fallback = 0) {
  return typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}
export const int = (v, lo, hi, fallback = 0) => { const n = num(v, lo, hi, NaN); return isFinite(n) ? Math.trunc(n) : fallback; };
const isPlain = (v) => v != null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const BAD_KEY = (k, v) => k === "__proto__" || ((k === "constructor" || k === "prototype") && v != null && typeof v === "object");

/* ------------------------------------------------------------ saved state */
// Limits for a game's saved state. The biggest real save is a few hundred KB (tests/save-fuzz
// prints them with FUZZ_SUMMARY=1); these leave plenty of room.
export const STATE_LIMITS = { depth: 40, nodes: 400000, array: 200000, string: 200000, chars: 4000000 };

// Plain-JSON copy of a game's state: null / booleans / finite numbers / strings / arrays / plain
// objects only (typed arrays become arrays, NaN / ±Infinity become null like JSON would), no
// __proto__ (or object-valued constructor / prototype) keys, and within STATE_LIMITS.
// Returns { ok: true, value } or { ok: false, why }.
export function cleanState(v, lim = STATE_LIMITS) {
  let nodes = 0, chars = 0;
  const fail = (why) => { throw new RangeError(why); };
  const walk = (x, d) => {
    if (++nodes > lim.nodes) fail("too many values");
    if (x === null || typeof x === "boolean") return x;
    if (typeof x === "number") return isFinite(x) ? x : null;
    if (typeof x === "string") { if (x.length > lim.string || (chars += x.length) > lim.chars) fail("text too long"); return x; }
    if (typeof x !== "object") fail("not plain data");
    if (d >= lim.depth) fail("nested too deeply");
    if (ArrayBuffer.isView(x) && !(x instanceof DataView)) x = Array.from(x);
    if (Array.isArray(x)) {
      if (x.length > lim.array) fail("list too long");
      const out = new Array(x.length);
      for (let i = 0; i < x.length; i++) out[i] = x[i] === undefined ? null : walk(x[i], d + 1);
      return out;
    }
    if (!isPlain(x)) fail("not plain data");
    const out = {};
    for (const k of Object.keys(x)) {
      const val = x[k];
      if (val === undefined || typeof val === "function" || BAD_KEY(k, val)) continue;
      if ((chars += k.length) > lim.chars) fail("text too long");
      out[k] = walk(val, d + 1);
    }
    return out;
  };
  try { return { ok: true, value: walk(v, 0) }; }
  catch (e) { return { ok: false, why: e instanceof RangeError ? e.message : "not plain data" }; }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
// The saved-game envelope { mode, diff, seed, daily, day, state, time, savedAt } checked against
// the game's metadata. Returns a clean copy, or null when it can't be this game's save.
export function cleanSave(save, meta) {
  if (!isPlain(save) || !meta) return null;
  const modes = Array.isArray(meta.modes) && meta.modes.length ? meta.modes.map((m) => m.id) : null;
  let mode = save.mode;
  if (mode == null || mode === "") mode = modes ? modes[0] : "solo";
  if (typeof mode !== "string" || (modes ? !modes.includes(mode) : mode.length > 40)) return null;
  let diff = 0;
  if (meta.diffs) {
    if (save.diff == null) diff = Math.min(1, meta.diffs.length - 1);
    else if (Number.isInteger(save.diff) && save.diff >= 0 && save.diff < meta.diffs.length) diff = save.diff;
    else return null;
  }
  if (save.seed != null && !(Number.isInteger(save.seed) && save.seed >= 0 && save.seed <= 0xffffffff)) return null;
  const st = cleanState(save.state);
  if (!st.ok) return null;
  return {
    mode, diff, seed: save.seed == null ? null : save.seed,
    daily: save.daily === true,
    day: typeof save.day === "string" && DAY.test(save.day) ? save.day : null,
    state: st.value,
    time: num(save.time, 0, 1e7, 0),
    savedAt: num(save.savedAt, 0, 1e14, 0),
  };
}

const RESTORE_METHODS = ["update", "draw", "button", "release", "pointer", "key", "pause", "resume"];
// Restore a game from a saved state, the way the runner does it:
//   generic guard → def.validate(state, ctx) (if the game has one) → def.create(ctx, state) → one draw.
// Any failure starts a fresh game instead. Returns { inst, restored, reason }.
// (A hang can't be caught here: that is what validate() hooks are for, and what the fuzz test checks.)
export function restoreState(def, ctx, state, { onDrop } = {}) {
  if (state == null) return { inst: def.create(ctx, null), restored: false, reason: null };
  let reason = null, inst = null;
  const st = cleanState(state);
  if (!st.ok) reason = "invalid: " + st.why;
  else {
    state = st.value;
    if (typeof def.validate === "function") {
      let ok = false;
      try { ok = def.validate(state, ctx) === true; } catch { ok = false; }
      if (!ok) reason = "invalid: rejected by the game";
    }
  }
  if (!reason) {
    try {
      inst = def.create(ctx, state);
      if (!inst || typeof inst !== "object") throw new TypeError("no game");
      if (typeof inst.draw === "function" && ctx.g) { ctx.g.save?.(); try { inst.draw(ctx.g); } finally { ctx.g.restore?.(); } }
    } catch (err) {
      reason = "threw: " + String((err && err.message) || err).slice(0, 120);
      try { inst && inst.destroy && inst.destroy(); } catch {}
      inst = null;
    }
  }
  if (inst) return { inst, restored: true, reason: null };
  onDrop && onDrop(reason);
  return { inst: def.create(ctx, null), restored: false, reason };
}

// Wrap a restored instance's methods so a throw (a state the game didn't expect) calls onFail(err)
// once instead of escaping into the frame loop or an input handler. Returns the same instance.
export function guardRestored(inst, onFail) {
  let failed = false;
  // `animating` is read every frame; a getter that throws is guarded like the methods
  const an = inst && Object.getOwnPropertyDescriptor(inst, "animating");
  if (an && typeof an.get === "function" && an.configurable) {
    Object.defineProperty(inst, "animating", { configurable: true, enumerable: an.enumerable, get() {
      if (failed) return false;
      try { return an.get.call(this); } catch (err) { failed = true; onFail(err); return false; }
    } });
  }
  for (const k of RESTORE_METHODS) {
    const f = inst && inst[k];
    if (typeof f !== "function") continue;
    inst[k] = function (...a) {
      if (failed) return undefined;
      try { return f.apply(this, a); }
      catch (err) { failed = true; onFail(err); return undefined; }
    };
  }
  return inst;
}

/* ---------------------------------------------------------- link params */
// Challenge / daily / beat-my-score link parameters (strings from the URL) checked against the game.
// → { mode, diff, seed, daily, beat, from, resume } with anything invalid left out (the defaults apply).
export function linkOpts(meta, q = {}) {
  const s = (v) => (typeof v === "string" ? v : "");
  const modes = Array.isArray(meta.modes) ? meta.modes.map((m) => m.id) : [];
  const mode = modes.includes(s(q.mode)) ? s(q.mode) : undefined;
  const dn = /^\d{1,3}$/.test(s(q.diff)) ? Number(q.diff) : NaN;
  const diff = meta.diffs && dn < meta.diffs.length ? dn : undefined;
  const seed = /^\d{1,10}$/.test(s(q.seed)) && Number(q.seed) <= 0xffffffff ? Number(q.seed) : undefined;
  const bn = /^-?\d{1,15}(\.\d{1,6})?$/.test(s(q.beat)) ? Number(q.beat) : NaN;
  const beat = isFinite(bn) && Math.abs(bn) <= 1e12 ? bn : undefined;
  const from = beat != null ? text(s(q.from), 24) || undefined : undefined;
  return { mode, diff, seed, daily: q.daily === "1" || mode === "daily", beat, from, resume: q.resume === "1" };
}

/* --------------------------------------------------------- stored records */
const SETTING_ENUMS = { effects: ["auto", "full", "low"], touch: ["auto", "always", "never"] };
const idMap = (v, ids, f) => { const out = {}; if (!isPlain(v)) return out; for (const k of Object.keys(v)) if (ids.has(k)) { const c = f(v[k], k); if (c !== undefined) out[k] = c; } return out; };
const idList = (v, ids, max) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && ids.has(x)))].slice(0, max) : []);
const dayMap = (v, f, max = 4000) => { const out = {}; if (!isPlain(v)) return out; for (const k of Object.keys(v).filter((d) => DAY.test(d)).sort().slice(-max)) { const c = f(v[k], k); if (c !== undefined) out[k] = c; } return out; };
const time = (v) => num(v, 0, 1e14, 0);
const score = (v) => (typeof v === "number" && isFinite(v) ? num(v, -1e12, 1e12) : null);

export function cleanSettings(v, defaults, games, palettes) {
  const ids = new Set(games.map((g) => g.id)), byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const s = { ...defaults, lastDiff: {}, lastMode: {}, opts: {} };
  if (!isPlain(v)) return s;
  for (const k of ["sound", "music", "lefty", "bigUI"]) if (typeof v[k] === "boolean") s[k] = v[k];
  if (typeof v.volume === "number") s.volume = num(v.volume, 0, 1, defaults.volume);
  for (const [k, ok] of Object.entries(SETTING_ENUMS)) if (ok.includes(v[k])) s[k] = v[k];
  if (typeof v.palette === "string" && palettes.includes(v.palette)) s.palette = v.palette;
  s.lastDiff = idMap(v.lastDiff, ids, (d, id) => (byId[id].diffs && Number.isInteger(d) && d >= 0 && d < byId[id].diffs.length ? d : undefined));
  s.lastMode = idMap(v.lastMode, ids, (m, id) => (typeof m === "string" && byId[id].modes?.some((x) => x.id === m) ? m : undefined));
  s.opts = idMap(v.opts, ids, (o, id) => {
    const defs = byId[id].settings || [];
    const out = {};
    if (!isPlain(o)) return undefined;
    for (const d of defs) if (own(o, d.id) && (d.options || []).some(([val]) => val === o[d.id])) out[d.id] = o[d.id];
    return out;
  });
  return s;
}

export function cleanProfiles(v) {
  const out = [], seen = new Set();
  for (const p of Array.isArray(v) ? v.slice(0, 8) : []) {
    if (!isPlain(p)) continue;
    const id = text(p.id, 40);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: text(p.name, 24, "Player " + (out.length + 1)), color: int(p.color, 0, 7, out.length % 8) });
  }
  return out;
}

export function cleanStats(v) {
  if (!isPlain(v)) return undefined;
  const n = (x) => int(x, 0, 1e9, 0);
  return { plays: n(v.plays), wins: n(v.wins), losses: n(v.losses), time: n(v.time), best: score(v.best), last: time(v.last), dailies: n(v.dailies), streak: n(v.streak), bestStreak: n(v.bestStreak) };
}
const smallInt = (x) => (Number.isInteger(x) && x >= 0 && x < 100 ? x : null);
export function cleanScores(v) {
  if (!Array.isArray(v)) return undefined;
  return v.slice(0, 30).filter(isPlain).map((e) => ({ v: score(e.v), d: smallInt(e.d), m: typeof e.m === "string" ? text(e.m, 40) || null : null, t: time(e.t), daily: e.daily === true, p: text(e.p, 24, "") })).filter((e) => e.v != null);
}
export function cleanHist(v) {
  if (!Array.isArray(v)) return undefined;
  return v.slice(-200).filter(isPlain).map((e) => {
    const o = { v: score(e.v), t: time(e.t), d: smallInt(e.d), w: typeof e.w === "boolean" ? e.w : null, p: text(e.p, 24, "") };
    if (Number.isInteger(e.pl) && e.pl > 1 && e.pl <= 8) o.pl = e.pl;
    return o;
  });
}

// Everything data.load() read from the "meta" store plus the per-game stores → clean mem fields.
export function cleanMem(raw, { defaults, games, palettes, cleanSaveFn = cleanSave }) {
  const ids = new Set(games.map((g) => g.id)), byId = Object.fromEntries(games.map((g) => [g.id, g]));
  const m = isPlain(raw) ? raw : {};
  const out = {};
  out.settings = cleanSettings(m.settings, defaults, games, palettes);
  out.recent = idList(m.recent, ids, 12);
  out.favs = idList(m.favs, ids, games.length);
  out.daily = dayMap(m.daily, (d) => (isPlain(d) && ids.has(d.g) ? { g: d.g, v: score(d.v), won: d.won !== false } : undefined));
  out.dailyLog = dayMap(m.dailyLog, (d) => {
    const o = idMap(d, ids, (r) => (isPlain(r) ? { v: score(r.v), won: r.won !== false, t: time(r.t) } : undefined));
    return Object.keys(o).length ? o : undefined;
  }, 400);
  const stamps = (v, max, keyOk) => { const o = {}; if (!isPlain(v)) return o; for (const k of Object.keys(v).slice(0, max)) if (keyOk(k) && typeof v[k] === "number" && isFinite(v[k])) o[k] = time(v[k]); return o; };
  out.badges = stamps(m.badges, 5000, (k) => k.length <= 80 && !BAD_KEY(k, {}) );
  out.ach = stamps(m.ach, 500, (k) => /^[a-z]{1,20}:\d{1,2}$/.test(k));
  out.stats = idMap(m.stats, ids, cleanStats);
  out.scores = idMap(m.scores, ids, cleanScores);
  out.hist = idMap(m.hist, ids, cleanHist);
  out.saves = idMap(m.saves, ids, (s, id) => cleanSaveFn(s, byId[id]) || undefined);
  out.profiles = cleanProfiles(m.profiles);
  if (!out.profiles.length) out.profiles = [{ id: "p1", name: "Player 1", color: 0 }];
  out.profile = typeof m.profile === "string" && out.profiles.some((p) => p.id === m.profile) ? m.profile : out.profiles[0].id;
  out.xp = int(m.xp, 0, 1e9, 0);
  out.weekly = cleanWeekly(m.weekly, ids);
  return out;
}

export function cleanWeekly(v, ids) {
  if (!isPlain(v) || typeof v.week !== "string" || !/^\d{4}-W\d{2}$/.test(v.week)) return null;
  const goalMap = (o, f) => { const r = {}; if (!isPlain(o)) return r; for (const k of Object.keys(o).slice(0, 40)) if (/^[a-z]{1,20}$/.test(k)) { const c = f(o[k]); if (c !== undefined) r[k] = c; } return r; };
  return {
    week: v.week,
    progress: goalMap(v.progress, (x) => (typeof x === "number" && isFinite(x) ? num(x, 0, 1e6) : undefined)),
    seen: goalMap(v.seen, (x) => (Array.isArray(x) ? idList(x, ids, 200) : undefined)),
    done: goalMap(v.done, (x) => (typeof x === "number" && isFinite(x) ? time(x) : undefined)),
  };
}

/* ------------------------------------------------------------ worker jobs */
// Arguments of the computer players / solvers (lib/worker.js → logic/ai-worker.js) are built from
// a game's state, which may have been restored from a hand-edited save. checkJob() checks them
// before a search starts (board sizes, cell lists, levels) and caps every time / node budget, so a
// hostile position can't start an unbounded search. Throws on anything out of range.
const MAX_MS = 5000;
const bad = (what) => { throw new RangeError("bad " + what); };
const intIn = (v, lo, hi, what) => (Number.isInteger(v) && v >= lo && v <= hi ? v : bad(what));
const cellsOk = (c, n, max = 2) => {
  if (!(Array.isArray(c) || ArrayBuffer.isView(c)) || c.length !== n * n) bad("board");
  for (let i = 0; i < c.length; i++) if (!Number.isInteger(c[i]) || c[i] < 0 || c[i] > max) bad("board");
  return Array.from(c);
};
const msOk = (ms) => (ms == null ? undefined : num(ms, 1, MAX_MS, 300));
const seedOk = (s) => (Number.isInteger(s) && s >= 0 && s <= 0xffffffff ? s : 1);
const levelOk = (l) => int(l, 0, 2, 1);
const optsOk = (o) => (isPlain(o) ? o : {});
// go points are indexes into the board padded with a border ring ((n + 2)², logic/go.js toPt); 0 is a pass
const movesOk = (m, n) => {
  const cells = (n + 2) * (n + 2);
  if (!Array.isArray(m) || m.length > cells * 4) bad("moves");
  for (const x of m) if (!Number.isInteger(x) || x < 0 || x >= cells) bad("moves");
  return m.slice();
};
export const JOB_CHECKS = {
  go: {
    aiMove: (n, handicap, moves, seed, level, o) => { n = intIn(n, 5, 19, "size"); o = optsOk(o); return [n, int(handicap, 0, 9, 0), movesOk(moves, n), seedOk(seed), levelOk(level), { komi: num(o.komi, -100, 100, 6.5), ms: msOk(o.ms) }]; },
    deadStones: (n, handicap, moves, seed, o) => { n = intIn(n, 5, 19, "size"); o = optsOk(o); return [n, int(handicap, 0, 9, 0), movesOk(moves, n), seedOk(seed), { komi: num(o.komi, -100, 100, 6.5), ms: num(o.ms, 1, MAX_MS, 400), playouts: int(o.playouts, 1, 5000, 800) }]; },
  },
  hexbridge: {
    bestMove: (cells, n, p, level, seed, o) => { n = intIn(n, 3, 19, "size"); o = optsOk(o); const last = Number.isInteger(o.last) && o.last >= 0 && o.last < n * n ? o.last : undefined; return [cellsOk(cells, n), n, intIn(p, 1, 2, "player"), levelOk(level), seedOk(seed), { last, ms: msOk(o.ms) }]; },
  },
  fjord: {
    bestMove: (cells, n, side, quiet, level, seed, o) => { n = intIn(n, 5, 13, "size"); o = optsOk(o); const r = { ms: msOk(o.ms) }; if (o.depth != null) r.depth = int(o.depth, 1, 8, 3); return [cellsOk(cells, n, 3), n, intIn(side, 1, 2, "side"), int(quiet, 0, 1000, 0), levelOk(level), seedOk(seed), r]; },
  },
  lantern: {
    bestMove: (cells, n, p, level, seed, o) => { n = intIn(n, 5, 25, "size"); o = optsOk(o); return [cellsOk(cells, n), n, intIn(p, 1, 2, "player"), levelOk(level), seedOk(seed), { exact: o.exact === true }]; },
  },
  dockhand: {
    solve: (lv, o) => {
      if (!isPlain(lv)) bad("level");
      const w = intIn(lv.w, 1, 64, "level"), h = intIn(lv.h, 1, 64, "level"), cells = w * h;
      for (const k of ["wall", "goal", "floor", ...(lv.live != null ? ["live"] : [])]) if (!(Array.isArray(lv[k]) || ArrayBuffer.isView(lv[k])) || lv[k].length !== cells) bad("level");
      const pos = (x) => intIn(x, 0, cells - 1, "level");
      o = optsOk(o);
      const boxes = Array.isArray(o.boxes) ? o.boxes : lv.boxes;
      if (!Array.isArray(boxes) || boxes.length > 40 || !Array.isArray(lv.goals) || lv.goals.length > 40) bad("level");
      boxes.forEach(pos); lv.goals.forEach(pos);
      return [lv, { player: pos(o.player ?? lv.player), boxes: boxes.slice(), maxNodes: int(o.maxNodes, 1, 2e6, 400000), timeMs: num(o.timeMs, 1, 8000, 4000) }];
    },
  },
  logjam: {
    generate: (seed, diff) => [seedOk(seed), levelOk(diff)],
    hint: (pieces) => {
      if (!Array.isArray(pieces) || pieces.length > 24) bad("pieces");
      for (const p of pieces) if (!isPlain(p) || ![p.x, p.y].every((v) => Number.isInteger(v) && v >= 0 && v < 6) || !Number.isInteger(p.len) || p.len < 2 || p.len > 3) bad("pieces");
      return [pieces];
    },
  },
};
// → the checked arguments for logic/<mod>.js workerApi[fn], or throws.
export function checkJob(mod, fn, args) {
  const m = Object.prototype.hasOwnProperty.call(JOB_CHECKS, mod) ? JOB_CHECKS[mod] : null;
  const f = m && Object.prototype.hasOwnProperty.call(m, fn) ? m[fn] : null;
  if (!f) throw new Error("unknown job " + String(mod).slice(0, 20) + "." + String(fn).slice(0, 20));
  if (!Array.isArray(args) || args.length > 10) throw new Error("bad arguments");
  return f(...args);
}

/* ------------------------------------------------- helpers for validate() */
// Small predicates for the games' validate(state) hooks: sizes and counts that drive loops must be
// integers in the game's own range, and the lists built from them must have matching lengths.
export const V = {
  obj: (o) => isPlain(o),
  int: (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi,
  num: (v, lo, hi) => typeof v === "number" && isFinite(v) && v >= lo && v <= hi,
  arr: (a, min = 0, max = 1e5) => Array.isArray(a) && a.length >= min && a.length <= max,
  // a list of integers in [lo, hi] (exactly `len` long when len is given)
  ints: (a, len, lo, hi) => Array.isArray(a) && (len == null || a.length === len) && a.every((x) => Number.isInteger(x) && x >= lo && x <= hi),
  nums: (a, len, lo, hi) => Array.isArray(a) && (len == null || a.length === len) && a.every((x) => typeof x === "number" && isFinite(x) && x >= lo && x <= hi),
  // a w×h grid stored as rows (`rows` arrays of `cols` items)
  grid: (g, rows, cols) => Array.isArray(g) && g.length === rows && g.every((r) => Array.isArray(r) && r.length === cols),
};
