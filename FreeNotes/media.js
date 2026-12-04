// Attachments made in the app: a sketch pad (pen pressure, colours, eraser,
// undo) and voice memos (MediaRecorder). Both resolve with a Blob (or null).
import { h, dialog, toast, fmt, keepAwake } from "../core/core.js";
import { ico } from "./ui.js";

/* --------------------------------------------------------------- sketch */
const PENS = ["#15171c", "#e08a00", "#d63031", "#2f6fed", "#1f9d6b", "#7a4dff", "#ffffff"];
// openSketch({ background: Blob }) draws on top of an image (annotate).
export function openSketch({ background } = {}) {
  return new Promise(async (resolve) => {
    let bg = null;
    if (background) { try { bg = await createImageBitmap(background); } catch { bg = null; } }
    const scale = bg ? Math.min(1, 1600 / bg.width, 1600 / bg.height) : 1;
    const W = bg ? Math.max(1, Math.round(bg.width * scale)) : 1600, H = bg ? Math.max(1, Math.round(bg.height * scale)) : 1000;
    const canvas = h("canvas.sketch-canvas", { width: W, height: H, "aria-label": "Drawing area", "data-nav": "off" });
    const ctx = canvas.getContext("2d");
    const paper = () => { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H); if (bg) ctx.drawImage(bg, 0, 0, W, H); };
    paper();
    if (bg) canvas.style.aspectRatio = W + " / " + H;
    let color = PENS[0], size = 6, eraser = false;
    const undo = [], redo = [];
    const snap = () => { undo.push(ctx.getImageData(0, 0, W, H)); if (undo.length > 30) undo.shift(); redo.length = 0; };
    let drawing = false, last = null, dirty = false;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height), p: e.pointerType === "pen" ? (e.pressure || 0.5) : e.pointerType === "touch" ? 0.6 : 0.5 }; };
    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      snap();
      drawing = true; dirty = true;
      last = pos(e);
      // a dot for taps (the eraser over an image restores the image instead)
      if (eraser && bg) { ctx.save(); ctx.beginPath(); ctx.arc(last.x, last.y, size * 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(bg, 0, 0, W, H); ctx.restore(); return; }
      ctx.beginPath();
      ctx.fillStyle = eraser ? "#ffffff" : color;
      ctx.arc(last.x, last.y, (size * (0.4 + last.p)) / 2, 0, Math.PI * 2);
      ctx.fill();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        const p = pos(ev);
        if (eraser && bg) { ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, size * 2, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(bg, 0, 0, W, H); ctx.restore(); last = p; continue; }
        ctx.strokeStyle = eraser ? "#ffffff" : color;
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.lineWidth = eraser ? size * 4 : size * (0.4 + p.p); // pen pressure → width
        ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        last = p;
      }
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);

    const tool = (name, label, fn, on) => h("button.icon-btn" + (on ? ".on" : ""), { type: "button", title: label, "aria-label": label, html: ico(name), onclick: fn });
    const pens = h("div.row.sketch-pens", PENS.map((c) => h("button.pen", { type: "button", title: "Colour", "aria-label": "Pen colour " + c, style: { background: c }, class: c === color ? "on" : "",
      onclick: (e) => { color = c; eraser = false; pens.querySelectorAll(".on").forEach((x) => x.classList.remove("on")); e.currentTarget.classList.add("on"); eraserBtn.classList.remove("on"); } })));
    const sizeIn = h("input.range", { type: "range", min: "2", max: "30", value: String(size), "aria-label": "Pen size", oninput: () => { size = +sizeIn.value; } });
    const eraserBtn = tool("eraser", "Eraser", () => { eraser = !eraser; eraserBtn.classList.toggle("on", eraser); });
    const bar = h("div.row.wrap.sketch-bar", pens, h("label.row.small", "Size", sizeIn), eraserBtn,
      tool("undo", "Undo (Ctrl+Z)", () => { if (!undo.length) return; redo.push(ctx.getImageData(0, 0, W, H)); ctx.putImageData(undo.pop(), 0, 0); }),
      tool("redo", "Redo", () => { if (!redo.length) return; undo.push(ctx.getImageData(0, 0, W, H)); ctx.putImageData(redo.pop(), 0, 0); }),
      tool("delete", "Clear", () => { snap(); paper(); }));
    const keys = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); bar.querySelectorAll(".icon-btn")[e.shiftKey ? 2 : 1].click(); }
    };
    document.addEventListener("keydown", keys, true);
    dialog({ title: bg ? "Annotate image" : "Sketch", wide: true, body: h("div.stack.sketch", bar, canvas, h("p.small.muted", "Draw with a finger, mouse or pen — pen pressure changes the line width.")),
      actions: [{ label: "Cancel", value: false }, { label: bg ? "Save annotated copy" : "Insert drawing", value: true, primary: true }] })
      .then((ok) => {
        document.removeEventListener("keydown", keys, true);
        if (!ok || !dirty) return resolve(null);
        canvas.toBlob((b) => resolve(b), "image/png");
      });
  });
}

