// FreeTools round 6, images & audio: background remover, sprite-sheet slicer, screen
// recorder, tempo (BPM) finder and piano & chord finder. Logic lives in lib/r6media.js
// (unit-tested in tests/r6-media.test.mjs). Pictures, sound and video never leave the device.
import { h, debounce, downloadBlob, toast, keepAwake, device } from "../../core/core.js";
import * as M from "../lib/r6media.js";
import { makeZip } from "../lib/zip.js";
import { btn, field, seg, toggle, kv, kvList, copyBtn, card, emptyNote, errorBox, select, range, num, parseNum, dropZone, loadImage, makeCanvas, canvasToBlob, baseName, audio, fitSize, MAX_SIDE } from "../ui.js";

const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
// Pixel budgets: phones have tight canvas limits (16 MP on some) and little memory, so pictures are capped lower there.
const phoneLike = () => !!(device.lowEnd || device.mobile || device.form === "phone" || device.form === "tv" || device.form === "watch");
const bgBudget = () => (device.lowEnd ? 4e6 : phoneLike() ? 12.6e6 : 16.8e6);
const sheetBudget = () => (device.lowEnd ? 8e6 : phoneLike() ? 16.7e6 : 64e6);
const freeImage = (b) => { try { b?.close?.(); } catch {} };
const unhex = (s) => { const m = /^#?([0-9a-f]{6})$/i.exec(s || ""); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };

/* ================================================== background remover */
export function bgremove(ctx) {
  let src = null, name = "picture", result = null, pickMode = false, seeds = [];
  let mode = ctx.pref("mode", "connected"), tol = ctx.pref("tol", 15), fea = ctx.pref("fea", 10), bgView = ctx.pref("bg", "check");
  const canvas = h("canvas.r6-canvas", { tabindex: "0", "aria-label": "Result. Tap a background area to add it." }), err = errorBox(), info = h("div.small.muted");
  const colorIn = h("input.r6-color", { type: "color", value: "#ffffff", "aria-label": "Background colour to remove" });
  let autoColor = true;
  const work = h("div.stack", { hidden: true });
  let scratch = {}, outBuf = null;
  const process = () => {
    if (!src) return;
    const t0 = performance.now();
    const r = M.removeBackground(src, { color: autoColor ? null : unhex(colorIn.value), tolerance: tol, feather: fea, mode, seeds: seeds.length ? seeds : null, scratch, out: outBuf });
    outBuf = r.data;
    if (autoColor && r.color) colorIn.value = hex(r.color);
    result = new ImageData(r.data, src.width, src.height);
    canvas.getContext("2d").putImageData(result, 0, 0);
    const total = src.width * src.height;
    info.textContent = `${src.width} × ${src.height} px · ${Math.round((r.removed / total) * 100)}% made transparent · ${Math.round(performance.now() - t0)} ms`;
  };
  const later = debounce(process, 120);
  const load = async (f) => {
    err.show("");
    try {
      info.textContent = "Opening…";
      src = null; outBuf = null; scratch = {}; // let the previous picture's memory go first
      const bmp = await loadImage(f), ow = bmp.width, oh = bmp.height;
      let { w, h: hh } = fitSize(ow, oh);
      const budget = bgBudget(), k = Math.min(1, Math.sqrt(budget / (w * hh))); w = Math.max(1, Math.round(w * k)); hh = Math.max(1, Math.round(hh * k));
      const c = makeCanvas(w, hh), cx = c.getContext("2d", { willReadFrequently: true });
      cx.drawImage(bmp, 0, 0, w, hh);
      freeImage(bmp);
      src = cx.getImageData(0, 0, w, hh);
      c.width = c.height = 0; // free the work canvas
      canvas.width = w; canvas.height = hh;
      name = baseName(f.name || "picture"); seeds = []; autoColor = true;
      work.hidden = false;
      info.textContent = "Working…";
      await new Promise((r) => setTimeout(r, 30));
      process();
      if (ow * oh > w * hh * 1.01) toast(`Large picture: scaled to ${Math.round(budget / 1e6)} megapixels to fit this device's memory.`);
    } catch (e) { err.show("Couldn't open that picture: " + (e.message || e)); }
  };
  canvas.addEventListener("click", (e) => {
    if (!src) return;
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * src.width), y = Math.floor(((e.clientY - r.top) / r.height) * src.height);
    if (pickMode) { const i = (y * src.width + x) * 4; colorIn.value = hex([src.data[i], src.data[i + 1], src.data[i + 2]]); autoColor = false; pickMode = false; pickBtn.classList.remove("on"); }
    else if (mode === "connected") { seeds.push([x, y]); }
    process();
  });
  colorIn.addEventListener("input", () => { autoColor = false; later(); });
  const pickBtn = btn("search", "Pick colour from picture", () => { pickMode = !pickMode; pickBtn.classList.toggle("on", pickMode); toast(pickMode ? "Tap the picture on the colour to remove." : "Picking cancelled.", { ms: 1500 }); }, "ghost sm");
  const view = h("div.r6-stage", { dataset: { bg: bgView } }, canvas);
  if (ctx.input?.files?.[0]) load(ctx.input.files[0]);
  return h("div.stack",
    dropZone({ accept: "image/*", multiple: false, onFiles: (f) => load(f[0]), label: "Choose a picture", hint: "Best with a plain or evenly coloured background" }),
    err,
    (work.append(
      seg([["connected", "Background around the subject"], ["global", "This colour everywhere"]], mode, (v) => { mode = v; ctx.setPref("mode", v); process(); }, "What to remove"),
      h("div.grid2", h("label.field", h("span", "Colour to remove"), h("div.row", colorIn, btn("history", "Auto", () => { autoColor = true; process(); }, "ghost sm"), pickBtn)),
        field(`Tolerance`, range(0, 60, 1, tol, (v) => { tol = v; ctx.setPref("tol", v); later(); }, "Tolerance"), "Higher removes more similar shades"),
        field("Soft edge", range(0, 40, 1, fea, (v) => { fea = v; ctx.setPref("fea", v); later(); }, "Soft edge"), "Feathers the outline")),
      h("div.row.wrap", seg([["check", "Checkerboard"], ["white", "White"], ["black", "Black"]], bgView, (v) => { bgView = v; ctx.setPref("bg", v); view.dataset.bg = v; }, "Preview background"),
        btn("delete", "Clear taps", () => { seeds = []; process(); }, "ghost sm")),
      h("p.small.muted", "In “around the subject” mode, tap any background patch the edges don't reach (e.g. between arms) to remove it too."),
      view, info,
      h("div.row.wrap", btn("download", "Download PNG", async () => { try { downloadBlob(await canvasToBlob(canvas, "image/png"), `${name}-no-background.png`); } catch (e) { toast(e.message); } }, "primary"),
        btn("download", "WebP", async () => { try { downloadBlob(await canvasToBlob(canvas, "image/webp", 0.92), `${name}-no-background.webp`); } catch (e) { toast(e.message); } }, "ghost"))), work),
    h("p.small.muted", "Works on colour, not with AI: great for logos, product shots on a plain backdrop, screenshots and green-screen pictures. Everything happens on this device."));
}

