// FreeBooks: scan a textbook. Photograph pages with the camera (or choose photos
// or a scanned PDF); each page is found in the photo, flattened, cleaned up and
// its text recognised ON THIS DEVICE (core/ocr.js). Review and fix the text, then
// save it as a book in the library, where the reader, search, notes, highlights,
// study tools and read-aloud all work on it. Nothing is uploaded, ever.
//
// Routes: #/scan (start), #/scan/<sessionId> (review a scan; also "add pages" to a scanned book).
// Text recognition runs in the background (one page at a time, in a Web Worker):
// you can keep reading or browsing; a toast says when the scan is ready.
import { h, icon, iconBtn, toast, dialog, confirmDialog, pickFiles, fmt, haptic, debounce, clamp, uid } from "../core/core.js";
import { go, btn, emptyState, readHref, studyMixHref, studyMixLink } from "./ui.js";
import * as S from "./scan-store.js";
import { on, allBooks, getBook } from "./store.js";
import { detectQuad, pageSize, warpGray, rotateGray, enhance, resizeGray, blurScore, meanOf, strokeWidth } from "./scan-image.js";
import { lowConfidence, esc } from "./scan-text.js";

let OCR = null;
const ocr = async () => (OCR = OCR || (await import("../core/ocr.js")));

const PHOTO_MAX = 2000;   // stored photo (for re-cropping)
const PAGE_MAX = 2000;    // flattened page given to OCR
const BLURRY = 60;        // variance of Laplacian at ~1000 px below this: probably blurred
const DARK = 85;          // mean brightness below this: too dark
// Rotate icons (Material Icons, Apache-2.0); core/icons.js has no rotate glyphs.
const ROT_R = "M15.55 5.55L11 1v3.07C7.06 4.56 4 7.92 4 12s3.05 7.44 7 7.93v-2.02c-2.84-.48-5-2.94-5-5.91s2.16-5.43 5-5.91V10l4.55-4.45zM19.93 11c-.17-1.39-.72-2.73-1.62-3.89l-1.42 1.42c.54.75.88 1.6 1.02 2.47h2.02zM13 17.9v2.02c1.39-.17 2.74-.71 3.9-1.61l-1.44-1.44c-.75.54-1.59.89-2.46 1.03zm3.89-2.42l1.42 1.41c.9-1.16 1.45-2.5 1.62-3.89h-2.02c-.14.87-.48 1.72-1.02 2.48z";
const ROT_L = "M7.11 8.53L5.7 7.11C4.8 8.27 4.24 9.61 4.07 11h2.02c.14-.87.49-1.72 1.02-2.47zM6.09 13H4.07c.17 1.39.72 2.73 1.62 3.89l1.41-1.42c-.52-.75-.87-1.59-1.01-2.47zm1.01 5.32c1.16.9 2.51 1.44 3.9 1.61V17.9c-.87-.15-1.71-.49-2.46-1.03L7.1 18.32zM13 4.07V1L8.45 5.55 13 10V6.09c2.84.48 5 2.94 5 5.91s-2.16 5.43-5 5.91v2.02c3.95-.49 7-3.85 7-7.93s-3.05-7.44-7-7.93z";
const svgIcon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const rotBtn = (d, label, onclick) => h("button.icon-btn", { type: "button", title: label, "aria-label": label, html: svgIcon(d), onclick });
const rotTextBtn = (d, label, onclick) => h("button.btn.ghost.sm", { type: "button", onclick }, h("span", { html: svgIcon(d), style: "display:contents" }), label);
const SUBJECTS = ["Biology", "Chemistry", "Physics", "Mathematics", "History", "Geography", "Literature", "Economics", "Psychology", "Computer science", "Languages", "Art", "Music", "Law", "Medicine", "Engineering"];

/* ================================================================ pictures */

function canvasOf(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
const toBlob = (c, type = "image/jpeg", q = 0.86) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't save the picture."))), type, q));

export async function grayOf(blob, maxSide) { return (await ocr()).toGray(blob, maxSide); }
function grayCanvas(gray, w, h) {
  const c = canvasOf(w, h);
  const ctx = c.getContext("2d");
  const id = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) { id.data[j] = id.data[j + 1] = id.data[j + 2] = gray[i]; id.data[j + 3] = 255; }
  ctx.putImageData(id, 0, 0);
  return c;
}
async function grayBlob(gray, w, h, maxSide = 0, q = 0.86) {
  let g = { gray, width: w, height: h };
  if (maxSide && Math.max(w, h) > maxSide) g = resizeGray(gray, w, h, maxSide);
  return toBlob(grayCanvas(g.gray, g.width, g.height), "image/jpeg", q);
}
// A photo scaled to fit maxSide, as JPEG (colour kept, for the corner editor).
async function shrinkPhoto(src, maxSide = PHOTO_MAX) {
  let bmp = src, close = () => {};
  if (src instanceof Blob) {
    try { bmp = await createImageBitmap(src, { imageOrientation: "from-image" }); close = () => bmp.close && bmp.close(); }
    catch { throw new Error("This picture can't be opened in this browser (try JPEG or PNG)."); }
  }
  const sw = bmp.videoWidth || bmp.width, sh = bmp.videoHeight || bmp.height;
  const s = Math.min(1, maxSide / Math.max(sw, sh));
  const c = canvasOf(Math.round(sw * s), Math.round(sh * s));
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  close();
  return { blob: await toBlob(c, "image/jpeg", 0.88), width: c.width, height: c.height };
}
const fullFrame = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
function inset(c, k) {
  const cx = c.reduce((s, p) => s + p[0], 0) / 4, cy = c.reduce((s, p) => s + p[1], 0) / 4;
  const diag = Math.hypot(c[2][0] - c[0][0], c[2][1] - c[0][1]);
  return c.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1, m = diag * k; return [x + ((cx - x) / d) * m, y + ((cy - y) / d) * m]; });
}

// Photo → flattened, enhanced page (+ thumbnail, quality warnings). Keeps the grey
// pixels in memory for the OCR that follows right after.
const grayCache = new Map();
function cacheGray(id, g) { grayCache.set(id, g); while (grayCache.size > 3) grayCache.delete(grayCache.keys().next().value); }
async function processPage(p, { detect = false } = {}) {
  const g = await grayOf(p.photo, PHOTO_MAX);
  p.photoW = g.width; p.photoH = g.height;
  const pg = preparePage(g, { corners: detect ? null : p.corners, detect, turns: p.turns || 0 });
  p.corners = pg.corners;
  if (detect) p.found = pg.found;
  p.blur = Math.round(pg.blur); p.dark = Math.round(pg.dark);
  const enh = pg.gray, r = pg;
  p.w = r.width; p.h = r.height;
  p.img = await grayBlob(enh, r.width, r.height, 0, 0.86);
  p.thumb = await grayBlob(enh, r.width, r.height, 320, 0.8);
  p.status = "pending"; p.ocr = null; p.error = null;
  cacheGray(p.id, { gray: enh, width: r.width, height: r.height });
  return p;
}
export function pageWarnings(p) {
  const w = [];
  if (p.blur != null && p.blur < BLURRY) w.push({ id: "blur", text: "Looks blurry", tip: "Hold the phone still (or rest your elbows), tap to focus, then retake this page." });
  if (p.dark != null && p.dark < DARK) w.push({ id: "dark", text: "Too dark", tip: "Turn on a light or move to a window, then retake this page." });
  if (p.status === "done" && p.ocr && p.ocr.conf < 60 && (p.ocr.lines || []).length) w.push({ id: "conf", text: "Hard to read", tip: "Check the text, or retake the page closer and flatter." });
  if (p.status === "done" && p.ocr && !(p.ocr.lines || []).length) w.push({ id: "empty", text: "No text found", tip: "Adjust the page edges, rotate the page, or retake it." });
  return w;
}

