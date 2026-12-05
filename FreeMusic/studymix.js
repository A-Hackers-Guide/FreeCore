// Study Mix: listen to a textbook (scanned) or one of your own books, read aloud by a
// natural on-device voice (core/voice.js), over a calm background bed: generated rain,
// brown noise or a soft pad, or your own songs. The music ducks while the voice speaks,
// voice and music have their own volumes, a sleep timer fades everything out, and
// "gentle review" replays a key sentence every few minutes. The position in each book
// is remembered. Everything happens on this device: books are read from FreeBooks'
// IndexedDB (core/books-api.js), voices come from core/voice.js, nothing is uploaded.
import { h, icon, iconBtn, clear, toast, fmt, rangeFill } from "../core/core.js";
import { createReader, splitIntoSegments, resolveVoice, openVoicePicker, listVoices } from "../core/voice.js";
import { listBooks, getBook as apiBook, getChapters as apiChapters, getChapterText as apiText } from "../core/books-api.js";
import { SAMPLE_ID, SAMPLE_BOOK, sampleChapters, sampleText } from "./studymix-sample.js";
const getChapters = async (id) => id === SAMPLE_ID ? sampleChapters() : apiChapters(id);
const getChapterText = async (id, ch) => id === SAMPLE_ID ? sampleText(ch) : apiText(id, ch);
import { cleanIf, hideAdult, isAdult, cleanMode } from "../core/clean.js";
import * as P from "./player.js";
import { store, liked } from "./store.js";
import { libraryTracks, localFile, playlists } from "./library.js";
import { pageHead, emptyState, btn } from "./ui.js";
import { createEngine } from "./studymix-audio.js";
import { rb, audiusSearch } from "./sources.js";
import { loadStations, startStation, nextAfter, savedStation, radioItem, audiusItem, audiusQueue, AUDIUS_QUERIES } from "./studymix-radio.js";
import { DUCK_LEVELS, SLEEP_OPTIONS, REVIEW_OPTIONS, BED_KINDS, fadeMs, pickKeySentence, pickRecap, paragraphStarts, RECAP_INTRO, nextReviewAt, getPosition, savePosition, loadPrefs, savePref } from "./studymix-logic.js";
import { orderItems, addItems, moveItem, removeItem, itemKey, ORDER_MODES, POMO_DEFAULT, POMO_READ_OPTIONS, POMO_BREAK_OPTIONS, pomoNew, pomoTick, pomoToBreak, pomoToRead, pomoLeft, pomoBreakOver, pomoBreakCut, fmtClock, MODES, effective, makeRepeater,
  loadSessions, saveSession, deleteSession, newSessionId, describeSession } from "./studymix-plan.js";

// Tests may put a fake speech engine here ({ synth(text, voiceKey, speed) -> Promise<{ pcm, sr }> }).
export const _test = { engine: null, repeat: null, stations: null, audius: null }; // repeat: { every, delay } for the spaced-repetition scheduler

const DEFAULT_PREFS = { radioStation: null, bed: "rain", voiceVol: 1, musicVol: 0.5, duck: "medium", speed: 1, sleep: 0, review: 0, recap: true, voice: "",
  mode: "focus", driftBed: "drift", driftVol: 0.8, chapterSong: false, breakSource: "all", pomo: { ...POMO_DEFAULT } };
const prefs = () => ({ ...DEFAULT_PREFS, ...loadPrefs(store) });
const setPref = (k, v) => savePref(store, k, v);
const eff = () => { const p = prefs(); return effective(p.mode === "drift" ? "drift" : "focus", p); };
const pomoCfg = () => ({ ...POMO_DEFAULT, ...(prefs().pomo || {}) });

// One session for the whole app: it keeps playing while you browse FreeMusic.
const S = { bedTok: 0, radio: null, radioNow: "", prev: null, engine: null, reader: null, review: null, book: null, chapters: [], ch: 0, segs: [], seg: 0, active: false, sleepAt: 0, cancelSleep: null, sleepTimer: 0,
  reviewAt: null, reviewFrom: 0, reviewing: false, text: "", starts: null, recapCont: null, lastSaved: 0, ui: null, status: "",
  sess: null, pomo: null, pomoDueAt: 0, breaking: false, breakAbort: false, breakPaused: false, breakSong: null, tick: 0, lastTick: 0, repeater: null, sentCount: 0, lastCounted: "", repeatCount: 0, repeated: [], gap: 0, reviewLabel: "" };

const emitUI = () => { if (S.ui && S.ui.root.isConnected) { S.ui.refresh(); S.drawRadio && S.drawRadio(); } };
const syncControls = () => { if (S.ui && S.ui.root.isConnected) S.ui.sync(); };

/* -------------------------------------------------------------- engine */
function ensureEngine() {
  if (S.engine) return S.engine;
  S.engine = createEngine({ capNow: () => { const c = +store.get("volumeCap", 1); return c > 0 && c < 1 ? c : 1; } });
  store.on("volumeCap", () => { const c = +store.get("volumeCap", 1); S.engine && S.engine.setCap(c > 0 && c < 1 ? c : 1); });
  applyEffective();
  return S.engine;
}
/** Push the settings in force (the mode's, see studymix-plan.js) to the engine and the readers. */
function applyEffective() {
  const e = eff();
  S.gap = e.gap;
  if (S.engine) { S.engine.setVoiceVolume(e.voiceVol); S.engine.setMusicVolume(e.musicVol); S.engine.setDuck(e.duck); }
  for (const r of [S.reader, S.review]) if (r) { r.setGap(e.gap); r.setSpeed(e.speed); }
}
function makeReader(voice, speed) {
  const eng = ensureEngine();
  return createReader({ voice, speed, gap: eff().gap, audioContext: eng.ctx, destination: eng.voiceGain, engine: _test.engine || undefined });
}
function watch() {
  const r = S.reader;
  if (S.engine && r) S.engine.watchVoice({ hasNode: !!r.output, active: () => r.state === "playing" });
}

/* ---------------------------------------------------------- the bed */
async function songPicker(onlyLiked) {
  const all = (await libraryTracks()).filter((t) => t.kind === "local" && !t.fileId);
  const likedIds = new Set(liked.all().map((t) => t.id));
  const pool = onlyLiked ? all.filter((t) => likedIds.has(t.id)) : all;
  if (!pool.length) return null;
  return async () => {
    for (let i = 0; i < 6; i++) { // a song that can't be read is skipped
      const t = pool[Math.floor(Math.random() * pool.length)];
      try { const f = await localFile(t, i === 0); S.nowSong = t; emitUI(); return f; } catch {}
    }
    return null;
  };
}
/** Preview of a station: a short taste on a plain element (no mixing), the bed rests meanwhile. */
function stopPreview() {
  const p = S.prev; if (!p) return;
  S.prev = null; clearTimeout(p.t);
  try { p.a.onerror = null; p.a.pause(); p.a.removeAttribute("src"); p.a.load(); } catch {}
  if (p.rested && S.engine && S.active) S.engine.resumeBed();
}
function previewStation(s) {
  const same = S.prev && S.prev.id === s.uuid;
  stopPreview();
  if (same) return;
  const a = new Audio();
  a.volume = Math.max(0.3, Math.min(1, +eff().musicVol || 0.5));
  const p = S.prev = { id: s.uuid, a, t: setTimeout(() => { stopPreview(); emitUI(); }, 12000), rested: false };
  if (S.engine && S.active) { S.engine.pauseBed(); p.rested = true; }
  a.onerror = () => { if (S.prev === p) { stopPreview(); toast(`Couldn't play ${s.name}.`); emitUI(); } };
  a.src = s.url;
  a.play().catch(() => { if (S.prev === p) { stopPreview(); toast(`Couldn't play ${s.name}.`); emitUI(); } });
}

/* Network beds: live radio (Radio Browser) and Audius. The engine plays them through the bed gain (or, for streams
   without CORS, straight on the element with the same volume and ducking) and asks for the next item when one fails. */
