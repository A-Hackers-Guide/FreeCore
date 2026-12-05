// Kokoro text-to-speech worker for core/voice.js (same-origin module worker,
// so `worker-src 'self'` is enough). Text arrives by postMessage and audio goes
// back the same way: nothing here talks to the network except the model files
// (Cache Storage first, huggingface.co if missing) and our own vendor folder.
//
// in:  { t: "init", dtype, device }               -> { t: "ready", device, dtype, ms } | { t: "error", msg }
//      { t: "synth", id, text, voice, speed }     -> { t: "audio", id, pcm: Float32Array, sr, ms } | { t: "error", id, msg }
//      { t: "drop", ids }                         forget queued jobs that haven't started
import { KokoroTTS, env } from "./vendor/kokoro/kokoro.web.js";

const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
env.wasmPaths = new URL("./vendor/kokoro/", import.meta.url).href;

let tts = null;
let loading = null;
const queue = [];
let busy = false;

async function init({ dtype = "q8", device = "wasm" }) {
  if (tts) return { device: tts._fcDevice, dtype: tts._fcDtype, ms: 0 };
  if (!loading) {
    loading = (async () => {
      const t0 = performance.now();
      const m = await KokoroTTS.from_pretrained(MODEL, { dtype, device, progress_callback: null });
      m._fcDevice = device; m._fcDtype = dtype;
      if (device === "webgpu") {
        // Some GPUs/drivers (seen: AMD GCN 4 on Windows) return garbage from this model on WebGPU.
        // Check a short sample before trusting it; voice.js falls back to WASM on this error.
        const out = await m.generate("Hello there, how are you?", { voice: "af_heart" });
        let peak = 0, bad = 0;
        for (const v of out.audio) { if (v !== v) bad++; else if (Math.abs(v) > peak) peak = Math.abs(v); }
        if (bad || peak > 1.5 || peak < 0.01) throw new Error("webgpu-bad-output");
      }
      tts = m;
      return { device, dtype, ms: Math.round(performance.now() - t0) };
    })().catch((e) => { loading = null; throw e; });
  }
  return loading;
}

async function pump() {
  if (busy) return;
  busy = true;
  try {
    while (queue.length) {
      const job = queue.shift();
      try {
        if (!tts) throw new Error("not initialised");
        const t0 = performance.now();
        const out = await tts.generate(job.text, { voice: job.voice, speed: job.speed || 1 });
        const pcm = out.audio instanceof Float32Array ? out.audio : new Float32Array(out.audio);
        self.postMessage({ t: "audio", id: job.id, pcm, sr: out.sampling_rate || 24000, ms: performance.now() - t0 }, [pcm.buffer]);
      } catch (e) {
        self.postMessage({ t: "error", id: job.id, msg: String((e && e.message) || e) });
      }
    }
  } finally { busy = false; }
}

self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.t === "init") {
    try { self.postMessage({ t: "ready", ...(await init(m)) }); }
    catch (err) { self.postMessage({ t: "error", msg: String((err && err.message) || err) }); }
  } else if (m.t === "synth") {
    if (typeof m.text !== "string" || !m.text.trim()) { self.postMessage({ t: "audio", id: m.id, pcm: new Float32Array(0), sr: 24000, ms: 0 }); return; }
    queue.push({ id: m.id, text: m.text.slice(0, 2000), voice: String(m.voice), speed: Number(m.speed) || 1 });
    pump();
  } else if (m.t === "drop") {
    const ids = new Set(m.ids || []);
    for (let i = queue.length - 1; i >= 0; i--) if (!m.ids || ids.has(queue[i].id)) queue.splice(i, 1);
  }
};