/* ================================================================ OCR queue */

const Q = { list: [], running: false, paused: false, current: null, p: 0, ctrl: null, subs: new Set(), session: null };
const notify = () => Q.subs.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
const notifySoon = (() => { let t = 0; return () => { if (!t) t = setTimeout(() => { t = 0; notify(); }, 150); }; })();
export const ocrState = () => ({ queued: Q.list.length, running: Q.running, paused: Q.paused, current: Q.current, p: Q.p });
export function enqueue(ids) {
  for (const id of ids) if (!Q.list.includes(id) && Q.current !== id) Q.list.push(id);
  notify();
  pump();
}
export function pauseOcr() { Q.paused = true; if (Q.ctrl) Q.ctrl.abort(); notify(); }
export function resumeOcr() { Q.paused = false; notify(); pump(); }
function dequeue(id) {
  Q.list = Q.list.filter((x) => x !== id);
  if (Q.current === id && Q.ctrl) { Q.skip = id; Q.ctrl.abort(); }
}
async function pump() {
  if (Q.running || Q.paused) return;
  Q.running = true;
  let did = 0, sessionDone = null;
  try {
    while (Q.list.length && !Q.paused) {
      const id = Q.list.shift();
      Q.current = id; Q.p = 0; notify();
      try { const s = await ocrPage(id); if (s) { did++; sessionDone = s; } }
      catch (e) {
        if (e && e.name === "AbortError") { if (Q.paused && Q.skip !== id) Q.list.unshift(id); }
        else {
          console.warn("FreeBooks scan: OCR failed", e);
          const p = await S.getPage(id).catch(() => null);
          if (p) { p.status = "error"; p.error = e.needsDownload ? e.message : "Couldn't read this page: " + (e.message || e); await S.savePage(p).catch(() => {}); }
          if (e.needsDownload) { Q.paused = true; toast(e.message + " Download it in the scan settings, or pick English.", { ms: 9000 }); }
        }
      }
      Q.skip = null; Q.current = null; Q.ctrl = null; notify();
    }
  } finally { Q.running = false; notify(); }
  if (did && !Q.list.length && !Q.paused && sessionDone && !location.hash.startsWith("#/scan/" + sessionDone)) {
    toast(`Scan ready to review: text recognised on ${fmt.num ? fmt.num(did) : did} page${did === 1 ? "" : "s"}.`, { action: "Review", onAction: () => go("#/scan/" + sessionDone), ms: 9000, id: "fb-scan-ready" });
  }
}
const readScore = (r) => (r.conf || 0) * Math.min(1, r.text.replace(/\s+/g, "").length / 300);
// Recognise one flattened page. Sideways or upside-down pages (it happens with
// flat-on-the-table photos) are tried the other ways round when hardly anything
// was read with confidence. Returns { r (core/ocr.js result), g (the grey page used), turns }.
export async function readPage(g, opts) {
  const { recognize } = await ocr();
  let r = await recognize(g, opts);
  if ((readScore(r) >= 35 && r.conf >= 55) || g.width * g.height < 200000) return { r, g, turns: 0 };
  let best = null;
  for (const t of [2, 1, 3]) {
    const rg = rotateGray(g.gray, g.width, g.height, t);
    const r2 = await recognize(rg, opts);
    if (readScore(r2) > readScore(best ? best.r : r) + 10) best = { r: r2, t, g: rg };
    if (best && readScore(best.r) > 60) break;
  }
  return best ? { r: best.r, g: best.g, turns: best.t } : { r, g, turns: 0 };
}
// Photo (grey) → flattened, enhanced page, exactly as a captured page is prepared.
export function preparePage(g, { corners = null, detect = true, turns = 0 } = {}) {
  const d = !corners && detect ? detectQuad(g.gray, g.width, g.height) : null;
  // A found page is pulled in by a hair so no desk shows along its edges.
  const c = corners || (d ? inset(d.corners, 0.006) : fullFrame(g.width, g.height));
  const { width: W, height: H } = pageSize(c, PAGE_MAX);
  const r = rotateGray(warpGray(g.gray, g.width, g.height, c, W, H), W, H, turns);
  const small = resizeGray(r.gray, r.width, r.height, 1000);
  return { gray: enhance(r.gray, r.width, r.height), width: r.width, height: r.height, corners: c, found: !!d, blur: blurScore(small.gray, small.width, small.height), dark: meanOf(small.gray) };
}
export const QUALITY = { BLURRY, DARK };
async function ocrPage(id) {
  const p = await S.getPage(id);
  if (!p || p.status === "done" || !p.img) return null;
  const s = await S.getSession(p.session);
  if (!s) return null;
  let g = grayCache.get(id) || (await grayOf(p.img, PAGE_MAX + 200));
  Q.ctrl = new AbortController();
  const read = await readPage(g, { lang: s.lang || "eng", signal: Q.ctrl.signal, onProgress: (x) => { Q.p = x; notifySoon(); } });
  const r = read.r;
  if (read.turns) {
    g = read.g;
    p.turns = ((p.turns || 0) + read.turns) % 4;
    p.w = g.width; p.h = g.height;
    p.img = await grayBlob(g.gray, g.width, g.height, 0, 0.86);
    p.thumb = await grayBlob(g.gray, g.width, g.height, 320, 0.8);
  }
  const lines = r.lines.map((l) => ({
    text: l.text, conf: l.conf, bbox: l.bbox, block: l.block, para: l.para, height: l.height, xheight: l.xheight,
    stroke: Math.round(strokeWidth(g.gray, g.width, g.height, l.bbox) * 100) / 100,
    words: l.words.map((w) => ({ text: w.text, conf: w.conf, bbox: w.bbox })),
  }));
  const fresh = await S.getPage(id);
  if (!fresh) return null; // removed meanwhile
  Object.assign(fresh, { turns: p.turns, w: p.w, h: p.h, img: p.img, thumb: p.thumb, status: "done", error: null,
    ocr: { lines, conf: r.conf, width: g.width, height: g.height, ms: r.ms, lang: r.lang } });
  await S.savePage(fresh);
  return s.id;
}

