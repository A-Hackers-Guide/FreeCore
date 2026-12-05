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
import { libraryTracks, localFile } from "./library.js";
import { pageHead, emptyState, btn } from "./ui.js";
import { createEngine } from "./studymix-audio.js";
import { DUCK_LEVELS, SLEEP_OPTIONS, REVIEW_OPTIONS, BED_KINDS, fadeMs, pickKeySentence, pickRecap, paragraphStarts, RECAP_INTRO, nextReviewAt, getPosition, savePosition, loadPrefs, savePref } from "./studymix-logic.js";

// Tests may put a fake speech engine here ({ synth(text, voiceKey, speed) -> Promise<{ pcm, sr }> }).
export const _test = { engine: null };

const DEFAULT_PREFS = { bed: "rain", voiceVol: 1, musicVol: 0.5, duck: "medium", speed: 1, sleep: 0, review: 0, recap: true, voice: "" };
const prefs = () => ({ ...DEFAULT_PREFS, ...loadPrefs(store) });
const setPref = (k, v) => savePref(store, k, v);

// One session for the whole app: it keeps playing while you browse FreeMusic.
const S = { engine: null, reader: null, review: null, book: null, chapters: [], ch: 0, segs: [], seg: 0, active: false, sleepAt: 0, cancelSleep: null, sleepTimer: 0,
  reviewAt: null, reviewFrom: 0, reviewing: false, text: "", starts: null, recapCont: null, lastSaved: 0, ui: null, status: "" };

const emitUI = () => { if (S.ui && S.ui.root.isConnected) S.ui.refresh(); };

