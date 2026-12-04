// In-app camera: photo, video and burst, grid, self-timer, front / back,
// torch and zoom where the camera has them, and QR / barcode reading where
// the browser has BarcodeDetector. Everything stays on this device: frames go
// from the camera to a canvas to the local library, nothing is sent anywhere.
import { h, icon, iconBtn, toast, haptic, keepAwake, device } from "../core/core.js";
import { store } from "./store.js";
import { importFiles } from "./library.js";
import { modes } from "./viewer.js";

const pad = (n) => String(n).padStart(2, "0");
export const stampName = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const MODES = [["photo", "Photo"], ["video", "Video"], ["burst", "Burst"]];
const TIMERS = [0, 3, 10];
const BURST_N = 10, BURST_MS = 250;
const canCamera = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

export function cameraError(e) {
  const n = e && e.name;
  if (!window.isSecureContext) return "The camera only works on a secure (https) page.";
  if (n === "NotAllowedError" || n === "SecurityError") return "Camera access was blocked. Allow the camera for this site in your browser's settings, then try again.";
  if (n === "NotFoundError" || n === "OverconstrainedError" || n === "DevicesNotFoundError") return "No camera was found on this device.";
  if (n === "NotReadableError" || n === "TrackStartError") return "The camera is busy. Close other apps or tabs that use it, then try again.";
  if (n === "AbortError") return "The camera couldn't start. Try again.";
  return "The camera couldn't start" + (e && e.message ? ": " + e.message : ".");
}

function recorderType() {
  if (typeof MediaRecorder === "undefined") return "";
  const list = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"];
  for (const t of list) { try { if (MediaRecorder.isTypeSupported(t)) return t; } catch {} }
  return "";
}

