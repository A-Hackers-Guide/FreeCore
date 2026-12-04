// The Studio video editor's renderer: plays a timeline project (timeline.js)
// onto a canvas with WebAudio for the sound (per-clip volume, crossfades,
// background music ducked under the clips' sound). The same engine records
// the export with MediaRecorder (WebM where supported), pausing the recorder
// whenever a source is still seeking so stalls never end up in the file.
// Everything stays on this device.
import { openDB } from "../core/core.js";
import * as T from "./timeline.js";
import { recordStream, pickMime } from "./media.js";
import { objectURL } from "./safe.js";

// Music files picked from the device (not videos): kept out of backups.
export const filesDB = openDB("freevideo-files", ["blobs"]);
const urls = new Map();
const ownURLs = new Set(); // object URLs this module made (music): freed with the editor

// Duration of a media URL (WebM recordings can report Infinity until seeked to the end).
export function mediaDuration(url, kind = "video") {
  return new Promise((res) => {
    const m = document.createElement(kind);
    m.preload = "metadata"; m.muted = true;
    const done = (d) => { clearTimeout(to); m.removeAttribute("src"); try { m.load(); } catch {} res(Number.isFinite(d) && d > 0 ? d : 0); };
    const to = setTimeout(() => done(0), 15000);
    m.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(m.duration) && m.duration > 0) { done(m.duration); return; }
      m.addEventListener("durationchange", () => { if (Number.isFinite(m.duration)) done(m.duration); }, { once: true });
      try { m.currentTime = 1e9; } catch { done(0); }
    }, { once: true });
    m.addEventListener("error", () => done(0), { once: true });
    m.src = url;
  });
}

