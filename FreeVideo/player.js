// The FreeVideo player: one custom player over <video> for every source.
// Everything it shows (menus, messages, subtitles) lives inside the player
// element so it keeps working in fullscreen.
//
// Features: speeds 0.25-4x, A-B loop, frame step, seek-bar thumbnails,
// chapters + your own markers, audio boost / night mode, picture adjustments
// (brightness, contrast, saturation, zoom, rotate, flip, fill), subtitle
// styling and offset, sleep timer, skip intro, casting, screenshots, touch
// gestures, TV remote / D-pad handling and a mini-player mode.
// Round 3: HLS / live streams (hls.js), audio-only mode, automatic
// picture-in-picture, picture presets, dual subtitles, speed-learning presets,
// a lock overlay (watch-time limits) and a draggable, resizable mini-player.
// Round 7: per-video speed memory, subtitle-line navigation, A-B loop repeats
// and pauses (shadowing), "ends at" clock, skip silence, mono audio, chapter
// files (load WebVTT / FFmetadata / lists, save WebVTT).
import { h, fmt, clamp, downloadBlob, pickFiles, keepAwake, device, haptic, shortcutsHelp } from "../core/core.js";
import { vicon, vi } from "./ui.js";
import { parseSubtitles, cueSegments, activeCues, readSubtitleFile } from "./subs.js";
import { cleanIf } from "../core/clean.js";
import { upNextHeld } from "./robust.js";
import {
  SPEEDS, stepSpeed, clampSpeed, abLoopTarget, abNext, introSkipTarget, sortChapters, chapterIndex, chapterJump,
  ADJ_DEFAULTS, isDefaultAdj, filterCSS, transformCSS, SLEEP_CHOICES, sleepLabel, SUB_SIZES, SUB_SCALE, SUB_COLORS, SUB_BGS, SUB_POS,
} from "./logic.js";
import { AudioFX, SeekPreview } from "./fx.js";
import { attachHls, isHlsURL, canNativeHls, hasMSE } from "./hlsplay.js";
import { EQ_PRESETS, presetOf } from "./extras.js";
import { heatCurve, heatBin, HEAT_BINS } from "./state.js";
import { CAPTION_PRESETS, SUB_FONTS, SUB_EDGES, captionPresetOf, nextCueChoices, tapSyncDelay } from "./a11y.js";
import { SPEED_PRESETS, transcriptLines } from "./learn.js";
import { shadowStep } from "./studytools.js";
import { pickDefaultSub, timeAnnouncement } from "./a11y.js";
import { cueNav, abAfterPass, abNudge, endsAt, nextTimeMode, silenceStep, silenceSaved, AB_COUNTS, AB_GAPS } from "./study.js";
import { parseChapterFile, chaptersToVtt } from "./chapfile.js";
import { stepSubSize, atSizeEnd, nextSubPos, nextSubBg, sizeLabel, audioChoices, isDescribedTrack } from "./quick.js";

// Live players. Subtitle-style prefs are watched once per prefs object (core
// stores can't unsubscribe), so destroyed players don't pile up as listeners.
const LIVE = new Set();
const HOOKED = new WeakSet();
const SUB_KEYS = ["subSize", "subBg", "subColor", "subPos", "subFont", "subEdge"];
function hookSubStyle(prefs) {
  if (HOOKED.has(prefs) || !prefs.on) return;
  HOOKED.add(prefs);
  for (const k of SUB_KEYS) prefs.on(k, () => { for (const p of LIVE) if (p.prefs === prefs && !p.destroyed) p.applySubStyle(); });
  // Sound settings changed in Settings / the palette while a video plays.
  prefs.on("mono", () => { for (const p of LIVE) if (p.prefs === prefs && !p.destroyed && p.media && p.canProcessAudio()) p.applyAudio(false); });
  prefs.on("skipSilence", () => { const v = !!prefs.get("skipSilence"); for (const p of LIVE) if (p.prefs === prefs && !p.destroyed && p.media && !!p.silence !== v) p.setSkipSilence(v, true); });
}
// Words for icon-only on-screen messages, for screen readers.
const SAY = { play: "Playing", pause: "Paused", replay10: "", forward10: "", volumeOff: "Muted", fullscreen: "", fullscreenExit: "" };

const IS_TOUCH = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
const FOCUSABLE = "button:not([disabled]):not([hidden]), input:not([disabled]), [tabindex='0']";

const btn = (name, label, onclick, cls = "") =>
  h("button.vp-btn" + (cls ? "." + cls.split(" ").join(".") : ""), { type: "button", title: label, "aria-label": label, onclick, html: vicon(name) });

export class Player {
  // opts: { prefs, marks, onEnded(), onProgress(time, dur, force, final), onClose(), onNext(), onPrev(),
  //         onTheater(on), onSubFile(file), onWatch(sec), onDownload(), onShare(t), onExpand() }
  constructor(opts) {
    this.o = opts;
    this.prefs = opts.prefs;
    this.media = null;
    this.qi = 0;
    this.offset = 0;           // for restart-style (transcoded) sources
    this.cues = [];
    this.subIndex = -1;
    this.subDelay = 0;
    this.shadow = null;        // { st } while shadowing (pause after each caption line)
    this.tried = new Set();
    this.destroyed = false;
    this.timeMode = this.prefs.get("timeMode") || "elapsed";
    this.baseRate = 1;         // the speed the viewer chose (skip-silence plays faster on top)
    this.abPasses = 0;
    this.silence = null;       // { st, timer, fastSec } while skipping silence
    this.ab = null;            // A-B loop { a, b }
    this.sleep = null;         // { at } | { endOfVideo: true }
    this.adj = { ...ADJ_DEFAULTS, ...(this.prefs.get("adj") || {}), zoom: 1, rotate: 0, flipH: false, flipV: false, fill: false };
    this.boost = 1;
    this.night = !!this.prefs.get("night");
    this.norm = !!this.prefs.get("loudNorm");
    this.mini = false;
    this.cues2 = [];
    this.subIndex2 = -1;
    this.audioOnly = false;
    this.locked = null;
    this.hlsCtl = null;
    this.heatBins = null;      // this session's replay bins (merged into the heatmap on flush)
    this.statsOn = false;
    this._userShift = 0;       // last time the viewer seeked on purpose (live channels re-sync otherwise)
    LIVE.add(this);
    this.build();
  }

  /* ------------------------------------------------------------- DOM */
  build() {
    this.subsEl = h("div.vp-subs", { "aria-live": "off" });
    // Lines positioned at the top ({\an8} in SRT, "line:0" in WebVTT): signs, speaker names.
    this.subsTopEl = h("div.vp-subs.vp-subs-top", { "aria-live": "off" });
    this.osd = h("div.vp-osd", { "aria-hidden": "true" });
    // One polite live region for screen readers: play state, seeks, menus' results, errors.
    this.sr = h("div.sr-only.vp-sr", { role: "status", "aria-live": "polite", "aria-atomic": "true" });
    this.spinner = h("div.vp-spin", h("div.spinner"));
    this.overlay = h("div.vp-overlay");
    this.overlay.hidden = true;
    this.rippleL = h("div.vp-ripple.left", h("span"));
    this.rippleR = h("div.vp-ripple.right", h("span"));
    this.titleEl = h("div.vp-title.ellipsis");
    this.subtitleEl = h("div.vp-subtitle.ellipsis");
    this.top = h("div.vp-top", btn("back", "Close player", () => this.o.onClose && this.o.onClose(), "vp-close"), h("div.grow", this.titleEl, this.subtitleEl),
      btn("help", "Keyboard shortcuts (?)", () => shortcutsHelp(), "vp-keys"));
    this.top.lastChild.innerHTML = vicon("keyboard");
    this.bigPlay = h("button.vp-bigplay", { type: "button", "aria-label": "Play", html: vicon("play"), onclick: () => this.play() });
    this.surface = h("div.vp-surface");
    this.skipBtn = h("button.vp-skip", { type: "button", onclick: () => this.skipIntro() }, "Skip intro", vi("next"));
    this.skipBtn.hidden = true;
    this.gestureEl = h("div.vp-gesture", h("span.vp-g-ic"), h("div.vp-g-bar", h("i")), h("span.vp-g-val"));

    // seek bar
    this.buffered = h("div.vp-buf");
    this.played = h("div.vp-played");
    this.abEl = h("div.vp-ab");
    this.ticks = h("div.vp-ticks");
    this.heatEl = h("div.vp-heat", { "aria-hidden": "true" });
    this.knob = h("div.vp-knob");
    this.hoverCanvas = h("canvas.vp-prev", { width: 160, height: 90 });
    this.hoverTime = h("span");
    this.hoverChap = h("span.vp-tip-chap");
    this.tip = h("div.vp-tip", this.hoverCanvas, this.hoverChap, this.hoverTime);
    this.seek = h("div.vp-seek", { tabindex: "0", role: "slider", "aria-label": "Seek", "aria-valuemin": "0", "aria-valuemax": "0", "aria-valuenow": "0" },
      this.heatEl, h("div.vp-track", this.buffered, this.abEl, this.played), this.ticks, this.knob, this.tip);

    this.playBtn = btn("play", "Play (k)", () => this.toggle(), "vp-play");
    this.prevBtn = btn("prev", "Previous", () => this.o.onPrev && this.o.onPrev());
    this.nextBtn = btn("next", "Next (n)", () => this.o.onNext && this.o.onNext());
    this.muteBtn = btn("volume", "Mute (m)", () => this.toggleMute());
    this.vol = h("input.range.vp-vol", { type: "range", min: "0", max: "1", step: "0.05", "aria-label": "Volume" });
    this.timeEl = h("button.vp-time", { type: "button", title: "Elapsed, remaining or the time it ends", "aria-label": "Time (press to switch between elapsed, remaining and the time it ends)", onclick: () => { this.timeMode = nextTimeMode(this.timeMode); this.prefs.set("timeMode", this.timeMode); this.updateTime(); this.say(this.timeEl.textContent); } }, "0:00 / 0:00");
    this.chapEl = h("button.vp-chap.ellipsis", { type: "button", title: "Chapters", onclick: () => this.openPanel("chapters", true) });
    this.chapEl.hidden = true;
    this.liveBtn = h("button.vp-live", { type: "button", title: "Jump to live", onclick: () => this.goLive() }, h("i"), "LIVE");
    this.liveBtn.hidden = true;
    this.ccBtn = btn("subtitles", "Subtitles (c)", () => this.openPanel("subs", true));
    this.setBtn = btn("settings", "Settings (q)", () => this.openPanel("root", true));
    this.castBtn = btn("cast", "Cast to a TV", () => this.cast(), "vp-hide-sm");
    this.pipBtn = btn("pip", "Picture-in-picture (p)", () => this.togglePiP());
    this.theaterBtn = btn("theater", "Theater mode (t)", () => this.toggleTheater(), "vp-desk");
    this.fsBtn = btn("fullscreen", "Fullscreen (f)", () => this.toggleFullscreen());

    this.panel = h("div.vp-panel", { role: "menu" });
    this.panel.hidden = true;

    this.controls = h("div.vp-controls",
      this.seek,
      h("div.vp-bar",
        this.prevBtn, this.playBtn, this.nextBtn,
        btn("replay10", "Back 10 seconds (j)", () => this.skip(-10), "vp-hide-xs"),
        btn("forward10", "Forward 10 seconds (l)", () => this.skip(10), "vp-hide-xs"),
        h("div.vp-volwrap", this.muteBtn, this.vol),
        this.timeEl, this.liveBtn, this.chapEl,
        h("div.grow"),
        this.ccBtn, this.setBtn, this.castBtn, this.pipBtn, this.theaterBtn, this.fsBtn));

    // Mini-player chrome (shown only in mini mode).
    this.miniBar = h("div.vp-minibar",
      btn("fullscreen", "Back to the video", () => this.o.onExpand && this.o.onExpand(), "sm"),
      h("div.grow"),
      btn("close", "Close mini-player", () => this.o.onMiniClose && this.o.onMiniClose(), "sm"));
    this.miniPlay = btn("play", "Play / pause", () => this.toggle(), "vp-miniplay");
    this.miniResize = h("div.vp-miniresize", { title: "Drag to resize", "aria-hidden": "true" });
    this.audioArt = h("div.vp-audioart", { "aria-hidden": "true" }, h("div.vp-aa-img"), h("div.vp-aa-text", h("strong"), h("span", "Audio only — the screen can turn off")));

    this.statsEl = h("div.vp-stats", { role: "status", "aria-label": "Playback statistics" });
    this.statsEl.hidden = true;
    this.el = h("div.vp", { tabindex: "-1", role: "region", "aria-label": "Video player" },
      this.surface, this.subsEl, this.subsTopEl, this.statsEl, this.spinner, this.rippleL, this.rippleR, this.bigPlay, this.osd, this.gestureEl, this.skipBtn,
      this.audioArt, this.top, this.controls, this.overlay, this.panel, this.miniBar, this.miniPlay, this.miniResize, this.sr);
    this.makeVideo();
    this.applySubStyle();
    // Subtitle style can also be changed from the Settings dialog while playing.
    hookSubStyle(this.prefs);
    this.bindUI();
    this.updateButtons();
    const hasCast = ("remote" in HTMLMediaElement.prototype) || typeof window.PresentationRequest === "function" || "webkitShowPlaybackTargetPicker" in HTMLMediaElement.prototype;
    this.castBtn.hidden = !hasCast;
    this.bindMiniDrag();
    // Automatic picture-in-picture when you switch to another tab or app.
    this.onVis = () => {
      if (this.destroyed || !this.media) return;
      const pip = document.pictureInPictureElement === this.v;
      if (document.visibilityState === "hidden") {
        if (this.prefs.get("autoPiP") && !this.v.paused && !pip && !this.audioOnly && !this.mini && this.v.requestPictureInPicture && this.v.videoWidth && this.v.readyState >= 1 && !this.v.disablePictureInPicture) {
          this.v.requestPictureInPicture().then(() => { this._autoPip = true; }).catch(() => {});
        }
      } else if (this._autoPip && pip) { this._autoPip = false; document.exitPictureInPicture().catch(() => {}); }
    };
    document.addEventListener("visibilitychange", this.onVis);
  }

  // The <video> element can be replaced (e.g. to drop a WebAudio graph when a
  // host turns out not to allow CORS), so its events are bound here.
  makeVideo() {
    const old = this.v;
    const v = this.v = h("video.vp-video", { playsInline: true, preload: "metadata", "webkit-playsinline": "", disablePictureInPicture: false });
    v.setAttribute("playsinline", "");
    v.volume = clamp(+this.prefs.get("volume") || 1, 0, 1);
    v.muted = !!this.prefs.get("muted");
    if (old) { old.pause(); old.removeAttribute("src"); try { old.load(); } catch {} old.replaceWith(v); }
    else this.el.prepend(v);
    this.fx = AudioFX.supported() ? new AudioFX(v) : null;
    this.track = null;
    this.bindVideo(v);
    this.applyAdj();
  }