/* ----------------------------------------------------------- voice memo */
export function canRecord() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }
// recognizer (optional, from prepareRecognizer): also transcribe while recording.
export function recordVoice({ recognizer = null } = {}) {
  return new Promise(async (resolve) => {
    if (!canRecord()) { toast("This browser can't record audio."); return resolve(null); }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast("Microphone permission was denied."); return resolve(null); }
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || "";
    const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const t0 = Date.now();
    const clock = h("div.rec-clock", "0:00");
    const meter = h("div.rec-meter", h("i"));
    // Live level meter
    let ac, raf;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        meter.firstChild.style.width = Math.min(100, (peak / 128) * 160) + "%";
        clock.textContent = fmt.time((Date.now() - t0) / 1000);
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch { const iv = setInterval(() => { clock.textContent = fmt.time((Date.now() - t0) / 1000); }, 500); raf = -iv; }
    rec.start(250);
    keepAwake(true, "voice-memo");
    // Live transcript (speech recognition runs alongside the recorder).
    let transcript = "";
    const live = h("p.rec-transcript", { "aria-live": "polite", hidden: !recognizer });
    if (recognizer) {
      const sr = recognizer.rec;
      sr.interimResults = true;
      sr.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) transcript += (transcript ? " " : "") + t.trim(); else interim += t;
        }
        live.textContent = (transcript + " " + interim).trim() || "Listening…";
      };
      sr.onerror = () => {};
      sr.onend = () => { if (recognizer.on) { try { sr.start(); } catch {} } };
      recognizer.on = true;
      live.textContent = "Listening…";
      try { sr.start(); } catch { recognizer.on = false; }
    }
    const ok = await dialog({ title: "Recording voice memo", body: h("div.stack.rec", h("div.row", h("span.rec-dot"), clock), meter, live, h("p.small.muted", recognizer ? (recognizer.local ? "Saved and transcribed on this device only." : "Saved on this device. The transcript comes from your browser's speech service.") : "Saved on this device only.")),
      actions: [{ label: "Discard", value: false }, { label: "Stop & insert", value: true, primary: true }] });
    const secs = (Date.now() - t0) / 1000;
    if (recognizer) { recognizer.on = false; try { recognizer.rec.stop(); } catch {} await new Promise((r) => setTimeout(r, 400)); }
    await new Promise((r) => { rec.onstop = r; try { rec.stop(); } catch { r(); } });
    stream.getTracks().forEach((t) => t.stop());
    if (raf > 0) cancelAnimationFrame(raf); else clearInterval(-raf);
    if (ac) ac.close().catch(() => {});
    keepAwake(false, "voice-memo");
    if (!ok || !chunks.length) return resolve(null);
    resolve({ blob: new Blob(chunks, { type: rec.mimeType || type || "audio/webm" }), seconds: secs, transcript: transcript.trim() });
  });
}
