// FreeMusic playback engine.
//
// Elements: two <audio crossorigin="anonymous"> elements (A/B) for songs whose
// hosts allow CORS (archive.org, local blobs). They alternate so the next song
// can be preloaded (near-gapless) and crossfaded, and both feed the Web Audio
// graph (10-band EQ + analyser) once it's needed. Radio streams and other web
// URLs usually lack CORS, so they play on a separate plain <audio> (R) that is
// never routed through Web Audio (routing it would make them silent).
// Podcast episodes also play on R (their hosts rarely allow CORS) unless
// they've been downloaded for offline use, which turns them into local blobs.
//
// Extras: volume normalisation (compressor + make-up gain), A-B repeat,
// separate speeds for music and spoken word (pitch preserved), resume and
// intro/outro skipping for podcasts and audiobooks, smart shuffle, and a
// listening log ("listen" events) for the stats screen.
//
// Also: queue undo + earlier queues, a crossfade length per queue (playlists
// can have their own), ReplayGain-style loudness levelling from on-device
// analysis (analysis.js provides the gain), CUE-sheet slices of one file
// (track.start / track.end, with seamless hand-over between slices) and
// "smart speed" for spoken word (speeds through silences).
//
// Round 8: every gain decision comes from graphmath.js (tested in Node). Gain
// changes are smoothed on the audio clock (no zipper noise or clicks), the
// crossfade is an equal-power curve scheduled on the audio clock (so it stays
// smooth in a background tab, where timers slow down), pause / resume / track
// changes fade over a few milliseconds, and a limiter + clipper sit before the
// master gain so the volume limit holds whatever EQ, ReplayGain,
// normalisation or effects add.
import { toast, clamp, shuffleArray, uid, throttle, publishSummary } from "../core/core.js";
import { dbToGain, rmsDb, smartSpeedStep } from "./audiomath.js";
import { store, emit, history, isStream, isSpoken, pageIsHttps, prefs, snapshot, positions, podPrefs, liked } from "./store.js";
import { isDownloaded, offlineURL } from "./offline.js";
import { registerClick, canHLS } from "./sources.js";
import { radioFailure, shouldReconnect, radioMessage, reconnectDelay, isHlsUrl, STALL_MS, START_TIMEOUT_MS } from "./radiomath.js";
import { localFile, artURL, fixDuration } from "./library.js";
import { autoNext, manualNext, manualPrev, shouldCrossfade, restoreSession, safeStart } from "./playlogic.js";
import { sleepFadeMul, duplicateIndexes, isSkip } from "./playmath.js";
import { eqPreamp, levelPlan, xfadeGains, fadeLengthSec, SMOOTH_TAU, MAX_RG } from "./graphmath.js";
import { buildChain, normalizeSettings, xfadeCurves, scheduleCurve } from "./graphchain.js";
import { cleanRate, cleanVolume, cleanCap, cleanEq } from "./safety.js";

export const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
export const PRESETS = {
  flat: { name: "Flat", g: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  bass: { name: "Bass boost", g: [7, 6, 5, 3, 1, 0, 0, 0, 0, 0] },
  vocal: { name: "Vocal", g: [-2, -3, -2, 1, 4, 5, 4, 2, 0, -1] },
  rock: { name: "Rock", g: [5, 4, 2, -1, -2, -1, 2, 3, 4, 4] },
  electronic: { name: "Electronic", g: [5, 4, 1, 0, -2, 2, 1, 2, 4, 5] },
  classical: { name: "Classical", g: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4] },
  treble: { name: "Treble", g: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7] },
  pop: { name: "Pop", g: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
  hiphop: { name: "Hip hop", g: [6, 5, 2, 3, -1, -1, 1, -1, 2, 3] },
  jazz: { name: "Jazz", g: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] },
  acoustic: { name: "Acoustic", g: [4, 3, 2, 1, 1, 1, 2, 3, 3, 2] },
  loudness: { name: "Loudness", g: [6, 4, 0, 0, -2, 0, -1, -4, 4, 2] },
  podcast: { name: "Podcast / spoken", g: [-6, -4, -2, 1, 3, 4, 4, 3, 1, -2] },
  night: { name: "Late night (soft bass)", g: [-4, -3, -2, 0, 1, 2, 2, 1, 0, -1] },
};

function mk(cors) {
  const a = new Audio();
  a.preload = "auto";
  if (cors) a.crossOrigin = "anonymous";
  // Changing speed keeps voices at their natural pitch.
  a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = true;
  a.setAttribute("aria-hidden", "true");
  a.style.display = "none";
  a._mul = 1;
  document.body.append(a);
  return a;
}
const A = mk(true), B = mk(true), R = mk(false);
const EL = [A, B, R];

let queue = [];   // tracks, each with a unique `qid`
let index = -1;
let orig = null;  // qids in pre-shuffle order
let shuffle = store.get("shuffle", false);
let repeat = store.get("repeat", "off"); // off | all | one
// Stored values may come from a restored backup: clamped to what the controls can set
// (a speed of "abc" or 100 would make every play() throw).
let volume = cleanVolume(store.get("volume", 0.9));
let muted = store.get("muted", false) === true;
let rate = cleanRate(store.get("rate", 1));              // music speed
let spokenRate = cleanRate(store.get("spokenRate", 1));  // podcasts + audiobooks
let ab = null;     // { a, b } A-B repeat points (seconds) for the current track
let listenAcc = 0, listenT = null; // seconds listened to the current track (stats)
let cur = null;   // element in use
let pre = null;   // { el, qid } next song preloaded on the idle element
let fading = null; // { el, t0, dur } element fading out during a crossfade
let loadTok = 0;
let pendingPos = 0;
let errors = 0;
let played = false;
let stallTimer = null;
let sleep = null, sleepTimer = null, sleepMul = 1;
let volCap = cleanCap(store.get("volumeCap", 1)); // hearing-safety volume limit (1 = none)
let queueFade = null; // crossfade seconds for this queue (null = the setting)
const fadeSec = () => (queueFade != null ? queueFade : prefs.fade);
const state = { playing: false, buffering: false };