/* ================================================================ adding pages */

let prepChain = Promise.resolve();
// Queue a photo (Blob or canvas) for a scan: shrink, find the page, flatten, enhance, then OCR.
export function addPhoto(sessionId, src, { detect = true } = {}) {
  const p = prepChain.then(async () => {
    const photo = await shrinkPhoto(src);
    const page = { photo: photo.blob, photoW: photo.width, photoH: photo.height, turns: 0, status: "pending", edited: null, created: Date.now() };
    page.id = uid();
    await processPage(page, { detect });
    await S.addPage(sessionId, page);
    enqueue([page.id]);
    return page;
  });
  prepChain = p.catch(() => {});
  return p;
}

const IMG_ACCEPT = "image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.pdf,application/pdf";
async function addFiles(sessionId, list) {
  let n = 0, bad = 0;
  const say = (t) => toast(t, { ms: 60000, id: "fb-scan-prep" });
  say("Preparing pages…");
  for (const f of list) {
    try {
      if (/pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) {
        const { pdfPageImages } = await import("./pdf-images.js");
        const { images, skipped } = await pdfPageImages(f);
        if (!images.length) {
          const kinds = Object.keys(skipped).join(", ");
          toast(`"${f.name}" has no page pictures FreeBooks can read${kinds ? ` (it uses ${kinds})` : " (it may be a text PDF: import it as a book instead)"}.`, { ms: 9000 });
          continue;
        }
        let i = 0;
        for (const im of images) {
          say(`Preparing page ${++i} of ${images.length} from "${f.name}"…`);
          let src = im.blob;
          if (im.kind === "raw") {
            const c = canvasOf(im.width, im.height);
            const ctx = c.getContext("2d");
            const id = ctx.createImageData(im.width, im.height);
            for (let k = 0, j = 0; k < im.width * im.height; k++, j += 4) {
              if (im.channels === 1) id.data[j] = id.data[j + 1] = id.data[j + 2] = im.data[k];
              else { id.data[j] = im.data[k * 3]; id.data[j + 1] = im.data[k * 3 + 1]; id.data[j + 2] = im.data[k * 3 + 2]; }
              id.data[j + 3] = 255;
            }
            ctx.putImageData(id, 0, 0);
            src = await toBlob(c, "image/png");
          }
          await addPhoto(sessionId, src, { detect: false });
          n++;
        }
        continue;
      }
      say(`Preparing page ${n + 1}…`);
      await addPhoto(sessionId, f, { detect: true });
      n++;
    } catch (e) { bad++; console.warn(e); toast(e.message || `Couldn't add "${f.name}".`); }
  }
  if (n) toast(`${n} page${n === 1 ? "" : "s"} added. Reading the text in the background…`, { id: "fb-scan-prep" });
  else toast(bad ? "No pages were added." : "No pages were added.", { id: "fb-scan-prep", ms: 4000 });
  return n;
}
async function chooseFiles(sessionId) {
  const fs = await pickFiles({ accept: IMG_ACCEPT, multiple: true });
  if (fs.length) await addFiles(sessionId, fs);
  return fs.length;
}

/* ================================================================ camera */

let CAM = null; // the open camera overlay
export const cameraOpen = () => !!CAM;

