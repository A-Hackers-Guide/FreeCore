// The Studio video editor's timeline model. Pure functions (no DOM), so the
// maths (trims, splits, speed ramps, transitions, titles, music ducking) is
// unit-tested in node; editor.js renders it with canvas + WebAudio.
//
// A project: { v, id, name, created, updated, w, h, fps, clips, titles, music }
//   clip  { id, src (My videos id), name, srcDur, in, out, speed, speedEnd, vol, trans: { type, dur } }
//         `trans` is the transition INTO this clip from the one before it.
//         speed -> speedEnd ramps linearly across the clip (speedEnd null = constant).
//   title { id, text, sub, style: "title" | "lower" | "caption", start, dur, color }
//   music { src, name, srcDur, vol, duck (0-1 level while clips talk), fade }

export const PROJECT_VERSION = 1;
export const TRANSITIONS = { cut: "Cut", crossfade: "Crossfade", fade: "Fade through black", wipe: "Wipe" };
export const TITLE_STYLES = { title: "Centred title", lower: "Lower third", caption: "Caption" };
export const SIZES = { "1280x720": "720p (16:9)", "1920x1080": "1080p (16:9)", "854x480": "480p (16:9)", "1080x1920": "Vertical 1080×1920 (9:16)", "1080x1080": "Square 1080×1080" };
export const MIN_CLIP = 0.1;   // seconds of source a clip keeps at least
export const SPEED_MIN = 0.25, SPEED_MAX = 4;
export const TITLE_FADE = 0.4;

const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
const r3 = (x) => Math.round(x * 1000) / 1000;
let seq = 0;
export const newId = (p = "c") => p + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 5);

export function newProject({ name = "My video", now = Date.now(), w = 1280, h = 720, fps = 30 } = {}) {
  return { v: PROJECT_VERSION, id: newId("ed"), name: String(name).slice(0, 80), created: now, updated: now, w, h, fps, clips: [], titles: [], music: null };
}

export function newClip({ id, name = "", duration = 0 } = {}) {
  const d = Math.max(MIN_CLIP, num(duration, 0));
  return { id: newId("c"), src: String(id || ""), name: String(name).slice(0, 120), srcDur: d, in: 0, out: d, speed: 1, speedEnd: null, vol: 1, trans: { type: "cut", dur: 0.6 } };
}

/* ---------------------------------------------------------- clip maths */

const s0 = (c) => clampN(num(c.speed, 1), SPEED_MIN, SPEED_MAX);
const s1 = (c) => (c.speedEnd == null ? s0(c) : clampN(num(c.speedEnd, 1), SPEED_MIN, SPEED_MAX));
// Output (timeline) seconds a clip lasts: source length / average speed.
export function clipSpan(c) {
  const len = Math.max(0, num(c.out) - num(c.in));
  return len * 2 / (s0(c) + s1(c));
}
// Source seconds advanced after u output seconds into the clip (speed ramp integral).
export function srcOffsetAt(c, u) {
  const T = clipSpan(c);
  const x = clampN(u, 0, T);
  if (!(T > 0)) return 0;
  return s0(c) * x + (s1(c) - s0(c)) * x * x / (2 * T);
}
// Playback rate at u output seconds into the clip.
export function rateAt(c, u) {
  const T = clipSpan(c);
  return T > 0 ? s0(c) + (s1(c) - s0(c)) * clampN(u, 0, T) / T : s0(c);
}
// Inverse of srcOffsetAt: output seconds at which `off` source seconds are reached.
export function outAtSrcOffset(c, off) {
  const T = clipSpan(c), a = s0(c), b = s1(c);
  const o = clampN(off, 0, Math.max(0, c.out - c.in));
  if (Math.abs(b - a) < 1e-9) return o / a;
  const k = (b - a) / (2 * T); // k u² + a u - o = 0
  return (-a + Math.sqrt(a * a + 4 * k * o)) / (2 * k);
}

