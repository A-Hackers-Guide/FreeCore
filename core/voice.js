// FreeCore voice: realistic text-to-speech that runs on this device.
//
// Engines, best first:
//   kokoro  Kokoro-82M (Apache-2.0) through kokoro-js + onnxruntime-web in a same-origin
//           worker (core/voice-worker.js). 28 natural English voices (American + British).
//           The model (~92 MB, q8) and each voice (0.5 MB) download once from huggingface.co
//           into Cache Storage (resumable, with progress); after that it works offline.
//   system  The browser's speechSynthesis voices. Only voices that run on the device
//           (localService) are listed unless setVoiceOptions({ onlineSystemVoices: true }):
//           Edge "Natural"/"Online" and Chrome "Google ..." voices send the text to a server.
//
// The text never leaves the device: only model files are downloaded, and the worker gets
// the text by postMessage. See core/README.md "Voice" for the API.
import { splitIntoSegments, normalizeForSpeech, chunkForSynthesis, estimateWordTimes } from "./voice-text.js";
import { bleepSegments, bleepPcm, cleanMode } from "./clean.js";

export { splitIntoSegments, normalizeForSpeech };

// Marker part for a bleeped word (never sent to an engine).
const BLEEP = "\u0007bleep";

/* ------------------------------------------------------------------ catalogue */

const REPO = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/";
// Bytes per file (for progress when the server doesn't say, and for sizes in the picker).
const MODEL_FILES = {
  q8: { path: "onnx/model_quantized.onnx", bytes: 92361116 },
  fp16: { path: "onnx/model_fp16.onnx", bytes: 163234740 },
  fp32: { path: "onnx/model.onnx", bytes: 325532387 },
};
const SMALL_FILES = [["config.json", 44], ["tokenizer.json", 3497], ["tokenizer_config.json", 113]];
const VOICE_BYTES = 524288;
const MODEL_CACHE = "transformers-cache"; // where transformers.js looks (keys are the huggingface.co URLs)
const VOICE_CACHE = "kokoro-voices"; // where kokoro-js looks
const PART_CACHE = "freecore-voice-parts"; // unfinished downloads, in 4 MB parts
const PART = 4 * 1024 * 1024;

// [id, name, gender, accent, grade]; grades are the Kokoro authors' (A best).
const KOKORO = [
  ["af_heart", "Heart", "female", "American", "A"], ["af_bella", "Bella", "female", "American", "A-"], ["af_nicole", "Nicole", "female", "American", "B-"],
  ["af_aoede", "Aoede", "female", "American", "C+"], ["af_kore", "Kore", "female", "American", "C+"], ["af_sarah", "Sarah", "female", "American", "C+"],
  ["af_alloy", "Alloy", "female", "American", "C"], ["af_nova", "Nova", "female", "American", "C"], ["af_sky", "Sky", "female", "American", "C-"],
  ["af_jessica", "Jessica", "female", "American", "D"], ["af_river", "River", "female", "American", "D"],
  ["am_fenrir", "Fenrir", "male", "American", "C+"], ["am_michael", "Michael", "male", "American", "C+"], ["am_puck", "Puck", "male", "American", "C+"],
  ["am_echo", "Echo", "male", "American", "D"], ["am_eric", "Eric", "male", "American", "D"], ["am_liam", "Liam", "male", "American", "D"],
  ["am_onyx", "Onyx", "male", "American", "D"], ["am_santa", "Santa", "male", "American", "D-"], ["am_adam", "Adam", "male", "American", "F+"],
  ["bf_emma", "Emma", "female", "British", "B-"], ["bf_isabella", "Isabella", "female", "British", "C"], ["bf_alice", "Alice", "female", "British", "D"], ["bf_lily", "Lily", "female", "British", "D"],
  ["bm_george", "George", "male", "British", "C"], ["bm_fable", "Fable", "male", "British", "C"], ["bm_lewis", "Lewis", "male", "British", "D+"], ["bm_daniel", "Daniel", "male", "British", "D"],
];
const RECOMMENDED = new Set(["af_heart", "af_bella", "am_michael", "am_fenrir", "bf_emma", "bm_george"]);
const NOTES = { af_heart: "Warm, the most natural", af_bella: "Bright and expressive", af_nicole: "Soft, close (ASMR-like)", am_michael: "Calm, clear", am_fenrir: "Deep", am_puck: "Lively",
  bf_emma: "Clear British", bm_george: "Classic British narrator", bm_fable: "Storyteller", am_santa: "Jolly (novelty)" };

export const DEFAULT_VOICE = "kokoro:af_heart";

/* ------------------------------------------------------------------ options */