export async function openCamera(sessionId, { onClose } = {}) {
  if (CAM) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    // No live camera (old browser, or not a secure page): the phone's own camera app via a file input.
    const fs = await pickFiles({ accept: "image/*", multiple: true, capture: "environment" });
    if (fs.length) await addFiles(sessionId, fs);
    onClose && onClose(fs.length);
    return;
  }
  const video = h("video", { playsinline: "", muted: "", autoplay: "", "aria-hidden": "true" });
  video.muted = true; video.playsInline = true;
  const overlay = h("canvas.scan-overlay", { "aria-hidden": "true" });
  const hint = h("p.scan-cam-hint", "Starting the camera…"); // the visible hint changes ~4 times a second; screen readers get it from hintLive, throttled
  const hintLive = h("p.sr-only", { role: "status", "aria-live": "polite" });
  let spoken = "", spokeAt = 0, spokeTimer = 0;
  const setHint = (t, now = false) => {
    if (hint.textContent !== t) hint.textContent = t;
    const speak = () => { spokeTimer = 0; if (hint.textContent !== spoken) { spoken = hint.textContent; spokeAt = Date.now(); hintLive.textContent = ""; setTimeout(() => { hintLive.textContent = spoken; }, 30); } };
    if (now) { clearTimeout(spokeTimer); speak(); }
    else if (!spokeTimer && t !== spoken) spokeTimer = setTimeout(speak, Math.max(300, 4000 - (Date.now() - spokeAt)));
  };
  const strip = h("div.scan-strip", { "aria-label": "Pages taken" });
  const count = h("span.scan-count", "0");
  const shutter = h("button.scan-shutter", { type: "button", "aria-label": "Take a photo of the page (Space)", title: "Take a photo (Space)" }, h("span"));
  const doneBtn = h("button.btn.primary.scan-cam-done", { type: "button" }, "Done ", count);
  const autoIn = h("input", { type: "checkbox", "aria-label": "Take the photo automatically when the page is steady" });
  autoIn.checked = !!localStorage.getItem("freebooks.scanAuto");
  const torchBtn = iconBtn("sun", "Light", () => toggleTorch());
  torchBtn.setAttribute("aria-pressed", "false");
  torchBtn.hidden = true;
  const pickBtn = iconBtn("upload", "Choose photos or a PDF instead", async () => { const n = await chooseFiles(sessionId); taken += n; count.textContent = String(taken); });
  const root = h("div.scan-cam", { role: "dialog", "aria-modal": "true", "aria-label": "Scan pages with the camera", dataset: { nav: "capture" } },
    h("div.scan-cam-view", video, overlay, h("div.scan-flash")),
    h("div.scan-cam-top",
      iconBtn("close", "Close the camera", () => close()),
      h("label.scan-auto", h("span.switch", autoIn, h("i")), h("span", "Auto")),
      torchBtn, pickBtn),
    hint, hintLive,
    h("div.scan-cam-bottom", strip, shutter, doneBtn));
  document.body.append(root);
  document.documentElement.classList.add("scan-cam-on");
  let stream = null, track = null, timer = 0, taken = 0, busy = false, torch = false;
  let lastQuad = null, steady = 0, armed = true, lostFor = 0;
  const work = canvasOf(320, 240);
  const wctx = work.getContext("2d", { willReadFrequently: true });

  async function toggleTorch() {
    if (!track) return;
    torch = !torch;
    try { await track.applyConstraints({ advanced: [{ torch }] }); torchBtn.classList.toggle("on", torch); torchBtn.setAttribute("aria-pressed", String(torch)); } catch { torch = false; }
  }
  function close() {
    if (!CAM) return;
    clearInterval(timer);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    root.remove();
    document.documentElement.classList.remove("scan-cam-on");
    removeEventListener("keydown", onKey, true);
    removeEventListener("hashchange", close);
    clearTimeout(spokeTimer);
    CAM = null;
    prepChain.then(() => onClose && onClose(taken));
  }
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if ((e.key === " " || e.key === "Enter") && (e.target === document.body || e.target === shutter || !root.contains(e.target))) { e.preventDefault(); e.stopPropagation(); snap(); return; }
    // Keep the app's own shortcuts away while the camera is open.
    if (!root.contains(e.target) && e.key.length === 1) e.stopPropagation();
  };
  CAM = { close, root };
  addEventListener("keydown", onKey, true);
  addEventListener("hashchange", close);
  shutter.onclick = () => snap();
  doneBtn.onclick = () => close();
  autoIn.onchange = () => { try { autoIn.checked ? localStorage.setItem("freebooks.scanAuto", "1") : localStorage.removeItem("freebooks.scanAuto"); } catch {} };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
  } catch (e) {
    const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
    setHint(denied ? "Camera access was refused. You can still choose photos." : "No camera could be started.", true);
    root.querySelector(".scan-cam-view").replaceWith(h("div.scan-cam-view.scan-cam-off", emptyState("photo", denied ? "Camera not allowed" : "No camera",
      denied ? "Allow the camera for this site in your browser's settings, or use photos you've already taken." : "Use photos you've already taken, or a scanned PDF.",
      btn("primary", "upload", "Choose photos or PDF", async () => { const n = await chooseFiles(sessionId); taken += n; count.textContent = String(taken); }))));
    shutter.disabled = true;
    return;
  }
  if (!CAM) { stream.getTracks().forEach((t) => t.stop()); return; }
  track = stream.getVideoTracks()[0];
  try { const caps = track.getCapabilities ? track.getCapabilities() : {}; if (caps.torch) torchBtn.hidden = false; } catch {}
  video.srcObject = stream;
  await video.play().catch(() => {});
  shutter.focus();
  setHint("Fit one page inside the frame, then tap the button.", true);
  timer = setInterval(watch, 280);

  // Where the video sits on screen (object-fit: contain).
  function viewBox() {
    const r = video.getBoundingClientRect(), vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.min(r.width / vw, r.height / vh);
    return { x: (r.width - vw * s) / 2, y: (r.height - vh * s) / 2, s, w: r.width, h: r.height };
  }
  function draw(q) {
    const b = viewBox();
    const dpr = Math.min(2, devicePixelRatio || 1);
    overlay.width = Math.round(b.w * dpr); overlay.height = Math.round(b.h * dpr);
    const ctx = overlay.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, b.w, b.h);
    if (!q) return;
    ctx.beginPath();
    q.forEach(([x, y], i) => { const X = b.x + x * b.s, Y = b.y + y * b.s; if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.closePath();
    ctx.fillStyle = "rgba(60, 160, 255, 0.18)"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = steady >= 3 ? "#3ddc84" : "#4aa3ff"; ctx.stroke();
  }
  function watch() {
    if (!video.videoWidth || busy || document.hidden) return;
    const vw = video.videoWidth, vh = video.videoHeight, s = 320 / Math.max(vw, vh);
    work.width = Math.round(vw * s); work.height = Math.round(vh * s);
    wctx.drawImage(video, 0, 0, work.width, work.height);
    const d = wctx.getImageData(0, 0, work.width, work.height).data;
    const g = new Uint8Array(work.width * work.height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    const bright = meanOf(g);
    const found = detectQuad(g, work.width, work.height, { work: 320 });
    const q = found ? found.corners.map(([x, y]) => [x / s, y / s]) : null;
    if (q && lastQuad) {
      const diag = Math.hypot(vw, vh);
      const move = Math.max(...q.map((p, i) => Math.hypot(p[0] - lastQuad[i][0], p[1] - lastQuad[i][1]))) / diag;
      steady = move < 0.02 ? steady + 1 : 0;
      if (move > 0.15) armed = true;
    } else steady = 0;
    if (!q) { lostFor++; if (lostFor > 2) armed = true; } else lostFor = 0;
    lastQuad = q;
    draw(q);
    setHint(bright < 55 ? "Too dark: turn on a light" + (torchBtn.hidden ? "." : " or tap Light.")
      : q ? (steady >= 3 ? "Hold still…" : "Page found.") + (autoIn.checked ? (armed ? " Taking it when steady." : " Turn the page for the next one.") : " Tap the button to take it.")
      : "Fit one page inside the frame" + (taken ? `, then tap the button (${taken} taken).` : ", then tap the button."));
    if (autoIn.checked && armed && q && steady >= 4 && bright >= 55) { armed = false; snap(); }
  }
  async function snap() {
    if (busy || !video.videoWidth) return;
    busy = true;
    try {
      const c = canvasOf(video.videoWidth, video.videoHeight);
      c.getContext("2d").drawImage(video, 0, 0);
      root.classList.add("flash");
      setTimeout(() => root.classList.remove("flash"), 180);
      haptic("tap");
      taken++;
      count.textContent = String(taken);
      const thumb = canvasOf(Math.round(c.width * 64 / c.height), 64);
      thumb.getContext("2d").drawImage(c, 0, 0, thumb.width, thumb.height);
      const img = h("img", { alt: "Page " + taken, src: thumb.toDataURL("image/jpeg", 0.7) });
      strip.append(img);
      strip.scrollLeft = strip.scrollWidth;
      setHint(`Page ${taken} taken.`, true);
      addPhoto(sessionId, c).catch((e) => toast(e.message || "Couldn't keep that photo."));
    } finally { setTimeout(() => { busy = false; }, 350); }
  }
}

/* ================================================================ corner editor */

async function adjustDialog(p) {
  const url = URL.createObjectURL(p.photo);
  const W = p.photoW, H = p.photoH;
  let corners = (p.corners || fullFrame(W, H)).map((c) => c.slice());
  let turns = p.turns || 0;
  const img = h("img", { src: url, alt: "", draggable: "false" });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "scan-adj-lines");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  svg.append(poly);
  const names = ["Top-left", "Top-right", "Bottom-right", "Bottom-left"];
  const handles = names.map((n, i) => h("button.scan-handle", { type: "button", "aria-label": `${n} corner of the page. Arrow keys move it, Shift moves faster.`, dataset: { i: String(i) } }));
  const stage = h("div.scan-adj", { style: { aspectRatio: `${W} / ${H}` } }, img, svg, ...handles);
  stage.style.setProperty("--ar", String(W / H));
  const turnLabel = h("span.small.muted", "");
  const place = () => {
    poly.setAttribute("points", corners.map((c) => c.join(",")).join(" "));
    handles.forEach((hd, i) => { hd.style.left = (corners[i][0] / W) * 100 + "%"; hd.style.top = (corners[i][1] / H) * 100 + "%"; });
    turnLabel.textContent = turns ? `Text will be turned ${turns * 90}° clockwise.` : "";
  };
  handles.forEach((hd, i) => {
    hd.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      hd.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = stage.getBoundingClientRect();
        corners[i] = [clamp(((ev.clientX - r.left) / r.width) * W, 0, W), clamp(((ev.clientY - r.top) / r.height) * H, 0, H)];
        place();
      };
      const up = () => { hd.removeEventListener("pointermove", move); hd.removeEventListener("pointerup", up); hd.removeEventListener("pointercancel", up); };
      hd.addEventListener("pointermove", move); hd.addEventListener("pointerup", up); hd.addEventListener("pointercancel", up);
    });
    hd.addEventListener("keydown", (e) => {
      const step = (e.shiftKey ? 0.03 : 0.005) * Math.max(W, H);
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!d) return;
      e.preventDefault();
      corners[i] = [clamp(corners[i][0] + d[0], 0, W), clamp(corners[i][1] + d[1], 0, H)];
      place();
    });
  });
  const tools = h("div.row.wrap.scan-adj-tools",
    btn("ghost.sm", "search", "Find the page", async () => { const g = await grayOf(p.photo, PHOTO_MAX); const d = detectQuad(g.gray, g.width, g.height); if (d) { corners = d.corners; place(); } else toast("Couldn't find the page edges: drag the corners."); }),
    btn("ghost.sm", "fullscreen", "Whole photo", () => { corners = fullFrame(W, H); place(); }),
    rotTextBtn(ROT_L, "Turn left", () => { turns = (turns + 3) % 4; place(); }),
    rotTextBtn(ROT_R, "Turn right", () => { turns = (turns + 1) % 4; place(); }),
    turnLabel);
  place();
  const ok = await dialog({ title: "Page edges", wide: true, body: h("div.stack", h("p.small.muted", "Drag the four corners onto the corners of the page (or use Tab and the arrow keys)."), stage, tools),
    actions: [{ label: "Cancel", value: false }, { label: "Apply", value: true, primary: true }] });
  URL.revokeObjectURL(url);
  if (!ok) return false;
  p.corners = corners; p.turns = turns;
  return true;
}

