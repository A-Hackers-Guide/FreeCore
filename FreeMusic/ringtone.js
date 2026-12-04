// Ringtone maker: pick up to 40 seconds of a song from your library (or a free
// Internet Archive song), add fades, preview it, and save it as a WAV file.
// Everything happens on this device.
import { h, icon, toast, dialog, downloadBlob, fmt, clamp, rangeFill } from "../core/core.js";
import { bytesFor } from "./analysis.js";
import { peaksOf, trimFade, encodeWAV, peakOf } from "./audiomath.js";
import { safeOut } from "./safeout.js";

const FS = 44100, MAX_LEN = 40;

async function decodeFull(t) {
  const buf = await bytesFor(t);
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) throw new Error("This browser can't edit audio.");
  const ac = new OAC(2, 1, FS);
  const ab = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
  const ch = [];
  for (let c = 0; c < Math.min(2, ab.numberOfChannels); c++) ch.push(ab.getChannelData(c));
  // A slice of a CUE image: only keep that part.
  if (t.fileId && isFinite(t.start)) {
    const a = Math.round((t.start || 0) * FS), b = isFinite(t.end) ? Math.round(t.end * FS) : ch[0].length;
    return ch.map((x) => x.subarray(a, b));
  }
  return ch;
}

const safeName = (s) => String(s || "ringtone").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "ringtone";