// Overlap between clip i-1 and clip i (crossfade / wipe), or the fade length.
export function transDur(prev, c) {
  if (!prev || !c || !c.trans || c.trans.type === "cut") return 0;
  return Math.max(0, Math.min(num(c.trans.dur, 0.6), clipSpan(prev) / 2, clipSpan(c) / 2));
}
const overlaps = (c) => c && c.trans && (c.trans.type === "crossfade" || c.trans.type === "wipe");

// Where each clip sits on the timeline: [{ clip, i, start, end, ov }] (ov: overlap with the previous clip).
export function layout(p) {
  const out = [];
  let t = 0;
  (p.clips || []).forEach((c, i) => {
    const prev = p.clips[i - 1];
    const d = transDur(prev, c);
    const ov = overlaps(c) ? d : 0;
    const start = Math.max(0, t - ov);
    const end = start + clipSpan(c);
    out.push({ clip: c, i, start: r3(start), end: r3(end), ov: r3(ov), fade: c.trans && c.trans.type === "fade" ? d : 0 });
    t = end;
  });
  return out;
}
export const totalDuration = (p) => { const l = layout(p); return l.length ? l[l.length - 1].end : 0; };

// The clip under the playhead (the later one inside a transition) -> { i, clip, u, start } | null.
export function locate(p, t) {
  const l = layout(p);
  for (let k = l.length - 1; k >= 0; k--) if (t >= l[k].start && t < l[k].end) return { i: k, clip: l[k].clip, u: t - l[k].start, start: l[k].start };
  if (l.length && t >= l[l.length - 1].end) { const e = l[l.length - 1]; return { i: e.i, clip: e.clip, u: e.end - e.start, start: e.start }; }
  return null;
}

// What to draw and play at time t:
// { layers: [{ i, clip, src, rate, alpha, wipe }], dim, audio: [{ i, gain }] }
// Layers are bottom to top; alpha is the layer's opacity, wipe (0-1) the revealed
// fraction for a wipe; dim (0-1) multiplies the picture (fade through black).
export function frameAt(p, t) {
  const l = layout(p);
  const layers = [], audio = [];
  let dim = 1;
  for (let k = 0; k < l.length; k++) {
    const e = l[k];
    if (t < e.start || t >= e.end) continue;
    const u = t - e.start;
    const c = e.clip;
    let alpha = 1, wipe = null, gain = 1;
    if (e.ov > 0 && u < e.ov) {
      const a = u / e.ov;
      if (c.trans.type === "wipe") wipe = a; else alpha = a;
      gain = a;
      // the outgoing clip fades its sound out under the incoming one
      const lastAudio = audio[audio.length - 1];
      if (lastAudio && lastAudio.i === k - 1) lastAudio.gain *= 1 - a;
    }
    const next = l[k + 1];
    if (e.fade > 0 && u < e.fade / 2) { const f = u / (e.fade / 2); dim = Math.min(dim, f); gain *= f; }
    if (next && next.fade > 0 && e.end - t < next.fade / 2) { const f = (e.end - t) / (next.fade / 2); dim = Math.min(dim, f); gain *= f; }
    layers.push({ i: k, clip: c, src: r3(num(c.in) + srcOffsetAt(c, u)), rate: rateAt(c, u), alpha, wipe });
    audio.push({ i: k, gain: gain * clampN(num(c.vol, 1), 0, 2) });
  }
  return { layers, dim: clampN(dim, 0, 1), audio };
}

// Titles visible at t with their fade: [{ title, alpha }].
export function titlesAt(p, t) {
  return (p.titles || []).filter((x) => t >= x.start && t < x.start + x.dur).map((x) => {
    const f = Math.min(TITLE_FADE, x.dur / 3);
    const a = Math.min(1, (t - x.start) / f, (x.start + x.dur - t) / f);
    return { title: x, alpha: clampN(a, 0, 1) };
  });
}

/* ------------------------------------------------------------- music */

