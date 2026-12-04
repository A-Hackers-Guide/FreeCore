// Worker side of tests/save-fuzz.test.mjs: loads one game module in the small fake DOM and feeds
// corrupted saves through the runner's restore path (lib/safe.js restoreState), then draws,
// updates, presses buttons and serializes, like the first frames after Continue.
// Posts { case } before every case (so the parent knows which one hung), then { done, report }.
import { parentPort, workerData } from "node:worker_threads";
import { installFakeDom, fakeIndexedDB } from "../../tools/fake-dom.mjs";

installFakeDom({ url: "https://example.test/FreeCore/FreeGames/" });
globalThis.indexedDB = fakeIndexedDB();

/* ------------------------------------------------------------- fake canvas */
function fakeG() {
  const store = { canvas: { width: 640, height: 480 } };
  const fn = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : fn), apply: () => fn });
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === "measureText") return (s) => ({ width: String(s).length * 8, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (k === "getImageData" || k === "createImageData") return (a, b, w, h) => { const W = Math.max(1, Math.min(2048, (typeof a === "object" ? a.width : w) | 0)), H = Math.max(1, Math.min(2048, (typeof a === "object" ? a.height : h) | 0)); return { data: new Uint8ClampedArray(4 * W * H), width: W, height: H }; };
      if (k === "getLineDash") return () => [];
      if (k === "getTransform") return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; }, transformPoint: (p) => p });
      if (k === "isPointInPath" || k === "isPointInStroke") return () => false;
      if (k === "createLinearGradient" || k === "createRadialGradient" || k === "createConicGradient" || k === "createPattern") return () => ({ addColorStop() {} });
      if (k === "then") return undefined;
      return fn;
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}
const mkCanvas = () => ({ width: 300, height: 150, style: {}, getContext: () => fakeG(), toDataURL: () => "data:,", getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 480 }), addEventListener() {}, removeEventListener() {} });
const origCreate = document.createElement;
document.createElement = (t) => (String(t).toLowerCase() === "canvas" ? mkCanvas() : origCreate(t));
globalThis.OffscreenCanvas = class { constructor(w, h) { Object.assign(this, mkCanvas(), { width: w, height: h }); } };
globalThis.Path2D = class { constructor() {} addPath() {} moveTo() {} lineTo() {} arc() {} rect() {} closePath() {} bezierCurveTo() {} quadraticCurveTo() {} ellipse() {} roundRect() {} arcTo() {} };
globalThis.Image = class { constructor() { this.complete = true; this.width = 1; this.height = 1; } set src(v) { this._src = v; } get src() { return this._src; } addEventListener() {} decode() { return Promise.resolve(); } };
globalThis.ImageData = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
globalThis.performance ||= { now: () => Date.now() };
globalThis.cancelAnimationFrame = () => {};
globalThis.alert = () => { throw new Error("alert() called"); };

const { restoreState, cleanSave, guardRestored } = await import("../lib/safe.js");
const { mulberry32 } = await import("../lib/rng.js");
const { palette } = await import("../lib/palette.js");
const { GAMES } = await import("../games/index.js");

const { id, start = 0, limit = Infinity } = workerData;
const meta = GAMES.find((g) => g.id === id);
const mod = await meta.load();
const def = mod.default;

function makeCtx(mode, diff, seed, size) {
  const queue = [];
  const ctx = {
    meta, mode, modeDef: meta.modes?.find((m) => m.id === mode) || { id: mode, players: 1 }, players: meta.modes?.find((m) => m.id === mode)?.players || 1,
    diff, diffName: meta.diffs ? meta.diffs[diff] : "", daily: false, seed, rng: mulberry32(seed), lowFx: true,
    colors: { bg: "#000000", panel: "#111111", panel2: "#222222", text: "#ffffff", muted: "#999999", line: "#333333", accent: "#e5484d" },
    time: 0, g: fakeG(), canvas: mkCanvas(), music: { start() {}, stop() {} },
    pal: palette("standard"), opt: (k) => { const d = (meta.settings || []).find((s) => s.id === k); return d ? (d.def !== undefined ? d.def : d.options?.[0]?.[0]) : undefined; },
    lefty: false, bigUI: false, tv: false, profile: "Player 1", beat: null,
    names: ["Player 1", "Player 2", "Player 3", "Player 4", "Player 5", "Player 6"],
    celebrate() {}, announce() {}, reducedMotion: true,
    ghost: { load: async () => null, save: async () => {} },
    W: size[0], H: size[1],
    held: () => false, hud() {}, sfx() {}, haptic() {}, dirty() {}, save() {}, end() {}, badge: () => null, toast() {},
    later: (f) => { queue.push(f); return queue.length; }, paused: () => false, over: () => false, restart() {}, resetClock() {},
    _flush(n = 12) { for (let i = 0; i < n && queue.length; i++) queue.shift()(); },
    _clear() { queue.length = 0; },
  };
  return ctx;
}
const sizeOf = (ctx) => (typeof def.size === "function" ? def.size(0.6, ctx) : def.size || [480, 640]);

