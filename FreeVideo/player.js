// The FreeVideo player: one custom player over <video> for every source.
// Everything it shows (menus, messages, subtitles) lives inside the player
// element so it keeps working in fullscreen.
import { h, fmt, clamp, downloadBlob, pickFiles, keepAwake } from "../core/core.js";
import { vicon, vi } from "./ui.js";
import { parseSubtitles, cueSegments } from "./subs.js";

const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SUB_SIZES = { s: "Small", m: "Medium", l: "Large", xl: "Extra large" };
const SUB_BGS = { none: "None (outline)", semi: "Semi-transparent", solid: "Solid" };
const SUB_COLORS = { white: "White", yellow: "Yellow" };
const IS_TOUCH = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

const btn = (name, label, onclick, cls = "") =>
  h("button.vp-btn" + (cls ? "." + cls : ""), { type: "button", title: label, "aria-label": label, onclick, html: vicon(name) });

export class Player {
  // opts: { prefs, onEnded(), onProgress(time, dur), onClose(), onNext(), onPrev(), onTheater(on) }
  constructor(opts) {
    this.o = opts;
    this.prefs = opts.prefs;
    this.media = null;
    this.qi = 0;
    this.offset = 0;           // for restart-style (transcoded) sources
    this.cues = [];
    this.subIndex = -1;
    this.subDelay = 0;
    this.tried = new Set();
    this.destroyed = false;
    this.showRemaining = false;
    this.build();
  }