  bindVideo(v) {
    // Events queued after destroy() (pause, emptied, error...) must not touch saved progress.
    const on = (ev, f) => v.addEventListener(ev, (e) => { if (!this.destroyed && v === this.v) f(e); });
    on("play", () => { if (this.locked) { v.pause(); return; } this.updateButtons(); this.poke(); if (!this.audioOnly) keepAwake(true, "video"); this.cueLoop(); this._wall = performance.now(); if (this.fx) this.fx.resume(); });
    on("pause", () => { this.updateButtons(); this.showControls(); keepAwake(false, "video"); this.flushWatch(); this.o.onProgress && this.o.onProgress(this.time, this.duration, true); });
    on("waiting", () => { this.el.classList.add("buffering"); this.say("Buffering…", 1500); });
    on("playing", () => { this.el.classList.remove("buffering"); this.hideOverlayIf("error"); if (this._said === "Buffering…") { clearTimeout(this._sayT); this.sr.textContent = ""; this._said = ""; } });
    on("canplay", () => this.el.classList.remove("buffering"));
    on("seeking", () => this.el.classList.add("buffering"));
    on("seeked", () => this.el.classList.remove("buffering"));
    on("timeupdate", () => { this.updateTime(); this.tickProgress(); this.tickExtras(); });
    on("progress", () => this.updateBuffered());
    on("durationchange", () => { this.updateLive(); this.updateTime(); this.updateBuffered(); this.drawTicks(); if (this.preview) this.preview.setDuration(this.duration); });
    on("loadedmetadata", () => { this.updateLive(); this.updateTime(); this.mediaSessionPosition(); this.el.classList.toggle("portrait", v.videoHeight > v.videoWidth); this.drawTicks(); this.measureFps(); this.measureDuration(); });
    on("volumechange", () => { this.updateButtons(); this.vol.value = v.muted ? 0 : v.volume; this.vol.setAttribute("aria-valuetext", v.muted ? "Muted" : Math.round(v.volume * 100) + "%"); this.setVolFill(); });
    // Speed set from elsewhere (watch-together sync, the browser's own menu) becomes the chosen speed,
    // except while skip-silence is fast-forwarding a quiet part.
    on("ratechange", () => { if (!(this.silence && this.silence.st.fast)) this.baseRate = v.playbackRate; this.mediaSessionPosition(); });
    on("ended", () => {
      this.updateButtons(); this.showControls(); this.flushWatch();
      if (this.sleep && this.sleep.endOfVideo) { this.sleep = null; this.flash("sleep", "Sleep timer: stopped"); return; }
      this.o.onEnded && this.o.onEnded();
    });
    on("error", () => this.onError());
    on("enterpictureinpicture", () => { this.syncNativeTrack(); this.say("Picture-in-picture"); });
    on("leavepictureinpicture", () => this.syncNativeTrack());
    // Phones whose browser only allows the video's own fullscreen player shows our subtitles through a text track.
    on("webkitbeginfullscreen", () => this.syncNativeTrack());
    on("webkitendfullscreen", () => { this.syncNativeTrack(); this.onFs && this.onFs(); });
    if (v.remote) {
      try {
        v.remote.onconnect = () => this.flash("cast", "Casting", 2000);
        v.remote.ondisconnect = () => this.flash("cast", "Stopped casting", 2000);
      } catch {}
    }
  }