const withQid = (t) => ({ ...snapshot(t), qid: uid() });
// Smart shuffle: random, but liked songs come up a little sooner, songs you
// just heard drift to the end, and the same artist rarely plays twice in a row.
function shuffled(list) {
  if (!prefs.smartShuffle || list.length < 3) return shuffleArray(list);
  const recent = new Map(history.tracks().slice(0, 40).map((x, i) => [x.id, i]));
  const scored = list.map((t) => {
    let s = Math.random();
    if (liked.has(t.id)) s -= 0.25;
    if (recent.has(t.id)) s += 0.6 - recent.get(t.id) * 0.01;
    return { t, s };
  }).sort((a, b) => a.s - b.s).map((x) => x.t);
  const out = [];
  const pool = scored.slice();
  while (pool.length) {
    const last = out.length ? out[out.length - 1].artist : null;
    let k = pool.findIndex((t) => !last || t.artist !== last);
    if (k < 0 || k > 6) k = 0;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}
const current = () => queue[index] || null;
const nextIndex = () => autoNext(index, queue.length, repeat);
const emitState = () => {
  emit("state", { ...state });
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = state.playing || state.buffering ? "playing" : current() ? "paused" : "none"; // buffering between songs isn't a pause
};

/* ------------------------------------------------------------- web audio */
let ctx = null, preamp, eqNodes = [], analyser, master, comp, makeup, fxIn, fxOut, limiter, clip;
// Audio effects (effects.js) plug in between fxIn and fxOut once the graph exists.
const graphHooks = [];
let fxWanted = () => false;
export const graphParts = () => (ctx ? { ctx, fxIn, fxOut } : null);
export function onGraph(fn) { graphHooks.push(fn); if (ctx) fn(graphParts()); }
export function setFxWanted(fn) { fxWanted = fn; }
const eqDefault = { enabled: false, preset: "flat", gains: PRESETS.flat.g.slice() };
let eq = cleanEq({ ...eqDefault, ...(store.get("eq", {}) || {}) }, PRESETS, eqDefault.gains.length);
const eqActive = () => eq.enabled && eq.gains.some((g) => g !== 0);

export function ensureGraph() {
  if (ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC();
    ({ preamp, eqNodes, comp, makeup, fxIn, fxOut, analyser, limiter, clip, master } = buildChain(ctx));
    master.connect(outNode || ctx.destination);
    // Per element: source → _xf (crossfade / de-click fades) → _gain (ReplayGain) → preamp.
    for (const el of [A, B]) {
      el._xf = ctx.createGain();
      el._gain = ctx.createGain();
      ctx.createMediaElementSource(el).connect(el._xf);
      el._xf.connect(el._gain);
      el._gain.connect(preamp);
      el._curveEnd = 0;
    }
    ctx.addEventListener("statechange", () => { if (ctx.state !== "running" && state.playing && cur !== R) ctx.resume().catch(() => {}); });
    applyEQ();
    applyNormalize();
    applyLevels();
    for (const f of graphHooks) { try { f(graphParts()); } catch (e) { console.warn(e); } }
    if (state.playing || ctx.state !== "running") ctx.resume().catch(() => {});
    return true;
  } catch (e) {
    console.warn("Web Audio unavailable", e);
    ctx = null;
    return false;
  }
}
function applyEQ() {
  if (!ctx) return;
  const g = eq.enabled ? eq.gains : PRESETS.flat.g;
  eqNodes.forEach((n, i) => smooth(n.gain, g[i] || 0, 0.05));
  // Headroom for the boosted bands (the whole curve's peak, overlaps included).
  smooth(preamp.gain, eqPreamp(g, true, ctx.sampleRate), 0.05);
}
function applyNormalize() {
  if (!ctx) return;
  const n = normalizeSettings(prefs.normalize);
  comp.threshold.value = n.threshold;
  comp.knee.value = n.knee;
  comp.ratio.value = n.ratio;
  smooth(makeup.gain, n.makeup, 0.05);
}
export function setNormalize(on) {
  store.set("normalize", !!on);
  if (on) ensureGraph();
  applyNormalize();
  emit("mode");
}
export const getEQ = () => ({ ...eq, gains: eq.gains.slice() });
// opts.auto: a change made by the genre EQ (genreeq.js), not by you; your own
// last choice is kept in eq.manual so it can be put back.
export function setEQ(patch, { auto = false } = {}) {
  if (!auto) { eq.auto = false; eq.manual = null; }
  else if (!eq.auto) eq.manual = { enabled: eq.enabled, preset: eq.preset, gains: eq.gains.slice() };
  eq = { ...eq, ...patch, auto };
  if (patch.preset && PRESETS[patch.preset] && !patch.gains) eq.gains = PRESETS[patch.preset].g.slice();
  eq = cleanEq(eq, PRESETS, eqDefault.gains.length);
  store.set("eq", eq);
  if (eqActive()) ensureGraph();
  applyEQ();
  emit("eq", getEQ());
}
// The analyser for the visualizer (null for radio / when Web Audio isn't available).
export function getAnalyser() {
  const t = current();
  if (!t || needsPlain(t)) return null;
  if (!ensureGraph()) return null;
  if (ctx.state !== "running" && state.playing) ctx.resume().catch(() => {});
  return analyser;
}
export const processingAvailable = () => processingFor(current());

/* ------------------------------------------------- smoothed parameters */
// Jumping a gain from one value to another mid-waveform clicks; these move it
// on the audio clock instead (setTarget with a ~12 ms time constant).
function smooth(p, v, tau = SMOOTH_TAU) {
  if (!ctx) { p.value = v; return; }
  const t = ctx.currentTime;
  try {
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t);
    else { const now = p.value; p.cancelScheduledValues(0); p.setValueAtTime(now, t); }
    p.setTargetAtTime(v, t, tau);
  } catch { try { p.value = v; } catch {} }
}
function setNow(p, v) {
  try { p.cancelScheduledValues(0); p.setValueAtTime(v, ctx.currentTime); } catch { try { p.value = v; } catch {} }
}
const inGraph = (el) => !!(ctx && el && el._xf);
const curving = (el) => inGraph(el) && ctx.currentTime < (el._curveEnd || 0);
function endCurve(el) { if (inGraph(el) && el._curveEnd) { el._curveEnd = 0; smooth(el._xf.gain, el._mul == null ? 1 : el._mul); } }

function applyLevels() {
  const lv = { volume, muted, cap: volCap, sleepMul };
  for (const el of EL) {
    const graph = inGraph(el);
    const plan = levelPlan({ ...lv, mul: el._mul, rg: el._rg || 1, graph });
    if (graph) {
      if (el.volume !== 1) el.volume = 1;
      if (!curving(el)) smooth(el._xf.gain, el._fadeIn ? 0 : clamp(el._mul == null ? 1 : el._mul, 0, 1));
      smooth(el._gain.gain, Math.min(MAX_RG, el._rg || 1));
    } else el.volume = plan.elVolume;
  }
  // Sleep-timer steps arrive every 500 ms: a slower glide hides them.
  if (ctx) smooth(master.gain, levelPlan({ ...lv, graph: true }).master, sleep && sleep.mode === "time" ? 0.15 : 0.03);
}

// "Vinyl" style speed changes: pitch follows the speed when preservesPitch is off.
let keepPitch = true;
export function setPreservePitch(on) {
  keepPitch = !!on;
  for (const el of [A, B]) el.preservesPitch = el.mozPreservesPitch = el.webkitPreservesPitch = keepPitch;
}
// The element playing right now (DJ mode pauses it; BPM detection reads its track).
export const activeElement = () => cur;
// All three media elements and the Web Audio context (output.js routes them
// to the chosen speakers / headphones).
export const mediaElements = () => EL.slice();
export const audioContext = () => ctx;
// Where the master gain goes (output.js: a MediaStream for browsers whose
// AudioContext can't pick an output device). null = the context's speakers.
let outNode = null;
export function setOutputNode(node) {
  outNode = node || null;
  if (!ctx) return;
  try { master.disconnect(); } catch {}
  master.connect(outNode || ctx.destination);
}
// For tests and the diagnostics in Settings: the live graph and every level.
export const graphDebug = () => (ctx ? { ctx, master, limiter, clip, preamp, eqNodes, analyser, elements: [A, B].map((el) => ({ xf: el._xf.gain.value, rg: el._gain.gain.value, mul: el._mul, playing: !el.paused, src: !!el.getAttribute("src") })) } : null);

