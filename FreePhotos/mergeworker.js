// Runs mergemath.js off the main thread so the page stays responsive while
// blending several full-size photos. Message: { id, mode, imgs: [{ data, width, height }], opts }.
import { fuseExposures, focusStack, stackFrames, alignOffset, shiftImage, greyOf } from "./mergemath.js";

// Downscaled grey copy for alignment (nearest sample, fast).
function smallGrey(img, maxSide) {
  const k = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(img.width - 1, Math.floor(x / k)), sy = Math.min(img.height - 1, Math.floor(y / k));
    const i = (y * w + x) * 4, j = (sy * img.width + sx) * 4;
    d[i] = img.data[j]; d[i + 1] = img.data[j + 1]; d[i + 2] = img.data[j + 2]; d[i + 3] = 255;
  }
  return { g: greyOf({ data: d, width: w, height: h }), w, h, k };
}

export function runMerge({ mode, imgs, opts = {} }, progress = () => {}) {
  let list = imgs;
  const offsets = [];
  if (opts.align && list.length > 1) {
    const ref = smallGrey(list[0], 640);
    list = list.map((im, i) => {
      if (!i) { offsets.push([0, 0]); return im; }
      const s = smallGrey(im, 640);
      const [dx, dy] = alignOffset(ref.g, s.g, ref.w, ref.h, 48);
      const fx = Math.round(dx / ref.k), fy = Math.round(dy / ref.k);
      offsets.push([fx, fy]);
      progress((i / list.length) * 0.3);
      return shiftImage(im, fx, fy);
    });
  }
  progress(0.35);
  let out;
  if (mode === "hdr") out = fuseExposures(list, { wc: opts.wc ?? 1, ws: opts.ws ?? 1, we: opts.we ?? 1 });
  else if (mode === "focus") out = focusStack(list, { power: opts.power ?? 4 });
  else out = stackFrames(list, { long: "mean", trails: "max", clean: "median", dark: "min" }[mode] || "mean");
  progress(1);
  return { out, offsets };
}

if (typeof self !== "undefined" && typeof window === "undefined" && typeof self.postMessage === "function") {
  self.onmessage = (e) => {
    const { id } = e.data;
    try {
      const { out, offsets } = runMerge(e.data, (p) => self.postMessage({ id, progress: p }));
      self.postMessage({ id, out, offsets }, [out.data.buffer]);
    } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
  };
}