// One full "Continue" the way the runner does it: cleanSave → restoreState (validate, create, test
// draw) → play wrapped by guardRestored (a throw from the restored game starts a fresh one).
function play(save) {
  const mode = save && typeof save === "object" && typeof save.mode === "string" ? save.mode : meta.modes?.[0]?.id || "solo";
  const ctx = makeCtx(mode, meta.diffs ? 1 : 0, 12345, [480, 640]);
  const s = sizeOf(ctx); ctx.W = s[0]; ctx.H = s[1];
  const env = cleanSave(save, meta);
  let guarded = false, failed = null, recovered = false;
  // like the runner's ctx.later: a timer of the restored game is guarded too (checked when it fires)
  const later = ctx.later;
  ctx.later = (f, ms) => later(() => { if (recovered) return; if (!guarded) return f(); try { f(); } catch (e) { failed = failed || e; } }, ms);
  const r = restoreState(def, ctx, env ? env.state : null, { onDrop: () => ctx._clear() }); // the runner clears its timers too
  let inst = r.inst;
  if (!inst) throw new Error("no instance");
  if (r.restored) { guarded = true; guardRestored(inst, (e) => { failed = e; }); }
  const step = (f) => {
    f();
    if (failed && !recovered) { recovered = true; guarded = false; try { inst.destroy && inst.destroy(); } catch {} ctx._clear(); ctx.later = later; inst = def.create(ctx, null); }
  };
  step(() => ctx._flush());
  for (let i = 0; i < 3; i++) step(() => { inst.update && inst.update(0.016); void inst.animating; inst.draw && inst.draw(ctx.g); });
  for (const b of ["a", "left", "down", "right", "up", "a", "b"]) step(() => inst.button && inst.button(b, 0, false));
  step(() => inst.pointer && (inst.pointer("down", s[0] / 2, s[1] / 2, {}), inst.pointer("up", s[0] / 2, s[1] / 2, {})));
  step(() => ctx._flush());
  step(() => { inst.update && inst.update(0.016); inst.draw && inst.draw(ctx.g); });
  try { inst.serialize && JSON.stringify(inst.serialize()); } catch {} // the runner's saveNow() catches this too
  try { inst.destroy && inst.destroy(); } catch {}
  return { restored: r.restored, reason: r.reason, recovered, why: failed && String(failed.message || failed).slice(0, 100) };
}

