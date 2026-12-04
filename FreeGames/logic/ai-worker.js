// Shared module worker for FreeGames' computer players and solvers (see lib/worker.js).
// Message { id, mod, fn, args } → { id, result } | { id, error }. Calls workerApi[fn] of the logic module.
// Arguments are checked first (lib/safe.js checkJob: sizes, boards, levels; time / node budgets capped),
// because they come from a game's state, which may have been restored from a hand-edited save.
import { checkJob } from "../lib/safe.js";
const MODS = {
  go: () => import("./go.js"),
  hexbridge: () => import("./hexbridge.js"),
  dockhand: () => import("./dockhand.js"),
  fjord: () => import("./fjord.js"),
  lantern: () => import("./lantern.js"),
  logjam: () => import("./logjam.js"),
};

const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
self.onmessage = async (e) => {
  const d = e.data && typeof e.data === "object" ? e.data : {};
  const { id, mod, fn } = d;
  try {
    if (typeof mod !== "string" || typeof fn !== "string" || !has(MODS, mod)) throw new Error("unknown module");
    const args = checkJob(mod, fn, d.args);
    const m = await MODS[mod]();
    const f = has(m.workerApi, fn) ? m.workerApi[fn] : null;
    if (typeof f !== "function") throw new Error("unknown function");
    self.postMessage({ id, result: await f(...args) });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
