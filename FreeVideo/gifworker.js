// Encodes an animated GIF off the main thread (module worker).
import { encodeGIF } from "./gif.js";
self.onmessage = (e) => {
  const { frames, width, height, delayCs } = e.data;
  try {
    const out = encodeGIF(frames, width, height, { delayCs });
    self.postMessage({ ok: true, bytes: out }, [out.buffer]);
  } catch (err) { self.postMessage({ ok: false, error: String(err && err.message || err) }); }
};