const PREFS_KEY = "freecore.voice";
const hasLS = () => { try { return typeof localStorage !== "undefined" && !!localStorage; } catch { return false; } };
function prefs() { try { return (hasLS() && JSON.parse(localStorage.getItem(PREFS_KEY) || "{}")) || {}; } catch { return {}; } }
function savePrefs(p) { try { hasLS() && localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {} }

/**
 * Suite-wide voice options (saved in localStorage "freecore.voice"):
 *  { device: "auto" | "wasm" | "webgpu", onlineSystemVoices: false, workers: 0 (auto) | 1..4, autoFallback: true }
 */
export function setVoiceOptions(o = {}) {
  const p = prefs();
  for (const k of ["device", "onlineSystemVoices", "workers", "autoFallback"]) if (k in o) p[k] = o[k];
  if ("device" in o && p.rtf) delete p.rtf.webgpuOk; // a new choice gets a new check
  savePrefs(p);
  if ("device" in o || "workers" in o) kokoro.reset();
  return voiceOptions();
}
export function voiceOptions() {
  const p = prefs();
  return { device: p.device || "auto", onlineSystemVoices: !!p.onlineSystemVoices, workers: p.workers | 0, autoFallback: p.autoFallback !== false, rtf: p.rtf || null, lastVoice: p.lastVoice || null };
}

/* ------------------------------------------------------------------ voice list */

const engineOf = (id) => String(id || "").split(":")[0];
const keyOf = (id) => String(id || "").slice(String(id || "").indexOf(":") + 1);

async function cacheHas(cacheName, url) {
  try { if (typeof caches === "undefined") return false; const c = await caches.open(cacheName); return !!(await c.match(url)); } catch { return false; }
}
function modelPlan() {
  // Which model file the current device setting needs. WebGPU runs fp32 (q8 is slow and less exact there).
  return kokoro.plan();
}
async function modelReady() {
  const plan = modelPlan();
  const files = [...SMALL_FILES.map(([p]) => p), MODEL_FILES[plan.dtype].path];
  for (const f of files) if (!(await cacheHas(MODEL_CACHE, REPO + f))) return false;
  return true;
}

function systemVoices() {
  const ss = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;
  if (!ss) return Promise.resolve([]);
  const now = ss.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((res) => {
    let done = false;
    const fin = () => { if (done) return; done = true; try { ss.removeEventListener("voiceschanged", fin); } catch {} res(ss.getVoices()); };
    try { ss.addEventListener("voiceschanged", fin); } catch {}
    setTimeout(fin, 1200);
  });
}
const ONLINE_NAME = /\b(online|natural|neural|google|cloud|wavenet|polly)\b/i;
function guessGender(name) {
  const n = String(name).toLowerCase();
  if (/\b(female|woman|zira|aria|jenny|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|catherine|libby|sonia|michelle|ava|allison|kate|serena|salli|joanna|emma|olivia|linda|heera|helena|hedda|elsa|paulina|sabina|haruka|huihui|yaoyao|xiaoxiao|denise|julie|amelie|katja|elena|laura|lucia|monica|paola|alice|luciana|nora|zuzana|ingrid|sara|anna|yuna|heami)\b/.test(n)) return "female";
  if (/\b(male|man|david|mark|george|james|richard|ravi|daniel|alex|fred|tom|oliver|thomas|arthur|guy|ryan|christopher|eric|brian|stefan|paul|hans|pablo|raul|jorge|diego|claude|henri|ivan|pavel|kangkang|yunxi|ichiro|luca|cosimo|rishi|aaron|gordon|lee|reed|rocko|grandpa|ralph|bruce)\b/.test(n)) return "male";
  return "unknown";
}
function accentOf(lang) {
  const map = { "en-us": "American", "en-gb": "British", "en-au": "Australian", "en-ca": "Canadian", "en-in": "Indian", "en-ie": "Irish", "en-nz": "New Zealand", "en-za": "South African", "en-sg": "Singaporean" };
  const l = String(lang || "").toLowerCase().replace("_", "-");
  if (map[l]) return map[l];
  try { const dn = new Intl.DisplayNames(["en"], { type: "region" }); const r = l.split("-")[1]; return r ? dn.of(r.toUpperCase()) : ""; } catch { return ""; }
}

/**
 * All voices: [{ id, name, engine, lang, gender, accent, quality, sizeMB, ready, recommended, grade?, note?, online? }]
 * sizeMB is what still has to be downloaded for this voice (0 when ready); totalMB is the full size.
 */
export async function listVoices({ online } = {}) {
  const out = [];
  const plan = modelPlan();
  const mReady = await modelReady();
  const modelMB = MODEL_FILES[plan.dtype].bytes / 1e6;
  for (const [k, name, gender, accent, grade] of KOKORO) {
    const vReady = await cacheHas(VOICE_CACHE, REPO + "voices/" + k + ".bin");
    const ready = mReady && vReady;
    out.push({ id: "kokoro:" + k, name, engine: "kokoro", lang: k[0] === "b" ? "en-GB" : "en-US", gender, accent, quality: "neural",
      sizeMB: ready ? 0 : +((mReady ? 0 : modelMB) + (vReady ? 0 : VOICE_BYTES / 1e6)).toFixed(1), totalMB: +(modelMB + VOICE_BYTES / 1e6).toFixed(1),
      ready, recommended: RECOMMENDED.has(k), grade, note: NOTES[k] || "" });
  }
  const allowOnline = online ?? voiceOptions().onlineSystemVoices;
  for (const v of await systemVoices()) {
    const isOnline = v.localService === false || (ONLINE_NAME.test(v.name) && v.localService !== true);
    if (isOnline && !allowOnline) continue;
    out.push({ id: "system:" + v.voiceURI, name: v.name.replace(/^Microsoft\s+/, "").replace(/\s+-\s+.*$/, "") + (isOnline ? " (online)" : ""), engine: "system", lang: v.lang, gender: guessGender(v.name),
      accent: accentOf(v.lang), quality: isOnline ? "neural" : "standard", sizeMB: 0, totalMB: 0, ready: true, recommended: false, online: isOnline, default: !!v.default });
  }
  return out;
}

/* ------------------------------------------------------------------ downloads */

/**
 * Download one file into `cacheName` under `url`, resumably: finished 4 MB parts are kept in
 * Cache Storage, so a dropped connection or a closed tab continues where it stopped.
 */
async function download(url, cacheName, expectBytes, onBytes, signal) {
  const cache = await caches.open(cacheName);
  if (await cache.match(url)) { onBytes(expectBytes, expectBytes); return; }
  const parts = await caches.open(PART_CACHE);
  const total0 = expectBytes;
  if (expectBytes < PART) {
    const res = await fetch(url, { signal, credentials: "omit" });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const buf = await res.arrayBuffer();
    await cache.put(url, new Response(buf, { headers: { "content-type": res.headers.get("content-type") || "application/octet-stream", "content-length": String(buf.byteLength) } }));
    onBytes(buf.byteLength, buf.byteLength);
    return;
  }
  let total = total0;
  const blobs = [];
  let have = 0;
  for (let i = 0; i * PART < total; i++) {
    const key = partKey(url, i);
    let hit = await parts.match(key);
    if (!hit) {
      const start = i * PART, end = Math.min(total, start + PART) - 1;
      let res, tries = 0;
      for (;;) {
        try {
          res = await fetch(url, { signal, credentials: "omit", cache: "no-store", headers: { Range: `bytes=${start}-${end}` } });
          if (res.status === 206 || res.status === 200) break;
          throw new Error(`Download failed (${res.status})`);
        } catch (e) {
          if (signal && signal.aborted) throw e;
          if (++tries >= 4) throw e;
          await new Promise((r) => setTimeout(r, 800 * tries));
        }
      }
      const cr = res.headers.get("content-range");
      const m = cr && cr.match(/\/(\d+)$/);
      if (m) total = +m[1];
      if (res.status === 200) {
        // No range support: take the whole file in one go.
        const buf = await res.arrayBuffer();
        await cache.put(url, new Response(buf, { headers: { "content-type": "application/octet-stream", "content-length": String(buf.byteLength) } }));
        onBytes(buf.byteLength, buf.byteLength);
        return;
      }
      const buf = await res.arrayBuffer();
      const got = cr && cr.match(/bytes (\d+)-(\d+)\//);
      if (!got || +got[1] !== start || buf.byteLength !== +got[2] - +got[1] + 1) throw new Error("Download failed (bad range answer)");
      await parts.put(key, new Response(buf, { headers: { "content-length": String(buf.byteLength), "x-total": String(total) } }));
      hit = await parts.match(key);
    }
    const b = await hit.blob();
    blobs.push(b);
    have += b.size;
    onBytes(have, total);
  }
  const whole = new Blob(blobs, { type: "application/octet-stream" });
  if (whole.size !== total) { for (let i = 0; i < blobs.length; i++) await parts.delete(partKey(url, i)); throw new Error("Download failed (size mismatch), please try again"); }
  await cache.put(url, new Response(whole, { headers: { "content-type": "application/octet-stream", "content-length": String(whole.size) } }));
  for (let i = 0; i < blobs.length; i++) await parts.delete(partKey(url, i));
}

// Cache Storage ignores #fragments, so each part gets its own made-up URL.
const partKey = (url, i) => `https://freecore-voice.invalid/part/${i}?of=${encodeURIComponent(url)}`;
const pendingDownloads = new Map();
async function ensureFiles(files, onProgress, signal) {
  // files: [{ url, cache, bytes }]
  const missing = [];
  for (const f of files) if (!(await cacheHas(f.cache, f.url))) missing.push(f);
  if (!missing.length) { onProgress && onProgress(1); return; }
  const totalBytes = missing.reduce((s, f) => s + f.bytes, 0);
  const done = new Map();
  const report = () => { if (onProgress) onProgress(Math.min(0.999, [...done.values()].reduce((s, x) => s + x, 0) / totalBytes)); };
  for (const f of missing) {
    let p = pendingDownloads.get(f.url);
    if (!p) {
      const listeners = new Set();
      p = download(f.url, f.cache, f.bytes, (have) => { for (const l of listeners) l(have); }, signal).finally(() => pendingDownloads.delete(f.url));
      p.listeners = listeners;
      pendingDownloads.set(f.url, p);
    }
    const l = (have) => { done.set(f.url, Math.min(have, f.bytes)); report(); };
    p.listeners.add(l);
    try { await p; } finally { p.listeners.delete(l); }
    done.set(f.url, f.bytes); report();
  }
  onProgress && onProgress(1);
}

/** Bytes used by downloaded voice files (model, voices, unfinished parts). */
export async function voiceStorage() {
  let bytes = 0, files = 0;
  if (typeof caches === "undefined") return { bytes, files };
  for (const name of [MODEL_CACHE, VOICE_CACHE, PART_CACHE]) {
    try {
      if (!(await caches.has(name))) continue;
      const c = await caches.open(name);
      for (const req of await c.keys()) {
        if (name === MODEL_CACHE && !req.url.startsWith(REPO)) continue;
        const r = await c.match(req);
        const n = +(r && r.headers.get("content-length")) || 0;
        bytes += n; files++;
      }
    } catch {}
  }
  return { bytes, files };
}

/** Remove every downloaded Kokoro file (model, voices, unfinished downloads). */
export async function deleteDownloadedVoices() {
  kokoro.reset();
  audioCache.clear();
  if (typeof caches === "undefined") return;
  await caches.delete(VOICE_CACHE).catch(() => {});
  await caches.delete(PART_CACHE).catch(() => {});
  try {
    if (await caches.has(MODEL_CACHE)) {
      const c = await caches.open(MODEL_CACHE);
      for (const req of await c.keys()) if (req.url.startsWith(REPO)) await c.delete(req);
      if (!(await c.keys()).length) await caches.delete(MODEL_CACHE);
    }
  } catch {}
}

/* ------------------------------------------------------------------ Kokoro engine (worker pool) */

const kokoro = (() => {
  let workers = [];
  let initP = null;
  let info = null;
  let seq = 0;
  const jobs = []; // waiting: { id, text, voice, speed, prio, res, rej }
  const running = new Map(); // id -> job

  function hc() { try { return navigator.hardwareConcurrency || 2; } catch { return 2; } }
  function mem() { try { return navigator.deviceMemory || 0; } catch { return 0; } }
  const isolated = () => { try { return !!globalThis.crossOriginIsolated; } catch { return false; } };

  function plan() {
    const o = voiceOptions();
    let device = o.device;
    // "auto" is WASM: it works everywhere and the q8 model is 92 MB. WebGPU (fp32, 326 MB) is used
    // when chosen, or in auto once it has been chosen and proved to give correct audio here.
    if (device === "auto") device = info?.device || (o.rtf && o.rtf.webgpuOk === true ? "webgpu" : "wasm");
    if (device === "webgpu" && o.rtf && o.rtf.webgpuOk === false) device = "wasm";
    const dtype = device === "webgpu" ? "fp32" : "q8";
    // Without cross-origin isolation ORT runs one thread per worker, so a few workers
    // synthesise different sentences side by side (each holds its own copy of the model).
    let n = o.workers;
    if (!n) {
      if (device === "webgpu" || isolated()) n = 1;
      else { const c = hc(), m = mem(); n = c >= 12 && (m === 0 || m >= 8) ? 4 : c >= 8 && (m === 0 || m >= 8) ? 3 : c >= 4 && (m === 0 || m >= 4) ? 2 : 1; }
    }
    return { device, dtype, workers: Math.max(1, Math.min(4, n)) };
  }

  function spawn() {
    const w = new Worker(new URL("./voice-worker.js", import.meta.url), { type: "module", name: "freecore-voice" });
    w.busy = null;
    w.onmessage = (e) => onMsg(w, e.data || {});
    w.onerror = (e) => { const j = w.busy; w.busy = null; if (j) { running.delete(j.id); j.rej(new Error(e.message || "Voice worker failed")); } };
    return w;
  }
  function onMsg(w, m) {
    if (m.t === "audio" || (m.t === "error" && m.id != null)) {
      const j = running.get(m.id);
      running.delete(m.id);
      w.busy = null;
      if (j) {
        if (m.t === "audio") {
          const dur = m.pcm.length / (m.sr || 24000);
          if (dur > 0.4) noteRtf(m.ms / 1000 / dur);
          j.res({ pcm: m.pcm, sr: m.sr || 24000, ms: m.ms });
        } else j.rej(new Error(m.msg));
      }
      pump();
    } else if (w.onInit) w.onInit(m);
  }
  let rtfAvg = null, rtfN = 0;
  function noteRtf(r) {
    rtfN++;
    rtfAvg = rtfAvg == null ? r : rtfAvg * 0.7 + r * 0.3;
    if (rtfN === 3 || rtfN % 10 === 0) {
      const p = prefs();
      p.rtf = { ...(p.rtf || {}), [info?.device || "wasm"]: +rtfAvg.toFixed(3), workers: workers.length, at: Date.now() };
      savePrefs(p);
    }
  }
  function initWorker(w, pl) {
    return new Promise((res, rej) => {
      w.onInit = (m) => { if (m.t === "ready") res(m); else if (m.t === "error") rej(new Error(m.msg)); };
      w.postMessage({ t: "init", dtype: pl.dtype, device: pl.device });
    });
  }
  async function init() {
    if (initP) return initP;
    initP = (async () => {
      let pl = plan();
      const t0 = now();
      const first = spawn();
      workers = [first];
      let r;
      try { r = await initWorker(first, pl); }
      catch (e) {
        if (pl.device !== "webgpu") throw e;
        // WebGPU failed (no adapter, driver bug): fall back to WASM q8.
        first.terminate();
        const p = prefs(); p.rtf = { ...(p.rtf || {}), webgpuOk: false }; savePrefs(p);
        pl = { device: "wasm", dtype: "q8", workers: plan().workers };
        if (!(await cacheHas(MODEL_CACHE, REPO + MODEL_FILES.q8.path))) await ensureFiles([{ url: REPO + MODEL_FILES.q8.path, cache: MODEL_CACHE, bytes: MODEL_FILES.q8.bytes }]);
        const w2 = spawn(); workers = [w2]; r = await initWorker(w2, pl);
      }
      if (pl.device === "webgpu") { const p = prefs(); p.rtf = { ...(p.rtf || {}), webgpuOk: true }; savePrefs(p); }
      info = { device: pl.device, dtype: pl.dtype, loadMs: Math.round(now() - t0), threads: isolated() ? Math.min(4, Math.ceil(hc() / 2)) : 1 };
      // Extra workers load in the background; the first one already answers.
      for (let i = 1; i < pl.workers; i++) {
        const w = spawn(); w.loading = true; workers.push(w);
        initWorker(w, pl).then(() => { w.loading = false; pump(); }, () => { w.terminate(); workers = workers.filter((x) => x !== w); });
      }
      pump();
      return info;
    })().catch((e) => { initP = null; for (const w of workers) w.terminate(); workers = []; throw e; });
    return initP;
  }
  function pump() {
    jobs.sort((a, b) => a.prio - b.prio || a.id - b.id);
    for (const w of workers) {
      if (w.busy || w.loading || !jobs.length) continue;
      const j = jobs.shift();
      w.busy = j; running.set(j.id, j);
      w.postMessage({ t: "synth", id: j.id, text: j.text, voice: j.voice, speed: j.speed });
    }
  }
  return {
    plan, init,
    get info() { return info; },
    get rtf() { return rtfAvg; },
    get workerCount() { return workers.filter((w) => !w.loading).length || (workers.length ? 1 : 0); },
    synth(text, voice, speed, prio = 0) {
      let job;
      const p = new Promise((res, rej) => { job = { id: ++seq, text, voice, speed, prio, res, rej }; });
      jobs.push(job);
      if (initP) initP.then(pump, () => {}); else init().catch((e) => { const i = jobs.indexOf(job); if (i >= 0) jobs.splice(i, 1); job.rej(e); });
      p.cancel = () => { const i = jobs.indexOf(job); if (i >= 0) { jobs.splice(i, 1); job.rej(Object.assign(new Error("cancelled"), { cancelled: true })); } };
      p.job = job;
      return p;
    },
    reset() {
      for (const w of workers) w.terminate();
      workers = []; initP = null; info = null;
      for (const j of jobs.splice(0)) j.rej(Object.assign(new Error("cancelled"), { cancelled: true }));
      for (const j of running.values()) j.rej(Object.assign(new Error("cancelled"), { cancelled: true }));
      running.clear();
    },
  };
})();

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Engine status for settings screens: { device, dtype, workers, threads, rtf, loadMs } or null before first use. */
export function voiceEngineInfo() {
  const i = kokoro.info;
  return i ? { ...i, workers: kokoro.workerCount, rtf: kokoro.rtf == null ? null : +kokoro.rtf.toFixed(3), effectiveRtf: kokoro.rtf == null ? null : +(kokoro.rtf / Math.max(1, kokoro.workerCount)).toFixed(3) } : null;
}

async function webgpuUsable() {
  try {
    if (typeof navigator === "undefined" || !navigator.gpu) return false;
    const a = await navigator.gpu.requestAdapter();
    return !!a;
  } catch { return false; }
}

/**
 * Download (if needed) and start a voice. onProgress(fraction 0..1) covers downloads and start-up.
 */
export async function ensureVoice(id, { onProgress, signal } = {}) {
  id = String(id || DEFAULT_VOICE);
  const eng = engineOf(id);
  if (eng === "system") {
    const vs = await systemVoices();
    if (!vs.some((v) => v.voiceURI === keyOf(id))) throw new Error("This system voice isn't available on this device.");
    onProgress && onProgress(1);
    return;
  }
  if (eng !== "kokoro") throw new Error("Unknown voice: " + id);
  const k = keyOf(id);
  if (!KOKORO.some((v) => v[0] === k)) throw new Error("Unknown voice: " + id);
  if (typeof caches === "undefined" || typeof Worker === "undefined") throw new Error("Natural voices need a browser with Cache Storage and workers.");
  let pl = kokoro.plan();
  if (pl.device === "webgpu" && !(await webgpuUsable())) {
    const p = prefs(); p.rtf = { ...(p.rtf || {}), webgpuOk: false }; savePrefs(p);
    pl = kokoro.plan();
  }
  const files = [...SMALL_FILES.map(([f, b]) => ({ url: REPO + f, cache: MODEL_CACHE, bytes: b })), { url: REPO + MODEL_FILES[pl.dtype].path, cache: MODEL_CACHE, bytes: MODEL_FILES[pl.dtype].bytes },
    { url: REPO + "voices/" + k + ".bin", cache: VOICE_CACHE, bytes: VOICE_BYTES }];
  await ensureFiles(files, (f) => onProgress && onProgress(f * 0.9), signal);
  await kokoro.init();
  onProgress && onProgress(1);
  const p = prefs(); p.lastVoice = id; savePrefs(p);
}

/* ------------------------------------------------------------------ audio cache (LRU) */

const audioCache = (() => {
  const m = new Map();
  let samples = 0;
  const MAX = 24000 * 60 * 12; // about 12 minutes of audio (~70 MB of Float32)
  return {
    get(k) { const v = m.get(k); if (v) { m.delete(k); m.set(k, v); } return v; },
    peek(k) { return m.get(k); },
    set(k, v) {
      if (m.has(k)) { samples -= m.get(k).pcm.length; m.delete(k); }
      m.set(k, v); samples += v.pcm.length;
      while (samples > MAX && m.size > 1) { const [ok, ov] = m.entries().next().value; m.delete(ok); samples -= ov.pcm.length; }
    },
    clear() { m.clear(); samples = 0; },
    get size() { return m.size; },
  };
})();

// Trim silence Kokoro leaves at both ends, so our own pauses are what you hear.
function trimSilence(pcm, sr) {
  const th = 0.012;
  let a = 0, b = pcm.length - 1;
  while (a < b && Math.abs(pcm[a]) < th) a++;
  while (b > a && Math.abs(pcm[b]) < th) b--;
  if (a >= b) return pcm.subarray(0, 0);
  a = Math.max(0, a - Math.round(sr * 0.02));
  b = Math.min(pcm.length - 1, b + Math.round(sr * 0.06));
  if (b <= a) return pcm.subarray(0, 0);
  const out = pcm.slice(a, b + 1);
  const fade = Math.min(Math.round(sr * 0.006), out.length >> 1);
  for (let i = 0; i < fade; i++) { const g = i / fade; out[i] *= g; out[out.length - 1 - i] *= g; }
  return out;
}

/* ------------------------------------------------------------------ reader */

function emitter() {
  const ls = new Map();
  return {
    on(ev, fn) { if (!ls.has(ev)) ls.set(ev, new Set()); ls.get(ev).add(fn); return () => ls.get(ev)?.delete(fn); },
    emit(ev, x) { for (const fn of [...(ls.get(ev) || [])]) { try { fn(x); } catch (e) { setTimeout(() => { throw e; }); } } },
  };
}

let sharedCtx = null;
function getContext() {
  if (!sharedCtx) { const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null; sharedCtx = new AC({ latencyHint: "playback" }); }
  return sharedCtx;
}

// Long sentences are synthesised in clause-sized pieces so several workers can share one
// sentence (cuts land on ; : , or "and/but/which", where a breath sounds natural).
// The piece size follows how fast this device synthesises (real-time factor of one job):
// a fast device gets whole sentences (best prosody), a slow one short clauses that the
// workers can make side by side, so playback doesn't wait.
function chunkSize() {
  const r = kokoro.rtf ?? (voiceOptions().rtf || {})[kokoro.plan().device];
  if (!r) return 90;
  return Math.round(Math.min(240, Math.max(55, 170 / r)));
}

// Pause after a segment, in seconds at speed 1: longer after headings and paragraph-like ends.
function pauseAfter(text) {
  const t = String(text).trim();
  if (!/[.!?…:;"”’)]$/.test(t)) return 0.55; // heading or list item without punctuation
  if (/[:;]$/.test(t)) return 0.32;
  if (/[?!]$/.test(t)) return 0.34;
  return 0.3;
}

/**
 * createReader({ voice, speed = 1, audioContext?, destination?, citations?, engine? }) -> Reader
 * engine: for tests, an object { synth(text, voiceKey, speed) -> Promise<{ pcm: Float32Array, sr }> } used instead of Kokoro.
 */
export function createReader(opts = {}) {
  const ev = emitter();
  let voice = String(opts.voice || voiceOptions().lastVoice || DEFAULT_VOICE);
  let speed = clampSpeed(opts.speed || 1);
  let gap = Math.max(0, +opts.gap || 0); // minimum seconds of silence after each sentence (not divided by speed); setGap()
  const citations = opts.citations || "skip";
  let segments = [];
  let index = 0;
  let state = "idle";
  let gen = 0; // bumps on every seek/stop/voice change; stale async results check it
  const fakeEngine = opts.engine || null;
  // Clean mode (swear words -> bleep): opts.clean, or the suite-wide setting (core/clean.js), checked live.
  const cleanOpt = typeof opts.clean === "boolean" ? opts.clean : null;
  const cleanNow = () => (cleanOpt == null ? cleanMode() : cleanOpt);

  // ---- neural output graph
  let ctx = null, out = null, keepAliveEl = null;
  const ownDest = !opts.destination;
  function ensureGraph() {
    if (out) return out;
    ctx = opts.audioContext || getContext();
    if (!ctx) return null;
    out = ctx.createGain();
    out.gain.value = 1;
    out.connect(opts.destination || ctx.destination);
    return out;
  }
  const isNeural = () => engineOf(voice) !== "system";

  // ---- neural playback state
  let items = []; // scheduled: { seg, part, nparts, src, start, end, dur, text }
  let parts = new Map(); // `${seg}:${part}` -> promise of { pcm, sr }
  let resumeAt = null; // { seg, part, offset }
  let ticker = null;
  let underruns = 0, waitingSince = 0;
  let lastSegEmitted = -1, lastWordKey = "";

  function setState(s) { if (state === s) return; state = s; ev.emit("state", s); syncMediaSession(); }
  const partsOf = (i) => {
    const raw = segments[i] || "";
    const norm = normalizeForSpeech(raw, { citations, heading: !/[.!?]$/.test(raw.trim()) });
    // Clean mode: each swear word becomes a BLEEP part (a short pause + 1 kHz tone, played through `output`).
    if (cleanNow() && bleepSegments(norm).some((p) => p.bleep)) {
      const out = [];
      for (const p of bleepSegments(norm)) {
        if (p.bleep) out.push(BLEEP);
        else if (/[\p{L}\p{N}]/u.test(p.text)) out.push(...chunkForSynthesis(p.text, chunkMax));
      }
      return out;
    }
    // First audio fast: a long first sentence starts with a short clause.
    return chunkForSynthesis(norm, chunkMax);
  };
  const partsCache = new Map();
  let chunkMax = 90, chunkFixed = false; // chosen once per load(), so seeking back finds the same pieces in the cache
  function segParts(i, quick) {
    const k = i + (quick ? "q" : "");
    if (!partsCache.has(k)) {
      let p = partsOf(i);
      if (quick && p.length && p[0].length > Math.min(60, chunkMax)) p = [...chunkForSynthesis(p[0], Math.min(60, chunkMax)), ...p.slice(1)];
      partsCache.set(k, p);
    }
    return partsCache.get(k);
  }

  // Already synthesised (e.g. seeking back)? Then start with the normal parts, straight from the cache.
  function cachedStart(i) { const p = segParts(i, false); return !!p.length && !!audioCache.peek(`${voice}|${speed}|${p[0]}`); }

  function synth(text, prio) {
    if (text === BLEEP) return Promise.resolve({ pcm: bleepPcm(24000), sr: 24000 });
    const vkey = keyOf(voice);
    const ck = `${voice}|${speed}|${text}`;
    const hit = audioCache.get(ck);
    if (hit) return Promise.resolve(hit);
    const p = fakeEngine ? Promise.resolve(fakeEngine.synth(text, vkey, speed)) : kokoro.synth(text, vkey, speed, prio);
    const q = p.then((r) => {
      const v = { pcm: trimSilence(r.pcm, r.sr || 24000), sr: r.sr || 24000 };
      audioCache.set(ck, v);
      return v;
    });
    q.cancel = p.cancel;
    return q;
  }

  // Request audio for a (segment, part), keeping 2-3 sentences ahead.
  function want(seg, part, quick, prio) {
    const k = `${seg}:${part}:${quick ? "q" : ""}`;
    if (!parts.has(k)) {
      const ps = segParts(seg, quick);
      const p = synth(ps[part], prio);
      p.catch(() => {});
      parts.set(k, p);
    }
    return parts.get(k);
  }
  function prefetch(fromSeg, fromPart, quick) {
    // Ask for the next ~3 segments' parts, nearest first.
    let seg = fromSeg, part = fromPart, n = 0, q = quick;
    const lookSegs = Math.max(3, (fakeEngine ? 1 : kokoro.plan().workers) + 1);
    while (seg < segments.length && n < lookSegs + 2) {
      const ps = segParts(seg, q);
      if (part >= ps.length) { seg++; part = 0; q = false; continue; }
      want(seg, part, q, n);
      part++; n++;
      if (seg - fromSeg >= lookSegs) break;
    }
  }
  function cancelPending() {
    for (const p of parts.values()) if (p.cancel) p.cancel();
    parts = new Map();
  }
  function stopSources() {
    for (const it of items) { try { it.src.onended = null; it.src.stop(); } catch {} try { it.src.disconnect(); } catch {} }
    items = [];
  }

  // Schedule audio back to back. `cursor` is the next (seg, part) to schedule.
  let cursor = null;
  let looping = -1, loopAgain = false; // generation whose loop is running
  async function scheduleLoop(myGen) {
    if (looping === myGen) { loopAgain = true; return; }
    looping = myGen;
    try { do { loopAgain = false; await scheduleOnce(myGen); } while (loopAgain && myGen === gen); }
    finally { if (looping === myGen) looping = -1; }
  }
  async function scheduleOnce(myGen) {
    while (myGen === gen && state !== "paused" && cursor && cursor.seg < segments.length) {
      const ahead = items.length ? items[items.length - 1].end - ctx.currentTime : 0;
      if (items.length >= 3 || (items.length >= 2 && ahead > 8)) return; // enough queued; onended will call us again
      const { seg, part, quick, offset } = cursor;
      const ps = segParts(seg, quick);
      if (part >= ps.length) { cursor = { seg: seg + 1, part: 0, quick: false }; continue; }
      prefetch(seg, part, quick);
      const p = want(seg, part, quick, 0);
      let audio;
      const t0 = now();
      if (!items.length || ahead < 0.05) { if (state === "playing" || state === "loading") { waitingSince = waitingSince || t0; } }
      try { audio = await p; } catch (e) {
        if (myGen !== gen || e.cancelled) return;
        fail(e); return;
      }
      if (myGen !== gen || state === "paused") return;
      if (!audio.pcm.length) { cursor = { seg, part: part + 1, quick }; continue; }
      const buf = ctx.createBuffer(1, audio.pcm.length, audio.sr);
      buf.getChannelData(0).set(audio.pcm);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(out);
      const last = items[items.length - 1];
      const gapAfterPrev = last ? (last.part === last.nparts - 1 ? Math.max(pauseAfter(segments[last.seg]) / speed, gap) : 0.09 / speed) : 0;
      const startAt = Math.max(ctx.currentTime + 0.03, last ? last.end + gapAfterPrev : 0);
      const off = Math.min(offset || 0, buf.duration - 0.01);
      src.start(startAt, Math.max(0, off));
      const it = { seg, part, nparts: ps.length, src, start: startAt - Math.max(0, off), end: startAt + buf.duration - Math.max(0, off), dur: buf.duration, text: ps[part] };
      items.push(it);
      src.onended = () => {
        if (myGen !== gen) return;
        items = items.filter((x) => x !== it);
        try { src.disconnect(); } catch {}
        if (!items.length && cursor && cursor.seg >= segments.length) { finish(); return; }
        if (!items.length && state === "playing") setTimeout(() => { if (myGen === gen && !items.length && state === "playing") underrun(); }, 40);
        scheduleLoop(myGen);
      };
      if (waitingSince) {
        const waited = now() - waitingSince;
        waitingSince = 0;
        if (state === "loading") setState("playing");
        if (waited > 2500 && index > 0) slowNotice();
      }
      if (state === "loading") setState("playing");
      cursor = part + 1 >= ps.length ? { seg: seg + 1, part: 0, quick: false } : { seg, part: part + 1, quick };
    }
  }
  function underrun() {
    underruns++;
    setState("loading");
    waitingSince = now();
  }
  let noticed = false;
  function slowNotice() {
    if (noticed) return;
    const o = voiceOptions();
    const info = voiceEngineInfo();
    // Start-up waits are normal on a slow CPU (the workers are filling the queue); only speak
    // up when, on average, synthesis can't keep pace with playback.
    if (underruns >= 2 && (fakeEngine || (info && info.effectiveRtf > 0.9))) {
      noticed = true;
      // Only give up on the natural voice when the device really can't keep up on average;
      // an occasional pause (a very long sentence) just gets a notice.
      const switching = o.autoFallback && !fakeEngine && info && info.effectiveRtf > 1.1;
      ev.emit("notice", { kind: "slow", switching, rtf: info ? info.effectiveRtf : null,
        message: "This device is too slow to read with natural voices without pauses." + (switching ? " Switching to the system voice." : " A system voice reads without waiting.") });
      if (switching) {
        listVoices().then((vs) => {
          const sys = vs.find((v) => v.engine === "system" && /^en/i.test(v.lang) && v.default) || vs.find((v) => v.engine === "system" && /^en/i.test(v.lang)) || vs.find((v) => v.engine === "system");
          if (sys) api.setVoice(sys.id);
        });
      }
    }
  }
  function fail(e) {
    stopTicker();
    ev.emit("error", e);
    setState("error");
  }
  function finish() {
    stopTicker();
    index = segments.length ? segments.length - 1 : 0;
    ev.emit("progress", 1);
    setState("ended");
  }

  function startTicker() {
    if (ticker) return;
    ticker = setInterval(tick, opts.tickMs || 120);
  }
  function stopTicker() { if (ticker) clearInterval(ticker); ticker = null; }
  function tick() {
    if (!isNeural() || !ctx || state !== "playing") return;
    const t = ctx.currentTime;
    const it = items.find((x) => t >= x.start && t < x.end + 0.001) || null;
    if (!it) return;
    if (it.seg !== lastSegEmitted) { lastSegEmitted = it.seg; index = it.seg; ev.emit("segment", it.seg); }
    const frac = Math.min(1, Math.max(0, (t - it.start) / it.dur));
    const segFrac = (it.part + frac) / it.nparts;
    ev.emit("progress", segments.length ? (it.seg + segFrac) / segments.length : 0);
    const words = estimateWordTimes(segments[it.seg] || "");
    const w = words.find((x) => segFrac >= x.t0 && segFrac < x.t1);
    if (w) { const key = it.seg + ":" + w.charIndex; if (key !== lastWordKey) { lastWordKey = key; ev.emit("word", { segment: it.seg, charIndex: w.charIndex, length: w.length, estimated: true }); } }
  }

  function currentPosition() {
    // Where are we inside the audio right now? -> { seg, part, offset }
    if (!ctx) return { seg: index, part: 0, offset: 0 };
    const t = ctx.currentTime;
    const it = items.find((x) => t < x.end) || null;
    if (!it) return cursor && cursor.seg < segments.length ? { seg: cursor.seg, part: cursor.part, quick: cursor.quick, offset: 0 } : { seg: index, part: 0, offset: 0 };
    return { seg: it.seg, part: it.part, quick: false, offset: Math.max(0, t - it.start), quickParts: segParts(it.seg, false).length !== it.nparts };
  }

  function neuralStart(pos) {
    if (!chunkFixed) { chunkFixed = true; const cs = fakeEngine ? 90 : chunkSize(); if (cs !== chunkMax) { chunkMax = cs; partsCache.clear(); pos = { ...pos, part: 0, offset: 0 }; } }
    const myGen = ++gen;
    if (!ensureGraph()) { fail(new Error("Web Audio isn't available")); return; }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    stopSources();
    // If the position came from a "quick" split we can't map parts exactly; restart that segment.
    const quick = pos.quick ?? false;
    cursor = { seg: pos.seg, part: pos.part || 0, quick, offset: pos.offset || 0 };
    lastSegEmitted = -1;
    index = pos.seg;
    setState("loading");
    waitingSince = now();
    startTicker();
    const run = () => scheduleLoop(myGen);
    if (fakeEngine) run();
    else kokoro.init().then(run, (e) => { if (myGen === gen) fail(e); });
  }

  // ---- system voices (speechSynthesis)
  let utter = null;
  // 1 kHz bleep for system voices (no `output` node there): a short oscillator on the shared context.
  function playBeep(done) {
    const c = getContext();
    if (!c || !c.createOscillator) { setTimeout(done, 280 / speed); return; }
    try {
      if (c.state === "suspended") c.resume().catch(() => {});
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + 0.05;
      o.frequency.value = 1000;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28, t + 0.01); g.gain.setValueAtTime(0.28, t + 0.27); g.gain.linearRampToValueAtTime(0, t + 0.28);
      o.connect(g); g.connect(c.destination);
      o.onended = () => { try { g.disconnect(); } catch {} setTimeout(done, 60); };
      o.start(t); o.stop(t + 0.3);
    } catch { setTimeout(done, 280); }
  }
  async function systemSpeak(i) {
    const myGen = ++gen;
    const ss = typeof speechSynthesis !== "undefined" ? speechSynthesis : null;
    if (!ss) { fail(new Error("Speech isn't available in this browser")); return; }
    try { ss.cancel(); } catch {}
    if (i >= segments.length) { finish(); return; }
    index = i;
    const vs = await systemVoices();
    if (myGen !== gen) return;
    const raw = segments[i];
    const text = normalizeForSpeech(raw, { citations, heading: !/[.!?]$/.test(raw.trim()) });
    const sv = vs.find((v) => v.voiceURI === keyOf(voice));
    const pieces = cleanNow() ? bleepSegments(text) : [];
    if (pieces.some((p) => p.bleep)) {
      // Clean mode: speak the clean parts, play a 1 kHz bleep where a swear word was.
      const steps = pieces.filter((p) => p.bleep || /[\p{L}\p{N}]/u.test(p.text));
      const next = () => { if (myGen === gen && (state === "playing" || state === "loading")) systemSpeak(i + 1); };
      const run = (k) => {
        if (myGen !== gen) return;
        if (k >= steps.length) { next(); return; }
        if (steps[k].bleep) { if (k === 0) announce(); playBeep(() => run(k + 1)); return; }
        const u = new SpeechSynthesisUtterance(steps[k].text);
        if (sv) { u.voice = sv; u.lang = sv.lang; }
        u.rate = speed;
        if (k === 0) u.onstart = announce;
        u.onend = () => run(k + 1);
        u.onerror = (e) => { if (myGen !== gen || e.error === "interrupted" || e.error === "canceled") return; fail(new Error("Speech failed: " + e.error)); };
        utter = u;
        ss.speak(u);
      };
      const announce = () => { if (myGen !== gen) return; setState("playing"); ev.emit("segment", i); ev.emit("progress", segments.length ? i / segments.length : 0); };
      if (state !== "playing") setState("loading");
      run(0);
      return;
    }
    const u = new SpeechSynthesisUtterance(text || " ");
    if (sv) { u.voice = sv; u.lang = sv.lang; }
    u.rate = speed;
    const exact = text === raw;
    u.onstart = () => { if (myGen !== gen) return; setState("playing"); ev.emit("segment", i); ev.emit("progress", segments.length ? i / segments.length : 0); };
    u.onboundary = (e) => {
      if (myGen !== gen || e.name === "sentence") return;
      const ci = exact ? e.charIndex : Math.round((e.charIndex / Math.max(1, text.length)) * raw.length);
      ev.emit("word", { segment: i, charIndex: ci, length: e.charLength || 0, estimated: !exact });
      ev.emit("progress", segments.length ? (i + Math.min(1, e.charIndex / Math.max(1, text.length))) / segments.length : 0);
    };
    u.onend = () => { if (myGen !== gen) return; if (state === "playing" || state === "loading") { if (gap > 0) setTimeout(() => { if (myGen === gen && (state === "playing" || state === "loading")) systemSpeak(i + 1); }, gap * 1000); else systemSpeak(i + 1); } };
    u.onerror = (e) => { if (myGen !== gen || e.error === "interrupted" || e.error === "canceled") return; fail(new Error("Speech failed: " + e.error)); };
    utter = u;
    if (state !== "playing") setState("loading");
    ss.speak(u);
  }
  function systemStop() { gen++; try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch {} utter = null; }

  // ---- media session
  let msMeta = null;
  function syncMediaSession() {
    if (!msMeta || typeof navigator === "undefined" || !navigator.mediaSession) return;
    try { navigator.mediaSession.playbackState = state === "playing" || state === "loading" ? "playing" : state === "paused" ? "paused" : "none"; } catch {}
  }

  const api = {
    get state() { return state; },
    get index() { return index; },
    get segments() { return segments.slice(); },
    get voice() { return voice; },
    get speed() { return speed; },
    get output() { return isNeural() ? ensureGraph() : null; },
    get audioContext() { return isNeural() ? (ensureGraph(), ctx) : null; },
    on: ev.on,
    get clean() { return cleanNow(); },
    load(segs, { startAt = 0 } = {}) {
      api.stop(true);
      segments = (Array.isArray(segs) ? segs : splitIntoSegments(String(segs || ""))).map((s) => String(s ?? "")).filter((s) => s.trim());
      partsCache.clear(); chunkFixed = false;
      index = Math.max(0, Math.min(segments.length - 1, startAt | 0));
      resumeAt = null;
      setState("idle");
      return api;
    },
    play() {
      if (!segments.length) return api;
      if (state === "playing" || state === "loading") return api;
      if (state === "ended") { index = 0; resumeAt = null; }
      if (isNeural()) neuralStart(resumeAt || { seg: index, part: 0, quick: !resumeAt && !cachedStart(index), offset: 0 });
      else systemSpeak(index);
      resumeAt = null;
      return api;
    },
    pause() {
      if (state !== "playing" && state !== "loading") return api;
      if (isNeural()) {
        const pos = currentPosition();
        gen++;
        stopSources(); stopTicker();
        resumeAt = { seg: pos.seg, part: pos.quickParts ? 0 : pos.part, quick: pos.quickParts ? false : pos.quick, offset: pos.quickParts ? 0 : Math.max(0, pos.offset - 0.15) };
        index = pos.seg;
        // keep synthesised parts (cached) but drop queued work that hasn't started
        for (const p of parts.values()) if (p.cancel) p.cancel();
        parts = new Map();
      } else systemStop();
      setState("paused");
      return api;
    },
    stop(silent) {
      gen++;
      stopSources(); stopTicker(); cancelPending(); systemStop();
      resumeAt = null;
      if (!silent && state !== "idle") setState("ended");
      return api;
    },
    seek(i) {
      if (!segments.length) return api;
      i = Math.max(0, Math.min(segments.length - 1, i | 0));
      const wasPlaying = state === "playing" || state === "loading";
      gen++;
      stopSources(); cancelPending(); systemStop();
      index = i; resumeAt = null;
      ev.emit("segment", i);
      ev.emit("progress", i / segments.length);
      if (wasPlaying) { state = "seeking"; api.play(); }
      else if (state === "ended") setState("paused");
      return api;
    },
    setGap(g) { gap = Math.max(0, +g || 0); return api; },
    setSpeed(x) {
      const s = clampSpeed(x);
      if (s === speed) return api;
      speed = s;
      if (state === "playing" || state === "loading") {
        if (isNeural()) {
          // Keep the part that's playing; re-synthesise what comes after at the new speed.
          const pos = currentPosition();
          gen++; stopSources(); cancelPending();
          neuralStart({ seg: pos.seg, part: pos.quickParts ? 0 : pos.part, quick: pos.quickParts ? false : pos.quick, offset: 0 });
        } else { const i = index; systemStop(); state = "seeking"; systemSpeak(i); }
      }
      return api;
    },
    setVoice(id) {
      id = String(id || DEFAULT_VOICE);
      if (id === voice) return api;
      const wasPlaying = state === "playing" || state === "loading";
      const i = isNeural() ? currentPosition().seg : index;
      api.stop(true);
      voice = id;
      index = i;
      ev.emit("voice", id);
      if (wasPlaying) { state = "seeking"; api.play(); }
      return api;
    },
    /** Lock-screen / headset controls. meta: { title, artist, album, artwork }. Call again to update. */
    mediaSession(meta = {}) {
      if (typeof navigator === "undefined" || !navigator.mediaSession) return api;
      msMeta = meta;
      try {
        if (typeof MediaMetadata !== "undefined") navigator.mediaSession.metadata = new MediaMetadata({ title: meta.title || "Reading aloud", artist: meta.artist || "", album: meta.album || "", artwork: meta.artwork || [] });
        const set = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch {} };
        set("play", () => api.play()); set("pause", () => api.pause()); set("stop", () => api.stop());
        set("previoustrack", () => api.seek(index - 1)); set("nexttrack", () => api.seek(index + 1));
        set("seekbackward", () => api.seek(index - 1)); set("seekforward", () => api.seek(index + 1));
      } catch {}
      // Chrome only shows lock-screen controls (and keeps a hidden tab fully alive) for a media
      // element, so when we own the output, play it through a hidden <audio> fed by a MediaStream.
      if (isNeural() && ownDest && !keepAliveEl && ensureGraph() && ctx.createMediaStreamDestination && typeof Audio !== "undefined") {
        try {
          const msd = ctx.createMediaStreamDestination();
          const el = new Audio();
          el.srcObject = msd.stream;
          out.disconnect();
          out.connect(msd);
          keepAliveEl = el;
          el.play().catch(() => { try { out.disconnect(); out.connect(ctx.destination); } catch {} keepAliveEl = null; });
        } catch {}
      }
      syncMediaSession();
      return api;
    },
    destroy() { api.stop(true); try { out && out.disconnect(); } catch {} if (keepAliveEl) { keepAliveEl.srcObject = null; keepAliveEl = null; } },
  };
  return api;
}

function clampSpeed(x) { x = Number(x); return Number.isFinite(x) ? Math.min(3, Math.max(0.5, x)) : 1; }

/* ------------------------------------------------------------------ preview */

let previewReader = null;
const SAMPLES = ["Hello! This is how I sound when I read your books aloud.", "Chapter one. It was a bright, cold day in April, and the clocks were striking thirteen."];
/** Speak a short sample with this voice; stops any other preview. Resolves when the sample ends. */
export async function previewVoice(id, text) {
  if (previewReader) { previewReader.destroy(); previewReader = null; }
  if (id == null) return;
  if (engineOf(id) === "kokoro") await ensureVoice(id);
  const r = createReader({ voice: id });
  previewReader = r;
  const done = new Promise((res, rej) => {
    r.on("state", (s) => { if (s === "ended") res(); });
    r.on("error", rej);
  });
  r.load(splitIntoSegments(text || SAMPLES[0])).play();
  try { await done; } finally { if (previewReader === r) { r.destroy(); previewReader = null; } }
}
export function stopPreview() { if (previewReader) { previewReader.destroy(); previewReader = null; } }

/**
 * A voice that can speak right now. `id` (or the last voice picked) when it's a system voice or a Kokoro voice already
 * downloaded; otherwise the best offline system voice (English default first). null when the device has no voices at all.
 */
export async function resolveVoice(id) {
  const want = id || voiceOptions().lastVoice || null;
  let vs = [];
  try { vs = await listVoices(); } catch {}
  const hit = want && vs.find((v) => v.id === want || v.id === "system:" + want);
  if (hit && hit.ready) return hit.id;
  const sys = vs.filter((v) => v.engine === "system");
  const en = sys.filter((v) => /^en/i.test(v.lang));
  const pick = en.find((v) => v.default) || en[0] || sys.find((v) => v.default) || sys[0];
  return pick ? pick.id : null;
}

/** Opens the voice picker in a dialog (lazy-loads core/voice-picker.js). Resolves with the chosen voice id or undefined. */
export async function openVoicePicker(opts = {}) {
  const m = await import("./voice-picker.js");
  return m.openVoicePicker(opts);
}

/** For tests / diagnostics. */
export const _internal = { BLEEP, KOKORO, MODEL_FILES, REPO, audioCache, trimSilence, pauseAfter, kokoro };