export async function ringtoneFor(t) {
  if (!t) return;
  const status = h("p.muted.small", { "aria-live": "polite" }, "Opening the song…");
  const body = h("div.stack.ringtone", status);
  let channels = null, ctx = null, src = null, raf = 0;
  const stop = () => { try { src && src.stop(); } catch {} src = null; cancelAnimationFrame(raf); playBtn && (playBtn.lastChild.textContent = "Preview"); };
  let playBtn = null;
  const done = dialog({
    title: "Make a ringtone",
    wide: true,
    body,
    actions: [{ label: "Close" }],
    onOpen: async (box) => {
      try { channels = await decodeFull(t); }
      catch (e) { status.textContent = "Couldn't open this song: " + (e.message || e) + "."; return; }
      const dur = channels[0].length / FS;
      if (!dur) { status.textContent = "This song is empty."; return; }
      const peaks = peaksOf(channels, 600);
      let start = clamp(dur * 0.3, 0, Math.max(0, dur - 30)), len = Math.min(30, dur);
      const canvas = h("canvas.rt-wave", { width: 600, height: 90, "aria-hidden": "true" });
      const startIn = h("input.range", { type: "range", min: 0, max: Math.max(0, dur - 1).toFixed(1), step: 0.1, value: start.toFixed(1), "aria-label": "Start" });
      const lenIn = h("input.range", { type: "range", min: 3, max: Math.min(MAX_LEN, dur).toFixed(1), step: 0.5, value: len.toFixed(1), "aria-label": "Length" });
      const fadeIn = h("select.input", { "aria-label": "Fade in" }, [0, 0.5, 1, 2, 3].map((v) => h("option", { value: v, selected: v === 1 }, v ? v + " s" : "None")));
      const fadeOut = h("select.input", { "aria-label": "Fade out" }, [0, 0.5, 1, 2, 3, 5].map((v) => h("option", { value: v, selected: v === 2 }, v ? v + " s" : "None")));
      const loud = h("input", { type: "checkbox", checked: true });
      const startLbl = h("span.muted.small"), lenLbl = h("span.muted.small");
      let cursor = -1;
      const draw = () => {
        const g = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
        const css = getComputedStyle(canvas);
        g.clearRect(0, 0, W, H);
        const a = (start / dur) * W, b = ((start + len) / dur) * W;
        g.fillStyle = css.getPropertyValue("--accent-soft").trim() || "rgba(120,120,255,.2)";
        g.fillRect(a, 0, b - a, H);
        for (let i = 0; i < W; i++) {
          const v = (peaks[Math.floor((i / W) * peaks.length)] / 255) * (H / 2 - 2);
          g.fillStyle = i >= a && i <= b ? (css.getPropertyValue("--accent").trim() || "#66f") : (css.getPropertyValue("--muted").trim() || "#888");
          g.fillRect(i, H / 2 - v, 1, v * 2 || 1);
        }
        if (cursor >= 0) { g.fillStyle = css.getPropertyValue("--text").trim() || "#000"; g.fillRect((cursor / dur) * W, 0, 2, H); }
        startLbl.textContent = fmt.time(start);
        lenLbl.textContent = len.toFixed(1) + " s";
      };
      const sync = () => {
        len = Math.min(+lenIn.value, MAX_LEN, dur);
        start = clamp(+startIn.value, 0, Math.max(0, dur - len));
        if (+startIn.value !== start) startIn.value = start.toFixed(1);
        if (startIn._fill) startIn._fill();
        draw();
      };
      startIn.addEventListener("input", () => { stop(); sync(); });
      lenIn.addEventListener("input", () => { stop(); sync(); });
      // Tap the waveform to move the start there.
      canvas.addEventListener("click", (e) => {
        const r = canvas.getBoundingClientRect();
        startIn.value = (((e.clientX - r.left) / r.width) * dur).toFixed(1);
        stop(); sync();
      });
      const render = () => {
        let out = trimFade(channels, FS, { start, end: start + len, fadeIn: +fadeIn.value, fadeOut: +fadeOut.value });
        if (loud.checked) {
          const p = peakOf(out);
          if (p > 0 && p < 0.89) { const g = 0.89 / p; out = out.map((ch) => ch.map((v) => v * g)); }
        }
        return out;
      };
      playBtn = h("button.btn", { type: "button" }, h("span", { html: icon("play"), style: "display:contents" }), h("span", "Preview"));
      playBtn.onclick = () => {
        if (src) return stop();
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          const out = render();
          const ab = ctx.createBuffer(out.length, out[0].length, FS);
          out.forEach((ch, i) => ab.copyToChannel(ch, i));
          src = ctx.createBufferSource();
          src.buffer = ab;
          src.connect(safeOut(ctx));
          const t0 = ctx.currentTime;
          src.onended = () => { src = null; cursor = -1; stop(); draw(); };
          src.start();
          playBtn.lastChild.textContent = "Stop";
          const tick = () => { cursor = start + (ctx.currentTime - t0); draw(); if (src) raf = requestAnimationFrame(tick); };
          tick();
        } catch (e) { toast("Preview didn't work: " + (e.message || e)); }
      };
      const saveBtn = h("button.btn.primary", { type: "button" }, h("span", { html: icon("download"), style: "display:contents" }), "Save WAV");
      saveBtn.onclick = () => {
        const wav = encodeWAV(render(), FS);
        downloadBlob(new Blob([wav], { type: "audio/wav" }), safeName((t.artist ? t.artist + " - " : "") + t.title) + " (ringtone).wav");
        toast("Ringtone saved. On a phone, pick it in your sound settings.");
      };
      status.textContent = `${t.title}${t.artist ? " · " + t.artist : ""} · ${fmt.time(dur)}. Tap the waveform or use the sliders; up to ${MAX_LEN} seconds.`;
      body.append(canvas,
        h("label.field", h("span", "Start ", startLbl), startIn),
        h("label.field", h("span", "Length ", lenLbl), lenIn),
        h("div.row.wrap", h("label.field", h("span", "Fade in"), fadeIn), h("label.field", h("span", "Fade out"), fadeOut),
          h("label.setting.grow", h("div.grow", "Make it louder"), h("span.switch", loud, h("i")))),
        h("div.row.wrap", playBtn, saveBtn));
      body.querySelectorAll("input.range").forEach((r) => { r._fill = rangeFill(r); });
      draw();
      void box;
    },
  });
  await done;
  stop();
  if (ctx) ctx.close().catch(() => {});
  channels = null;
}