/* -------------------------------------------------------------- engine */
function ensureEngine() {
  if (S.engine) return S.engine;
  S.engine = createEngine({ capNow: () => { const c = +store.get("volumeCap", 1); return c > 0 && c < 1 ? c : 1; } });
  store.on("volumeCap", () => { const c = +store.get("volumeCap", 1); S.engine && S.engine.setCap(c > 0 && c < 1 ? c : 1); });
  const p = prefs();
  S.engine.setVoiceVolume(p.voiceVol); S.engine.setMusicVolume(p.musicVol); S.engine.setDuck(p.duck);
  return S.engine;
}
function makeReader(voice, speed) {
  const eng = ensureEngine();
  return createReader({ voice, speed, audioContext: eng.ctx, destination: eng.voiceGain, engine: _test.engine || undefined });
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
async function applyBed() {
  const eng = ensureEngine(), kind = prefs().bed;
  S.nowSong = null;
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
    S.book = b;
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
    if (Date.now() - S.lastSaved > 2500) savePos();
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
  let ch = S.ch + 1;
  while (ch < S.chapters.length && !S.chapters[ch].chars) ch++;
  if (ch >= S.chapters.length) { S.active = false; savePosition(store, S.book.id, 0, 0); toast("End of the book."); S.engine && S.engine.pauseBed(); emitUI(); return; }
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
  if (!S.reader) { S.reader = makeReader(voice, p.speed); wire(S.reader); }
  else if (S.reader.voice !== voice) S.reader.setVoice(voice);
  S.reader.setSpeed(p.speed);
  if (S.reader.state === "idle" || S.reader.state === "ended" || S.loadedFor !== S.book.id + ":" + S.ch) {
    S.reader.load(S.segs, { startAt: S.seg });
    S.loadedFor = S.book.id + ":" + S.ch;
  }
  S.active = true;
  watch();
  if (eng.bedKind === "none" && p.bed !== "none") await applyBed(); else if (p.bed === "none") eng.stopBed(); else eng.resumeBed();
  if (p.sleep && !S.sleepAt) setSleep(p.sleep, true);
  if (!S.reviewAt) scheduleReview(p.review);
  S.reader.play();
  S.reader.mediaSession({ title: S.book.title, artist: "Study Mix", album: (S.chapters[S.ch] || {}).title || "" });
  watch();
  emitUI();
}
export function pause() { if (S.review) S.review.pause(); if (S.reader) S.reader.pause(); if (S.engine) S.engine.pauseBed(); savePos(); emitUI(); }
export function resume() { if (S.engine) { S.engine.resume(); S.engine.resumeBed(); } if (S.review) S.review.play(); else if (S.reader) S.reader.play(); emitUI(); }
const live = (r) => !!r && (r.state === "playing" || r.state === "loading");
export function toggle() { if (S.review) { if (live(S.review)) pause(); else resume(); } else if (S.reader && (S.reader.state === "playing" || S.reader.state === "loading")) pause(); else if (S.reader && S.reader.state === "paused") resume(); else start(); }
export function stop() {
  savePos();
  S.active = false; S.reviewing = false; S.recapCont = null;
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
  S.status = "Loading chapter…"; emitUI();
  await loadChapter(ch, 0);
  S.status = "";
  if (S.reader) { S.reader.load(S.segs, { startAt: 0 }); S.loadedFor = S.book.id + ":" + ch; if (was) S.reader.play(); }
  savePos(); emitUI();
}
async function changeVoice(id) {
  setPref("voice", id);
  if (S.reader) { S.reader.setVoice(id); watch(); }
  emitUI();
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
  S.reviewing = true; S.reviewIsRecap = false; S.reviewText = pick.text;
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
  S.reviewing = true; S.reviewIsRecap = true; S.reviewText = picks.map((x) => x.text).join(" "); S.recapCont = cont || null;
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
const fmtLeft = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const voiceLabel = async (id) => { if (!id) return "Automatic"; try { const v = (await listVoices()).find((x) => x.id === id); return v ? v.name : id; } catch { return id; } };

export async function studyMixPage(params, query) {
  const root = h("div.page.studymix");
  const p0 = prefs();
  const bookList = h("div.sm-books");
  const stage = h("div.sm-stage", { "aria-live": "off" });
  const curEl = h("p.sm-cur"), n1 = h("p.sm-next.n1"), n2 = h("p.sm-next.n2"), n3 = h("p.sm-next.n3");
  stage.append(curEl, n1, n2, n3);
  const bookTitle = h("h2.sm-book"), chSel = h("select.input", { "aria-label": "Chapter", onchange: () => changeChapter(+chSel.value) });
  const playBtn = h("button.icon-btn.fill.lg", { type: "button", "aria-label": "Play or pause", onclick: () => toggle() });
  const prog = h("div.sm-prog", h("i")), progText = h("span.small.muted");
  const voiceBtn = btn("mic", "Voice: …", async () => { const id = await openVoicePicker({ value: S.reader ? S.reader.voice : prefs().voice || undefined, title: "Reading voice" }); if (id) changeVoice(id); }, "ghost sm sm-voice");
  const speed = h("input.range", { type: "range", min: "0.6", max: "1.6", step: "0.05", value: String(p0.speed), "aria-label": "Reading speed" });
  const speedOut = h("span.small.muted", p0.speed.toFixed(2) + "×");
  speed.oninput = () => { rangeFill(speed); speedOut.textContent = (+speed.value).toFixed(2) + "×"; };
  speed.onchange = () => { setPref("speed", +speed.value); if (S.reader) S.reader.setSpeed(+speed.value); };
  const slider = (label, key, apply, id) => {
    const out = h("span.small.muted", Math.round(p0[key] * 100) + "%");
    const r = h("input.range", { type: "range", min: "0", max: "1", step: "0.01", value: String(p0[key]), id, "aria-label": label,
      oninput: () => { rangeFill(r); out.textContent = Math.round(r.value * 100) + "%"; apply(+r.value); },
      onchange: () => setPref(key, +r.value) });
    return h("label.field", h("span", label + " ", out), r);
  };
  const voiceVol = slider("Voice volume", "voiceVol", (v) => S.engine && S.engine.setVoiceVolume(v), "sm-voicevol");
  const musicVol = slider("Music volume", "musicVol", (v) => S.engine && S.engine.setMusicVolume(v), "sm-musicvol");
  const bedSel = h("select.input", { id: "sm-bed", "aria-label": "Background", onchange: async () => { setPref("bed", bedSel.value); if (S.active || S.engine) { await applyBed(); } emitUI(); } },
    BED_KINDS.map(([v, l]) => h("option", { value: v, selected: p0.bed === v }, l)));
  const duckSel = h("select.input", { id: "sm-duck", "aria-label": "Auto-duck", onchange: () => { setPref("duck", duckSel.value); S.engine && S.engine.setDuck(duckSel.value); } },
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
  const player = h("section.sm-player", { hidden: true },
    h("div.row.wrap", h("div.grow", bookTitle, chSel), btn("back", "Change book", () => { if (S.reader && S.active) stop(); S.book = null; refresh(); }, "ghost sm")),
    stage, reviewLine, ready,
    h("div.sm-transport", iconBtn("prev", "Previous sentence", () => skip(-1)), playBtn, iconBtn("next", "Next sentence", () => skip(1)), recapBtn),
    h("div.sm-progwrap", prog, progText),
    h("div.sm-grid",
      h("div.stack", voiceBtn, h("label.field", h("span", "Speed ", speedOut), speed), voiceVol),
      h("div.stack", h("label.field", h("span", "Background"), bedSel), musicVol, h("label.field", h("span", "Auto-duck (music dips while the voice speaks)"), duckSel)),
      h("div.stack", h("label.field", h("span", "Sleep timer (fades out) ", sleepNote), sleepSel), h("label.field", h("span", "Gentle review (replays a key sentence)"), revSel), recapRow)),
    note, statusEl);

  let filter = "all", books = null;
  const chips = h("div.chips", { role: "group", "aria-label": "Book type" }, [["all", "All books"], ["scanned", "Scanned textbooks"], ["own", "My books"]].map(([k, l]) =>
    h("button.chip" + (k === filter ? ".on" : ""), { type: "button", "data-f": k, "aria-pressed": String(k === filter), onclick: (e) => { filter = k; chips.querySelectorAll(".chip").forEach((c) => { c.classList.toggle("on", c === e.currentTarget); c.setAttribute("aria-pressed", String(c === e.currentTarget)); }); drawBooks(); } }, l)));
  const picker = h("section.sm-picker", h("h2", "Pick a book"), chips, bookList);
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
      return h("button.item.clickable.sm-book-row", { type: "button", "data-id": b.id, onclick: async () => { if (S.reader && S.active) stop(); if (await openBook(b)) { refresh(); } } },
        h("div.meta", h("div.title", cleanIf(b.title)), h("div.sub", [b.author && cleanIf(b.author), b.scanned ? "Scanned textbook" : "", b.sample ? "Built-in sample, try it now" : "", b.chapters ? b.chapters + " chapters" : "", pos ? "continue at chapter " + (pos.ch + 1) : ""].filter(Boolean).join(" · "))));
    })));
  }
  function refresh() {
    const has = !!S.book;
    picker.hidden = has; player.hidden = !has;
    statusEl.textContent = S.status || "";
    if (!has) return;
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
    const playing = live(S.reader) || live(S.review);
    ready.hidden = S.active || !!S.review;
    playBtn.innerHTML = icon(playing ? "pause" : "play");
    playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    prog.firstChild.style.width = segs.length ? ((i + 1) / segs.length) * 100 + "%" : "0%";
    progText.textContent = `Sentence ${segs.length ? i + 1 : 0} of ${segs.length}`;
    sleepNote.textContent = S.sleepAt ? "· " + fmtLeft(S.sleepAt - Date.now()) + " left" : "";
    if (!S.sleepAt && sleepSel.value !== "0") sleepSel.value = "0";
    reviewLine.textContent = S.reviewing ? (S.reviewIsRecap ? "Chapter recap: " : "Quick review: ") + cleanIf(S.reviewText || "") : "";
    const r = S.reader;
    note.textContent = r && !r.output ? "This voice is a system voice: it plays through your device's speech engine, so it can't be mixed or ducked precisely. Pick a natural voice for the full mix." : S.nowSong ? "Music: " + cleanIf(S.nowSong.title) : "";
    voiceLabel(r ? r.voice : prefs().voice).then((l) => { voiceBtn.lastChild.textContent = "Voice: " + l; });
  }
  S.ui = { root, refresh };
  // Deep link: #/studymix?book=<id>[&ch=<n>] opens that book ready to play (no autoplay: browsers need a tap). ch is 1-based.
  const want = query && typeof query.book === "string" ? query.book : "";
  if (want && !(S.book && S.book.id === want && (S.active || S.review) && !query.ch)) openLinked(want, query.ch).then(() => { refresh(); });
  root.append(pageHead("Study Mix"), h("p.muted", "Listen to your textbooks calmly while you study: a natural voice reads over rain, a soft pad or your own songs. Everything stays on this device."), picker, player);
  drawBooks(); refresh();
  listBooks({ readable: true }).then((l) => { books = hideAdult(l, (b) => ({ subjects: b.subjects })); drawBooks(); }).catch(() => { books = []; drawBooks(); });
  const iv = setInterval(() => { if (!root.isConnected) { clearInterval(iv); return; } if (S.sleepAt) refresh(); }, 1000);
  return root;
}

/** For tests and diagnostics. */
export const debug = () => ({ active: S.active, state: S.reader && S.reader.state, seg: S.seg, ch: S.ch, book: S.book && S.book.id, ducked: S.engine ? S.engine.ducked : null,
  duckGain: S.engine ? S.engine.duckGain : null, master: S.engine ? S.engine.masterGain : null, bed: S.engine ? S.engine.bedKind : null, sleepAt: S.sleepAt, reviewing: S.reviewing, recapText: S.reviewIsRecap ? S.reviewText : "", recapPicks: S.recapPicks || [], recapCount: S.recapCount || 0, recap: prefs().recap, viaStream: S.engine ? S.engine.viaStream : null,
  voice: S.reader ? S.reader.voice : null, hasOutput: S.reader ? !!S.reader.output : null, reviewAt: S.reviewAt, speed: S.reader ? S.reader.speed : null, voiceVol: S.engine ? S.engine.voiceVol : null, musicVol: S.engine ? S.engine.musicVol : null });
export const _S = S;
