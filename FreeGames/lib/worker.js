// Off-main-thread computer players and solvers for FreeGames.
//   const r = await compute("go", "aiMove", [n, handicap, moves, seed, level, opts]);
// Runs `workerApi[fn](...args)` of logic/<mod>.js inside one shared module worker
// (logic/ai-worker.js), so a long think never freezes the board. Arguments and results
// must be plain data (numbers, arrays, typed arrays, plain objects).
// If workers are unavailable (or the worker fails to start) the same function runs on the
// main thread after a frame, so games keep working everywhere.
// cancelCompute() terminates a running job (used when a game is closed or restarted):
// pending promises resolve to `undefined`, which callers treat as "stale, ignore".
// Arguments are checked (lib/safe.js checkJob) on both paths, and a job that runs past its
// timeout is terminated and resolves to `undefined`: it is never re-run on the main thread,
// where an unbounded search would freeze the page.
import { checkJob } from "./safe.js";

const MODS = {
  go: () => import("../logic/go.js"),
  hexbridge: () => import("../logic/hexbridge.js"),
  dockhand: () => import("../logic/dockhand.js"),
  fjord: () => import("../logic/fjord.js"),
  lantern: () => import("../logic/lantern.js"),
  logjam: () => import("../logic/logjam.js"),
};

let worker = null, seq = 0, broken = typeof Worker === "undefined";
const pending = new Map();

function getWorker() {
  if (broken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("../logic/ai-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => {
      const { id, result, error } = e.data || {};
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      clearTimeout(p.timer);
      if (error) p.fallback(); else p.resolve(result);
    };
    worker.onerror = (e) => {
      // A module worker that fails to load (old browser, file://) → run everything inline from now on.
      if (e && e.preventDefault) e.preventDefault();
      broken = true;
      const jobs = [...pending.values()];
      pending.clear();
      try { worker.terminate(); } catch {}
      worker = null;
      for (const p of jobs) { clearTimeout(p.timer); p.fallback(); }
    };
  } catch { broken = true; worker = null; }
  return worker;
}

async function inline(mod, fn, args) {
  const m = await MODS[mod]();
  await new Promise((r) => setTimeout(r, 16)); // let the "thinking" frame paint first
  return m.workerApi[fn](...checkJob(mod, fn, args));
}

export function compute(mod, fn, args = [], { timeout = 20000 } = {}) {
  if (!Object.prototype.hasOwnProperty.call(MODS, mod)) return Promise.reject(new Error("unknown module " + mod));
  // bad arguments (a corrupted position): resolve as "no answer", like a cancelled job
  try { checkJob(mod, fn, args); } catch (e) { console.warn("FreeGames: refused a computer-player job", mod, fn, e.message); return Promise.resolve(undefined); }
  const w = getWorker();
  if (!w) return inline(mod, fn, args).catch(() => undefined);
  return new Promise((resolve) => {
    const id = ++seq;
    const fallback = () => { inline(mod, fn, args).then(resolve, () => resolve(undefined)); };
    const timer = setTimeout(() => { if (pending.has(id)) cancelCompute(); }, timeout); // resolves undefined; never re-run inline
    pending.set(id, { resolve, fallback, timer });
    try { w.postMessage({ id, mod, fn, args }); } catch { pending.delete(id); clearTimeout(timer); fallback(); }
  });
}

// Stop whatever the worker is doing (the next compute() starts a fresh worker).
export function cancelCompute() {
  if (worker) { try { worker.terminate(); } catch {} worker = null; }
  for (const p of pending.values()) { clearTimeout(p.timer); p.resolve(undefined); }
  pending.clear();
}

export const computeBusy = () => pending.size > 0;
