// Study Mix audio engine (Web Audio, all on this device):
//
//   voice (reader.output) -> voiceGain ------------------------------+
//   bed (rain | brown | pad | your songs) -> bedGain -> duck -+        |
//                                                              v        v
//                                                            master -> cap -> MediaStream -> hidden <audio>
//
// * duck: a gain that follows the voice level (analyser on the voice bus), so the music dips while the voice
//   speaks and returns a moment after. With system voices (no audio node) it follows the reader's state instead.
// * master: carries the sleep-timer fade, scheduled on the audio clock (keeps running in a background tab).
// * the hidden <audio> plays the MediaStream: that is what makes Chrome show lock-screen controls and keep a
//   background tab alive. If it can't play, the cap connects straight to the speakers.
import { fillBrown, fillRain, PAD_CHORDS, makeDucker, duckGain, rms, sleepGain, fadeMs } from "./studymix-logic.js";

const clamp01 = (x) => Math.min(1, Math.max(0, Number.isFinite(+x) ? +x : 0));

export function createEngine({ capNow = () => 1, onSongEnded = () => {} } = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  const ctx = new AC({ latencyHint: "playback" });
  const master = ctx.createGain(), bedHold = ctx.createGain(), breakGain = ctx.createGain(), cap = ctx.createGain(), voiceGain = ctx.createGain(), bedGain = ctx.createGain(), duck = ctx.createGain(), analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  voiceGain.connect(master); voiceGain.connect(analyser);
  bedGain.connect(duck); duck.connect(bedHold); bedHold.connect(master); breakGain.connect(master); // song breaks skip the bed's volume and the ducking
  master.connect(cap);
  cap.gain.value = capNow();
  let el = null, viaStream = false;
  try {
    const msd = ctx.createMediaStreamDestination();
    cap.connect(msd);
    el = new Audio();
    el.srcObject = msd.stream;
    viaStream = true;
  } catch { cap.connect(ctx.destination); }

  // Direct mode (streams without CORS): the element's own volume does what bedGain, duck, master, hold and cap do.
  let directEl = null, directIv = 0, musicTarget = 1, capTarget = capNow(), duckCur = 1;
  const ducker = makeDucker();
  let duckAmt = "medium", voiceActive = () => false, hasVoiceNode = true, tick = null, duckedNow = false;
  const block = new Float32Array(analyser.fftSize);
  function update() {
    let level = 0;
    if (hasVoiceNode) { analyser.getFloatTimeDomainData(block); level = rms(block); }
    else if (voiceActive()) level = 1;
    const d = ducker.update(level, performance.now());
    if (d !== duckedNow || d) { duckedNow = d; const t = d ? duckGain(duckAmt) : 1; duck.gain.setTargetAtTime(t, ctx.currentTime, d ? 0.12 : 0.6); }
  }

  const applyDirect = () => {
    if (!directEl) return;
    const t = duckedNow ? duckGain(duckAmt) : 1;
    duckCur += (t - duckCur) * (t < duckCur ? 0.4 : 0.12);
    if (Math.abs(t - duckCur) < 0.003) duckCur = t;
    try { directEl.volume = clamp01(musicTarget * duckCur * capTarget * master.gain.value * bedHold.gain.value); } catch {}
  };
  const setDirect = (el) => {
    directEl = el; clearInterval(directIv); directIv = 0;
    if (el) { duckCur = duckedNow ? duckGain(duckAmt) : 1; applyDirect(); directIv = setInterval(applyDirect, 60); }
  };

  /* -------- beds */
  let bed = null; // { kind, stop(), songs? }
  const noiseBed = (fill, level = 1) => {
    const sr = ctx.sampleRate, len = Math.floor(sr * 8), buf = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) fill(buf.getChannelData(c), sr);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); g.gain.value = level;
    src.connect(g); g.connect(bedGain); src.start();
    return { stop() { try { src.stop(); } catch {} try { g.disconnect(); } catch {} } };
  };
  const padBed = ({ slow = false } = {}) => {
    const out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = slow ? 650 : 900; lp.Q.value = 0.4;
    out.gain.value = 0.22; lp.connect(out); out.connect(bedGain);
    const oscs = [];
    PAD_CHORDS[0].forEach((f, i) => {
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
        o.type = i < 2 ? "sine" : "triangle"; o.frequency.value = f; o.detune.value = det;
        g.gain.value = 0.12;
        lfo.frequency.value = (slow ? 0.025 : 0.05) + Math.random() * (slow ? 0.07 : 0.12); lg.gain.value = 0.06; lfo.connect(lg); lg.connect(g.gain);
        o.connect(g); g.connect(lp); o.start(); lfo.start();
        oscs.push({ o, lfo, i });
      }
    });
    let k = 0;
    const iv = setInterval(() => { k = (k + 1) % PAD_CHORDS.length; for (const x of oscs) x.o.frequency.setTargetAtTime(PAD_CHORDS[k][x.i], ctx.currentTime, slow ? 7 : 4); }, slow ? 34000 : 22000);
    return { stop() { clearInterval(iv); for (const x of oscs) { try { x.o.stop(); x.lfo.stop(); } catch {} } try { out.disconnect(); } catch {} } };
  };
  // Songs: one hidden <audio> through the bed gain, next song when one ends.
  const songBed = (next) => {
    const a = new Audio();
    a.crossOrigin = "anonymous"; a.preload = "auto";
    let node = null, url = null, stopped = false;
    try { node = ctx.createMediaElementSource(a); node.connect(bedGain); } catch {}
    const api = {
      async play(file) {
        if (stopped) return;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(file); a.src = url;
        try { await a.play(); } catch {}
      },
      pause() { try { a.pause(); } catch {} }, resume() { return a.play().catch(() => {}); },
      get playing() { return !a.paused && !a.ended; },
      stop() { stopped = true; try { a.pause(); a.removeAttribute("src"); a.load(); } catch {} if (url) URL.revokeObjectURL(url); try { node && node.disconnect(); } catch {} },
    };
    a.addEventListener("ended", () => { if (!stopped) next(); });
    a.addEventListener("error", () => { if (!stopped && url) next(); });
    return api;
  };

  // A live station or a queue of tracks from the network, through the same bed gain as songs (MediaElementSource,
  // crossOrigin "anonymous"). A server without CORS headers either fails to load that way or, worse, would play into
  // WebAudio as silence: both are detected and the stream then plays on a plain element whose volume we set
  // ourselves ("direct" mode: music volume, ducking, sleep fade, volume cap and song-break hold all applied there).
  // `nextItem(failedPrev)` -> Promise<{ url, title, live }|null>; `onItem(item, mode)` when audio actually starts.
  const directHosts = new Set();
  const streamBed = (nextItem, onItem) => {
    let a = null, node = null, tap = null, mode = null, stopped = false, gen = 0, stall = 0, probe = 0, cur = null;
    const hostOf = (u) => { try { return new URL(u).host; } catch { return ""; } };
    const teardown = () => {
      clearTimeout(stall); clearInterval(probe);
      if (a) { a.onplaying = a.onerror = a.onended = null; try { a.pause(); a.removeAttribute("src"); a.load(); } catch {} }
      try { node && node.disconnect(); } catch {} try { tap && tap.disconnect(); } catch {}
      a = node = tap = null; mode = null; setDirect(null);
    };
    const advance = async (failedPrev) => { const n = await nextItem(failedPrev); if (n && !stopped) open(n, directHosts.has(hostOf(n.url)) ? "direct" : "wa"); else if (!stopped) teardown(); };
    const open = (item, how, fromCors = false) => {
      teardown(); if (stopped) return;
      cur = item; const my = ++gen, el = new Audio();
      a = el; el.preload = "auto";
      if (how === "wa") {
        el.crossOrigin = "anonymous";
        try { node = ctx.createMediaElementSource(el); node.connect(bedGain); tap = ctx.createAnalyser(); tap.fftSize = 512; node.connect(tap); }
        catch { how = "direct"; el.removeAttribute("crossorigin"); node = null; tap = null; }
      }
      mode = how; if (how === "direct") setDirect(el);
      const broken = () => { if (my !== gen) return; if (how === "wa") open(item, "direct", true); else advance(true); };
      el.onerror = broken;
      el.onended = () => { if (my === gen) advance(item.live); };
      el.onplaying = () => {
        if (my !== gen) return;
        clearTimeout(stall);
        if (how === "direct" && fromCors) directHosts.add(hostOf(item.url));
        onItem && onItem(item, mode);
        if (how === "wa" && tap && !probe) { // silent although it plays: CORS-less audio through WebAudio
          const buf = new Float32Array(tap.fftSize); let quiet = 0, n = 0;
          probe = setInterval(() => {
            if (my !== gen || !a) { clearInterval(probe); probe = 0; return; }
            if (a.paused || ctx.state !== "running" || a.currentTime < 0.5) return;
            tap.getFloatTimeDomainData(buf); let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i]));
            quiet = m === 0 ? quiet + 1 : 0; n++;
            if (quiet >= 6) { clearInterval(probe); probe = 0; open(item, "direct", true); } else if (n > 40 || quiet === 0 && n > 6) { clearInterval(probe); probe = 0; }
          }, 400);
        }
      };
      stall = setTimeout(broken, 15000);
      el.src = item.url;
      el.play().catch((e) => { if (e && e.name === "NotAllowedError") clearTimeout(stall); });
    };
    return {
      start() { advance(false); },
      pause() { clearTimeout(stall); if (a) try { a.pause(); } catch {} },
      resume() { if (!a || !a.paused) return; if (cur && cur.live) open(cur, mode === "direct" ? "direct" : "wa"); else a.play().catch(() => {}); },
      stop() { stopped = true; teardown(); },
      get mode() { return mode; }, get time() { return a ? a.currentTime : 0; }, get item() { return cur; },
    };
  };

  // A song break: one of your songs at full volume (not the bed's volume, never ducked), resolves when it ends.
  let brk = null;
  const breakSong = (file) => new Promise((resolve) => {
    if (!brk) {
      const a = new Audio(); a.crossOrigin = "anonymous"; a.preload = "auto";
      let node = null; try { node = ctx.createMediaElementSource(a); node.connect(breakGain); } catch {}
      brk = { a, url: null, done: null };
    }
    const b = brk;
    if (b.done) b.done("stopped");
    if (b.url) URL.revokeObjectURL(b.url);
    b.url = URL.createObjectURL(file);
    const fin = (why) => { if (b.done !== fin) return; b.done = null; b.a.removeEventListener("ended", onEnd); b.a.removeEventListener("error", onErr); try { b.a.pause(); } catch {} resolve(why); };
    const onEnd = () => fin("ended"), onErr = () => fin("error");
    b.done = fin;
    b.a.addEventListener("ended", onEnd); b.a.addEventListener("error", onErr);
    b.a.src = b.url;
    b.a.play().catch(() => fin("error"));
  });

  const api = {
    ctx, voiceGain, get voiceVol() { return voiceGain.gain.value; }, get musicVol() { return bedGain.gain.value; }, get duckGain() { return duck.gain.value; },
    get bedLevel() { return directEl ? directEl.volume : bedGain.gain.value * duck.gain.value; }, get bedMode() { return bed && bed.stream ? bed.stream.mode : null; }, get bedTime() { return bed && bed.stream ? bed.stream.time : 0; }, get ducked() { return duckedNow; }, get viaStream() { return viaStream; },
    get bedKind() { return bed ? bed.kind : "none"; }, get bedSongs() { return bed && bed.songs ? bed.songs : null; },
    async resume() { if (ctx.state === "suspended") await ctx.resume().catch(() => {}); if (el && el.paused) { try { await el.play(); } catch { try { cap.disconnect(); cap.connect(ctx.destination); viaStream = false; } catch {} } } },
    setVoiceVolume(v) { voiceGain.gain.setTargetAtTime(clamp01(v), ctx.currentTime, 0.03); },
    setMusicVolume(v) { musicTarget = clamp01(v); bedGain.gain.setTargetAtTime(musicTarget, ctx.currentTime, 0.03); applyDirect(); },
    setDuck(id) { duckAmt = id; },
    setCap(v) { capTarget = v; cap.gain.setTargetAtTime(v, ctx.currentTime, 0.03); applyDirect(); },
    /** Voice routing for the ducker: neural voices have an audio node; system voices follow `active()`. */
    watchVoice({ hasNode, active }) { hasVoiceNode = !!hasNode; voiceActive = active || (() => false); if (!tick) tick = setInterval(update, 60); },
    stopBed() { if (bed) { try { bed.stop(); } catch {} bed = null; } },
    /** kind: rain | brown | pad | songs. For songs, `pickSong()` -> Promise<File|null> is called for each next song. */
    setBed(kind, { pickSong, nextItem, onItem } = {}) {
      api.stopBed();
      if (kind === "rain") bed = { kind, ...noiseBed((d, sr) => fillRain(d, sr)) };
      else if (kind === "brown") bed = { kind, ...noiseBed((d) => fillBrown(d)) };
      else if (kind === "pad") bed = { kind, ...padBed() };
      else if (kind === "drift") { const pad = padBed({ slow: true }), rain = noiseBed((d, sr) => fillRain(d, sr), 0.3); bed = { kind, stop() { pad.stop(); rain.stop(); } }; }
      else if (kind === "songs" && pickSong) {
        const sb = songBed(async () => { const f = await pickSong(); if (f) { await sb.play(f); onSongEnded(f); } });
        bed = { kind, ...sb, songs: true };
        pickSong().then((f) => f && sb.play(f));
      } else if ((kind === "radio" || kind === "audius") && nextItem) {
        const sb = streamBed(nextItem, onItem);
        bed = { kind, stream: sb, stop: sb.stop, pause: sb.pause, resume: sb.resume }; sb.start();
      }
    },
    /** Silence the bed (a song break is playing) or bring it back. */
    holdBed(on) { bedHold.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.15); },
    playBreakSong: breakSong,
    stopBreakSong() { if (brk && brk.done) brk.done("stopped"); },
    pauseBreakSong() { if (brk) try { brk.a.pause(); } catch {} },
    resumeBreakSong() { if (brk && brk.done) brk.a.play().catch(() => {}); },
    get bedHeld() { return bedHold.gain.value < 0.5; }, get breakVol() { return breakGain.gain.value; },
    get breakPlaying() { return !!(brk && brk.done && !brk.a.paused); },
    pauseBed() { if (bed && bed.pause) bed.pause(); },
    resumeBed() { if (bed && bed.resume) bed.resume(); },
    /** Sleep timer: fade the master to silence over the last `fade` ms before `deadlineMs`. Returns a cancel function. */
    scheduleSleep(deadlineMs, fade = fadeMs(Math.max(0.1, (deadlineMs - Date.now()) / 60000))) {
      const now = ctx.currentTime, left = (deadlineMs - Date.now()) / 1000, f = fade / 1000;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      const startIn = Math.max(0, left - f), span = Math.max(0.05, Math.min(left, f));
      // cosine fade as a value curve, so it sounds even; starts mid-fade if the timer is shorter than the fade
      const n = 64, curve = new Float32Array(n);
      for (let i = 0; i < n; i++) curve[i] = sleepGain(span * 1000 * (1 - i / (n - 1)), f * 1000);
      master.gain.setValueAtTime(curve[0], now);
      if (left > 0) master.gain.setValueCurveAtTime(curve, now + startIn, span);
      return () => { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(1, ctx.currentTime); };
    },
    get masterGain() { return master.gain.value; },
    restoreMaster() { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(1, ctx.currentTime); },
    async close() { if (tick) clearInterval(tick); tick = null; api.stopBed(); api.stopBreakSong(); if (el) { el.pause(); el.srcObject = null; } try { await ctx.close(); } catch {} },
  };
  return api;
}