/* ======================================================= sprite slicer */
export function spritesheet(ctx) {
  let img = null, data = null, name = "sprites", scale = 1, rects = [], mode = ctx.pref("mode", "grid"), playing = true, fps = ctx.pref("fps", 8);
  const cols = num({ value: String(ctx.pref("cols", 4)), "aria-label": "Columns", inputmode: "numeric" }), rows = num({ value: String(ctx.pref("rows", 1)), "aria-label": "Rows", inputmode: "numeric" });
  const fw = num({ value: "", placeholder: "auto", "aria-label": "Frame width in pixels", inputmode: "numeric" }), fh = num({ value: "", placeholder: "auto", "aria-label": "Frame height in pixels", inputmode: "numeric" });
  const margin = num({ value: "0", "aria-label": "Margin in pixels", inputmode: "numeric" }), spacing = num({ value: "0", "aria-label": "Spacing in pixels", inputmode: "numeric" });
  const gap = num({ value: "2", "aria-label": "Merge parts closer than (px)", inputmode: "numeric" });
  const sheet = h("canvas.r6-canvas.r6-sheet", { "aria-label": "Sprite sheet with frames outlined" }), anim = h("canvas.r6-anim", { width: 1, height: 1, "aria-label": "Animation preview" });
  const info = h("div.small.muted"), err = errorBox(), work = h("div.stack", { hidden: true }), opts = h("div.stack");
  let frame = 0, last = 0;
  const layout = () => opts.replaceChildren(mode === "grid" ? h("div.grid2", field("Columns", cols), field("Rows", rows), field("Frame width", fw, "Overrides columns"), field("Frame height", fh), field("Margin", margin), field("Spacing", spacing))
    : h("div.grid2", field("Merge parts closer than (px)", gap, "Joins a sprite's loose pieces")));
  const slice = () => {
    if (!img) return;
    const n = (el, d) => { const v = Math.round(parseNum(el.value)); return Number.isFinite(v) && v >= 0 ? v : d; };
    rects = mode === "grid" ? M.gridRects(img.width, img.height, { cols: n(cols, 1) || 1, rows: n(rows, 1) || 1, margin: n(margin, 0), spacing: n(spacing, 0), frameW: n(fw, 0), frameH: n(fh, 0) })
      : M.detectSprites(pixels(), { gap: Math.min(64, n(gap, 2)) });
    ctx.setPref("cols", n(cols, 4)); ctx.setPref("rows", n(rows, 1));
    const cx = sheet.getContext("2d");
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, sheet.width, sheet.height);
    cx.imageSmoothingEnabled = scale < 1; cx.setTransform(scale, 0, 0, scale, 0, 0); cx.drawImage(img, 0, 0);
    cx.lineWidth = Math.max(1, Math.round(img.width / 400), 1 / scale); cx.strokeStyle = "#ff2d7a"; cx.fillStyle = "#ff2d7a"; cx.font = `${Math.max(10, Math.round(img.width / 60))}px system-ui`;
    rects.forEach((r, i) => { cx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1); if (rects.length <= 200) cx.fillText(String(i + 1), r.x + 2, r.y + Math.max(10, Math.round(img.width / 60))); });
    err.show(rects.length ? "" : mode === "grid" ? "Those settings leave no room for a frame." : "No separate sprites found. Try the grid mode.");
    const mw = rects.reduce((a, r) => Math.max(a, r.w), 1), mh = rects.reduce((a, r) => Math.max(a, r.h), 1);
    anim.width = mw; anim.height = mh; frame = 0;
    info.textContent = rects.length ? `${rects.length} frame${rects.length === 1 ? "" : "s"}${mode === "grid" ? ` of ${rects[0].w} × ${rects[0].h} px` : `, up to ${mw} × ${mh} px`}${rects.length >= M.MAX_FRAMES ? ` (the first ${M.MAX_FRAMES}; use bigger frames for the rest)` : ""}${scale < 1 ? " · preview shown smaller" : ""}` : "";
  };
  ctx.raf((ts) => {
    if (!img || !rects.length || !playing || ts - last < 1000 / fps) return;
    last = ts; frame = (frame + 1) % rects.length;
    const r = rects[frame], cx = anim.getContext("2d");
    cx.clearRect(0, 0, anim.width, anim.height);
    cx.drawImage(img, r.x, r.y, r.w, r.h, Math.floor((anim.width - r.w) / 2), anim.height - r.h, r.w, r.h);
  });
  const load = async (f) => {
    err.show("");
    try {
      const bmp = await loadImage(f);
      // Frames must keep every pixel, so a sheet is never scaled down: it has to fit the canvas limits as it is.
      const budget = sheetBudget();
      if (bmp.width > MAX_SIDE || bmp.height > MAX_SIDE || bmp.width * bmp.height > budget) { freeImage(bmp); throw new Error(`That sheet is ${bmp.width} × ${bmp.height} px; this device can slice up to ${Math.round(budget / 1e6)} megapixels and ${MAX_SIDE} px a side. Cut it into smaller sheets first.`); }
      freeImage(img); img = bmp; data = null; name = baseName(f.name || "sprites");
      // The outlined preview is drawn at most 4 MP; slicing and export use the full picture.
      scale = Math.min(1, Math.sqrt(4e6 / (bmp.width * bmp.height)));
      sheet.width = Math.max(1, Math.round(bmp.width * scale)); sheet.height = Math.max(1, Math.round(bmp.height * scale));
      work.hidden = false; slice();
    } catch (e) { err.show("Couldn't open that picture: " + (e.message || e)); }
  };
  // Pixel data is only read for automatic detection, and only once per sheet.
  const pixels = () => {
    if (!data) { const c = makeCanvas(img.width, img.height), cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0); data = cx.getImageData(0, 0, c.width, c.height); c.width = c.height = 0; }
    return data;
  };
  const frameBlobs = async () => {
    const out = [];
    for (let i = 0; i < rects.length; i++) { const r = rects[i], c = makeCanvas(r.w, r.h); c.getContext("2d").drawImage(img, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h); out.push({ name: `${name}-${String(i + 1).padStart(String(rects.length).length, "0")}.png`, data: new Uint8Array(await (await canvasToBlob(c)).arrayBuffer()) }); c.width = c.height = 0; if (i % 50 === 49) { info.textContent = `Saving frame ${i + 1} of ${rects.length}…`; await new Promise((res) => setTimeout(res, 0)); } }
    return out;
  };
  for (const el of [cols, rows, fw, fh, margin, spacing, gap]) el.addEventListener("input", debounce(slice, 200));
  layout();
  return h("div.stack",
    dropZone({ accept: "image/*", multiple: false, onFiles: (f) => load(f[0]), label: "Choose a sprite sheet", hint: "PNG with transparency works best" }), err,
    (work.append(seg([["grid", "Even grid"], ["auto", "Find sprites automatically"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); slice(); }, "How to slice"), opts, info,
      h("div.r6-sprites", h("div.r6-sheet-wrap", sheet), h("div.r6-anim-box", anim, field("Speed (frames per second)", range(1, 30, 1, fps, (v) => { fps = v; ctx.setPref("fps", v); }, "Frames per second")), btn("pause", "Play / pause", () => { playing = !playing; }, "ghost sm"))),
      h("div.row.wrap", btn("download", "Download frames (ZIP)", async () => { if (!rects.length) return; try { downloadBlob(new Blob([await makeZip(await frameBlobs(), { level: "store" })], { type: "application/zip" }), `${name}-frames.zip`); } catch (e) { toast(e.message || String(e)); } }, "primary"),
        copyBtn(() => JSON.stringify({ frames: rects.map((r, i) => ({ name: `${name}-${i + 1}`, ...r })) }, null, 2), "Copy frame data (JSON)"),
        copyBtn(() => rects.map((r, i) => `.${name.replace(/[^\w-]/g, "_")}-${i + 1} { width: ${r.w}px; height: ${r.h}px; background-position: -${r.x}px -${r.y}px; }`).join("\n"), "Copy CSS"))), work));
}