const friendlyErr = (e) => (e && e.message) || "no connection";
export function radioList() {
  const r = S.radio || (S.radio = { list: null, loading: null, error: "" });
  if (r.list) return Promise.resolve(r.list);
  if (!r.loading) r.loading = (_test.stations ? Promise.resolve(_test.stations) : loadStations(rb)).then((l) => { r.list = l; r.error = ""; return l; }, (e) => { r.error = friendlyErr(e); throw e; }).finally(() => { r.loading = null; });
  return r.loading;
}
async function startRadioBed(eng, tok) {
  S.nowSong = { title: "Finding stations…" }; emitUI();
  let list;
  try { list = await radioList(); } catch (e) { if (tok === S.bedTok) { S.nowSong = null; toast("Couldn't load radio stations (" + friendlyErr(e) + ")."); emitUI(); } return; }
  if (tok !== S.bedTok) return;
  const first = startStation(list, prefs().radioStation);
  if (!first) { S.nowSong = null; toast("No live station is available right now."); emitUI(); return; }
  const failed = new Set(); let curId = first.uuid, started = false;
  eng.setBed("radio", {
    nextItem: async (failedPrev) => {
      if (!started) { started = true; return radioItem(first); }
      if (failedPrev) failed.add(curId);
      const cur = list.find((x) => x.uuid === curId) || first;
      const n = nextAfter(list, curId, failed);
      if (failedPrev) toast(n ? `${cleanIf(cur.name)} didn't play, trying ${n.name}.` : "None of the radio stations would play right now.");
      if (!n) { S.nowSong = null; S.radioNow = ""; emitUI(); return null; }
      curId = n.uuid; return radioItem(n);
    },
    onItem: (it, mode) => { S.radioNow = it.id; S.nowSong = { title: `${it.title} (live radio)` }; S.bedStreamMode = mode; emitUI(); },
  });
}
async function startAudiusBed(eng, tok) {
  S.nowSong = { title: "Finding Audius tracks…" }; emitUI();
  let queue;
  try {
    const res = await Promise.allSettled(AUDIUS_QUERIES.map((q) => (_test.audius ? _test.audius(q) : audiusSearch(q, { limit: 12 }))));
    if (!res.some((r) => r.status === "fulfilled")) throw res[0].reason;
    queue = audiusQueue(res.map((r) => (r.status === "fulfilled" ? r.value : [])), { n: 9 });
  } catch (e) { if (tok === S.bedTok) { S.nowSong = null; toast("Couldn't reach Audius (" + friendlyErr(e) + ")."); emitUI(); } return; }
  if (tok !== S.bedTok) return;
  if (!queue.length) { S.nowSong = null; toast("Audius has no calm tracks to play right now."); emitUI(); return; }
  S.audiusQueue = queue.map((t) => ({ title: t.title, artist: t.artist }));
  const failed = new Set(); let curId = null;
  eng.setBed("audius", {
    nextItem: async (failedPrev) => {
      if (failedPrev && curId) failed.add(curId);
      const n = nextAfter(queue, curId, failed, (t) => t.id);
      if (!n) { S.nowSong = null; toast("None of the Audius tracks would play right now."); emitUI(); return null; }
      curId = n.id; return audiusItem(n);
    },
    onItem: (it, mode) => { S.nowSong = { title: `${it.title} (Audius)` }; S.bedStreamMode = mode; emitUI(); },
  });
}
async function applyBed() {
  const eng = ensureEngine(), kind = eff().bed, tok = ++S.bedTok;
  S.nowSong = null; S.radioNow = "";
  if (kind === "radio" || kind === "audius") { eng.stopBed(); stopPreview(); await (kind === "radio" ? startRadioBed(eng, tok) : startAudiusBed(eng, tok)); return; }
  if (kind === "songs" || kind === "liked") {
    const pick = await songPicker(kind === "liked");
    if (!pick) { toast(kind === "liked" ? "No liked songs from your own files yet." : "Your library has no songs yet. Add some in Your library."); eng.stopBed(); return; }
    eng.setBed("songs", { pickSong: pick });
  } else if (kind === "none") eng.stopBed();
  else eng.setBed(kind);
}

/* ------------------------------------------------------ the session */
async function loadChapter(ch, startAt = 0) {
  const text = await getChapterText(S.book.id, ch);
  let segs = splitIntoSegments(text);
  S.text = text; S.starts = paragraphStarts(text, segs);
  S.ch = ch; S.segs = segs; S.seg = Math.min(startAt, Math.max(0, segs.length - 1)); S.reviewFrom = S.seg;
  return segs.length;
}
async function openBook(b, { ch: wantCh } = {}) {
  S.status = "Opening…"; emitUI();
  try {
    S.chapters = await getChapters(b.id);
    if (!S.chapters.length) { toast("That book has no readable text on this device yet. Open it once in FreeBooks."); S.status = ""; emitUI(); return false; }
    S.book = b; S.sess = null;
    const pos = getPosition(store, b.id);
    let ch = pos && pos.ch < S.chapters.length ? pos.ch : S.chapters.findIndex((c) => c.chars > 400);
    if (ch < 0) ch = 0;
    if (Number.isInteger(wantCh) && wantCh >= 0 && wantCh < S.chapters.length) ch = wantCh;
    await loadChapter(ch, pos && pos.ch === ch && wantCh == null ? pos.seg : 0);
    S.status = "";
    S.active = false;
    if (S.reader) S.reader.stop();
    emitUI();
    return true;
  } catch (e) { S.status = ""; toast("Couldn't open that book: " + (e && e.message || e)); emitUI(); return false; }
}
function savePos() { if (S.book) { savePosition(store, S.book.id, S.ch, S.seg); S.lastSaved = Date.now(); } }

function wire(r) {
  r.on("segment", (i) => {
    S.seg = i; emitUI();
    if (Date.now() - S.lastSaved > 2500) { savePos(); persistSess(); }
    if (S.pomo && S.pomo.due && pomoCfg().on && !S.reviewing && !S.breaking && S.active) { startPomoBreak(); return; }
    if (maybeRepeat(i)) return;
    maybeReview(i);
  });
  r.on("state", (s) => {
    if (s === "ended" && S.active && !S.reviewing) { if (prefs().recap) recapThen(nextChapter); else nextChapter(); }
    emitUI();
  });
  r.on("error", (e) => { toast("Reading stopped: " + (e && e.message || e)); emitUI(); });
  r.on("notice", (n) => toast(n.message, { ms: 7000 }));
}
async function nextChapter() {
  savePos();
  if (S.sess) return advanceSession();
  let ch = S.ch + 1;
  while (ch < S.chapters.length && !S.chapters[ch].chars) ch++;
  if (ch >= S.chapters.length) { savePosition(store, S.book.id, 0, 0); finishPlaying("End of the book."); return; }
  S.status = "Next chapter…"; emitUI();
  await loadChapter(ch, 0);
  S.status = "";
  S.reader.load(S.segs, { startAt: 0 }).play();
  S.loadedFor = S.book.id + ":" + ch;
  S.reader.mediaSession({ title: S.book.title, artist: "Study Mix", album: S.chapters[ch].title });
  savePos(); emitUI();
}

