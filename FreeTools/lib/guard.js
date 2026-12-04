// Safety helpers shared by FreeTools' parsers and tools (round 8 security pass).
//  - ownGet / ownSet: read and write object keys without ever touching the prototype, so keys
//    like "__proto__" or "constructor" from a file stay ordinary data (no prototype pollution).
//  - inflateCapped: deflate / gzip decompression that stops at a size limit (no decompression bombs).
//  - regexScan: the matching loop used by the regex tools, with match and size caps.
//  - offThread: runs a lib function in a worker that is stopped after a time limit, so a pattern
//    that backtracks for ages (like (a+)+$) or a hostile file can't freeze the page.
// No DOM and no network here. Tested in tests/security.test.mjs.

/* ------------------------------------------------------------- object keys */
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const ownGet = (o, k) => (o != null && hasOwn(o, k) ? o[k] : undefined);
export const ownSet = (o, k, v) => { Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); return v; };

/* ------------------------------------------------------- capped inflating */
export class TooBigError extends Error {
  constructor(what = "This data", max = 0) { super(`${what} unpacks to more than ${fmtSize(max)}, which is too big to open safely here.`); this.name = "TooBigError"; this.code = "TOO_BIG"; }
}
const fmtSize = (n) => (n >= 1 << 30 ? (n / (1 << 30)).toFixed(n % (1 << 30) ? 1 : 0) + " GB" : n >= 1 << 20 ? Math.round(n / (1 << 20)) + " MB" : n >= 1024 ? Math.round(n / 1024) + " KB" : n + " bytes");
// Pipes `bytes` through a DecompressionStream of `format` and gives up as soon as the output passes `max` bytes.
// `lenient` keeps what was decoded before a stream error (PDF streams often have trailing junk).
export async function inflateCapped(bytes, format, max, { what, lenient = false } = {}) {
  const ds = new DecompressionStream(format);
  const w = ds.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  const r = ds.readable.getReader();
  const chunks = []; let total = 0;
  try {
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      total += value.length;
      if (total > max) { r.cancel().catch(() => {}); throw new TooBigError(what, max); }
      chunks.push(value);
    }
  } catch (e) { if (e instanceof TooBigError || !lenient) throw e; }
  const out = new Uint8Array(total); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/* ----------------------------------------------------------------- regex */
// All matches of a user pattern in `t` (at most `max`), plus an optional replacement. Plain data only,
// so it can cross to a worker: { matches: [{ i, m: [whole, ...groups], g: {name: value} | null }], more, replaced }.
export function regexScan(p, f = "", t = "", { max = 1000, rep = null, skipEmpty = false } = {}) {
  const flags = String(f).replace(/[^dgimsuyv]/g, "");
  const re = new RegExp(p, flags.includes("g") ? flags : flags + "g");
  const s = String(t), matches = [];
  let more = false, m;
  while ((m = re.exec(s))) {
    if (m[0] === "") { re.lastIndex++; if (skipEmpty) continue; }
    if (matches.length >= max) { more = true; break; }
    matches.push({ i: m.index, m: [...m].map((x) => (x === undefined ? null : x)), g: m.groups ? { ...m.groups } : null });
    if (!flags.includes("g")) break;
  }
  const replaced = rep != null && rep !== "" ? s.replace(new RegExp(p, flags), rep) : null;
  return { matches, more, replaced };
}

/* -------------------------------------------------------------- off-thread */
// offThread("./jsontools.js", "validateSchema", [schema, data], { timeout, key }) → Promise of the result.
// The module path is relative to this folder and must be listed in offthread-worker.js. A call with the
// same `key` as one still running stops the older one (only the latest input matters while typing).
// Where workers can't start (very old browsers), the function runs here instead, without the time limit.
export class SlowError extends Error {
  constructor(ms) { super(`Stopped after ${(ms / 1000).toFixed(1)} s: this takes too long. A pattern with nested repeats like (a+)+ can backtrack for ages; make it more specific.`); this.name = "SlowError"; this.code = "SLOW"; }
}
const lanes = new Map(); // key → { worker, busy: { reject, timer } | null }
let seq = 0;
const WORKER_URL = new URL("./offthread-worker.js", import.meta.url);
async function spawn() {
  if (typeof Worker === "function") return new Worker(WORKER_URL, { type: "module" });
  if (typeof process === "object" && process.versions && process.versions.node) {
    const { Worker: NodeWorker } = await import("node:worker_threads");
    return new NodeWorker(WORKER_URL);
  }
  throw new Error("no workers");
}
const onMsg = (w, f) => (w.addEventListener ? w.addEventListener("message", (e) => f(e.data)) : w.on("message", f));
const onErr = (w, f) => (w.addEventListener ? w.addEventListener("error", (e) => { e.preventDefault?.(); f(e.message || "Worker error"); }) : w.on("error", (e) => f(e.message)));
function kill(lane) { try { lane.worker.terminate(); } catch {} lane.worker = null; lane.waiting.clear(); }
const supersededError = () => Object.assign(new Error("Superseded"), { code: "SUPERSEDED" });
export async function offThread(mod, fn, args = [], { timeout = 1500, key = mod + "#" + fn } = {}) {
  let lane = lanes.get(key);
  if (!lane) { lane = { worker: null, spawning: null, busy: null, latest: 0, waiting: new Map() }; lanes.set(key, lane); }
  const id = ++seq;
  lane.latest = id;
  if (lane.busy) { const b = lane.busy; lane.busy = null; clearTimeout(b.timer); if (lane.worker) kill(lane); b.reject(supersededError()); }
  if (!lane.worker) {
    lane.spawning = lane.spawning || spawn().then((w) => {
      lane.worker = w;
      onMsg(w, (d) => { const cb = lane.waiting.get(d.id); if (!cb) return; lane.waiting.delete(d.id); cb(d); });
      onErr(w, (msg) => { if (lane.worker !== w) return; const cbs = [...lane.waiting.values()]; kill(lane); for (const cb of cbs) cb({ ok: false, error: msg }); });
      if (typeof w.unref === "function") w.unref(); // Node tests: an idle worker never keeps the process alive
      return w;
    }, () => null).finally(() => { lane.spawning = null; });
    const w = await lane.spawning;
    if (!w) { const m = await import(new URL(mod, import.meta.url).href); return m[fn](...args); }
    if (lane.latest !== id) throw supersededError();
    if (!lane.worker) return offThread(mod, fn, args, { timeout, key });
  }
  const w = lane.worker;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { if (lane.busy && lane.busy.id === id) { lane.busy = null; kill(lane); reject(new SlowError(timeout)); } }, timeout);
    lane.busy = { id, reject, timer };
    lane.waiting.set(id, (d) => {
      clearTimeout(timer);
      if (lane.busy && lane.busy.id === id) lane.busy = null;
      if (d.ok) resolve(d.value); else reject(new Error(d.error));
    });
    w.postMessage({ id, mod, fn, args });
  });
}
// True for the rejection of a call that a newer call with the same key replaced (callers just ignore it).
export const superseded = (e) => !!(e && e.code === "SUPERSEDED");