/* ======================================================= screen recorder */
export function screenrec(ctx) {
  const ok = !!(navigator.mediaDevices?.getDisplayMedia) && typeof MediaRecorder !== "undefined";
  let rec = null, stream = null, chunks = [], t0 = 0, blob = null, mime = "", bytes = 0;
  const MAX_BYTES = device.lowEnd ? 400e6 : phoneLike() ? 800e6 : 2e9; // the video is held in memory until it's saved
  let mic = ctx.pref("mic", false), sysAudio = ctx.pref("sys", true), quality = ctx.pref("q", "2500");
  const status = h("div.r6-recstat", { "aria-live": "polite" }, "Ready"), video = h("video.r6-video", { controls: true, playsinline: true, hidden: true }), err = errorBox(), out = h("div.row.wrap");
  const startB = btn("record", "Start recording", () => start(), "primary"), stopB = btn("stop", "Stop", () => stop(), "danger");
  stopB.disabled = true;
  const stopTracks = () => { for (const s of [stream]) s?.getTracks().forEach((t) => t.stop()); stream = null; };
  ctx.every(500, () => { if (rec?.state === "recording") status.textContent = "● Recording " + fmt((Date.now() - t0) / 1000) + " · " + (bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0) + " MB"; });
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  async function start() {
    err.show(""); out.replaceChildren();
    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: sysAudio });
      const tracks = [...disp.getVideoTracks()];
      let audioTracks = disp.getAudioTracks();
      if (mic) {
        try {
          const m = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          if (audioTracks.length) { const ac = audio(); const dest = ac.createMediaStreamDestination(); ac.createMediaStreamSource(new MediaStream(audioTracks)).connect(dest); ac.createMediaStreamSource(m).connect(dest); audioTracks = [...dest.stream.getAudioTracks()]; disp.addTrack?.(m.getAudioTracks()[0]); }
          else audioTracks = m.getAudioTracks();
          disp.addEventListener?.("inactive", () => m.getTracks().forEach((t) => t.stop()));
          ctx.cleanup(() => m.getTracks().forEach((t) => t.stop()));
        } catch { toast("Microphone not allowed: recording without it."); }
      }
      stream = new MediaStream([...tracks, ...audioTracks]);
      const allStreams = disp;
      mime = M.pickMime((t) => MediaRecorder.isTypeSupported(t));
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: Number(quality) * 1000 });
      chunks = []; bytes = 0;
      rec.ondataavailable = (e) => {
        if (!e.data?.size) return;
        chunks.push(e.data); bytes += e.data.size;
        if (bytes > MAX_BYTES && rec.state === "recording") { rec.stop(); toast(`Stopped at ${Math.round(MAX_BYTES / 1e6)} MB so this device doesn't run out of memory. Save it, then record the next part.`, { ms: 8000 }); }
      };
      rec.onstop = () => {
        allStreams.getTracks().forEach((t) => t.stop()); stopTracks();
        blob = new Blob(chunks, { type: rec.mimeType || mime || "video/webm" });
        chunks = [];
        const url = URL.createObjectURL(blob);
        ctx.cleanup(() => URL.revokeObjectURL(url));
        video.src = url; video.hidden = false;
        status.textContent = `Finished: ${fmt((Date.now() - t0) / 1000)} · ${(blob.size / 1e6).toFixed(1)} MB`;
        startB.disabled = false; stopB.disabled = true;
        keepAwake(false, "screenrec");
        const fname = M.recName("screen", new Date(), blob.type);
        out.replaceChildren(btn("download", "Download " + M.extFor(blob.type).toUpperCase(), () => downloadBlob(blob, fname), "primary"), h("span.small.muted", fname));
      };
      tracks[0].addEventListener("ended", () => { if (rec?.state === "recording") rec.stop(); });
      rec.start(1000);
      t0 = Date.now(); startB.disabled = true; stopB.disabled = false; video.hidden = true; status.textContent = "● Recording 0:00";
      keepAwake(true, "screenrec");
    } catch (e) {
      stopTracks();
      err.show(e?.name === "NotAllowedError" ? "Screen sharing was cancelled or not allowed." : "Couldn't start recording: " + (e?.message || e));
    }
  }
  function stop() { if (rec?.state === "recording") rec.stop(); }
  ctx.cleanup(() => { try { if (rec?.state === "recording") rec.stop(); } catch {} stopTracks(); keepAwake(false, "screenrec"); });
  if (!ok) return h("div.stack", h("div.empty", h("h3", "Screen recording isn't available here"), h("p", "This browser or device can't capture the screen (most phones and TVs can't). Try a desktop browser.")));
  return h("div.stack",
    h("div.grid2", toggle("Include the computer's sound", sysAudio, (v) => { sysAudio = v; ctx.setPref("sys", v); }, "Where the browser offers it (tabs and some systems)"), toggle("Include my microphone", mic, (v) => { mic = v; ctx.setPref("mic", v); }),
      field("Quality", select([["1000", "Small file (1 Mbps)"], ["2500", "Standard (2.5 Mbps)"], ["6000", "High (6 Mbps)"]], quality, (v) => { quality = v; ctx.setPref("q", v); }, { "aria-label": "Quality" }))),
    h("div.row.wrap", startB, stopB), status, err, video, out,
    h("p.small.muted", "You choose a screen, window or tab in your browser's own picker. The recording is made and kept on this device; nothing is uploaded. Stop from here or with the browser's “Stop sharing” button."));
}

