// FreeCore OCR: text recognition on the device, for every Free app.
//
//   import { recognize, terminate } from "../core/ocr.js";
//   const { text, lines, conf } = await recognize(blobOrCanvas, { lang: "eng", onProgress: (p, stage) => … });
//
// - Runs Tesseract (WebAssembly, LSTM engine, tesseract.js-core 7, Apache-2.0)
//   in one same-origin Web Worker (core/vendor/tesseract/ocr-worker.js) that is
//   reused for every page and closed after a while unused.
// - English is bundled (core/vendor/tesseract/lang/eng.traineddata.gz, tessdata
//   "best" quantised). Other languages are downloaded only when the user asks
//   (downloadLang), from the jsDelivr CDN into Cache Storage ("freecore-ocr-langs"),
//   and work offline afterwards.
// - Pictures and text never leave the device. Nothing is uploaded, ever.
// - Needs 'wasm-unsafe-eval' in the page's script-src (never 'unsafe-eval').
//
// API
//   recognize(image, opts) -> Promise<{ text, conf, lines, width, height, angle, ms, lang }>
//     image: Blob | File | ImageBitmap | HTMLCanvasElement | OffscreenCanvas | HTMLImageElement | ImageData
//            | { gray: Uint8Array, width, height } (already grey, fastest)
//     opts:  lang "eng" | "eng+spa" | ["eng","spa"]; onProgress(p 0..1, stage); signal (AbortSignal);
//            psm (Tesseract page segmentation mode, default 3 = automatic); rotateAuto (fix small skew, default true);
//            maxSide (pictures are scaled down to this long side first, default 2600)
//     lines: [{ text, conf, bbox: { x0, y0, x1, y1 }, block, para, height, xheight, words: [{ text, conf, bbox }] }]
//            in the input picture's pixels; conf 0..100.
//   prepare({ lang })          start the engine early (e.g. when a scan screen opens)
//   terminate()                stop the worker now (any running job rejects with AbortError)
//   LANGS                      [{ code, name, bundled }]
//   langReady(code), installedLangs(), downloadLang(code, { onProgress, signal }), removeLang(code)
//   toGray(image, maxSide)     -> { gray, width, height, scale }  (the picture → grey pixels helper)

const BASE = new URL("./vendor/tesseract/", import.meta.url);
const CACHE = "freecore-ocr-langs";
const IDLE_MS = 90000;

export const LANGS = [
  { code: "eng", name: "English", bundled: true },
  { code: "spa", name: "Spanish (Español)" },
  { code: "fra", name: "French (Français)" },
  { code: "deu", name: "German (Deutsch)" },
  { code: "ita", name: "Italian (Italiano)" },
  { code: "por", name: "Portuguese (Português)" },
  { code: "nld", name: "Dutch (Nederlands)" },
  { code: "lat", name: "Latin" },
];
const known = (code) => LANGS.some((l) => l.code === code);
export const langUrl = (code) => (code === "eng" ? new URL("lang/eng.traineddata.gz", BASE).href
  : `https://cdn.jsdelivr.net/npm/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`);

/* ------------------------------------------------------------- languages */

