// FreeCore OCR worker, used by core/ocr.js. This file is FreeCore's own code
// (not part of tesseract.js); it drives the Tesseract WebAssembly build from
// tesseract.js-core (Apache-2.0, see LICENSE next to this file) directly.
//
// It lives in the same folder as the core files on purpose: the Emscripten
// loader looks for its .wasm next to the worker script.
//
// Messages in (from core/ocr.js only):
//   { type: "init", id, core: "auto"|"simd"|"plain", langs: [{ code, data: ArrayBuffer (gzip or raw) }] }
//   { type: "recognize", id, image: { kind: "pgm"|"file", bytes: ArrayBuffer }, psm, rotateAuto }
// Messages out:
//   { type: "progress", id, stage, p }   p = 0..1
//   { type: "done", id, result } | { type: "error", id, message }
//
// Nothing here touches the network except loading the core's own .wasm from
// this folder. Images and text never leave the device.
/* global self, TesseractCore */
"use strict";

const CORES = ["tesseract-core-relaxedsimd-lstm.js", "tesseract-core-simd-lstm.js", "tesseract-core-lstm.js"];
let mod = null;       // the Emscripten module
let api = null;       // TessBaseAPI
let loaded = "";      // "eng+spa" currently initialised
let jobId = 0;        // the job progress reports belong to
const log = [];       // the core's own messages (kept quiet, last few kept for errors)
const keep = (m) => { log.push(String(m)); if (log.length > 20) log.shift(); };

const post = (m) => self.postMessage(m);

async function gunzip(buf) {
  const u = new Uint8Array(buf);
  if (!(u[0] === 0x1f && u[1] === 0x8b)) return u;
  const stream = new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// The fastest build this browser can run (feature tests from wasm-feature-detect, Apache-2.0).
const RELAXED_SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11];
const SIMD = [0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11];
const can = (bytes) => { try { return WebAssembly.validate(new Uint8Array(bytes)); } catch { return false; } };
function pickCore(want) {
  if (want === "plain") return CORES[2];
  if (want === "simd") return can(SIMD) ? CORES[1] : CORES[2];
  if (can(RELAXED_SIMD) && want !== "simd") return CORES[0];
  return can(SIMD) ? CORES[1] : CORES[2];
}
let coreName = "";

async function loadCore(want, id) {
  if (mod) return;
  const core = pickCore(want);
  coreName = core;
  if (!CORES.includes(core)) throw new Error("Unknown OCR engine file");
  post({ type: "progress", id, stage: "engine", p: 0 });
  // The .wasm is fetched here (not streamed by the loader), so it works on
  // servers that don't label .wasm files as application/wasm.
  const res = await fetch(core.replace(/\.js$/, ".wasm"), { credentials: "same-origin" });
  if (!res.ok) throw new Error("Couldn't load the OCR engine (" + res.status + ")");
  const wasmBinary = new Uint8Array(await res.arrayBuffer());
  self.importScripts(core);
  mod = await TesseractCore({
    wasmBinary,
    print: keep,
    printErr: keep,
    TesseractProgress(percent) {
      // Tesseract reports 0-100 for the whole recognition; the first ~30 are layout.
      post({ type: "progress", id: jobId, stage: "recognize", p: Math.max(0, Math.min(1, percent / 100)) });
    },
  });
  post({ type: "progress", id, stage: "engine", p: 1 });
}

async function init({ id, core, langs }) {
  await loadCore(core, id);
  const codes = langs.map((l) => l.code);
  for (const l of langs) {
    if (!/^[a-z]{3}(_[a-z]+)?$/.test(l.code)) throw new Error("Bad language code");
    if (l.data) mod.FS.writeFile("./" + l.code + ".traineddata", await gunzip(l.data));
  }
  const want = codes.join("+");
  if (api && loaded === want) return { langs: codes, engine: coreName };
  if (api) { try { api.End(); } catch {} }
  api = new mod.TessBaseAPI();
  // OEM 1 = LSTM only (the build has no legacy engine).
  if (api.Init(null, want, 1) !== 0) { api = null; loaded = ""; throw new Error("Couldn't start OCR for " + want + ". " + log.slice(-2).join(" ")); }
  loaded = want;
  // A camera page is roughly 300 dpi once it is scaled to ~2000 px; saying so
  // skips Tesseract's own estimate (and its console chatter).
  api.SetVariable("user_defined_dpi", "300");
  api.SetVariable("preserve_interword_spaces", "0");
  return { langs: codes, engine: coreName };
}

function setImage(bytes, angle) {
  mod.FS.writeFile("/input", bytes);
  if (api.SetImageFile(1, angle || 0) === 1) throw new Error("The OCR engine couldn't read that picture.");
}

// The JSON renderer gives blocks > paragraphs > lines > words (> symbols, dropped here).
function condense(json) {
  const out = [];
  let b = 0;
  for (const block of json.blocks || []) {
    let p = 0;
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        const words = (line.words || []).map((w) => ({ text: w.text, conf: w.confidence, bbox: w.bbox }));
        const text = words.map((w) => w.text).join(" ").trim();
        if (!text) continue;
        const ra = line.rowAttributes || {};
        out.push({ text, conf: line.confidence, bbox: line.bbox, block: b, para: p, height: ra.rowHeight || (line.bbox.y1 - line.bbox.y0),
          xheight: ra.rowHeight && ra.ascenders != null ? Math.max(1, ra.rowHeight - ra.ascenders - ra.descenders) : null, words });
      }
      p++;
    }
    b++;
  }
  return out;
}

function recognize({ id, image, psm = 3, rotateAuto = true }) {
  if (!api) throw new Error("OCR isn't ready");
  jobId = id;
  const bytes = new Uint8Array(image.bytes);
  api.SetVariable("tessedit_pageseg_mode", String(psm));
  let angle = 0;
  setImage(bytes, 0);
  if (rotateAuto && typeof api.FindLines === "function" && typeof api.GetGradient === "function") {
    // Small skew left after cropping: Tesseract measures the text lines' slope.
    try {
      api.FindLines();
      const g = api.GetGradient();
      if (Math.abs(g) >= 0.005 && Math.abs(g) < 0.35) { angle = g; setImage(bytes, angle); }
    } catch { angle = 0; setImage(bytes, 0); }
  }
  api.Recognize(null);
  let lines = [];
  try { lines = condense(JSON.parse(api.GetJSONText())); } catch { lines = []; }
  const text = api.GetUTF8Text() || "";
  const conf = api.MeanTextConf();
  try { api.Clear(); } catch {}
  try { mod.FS.unlink("/input"); } catch {}
  return { text, conf, lines, angle };
}

self.addEventListener("message", async (e) => {
  const m = e.data || {};
  try {
    let result;
    if (m.type === "init") result = await init(m);
    else if (m.type === "recognize") result = recognize(m);
    else throw new Error("Unknown message");
    post({ type: "done", id: m.id, result });
  } catch (err) {
    post({ type: "error", id: m.id, message: (err && err.message) || String(err) });
  }
});