/* ========================================================== tempo finder */
export function bpm(ctx) {
  const out = kvList([]), err = errorBox(), status = h("div.small.muted"), taps = [];
  const tapOut = h("div.r6-total", "—");
  let tapTimer = 0;
  const tap = () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2500) taps.length = 0;
    taps.push(now); if (taps.length > 16) taps.shift();
    if (taps.length >= 2) { const v = (60000 * (taps.length - 1)) / (taps[taps.length - 1] - taps[0]); tapOut.textContent = `${Math.round(v)} BPM`; }
    else tapOut.textContent = "…";
    clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps.length = 0; }, 2600);
  };
  ctx.cleanup(() => clearTimeout(tapTimer));
  ctx.key("t", "Tap tempo", tap);
  const analyse = async (f) => {
    err.show(""); out.replaceChildren(); status.textContent = "Decoding…";
    try {
      // Long WAVs: only a 90-second stretch from the middle is read. Other formats are decoded at a low
      // sample rate (11 kHz is plenty for finding a beat) so a long file doesn't fill the memory.
      let bytes;
      const ex = /wav|wave/i.test(f.type) || /\.wave?$/i.test(f.name || "") ? M.wavExcerpt(new Uint8Array(await f.slice(0, 65536).arrayBuffer()), f.size, 90) : null;
      if (ex) bytes = ex.wrap(new Uint8Array(await f.slice(ex.from, ex.to).arrayBuffer())).buffer;
      else {
        const cap = device.lowEnd ? 30e6 : phoneLike() ? 60e6 : 150e6;
        if (f.size > cap) throw new Error(`That file is over ${Math.round(cap / 1e6)} MB. Trim it, or use a WAV file (any length works).`);
        bytes = await f.arrayBuffer();
      }
      let ac = null;
      try { ac = new OfflineAudioContext(1, 1, 11025); } catch { ac = audio(); }
      if (!ac) throw new Error("This browser can't decode audio.");
      const buf = await ac.decodeAudioData(bytes);
      bytes = null;
      status.textContent = "Listening for the beat…";
      await new Promise((r) => setTimeout(r, 20));
      // Mono mix of up to 90 s from the middle third, downsampled to ~11 kHz.
      const step = Math.max(1, Math.floor(buf.sampleRate / 11025)), rate = buf.sampleRate / step;
      const len = Math.min(buf.length, Math.floor(buf.sampleRate * 90)), start = Math.max(0, Math.floor((buf.length - len) / 2));
      const mono = new Float32Array(Math.floor(len / step));
      for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < mono.length; i++) mono[i] += d[start + i * step] / buf.numberOfChannels; }
      const r = M.detectBPM(mono, rate);
      status.textContent = "";
      if (!Number.isFinite(r.bpm)) { err.show(r.reason || "Couldn't find a steady beat."); return; }
      out.append(kv("Tempo", `${r.bpm} BPM`, { big: true }), kv("Half / double", `${Math.round(r.bpm / 2 * 10) / 10} / ${Math.round(r.bpm * 20) / 10} BPM`), kv("Confidence", r.confidence > 0.35 ? "High" : r.confidence > 0.15 ? "Medium" : "Low (no strong steady beat)"), kv(ex ? "Listened to" : "Length", `${Math.floor(buf.duration / 60)}:${String(Math.floor(buf.duration % 60)).padStart(2, "0")}${ex ? " from the middle" : ""}`), kv("File", f.name || "audio"));
      ctx.remember(`${f.name}: ${r.bpm} BPM`, "Tempo");
    } catch (e) { status.textContent = ""; err.show("Couldn't read that audio: " + (e?.message || "unsupported format")); }
  };
  return h("div.stack",
    dropZone({ accept: "audio/*,video/*,.mp3,.m4a,.wav,.ogg,.flac,.webm", multiple: false, onFiles: (f) => analyse(f[0]), label: "Choose a song or recording", hint: "MP3, M4A, WAV, OGG, FLAC… (stays on this device)" }),
    status, err, out,
    card(h("h3", "Or tap along"), h("button.btn.primary.r6-tap", { type: "button", onclick: tap, "aria-label": "Tap in time with the beat" }, "Tap"), tapOut, h("p.small.muted", "Tap in time with the music (or press T). Stop for 3 seconds to start again.")),
    h("p.small.muted", "Works best on music with a clear, steady beat. Results are sometimes half or double the real tempo."));
}

