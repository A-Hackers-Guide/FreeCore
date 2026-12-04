// On-device audio analysis: each song is decoded once (at 22 kHz mono-ish to
// keep memory low) to get its loudness (LUFS, for ReplayGain-style levelling)
// and a waveform for the seek bar. Results live in IndexedDB
// "freemusic-files" → "analysis" (rebuildable, so backups skip it).
//
// What can be analysed: your library and downloads always; streamed Internet
// Archive songs only when "Waveforms for streamed songs" is on (it downloads
// the song a second time). Radio and most podcasts can't be read by the page.
import { toast } from "../core/core.js";
import * as P from "./player.js";
import { filesDb, store, emit, isStream } from "./store.js";
import { localFile, libraryTracks, loadLibrary } from "./library.js";
import { isDownloaded, offlineURL } from "./offline.js";
import { loudness, peakOf, peaksOf, trackGain } from "./audiomath.js";

const BINS = 800;
const MAX_BYTES = 80 * 1024 * 1024;
const mem = new Map(); // key -> result (small: peaks are 800 bytes)
const keyOf = (t) => t.fileId || t.id;
export const TARGET_LUFS = -14;

export function canAnalyze(t) {
  if (!t || isStream(t)) return false;
  if (t.kind === "local") return true;
  if (isDownloaded(t.id)) return true;
  if ((t.kind === "archive" || t.kind === "book") && t.src) return store.get("analyzeStreams", false);
  return false;
}
export async function cachedAnalysis(t) {
  if (!t) return null;
  const k = keyOf(t);
  if (mem.has(k)) return mem.get(k);
  const v = await filesDb.get("analysis", k).catch(() => null);
  if (v) mem.set(k, v);
  return v || null;
}

export async function bytesFor(t) {
  if (t.kind === "local") return (await localFile(t, false)).arrayBuffer();
  if (isDownloaded(t.id)) { const u = await offlineURL(t.id); if (u) { try { return await (await fetch(u)).arrayBuffer(); } finally { URL.revokeObjectURL(u); } } }
  const r = await fetch(t.src, { mode: "cors" });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const len = +r.headers.get("content-length") || 0;
  if (len > MAX_BYTES) throw new Error("Too big to analyse");
  return r.arrayBuffer();
}
function decode(buf) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return Promise.reject(new Error("No Web Audio"));
  const ac = new OAC(1, 1, 22050);
  return new Promise((res, rej) => {
    const p = ac.decodeAudioData(buf, res, rej);
    if (p && p.then) p.then(res, rej);
  });
}

// One song at a time, newest request first. `slot` names who asked ("play" =
// the song that is starting): a newer request in the same slot replaces a
// waiting older one, so skipping through 30 songs quickly doesn't queue 30
// full decodes (each a big buffer) for songs that are no longer playing.
let busy = null;
const waiting = [];
export const analysisQueue = () => ({ waiting: waiting.length, busy: !!busy });
export function analyze(t, { priority = false, slot = null } = {}) {
  const k = keyOf(t);
  if (mem.has(k)) return Promise.resolve(mem.get(k));
  const existing = waiting.find((w) => w.k === k) || (busy && busy.k === k ? busy : null);
  if (existing) return existing.p;
  if (slot) {
    for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].slot === slot) { waiting[i].resolve(null); waiting.splice(i, 1); }
  }
  let resolve;
  const job = { k, t, slot, p: new Promise((r) => { resolve = r; }) };
  job.resolve = resolve;
  if (priority) waiting.unshift(job); else waiting.push(job);
  pump();
  return job.p;
}
async function pump() {
  if (busy || !waiting.length) return;
  busy = waiting.shift();
  const { k, t } = busy;
  let out = null;
  try {
    const hit = await filesDb.get("analysis", k).catch(() => null);
    if (hit) out = hit;
    else {
      const buf = await bytesFor(t);
      if (buf.byteLength > MAX_BYTES) throw new Error("Too big to analyse");
      const audio = await decode(buf);
      const ch = [];
      for (let c = 0; c < Math.min(2, audio.numberOfChannels); c++) ch.push(audio.getChannelData(c));
      await new Promise((r) => setTimeout(r, 0));
      const lufs = loudness(ch, audio.sampleRate);
      const peak = peakOf(ch);
      out = { peaks: peaksOf(ch, BINS), lufs: isFinite(lufs) ? Math.round(lufs * 100) / 100 : null, peak: Math.round(peak * 1000) / 1000, gain: trackGain(lufs, peak, TARGET_LUFS), dur: audio.duration, at: Date.now() };
      await filesDb.put("analysis", k, out).catch(() => {});
    }
    mem.set(k, out);
    emit("analysis", { id: k });
  } catch (e) { out = null; }
  busy.resolve(out);
  busy = null;
  setTimeout(pump, 30);
}

// The player asks for a song's gain when it starts.
// ReplayGain tags in your own files win when present (no analysis needed).
// Their reference is -18 LUFS; FreeMusic plays at -14 LUFS, hence +4 dB.
export async function tagGain(t) {
  if (!t || t.kind !== "local" || !store.get("rgTags", true)) return null;
  const rec = (await loadLibrary()).get(t.fileId || t.id);
  if (!rec) return null;
  const album = store.get("rgMode", "track") === "album";
  const g = album && rec.rgAlbum != null ? rec.rgAlbum : rec.rgTrack != null ? rec.rgTrack : rec.rgAlbum;
  return g == null ? null : Math.round(Math.max(-15, Math.min(9, g + 4)) * 100) / 100;
}
P.setGainProvider(async (t) => {
  const tg = await tagGain(t).catch(() => null);
  if (tg != null) return tg;
  const a = await cachedAnalysis(t);
  if (a) return a.gain;
  if (!canAnalyze(t)) return null;
  const r = await analyze(t, { priority: true, slot: "play" });
  return r ? r.gain : null;
});

// Waveform peaks for a track (a CUE slice gets its part of the file's waveform).
export async function waveformFor(t, { compute = true } = {}) {
  let a = await cachedAnalysis(t);
  if (!a && compute && canAnalyze(t)) a = await analyze(t, { priority: true, slot: "wave" });
  if (!a || !a.peaks) return null;
  const p = a.peaks instanceof Uint8Array ? a.peaks : new Uint8Array(a.peaks);
  if (t.start == null || !a.dur) return p;
  const s = Math.floor((t.start / a.dur) * p.length), e = Math.ceil(((t.end != null ? t.end : a.dur) / a.dur) * p.length);
  return p.slice(Math.max(0, s), Math.max(s + 1, Math.min(p.length, e)));
}

// Measure the whole library in the background (Settings → FreeMusic).
let scanning = false;
export async function analyzeLibrary() {
  if (scanning) { toast("Already measuring your library."); return; }
  scanning = true;
  try {
    const all = (await libraryTracks()).filter((t) => !t.fileId);
    const have = new Set(await filesDb.keys("analysis").catch(() => []));
    const todo = all.filter((t) => !have.has(t.id));
    if (!todo.length) { toast("Every song in your library is already measured."); return; }
    toast(`Measuring ${todo.length} songs in the background…`);
    let n = 0;
    for (const t of todo) { if (await analyze(t)) n++; }
    toast(`Measured ${n} songs. Loudness levelling and waveforms are ready.`);
  } finally { scanning = false; }
}
export const analysisCount = () => filesDb.keys("analysis").then((k) => k.length).catch(() => 0);
export async function clearAnalysis() { mem.clear(); await filesDb.clear("analysis"); }
