// The volume limit for every other sound FreeMusic makes (party decks, sleep
// sounds, the metronome and tone generator, studio playback, the synth and
// drum machine, ringtone preview). Connect to safeOut(ctx) instead of
// ctx.destination: a hard clipper keeps the signal within full scale and a
// gain after it holds it to the hearing-safety limit (Settings → FreeMusic →
// Volume limit), updated live when the limit changes.
import { store } from "./store.js";
import { clipCurve } from "./graphmath.js";

const outs = new Map(); // ctx -> { input, cap }
const capNow = () => { const c = +store.get("volumeCap", 1); return c > 0 && c < 1 ? c : 1; };

export function safeOut(ctx) {
  let o = outs.get(ctx);
  if (o) return o.input;
  const input = ctx.createGain();
  const clip = ctx.createWaveShaper();
  clip.curve = clipCurve();
  clip.oversample = "none";
  const cap = ctx.createGain();
  cap.gain.value = capNow();
  input.connect(clip);
  clip.connect(cap);
  cap.connect(ctx.destination);
  o = { input, cap };
  outs.set(ctx, o);
  if (ctx.addEventListener) ctx.addEventListener("statechange", () => { if (ctx.state === "closed") outs.delete(ctx); });
  return input;
}
store.on("volumeCap", () => {
  const v = capNow();
  for (const [ctx, o] of outs) { try { o.cap.gain.setTargetAtTime(v, ctx.currentTime, 0.03); } catch { o.cap.gain.value = v; } }
});