/* ======================================================= piano & chords */
const WHITE = [0, 2, 4, 5, 7, 9, 11];
export function piano(ctx) {
  let mode = ctx.pref("mode", "play"), root = ctx.pref("root", 0), type = ctx.pref("type", ""), scale = ctx.pref("scale", "major"), octave = ctx.pref("oct", 4), wave = ctx.pref("wave", "triangle");
  const held = new Set();
  const keysBox = h("div.r6-piano", { role: "group", "aria-label": "Piano keyboard" }), out = h("div.stack"), area = h("div.stack");
  const voices = new Map();
  const noteOn = (m, dur = 0) => {
    const ac = audio(); if (!ac) return;
    if (!dur && voices.has(m)) noteOff(m); // never leave an older voice for the same key running
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = wave; o.frequency.value = M.midiFreq(m);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
    o.connect(g); g.connect(ac.destination); o.start(t);
    const v = { o, g };
    if (dur) { g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.stop(t + dur + 0.05); } else voices.set(m, v);
  };
  const noteOff = (m) => { const v = voices.get(m); if (!v) return; voices.delete(m); const t = v.o.context.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(Math.max(0.0001, v.g.gain.value), t); v.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); v.o.stop(t + 0.3); };
  ctx.cleanup(() => { for (const m of [...voices.keys()]) noteOff(m); });
  const lo = () => octave * 12 + 12; // C of the chosen octave
  // Keys are built once per octave and then only re-marked: rebuilding them under the finger lost the
  // pointerup, so a tapped note kept sounding for ever.
  const toggleHeld = (m) => { if (mode === "play") { held.has(m) ? held.delete(m) : held.add(m); update(); } };
  const draw = () => {
    const base = lo(), mark = new Set();
    if (mode === "chord") M.chordMidi(base + root, type).forEach((m) => mark.add(m));
    if (mode === "scale") M.scalePcs(root, scale).forEach((pc) => { for (let m = base; m < base + 25; m++) if (m % 12 === pc) mark.add(m); });
    if (mode === "play") held.forEach((m) => mark.add(m));
    if (keysBox.dataset.base !== String(base)) {
      keysBox.dataset.base = String(base);
      keysBox.replaceChildren(...Array.from({ length: 25 }, (_, i) => {
        const m = base + i, pc = m % 12, black = !WHITE.includes(pc);
        const k = h("button.r6-key" + (black ? ".black" : ".white"), { type: "button", dataset: { m: String(m) },
          style: { "--wi": String(Math.floor(i / 12) * 7 + WHITE.filter((w) => w < pc).length) } }, black ? "" : h("span", pc === 0 ? M.noteName(m) : ""));
        k.addEventListener("pointerdown", (e) => { e.preventDefault(); try { k.setPointerCapture?.(e.pointerId); } catch {} noteOn(m); toggleHeld(m); });
        for (const ev of ["pointerup", "pointerleave", "pointercancel", "lostpointercapture"]) k.addEventListener(ev, () => noteOff(m));
        k.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); noteOn(m, 0.6); toggleHeld(m); } });
        return k;
      }));
    }
    for (const k of keysBox.children) {
      const m = Number(k.dataset.m), on = mark.has(m);
      k.classList.toggle("on", on);
      k.setAttribute("aria-label", M.noteName(m) + (on ? " (selected)" : ""));
      if (mode === "play") k.setAttribute("aria-pressed", String(held.has(m))); else k.removeAttribute("aria-pressed");
    }
  };
  const update = () => {
    draw();
    out.replaceChildren();
    if (mode === "play") {
      const notes = [...held].sort((a, b) => a - b);
      const names = M.identifyChord(notes);
      out.append(kvList([kv("Notes", notes.length ? notes.map(M.noteName).join(" ") : "Tap keys to select notes"), kv("Chord", names.length ? names.map((n) => n.name).join(" or ") : notes.length > 1 ? "No common chord name" : "—", { big: true }), names[0] ? kv("In words", names[0].full) : null]),
        h("div.row.wrap", btn("play", "Play together", () => notes.forEach((m) => noteOn(m, 1.2)), "ghost sm"), btn("delete", "Clear", () => { held.clear(); update(); }, "ghost sm")));
    } else if (mode === "chord") {
      const ms = M.chordMidi(lo() + root, type);
      out.append(kvList([kv("Chord", M.NOTE_NAMES[root] + type + ` (${M.NOTE_NAMES[root]} ${M.CHORDS[type].name})`, { big: true }), kv("Notes", ms.map(M.noteName).join(" ")), kv("Frequencies", ms.map((m) => M.midiFreq(m).toFixed(1) + " Hz").join(", "))]),
        h("div.row.wrap", btn("play", "Play chord", () => ms.forEach((m) => noteOn(m, 1.4)), "primary"), btn("play", "Arpeggio", () => ms.forEach((m, i) => setTimeout(() => noteOn(m, 0.7), i * 220)), "ghost"), copyBtn(() => ms.map((m) => M.NOTE_NAMES[m % 12]).join(" "), "Copy notes")));
    } else {
      const pcs = M.scalePcs(root, scale);
      out.append(kvList([kv("Scale", `${M.NOTE_NAMES[root]} ${M.SCALES[scale].name}`, { big: true }), kv("Notes", pcs.map((p) => M.NOTE_NAMES[p]).join(" "))]),
        h("div.row.wrap", btn("play", "Play scale", () => [...M.SCALES[scale].iv, 12].forEach((iv, i) => setTimeout(() => noteOn(lo() + root + iv, 0.4), i * 260)), "primary"), copyBtn(() => pcs.map((p) => M.NOTE_NAMES[p]).join(" "), "Copy notes")));
    }
  };
  const rootSel = select(M.NOTE_NAMES.map((n, i) => [i, n]), root, (v) => { root = Number(v); ctx.setPref("root", root); update(); }, { "aria-label": "Root note" });
  const typeSel = select(Object.entries(M.CHORDS).map(([k, c]) => [k, `${k || "maj"} · ${c.name}`]), type, (v) => { type = v; ctx.setPref("type", v); update(); }, { "aria-label": "Chord type" });
  const scaleSel = select(Object.entries(M.SCALES).map(([k, s]) => [k, s.name]), scale, (v) => { scale = v; ctx.setPref("scale", v); update(); }, { "aria-label": "Scale" });
  const octSel = select([[2, "Low (C2)"], [3, "C3"], [4, "Middle (C4)"], [5, "C5"]], octave, (v) => { octave = Number(v); ctx.setPref("oct", octave); held.clear(); update(); }, { "aria-label": "Octave" });
  const waveSel = select([["triangle", "Soft"], ["sine", "Pure"], ["square", "Retro"], ["sawtooth", "Bright"]], wave, (v) => { wave = v; ctx.setPref("wave", v); }, { "aria-label": "Sound" });
  const layout = () => area.replaceChildren(h("div.grid2", mode !== "play" ? field("Root", rootSel) : null, mode === "chord" ? field("Chord", typeSel) : null, mode === "scale" ? field("Scale", scaleSel) : null, field("Octave", octSel), field("Sound", waveSel)));
  layout(); update();
  return h("div.stack", seg([["play", "Find a chord"], ["chord", "Chord dictionary"], ["scale", "Scales"]], mode, (v) => { mode = v; ctx.setPref("mode", v); layout(); update(); }, "Mode"), area,
    h("div.r6-piano-wrap", keysBox), out, h("p.small.muted", "Find a chord: tap keys to select them and see the chord's name. Keyboard: Tab to a key, Enter plays it."));
}