function fitRect(sw, sh, dw, dh) {
  if (!sw || !sh) return [0, 0, dw, dh];
  const s = Math.min(dw / sw, dh / sh);
  const w = sw * s, h = sh * s;
  return [(dw - w) / 2, (dh - h) / 2, w, h];
}
function wrapLines(g, text, maxW) {
  const out = [];
  for (const para of String(text || "").split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/)) {
      const t = line ? line + " " + w : w;
      if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

// Draws one title (style title | lower | caption) onto a canvas context.
export function drawTitle(g, W, H, x, alpha, accent = "#7a4dff") {
  if (!(alpha > 0)) return;
  g.save();
  g.globalAlpha = alpha;
  const u = H / 720;
  const font = (px, weight = 700) => `${weight} ${Math.round(px * u)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  g.textBaseline = "alphabetic";
  if (x.style === "lower") {
    g.font = font(38);
    const tw = g.measureText(x.text).width;
    g.font = font(24, 500);
    const sw = x.sub ? g.measureText(x.sub).width : 0;
    const bw = Math.min(W * 0.8, Math.max(tw, sw) + 48 * u), bh = (x.sub ? 96 : 64) * u;
    const bx = 56 * u, by = H - bh - 64 * u;
    g.fillStyle = "rgba(0,0,0,.62)"; g.fillRect(bx, by, bw, bh);
    g.fillStyle = accent; g.fillRect(bx, by, 8 * u, bh);
    g.fillStyle = x.color || "#fff"; g.font = font(38); g.fillText(x.text, bx + 28 * u, by + 46 * u, bw - 40 * u);
    if (x.sub) { g.globalAlpha = alpha * 0.85; g.font = font(24, 500); g.fillText(x.sub, bx + 28 * u, by + 80 * u, bw - 40 * u); }
  } else if (x.style === "caption") {
    g.font = font(32, 600);
    const lines = wrapLines(g, x.text, W * 0.8);
    const lh = 42 * u;
    const y0 = H - 60 * u - lines.length * lh;
    g.textAlign = "center";
    for (let i = 0; i < lines.length; i++) {
      const w = g.measureText(lines[i]).width;
      g.fillStyle = "rgba(0,0,0,.7)"; g.fillRect(W / 2 - w / 2 - 12 * u, y0 + i * lh, w + 24 * u, lh);
      g.fillStyle = x.color || "#fff"; g.fillText(lines[i], W / 2, y0 + i * lh + 31 * u);
    }
  } else {
    g.textAlign = "center";
    g.shadowColor = "rgba(0,0,0,.65)"; g.shadowBlur = 18 * u; g.shadowOffsetY = 3 * u;
    g.font = font(72, 800);
    const lines = wrapLines(g, x.text, W * 0.86);
    const lh = 84 * u;
    const total = lines.length * lh + (x.sub ? 48 * u : 0);
    let y = H / 2 - total / 2 + 64 * u;
    g.fillStyle = x.color || "#fff";
    for (const l of lines) { g.fillText(l, W / 2, y); y += lh; }
    if (x.sub) { g.font = font(32, 500); g.globalAlpha = alpha * 0.9; g.fillText(x.sub, W / 2, y - 24 * u); }
  }
  g.restore();
}

export class EditorEngine {
  // resolve(src) -> Promise<url> for a clip/music source id.
  constructor(project, { canvas, resolve, onTime, onState, accent } = {}) {
    this.p = project;
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.resolve = resolve;
    this.onTime = onTime || (() => {});
    this.onState = onState || (() => {});
    this.accent = accent || "#7a4dff";
    this.t = 0;
    this.playing = false;
    this.els = new Map();   // clip id -> { v, gain, url }
    this.music = null;      // { a, gain, src }
    this.ac = null;
    this.musicLevel = 0;
    this.raf = 0;
    this.destroyed = false;
    this.sizeCanvas();
  }
  sizeCanvas() { if (this.canvas.width !== this.p.w || this.canvas.height !== this.p.h) { this.canvas.width = this.p.w; this.canvas.height = this.p.h; } }

  ensureAudio() {
    if (this.ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.bus = this.ac.createGain();          // clips
    this.master = this.ac.createGain();
    this.analyser = this.ac.createAnalyser();
    this.analyser.fftSize = 1024;
    this.levelBuf = new Float32Array(this.analyser.fftSize);
    this.bus.connect(this.analyser);
    this.bus.connect(this.master);
    this.speakers = this.ac.createGain();
    this.master.connect(this.speakers);
    this.speakers.connect(this.ac.destination);
  }

  // Swap in an edited project; keeps loaded media that's still used.
  async setProject(p) {
    this.p = p;
    this.sizeCanvas();
    const ids = new Set(p.clips.map((c) => c.id));
    for (const [id, e] of this.els) if (!ids.has(id)) { this.dropEl(e); this.els.delete(id); }
    for (const c of p.clips) {
      const e = this.els.get(c.id);
      if (e && e.src !== c.src) { this.dropEl(e); this.els.delete(c.id); }
    }
    if (this.music && (!p.music || p.music.src !== this.music.src)) { this.dropMusic(); }
    await this.prepare();
    if (!this.playing) await this.seek(Math.min(this.t, T.totalDuration(p)));
  }
  dropEl(e) { try { e.v.pause(); e.v.removeAttribute("src"); e.v.load(); } catch {} try { e.node && e.node.disconnect(); e.gain && e.gain.disconnect(); } catch {} }
  dropMusic() { const m = this.music; if (!m) return; try { m.a.pause(); m.a.removeAttribute("src"); m.a.load(); m.node && m.node.disconnect(); m.gain && m.gain.disconnect(); } catch {} this.music = null; }

  async urlOf(src) { if (!urls.has(src)) urls.set(src, await this.resolve(src)); return urls.get(src); }
  // A play() that's still pending isn't asked again every frame (a rejected
  // one used to be retried 60 times a second).
  kick(el) {
    if (el._playing) return;
    el._playing = true;
    const p = el.play();
    const done = () => { el._playing = false; };
    if (p && p.then) p.then(done, done); else done();
  }

  async prepare() {
    this.ensureAudio();
    for (const c of this.p.clips) {
      if (this.els.has(c.id)) continue;
      const v = document.createElement("video");
      v.playsInline = true; v.preload = "auto"; v.muted = !this.ac;
      const e = { v, src: c.src, gain: null, node: null, ok: false };
      this.els.set(c.id, e);
      try { v.src = await this.urlOf(c.src); e.ok = true; } catch (er) { e.err = er; continue; }
      if (this.ac) {
        try { e.node = this.ac.createMediaElementSource(v); e.gain = this.ac.createGain(); e.gain.gain.value = 0; e.node.connect(e.gain); e.gain.connect(this.bus); }
        catch { v.muted = true; }
      }
    }
    if (this.p.music && !this.music) {
      const a = document.createElement("audio");
      a.preload = "auto"; a.loop = true;
      const m = { a, src: this.p.music.src, gain: null, node: null };
      this.music = m;
      try {
        a.src = await this.urlOf(this.p.music.src);
        if (this.ac) { m.node = this.ac.createMediaElementSource(a); m.gain = this.ac.createGain(); m.gain.gain.value = 0; m.node.connect(m.gain); m.gain.connect(this.master); }
      } catch { this.music = null; }
    }
    // wait for metadata so the first frame can be drawn
    await Promise.all([...this.els.values()].filter((e) => e.ok && e.v.readyState < 1).map((e) => new Promise((r) => { const to = setTimeout(r, 8000); e.v.addEventListener("loadedmetadata", () => { clearTimeout(to); r(); }, { once: true }); e.v.addEventListener("error", () => { clearTimeout(to); r(); }, { once: true }); })));
  }

  missing() { return this.p.clips.filter((c) => { const e = this.els.get(c.id); return !e || !e.ok; }); }
  get duration() { return T.totalDuration(this.p); }

  // Keep each element where the timeline wants it. Returns true while something is still seeking.
  sync(f, hard = false) {
    const active = new Set(f.layers.map((l) => l.clip.id));
    let busy = false;
    for (const l of f.layers) {
      const e = this.els.get(l.clip.id);
      if (!e || !e.ok) continue;
      const v = e.v;
      const rate = Math.max(0.0625, Math.min(16, l.rate));
      if (Math.abs(v.playbackRate - rate) > 0.01) v.playbackRate = rate;
      const drift = Math.abs(v.currentTime - l.src);
      if (hard || drift > (this.playing ? 0.3 + 0.1 * rate : 0.02)) { try { v.currentTime = l.src; } catch {} }
      if (v.seeking || v.readyState < 2) busy = true;
      if (this.playing && v.paused && !v.seeking) this.kick(v);
      if (!this.playing && !v.paused) v.pause();
    }
    // Pre-roll the next clip so cuts don't stall; pause everything else.
    const l = T.layout(this.p);
    const next = l.find((e) => e.start > this.t && e.start - this.t < 1.5 && !active.has(e.clip.id));
    for (const [id, e] of this.els) {
      if (active.has(id) || !e.ok) continue;
      if (!e.v.paused) e.v.pause();
      if (next && next.clip.id === id && Math.abs(e.v.currentTime - next.clip.in) > 0.05 && !e.v.seeking) { try { e.v.currentTime = next.clip.in; } catch {} }
    }
    return busy;
  }
  mixAudio(f, dt) {
    if (!this.ac) return;
    const now = this.ac.currentTime;
    const gains = new Map(f.audio.map((a) => [this.p.clips[a.i] && this.p.clips[a.i].id, a.gain]));
    for (const [id, e] of this.els) if (e.gain) e.gain.gain.setTargetAtTime(this.playing ? (gains.get(id) || 0) : 0, now, 0.015);
    if (this.music && this.music.gain) {
      this.analyser.getFloatTimeDomainData(this.levelBuf);
      let s = 0; for (let i = 0; i < this.levelBuf.length; i++) s += this.levelBuf[i] * this.levelBuf[i];
      const level = Math.sqrt(s / this.levelBuf.length);
      const target = this.playing ? T.musicTarget(this.p.music, level, this.t, this.duration) : 0;
      this.musicLevel = T.approach(this.musicLevel, target, dt);
      this.music.gain.gain.setTargetAtTime(this.musicLevel, now, 0.02);
      const a = this.music.a;
      if (this.playing) {
        const want = T.musicSrcAt({ srcDur: this.p.music.srcDur || a.duration || 0 }, this.t);
        if (Math.abs(a.currentTime - want) > 0.4) { try { a.currentTime = want; } catch {} }
        if (a.paused) this.kick(a);
      } else if (!a.paused) a.pause();
    }
  }
  draw(f) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height;
    g.globalAlpha = 1;
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    for (const l of f.layers) {
      const e = this.els.get(l.clip.id);
      if (!e || !e.ok || e.v.readyState < 2) continue;
      const [x, y, w, h] = fitRect(e.v.videoWidth, e.v.videoHeight, W, H);
      g.save();
      g.globalAlpha = l.alpha;
      if (l.wipe != null) { g.beginPath(); g.rect(0, 0, W * l.wipe, H); g.clip(); }
      if (l.alpha < 1 || l.wipe != null) { g.fillStyle = "#000"; g.fillRect(0, 0, W, H); }
      try { g.drawImage(e.v, x, y, w, h); } catch {}
      g.restore();
    }
    if (f.dim < 1) { g.fillStyle = `rgba(0,0,0,${1 - f.dim})`; g.fillRect(0, 0, W, H); }
    for (const { title, alpha } of T.titlesAt(this.p, this.t)) drawTitle(g, W, H, title, alpha, this.accent);
    if (!this.p.clips.length) {
      g.fillStyle = "rgba(255,255,255,.55)"; g.textAlign = "center"; g.font = `600 ${Math.round(H / 20)}px system-ui, sans-serif`;
      g.fillText("Add clips from My videos to start", W / 2, H / 2);
    }
  }

  async seek(t) {
    this.t = Math.max(0, Math.min(t, this.duration));
    const f = T.frameAt(this.p, Math.min(this.t, Math.max(0, this.duration - 0.001)));
    this.sync(f, true);
    await Promise.all(f.layers.map((l) => { const e = this.els.get(l.clip.id); return e && e.ok && e.v.seeking ? new Promise((r) => { const to = setTimeout(r, 3000); e.v.addEventListener("seeked", () => { clearTimeout(to); r(); }, { once: true }); }) : null; }));
    this.draw(f);
    this.onTime(this.t);
  }

  play({ until = Infinity, onBusy } = {}) {
    if (this.playing || this.destroyed) return;
    if (this.t >= this.duration - 0.05) this.t = 0;
    this.playing = true;
    if (this.ac) this.ac.resume().catch(() => {});
    this.onState(true);
    let last = performance.now();
    let wasBusy = false;
    const loop = (now) => {
      if (!this.playing) return;
      const dt = Math.min(0.25, (now - last) / 1000);
      last = now;
      const f = T.frameAt(this.p, this.t);
      const busy = this.sync(f);
      if (busy !== wasBusy) { wasBusy = busy; onBusy && onBusy(busy); }
      // Follow the top clip's video so the clock and the picture agree.
      const top = f.layers[f.layers.length - 1];
      const te = top && this.els.get(top.clip.id);
      const lay = top && T.layout(this.p)[top.i];
      this.t = T.nextEditorTime({ t: this.t, dt, busy, start: lay ? lay.start : null, clip: top ? top.clip : null,
        videoTime: te && te.ok && !te.v.paused && !te.v.seeking && te.v.readyState >= 3 ? te.v.currentTime : null });
      this.mixAudio(f, dt);
      this.draw(f);
      this.onTime(this.t);
      if (this.t >= Math.min(until, this.duration)) { this.pause(); this.ended && this.ended(); return; }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const e of this.els.values()) if (e.ok) e.v.pause();
    if (this.music) this.music.a.pause();
    this.mixAudio(T.frameAt(this.p, this.t), 0.1);
    this.onState(false);
  }
  toggle() { if (this.playing) this.pause(); else this.play(); }

  // Real-time export -> { promise: Promise<{ blob, durationMs }>, cancel() }.
  exportVideo({ onProgress, bitrate } = {}) {
    let cancelled = false, rec = null, hidden = false;
    const cancelErr = () => Object.assign(new Error("Cancelled"), { code: "cancel" });
    const promise = (async () => {
      this.pause();
      await this.seek(0);
      // Cancelled (or the editor closed) while seeking to the start: stop here
      // (this used to go on and record the whole video anyway).
      if (cancelled || this.destroyed) throw cancelErr();
      const fps = this.p.fps || 30;
      const vtrack = this.canvas.captureStream(fps).getVideoTracks()[0];
      let dest = null;
      if (this.ac) { dest = this.ac.createMediaStreamDestination(); this.master.connect(dest); }
      const tracks = [vtrack, ...(dest ? dest.stream.getAudioTracks() : [])];
      const stream = new MediaStream(tracks);
      const px = this.p.w * this.p.h;
      rec = recordStream(stream, { mime: pickMime(!!dest), videoBitsPerSecond: bitrate || (px >= 1920 * 1080 ? 8e6 : px >= 1280 * 720 ? 5e6 : 2.5e6) });
      const total = this.duration;
      const done = new Promise((res) => { this.ended = res; });
      const tick = setInterval(() => onProgress && onProgress(Math.min(1, this.t / Math.max(0.01, total))), 250);
      const onBusy = (busy) => { if (busy || hidden) rec.pause(); else rec.resume(); };
      // A hidden tab stops animation frames, so the canvas froze while the
      // recorder kept going (a still picture in the file). Pause both and
      // carry on when the tab is visible again.
      const onVis = () => {
        if (cancelled || this.destroyed) return;
        if (document.hidden) { hidden = true; rec.pause(); this.pause(); onProgress && onProgress(Math.min(1, this.t / Math.max(0.01, total)), "hidden"); }
        else if (hidden) {
          hidden = false;
          if (this.t >= this.duration - 0.05) { if (this.ended) this.ended(); return; } // finished while hidden
          this.play({ onBusy }); rec.resume();
        }
      };
      document.addEventListener("visibilitychange", onVis);
      this.play({ onBusy });
      if (document.hidden) onVis();
      await done;
      document.removeEventListener("visibilitychange", onVis);
      clearInterval(tick);
      this.ended = null;
      this._cancelExport = null;
      const out = await rec.stop();
      stream.getTracks().forEach((t) => t.stop());
      if (dest) try { this.master.disconnect(dest); } catch {}
      if (cancelled) throw cancelErr();
      onProgress && onProgress(1);
      return out;
    })();
    const cancel = () => { cancelled = true; this.pause(); if (this.ended) this.ended(); };
    this._cancelExport = cancel;
    promise.catch(() => {}).finally(() => { if (this._cancelExport === cancel) this._cancelExport = null; });
    return { promise, cancel };
  }

  destroy() {
    // Closing the editor mid-export stops the recorder and its stream too.
    if (this._cancelExport) this._cancelExport();
    this.destroyed = true;
    this.pause();
    for (const e of this.els.values()) this.dropEl(e);
    this.els.clear();
    this.dropMusic();
    if (this.ac) this.ac.close().catch(() => {});
    for (const [src, u] of urls) if (ownURLs.has(u)) { URL.revokeObjectURL(u); ownURLs.delete(u); urls.delete(src); }
  }
}

// Music picked from the device -> { id, name, duration }.
export async function saveMusicFile(file) {
  const id = "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await filesDB.put("blobs", id, { id, name: file.name, type: file.type, size: file.size, blob: file, at: Date.now() });
  return { id, name: file.name };
}
export async function musicURL(id) {
  const r = await filesDB.get("blobs", id);
  if (!r || !r.blob) throw new Error("That music file is no longer on this device.");
  const u = objectURL(r.blob);
  ownURLs.add(u);
  return u;
}