export async function start() {
  if (!S.book) return;
  if (S.review) { resume(); return; }
  const eng = ensureEngine();
  await eng.resume();
  try { P.pause(); } catch {}
  const p = prefs();
  // A voice that can speak right now: a downloaded natural voice, else a device voice. Never starts a 92 MB download by itself.
  let voice = _test.engine ? (/^kokoro:/.test(p.voice) ? p.voice : "kokoro:af_heart") : await resolveVoice(p.voice);
  if (!voice) {
    toast("No voice is ready on this device. Pick one to download.");
    voice = await openVoicePicker({ title: "Reading voice" });
    if (!voice) return;
    setPref("voice", voice);
  }
  if (!S.reader) { S.reader = makeReader(voice, eff().speed); wire(S.reader); }
  else if (S.reader.voice !== voice) S.reader.setVoice(voice);
  applyEffective();
  if (S.reader.state === "idle" || S.reader.state === "ended" || S.loadedFor !== S.book.id + ":" + S.ch) {
    S.reader.load(S.segs, { startAt: S.seg });
    S.loadedFor = S.book.id + ":" + S.ch;
  }
  S.active = true;
  watch();
  const bed = eff().bed; if (eng.bedKind === "none" && bed !== "none") await applyBed(); else if (bed === "none") eng.stopBed(); else eng.resumeBed();
  if (p.sleep && !S.sleepAt) setSleep(p.sleep, true);
  if (!S.pomo) S.pomo = pomoNew();
  if (!S.repeater) { S.repeater = makeRepeater(_test.repeat || {}); S.sentCount = 0; }
  startTick();
  if (!S.reviewAt) scheduleReview(p.review);
  S.reader.play();
  S.reader.mediaSession({ title: S.book.title, artist: "Study Mix", album: (S.chapters[S.ch] || {}).title || "" });
  watch();
  emitUI();
}
export function pause() { if (S.breaking) { S.breakPaused = true; S.engine && S.engine.pauseBreakSong(); } if (S.review) S.review.pause(); if (S.reader) S.reader.pause(); if (S.engine) S.engine.pauseBed(); savePos(); emitUI(); }
export function resume() { if (S.breaking) { S.breakPaused = false; if (S.engine) { S.engine.resume(); S.engine.resumeBreakSong(); } emitUI(); return; } if (S.engine) { S.engine.resume(); S.engine.resumeBed(); } if (S.review) S.review.play(); else if (S.reader) S.reader.play(); emitUI(); }
const live = (r) => !!r && (r.state === "playing" || r.state === "loading");
export function toggle() { if (S.breaking) { if (S.breakPaused) resume(); else pause(); } else if (S.review) { if (live(S.review)) pause(); else resume(); } else if (S.reader && (S.reader.state === "playing" || S.reader.state === "loading")) pause(); else if (S.reader && S.reader.state === "paused") resume(); else start(); }
export function stop() {
  savePos(); persistSess();
  S.active = false; S.reviewing = false; S.recapCont = null; S.sess = null; S.pomo = null; S.repeater = null; S.sentCount = 0;
  endBreak(); clearInterval(S.tick); S.tick = 0;
  if (S.reader) S.reader.stop();
  if (S.review) { S.review.destroy(); S.review = null; }
  clearSleep();
  if (S.engine) { S.engine.stopBed(); }
  emitUI();
}
function skip(d) { if (S.reader && S.segs.length) { S.reader.seek(Math.max(0, Math.min(S.segs.length - 1, S.seg + d))); S.seg = S.reader.index; emitUI(); } }
async function changeChapter(ch) {
  cancelRecap();
  const was = S.reader && (S.reader.state === "playing" || S.reader.state === "loading");
  const ss = S.sess;
  if (ss && !ss.outside) ss.resumeSeg = S.seg; // where the session chapter was left, kept if we wander off
  S.status = "Loading chapter…"; emitUI();
  await loadChapter(ch, 0);
  S.status = "";
  if (ss && S.sess === ss) {
    // A chapter picked by hand: follow it when it is in the session queue, else pause the session's place.
    const idx = ss.queue.findIndex((q, k) => k >= ss.i && q.book.id === S.book.id && q.ch === ch);
    const any = idx >= 0 ? idx : ss.queue.findIndex((q) => q.book.id === S.book.id && q.ch === ch);
    if (any >= 0) { ss.i = any; ss.outside = false; ss.resumeSeg = 0; }
    else ss.outside = true;
    persistSess();
  }
  if (S.reader) { S.reader.load(S.segs, { startAt: 0 }); S.loadedFor = S.book.id + ":" + ch; if (was) S.reader.play(); }
  savePos(); emitUI();
}
async function changeVoice(id) {
  setPref("voice", id);
  if (S.reader) { S.reader.setVoice(id); watch(); }
  emitUI();
}


/* ------------------------------------------------- sessions (playlist) */
const bookRef = (b) => ({ id: b.id, title: b.title, author: b.author || "", sample: !!b.sample, scanned: !!b.scanned, subjects: b.subjects || [] });
/** Make queue item `it` the current chapter (loads its book when it is another one). false when it can't be read (so the caller skips it). */
async function enterItem(it, startAt = 0) {
  if (cleanMode() && isAdult({ subjects: it.book.subjects })) return false;
  try {
    if (!S.book || S.book.id !== it.book.id) { S.chapters = await getChapters(it.book.id); S.book = it.book; }
    if (it.ch >= S.chapters.length || !S.chapters[it.ch].chars) return false;
    return (await loadChapter(it.ch, startAt)) > 0;
  } catch { return false; }
}
function persistSess() {
  const s = S.sess;
  if (s) saveSession(store, { id: s.id, name: s.name, items: s.items, order: s.order, seed: s.seed, queue: s.queue, cursor: s.i, seg: s.outside ? (s.resumeSeg | 0) : S.seg });
}
/** Start (or resume) a saved/built session: rec = { id, name, items, order, seed, queue?, cursor?, seg? }. The song-break and Pomodoro options are the page's own, not the session's. */
export async function beginSession(rec, { resume = false } = {}) {
  if (S.reader && S.active) stop(); else { cancelRecap(); endBreak(); }
  const queue = resume && rec.queue && rec.queue.length ? rec.queue : orderItems(rec.items, rec.order, rec.seed);
  if (!queue.length) { toast("Add some chapters to the session first."); return false; }
  let i = resume ? Math.max(0, Math.min(queue.length - 1, rec.cursor | 0)) : 0;
  S.status = "Opening…"; emitUI();
  let ok = false, startAt = resume && i === (rec.cursor | 0) ? rec.seg | 0 : 0;
  for (; i < queue.length; i++) {
    const pos = getPosition(store, queue[i].book.id);
    if (!resume && pos && pos.ch === queue[i].ch) startAt = pos.seg; // position memory: carry on where this chapter was left
    if ((ok = await enterItem(queue[i], startAt))) break;
    startAt = 0;
  }
  S.status = "";
  if (!ok) { toast("Nothing in that session can be read on this device."); emitUI(); return false; }
  S.sess = { id: rec.id, name: rec.name, items: rec.items, order: rec.order, seed: rec.seed, queue, i };
  S.pomo = pomoNew(); S.repeater = makeRepeater(_test.repeat || {}); S.sentCount = 0; S.repeated = []; S.repeatCount = 0;
  if (S.reader) S.reader.stop();
  persistSess(); emitUI();
  await start();
  return true;
}
async function advanceSession() {
  const ss = S.sess;
  if (!ss) return;
  const cur = ss.queue[ss.i];
  // Playing outside the session (a chapter picked by hand): the session picks up again at the chapter it was paused on.
  const wasOutside = !!ss.outside, backSeg = ss.resumeSeg | 0;
  if (!wasOutside) savePosition(store, cur.book.id, cur.ch + 1 < S.chapters.length ? cur.ch + 1 : 0, 0); // next time this book starts at its next chapter
  let i = wasOutside ? ss.i : ss.i + 1;
  ss.outside = false; ss.resumeSeg = 0;
  if (i >= ss.queue.length) { finishPlaying("Session finished."); return; }
  ss.i = i; S.status = "Next chapter…"; emitUI();
  if (prefs().chapterSong && !pomoCfg().on) await runBreak({ pomodoro: false });
  if (S.sess !== ss || !S.active) { S.status = ""; return; }
  let ok = false;
  const firstI = i;
  for (; i < ss.queue.length; i++) { ss.i = i; if ((ok = await enterItem(ss.queue[i], wasOutside && i === firstI ? backSeg : 0))) break; }
  S.status = "";
  if (!ok) { finishPlaying("Session finished."); return; }
  S.reader.load(S.segs, { startAt: S.seg }).play();
  S.loadedFor = S.book.id + ":" + S.ch;
  S.reader.mediaSession({ title: S.book.title, artist: "Study Mix", album: S.chapters[S.ch].title });
  savePos(); persistSess(); emitUI();
}
/** End of a book or of the session: the key sentences still waiting are said once more, then everything pauses. */
function finishPlaying(message) {
  const rest = eff().repeat && S.repeater ? S.repeater.flush().slice(0, 3) : [];
  const done = () => {
    S.active = false;
    if (S.sess) { S.sess.i = 0; S.seg = 0; persistSess(); S.sess = null; }
    toast(message); S.engine && S.engine.pauseBed(); emitUI();
  };
  if (rest.length && S.reader) { S.repeated.push(...rest); S.repeatCount += rest.length; speakAside(rest, "Once more: ", done); } else done();
}
export const sessionInfo = () => S.sess && { id: S.sess.id, name: S.sess.name, i: S.sess.i, n: S.sess.queue.length, outside: !!S.sess.outside, queue: S.sess.queue.map((q) => q.book.id + "#" + q.ch) };