export function openCamera({ mode = "photo", onCapture } = {}) {
  if (modes.editor) return null;
  let stream = null, track = null, facing = store.get("camFacing", "environment"), deviceId = null, cams = [];
  let busy = false, recorder = null, recStart = 0, recTimer = 0, closed = false, mirrored = false;
  let grid = store.get("camGrid", false), timer = store.get("camTimer", 0), lastURL = "", qrTimer = 0, qrSeen = 0, qrText = "", startSeq = 0;
  if (!MODES.some(([m]) => m === mode)) mode = "photo";

  /* ---------- DOM ---------- */
  const video = h("video.cam-video", { playsInline: true, muted: true, autoplay: true, "aria-hidden": "true" });
  video.setAttribute("playsinline", "");
  const gridEl = h("div.cam-grid", { "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"));
  const count = h("div.cam-count", { "aria-live": "assertive" });
  const flash = h("div.cam-flash");
  const msg = h("div.cam-msg", { role: "alert" });
  const recBadge = h("div.cam-rec", { hidden: true }, h("i"), h("span", "0:00"));
  const qrBox = h("div.cam-qr", { hidden: true, role: "status" });
  const gridB = iconBtn("grid", "Grid (G)", () => setGrid(!grid));
  const timerB = h("button.cam-pill", { type: "button", title: "Self-timer (T)", onclick: () => cycleTimer() }, h("span", { html: icon("timer"), style: "display:contents" }), h("span.cam-pill-t"));
  const torchB = iconBtn("sun", "Torch", () => setTorch(!torchOn));
  torchB.hidden = true;
  let torchOn = false;
  const zoomIn = h("input.range.cam-zoom", { type: "range", "aria-label": "Zoom", oninput: () => applyZoom(+zoomIn.value) });
  const zoomWrap = h("div.cam-zoomwrap", { hidden: true }, h("span", { html: icon("zoomOut"), style: "display:contents" }), zoomIn, h("span", { html: icon("zoomIn"), style: "display:contents" }));
  const top = h("div.cam-top", iconBtn("close", "Close camera (Esc)", () => close()), h("div.grow"), torchB, gridB, timerB);
  const modeRow = h("div.cam-modes", { role: "tablist", "aria-label": "Camera mode" }, MODES.map(([m, label]) => h("button.cam-mode", { type: "button", role: "tab", dataset: { m }, onclick: () => setMode(m) }, label)));
  const lastImg = h("img", { alt: "" });
  const lastB = h("button.cam-last", { type: "button", title: "Last capture", "aria-label": "Last capture", onclick: () => { if (lastURL) toast("Saved to your library."); } }, lastImg);
  const shutter = h("button.cam-shutter", { type: "button", "aria-label": "Take photo (Space)", onclick: () => shoot() }, h("i"));
  const switchB = iconBtn("swap", "Switch camera (C)", () => switchCam(), "cam-switch");
  switchB.hidden = true;
  const controls = h("div.cam-bottom", zoomWrap, modeRow, h("div.cam-row", lastB, shutter, switchB));
  const stage = h("div.cam-stage", { "data-nav": "off" }, video, gridEl, count, flash, msg, recBadge, qrBox);
  const root = h("div.cam", { role: "dialog", "aria-modal": "true", "aria-label": "Camera", dataset: { nav: "capture" }, tabindex: "-1" }, stage, top, controls);
  document.body.append(root);
  root.focus();
  history.pushState({ fpCamera: 1 }, "");
  keepAwake(true, "camera");

  /* ---------- camera ---------- */
  function stopStream() {
    if (stream) for (const t of stream.getTracks()) { try { t.stop(); } catch {} }
    stream = null; track = null; video.srcObject = null;
  }
  function showMsg(text, retry = true) {
    msg.replaceChildren(h("p", text), retry ? h("button.btn", { type: "button", onclick: () => start() }, "Try again") : null);
    msg.hidden = false; root.classList.add("no-cam");
  }
  async function start() {
    const seq = ++startSeq;
    stopStream();
    msg.hidden = true; root.classList.remove("no-cam");
    if (!canCamera()) { showMsg(window.isSecureContext ? "This browser can't use a camera here." : "The camera only works on a secure (https) page.", false); return; }
    const big = !device.lowEnd;
    const video0 = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facing } };
    let s;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...video0, width: { ideal: big ? 3840 : 1920 }, height: { ideal: big ? 2160 : 1080 } } });
    } catch (e) {
      if (e && e.name === "OverconstrainedError") { try { s = await navigator.mediaDevices.getUserMedia({ video: true }); } catch (e2) { e = e2; } }
      if (!s) { if (seq === startSeq && !closed) showMsg(cameraError(e), !(e && e.name === "NotFoundError")); return; }
    }
    if (closed || seq !== startSeq) { for (const t of s.getTracks()) t.stop(); return; }
    stream = s; track = s.getVideoTracks()[0] || null;
    video.srcObject = s;
    try { await video.play(); } catch {}
    const st = track && track.getSettings ? track.getSettings() : {};
    if (st.facingMode) facing = st.facingMode;
    mirrored = st.facingMode ? st.facingMode === "user" : !device.mobile;
    video.classList.toggle("mirror", mirrored);
    let caps = {};
    try { caps = track && track.getCapabilities ? track.getCapabilities() : {}; } catch {}
    torchOn = false; torchB.classList.remove("on");
    torchB.hidden = !caps.torch;
    if (caps.zoom && caps.zoom.max > caps.zoom.min) {
      Object.assign(zoomIn, { min: String(caps.zoom.min), max: String(caps.zoom.max), step: String(caps.zoom.step || 0.1), value: String(st.zoom || caps.zoom.min) });
      zoomWrap.hidden = false;
    } else zoomWrap.hidden = true;
    try { cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"); } catch { cams = []; }
    switchB.hidden = !(cams.length > 1);
    layout();
  }
  async function switchCam() {
    if (busy || recorder) return;
    if (device.mobile || cams.length <= 1) { deviceId = null; facing = facing === "user" ? "environment" : "user"; store.set("camFacing", facing); }
    else {
      const cur = track && track.getSettings ? track.getSettings().deviceId : deviceId;
      const i = cams.findIndex((c) => c.deviceId === cur);
      deviceId = cams[(i + 1) % cams.length].deviceId;
    }
    haptic("tap");
    await start();
  }
  async function setTorch(on) {
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: on }] }); torchOn = on; torchB.classList.toggle("on", on); torchB.setAttribute("aria-pressed", String(on)); }
    catch { toast("The torch isn't available right now."); }
  }
  async function applyZoom(z) { if (track) { try { await track.applyConstraints({ advanced: [{ zoom: z }] }); } catch {} } }

  // keep the grid on the picture itself, not the black bars
  function layout() {
    const vw = video.videoWidth, vh = video.videoHeight, r = stage.getBoundingClientRect();
    if (!vw || !vh || !r.width) return;
    const k = Math.min(r.width / vw, r.height / vh), w = vw * k, hh = vh * k;
    Object.assign(gridEl.style, { width: w + "px", height: hh + "px", left: (r.width - w) / 2 + "px", top: (r.height - hh) / 2 + "px" });
  }
  video.addEventListener("loadedmetadata", layout);
  addEventListener("resize", layout);

  /* ---------- settings ---------- */
  function setGrid(on) { grid = on; store.set("camGrid", on); gridEl.hidden = !on; gridB.classList.toggle("on", on); gridB.setAttribute("aria-pressed", String(on)); }
  function cycleTimer() { setTimer(TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length]); haptic("select"); }
  function setTimer(v) { timer = TIMERS.includes(v) ? v : 0; store.set("camTimer", timer); timerB.querySelector(".cam-pill-t").textContent = timer ? timer + "s" : "Off"; timerB.classList.toggle("on", !!timer); timerB.setAttribute("aria-label", "Self-timer: " + (timer ? timer + " seconds" : "off")); }
  function setMode(m) {
    if (recorder || busy) return;
    mode = m;
    for (const b of modeRow.children) { b.classList.toggle("on", b.dataset.m === m); b.setAttribute("aria-selected", String(b.dataset.m === m)); }
    root.dataset.mode = m;
    shutter.setAttribute("aria-label", m === "video" ? "Start recording (Space)" : m === "burst" ? `Take ${BURST_N} photos (Space)` : "Take photo (Space)");
  }

  /* ---------- capture ---------- */
  let cancelCount = null;
  function countdown(sec) {
    return new Promise((res) => {
      if (!sec) { res(true); return; }
      let n = sec;
      const tick = () => { count.textContent = String(n); count.classList.remove("pop"); void count.offsetWidth; count.classList.add("pop"); haptic("tap"); };
      tick();
      const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); count.textContent = ""; cancelCount = null; res(true); } else tick(); }, 1000);
      cancelCount = () => { clearInterval(iv); count.textContent = ""; cancelCount = null; res(false); };
    });
  }
  function frameCanvas() {
    const w = video.videoWidth, hh = video.videoHeight;
    if (!w || !hh) return null;
    const c = document.createElement("canvas");
    c.width = w; c.height = hh;
    c.getContext("2d").drawImage(video, 0, 0, w, hh); // saved file is never mirrored
    return c;
  }
  const toJpeg = (c) => new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", 0.92));
  function blink() { flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go"); }
  async function setThumb(c) {
    const k = 160 / Math.max(c.width, c.height), t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k));
    t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
    const b = await new Promise((res) => t.toBlob(res, "image/jpeg", 0.8));
    if (!b) return;
    if (lastURL) URL.revokeObjectURL(lastURL);
    lastURL = URL.createObjectURL(b);
    lastImg.src = lastURL; lastB.classList.add("has");
  }
  async function save(fileList, thumbCanvas) {
    if (thumbCanvas) setThumb(thumbCanvas);
    let items = [];
    try { items = await importFiles(fileList, { quiet: true }); } catch (e) { toast("Couldn't save: " + (e.message || e)); haptic("error"); return; }
    if (!items.length) { toast("Couldn't save the capture."); haptic("error"); return; }
    haptic("success");
    toast(items.length > 1 ? `Saved ${items.length} photos to your library.` : "Saved to your library.");
    try { onCapture && onCapture(items); } catch {}
  }
  let lastStamp = "", sameN = 0;
  function nameFor(ext, d = new Date()) {
    const s = stampName(d);
    sameN = s === lastStamp ? sameN + 1 : 0; lastStamp = s;
    return `FreePhotos_${s}${sameN ? "_" + sameN : ""}.${ext}`;
  }
  async function shoot() {
    if (recorder) { stopRecording(); return; }
    if (cancelCount) { cancelCount(); return; }
    if (busy || !track) { if (!track) toast("The camera isn't ready."); return; }
    busy = true; root.classList.add("busy");
    try {
      if (!(await countdown(timer)) || closed) return;
      if (mode === "video") { await startRecording(); return; }
      if (mode === "photo") {
        const c = frameCanvas();
        if (!c) { toast("The camera isn't ready."); return; }
        blink();
        const b = await toJpeg(c);
        if (!b) { toast("Couldn't take the photo."); return; }
        const d = new Date();
        await save([new File([b], nameFor("jpg", d), { type: "image/jpeg", lastModified: d.getTime() })], c);
      } else {
        const shots = [];
        let lastC = null;
        for (let i = 0; i < BURST_N && !closed; i++) {
          const t0 = performance.now();
          const c = frameCanvas();
          if (c) { blink(); lastC = c; shots.push(toJpeg(c).then((b) => ({ b, d: new Date() }))); count.textContent = String(i + 1); }
          await new Promise((r) => setTimeout(r, Math.max(0, BURST_MS - (performance.now() - t0))));
        }
        count.textContent = "";
        const done = (await Promise.all(shots)).filter((s) => s.b);
        if (done.length) await save(done.map(({ b, d }) => new File([b], nameFor("jpg", d), { type: "image/jpeg", lastModified: d.getTime() })), lastC);
      }
    } finally { busy = false; root.classList.remove("busy"); }
  }

  /* ---------- video ---------- */
  let audioStream = null;
  async function startRecording() {
    const type = recorderType();
    if (!type) { toast("This browser can't record video."); return; }
    try { audioStream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { audioStream = null; toast("Recording without sound (no microphone access)."); }
    if (closed || !stream) { stopAudio(); return; }
    const mix = new MediaStream([...stream.getVideoTracks(), ...(audioStream ? audioStream.getAudioTracks() : [])]);
    const chunks = [];
    let rec;
    try { rec = new MediaRecorder(mix, { mimeType: type, videoBitsPerSecond: device.lowEnd ? 2.5e6 : 8e6 }); }
    catch { try { rec = new MediaRecorder(mix); } catch (e) { stopAudio(); toast("Couldn't start recording: " + (e.message || e)); return; } }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const finished = new Promise((res) => { rec.onstop = res; });
    rec.onerror = () => { toast("Recording stopped because of an error."); };
    recorder = rec; recorder.finished = finished; recorder.chunks = chunks; recorder.type0 = (rec.mimeType || type).split(";")[0];
    try { rec.start(1000); } catch (e) { recorder = null; stopAudio(); toast("Couldn't start recording."); return; }
    recStart = Date.now();
    root.classList.add("recording"); recBadge.hidden = false;
    shutter.setAttribute("aria-label", "Stop recording (Space)");
    const upd = () => { const s = Math.floor((Date.now() - recStart) / 1000); recBadge.querySelector("span").textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`; };
    upd(); recTimer = setInterval(upd, 500);
    haptic("tap");
  }
  function stopAudio() { if (audioStream) for (const t of audioStream.getTracks()) { try { t.stop(); } catch {} } audioStream = null; }
  async function stopRecording() {
    const rec = recorder;
    if (!rec) return;
    recorder = null;
    clearInterval(recTimer);
    root.classList.remove("recording"); recBadge.hidden = true;
    shutter.setAttribute("aria-label", "Start recording (Space)");
    const thumb = frameCanvas();
    try { if (rec.state !== "inactive") rec.stop(); } catch {}
    await rec.finished;
    stopAudio();
    const type = rec.type0 || "video/webm";
    const blob = new Blob(rec.chunks, { type });
    if (!blob.size) { toast("Nothing was recorded."); return; }
    const d = new Date(recStart || Date.now());
    await save([new File([blob], nameFor(type.includes("mp4") ? "mp4" : "webm", d), { type, lastModified: d.getTime() })], thumb);
  }

  /* ---------- QR / barcodes ---------- */
  let detector = null;
  if ("BarcodeDetector" in window) { try { detector = new window.BarcodeDetector(); } catch { detector = null; } }
  const isURL = (s) => { if (!/^https?:\/\//i.test(s)) return false; try { new URL(s); return true; } catch { return false; } };
  function showCode(text) {
    if (text === qrText && !qrBox.hidden) return;
    qrText = text;
    const copy = h("button.btn.sm", { type: "button", onclick: async () => {
      try { await navigator.clipboard.writeText(text); toast("Copied."); } catch { toast("Couldn't copy. Select the text and copy it yourself."); }
    } }, h("span", { html: icon("copy"), style: "display:contents" }), "Copy");
    qrBox.replaceChildren(
      h("span.cam-qr-t", { title: text }, text),
      copy,
      isURL(text) ? h("a.btn.sm.primary", { href: text, target: "_blank", rel: "noopener noreferrer" }, h("span", { html: icon("openNew"), style: "display:contents" }), "Open") : null,
      iconBtn("close", "Dismiss", () => { qrBox.hidden = true; qrText = ""; qrSeen = 0; }, "sm"));
    qrBox.hidden = false;
    haptic("select");
  }
  let detecting = false;
  async function scanCodes() {
    if (!detector || detecting || closed || document.hidden || !track || recorder || video.readyState < 2) return;
    detecting = true;
    try {
      const codes = await detector.detect(video);
      const c = codes && codes.find((x) => x.rawValue);
      if (c) { qrSeen = Date.now(); showCode(String(c.rawValue)); }
      else if (!qrBox.hidden && qrSeen && Date.now() - qrSeen > 6000 && !qrBox.contains(document.activeElement)) { qrBox.hidden = true; qrText = ""; }
    } catch { /* some frames fail; keep going */ }
    finally { detecting = false; }
  }
  if (detector) qrTimer = setInterval(scanCodes, 350);

  /* ---------- lifecycle ---------- */
  const onVis = () => {
    if (closed) return;
    if (document.hidden) { if (!recorder) { if (cancelCount) cancelCount(); stopStream(); } }
    else if (!stream) start();
  };
  document.addEventListener("visibilitychange", onVis);
  async function close(fromPop = false) {
    if (closed) return;
    closed = true;
    if (cancelCount) cancelCount();
    if (recorder) { try { await stopRecording(); } catch {} }
    clearInterval(qrTimer); clearInterval(recTimer);
    stopAudio(); stopStream();
    keepAwake(false, "camera");
    if (modes.editor === api) modes.editor = null;
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("visibilitychange", onVis);
    removeEventListener("resize", layout);
    removeEventListener("popstate", onPop);
    removeEventListener("fc:back", onBack);
    root.remove();
    setTimeout(() => { if (lastURL) URL.revokeObjectURL(lastURL); }, 1000);
    if (!fromPop && history.state && history.state.fpCamera) history.back();
  }
  const onPop = () => { if (!closed && !(history.state && history.state.fpCamera)) close(true); };
  addEventListener("popstate", onPop);
  const onBack = (e) => { if (!closed && modes.editor === api && !document.querySelector(".backdrop, .menu")) { e.preventDefault(); close(); } };
  addEventListener("fc:back", onBack);
  const onKey = (e) => {
    if (closed || document.querySelector(".backdrop")) return;
    const t = e.target, tag = t && t.tagName;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) && e.key !== "Escape") return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === "escape") { if (cancelCount) cancelCount(); else close(); }
    else if (k === " " || k === "enter") { if (/^(BUTTON|A)$/.test(tag) && t !== shutter) return; e.preventDefault(); if (!e.repeat) shoot(); }
    else if (k === "g") setGrid(!grid);
    else if (k === "t") cycleTimer();
    else if (k === "c") switchCam();
    else if (k === "1" || k === "2" || k === "3") setMode(MODES[+k - 1][0]);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  document.addEventListener("keydown", onKey, true);

  const api = { close, shoot, setMode, isCamera: true, render() {} };
  modes.editor = api;
  setGrid(grid); setTimer(timer); setMode(mode);
  start();
  return api;
}