/* ================================================================ views */

let viewOffs = [];
const cleanupView = () => { viewOffs.forEach((f) => { try { f(); } catch {} }); viewOffs = []; };
const thumbUrl = (() => { const m = new Map(); return (p) => { const k = p.id + ":" + (p.thumb ? p.thumb.size : 0) + ":" + (p.turns || 0); if (!m.has(k)) { if (m.size > 400) { for (const [kk, u] of m) { URL.revokeObjectURL(u); m.delete(kk); if (m.size < 300) break; } } m.set(k, p.thumb ? URL.createObjectURL(p.thumb) : ""); } return m.get(k); }; })();

function langPicker(value, onChange) {
  const sel = h("select.input.sm-select.scan-lang", { "aria-label": "Language of the text" });
  const fill = async () => {
    const o = await ocr();
    const have = await o.installedLangs();
    const cur = sel.value || value || "eng";
    sel.replaceChildren(...o.LANGS.filter((l) => have.includes(l.code)).map((l) => h("option", { value: l.code, selected: l.code === cur }, l.name)),
      h("option", { value: "+more" }, "More languages…"));
    if (!have.includes(cur)) sel.value = "eng";
  };
  sel.onchange = async () => {
    if (sel.value === "+more") { await languagesDialog(); await fill(); onChange && onChange(sel.value); return; }
    onChange && onChange(sel.value);
  };
  fill();
  return sel;
}
async function languagesDialog() {
  const o = await ocr();
  const list = h("div.list.scan-langs");
  const render = async () => {
    const have = await o.installedLangs();
    list.replaceChildren(...o.LANGS.map((l) => {
      const status = h("span.small.muted", l.bundled ? "Built in" : have.includes(l.code) ? "On this device" : "About 2–4 MB");
      const act = l.bundled ? null : have.includes(l.code)
        ? btn("ghost.sm", "delete", "Remove", async () => { await o.removeLang(l.code); render(); }, { "aria-label": "Remove " + l.name })
        : btn("sm", "download", "Download", async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { await o.downloadLang(l.code, { onProgress: (p) => { status.textContent = p ? Math.round(p * 100) + "%" : "Downloading…"; } }); toast(l.name + " is ready, also offline."); }
          catch (er) { toast(er.message); }
          render();
        }, { "aria-label": "Download " + l.name });
      return h("div.item", h("div.meta", h("div.title", l.name), status), act);
    }));
  };
  await render();
  await dialog({ title: "Text languages", body: h("div.stack", h("p.small.muted", "English is built in. Other languages are downloaded once from the jsDelivr CDN (only when you tap Download) and kept on this device for offline use. Your pages are never uploaded."), list), actions: [{ label: "Done" }] });
}

export async function scanView(params = {}, query = {}) {
  cleanupView();
  if (params.id) return reviewView(params.id, query);
  return startView(query);
}

async function startNew({ camera, lang, bookId = null }) {
  const s = await S.newSession({ lang: lang || localStorage.getItem("freebooks.scanLang") || "eng", bookId });
  if (camera) openCamera(s.id, { onClose: (n) => { go("#/scan/" + s.id); if (!n) toast("No pages taken yet: tap Take photos to start."); } });
  else { const n = await chooseFiles(s.id); if (n) go("#/scan/" + s.id); else await S.deleteSession(s.id); }
}