/* ------------------------------------------------------------ the corpus */
const HUGE = 1e9;
function leaves(v, path = [], out = [], depth = 0) {
  if (out.length > 400 || depth > 6) return out;
  if (Array.isArray(v)) { out.push({ path, kind: "array", v }); v.slice(0, 3).forEach((x, i) => leaves(x, [...path, i], out, depth + 1)); }
  else if (v && typeof v === "object") { out.push({ path, kind: "object", v }); for (const k of Object.keys(v).slice(0, 40)) leaves(v[k], [...path, k], out, depth + 1); }
  else out.push({ path, kind: typeof v, v });
  return out;
}
const setAt = (root, path, val) => {
  if (!path.length) return val;
  const copy = JSON.parse(JSON.stringify(root));
  let o = copy;
  for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
  o[path[path.length - 1]] = val;
  return copy;
};
function corpus(base) {
  const env = (state) => ({ mode: base?.mode ?? (meta.modes?.[0]?.id || "solo"), diff: base?.diff ?? 1, seed: 7, daily: false, day: null, state, time: 12 });
  const cases = [];
  // whole-save garbage
  for (const s of [null, 0, "x", [], true, { state: null }, { mode: { html: "<img onerror=alert(1)>" }, diff: "__proto__", seed: -1, time: 1e308, state: {} },
    { mode: "nope", diff: 1e9, seed: "a", state: [] }, { mode: "solo", diff: -3, state: 5, time: -100 }]) cases.push(["save:" + JSON.stringify(s).slice(0, 40), s]);
  for (const st of [null, 0, -1, HUGE, "x", true, [], {}, [null], [[]], { a: 1 }, JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":1}}}')])
    cases.push(["state:" + JSON.stringify(st).slice(0, 40), env(st)]);
  let deep = 1; for (let i = 0; i < 2000; i++) deep = [deep];
  cases.push(["state:deep", env(deep)]);
  cases.push(["state:wide", env(Array.from({ length: 300000 }, () => 1))]);
  cases.push(["state:longstr", env({ s: "x".repeat(3e6) })]);
  if (base && base.state != null) {
    const st = base.state;
    cases.push(["real", base]);
    const ls = leaves(st);
    for (const l of ls) {
      const p = l.path.join(".") || "(root)";
      const vals = l.kind === "number" ? [HUGE, -HUGE, -1, 2.5, 1e308, null, "9", {}, []]
        : l.kind === "string" ? [123, null, "", "x".repeat(5000), {}]
        : l.kind === "boolean" ? [null, 5, "true"]
        : l.kind === "array" ? [null, {}, "abc", HUGE, [], l.v.length ? Array(5000).fill(l.v[0]) : [1, 2, 3], l.v.length ? [l.v[0]] : [null]]
        : l.kind === "object" ? [null, [], "abc", HUGE, {}]
        : [HUGE, -1, "x", {}, []];
      for (const v of vals) cases.push([`${p}=${JSON.stringify(v)?.slice(0, 20)}`, { ...base, state: setAt(st, l.path, v) }]);
    }
  }
  return cases;
}

/* ---------------------------------------------------------------- run */
const report = { id, real: null, failures: [], recovered: [], dropped: 0, cases: 0, bytes: 0 };
let base = null;
try {
  // A real save: a fresh game that has had a few moves, serialized (JSON round trip like a backup).
  const mode = meta.modes?.find((m) => m.players === 1 && m.id !== "daily")?.id || meta.modes?.[0]?.id || "solo";
  const ctx = makeCtx(mode, meta.diffs ? 1 : 0, 4242, [480, 640]);
  const s = sizeOf(ctx); ctx.W = s[0]; ctx.H = s[1];
  const inst = def.create(ctx, null);
  for (let i = 0; i < 2; i++) { inst.update && inst.update(0.016); inst.draw && inst.draw(ctx.g); }
  for (const b of ["right", "down", "a", "a"]) inst.button && inst.button(b, 0, false);
  ctx._flush();
  const st = inst.serialize ? inst.serialize() : null;
  if (st != null) {
    const json = JSON.stringify(st);
    report.bytes = json.length;
    base = { mode, diff: meta.diffs ? 1 : 0, seed: 4242, daily: false, day: null, state: JSON.parse(json), time: 30 };
    const env = cleanSave(base, meta);
    report.real = env && env.state != null ? "ok" : "rejected";
  } else report.real = "none";
  try { inst.destroy && inst.destroy(); } catch {}
} catch (e) { report.real = "error: " + (e && e.message); }

parentPort.postMessage({ real: report.real, bytes: report.bytes, sample: workerData.dump && base ? JSON.stringify(base.state).slice(0, 700) : undefined });
const cases = corpus(base);
// emit: [labels] → post those corrupted saves instead of running them (used to seed a real browser)
if (workerData.emit) {
  const want = new Set(workerData.emit);
  parentPort.postMessage({ emitted: cases.filter(([l]) => want.has(l) || want.has("*")).map(([label, save]) => ({ label, save })) });
  cases.length = 0;
}
report.total = cases.length;
for (let i = start; i < Math.min(cases.length, limit); i++) {
  const [label, save] = cases[i];
  parentPort.postMessage({ case: i, label });
  report.cases++;
  let r;
  try { r = play(save); }
  catch (e) { report.failures.push({ i, label, kind: "throw", msg: String(e && (e.stack || e.message) || e).split("\n").slice(0, 8).join(" | ") }); continue; }
  if (label === "real" && (!r.restored || r.recovered)) report.failures.push({ i, label, kind: "real-save-rejected", msg: r.reason || r.why });
  if (r.recovered) report.recovered.push({ i, label, why: r.why });
  else if (!r.restored) report.dropped++;
  if (Object.prototype.polluted || Object.prototype.prototype) report.failures.push({ i, label, kind: "prototype-polluted" });
}
parentPort.postMessage({ done: true, report });