/* -------------------------------------------------------------- elements */
// Only blob: URLs the player made itself (library files, downloads) are
// revoked when an element moves on. Others belong to their track (files opened
// from the OS, radio recordings) and must keep working when you go back to them.
const owned = new Set();
const own = (url) => { owned.add(url); return url; };
const revoke = (url) => { if (url && owned.delete(url)) URL.revokeObjectURL(url); };
function setSrc(el, url) {
  el._retire = 0;
  if (el._blob && el._blob !== url) revoke(el._blob);
  el._blob = url && url.startsWith("blob:") ? url : null;
  el.src = url;
}
function stopEl(el) {
  if (!el) return;
  el._retire = 0;
  el._fadeIn = false;
  if (inGraph(el)) { el._curveEnd = 0; setNow(el._xf.gain, 0); }
  el.pause();
  if (el._blob) { revoke(el._blob); el._blob = null; }
  el.removeAttribute("src");
  el._qid = null;
  el._mul = 1;
  el._rg = 1;
  el._fileId = null;
  try { el.load(); } catch {}
  if (pre && pre.el === el) pre = null;
}
// Stops an element that's still audible without a click: in the Web Audio
// graph it fades out over a few milliseconds first (plain elements just stop).
let retireTok = 0;
function retire(el) {
  if (!el) return;
  if (!inGraph(el) || el.paused || ctx.state !== "running") { stopEl(el); return; }
  const tok = ++retireTok;
  el._retire = tok;
  el._mul = 0; el._curveEnd = 0; el._fadeIn = false;
  el._qid = null;
  if (pre && pre.el === el) pre = null;
  smooth(el._xf.gain, 0, 0.006);
  setTimeout(() => { if (el._retire === tok) stopEl(el); }, 45);
}
// Played on the plain element (no Web Audio): live streams, and podcast
// episodes that aren't downloaded (their hosts rarely send CORS headers).
const needsPlain = (t) => isStream(t) || (t.kind === "podcast" && !isDownloaded(t.id));
export const processingFor = (t) => !!t && !needsPlain(t);
export const rateFor = (t) => (!t || isStream(t) ? 1 : isSpoken(t) ? spokenRate : rate);
const off0 = (t) => (t && t.start != null ? +t.start || 0 : 0);
async function srcFor(t, ask) {
  if (t.kind !== "radio" && isDownloaded(t.id)) { const u = await offlineURL(t.id); if (u) return own(u); }
  if (t.kind === "local") return own(URL.createObjectURL(await localFile(t, ask)));
  if (t.kind === "radio") {
    const u = t.src || (t.station && t.station.url_resolved) || "";
    if (isHlsUrl(u) && !canHLS()) throw new Error(radioMessage("hls", t.title));
    // http streams are blocked on https pages; try the same host over https.
    return pageIsHttps() && /^http:/i.test(u) ? u.replace(/^http:/i, "https:") : u;
  }
  return t.src;
}

async function startAt(i, { autoplay = true, at = 0, xfade = false, ask = true } = {}) {
  const t = queue[i];
  if (!t) return;
  const tok = ++loadTok;
  flushListen();
  index = i;
  ab = null;
  if (chapters.length) { chapters = []; emit("chapters", []); }
  clearTimeout(stallTimer);
  const old = cur;
  const plain = needsPlain(t);
  // Podcasts / audiobooks pick up where you left off; podcasts can skip their intro.
  if (!at && isSpoken(t)) at = positions.resumeAt(t.id);
  if (!at && t.kind === "podcast" && t.podId) at = podPrefs.get(t.podId).intro || 0;
  // Long music tracks (concerts, mixes) resume too (resume.js).
  if (!at && resumeFor && !isSpoken(t) && !isStream(t) && t.start == null) { try { at = resumeFor(t) || 0; } catch {} }
  let el, ready = false;
  // The next slice of the same CUE-sheet file just carries on playing.
  const contiguous = !plain && !at && old && old !== R && t.fileId && old._fileId === t.fileId && old.getAttribute("src") && !old.paused && Math.abs(old.currentTime - off0(t)) < 1.5;
  if (plain) el = R;
  else if (contiguous) { el = old; ready = true; }
  else if (pre && pre.qid === t.qid && pre.el._qid === t.qid && pre.el !== old) { el = pre.el; ready = true; }
  else el = old === A ? B : A;
  if (el._retire) { el._retire = 0; try { el.pause(); } catch {} }
  // A song preloaded on the other element that isn't used now (switching to
  // radio, a podcast, or jumping elsewhere) is unloaded instead of lingering.
  const stale = pre && pre.el !== el && pre.el !== old && !(fading && fading.el === pre.el) ? pre.el : null;
  pre = null;
  if (stale) stopEl(stale);
  if (fading && (fading.el === el || !xfade)) { if (fading.el === el) stopEl(fading.el); else retire(fading.el); fading = null; }
  if (old && old !== el) { if (xfade && !plain) startFade(old, el); else retire(old); }
  if (contiguous) el._qid = t.qid;
  cur = el;
  played = false;
  el._mul = xfade ? 0 : 1;
  // Graph elements fade in over a few ms once sound starts (no onset click);
  // a crossfade has its own curve instead.
  el._fadeIn = !xfade && !contiguous && inGraph(el);
  if (el._fadeIn) { el._curveEnd = 0; setNow(el._xf.gain, 0); }
  state.buffering = autoplay;
  state.playing = false;
  emit("track", t);
  emitState();
  updateMediaSession();
  save();
  if (!ready || (el === old && !contiguous)) {
    let url;
    try { url = await srcFor(t, ask); }
    catch (e) {
      if (tok !== loadTok) return;
      return failed(t, e.message || "Couldn't open this song.", e.code === "permission");
    }
    if (tok !== loadTok) { revoke(url); return; }
    if (!url) return failed(t, `"${t.title}" has no playable address.`);
    el._upgraded = t.kind === "radio" && url !== (t.src || "");
    setSrc(el, url);
    el._qid = t.qid;
    el._fileId = t.fileId || null;
  }
  el._end = t.end != null ? +t.end : null;
  el._cueEnd = false;
  // Silence at the start / end of a song is skipped when that setting is on (trim.js).
  if (trimFor && t.start == null && !isSpoken(t) && !plain && !contiguous) {
    const tr = await Promise.race([Promise.resolve().then(() => trimFor(t)).catch(() => null), new Promise((r) => setTimeout(() => r(null), 250))]);
    if (tok !== loadTok) return;
    if (tr) {
      if (tr.end != null) el._end = tr.end;
      if (!at && tr.start > 0) at = tr.start;
    }
  }
  el.defaultPlaybackRate = el.playbackRate = rateFor(t);
  applyRG(el, t, tok);
  if (el !== R) el.preservesPitch = el.mozPreservesPitch = el.webkitPreservesPitch = isSpoken(t) ? true : keepPitch;
  el._outro = false;
  applyLevels();
  const absAt = (at || 0) + off0(t);
  if (absAt > 0 && !isStream(t) && !contiguous) seekWhenReady(el, absAt);
  if (t.kind === "radio" && t.uuid) registerClick(t.uuid);
  if (!rc || rc.qid !== t.qid) cancelReconnect();
  if (isStream(t)) stallTimer = setTimeout(() => {
    if (cur !== el || current() !== t || state.playing || !state.buffering) return;
    if (t.kind === "radio") radioTrouble(t, { stalled: true }); else failed(t, `"${t.title}" isn't responding.`);
  }, START_TIMEOUT_MS);
  if (autoplay) {
    await doPlay();
    // A CUE slice that carried on in the same element gets no new "playing" event.
    if (contiguous && cur === el && !el.paused && tok === loadTok) { state.playing = true; state.buffering = false; played = true; history.add(t); emitState(); positionState(); }
  } else { state.buffering = false; emitState(); }
}
function seekWhenReady(el, at) {
  const go = () => { try { el.currentTime = at; } catch {} };
  if (el.readyState >= 1) go(); else el.addEventListener("loadedmetadata", go, { once: true });
}
async function doPlay() {
  if (!cur) return;
  const t0 = current();
  pauseTok++; // cancels a pause that is still fading out
  if (cur !== R && (eqActive() || prefs.normalize || fxWanted() || (t0 && isSpoken(t0) && ssOn()))) ensureGraph();
  if (ctx && cur !== R && ctx.state !== "running") ctx.resume().catch(() => {});
  if (inGraph(cur) && !curving(cur)) {
    if (!cur.paused) { cur._fadeIn = false; smooth(cur._xf.gain, clamp(cur._mul, 0, 1), 0.008); }
    else if (cur.readyState >= 2 && cur.currentTime > 0.05) { cur._fadeIn = true; setNow(cur._xf.gain, 0); } // resume: fade in from silence
  }
  const el = cur;
  try {
    await el.play();
    // Play during a pause's fade-out: the element never stopped, so no "playing" event comes.
    if (el === cur && !el.paused && !state.playing && el.readyState >= 3) { state.playing = true; state.buffering = false; emitState(); positionState(); }
  }
  catch (e) {
    if (e.name === "NotAllowedError") { state.playing = false; state.buffering = false; emitState(); }
    // AbortError: a newer load replaced this one. NotSupportedError: the error event handles it.
  }
}