async function startView() {
  const page = h("div.page.scan-page.scan-start");
  const lang = langPicker(localStorage.getItem("freebooks.scanLang") || "eng", (v) => { try { localStorage.setItem("freebooks.scanLang", v); } catch {} });
  page.append(
    h("div.page-head", h("h1", "Scan a textbook")),
    h("div.card.scan-hero",
      h("div.scan-hero-ic", { html: icon("photo"), "aria-hidden": "true" }),
      h("div.grow.stack",
        h("p", "Photograph the pages of a printed book, or choose photos or a scanned PDF. FreeBooks finds each page, straightens it, reads the text and saves it as a book you can read, search, highlight and listen to."),
        h("p.small.muted", h("span.scan-inline-ic", { html: icon("shield") }), " Everything happens on this device. Nothing is uploaded."),
        h("div.row.wrap",
          btn("primary.scan-camera-btn", "photo", "Take photos", () => startNew({ camera: true, lang: lang.value })),
          btn("scan-files-btn", "upload", "Choose photos or PDF", () => startNew({ camera: false, lang: lang.value })),
          h("label.row.scan-lang-row", h("span.small.muted", "Language"), lang)))));
  const [sessions, books] = await Promise.all([S.allSessions(), allBooks()]);
  const byId = new Map(books.map((b) => [b.id, b]));
  const open = sessions.filter((s) => !s.bookId || !byId.has(s.bookId));
  if (open.length) {
    page.append(h("h2.section", "Unfinished scans"));
    const list = h("div.list.scan-sessions");
    for (const s of open) {
      const first = s.pages && s.pages[0] ? await S.getPage(s.pages[0]) : null;
      list.append(h("div.item",
        h("div.thumb.scan-sthumb", first && first.thumb ? h("img", { src: thumbUrl(first), alt: "" }) : h("span", { html: icon("file") })),
        h("a.meta", { href: "#/scan/" + s.id }, h("div.title", s.title || "Untitled scan"), h("div.sub", `${s.pages.length} page${s.pages.length === 1 ? "" : "s"} · started ${fmt.ago ? fmt.ago(s.created) : new Date(s.created).toLocaleDateString()}`)),
        iconBtn("delete", "Delete this scan", async () => { if (await confirmDialog("Delete this scan?", "Its photos and recognised text are removed from this device.", "Delete", true)) { await S.deleteSession(s.id); go("#/scan?r=" + Date.now()); } })));
    }
    page.append(list);
  }
  const scanned = books.filter((b) => b.scanned && b.scanId);
  if (scanned.length) {
    page.append(h("h2.section", "Your scanned books"));
    page.append(h("div.list", scanned.map((b) => h("div.item",
      h("a.meta", { href: readHref(b.id) }, h("div.title", b.title), h("div.sub", [b.pages ? `${b.pages} pages` : "", (b.subjects || []).filter((x) => x !== "Scanned")[0] || ""].filter(Boolean).join(" · "))),
      btn("ghost.sm", "add", "Add pages", () => go("#/scan/" + b.scanId), { "aria-label": "Add pages to " + b.title })))));
  }
  page.append(h("details.card.scan-tips", h("summary", "Tips for a good scan"),
    h("ul",
      h("li", "Lay the book flat on a dark table, in good even light. Avoid your own shadow."),
      h("li", "Hold the phone straight above the page; one page per photo works best."),
      h("li", "Turn on Auto to take each page as soon as it's steady, then just turn the pages."),
      h("li", "Blurry or dark pages are flagged so you can retake them."),
      h("li", "Lines that start with # in the review become chapter titles (## sections)."))));
  return page;
}