/* ------------------------------------------------------- song breaks */
// A break plays your own songs at full volume (not the music volume, never ducked); the voice and the bed rest meanwhile.
async function breakPicker(source) {
  let pool = (await libraryTracks()).filter((t) => t.kind === "local" && !t.fileId);
  if (source === "liked") { const ids = new Set(liked.all().map((t) => t.id)); pool = pool.filter((t) => ids.has(t.id)); }
  else if (/^pl:/.test(source || "")) { const pl = await playlists.get(source.slice(3)).catch(() => null); const ids = new Set(((pl && pl.tracks) || []).map((t) => t.id)); pool = pool.filter((t) => ids.has(t.id)); }
  if (!pool.length) return null;
  let deck = [];
  return async () => {
    for (let n = 0; n < 6; n++) { // a song that can't be read is skipped
      if (!deck.length) deck = pool.slice().sort(() => Math.random() - 0.5);
      const t = deck.pop();
      try { return { t, f: await localFile(t, n === 0) }; } catch {}
    }
    return null;
  };
}
async function runBreak({ pomodoro }) {
  if (S.breaking) return false;
  const eng = ensureEngine(), cfg = pomoCfg();
  S.breaking = true; S.breakAbort = false; S.breakPaused = false; S.breakSong = null;
  const pick = await breakPicker(prefs().breakSource);
  if (!pick) {
    S.breaking = false;
    toast(prefs().breakSource === "liked" ? "No liked songs from your own files yet, so reading carries on." : /^pl:/.test(prefs().breakSource) ? "That playlist has no songs from your library, so reading carries on." : "Your library has no songs yet, so reading carries on.");
    if (pomodoro && S.pomo) S.pomo = pomoToRead(S.pomo);
    return false;
  }
  if (pomodoro) S.pomo = pomoToBreak(S.pomo);
  if (S.reader && live(S.reader)) S.reader.pause();
  eng.holdBed(true); eng.pauseBed(); emitUI();
  let bad = 0;
  try {
    for (;;) {
      const x = await pick();
      if (!x || S.breakAbort) break;
      S.breakSong = x.t; emitUI();
      const why = await eng.playBreakSong(x.f);
      if (why === "error" && ++bad >= 3) break;
      if (S.breakAbort || !S.breaking || !pomodoro) break;
      if (pomoBreakOver(S.pomo, cfg)) break;
    }
  } catch {}
  S.breaking = false; S.breakSong = null; S.breakPaused = false;
  eng.stopBreakSong(); eng.holdBed(false);
  if (S.active) eng.resumeBed();
  if (pomodoro && S.pomo) S.pomo = pomoToRead(S.pomo);
  emitUI();
  return true;
}
async function startPomoBreak() {
  if (S.breaking || !S.pomo) return;
  const ran = await runBreak({ pomodoro: true });
  if (S.active && !S.review && S.reader && S.reader.state === "paused") S.reader.play();
  if (!ran) emitUI();
}
/** "Back to reading": ends the song break now. */
export function endBreak() { S.breakAbort = true; if (S.engine) S.engine.stopBreakSong(); }
export function setPomodoro(cfg) { setPref("pomo", { ...pomoCfg(), ...cfg }); if (cfg.on && !S.pomo) S.pomo = pomoNew(); syncControls(); emitUI(); }
function startTick() { if (S.tick) return; S.lastTick = Date.now(); S.tick = setInterval(tick, 1000); }
function tick() {
  const now = Date.now(), dt = Math.min(5000, now - S.lastTick); S.lastTick = now;
  const cfg = pomoCfg();
  if (cfg.on && S.active && S.pomo) {
    if (S.pomo.phase === "read") {
      if (live(S.reader) || live(S.review)) S.pomo = pomoTick(S.pomo, dt, cfg);
      if (S.pomo.due) { if (!S.pomoDueAt) S.pomoDueAt = now; if (now - S.pomoDueAt > 8000 && !S.reviewing) startPomoBreak(); } else S.pomoDueAt = 0; // normally the break starts at the next sentence
    } else if (S.breaking && !S.breakPaused) {
      S.pomo = pomoTick(S.pomo, dt, cfg);
      if (pomoBreakCut(S.pomo, cfg)) S.engine.stopBreakSong();
    }
  }
  emitUI();
}

/* ------------------------------------------- study without knowing */
// A second reader says an aside (a repeated key sentence) while the main one waits.
function speakAside(lines, label, then) {
  const main = S.reader;
  if (!main) { then && then(); return; }
  S.reviewing = true; S.reviewIsRecap = false; S.reviewLabel = label; S.reviewText = lines.join(" ");
  main.pause();
  const rr = makeReader(main.voice, eff().speed);
  S.review = rr;
  rr.on("state", (st) => {
    if (st !== "ended" && st !== "error") return;
    rr.destroy(); if (S.review === rr) S.review = null; else return;
    S.reviewing = false; S.reviewText = ""; S.reviewLabel = ""; emitUI();
    if (then) then(); else if (S.active) main.play();
  });
  rr.load(lines).play();
  emitUI();
}
/** Drift mode: count sentences, queue a key sentence now and then, and say due ones once more. true when an aside started. */
function maybeRepeat(i) {
  if (!eff().repeat || !S.repeater || S.reviewing || S.breaking || !S.reader || S.reader.state !== "playing") return false;
  const key = S.book.id + ":" + S.ch + ":" + i;
  if (key === S.lastCounted) return false;
  S.lastCounted = key; S.sentCount++;
  S.repeater.note(S.segs, i, S.sentCount);
  const t = S.repeater.take(S.sentCount);
  if (!t) return false;
  S.repeated.push(t); S.repeatCount++;
  speakAside([t], "Once more: ");
  return true;
}

/* ------------------------------------------------------- sleep timer */
function clearSleep() { if (S.cancelSleep) { S.cancelSleep(); S.cancelSleep = null; } clearInterval(S.sleepTimer); S.sleepTimer = 0; S.sleepAt = 0; if (S.engine) S.engine.restoreMaster(); }
export function setSleep(minutes, quiet) {
  clearSleep();
  setPref("sleep", minutes);
  if (minutes > 0) {
    ensureEngine();
    S.sleepAt = Date.now() + minutes * 60000;
    S.cancelSleep = S.engine.scheduleSleep(S.sleepAt, fadeMs(minutes));
    S.sleepTimer = setInterval(() => {
      if (Date.now() >= S.sleepAt) { clearSleep(); pause(); toast("Sleep timer finished. Good night."); }
      emitUI();
    }, 1000);
    if (!quiet) toast(`Fading out in ${minutes} minutes.`);
  }
  emitUI();
}

/* ------------------------------------------------------ gentle review */
function scheduleReview(minutes) { setPref("review", minutes); S.reviewAt = nextReviewAt(Date.now(), minutes); S.reviewFrom = S.seg; }
function maybeReview(i) {
  if (!S.reviewAt || S.reviewing || Date.now() < S.reviewAt || !S.reader || S.reader.state !== "playing") return;
  const pick = pickKeySentence(S.segs, S.reviewFrom, i - 1);
  const mins = prefs().review;
  S.reviewAt = nextReviewAt(Date.now(), mins); S.reviewFrom = i;
  if (!pick) return;
  S.reviewing = true; S.reviewIsRecap = false; S.reviewLabel = ""; S.reviewText = pick.text;
  const main = S.reader;
  main.pause();
  const rr = makeReader(main.voice, main.speed);
  S.review = rr;
  rr.on("state", (s) => {
    if (s !== "ended" && s !== "error") return;
    rr.destroy(); if (S.review === rr) S.review = null;
    S.reviewing = false; S.reviewText = ""; emitUI();
    if (S.active) main.play();
  });
  rr.load(["Quick review.", pick.text]).play();
  emitUI();
}

