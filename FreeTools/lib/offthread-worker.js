// Worker for guard.js offThread(): runs one exported function of an allowed FreeTools lib module and
// posts back { id, ok, value | error }. The page stops this worker when a call takes too long.
// Works as a browser module worker and as a Node worker thread (for the tests).
export {}; // an ES module (top-level await below)
const ALLOWED = new Set(["./guard.js", "./text.js", "./text3.js", "./recipe.js", "./q5.js", "./jsontools.js"]);
const node = typeof self === "undefined" || typeof self.postMessage !== "function";
const port = node ? (await import("node:worker_threads")).parentPort : self;
const send = (m) => port.postMessage(m);
const handle = async ({ id, mod, fn, args }) => {
  try {
    if (!ALLOWED.has(mod)) throw new Error("Not allowed: " + mod);
    const m = await import(mod);
    if (typeof m[fn] !== "function") throw new Error("No function " + fn);
    send({ id, ok: true, value: await m[fn](...(args || [])) });
  } catch (e) { send({ id, ok: false, error: String((e && e.message) || e) }); }
};
if (node) port.on("message", handle); else port.addEventListener("message", (e) => handle(e.data));