async function reviewView(id) {
  const s = await S.getSession(id);
  if (!s) return h("div.page", emptyState("photo", "Scan not found", "It may have been deleted.", h("a.btn.primary", { href: "#/scan" }, "Scan a textbook")));
  const book = s.bookId ? await getBook(s.bookId) : null;
  const page = h("div.page.scan-page.scan-review");
  const title = h("input.input.scan-title", { value: s.title || (book && book.title) || "", placeholder: "e.g. Biology, Year 10", "aria-label": "Book title", maxlength: "200" });
  const subjList = h("datalist", { id: "scan-subjects" }, SUBJECTS.map((x) => h("option", { value: x })));
  const subject = h("input.input.scan-subject", { value: s.subject || "", placeholder: "Subject (optional)", "aria-label": "Subject", list: "scan-subjects", maxlength: "100" });
  const saveMeta = debounce(async () => { const cur = await S.getSession(id); if (!cur) return; cur.title = title.value.trim(); cur.subject = subject.value.trim(); await S.saveSession(cur); }, 400);
  title.oninput = saveMeta; subject.oninput = saveMeta;
  const lang = langPicker(s.lang || "eng", async (v) => {
    if (v === "+more") return;
    const cur = await S.getSession(id);
    if (!cur || cur.lang === v) return;
    cur.lang = v; await S.saveSession(cur);
    const pages = await S.sessionPages(cur);
    if (pages.some((p) => p.status === "done") && await confirmDialog("Read the pages again?", "Recognise the text of every page again in the new language? Your own edits are kept.", "Read again")) {
      for (const p of pages) { if (p.status !== "pending") { p.status = "pending"; await S.savePage(p); } }
      enqueue(pages.map((p) => p.id));
    }
  });
  // Live text names the page being read; the changing percentage is outside the live text (aria-hidden), so OCR progress is announced per page, not per percent.
  const progText = h("span"), progPct = h("span", { "aria-hidden": "true" });
  const progress = h("div.scan-progress", { role: "status", "aria-live": "polite" }, progText, progPct);
  const setProgress = (t, pct = "") => { if (progText.textContent !== t) progText.textContent = t; progPct.textContent = pct ? " " + pct : ""; };
  const bar = h("div.dl-bar.scan-bar", h("i"));
  const pauseBtn = btn("ghost.sm.scan-pause", "pause", "Pause", () => (Q.paused ? resumeOcr() : pauseOcr()));
  const saveBtn = btn("primary.scan-save", "check", book ? "Update the book" : "Save to library", () => save());
  const grid = h("div.scan-grid", { role: "list", "aria-label": "Scanned pages" });
  page.append(
    h("div.page-head", h("h1", book ? "Add pages" : "Review your scan"), book ? h("div.row.wrap", h("a.btn.ghost.sm", { href: readHref(book.id) }, "Open the book"), studyMixLink(book.id, "btn ghost sm")) : null),
    h("div.card.scan-meta",
      h("label.field", h("span", "Title"), title),
      h("label.field", h("span", "Subject"), subject, subjList),
      h("label.field", h("span", "Language of the text"), lang)),
    h("div.card.scan-status", h("div.row", progress, pauseBtn), bar),
    h("div.row.wrap.scan-actions",
      btn("scan-more-cam", "photo", "Take more photos", () => openCamera(id, { onClose: () => render() })),
      btn("scan-more-files", "upload", "Add photos or PDF", async () => { await chooseFiles(id); render(); }),
      h("span.grow"),
      saveBtn),
    grid,
    h("p.small.muted.scan-foot", "Text recognition runs on this device, in the background: you can keep using FreeBooks meanwhile. Pages are kept until you delete the scan (about 0.5 MB each)."));

  let pages = [];
  async function render() {
    const cur = await S.getSession(id);
    if (!cur) return;
    pages = await S.sessionPages(cur);
    const pend = pages.filter((p) => p.status === "pending").map((p) => p.id);
    // Resume pages left over from an earlier visit (or a reload).
    const missing = pend.filter((x) => !Q.list.includes(x) && Q.current !== x);
    if (missing.length && !Q.paused) enqueue(missing);
    grid.replaceChildren(...(pages.length ? pages.map((p, i) => item(p, i)) : [emptyState("photo", "No pages yet", "Take photos of the pages, or choose photos or a scanned PDF.",
      btn("primary", "photo", "Take photos", () => openCamera(id, { onClose: () => render() })), btn("", "upload", "Choose files", async () => { await chooseFiles(id); render(); }))]));
    status();
  }
  function status() {
    const done = pages.filter((p) => p.status === "done").length, err = pages.filter((p) => p.status === "error").length;
    const left = pages.length - done - err;
    const cur = pages.findIndex((p) => p.id === Q.current);
    if (!pages.length) setProgress("No pages yet.");
    else if (!left) setProgress(`All ${pages.length} page${pages.length === 1 ? "" : "s"} read${err ? `, ${err} couldn't be read` : ""}. Check the text, then save.`);
    else if (Q.paused) setProgress(`Paused: ${left} page${left === 1 ? "" : "s"} still to read.`);
    else if (cur >= 0) setProgress(`Reading page ${cur + 1} of ${pages.length}…`, Math.round(Q.p * 100) + "%");
    else setProgress(`Waiting to read ${left} page${left === 1 ? "" : "s"}…`);
    bar.firstChild.style.width = pages.length ? Math.round(((done + err + (cur >= 0 ? Q.p : 0)) / pages.length) * 100) + "%" : "0%";
    pauseBtn.hidden = !left;
    bar.hidden = !left;
    pauseBtn.lastChild.textContent = Q.paused ? "Resume" : "Pause";
    pauseBtn.firstChild.innerHTML = icon(Q.paused ? "play" : "pause");
    // Live percentage on the page being read.
    for (const el of grid.querySelectorAll(".scan-item")) {
      const st = el.querySelector(".scan-st");
      if (el.dataset.id === Q.current && st) st.textContent = `Reading… ${Math.round(Q.p * 100)}%`;
    }
  }
  function item(p, i) {
    const warns = pageWarnings(p);
    const st = p.status === "done" ? `${Math.round(p.ocr.conf || 0)}% sure · ${(p.ocr.lines || []).length} lines` : p.status === "error" ? (p.error || "Couldn't read") : Q.current === p.id ? `Reading… ${Math.round(Q.p * 100)}%` : Q.paused ? "Paused" : "Waiting…";
    const label = `Page ${i + 1}`;
    return h("div.scan-item", { role: "listitem", dataset: { id: p.id, status: p.status }, "aria-label": label },
      h("button.scan-thumb", { type: "button", title: "Check the text of " + label.toLowerCase(), "aria-label": `${label}: check and edit its text`, onclick: () => openEditor(id, i) },
        p.thumb ? h("img", { src: thumbUrl(p), alt: "", loading: "lazy" }) : h("span", { html: icon("file") }),
        h("span.scan-num", String(i + 1))),
      h("div.scan-info",
        h("div.small.scan-st", st),
        warns.length ? h("div.chips", warns.map((w) => h("span.chip.scan-warn", { title: w.tip }, w.text))) : null),
      h("div.scan-tools",
        iconBtn("prev", `Move ${label.toLowerCase()} earlier`, () => S.movePage(id, p.id, -1).then(render)),
        iconBtn("next", `Move ${label.toLowerCase()} later`, () => S.movePage(id, p.id, 1).then(render)),
        rotBtn(ROT_R, `Turn ${label.toLowerCase()} right`, () => redo(p, () => { p.turns = ((p.turns || 0) + 1) % 4; })),
        iconBtn("tune", `Page edges of ${label.toLowerCase()}`, async () => { if (await adjustDialog(p)) redo(p); }),
        iconBtn("delete", `Delete ${label.toLowerCase()}`, async () => {
          if (!(await confirmDialog(`Delete ${label.toLowerCase()}?`, "The photo and its text are removed from this scan.", "Delete", true))) return;
          dequeue(p.id); await S.removePage(id, p.id); render();
        })));
  }
  async function redo(p, change) {
    dequeue(p.id);
    if (change) change();
    await processPage(p);
    p.edited = null;
    await S.savePage(p);
    enqueue([p.id]);
    render();
  }
  async function save() {
    const cur = await S.getSession(id);
    if (!cur) return;
    cur.title = title.value.trim(); cur.subject = subject.value.trim();
    await S.saveSession(cur);
    const ps = await S.sessionPages(cur);
    if (!ps.length) { toast("Add some pages first."); return; }
    const left = ps.filter((p) => p.status === "pending").length;
    if (left && !(await confirmDialog("Some pages aren't read yet", `${left} page${left === 1 ? " is" : "s are"} still being read. Save now without ${left === 1 ? "it" : "them"}? (Add them later with "Add pages".)`, "Save now"))) return;
    saveBtn.disabled = true;
    try {
      let cover = null;
      const first = ps.find((p) => p.img);
      if (first) { const g = await grayOf(first.img, 600); cover = await grayBlob(g.gray, g.width, g.height, 0, 0.85); }
      const b = await S.saveScanBook(id, { cover });
      const smHref = studyMixHref(b.id);
      toast(book ? `Updated "${b.title}".` : `Saved "${b.title}" to your library.`, smHref ? { action: "Listen in Study Mix", onAction: () => location.assign(smHref), ms: 9000, id: "fb-scan-studymix" } : undefined);
      go(readHref(b.id));
    } catch (e) { toast(e.message || "Couldn't save the book."); }
    finally { saveBtn.disabled = false; }
  }
  const sub = () => status();
  Q.subs.add(sub);
  viewOffs.push(() => Q.subs.delete(sub));
  let renderTimer = 0;
  viewOffs.push(on("scan", (e) => { if (e && e.session === id) { clearTimeout(renderTimer); renderTimer = setTimeout(() => { if (document.body.contains(page)) render(); }, 120); } }));
  const offHash = () => { if (!location.hash.startsWith("#/scan/" + id)) cleanupView(); };
  addEventListener("hashchange", offHash, { once: true });
  await render();
  // Warm the engine while the first page is being prepared.
  ocr().then((o) => o.prepare({ lang: s.lang || "eng" })).catch(() => {});
  return page;
}

/* ================================================================ page editor */

async function openEditor(sessionId, index) {
  const s = await S.getSession(sessionId);
  if (!s) return;
  let pages = await S.sessionPages(s);
  let i = clamp(index, 0, pages.length - 1);
  const texts = () => S.pageTexts(pages);
  let all = texts();
  const imgBox = h("div.scan-ed-img");
  const ta = h("textarea.input.scan-ed-ta", { spellcheck: "true", "aria-label": "Recognised text (editable)", "aria-describedby": "scan-ed-help" });
  const mirror = h("div.scan-ed-mirror", { "aria-hidden": "true" });
  const lowList = h("p.small.scan-ed-low");
  const head = h("h2.scan-ed-title", "");
  const help = h("p.small.muted", { id: "scan-ed-help" }, "Words the reader wasn't sure about are highlighted. Lines starting with # become chapter titles, ## sections. Leave a blank line between paragraphs.");
  const tabs = h("div.chips.scan-ed-tabs", { role: "group", "aria-label": "Show" },
    h("button.chip.on", { type: "button", "aria-pressed": "true", onclick: () => setTab("text") }, "Text"),
    h("button.chip", { type: "button", "aria-pressed": "false", onclick: () => setTab("img") }, "Picture"));
  const root = h("div.scan-editor", { role: "dialog", "aria-modal": "true", "aria-label": "Check the text of a page" },
    h("div.scan-ed-top",
      iconBtn("back", "Back to the pages", () => close(), "scan-editor-close"),
      head,
      iconBtn("prev", "Previous page", () => show(i - 1)),
      iconBtn("next", "Next page", () => show(i + 1))),
    tabs,
    h("div.scan-ed-body", imgBox, h("div.scan-ed-text", h("div.scan-ed-wrap", mirror, ta), lowList, help)),
    h("div.scan-ed-foot",
      btn("ghost.sm", "back", "Use the recognised text", async () => { const p = pages[i]; p.edited = null; await S.savePage(p); all = texts(); fill(); toast("Back to the recognised text."); }),
      btn("ghost.sm", "history", "Read this page again", async () => { const p = pages[i]; dequeue(p.id); p.status = "pending"; p.edited = null; await S.savePage(p); enqueue([p.id]); close(); }),
      h("span.grow"),
      btn("primary.sm", "check", "Done", () => close())));
  root.classList.add("tab-text");
  function setTab(t) {
    root.classList.toggle("tab-text", t === "text"); root.classList.toggle("tab-img", t === "img");
    tabs.querySelectorAll("button").forEach((b, k) => { const on = (k === 0) === (t === "text"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  }
  let imgUrl = "";
  const marks = () => {
    const p = pages[i];
    const v = ta.value;
    const rs = lowConfidence(v, p.ocr && p.ocr.lines);
    let out = "", at = 0;
    for (const [a, b] of rs) { out += esc(v.slice(at, a)) + "<mark>" + esc(v.slice(a, b)) + "</mark>"; at = b; }
    out += esc(v.slice(at)) + "\n";
    mirror.innerHTML = out;
    mirror.scrollTop = ta.scrollTop;
    lowList.textContent = rs.length ? `${rs.length} word${rs.length === 1 ? "" : "s"} to check.` : (p.ocr ? "No doubtful words on this page." : "");
  };
  function fill() {
    const p = pages[i];
    ta.value = all[i] || "";
    marks();
  }
  function show(k) {
    if (k < 0 || k >= pages.length) return;
    i = k;
    const p = pages[i];
    head.textContent = `Page ${i + 1} of ${pages.length}`;
    if (imgUrl) URL.revokeObjectURL(imgUrl);
    imgUrl = p.img ? URL.createObjectURL(p.img) : "";
    const pic = h("img", { src: imgUrl, alt: `Photo of page ${i + 1}` });
    const box = h("div.scan-ed-pic", pic);
    if (p.ocr && p.w) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", `0 0 ${p.ocr.width || p.w} ${p.ocr.height || p.h}`);
      svg.setAttribute("class", "scan-ed-boxes");
      let n = 0;
      for (const l of p.ocr.lines || []) for (const w of l.words || []) {
        if (!(w.conf < 70 && /[\p{L}\p{N}]/u.test(w.text))) continue;
        const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        const k = n++;
        r.setAttribute("x", w.bbox.x0); r.setAttribute("y", w.bbox.y0); r.setAttribute("width", w.bbox.x1 - w.bbox.x0); r.setAttribute("height", w.bbox.y1 - w.bbox.y0);
        r.addEventListener("click", () => {
          const rs = lowConfidence(ta.value, p.ocr.lines);
          const m = rs[Math.min(k, rs.length - 1)];
          setTab("text");
          if (m) { ta.focus(); ta.setSelectionRange(m[0], m[1]); }
        });
        const t = document.createElementNS("http://www.w3.org/2000/svg", "title");
        t.textContent = "Check: " + w.text;
        r.append(t);
        svg.append(r);
      }
      box.append(svg);
    }
    imgBox.replaceChildren(box, p.status !== "done" ? h("p.small.muted", p.status === "error" ? p.error || "Couldn't read this page." : "Still reading this page…") : null);
    fill();
  }
  const saveEdit = debounce(async () => {
    const p = pages[i];
    const v = ta.value;
    p.edited = v === all[i] && typeof p.edited !== "string" ? null : v;
    all[i] = v;
    await S.savePage(p);
  }, 400);
  ta.addEventListener("input", () => { marks(); saveEdit(); });
  ta.addEventListener("scroll", () => { mirror.scrollTop = ta.scrollTop; });
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); show(i + 1); }
    else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); show(i - 1); }
  };
  function close() {
    saveEdit.flush ? saveEdit.flush() : null;
    // Save straight away too (debounce may not have fired).
    const p = pages[i];
    if (p && ta.value !== all[i]) { p.edited = ta.value; S.savePage(p); }
    removeEventListener("keydown", onKey, true);
    removeEventListener("hashchange", close);
    if (imgUrl) URL.revokeObjectURL(imgUrl);
    root.remove();
    document.documentElement.classList.remove("scan-ed-on");
  }
  addEventListener("keydown", onKey, true);
  addEventListener("hashchange", close, { once: true });
  document.body.append(root);
  document.documentElement.classList.add("scan-ed-on");
  show(i);
  ta.focus();
}

