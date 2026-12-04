// Pixel worker: runs the per-pixel stage of a render (pipeline.js fullPass) off
// the main thread, so exporting or inspecting a 24-50 MP photo never freezes the
// page. Receives the pixels as a transferred buffer and sends them back the same
// way (no copies). Nothing leaves the device: this is a local worker.
import { fullPass } from "./pipeline.js";
import { setLut } from "./lut.js";

self.onmessage = (e) => {
  const { id, buf, w, h, recipe, opts, luts } = e.data || {};
  try {
    for (const [k, v] of luts || []) setLut(k, v);
    const img = { data: new Uint8ClampedArray(buf), width: w, height: h };
    fullPass(img, recipe, opts || {});
    self.postMessage({ id, ok: true, buf: img.data.buffer }, [img.data.buffer]);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
  }
};