  bindUI() {
    const vol = this.vol;
    vol.value = String(this.v.muted ? 0 : this.v.volume);
    vol.addEventListener("input", () => { const v = this.v; v.muted = +vol.value === 0; v.volume = +vol.value || v.volume; this.savedVol(); });
    rangeFillLocal(vol);
    this.setVolFill = () => vol.style.setProperty("--pct", (+vol.value * 100) + "%");

    // seek bar
    const posFrom = (e) => { const r = this.seek.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    let dragging = false;
    this.seek.addEventListener("pointerdown", (e) => {
      if (!isFinite(this.duration) || !this.duration) return;
      dragging = true; this.seek.setPointerCapture(e.pointerId); this.el.classList.add("scrubbing");
      this.scrubTo(posFrom(e) * this.duration, false);
      this.showTip(posFrom(e));
    });
    this.seek.addEventListener("pointermove", (e) => {
      const f = posFrom(e);
      this.showTip(f);
      if (dragging) this.scrubTo(f * this.duration, false);
    });
    const end = (e) => {
      if (!dragging) return;
      dragging = false; this.el.classList.remove("scrubbing");
      this.scrubTo(posFrom(e) * this.duration, true);
      if (e.pointerType !== "mouse") this.tip.classList.remove("on");
    };
    this.seek.addEventListener("pointerup", end);
    this.seek.addEventListener("pointercancel", end);
    this.seek.addEventListener("pointerleave", () => { if (!dragging) this.tip.classList.remove("on"); });
    this.seek.addEventListener("keydown", (e) => {
      if (e.key === "Home") { e.preventDefault(); this._userShift = performance.now(); this.seekTo(0); this.sayTime(); }
      if (e.key === "End") { e.preventDefault(); this._userShift = performance.now(); this.seekTo(this.duration - 1); this.sayTime(); }
    });
    this.seek.addEventListener("blur", () => this.tip.classList.remove("on"));
    // Focusing the seek bar reads its current value once (it then stays quiet while playing).
    this.seek.addEventListener("focus", () => { this._ariaAt = performance.now(); this.updateTime(); });

    // surface: mouse click = play/pause, double click = fullscreen; touch = tap/double-tap
    let lastTap = 0, tapTimer = null, lastSide = "";
    this.surface.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse" || this.mini) return;
      if (this._gesture) { this._gesture = false; return; }
      const r = this.el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const side = x < 0.35 ? "left" : x > 0.65 ? "right" : "center";
      const now = Date.now();
      if (now - lastTap < 300 && side === lastSide) {
        clearTimeout(tapTimer); tapTimer = null;
        if (side === "left") { this.skip(-10); this.ripple("left"); haptic("tap"); }
        else if (side === "right") { this.skip(10); this.ripple("right"); haptic("tap"); }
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
      if (this.mini) { this.o.onExpand && this.o.onExpand(); return; }
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (IS_TOUCH && !e.pointerType) return;
      if (Date.now() - (this._panelClosedAt || 0) < 400) return; // this click only dismissed a menu
      this.toggle();
    });
    this.surface.addEventListener("dblclick", () => { if (!IS_TOUCH && !this.mini) this.toggleFullscreen(); });
    this.bindGestures();

    // Mouse clicks shouldn't leave focus on a toolbar button (Space would press it again).
    this.controls.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b && e.detail > 0 && !device.tenFoot) { b.blur(); this.el.focus({ preventScroll: true }); }
    });
    // Enter / gamepad A on the player itself toggles playback.
    this.el.addEventListener("click", (e) => { if (e.target === this.el) this.toggle(); });
    this.el.addEventListener("keydown", (e) => this.onKey(e));
    this.panel.addEventListener("keydown", (e) => this.onPanelKey(e));

    // autohide
    this.el.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") this.poke(); });
    this.el.addEventListener("focusin", () => this.poke());
    this.controls.addEventListener("pointerenter", () => { this.overControls = true; });
    this.controls.addEventListener("pointerleave", () => { this.overControls = false; });
    this.el.addEventListener("pointerdown", (e) => { if (!this.panel.contains(e.target) && !this.setBtn.contains(e.target) && !this.ccBtn.contains(e.target) && !this.chapEl.contains(e.target)) this.closePanel(); });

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

  // Phone gestures in fullscreen: swipe up/down on the right half = volume,
  // left half = brightness; pinch out = fill the screen, pinch in = fit.
  bindGestures() {
    const pts = new Map();
    let g = null;
    this.surface.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch" || !this.prefs.get("gestures")) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const r = this.el.getBoundingClientRect();
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        g = { kind: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), done: false };
      } else if (pts.size === 1) {
        g = { kind: "maybe", x0: e.clientX, y0: e.clientY, h: r.height, right: e.clientX - r.left > r.width / 2,
          vol0: this.v.muted ? 0 : this.v.volume, br0: this.adj.brightness };
      }
    });
    this.surface.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId) || !g) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.kind === "pinch" && pts.size === 2) {
        const [a, b] = [...pts.values()];
        const ratio = Math.hypot(a.x - b.x, a.y - b.y) / (g.d0 || 1);
        if (!g.done && ratio > 1.18) { g.done = true; this.setAdj({ fill: true }); this.flash("fullscreen", "Fill screen"); haptic("select"); }
        if (!g.done && ratio < 0.85) { g.done = true; this.setAdj({ fill: false, zoom: 1 }); this.flash("fullscreenExit", "Fit to screen"); haptic("select"); }
        this._gesture = true;
        return;
      }
      if (!this.isFullscreen() && !this.el.classList.contains("fs")) return; // inline: let the page scroll
      const dy = e.clientY - g.y0, dx = e.clientX - g.x0;
      if (g.kind === "maybe" && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.5) { g.kind = g.right ? "vol" : "bright"; haptic("tap"); }
      if (g.kind === "vol" || g.kind === "bright") {
        this._gesture = true;
        const delta = -dy / (g.h * 0.75);
        if (g.kind === "vol") { const v = clamp(g.vol0 + delta, 0, 1); this.v.volume = v; this.v.muted = v === 0; this.savedVol(); this.showGesture("volume", v, Math.round(v * 100) + "%"); }
        else { const b = clamp(g.br0 + delta * 1.2, 0.3, 1.8); this.setAdj({ brightness: Math.round(b * 100) / 100 }, true); this.showGesture("sun", (b - 0.3) / 1.5, Math.round(b * 100) + "%"); }
      }
    });
    const up = (e) => {
      pts.delete(e.pointerId);
      if (!pts.size) { if (g && (g.kind === "vol" || g.kind === "bright")) { this.gestureEl.classList.remove("on"); if (g.kind === "bright") this.saveAdj(); } g = null; }
    };
    this.surface.addEventListener("pointercancel", up);
    this.surface.addEventListener("pointerup", up, true);
  }
  showGesture(iconName, frac, label) {
    const [ic, bar, val] = this.gestureEl.children;
    ic.innerHTML = vicon(iconName);
    bar.firstChild.style.width = clamp(frac, 0, 1) * 100 + "%";
    val.textContent = label;
    this.gestureEl.classList.add("on");
  }

  /* -------------------------------------------------------- keyboard */

  // Keys pressed while focus is inside the player (TV remotes, keyboards).
  onKey(e) {
    if (e.key === "Escape") {
      if (!this.panel.hidden) { e.preventDefault(); e.stopPropagation(); this.closePanel(); this.el.focus({ preventScroll: true }); return; }
      if (device.tenFoot && !this.isFullscreen()) { e.preventDefault(); this.o.onClose && this.o.onClose(); }
    }
    if (e.key === "Enter" && e.target === this.el) { e.preventDefault(); this.toggle(); }
    if (/^Arrow|^Enter$|^ $/.test(e.key)) this.poke();
  }
  onPanelKey(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      this.moveInside(this.panel, e.key === "ArrowDown" ? 1 : -1, true);
    } else if (e.key === "ArrowLeft" && !(e.target.type === "range")) {
      e.preventDefault(); e.stopPropagation();
      if (this.panelPage && this.panelPage !== "root") this.openPanel(this.panelBack || "root"); else this.closePanel();
    }
  }
  // Linear focus move among the focusable things of a container.
  moveInside(box, dir, wrap = false) {
    const list = [...box.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
    if (!list.length) return false;
    let i = list.indexOf(document.activeElement);
    i = i < 0 ? (dir > 0 ? 0 : list.length - 1) : i + dir;
    if (wrap) i = (i + list.length) % list.length;
    if (i < 0 || i >= list.length) return false;
    list[i].focus({ preventScroll: true });
    return true;
  }
  // Spatial move between the visible player controls (TV / D-pad).
  moveSpatial(dir) {
    const cur = document.activeElement;
    const list = [...this.controls.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null && x !== cur && !x.classList.contains("vp-vol"));
    const a = cur.getBoundingClientRect();
    const ca = { x: a.left + a.width / 2, y: a.top + a.height / 2 };
    let best = null, bestS = Infinity;
    for (const el of list) {
      const b = el.getBoundingClientRect(), cb = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      const dx = cb.x - ca.x, dy = cb.y - ca.y;
      const main = dir === "left" ? -dx : dir === "right" ? dx : dir === "up" ? -dy : dy;
      if (main <= 4) continue;
      const cross = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      const s = main + cross * 2;
      if (s < bestS) { bestS = s; best = el; }
    }
    if (best) best.focus({ preventScroll: true });
    return !!best;
  }
  // Arrow keys from a TV remote. Hidden controls: left/right seek, up/down
  // reveal the controls. Visible: the D-pad walks between controls.
  tvArrow(dir) {
    const a = document.activeElement;
    const inPanel = this.panel.contains(a);
    const inControls = this.controls.contains(a);
    const hidden = this.el.classList.contains("idle") || this.el.classList.contains("hide-ui");
    if (inPanel) { if (dir === "up" || dir === "down") this.moveInside(this.panel, dir === "down" ? 1 : -1, true); else if (dir === "left") this.openPanel(this.panelBack || "root"); return; }
    if (a === this.seek && (dir === "left" || dir === "right")) { this.skip(dir === "left" ? -10 : 10); return; }
    if (inControls && !hidden) {
      if (!this.moveSpatial(dir) && dir === "down") { this.el.focus({ preventScroll: true }); this.el.classList.add("hide-ui"); }
      this.poke();
      return;
    }
    if (dir === "left" || dir === "right") { this.skip(dir === "left" ? -10 : 10); return; }
    this.showControls();
    (dir === "up" ? this.playBtn : this.seek).focus({ preventScroll: true });
  }

  /* -------------------------------------------------------- loading */

  // media: { key, title, subtitle, poster, qualities:[{label,url,mime,kind,restartAt}], qualityIndex,
  //          subs:[{label,lang,load()}], duration, hasNext, hasPrev, local, cors, chapters, seriesKey,
  //          audio:[{label,select()}], audioNote, previewUrl, castable }
  load(media, { startAt = 0, autoplay = true, askResume = 0, liveTune = false } = {}) {
    if (this._speedSaveT && this.media) { clearTimeout(this._speedSaveT); this._speedSaveT = 0; if (this.o.onSpeed) this.o.onSpeed(this.media, this.baseRate, +this.prefs.get("speed") || 1); }
    this.media = media;
    this.tried = new Set();
    this._corsRetry = false;
    this.fps = 0;
    this._userShift = 0;
    // Live channels: seek to the schedule's position when the file is ready (not when the page opened).
    this._liveTune = !!(liveTune && media.liveEdge);
    this.qi = clamp(media.qualityIndex ?? 0, 0, Math.max(0, media.qualities.length - 1));
    this.titleEl.textContent = media.title || "";
    this.subtitleEl.textContent = media.subtitle || "";
    // A poster attribute would be fetched in CORS mode when crossOrigin is set
    // (and fail for hosts like NASA's image CDN), so it's a CSS background.
    this.v.removeAttribute("poster");
    this.v.style.background = media.poster ? `#000 url("${String(media.poster).replace(/["\\\n]/g, encodeURIComponent)}") center / contain no-repeat` : "";
    this.prevBtn.hidden = !media.hasPrev;
    this.nextBtn.hidden = !media.hasNext;
    const remembered = this.prefs.get("rememberSpeed") && this.o.speedFor ? this.o.speedFor(media) : null;
    this.baseRate = clampSpeed(remembered || +this.prefs.get("speed") || 1);
    this.v.playbackRate = this.v.defaultPlaybackRate = this.baseRate;
    if (remembered && Math.abs(remembered - (+this.prefs.get("speed") || 1)) > 0.01) this.v.addEventListener("loadedmetadata", () => this.flash("speed", "Your speed for this video: " + this.baseRate + "×", 1400), { once: true });
    this.v.loop = false;
    this.ab = null; this.abPasses = 0; clearTimeout(this._abGapT);
    this.cues = []; this.subIndex = -1; this.cues2 = []; this.subIndex2 = -1; this.renderCues([]);
    this.audioArt.querySelector("strong").textContent = media.title || "";
    this.audioArt.firstChild.style.backgroundImage = media.poster ? `url("${String(media.poster).replace(/["\\\n]/g, encodeURIComponent)}")` : "";
    this.el.classList.toggle("is-live", !!media.live);
    this.subDelay = (this.o.marks && media.key) ? this.o.marks.subDelay(media.key) || 0 : 0;
    this._introDone = false;
    this.setupPreview();
    this.mediaSession();
    this.hideOverlay();
    this.drawTicks();
    if (askResume > 0) {
      this.setSource(this.qi, askResume, false);
      this.askResume(askResume);
    } else {
      this.setSource(this.qi, startAt, autoplay);
    }
    this.autoSubs();
    if (media.cors && (this.night || this.boost > 1 || this.norm || this.prefs.get("mono"))) this.applyAudio();
    if (this.prefs.get("skipSilence")) this.setSkipSilence(true, true); else this.setSkipSilence(false, true);
    const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.setAmbient(!!this.prefs.get("ambient") && !device.lowEnd && !device.tenFoot && !reduce && !this.mini);
  }

  setSource(i, at = 0, play = true) {
    const q = this.media.qualities[i];
    if (!q) return;
    this.qi = i;
    this.tried.add(i);
    const v = this.v;
    this.el.classList.add("buffering");
    this.offset = 0;
    this.destroyHls();
    // CORS-clean sources are fetched with crossOrigin so screenshots and WebAudio work.
    const wantCors = !!(this.media.cors && !q.noCors);
    if (wantCors) v.crossOrigin = "anonymous"; else v.removeAttribute("crossorigin");
    const token = (this._srcToken = {});
    this._pendingAt = q.kind === "restart" ? 0 : at;
    if (this._afterMeta) v.removeEventListener("loadedmetadata", this._afterMeta);
    const after = () => {
      this._afterMeta = null;
      if (token !== this._srcToken) return;
      let t = this._pendingAt; this._pendingAt = 0;
      if (this._liveTune) { this._liveTune = false; const e = this.media.liveEdge(); if (isFinite(e)) t = Math.max(0, e); }
      if (t > 0 && isFinite(v.duration)) { try { v.currentTime = Math.min(t, Math.max(0, v.duration - 1)); } catch {} }
      if (play) this.play();
      else this.el.classList.remove("buffering");
    };
    this._afterMeta = after;
    v.addEventListener("loadedmetadata", after, { once: true });
    // HLS: hls.js where Media Source Extensions exist, the browser's own player otherwise.
    const url = q.kind === "restart" ? "" : q.url;
    if (q.kind === "hls" || (q.kind !== "restart" && isHlsURL(url) && (!canNativeHls() || hasMSE()) && !q.nativeOnly)) {
      v.removeAttribute("src");
      attachHls(v, url, {
        startAt: at > 0 ? at : -1,
        onFatal: (msg) => { if (token === this._srcToken) this.streamFail(msg); },
        onLevels: () => { if (token === this._srcToken && this.panelPage === "quality") this.openPanel("quality"); },
        onStatus: (st, n) => {
          if (token !== this._srcToken || this.destroyed) return;
          if (st === "retry") this.flash("refresh", n > 1 ? `Reconnecting to the stream (try ${n})…` : "Reconnecting to the stream…", 2500);
          else if (st === "offline") { this.el.classList.remove("buffering"); this.flash("warning", "You're offline. The stream continues when you're back online.", 5000); }
          else if (st === "online") this.flash("refresh", "Back online: reconnecting…", 2000);
        },
      }).then((ctl) => {
        if (token !== this._srcToken || this.destroyed) { ctl.destroy(); return; }
        this.hlsCtl = ctl;
        if (ctl.native) v.load();
      }).catch((e) => { if (token === this._srcToken) this.streamFail(e.message || String(e)); });
      this.updateButtons();
      return;
    }
    if (q.kind === "restart" && q.restartAt) {
      this.offset = at || 0;
      v.src = q.restartAt(this.offset);
    } else {
      v.src = q.url;
    }
    v.load();
    this.updateButtons();
  }
  destroyHls() { if (this.hlsCtl) { this.hlsCtl.destroy(); this.hlsCtl = null; } }
  streamFail(msg) {
    this.el.classList.remove("buffering");
    const untried = this.media.qualities.map((q, i) => ({ q, i })).filter((x) => !this.tried.has(x.i));
    if (untried.length) { this.flash("hd", "Trying " + untried[0].q.label + "…", 2500); this.setSource(untried[0].i, this.time, true); return; }
    this.showOverlay("error", vi("warning"), h("h3", "Can't play this stream"), h("p", msg), this.media.errorHint ? h("p.muted.small", this.media.errorHint) : null,
      h("div.row.wrap.center", h("button.btn.primary", { type: "button", onclick: () => { this.hideOverlay(); this.tried.delete(this.qi); this.setSource(this.qi, this.time, true); } }, vi("refresh"), "Retry")));
  }

  /* ------------------------------------------------------------ live */
  isLive() { return !!(this.media && (this.media.live || (!this.media.local && this.v.duration === Infinity) || (this.hlsCtl && this.hlsCtl.live))); }
  updateLive() {
    const live = this.isLive();
    this.el.classList.toggle("is-live", live);
    this.liveBtn.hidden = !live;
  }
  liveEdge() {
    if (this.media && this.media.liveEdge) return this.media.liveEdge();
    if (this.hlsCtl && this.hlsCtl.liveEdge) return this.hlsCtl.liveEdge;
    const s = this.v.seekable;
    return s && s.length ? s.end(s.length - 1) - 1 : null;
  }
  goLive() {
    const e = this.liveEdge();
    // Live channels: past the end of this programme means a new one is on.
    if (this.media && this.media.channel && e >= this.duration - 0.5 && this.o.onRetune) { this.o.onRetune(); return; }
    if (e != null && isFinite(e)) { try { this.v.currentTime = e; } catch {} }
    if (this.v.paused) this.play();
    this.flash("tv", "Live");
  }

  async play() {
    if (!this.media) return;
    if (this.locked) { this.flash("lock", this.locked === "bedtime" ? "It's bedtime" : "Locked", 1500); return; }
    this.hideOverlayIf("ended");
    try { await this.v.play(); }
    catch (e) {
      if (e && e.name === "NotAllowedError") { this.el.classList.remove("buffering"); this.updateButtons(); }
    }
  }
  pause() { this.v.pause(); }
  toggle() { const start = this.v.paused || this.v.ended; if (start) this.play(); else this.pause(); this.flash(start ? "play" : "pause"); }

  // Recorder WebM files (screen recordings, editor exports) carry no duration:
  // a hidden element seeks far past the end so the browser works it out.
  measureDuration() {
    const m = this.media, src = this.v.currentSrc;
    if (!m || !m.local || m.duration > 0 || this.v.duration !== Infinity || !src) return;
    const t = document.createElement("video");
    t.muted = true; t.preload = "metadata";
    const end = () => { t.removeAttribute("src"); t.load(); };
    t.addEventListener("loadedmetadata", () => { try { t.currentTime = 1e9; } catch { end(); } }, { once: true });
    t.addEventListener("seeked", () => {
      if (isFinite(t.duration) && t.duration > 0 && this.media === m) { m.duration = t.duration; this.updateTime(); this.drawTicks(); if (this.preview) this.preview.setDuration(this.duration); }
      end();
    }, { once: true });
    t.addEventListener("error", end, { once: true });
    t.src = src;
  }

  // Before the file's metadata arrives the element sits at 0 while a resume /
  // switch position is pending: report that position (saves, quality switches).
  get time() { return this.offset + (this._pendingAt > 0 && this.v.readyState < 1 ? this._pendingAt : (this.v.currentTime || 0)); }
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
  skip(s) { this._userShift = performance.now(); this.seekTo(this.time + s); this.flash(s < 0 ? "replay10" : "forward10", (s > 0 ? "+" : "") + s + "s"); this.sayTime(); this.poke(); }
  // "Say the time" (key W, the time display's menu, the palette): the full
  // position on demand, instead of a constantly changing live region.
  announceTime() {
    if (!this.media) return;
    const live = this.isLive();
    const e = live ? this.liveEdge() : null;
    const behind = live && e != null && isFinite(e) ? Math.max(0, e - (this.v.currentTime || 0)) : 0;
    const ch = this.chapters;
    const ci = ch && ch.length ? chapterIndex(ch, this.time) : -1;
    this.say(timeAnnouncement({ t: this.time, d: this.duration, live, behind, chapter: ci >= 0 ? ch[ci].title : "", rate: this.baseRate, fmtTime: fmt.time, fmtDur: fmt.duration }), 0);
  }
  // Announces the position after keyboard seeks (debounced so held keys don't chatter).
  sayTime() {
    clearTimeout(this._sayTimeT);
    this._sayTimeT = setTimeout(() => { if (this.destroyed || this.isLive()) return; const d = this.duration; this.say(fmt.time(this.time) + (d ? " of " + fmt.time(d) : "")); }, 450);
  }
  scrubTo(t, commit) {
    this.updateTime(t);
    if (commit) { this._userShift = performance.now(); this.seekTo(t); return; }
    const q = this.media && this.media.qualities[this.qi];
    if (q && q.kind === "restart") return; // transcoded stream: seek once on release
    const now = performance.now();
    if (now - (this._scrubT || 0) < 80) return;
    this._scrubT = now;
    try { if (this.v.fastSeek) this.v.fastSeek(t); else this.v.currentTime = t; } catch {}
  }
  seekPercent(p) { if (this.duration) { this._userShift = performance.now(); this.seekTo(this.duration * p); this.sayTime(); } }

  // Frame-by-frame (pauses first). fps is measured with requestVideoFrameCallback when available.
  frameStep(dir) {
    if (!this.media) return;
    if (!this.v.paused) this.pause();
    const fps = this.fps || 25;
    const q = this.media.qualities[this.qi];
    if (q && q.kind === "restart") { this.flash("warning", "Frame steps need the original file (pick “Original” quality).", 2500); return; }
    try { this.v.currentTime = clamp(this.v.currentTime + dir / fps, 0, this.duration || 1e9); } catch {}
    this.flash(dir > 0 ? "next" : "prev", (dir > 0 ? "Next" : "Previous") + " frame");
  }
  measureFps() {
    const v = this.v;
    if (!v.requestVideoFrameCallback) return;
    let last = null, n = 0, sum = 0;
    const cb = (_, meta) => {
      if (last != null && meta.mediaTime > last) { const d = meta.mediaTime - last; if (d < 0.2) { sum += d; n++; } }
      last = meta.mediaTime;
      if (n < 20 && !this.destroyed && v === this.v) v.requestVideoFrameCallback(cb);
      else if (n) this.fps = Math.round(n / sum);
    };
    v.requestVideoFrameCallback(cb);
  }

  setVolume(x) { const v = this.v; v.volume = clamp(x, 0, 1); v.muted = v.volume === 0; this.savedVol(); this.flash(v.muted ? "volumeOff" : "volume", Math.round(v.volume * 100) + "%"); }
  volumeBy(d) { this.setVolume((this.v.muted ? 0 : this.v.volume) + d); }
  toggleMute() { const v = this.v; v.muted = !v.muted; if (!v.muted && v.volume === 0) v.volume = 0.5; this.savedVol(); this.flash(v.muted ? "volumeOff" : "volume", v.muted ? "Muted" : Math.round(v.volume * 100) + "%"); }
  savedVol() { this.prefs.set("volume", this.v.volume); this.prefs.set("muted", this.v.muted); }

  setSpeed(r, quiet = false) {
    r = clampSpeed(r);
    this.baseRate = r;
    if (!(this.silence && this.silence.st.fast)) this.v.playbackRate = r;
    if (!quiet) this.flash("speed", r + "×");
    // Remembered for this video (and its series); saved a moment later so sliders don't write on every step.
    clearTimeout(this._speedSaveT);
    this._speedSaveT = setTimeout(() => { this._speedSaveT = 0; if (!this.destroyed && this.media && this.prefs.get("rememberSpeed") && this.o.onSpeed) this.o.onSpeed(this.media, r, +this.prefs.get("speed") || 1); }, 600);
  }
  speedStep(dir) { this.setSpeed(stepSpeed(this.baseRate, dir)); }

  setQuality(i) {
    if (i === this.qi) return;
    const t = this.time, playing = !this.v.paused;
    this.hideOverlayIf("error");
    this.setSource(i, t, playing || true);
    this.flash("hd", this.media.qualities[i].label);
    this.setupPreview();
  }

  /* ------------------------------------------------- A-B loop & marks */

  abCycle() {
    this.ab = abNext(this.ab, this.time);
    this.abPasses = 0; clearTimeout(this._abGapT);
    if (!this.ab) this.flash("repeat", "A–B loop off");
    else if (this.ab.b == null) this.flash("repeat", "Loop start (A) " + fmt.time(this.ab.a));
    else this.flash("repeat", `Looping ${fmt.time(this.ab.a)} – ${fmt.time(this.ab.b)}`, 1600);
    this.drawTicks();
    if (this.panelPage === "ab") this.openPanel("ab");
  }

  get chapters() {
    const m = this.media;
    if (!m) return [];
    const own = this.o.marks && m.key ? this.o.marks.markers(m.key).map((x) => ({ start: x.start, title: x.title || "Marker " + fmt.time(x.start), marker: true })) : [];
    return sortChapters([...(m.chapters || []), ...own]);
  }
  addMarker() {
    if (!this.o.marks || !this.media) return;
    this.o.marks.addMarker(this.media.key, this.time, "");
    this.flash("bookmark", "Marker at " + fmt.time(this.time));
    this.drawTicks();
  }
  chapterJump(dir) {
    const t = chapterJump(this.chapters, this.time, dir);
    if (t == null) { this.flash("warning", this.chapters.length ? "No more chapters" : "No chapters — add a marker from the menu", 1500); return; }
    this._userShift = performance.now();
    this.seekTo(t);
    const ch = this.chapters[chapterIndex(this.chapters, t)];
    this.flash("bookmark", ch ? ch.title : fmt.time(t));
  }
  drawTicks() {
    const d = this.duration;
    const ch = this.chapters;
    this.ticks.replaceChildren(...(d ? ch.filter((c) => c.start > 0.5 && c.start < d).map((c) => h("i" + (c.marker ? ".mk" : ""), { style: { left: (c.start / d) * 100 + "%" }, title: c.title })) : []));
    const ab = this.ab;
    if (d && ab && ab.a != null) {
      const b = ab.b != null ? ab.b : ab.a + d * 0.004;
      this.abEl.style.left = (ab.a / d) * 100 + "%";
      this.abEl.style.width = Math.max(0.4, ((b - ab.a) / d) * 100) + "%";
      this.abEl.hidden = false;
    } else this.abEl.hidden = true;
    this.chapEl.hidden = !ch.length;
    this.drawHeat();
  }
  // "Most replayed" curve over the seek bar, from your own replays.
  drawHeat() {
    const e = this.o.heat ? this.o.heat() : null;
    const curve = e && !this.isLive() ? heatCurve(e.b) : null;
    if (!curve) { this.heatEl.replaceChildren(); this.heatEl.hidden = true; return; }
    const n = curve.length;
    const pts = curve.map((y, i) => `${((i + 0.5) / n * 100).toFixed(2)},${(100 - y * 100).toFixed(1)}`).join(" ");
    this.heatEl.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,100 ${pts} 100,100"/></svg>`;
    this.heatEl.hidden = false;
    this.heatEl.title = "Most replayed (by you)";
  }

  introMarks() { return this.o.marks && this.media && this.media.seriesKey ? this.o.marks.intro(this.media.seriesKey) : null; }
  setIntro(patch) {
    if (!this.o.marks || !this.media || !this.media.seriesKey) return;
    this.o.marks.setIntro(this.media.seriesKey, patch);
    if (patch && patch.end) this.flash("next", "Intro end saved for " + (this.media.seriesLabel || "this series"), 1800);
    else if (patch && patch.start != null) this.flash("next", "Intro start saved", 1500);
    else this.flash("next", "Intro marks cleared", 1500);
  }
  skipIntro() {
    const t = introSkipTarget(this.introMarks(), this.time);
    if (t != null) { this.seekTo(t); this.flash("next", "Skipped intro"); }
    this.skipBtn.hidden = true;
  }

  // A-B loop from code (the Study tab): a = start, b = end or null; markLoop("a" | "b") uses the current time.
  setLoop(a, b = null) { this.ab = a == null ? null : { a, b }; this.abPasses = 0; clearTimeout(this._abGapT); this.drawTicks(); this.el.dispatchEvent(new CustomEvent("vp:loop")); }
  markLoop(which) {
    const t = this.time, ab = this.ab;
    if (which === "a") this.setLoop(t, ab && ab.b > t ? ab.b : null);
    else if (!ab || ab.a == null || t <= ab.a) { this.flash("warning", "Set A first, then B later in the video.", 2000); return false; }
    else this.setLoop(ab.a, t);
    return true;
  }
  // Shadowing (language learning): pause when a caption line ends, resume after a pause as long as the line.
  setShadow(on, quiet = false) {
    this.shadow = on ? { st: {} } : null;
    clearTimeout(this._shT);
    this.el.classList.toggle("shadowing", !!on);
    this.el.dispatchEvent(new CustomEvent("vp:shadow"));
    // Captions drive it: turn the first track on if one exists but isn't showing.
    if (on && this.subIndex < 0 && this.media && this.media.subs && this.media.subs.length) this.toggleSubs();
    if (on && !this.cues.length && !(this.media && this.media.subs && this.media.subs.length)) { if (!quiet) this.flash("warning", "Shadowing needs captions: load a subtitle file first.", 3500); }
    else if (!quiet) this.flash("subtitles", on ? "Shadowing on: pauses after each line" : "Shadowing off", 1600);
  }
  tickShadow(t) {
    if (this._shCues !== this.cues) { this._shCues = this.cues; this._shLines = transcriptLines(this.cues); this.shadow.st = {}; }
    const r = shadowStep(this._shLines, t - this.subDelay, this.shadow.st);
    this.shadow.st = r.st;
    if (r.pause == null) return;
    this.pause();
    if (r.seek != null) this.seekTo(Math.max(0, r.seek + this.subDelay - 0.02));
    clearTimeout(this._shT);
    const sh = this.shadow;
    this.flash("subtitles", "Your turn…", Math.min(1500, r.pause * 1000));
    this._shT = setTimeout(() => { if (!this.destroyed && this.shadow === sh && this.v.paused) this.play(); }, r.pause * 1000);
  }

  // Called on every timeupdate: A-B loop, intro, sleep timer, chapter label, watch time.
  tickExtras() {
    const t = this.time;
    if (this.shadow && !this.v.paused && !this.v.seeking && this.cues.length) this.tickShadow(t);
    const back = abLoopTarget(this.ab, t);
    if (back != null && !this.v.paused) {
      if (t >= this.ab.b) {
        // One pass done: repeat (after an optional pause, for shadowing) or stop after N repeats.
        const r = abAfterPass({ count: this.prefs.get("abCount"), gap: this.prefs.get("abGap") }, this.abPasses);
        this.abPasses = r.passes;
        if (r.action === "stop") { this.ab = null; this.abPasses = 0; this.drawTicks(); this.flash("repeat", `Loop done (${r.passes}×)`, 1400); }
        else if (r.pause > 0) {
          this.pause(); this.seekTo(back);
          const ab = this.ab;
          clearTimeout(this._abGapT);
          this._abGapT = setTimeout(() => { if (!this.destroyed && this.ab === ab && this.v.paused) this.play(); }, r.pause * 1000);
          this.flash("repeat", `Repeat ${r.passes + 1}${this.prefs.get("abCount") ? " of " + this.prefs.get("abCount") : ""}`, Math.min(1500, r.pause * 1000));
        } else this.seekTo(back);
      } else this.seekTo(back);
    }
    const intro = introSkipTarget(this.introMarks(), t);
    if (intro != null && this.prefs.get("autoSkipIntro") && !this._introDone && !this.v.paused) { this._introDone = true; this.seekTo(intro); this.flash("next", "Skipped intro (auto)"); }
    this.skipBtn.hidden = intro == null || this.mini;
    if (this.sleep && this.sleep.at) this.tickSleep();
    const ch = this.chapters;
    if (ch.length) {
      const i = chapterIndex(ch, t);
      const label = i >= 0 ? ch[i].title : "";
      if (this.chapEl.textContent !== label) this.chapEl.textContent = label ? "• " + label : "Chapters";
    }
    // Replay heatmap: each part of the video counts once per pass.
    if (this.o.onHeat && !this.v.paused && !this.v.seeking && !this.isLive()) {
      const b = heatBin(t, this.duration);
      if (b >= 0 && b !== this._lastBin) { if (!this.heatBins) this.heatBins = new Array(HEAT_BINS).fill(0); this.heatBins[b]++; this._lastBin = b; }
    }
    if (this.statsOn) this.drawStats();
    if (this.ambient) this.tickAmbient();
    // Watch time (wall clock while actually playing).
    if (!this.v.paused && !this.v.seeking) {
      const now = performance.now();
      const dt = (now - (this._wall || now)) / 1000;
      this._wall = now;
      if (dt > 0 && dt < 3) { this._watchAcc = (this._watchAcc || 0) + dt; if (this._watchAcc >= 20) this.flushWatch(); }
    }
  }
  flushWatch() {
    if (this.heatBins && this.o.onHeat) { const b = this.heatBins; this.heatBins = null; this.o.onHeat(b); this.drawHeat(); }
    if (this._watchAcc > 0 && this.o.onWatch) this.o.onWatch(this._watchAcc);
    this._watchAcc = 0;
    this._wall = performance.now();
  }

  /* --------------------------------------------------------- sleep */

  setSleep(min) {
    clearInterval(this._sleepFade);
    if (this._sleepVol != null) { this.v.volume = this._sleepVol; this._sleepVol = null; }
    if (min === "end") this.sleep = { endOfVideo: true };
    else this.sleep = min ? { at: Date.now() + min * 60000 } : null;
    this.flash("sleep", this.sleep ? "Sleep timer: " + sleepLabel(this.sleep) : "Sleep timer off", 1500);
  }
  tickSleep() {
    const left = this.sleep.at - Date.now();
    if (left > 8000 || this._sleepFade) return;
    // Fade out over the last 8 seconds, then pause and restore the volume.
    this._sleepVol = this.v.volume;
    const start = this.v.volume;
    this._sleepFade = setInterval(() => {
      const l = this.sleep ? this.sleep.at - Date.now() : 0;
      if (l <= 0) {
        clearInterval(this._sleepFade); this._sleepFade = null;
        this.pause(); this.v.volume = this._sleepVol; this._sleepVol = null; this.sleep = null;
        this.flash("sleep", "Sleep timer: paused", 2500);
        return;
      }
      this.v.volume = start * (l / 8000);
    }, 200);
  }

  /* ---------------------------------------------- picture & sound */

  applyAdj() {
    const a = this.adj, v = this.v;
    if (!v) return;
    v.style.filter = filterCSS(a);
    v.style.transform = transformCSS(a);
    v.style.objectFit = a.fill ? "cover" : "contain";
  }
  setAdj(patch, quiet = false) {
    this.adj = { ...this.adj, ...patch };
    this.applyAdj();
    if (!quiet) this.saveAdj();
  }
  saveAdj() { const { brightness, contrast, saturate, hue, warmth } = this.adj; this.prefs.set("adj", { brightness, contrast, saturate, hue, warmth }); }
  applyPreset(id) {
    const p = EQ_PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.setAdj({ ...p.adj });
    this.flash("tune", "Picture: " + p.label);
  }
  applySpeedPreset(id) {
    const p = SPEED_PRESETS.find((x) => x.id === id);
    if (!p || !this.media) return;
    this.setSpeed(p.speed, true);
    const subs = this.media.subs || [];
    if (p.subs && this.subIndex < 0 && subs.length) this.toggleSubs();
    if (p.dual && subs.length > 1) {
      const main = this.subIndex >= 0 ? subs[this.subIndex] : subs[0];
      const j = subs.findIndex((s) => s !== main && (s.lang || s.label) !== (main.lang || main.label));
      if (j >= 0) this.selectSub2(j, true);
    }
    if (p.id === "normal" && this.subIndex2 >= 0) this.selectSub2(-1, true);
    this.flash("speed", p.label + " · " + p.speed + "×", 1400);
  }
  resetAdj() { this.adj = { ...ADJ_DEFAULTS }; this.applyAdj(); this.saveAdj(); this.flash("tune", "Picture reset"); }

  // Audio boost / night mode need CORS-clean media (see fx.js).
  canProcessAudio() { return !!(this.fx && this.media && this.media.cors && this.v.crossOrigin === "anonymous"); }
  setBoost(g) { this.boost = clamp(g, 1, 3); this.applyAudio(true); }
  setNight(on) { this.night = !!on; this.prefs.set("night", this.night); this.applyAudio(true); }
  setNorm(on) { this.norm = !!on; this.prefs.set("loudNorm", this.norm); this.applyAudio(false); if (this.canProcessAudio()) this.flash("volume", "Normalise loudness: " + (this.norm ? "on" : "off")); else this.flash("warning", "This video's host doesn't allow sound processing.", 3000); }
  setMono(on) {
    this.prefs.set("mono", !!on);
    if (!this.canProcessAudio()) { this.flash("warning", "This video's host doesn't allow sound processing, so it can't be mixed to mono.", 3500); return; }
    this.applyAudio(false);
    this.flash("volume", on ? "Mono audio: both ears hear everything" : "Stereo audio");
  }
  // Skip silence (lectures): quiet stretches play at 3x until someone speaks again.
  // Needs sound processing (CORS-clean media), like boost and night mode.
  setSkipSilence(on, quiet = false) {
    // The pref is saved after the state changes, so the prefs hook sees nothing to do.
    const save = () => { if (!quiet) this.prefs.set("skipSilence", !!on); };
    if (this.silence) { clearInterval(this.silence.timer); if (this.v.playbackRate !== this.baseRate) this.v.playbackRate = this.baseRate; }
    const had = this.silence;
    this.silence = null;
    this.el.classList.remove("skipping-silence");
    if (!on || !this.media || this.isLive()) { if (had) this.applyAudio(false); save(); if (!quiet && !on) this.flash("speed", "Skip silence off"); return; }
    if (!this.canProcessAudio()) { save(); if (!quiet) this.flash("warning", "This video's host doesn't allow sound processing, so silences can't be detected. It works for your own videos, downloads, NASA, Commons and PeerTube.", 4500); return; }
    this.silence = { st: { quiet: 0, fast: false }, fastSec: 0, timer: 0 };
    this.applyAudio(false);
    let last = performance.now();
    this.silence.timer = setInterval(() => {
      const s = this.silence;
      if (!s || this.destroyed) return;
      const now = performance.now(), dt = (now - last) / 1000;
      last = now;
      if (this.v.paused || this.v.seeking || this.v.muted || this.v.volume === 0 || !this.fx || !this.fx.active) return;
      const r = silenceStep(s.st, this.fx.level(), dt, this.baseRate);
      if (r.st.fast) s.fastSec += dt;
      s.st = r.st;
      this.el.classList.toggle("skipping-silence", r.st.fast);
      if (Math.abs(this.v.playbackRate - r.rate) > 0.01) this.v.playbackRate = r.rate;
    }, 100);
    save();
    if (!quiet) this.flash("speed", "Skip silence on: quiet parts play fast", 1800);
  }
  silenceSavedSec() { return this.silence ? silenceSaved(this.silence.fastSec, this.baseRate) : 0; }
  applyAudio(loud = false) {
    if (!this.canProcessAudio()) { if (loud && (this.boost > 1 || this.night)) this.flash("warning", "This video's host doesn't allow sound processing. Download it (or use your own copy) to boost it.", 4000); return; }
    try { this.fx.set({ gain: this.boost, night: this.night, norm: this.norm, mono: !!this.prefs.get("mono"), analyse: !!this.silence }); } catch {}
    if (loud) this.flash("volume", (this.night ? "Night mode · " : "") + "Volume boost " + Math.round(this.boost * 100) + "%");
  }

  /* -------------------------------------------------------- subtitles */

  // The last chosen language, or (with "always show subtitles") the best track for this device's languages.
  async autoSubs() {
    const j = pickDefaultSub(this.media.subs || [], { want: this.prefs.get("subLang"), always: !!this.prefs.get("subsAlways"), langs: typeof navigator !== "undefined" ? navigator.languages || [navigator.language] : [] });
    if (j >= 0) this.selectSub(j, true);
  }

  async selectSub(i, quiet = false) {
    const subs = this.media.subs || [];
    if (i < 0 || !subs[i]) {
      this.subIndex = -1; this.cues = []; this.renderCues([]); this.syncNativeTrack();
      this.el.dispatchEvent(new CustomEvent("vp:cues"));
      if (!quiet) { this.prefs.set("subLang", ""); this.flash("subtitles", "Subtitles off"); }
      this.updateButtons();
      return;
    }
    const s = subs[i];
    const m = this.media;
    this.subIndex = i;
    this.updateButtons();
    // Switching tracks (or videos) while one is still loading: only the latest choice wins.
    const stale = () => this.destroyed || this.media !== m || this.subIndex !== i;
    try {
      if (!s.cues) {
        if (!quiet) this.flash("subtitles", "Loading subtitles…");
        const text = await s.load();
        s.cues = parseSubtitles(text, s.name || "");
        if (!s.cues.length) throw new Error("The subtitle file has no cues.");
      }
      if (stale()) return;
      this.cues = s.cues;
      this.syncNativeTrack();
      this.updateCues();
      this.el.dispatchEvent(new CustomEvent("vp:cues"));
      if (!quiet) { this.prefs.set("subLang", s.lang || ""); this.flash("subtitles", s.label); }
    } catch (e) {
      if (stale()) return;
      this.subIndex = -1; this.cues = []; this.updateButtons();
      this.flash("warning", s.failHint || ("Couldn't load subtitles: " + (e.message || e)), 5000);
    }
  }
  // A second subtitle track shown above the first (language learning).
  async selectSub2(i, quiet = false) {
    const subs = (this.media && this.media.subs) || [];
    if (i < 0 || !subs[i]) { this.subIndex2 = -1; this.cues2 = []; this.updateCues(); if (!quiet) this.flash("subtitles", "Second subtitles off"); return; }
    const s = subs[i];
    const m = this.media;
    this.subIndex2 = i;
    const stale = () => this.destroyed || this.media !== m || this.subIndex2 !== i;
    try {
      if (!s.cues) { s.cues = parseSubtitles(await s.load(), s.name || ""); if (!s.cues.length) throw new Error("The subtitle file has no cues."); }
      if (stale()) return;
      this.cues2 = s.cues;
      this.updateCues();
      if (!quiet) this.flash("subtitles", "Second: " + s.label);
    } catch (e) {
      if (stale()) return;
      this.subIndex2 = -1; this.cues2 = [];
      this.flash("warning", "Couldn't load subtitles: " + (e.message || e), 4000);
    }
  }
  // Round 9: caption size one step bigger / smaller (keys = and -, the quick menu).
  subSizeStep(dir) {
    const cur = this.prefs.get("subSize");
    if (atSizeEnd(cur, dir)) { this.flash("textsize", dir > 0 ? "Captions are at the largest size" : "Captions are at the smallest size", 1400); return; }
    const next = stepSubSize(cur, dir);
    this.prefs.set("subSize", next);
    this.applySubStyle();
    this.flash("textsize", "Caption size: " + SUB_SIZES[next], 1200);
    if (this.subIndex < 0 && this.media && this.media.subs && this.media.subs.length) this.toggleSubs();
  }

  toggleSubs() {
    if (this.subIndex >= 0) this.selectSub(-1);
    else if (this.media && this.media.subs && this.media.subs.length) { const want = this.prefs.get("subLang"); const i = this.media.subs.findIndex((s) => s.lang === want); this.selectSub(i >= 0 ? i : 0); }
    else this.flash("subtitles", "No subtitles — use Subtitles → Load subtitle file…", 2200);
  }

  async loadSubFile(file) {
    let f = file;
    if (!f) { const files = await pickFiles({ accept: ".srt,.vtt,.ass,.ssa,text/vtt", multiple: false }); if (!files.length) return; f = files[0]; }
    try {
      const text = await readSubtitleFile(f); // UTF-8, UTF-16 or Windows-1252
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
    if (this.o.marks && this.media) this.o.marks.setSubDelay(this.media.key, this.subDelay);
    this.syncNativeTrack();
    this.updateCues();
    this.flash("subtitles", "Subtitle offset " + (this.subDelay > 0 ? "+" : "") + this.subDelay.toFixed(1) + "s");
    if (this.panelPage === "subs") this.openPanel("subs");
  }

  // Previous / next subtitle line, or replay the current one (language study).
  cueJump(dir) {
    if (!this.cues.length) { this.flash("subtitles", "Turn subtitles on to move by line", 1600); return; }
    const t = cueNav(this.cues, this.time - this.subDelay, dir);
    if (t == null) { this.flash("subtitles", dir > 0 ? "No more lines" : "No earlier line", 1200); return; }
    this._userShift = performance.now();
    this.seekTo(Math.max(0, t + this.subDelay - 0.05));
    if (this.v.paused) this.play();
    this.flash("subtitles", dir > 0 ? "Next line" : dir < 0 ? "Previous line" : "Again", 700);
  }

  // Frame-accurate subtitle timing while playing (timeupdate alone is ~4 Hz).
  cueLoop() {
    cancelAnimationFrame(this._raf);
    const loop = () => {
      if (this.destroyed || this.v.paused) return;
      if (this.cues.length || this.cues2.length) this.updateCues();
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  updateCues() {
    if (!this.cues.length && !this.cues2.length) { this.renderCues([]); return; }
    const t = this.time - this.subDelay;
    this.renderCues(activeCues(this.cues, t), activeCues(this.cues2, t));
  }
  renderCues(active, second = []) {
    const key = active.map((c) => (c.top ? "^" : "") + c.text).join("\u0001") + "\u0002" + second.map((c) => c.text).join("\u0001");
    if (key === this._cueKey) return;
    this._cueKey = key;
    const all = [...second.map((c) => ({ c, sec2: true })), ...active.map((c) => ({ c, sec2: false }))];
    const line = ({ c, sec2 }) => {
      const box = h("div.vp-cue");
      for (const seg of cueSegments(cleanIf(c.text))) {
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
      return h("div.vp-cue-line" + (sec2 ? ".second" : ""), box);
    };
    this.subsEl.replaceChildren(...all.filter((x) => !x.c.top).map(line));
    this.subsTopEl.replaceChildren(...all.filter((x) => x.c.top).map(line));
  }
  // A native text track mirrors the cues so subtitles also show in picture-in-picture.
  syncNativeTrack() {
    const pip = document.pictureInPictureElement === this.v || !!this.v.webkitDisplayingFullscreen || this.v.webkitPresentationMode === "picture-in-picture";
    try {
      if (!this.track) { this.track = this.v.addTextTrack("subtitles", "Subtitles", "und"); this.track.mode = "hidden"; }
      const tr = this.track;
      if (tr.cues) for (const c of Array.from(tr.cues)) tr.removeCue(c);
      if (pip && this.cues.length && typeof VTTCue !== "undefined") {
        const base = this.offset;
        for (const c of this.cues) {
          const s = c.start + this.subDelay - base, e = c.end + this.subDelay - base;
          if (e > 0) tr.addCue(new VTTCue(Math.max(0, s), e, cleanIf(c.text)));
        }
        tr.mode = "showing";
      } else tr.mode = "hidden";
    } catch {}
    this.subsEl.hidden = pip;
    this.subsTopEl.hidden = pip;
  }
  applySubStyle() {
    const size = this.prefs.get("subSize"), bg = this.prefs.get("subBg"), color = this.prefs.get("subColor"), pos = this.prefs.get("subPos") || "bottom";
    this.el.dataset.subSize = size; this.el.dataset.subBg = bg; this.el.dataset.subColor = color; this.el.dataset.subPos = pos;
    this.el.dataset.subFont = this.prefs.get("subFont") || "default"; this.el.dataset.subEdge = this.prefs.get("subEdge") || "default";
    this.el.style.setProperty("--sub-scale", String(SUB_SCALE[size] || 1));
    this.el.style.setProperty("--sub-color", (SUB_COLORS[color] || SUB_COLORS.white)[1]);
  }

  /* ------------------------------------------------------ panel menus */

  // fromButton: opened by the toolbar button, so a second press closes it.
  openPanel(page, fromButton = false) {
    if (!this.media) return;
    if (fromButton && !this.panel.hidden && this.panelPage === page) { this.closePanel(); return; }
    const refresh = !this.panel.hidden && this.panelPage === page;
    // Remember what had focus before the menu opened: closing it returns there.
    if (this.panel.hidden && document.activeElement && !this.panel.contains(document.activeElement)) this._panelOpener = document.activeElement;
    const focusedIdx = refresh ? [...this.panel.querySelectorAll(FOCUSABLE)].indexOf(document.activeElement) : -1;
    this.panelPage = page;
    this.panelBack = "root";
    const P = this.panel;
    const head = (title, back = "root") => { this.panelBack = back; return h("div.vp-ph", btn("back", "Back", () => this.openPanel(back), "sm"), h("span", title)); };
    const row = (label, value, onclick, opts = {}) => h("button.vp-row" + (opts.on ? ".on" : ""), { type: "button", role: opts.radio ? "menuitemradio" : "menuitem", "aria-checked": opts.radio ? String(!!opts.on) : null, onclick },
      opts.radio ? h("span.vp-check", { html: opts.on ? vicon("check") : "" }) : (opts.icon ? vi(opts.icon) : null),
      h("span.grow", label), value != null ? h("span.vp-val", value) : null, opts.more ? vi("chevron") : null);
    const slider = (label, min, max, step, value, fmtV, oninput) => {
      const out = h("span.vp-val", fmtV(value));
      const r = h("input.range.vp-range", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value), "aria-label": label });
      r.addEventListener("input", () => { out.textContent = fmtV(+r.value); oninput(+r.value); r.style.setProperty("--pct", ((+r.value - min) / (max - min)) * 100 + "%"); });
      r.style.setProperty("--pct", ((value - min) / (max - min)) * 100 + "%");
      return h("label.vp-slider", h("span.vp-sl-top", h("span.grow", label), out), r);
    };
    const sec = (t) => h("div.vp-sec", t);
    let body = [];
    const m = this.media;
    const v = this.v;
    const pct = (x) => Math.round(x * 100) + "%";
    if (page === "root") {
      const intro = this.introMarks();
      body = [
        row("Speed", this.baseRate === 1 ? "Normal" : this.baseRate + "×", () => this.openPanel("speed"), { icon: "speed", more: true }),
        m.qualities.length > 1 || (this.hlsCtl && this.hlsCtl.levels().length > 1) ? row("Quality", this.qualityLabel(), () => this.openPanel("quality"), { icon: "hd", more: true }) : null,
        row("Subtitles", this.subIndex >= 0 ? m.subs[this.subIndex].label : "Off", () => this.openPanel("subs"), { icon: "subtitles", more: true }),
        row("Captions & audio (quick)", null, () => this.openPanel("quick"), { icon: "accessibility", more: true }),
        row("Subtitle style", (CAPTION_PRESETS.find((c) => c.id === captionPresetOf(this.prefs)) || { label: SUB_SIZES[this.prefs.get("subSize")] }).label, () => this.openPanel("substyle"), { icon: "textsize", more: true }),
        row("Audio track", m.audio && m.audio.length > 1 ? (m.audio.find((a) => a.on) || m.audio[0]).label : (this.nativeAudio().length > 1 ? "Choose" : "Default"), () => this.openPanel("audio"), { icon: "audiotrack", more: true }),
        row("Sound: boost & night mode", (this.night ? "Night · " : "") + pct(this.boost), () => this.openPanel("sound"), { icon: "equalizer", more: true }),
        row("Picture", isDefaultAdj(this.adj) ? "Normal" : (EQ_PRESETS.find((p) => p.id === presetOf(this.adj)) || { label: "Adjusted" }).label, () => this.openPanel("picture"), { icon: "tune", more: true }),
        row("Audio only", this.audioOnly ? "On" : "Off", () => { this.toggleAudioOnly(); this.openPanel("root"); }, { icon: "audiotrack" }),
        !this.isLive() ? row("Skip silence", this.silence ? "On" + (this.silenceSavedSec() >= 5 ? " · saved " + fmt.time(this.silenceSavedSec()) : "") : "Off", () => { this.setSkipSilence(!this.silence); this.openPanel("root"); }, { icon: "speed" }) : null,
        row("Chapters & markers", this.chapters.length ? String(this.chapters.length) : "Add", () => this.openPanel("chapters"), { icon: "bookmark", more: true }),
        row("A–B loop", this.ab ? (this.ab.b != null ? `${fmt.time(this.ab.a)}–${fmt.time(this.ab.b)}` : "A set") : "Off", () => this.openPanel("ab"), { icon: "repeatOne", more: true }),
        m.seriesKey ? row("Skip intro", intro && intro.end ? "until " + fmt.time(intro.end) : "Not set", () => this.openPanel("intro"), { icon: "next", more: true }) : null,
        row("Sleep timer", sleepLabel(this.sleep), () => this.openPanel("sleep"), { icon: "sleep", more: true }),
        row("Loop video", v.loop ? "On" : "Off", () => { v.loop = !v.loop; this.flash("repeat", v.loop ? "Loop on" : "Loop off"); this.openPanel("root"); }, { icon: "repeat" }),
        row("Screenshot", null, () => { this.closePanel(); this.screenshot(); }, { icon: "camera" }),
        row("Ambient glow", this.prefs.get("ambient") ? "On" : "Off", () => { this.setAmbient(!this.prefs.get("ambient"), true); this.openPanel("root"); }, { icon: "contrast" }),
        row("Stats for nerds", this.statsOn ? "On" : "Off", () => { this.toggleStats(); this.openPanel("root"); }, { icon: "stats" }),
        this.o.onCompanion ? row("Sign language / audio description…", this._companion ? "On" : null, () => { this.closePanel(); this.o.onCompanion(); }, { icon: "pip" }) : null,
        this.o.onShare ? row("Share at " + fmt.time(this.time), null, () => { this.closePanel(); this.o.onShare(this.time); }, { icon: "share" }) : null,
        this.o.onParty ? row("Watch together", null, () => { this.closePanel(); this.o.onParty(); }, { icon: "devices" }) : null,
        this.o.onNotes ? row("Notes & transcript", null, () => { this.closePanel(); this.o.onNotes(); }, { icon: "edit" }) : null,
        this.o.onClip && this.canClip() ? row("Clip, GIF & poster frame", null, () => { this.closePanel(); this.o.onClip(this.time); }, { icon: "movie" }) : null,
        this.o.onTools ? row("Tools: bookmarks, chapters, burst, 360°…", null, () => { this.closePanel(); this.o.onTools(); }, { icon: "build", more: true }) : null,
        this.o.onLog ? row("Log in my diary", null, () => { this.closePanel(); this.o.onLog(); }, { icon: "today" }) : null,
        document.pictureInPictureEnabled ? row("Picture-in-picture when I switch tabs", this.prefs.get("autoPiP") ? "On" : "Off", () => { this.prefs.set("autoPiP", !this.prefs.get("autoPiP")); this.mediaSession(); this.openPanel("root"); }, { icon: "pip" }) : null,
        this.o.onDownload && m.downloadable ? row("Download for offline", null, () => { this.closePanel(); this.o.onDownload(); }, { icon: "download" }) : null,
        !this.castBtn.hidden ? row("Cast to a TV", null, () => { this.closePanel(); this.cast(); }, { icon: "cast" }) : null,
        !IS_TOUCH ? row("Keyboard shortcuts", "?", () => { this.closePanel(); shortcutsHelp(); }, { icon: "keyboard" }) : null,
        !IS_TOUCH && this.o.onKeys ? row("Change player keys…", null, () => { this.closePanel(); this.o.onKeys(); }, { icon: "keyboard" }) : null,
      ];
    } else if (page === "speed") {
      body = [head("Playback speed"),
        sec("Speed learning"),
        ...SPEED_PRESETS.map((p) => row(p.label, p.hint, () => { this.applySpeedPreset(p.id); this.openPanel("speed"); }, { icon: p.id === "normal" ? "play" : "speed" })),
        sec("Speed"),
        slider("Custom speed", 0.25, 4, 0.05, this.baseRate, (x) => x.toFixed(2) + "×", (x) => this.setSpeed(x, true)),
        ...SPEEDS.map((s) => row(s === 1 ? "Normal" : s + "×", null, () => { this.setSpeed(s); this.openPanel("speed"); }, { radio: true, on: Math.abs(this.baseRate - s) < 0.01 })),
        row("Use this speed by default", null, () => { this.prefs.set("speed", this.baseRate); this.flash("speed", "Default speed " + this.baseRate + "×"); }, { icon: "check" }),
        row("Remember the speed of each video", this.prefs.get("rememberSpeed") ? "On" : "Off", () => { this.prefs.set("rememberSpeed", !this.prefs.get("rememberSpeed")); this.openPanel("speed"); }, { icon: "history" }),
        !this.isLive() ? row("Skip silence", this.silence ? "On" : "Off", () => { this.setSkipSilence(!this.silence); this.openPanel("speed"); }, { icon: "speed" }) : null,
        h("p.vp-note", "Each video (and every episode of a series or course) keeps the speed you pick. Skip silence plays the quiet parts of lectures fast.")];
    } else if (page === "quality") {
      const lv = this.hlsCtl ? this.hlsCtl.levels() : [];
      body = [head("Quality"), ...(m.qualities.length > 1 ? m.qualities.map((q, i) => row(q.label, q.size ? fmt.bytes(q.size) : null, () => { this.closePanel(); this.setQuality(i); }, { radio: true, on: i === this.qi && (!lv.length || m.qualities.length > 1) })) : []),
        ...(lv.length > 1 ? [sec("Stream quality"),
          row("Automatic", null, () => { this.hlsCtl.setLevel(-1); this.flash("hd", "Automatic quality"); this.openPanel("quality"); }, { radio: true, on: this.hlsCtl.level() < 0 }),
          ...lv.slice().sort((a, b) => b.height - a.height || b.bitrate - a.bitrate).map((l) => row(l.label, null, () => { this.hlsCtl.setLevel(l.i); this.flash("hd", l.label); this.openPanel("quality"); }, { radio: true, on: this.hlsCtl.level() === l.i }))] : [])];
    } else if (page === "subs") {
      const subs = m.subs || [];
      body = [
        head("Subtitles"),
        row("Off", null, () => { this.selectSub(-1); this.openPanel("subs"); }, { radio: true, on: this.subIndex < 0 }),
        ...subs.map((s, i) => row(s.label, null, () => { this.selectSub(i); this.openPanel("subs"); }, { radio: true, on: i === this.subIndex })),
        row("Load subtitle file…", ".srt .vtt .ass", () => { this.closePanel(); this.loadSubFile(); }, { icon: "upload" }),
        row("Captions on for every video", this.prefs.get("subsAlways") ? "On" : "Off", () => { const on = !this.prefs.get("subsAlways"); this.prefs.set("subsAlways", on); if (on && this.subIndex < 0) this.autoSubs(); this.say(on ? "Captions will turn on for every video that has them" : "Captions only when you turn them on"); this.openPanel("subs"); }, { icon: "subtitles" }),
        subs.length > 1 ? row("Second subtitles", this.subIndex2 >= 0 ? subs[this.subIndex2].label : "Off", () => this.openPanel("subs2"), { icon: "subtitles", more: true }) : null,
        h("div.vp-offset", h("span.grow", "Offset"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay - 0.5), "aria-label": "Subtitles 0.5 s earlier" }, "−0.5"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay - 0.1), "aria-label": "Subtitles 0.1 s earlier" }, "−0.1"),
          h("span.vp-val", (this.subDelay > 0 ? "+" : "") + this.subDelay.toFixed(1) + "s"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay + 0.1), "aria-label": "Subtitles 0.1 s later" }, "+0.1"),
          h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(this.subDelay + 0.5), "aria-label": "Subtitles 0.5 s later" }, "+0.5"),
          this.subDelay ? h("button.btn.sm.ghost", { type: "button", onclick: () => this.setSubDelay(0) }, "Reset") : null),
        this.cues.length ? row("Sync by ear…", "tap when you hear a line", () => this.openPanel("subsync"), { icon: "timer", more: true }) : null,
        row("Subtitle style", null, () => this.openPanel("substyle"), { icon: "textsize", more: true }),
        ...(m.subNote ? [h("p.vp-note", m.subNote)] : []),
      ];
    } else if (page === "subs2") {
      const subs = m.subs || [];
      this.panelBack = "subs";
      body = [head("Second subtitles", "subs"),
        h("p.vp-note", "Shown above the main subtitles, e.g. your own language over the one you're learning."),
        row("Off", null, () => { this.selectSub2(-1); this.openPanel("subs2"); }, { radio: true, on: this.subIndex2 < 0 }),
        ...subs.map((s, i) => i === this.subIndex ? null : row(s.label, null, () => { this.selectSub2(i); this.openPanel("subs2"); }, { radio: true, on: i === this.subIndex2 }))];
    } else if (page === "substyle") {
      const pick = (key, map, title, label = (x) => x) => [sec(title), ...Object.entries(map).map(([k, l]) => row(label(l), null, () => { this.prefs.set(key, k); this.applySubStyle(); this.openPanel("substyle"); }, { radio: true, on: (this.prefs.get(key) || "bottom") === k }))];
      const cp = captionPresetOf(this.prefs);
      body = [head("Subtitle style"),
        h("div.vp-subpreview", { dataset: { subFont: this.prefs.get("subFont") || "default", subEdge: this.prefs.get("subEdge") || "default" } }, h("span.vp-cue", "The quick brown fox")),
        sec("Presets"),
        h("div.vp-presets", CAPTION_PRESETS.map((c) => h("button.chip" + (cp === c.id ? ".on" : ""), { type: "button", "aria-pressed": String(cp === c.id), title: c.hint, onclick: () => { for (const [k, v] of Object.entries(c.set)) this.prefs.set(k, v); this.applySubStyle(); this.openPanel("substyle"); } }, c.label))),
        ...pick("subSize", SUB_SIZES, "Size"), ...pick("subColor", SUB_COLORS, "Colour", (l) => l[0]), ...pick("subBg", SUB_BGS, "Background"),
        ...pick("subFont", SUB_FONTS, "Font"), ...pick("subEdge", SUB_EDGES, "Edge"), ...pick("subPos", SUB_POS, "Position")];
    } else if (page === "subsync") {
      this.panelBack = "subs";
      const choices = nextCueChoices(this.cues, this.time - this.subDelay, 4);
      body = [head("Sync by ear", "subs"),
        h("p.vp-note", "Play the video and tap a line the moment you hear it spoken. The subtitles shift to match. Current offset: " + (this.subDelay > 0 ? "+" : "") + this.subDelay.toFixed(1) + " s."),
        ...(choices.length ? choices.map((c) => row("“" + c.text.slice(0, 70) + "”", fmt.time(c.start), () => { const d = tapSyncDelay(c.start, this.time); this.setSubDelay(d); this.openPanel("subsync"); }, { icon: "subtitles" }))
          : [h("p.vp-note", "No upcoming lines. Go back a little and try again.")]),
        row("Refresh lines", null, () => this.openPanel("subsync"), { icon: "refresh" }),
        this.subDelay ? row("Reset offset", null, () => { this.setSubDelay(0); this.openPanel("subsync"); }, { icon: "close" }) : null].filter(Boolean);
    } else if (page === "audio") {
      const native = this.nativeAudio();
      if (m.audio && m.audio.length > 1) {
        body = [head("Audio track"), ...m.audio.map((a) => row(a.label, null, () => { this.closePanel(); a.select(); }, { radio: true, on: !!a.on }))];
      } else if (native.length > 1) {
        body = [head("Audio track"), ...native.map((t, i) => row(t.label || t.language || "Track " + (i + 1), null, () => { native.forEach((x, j) => { x.enabled = j === i; }); this.openPanel("audio"); }, { radio: true, on: t.enabled }))];
      } else {
        body = [head("Audio track"), h("p.vp-note", m.audioNote || "This video has a single audio track, or your browser doesn't let web pages switch audio tracks (only a few browsers do). Videos from your media server can switch tracks through the server.")];
      }
    } else if (page === "sound") {
      const ok = this.canProcessAudio();
      body = [head("Sound"),
        ok ? null : h("p.vp-note", "This video's host doesn't allow web pages to process its sound, so boost and night mode can't work here. They work for your own videos, downloads, Wikimedia Commons, NASA, PeerTube and your media server."),
        slider("Volume boost", 1, 3, 0.05, this.boost, pct, (x) => { this.boost = x; this.applyAudio(); }),
        row("Night mode", this.night ? "On" : "Off", () => { this.setNight(!this.night); this.openPanel("sound"); }, { icon: "moon" }),
        h("p.vp-note", "Night mode evens out the volume: quiet dialogue gets louder, explosions quieter."),
        row("Normalise loudness", this.norm ? "On" : "Off", () => { this.setNorm(!this.norm); this.openPanel("sound"); }, { icon: "equalizer" }),
        row("Mono audio", this.prefs.get("mono") ? "On" : "Off", () => { this.setMono(!this.prefs.get("mono")); this.openPanel("sound"); }, { icon: "audiotrack" }),
        h("p.vp-note", "Mixes left and right together, for one earbud or hearing on one side."),
        h("p.vp-note", "Keeps every video at a similar loudness, so you don't reach for the volume between a quiet film and a loud one."),
        row("Reset", null, () => { this.boost = 1; this.setNight(false); if (this.norm) this.setNorm(false); if (this.prefs.get("mono")) this.setMono(false); this.openPanel("sound"); }, { icon: "refresh" })].filter(Boolean);
    } else if (page === "picture") {
      const a = this.adj;
      const cur = presetOf(a);
      body = [head("Picture"),
        sec("Presets"),
        h("div.vp-presets", EQ_PRESETS.map((p) => h("button.chip" + (cur === p.id ? ".on" : ""), { type: "button", "aria-pressed": String(cur === p.id), onclick: () => { this.applyPreset(p.id); this.openPanel("picture"); } }, p.label))),
        sec("Adjust"),
        slider("Warmth (less blue light)", 0, 0.8, 0.02, a.warmth || 0, pct, (x) => this.setAdj({ warmth: x })),
        slider("Brightness", 0.3, 1.8, 0.05, a.brightness, pct, (x) => this.setAdj({ brightness: x })),
        slider("Contrast", 0.5, 2, 0.05, a.contrast, pct, (x) => this.setAdj({ contrast: x })),
        slider("Saturation", 0, 2.5, 0.05, a.saturate, pct, (x) => this.setAdj({ saturate: x })),
        slider("Hue", -180, 180, 5, a.hue, (x) => Math.round(x) + "°", (x) => this.setAdj({ hue: x })),
        slider("Zoom", 1, 3, 0.05, a.zoom, pct, (x) => this.setAdj({ zoom: x }, true)),
        row("Fill the screen (crop)", a.fill ? "On" : "Off", () => { this.setAdj({ fill: !a.fill }, true); this.openPanel("picture"); }, { icon: "fullscreen" }),
        row("Rotate 90°", a.rotate ? a.rotate + "°" : "0°", () => { this.setAdj({ rotate: (a.rotate + 90) % 360 }, true); this.openPanel("picture"); }, { icon: "refresh" }),
        row("Flip horizontally", a.flipH ? "On" : "Off", () => { this.setAdj({ flipH: !a.flipH }, true); this.openPanel("picture"); }, { icon: "flip" }),
        row("Flip vertically", a.flipV ? "On" : "Off", () => { this.setAdj({ flipV: !a.flipV }, true); this.openPanel("picture"); }, { icon: "flip" }),
        row("Reset picture", null, () => { this.resetAdj(); this.openPanel("picture"); }, { icon: "refresh" })];
    } else if (page === "chapters") {
      const ch = this.chapters;
      const cur = chapterIndex(ch, this.time);
      body = [head("Chapters & markers"),
        ...ch.map((c, i) => h("div.vp-chrow" + (i === cur ? ".on" : ""),
          h("button.vp-row", { type: "button", onclick: () => { this.seekTo(c.start); this.closePanel(); } }, vi(c.marker ? "bookmark" : "movie"), h("span.grow", c.title), h("span.vp-val", fmt.time(c.start))),
          c.marker ? btn("close", "Delete marker", () => { this.o.marks.removeMarker(m.key, c.start); this.drawTicks(); this.openPanel("chapters"); }, "sm") : null)),
        ch.length ? null : h("p.vp-note", "No chapters for this video. Add your own markers to jump back to favourite moments."),
        this.o.marks ? row("Add marker at " + fmt.time(this.time), null, () => { this.addMarker(); this.openPanel("chapters"); }, { icon: "add" }) : null,
        this.o.marks ? row("Load chapters file…", ".vtt .txt ffmetadata", () => { this.closePanel(); this.loadChapterFile(); }, { icon: "upload" }) : null,
        ch.length ? row("Save chapters (WebVTT)", null, () => { this.closePanel(); this.saveChapterFile(); }, { icon: "download" }) : null,
        this.o.onMarksFile ? row("Share markers & intro (file)…", null, () => { this.closePanel(); this.o.onMarksFile(); }, { icon: "share" }) : null].filter(Boolean);
    } else if (page === "ab") {
      const ab = this.ab;
      body = [head("A–B loop"),
        h("p.vp-note", "Repeat a section: set the start (A) and the end (B). Key: b."),
        row("Set A (start) here", ab && ab.a != null ? fmt.time(ab.a) : null, () => { this.ab = { a: this.time, b: ab && ab.b > this.time ? ab.b : null }; this.abPasses = 0; this.drawTicks(); this.openPanel("ab"); }, { icon: "flag" }),
        row("Set B (end) here", ab && ab.b != null ? fmt.time(ab.b) : null, () => { if (!ab || ab.a == null || this.time <= ab.a) { this.flash("warning", "Set A first, then B later in the video.", 2000); return; } this.ab = { a: ab.a, b: this.time }; this.abPasses = 0; this.drawTicks(); this.openPanel("ab"); }, { icon: "flag" }),
        ab && ab.a != null ? this.nudgeRow("A", "a") : null,
        ab && ab.b != null ? this.nudgeRow("B", "b") : null,
        sec("Repeats"),
        h("div.vp-presets", AB_COUNTS.map((n) => h("button.chip" + ((+this.prefs.get("abCount") || 0) === n ? ".on" : ""), { type: "button", "aria-pressed": String((+this.prefs.get("abCount") || 0) === n), onclick: () => { this.prefs.set("abCount", n); this.abPasses = 0; this.openPanel("ab"); } }, n ? n + "×" : "Forever"))),
        sec("Pause between repeats"),
        h("div.vp-presets", AB_GAPS.map((n) => h("button.chip" + ((+this.prefs.get("abGap") || 0) === n ? ".on" : ""), { type: "button", "aria-pressed": String((+this.prefs.get("abGap") || 0) === n), onclick: () => { this.prefs.set("abGap", n); this.openPanel("ab"); } }, n ? n + " s" : "None"))),
        h("p.vp-note", "A pause after each repeat gives you time to say the line yourself (shadowing)."),
        ab && ab.b != null && this.o.onClip && this.canClip() ? row("Clip this section…", null, () => { this.closePanel(); this.o.onClip(ab.a); }, { icon: "movie" }) : null,
        ab ? row("Clear loop", null, () => { this.ab = null; this.abPasses = 0; this.drawTicks(); this.openPanel("ab"); }, { icon: "close" }) : null].filter(Boolean);
    } else if (page === "intro") {
      const im = this.introMarks() || {};
      body = [head("Skip intro"),
        h("p.vp-note", `Mark where the opening titles end once; every episode of ${m.seriesLabel || "this series"} then shows a “Skip intro” button.`),
        row("Intro starts here", im.start ? fmt.time(im.start) : "0:00", () => { this.setIntro({ start: this.time }); this.openPanel("intro"); }, { icon: "flag" }),
        row("Intro ends here", im.end ? fmt.time(im.end) : "Not set", () => { this.setIntro({ end: this.time }); this.openPanel("intro"); }, { icon: "flag" }),
        row("Skip automatically", this.prefs.get("autoSkipIntro") ? "On" : "Off", () => { this.prefs.set("autoSkipIntro", !this.prefs.get("autoSkipIntro")); this.openPanel("intro"); }, { icon: "next" }),
        im.end || im.start ? row("Clear intro marks", null, () => { this.setIntro(null); this.openPanel("intro"); }, { icon: "close" }) : null].filter(Boolean);
    } else if (page === "quick") {
      // Round 9: captions & audio in one short list (Shift+C).
      const hasSubs = !!(m.subs && m.subs.length);
      const au = audioChoices(m.audio, this.nativeAudio());
      const pickAudio = (i) => {
        if (au.kind === "media") { this.closePanel(); m.audio[i].select(); return; }
        const n = this.nativeAudio(); n.forEach((x, j) => { x.enabled = j === i; }); this.openPanel("quick");
      };
      body = [head("Captions & audio"),
        sec("Captions"),
        row("Captions", hasSubs ? (this.subIndex >= 0 ? m.subs[this.subIndex].label || "On" : "Off") : "None for this video", () => { this.toggleSubs(); this.openPanel("quick"); }, { icon: "subtitles" }),
        hasSubs && m.subs.length > 1 ? row("Caption language", null, () => this.openPanel("subs"), { icon: "subtitles", more: true }) : null,
        !hasSubs ? row("Load a caption file…", null, () => { this.closePanel(); this.loadSubFile(); }, { icon: "upload" }) : null,
        row("Bigger captions", sizeLabel(this.prefs.get("subSize")), () => { this.subSizeStep(1); this.openPanel("quick"); }, { icon: "add" }),
        row("Smaller captions", null, () => { this.subSizeStep(-1); this.openPanel("quick"); }, { icon: "remove" }),
        row("Position", SUB_POS[this.prefs.get("subPos") || "bottom"], () => { this.prefs.set("subPos", nextSubPos(this.prefs.get("subPos"))); this.applySubStyle(); this.openPanel("quick"); }, { icon: "textsize" }),
        row("Background", SUB_BGS[this.prefs.get("subBg")] || SUB_BGS.semi, () => { this.prefs.set("subBg", nextSubBg(this.prefs.get("subBg"))); this.applySubStyle(); this.openPanel("quick"); }, { icon: "contrast" }),
        row("More caption styles…", null, () => this.openPanel("substyle"), { icon: "textsize", more: true }),
        sec("Audio"),
        ...(au.list.length ? au.list.map((a, i) => row(a.label + (isDescribedTrack(a.label) ? " (audio description)" : ""), null, () => pickAudio(i), { radio: true, on: a.on })) : [h("p.vp-note", "One audio track. Described versions, where a source has them, show up here.")]),
        this.o.onCompanion ? row("Sign language / audio description video…", this._companion ? "On" : null, () => { this.closePanel(); this.o.onCompanion(); }, { icon: "pip" }) : null,
        row("Clearer dialogue (night mode)", this.night ? "On" : "Off", () => { this.setNight(!this.night); this.openPanel("quick"); }, { icon: "moon" }),
        row("Mono audio", this.prefs.get("mono") ? "On" : "Off", () => { this.setMono(!this.prefs.get("mono")); this.openPanel("quick"); }, { icon: "audiotrack" }),
        row("Normalise loudness", this.norm ? "On" : "Off", () => { this.setNorm(!this.norm); this.openPanel("quick"); }, { icon: "equalizer" }),
      ].filter(Boolean);
    } else if (page === "sleep") {
      body = [head("Sleep timer"),
        row("Off", null, () => { this.setSleep(0); this.openPanel("sleep"); }, { radio: true, on: !this.sleep }),
        ...SLEEP_CHOICES.map((n) => row(n + " minutes", null, () => { this.setSleep(n); this.openPanel("sleep"); }, { radio: true, on: false })),
        row("End of this video", null, () => { this.setSleep("end"); this.openPanel("sleep"); }, { radio: true, on: !!(this.sleep && this.sleep.endOfVideo) }),
        this.sleep ? h("p.vp-note", "Now: " + sleepLabel(this.sleep) + ". The sound fades out before pausing.") : null].filter(Boolean);
    }
    P.replaceChildren(...body.filter(Boolean));
    P.hidden = false;
    this.el.classList.add("panel-open");
    const list = [...P.querySelectorAll(FOCUSABLE)];
    if (refresh && focusedIdx >= 0 && list[focusedIdx]) list[focusedIdx].focus({ preventScroll: true });
    else if (!refresh) { const f = (page === "quick" && P.querySelector(".vp-row")) || P.querySelector(".vp-row.on, .vp-row, button"); f && f.focus({ preventScroll: true }); }
  }
  // −/+ buttons that move A or B by a tenth of a second or one frame.
  nudgeRow(label, which) {
    const step = (d) => { this.ab = abNudge(this.ab, which, d, this.duration); this.abPasses = 0; this.drawTicks(); this.seekTo(this.ab[which]); this.openPanel("ab"); };
    const f = 1 / (this.fps || 25);
    const b = (txt, d, aria) => h("button.btn.sm.ghost", { type: "button", "aria-label": aria, onclick: () => step(d) }, txt);
    return h("div.vp-offset", h("span.grow", label + " " + fmt.time(this.ab[which]) + "." + String(Math.floor((this.ab[which] % 1) * 10))),
      b("−0.5", -0.5, `Move ${label} half a second earlier`), b("−1f", -f, `Move ${label} one frame earlier`), b("+1f", f, `Move ${label} one frame later`), b("+0.5", 0.5, `Move ${label} half a second later`));
  }
  // Chapters from a file: WebVTT chapter tracks, SRT, FFmetadata, OGM lists or "0:00 Title" lines.
  async loadChapterFile(file) {
    if (!this.o.marks || !this.media) return;
    let f = file;
    if (!f) { const files = await pickFiles({ accept: ".vtt,.srt,.txt,.chapters,.ffmeta,.ffmetadata,.xml,text/plain,text/vtt", multiple: false }); if (!files.length) return; f = files[0]; }
    try {
      const ch = parseChapterFile(await f.text(), f.name);
      if (!ch.length) throw new Error("No chapters found in that file.");
      const own = this.o.marks.markers(this.media.key);
      this.o.marks.setMarkers(this.media.key, [...own, ...ch]);
      this.drawTicks();
      this.flash("bookmark", `Loaded ${ch.length} chapter${ch.length === 1 ? "" : "s"}`, 1800);
    } catch (e) { this.flash("warning", e.message || "That chapters file couldn't be read.", 3500); }
  }
  saveChapterFile() {
    const ch = this.chapters;
    if (!ch.length) { this.flash("warning", "No chapters to save.", 1500); return; }
    const name = (this.media.title || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) || "video";
    downloadBlob(new Blob([chaptersToVtt(ch, this.duration)], { type: "text/vtt" }), name + ".chapters.vtt");
    this.flash("download", "Chapters saved", 1400);
  }
  qualityLabel() {
    if (this.hlsCtl && this.hlsCtl.levels().length > 1) { const l = this.hlsCtl.level(); return l < 0 ? "Auto" : (this.hlsCtl.levels()[l] || {}).label || "Auto"; }
    return this.media.qualities[this.qi].label;
  }
  // Clip / GIF / poster tools read frames, so they need same-origin or CORS media.
  canClip() { return !!(this.media && !this.isLive() && (this.media.local || (this.media.cors && this.v.crossOrigin === "anonymous")) && this.media.qualities[this.qi] && this.media.qualities[this.qi].kind !== "restart"); }

  // Audio only: the picture is hidden and the screen may sleep (no wake lock);
  // MediaSession keeps lock-screen / headset controls working.
  toggleAudioOnly(on = !this.audioOnly) {
    this.audioOnly = !!on;
    this.el.classList.toggle("audio-only", this.audioOnly);
    if (this.audioOnly) { keepAwake(false, "video"); if (document.pictureInPictureElement === this.v) document.exitPictureInPicture().catch(() => {}); }
    else if (!this.v.paused) keepAwake(true, "video");
    this.flash("audiotrack", this.audioOnly ? "Audio only: the screen can turn off" : "Video back on", 1600);
  }

  // Lock overlay (watch-time limit, bedtime, "still watching?", breaks).
  lock(kind, ...content) {
    this.locked = kind;
    if (!this.v.paused) this.v.pause();
    if (document.pictureInPictureElement === this.v) document.exitPictureInPicture().catch(() => {});
    this.showOverlay("lock", ...content);
  }
  unlock() { this.locked = null; this.hideOverlayIf("lock"); }

  closePanel() {
    if (this.panel.hidden) return;
    const hadFocus = this.panel.contains(document.activeElement);
    this._panelClosedAt = Date.now(); this.panel.hidden = true; this.panelPage = ""; this.el.classList.remove("panel-open"); this.poke();
    // Focus inside the hidden menu was lost to <body>: give it back.
    if (hadFocus && !this.mini) {
      const o = this._panelOpener;
      (o && o.isConnected && this.el.contains(o) && !o.closest("[hidden]") ? o : this.el).focus({ preventScroll: true });
    }
    this._panelOpener = null;
  }
  nativeAudio() { const a = this.v.audioTracks; return a ? Array.from(a) : []; }

  /* --------------------------------------------------- display state */

  updateButtons() {
    const v = this.v;
    const playing = !v.paused && !v.ended;
    this.playBtn.innerHTML = vicon(v.ended ? "repeat" : playing ? "pause" : "play");
    this.miniPlay.innerHTML = vicon(playing ? "pause" : "play");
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
    if (this.isLive()) {
      const e = this.liveEdge();
      const behind = e != null && isFinite(e) ? Math.max(0, e - (this.v.currentTime || 0)) : 0;
      this.timeEl.textContent = behind > 8 ? "−" + fmt.time(behind) : "";
      this.timeEl.hidden = behind <= 8;
      this.liveBtn.classList.toggle("behind", behind > 8);
      if (this.media && this.media.channel && d) { const pc = clamp(t / d, 0, 1) * 100; this.played.style.width = pc + "%"; this.knob.style.left = pc + "%"; this.seek.setAttribute("aria-valuetext", fmt.time(t) + " of " + fmt.time(d) + " (live channel)"); }
      this.updateCues();
      return;
    }
    this.timeEl.hidden = false;
    const end = this.timeMode === "endsAt" && d ? endsAt(Date.now(), d - t, this.baseRate) : null;
    this.timeEl.textContent = end ? "Ends " + new Date(end).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
      : (this.timeMode === "remaining" && d ? "-" + fmt.time(d - t) : fmt.time(t)) + " / " + (d ? fmt.time(d) : "--:--");
    const p = d ? clamp(t / d, 0, 1) * 100 : 0;
    this.played.style.width = p + "%";
    this.knob.style.left = p + "%";
    // A focused slider whose value changes is read out every second by screen
    // readers. While it plays with focus on it, keep it still (except right after
    // the viewer seeks); "Say the time" (W) gives the position on demand.
    const quiet = !this.v.paused && document.activeElement === this.seek && performance.now() - Math.max(this._userShift || 0, this._ariaAt || 0) > 1500;
    if (!quiet) {
      this.seek.setAttribute("aria-valuemax", String(Math.round(d)));
      this.seek.setAttribute("aria-valuenow", String(Math.round(t)));
      this.seek.setAttribute("aria-valuetext", fmt.time(t) + " of " + fmt.time(d));
    }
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

  showTip(f) {
    const d = this.duration;
    if (!d) return;
    const t = f * d;
    this.hoverTime.textContent = fmt.time(t);
    const ch = this.chapters;
    const ci = chapterIndex(ch, t);
    this.hoverChap.textContent = ci >= 0 ? ch[ci].title : "";
    this.hoverChap.hidden = ci < 0;
    const r = this.seek.getBoundingClientRect();
    const w = this.tip.offsetWidth || 60;
    this.tip.style.left = clamp(f * r.width, w / 2, r.width - w / 2) + "px";
    this.tip.classList.add("on");
    if (this.preview) this.preview.show(t, this.hoverCanvas);
  }
  // Seek-bar thumbnails from a hidden low-quality copy (not for transcoded streams).
  setupPreview() {
    if (this.preview) { this.preview.destroy(); this.preview = null; }
    const m = this.media;
    const ok = m && this.prefs.get("seekPreview") && !device.lowEnd && !(device.tenFoot && !m.local);
    const q = m && m.qualities[this.qi];
    const usable = (x) => x && x.kind !== "restart" && !x.transcode && x.url && !/\.m3u8/i.test(x.url);
    let url = m && m.previewUrl;
    if (!url && m) { const low = m.qualities.filter(usable).sort((a, b) => (a.height || 9999) - (b.height || 9999))[0]; url = low && low.url; }
    const can = ok && url && usable(q);
    this.tip.classList.toggle("has-prev", !!can);
    if (!can) return;
    this.preview = new SeekPreview(url, this.duration || m.duration, { crossOrigin: !!m.cors });
  }

  // Polite announcement for screen readers (deduplicated within `ms`).
  say(text, ms = 700) {
    if (!text || this.destroyed) return;
    const now = performance.now();
    if (text === this._said && now - (this._saidAt || 0) < ms) return;
    this._said = text; this._saidAt = now;
    this.sr.textContent = "";
    clearTimeout(this._sayT);
    this._sayT = setTimeout(() => { this.sr.textContent = text; }, 30);
  }
  flash(iconName, text = "", ms = 900) {
    this.say(text || SAY[iconName] || "");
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
    // TV: controls hide sooner and come back on any D-pad press.
    const wait = device.tenFoot ? 4000 : 2600;
    this._idleT = setTimeout(() => {
      const focusIn = device.tenFoot && this.controls.contains(document.activeElement);
      if (!this.v.paused && this.panel.hidden && !this.overControls && this.overlay.hidden && !focusIn) this.el.classList.add("idle");
      if (focusIn && !this.v.paused && this.panel.hidden) { this.el.focus({ preventScroll: true }); this.el.classList.add("idle"); }
    }, wait);
  }
  showControls() { this.el.classList.remove("idle", "hide-ui"); this.poke(); }

  /* -------------------------------------------------------- mini mode */

  setMini(on) {
    this.mini = !!on;
    this.el.classList.toggle("mini", this.mini);
    this.closePanel();
    if (this.ambientEl) this.ambientEl.hidden = this.mini;
    if (this.mini) { this.el.removeAttribute("data-nav"); this.skipBtn.hidden = true; if (this.isFullscreen()) document.exitFullscreen().catch(() => {}); this.applyMiniGeom(); }
    else { this.el.dataset.nav = "capture"; this.el.style.removeProperty("right"); this.el.style.removeProperty("bottom"); this.el.style.removeProperty("width"); }
    this.updateButtons();
  }
  // Desktop: drag the mini-player by its top bar, resize it from the top-left corner.
  applyMiniGeom() {
    const g = this.prefs.get("miniGeom");
    if (!g || IS_TOUCH || innerWidth < 761) return;
    const w = clamp(g.w || 380, 240, Math.min(900, innerWidth - 24));
    this.el.style.width = w + "px";
    this.el.style.right = clamp(g.r ?? 16, 0, Math.max(0, innerWidth - w)) + "px";
    this.el.style.bottom = clamp(g.b ?? 16, 0, Math.max(0, innerHeight - 120)) + "px";
  }
  bindMiniDrag() {
    if (IS_TOUCH) return;
    const start = (e, mode) => {
      if (!this.mini || e.button !== 0 || innerWidth < 761) return;
      if (mode === "move" && e.target.closest("button")) return;
      e.preventDefault();
      const r = this.el.getBoundingClientRect();
      const s = { x: e.clientX, y: e.clientY, right: innerWidth - r.right, bottom: innerHeight - r.bottom, w: r.width };
      const tgt = e.currentTarget;
      tgt.setPointerCapture(e.pointerId);
      this.el.classList.add("dragging");
      const move = (ev) => {
        const dx = ev.clientX - s.x, dy = ev.clientY - s.y;
        if (mode === "move") {
          this.el.style.right = clamp(s.right - dx, 0, innerWidth - s.w) + "px";
          this.el.style.bottom = clamp(s.bottom - dy, 0, innerHeight - r.height) + "px";
        } else {
          this.el.style.width = clamp(s.w - dx, 240, Math.min(900, innerWidth - s.right - 8)) + "px";
        }
      };
      const up = () => {
        tgt.removeEventListener("pointermove", move); tgt.removeEventListener("pointerup", up); tgt.removeEventListener("pointercancel", up);
        this.el.classList.remove("dragging");
        const rr = this.el.getBoundingClientRect();
        this.prefs.set("miniGeom", { r: Math.round(innerWidth - rr.right), b: Math.round(innerHeight - rr.bottom), w: Math.round(rr.width) });
      };
      tgt.addEventListener("pointermove", move); tgt.addEventListener("pointerup", up); tgt.addEventListener("pointercancel", up);
    };
    this.miniBar.addEventListener("pointerdown", (e) => start(e, "move"));
    this.miniResize.addEventListener("pointerdown", (e) => start(e, "resize"));
    this.miniBar.title = "Drag to move";
  }

  /* ------------------------------------------------------- overlays */

  showOverlay(kind, ...content) {
    this.overlay.dataset.kind = kind;
    this.overlay.replaceChildren(h("div.vp-card", ...content));
    this.overlay.hidden = false;
    this.el.classList.add("has-overlay");
    this.showControls();
    const head = this.overlay.querySelector("h3");
    if (head) this.say(head.textContent + (this.overlay.querySelector("p") ? ". " + this.overlay.querySelector("p").textContent : ""), 0);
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
      h("div.vp-upnext-label", autoplay ? h("span", next.queued ? "From your queue in " : "Up next in ", count, "s") : next.queued ? "Next in your queue" : "Up next"),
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
        // Hold while a dialog, menu or the tour is open, or the tab is hidden:
        // it used to switch videos underneath an open dialog.
        if (this.destroyed) { clearInterval(this._countT); return; }
        if (upNextHeld(document)) { count.parentElement && count.parentElement.classList.add("held"); return; }
        count.parentElement && count.parentElement.classList.remove("held");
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
    // A host that doesn't actually send CORS headers: retry without crossOrigin
    // (sound processing and screenshots are then unavailable for this video).
    if (v.crossOrigin && (code === 2 || code === 4) && !this._corsRetry) {
      this._corsRetry = true;
      this.media.cors = false;
      if (this.fx && this.fx.active) { this.fx.close(); this.makeVideo(); this.updateButtons(); }
      this.tried.delete(this.qi);
      this.setSource(this.qi, at, true);
      return;
    }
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
  // Element fullscreen where allowed; phones (and anything that refuses the
  // element) falls back to the video's own fullscreen player, which shows our
  // subtitles through a native text track.
  async toggleFullscreen() {
    const el = this.el, v = this.v;
    const native = () => { if (!v.webkitEnterFullscreen) return false; if (!v.readyState) { this.flash("warning", "Start the video first, then go fullscreen.", 2000); return true; } this.syncNativeTrack(); v.webkitEnterFullscreen(); return true; };
    try {
      if (v.webkitDisplayingFullscreen && v.webkitExitFullscreen) { v.webkitExitFullscreen(); return; }
      if (this.isFullscreen()) {
        await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen());
      } else if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: "hide" });
        this.lockLandscape();
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      } else if (!native()) {
        this.flash("warning", "Fullscreen isn't available here.", 2000);
      }
    } catch (e) { if (!native()) this.flash("warning", "Fullscreen isn't available here.", 2000); }
  }
  async lockLandscape() {
    if (!IS_TOUCH || !screen.orientation || !screen.orientation.lock) return;
    const v = this.v;
    if (v.videoWidth && v.videoHeight && v.videoHeight > v.videoWidth) return;
    try { await screen.orientation.lock("landscape"); } catch {}
  }
  async togglePiP() {
    const v = this.v;
    if (document.pictureInPictureElement !== v && v.readyState < 1) { this.flash("warning", "Start the video first, then pop it out.", 2000); return; }
    if (this.audioOnly && document.pictureInPictureElement !== v) this.toggleAudioOnly(false);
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
  // Cast: Remote Playback API (TV sticks and speakers the browser knows about),
  // else the Presentation API with this video's link (opens it on the screen).
  async cast() {
    const v = this.v;
    const q = this.media && this.media.qualities[this.qi];
    const local = q && /^blob:/.test(v.currentSrc || q.url || "");
    try {
      if (v.webkitShowPlaybackTargetPicker && !v.remote) { v.webkitShowPlaybackTargetPicker(); return; }
      if (v.remote && v.remote.prompt && !local) {
        if (v.disableRemotePlayback) v.disableRemotePlayback = false;
        await v.remote.prompt();
        return;
      }
      if (typeof window.PresentationRequest === "function" && this.media.castUrl) {
        const req = new PresentationRequest([this.media.castUrl(this.time)]);
        await req.start();
        this.pause();
        this.flash("cast", "Opened on the other screen", 2500);
        return;
      }
      this.flash("warning", local ? "Your own files can't be cast from the browser. Use your browser's “Cast tab” instead." : "Casting isn't supported by this browser. Try another browser, or your browser's own “Cast…” menu.", 4000);
    } catch (e) {
      if (e && e.name === "NotAllowedError") return; // user closed the picker
      this.flash("warning", e && e.name === "NotFoundError" ? "No cast devices found on your network." : "Couldn't start casting: " + (e.message || e), 3500);
    }
  }
  async screenshot() {
    const v = this.v;
    if (!v.videoWidth) { this.flash("warning", "Nothing to capture yet.", 1500); return; }
    try {
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      const ctx = c.getContext("2d");
      const f = filterCSS(this.adj);
      if (f !== "none" && "filter" in ctx) ctx.filter = f;
      ctx.drawImage(v, 0, 0);
      const blob = await new Promise((res, rej) => { try { c.toBlob((b) => b ? res(b) : rej(new Error("empty")), "image/png"); } catch (e) { rej(e); } });
      const name = (this.media.title || "video").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 60) + " " + fmt.time(this.time).replace(/:/g, "-") + ".png";
      downloadBlob(blob, name);
      this.flash("camera", "Screenshot saved");
    } catch (e) {
      this.flash("warning", "This video's host doesn't allow screenshots from web pages (no CORS). Screenshots work for your own videos, downloads, Commons, NASA and PeerTube.", 4500);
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
    // A TV remote / keyboard media key can reach both the page (remote.js) and
    // the media session: whichever comes second within half a second is ignored.
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f && ((d) => { const now = performance.now(); if (now - (this._remoteAt || 0) < 500) return; this._msAt = now; f(d); })); } catch {} };
    set("play", () => this.play());
    set("pause", () => this.pause());
    set("stop", () => this.pause());
    set("seekbackward", (d) => this.skip(-(d.seekOffset || 10)));
    set("seekforward", (d) => this.skip(d.seekOffset || 10));
    set("seekto", (d) => { if (d.seekTime != null) this.seekTo(d.seekTime); });
    set("previoustrack", m.hasPrev ? () => this.o.onPrev && this.o.onPrev() : null);
    set("nexttrack", m.hasNext ? () => this.o.onNext && this.o.onNext() : null);
    // The browser's automatic picture-in-picture (when the tab is hidden while playing).
    set("enterpictureinpicture", this.prefs.get("autoPiP") ? () => { if (!this.audioOnly) this.v.requestPictureInPicture().then(() => { this._autoPip = true; }).catch(() => {}); } : null);
  }
  mediaSessionPosition() {
    if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    const d = this.duration;
    if (!d || !isFinite(d)) return;
    try { navigator.mediaSession.setPositionState({ duration: d, playbackRate: this.v.playbackRate || 1, position: clamp(this.time, 0, d) }); } catch {}
  }

  /* ------------------------------------------ stats for nerds & ambient */

  toggleStats(on = !this.statsOn) {
    this.statsOn = !!on;
    this.statsEl.hidden = !this.statsOn;
    if (this.statsOn) this.drawStats(true);
    this.flash("stats", this.statsOn ? "Stats for nerds" : "Stats hidden", 900);
  }
  drawStats(force = false) {
    const now = performance.now();
    if (!force && now - (this._statsT || 0) < 500) return;
    this._statsT = now;
    const v = this.v, m = this.media || {}, q = (m.qualities || [])[this.qi] || {};
    let buf = 0;
    for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime && v.currentTime <= v.buffered.end(i)) buf = v.buffered.end(i) - v.currentTime;
    const pq = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
    let host = "";
    try { host = /^blob:/.test(v.currentSrc) ? "this device" : new URL(v.currentSrc || q.url || "").hostname; } catch {}
    const lv = this.hlsCtl && this.hlsCtl.levels ? this.hlsCtl.levels() : [];
    const cur = this.hlsCtl && this.hlsCtl.level ? lv[this.hlsCtl.level()] : null;
    const rows = [
      ["Video", v.videoWidth ? `${v.videoWidth}×${v.videoHeight}` + (this.fps ? ` @ ${this.fps} fps` : "") : "—"],
      ["Viewport", `${this.el.clientWidth}×${this.el.clientHeight} · ×${(devicePixelRatio || 1).toFixed(2)}`],
      ["Version", q.label || "—"],
      ["Type", (q.mime || (q.kind === "hls" ? "HLS" : "")) + (this.hlsCtl ? " (hls.js)" : "") || "—"],
      cur ? ["Stream level", cur.label + (cur.bitrate ? ` · ${Math.round(cur.bitrate / 1000)} kbps` : "")] : null,
      ["Frames", pq ? `${pq.droppedVideoFrames} dropped of ${pq.totalVideoFrames}` : "—"],
      ["Buffer", buf.toFixed(1) + " s"],
      ["Speed", v.playbackRate + "×"],
      ["Volume", Math.round(v.volume * 100) + "%" + (v.muted ? " (muted)" : "") + (this.boost > 1 ? ` · boost ${Math.round(this.boost * 100)}%` : "")],
      ["Network", ["empty", "idle", "loading", "no source"][v.networkState] + " · ready " + v.readyState],
      ["From", host || "—"],
      ["CORS", m.cors && v.crossOrigin ? "yes (screenshots, sound processing)" : "no"],
    ].filter(Boolean);
    this.statsEl.replaceChildren(h("button.vp-stats-x", { type: "button", "aria-label": "Close stats", onclick: () => this.toggleStats(false) }, "×"),
      ...rows.map(([k, val]) => h("div", h("b", k), h("span", val))));
  }

  // Ambient glow (Ambilight style): a tiny, blurred copy of the picture behind
  // the player. Drawing a video onto a visible canvas works for every source.
  setAmbient(on, save = false) {
    if (save) { this.prefs.set("ambient", !!on); this.flash("contrast", on ? "Ambient glow on" : "Ambient glow off"); }
    if (!on) { this.ambient = false; if (this.ambientEl) { this.ambientEl.remove(); this.ambientEl = null; } return; }
    this.ambient = true;
    if (!this.ambientEl) { this.ambientEl = h("canvas.vp-ambient", { width: 32, height: 18, "aria-hidden": "true" }); this._ambCtx = this.ambientEl.getContext("2d"); }
    this.placeAmbient();
    this.tickAmbient(true);
  }
  placeAmbient() {
    if (!this.ambientEl || !this.el.parentNode || this.mini) return;
    if (this.ambientEl.nextSibling !== this.el) this.el.before(this.ambientEl);
    this.ambientEl.hidden = false;
  }
  tickAmbient(force = false) {
    const now = performance.now();
    if (!force && now - (this._ambT || 0) < 200) return;
    this._ambT = now;
    if (!this.ambientEl || this.mini || !this.v.videoWidth || this.audioOnly) return;
    if (this.ambientEl.nextSibling !== this.el) this.placeAmbient();
    try { this._ambCtx.drawImage(this.v, 0, 0, 32, 18); } catch {}
  }

  destroy() {
    if (this.destroyed) return;
    this.flushWatch();
    this.destroyed = true;
    LIVE.delete(this);
    clearTimeout(this._sayT); clearTimeout(this._sayTimeT);
    if (this._afterMeta) { this.v.removeEventListener("loadedmetadata", this._afterMeta); this._afterMeta = null; }
    if (this.media && this.v.getAttribute("src")) this.o.onProgress && this.o.onProgress(this.time, this.duration, true, true);
    clearInterval(this._countT); clearTimeout(this._idleT); clearTimeout(this._osdT); cancelAnimationFrame(this._raf); clearInterval(this._sleepFade);
    clearTimeout(this._abGapT); clearTimeout(this._shT); if (this.silence) clearInterval(this.silence.timer);
    if (this._speedSaveT) { clearTimeout(this._speedSaveT); if (this.media && this.prefs.get("rememberSpeed") && this.o.onSpeed) this.o.onSpeed(this.media, this.baseRate, +this.prefs.get("speed") || 1); }
    document.removeEventListener("fullscreenchange", this.onFs);
    document.removeEventListener("webkitfullscreenchange", this.onFs);
    document.removeEventListener("visibilitychange", this.onVis);
    this.destroyHls();
    if (this.isFullscreen()) { try { document.exitFullscreen(); } catch {} }
    if (document.pictureInPictureElement === this.v) { try { document.exitPictureInPicture(); } catch {} }
    this.v.pause();
    this.v.removeAttribute("src");
    try { this.v.load(); } catch {}
    if (this.preview) this.preview.destroy();
    if (this.fx) this.fx.close();
    this.setAmbient(false);
    keepAwake(false, "video");
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.metadata = null; } catch {}
      for (const a of ["play", "pause", "stop", "seekbackward", "seekforward", "seekto", "previoustrack", "nexttrack", "enterpictureinpicture"]) { try { navigator.mediaSession.setActionHandler(a, null); } catch {} }
    }
    this.el.remove();
    dispatchEvent(new CustomEvent("fv:player-destroy", { detail: this }));
  }
}

function rangeFillLocal(input) {
  const set = () => input.style.setProperty("--pct", ((+input.value - (+input.min || 0)) / ((+input.max || 1) - (+input.min || 0))) * 100 + "%");
  input.addEventListener("input", set);
  input.addEventListener("change", set);
  set();
}