const hasCaches = () => typeof caches !== "undefined";
export async function langReady(code) {
  if (code === "eng") return true;
  if (!known(code) || !hasCaches()) return false;
  try { return !!(await (await caches.open(CACHE)).match(langUrl(code))); } catch { return false; }
}
export async function installedLangs() {
  const out = [];
  for (const l of LANGS) if (await langReady(l.code)) out.push(l.code);
  return out;
}
// Downloads one language's data (2-5 MB) into Cache Storage. Only call this when the user asked.
export async function downloadLang(code, { onProgress, signal } = {}) {
  if (code === "eng") return true;
  if (!known(code)) throw new Error("Unknown language");
  if (!hasCaches()) throw new Error("This browser can't keep extra languages offline.");
  const url = langUrl(code);
  const res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error(`Couldn't download the language (${res.status}).`);
  const total = +res.headers.get("content-length") || 0;
  const parts = [];
  let got = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (onProgress) onProgress(total ? got / total : 0, got, total);
  }
  const blob = new Blob(parts);
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] !== 0x1f || head[1] !== 0x8b || blob.size < 100000) throw new Error("The language file didn't download properly.");
  await (await caches.open(CACHE)).put(url, new Response(blob, { headers: { "content-type": "application/gzip" } }));
  return true;
}
export async function removeLang(code) {
  if (code === "eng" || !hasCaches()) return false;
  try { return await (await caches.open(CACHE)).delete(langUrl(code)); } catch { return false; }
}
async function langData(code) {
  if (code === "eng") {
    const res = await fetch(langUrl("eng"), { credentials: "same-origin" });
    if (!res.ok) throw new Error("Couldn't load the English OCR data (" + res.status + ").");
    return res.arrayBuffer();
  }
  const hit = hasCaches() && (await (await caches.open(CACHE)).match(langUrl(code)));
  if (!hit) throw Object.assign(new Error(`The ${(LANGS.find((l) => l.code === code) || { name: code }).name} language isn't downloaded yet.`), { needsDownload: code });
  return hit.arrayBuffer();
}
const langList = (lang) => {
  const list = (Array.isArray(lang) ? lang : String(lang || "eng").split("+")).map((s) => String(s).trim()).filter(Boolean);
  const ok = [...new Set(list.filter(known))];
  return ok.length ? ok : ["eng"];
};

/* ---------------------------------------------------------------- worker */

let worker = null;
let seq = 0;
let engine = "auto";
const calls = new Map();   // id -> { resolve, reject, onProgress }
let written = new Set();   // languages already handed to this worker
let current = "";          // languages the worker is initialised with
let idleTimer = 0;
let chain = Promise.resolve();

function abortError() { try { return new DOMException("OCR was cancelled.", "AbortError"); } catch { return Object.assign(new Error("OCR was cancelled."), { name: "AbortError" }); } }

function spawn() {
  worker = new Worker(new URL("ocr-worker.js", BASE));
  written = new Set();
  current = "";
  worker.onmessage = (e) => {
    const m = e.data || {};
    const c = calls.get(m.id);
    if (!c) return;
    if (m.type === "progress") { if (c.onProgress) try { c.onProgress(m.p, m.stage); } catch {} return; }
    calls.delete(m.id);
    if (m.type === "done") c.resolve(m.result); else c.reject(new Error(m.message || "OCR failed"));
  };
  worker.onerror = (e) => {
    e.preventDefault();
    const err = new Error("The OCR engine stopped: " + (e.message || "unknown error"));
    stopWorker(err);
  };
}
function stopWorker(err) {
  if (worker) { try { worker.terminate(); } catch {} }
  worker = null;
  written = new Set();
  current = "";
  for (const c of calls.values()) c.reject(err || abortError());
  calls.clear();
}
function call(msg, transfer = [], onProgress) {
  if (!worker) spawn();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    calls.set(id, { resolve, reject, onProgress });
    worker.postMessage({ ...msg, id }, transfer);
  });
}
function touch() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (!calls.size) stopWorker(); }, IDLE_MS);
}

async function ensure(langs, onProgress) {
  const key = langs.join("+");
  if (worker && current === key) return;
  const send = [];
  for (const code of langs) if (!written.has(code)) send.push({ code, data: await langData(code) });
  await call({ type: "init", core: engine, langs: send.length ? send : langs.map((code) => ({ code })) }, send.map((l) => l.data), onProgress);
  for (const l of send) written.add(l.code);
  current = key;
}

// Choose the engine build ("auto", "simd" or "plain"); for tests and old devices.
export function setEngine(name) { if (["auto", "simd", "plain"].includes(name) && name !== engine) { engine = name; stopWorker(); } }

export function terminate() { clearTimeout(idleTimer); stopWorker(); }

export function prepare({ lang = "eng" } = {}) {
  const langs = langList(lang);
  const p = chain.then(() => ensure(langs)).finally(touch);
  chain = p.catch(() => {});
  return p;
}

/* -------------------------------------------------------------- pictures */