// Music level at t: its volume, ducked while the clips are loud, faded in/out.
// clipLevel is the clips' current loudness (0-1, RMS from an analyser).
export const DUCK_THRESHOLD = 0.04;
export function musicTarget(music, clipLevel, t, total) {
  if (!music) return 0;
  const vol = clampN(num(music.vol, 0.6), 0, 1);
  const duck = clampN(num(music.duck, 0.3), 0, 1);
  const fade = Math.max(0, num(music.fade, 1.5));
  let g = clipLevel > DUCK_THRESHOLD ? vol * duck : vol;
  if (fade > 0) g *= clampN(Math.min(t / fade, (total - t) / fade), 0, 1);
  return g;
}
// One smoothing step towards the target (fast attack when ducking, slow release).
export function approach(cur, target, dt, { attack = 0.08, release = 0.6 } = {}) {
  const tau = target < cur ? attack : release;
  const k = 1 - Math.exp(-Math.max(0, dt) / tau);
  return cur + (target - cur) * k;
}
// Music source time for timeline time t (it loops when shorter than the video).
export const musicSrcAt = (music, t) => (music && music.srcDur > 0 ? t % music.srcDur : t);

/* ---------------------------------------------------------- editing ops */
// All ops return a new project (inputs are not mutated).

const copy = (p) => ({ ...p, clips: (p.clips || []).map((c) => ({ ...c, trans: { ...(c.trans || { type: "cut", dur: 0.6 }) } })), titles: (p.titles || []).map((x) => ({ ...x })), music: p.music ? { ...p.music } : null });
const idx = (p, id) => p.clips.findIndex((c) => c.id === id);

export function addClip(p, clip, at = -1) {
  const q = copy(p);
  const i = at < 0 || at > q.clips.length ? q.clips.length : at;
  q.clips.splice(i, 0, { ...clip, trans: { ...(clip.trans || { type: "cut", dur: 0.6 }) } });
  return q;
}
export function removeClip(p, id) { const q = copy(p); const i = idx(q, id); if (i >= 0) q.clips.splice(i, 1); return q; }
export function moveClip(p, id, to) {
  const q = copy(p);
  const i = idx(q, id);
  if (i < 0) return q;
  const j = clampN(to, 0, q.clips.length - 1);
  const [c] = q.clips.splice(i, 1);
  q.clips.splice(j, 0, c);
  return q;
}
export function duplicateClip(p, id) {
  const q = copy(p);
  const i = idx(q, id);
  if (i < 0) return q;
  q.clips.splice(i + 1, 0, { ...q.clips[i], id: newId("c"), trans: { type: "cut", dur: q.clips[i].trans.dur } });
  return q;
}
// Trim a clip's source range (seconds of the source file).
export function trimClip(p, id, { in: a, out: b } = {}) {
  const q = copy(p);
  const c = q.clips[idx(q, id)];
  if (!c) return q;
  let i0 = a == null ? c.in : clampN(num(a), 0, c.srcDur);
  let o0 = b == null ? c.out : clampN(num(b), 0, c.srcDur);
  if (o0 - i0 < MIN_CLIP) { if (a != null && b == null) i0 = Math.max(0, o0 - MIN_CLIP); else o0 = Math.min(c.srcDur, i0 + MIN_CLIP); }
  if (o0 - i0 < MIN_CLIP) i0 = Math.max(0, o0 - MIN_CLIP);
  c.in = r3(i0); c.out = r3(o0);
  return q;
}
export function setClip(p, id, patch = {}) {
  const q = copy(p);
  const c = q.clips[idx(q, id)];
  if (!c) return q;
  if (patch.speed != null) c.speed = clampN(num(patch.speed, 1), SPEED_MIN, SPEED_MAX);
  if ("speedEnd" in patch) c.speedEnd = patch.speedEnd == null ? null : clampN(num(patch.speedEnd, 1), SPEED_MIN, SPEED_MAX);
  if (patch.vol != null) c.vol = clampN(num(patch.vol, 1), 0, 2);
  if (patch.trans) c.trans = { type: TRANSITIONS[patch.trans.type] ? patch.trans.type : c.trans.type, dur: clampN(num(patch.trans.dur, c.trans.dur), 0.1, 5) };
  if (patch.name != null) c.name = String(patch.name).slice(0, 120);
  return q;
}
// Split at timeline time t: the clip under t becomes two (a ramp splits at its current rate).
export function splitAt(p, t) {
  const loc = locate(p, t);
  if (!loc) return p;
  const c = loc.clip;
  const off = srcOffsetAt(c, loc.u);
  const cut = num(c.in) + off;
  if (cut - c.in < MIN_CLIP || c.out - cut < MIN_CLIP) return p;
  const q = copy(p);
  const i = idx(q, c.id);
  const a = q.clips[i];
  const rate = rateAt(c, loc.u);
  const b = { ...a, id: newId("c"), in: r3(cut), trans: { type: "cut", dur: a.trans.dur } };
  a.out = r3(cut);
  if (c.speedEnd != null) { b.speed = rate; b.speedEnd = c.speedEnd; a.speedEnd = rate; }
  q.clips.splice(i + 1, 0, b);
  return q;
}