// Crossfade: the old song fades out over the rest of its length (in real
// time, so at 2× speed it takes half as long) while the new one fades in,
// on an equal-power curve. In the Web Audio graph both curves are scheduled
// on the audio clock (smooth even when a background tab slows timers down);
// on plain elements the volume follows the same curve in small steps.
function startFade(el, into) {
  const d = (el._end != null ? el._end : el.duration) - el.currentTime;
  const dur = fadeLengthSec(d, el.playbackRate || 1, fadeSec());
  fading = { el, into, t0: performance.now(), dur: dur * 1000, curve: inGraph(el) };
  if (fading.curve) {
    const { outC, inC } = xfadeCurves();
    const t = ctx.currentTime + 0.01;
    for (const [e, c] of [[el, outC], [into, inC]]) {
      if (!inGraph(e)) continue;
      try { scheduleCurve(e._xf.gain, c, t, dur); e._curveEnd = t + dur + 0.02; e._fadeIn = false; }
      catch { e._curveEnd = 0; }
    }
  }
  fadeStep();
  fadeTimer();
}
function fadeTimer() { if (fading) setTimeout(() => { fadeStep(); fadeTimer(); }, 60); }
// One step of the crossfade (timer, and timeupdate of either element, which
// keep coming in background tabs).
function fadeStep() {
  if (!fading) return;
  const k = clamp((performance.now() - fading.t0) / fading.dur, 0, 1);
  const g = xfadeGains(k);
  fading.el._mul = g.out;
  if (cur && cur !== fading.el) cur._mul = Math.max(cur._mul, g.in);
  if (!fading.curve) applyLevels();
  if (k >= 1 || fading.el.ended || fading.el.paused && k > 0.2) {
    stopEl(fading.el);
    fading = null;
    if (cur) { cur._mul = 1; endCurve(cur); applyLevels(); }
  }
}
// Ends a crossfade early (pause, seek, another song): the old song goes
// quietly, the new one glides up to full level.
function finishFade() {
  if (!fading) return;
  const f = fading;
  fading = null;
  retire(f.el);
  if (cur && cur !== f.el) { cur._mul = 1; endCurve(cur); applyLevels(); }
}

async function preloadNext() {
  const ni = nextIndex();
  if (ni < 0 || ni === index) return;
  const t = queue[ni];
  if (needsPlain(t) || (pre && pre.qid === t.qid)) return;
  const el = cur === A ? B : A;
  if (fading && fading.el === el) return;
  const tok = loadTok;
  pre = { qid: t.qid, el };
  try {
    const url = await srcFor(t, false);
    if (tok !== loadTok || !pre || pre.qid !== t.qid) { revoke(url); return; }
    setSrc(el, url);
    el._qid = t.qid;
    el._fileId = t.fileId || null;
    el._mul = 1;
    el.preload = "auto";
    el.load();
  } catch { pre = null; }
}

/* ---------------------------------------------------------------- events */
const saveSoon = throttle(() => save(), 5000);
for (const el of EL) {
  el.addEventListener("playing", () => {
    if (el !== cur) return;
    if (el._fadeIn && inGraph(el)) { el._fadeIn = false; if (!curving(el)) smooth(el._xf.gain, clamp(el._mul, 0, 1), 0.01); }
    clearTimeout(stallTimer);
    state.playing = true; state.buffering = false; errors = 0;
    if (!played) { played = true; const t = current(); if (t) history.add(t); }
    if (rc && current() && rc.qid === current().qid) { if (rc.attempt > 0 || rc.waitOnline) toast(`Reconnected to "${current().title}".`, { id: "radio-net", ms: 2500 }); cancelReconnect(); }
    emitState();
    positionState();
  });
  el.addEventListener("pause", () => { if (el !== cur) return; state.playing = false; emitState(); save(); savePos(true); flushListen(); });
  el.addEventListener("waiting", () => {
    if (el !== cur) return;
    state.buffering = true; emitState();
    // A live stream that stops mid-play (network trouble) gets reconnected
    // instead of buffering forever.
    const t = current();
    if (t && t.kind === "radio" && played) { clearTimeout(stallTimer); stallTimer = setTimeout(() => { if (cur === el && current() === t && state.buffering && !state.playing) radioTrouble(t, { stalled: true }); }, STALL_MS); }
  });
  el.addEventListener("canplay", () => { if (el !== cur || !state.buffering || el.paused) return; state.buffering = false; emitState(); });
  el.addEventListener("timeupdate", () => { if (fading && (el === fading.el || el === fading.into)) fadeStep(); if (el === cur) onTime(); });
  el.addEventListener("durationchange", () => {
    if (el !== cur) return;
    const t = current();
    if (t && t.start == null && isFinite(el.duration) && el.duration > 0 && Math.abs((t.duration || 0) - el.duration) > 1) { t.duration = el.duration; if (t.kind === "local") fixDuration(t.id, el.duration); emit("queue"); }
    emit("time", times());
    positionState();
  });
  el.addEventListener("ratechange", () => { if (el === cur) positionState(); });
  el.addEventListener("seeked", () => { if (el === cur) positionState(); });
  el.addEventListener("ended", () => { if (el === cur) onEnded(); });
  el.addEventListener("error", () => {
    if (el === cur && el.getAttribute("src")) onError(el);
    else if (pre && pre.el === el) pre = null;
  });
}

export function times() {
  const el = cur;
  if (!el || !el.getAttribute("src")) { const t = current(); return { time: pendingPos || 0, duration: t && !isStream(t) ? t.duration || 0 : Infinity, live: !!t && t.kind === "radio" }; }
  const t = current();
  const live = !!t && t.kind === "radio" || !isFinite(el.duration);
  if (t && t.start != null && !live) {
    const o = off0(t), end = t.end != null ? +t.end : el.duration;
    return { time: clamp(el.currentTime - o, 0, Math.max(0, end - o)), duration: Math.max(0, end - o), live: false };
  }
  return { time: el.currentTime, duration: live ? Infinity : el.duration || (t && t.duration) || 0, live };
}