function canvasOf(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}
// Any picture → grey pixels (ITU-R 601 luma), scaled down to maxSide.
export async function toGray(image, maxSide = 2600) {
  if (image && image.gray instanceof Uint8Array && image.width && image.height) return { gray: image.gray, width: image.width, height: image.height, scale: 1 };
  let src = image, close = null;
  if (typeof Blob !== "undefined" && image instanceof Blob) {
    src = await createImageBitmap(image, { imageOrientation: "from-image" }).catch(async () => {
      // Older engines: decode through an <img>.
      const url = URL.createObjectURL(image);
      try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    });
    close = () => src.close && src.close();
  }
  let w, h, data;
  if (typeof ImageData !== "undefined" && src instanceof ImageData) {
    w = src.width; h = src.height;
    const s = Math.min(1, maxSide / Math.max(w, h));
    if (s < 1) {
      const c = canvasOf(w, h); c.getContext("2d").putImageData(src, 0, 0);
      return toGray(c, maxSide);
    }
    data = src.data;
  } else {
    const sw = src.naturalWidth || src.videoWidth || src.width, sh = src.naturalHeight || src.videoHeight || src.height;
    if (!sw || !sh) throw new Error("That picture is empty.");
    const s = Math.min(1, maxSide / Math.max(sw, sh));
    w = Math.max(1, Math.round(sw * s)); h = Math.max(1, Math.round(sh * s));
    const c = canvasOf(w, h);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, w, h);
    data = ctx.getImageData(0, 0, w, h).data;
    if (close) close();
    const gray = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    return { gray, width: w, height: h, scale: s };
  }
  const gray = new Uint8Array(w * h);
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  return { gray, width: w, height: h, scale: 1 };
}

// Grey pixels → a binary PGM file, which Tesseract's image reader takes as is.
export function pgm(gray, width, height) {
  const head = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const out = new Uint8Array(head.length + width * height);
  out.set(head, 0);
  out.set(gray.subarray(0, width * height), head.length);
  return out;
}

/* ------------------------------------------------------------- recognize */

const scaleBox = (b, k) => ({ x0: Math.round(b.x0 * k), y0: Math.round(b.y0 * k), x1: Math.round(b.x1 * k), y1: Math.round(b.y1 * k) });

export function recognize(image, { lang = "eng", onProgress, signal, psm = 3, rotateAuto = true, maxSide = 2600 } = {}) {
  const langs = langList(lang);
  const run = async () => {
    if (signal && signal.aborted) throw abortError();
    const t0 = Date.now();
    const onAbort = () => stopWorker(abortError());
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    try {
      const report = (p, stage) => { if (onProgress) try { onProgress(p, stage); } catch {} };
      report(0, "prepare");
      const g = await toGray(image, maxSide);
      if (signal && signal.aborted) throw abortError();
      await ensure(langs, (p, stage) => report(stage === "engine" ? p * 0.1 : 0.1, stage));
      if (signal && signal.aborted) throw abortError();
      const file = pgm(g.gray, g.width, g.height);
      const r = await call({ type: "recognize", image: { kind: "pgm", bytes: file.buffer }, psm, rotateAuto }, [file.buffer],
        (p, stage) => report(0.1 + 0.9 * p, stage));
      const k = g.scale && g.scale !== 1 ? 1 / g.scale : 1;
      const lines = (r.lines || []).map((l) => ({ ...l, bbox: scaleBox(l.bbox, k), height: l.height * k, xheight: l.xheight == null ? null : l.xheight * k,
        words: l.words.map((w) => ({ ...w, bbox: scaleBox(w.bbox, k) })) }));
      report(1, "done");
      return { text: r.text || "", conf: r.conf, lines, width: Math.round(g.width * k), height: Math.round(g.height * k), angle: r.angle || 0, ms: Date.now() - t0, lang: langs.join("+") };
    } finally {
      if (signal) signal.removeEventListener("abort", onAbort);
      touch();
    }
  };
  const p = chain.then(run);
  chain = p.catch(() => {});
  return p;
}