export function addTitle(p, { text = "Title", sub = "", style = "title", start = 0, dur = 3, color = "#ffffff" } = {}) {
  const q = copy(p);
  const x = { id: newId("t"), text: String(text).slice(0, 120), sub: String(sub).slice(0, 160), style: TITLE_STYLES[style] ? style : "title", start: Math.max(0, r3(num(start))), dur: clampN(num(dur, 3), 0.5, 600), color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff" };
  q.titles.push(x);
  q.titles.sort((a, b) => a.start - b.start);
  return q;
}
export function updateTitle(p, id, patch = {}) {
  const q = copy(p);
  const x = q.titles.find((y) => y.id === id);
  if (!x) return q;
  if (patch.text != null) x.text = String(patch.text).slice(0, 120);
  if (patch.sub != null) x.sub = String(patch.sub).slice(0, 160);
  if (patch.style && TITLE_STYLES[patch.style]) x.style = patch.style;
  if (patch.start != null) x.start = Math.max(0, r3(num(patch.start)));
  if (patch.dur != null) x.dur = clampN(num(patch.dur, 3), 0.5, 600);
  if (patch.color && /^#[0-9a-f]{6}$/i.test(patch.color)) x.color = patch.color;
  q.titles.sort((a, b) => a.start - b.start);
  return q;
}
export function removeTitle(p, id) { const q = copy(p); q.titles = q.titles.filter((x) => x.id !== id); return q; }
export function setMusic(p, m) {
  const q = copy(p);
  q.music = m ? { src: String(m.src || ""), name: String(m.name || "").slice(0, 120), srcDur: Math.max(0, num(m.srcDur)), vol: clampN(num(m.vol, 0.6), 0, 1), duck: clampN(num(m.duck, 0.3), 0, 1), fade: clampN(num(m.fade, 1.5), 0, 10) } : null;
  return q;
}

/* ------------------------------------------------- loading / migration */

// Makes any stored (possibly older or hand-edited) project safe to use.
export function sanitizeProject(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object") return null;
  const p = newProject({ name: raw.name || "My video", now: num(raw.created, now) });
  p.id = typeof raw.id === "string" && raw.id ? raw.id : p.id;
  p.updated = num(raw.updated, p.created);
  const size = `${raw.w}x${raw.h}`;
  if (SIZES[size]) { p.w = +raw.w; p.h = +raw.h; }
  p.fps = [24, 25, 30, 60].includes(+raw.fps) ? +raw.fps : 30;
  p.clips = (Array.isArray(raw.clips) ? raw.clips : []).filter((c) => c && c.src).map((c) => {
    const d = Math.max(MIN_CLIP, num(c.srcDur, num(c.out, MIN_CLIP)));
    const x = { id: typeof c.id === "string" ? c.id : newId("c"), src: String(c.src), name: String(c.name || "").slice(0, 120), srcDur: d,
      in: clampN(num(c.in, 0), 0, d), out: clampN(num(c.out, d), 0, d), speed: clampN(num(c.speed, 1), SPEED_MIN, SPEED_MAX),
      speedEnd: c.speedEnd == null ? null : clampN(num(c.speedEnd, 1), SPEED_MIN, SPEED_MAX), vol: clampN(num(c.vol, 1), 0, 2),
      trans: { type: c.trans && TRANSITIONS[c.trans.type] ? c.trans.type : "cut", dur: clampN(num(c.trans && c.trans.dur, 0.6), 0.1, 5) } };
    if (x.out - x.in < MIN_CLIP) { x.in = Math.max(0, Math.min(x.in, d - MIN_CLIP)); x.out = Math.min(d, x.in + MIN_CLIP); }
    return x;
  });
  p.titles = [];
  let q = p;
  for (const x of Array.isArray(raw.titles) ? raw.titles : []) {
    if (!x || x.text == null) continue;
    q = addTitle(q, x);
    if (typeof x.id === "string" && x.id) { const added = q.titles.find((y) => !y._kept && y.text === String(x.text).slice(0, 120) && y.start === Math.max(0, r3(num(x.start)))); if (added) { added.id = x.id; added._kept = true; } }
  }
  q.titles.forEach((y) => { delete y._kept; });
  q = setMusic(q, raw.music && raw.music.src ? raw.music : null);
  return q;
}

// Saved projects in a store (get/set): newest first.
export function makeProjects(store, now = () => Date.now()) {
  const KEY = "editor.projects";
  const all = () => (store.get(KEY, []) || []).map((x) => sanitizeProject(x, now())).filter(Boolean);
  return {
    list: () => all().sort((a, b) => b.updated - a.updated),
    get: (id) => all().find((x) => x.id === id) || null,
    save(p) {
      const q = { ...p, updated: now() };
      const l = all().filter((x) => x.id !== q.id);
      store.set(KEY, [q, ...l].slice(0, 50));
      return q;
    },
    remove(id) { store.set(KEY, all().filter((x) => x.id !== id)); },
  };
}

// Sources a project needs (for "missing file" warnings).
export const projectSources = (p) => [...new Set([...(p.clips || []).map((c) => c.src), ...(p.music ? [p.music.src] : [])].filter(Boolean))];

/* ------------------------------------------------- playback (round 6) */

// The editor's clock for the next frame. Following the wall clock alone made
// the picture drift from the playing <video> and the engine then hard-seeked
// it (visible stutter). Instead the clock follows the video that's on top
// while it plays smoothly, and falls back to the wall clock otherwise.
//   t: current time; dt: wall seconds since the last frame; busy: a source
//   is seeking (time stands still); start: timeline start of the top layer's
//   clip; clip: that clip; videoTime: its <video>.currentTime (or null).
export function nextEditorTime({ t = 0, dt = 0, busy = false, start = null, clip = null, videoTime = null, maxGap = 0.25 } = {}) {
  if (busy) return t;
  const wall = t + Math.max(0, dt);
  if (clip == null || start == null || videoTime == null || !isFinite(videoTime)) return wall;
  const off = videoTime - num(clip.in);
  if (off < 0 || off > Math.max(0, num(clip.out) - num(clip.in)) + 0.05) return wall;
  const fromVideo = start + outAtSrcOffset(clip, off);
  // Far apart = the video is mid-seek or stalled: trust the wall clock (the
  // engine re-seeks the video). Never step backwards.
  if (Math.abs(fromVideo - wall) > maxGap) return wall;
  return Math.max(t, fromVideo);
}

// Browsers drop a clip's sound at very high speeds (Firefox and Safari mute
// above 4×, Chrome's pitch keeping gives up near it), so the clip may be
// silent in the preview and the export. -> a short note, or "".
export const SOUND_SAFE_MAX = 4;
export function clipSoundNote(c) {
  if (!c) return "";
  const top = Math.max(s0(c), s1(c));
  if (top >= SOUND_SAFE_MAX) return `At ${+top.toFixed(2)}× most browsers play no sound for this clip, so it will be silent in the preview and the export. Use background music, or a speed below ${SOUND_SAFE_MAX}× to keep its sound.`;
  return "";
}