function onTime() {
  const t = current();
  if (!t) return;
  emit("time", times());
  saveSoon();
  if (isStream(t)) return;
  const el = cur;
  if (!isFinite(el.duration)) return;
  // CUE slices end before the file does.
  if (el._end != null && el.currentTime >= el._end - 0.05 && !el._cueEnd) { el._cueEnd = true; onEnded(); return; }
  const end = el._end != null ? el._end : el.duration, d = end - off0(t), rem = end - el.currentTime;
  // A-B repeat: jump back to A whenever B is reached.
  if (ab && ab.b != null && el.currentTime >= ab.b) { try { el.currentTime = ab.a; } catch {} emit("abloop", abInfo()); return; }
  if (isSpoken(t)) {
    savePos();
    // Skip the outro: treat the episode as finished that many seconds early.
    const outro = t.kind === "podcast" && t.podId ? podPrefs.get(t.podId).outro : 0;
    if (outro > 0 && d > outro + 60 && rem <= outro && !el._outro) { el._outro = true; onEnded(); return; }
  }
  const ni0 = nextIndex();
  const sameFile = t.fileId && ni0 >= 0 && queue[ni0] && queue[ni0].fileId === t.fileId;
  if (el.currentTime - off0(t) > 3 && (rem < 45 || el.currentTime - off0(t) > d / 2) && !sameFile) preloadNext();
  const ni = nextIndex();
  if (shouldCrossfade({ fade: fadeSec(), spoken: isSpoken(t), plain: cur === R, fading: !!fading, sameFile, duration: d, remaining: rem, repeat,
    sleepTrack: !!(sleep && (sleep.mode === "track" || (sleep.mode === "songs" && sleep.left <= 1))), paused: el.paused, abLoop: !!(ab && ab.b != null),
    nextOk: ni >= 0 && ni !== index && !needsPlain(queue[ni]) && !isSpoken(queue[ni]) })) { sleepSongEnded(); startAt(ni, { xfade: true, ask: false }); }
}
// Remember the spot in podcasts / audiobooks (at most every 5 s unless forced).
let posAt = 0;
function savePos(force) {
  const t = current();
  if (!t || !isSpoken(t) || !cur || cur._qid !== t.qid) return;
  const now = Date.now();
  if (!force && now - posAt < 5000) return;
  posAt = now;
  const d = isFinite(cur.duration) ? cur.duration : t.duration || 0;
  if (cur.currentTime > 1) positions.set(t.id, cur.currentTime, d);
}
/* ------------------------------------------------------- listening log */
// Counts real listening time per track; stats.js records it on "listen".
setInterval(() => {
  if (!state.playing || !current()) { listenT = null; return; }
  const now = performance.now();
  if (listenT != null) listenAcc += Math.min(10, (now - listenT) / 1000);
  listenT = now;
  // Long listens (radio, podcasts) are logged in 2-minute chunks so nothing is lost on close.
  if (listenAcc >= 120) flushListen();
}, 2000);
let listenQid = null; // the queue entry already logged once (later chunks are continuations)
function flushListen() {
  const t = current();
  if (listenT != null && state.playing) listenAcc += Math.min(10, (performance.now() - listenT) / 1000);
  listenT = state.playing ? performance.now() : null;
  if (t && listenAcc >= 5) {
    emit("listen", { track: snapshot(t), sec: Math.round(listenAcc), cont: listenQid === t.qid });
    listenQid = t.qid;
  }
  listenAcc = 0;
}

function onEnded() {
  const t = current();
  if (t && isSpoken(t)) { positions.markDone(t.id); flushListen(); }
  if ((sleep && sleep.mode === "track") || sleepSongEnded()) {
    setSleep(null);
    state.playing = false; emitState();
    toast("Sleep timer: playback stopped.");
    return;
  }
  if (t && t.kind === "radio") { radioTrouble(t, { ended: true }); return; }
  if (repeat === "one") { cur.currentTime = off0(t); cur._cueEnd = false; doPlay(); return; }
  const ni = nextIndex();
  if (ni >= 0) startAt(ni, { ask: false });
  else {
    // End of the queue: rewind so Play (now, or after a reload) starts the
    // song again instead of jumping to its very end and stopping at once.
    state.playing = false; state.buffering = false;
    try { if (cur) { cur.pause(); cur.currentTime = off0(t); cur._cueEnd = false; } } catch {}
    pendingPos = 0; emitState(); save(); positionState();
    if (sleep && sleep.mode === "queue") setSleep(null);
    emit("queueend");
  }
}

function onError(el) {
  const t = current();
  if (!t) return;
  const code = el.error ? el.error.code : 0;
  if (t.kind === "radio") { radioTrouble(t, { code, upgraded: el._upgraded }); return; }
  let msg;
  if (code === 4) msg = `"${t.title}" is in a format this browser can't play.`;
  else msg = navigator.onLine === false && t.kind !== "local" ? "You're offline. Songs from your library still play." : `Couldn't play "${t.title}".`;
  failed(t, msg);
}

/* ------------------------------------------------- live radio trouble */
// Dead links and unsupported streams move on (or stop) with a clear reason;
// a station that was playing and lost the connection is retried with
// back-off (1 s … 30 s), and right away when the device comes back online.
let rc = null; // { qid, attempt, timer, waitOnline }
function cancelReconnect() { if (rc) clearTimeout(rc.timer); rc = null; }
function radioTrouble(t, info = {}) {
  clearTimeout(stallTimer);
  const src = cur ? cur.getAttribute("src") || "" : "";
  const kind = radioFailure({ ...info, online: navigator.onLine, played: played || !!(rc && rc.qid === t.qid), hls: isHlsUrl(src), canHls: canHLS() });
  if (!shouldReconnect(kind)) { cancelReconnect(); failed(t, radioMessage(kind, t.title)); return; }
  if (!rc || rc.qid !== t.qid) rc = { qid: t.qid, attempt: 0, timer: 0, waitOnline: false };
  clearTimeout(rc.timer);
  state.playing = false; state.buffering = true; emitState();
  if (navigator.onLine === false) { rc.waitOnline = true; toast(radioMessage("offline", t.title), { id: "radio-net", ms: 8000 }); return; }
  const delay = reconnectDelay(rc.attempt);
  if (delay == null) {
    cancelReconnect();
    state.buffering = false; emitState();
    toast(radioMessage("gaveup", t.title), { id: "radio-net", ms: 10000 });
    return;
  }
  if (rc.attempt === 0) toast(radioMessage("dropped", t.title), { id: "radio-net", ms: 6000 });
  rc.attempt++;
  const r = rc;
  r.timer = setTimeout(() => { if (rc === r && current() === t) reloadLive(t); }, delay);
}
function reloadLive(t) {
  if (cur !== R || current() !== t) return;
  const src = R.getAttribute("src");
  if (!src) { startAt(index, { ask: false }); return; }
  state.buffering = true; emitState();
  R.src = src; // a fresh connection at the live edge
  clearTimeout(stallTimer);
  stallTimer = setTimeout(() => { if (current() === t && !state.playing && state.buffering) radioTrouble(t, { stalled: true }); }, START_TIMEOUT_MS);
  doPlay();
}
addEventListener("online", () => {
  const t = current();
  if (rc && rc.waitOnline && t && t.qid === rc.qid) { rc.waitOnline = false; rc.attempt = 0; reloadLive(t); }
});
addEventListener("offline", () => {
  const t = current();
  if (t && t.kind === "radio" && (state.playing || state.buffering)) toast(radioMessage("offline", t.title), { id: "radio-net", ms: 8000 });
});

function failed(t, msg, permission = false) {
  clearTimeout(stallTimer);
  state.playing = false; state.buffering = false;
  emitState();
  errors++;
  const ni = nextIndex();
  const canSkip = !permission && (t.kind === "radio" ? prefs.autoSkip : true) && ni >= 0 && ni !== index && errors < Math.min(queue.length, 10);
  if (permission) toast(msg, { action: "Allow", onAction: () => startAt(index, { ask: true }), ms: 10000 });
  else toast(msg + (canSkip ? " Skipping to the next one." : ""));
  if (canSkip) setTimeout(() => { if (current() === t) startAt(nextIndex(), { ask: false }); }, 1400);
}