/* ================================================================ app hooks */

// Book menu entries for scanned books.
export function scanBookMenu(b) {
  if (!b || !b.scanned || !b.scanId) return [];
  return [{ label: "Add scanned pages / fix the text…", icon: "photo", onclick: () => go("#/scan/" + b.scanId) }];
}

// After start-up: offer to finish scans whose text wasn't read yet (OCR stopped by a reload).
export async function resumeHint() {
  try {
    if (indexedDB.databases && !(await indexedDB.databases()).some((d) => d.name === "freebooks-scans")) return;
    for (const s of await S.allSessions()) {
      const ps = await S.sessionPages(s);
      const left = ps.filter((p) => p.status === "pending").length;
      if (left && !location.hash.startsWith("#/scan/" + s.id)) {
        toast(`A scan has ${left} page${left === 1 ? "" : "s"} still to read.`, { action: "Continue", onAction: () => go("#/scan/" + s.id), ms: 10000, id: "fb-scan-resume" });
        return;
      }
    }
  } catch {}
}

// For the browser checks (tests/scan-browser.mjs): the open scan's pages and their texts.
export async function scanDebug() {
  const m = /^#\/scan\/([^?/]+)/.exec(location.hash);
  const s = m ? await S.getSession(decodeURIComponent(m[1])) : null;
  const ps = s ? await S.sessionPages(s) : [];
  const texts = ps.length ? S.pageTexts(ps) : [];
  return { queue: ocrState(), camera: cameraOpen(), session: s ? s.id : null,
    pages: ps.map((p, i) => ({ id: p.id, status: p.status, conf: p.ocr ? p.ocr.conf : null, blur: p.blur, dark: p.dark, found: !!p.found, w: p.w, h: p.h, text: texts[i] })) };
}