/* ------------------------------------------------------- chapter recap */
// "Chapter recap." plus 3-5 key sentences, spoken by a second reader (like the gentle review). At a chapter's end
// (when the option is on) it runs, then continues with `cont` (the next chapter); "Recap now" runs it on what has been read so far.
function cancelRecap() {
  S.recapCont = null;
  if (S.review) { S.review.destroy(); S.review = null; }
  S.reviewing = false; S.reviewText = "";
}
function recapThen(cont, { upTo } = {}) {
  const picks = pickRecap(S.segs, { starts: S.starts, to: upTo });
  if (!picks.length) { cont && cont(); return false; }
  const main = S.reader;
  S.reviewing = true; S.reviewIsRecap = true; S.reviewLabel = ""; S.reviewText = picks.map((x) => x.text).join(" "); S.recapCont = cont || null;
  S.recapPicks = picks.map((x) => x.text); S.recapCount = (S.recapCount || 0) + 1;
  const rr = makeReader(main.voice, main.speed);
  S.review = rr;
  rr.on("state", (s) => {
    if (s !== "ended" && s !== "error") return;
    rr.destroy(); if (S.review === rr) S.review = null; else return;
    const c = S.recapCont; S.recapCont = null;
    S.reviewing = false; S.reviewText = ""; emitUI();
    if (c && S.active) c(); else if (S.active && !c) main.play();
  });
  rr.on("error", (e) => toast("The recap stopped: " + (e && e.message || e)));
  rr.load([RECAP_INTRO, ...picks.map((x) => x.text)]).play();
  emitUI();
  return true;
}
/** "Recap now": pauses the reading, recaps the chapter so far (the whole chapter when only a little has been read), then carries on. */
export function recapNow() {
  if (!S.book || !S.segs.length || S.review || !S.reader || !S.active) {
    if (S.book && !S.active && !S.review) toast("Press play first, then Recap now.");
    return false;
  }
  const upTo = S.seg >= 8 ? S.seg : undefined;
  if (!pickRecap(S.segs, { starts: S.starts, to: upTo }).length) { toast("Not enough text yet for a recap."); return false; }
  S.reader.pause();
  return recapThen(null, { upTo });
}

/* ------------------------------------------------------- deep link */
async function openLinked(id, chParam) {
  if (S.book && S.book.id === id && !chParam) { return true; }
  const n = /^\d{1,4}$/.test(String(chParam || "")) ? +chParam - 1 : null;
  let b = null;
  try { b = id === SAMPLE_ID ? SAMPLE_BOOK : await apiBook(id); } catch {}
  const idle = () => { if (!S.active && !S.review) S.book = null; return false; }; // failed link: show the book list
  if (!b) { toast("That book isn't on this device yet. Open it in FreeBooks first, then listen here."); return idle(); }
  if (cleanMode() && isAdult({ subjects: b.subjects })) { toast("That book is hidden by Clean mode."); return idle(); }
  if (S.reader && S.active) stop();
  cancelRecap();
  return openBook(b, { ch: n });
}

/* ------------------------------------------------------------- the page */
const B = { items: [], order: "order", name: "", editId: null }; // the session being built (kept while you browse FreeMusic)
const fmtLeft = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const voiceLabel = async (id) => { if (!id) return "Automatic"; try { const v = (await listVoices()).find((x) => x.id === id); return v ? v.name : id; } catch { return id; } };

