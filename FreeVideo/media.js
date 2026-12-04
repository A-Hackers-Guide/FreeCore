// On-device creator tools: screen / webcam recorders, clip (trim) export,
// GIF maker and poster frames. Everything runs in the browser with
// MediaRecorder, canvas and WebAudio: nothing is uploaded anywhere.
import { attachHls, isHlsURL, hasMSE } from "./hlsplay.js";
import { withWebmDuration } from "./webm.js";
import { encodeGIF } from "./gif.js";

export const canRecord = () => typeof MediaRecorder !== "undefined";
export const canScreen = () => !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
export const canCamera = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

// Best container/codecs this browser records.
export function pickMime(withAudio = true) {
  const list = withAudio
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a", "video/mp4"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  return list.find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } }) || "";
}
export const extFor = (mime) => (/mp4/.test(mime) ? "mp4" : "webm");
const baseType = (mime) => (mime || "video/webm").split(";")[0];

/* ------------------------------------------------------------ recorder */

// Records a MediaStream. -> { stop(): Promise<{ blob, durationMs }>, pause(), resume(), state, elapsed() }
export function recordStream(stream, { mime = pickMime(stream.getAudioTracks().length > 0), videoBitsPerSecond = 4e6, onStop } = {}) {
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond } : { videoBitsPerSecond });
  const chunks = [];
  let started = performance.now(), pausedAt = 0, pausedTotal = 0;
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((res) => {
    rec.onstop = async () => {
      const durationMs = (pausedAt || performance.now()) - started - pausedTotal;
      const raw = new Blob(chunks, { type: baseType(rec.mimeType || mime) });
      const blob = await withWebmDuration(raw, durationMs);
      res({ blob, durationMs });
      onStop && onStop();
    };
  });
  rec.start(1000);
  // A shared screen ended from the browser's own "Stop sharing" button.
  for (const t of stream.getVideoTracks()) t.addEventListener("ended", () => { if (rec.state !== "inactive") rec.stop(); });
  return {
    rec, done,
    get state() { return rec.state; },
    elapsed: () => ((pausedAt || performance.now()) - started - pausedTotal) / 1000,
    pause() { if (rec.state === "recording") { rec.pause(); pausedAt = performance.now(); } },
    resume() { if (rec.state === "paused") { rec.resume(); pausedTotal += performance.now() - pausedAt; pausedAt = 0; } },
    stop() { if (rec.state !== "inactive") rec.stop(); return done; },
  };
}

// Mixes several audio tracks (screen audio + microphone) into one.
export function mixAudio(streams) {
  const tracks = streams.flatMap((s) => (s ? s.getAudioTracks() : []));
  if (tracks.length <= 1) return { track: tracks[0] || null, close() {} };
  const ac = new AudioContext();
  const dest = ac.createMediaStreamDestination();
  for (const t of tracks) ac.createMediaStreamSource(new MediaStream([t])).connect(dest);
  return { track: dest.stream.getAudioTracks()[0], close: () => ac.close().catch(() => {}) };
}

// Screen (or a window / tab), optionally with the microphone. -> { stream, stopAll() }
export async function screenStream({ mic = false, systemAudio = true } = {}) {
  const disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: systemAudio });
  let micS = null;
  if (mic) { try { micS = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { micS = null; } }
  const mix = mixAudio([disp, micS]);
  const stream = new MediaStream([...disp.getVideoTracks(), ...(mix.track ? [mix.track] : [])]);
  return { stream, micOk: !mic || !!micS, stopAll() { for (const s of [disp, micS, stream]) if (s) s.getTracks().forEach((t) => t.stop()); mix.close(); } };
}
export async function cameraStream({ audio = true, facingMode = "user", deviceId = "" } = {}) {
  const video = deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } };
  const stream = await navigator.mediaDevices.getUserMedia({ video, audio });
  return { stream, stopAll() { stream.getTracks().forEach((t) => t.stop()); } };
}

/* ------------------------------------------------- hidden source video */

// A muted, off-screen copy of the video for frame grabbing / re-recording.
export async function sourceVideo(url, { cors = true } = {}) {
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto";
  if (cors && !url.startsWith("blob:")) v.crossOrigin = "anonymous";
  let hls = null;
  const ready = new Promise((res, rej) => {
    v.addEventListener("loadedmetadata", () => res(), { once: true });
    v.addEventListener("error", () => rej(new Error("The video couldn't be opened for editing.")), { once: true });
  });
  if (isHlsURL(url) && hasMSE()) hls = await attachHls(v, url, { onFatal: () => {} });
  else v.src = url;
  await Promise.race([ready, new Promise((_, rej) => setTimeout(() => rej(new Error("The video took too long to open.")), 30000))]);
  return { v, close() { if (hls) hls.destroy(); v.removeAttribute("src"); v.load(); } };
}
export function seek(v, t) {
  return new Promise((res) => {
    const done = () => { clearTimeout(to); res(); };
    const to = setTimeout(done, 8000);
    v.addEventListener("seeked", done, { once: true });
    try { v.currentTime = t; } catch { done(); }
  });
}
export function fitSize(w, h, maxW, maxH = Infinity) {
  const s = Math.min(1, maxW / w, maxH / h);
  return { w: Math.max(2, Math.round((w * s) / 2) * 2), h: Math.max(2, Math.round((h * s) / 2) * 2) };
}

