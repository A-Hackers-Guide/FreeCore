// Client for the pixel worker (pixelworker.js). Each "lane" is its own worker,
// so a long export never blocks the editor's zoomed preview, and a lane can be
// cancelled (the worker is simply terminated and recreated on the next job).
// runPixels resolves to the processed Uint8ClampedArray, or null when module
// workers aren't available here (the caller then runs the same code inline).
import { getLut } from "./lut.js";

const lanes = new Map(); // name → { worker, pending: Map(id → { res, rej }) }
let broken = typeof Worker === "undefined";
let seq = 0;

function lane(name) {
  if (broken) return null;
  let L = lanes.get(name);
  if (L) return L;
  let worker;
  try { worker = new Worker(new URL("./pixelworker.js", import.meta.url), { type: "module" }); }
  catch { broken = true; return null; }
  L = { worker, pending: new Map() };
  worker.onmessage = (e) => {
    const m = e.data || {}, p = L.pending.get(m.id);
    if (!p) return;
    L.pending.delete(m.id);
    if (m.ok) p.res(new Uint8ClampedArray(m.buf)); else p.rej(new Error(m.error || "Pixel worker failed"));
  };
  worker.onerror = (e) => {
    // a module worker that can't load (old browser) → run inline from now on
    e.preventDefault && e.preventDefault();
    broken = true;
    for (const p of L.pending.values()) p.res(null);
    L.pending.clear();
    worker.terminate();
    lanes.delete(name);
  };
  lanes.set(name, L);
  return L;
}

export const workersAvailable = () => !broken;

// img: ImageData (its buffer is transferred: don't use it afterwards).
export function runPixels(img, recipe, opts = {}, laneName = "main") {
  const L = lane(laneName);
  if (!L) return Promise.resolve(null);
  const id = ++seq;
  const luts = [];
  if (recipe && recipe.lut) { const l = getLut(recipe.lut.id); if (l) luts.push([recipe.lut.id, l]); }
  return new Promise((res, rej) => {
    L.pending.set(id, { res, rej });
    try { L.worker.postMessage({ id, buf: img.data.buffer, w: img.width, h: img.height, recipe, opts, luts }, [img.data.buffer]); }
    catch (err) { L.pending.delete(id); rej(err); }
  });
}

// Stops whatever a lane is doing; its pending jobs reject with { cancelled: true }.
export function cancelLane(name) {
  const L = lanes.get(name);
  if (!L) return;
  L.worker.terminate();
  for (const p of L.pending.values()) p.rej(Object.assign(new Error("cancelled"), { cancelled: true }));
  L.pending.clear();
  lanes.delete(name);
}
export function dropWorkers() { for (const k of [...lanes.keys()]) cancelLane(k); }