export async function studyMixPage(params, query) {
  const root = h("div.page.studymix");
  const p0 = prefs();
  const bookList = h("div.sm-books");
  const stage = h("div.sm-stage", { "aria-live": "off" });
  const curEl = h("p.sm-cur"), n1 = h("p.sm-next.n1"), n2 = h("p.sm-next.n2"), n3 = h("p.sm-next.n3");
  stage.append(curEl, n1, n2, n3);
  // Polite live region for screen readers: play/pause changes at once, the current sentence at most every 20 s
  // (the voice is already speaking it, so announcing every sentence would talk over the reading).
  const liveSay = h("p.sr-only.sm-live", { role: "status", "aria-live": "polite", "aria-atomic": "true" });
  const SAY = { last: 0, text: "", playing: null };
  const say = (t) => { liveSay.textContent = ""; setTimeout(() => { liveSay.textContent = t; }, 30); };
  let wasShown = null; // moves focus to the new screen's heading when the picker and the player swap
  const bookTitle = h("h2.sm-book"), chSel = h("select.input", { "aria-label": "Chapter", onchange: () => changeChapter(+chSel.value) });
  const playBtn = h("button.icon-btn.fill.lg", { type: "button", "aria-label": "Play or pause", onclick: () => toggle() });
  const prog = h("div.sm-prog", h("i")), progText = h("span.small.muted");
  const voiceBtn = btn("mic", "Voice: …", async () => { const id = await openVoicePicker({ value: S.reader ? S.reader.voice : prefs().voice || undefined, title: "Reading voice" }); if (id) changeVoice(id); }, "ghost sm sm-voice");
  const speed = h("input.range", { type: "range", min: "0.6", max: "1.6", step: "0.05", value: String(p0.speed), "aria-label": "Reading speed" });
  const speedOut = h("span.small.muted", p0.speed.toFixed(2) + "×");
  speed.oninput = () => { rangeFill(speed); speedOut.textContent = (+speed.value).toFixed(2) + "×"; speed.setAttribute("aria-valuetext", speedOut.textContent); };
  speed.onchange = () => { setPref("speed", +speed.value); applyEffective(); };
  const driftOn = () => prefs().mode === "drift";
  // The music slider is the drift volume in "Study without knowing"; the voice slider then follows it (35%) and is locked.
  const slider = (label, keyFn, id) => {
    const out = h("span.small.muted");
    const r = h("input.range", { type: "range", min: "0", max: "1", step: "0.01", id, "aria-label": label,
      oninput: () => { rangeFill(r); out.textContent = Math.round(r.value * 100) + "%"; r.setAttribute("aria-valuetext", out.textContent); if (!r.disabled) { setPref(keyFn(), +r.value); applyEffective(); syncControls(); } } });
    return { el: h("label.field", h("span", label + " ", out), r), r, out, key: keyFn };
  };
  const voiceVolS = slider("Voice volume", () => "voiceVol", "sm-voicevol");
  const musicVolS = slider("Music volume", () => (driftOn() ? "driftVol" : "musicVol"), "sm-musicvol");
  const voiceVol = voiceVolS.el, musicVol = musicVolS.el;
  const bedSel = h("select.input", { id: "sm-bed", "aria-label": "Background", onchange: async () => { setPref(driftOn() ? "driftBed" : "bed", bedSel.value); stopPreview(); drawRadio(); if (S.active || S.engine) { await applyBed(); } drawRadio(); emitUI(); } },
    BED_KINDS.map(([v, l]) => h("option", { value: v, selected: p0.bed === v }, l)));
  const radioBox = h("div.sm-radio", { hidden: true });
  let radioKey = "";
  function drawRadio() {
    const kind = eff().bed;
    radioBox.hidden = !(kind === "radio" || kind === "audius");
    if (radioBox.hidden) { radioKey = ""; return; }
    const r0 = S.radio || {}, key = [kind, r0.list && r0.list.length, r0.error, !!r0.loading, S.radioNow, (prefs().radioStation || {}).uuid, S.prev && S.prev.id, S.audiusQueue && S.audiusQueue.length].join("|");
    if (key === radioKey) return;
    radioKey = key;
    clear(radioBox);
    if (kind === "audius") {
      radioBox.append(h("p.small.muted.sm-audius", "Audius: free tracks by independent artists. A few calm ones (lofi study, ambient, piano) play as the background, with the same volume and ducking."));
      if (S.audiusQueue) radioBox.append(h("ul.small.muted.sm-aulist", { style: "margin:0;padding-left:1.1em" }, S.audiusQueue.map((t) => h("li", cleanIf(t.title) + " · " + cleanIf(t.artist)))));
      return;
    }
    const r = S.radio || (S.radio = { list: null, loading: null, error: "" });
    if (!r.list) {
      radioBox.append(h("p.small.muted.sm-radio-status", { role: "status" }, r.error ? "Couldn't load stations (" + r.error + "). " : "Finding live stations…"), r.error ? h("button.btn.ghost.sm", { type: "button", onclick: () => { r.error = ""; radioKey = ""; drawRadio(); } }, "Try again") : null);
      if (!r.loading && !r.error) radioList().then(() => drawRadio(), () => drawRadio());
      return;
    }
    const chosen = (prefs().radioStation || {}).uuid, playing = S.radioNow || chosen;
    radioBox.append(h("div.small.muted", "Live stations, most voted first. Play picks one (remembered); if it fails, the next one plays."),
      h("div.sm-stations", { style: "max-height:260px;overflow-y:auto;display:grid;gap:4px" }, r.list.map((s) => h("div.row.sm-station" + (s.uuid === playing ? ".on" : ""), { "data-uuid": s.uuid, style: s.uuid === playing ? "font-weight:600" : "" },
        h("span.grow", s.name, h("span.small.muted.block", [s.tags.join(", "), s.votes ? s.votes + " votes" : ""].filter(Boolean).join(" · "))),
        h("button.btn.ghost.sm.sm-st-prev", { type: "button", "aria-label": "Preview " + s.name, onclick: () => { previewStation(s); drawRadio(); } }, S.prev && S.prev.id === s.uuid ? "Stop preview" : "Preview"),
        h("button.btn.sm.sm-st-play", { type: "button", "aria-label": "Play " + s.name, "aria-pressed": String(s.uuid === chosen), onclick: () => chooseStation(s) }, s.uuid === chosen ? "Chosen" : "Play")))));
  }
  async function chooseStation(s) {
    setPref("radioStation", savedStation(s)); stopPreview();
    if (S.active || S.engine) await applyBed(); else toast("Saved. It plays when you press play.");
    drawRadio(); emitUI();
  }
  S.drawRadio = drawRadio;
  const duckSel = h("select.input", { id: "sm-duck", "aria-label": "Auto-duck", onchange: () => { setPref("duck", duckSel.value); applyEffective(); } },
    DUCK_LEVELS.map(([v, l]) => h("option", { value: v, selected: p0.duck === v }, l)));
  const sleepSel = h("select.input", { id: "sm-sleep", "aria-label": "Sleep timer", onchange: () => setSleep(+sleepSel.value) },
    SLEEP_OPTIONS.map(([v, l]) => h("option", { value: String(v), selected: (S.sleepAt ? p0.sleep : 0) === v }, l)));
  const sleepNote = h("span.small.muted");
  const revSel = h("select.input", { id: "sm-review", "aria-label": "Gentle review", onchange: () => scheduleReview(+revSel.value) },
    REVIEW_OPTIONS.map(([v, l]) => h("option", { value: String(v), selected: p0.review === v }, l)));
  const recapBox = h("input", { type: "checkbox", id: "sm-recap", checked: p0.recap !== false, onchange: () => setPref("recap", recapBox.checked) });
  const recapRow = h("label.row.tg.sm-recap", h("span.grow", "Recap at chapter end", h("span.small.muted.block", "Says \"Chapter recap.\" and 3 to 5 key sentences, then goes on to the next chapter")), h("span.switch", recapBox, h("i")));
  const recapBtn = btn("note", "Recap now", () => recapNow(), "ghost sm sm-recapnow");
  const ready = h("p.sm-ready.small", { role: "status" }, "Ready. Press the play button to listen.");
  const note = h("p.small.muted.sm-note");
  const reviewLine = h("p.sm-review.small");
  const statusEl = h("p.small.muted.sm-status", { role: "status" });
  const sessLine = h("p.small.muted.sm-sessline", { hidden: true });
  const phaseEl = h("p.sm-phase.small", { role: "timer", hidden: true });
  const endBreakBtn = btn("next", "Back to reading", () => endBreak(), "ghost sm sm-endbreak");
  endBreakBtn.hidden = true;
  const player = h("section.sm-player", { hidden: true },
    h("div.row.wrap", h("div.grow", bookTitle, chSel), btn("back", "Change book", () => { if (S.reader && S.active) stop(); S.book = null; S.sess = null; refresh(); }, "ghost sm")),
    sessLine, phaseEl, stage, reviewLine, ready,
    h("div.sm-transport", iconBtn("prev", "Previous sentence", () => skip(-1)), playBtn, iconBtn("next", "Next sentence", () => skip(1)), recapBtn, endBreakBtn),
    h("div.sm-progwrap", prog, progText), liveSay,
    h("div.sm-grid",
      h("div.stack", voiceBtn, h("label.field", h("span", "Speed ", speedOut), speed), voiceVol),
      h("div.stack", h("label.field", h("span", "Background"), bedSel), radioBox, musicVol, h("label.field", h("span", "Auto-duck (music dips while the voice speaks)"), duckSel)),
      h("div.stack", h("label.field", h("span", "Sleep timer (fades out) ", sleepNote), sleepSel), h("label.field", h("span", "Gentle review (replays a key sentence)"), revSel), recapRow)),
    note, statusEl);

  let filter = "all", books = null;
  const chips = h("div.chips", { role: "group", "aria-label": "Book type" }, [["all", "All books"], ["scanned", "Scanned textbooks"], ["own", "My books"]].map(([k, l]) =>
    h("button.chip" + (k === filter ? ".on" : ""), { type: "button", "data-f": k, "aria-pressed": String(k === filter), onclick: (e) => { filter = k; chips.querySelectorAll(".chip").forEach((c) => { c.classList.toggle("on", c === e.currentTarget); c.setAttribute("aria-pressed", String(c === e.currentTarget)); }); drawBooks(); } }, l)));
  const sessionsEl = h("section.sm-sessions", { "aria-label": "Sessions" });
  const builderEl = h("section.sm-builder", { "aria-label": "Your session", hidden: true });
  let chooser = null; // { id, chapters: [{ i, title, on }] } while picking chapters to add
  const picker = h("section.sm-picker", sessionsEl, builderEl, h("h2", "Pick a book"), chips, bookList);
  function drawBooks() {
    clear(bookList);
    if (!books) { bookList.append(h("p.muted", "Looking for your books…")); return; }
    const list = books.filter((b) => filter === "all" || (filter === "scanned" ? b.scanned : !b.scanned));
    if (filter === "all") list.push(SAMPLE_BOOK);
    if (!list.length) {
      bookList.append(emptyState("book", books.length ? "Nothing in this group" : "No books on this device yet", books.length ? "Try another group above." : "Add a book or scan a textbook in FreeBooks, then come back.",
        h("a.btn.primary", { href: "../FreeBooks/" }, "Open FreeBooks")));
      return;
    }
    if (!books.length && filter === "all") bookList.append(h("p.muted.small", "Try the sample now, or add your own books and scanned textbooks in ", h("a", { href: "../FreeBooks/" }, "FreeBooks"), "."));
    bookList.append(h("div.list", list.map((b) => {
      const pos = getPosition(store, b.id);
      const row = h("div.sm-rowwrap", { "data-id": b.id },
        h("button.item.clickable.sm-book-row", { type: "button", "data-id": b.id, onclick: async () => { if (S.reader && S.active) stop(); if (await openBook(b)) { refresh(); } } },
          h("div.meta", h("div.title", cleanIf(b.title)), h("div.sub", [b.author && cleanIf(b.author), b.scanned ? "Scanned textbook" : "", b.sample ? "Built-in sample, try it now" : "", b.chapters ? b.chapters + " chapters" : "", pos ? "continue at chapter " + (pos.ch + 1) : ""].filter(Boolean).join(" · ")))),
        h("button.btn.ghost.sm.sm-add", { type: "button", "data-id": b.id, "aria-label": "Add " + cleanIf(b.title) + " to session", onclick: () => addToSession(b) }, "+ Add to session"));
      if (chooser && chooser.id === b.id) return h("div.sm-rowgroup", row, chooserEl(b));
      return row;
    })));
  }
  // "+ Add to session": a book with one readable chapter is added at once, else its chapters are offered (all ticked).
  async function addToSession(b) {
    let chs;
    try { chs = (await getChapters(b.id)).map((c, i) => ({ i, title: c.title, chars: c.chars })).filter((c) => c.chars > 0); } catch { chs = []; }
    if (!chs.length) { toast("That book has no readable text on this device yet. Open it once in FreeBooks."); return; }
    if (chs.length === 1) { addChapters(b, chs); return; }
    chooser = { id: b.id, chapters: chs.map((c) => ({ ...c, on: true })) };
    drawBooks();
  }
  function addChapters(b, chs) {
    const before = B.items.length;
    B.items = addItems(B.items, chs.map((c) => ({ bookId: b.id, ch: c.i, chTitle: c.title || "Part " + (c.i + 1), book: bookRef(b) })));
    chooser = null; drawBuilder(); drawBooks();
    toast(B.items.length > before ? `Added ${B.items.length - before} chapter${B.items.length - before === 1 ? "" : "s"} to your session.` : "Already in your session.");
  }
  function chooserEl(b) {
    const boxes = chooser.chapters.map((c) => h("label.row.sm-chapter", h("input", { type: "checkbox", checked: c.on, "data-ch": c.i, onchange: (e) => { c.on = e.target.checked; } }), h("span.grow", `${c.i + 1}. ${cleanIf(c.title) || "Part " + (c.i + 1)}`)));
    const setAll = (v) => { chooser.chapters.forEach((c) => { c.on = v; }); drawBooks(); };
    return h("div.sm-chooser", h("p.small.muted", "Chapters to add"), ...boxes,
      h("div.row.wrap", btn("add", "Add chapters", () => { const on = chooser.chapters.filter((c) => c.on); if (!on.length) { toast("Tick at least one chapter."); return; } addChapters(b, on); }, "primary sm sm-addchapters"),
        btn("", "All", () => setAll(true), "ghost sm"), btn("", "None", () => setAll(false), "ghost sm"), btn("close", "Cancel", () => { chooser = null; drawBooks(); }, "ghost sm")));
  }

  /* ---- the session being built */
  let dragFrom = null;
  const nameInput = h("input.input.sm-sessname", { type: "text", placeholder: "Session name", "aria-label": "Session name", maxlength: "60", oninput: () => { B.name = nameInput.value; } });
  function draftRec() {
    return { id: B.editId || newSessionId(), name: (B.name || "").trim() || "Study session " + (loadSessions(store).length + 1), items: B.items, order: B.order, seed: (Math.random() * 4294967295) >>> 0 };
  }
  function drawBuilder() {
    clear(builderEl);
    builderEl.hidden = !B.items.length;
    if (!B.items.length) return;
    nameInput.value = B.name;
    const items = h("ol.sm-items", B.items.map((it, i) => h("li.sm-item", { "data-i": String(i), draggable: "true",
      ondragstart: (e) => { dragFrom = i; try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); } catch {} },
      ondragover: (e) => e.preventDefault(),
      ondrop: (e) => { e.preventDefault(); if (dragFrom != null && dragFrom !== i) { B.items = moveItem(B.items, dragFrom, i); drawBuilder(); } dragFrom = null; } },
      h("span.sm-grip", { "aria-hidden": "true", html: icon("drag") }),
      h("span.grow.sm-itemtext", h("b", cleanIf(it.book.title)), " · ", `${it.ch + 1}. ${cleanIf(it.chTitle)}`),
      h("button.icon-btn.sm-up", { type: "button", "aria-label": "Move up", disabled: i === 0, onclick: () => { B.items = moveItem(B.items, i, i - 1); drawBuilder(); } }, "↑"),
      h("button.icon-btn.sm-down", { type: "button", "aria-label": "Move down", disabled: i === B.items.length - 1, onclick: () => { B.items = moveItem(B.items, i, i + 1); drawBuilder(); } }, "↓"),
      iconBtn("close", "Remove from session", () => { B.items = removeItem(B.items, i); drawBuilder(); }))));
    const orderChips = h("div.chips.sm-order", { role: "group", "aria-label": "Play order" }, ORDER_MODES.map(([k, l]) =>
      h("button.chip" + (B.order === k ? ".on" : ""), { type: "button", "data-order": k, "aria-pressed": String(B.order === k), onclick: () => { B.order = k; drawBuilder(); } }, l)));
    const hint = { order: "Plays the list from top to bottom.", interleave: "Switches book every chapter, good for mixed practice.", shuffle: "Plays the chapters in a random order." }[B.order];
    builderEl.append(h("h2", `Your session (${B.items.length})`), items, orderChips, h("p.small.muted", hint),
      h("div.row.wrap", nameInput,
        btn("play", "Start session", async () => { const rec = draftRec(); B.editId = rec.id; saveSession(store, { ...rec, cursor: 0, seg: 0 }); drawSessions(); if (await beginSession(rec)) refresh(); }, "primary sm-start"),
        btn("check", "Save", () => { const rec = draftRec(); B.editId = rec.id; saveSession(store, { ...rec, cursor: 0, seg: 0 }); drawSessions(); toast("Session saved."); }, "ghost sm sm-save"),
        btn("delete", "Clear", () => { B.items = []; B.name = ""; B.editId = null; drawBuilder(); }, "ghost sm")));
  }
  function drawSessions() {
    clear(sessionsEl);
    const all = loadSessions(store);
    if (!all.length) { sessionsEl.hidden = true; return; }
    sessionsEl.hidden = false;
    sessionsEl.append(h("h2", "Sessions"), h("div.list", all.map((x) => {
      const prog = (x.cursor | 0) > 0 || (x.seg | 0) > 0;
      return h("div.item.sm-sess", { "data-id": x.id },
        h("div.meta", h("div.title", x.name), h("div.sub", describeSession(x) + (prog && x.queue ? ` · at chapter ${Math.min(x.queue.length, (x.cursor | 0) + 1)} of ${x.queue.length}` : ""))),
        btn("play", prog ? "Resume" : "Play", async () => { if (await beginSession(x, { resume: prog })) refresh(); }, "primary sm sm-resume"),
        btn("edit", "Edit", () => { B.items = x.items.slice(); B.order = x.order || "order"; B.name = x.name; B.editId = x.id; drawBuilder(); builderEl.scrollIntoView && builderEl.scrollIntoView({ block: "nearest" }); }, "ghost sm sm-edit"),
        iconBtn("delete", "Delete session", () => { deleteSession(store, x.id); if (B.editId === x.id) B.editId = null; drawSessions(); }));
    })));
  }
  function refresh() {
    const has = !!S.book;
    picker.hidden = has; player.hidden = !has;
    statusEl.textContent = S.status || "";
    if (wasShown !== null && wasShown !== has) setTimeout(() => { const t = has ? bookTitle : picker.querySelector("h2:last-of-type"); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); } }, 0);
    wasShown = has;
    if (!has) { drawSessions(); return; }
    bookTitle.textContent = cleanIf(S.book.title);
    if (chSel.dataset.book !== S.book.id) {
      chSel.dataset.book = S.book.id;
      clear(chSel).append(...S.chapters.map((c, i) => h("option", { value: String(i) }, `${i + 1}. ${cleanIf(c.title) || "Part " + (i + 1)}`)));
    }
    chSel.value = String(S.ch);
    const segs = S.segs, i = Math.min(S.seg, Math.max(0, segs.length - 1));
    // Displayed text is masked in Clean mode (same length, so nothing shifts); the reader gets the original and bleeps it.
    curEl.textContent = cleanIf(segs[i] || "This chapter has no text.");
    n1.textContent = cleanIf(segs[i + 1] || ""); n2.textContent = cleanIf(segs[i + 2] || ""); n3.textContent = cleanIf(segs[i + 3] || "");
    const playing = live(S.reader) || live(S.review) || (S.breaking && !S.breakPaused);
    // session / Pomodoro lines
    const ss = S.sess, pc = pomoCfg();
    sessLine.hidden = !ss;
    if (ss && ss.outside) sessLine.textContent = `Session "${ss.name}" paused, playing outside the session · it resumes at chapter ${ss.i + 1} of ${ss.queue.length} when this chapter ends`;
    else if (ss) { const nx = ss.queue[ss.i + 1]; sessLine.textContent = `Session "${ss.name}" · chapter ${ss.i + 1} of ${ss.queue.length}` + (nx ? ` · next: ${cleanIf(nx.book.title)}, ${cleanIf(nx.chTitle)}` : " · last chapter"); }
    const showPhase = pc.on && S.active && !!S.pomo;
    phaseEl.hidden = !showPhase;
    if (showPhase) phaseEl.textContent = S.pomo.phase === "break" ? `Song break · ${fmtClock(pomoLeft(S.pomo, pc))} left` + (S.breakSong ? " · " + cleanIf(S.breakSong.title) : "") : `Reading · ${fmtClock(pomoLeft(S.pomo, pc))} left` + (S.pomo.due ? " · break at the next sentence" : "");
    endBreakBtn.hidden = !S.breaking;
    if (S.breaking) { curEl.textContent = S.breakSong ? "Song break: " + cleanIf(S.breakSong.title) : "Song break"; n1.textContent = ""; n2.textContent = ""; n3.textContent = ""; }
    ready.hidden = S.active || !!S.review;
    playBtn.innerHTML = icon(playing ? "pause" : "play");
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    if (SAY.playing !== null && SAY.playing !== playing) { SAY.last = Date.now(); say(playing ? "Playing" : "Paused"); }
    else if (playing && !S.breaking && curEl.textContent && curEl.textContent !== SAY.text && Date.now() - SAY.last >= 20000) { SAY.last = Date.now(); say(curEl.textContent); }
    SAY.playing = playing; SAY.text = curEl.textContent;
    prog.firstChild.style.width = segs.length ? ((i + 1) / segs.length) * 100 + "%" : "0%";
    progText.textContent = `Sentence ${segs.length ? i + 1 : 0} of ${segs.length}`;
    sleepNote.textContent = S.sleepAt ? "· " + fmtLeft(S.sleepAt - Date.now()) + " left" : "";
    if (!S.sleepAt && sleepSel.value !== "0") sleepSel.value = "0";
    reviewLine.textContent = S.reviewing ? (S.reviewLabel || (S.reviewIsRecap ? "Chapter recap: " : "Quick review: ")) + cleanIf(S.reviewText || "") : "";
    const r = S.reader;
    note.textContent = r && !r.output ? "This voice is a system voice: it plays through your device's speech engine, so it can't be mixed or ducked precisely. Pick a natural voice for the full mix." : S.nowSong ? "Music: " + cleanIf(S.nowSong.title) : "";
    voiceLabel(r ? r.voice : prefs().voice).then((l) => { voiceBtn.lastChild.textContent = "Voice: " + l; });
  }
  /* ---- mode, options */
  const modeBtns = MODES.map(([k, l]) => h("button.chip", { type: "button", "data-mode": k, onclick: () => setMode(k) }, l));
  const modeBar = h("div.chips.sm-modes", { role: "group", "aria-label": "Study mode" }, modeBtns);
  const driftNote = h("p.small.muted.sm-driftnote", { hidden: true }, "Music at normal volume, the voice reads softly underneath (35% of the music level), a little slower with longer pauses, and key sentences come back once later.");
  async function setMode(k) {
    setPref("mode", k); applyEffective();
    if (S.active && S.engine) { const want = eff().bed, have = S.engine.bedKind; if ((want === "liked" ? "songs" : want) !== have) await applyBed(); }
    sync(); emitUI();
  }
  const chSongBox = h("input", { type: "checkbox", id: "sm-chsong", checked: !!p0.chapterSong, onchange: () => { setPref("chapterSong", chSongBox.checked); } });
  const sourceSel = h("select.input", { id: "sm-source", "aria-label": "Songs for breaks", onchange: () => setPref("breakSource", sourceSel.value) },
    h("option", { value: "all" }, "All my songs"), h("option", { value: "liked" }, "My liked songs"));
  playlists.all().then((pls) => { for (const pl of pls) if (pl.tracks && pl.tracks.length) sourceSel.append(h("option", { value: "pl:" + pl.id }, "Playlist: " + pl.name)); sourceSel.value = prefs().breakSource || "all"; }).catch(() => {});
  const pomoBox = h("input", { type: "checkbox", id: "sm-pomo", onchange: () => setPomodoro({ on: pomoBox.checked }) });
  const pomoRead = h("select.input", { id: "sm-pomo-read", "aria-label": "Read for", onchange: () => setPomodoro({ readMin: +pomoRead.value }) }, POMO_READ_OPTIONS.map((m) => h("option", { value: String(m) }, m + " minutes")));
  const pomoBreak = h("select.input", { id: "sm-pomo-break", "aria-label": "Song break", onchange: () => setPomodoro({ breakMin: +pomoBreak.value }) }, POMO_BREAK_OPTIONS.map((m) => h("option", { value: String(m) }, m + " minutes")));
  const optsPanel = h("details.sm-opts", h("summary", "Session options"),
    h("div.stack", { style: "padding: 4px 0 8px" },
      h("label.row.tg", h("span.grow", "Song between chapters", h("span.small.muted.block", "One of your own songs at full volume, then reading resumes")), h("span.switch", chSongBox, h("i"))),
      h("label.field", h("span", "Songs for breaks come from"), sourceSel),
      h("label.row.tg", h("span.grow", "Pomodoro", h("span.small.muted.block", "Read, then a song break of about the break time (songs play until it has passed), then repeat. Replaces the song between chapters.")), h("span.switch", pomoBox, h("i"))),
      h("div.row.wrap", h("label.field", h("span", "Read for"), pomoRead), h("label.field", h("span", "Song break"), pomoBreak))));
  function sync() {
    const p = prefs(), d = p.mode === "drift", e = eff();
    modeBtns.forEach((b) => { const on = b.dataset.mode === (d ? "drift" : "focus"); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    driftNote.hidden = !d;
    const setR = (sl, v, locked) => { sl.r.value = String(v); sl.r.disabled = !!locked; sl.out.textContent = Math.round(v * 100) + "%"; sl.r.setAttribute("aria-valuetext", sl.out.textContent); rangeFill(sl.r); };
    setR(musicVolS, d ? e.musicVol : p.musicVol, false); setR(voiceVolS, d ? e.voiceVol : p.voiceVol, d);
    duckSel.value = d ? "off" : p.duck; duckSel.disabled = d;
    bedSel.value = d ? (p.driftBed || "drift") : p.bed;
    drawRadio();
    speed.value = String(p.speed); rangeFill(speed); speedOut.textContent = p.speed.toFixed(2) + "×" + (d ? " (reads slower in this mode)" : "");
    chSongBox.checked = !!p.chapterSong; sourceSel.value = [...sourceSel.options].some((o) => o.value === p.breakSource) ? p.breakSource : "all";
    const pc = pomoCfg();
    pomoBox.checked = !!pc.on; pomoRead.value = [...pomoRead.options].some((o) => +o.value === +pc.readMin) ? String(pc.readMin) : (pomoRead.append(h("option", { value: String(pc.readMin) }, pc.readMin + " minutes")), String(pc.readMin));
    pomoBreak.value = [...pomoBreak.options].some((o) => +o.value === +pc.breakMin) ? String(pc.breakMin) : (pomoBreak.append(h("option", { value: String(pc.breakMin) }, pc.breakMin + " minutes")), String(pc.breakMin));
  }
  S.ui = { root, refresh, sync };
  // Deep link: #/studymix?book=<id>[&ch=<n>] opens that book ready to play (no autoplay: browsers need a tap). ch is 1-based.
  const want = query && typeof query.book === "string" ? query.book : "";
  if (want && !(S.book && S.book.id === want && (S.active || S.review) && !query.ch)) openLinked(want, query.ch).then(() => { refresh(); });
  root.append(pageHead("Study Mix"), h("p.muted", "Listen to your textbooks calmly while you study: a natural voice reads over rain, a soft pad or your own songs. Mix several books into a session, take song breaks, or let it sink in quietly. Everything stays on this device."), modeBar, driftNote, optsPanel, picker, player);
  sync(); drawBuilder(); drawSessions(); drawBooks(); refresh();
  listBooks({ readable: true }).then((l) => { books = hideAdult(l, (b) => ({ subjects: b.subjects })); drawBooks(); }).catch(() => { books = []; drawBooks(); });
  const iv = setInterval(() => { if (!root.isConnected) { clearInterval(iv); return; } if (S.sleepAt && !S.tick) refresh(); }, 1000);
  return root;
}

/** For tests and diagnostics. */
export const debug = () => ({ active: S.active, state: S.reader && S.reader.state, seg: S.seg, ch: S.ch, book: S.book && S.book.id, ducked: S.engine ? S.engine.ducked : null,
  duckGain: S.engine ? S.engine.duckGain : null, master: S.engine ? S.engine.masterGain : null, bed: S.engine ? S.engine.bedKind : null, sleepAt: S.sleepAt, reviewing: S.reviewing, recapText: S.reviewIsRecap ? S.reviewText : "", recapPicks: S.recapPicks || [], recapCount: S.recapCount || 0, recap: prefs().recap, viaStream: S.engine ? S.engine.viaStream : null,
  mode: prefs().mode, gap: S.gap, effective: eff(), breaking: S.breaking, breakVol: S.engine ? S.engine.breakVol : null, bedHeld: S.engine ? S.engine.bedHeld : null, breakPlaying: S.engine ? S.engine.breakPlaying : null, breakSong: S.breakSong && S.breakSong.title, pomo: S.pomo && { ...S.pomo }, repeatCount: S.repeatCount, repeated: S.repeated.slice(), sentCount: S.sentCount, session: sessionInfo(), voice: S.reader ? S.reader.voice : null, hasOutput: S.reader ? !!S.reader.output : null, reviewAt: S.reviewAt, speed: S.reader ? S.reader.speed : null, voiceVol: S.engine ? S.engine.voiceVol : null, musicVol: S.engine ? S.engine.musicVol : null,
  bedLevel: S.engine ? S.engine.bedLevel : null, bedMode: S.engine ? S.engine.bedMode : null, bedTime: S.engine ? S.engine.bedTime : null, nowSong: S.nowSong ? S.nowSong.title : null, radioNow: S.radioNow });
export const _S = S;
