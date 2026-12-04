// Shared module worker for FreeGames' computer players and solvers (see lib/worker.js).
// Message { id, mod, fn, args } → { id, result } | { id, error }. Calls workerApi[fn] of the logic module.
const MODS = {
  go: () => import("./go.js"),
  hexbridge: () => import("./hexbridge.js"),
  dockhand: () => import("./dockhand.js"),
  fjord: () => import("./fjord.js"),
  lantern: () => import("./lantern.js"),
  logjam: () => import("./logjam.js"),
};

self.onmessage = async (e) => {
  const { id, mod, fn, args } = e.data || {};
  try {
    const load = MODS[mod];
    if (!load) throw new Error("unknown module " + mod);
    const m = await load();
    const f = m.workerApi && m.workerApi[fn];
    if (typeof f !== "function") throw new Error("unknown function " + mod + "." + fn);
    self.postMessage({ id, result: await f(...(args || [])) });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
