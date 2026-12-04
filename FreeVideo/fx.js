// Player effects that need browser APIs: audio boost / night mode (WebAudio)
// and seek-bar preview thumbnails (a hidden <video> + canvas cache).

// Audio boost and night mode. WebAudio can only process media whose host
// allows CORS (otherwise the browser outputs silence), so the player only
// creates this for CORS-clean sources: your files, downloads, Commons, NASA,
// PeerTube and (usually) your media server.
//   source -> night compressor -> gain (up to 3x) -> loudness normaliser -> limiter -> speakers
// The normaliser measures the level (RMS) and slowly rides a gain towards a
// target, so quiet and loud videos play at a similar loudness.
export const NORM_TARGET = 0.1;   // RMS (about -20 dBFS)
export const NORM_MIN = 0.35, NORM_MAX = 4;
// One step of the normaliser's gain: towards target/rms, fast down, slow up; silence leaves it alone.
export function normGainStep(cur, rms, dt, { target = NORM_TARGET, min = NORM_MIN, max = NORM_MAX } = {}) {
  if (!(rms > 0.003)) return cur;
  const want = Math.min(max, Math.max(min, target / rms));
  const tau = want < cur ? 0.6 : 4;
  return cur + (want - cur) * (1 - Math.exp(-Math.max(0, dt) / tau));
}
export class AudioFX {
  constructor(video) { this.v = video; this.ctx = null; this.gain = 1; this.night = false; this.norm = false; this.mono = false; this.analyse = false; this.normGain = 1; this.normTimer = 0; }
  get active() { return !!this.ctx; }
  static supported() { return typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext); }
  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.src = this.ctx.createMediaElementSource(this.v);
    this.comp = this.ctx.createDynamicsCompressor();
    this.g = this.ctx.createGain();
    this.limit = this.ctx.createDynamicsCompressor();
    this.limit.threshold.value = -1; this.limit.knee.value = 0; this.limit.ratio.value = 20; this.limit.attack.value = 0.002; this.limit.release.value = 0.1;
    this.ng = this.ctx.createGain();
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 2048; this.buf = new Float32Array(this.an.fftSize);
    // Mono: a one-channel node downmixes (speakers interpretation); the output upmixes it to both ears.
    this.monoNode = this.ctx.createGain();
    this.src.connect(this.comp); this.comp.connect(this.g); this.g.connect(this.ng); this.g.connect(this.an); this.ng.connect(this.limit); this.limit.connect(this.monoNode); this.monoNode.connect(this.ctx.destination);
  }
  level() { if (!this.an) return 0; this.an.getFloatTimeDomainData(this.buf); let s = 0; for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i]; return Math.sqrt(s / this.buf.length); }
  set({ gain = this.gain, night = this.night, norm = this.norm, mono = this.mono, analyse = this.analyse } = {}) {
    this.gain = Math.min(3, Math.max(1, gain));
    this.night = !!night;
    this.norm = !!norm;
    this.mono = !!mono;
    this.analyse = !!analyse;
    if (!this.ctx && this.gain === 1 && !this.night && !this.norm && !this.mono && !this.analyse) return;
    this.ensure();
    try {
      this.monoNode.channelCount = this.mono ? 1 : 2;
      this.monoNode.channelCountMode = this.mono ? "explicit" : "max";
      this.monoNode.channelInterpretation = "speakers";
    } catch {}
    const c = this.comp, t = this.ctx.currentTime;
    // Night mode: squash loud explosions, lift quiet dialogue.
    if (this.night) { c.threshold.setValueAtTime(-42, t); c.knee.setValueAtTime(18, t); c.ratio.setValueAtTime(10, t); c.attack.setValueAtTime(0.004, t); c.release.setValueAtTime(0.3, t); }
    else { c.threshold.setValueAtTime(0, t); c.knee.setValueAtTime(0, t); c.ratio.setValueAtTime(1, t); }
    this.g.gain.setTargetAtTime(this.gain * (this.night ? 1.8 : 1), t, 0.05);
    clearInterval(this.normTimer);
    if (this.norm) {
      let last = performance.now();
      this.normTimer = setInterval(() => {
        if (!this.ctx) { clearInterval(this.normTimer); return; }
        const now = performance.now();
        if (!this.v.paused) { this.normGain = normGainStep(this.normGain, this.level(), (now - last) / 1000); this.ng.gain.setTargetAtTime(this.normGain, this.ctx.currentTime, 0.1); }
        last = now;
      }, 200);
    } else { this.normGain = 1; this.ng.gain.setTargetAtTime(1, t, 0.1); }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }
  resume() { if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); }
  close() { clearInterval(this.normTimer); try { this.ctx && this.ctx.close(); } catch {} this.ctx = null; }
}

// Seek preview: frames are grabbed from a hidden, muted copy of the video
// (lowest quality) and cached per time bucket, so scrubbing back over the bar
// is instant. Works without CORS: a cross-origin frame can still be drawn
// onto a canvas we only display (never read back).
export class SeekPreview {
  constructor(url, duration, { width = 160, crossOrigin = false } = {}) {
    this.w = width;
    this.bucket = Math.max(2, Math.round((duration || 600) / 240));
    this.cache = new Map();
    this.v = document.createElement("video");
    this.v.muted = true; this.v.preload = "metadata"; this.v.playsInline = true;
    if (crossOrigin) this.v.crossOrigin = "anonymous";
    this.v.src = url;
    this.busy = false; this.want = null; this.target = null;
    this.v.addEventListener("seeked", () => this.grab());
    this.v.addEventListener("error", () => { this.failed = true; });
  }
  setDuration(d) { if (d > 0) this.bucket = Math.max(2, Math.round(d / 240)); }
  key(t) { return Math.round(t / this.bucket); }
  // Paints the frame for time t onto canvas (now if cached, later otherwise).
  show(t, canvas) {
    if (this.failed) return false;
    this.target = canvas;
    const k = this.key(t);
    const c = this.cache.get(k);
    if (c) { this.paint(c, canvas); return true; }
    this.want = k;
    if (!this.busy) this.seek();
    return false;
  }
  seek() {
    if (this.want == null) { this.busy = false; return; }
    this.busy = true;
    this.cur = this.want; this.want = null;
    try { this.v.currentTime = this.cur * this.bucket + 0.01; } catch { this.busy = false; }
  }
  grab() {
    const vw = this.v.videoWidth, vh = this.v.videoHeight;
    if (vw && vh) {
      const c = document.createElement("canvas");
      c.width = this.w; c.height = Math.round(this.w * vh / vw);
      try { c.getContext("2d").drawImage(this.v, 0, 0, c.width, c.height); this.cache.set(this.cur, c); } catch {}
      if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value);
      if (this.target && this.want == null) this.paint(c, this.target);
    }
    this.seek();
  }
  paint(src, dst) {
    if (dst.width !== src.width || dst.height !== src.height) { dst.width = src.width; dst.height = src.height; }
    dst.getContext("2d").drawImage(src, 0, 0);
  }
  destroy() { this.v.removeAttribute("src"); try { this.v.load(); } catch {} this.cache.clear(); }
}