/* ---------------------------------------------------------- poster frame */

export async function frameAt(url, t, { cors = true, maxW = 1280, type = "image/jpeg" } = {}) {
  const src = await sourceVideo(url, { cors });
  try {
    await seek(src.v, t);
    const { w, h } = fitSize(src.v.videoWidth, src.v.videoHeight, maxW);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    c.getContext("2d").drawImage(src.v, 0, 0, w, h);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that frame."))), type, 0.86));
  } finally { src.close(); }
}

/* ----------------------------------------------------------- clip export */

// Re-records [from, to] of a video in real time (canvas + WebAudio ->
// MediaRecorder). -> { promise: Promise<{ blob, durationMs }>, cancel() }
export function exportClip(url, from, to, { cors = true, maxH = 720, fps = 30, onProgress } = {}) {
  let cancelled = false, cleanup = () => {};
  const promise = (async () => {
    const src = await sourceVideo(url, { cors });
    const v = src.v;
    v.muted = false; v.volume = 1;
    const { w, h } = fitSize(v.videoWidth || 640, v.videoHeight || 360, 4096, maxH);
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    const ac = new AudioContext();
    const dest = ac.createMediaStreamDestination();
    let node = null;
    try { node = ac.createMediaElementSource(v); node.connect(dest); } catch { node = null; }
    const vtrack = c.captureStream(fps).getVideoTracks()[0];
    const stream = new MediaStream([vtrack, ...(node ? dest.stream.getAudioTracks() : [])]);
    let raf = 0, vfc = 0;
    cleanup = () => { cancelAnimationFrame(raf); if (vfc && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(vfc); v.pause(); stream.getTracks().forEach((t) => t.stop()); ac.close().catch(() => {}); src.close(); };
    try {
      await seek(v, from);
      g.drawImage(v, 0, 0, w, h);
      const rec = recordStream(stream, { mime: pickMime(!!node), videoBitsPerSecond: h >= 720 ? 5e6 : 2.5e6 });
      const draw = () => { g.drawImage(v, 0, 0, w, h); };
      const loop = () => {
        if (cancelled) return;
        draw();
        const t = v.currentTime;
        onProgress && onProgress(Math.min(1, (t - from) / (to - from)));
        if (t >= to || v.ended) { rec.stop(); return; }
        if (v.requestVideoFrameCallback) vfc = v.requestVideoFrameCallback(loop); else raf = requestAnimationFrame(loop);
      };
      await ac.resume().catch(() => {});
      await v.play();
      loop();
      // Safety net if frames stop arriving (e.g. a stalled network).
      const guard = setInterval(() => { if (cancelled || v.currentTime >= to || v.ended) { clearInterval(guard); if (rec.state !== "inactive") rec.stop(); } }, 250);
      const out = await rec.done;
      clearInterval(guard);
      if (cancelled) throw Object.assign(new Error("Cancelled"), { code: "cancel" });
      return out;
    } finally { cleanup(); }
  })();
  return { promise, cancel() { cancelled = true; cleanup(); } };
}

/* --------------------------------------------------------------- GIF */

// Grabs frames from [from, to] and encodes a GIF (in a worker when possible).
export function makeGif(url, from, to, { cors = true, width = 360, fps = 10, onProgress } = {}) {
  let cancelled = false;
  const promise = (async () => {
    const dur = Math.max(0.2, Math.min(15, to - from));
    const src = await sourceVideo(url, { cors });
    const frames = [];
    let size;
    try {
      size = fitSize(src.v.videoWidth, src.v.videoHeight, width);
      const c = document.createElement("canvas");
      c.width = size.w; c.height = size.h;
      const g = c.getContext("2d", { willReadFrequently: true });
      const n = Math.max(2, Math.round(dur * fps));
      for (let i = 0; i < n; i++) {
        if (cancelled) throw Object.assign(new Error("Cancelled"), { code: "cancel" });
        await seek(src.v, from + (i / fps));
        g.drawImage(src.v, 0, 0, size.w, size.h);
        frames.push(g.getImageData(0, 0, size.w, size.h).data);
        onProgress && onProgress(((i + 1) / n) * 0.7);
      }
    } finally { src.close(); }
    onProgress && onProgress(0.75);
    const delayCs = Math.round(100 / fps);
    let bytes;
    try { bytes = await gifInWorker(frames, size.w, size.h, delayCs); }
    catch { bytes = encodeGIF(frames, size.w, size.h, { delayCs }); }
    onProgress && onProgress(1);
    return { blob: new Blob([bytes], { type: "image/gif" }), width: size.w, height: size.h, frames: frames.length };
  })();
  return { promise, cancel() { cancelled = true; } };
}
function gifInWorker(frames, width, height, delayCs) {
  return new Promise((res, rej) => {
    let w;
    try { w = new Worker(new URL("./gifworker.js", import.meta.url), { type: "module" }); } catch (e) { rej(e); return; }
    const to = setTimeout(() => { w.terminate(); rej(new Error("timeout")); }, 120000);
    w.onmessage = (e) => { clearTimeout(to); w.terminate(); if (e.data.ok) res(e.data.bytes); else rej(new Error(e.data.error)); };
    w.onerror = (e) => { clearTimeout(to); w.terminate(); rej(e); };
    w.postMessage({ frames, width, height, delayCs });
  });
}