/* --------------------------------------------------------- media session */
const iconURL = () => new URL("icon-512.png", location.href).href;
const ART_SIZES = [96, 128, 192, 256, 384, 512];
// Lock screens / car displays pick the size they like best, so offer several.
// Apple podcast art (mzstatic) can be asked for at any size; others are one image.
function artworkList(art) {
  if (!art) return [{ src: new URL("icon-192.png", location.href).href, sizes: "192x192", type: "image/png" }, { src: iconURL(), sizes: "512x512", type: "image/png" }];
  if (/mzstatic\.com\/.+\/\d+x\d+[a-z]*\.(jpg|png|webp)$/i.test(art)) return ART_SIZES.map((n) => ({ src: art.replace(/\/\d+x\d+([a-z]*)\.(jpg|png|webp)$/i, `/${n}x${n}$1.$2`), sizes: `${n}x${n}` }));
  const type = /\.png(\?|$)/i.test(art) ? "image/png" : /^blob:/.test(art) ? undefined : "image/jpeg";
  return ART_SIZES.map((n) => ({ src: art, sizes: `${n}x${n}`, ...(type ? { type } : {}) }));
}
// Chapter marks (podcast chapters, audiobook bookmarks): shown on lock screens
// that support MediaMetadata.chapterInfo, and used by next/previous for spoken word.
let chapters = []; // [{ t: seconds, title }]
export function setChapters(list, forId) {
  const t = current();
  if (forId && (!t || t.id !== forId)) return;
  chapters = (list || []).filter((c) => isFinite(c.t)).sort((a, b) => a.t - b.t);
  emit("chapters", chapters.slice());
  updateMediaSession();
}
export const getChapters = () => chapters.slice();
export function chapterAt(time = times().time) { let i = -1; chapters.forEach((c, k) => { if (c.t <= time + 0.5) i = k; }); return i; }
export function skipChapter(dir) {
  if (!chapters.length) return false;
  const i = chapterAt();
  const now = times().time;
  if (dir < 0 && i >= 0 && now - chapters[i].t > 4) { seek(chapters[i].t); return true; }
  const c = chapters[i + (dir < 0 ? -1 : 1)];
  if (!c) return false;
  seek(c.t);
  return true;
}
async function updateMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const t = current();
  if (!t) { navigator.mediaSession.metadata = null; return; }
  let art = t.art || "";
  if (!art && t.artId) art = (await artURL(t.artId)) || "";
  if (current() !== t) return;
  try {
    const md = {
      title: t.title || "", artist: t.artist || "", album: t.kind === "radio" ? "Live radio · FreeMusic" : t.album || "",
      artwork: artworkList(art),
    };
    if (chapters.length && typeof MediaMetadata !== "undefined" && "chapterInfo" in MediaMetadata.prototype) {
      md.chapterInfo = chapters.map((c) => ({ title: c.title || "Chapter", startTime: c.t, artwork: artworkList(art).slice(-1) }));
    }
    navigator.mediaSession.metadata = new MediaMetadata(md);
  } catch {}
  const seekable = !isStream(t);
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  // seekTime is in the track's own time (a CUE slice starts at 0), like seek().
  set("seekto", seekable ? (d) => { if (d.seekTime != null && isFinite(d.seekTime)) seek(d.seekTime); } : null);
  const sp = isSpoken(t);
  set("seekbackward", seekable ? (d) => seekBy(-(d.seekOffset || (sp ? 15 : 10))) : null);
  set("seekforward", seekable ? (d) => seekBy(d.seekOffset || (sp ? 30 : 10)) : null);
}
function positionState() {
  if (!("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
  const { time, duration } = times();
  try {
    if (isFinite(duration) && duration > 0) navigator.mediaSession.setPositionState({ duration, playbackRate: cur ? cur.playbackRate || 1 : 1, position: clamp(time, 0, duration) });
    else navigator.mediaSession.setPositionState();
  } catch {}
}
// One entry point for hardware / lock-screen / TV-remote media keys. Some
// systems deliver the same key press both as a Media Session action and as a
// keydown event; acting twice would pause and resume at once (or skip two
// songs), so a repeat of the same kind within 350 ms is ignored.
const keyAt = {};
export function mediaKey(action) {
  const kind = /^(play|pause|toggle|stop)$/.test(action) ? "pp" : action;
  const now = performance.now();
  if (now - (keyAt[kind] || -1e9) < 350) return false;
  keyAt[kind] = now;
  if (action === "play") play();
  else if (action === "pause" || action === "stop") pause();
  else if (action === "toggle") toggle();
  // With chapter marks, spoken word skips between chapters first.
  else if (action === "next") { if (!(isSpoken(current()) && skipChapter(1))) next(); }
  else if (action === "prev") { if (!(isSpoken(current()) && skipChapter(-1))) prev(); }
  return true;
}
if ("mediaSession" in navigator) {
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
  set("play", () => mediaKey("play"));
  set("pause", () => mediaKey("pause"));
  set("stop", () => mediaKey("stop"));
  set("previoustrack", () => mediaKey("prev"));
  set("nexttrack", () => mediaKey("next"));
}

/* ----------------------------------------------------------- persistence */
function save() {
  const t = current();
  pendingPos = cur && cur.getAttribute("src") && t && !isStream(t) && cur._qid === t.qid ? times().time : pendingPos;
  store.set("session", { queue: queue.map((q) => ({ ...snapshot(q), qid: q.qid })), index, pos: t && !isStream(t) ? pendingPos : 0, orig, fade: queueFade });
  publishListening(t);
}
// The hub's Today strip (core/intents.js publishSummary): what's playing or
// was last played, as title + artist (or "Live radio"). Text only.
function publishListening(t) {
  try {
    if (!t || typeof t.title !== "string" || !t.title) return;
    const kind = t.kind === "radio" || t.kind === "url" ? "Live radio" : t.kind === "podcast" ? "Podcast" : t.kind === "book" ? "Audiobook" : "";
    publishSummary("music", [{ title: t.title, sub: [typeof t.artist === "string" ? t.artist : "", kind].filter(Boolean).join(" · "), route: "#/now" }]);
  } catch {}
}
addEventListener("pagehide", () => { save(); savePos(true); flushListen(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });

export function restore() {
  // Files opened from the OS (blob: URLs) don't survive a reload.
  const r = restoreSession(store.get("session"), uid);
  if (!r) return;
  ({ queue, index, orig } = r);
  queueFade = r.fade;
  pendingPos = r.pos;
  emit("queue");
  emit("track", current());
  emit("time", times());
  emitState(); // lock screens show "paused" with the restored song
  updateMediaSession();
}

/* ------------------------------------------------------------ public API */
export function play() {
  const t = current();
  if (!t) return;
  if (!cur || !cur.getAttribute("src") || cur._qid !== t.qid) return startAt(index, { at: pendingPos });
  if (cur === R && t.kind === "radio" && (cur.paused || rc)) {
    cancelReconnect();
    // Resume live radio at the live edge instead of a stale buffer.
    state.buffering = true; emitState();
    const src = cur.getAttribute("src");
    cur.src = src;
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => { if (current() === t && !state.playing && state.buffering) failed(t, `"${t.title}" isn't responding.`); }, 20000);
  }
  return doPlay();
}
// In the Web Audio graph a pause fades out over ~25 ms before the element
// stops (no pop); Play during that time just fades back in.
let pauseTok = 0;
export function pause() {
  finishFade();
  if (rc) { cancelReconnect(); clearTimeout(stallTimer); }
  const el = cur;
  if (el && inGraph(el) && !el.paused && ctx.state === "running") {
    const tok = ++pauseTok;
    smooth(el._xf.gain, 0, 0.006);
    setTimeout(() => { if (tok === pauseTok && cur === el) el.pause(); }, 30);
  } else if (el) el.pause();
  state.playing = false; state.buffering = false; emitState();
  if (el) { save(); savePos(true); flushListen(); }
}
export const toggle = () => (state.playing || state.buffering ? pause() : play());
export function next() {
  if (!queue.length) return;
  const t0 = current();
  if (t0 && !isStream(t0) && !isSpoken(t0) && cur && cur._qid === t0.qid) {
    const { time, duration } = times();
    if (isSkip(time, duration)) emit("skip", { track: snapshot(t0), time, duration });
  }
  const ni = manualNext(index, queue.length, repeat);
  if (ni < 0) { toast("That was the last song in the queue."); return; }
  startAt(ni, { autoplay: true });
}
export function prev() {
  if (!queue.length) return;
  const t = current();
  if (cur && t && !isStream(t) && times().time > 3) { seek(0); return; }
  const pi = manualPrev(index, queue.length, repeat);
  if (pi === index && t && !isStream(t)) { seek(0); return; }
  startAt(pi, { autoplay: true });
}
export function seek(sec) {
  const t = current();
  if (!t || isStream(t)) return;
  if (!cur || !cur.getAttribute("src") || cur._qid !== t.qid) { pendingPos = Math.max(0, sec); emit("time", times()); return; }
  // Seeking while the previous song is still fading out: finish the fade now,
  // so the old song doesn't keep playing over the spot you jumped to.
  if (fading && fading.el !== cur) finishFade();
  const o = off0(t);
  const d = t.end != null ? +t.end : isFinite(cur.duration) ? cur.duration : o + (t.duration || 0);
  try { cur.currentTime = clamp(sec + o, o, Math.max(o, d - 0.25)); cur._cueEnd = false; } catch {}
  emit("time", times());
  positionState();
}
export const seekBy = (d) => seek(times().time + d);

// opts.shuffle true/false also switches shuffle mode; keepOrder plays in list
// order without touching the mode (used for radio station lists).
export function setQueue(tracks, start = 0, { shuffle: sh, autoplay = true, keepOrder = false, at = 0, fade } = {}) {
  if (!tracks.length) return;
  remember("Play something else");
  archiveQueue();
  queueFade = typeof fade === "number" ? fade : null;
  const q = tracks.filter(Boolean).map(withQid);
  if (!q.length) return;
  start = safeStart(start, q.length);
  const useShuffle = keepOrder ? false : sh != null ? sh : shuffle;
  if (sh != null && sh !== shuffle) { shuffle = sh; store.set("shuffle", shuffle); emit("mode"); }
  if (useShuffle) {
    orig = q.map((x) => x.qid);
    const first = sh === true && start === 0 ? q[(Math.random() * q.length) | 0] : q[start];
    queue = [first, ...shuffled(q.filter((x) => x !== first))];
    index = 0;
  } else { orig = null; queue = q; index = clamp(start, 0, q.length - 1); }
  pendingPos = 0;
  errors = 0;
  emit("queue");
  startAt(index, { autoplay, at });
}
export function playNext(tracks) {
  if (!queue.length) return setQueue(tracks);
  remember("Play next");
  const q = tracks.map(withQid);
  queue.splice(index + 1, 0, ...q);
  if (orig) { const at = orig.indexOf(current().qid); orig.splice(at + 1, 0, ...q.map((x) => x.qid)); }
  emit("queue"); save();
  toast(tracks.length === 1 ? `"${tracks[0].title}" will play next.` : `${tracks.length} songs will play next.`);
}
export function addToQueue(tracks) {
  if (!queue.length) return setQueue(tracks);
  remember("Add to queue");
  const q = tracks.map(withQid);
  queue.push(...q);
  if (orig) orig.push(...q.map((x) => x.qid));
  emit("queue"); save();
  toast(tracks.length === 1 ? `Added "${tracks[0].title}" to the queue.` : `Added ${tracks.length} songs to the queue.`);
}
export function jump(i) { if (queue[i]) startAt(i, { autoplay: true }); }
export function removeAt(i) {
  if (!queue[i]) return;
  remember("Remove from queue");
  const [gone] = queue.splice(i, 1);
  if (orig) orig = orig.filter((q) => q !== gone.qid);
  if (i < index) index--;
  else if (i === index) {
    if (!queue.length) { stopEl(cur); cur = null; index = -1; state.playing = false; emitState(); emit("track", null); updateMediaSession(); }
    else { index = Math.min(i, queue.length - 1); startAt(index, { autoplay: state.playing }); }
  }
  emit("queue"); save();
}
export function move(from, to) {
  if (from === to || !queue[from]) return;
  remember("Reorder");
  const curQ = current();
  const [t] = queue.splice(from, 1);
  queue.splice(clamp(to, 0, queue.length), 0, t);
  index = queue.indexOf(curQ);
  emit("queue"); save();
}
export function clearQueue() {
  remember("Clear queue");
  archiveQueue();
  const t = current();
  queue = t ? [t] : [];
  index = t ? 0 : -1;
  orig = null;
  pre = null;
  emit("queue"); save();
}
export function setShuffle(on) {
  on = !!on;
  if (on === shuffle) return;
  remember(on ? "Shuffle" : "Shuffle off");
  shuffle = on;
  store.set("shuffle", on);
  const t = current();
  if (on && queue.length > 1) {
    orig = queue.map((q) => q.qid);
    const rest = shuffled(queue.filter((q) => q !== t));
    queue = t ? [t, ...rest] : rest;
    index = t ? 0 : -1;
  } else if (!on && orig) {
    const byQ = new Map(queue.map((q) => [q.qid, q]));
    const back = orig.map((id) => byQ.get(id)).filter(Boolean);
    const extra = queue.filter((q) => !orig.includes(q.qid));
    queue = [...back, ...extra];
    index = t ? queue.indexOf(t) : -1;
    orig = null;
  }
  pre = null;
  emit("mode"); emit("queue"); save();
}
export function cycleRepeat() {
  repeat = repeat === "off" ? "all" : repeat === "all" ? "one" : "off";
  store.set("repeat", repeat);
  emit("mode");
  return repeat;
}
export function setVolume(v) {
  volume = cleanVolume(v, volume);
  if (volume > 0) muted = false;
  applyLevels();
  storeVol();
  emit("mode");
}
const storeVol = throttle(() => { store.set("volume", volume); store.set("muted", muted); }, 500);
export function toggleMute() { muted = !muted; applyLevels(); storeVol(); emit("mode"); return muted; }
// Sets the speed for the kind of thing playing now (music or spoken word).
export function setRate(r, spoken = isSpoken(current())) {
  r = Math.round(clamp(+r || 1, 0.5, 3) * 100) / 100;
  if (spoken) { spokenRate = r; store.set("spokenRate", r); } else { rate = r; store.set("rate", r); }
  const t = current();
  if (cur && t && !isStream(t)) cur.defaultPlaybackRate = cur.playbackRate = rateFor(t);
  emit("mode");
}

/* ------------------------------------------------------------ A-B repeat */
// First call sets A at the current time, second sets B (and starts looping), third clears.
export function cycleAB() {
  const t = current();
  if (!t || isStream(t) || !cur) return null;
  const now = cur.currentTime;
  if (!ab) ab = { a: now, b: null };
  else if (ab.b == null) { if (now - ab.a < 1) return abInfo(); ab = { a: ab.a, b: now }; try { cur.currentTime = ab.a; } catch {} }
  else ab = null;
  emit("ab", abInfo());
  return abInfo();
}
export const abInfo = () => (ab ? { ...ab } : null);
export function clearAB() { ab = null; emit("ab", null); }
// Exact loop points (practice mode). b == null leaves only A set.
export function setAB(a, b = null) {
  const t = current();
  if (!t || isStream(t) || !cur || !isFinite(+a)) return null;
  a = Math.max(0, +a);
  ab = { a, b: b != null && isFinite(+b) && +b > a + 0.2 ? +b : null };
  if (ab.b != null && (cur.currentTime < ab.a || cur.currentTime >= ab.b)) { try { cur.currentTime = ab.a; } catch {} }
  emit("ab", abInfo());
  return abInfo();
}

/* --------------------------------------------------- queue undo / history */
// Every queue change can be undone (Ctrl+Z on the queue, or the toast).
const undoStack = [];
function remember(label) {
  if (!queue.length) return;
  undoStack.push({ label, queue: queue.slice(), index, orig: orig ? orig.slice() : null, fade: queueFade, pos: times().time });
  if (undoStack.length > 25) undoStack.shift();
  emit("undo", label);
}
export const undoLabel = () => (undoStack.length ? undoStack[undoStack.length - 1].label : null);
export function undoQueue() {
  const s = undoStack.pop();
  if (!s) return null;
  const curQ = current();
  queue = s.queue; orig = s.orig; queueFade = s.fade; pre = null;
  const i = curQ ? queue.findIndex((q) => q.qid === curQ.qid) : -1;
  if (i >= 0) index = i;
  else { index = clamp(s.index, 0, queue.length - 1); startAt(index, { autoplay: state.playing, at: s.pos || 0 }); }
  emit("queue"); emit("undo", undoLabel()); save();
  return s.label;
}
// Earlier queues (replaced or cleared), kept on this device so you can go back.
const HIST_MAX = 8;
function archiveQueue() {
  if (queue.length < 2) return;
  const t = current();
  const entry = { at: Date.now(), index, pos: times().time, title: t ? t.title : "", n: queue.length, tracks: queue.slice(0, 300).map(snapshot) };
  store.update("queueHist", [], (l) => [entry, ...l.filter((x) => !(x.n === entry.n && x.title === entry.title))].slice(0, HIST_MAX));
}
export const queueHistory = () => store.get("queueHist", []);
export function restoreQueue(i) {
  const e = queueHistory()[i];
  if (!e || !e.tracks.length) return;
  setQueue(e.tracks, clamp(e.index || 0, 0, e.tracks.length - 1), { keepOrder: true, at: e.pos || 0 });
}
export const queueFadeSec = () => fadeSec();

/* --------------------------------------------------- loudness levelling */
// analysis.js measures each song once (on this device) and hands back the gain.
let gainFor = null;
export function setGainProvider(fn) { gainFor = fn; }
const rgOn = () => store.get("replayGain", false);
async function applyRG(el, t, tok) {
  el._rg = 1;
  if (!rgOn() || !gainFor || needsPlain(t)) { applyLevels(); return; }
  applyLevels();
  try {
    const db = await gainFor(t);
    if (db == null || el._qid !== t.qid) return;
    el._rg = dbToGain(db);
    if (el._rg > 1) ensureGraph();
    applyLevels();
  } catch {}
}
export function setReplayGain(on) {
  store.set("replayGain", !!on);
  const t = current();
  if (cur && t) applyRG(cur, t, loadTok);
  emit("mode");
}
export const replayGainInfo = () => ({ on: rgOn(), gain: cur ? cur._rg || 1 : 1 });

/* ------------------------------------------------------------ smart speed */
// Spoken word that can be processed (LibriVox, downloaded episodes): speed
// through silences. The voice itself plays at your normal speed.
let ss = {}, ssBuf = null, ssSavedAcc = 0;
const ssOn = () => store.get("smartSpeed", false);
setInterval(() => {
  const t = current();
  if (!ssOn() || !state.playing || !t || !isSpoken(t) || !cur || cur === R || !ctx || ctx.state !== "running") { if (ss.fast && cur && t) { cur.playbackRate = rateFor(t); } ss = {}; return; }
  if (!ssBuf || ssBuf.length !== analyser.fftSize) ssBuf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(ssBuf);
  const was = ss.fast;
  ss = smartSpeedStep(ss, rmsDb(ssBuf), 100, { hangover: 0 });
  const base = rateFor(t);
  if (ss.fast && !was) cur.playbackRate = Math.min(4, base * 2.5);
  else if (!ss.fast && was) cur.playbackRate = base;
  if (ss.fast) {
    ssSavedAcc += 0.1 * (1 - 1 / 2.5);
    if (ssSavedAcc >= 5) { store.set("smartSaved", (store.get("smartSaved", 0) || 0) + ssSavedAcc); ssSavedAcc = 0; emit("smartspeed"); }
  }
}, 100);
export function setSmartSpeed(on) {
  store.set("smartSpeed", !!on);
  const t = current();
  if (on && t && isSpoken(t) && processingFor(t)) ensureGraph();
  emit("mode");
}
export const smartSpeedInfo = () => ({ on: ssOn(), saved: (store.get("smartSaved", 0) || 0) + ssSavedAcc });

/* ------------------------------------------------------------ sleep timer */
// Modes: { mode: "time", until } (fades out over the last `fade` seconds),
// "track" (end of this song / episode), "songs" (after N more songs) and
// "queue" (when the queue runs out). The fade length is a setting.
export const sleepFadeSec = () => Math.max(0, +store.get("sleepFade", 15) || 0);
export function setSleep(v, opts = {}) {
  clearInterval(sleepTimer);
  sleepMul = 1; applyLevels();
  if (v == null) sleep = null;
  else if (v === "track") sleep = { mode: "track" };
  else if (v === "queue") sleep = { mode: "queue" };
  else if (v === "songs") sleep = { mode: "songs", left: Math.max(1, opts.songs | 0 || 1), qid: current() ? current().qid : null };
  else {
    sleep = { mode: "time", until: Date.now() + v * 60000 };
    sleepTimer = setInterval(() => {
      const left = sleep.until - Date.now();
      if (left <= 0) {
        pause();
        setSleep(null);
        toast("Sleep timer: playback paused. Good night!", { action: "10 more min", onAction: () => { setSleep(10); play(); } });
        return;
      }
      sleepMul = sleepFadeMul(left, sleepFadeSec() * 1000);
      applyLevels();
      emit("sleep", sleepInfo());
    }, 500);
  }
  emit("sleep", sleepInfo());
}
// Adds minutes to a running timed sleep timer (or starts one).
export function extendSleep(min = 10) {
  if (sleep && sleep.mode === "time") { sleep.until += min * 60000; emit("sleep", sleepInfo()); return sleepInfo(); }
  setSleep(min);
  return sleepInfo();
}
// "After N songs" counts songs that finish while the timer is set.
function sleepSongEnded() {
  if (!sleep || sleep.mode !== "songs") return false;
  sleep.left = Math.max(0, sleep.left - 1);
  emit("sleep", sleepInfo());
  return sleep.left <= 0;
}
export const sleepInfo = () => (sleep ? { ...sleep, left: sleep.mode === "time" ? Math.max(0, sleep.until - Date.now()) : sleep.mode === "songs" ? sleep.left : null } : null);

/* ---------------------------------------------------- volume limit */
export function setVolumeCap(cap) {
  volCap = cleanCap(cap);
  store.set("volumeCap", volCap);
  applyLevels();
  emit("mode");
}
export const volumeCap = () => volCap;

/* ---------------------------------------------- providers (round 7) */
// resume.js: where a long music track should start (seconds, sync).
let resumeFor = null;
export function setResumeProvider(fn) { resumeFor = fn; }
// trim.js: { start, end } of the audible part of a song (async; null = none).
let trimFor = null;
export function setTrimProvider(fn) { trimFor = fn; }

/* ------------------------------------------------- queue clean-up */
// Removes repeated songs from the queue (the current entry always stays).
export function dedupeQueue() {
  const drop = new Set(duplicateIndexes(queue, index));
  if (!drop.size) return 0;
  remember("Remove duplicates");
  const curQ = current();
  const gone = new Set(queue.filter((_, i) => drop.has(i)).map((q) => q.qid));
  queue = queue.filter((_, i) => !drop.has(i));
  if (orig) orig = orig.filter((q) => !gone.has(q));
  index = curQ ? queue.indexOf(curQ) : -1;
  pre = null;
  emit("queue"); save();
  return drop.size;
}

export const player = {
  get queue() { return queue; },
  get index() { return index; },
  get current() { return current(); },
  get playing() { return state.playing; },
  get buffering() { return state.buffering; },
  get shuffle() { return shuffle; },
  get repeat() { return repeat; },
  get volume() { return volume; },
  get muted() { return muted; },
  get rate() { return rateFor(current()); },
  get musicRate() { return rate; },
  get spokenRate() { return spokenRate; },
  get normalize() { return prefs.normalize; },
};