  /* ------------------------------------------------------------- DOM */
  build() {
    const v = this.v = h("video.vp-video", { playsInline: true, preload: "metadata", "webkit-playsinline": "", disablePictureInPicture: false });
    v.setAttribute("playsinline", "");
    v.volume = clamp(+this.prefs.get("volume") || 1, 0, 1);
    v.muted = !!this.prefs.get("muted");

    this.subsEl = h("div.vp-subs", { "aria-live": "off" });
    this.osd = h("div.vp-osd", { "aria-live": "polite" });
    this.spinner = h("div.vp-spin", h("div.spinner"));
    this.overlay = h("div.vp-overlay");
    this.overlay.hidden = true;
    this.rippleL = h("div.vp-ripple.left", h("span"));
    this.rippleR = h("div.vp-ripple.right", h("span"));
    this.titleEl = h("div.vp-title.ellipsis");
    this.subtitleEl = h("div.vp-subtitle.ellipsis");
    this.top = h("div.vp-top", btn("back", "Close player", () => this.o.onClose && this.o.onClose(), "vp-close"), h("div.grow", this.titleEl, this.subtitleEl));
    this.bigPlay = h("button.vp-bigplay", { type: "button", "aria-label": "Play", html: vicon("play"), onclick: () => this.play() });
    this.surface = h("div.vp-surface");

    // seek bar
    this.buffered = h("div.vp-buf");
    this.played = h("div.vp-played");
    this.knob = h("div.vp-knob");
    this.hoverCanvas = h("canvas.vp-prev", { width: 160, height: 90 });
    this.hoverTime = h("span");
    this.tip = h("div.vp-tip", this.hoverCanvas, this.hoverTime);
    this.seek = h("div.vp-seek", { tabindex: "0", role: "slider", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0" },
      h("div.vp-track", this.buffered, this.played), this.knob, this.tip);

    this.playBtn = btn("play", "Play (k)", () => this.toggle(), "vp-play");
    this.prevBtn = btn("prev", "Previous episode", () => this.o.onPrev && this.o.onPrev());
    this.nextBtn = btn("next", "Next episode", () => this.o.onNext && this.o.onNext());
    this.muteBtn = btn("volume", "Mute (m)", () => this.toggleMute());
    this.vol = h("input.range.vp-vol", { type: "range", min: "0", max: "1", step: "0.05", "aria-label": "Volume", value: String(v.muted ? 0 : v.volume) });
    this.vol.addEventListener("input", () => { v.muted = +this.vol.value === 0; v.volume = +this.vol.value || v.volume; this.savedVol(); });
    this.timeEl = h("button.vp-time", { type: "button", title: "Toggle remaining time", onclick: () => { this.showRemaining = !this.showRemaining; this.updateTime(); } }, "0:00 / 0:00");
    this.ccBtn = btn("subtitles", "Subtitles (c)", () => this.openPanel("subs", true));
    this.setBtn = btn("settings", "Settings", () => this.openPanel("root", true));
    this.shotBtn = btn("camera", "Screenshot", () => this.screenshot(), "vp-hide-sm");
    this.pipBtn = btn("pip", "Picture-in-picture (p)", () => this.togglePiP());
    this.theaterBtn = btn("theater", "Theater mode (t)", () => this.toggleTheater(), "vp-desk");
    this.fsBtn = btn("fullscreen", "Fullscreen (f)", () => this.toggleFullscreen());
    if (!(document.pictureInPictureEnabled || v.webkitSupportsPresentationMode)) this.pipBtn.hidden = true;

    this.panel = h("div.vp-panel", { role: "menu" });
    this.panel.hidden = true;

    this.controls = h("div.vp-controls",
      this.seek,
      h("div.vp-bar",
        this.prevBtn, this.playBtn, this.nextBtn,
        btn("replay10", "Back 10 seconds (j)", () => this.skip(-10), "vp-hide-xs"),
        btn("forward10", "Forward 10 seconds (l)", () => this.skip(10), "vp-hide-xs"),
        h("div.vp-volwrap", this.muteBtn, this.vol),
        this.timeEl,
        h("div.grow"),
        this.ccBtn, this.setBtn, this.shotBtn, this.pipBtn, this.theaterBtn, this.fsBtn));

    this.el = h("div.vp", { tabindex: "-1", role: "region", "aria-label": "Video player" },
      v, this.surface, this.subsEl, this.spinner, this.rippleL, this.rippleR, this.bigPlay, this.osd, this.top, this.controls, this.overlay, this.panel);
    this.el.style.setProperty("--sub-scale", "1");
    this.applySubStyle();
    // Subtitle style can also be changed from the Settings dialog while playing.
    for (const k of ["subSize", "subBg", "subColor"]) this.prefs.on(k, () => { if (!this.destroyed) this.applySubStyle(); });
    this.bind();
    this.updateButtons();
  }

  bind() {
    const v = this.v;
    // Events queued after destroy() (pause, emptied, error...) must not touch saved progress.
    const on = (ev, f) => v.addEventListener(ev, (e) => { if (!this.destroyed) f(e); });
    on("play", () => { this.updateButtons(); this.poke(); keepAwake.want = true; keepAwake(true); this.cueLoop(); });
    on("pause", () => { this.updateButtons(); this.showControls(); keepAwake.want = false; keepAwake(false); this.o.onProgress && this.o.onProgress(this.time, this.duration, true); });
    on("waiting", () => this.el.classList.add("buffering"));
    on("playing", () => { this.el.classList.remove("buffering"); this.hideOverlayIf("error"); });
    on("canplay", () => this.el.classList.remove("buffering"));
    on("seeking", () => this.el.classList.add("buffering"));
    on("seeked", () => this.el.classList.remove("buffering"));
    on("timeupdate", () => { this.updateTime(); this.tickProgress(); });
    on("progress", () => this.updateBuffered());
    on("durationchange", () => { this.updateTime(); this.updateBuffered(); });
    on("loadedmetadata", () => { this.updateTime(); this.mediaSessionPosition(); this.el.classList.toggle("portrait", v.videoHeight > v.videoWidth); });
    on("volumechange", () => { this.updateButtons(); this.vol.value = v.muted ? 0 : v.volume; this.vol.dispatchEvent(new Event("change")); this.setVolFill(); });
    on("ratechange", () => this.mediaSessionPosition());
    on("ended", () => { this.updateButtons(); this.showControls(); this.o.onEnded && this.o.onEnded(); });
    on("error", () => this.onError());
    on("enterpictureinpicture", () => this.syncNativeTrack());
    on("leavepictureinpicture", () => this.syncNativeTrack());

    // seek bar
    const posFrom = (e) => { const r = this.seek.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    let dragging = false;
    this.seek.addEventListener("pointerdown", (e) => {
      if (!isFinite(this.duration) || !this.duration) return;
      dragging = true; this.seek.setPointerCapture(e.pointerId); this.el.classList.add("scrubbing");
      this.scrubTo(posFrom(e) * this.duration, false);
    });
    this.seek.addEventListener("pointermove", (e) => {
      const f = posFrom(e);
      this.showTip(f, e);
      if (dragging) this.scrubTo(f * this.duration, false);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false; this.el.classList.remove("scrubbing");
      this.scrubTo(posFrom(e) * this.duration, true);
    };
    this.seek.addEventListener("pointerup", end);
    this.seek.addEventListener("pointercancel", end);
    this.seek.addEventListener("pointerleave", () => { if (!dragging) this.tip.classList.remove("on"); });
    this.seek.addEventListener("keydown", (e) => {
      if (e.key === "Home") { e.preventDefault(); this.seekTo(0); }
      if (e.key === "End") { e.preventDefault(); this.seekTo(this.duration - 1); }
    });
    rangeFillLocal(this.vol);
    this.setVolFill = () => this.vol.style.setProperty("--pct", (+this.vol.value * 100) + "%");

    // surface: mouse click = play/pause, double click = fullscreen; touch = tap/double-tap
    let lastTap = 0, tapTimer = null, lastSide = "";
    this.surface.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse") return;
      const r = this.el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const side = x < 0.35 ? "left" : x > 0.65 ? "right" : "center";
      const now = Date.now();
      if (now - lastTap < 300 && side === lastSide) {
        clearTimeout(tapTimer); tapTimer = null;
        if (side === "left") { this.skip(-10); this.ripple("left"); }
        else if (side === "right") { this.skip(10); this.ripple("right"); }
        else this.toggle();
        lastTap = now; // allow triple-tap to keep seeking
        return;
      }
      lastTap = now; lastSide = side;
      tapTimer = setTimeout(() => {
        tapTimer = null;
        if (this.el.classList.contains("idle") || this.el.classList.contains("hide-ui")) this.showControls();
        else if (!this.v.paused) { this.el.classList.add("hide-ui"); this.closePanel(); }
        else this.showControls();
      }, 280);
    });
    this.surface.addEventListener("click", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (IS_TOUCH && !e.pointerType) return;
      if (Date.now() - (this._panelClosedAt || 0) < 400) return; // this click only dismissed a menu
      this.toggle();
    });
    this.surface.addEventListener("dblclick", (e) => { if (!IS_TOUCH) this.toggleFullscreen(); });

    // autohide
    this.el.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.poke(); });
    this.el.addEventListener("focusin", () => this.poke());
    this.controls.addEventListener("pointerenter", () => { this.overControls = true; });
    this.controls.addEventListener("pointerleave", () => { this.overControls = false; });
    this.el.addEventListener("pointerdown", (e) => { if (!this.panel.contains(e.target) && !this.setBtn.contains(e.target) && !this.ccBtn.contains(e.target)) this.closePanel(); });

    this.onFs = () => {
      const fs = this.isFullscreen();
      this.el.classList.toggle("fs", fs);
      this.fsBtn.innerHTML = vicon(fs ? "fullscreenExit" : "fullscreen");
      this.fsBtn.title = fs ? "Exit fullscreen (f)" : "Fullscreen (f)";
      if (!fs) { try { screen.orientation && screen.orientation.unlock && screen.orientation.unlock(); } catch {} }
    };
    document.addEventListener("fullscreenchange", this.onFs);
    document.addEventListener("webkitfullscreenchange", this.onFs);
  }

  /* -------------------------------------------------------- loading */

  // media: { key, title, subtitle, poster, qualities:[{label,url,mime,kind,restartAt}], qualityIndex,
  //          subs:[{label,lang,load()}], duration, hasNext, hasPrev, local, audio:[{label,select()}], audioNote }
  load(media, { startAt = 0, autoplay = true, askResume = 0 } = {}) {
    this.media = media;
    this.tried = new Set();
    this.qi = clamp(media.qualityIndex ?? 0, 0, Math.max(0, media.qualities.length - 1));
    this.titleEl.textContent = media.title || "";
    this.subtitleEl.textContent = media.subtitle || "";
    this.v.poster = media.poster || "";
    this.prevBtn.hidden = !media.hasPrev;
    this.nextBtn.hidden = !media.hasNext;
    this.shotBtn.hidden = false;
    this.v.playbackRate = this.v.defaultPlaybackRate = +this.prefs.get("speed") || 1;
    this.v.loop = false;
    this.cues = []; this.subIndex = -1; this.subDelay = 0; this.renderCues([]);
    this.setupPreview();
    this.mediaSession();
    this.hideOverlay();
    if (askResume > 0) {
      this.setSource(this.qi, askResume, false);
      this.askResume(askResume);
    } else {
      this.setSource(this.qi, startAt, autoplay);
    }
    this.autoSubs();
  }

  setSource(i, at = 0, play = true) {
    const q = this.media.qualities[i];
    if (!q) return;
    this.qi = i;
    this.tried.add(i);
    const v = this.v;
    this.el.classList.add("buffering");
    this.offset = 0;
    if (q.kind === "restart" && q.restartAt) {
      this.offset = at || 0;
      v.src = q.restartAt(this.offset);
    } else {
      v.src = q.url;
    }
    const token = (this._srcToken = {});
    this._pendingAt = q.kind === "restart" ? 0 : at;
    const after = () => {
      if (token !== this._srcToken) return;
      const t = this._pendingAt; this._pendingAt = 0;
      if (t > 0 && isFinite(v.duration)) { try { v.currentTime = Math.min(t, Math.max(0, v.duration - 1)); } catch {} }
      if (play) this.play();
      else this.el.classList.remove("buffering");
    };
    v.addEventListener("loadedmetadata", after, { once: true });
    v.load();
    this.updateButtons();
  }

  async play() {
    if (!this.media) return;
    this.hideOverlayIf("ended");
    try { await this.v.play(); }
    catch (e) {
      if (e && e.name === "NotAllowedError") { this.el.classList.remove("buffering"); this.updateButtons(); }
    }
  }
  pause() { this.v.pause(); }
  toggle() { const start = this.v.paused || this.v.ended; if (start) this.play(); else this.pause(); this.flash(start ? "play" : "pause"); }

  get time() { return this.offset + (this.v.currentTime || 0); }
  get duration() {
    const q = this.media && this.media.qualities[this.qi];
    if (q && q.kind === "restart") return this.media.duration || 0;
    const d = this.v.duration;
    return isFinite(d) && d > 0 ? d : (this.media && this.media.duration) || 0;
  }

  seekTo(t) {
    const d = this.duration;
    t = clamp(t, 0, d ? d - 0.25 : t);
    const q = this.media && this.media.qualities[this.qi];
    if (q && q.kind === "restart") {
      const playing = !this.v.paused;
      this.offset = t;
      this.v.src = q.restartAt(t);
      this.el.classList.add("buffering");
      this.v.addEventListener("loadedmetadata", () => { if (playing) this.play(); }, { once: true });
      this.v.load();
    } else if (this.v.readyState < 1) {
      this._pendingAt = t; // not loaded yet: applied on loadedmetadata
    } else {
      try { this.v.currentTime = t; } catch {}
    }
    this.updateTime(t);
    this.mediaSessionPosition();
  }
  skip(s) { this.seekTo(this.time + s); this.flash(s < 0 ? "replay10" : "forward10", (s > 0 ? "+" : "") + s + "s"); this.poke(); }
  scrubTo(t, commit) {
    this.updateTime(t);
    if (commit) { this.seekTo(t); return; }
    const q = this.media && this.media.qualities[this.qi];
    if (q && q.kind === "restart") return; // transcoded stream: seek once on release
    const now = performance.now();
    if (now - (this._scrubT || 0) < 80) return;
    this._scrubT = now;
    try { if (this.v.fastSeek) this.v.fastSeek(t); else this.v.currentTime = t; } catch {}
  }
  seekPercent(p) { if (this.duration) this.seekTo(this.duration * p); }

  setVolume(x) { const v = this.v; v.volume = clamp(x, 0, 1); v.muted = v.volume === 0; this.savedVol(); this.flash(v.muted ? "volumeOff" : "volume", Math.round(v.volume * 100) + "%"); }
  volumeBy(d) { this.setVolume((this.v.muted ? 0 : this.v.volume) + d); }
  toggleMute() { const v = this.v; v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5; this.savedVol(); this.flash(v.muted ? "volumeOff" : "volume", v.muted ? "Muted" : Math.round(v.volume * 100) + "%"); }
  savedVol() { this.prefs.set("volume", this.v.volume); this.prefs.set("muted", this.v.muted); }

  setSpeed(r) { this.v.playbackRate = r; this.flash("speed", r + "×"); }
  speedStep(dir) {
    const cur = this.v.playbackRate;
    let i = SPEEDS.findIndex((s) => Math.abs(s - cur) < 0.01);
    if (i < 0) i = SPEEDS.indexOf(1);
    this.setSpeed(SPEEDS[clamp(i + dir, 0, SPEEDS.length - 1)]);
  }

  setQuality(i) {
    if (i === this.qi) return;
    const t = this.time, playing = !this.v.paused;
    this.hideOverlayIf("error");
    this.setSource(i, t, playing || true);
    this.flash("hd", this.media.qualities[i].label);
  }

  /* -------------------------------------------------------- subtitles */

  async autoSubs() {
    const want = this.prefs.get("subLang");
    const subs = this.media.subs || [];
    if (!want || !subs.length) return;
    const i = subs.findIndex((s) => s.lang === want && !s.auto);
    const j = i >= 0 ? i : subs.findIndex((s) => s.lang === want);
    if (j >= 0) this.selectSub(j, true);
  }

  async selectSub(i, quiet = false) {
    const subs = this.media.subs || [];
    if (i < 0 || !subs[i]) {
      this.subIndex = -1; this.cues = []; this.renderCues([]); this.syncNativeTrack();
      if (!quiet) { this.prefs.set("subLang", ""); this.flash("subtitles", "Subtitles off"); }
      this.updateButtons();
      return;
    }
    const s = subs[i];
    this.subIndex = i;
    this.updateButtons();
    try {
      if (!s.cues) {
        if (!quiet) this.flash("subtitles", "Loading subtitles…");
        const text = await s.load();
        s.cues = parseSubtitles(text, s.name || "");
        if (!s.cues.length) throw new Error("The subtitle file has no cues.");
      }
      if (this.subIndex !== i) return;
      this.cues = s.cues;
      this.syncNativeTrack();
      this.updateCues();
      if (!quiet) { this.prefs.set("subLang", s.lang || ""); this.flash("subtitles", s.label); }
    } catch (e) {
      if (this.subIndex === i) { this.subIndex = -1; this.cues = []; this.updateButtons(); }
      this.flash("warning", s.failHint || ("Couldn't load subtitles: " + (e.message || e)), 5000);
    }
  }

  async loadSubFile() {
    const files = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa,text/vtt", multiple: false });
    if (!files.length) return;
    const f = files[0];
    try {
      const text = await f.text();
      const cues = parseSubtitles(text, f.name);
      if (!cues.length) throw new Error("No subtitles found in that file.");
      const entry = { label: f.name.replace(/\.(srt|vtt|ass|ssa)$/i, ""), lang: "", cues, name: f.name, load: async () => text, user: true };
      this.media.subs = [...(this.media.subs || []), entry];
      this.selectSub(this.media.subs.length - 1);
      this.o.onSubFile && this.o.onSubFile(f, text);
    } catch (e) {
      this.flash("warning", e.message || "That subtitle file couldn't be read.", 4000);
    }
  }

  setSubDelay(d) {
    this.subDelay = Math.round(d * 10) / 10;
    this.syncNativeTrack();
    this.updateCues();
    this.flash("subtitles", "Subtitle offset " + (this.subDelay > 0 ? "+" : "") + this.subDelay.toFixed(1) + "s");
    if (this.panelPage === "subs") this.openPanel("subs");
  }

  // Frame-accurate subtitle timing while playing (timeupdate alone is ~4 Hz).
  cueLoop() {
    cancelAnimationFrame(this._raf);
    const loop = () => {
      if (this.destroyed || this.v.paused) return;
      if (this.cues.length) this.updateCues();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  updateCues() {
    if (!this.cues.length) { this.renderCues([]); return; }
    const t = this.time - this.subDelay;
    const active = [];
    for (const c of this.cues) { if (c.start > t) break; if (t < c.end) active.push(c); }
    this.renderCues(active);
  }
  renderCues(active) {
    const key = active.map((c) => c.text).join("\u0001");
    if (key === this._cueKey) return;
    this._cueKey = key;
    this.subsEl.replaceChildren(...active.map((c) => {
      const box = h("div.vp-cue");
      for (const seg of cueSegments(c.text)) {
        seg.text.split("\n").forEach((part, k) => {
          if (k) box.append(h("br"));
          if (!part) return;
          let node = document.createTextNode(part);
          if (seg.u) node = h("u", node);
          if (seg.b) node = h("b", node);
          if (seg.i) node = h("i", node);
          box.append(node);
        });
      }
      return h("div.vp-cue-line", box);
    }));
  }
  // A native text track mirrors the cues so subtitles also show in picture-in-picture.
  syncNativeTrack() {
    const pip = document.pictureInPictureElement === this.v;
    try {
      if (!this.track) { this.track = this.v.addTextTrack("subtitles", "Subtitles", "und"); this.track.mode = "hidden"; }
      const tr = this.track;
      if (tr.cues) for (const c of Array.from(tr.cues)) tr.removeCue(c);
      if (pip && this.cues.length && typeof VTTCue !== "undefined") {
        const base = this.offset;
        for (const c of this.cues) {
          const s = c.start + this.subDelay - base, e = c.end + this.subDelay - base;
          if (e > 0) tr.addCue(new VTTCue(Math.max(0, s), e, c.text));
        }
        tr.mode = "showing";
      } else tr.mode = "hidden";
    } catch {}
    this.subsEl.hidden = pip;
  }
  applySubStyle() {
    const size = this.prefs.get("subSize"), bg = this.prefs.get("subBg"), color = this.prefs.get("subColor");
    this.el.dataset.subSize = size; this.el.dataset.subBg = bg; this.el.dataset.subColor = color;
  }

  /* ------------------------------------------------------ panel menus */

  // fromButton: opened by the toolbar button, so a second press closes it.
  openPanel(page, fromButton = false) {
    if (!this.media) return;
    if (fromButton && !this.panel.hidden && this.panelPage === page) { this.closePanel(); return; }
    const refresh = !this.panel.hidden && this.panelPage === page;
    this.panelPage = page;
    const P = this.panel;
    const head = (title, back = "root") => h("div.vp-ph", btn("back", "Back", () => this.openPanel(back), "sm"), h("span", title));
    const row = (label, value, onclick, opts = {}) => h("button.vp-row" + (opts.on ? ".on" : ""), { type: "button", role: opts.radio ? "menuitemradio" : "menuitem", "aria-checked": opts.radio ? String(!!opts.on) : null, onclick },
      opts.radio ? h("span.vp-check", { html: opts.on ? vicon("check") : "" }) : (opts.icon ? vi(opts.icon) : null),
      h("span.grow", label), value != null ? h("span.vp-val", value) : null, opts.more ? vi("chevron") : null);
    let body = [];
    const m = this.media;
    const v = this.v;
    if (page === "root") {
      body = [
        row("Speed", v.playbackRate === 1 ? "Normal" : v.playbackRate + "×", () => this.openPanel("speed"), { icon: "speed", more: true }),
        m.qualities.length > 1 ? row("Quality", m.qualities[this.qi].label, () => this.openPanel("quality"), { icon: "hd", more: true }) : null,
        row("Subtitles", this.subIndex >= 0 ? m.subs[this.subIndex].label : "Off", () => this.openPanel("subs"), { icon: "subtitles", more: true }),
        row("Subtitle style", SUB_SIZES[this.prefs.get("subSize")], () => this.openPanel("substyle"), { icon: "tune", more: true }),
        row("Audio track", m.audio && m.audio.length > 1 ? (m.audio.find((a) => a.on) || m.audio[0]).label : (this.nativeAudio().length > 1 ? "Choose" : "Default"), () => this.openPanel("audio"), { icon: "audiotrack", more: true }),
        row("Loop", v.loop ? "On" : "Off", () => { v.loop = !v.loop; this.flash("repeat", v.loop ? "Loop on" : "Loop off"); this.openPanel("root"); }, { icon: "repeat" }),
        this.shotBtn.offsetParent === null ? row("Screenshot", null, () => { this.closePanel(); this.screenshot(); }, { icon: "camera" }) : null,
      ];
    } else if (page === "speed") {
      body = [head("Playback speed"), ...SPEEDS.map((s) => row(s === 1 ? "Normal" : s + "×", null, () => { this.setSpeed(s); this.openPanel("speed"); }, { radio: true, on: Math.abs(v.playbackRate - s) < 0.01 }))];
    } else if (page === "quality") {
      body = [head("Quality"), ...m.qualities.map((q, i) => row(q.label, q.size ? fmt.bytes(q.size) : null, () => { this.closePanel(); this.setQuality(i); }, { radio: true, on: i === this.qi }))];
    } else if (page === "subs") {
      const subs = m.subs || [];
      body = [
        head("Subtitles"),
        row("Off", null, () => { this.selectSub(-1); this.openPanel("subs"); }, { radio: true, on: this.subIndex < 0 }),
        ...subs.map((s, i) => row(s.label, null, () => { this.selectSub(i); this.openPanel("subs"); }, { radio: true, on: i === this.subIndex })),
        row("Load subtitle file…", null, () => { this.closePanel(); this.loadSubFile(); }, { icon: "upload" }),
        h("div.vp-offset", h("span.grow", "Offset"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay - 0.5), "aria-label": "Subtitles earlier" }, "−0.5s"),
          h("span.vp-val", (this.subDelay > 0 ? "+" : "") + this.subDelay.toFixed(1) + "s"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay + 0.5), "aria-label": "Subtitles later" }, "+0.5s"),
          this.subDelay ? h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(0) }, "Reset") : null),
        row("Subtitle style", null, () => this.openPanel("substyle"), { icon: "tune", more: true }),
        ...(m.subNote ? [h("p.vp-note", m.subNote)] : []),
      ];
    } else if (page === "substyle") {
      const pick = (key, map, title) => [h("div.vp-sec", title), ...Object.entries(map).map(([k, l]) => row(l, null, () => { this.prefs.set(key, k); this.applySubStyle(); this.openPanel("substyle"); }, { radio: true, on: this.prefs.get(key) === k }))];
      body = [head("Subtitle style"), ...pick("subSize", SUB_SIZES, "Size"), ...pick("subBg", SUB_BGS, "Background"), ...pick("subColor", SUB_COLORS, "Colour")];
    } else if (page === "audio") {
      const native = this.nativeAudio();
      if (m.audio && m.audio.length > 1) {
        body = [head("Audio track"), ...m.audio.map((a) => row(a.label, null, () => { this.closePanel(); a.select(); }, { radio: true, on: !!a.on }))];
      } else if (native.length > 1) {
        body = [head("Audio track"), ...native.map((t, i) => row(t.label || t.language || "Track " + (i + 1), null, () => { native.forEach((x, j) => { x.enabled = j === i; }); this.openPanel("audio"); }, { radio: true, on: t.enabled }))];
      } else {
        body = [head("Audio track"), h("p.vp-note", m.audioNote || "This video has a single audio track, or your browser doesn't let web pages switch audio tracks (only Safari does). Videos from your Jellyfin server can switch tracks through the server.")];
      }
    }
    P.replaceChildren(...body.filter(Boolean));
    P.hidden = false;
    this.el.classList.add("panel-open");
    if (!refresh) { const f = P.querySelector(".vp-row.on, .vp-row, button"); f && f.focus({ preventScroll: true }); }
  }
  closePanel() { if (this.panel.hidden) return; this._panelClosedAt = Date.now(); this.panel.hidden = true; this.panelPage = ""; this.el.classList.remove("panel-open"); this.poke(); }
  nativeAudio() { const a = this.v.audioTracks; return a ? Array.from(a) : []; }

  /* --------------------------------------------------- display state */

  updateButtons() {
    const v = this.v;
    const playing = !v.paused && !v.ended;
    this.playBtn.innerHTML = vicon(v.ended ? "repeat" : playing ? "pause" : "play");
    this.playBtn.title = playing ? "Pause (k)" : "Play (k)";
    this.playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    this.muteBtn.innerHTML = vicon(v.muted || v.volume === 0 ? "volumeOff" : "volume");
    this.muteBtn.setAttribute("aria-label", v.muted ? "Unmute" : "Mute");
    this.ccBtn.classList.toggle("on", this.subIndex >= 0);
    this.ccBtn.setAttribute("aria-pressed", String(this.subIndex >= 0));
    this.theaterBtn.classList.toggle("on", !!this.prefs.get("theater"));
    this.el.classList.toggle("paused", !playing);
  }
  updateTime(t = this.time) {
    const d = this.duration;
    this.timeEl.textContent = (this.showRemaining && d ? "-" + fmt.time(d - t) : fmt.time(t)) + " / " + (d ? fmt.time(d) : "--:--");
    const p = d ? clamp(t / d, 0, 1) * 100 : 0;
    this.played.style.width = p + "%";
    this.knob.style.left = p + "%";
    this.seek.setAttribute("aria-valuemax", String(Math.round(d)));
    this.seek.setAttribute("aria-valuenow", String(Math.round(t)));
    this.seek.setAttribute("aria-valuetext", fmt.time(t) + " of " + fmt.time(d));
    this.updateCues();
  }
  updateBuffered() {
    const v = this.v, d = this.duration;
    if (!d) return;
    const frag = [];
    for (let i = 0; i < v.buffered.length; i++) {
      const s = (v.buffered.start(i) + this.offset) / d, e = (v.buffered.end(i) + this.offset) / d;
      frag.push(h("i", { style: { left: s * 100 + "%", width: Math.max(0, e - s) * 100 + "%" } }));
    }
    this.buffered.replaceChildren(...frag);
  }
  tickProgress() {
    const now = Date.now();
    if (now - (this._lastTick || 0) < 5000) return;
    this._lastTick = now;
    this.o.onProgress && this.o.onProgress(this.time, this.duration, false);
    this.mediaSessionPosition();
  }

  showTip(f, e) {
    const d = this.duration;
    if (!d) return;
    const t = f * d;
    this.hoverTime.textContent = fmt.time(t);
    const r = this.seek.getBoundingClientRect();
    const w = this.tip.offsetWidth || 60;
    this.tip.style.left = clamp(f * r.width, w / 2, r.width - w / 2) + "px";
    this.tip.classList.add("on");
    if (this.preview) this.previewSeek(t);
  }
  setupPreview() {
    if (this.preview) { this.preview.removeAttribute("src"); this.preview.load(); this.preview = null; }
    this.tip.classList.toggle("has-prev", !!(this.media && this.media.local));
    if (!this.media || !this.media.local) return;
    const pv = this.preview = h("video", { muted: true, preload: "auto", playsInline: true });
    pv.src = this.media.qualities[0].url;
    const ctx = this.hoverCanvas.getContext("2d");
    pv.addEventListener("seeked", () => {
      try {
        const c = this.hoverCanvas, ar = pv.videoWidth / pv.videoHeight || 16 / 9;
        c.height = Math.round(c.width / ar);
        ctx.drawImage(pv, 0, 0, c.width, c.height);
      } catch {}
      if (this._pendingPrev != null) { const t = this._pendingPrev; this._pendingPrev = null; pv.currentTime = t; } else this._prevBusy = false;
    });
    this.previewSeek = (t) => {
      if (this._prevBusy) { this._pendingPrev = t; return; }
      this._prevBusy = true;
      try { pv.currentTime = t; } catch { this._prevBusy = false; }
    };
  }

  flash(iconName, text = "", ms = 900) {
    clearTimeout(this._osdT);
    this.osd.replaceChildren(h("div.vp-osd-box", iconName ? vi(iconName) : null, text ? h("span", text) : null));
    this.osd.classList.add("on");
    this._osdT = setTimeout(() => this.osd.classList.remove("on"), ms);
  }
  ripple(side) {
    const el = side === "left" ? this.rippleL : this.rippleR;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    el.firstChild.textContent = side === "left" ? "−10s" : "+10s";
  }

  poke() {
    this.el.classList.remove("idle", "hide-ui");
    clearTimeout(this._idleT);
    this._idleT = setTimeout(() => {
      if (!this.v.paused && this.panel.hidden && !this.overControls && this.overlay.hidden) this.el.classList.add("idle");
    }, 2600);
  }
  showControls() { this.el.classList.remove("idle", "hide-ui"); this.poke(); }

  /* ------------------------------------------------------- overlays */

  showOverlay(kind, ...content) {
    this.overlay.dataset.kind = kind;
    this.overlay.replaceChildren(h("div.vp-card", ...content));
    this.overlay.hidden = false;
    this.el.classList.add("has-overlay");
    this.showControls();
    const b = this.overlay.querySelector(".btn.primary") || this.overlay.querySelector("button");
    b && b.focus({ preventScroll: true });
  }
  hideOverlay() { clearInterval(this._countT); this.overlay.hidden = true; this.el.classList.remove("has-overlay"); delete this.overlay.dataset.kind; this.overlay.replaceChildren(); }
  hideOverlayIf(kind) { if (this.overlay.dataset.kind === kind) this.hideOverlay(); }

  askResume(at) {
    this.showOverlay("resume",
      h("h3", "Continue watching?"),
      h("p.muted", "You stopped at " + fmt.time(at) + (this.duration ? " of " + fmt.time(this.duration) : "") + "."),
      h("div.row.wrap.center",
        h("button.btn.primary", { type: "button", onclick: () => { this.hideOverlay(); this.seekTo(at); this.play(); } }, vi("play"), "Resume from " + fmt.time(at)),
        h("button.btn.ghost", { type: "button", onclick: () => { this.hideOverlay(); this.seekTo(0); this.play(); } }, vi("replay10"), "Start over")));
  }

  // next: { title, poster } ; autoplay: countdown seconds or 0
  showUpNext(next, autoplay, onPlay, onReplay) {
    let n = autoplay;
    const count = h("span", String(n));
    const content = [
      h("div.vp-upnext-label", autoplay ? h("span", "Up next in ", count, "s") : "Up next"),
      h("div.vp-upnext", next.poster ? h("img", { src: next.poster, alt: "", referrerpolicy: "no-referrer" }) : null, h("strong", next.title)),
      h("div.row.wrap.center",
        h("button.btn.primary", { type: "button", onclick: () => { this.hideOverlay(); onPlay(); } }, vi("play"), "Play now"),
        autoplay ? h("button.btn.ghost", { type: "button", onclick: () => { clearInterval(this._countT); this.showUpNext(next, 0, onPlay, onReplay); } }, "Cancel")
          : h("button.btn.ghost", { type: "button", onclick: () => { this.hideOverlay(); onReplay(); } }, vi("repeat"), "Replay")),
    ];
    this.showOverlay("ended", ...content);
    clearInterval(this._countT);
    if (autoplay) {
      this._countT = setInterval(() => {
        n--; count.textContent = String(n);
        if (n <= 0) { clearInterval(this._countT); this.hideOverlay(); onPlay(); }
      }, 1000);
    }
  }
  showEnded(onReplay) {
    this.showOverlay("ended", h("h3", "Finished"), h("div.row.wrap.center",
      h("button.btn.primary", { type: "button", onclick: () => { this.hideOverlay(); onReplay(); } }, vi("repeat"), "Watch again"),
      h("button.btn.ghost", { type: "button", onclick: () => this.o.onClose && this.o.onClose() }, "Close")));
  }

  onError() {
    const v = this.v;
    if (!this.media || !v.error || !v.getAttribute("src")) return;
    const code = v.error.code;
    const at = this._pendingAt || this.time; // keep the position across a failed load
    if (this.media.onError) {
      const alt = this.media.onError(this.qi, code, this.tried);
      if (alt != null && alt >= 0 && !this.tried.has(alt)) { this.flash("hd", "Trying " + this.media.qualities[alt].label + "…", 2500); this.setSource(alt, at, true); return; }
    }
    const untried = this.media.qualities.map((q, i) => ({ q, i })).filter((x) => !this.tried.has(x.i));
    let msg;
    if (code === 4) msg = "Your browser can't play this video's format (codec or container not supported).";
    else if (code === 3) msg = "The video couldn't be decoded. The file may be damaged or use an unsupported codec.";
    else if (code === 2) msg = navigator.onLine === false ? "You're offline." : "A network error stopped the video. Check your connection.";
    else msg = "The video couldn't be played.";
    if (this.media.errorHint) msg += " " + this.media.errorHint;
    this.el.classList.remove("buffering");
    this.showOverlay("error", vi("warning"), h("h3", "Can't play this"), h("p", msg),
      untried.length ? h("p.muted.small", "Try another version:") : null,
      h("div.row.wrap.center",
        ...untried.slice(0, 4).map((x, k) => h("button.btn" + (k === 0 ? ".primary" : ".ghost"), { type: "button", onclick: () => { this.hideOverlay(); this.setSource(x.i, at, true); } }, x.q.label)),
        h("button.btn.ghost", { type: "button", onclick: () => { this.hideOverlay(); this.tried.delete(this.qi); this.setSource(this.qi, at, true); } }, vi("refresh"), "Retry")));
  }

  /* ------------------------------------------------ fullscreen & co */

  isFullscreen() { return (document.fullscreenElement || document.webkitFullscreenElement) === this.el; }
  async toggleFullscreen() {
    const el = this.el, v = this.v;
    try {
      if (this.isFullscreen()) {
        await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
      } else if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: "hide" });
        this.lockLandscape();
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      } else if (v.webkitEnterFullscreen) {
        v.webkitEnterFullscreen(); // iPhone: native player (custom subtitles not shown there)
      }
    } catch (e) { this.flash("warning", "Fullscreen isn't available here.", 2000); }
  }
  async lockLandscape() {
    if (!IS_TOUCH || !screen.orientation || !screen.orientation.lock) return;
    const v = this.v;
    if (v.videoWidth && v.videoHeight && v.videoHeight > v.videoWidth) return;
    try { await screen.orientation.lock("landscape"); } catch {}
  }
  async togglePiP() {
    const v = this.v;
    try {
      if (document.pictureInPictureElement === v) await document.exitPictureInPicture();
      else if (v.requestPictureInPicture) await v.requestPictureInPicture();
      else if (v.webkitSetPresentationMode) v.webkitSetPresentationMode(v.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
      else this.flash("warning", "Picture-in-picture isn't supported by this browser.", 2500);
    } catch (e) { this.flash("warning", "Picture-in-picture isn't available for this video.", 2500); }
  }
  toggleTheater() {
    const on = !this.prefs.get("theater");
    this.prefs.set("theater", on);
    this.o.onTheater && this.o.onTheater(on);
    this.updateButtons();
  }
  async screenshot() {
    const v = this.v;
    if (!v.videoWidth) { this.flash("warning", "Nothing to capture yet.", 1500); return; }
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      const blob = await new Promise((res, rej) => { try { c.toBlob((b) => b ? res(b) : rej(new Error("empty")), "image/png"); } catch (e) { rej(e); } });
      const name = (this.media.title || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) + " " + fmt.time(this.time).replace(/:/g, "-") + ".png";
      downloadBlob(blob, name);
      this.flash("camera", "Screenshot saved");
    } catch (e) {
      this.flash("warning", "This video's host doesn't allow screenshots from web pages (no CORS). Screenshots work for your own videos.", 4500);
    }
  }

  /* ---------------------------------------------------- media session */

  mediaSession() {
    if (!("mediaSession" in navigator) || !this.media) return;
    const m = this.media;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: m.title || "", artist: m.subtitle || m.credit || "", album: m.sourceLabel || "FreeVideo",
        artwork: m.poster ? [{ src: m.poster, sizes: "512x512" }] : [],
      });
    } catch {}
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
    set("play", () => this.play());
    set("pause", () => this.pause());
    set("stop", () => this.pause());
    set("seekbackward", (d) => this.skip(-(d.seekOffset || 10)));
    set("seekforward", (d) => this.skip(d.seekOffset || 10));
    set("seekto", (d) => { if (d.seekTime != null) this.seekTo(d.seekTime); });
    set("previoustrack", m.hasPrev ? () => this.o.onPrev && this.o.onPrev() : null);
    set("nexttrack", m.hasNext ? () => this.o.onNext && this.o.onNext() : null);
  }
  mediaSessionPosition() {
    if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    const d = this.duration;
    if (!d || !isFinite(d)) return;
    try { navigator.mediaSession.setPositionState({ duration: d, playbackRate: this.v.playbackRate || 1, position: clamp(this.time, 0, d) }); } catch {}
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.media && this.v.getAttribute("src")) this.o.onProgress && this.o.onProgress(this.time, this.duration, true, true);
    clearInterval(this._countT); clearTimeout(this._idleT); clearTimeout(this._osdT); cancelAnimationFrame(this._raf);
    document.removeEventListener("fullscreenchange", this.onFs);
    document.removeEventListener("webkitfullscreenchange", this.onFs);
    if (this.isFullscreen()) { try { document.exitFullscreen(); } catch {} }
    if (document.pictureInPictureElement === this.v) { try { document.exitPictureInPicture(); } catch {} }
    this.v.pause();
    this.v.removeAttribute("src");
    try { this.v.load(); } catch {}
    if (this.preview) { this.preview.removeAttribute("src"); try { this.preview.load(); } catch {} }
    keepAwake.want = false; keepAwake(false);
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.metadata = null; } catch {}
      for (const a of ["play", "pause", "stop", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack"]) { try { navigator.mediaSession.setActionHandler(a, null); } catch {} }
    }
    this.el.remove();
  }
}

function rangeFillLocal(input) {
  const set = () => input.style.setProperty("--pct", ((+input.value - (+input.min || 0)) / ((+input.max || 1) - (+input.min || 0))) * 100 + "%");
  input.addEventListener("input", set);
  input.addEventListener("change", set);
  set();
}
