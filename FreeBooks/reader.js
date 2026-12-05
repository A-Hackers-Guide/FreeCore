// FreeBooks reader. One chapter is laid out at a time, either paginated with
// CSS columns (one or two pages per screen) or as a continuous scroll.
// Positions are stored as { ch, off } where `off` is a character offset into
// the chapter's text, so they survive font, size, margin and screen changes.
// Highlights use the same offsets; read-aloud and search hits are drawn with
// the CSS Custom Highlight API (no DOM changes).
import { h, icon, iconBtn, toast, dialog, menu, confirmDialog, promptDialog, shortcut, registerCommand, keepAwake, device, clamp,
  debounce, shareOrCopy, sendToMessenger, downloadBlob, rangeFill, settings, fmt, onboarding } from "../core/core.js";
import { openStored, download, itemFromRecord } from "./books.js";
import { ID_PREFIX } from "./formats.js";
import { store, saveProgress, getProgress, patchBook, highlightsFor, saveHighlight, deleteHighlight, bookmarksFor, saveBookmark, deleteBookmark,
  addStats, flushStats, wpm, learnSpeed, readerPrefs, setReaderPref, on as onStore, setBookScope, bookPrefs, setBookPrefsOn } from "./store.js";
import { define, wikiSummary } from "./sources.js";
import { go, bookHref, emptyState, btn, webUrl, studyMixLink } from "./ui.js";
import { customFonts, loadCustomFonts, importFonts, removeFont } from "./fonts.js";
import { translateDialog } from "./translate.js";
import { xrayDialog } from "./xray.js";
import { quoteCardDialog, highlightsCsv } from "./review.js";
import { quoteCard, sendCard, sendLabel, picking, saveQuoteToNotes } from "./cards.js";
import { starPicker } from "./journal.js";
import * as AB from "./audio.js";
import { createReader, resolveVoice, previewVoice, openVoicePicker } from "../core/voice.js";
import { cleanText, cleanMode, cleanIf } from "../core/clean.js";
import { openRsvp, closeRsvp, rsvpOpen } from "./rsvp.js";
import { saveWord, vocabOn, setVocabDef } from "./vocab.js";
import { tapAction, TAP_LAYOUTS, warmActive, contextSentence, highlightsHtml, scopeCss, reanchor, stripReadQuery, pageAnnouncement, flipForRtl, highlightsMarkdown,
  chapterMinutes, minutesLabel, chapterPace, daysUntil, finishPlan, ymd, TAP_GRID_DEFAULT, cycleTap, chapterTicks, lruGet, lruPut, jumpPush, jumpBack, jumpForward,
  ttsFor, readability, colorLabel, groupByColor, tapLayoutId } from "./logic.js";
export { highlightsMarkdown };

export const COLORS = [["yellow", "Yellow"], ["green", "Green"], ["blue", "Blue"], ["pink", "Pink"], ["purple", "Purple"]];
const MARGINS = [6, 14, 24, 40, 64, 96];
const FONTS = {
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Charter, "Bitstream Charter", Georgia, Cambria, serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  dyslexic: '"OpenDyslexic", "Atkinson Hyperlegible", "Lexend", "Comic Sans MS", "Comic Neue", Verdana, Tahoma, sans-serif',
  mono: 'ui-monospace, "Cascadia Code", "SF Mono", Menlo, Consolas, monospace',
  classic: 'Georgia, "Times New Roman", Times, serif',
};
const FONT_LABELS = [["serif", "Book serif"], ["classic", "Georgia"], ["sans", "Sans-serif"], ["dyslexic", "Dyslexia-friendly"], ["mono", "Monospace"]];
const fontStack = (key) => (key && key.startsWith("custom:") ? `"${key.slice(7)}", ${FONTS.serif}` : FONTS[key] || FONTS.serif);
const PRESETS = [
  ["Comfortable", { size: 100, line: 1.6, margin: 2, justify: true, paraSpace: false, spread: "auto" }],
  ["Compact", { size: 90, line: 1.4, margin: 1, justify: true, paraSpace: false, spread: "auto" }],
  ["Large print", { size: 150, line: 1.75, margin: 2, justify: false, paraSpace: true, spread: "single" }],
  ["Wide margins", { size: 105, line: 1.7, margin: 4, justify: true, paraSpace: false, spread: "single" }],
  ["Two columns", { size: 95, line: 1.55, margin: 2, justify: true, paraSpace: false, spread: "double", mode: "paged" }],
];
const THEMES = [["auto", "Auto"], ["light", "Paper"], ["sepia", "Sepia"], ["green", "Calm"], ["dark", "Dusk"], ["black", "Night"], ["custom", "Custom"]];
const BLOCK = "p, h1, h2, h3, h4, h5, h6, li, dt, dd, blockquote, pre, figcaption, caption, td, th, div, section, article, header, footer, aside";
const hasHL = () => typeof CSS !== "undefined" && CSS.highlights && typeof Highlight === "function";

let S = null; // the open reader's state

// The suite theme can change while reading. One listener for the module (the
// settings store has no "off", so a listener per open book kept every closed
// book's pages in memory).
settings.on("theme", () => { if (S) applyPrefs(); });
const reducedMotion = () => document.documentElement.hasAttribute("data-reducemotion") || matchMedia("(prefers-reduced-motion: reduce)").matches;

export const readerOpen = () => !!S;
export function readerAction(name) { if (S && ACTIONS[name]) ACTIONS[name](); }
// State for tests and debugging (the headless checks read the position from here).
export function readerDebug() {
  const st = S;
  if (!st || !st.index) return null;
  const [start, end] = pageRange();
  return { ch: st.ch, page: st.page, pages: st.pages, cols: st.cols, start, end, rtl: st.rtl, chrome: st.chrome, panel: !st.panel.hidden, mode: st.prefs.mode, rendering: st.rendering, length: st.index.length };
}

/* =================================================================== view */

export function readerView(id, query = {}) {
  closeReader();
  setBookScope(id); // this book's own typography, if it has some
  const prefs = readerPrefs();
  const root = h("div.reader", { role: "region", "aria-label": "Book reader", dataset: { nav: "capture" } });
  const flow = h("div.rd-flow", { tabindex: "0", role: "document", "aria-label": "Book text", "aria-roledescription": "book page", "aria-describedby": "rd-keys-hint" });
  const keysHint = h("p.sr-only", { id: "rd-keys-hint" }, "Arrow keys or Page Down turn pages. Enter shows the reader menu. T: contents, slash: search, N: notes, H: highlight the selected text, Escape: back to the library.");
  const live = h("div.sr-only.rd-live", { role: "status", "aria-live": "polite", "aria-atomic": "true" });
  const stage = h("div.rd-stage", flow);
  const headTitle = h("div.rd-head.ellipsis", "");
  const status = h("div.rd-status", h("span.rd-ch.ellipsis", ""), h("span.rd-timer", { hidden: true }), h("span.rd-clock", { hidden: true }), h("span.rd-plan", { hidden: true }), h("span.rd-info", ""));
  const ribbon = h("div.rd-ribbon", { hidden: true, html: icon("bookmark") });
  const dim = h("div.rd-dim");
  const warm = h("div.rd-warm", { "aria-hidden": "true" });
  const cssEl = h("style.rd-css");
  const flash = h("div.rd-flash");
  const titleEl = h("div.rd-title.ellipsis", "");
  const slider = h("input.range.rd-slider", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Position in book" });
  const sliderLabel = h("span.small.rd-slabel", "");
  const bmBtn = iconBtn("bookmark", "Bookmark this page (B)", () => ACTIONS.bookmark());
  const ttsBtn = iconBtn("volume", "Read aloud (L)", () => ACTIONS.listen());
  const top = h("div.rd-top",
    iconBtn("back", "Back to library", () => ACTIONS.close()),
    titleEl,
    iconBtn("menu", "Contents (T)", () => ACTIONS.toc()),
    iconBtn("search", "Search in book (/)", () => ACTIONS.search()),
    iconBtn("note", "Highlights & notes (N)", () => ACTIONS.notes()),
    bmBtn,
    iconBtn("textsize", "Text & layout (Aa)", () => ACTIONS.settings()),
    ttsBtn,
    iconBtn("more", "More", (e) => moreMenu(e)));
  const bottom = h("div.rd-bottom",
    iconBtn("prev", "Previous chapter", () => ACTIONS.prevChapter()),
    h("div.grow.rd-sl", slider, sliderLabel),
    iconBtn("next", "Next chapter", () => ACTIONS.nextChapter()));
  const panel = h("div.rd-panel", { hidden: true, role: "dialog", "aria-label": "Reader settings" });
  const selbar = h("div.rd-selbar", { hidden: true, role: "toolbar", "aria-label": "Selection" });
  const loading = h("div.rd-loading", h("div.spinner"), h("p.muted", "Opening book…"));
  root.append(keysHint, live, headTitle, stage, ribbon, status, top, bottom, panel, selbar, dim, warm, flash, loading, cssEl);

  S = {
    id, root, flow, stage, status, ribbon, dim, warm, cssEl, flash, top, bottom, panel, selbar, slider, sliderLabel, titleEl, headTitle, bmBtn, ttsBtn, loading, readTimer: null,
    prefs, record: null, book: null, ch: 0, page: 0, pages: 1, W: 0, H: 0, cols: 1, index: null, texts: new Map(), words: new Map(),
    hl: [], bm: [], chrome: false, offs: [], cleanup: [], lastTurn: Date.now(), lastActive: Date.now(), tts: null, auto: null, rendering: false,
    weights: [], total: 1, pendingSearch: null, einkTurns: 0, rulerY: null, par: null, live, rtl: false, announced: "",
    jumps: { back: [], fwd: [] }, chSec: store.get("chTime:" + id, {}),
  };
  init(S, query).catch((e) => {
    if (!e.needsDownload) console.error(e); // "not downloaded yet" is an ordinary state, shown below
    loading.replaceWith(h("div.rd-loading", emptyState("warning", "Couldn't open this book", e.message || String(e),
      e.needsDownload ? btn("primary", "download", "Download", async () => { try { await download(itemFromRecord(e.record)); dispatchEvent(new HashChangeEvent("hashchange")); } catch (er) { toast(er.message); } }) : null,
      btn("", "back", "Back", () => history.back()))));
  });
  return root;
}

async function init(st, query) {
  const { record, book } = await openStored(st.id);
  if (S !== st) { book.close(); return; }
  st.record = record; st.book = book;
  st.weights = book.spine.map((s) => s.size);
  st.total = st.weights.reduce((a, b) => a + b, 0) || 1;
  st.titleEl.textContent = record.title;
  document.title = record.title + " - FreeBooks";
  st.flow.lang = record.lang || book.meta.lang || "en";
  // Right-to-left books (Arabic, Hebrew, ...): text runs right to left and the page turns the other way.
  st.rtl = record.rtl != null ? !!record.rtl : !!book.meta.rtl;
  st.root.toggleAttribute("data-rtl", st.rtl);
  st.slider.dir = st.rtl ? "rtl" : "ltr";
  // Chapter starts as small ticks along the position slider.
  const ticks = chapterTicks(st.weights);
  if (ticks.length) st.slider.parentElement.prepend(h("div.rd-ticks", { "aria-hidden": "true" }, ticks.map((f) => h("i", { style: { [st.rtl ? "right" : "left"]: (f * 100).toFixed(2) + "%" } }))));
  st.root.classList.toggle("fxl", !!book.meta.fixed);
  [st.hl, st.bm] = await Promise.all([highlightsFor(st.id), bookmarksFor(st.id)]);
  const prog = await getProgress(st.id);
  patchBook(st.id, (b) => ({ lastOpened: Date.now(), status: b.status === "finished" ? "finished" : "reading" }));
  if (customFonts().length) await loadCustomFonts();
  applyPrefs();
  wire(st);
  let ch = 0, at = 0;
  if (query.ch != null) { ch = clamp(+query.ch || 0, 0, book.spine.length - 1); at = +query.off || 0; }
  else if (prog) { ch = clamp(prog.ch || 0, 0, book.spine.length - 1); at = prog.off || 0; }
  else { const firstLinear = book.spine.findIndex((s) => s.linear !== false); ch = Math.max(0, firstLinear); }
  // A link's one-off position (?ch=&off=, ?q=, ?listen=) is used once: reloading resumes where you are, not at the link.
  const clean = stripReadQuery(location.hash);
  if (clean !== location.hash) history.replaceState(history.state, "", clean);
  st.loading.remove();
  await renderChapter(ch, { at });
  if (query.q) ACTIONS.search(query.q);
  setTimeout(AB.rehost, 30);
  // Read and listen in step: offer to jump to where you stopped listening.
  const ap = AB.audioPos(st.id);
  if (query.listen) setTimeout(() => S === st && ACTIONS.audiobook(), 200);
  else if (ap && (!prog || ap.updated > (prog.updated || 0) + 60000) && !AB.current()) {
    const tracks = await AB.loadAudiobook(ap.abId).then((a) => a.tracks).catch(() => null);
    if (tracks && S === st) {
      const ch2 = AB.chapterForTrack(tracks, ap.track, spineTitles());
      if (ch2 !== st.ch) toast(`You listened up to "${tracks[ap.track].title}".`, { action: "Read from there", onAction: () => renderChapter(ch2, { at: 0 }), ms: 9000 });
    }
  }
  if (book.meta.fixed && !store.get("fxlNote:" + st.id)) { store.set("fxlNote:" + st.id, 1); toast("This is a fixed-layout book (made for one screen size). FreeBooks shows its pages reflowed to fit yours.", { ms: 7000 }); }
  if (!store.get("seenReaderHelp")) { store.set("seenReaderHelp", true); readerTour(st); }
}

// First time in the reader: a short tour of the controls (replayable from the palette).
export function readerTour(st = S, force = false) {
  if (!st) return;
  toggleChrome(true);
  setTimeout(() => {
    if (S !== st) return;
    const tap = device.touch ? "Tap the left or right side of the page to turn it; tap the middle to show or hide these menus. Swipe works too." : "Turn pages with the arrow keys, Page Down, the space bar or a click on either side. Click the middle (or press Enter) for these menus.";
    onboarding("books-reader", [
      { title: "Welcome to the reader", text: tap },
      { target: st.top.querySelector('[aria-label^="Contents"]'), title: "Contents", text: "Jump to any chapter. Search in the book is next to it." },
      { target: st.top.querySelector('[aria-label^="Text & layout"]'), title: "Make it yours", text: "Font, size, themes, night shift, margins, pages or scrolling: all in Aa." },
      { target: st.top.querySelector('[aria-label^="Read aloud"]'), title: "Listen", text: "Read aloud with your device's voices, or the free human-read LibriVox audiobook from More." },
      { target: st.flow, title: "Highlights & notes", text: device.touch ? "Press and hold a word, drag to select, then pick a colour, add a note or look it up." : "Select text, then pick a colour, add a note, define or translate it. Press H to highlight a keyboard selection." },
    ], { force }).then(() => { if (S === st) toggleChrome(false); });
  }, 250);
}

export function closeReader() {
  const st = S;
  if (!st) return;
  closeRsvp();
  saveNow();
  S = null;
  setBookScope(null);
  stopTTS(st);
  if (st.readTimer) clearInterval(st.readTimer.iv);
  stopAuto(st);
  st.cleanup.forEach((f) => { try { f(); } catch {} });
  st.offs.forEach((f) => f());
  if (st.book) st.book.close();
  keepAwake(false, "reader");
  flushStats();
  if (document.fullscreenElement === st.root) document.exitFullscreen().catch(() => {});
  if (hasHL()) { CSS.highlights.delete("fb-tts"); CSS.highlights.delete("fb-search"); CSS.highlights.delete("fb-word"); }
  if (st.par && st.par.book) st.par.book.close();
  AB.setReadAlong(null);
  document.title = "FreeBooks";
}

/* ================================================================ wiring */

function wire(st) {
  const { flow, stage } = st;
  const add = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); st.cleanup.push(() => t.removeEventListener(ev, fn, o)); };
  // Resize: keep the reading position.
  const relayout = debounce(() => { if (S === st && !st.rendering) { const off = visibleStart(); layout(); goToOffset(off); } }, 160);
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(relayout); ro.observe(stage); st.cleanup.push(() => ro.disconnect()); }
  else add(window, "resize", relayout);

  // Pinch with two fingers: change the text size.
  const touches = new Map();
  let pinch0 = 0, pinchSize = 0;
  add(flow, "pointerdown", (e) => { if (e.pointerType !== "touch") return; touches.set(e.pointerId, e); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); pinchSize = st.prefs.size; } });
  add(flow, "pointermove", (e) => {
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, e);
    if (touches.size !== 2 || !pinch0) return;
    const [a, b] = [...touches.values()];
    const ratio = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch0;
    const want = clamp(Math.round((pinchSize * ratio) / 10) * 10, 60, 260);
    if (Math.abs(want - st.prefs.size) >= 10) { setReaderPref("size", want); down = null; }
  });
  const endTouch = (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch0 = 0; };
  add(flow, "pointerup", endTouch); add(flow, "pointercancel", endTouch);

  // Taps, clicks, swipes.
  let down = null, swiped = false;
  add(flow, "pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: Date.now(), type: e.pointerType }; swiped = false; activity(); });
  // Slide up/down along the left edge to change brightness
  // (a thin strip on touch screens; a tap there still turns the page).
  const edge = h("div.rd-edge", { "aria-hidden": "true" });
  stage.append(edge);
  let ed = null;
  add(edge, "pointerdown", (e) => { ed = { y: e.clientY, x: e.clientX, b0: st.prefs.brightness, H: stage.clientHeight }; edge.setPointerCapture(e.pointerId); activity(); });
  add(edge, "pointermove", (e) => {
    if (!ed) return;
    const dy = e.clientY - ed.y;
    if (!ed.on && Math.abs(dy) > 12) ed.on = true;
    if (!ed.on) return;
    ed.v = clamp(ed.b0 - dy / (ed.H * 0.8), 0.3, 1);
    st.dim.style.opacity = String(clamp(1 - ed.v, 0, 0.85));
    showHint(`Brightness ${Math.round(ed.v * 100)}%`);
  });
  add(edge, "pointerup", (e) => {
    if (!ed) return;
    const was = ed; ed = null;
    if (was.on) { if (was.v != null) setReaderPref("brightness", Math.round(was.v * 100) / 100); return; }
    const r = stage.getBoundingClientRect();
    const act = st.prefs.tapZones ? flipForRtl(tapAction(0.02, (e.clientY - r.top) / r.height, st.prefs.tapLayout || "sides", !!st.prefs.oneHand, st.prefs.tapGrid), st.rtl && !st.prefs.oneHand && st.prefs.tapLayout !== "custom") : "menu";
    if (act === "prev") prev(); else if (act === "next") next(); else toggleChrome();
  });
  add(edge, "pointercancel", () => { ed = null; });
  add(flow, "pointerup", (e) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (down.type !== "mouse" && st.prefs.mode === "paged" && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - down.t < 800) {
      swiped = true;
      if ((dx < 0) !== st.rtl) next(); else prev();
    }
    down = null;
  });
  add(flow, "click", (e) => {
    if (swiped) { swiped = false; return; }
    const a = e.target.closest("a");
    if (a) {
      if (a.dataset.href) { e.preventDefault(); if (st.prefs.footPop && isNoteRef(a)) footnotePopup(a); else followLink(a.dataset.href); return; }
      if (a.target === "_blank") return;
    }
    const mark = e.target.closest("mark.hl");
    const sel = getSelection();
    if (sel && !sel.isCollapsed && String(sel).trim()) return;
    if (mark) { e.preventDefault(); highlightMenu(mark.dataset.hid, mark); return; }
    if (e.target.closest(".rd-next-ch")) return;
    if (!st.panel.hidden) { hidePanel(); return; }
    if (e.detail === 0 && !e.clientX && !e.clientY) { toggleChrome(); return; } // keyboard / gamepad "click"
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const act = st.prefs.tapZones ? flipForRtl(tapAction(x, y, st.prefs.tapLayout || "sides", !!st.prefs.oneHand, st.prefs.tapGrid), st.rtl && !st.prefs.oneHand && st.prefs.tapLayout !== "custom") : "menu";
    if (act === "prev") prev(); else if (act === "next") next(); else toggleChrome();
  });
  add(flow, "wheel", (e) => {
    if (st.prefs.mode !== "paged" || e.ctrlKey) return;
    e.preventDefault();
    const now = Date.now();
    if (now - (st.lastWheel || 0) < 320 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 6) return;
    st.lastWheel = now;
    if (e.deltaY + e.deltaX > 0) next(); else prev();
  }, { passive: false });
  add(flow, "scroll", () => { if (st.prefs.mode === "scroll") { activity(); onScrollMode(); } }, { passive: true });

  // Selection toolbar
  add(document, "selectionchange", debounce(() => { if (S === st) onSelection(); }, 220));

  // Keys not covered by shortcuts (Escape, TV remote OK, media keys).
  add(window, "keydown", (e) => {
    if (document.querySelector(".backdrop")) return;
    activity();
    const k = e.key;
    if (k === "Escape") {
      e.preventDefault();
      if (!st.selbar.hidden) { st.selbar.hidden = true; getSelection().removeAllRanges(); }
      else if (!st.panel.hidden) hidePanel();
      else if (st.chrome) toggleChrome(false);
      else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else ACTIONS.close();
      return;
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || "")) return;
    if (st.root.dataset.nav === "capture" && k === "Enter" && !e.target.closest("a, button, .rd-top, .rd-bottom, .rd-panel, .rd-selbar")) { e.preventDefault(); st.lastKeyMenu = Date.now(); toggleChrome(); return; }
    if (k === "MediaPlayPause") { e.preventDefault(); ACTIONS.listen(); }
    else if (k === "MediaTrackNext" || k === "MediaFastForward" || k === "ChannelUp") { e.preventDefault(); next(); }
    else if (k === "MediaTrackPrevious" || k === "MediaRewind" || k === "ChannelDown") { e.preventDefault(); prev(); }
  });
  add(window, "fc:back", (e) => {
    // Remote Back: close panels/chrome first.
    if (!st.panel.hidden) { e.preventDefault(); hidePanel(); }
    else if (st.chrome && device.form === "tv") { e.preventDefault(); toggleChrome(false); }
  });

  // Slider
  rangeFill(st.slider);
  add(st.slider, "input", () => { rangeFill(st.slider); const { ch } = locate(+st.slider.value / 1000); st.sliderLabel.textContent = chapterTitle(ch); });
  add(st.slider, "change", () => goToFraction(+st.slider.value / 1000));

  // Fullscreen + visibility
  add(document, "visibilitychange", () => { if (document.hidden) saveNow(); });
  add(window, "pagehide", saveNow);

  // Shortcuts (listed in the ? help while reading)
  const when = () => S === st && st.root.dataset.nav === "capture";
  const sc = (k, d, f) => st.offs.push(shortcut(k, d, f, { when }));
  sc("arrowright", "Next page (right-to-left books: previous)", () => (st.rtl ? prev() : next()));
  sc("arrowleft", "Previous page (right-to-left books: next)", () => (st.rtl ? next() : prev()));
  sc("pagedown", "Next page", () => next());
  sc("pageup", "Previous page", () => prev());
  sc(" ", "Next page", () => next());
  const tvLike = () => device.form === "tv" || device.input === "gamepad";
  sc("arrowdown", "Next page / scroll", () => (st.prefs.mode === "paged" || tvLike() ? next() : st.flow.scrollBy({ top: 60 })));
  sc("arrowup", "Previous page / scroll (TV: show menus)", () => (tvLike() ? toggleChrome(true) : st.prefs.mode === "paged" ? prev() : st.flow.scrollBy({ top: -60 })));
  sc("j", "Next page", () => next());
  sc("k", "Previous page", () => prev());
  sc("home", "Start of chapter", () => renderChapter(st.ch, { at: 0 }));
  sc("end", "End of chapter", () => renderChapter(st.ch, { at: "end" }));
  sc("]", "Next chapter", () => ACTIONS.nextChapter());
  sc("[", "Previous chapter", () => ACTIONS.prevChapter());
  sc("t", "Table of contents", () => ACTIONS.toc());
  sc("/", "Search in book", () => ACTIONS.search());
  sc("ctrl+f", "Search in book", () => ACTIONS.search());
  sc("b", "Bookmark this page", () => ACTIONS.bookmark());
  sc("n", "Highlights & notes", () => ACTIONS.notes());
  sc("l", "Read aloud", () => ACTIONS.listen());
  sc("a", "Auto-scroll / auto page turn", () => ACTIONS.auto());
  sc("f", "Full screen", () => ACTIONS.fullscreen());
  sc("m", "Paged / scroll mode", () => ACTIONS.mode());
  sc("+", "Bigger text", () => ACTIONS.bigger());
  sc("=", "Bigger text", () => ACTIONS.bigger());
  sc("-", "Smaller text", () => ACTIONS.smaller());
  sc("d", "Cycle reading theme", () => ACTIONS.theme());
  sc("x", "X-Ray: people, places & terms", () => ACTIONS.xray());
  sc("shift+n", "Notes sidebar", () => ACTIONS.sidebar());
  sc("r", "Reading ruler", () => ACTIONS.ruler());
  sc("shift+arrowdown", "Move the reading ruler down", () => moveRuler(1));
  sc("shift+arrowup", "Move the reading ruler up", () => moveRuler(-1));
  sc("s", "Speed reader (one word at a time)", () => ACTIONS.rsvp());
  sc("w", "Night shift (warm light) on/off", () => ACTIONS.warm());
  sc("shift+t", "Reading timer", () => ACTIONS.timer());
  sc("h", "Highlight the selected text", () => { const info = selectionInfo(); if (info) addHighlight(info, store.get("lastColor", "yellow")); else toast("Select some text first (Shift + arrow keys with caret browsing, F7)."); });
  sc("shift+h", "Reader tour", () => readerTour(st, true));
  sc("alt+arrowleft", "Back to where you were before a jump", () => ACTIONS.jumpBack());
  sc("alt+arrowright", "Forward again after going back", () => ACTIONS.jumpForward());
  sc("shift+p", "Finish-by-date reading plan", () => ACTIONS.plan());

  // Palette commands while reading
  const cmd = (id, label, ic, run, keywords = []) => st.offs.push(registerCommand({ id: "reader:" + id, label, icon: ic, run, keywords: ["book", "reader", ...keywords] }));
  cmd("toc", "Table of contents", "menu", () => ACTIONS.toc(), ["chapters"]);
  cmd("search", "Search in this book", "search", () => ACTIONS.search(), ["find"]);
  cmd("notes", "Highlights, notes & bookmarks", "note", () => ACTIONS.notes(), ["annotations"]);
  cmd("bookmark", "Bookmark this page", "bookmark", () => ACTIONS.bookmark());
  cmd("listen", "Read aloud", "volume", () => ACTIONS.listen(), ["tts", "speech", "voice"]);
  cmd("settings", "Text & layout settings", "textsize", () => ACTIONS.settings(), ["font", "size", "theme", "margins"]);
  cmd("mode", "Switch paged / scroll", "sort", () => ACTIONS.mode());
  cmd("auto", "Auto-scroll / auto page turn", "speed", () => ACTIONS.auto());
  cmd("eink", "E-ink mode on/off", "contrast", () => ACTIONS.eink(), ["paper", "black and white"]);
  cmd("fs", "Full-screen reading", "fullscreen", () => ACTIONS.fullscreen());
  cmd("export", "Export highlights to Markdown", "download", () => exportHighlights("file"));
  // FreeNotes (core/intents.js): the selected text, or the newest highlight on this page, as a quote; FreeNotes asks before saving.
  cmd("save-notes", "Save the selected text or last highlight to FreeNotes", "note", () => {
    const info = selectionInfo(), last = [...st.hl].filter((x) => x.ch === st.ch).sort((a, b) => (b.created || 0) - (a.created || 0))[0];
    const text = info ? info.text : last ? last.text : "";
    if (!text) { toast("Select some text or highlight something first."); return; }
    saveQuoteToNotes(text, st.record);
  }, ["notes", "quote", "save", "highlight"]);
  cmd("sleep", "Read-aloud sleep timer", "sleep", () => ttsPanel());
  cmd("details", "About this book", "info", () => go(bookHref(st.id)));
  cmd("xray", "X-Ray: people, places & terms", "person", () => ACTIONS.xray(), ["characters", "names", "index"]);
  cmd("readability", "Reading level of this book", "speed", () => ACTIONS.readability(), ["readability", "difficulty", "grade", "level"]);
  cmd("colorlabels", "Highlight colour meanings…", "tune", () => ACTIONS.colorLabels(), ["highlight", "colour", "color", "label", "meaning"]);
  cmd("export-bycolor", "Export highlights grouped by colour (Markdown)", "download", () => exportHighlights("bycolor"), ["highlight", "colour", "color", "export"]);
  cmd("tts-book", "Read-aloud voice & speed for this book", "volume", () => ACTIONS.ttsSettings(), ["tts", "voice", "speed", "per book"]);
  cmd("sidebar", "Notes sidebar on/off", "note", () => ACTIONS.sidebar(), ["panel", "annotations"]);
  cmd("ruler", "Reading ruler / line focus on/off", "straighten", () => ACTIONS.ruler(), ["focus", "line", "dyslexia"]);
  cmd("bionic", "Bold word starts on/off", "textsize", () => setReaderPref("bionic", !S.prefs.bionic), ["bold", "focus", "adhd", "word starts"]);
  cmd("parallel", "Side by side with another book (translations)", "book", () => ACTIONS.parallel(), ["dual", "language", "translation", "bilingual"]);
  cmd("audiobook", "Listen to the free audiobook (LibriVox)", "podcast", () => ACTIONS.audiobook(), ["librivox", "audio", "listen"]);
  cmd("csv", "Export highlights to CSV", "download", () => exportHighlights("csv"), ["spreadsheet"]);
  cmd("pron", "Read-aloud pronunciations", "mic", () => pronDialog(), ["pronunciation", "dictionary", "tts"]);
  cmd("fonts", "Add a font from this device", "textsize", () => importFonts().then((f) => f && setReaderPref("font", "custom:" + f)), ["font", "typeface", "ttf", "otf"]);
  cmd("translate", "Translate a word", "globe", () => { const t = String(getSelection()).trim(); if (t) translateDialog(t, st.flow.lang); else toast("Select a word or sentence first."); }, ["translation", "language"]);
  cmd("rsvp", "Speed reader (RSVP, one word at a time)", "speed", () => ACTIONS.rsvp(), ["speed reading", "rsvp", "fast"]);
  cmd("warm", "Night shift: warm light on/off", "moon", () => ACTIONS.warm(), ["blue light", "night", "warm", "amber"]);
  cmd("timer", "Reading timer (read for 10–60 minutes)", "timer", () => ACTIONS.timer(), ["session", "focus"]);
  cmd("html", "Export highlights as a printable web page", "file", () => exportHighlights("html"), ["html", "print", "pdf"]);
  cmd("vocab", "Vocabulary: words you looked up", "textsize", () => go("#/vocab"), ["words", "flashcards", "dictionary"]);
  cmd("summary", "Write a summary of this chapter", "edit", () => import("./study.js").then((m) => m.summaryDialog(st.id, st.ch, chapterTitle(st.ch))), ["study", "recap", "notes", "chapter summary"]);
  cmd("cite", "Cite this book (APA, MLA, Chicago, BibTeX)", "note", () => import("./study.js").then((m) => m.studyDialog(st.id, "cite")), ["citation", "bibliography", "reference", "apa", "mla", "chicago"]);
  cmd("flashcards", "Study: flashcards, review and quiz for this book", "history", () => go("#/study/" + encodeURIComponent(st.id)), ["study", "anki", "spaced repetition", "cards", "quiz", "revision"]);
  cmd("guide", "Study guide: summaries, highlights & vocabulary", "download", () => import("./study.js").then((m) => m.studyDialog(st.id, "guide")), ["study", "export", "revision", "notes"]);
  cmd("tour", "Reader tour: how the reader works", "info", () => readerTour(st, true), ["help", "onboarding", "how to", "tips"]);
  // Round 6
  cmd("times", "Reading time for each chapter", "timer", () => ACTIONS.toc(), ["chapter length", "minutes", "how long", "speed", "pace"]);
  cmd("plan", "Finish by a date: daily reading plan", "today", () => ACTIONS.plan(), ["deadline", "planner", "schedule", "goal", "due"]);
  cmd("bookprefs", "Keep these text settings for this book only", "textsize", () => ACTIONS.bookPrefs(), ["per book", "typography", "font", "preset"]);
  cmd("tapzones", "Set your own tap zones", "grid", () => ACTIONS.tapZones(), ["tap", "touch", "zones", "page turn"]);
  cmd("jumpback", "Go back to where I was (before the last jump)", "back", () => ACTIONS.jumpBack(), ["back", "return", "history", "undo jump"]);
  cmd("jumpfwd", "Go forward again (after going back)", "forward10", () => ACTIONS.jumpForward(), ["forward", "history", "redo jump"]);
  cmd("define", "Look up a word in the dictionary…", "book", () => ACTIONS.define(), ["dictionary", "define", "meaning", "word"]);
  cmd("dnf", "Mark as did not finish", "close", () => patchBook(st.id, { status: "dnf" }).then(() => { st.record.status = "dnf"; toast("Marked as did not finish."); }), ["abandon", "dnf"]);

  st.offs.push(onStore("readerPrefs", (p) => {
    if (S !== st) return;
    const off = st.curRange ? st.curRange[0] : visibleStart();
    const rerender = p.bionic !== st.prefs.bionic || p.mode !== st.prefs.mode;
    st.prefs = p; applyPrefs();
    if (rerender) { renderChapter(st.ch, { at: off }); return; }
    layout(); goToOffset(off); placeRuler(); renderSidebar();
  }));
  // Audiobook: stop read-aloud when it starts, follow along chapter by chapter.
  add(window, "fb:audio-start", () => { if (S === st && st.tts && st.tts.on) stopTTS(st); });
  let lastTrack = -1;
  add(window, "fb:audio", (e) => {
    const a = e.detail;
    if (S !== st || !a || a.bookId !== st.id) return;
    if (a.track !== lastTrack) { const was = lastTrack; lastTrack = a.track; if (was >= 0 && store.get("abFollow", true)) followAudio(a); }
  });
  AB.setReadAlong((a, force) => { if (S === st && a && a.bookId === st.id) followAudio(a, force); else if (a) location.hash = "#/read/" + encodeURIComponent(a.bookId); });
  // Ruler follows the mouse on computers.
  add(stage, "mousemove", (e) => { if (st.prefs.ruler && !st.rulerDrag) { st.rulerY = e.clientY - stage.getBoundingClientRect().top; placeRuler(); } });
  // Appearance follows the suite theme when the reader theme is "auto".
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onTheme = () => { if (S === st) applyPrefs(); };
  mq.addEventListener("change", onTheme);
  st.cleanup.push(() => mq.removeEventListener("change", onTheme));
  // Web fonts (the book's own or yours) arriving late reflow the pages: keep the place.
  if (document.fonts && document.fonts.addEventListener) {
    const onFonts = () => { if (S === st && !st.rendering) relayout(); };
    document.fonts.addEventListener("loadingdone", onFonts);
    st.cleanup.push(() => document.fonts.removeEventListener("loadingdone", onFonts));
  }
  // Keyboard users tabbing into the hidden menus bring them up.
  add(st.top, "focusin", () => { if (!st.chrome) toggleChrome(true, { keepFocus: true }); });
  add(st.bottom, "focusin", () => { if (!st.chrome) toggleChrome(true, { keepFocus: true }); });

  // Reading time: count while the reader is visible and someone's reading.
  const tick = setInterval(() => {
    if (S !== st || document.hidden) return;
    const listening = st.tts && st.tts.on && !st.tts.paused;
    if (listening || st.auto || Date.now() - st.lastActive < 120000) {
      addStats({ sec: 5, bookId: st.id });
      // Time spent in each chapter, for your own pace per chapter in the contents.
      st.chSec[st.ch] = (st.chSec[st.ch] || 0) + 5;
      store.set("chTime:" + st.id, st.chSec);
    }
  }, 5000);
  st.cleanup.push(() => clearInterval(tick));
  // Clock & battery in the status line, and the night-shift schedule.
  let battery = null;
  if (navigator.getBattery) navigator.getBattery().then((b) => { battery = b; updateClock(); }).catch(() => {});
  const updateClock = () => {
    if (S !== st) return;
    const el = st.status.querySelector(".rd-clock");
    el.hidden = !st.prefs.clock;
    if (st.prefs.clock) el.textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + (battery && !(battery.charging && battery.level === 1) ? ` · ${Math.round(battery.level * 100)}%${battery.charging ? "+" : ""}` : "");
    applyWarm();
  };
  st.updateClock = updateClock;
  updateClock();
  const clockIv = setInterval(updateClock, 20000);
  st.cleanup.push(() => clearInterval(clockIv));
  if (st.prefs.awake) keepAwake(true, "reader");
  buildRuler(st);
  if (st.prefs.sidebar) setTimeout(() => S === st && renderSidebar(), 0);
  toggleChrome(false);
}

function activity() { if (S) S.lastActive = Date.now(); }
let hintTimer = 0;
function showHint(text) {
  const st = S;
  if (!st) return;
  let el = st.root.querySelector(".rd-hint");
  if (!el) { el = h("div.rd-hint", { role: "status" }); st.root.append(el); }
  el.textContent = text;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => el.remove(), 900);
}

/* =========================================================== appearance */

function resolvedTheme(p) {
  if (p.eink) return "eink";
  const app = document.documentElement.dataset.theme;
  if (app === "contrast") return "contrast";
  if (p.theme !== "auto") return p.theme;
  if (app === "black") return "black";
  if (app === "dark") return "dark";
  if (app === "light") return "light";
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyPrefs() {
  const st = S, p = st.prefs, r = st.root;
  r.dataset.rtheme = resolvedTheme(p);
  r.toggleAttribute("data-eink", !!p.eink);
  r.dataset.mode = p.mode;
  r.classList.toggle("justify", !!p.justify);
  r.classList.toggle("hyph", !!p.hyphens);
  r.classList.toggle("paraspace", !!p.paraSpace);
  r.classList.toggle("boldtext", !!p.bold);
  const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-scale")) || 1;
  const base = (device.form === "phone" ? 18 : 19) * (p.size / 100) * Math.min(scale, 1.5);
  r.style.setProperty("--rd-size", base.toFixed(2) + "px");
  r.style.setProperty("--rd-line", String(p.line));
  r.style.setProperty("--rd-font", fontStack(p.font));
  r.classList.toggle("ruler-on", !!p.ruler);
  r.style.setProperty("--rd-ls", p.ls ? p.ls + "em" : p.font === "dyslexic" ? ".04em" : "normal");
  r.style.setProperty("--rd-ws", p.ws ? p.ws + "em" : p.font === "dyslexic" ? ".14em" : "normal");
  st.dim.style.opacity = String(clamp(1 - p.brightness, 0, 0.85));
  // Your own colours ("Custom" theme).
  const custom = r.dataset.rtheme === "custom";
  const bg = p.customBg || "#f6f1e7", fg = p.customFg || "#2b2b2b";
  for (const [k, v] of [["--rd-bg", bg], ["--rd-fg", fg], ["--rd-muted", `color-mix(in srgb, ${fg} 58%, ${bg})`], ["--rd-link", `color-mix(in srgb, ${fg} 70%, var(--accent))`], ["--rd-line", `color-mix(in srgb, ${fg} 16%, transparent)`], ["--rd-chrome", `color-mix(in srgb, ${bg} 92%, ${fg})`], ["--rd-sel", `color-mix(in srgb, var(--accent) 30%, transparent)`]]) {
    if (custom) r.style.setProperty(k, v); else r.style.removeProperty(k);
  }
  r.classList.toggle("edge-on", device.touch && p.edgeBright !== false && p.mode === "paged" && !p.eink);
  // Power users: extra CSS for the text, scoped to the page.
  st.cssEl.textContent = scopeCss(p.css || "");
  applyWarm();
  if (st.updateClock) st.updateClock();
}
// Night shift: a warm amber filter, always or only at night.
function applyWarm() {
  const st = S;
  if (!st) return;
  const p = st.prefs;
  const on = !p.eink && warmActive(p.warm || "off", new Date().getHours(), p.warmFrom ?? 21, p.warmTo ?? 7);
  st.warm.style.opacity = on ? String(clamp(p.warmLevel ?? 0.35, 0.05, 0.8)) : "0";
  st.root.classList.toggle("warm-on", on);
}

/* =============================================================== layout */

function layout(oneColumn = false) {
  const st = S;
  if (!st) return;
  const { flow, prefs } = st;
  const W = flow.clientWidth || st.stage.clientWidth;
  const H = flow.clientHeight || st.stage.clientHeight;
  const fontPx = parseFloat(st.root.style.getPropertyValue("--rd-size")) || 18;
  let M = Math.min(MARGINS[clamp(prefs.margin, 0, 5)], W * 0.12);
  if (device.form === "tv") M = Math.max(M, W * 0.05);
  let cols = 1;
  if (prefs.mode === "paged") {
    const wide = W >= 900 && W > H * 1.1;
    cols = oneColumn ? 1 : prefs.spread === "double" ? (W >= 560 ? 2 : 1) : prefs.spread === "single" ? 1 : wide ? 2 : 1;
    const maxCol = fontPx * (prefs.width || 36);
    const colW = (W - 2 * M - (cols - 1) * 2 * M) / cols;
    if (colW > maxCol) M = (W - cols * maxCol) / (2 * cols);
    flow.style.columnCount = String(cols);
    flow.style.columnGap = 2 * M + "px";
    flow.style.padding = `0 ${M}px`;
    flow.style.height = H + "px";
  } else {
    const maxW = fontPx * (prefs.width || 38);
    const side = Math.max(M, (W - maxW) / 2);
    flow.style.columnCount = "";
    flow.style.columnGap = "";
    flow.style.padding = `0 ${side}px`;
    flow.style.height = "";
  }
  st.W = W; st.H = H; st.cols = cols;
  st.root.style.setProperty("--rd-h", H + "px");
  st.root.classList.toggle("spread", cols === 2);
  measure();
  // A chapter that fits in the first page of a two-page spread (a title page, a dedication) would sit in the
  // left half with an empty right page: lay it out as one centred column instead.
  if (cols === 2 && !oneColumn && st.pages === 1) {
    const end = st.flow.querySelector(".rd-end");
    if (end && startX(end.getBoundingClientRect()) < W / 2) layout(true);
  }
}

function measure() {
  const st = S;
  if (st.prefs.mode !== "paged") { st.pages = 1; return; }
  const end = st.flow.querySelector(".rd-end");
  if (!end) { st.pages = 1; return; }
  const fr = st.flow.getBoundingClientRect();
  const er = end.getBoundingClientRect();
  st.pages = Math.max(1, Math.floor((startX(er, fr) - 1) / st.W) + 1);
}
// Right-to-left books lay their columns out right to left (the flow gets
// direction: rtl), so page 1 of a two-page spread is on the right and
// scrollLeft runs negative. startX() is a box's distance from the start edge
// of the chapter, in either direction.
const rtlCols = () => !!S && S.rtl && S.prefs.mode === "paged";
function startX(rect, fr = S.flow.getBoundingClientRect()) {
  return rtlCols() ? fr.right - rect.right - S.flow.scrollLeft : rect.left - fr.left + S.flow.scrollLeft;
}

/* ======================================================= chapters, text */

const ORIG = new WeakMap(); // text node -> original text, for nodes Clean mode masked
function buildIndex() {
  const st = S;
  const root = st.flow.querySelector(".ch-root");
  const nodes = [], starts = [];
  let n = 0;
  if (root) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const clean = cleanMode();
    while (tw.nextNode()) {
      const nd = tw.currentNode, was = ORIG.get(nd);
      // Clean mode: swear words show masked (f***, same length, so every offset stays valid); read-aloud still gets the original.
      if (clean) { const base = was != null ? was : nd.data, c = cleanText(base); if (c !== base) { ORIG.set(nd, base); nd.data = c; } }
      else if (was != null) { nd.data = was; ORIG.delete(nd); }
      nodes.push(nd); starts.push(n); n += nd.data.length;
    }
  }
  st.index = { root, nodes, starts, length: n, vis: nodes.map((t, i) => i).filter((i) => /\S/.test(nodes[i].data)) };
}
function nodeAt(off) {
  const { nodes, starts } = S.index;
  let lo = 0, hi = nodes.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= off) lo = mid; else hi = mid - 1; }
  return lo;
}
function rangeFor(start, end) {
  const { nodes, starts, length } = S.index;
  if (!nodes.length) return null;
  start = clamp(start, 0, length); end = clamp(end, start, length);
  const a = nodeAt(start), b = nodeAt(Math.max(start, end - 1 < start ? start : end));
  const r = document.createRange();
  r.setStart(nodes[a], clamp(start - starts[a], 0, nodes[a].data.length));
  const bi = end >= length ? nodes.length - 1 : b;
  r.setEnd(nodes[bi], clamp(end - starts[bi], 0, nodes[bi].data.length));
  return r;
}
// Character offset of a DOM boundary inside the chapter.
function offsetOf(container, offset) {
  const root = S.index.root;
  if (!root || !root.contains(container)) return container.compareDocumentPosition && root && (root.compareDocumentPosition(container) & Node.DOCUMENT_POSITION_FOLLOWING) ? S.index.length : 0;
  const r = document.createRange();
  r.setStart(root, 0);
  r.setEnd(container, offset);
  return r.toString().length;
}

function chapterTitle(i) {
  const st = S;
  if (!st || !st.book) return "";
  const s = st.book.spine[i];
  return (s && s.title) || st.book.toc.find((t) => t.href.split("#")[0] === (s && s.href))?.label || `Section ${i + 1}`;
}

async function chapterText(i) {
  const st = S;
  if (st.texts.has(i)) return st.texts.get(i);
  // Other chapters: text only (images aren't unpacked just to search or count words).
  const t = i === st.ch && st.index && st.index.root ? st.index.root.textContent
    : st.book.chapterText ? await st.book.chapterText(i) : (await st.book.chapter(i)).textContent;
  st.texts.set(i, t);
  return t;
}
const countWords = (t) => { const m = t.match(/[\p{L}\p{N}’']+/gu); const cjk = (t.match(/[぀-ヿ㐀-鿿]/g) || []).length; return (m ? m.length : 0) + Math.round(cjk / 2); };

async function renderChapter(ch, { at = 0, frag = "", flash = null, dir = 0 } = {}) {
  const st = S;
  if (!st || !st.book) return;
  ch = clamp(ch, 0, st.book.spine.length - 1);
  st.rendering = true;
  let root;
  try { root = await st.book.chapter(ch); }
  catch (e) { st.rendering = false; toast("Couldn't open this chapter: " + e.message); return; }
  if (S !== st) return;
  const changed = ch !== st.ch || !st.index;
  st.ch = ch;
  const end = h("span.rd-end", { "aria-hidden": "true" }, "​");
  const tail = st.prefs.mode === "scroll"
    ? h("div.rd-chend", ch < st.book.spine.length - 1 ? h("button.btn.primary.rd-next-ch", { type: "button", onclick: () => renderChapter(ch + 1, { at: 0 }) }, "Next: " + chapterTitle(ch + 1)) : h("p.muted", "The end."), end)
    : end;
  if (st.prefs.bionic) bionic(root);
  st.flow.replaceChildren(root, tail);
  st.flow.scrollLeft = 0; st.flow.scrollTop = 0;
  buildIndex();
  paintHighlights();
  if (!st.texts.has(ch)) st.texts.set(ch, root.textContent);
  if (!st.words.has(ch)) st.words.set(ch, countWords(st.texts.get(ch)));
  st.headTitle.textContent = chapterTitle(ch);
  layout();
  // Wait (briefly) for images and fonts so page counts, and so the position, are right.
  const imgs = Array.from(root.querySelectorAll("img"));
  const fontsLoading = document.fonts && document.fonts.status === "loading";
  if (imgs.length || fontsLoading) {
    await Promise.race([Promise.all([...imgs.map((i) => (i.complete ? null : i.decode().catch(() => {}))), fontsLoading ? document.fonts.ready : null]), new Promise((r) => setTimeout(r, 1500))]);
    if (S !== st) return;
    if (fontsLoading) layout(); else measure();
  }
  if (!st.book.spine[ch].title) st.headTitle.textContent = chapterTitle(ch);
  if (frag) {
    const el = st.flow.querySelector("#" + CSS.escape(ID_PREFIX + frag)) || st.flow.querySelector("#" + CSS.escape(frag));
    if (el) goToElement(el); else showPage(0);
  } else if (at === "end") { if (st.prefs.mode === "scroll") st.flow.scrollTop = st.flow.scrollHeight; else showPage(st.pages - 1); }
  else goToOffset(+at || 0);
  if (flash) flashRange(flash[0], flash[1]);
  st.rendering = false;
  if (dir) turnFx(dir);
  if (changed && st.tts && st.tts.on) {
    // A new chapter while reading aloud: read it from where it opened.
    buildSentences();
    const from = +at || 0;
    st.tts.idx = Math.max(0, st.tts.sentences.findIndex((x) => x.end > from));
    if (!st.tts.paused) speak();
  }
  update();
  if (changed) { renderSidebar(); syncParallel(true); announce(true); }
}

// Screen readers hear where they are after a page turn or a new chapter.
function announce(chapterChanged = false) {
  const st = S;
  if (!st || !st.live) return;
  const msg = pageAnnouncement({ page: st.page, pages: st.pages, chTitle: chapterTitle(st.ch), chapterChanged, pct: bookFrac(), mode: st.prefs.mode });
  if (msg === st.announced && !chapterChanged) return;
  st.announced = msg;
  clearTimeout(st.liveTimer);
  st.liveTimer = setTimeout(() => { if (S === st) st.live.textContent = msg; }, chapterChanged ? 350 : 150);
}

function showPage(p) {
  const st = S;
  st.page = clamp(p, 0, st.pages - 1);
  if (st.prefs.mode === "paged") st.flow.scrollLeft = (rtlCols() ? -1 : 1) * st.page * st.W;
}

function goToElement(el) {
  const st = S;
  const fr = st.flow.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (st.prefs.mode === "paged") showPage(Math.floor((startX(r, fr) + 2) / st.W));
  else st.flow.scrollTop += r.top - fr.top - 16;
}

function goToOffset(off) {
  const st = S;
  if (!st.index || !st.index.nodes.length) { showPage(0); return; }
  off = clamp(off, 0, Math.max(0, st.index.length - 1));
  // Skip to the next visible character (whitespace between blocks has no box).
  const r = rangeFor(off, Math.min(st.index.length, off + 1));
  let rect = r && r.getClientRects()[0];
  if (!rect || (!rect.width && !rect.height)) {
    const i = st.index.vis.find((x) => st.index.starts[x] + st.index.nodes[x].data.length > off);
    if (i != null) { const rr = document.createRange(); rr.selectNodeContents(st.index.nodes[i]); rect = rr.getClientRects()[0]; }
  }
  if (!rect) { showPage(0); return; }
  const fr = st.flow.getBoundingClientRect();
  if (st.prefs.mode === "paged") showPage(Math.floor((startX(rect, fr) + 1) / st.W));
  else st.flow.scrollTop += rect.top - fr.top - 12;
}

// First character offset visible on the current page (or at the top in scroll mode).
function visibleStart(pageShift = 0) {
  const st = S;
  if (!st || !st.index || !st.index.nodes.length) return 0;
  const { nodes, starts, vis } = st.index;
  const fr = st.flow.getBoundingClientRect();
  const paged = st.prefs.mode === "paged";
  const rtl = paged && rtlCols();
  const edge = !paged ? fr.top + 2 : rtl ? fr.right - pageShift * st.W - 1 : fr.left + pageShift * st.W + 1;
  const rng = document.createRange();
  const lastRect = (node) => { rng.selectNodeContents(node); const rs = rng.getClientRects(); return rs[rs.length - 1]; };
  const before = (rect) => !rect || (!paged ? rect.bottom <= edge : rtl ? rect.left >= edge : rect.right <= edge);
  let lo = 0, hi = vis.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (before(lastRect(nodes[vis[mid]]))) lo = mid + 1; else { ans = mid; hi = mid - 1; }
  }
  if (ans < 0) return st.index.length;
  const node = nodes[vis[ans]];
  // Inside the node, binary search for the first character past the edge.
  let a = 0, b = node.data.length - 1, best = 0;
  while (a <= b) {
    const m = (a + b) >> 1;
    rng.setStart(node, m); rng.setEnd(node, m + 1);
    const rc = rng.getClientRects()[0];
    if (rc && (!paged ? rc.top >= edge - 1 : rtl ? rc.right <= edge + 1 : rc.left >= edge - 1)) { best = m; b = m - 1; } else a = m + 1;
  }
  if (a > node.data.length - 1 && best === 0) best = node.data.length - 1;
  return starts[vis[ans]] + best;
}

function pageRange() {
  const st = S;
  const start = visibleStart(0);
  const end = st.prefs.mode === "paged" ? (st.page >= st.pages - 1 ? st.index.length : visibleStart(1)) : visibleBottom();
  return [start, Math.max(start, end)];
}
function visibleBottom() {
  const st = S;
  const fr = st.flow.getBoundingClientRect();
  const x = fr.left + fr.width / 2, y = fr.bottom - 4;
  const pos = caretAt(x, y);
  return pos ? offsetOf(pos.node, pos.offset) : st.index.length;
}
function caretAt(x, y) {
  if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && { node: p.offsetNode, offset: p.offset }; }
  if (document.caretRangeFromPoint) { const r = document.caretRangeFromPoint(x, y); return r && { node: r.startContainer, offset: r.startOffset }; }
  return null;
}

/* ============================================================ navigation */

function next() {
  const st = S;
  if (!st || st.rendering) return;
  activity();
  if (st.chrome && st.root.dataset.nav === "capture") toggleChrome(false);
  const words = st.words.get(st.ch) || 0;
  const dt = (Date.now() - st.lastTurn) / 1000;
  if (st.prefs.mode === "paged") {
    if (st.page < st.pages - 1) {
      learnSpeed(words / st.pages, dt);
      addStats({ pages: 1, words: Math.round(words / st.pages) });
      showPage(st.page + 1);
      turnFx(1);
      st.lastTurn = Date.now();
      update();
      announce();
      return;
    }
  } else {
    const f = st.flow;
    if (f.scrollTop + f.clientHeight < f.scrollHeight - 4) { f.scrollBy({ top: f.clientHeight * 0.9, behavior: st.prefs.eink || st.prefs.anim === "none" || reducedMotion() ? "auto" : "smooth" }); addStats({ pages: 1 }); return; }
  }
  st.lastTurn = Date.now();
  if (st.ch < st.book.spine.length - 1) { addStats({ pages: 1 }); renderChapter(st.ch + 1, { at: 0, dir: 1 }); }
  else finishedCard();
}
function prev() {
  const st = S;
  if (!st || st.rendering) return;
  activity();
  if (st.chrome && st.root.dataset.nav === "capture") toggleChrome(false);
  st.lastTurn = Date.now();
  if (st.prefs.mode === "paged") {
    if (st.page > 0) { showPage(st.page - 1); turnFx(-1); update(); announce(); return; }
  } else {
    const f = st.flow;
    if (f.scrollTop > 2) { f.scrollBy({ top: -f.clientHeight * 0.9, behavior: st.prefs.eink || st.prefs.anim === "none" || reducedMotion() ? "auto" : "smooth" }); return; }
  }
  if (st.ch > 0) renderChapter(st.ch - 1, { at: "end", dir: -1 });
}

function turnFx(dir) {
  const st = S;
  if (st.prefs.eink) {
    // Full black flash clears e-paper ghosting; every N pages (0 = never).
    const every = +st.prefs.einkRefresh || 0;
    if (!every || ++st.einkTurns % every) return;
    st.flash.classList.remove("on");
    void st.flash.offsetWidth;
    st.flash.classList.add("on");
    setTimeout(() => st.flash.classList.remove("on"), 90);
    return;
  }
  if (st.prefs.mode !== "paged" || st.prefs.anim === "none" || device.lowEnd || reducedMotion()) return;
  if (rtlCols()) dir = -dir; // right-to-left books turn the other way
  if (st.prefs.anim === "flip") {
    // A page lifting from the spine side.
    st.flow.style.transformOrigin = dir > 0 ? "left center" : "right center";
    try { st.flow.animate([{ transform: `perspective(1600px) rotateY(${dir * -18}deg)`, opacity: 0.55, filter: "brightness(.92)" }, { transform: "none", opacity: 1, filter: "none" }], { duration: 300, easing: "cubic-bezier(.2,.75,.25,1)" }); } catch {}
    return;
  }
  const kf = st.prefs.anim === "fade"
    ? [{ opacity: 0.25 }, { opacity: 1 }]
    : [{ transform: `translateX(${dir * 28}px)`, opacity: 0.4 }, { transform: "none", opacity: 1 }];
  try { st.flow.animate(kf, { duration: 170, easing: "cubic-bezier(.2,.7,.3,1)" }); } catch {}
}

// Where you are now, and a jump from here (links, contents, search, slider,
// notes): remembered so Alt+Left (or "Go back" in the palette) returns.
function here() { const st = S; return { ch: st.ch, off: st.curRange ? st.curRange[0] : visibleStart() }; }
function markJump() { const st = S; if (st && st.index) st.jumps = jumpPush(st.jumps, here()); }

function followLink(href) {
  const st = S;
  const r = st.book.resolve(st.ch, href);
  if (!r) return;
  if (r.external) { if (/^https?:/i.test(r.external)) window.open(r.external, "_blank", "noopener,noreferrer"); return; }
  markJump();
  if (r.index === st.ch && r.frag) {
    const el = st.flow.querySelector("#" + CSS.escape(ID_PREFIX + r.frag));
    if (el) { goToElement(el); update(); }
  } else renderChapter(r.index, { frag: r.frag });
  toast("Jumped to a link.", { action: "Go back", onAction: () => S === st && ACTIONS.jumpBack(), ms: 6000 });
}

function locate(frac) {
  const st = S;
  let acc = 0;
  const target = frac * st.total;
  for (let i = 0; i < st.weights.length; i++) {
    if (acc + st.weights[i] >= target || i === st.weights.length - 1) return { ch: i, frac: clamp((target - acc) / st.weights[i], 0, 1) };
    acc += st.weights[i];
  }
  return { ch: 0, frac: 0 };
}
async function goToFraction(f) {
  const st = S;
  markJump();
  const { ch, frac } = locate(f);
  if (ch !== st.ch) await renderChapter(ch, { at: 0 });
  if (st.prefs.mode === "paged") showPage(Math.round(frac * (st.pages - 1)));
  else st.flow.scrollTop = frac * (st.flow.scrollHeight - st.flow.clientHeight);
  update();
}

const onScrollMode = debounce(() => { if (S) update(); }, 150);

/* =============================================================== status */

function chapterFrac() {
  const st = S;
  if (st.prefs.mode === "paged") return st.pages > 1 ? st.page / (st.pages - 1) : 1;
  const f = st.flow;
  const max = f.scrollHeight - f.clientHeight;
  return max > 0 ? clamp(f.scrollTop / max, 0, 1) : 1;
}
function bookFrac() {
  const st = S;
  let before = 0;
  for (let i = 0; i < st.ch; i++) before += st.weights[i];
  const pageShare = st.prefs.mode === "paged" ? (st.page + 1) / st.pages : chapterFrac();
  return clamp((before + st.weights[st.ch] * pageShare) / st.total, 0, 1);
}

function update() {
  const st = S;
  if (!st || !st.book) return;
  const pct = bookFrac();
  const words = st.words.get(st.ch) || 0;
  const left = st.prefs.mode === "paged" ? words * (1 - (st.page + 1) / st.pages) : words * (1 - chapterFrac());
  const mins = Math.round(left / wpm());
  const info = [];
  if (st.prefs.mode === "paged") info.push(`${st.page + 1} / ${st.pages}`);
  info.push(mins < 1 ? "less than a minute left in chapter" : `${mins} min left in chapter`);
  info.push(Math.floor(pct * 100) + "%");
  st.status.querySelector(".rd-info").textContent = info.join(" · ");
  st.status.querySelector(".rd-ch").textContent = st.prefs.mode === "paged" && st.cols === 2 ? "" : chapterTitle(st.ch);
  st.slider.value = String(Math.round(pct * 1000));
  rangeFill(st.slider);
  // Book-wide time left, from the learned reading speed.
  const totalWords = estimateBookWords();
  const bookLeft = totalWords ? Math.round((totalWords * (1 - pct)) / wpm()) : 0;
  st.sliderLabel.textContent = `${chapterTitle(st.ch)} · ${Math.floor(pct * 100)}%` + (bookLeft ? ` · ${fmt.duration(bookLeft * 60)} left in book` : "");
  updatePlan(pct, totalWords);
  // Bookmark ribbon
  const [a, b] = pageRange();
  const here = st.bm.filter((m) => m.ch === st.ch && m.off >= a && (m.off < b || (b === a && m.off === a)));
  st.ribbon.hidden = !here.length;
  st.bmBtn.classList.toggle("on", !!here.length);
  st.curRange = [a, b];
  saveSoon();
  syncParallel(false);
}
function estimateBookWords() {
  const st = S;
  const known = [...st.words.entries()];
  if (!known.length) return 0;
  let w = 0, sz = 0;
  for (const [i, n] of known) { w += n; sz += st.weights[i]; }
  return sz ? (w / sz) * st.total : 0;
}

// Finish-by-date plan in the status line: what's left of today's share.
function updatePlan(pct, totalWords) {
  const st = S;
  const el = st.status.querySelector(".rd-plan");
  const plan = store.get("plan:" + st.id, null);
  el.hidden = !plan;
  if (!plan) return;
  if (plan.day !== ymd()) { plan.day = ymd(); plan.dayPct = pct; store.set("plan:" + st.id, plan); }
  const r = finishPlan({ pctAtDayStart: plan.dayPct, pct, daysLeft: daysUntil(plan.by), totalWords, wpm: wpm() });
  el.textContent = r.done ? "Plan: finished!" : r.overdue ? "Plan: date passed" : r.onTrack ? "Plan: today's reading done" : `Plan: ${r.todayLeftMin >= 1 ? minutesLabel(r.todayLeftMin) : Math.max(1, Math.ceil(r.todayLeftPct * 100)) + "%"} to go today`;
  el.classList.toggle("done", !!(r.onTrack || r.done));
}

function planDialog() {
  const st = S;
  const pct = bookFrac();
  const totalWords = estimateBookWords();
  const cur = store.get("plan:" + st.id, null);
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const date = h("input.input", { type: "date", min: ymd(), value: cur ? cur.by : addDays(13), "aria-label": "Finish by" });
  const out = h("p.plan-out", { role: "status", "aria-live": "polite" });
  const show = () => {
    const days = daysUntil(date.value || addDays(13));
    if (!date.value || days < 1) { out.textContent = "Pick a day from today on."; return; }
    const r = finishPlan({ pctAtDayStart: pct, pct, daysLeft: days, totalWords, wpm: wpm() });
    out.textContent = `${days === 1 ? "Today" : days + " days, counting today"}: read about ${r.dailyMin >= 1 ? minutesLabel(r.dailyMin) : "a few minutes"} a day (${Math.max(1, Math.round(r.dailyPct * 100))}% of the book) at your speed of ${wpm()} words a minute.`;
  };
  date.addEventListener("input", show);
  const chip = (label, n) => h("button.chip", { type: "button", onclick: () => { date.value = addDays(n); show(); } }, label);
  const endOfMonth = (() => { const d = new Date(); return Math.round((new Date(d.getFullYear(), d.getMonth() + 1, 0) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000); })();
  show();
  dialog({
    title: "Finish by a date",
    body: h("div.stack", h("p.small.muted", `You're ${Math.floor(pct * 100)}% through "${st.record.title}". Pick a day and FreeBooks works out each day's share; the status line shows what's left today. Kept on this device.`),
      h("label.field", h("span", "Finish by"), date),
      h("div.chips.wrap", chip("In a week", 6), chip("In two weeks", 13), endOfMonth >= 1 ? chip("End of the month", endOfMonth) : null, chip("In a month", 29)),
      out),
    actions: [cur ? { label: "Remove plan", value: "remove", danger: true } : { label: "Cancel" }, { label: cur ? "Update plan" : "Start plan", primary: true, value: "save" }],
  }).then((v) => {
    if (S !== st) return;
    if (v === "remove") { store.remove("plan:" + st.id); toast("Reading plan removed."); }
    else if (v === "save" && date.value && daysUntil(date.value) >= 1) { store.set("plan:" + st.id, { by: date.value, day: ymd(), dayPct: pct }); toast(`Plan set: finish by ${new Date(date.value + "T12:00:00").toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.`); }
    update();
  });
}

const saveSoon = debounce(() => saveNow(), 700);
function saveNow() {
  const st = S;
  if (!st || !st.book || !st.index) return;
  const off = st.curRange ? st.curRange[0] : visibleStart();
  const pct = bookFrac();
  saveProgress(st.id, { ch: st.ch, off, pct, chPct: chapterFrac(), chapters: st.book.spine.length, chTitle: chapterTitle(st.ch) });
}

/* =============================================================== chrome */

function toggleChrome(force, { keepFocus = false } = {}) {
  const st = S;
  st.chrome = force == null ? !st.chrome : force;
  st.root.classList.toggle("chrome", st.chrome);
  const tv = device.form === "tv" || device.form === "vr" || device.input === "gamepad";
  // Opened from the keyboard (Enter on the page): focus goes to the menu so Tab/arrows work at once.
  const fromKeys = st.lastKeyMenu && Date.now() - st.lastKeyMenu < 400;
  if (st.chrome && (tv || fromKeys) && !keepFocus) { delete st.root.dataset.nav; setTimeout(() => st.top.querySelector("button").focus(), 30); }
  else if (st.chrome && keepFocus) delete st.root.dataset.nav;
  else { st.root.dataset.nav = "capture"; if (!st.chrome && st.root.contains(document.activeElement) && document.activeElement !== st.flow) st.flow.focus({ preventScroll: true }); }
  if (!st.chrome) hidePanel();
}
function showPanel(node) {
  const st = S;
  const wasOpen = !st.panel.hidden;
  const focusedIn = st.panel.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") || document.activeElement.textContent : null;
  if (!wasOpen) st.panelReturn = document.activeElement;
  const heading = node.querySelector("h3");
  st.panel.setAttribute("aria-label", heading ? heading.textContent : "Text & layout");
  st.panel.replaceChildren(h("div.rd-panel-head", h("span.grow"), iconBtn("close", "Close", hidePanel)), node);
  st.panel.hidden = false;
  // While open, remote / D-pad navigation stays inside the panel (Back closes it).
  st.panel.setAttribute("aria-modal", "true");
  st.root.classList.add("panel-open");
  // Keyboard, screen reader and TV users land in the panel (and stay on the same control when it re-renders).
  delete st.root.dataset.nav;
  if (wasOpen && focusedIn) { const same = [...st.panel.querySelectorAll("button, select, input")].find((b) => (b.getAttribute("aria-label") || b.textContent) === focusedIn); if (same) { same.focus({ preventScroll: true }); return; } }
  if (!wasOpen && !device.touch || device.form === "tv" || device.input === "gamepad") setTimeout(() => { const f = st.panel.querySelector(".rd-panel-head ~ * button, .rd-panel-head ~ * select, .rd-panel-head ~ * input") || st.panel.querySelector("button"); f && f.focus({ preventScroll: true }); }, 30);
}
function hidePanel() {
  const st = S;
  if (!st || st.panel.hidden) return;
  const hadFocus = st.panel.contains(document.activeElement);
  st.panel.hidden = true;
  st.panel.removeAttribute("aria-modal");
  st.root.classList.remove("panel-open");
  if (!st.chrome) st.root.dataset.nav = "capture";
  // Focus goes back where it came from (or to the page).
  if (hadFocus) { const r = st.panelReturn; (r && r.isConnected && st.root.contains(r) && r.getClientRects().length ? r : st.flow).focus({ preventScroll: true }); }
  st.panelReturn = null;
}

function moreMenu(e) {
  const st = S;
  menu(e, [
    { label: "Full screen", icon: "fullscreen", onclick: ACTIONS.fullscreen },
    { label: st.prefs.mode === "paged" ? "Switch to scrolling" : "Switch to pages", icon: "sort", onclick: ACTIONS.mode },
    { label: st.auto ? "Stop auto-scroll" : st.prefs.mode === "paged" ? "Auto page turn" : "Auto-scroll", icon: "speed", onclick: ACTIONS.auto },
    { label: st.prefs.eink ? "E-ink mode: on" : "E-ink mode", icon: "contrast", onclick: ACTIONS.eink },
    { label: "Rotation: " + ({ auto: "automatic", portrait: "portrait", landscape: "landscape" }[st.prefs.rotation] || "automatic"), icon: "devices", onclick: ACTIONS.rotate },
    "-",
    { label: "X-Ray: people, places & terms", icon: "person", onclick: ACTIONS.xray },
    { label: "Reading level", icon: "speed", onclick: ACTIONS.readability },
    { label: AB.current() && AB.current().bookId === st.id ? "Audiobook: chapters & speed" : "Listen to the audiobook (LibriVox)", icon: "podcast", onclick: ACTIONS.audiobook },
    { label: st.prefs.sidebar ? "Hide notes sidebar" : "Notes sidebar", icon: "note", onclick: ACTIONS.sidebar },
    { label: st.par ? "Close side-by-side book" : "Side by side with another book", icon: "book", onclick: ACTIONS.parallel },
    { label: st.prefs.ruler ? "Reading ruler: on" : "Reading ruler", icon: "straighten", onclick: ACTIONS.ruler },
    { label: "Speed reader (RSVP)", icon: "speed", onclick: ACTIONS.rsvp },
    { label: "Night shift: " + ({ off: "off", on: "on", night: "at night" }[st.prefs.warm || "off"]), icon: "moon", onclick: ACTIONS.warm },
    { label: st.readTimer ? "Reading timer: stop" : "Reading timer…", icon: "timer", onclick: ACTIONS.timer },
    { label: store.get("plan:" + st.id, null) ? "Reading plan…" : "Finish by a date…", icon: "today", onclick: ACTIONS.plan },
    st.jumps.back.length ? { label: "Back to where I was", icon: "back", onclick: ACTIONS.jumpBack } : null,
    "-",
    { label: "Summary of this chapter…", icon: "edit", onclick: () => import("./study.js").then((m) => m.summaryDialog(st.id, st.ch, chapterTitle(st.ch))) },
    { label: "Study: flashcards & quiz…", icon: "history", onclick: () => go("#/study/" + encodeURIComponent(st.id)) },
    { label: "Cite & study guide…", icon: "note", onclick: () => import("./study.js").then((m) => m.studyDialog(st.id)) },
    { label: "Export highlights (Markdown)", icon: "download", onclick: () => exportHighlights("file") },
    { label: "Export highlights (printable page)", icon: "file", onclick: () => exportHighlights("html") },
    { label: "Export highlights (CSV)", icon: "download", onclick: () => exportHighlights("csv") },
    { label: "Share this book", icon: "share", onclick: () => shareOrCopy({ title: st.record.title, text: `I'm reading "${st.record.title}"${st.record.author ? " by " + st.record.author : ""} in FreeBooks`, url: webUrl(st.record.source && st.record.source.url) || location.href }) },
    { label: "About this book", icon: "info", onclick: () => go(bookHref(st.id)) },
    { label: st.record.status === "finished" ? "Marked as finished" : "Mark as finished", icon: "check", onclick: () => markFinished() },
    st.record.status !== "dnf" ? { label: "Did not finish", icon: "close", onclick: async () => { await patchBook(st.id, { status: "dnf" }); st.record.status = "dnf"; toast("Marked as did not finish. It stays in your library."); } } : null,
  ]);
}

/* ============================================================== actions */

const ACTIONS = {
  close() { go("#/library"); },
  next: () => next(),
  prev: () => prev(),
  nextChapter() { if (S.ch < S.book.spine.length - 1) renderChapter(S.ch + 1, { at: 0, dir: 1 }); },
  prevChapter() { if (S.prefs.mode === "paged" && S.page > 0) { showPage(0); update(); } else if (S.ch > 0) renderChapter(S.ch - 1, { at: 0, dir: -1 }); },
  toc: () => tocDialog(),
  search: (q) => searchDialog(typeof q === "string" ? q : ""),
  notes: () => notesDialog(),
  bookmark: () => toggleBookmark(),
  settings: () => settingsPanel(),
  listen: () => { if (S.tts && S.tts.on) { ttsToggle(); ttsPanel(); } else startTTS(); },
  mode() { setReaderPref("mode", S.prefs.mode === "paged" ? "scroll" : "paged"); setTimeout(() => S && renderChapter(S.ch, { at: S.curRange ? S.curRange[0] : 0 }), 30); },
  eink() { setReaderPref("eink", !S.prefs.eink); toast(S.prefs.eink ? "E-ink mode: pure black on white, no animations." : "E-ink mode off."); },
  bigger() { setReaderPref("size", clamp(S.prefs.size + 10, 60, 260)); },
  smaller() { setReaderPref("size", clamp(S.prefs.size - 10, 60, 260)); },
  theme() { const order = THEMES.map((t) => t[0]); setReaderPref("theme", order[(order.indexOf(S.prefs.theme) + 1) % order.length]); toast("Theme: " + THEMES.find((t) => t[0] === S.prefs.theme)[1]); },
  auto: () => toggleAuto(),
  fullscreen() {
    const r = S.root;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else (r.requestFullscreen ? r.requestFullscreen({ navigationUI: "hide" }) : Promise.reject()).then(lockRotation).catch(() => toast("Full screen isn't available here."));
  },
  xray() {
    const st = S;
    xrayDialog({ count: st.book.spine.length, text: (i) => chapterText(i), title: (i) => chapterTitle(i), current: st.ch,
      goTo: (ch, off, len) => { markJump(); renderChapter(ch, { at: off, flash: [off, off + len] }); }, lookup: (name) => lookup(name, false) });
  },
  sidebar() { setReaderPref("sidebar", !S.prefs.sidebar); },
  ruler() { setReaderPref("ruler", !S.prefs.ruler); toast(S.prefs.ruler ? (device.touch ? "Reading ruler on. Drag it to move it." : "Reading ruler on. It follows the mouse; Shift+arrows move it.") : "Reading ruler off."); },
  parallel: () => parallelBook(),
  async audiobook() {
    const st = S;
    const cur = AB.current();
    if (cur && cur.bookId === st.id) { AB.toggle(); return; }
    const pos = AB.audioPos(st.id);
    let abId = pos && pos.abId;
    if (!abId) abId = await AB.chooseAudiobook(st.record.title, st.record.author);
    if (!abId || S !== st) return;
    if (st.tts && st.tts.on) stopTTS(st);
    try {
      const ab = await AB.loadAudiobook(abId);
      const track = AB.trackForChapter(ab.tracks, st.ch, spineTitles());
      const resume = pos && pos.abId === abId && pos.track === track;
      await AB.playAudiobook(st.id, st.record.title, abId, resume ? {} : { track, time: 0 });
      toast(`Playing "${ab.tracks[track].title}" from LibriVox.`, { action: "Choose another reading", onAction: async () => { const id2 = await AB.chooseAudiobook(st.record.title, st.record.author); if (id2) AB.playAudiobook(st.id, st.record.title, id2, { track: 0, time: 0 }); } });
    } catch (e) { toast("Couldn't load the audiobook: " + e.message); }
  },
  async rsvp() {
    const st = S;
    if (rsvpOpen()) { closeRsvp(); return; }
    if (st.tts && st.tts.on) stopTTS(st);
    stopAuto(st);
    const start = st.curRange ? st.curRange[0] : visibleStart();
    let ch = st.ch;
    openRsvp({
      host: st.root, text: await chapterText(ch), start, lang: st.flow.lang, title: st.record.title, chapter: chapterTitle(ch),
      next: async () => {
        if (S !== st || ch >= st.book.spine.length - 1) return null;
        ch++;
        return { text: await chapterText(ch), chapter: chapterTitle(ch) };
      },
      onClose: async (off) => {
        if (S !== st) return;
        if (ch !== st.ch) await renderChapter(ch, { at: off });
        else { goToOffset(off); update(); }
        st.flow.focus({ preventScroll: true });
      },
    });
  },
  warm() {
    const order = ["off", "on", "night"];
    const v = order[(order.indexOf(S.prefs.warm || "off") + 1) % 3];
    setReaderPref("warm", v);
    toast(v === "off" ? "Night shift off." : v === "on" ? "Night shift on: warmer light for evening reading." : `Night shift from ${S.prefs.warmFrom ?? 21}:00 to ${S.prefs.warmTo ?? 7}:00.`);
  },
  timer() {
    const st = S;
    if (st.readTimer) { clearInterval(st.readTimer.iv); st.readTimer = null; st.status.querySelector(".rd-timer").hidden = true; toast("Reading timer stopped."); return; }
    let close;
    dialog({ title: "Reading timer", body: h("div.stack", h("p.small.muted", "Read without watching the clock. A soft chime tells you when the time's up."),
      h("div.chips.wrap.timer-chips", [10, 15, 20, 30, 45, 60].map((m) => h("button.chip", { type: "button", onclick: () => { close(); startReadTimer(m); } }, `${m} min`)))),
    actions: [{ label: "Cancel" }], onOpen: (_b, c) => { close = c; } });
  },
  plan: () => planDialog(),
  bookPrefs() {
    const st = S;
    const on = !bookPrefs(st.id);
    setBookPrefsOn(st.id, on);
    toast(on ? `"${st.record.title}" now keeps its own font, size, spacing and theme.` : "This book uses your usual text settings again.");
    if (!st.panel.hidden) settingsPanel();
  },
  tapZones() { if (S.prefs.tapLayout !== "custom") setReaderPref("tapLayout", "custom"); if (!S.prefs.tapZones) setReaderPref("tapZones", true); settingsPanel(); setTimeout(() => S && S.panel.querySelector(".tapgrid") && S.panel.querySelector(".tapgrid").scrollIntoView({ block: "center" }), 60); },
  jumpBack() {
    const st = S;
    const { h: nh, to } = jumpBack(st.jumps, here());
    if (!to) { toast("Nothing to go back to yet. Links, contents, search and the slider remember where you were."); return; }
    st.jumps = nh;
    renderChapter(to.ch, { at: to.off });
  },
  jumpForward() {
    const st = S;
    const { h: nh, to } = jumpForward(st.jumps, here());
    if (!to) { toast("Nothing to go forward to."); return; }
    st.jumps = nh;
    renderChapter(to.ch, { at: to.off });
  },
  readability: () => readabilityDialog(),
  ttsSettings: () => ttsPanel(),
  colorLabels: () => colorLabelsDialog(),
  async define() {
    const sel = String(getSelection()).trim();
    const w = sel && sel.split(/\s+/).length === 1 ? sel : await promptDialog("Look up a word", { placeholder: "Word", okLabel: "Look up" });
    if (w && w.trim()) lookup(w.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""), true);
  },
  rotate() {
    const order = ["auto", "portrait", "landscape"];
    const v = order[(order.indexOf(S.prefs.rotation) + 1) % 3];
    setReaderPref("rotation", v);
    lockRotation();
    toast(v === "auto" ? "Rotation: automatic." : `Rotation locked to ${v}` + (document.fullscreenElement ? "." : " (works in full screen)."));
  },
};

function startReadTimer(min) {
  const st = S;
  if (!st) return;
  if (st.readTimer) clearInterval(st.readTimer.iv);
  const end = Date.now() + min * 60000;
  const el = st.status.querySelector(".rd-timer");
  const tickT = () => {
    if (S !== st) return;
    const left = Math.max(0, end - Date.now());
    el.hidden = false;
    el.textContent = `${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
    if (left > 0) return;
    clearInterval(st.readTimer.iv); st.readTimer = null; el.hidden = true;
    chime();
    toast(`Time's up: you read for ${min} minutes.`, { action: "10 more", onAction: () => startReadTimer(10), ms: 10000 });
  };
  st.readTimer = { end, iv: setInterval(tickT, 1000) };
  tickT();
  toast(`Reading timer: ${min} minutes.`);
}
function chime() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    const ac = new C();
    [0, 0.18].forEach((t, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = "sine"; o.frequency.value = i ? 1046.5 : 784;
      g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.9);
      o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 1);
    });
    setTimeout(() => ac.close().catch(() => {}), 1500);
  } catch {}
}

function lockRotation() {
  const o = screen.orientation;
  if (!o || !S) return;
  if (S.prefs.rotation === "auto") { try { o.unlock(); } catch {} return; }
  if (o.lock) o.lock(S.prefs.rotation).catch(() => {});
}

async function markFinished() {
  const st = S;
  await patchBook(st.id, { status: "finished", finishedAt: Date.now() });
  st.record.status = "finished";
  toast(`Finished "${st.record.title}". Nice!`);
}

function finishedCard() {
  const st = S;
  const done = st.record.status === "finished";
  dialog({
    title: done ? "The end" : "You reached the end",
    body: h("div.stack", h("p", `"${st.record.title}"${st.record.author ? " by " + st.record.author : ""}.`),
      h("div.small.muted", "How was it?"), starPicker(st.record.rating, (v) => { st.record.rating = v; patchBook(st.id, { rating: v || null }); }, { size: "lg" }),
      h("p.muted.small", "Highlights and notes stay in your library. Add moods and a review on the book's page.")),
    actions: [{ label: "Stay here" }, { label: "Export notes", value: "notes" }, done ? { label: "Back to library", value: "lib", primary: true } : { label: "Mark as finished", value: "finish", primary: true }],
  }).then((v) => {
    if (v === "finish") markFinished().then(() => go("#/library"));
    else if (v === "notes") exportHighlights("file");
    else if (v === "lib") go("#/library");
  });
}

/* ================================================================== TOC */

function tocDialog() {
  const st = S;
  const curHref = st.book.spine[st.ch].href;
  let cur = null;
  // Reading time per chapter at your speed (exact for chapters you've opened,
  // estimated from their size for the rest), and your own pace where you've read.
  const speed = wpm();
  const times = chapterMinutes(st.weights, st.words, speed);
  const spineOf = new Map(st.book.spine.map((sp, i) => [sp.href, i]));
  const shown = new Set();
  const timeFor = (i) => {
    if (i == null || shown.has(i) || !times[i]) return null;
    shown.add(i);
    const t = times[i];
    if (i === st.ch) { const left = t.min * (1 - chapterFrac()); return h("span.toc-time.cur", left < 1 ? "< 1 min left" : minutesLabel(left) + " left"); }
    const pace = chapterPace(t.words, st.chSec[i] || 0);
    const label = (t.exact ? "" : "≈ ") + minutesLabel(t.min);
    return h("span.toc-time", { title: pace ? `You read this chapter at about ${pace} words a minute` : t.exact ? `${t.words.toLocaleString()} words` : "Estimated from the chapter's length" }, label || "", pace ? h("span.toc-pace", ` · ${pace} wpm`) : null);
  };
  const list = h("div.list.toc-list", st.book.toc.map((t) => {
    const isCur = t.href.split("#")[0] === curHref && !cur;
    const it = h("button.item" + (isCur ? ".on" : ""), { type: "button", style: { paddingLeft: 14 + t.depth * 18 + "px" }, onclick: () => { close && close(); followToc(t.href); } },
      h("span.meta", h("span.title", t.label)), timeFor(spineOf.get(t.href.split("#")[0])));
    if (isCur) cur = it;
    return it;
  }));
  const leftMin = times.reduce((a, t, i) => a + (i > st.ch ? t.min : i === st.ch ? t.min * (1 - chapterFrac()) : 0), 0);
  let close;
  const filter = h("input.input", { type: "search", placeholder: "Find a chapter", "aria-label": "Find a chapter", oninput: () => {
    const q = filter.value.trim().toLowerCase();
    list.querySelectorAll(".item").forEach((it) => { it.hidden = !!q && !it.textContent.toLowerCase().includes(q); });
  } });
  dialog({ title: st.record.title, body: h("div.stack", h("p.small.muted", `${st.book.spine.length} sections · ${Math.floor(bookFrac() * 100)}% read` + (leftMin >= 1 ? ` · about ${minutesLabel(leftMin)} to the end at ${speed} words a minute` : "")), st.book.toc.length > 8 ? h("div.search", h("span", { html: icon("search"), style: "display:contents" }), filter) : null, list), actions: [{ label: "Close" }],
    onOpen: (_b, c) => { close = c; if (cur) { cur.scrollIntoView({ block: "center" }); if (!device.touch) cur.focus(); } } });
}
function followToc(href) {
  const st = S;
  const r = st.book.resolve(st.ch, href);
  if (r && !r.external) { markJump(); renderChapter(r.index, { frag: r.frag, dir: 1 }); }
}

/* =============================================================== search */

async function searchDialog(initial = "") {
  const st = S;
  const input = h("input.input", { type: "search", placeholder: "Search this book", value: initial || st.lastSearch || "", "aria-label": "Search this book", enterkeyhint: "search" });
  const out = h("div.stack.search-out");
  const info = h("p.small.muted", "");
  let close, token = 0;
  const run = async () => {
    const q = input.value.trim();
    st.lastSearch = q;
    const my = ++token;
    out.replaceChildren();
    if (q.length < 2) { info.textContent = "Type at least two letters."; return; }
    info.textContent = "Searching…";
    const needle = q.toLocaleLowerCase();
    const hits = [];
    for (let i = 0; i < st.book.spine.length && hits.length < 400; i++) {
      let t;
      try { t = await chapterText(i); } catch { continue; }
      if (my !== token) return;
      const low = t.toLocaleLowerCase();
      let p = low.indexOf(needle);
      while (p >= 0 && hits.length < 400) {
        hits.push({ ch: i, off: p, len: q.length, snip: [t.slice(Math.max(0, p - 50), p), t.slice(p, p + q.length), t.slice(p + q.length, p + q.length + 70)] });
        p = low.indexOf(needle, p + needle.length);
      }
      if (i % 8 === 7) info.textContent = `Searching… ${hits.length} found`;
    }
    if (my !== token) return;
    info.textContent = hits.length ? `${hits.length >= 400 ? "400+" : hits.length} results` : `No results for "${q}".`;
    let lastCh = -1;
    const items = [];
    for (const r of hits) {
      if (r.ch !== lastCh) { items.push(h("div.nav-label.search-ch", chapterTitle(r.ch))); lastCh = r.ch; }
      items.push(h("button.item.search-hit", { type: "button", onclick: () => { close && close(); markJump(); renderChapter(r.ch, { at: r.off, flash: [r.off, r.off + r.len] }); } },
        h("span.meta", h("span.sub.snip", "…" + r.snip[0].replace(/\s+/g, " "), h("mark", r.snip[1]), r.snip[2].replace(/\s+/g, " ") + "…"))));
    }
    out.replaceChildren(h("div.list", items));
  };
  const form = h("form", { onsubmit: (e) => { e.preventDefault(); run(); } }, h("div.search", h("span", { html: icon("search"), style: "display:contents" }), input));
  dialog({ title: "Search in book", wide: true, body: h("div.stack", form, info, out), actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; input.focus(); input.select(); if (input.value) run(); } });
}

function flashRange(a, b) {
  const st = S;
  const r = rangeFor(a, b);
  if (!r) return;
  if (hasHL()) {
    CSS.highlights.set("fb-search", new Highlight(r));
    setTimeout(() => { if (hasHL()) CSS.highlights.delete("fb-search"); }, 6000);
  } else {
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  // Scroll mode: centre it.
  if (st.prefs.mode === "scroll") { const rc = r.getBoundingClientRect(), fr = st.flow.getBoundingClientRect(); st.flow.scrollTop += rc.top - fr.top - fr.height / 3; }
}

/* =========================================================== highlights */

const checkedHl = new WeakMap(); // highlight -> chapter length it was verified against
function paintHighlights() {
  const st = S;
  const mine = st.hl.filter((x) => x.ch === st.ch);
  if (!mine.length) return;
  // Check each highlight still sits on its quote (another edition of the file,
  // different cleaning): if the text moved, find it again and save the fix.
  const text = st.index.root ? st.index.root.textContent : "";
  for (const hl of mine) {
    if (!hl.text || checkedHl.get(hl) === text.length) continue;
    const r = reanchor(text, hl);
    checkedHl.set(hl, text.length);
    if (r && r.moved) { hl.start = r.start; hl.end = r.end; saveHighlight(hl).catch(() => {}); }
  }
  // One index, wrapped from the last highlight back: splitting a text node keeps
  // the front part in the original node, so earlier offsets stay valid.
  for (const hl of [...mine].sort((a, b) => b.start - a.start)) wrap(hl);
  buildIndex();
}
function wrap(hl) {
  const { nodes, starts } = S.index;
  for (let i = nodeAt(Math.max(0, hl.start)); i < nodes.length; i++) {
    const n = nodes[i], s = starts[i], e = s + n.data.length;
    if (s >= hl.end) break;
    if (e <= hl.start || !n.parentNode) continue;
    if (!/\S/.test(n.data) && n.parentNode && /^(table|tbody|tr|ul|ol)$/i.test(n.parentNode.localName)) continue;
    let node = n;
    const a = Math.max(0, hl.start - s), b = Math.min(n.data.length, hl.end - s);
    if (b < node.data.length) node.splitText(b);
    if (a > 0) node = node.splitText(a);
    const m = document.createElement("mark");
    m.className = "hl c-" + (hl.color || "yellow") + (hl.note ? " has-note" : "");
    m.dataset.hid = hl.id;
    node.replaceWith(m);
    m.append(node);
  }
}
function repaint() {
  const st = S;
  const off = st.curRange ? st.curRange[0] : visibleStart();
  st.flow.querySelectorAll("mark.hl").forEach((m) => m.replaceWith(...m.childNodes));
  st.index.root && st.index.root.normalize();
  paintHighlights();
  measure();
  goToOffset(off);
  update();
  renderSidebar();
}

function selectionInfo() {
  const st = S;
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !st.index || !st.index.root) return null;
  const r = sel.getRangeAt(0);
  if (!st.index.root.contains(r.commonAncestorContainer) && r.commonAncestorContainer !== st.index.root) return null;
  const text = String(sel).trim();
  if (!text) return null;
  let start = offsetOf(r.startContainer, r.startOffset), end = offsetOf(r.endContainer, r.endOffset);
  const raw = st.index.root.textContent.slice(start, end);
  start += raw.length - raw.trimStart().length;
  end -= raw.length - raw.trimEnd().length;
  return { range: r, text, start, end };
}

function onSelection() {
  const st = S;
  const info = selectionInfo();
  if (!info) { st.selbar.hidden = true; return; }
  const rects = info.range.getClientRects();
  const last = rects[rects.length - 1] || info.range.getBoundingClientRect();
  const firstR = rects[0] || last;
  const word = info.text.split(/\s+/).length === 1 ? info.text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") : "";
  st.selbar.replaceChildren(
    ...COLORS.map(([c, label]) => { const mean = colorLabel(c, store.get("colorLabels", {}), COLORS); const t = "Highlight " + label.toLowerCase() + (mean !== label ? ": " + mean : ""); return h("button.sw.c-" + c, { type: "button", title: t, "aria-label": t, onclick: () => addHighlight(info, c) }); }),
    h("span.sep"),
    selBtn("note", "Note", () => addHighlight(info, "yellow", true)),
    selBtn("book", word ? "Define" : "Look up", () => lookup(word || info.text, !!word, { start: info.start, end: info.end })),
    selBtn("copy", "Copy", () => { navigator.clipboard.writeText(info.text).then(() => toast("Copied."), () => toast("Couldn't copy.")); clearSel(); }),
    selBtn("share", "Share", () => { shareQuote(info.text); clearSel(); }),
    ...(picking() ? [selBtn("chat", "Send to chat", () => { sendQuote(info.text); clearSel(); })] : []),
    selBtn("globe", "Translate", () => { clearSel(); translateDialog(info.text, st.flow.lang); }),
    selBtn("photo", "Card", () => { clearSel(); quoteCardDialog(info.text, st.record); }),
    selBtn("volume", "Read from here", () => { clearSel(); startTTS(info.start); }));
  st.selbar.hidden = false;
  const rr = st.root.getBoundingClientRect();
  const bw = st.selbar.offsetWidth, bh = st.selbar.offsetHeight;
  let y = firstR.top - rr.top - bh - 10;
  if (y < 50) y = last.bottom - rr.top + 12;
  const x = clamp((firstR.left + last.right) / 2 - rr.left - bw / 2, 8, rr.width - bw - 8);
  st.selbar.style.left = x + "px";
  st.selbar.style.top = clamp(y, 8, rr.height - bh - 8) + "px";
}
const selBtn = (ic, label, fn) => h("button.selb", { type: "button", title: label, "aria-label": label, onclick: fn }, h("span", { html: icon(ic === "copy" ? "file" : ic), style: "display:contents" }), h("span.sl", label));
function clearSel() { getSelection().removeAllRanges(); S.selbar.hidden = true; }

async function addHighlight(info, color, withNote = false) {
  const st = S;
  clearSel();
  let note = "";
  if (withNote) {
    const v = await noteDialog("", info.text);
    if (v == null) return;
    note = v;
  }
  const hl = await saveHighlight({ bookId: st.id, ch: st.ch, start: info.start, end: info.end, text: info.text.slice(0, 4000), color, note, chTitle: chapterTitle(st.ch) });
  st.hl.push(hl);
  repaint();
  store.set("lastColor", color);
}

async function noteDialog(value, quote) {
  const ta = h("textarea.input.note-ta", { rows: 5, placeholder: "Your note…", "aria-label": "Note" }, value || "");
  const v = await dialog({ title: value ? "Edit note" : "Add a note", body: h("div.stack", quote ? h("blockquote.quote", quote.length > 300 ? quote.slice(0, 300) + "…" : quote) : null, ta),
    actions: [{ label: "Cancel", value: null }, { label: "Save", primary: true, value: () => ta.value }], onOpen: () => setTimeout(() => ta.focus(), 30) });
  return v == null ? null : v.trim();
}

function highlightMenu(id, el) {
  const st = S;
  const hl = st.hl.find((x) => x.id === id);
  if (!hl) return;
  menu(el, [
    ...COLORS.filter(([c]) => c !== hl.color).map(([c, label]) => ({ label: "Make " + label.toLowerCase(), icon: "edit", onclick: async () => { hl.color = c; await saveHighlight(hl); repaint(); } })),
    "-",
    { label: hl.note ? "Edit note" : "Add note", icon: "note", onclick: async () => { const v = await noteDialog(hl.note, hl.text); if (v == null) return; hl.note = v; await saveHighlight(hl); repaint(); } },
    hl.note ? { label: "Show note", icon: "info", onclick: () => dialog({ title: "Note", body: h("div.stack", h("blockquote.quote", hl.text), h("p.note-text", hl.note)) }) } : null,
    { label: "Copy", icon: "file", onclick: () => navigator.clipboard.writeText(hl.text + (hl.note ? "\n\nNote: " + hl.note : "")).then(() => toast("Copied.")) },
    { label: "Look up", icon: "book", onclick: () => lookup(hl.text, hl.text.split(/\s+/).length === 1) },
    { label: "Share quote", icon: "share", onclick: () => shareQuote(hl.text, hl.note) },
    { label: sendLabel(), icon: "chat", onclick: () => sendQuote(hl.text, hl.note) },
    { label: "Quote image card", icon: "photo", onclick: () => quoteCardDialog(hl.text, st.record, hl.note) },
    { label: "Make a flashcard", icon: "history", onclick: () => import("./flash.js").then((m) => m.cardFromReaderHighlight(st.id, hl)) },
    { label: "Save to FreeNotes", icon: "note", onclick: () => saveQuoteToNotes(hl.text, st.record) },
    { label: "Translate", icon: "globe", onclick: () => translateDialog(hl.text, st.flow.lang) },
    { label: "Read aloud from here", icon: "volume", onclick: () => startTTS(hl.start) },
    { label: "Delete highlight", icon: "delete", danger: true, onclick: async () => { await deleteHighlight(hl.id); st.hl = st.hl.filter((x) => x.id !== hl.id); repaint(); toast("Highlight deleted."); } },
  ]);
}

function quoteText(text, note) {
  const st = S;
  return `"${text}"\n— ${st.record.title}${st.record.author ? ", " + st.record.author : ""}${note ? "\n\n" + note : ""}`;
}
function shareQuote(text, note) {
  const q = quoteText(text, note);
  if (navigator.share) navigator.share({ text: q }).catch(() => {});
  else navigator.clipboard.writeText(q).then(() => toast("Quote copied.", { action: "Send in FreeMessenger", onAction: () => sendQuote(text, note) }), () => sendQuote(text, note));
}
// A "quote" card (cards.js) when the book has a public catalogue key (the note
// stays on this device); otherwise the quote as plain text, as before.
function sendQuote(text, note) { sendCard(quoteCard(text, S.record), quoteText(text, note)); }

/* ============================================================ lookups */

async function lookup(text, isWord, at = null) {
  clearSel();
  const st = S;
  const body = h("div.stack", h("div.loading", h("div.spinner")));
  let closeLookup = () => {};
  dialog({ title: isWord ? `"${text}"` : "Look up", wide: true, body, actions: [{ label: "Close" }], onOpen: (_b, c) => { closeLookup = c; } });
  const parts = [];
  // Vocabulary builder: remember the word and its sentence.
  let saved = null;
  if (isWord && st && vocabOn()) {
    const full = st.index && st.index.root ? st.index.root.textContent : "";
    saved = saveWord({ word: text, lang: st.flow.lang, context: at && full ? contextSentence(full, at.start, at.end) : "", bookId: st.id, bookTitle: st.record.title, author: st.record.author, ch: st.ch, off: at ? at.start : 0 });
  }
  try {
    if (isWord) {
      // Definitions you've looked up are kept on this device, so they work offline next time.
      const key = text.toLowerCase();
      const kept = lruGet(store.get("dict", {}), key);
      const defs = kept || (await define(text));
      if (defs && defs.length && !kept) {
        const slim = defs.slice(0, 3).map((d) => ({ lang: d.lang, pos: d.pos, defs: d.defs.slice(0, 3).map((x) => ({ text: x.text.slice(0, 400), example: (x.example || "").slice(0, 160) })) }));
        try { store.set("dict", lruPut(store.get("dict", {}), key, slim, 300)); } catch {}
      }
      if (defs && defs.length && saved && !saved.def) setVocabDef(saved.id, `${defs[0].pos ? defs[0].pos + ": " : ""}${defs[0].defs[0].text}`);
      if (defs && defs.length) {
        parts.push(h("section.defs", h("h3", "Dictionary"), ...defs.map((d) => h("div.def", h("div.small.muted", `${d.pos}${d.lang !== "English" ? " · " + d.lang : ""}`),
          h("ol", d.defs.map((x) => h("li", x.text, x.example ? h("div.small.muted", h("i", x.example)) : null))))),
        h("p.small.muted", "From ", h("a", { href: `https://en.wiktionary.org/wiki/${encodeURIComponent(text)}`, target: "_blank", rel: "noopener" }, "Wiktionary"), " (CC BY-SA)." + (kept ? " Saved on this device, works offline." : ""))));
      }
    }
    const q = text.length > 120 ? text.slice(0, 120) : text;
    const wp = await wikiSummary(q.replace(/[^\p{L}\p{N}\s'’-]/gu, " ").replace(/\s+/g, " ").trim(), (S && (S.flow.lang || "en").slice(0, 2)) || "en").catch(() => null)
      || (S && S.flow.lang && !S.flow.lang.startsWith("en") ? await wikiSummary(q).catch(() => null) : null);
    if (wp) parts.push(h("section.wp", h("h3", "Wikipedia"), h("div.row.top", wp.thumb ? h("img.wp-thumb", { src: wp.thumb, alt: "", referrerpolicy: "no-referrer" }) : null, h("p.grow", wp.extract)),
      h("p.small.muted", h("a", { href: webUrl(wp.url) || null, target: "_blank", rel: "noopener noreferrer" }, "Read on Wikipedia"), " (CC BY-SA).")));
  } catch {}
  if (!parts.length) parts.push(h("p.muted", navigator.onLine === false ? "Look-ups need an internet connection." : `Nothing found for "${text.slice(0, 80)}".`),
    h("a.btn.ghost.sm", { href: `https://en.wiktionary.org/w/index.php?search=${encodeURIComponent(text.slice(0, 100))}`, target: "_blank", rel: "noopener" }, "Search Wiktionary"));
  if (saved) parts.push(h("p.small.muted.vocab-saved", h("span", { html: icon("check"), style: "display:contents" }), " Saved to ", h("a", { href: "#/vocab", onclick: () => closeLookup() }, "your vocabulary"), " with its sentence."));
  body.replaceChildren(...parts);
}

/* ================================================== notes & bookmarks UI */

async function toggleBookmark() {
  const st = S;
  const [a, b] = st.curRange || pageRange();
  const here = st.bm.filter((m) => m.ch === st.ch && m.off >= a && (m.off < b || (a === b && m.off === a)));
  if (here.length) {
    for (const m of here) await deleteBookmark(m.id);
    st.bm = st.bm.filter((m) => !here.includes(m));
    toast("Bookmark removed.");
  } else {
    const text = st.index.root ? st.index.root.textContent.slice(a, a + 160).replace(/\s+/g, " ").trim() : "";
    const m = await saveBookmark({ bookId: st.id, ch: st.ch, off: a, pct: bookFrac(), text, chTitle: chapterTitle(st.ch) });
    st.bm.push(m);
    toast("Page bookmarked.");
  }
  update();
  renderSidebar();
}

function notesDialog() {
  const st = S;
  let tab = "hl", close, colorFilter = "";
  const body = h("div.stack");
  const render = () => {
    const tabs = h("div.chips", [["hl", `Highlights (${st.hl.length})`], ["bm", `Bookmarks (${st.bm.length})`]].map(([k, l]) => h("button.chip" + (tab === k ? ".on" : ""), { type: "button", onclick: () => { tab = k; render(); } }, l)));
    let list;
    if (tab === "hl") {
      const labels = store.get("colorLabels", {});
      const used = groupByColor(st.hl, COLORS, labels);
      if (colorFilter && !used.some((g) => g.color === colorFilter)) colorFilter = "";
      const items = [...st.hl].filter((x) => !colorFilter || (x.color || "yellow") === colorFilter).sort((a, b) => a.ch - b.ch || a.start - b.start);
      const filters = used.length > 1 ? h("div.chips.cl-filter", { role: "group", "aria-label": "Show colour" },
        h("button.chip" + (!colorFilter ? ".on" : ""), { type: "button", "aria-pressed": String(!colorFilter), onclick: () => { colorFilter = ""; render(); } }, "All"),
        used.map((g) => h("button.chip" + (colorFilter === g.color ? ".on" : ""), { type: "button", "aria-pressed": String(colorFilter === g.color), onclick: () => { colorFilter = g.color; render(); } }, h("span.swatch.sm.c-" + g.color, { "aria-hidden": "true" }), `${g.label} (${g.items.length})`)),
        h("button.chip", { type: "button", onclick: async () => { await colorLabelsDialog(); render(); } }, "Meanings…")) : null;
      list = items.length ? h("div", filters, h("div.list", items.map((x) => h("div.item.note-item",
        h("span.swatch.c-" + x.color, { title: colorLabel(x.color || "yellow", labels, COLORS) }),
        h("button.meta", { type: "button", onclick: () => { close(); if (x.ch < 0) ACTIONS.search(x.text.replace(/\s+/g, " ").slice(0, 40)); else { markJump(); renderChapter(x.ch, { at: x.start, flash: [x.start, x.end] }); } } },
          h("span.small.muted", x.chTitle || chapterTitle(x.ch)), h("span.qt", x.text.length > 240 ? x.text.slice(0, 240) + "…" : x.text), x.note ? h("span.nt", x.note) : null),
        iconBtn("more", "Options", (e) => menu(e, [
          { label: x.note ? "Edit note" : "Add note", icon: "note", onclick: async () => { const v = await noteDialog(x.note, x.text); if (v == null) return; x.note = v; await saveHighlight(x); if (x.ch === st.ch) repaint(); render(); } },
          { label: "Make a flashcard", icon: "history", onclick: () => import("./flash.js").then((m) => m.cardFromReaderHighlight(st.id, x)) },
          { label: "Share", icon: "share", onclick: () => shareQuote(x.text, x.note) },
          { label: sendLabel(), icon: "chat", onclick: () => sendQuote(x.text, x.note) },
          { label: "Delete", icon: "delete", danger: true, onclick: async () => { await deleteHighlight(x.id); st.hl = st.hl.filter((y) => y.id !== x.id); if (x.ch === st.ch) repaint(); render(); } },
        ])))))) : emptyState("note", "No highlights yet", "Select some text, then pick a colour. Add notes to remember why it mattered.");
    } else {
      const items = [...st.bm].sort((a, b) => a.ch - b.ch || a.off - b.off);
      list = items.length ? h("div.list", items.map((x) => h("div.item",
        h("span.thumb", { html: icon("bookmark") }),
        h("button.meta", { type: "button", onclick: () => { close(); markJump(); renderChapter(x.ch, { at: x.off }); } },
          h("span.title", `${x.chTitle || chapterTitle(x.ch)} · ${Math.floor((x.pct || 0) * 100)}%`), x.note ? h("span.nt", x.note) : null, h("span.sub", x.text || "")),
        iconBtn("delete", "Delete bookmark", async () => { await deleteBookmark(x.id); st.bm = st.bm.filter((y) => y.id !== x.id); update(); render(); })))) : emptyState("bookmark", "No bookmarks", "Press B or tap the bookmark button to mark a page.");
    }
    body.replaceChildren(tabs, list,
      tab === "hl" && st.hl.length ? h("div.row.wrap",
        btn("ghost.sm", "download", "Markdown file", () => exportHighlights("file")),
        new Set(st.hl.map((x) => x.color || "yellow")).size > 1 ? btn("ghost.sm", "download", "Markdown by colour", () => exportHighlights("bycolor")) : null,
        btn("ghost.sm", "download", "CSV", () => exportHighlights("csv")),
        btn("ghost.sm", "file", "Printable page", () => exportHighlights("html")),
        btn("ghost.sm", "file", "Copy", () => exportHighlights("copy")),
        btn("ghost.sm", "share", "Share", () => exportHighlights("share")),
        btn("ghost.sm", "chat", "Send in FreeMessenger", () => exportHighlights("messenger"))) : null);
  };
  render();
  dialog({ title: "Notes & bookmarks", wide: true, body, actions: [{ label: "Close" }], onOpen: (_b, c) => { close = c; } });
}

/* ===================================================== round 7 dialogs */

// Reading level: a sample of up to 8 chapters spread through the book.
async function readabilityDialog() {
  const st = S;
  if (!st || !st.book) return;
  const n = st.book.spine.length;
  const picks = [...new Set(Array.from({ length: Math.min(8, n) }, (_, i) => Math.floor((i * n) / Math.min(8, n))))].filter((i) => st.book.spine[i].linear !== false);
  const body = h("div.stack.rl", h("div.loading", h("div.spinner"), h("span.muted", "Measuring…")));
  dialog({ title: "Reading level", body, actions: [{ label: "Close" }] });
  let text = "";
  for (const i of picks.length ? picks : [st.ch]) { try { text += " " + (await chapterText(i)).slice(0, 12000); } catch {} if (text.length > 80000) break; }
  const r = readability(text, { lang: st.flow.lang || "en" });
  if (!r) { body.replaceChildren(h("p.muted", "There isn't enough text in this book to measure.")); return; }
  const tile = (label, value, sub) => h("div.card.stat", h("div.small.muted", label), h("div.stat-v", value), sub ? h("div.small.muted", sub) : null);
  body.replaceChildren(
    h("p.rl-grade", r.level),
    h("p.small.muted", r.english ? `Flesch reading ease ${r.ease} of 100 (higher is easier), ${r.grade >= 16 ? "college level and up" : "about US school grade " + Math.round(r.grade)}.` : `LIX readability index ${r.lix} (under 30 easy, over 50 hard).`),
    r.unreliable ? h("p.small.rl-warn", "This text has very few full stops, so sentences look extremely long and the level is probably overstated.") : null,
    h("div.stat-grid",
      tile("Words per sentence", String(r.wordsPerSentence)),
      tile("Long words", r.longWords + "%", "7 letters or more"),
      tile("Word variety", String(r.variety), "higher = richer vocabulary"),
      tile("Sample", r.words.toLocaleString() + " words", `from ${plural2(picks.length || 1, "chapter")}`)),
    h("p.small.muted", r.english ? "Measured on this device from the book's text. The formulas count syllables and sentence length, so poetry, plays and old spelling can score oddly." : "This book isn't in English, so syllable-based scores are skipped; LIX uses sentence length and long words, and works across many languages."));
}

// What each highlight colour means to you ("yellow = important"), on this device.
async function colorLabelsDialog() {
  const labels = { ...store.get("colorLabels", {}) };
  const inputs = COLORS.map(([c, label]) => h("label.row.cl-row", h("span.swatch.c-" + c, { "aria-hidden": "true" }), h("span.cl-name", label),
    h("input.input.grow", { value: labels[c] || "", placeholder: { yellow: "e.g. Important", green: "e.g. Ideas", blue: "e.g. Questions", pink: "e.g. Quotes", purple: "e.g. Words" }[c] || "", "aria-label": `Meaning of ${label.toLowerCase()}`, maxlength: "40", dataset: { c } })));
  const ok = await dialog({ title: "Highlight colour meanings", body: h("div.stack", h("p.small.muted", "Give each colour a meaning. It shows when you pick a colour, filters your notes, and groups exports."), ...inputs),
    actions: [{ label: "Cancel" }, { label: "Save", primary: true, value: true }] });
  if (!ok) return;
  const out = {};
  for (const row of inputs) { const i = row.querySelector("input"); if (i.value.trim()) out[i.dataset.c] = i.value.trim().slice(0, 40); }
  store.set("colorLabels", out);
  toast("Colour meanings saved.");
}

async function exportHighlights(how) {
  const st = S;
  const hls = st.hl.length ? st.hl : await highlightsFor(st.id);
  if (!hls.length) { toast("No highlights to export yet."); return; }
  const md = how === "bycolor" ? highlightsMarkdown(st.record, hls, { byColor: true, colors: COLORS, labels: store.get("colorLabels", {}) }) : highlightsMarkdown(st.record, hls);
  const name = st.record.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60) || "highlights";
  if (how === "file" || how === "bycolor") downloadBlob(new Blob([md], { type: "text/markdown" }), `${name} - highlights.md`);
  else if (how === "csv") downloadBlob(new Blob([highlightsCsv(hls.map((x) => ({ ...x, book: st.record })))], { type: "text/csv;charset=utf-8" }), `${name} - highlights.csv`);
  else if (how === "html") downloadBlob(new Blob([highlightsHtml(st.record, hls)], { type: "text/html" }), `${name} - highlights.html`);
  else if (how === "copy") navigator.clipboard.writeText(md).then(() => toast("Copied as Markdown."));
  else if (how === "share") {
    const f = new File([md], `${name} - highlights.md`, { type: "text/markdown" });
    if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: st.record.title }).catch(() => {});
    else if (navigator.share) navigator.share({ title: st.record.title, text: md }).catch(() => {});
    else navigator.clipboard.writeText(md).then(() => toast("Copied as Markdown."));
  } else if (how === "messenger") sendToMessenger({ text: md.length > 3500 ? md.slice(0, 3500) + "\n…" : md });
}

/* ============================================================ settings */

function settingsPanel() {
  const st = S;
  const p = st.prefs;
  const seg = (key, opts) => h("div.seg", { role: "group" }, opts.map(([v, l]) => h("button" + (String(p[key]) === String(v) ? ".on" : ""), { type: "button", "aria-pressed": String(String(p[key]) === String(v)), onclick: () => { setReaderPref(key, v); if (key === "mode") setTimeout(() => S && renderChapter(S.ch, { at: S.curRange ? S.curRange[0] : 0 }), 30); settingsPanel(); } }, l)));
  const toggle = (key, label, hint) => {
    const i = h("input", { type: "checkbox", checked: !!p[key], onchange: () => setReaderPref(key, i.checked) });
    return h("label.row.tg", h("span.grow", label, hint ? h("span.small.muted.block", hint) : null), h("span.switch", i, h("i")));
  };
  const range = (key, min, max, step, label, fmtv) => {
    const out = h("span.small.muted", fmtv(p[key]));
    const r = h("input.range", { type: "range", min, max, step, value: String(p[key]), "aria-label": label, oninput: () => { rangeFill(r); out.textContent = fmtv(+r.value); }, onchange: () => setReaderPref(key, +r.value) });
    setTimeout(() => rangeFill(r));
    return h("label.field", h("span", label, " ", out), r);
  };
  const themeBtns = h("div.themes", THEMES.map(([v, l]) => h("button.th.th-" + v + (p.theme === v && !p.eink ? ".on" : ""), { type: "button", title: l, "aria-label": l + " theme", onclick: () => { setReaderPref("theme", v); if (S.prefs.eink) setReaderPref("eink", false); settingsPanel(); } }, h("span", "Aa"), h("small", l))));
  const sizeRow = h("div.row.size-row",
    h("button.btn.sm", { type: "button", "aria-label": "Smaller text", onclick: () => { ACTIONS.smaller(); settingsPanel(); } }, h("span.a-sm", "A")),
    h("span.grow.center-text", p.size + "%"),
    h("button.btn.sm", { type: "button", "aria-label": "Bigger text", onclick: () => { ACTIONS.bigger(); settingsPanel(); } }, h("span.a-lg", "A")));
  const fontSel = h("select.input", { "aria-label": "Font", onchange: async () => {
    if (fontSel.value === "+add") { const f = await importFonts(); if (f) setReaderPref("font", "custom:" + f); settingsPanel(); return; }
    setReaderPref("font", fontSel.value); settingsPanel();
  } },
    FONT_LABELS.map(([v, l]) => h("option", { value: v, selected: p.font === v }, l)),
    customFonts().map((f) => h("option", { value: "custom:" + f.family, selected: p.font === "custom:" + f.family }, f.name + " (yours)")),
    h("option", { value: "+add" }, "Add a font from this device…"));
  const presets = h("div.chips.wrap.presets", PRESETS.map(([l, v]) => h("button.chip", { type: "button", onclick: () => { for (const [k, x] of Object.entries(v)) setReaderPref(k, x); if (v.mode) setTimeout(() => S && renderChapter(S.ch, { at: S.curRange ? S.curRange[0] : 0 }), 30); settingsPanel(); toast("Layout: " + l); } }, l)));
  const own = !!bookPrefs(st.id);
  const ownToggle = h("label.row.tg.book-only" + (own ? ".on" : ""), h("span.grow", "Only for this book",
    h("span.small.muted.block", own ? "Font, size, spacing, theme and layout changes here apply to this book only." : "Keep this book's font, size, spacing and theme separate from your other books.")),
  h("span.switch", h("input", { type: "checkbox", checked: own, onchange: () => ACTIONS.bookPrefs() }), h("i")));
  // Your own tap zones: a 3x3 grid, each cell cycles Back -> Menu -> Forward.
  const TZ = { p: "Back", n: "Forward", m: "Menu" };
  const grid = /^[pnm]{9}$/.test(p.tapGrid || "") ? p.tapGrid : TAP_GRID_DEFAULT;
  const tapGrid = p.tapZones && p.tapLayout === "custom" ? h("div.field", h("span", "Tap a zone to change it"),
    h("div.tapgrid", { role: "group", "aria-label": "Your tap zones" }, [...grid].map((c, i) => h("button.tz.tz-" + c, { type: "button",
      "aria-label": `${["Top", "Middle", "Bottom"][Math.floor(i / 3)]} ${["left", "centre", "right"][i % 3]}: ${TZ[c]}. Change`,
      onclick: () => {
        const g = [...grid];
        g[i] = cycleTap(c);
        if (!g.includes("m")) { toast("Keep at least one zone for the menu."); g[i] = cycleTap(g[i]); }
        setReaderPref("tapGrid", g.join("")); settingsPanel();
      } }, TZ[c]))),
    h("p.small.muted", st.rtl ? "Your zones are used as set, also in right-to-left books." : "Swipes still turn pages both ways.")) : null;
  showPanel(h("div.stack.rd-settings",
    ownToggle,
    themeBtns,
    sizeRow,
    h("div.field", h("span", "Quick layouts"), presets),
    h("label.field", h("span", "Font"), fontSel),
    p.font && p.font.startsWith("custom:") ? h("button.btn.ghost.sm", { type: "button", onclick: async () => { if (await removeFont(p.font.slice(7))) { setReaderPref("font", "serif"); settingsPanel(); } } }, "Remove this font") : null,
    range("line", 1.2, 2.2, 0.05, "Line spacing", (v) => v.toFixed(2)),
    range("margin", 0, 5, 1, "Margins", (v) => ["None", "Narrow", "Small", "Medium", "Wide", "Widest"][v]),
    range("brightness", 0.3, 1, 0.05, "Brightness", (v) => Math.round(v * 100) + "%"),
    p.theme === "custom" ? h("div.row.wrap.custom-colors",
      h("label.field", h("span", "Page colour"), h("input.color-in", { type: "color", value: p.customBg || "#f6f1e7", onchange: (e) => setReaderPref("customBg", e.target.value) })),
      h("label.field", h("span", "Text colour"), h("input.color-in", { type: "color", value: p.customFg || "#2b2b2b", onchange: (e) => setReaderPref("customFg", e.target.value) }))) : null,
    h("div.field", h("span", "Night shift (warm light)"), seg("warm", [["off", "Off"], ["on", "On"], ["night", "At night"]])),
    p.warm && p.warm !== "off" ? range("warmLevel", 0.1, 0.7, 0.05, "Warmth", (v) => Math.round(v * 100) + "%") : null,
    p.warm === "night" ? h("div.row.wrap.warm-hours",
      h("label.field", h("span", "From"), h("select.input", { "aria-label": "Night shift starts", onchange: (e) => setReaderPref("warmFrom", +e.target.value) }, Array.from({ length: 24 }, (_, i) => h("option", { value: String(i), selected: i === (p.warmFrom ?? 21) }, hourLabel(i))))),
      h("label.field", h("span", "Until"), h("select.input", { "aria-label": "Night shift ends", onchange: (e) => setReaderPref("warmTo", +e.target.value) }, Array.from({ length: 24 }, (_, i) => h("option", { value: String(i), selected: i === (p.warmTo ?? 7) }, hourLabel(i)))))) : null,
    h("div.field", h("span", "Line length"), seg("width", [[0, "Auto"], [28, "Narrow"], [48, "Wide"], [80, "Full"]])),
    range("ls", 0, 0.2, 0.01, "Letter spacing", (v) => (v ? "+" + Math.round(v * 100) + "%" : "Normal")),
    range("ws", 0, 0.5, 0.02, "Word spacing", (v) => (v ? "+" + Math.round(v * 100) + "%" : "Normal")),
    h("div.field", h("span", "Layout"), seg("mode", [["paged", "Pages"], ["scroll", "Scroll"]])),
    p.mode === "paged" ? h("div.field", h("span", "Pages on screen"), seg("spread", [["auto", "Auto"], ["single", "One"], ["double", "Two"]])) : null,
    p.mode === "paged" ? h("div.field", h("span", "Page turn"), seg("anim", [["slide", "Slide"], ["flip", "Flip"], ["fade", "Fade"], ["none", "Instant"]])) : null,
    toggle("justify", "Justify text"),
    toggle("hyphens", "Hyphenation"),
    toggle("paraSpace", "Space between paragraphs", "Instead of indented first lines"),
    toggle("bold", "Bolder text"),
    toggle("bionic", "Bold word starts", "The first letters of each word in bold, to guide the eye"),
    toggle("ruler", "Reading ruler", "Dims everything except a few lines; follows the mouse or drag it"),
    p.ruler ? range("rulerLines", 1, 8, 1, "Ruler height", (v) => plural2(v, "line")) : null,
    toggle("footPop", "Footnotes in a pop-up", "Instead of jumping to the end of the chapter"),
    toggle("sidebar", "Notes sidebar", "Your highlights and notes for this chapter beside the text (wide screens)"),
    toggle("tapZones", "Tap to turn pages"),
    p.tapZones ? h("label.field", h("span", "Tap zones"), h("select.input", { "aria-label": "Tap zones", onchange: (e) => { setReaderPref("tapLayout", e.target.value); settingsPanel(); } }, TAP_LAYOUTS.map(([v, l]) => h("option", { value: v, selected: tapLayoutId(p.tapLayout) === v }, l)))) : null,
    tapGrid,
    toggle("oneHand", "One-handed: both sides go forward", "Swipe right to go back"),
    device.touch ? toggle("edgeBright", "Slide on the left edge for brightness", "Swipe up or down along the left edge of the page") : null,
    toggle("clock", "Clock & battery while reading", "In the status line at the bottom"),
    toggle("eink", "E-ink mode", "Pure black on white, no animations, full-page refresh"),
    p.eink ? h("div.field", h("span", "E-ink full refresh"), seg("einkRefresh", [[1, "Every page"], [6, "Every 6"], [12, "Every 12"], [0, "Never"]])) : null,
    toggle("awake", "Keep the screen on while reading"),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => { hidePanel(); ACTIONS.rsvp(); } }, "Speed reader (S)"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => { hidePanel(); ACTIONS.timer(); } }, "Reading timer")),
    h("details.css-box", h("summary.small", "Custom CSS (advanced)"),
      h("p.small.muted", "Applied to the book's text, e.g. ", h("code", "p { text-indent: 2em }"), ". Kept on this device."),
      h("textarea.input.css-ta", { rows: 4, spellcheck: "false", "aria-label": "Custom CSS", placeholder: "p { … }", onchange: (e) => setReaderPref("css", e.target.value.slice(0, 4000)) }, p.css || "")),
    h("button.btn.ghost.sm", { type: "button", onclick: () => { if (bookPrefs(st.id)) setBookPrefsOn(st.id, false); store.set("reader", {}); setReaderPref("theme", "auto"); settingsPanel(); } }, "Reset to defaults")));
}
const hourLabel = (i) => new Date(2000, 0, 1, i).toLocaleTimeString([], { hour: "numeric" });

/* ============================================================ read aloud */

function voices() { try { return speechSynthesis.getVoices() || []; } catch { return []; } }
// Round 7: a book can keep its own voice and speed ("ttsBook:<id>" = { voice, rate }).
function ttsCfg() { return ttsFor({ voice: store.get("ttsVoice", ""), rate: store.get("ttsRate", 1) }, S ? store.get("ttsBook:" + S.id, null) : null); }
function setTtsCfg(k, v) {
  const key = S ? "ttsBook:" + S.id : "";
  const own = key ? store.get(key, null) : null;
  if (own) store.set(key, { ...own, [k]: v });
  else store.set(k === "voice" ? "ttsVoice" : "ttsRate", v);
}
function pickVoice(lang) {
  const all = voices();
  const want = ttsCfg().voice;
  const l = (lang || "en").slice(0, 2).toLowerCase();
  return all.find((v) => v.voiceURI === want && v.lang.toLowerCase().startsWith(l)) || all.find((v) => v.voiceURI === want)
    || all.find((v) => v.lang.toLowerCase().startsWith(l) && v.localService && v.default) || all.find((v) => v.lang.toLowerCase().startsWith(l)) || all.find((v) => v.default) || all[0] || null;
}

function buildSentences() {
  const st = S;
  const { nodes, starts, root } = st.index;
  const out = [];
  if (!root) { st.tts.sentences = out; return; }
  const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(st.flow.lang || "en", { granularity: "sentence" }) : null;
  let block = null, bStart = 0, buf = "";
  const flush = () => {
    if (!buf.trim()) { buf = ""; return; }
    const parts = seg ? Array.from(seg.segment(buf), (s) => [s.index, s.segment]) : splitRegex(buf);
    for (const [i, s] of parts) {
      if (!s.trim()) continue;
      // Long sentences are split at commas/semicolons so speech engines don't cut out.
      if (s.length > 260) {
        let pos = 0;
        for (const piece of s.split(/(?<=[;:,—])\s+/)) { const k = s.indexOf(piece, pos); if (piece.trim()) out.push({ start: bStart + i + k + (piece.length - piece.trimStart().length), end: bStart + i + k + piece.length, text: piece.trim() }); pos = k + piece.length; }
      } else out.push({ start: bStart + i + (s.length - s.trimStart().length), end: bStart + i + s.length, text: s.trim() });
    }
    buf = "";
  };
  const skipNotes = st.prefs.ttsSkipNotes !== false;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const b = n.parentElement ? n.parentElement.closest(BLOCK) : null;
    if (b !== block) { flush(); block = b; bStart = starts[i]; }
    // Footnote markers, page numbers and footnote blocks are skipped (blanked so offsets still line up).
    const pe = n.parentElement;
    const skip = pe && (pe.closest(".pagenum, [epub\\:type~='pagebreak']") || (skipNotes && (pe.closest("a.noteref, [epub\\:type~='noteref'], [epub\\:type~='footnote'], [epub\\:type~='endnote'], [epub\\:type~='footnotes'], aside.footnotes, .footnote, .footnotes") || (pe.closest("sup") && pe.closest("a[data-href]")))));
    buf += skip ? " ".repeat(n.data.length) : (ORIG.get(n) ?? n.data);
  }
  flush();
  st.tts.sentences = out.filter((x) => /[\p{L}\p{N}]/u.test(x.text));
}
function splitRegex(t) {
  const out = [];
  const re = /[^.!?…]+[.!?…]+["”’)\]]*\s*|[^.!?…]+$/g;
  let m;
  while ((m = re.exec(t))) out.push([m.index, m[0]]);
  return out;
}

// Read-aloud runs on core/voice.js: natural on-device voices (Kokoro) with the system voices as the
// fallback, one Reader per read-aloud session, sentence by sentence. Clean mode (core/clean.js): the
// page shows masked words (f***) but the reader gets the original text and bleeps them.
const ttsVid = (v) => (!v ? "" : /^(kokoro|system|piper):/.test(v) ? v : "system:" + v);
async function ttsVoiceId() {
  const want = ttsVid(ttsCfg().voice);
  const id = await resolveVoice(want || undefined);
  if (want && id && id !== want && /^kokoro:/.test(want) && !(S && S.tts && S.tts.warned)) { toast("That natural voice isn't downloaded yet, so a device voice is reading. Tap Voice to download it."); S && S.tts && (S.tts.warned = true); }
  return id;
}
function startTTS(fromOff) {
  const st = S;
  AB.pause();
  stopAuto(st);
  st.tts = st.tts || { on: false, paused: false, idx: 0, sentences: [], rate: ttsCfg().rate, token: 0, sleepAt: 0, sleepChapter: false };
  st.tts.on = true; st.tts.paused = false;
  buildSentences();
  const from = fromOff != null ? fromOff : (st.curRange ? st.curRange[0] : visibleStart());
  st.tts.idx = Math.max(0, st.tts.sentences.findIndex((s) => s.end > from));
  st.ttsBtn.classList.add("on");
  st.root.classList.add("speaking");
  speak();
  ttsPanel();
}
function ttsReaderFor(st, t, voice) {
  if (t.reader) return t.reader;
  const r = createReader({ voice, speed: t.rate });
  t.reader = r;
  r.on("segment", (i) => {
    if (S !== st || t.reader !== r || !t.on) return;
    t.idx = i;
    const s = t.sentences[i];
    if (s) markSentence(s);
    if (t.sleepAt && Date.now() >= t.sleepAt) { stopTTS(st); toast("Sleep timer: read-aloud stopped."); return; }
    updateTtsPanel();
  });
  r.on("word", ({ segment, charIndex, length }) => {
    if (S !== st || t.reader !== r || !t.on || st.prefs.ttsWords === false || !hasHL()) return;
    const s = t.sentences[segment], sp = t.spoken && t.spoken[segment];
    if (!s || !sp) return;
    const src = sp.map(charIndex);
    const rest = s.text.slice(src);
    const len = length && !sp.changed ? length : (rest.match(/^[\p{L}\p{N}’'\-]+/u) || [""])[0].length || 1;
    const rg = rangeFor(s.start + src, s.start + src + len);
    if (rg) CSS.highlights.set("fb-word", new Highlight(rg));
  });
  r.on("state", (state) => {
    if (S !== st || t.reader !== r || !t.on) return;
    if (state === "ended") { if (!t.paused) { t.idx = t.sentences.length; speak(); } return; }
    // Lock-screen / headset buttons act on the reader directly: keep our flags in step.
    if (state === "paused" && !t.paused) { t.paused = true; updateTtsPanel(); }
    else if ((state === "playing" || state === "loading") && t.paused) { t.paused = false; updateTtsPanel(); }
    if ("mediaSession" in navigator && state === "playing") navigator.mediaSession.playbackState = "playing";
  });
  r.on("error", (e) => { if (S === st && t.reader === r && t.on) { toast("Read-aloud stopped: " + (e && e.message || "the voice failed") + "."); stopTTS(st); } });
  r.on("notice", (n) => toast(n.message, { ms: 7000 }));
  return r;
}
async function speak() {
  const st = S;
  const t = st && st.tts;
  if (!t || !t.on || t.paused) return;
  if (t.sleepAt && Date.now() >= t.sleepAt) { stopTTS(st); toast("Sleep timer: read-aloud stopped."); return; }
  const s = t.sentences[t.idx];
  if (!s) {
    if (t.sleepChapter) { stopTTS(st); toast("Sleep timer: end of chapter."); return; }
    if (st.ch < st.book.spine.length - 1) { renderChapter(st.ch + 1, { at: 0 }).then(() => { if (S === st && t.on) { buildSentences(); t.idx = 0; speak(); } }); }
    else { stopTTS(st); toast("End of book."); }
    return;
  }
  const token = ++t.token;
  const voice = await ttsVoiceId();
  if (token !== t.token || S !== st || !t.on || t.paused) return;
  if (!voice) { toast("No read-aloud voices are available on this device."); stopTTS(st); return; }
  const r = ttsReaderFor(st, t, voice);
  if (r.voice !== voice) r.setVoice(voice);
  r.setSpeed(t.rate);
  if (t.loaded !== t.sentences || r.state === "ended") {
    // Pronunciations are applied to what the voice gets; offsets map back for the word highlight.
    t.spoken = t.sentences.map((x) => pronounce(x.text));
    r.load(t.spoken.map((x) => x.text), { startAt: t.idx });
    t.loaded = t.sentences;
    r.play();
  } else if (r.state === "playing" || r.state === "loading") { if (r.index !== t.idx) r.seek(t.idx); }
  else { if (r.index !== t.idx) r.seek(t.idx); r.play(); }
  setupMediaSession();
  markSentence(s);
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  updateTtsPanel();
}
function markSentence(s) {
  const st = S;
  const r = rangeFor(s.start, s.end);
  if (!r) return;
  if (hasHL()) CSS.highlights.set("fb-tts", new Highlight(r));
  // Keep the sentence on screen.
  if (st.prefs.mode === "paged") {
    const [a, b] = st.curRange || pageRange();
    if (s.start >= b || s.start < a) { goToOffset(s.start); update(); }
  } else {
    const rc = r.getBoundingClientRect(), fr = st.flow.getBoundingClientRect();
    if (rc.bottom > fr.bottom - 30 || rc.top < fr.top) st.flow.scrollTop += rc.top - fr.top - fr.height / 3;
  }
}
function ttsToggle() {
  const st = S;
  const t = st.tts;
  if (!t || !t.on) return startTTS();
  t.paused = !t.paused;
  if (t.paused) { t.token++; if (t.reader) t.reader.pause(); if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused"; }
  else speak();
  updateTtsPanel();
}
function ttsSkip(d) {
  const t = S && S.tts;
  if (!t || !t.on) return;
  t.idx = clamp(t.idx + d, 0, Math.max(0, t.sentences.length - 1));
  t.paused = false;
  speak();
}
function stopTTS(st) {
  if (!st || !st.tts) return;
  st.tts.on = false; st.tts.token++;
  if (st.tts.reader) { try { st.tts.reader.destroy(); } catch {} st.tts.reader = null; st.tts.loaded = null; }
  if (hasHL()) { CSS.highlights.delete("fb-tts"); CSS.highlights.delete("fb-word"); }
  st.ttsBtn.classList.remove("on");
  st.root.classList.remove("speaking");
  if ("mediaSession" in navigator) { navigator.mediaSession.playbackState = "none"; try { navigator.mediaSession.metadata = null; } catch {} }
  updateTtsPanel();
}
function setupMediaSession() {
  const st = S, t = st && st.tts;
  if (!t || !t.reader) return;
  // Lock-screen / headset play, pause, previous and next sentence come from the Reader itself.
  t.reader.mediaSession({ title: st.record.title, artist: st.record.author || "FreeBooks", album: chapterTitle(st.ch), artwork: st.record.cover ? [{ src: st.record.cover, sizes: "300x450" }] : [{ src: "icon-512.png", sizes: "512x512", type: "image/png" }] });
}

let ttsPanelEls = null;
function ttsPanel() {
  const st = S;
  if (!st.tts) st.tts = { on: false, paused: false, idx: 0, sentences: [], rate: ttsCfg().rate, token: 0, sleepAt: 0, sleepChapter: false };
  const t = st.tts;
  const playBtn = h("button.icon-btn.fill.lg", { type: "button", onclick: ttsToggle, "aria-label": "Play or pause" });
  const vs = voices();
  const lang = (st.flow.lang || "en").slice(0, 2);
  const mine = vs.filter((v) => v.lang.toLowerCase().startsWith(lang));
  const others = vs.filter((v) => !v.lang.toLowerCase().startsWith(lang));
  const curId = ttsVid(ttsCfg().voice), natural = /^kokoro:/.test(curId) ? curId : "";
  const cur = natural ? null : pickVoice(st.flow.lang);
  const voiceSel = h("select.input", { "aria-label": "Voice", onchange: () => { setTtsCfg("voice", voiceSel.value); if (t.on && !t.paused) speak(); } },
    vs.length || natural ? [natural ? h("option", { value: natural, selected: true }, "Natural voice: " + natural.split(/[_:]/).pop().replace(/^./, (c) => c.toUpperCase())) : null, ...[...mine, ...others].map((v) => h("option", { value: v.voiceURI, selected: cur && v.voiceURI === cur.voiceURI }, `${v.name} (${v.lang})${v.localService ? "" : " · online"}`))] : h("option", { value: "" }, "Default voice"));
  const voiceBtn = h("button.btn.ghost.sm.tts-voice", { type: "button", onclick: async () => {
    const id = await openVoicePicker({ value: ttsVid(ttsCfg().voice) || undefined, title: "Read-aloud voice" });
    if (id) { setTtsCfg("voice", id); if (t.on) t.warned = false; ttsPanel(); if (t.on && !t.paused) speak(); }
  } }, "Voice");
  const rateOut = h("span.small.muted", t.rate.toFixed(2) + "×");
  const rate = h("input.range", { type: "range", min: "0.5", max: "2.5", step: "0.05", value: String(t.rate), "aria-label": "Speed",
    oninput: () => { rangeFill(rate); rateOut.textContent = (+rate.value).toFixed(2) + "×"; },
    onchange: () => { t.rate = +rate.value; setTtsCfg("rate", t.rate); if (t.on && !t.paused) speak(); } });
  setTimeout(() => rangeFill(rate));
  const sleepSel = h("select.input", { "aria-label": "Sleep timer", onchange: () => {
    const v = sleepSel.value;
    t.sleepChapter = v === "ch";
    t.sleepAt = /^\d+$/.test(v) ? Date.now() + +v * 60000 : 0;
    toast(v === "0" ? "Sleep timer off." : v === "ch" ? "Will stop at the end of this chapter." : `Will stop in ${v} minutes.`);
  } }, [["0", "Off"], ["5", "5 minutes"], ["10", "10 minutes"], ["15", "15 minutes"], ["30", "30 minutes"], ["45", "45 minutes"], ["60", "1 hour"], ["ch", "End of chapter"]].map(([v, l]) => h("option", { value: v, selected: (t.sleepChapter && v === "ch") || (!t.sleepChapter && !t.sleepAt && v === "0") }, l)));
  const now = h("p.small.tts-now", "");
  ttsPanelEls = { playBtn, now };
  showPanel(h("div.stack.rd-tts",
    h("h3", "Read aloud"),
    now,
    h("div.row.center.tts-ctrl", iconBtn("prev", "Previous sentence", () => ttsSkip(-1)), playBtn, iconBtn("next", "Next sentence", () => ttsSkip(1)), iconBtn("stop", "Stop", () => stopTTS(st))),
    h("label.field", h("span", "Voice"), voiceSel),
    h("div.row.wrap", voiceBtn, h("span.small.muted", "Natural voices read on this device; nothing is uploaded.")),
    h("label.field", h("span", "Speed ", rateOut), rate),
    h("label.row.tg", h("span.grow", "Only for this book", h("span.small.muted.block", "Keep this voice and speed for this book; others use your usual ones")),
      h("span.switch", h("input", { type: "checkbox", checked: ttsCfg().own, onchange: (e) => {
        const key = "ttsBook:" + st.id;
        if (e.target.checked) store.set(key, { voice: voiceSel.value || "", rate: t.rate });
        else { store.remove(key); t.rate = ttsCfg().rate; }
        toast(e.target.checked ? "This book keeps its own voice and speed." : "This book uses your usual voice and speed.");
        ttsPanel(); if (t.on && !t.paused) speak();
      } }), h("i"))),
    h("label.field", h("span", "Sleep timer"), sleepSel),
    h("div.row.wrap",
      h("button.btn.ghost.sm", { type: "button", onclick: () => pronDialog() }, "Pronunciations…"),
      h("button.btn.ghost.sm", { type: "button", onclick: () => ACTIONS.audiobook() }, "Human-read audiobook (LibriVox)"),
      studyMixLink(st.id, "btn ghost sm")),
    h("label.row.tg", h("span.grow", "Highlight each word", h("span.small.muted.block", "When the voice reports word positions")), h("span.switch", h("input", { type: "checkbox", checked: st.prefs.ttsWords !== false, onchange: (e) => setReaderPref("ttsWords", e.target.checked) }), h("i"))),
    h("label.row.tg", h("span.grow", "Skip footnote markers"), h("span.switch", h("input", { type: "checkbox", checked: st.prefs.ttsSkipNotes !== false, onchange: (e) => { setReaderPref("ttsSkipNotes", e.target.checked); if (st.tts && st.tts.on) { const cur = st.tts.sentences[st.tts.idx]; buildSentences(); if (cur) st.tts.idx = Math.max(0, st.tts.sentences.findIndex((x) => x.end > cur.start)); } } }), h("i"))),
    !vs.length ? h("p.small.muted", "No voices found yet. Your device's text-to-speech voices appear here once the browser loads them.") : null));
  if (!vs.length && "speechSynthesis" in window) speechSynthesis.addEventListener("voiceschanged", () => { if (S === st && !st.panel.hidden && st.panel.querySelector(".rd-tts")) ttsPanel(); }, { once: true });
  updateTtsPanel();
}
function updateTtsPanel() {
  if (!ttsPanelEls || !S || !S.tts) return;
  const t = S.tts;
  ttsPanelEls.playBtn.innerHTML = icon(t.on && !t.paused ? "pause" : "play");
  const s = t.sentences[t.idx];
  ttsPanelEls.now.textContent = t.on ? (t.paused ? "Paused" : "Reading") + (s ? `: "${cleanText(s.text).slice(0, 90)}${s.text.length > 90 ? "…" : ""}"` : "") + (t.sleepAt ? ` · stops in ${Math.max(1, Math.round((t.sleepAt - Date.now()) / 60000))} min` : t.sleepChapter ? " · stops at chapter end" : "") : "Starts from the top of this page.";
}

/* ========================================================= auto-scroll */

function toggleAuto() {
  const st = S;
  if (st.auto) { stopAuto(st); toast("Auto-scroll off."); return; }
  if (st.tts && st.tts.on) stopTTS(st);
  const speed = store.get("autoSpeed", 1);
  if (st.prefs.mode === "paged") {
    const perPage = () => ((st.words.get(st.ch) || 250) / st.pages / wpm()) * 60000 / speed;
    const loop = () => { st.auto = setTimeout(() => { if (S !== st || !st.auto) return; next(); loop(); }, clamp(perPage(), 3000, 180000)); };
    loop();
    toast(`Auto page turn on (about ${Math.round(clamp(perPage(), 3000, 180000) / 1000)} s a page, from your reading speed). Press A to stop.`);
  } else {
    let last = performance.now();
    const pxPerSec = () => (parseFloat(st.root.style.getPropertyValue("--rd-size")) || 18) * st.prefs.line * (wpm() / 60 / 10) * speed;
    let acc = 0;
    const step = (t) => {
      if (S !== st || !st.auto) return;
      acc += (pxPerSec() * (t - last)) / 1000; last = t;
      if (acc >= 1) { const n = Math.floor(acc); acc -= n; st.flow.scrollTop += n; }
      if (st.flow.scrollTop + st.flow.clientHeight >= st.flow.scrollHeight - 2) {
        if (st.ch < st.book.spine.length - 1) renderChapter(st.ch + 1, { at: 0 }); else { stopAuto(st); return; }
      }
      st.auto = requestAnimationFrame(step);
    };
    st.auto = requestAnimationFrame(step);
    toast("Auto-scroll on. Press A to stop, + / − in the menu to change speed.");
  }
  st.root.classList.add("auto");
  autoControls(true);
}
function stopAuto(st) {
  if (!st || !st.auto) return;
  clearTimeout(st.auto); cancelAnimationFrame(st.auto);
  st.auto = null;
  st.root.classList.remove("auto");
  autoControls(false);
}
function autoControls(on) {
  const st = S;
  if (!st) return;
  let bar = st.root.querySelector(".rd-autobar");
  if (!on) { bar && bar.remove(); return; }
  if (bar) return;
  const lbl = h("span.small", "");
  const setLbl = () => { lbl.textContent = "Speed " + Math.round(store.get("autoSpeed", 1) * 100) + "%"; };
  setLbl();
  bar = h("div.rd-autobar",
    iconBtn("remove", "Slower", () => { store.set("autoSpeed", clamp(store.get("autoSpeed", 1) - 0.1, 0.3, 3)); setLbl(); }), lbl,
    iconBtn("add", "Faster", () => { store.set("autoSpeed", clamp(store.get("autoSpeed", 1) + 0.1, 0.3, 3)); setLbl(); }),
    iconBtn("stop", "Stop", () => { stopAuto(st); }));
  st.root.append(bar);
}

/* ============================================================ footnotes */

function isNoteRef(a) {
  const type = a.getAttribute("epub:type") || a.getAttribute("role") || "";
  if (/noteref|doc-noteref/.test(type) || a.classList.contains("noteref")) return true;
  const t = a.textContent.trim();
  if (a.closest("sup") && t.length <= 6) return true;
  return /^[\[(]?(\d{1,3}|[*†‡§¶]|[a-z])[\])]?$/i.test(t) && /note|fn|foot/i.test(a.dataset.href + " " + a.className);
}

async function footnotePopup(a) {
  const st = S;
  const r = st.book.resolve(st.ch, a.dataset.href);
  if (!r || r.external) { followLink(a.dataset.href); return; }
  let el = null;
  try {
    const root = r.index === st.ch ? st.flow : await st.book.chapter(r.index);
    el = r.frag ? root.querySelector("#" + CSS.escape(ID_PREFIX + r.frag)) : null;
  } catch {}
  if (!el) { followLink(a.dataset.href); return; }
  // The anchor is often an empty <a id> or a back-link inside the note's paragraph.
  let box = el;
  if (!box.textContent.trim() || box.localName === "a" || box.localName === "span") box = el.closest("li, aside, dd, [epub\\:type~='footnote'], [epub\\:type~='endnote'], .footnote, .note, p, div") || el;
  const clone = box.cloneNode(true);
  clone.querySelectorAll("a").forEach((x) => { if (/^\s*(↩|\^|\[?\d+\]?|back)\s*$/i.test(x.textContent)) x.remove(); else x.replaceWith(...x.childNodes); });
  clone.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
  let text = clone.textContent.replace(/\s+/g, " ").trim();
  if (!text) { followLink(a.dataset.href); return; }
  if (text.length > 1600) { clone.textContent = text.slice(0, 1600) + "…"; }
  const v = await dialog({ title: "Note " + a.textContent.trim().replace(/[\[\]()]/g, ""), body: h("div.footnote-pop.ch-root", clone),
    actions: [{ label: "Go to note", value: "go" }, { label: "Close", primary: true }] });
  if (v === "go") followLink(a.dataset.href);
}

/* ============================================================ bold word starts */
// Bold the first part of each word (about 40%) to guide the eye. Text content
// is unchanged, so positions, highlights and search still line up.
function bionic(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (/\S/.test(n.data) && !n.parentElement.closest("pre, code, h1, h2, h3, h4, h5, h6, b.bio") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const list = [];
  while (tw.nextNode()) list.push(tw.currentNode);
  for (const n of list) {
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of n.data.matchAll(/[\p{L}\p{N}][\p{L}\p{N}’'\-]*/gu)) {
      const w = m[0];
      const k = w.length <= 3 ? 1 : Math.ceil(w.length * 0.4);
      if (m.index > last) frag.append(n.data.slice(last, m.index));
      const b = document.createElement("b"); b.className = "bio"; b.textContent = w.slice(0, k);
      frag.append(b, w.slice(k));
      last = m.index + w.length;
    }
    if (last < n.data.length) frag.append(n.data.slice(last));
    n.replaceWith(frag);
  }
}

/* ============================================================ ruler */
function buildRuler(st) {
  const ruler = h("div.rd-ruler", { "aria-hidden": "true" }, h("div.rr-top"), h("div.rr-band", h("span.rr-grip")), h("div.rr-bot"));
  st.stage.append(ruler);
  st.ruler = ruler;
  const band = ruler.querySelector(".rr-band");
  band.addEventListener("pointerdown", (e) => {
    e.preventDefault(); e.stopPropagation();
    st.rulerDrag = true; band.setPointerCapture(e.pointerId);
    const move = (ev) => { st.rulerY = ev.clientY - st.stage.getBoundingClientRect().top; placeRuler(); };
    const up = () => { st.rulerDrag = false; band.removeEventListener("pointermove", move); band.removeEventListener("pointerup", up); };
    band.addEventListener("pointermove", move); band.addEventListener("pointerup", up);
  });
  placeRuler();
}
function lineHeightPx() { const st = S; return (parseFloat(st.root.style.getPropertyValue("--rd-size")) || 18) * (st.prefs.line || 1.6); }
function placeRuler() {
  const st = S;
  if (!st || !st.ruler) return;
  const H = st.stage.clientHeight;
  const bandH = lineHeightPx() * clamp(st.prefs.rulerLines || 3, 1, 8);
  if (st.rulerY == null) st.rulerY = H * 0.35;
  const top = clamp(st.rulerY - bandH / 2, 0, Math.max(0, H - bandH));
  st.ruler.style.setProperty("--rr-top", top + "px");
  st.ruler.style.setProperty("--rr-h", bandH + "px");
}
function moveRuler(d) {
  const st = S;
  if (!st.prefs.ruler) { setReaderPref("ruler", true); return; }
  st.rulerY = (st.rulerY == null ? st.stage.clientHeight * 0.35 : st.rulerY) + d * lineHeightPx();
  if (st.rulerY > st.stage.clientHeight) { st.rulerY = lineHeightPx(); next(); }
  else if (st.rulerY < 0) { st.rulerY = st.stage.clientHeight - lineHeightPx(); prev(); }
  placeRuler();
}

/* ============================================================ notes sidebar */
function renderSidebar() {
  const st = S;
  if (!st) return;
  let side = st.root.querySelector(".rd-side");
  const on = !!st.prefs.sidebar;
  st.root.classList.toggle("side-open", on);
  if (!on) { if (side) side.remove(); return; }
  if (!side) { side = h("aside.rd-side", { "aria-label": "Notes for this chapter" }); st.root.append(side); }
  const hls = st.hl.filter((x) => x.ch === st.ch).sort((a, b) => a.start - b.start);
  const bms = st.bm.filter((x) => x.ch === st.ch).sort((a, b) => a.off - b.off);
  const items = [...hls.map((x) => ({ kind: "hl", at: x.start, x })), ...bms.map((x) => ({ kind: "bm", at: x.off, x }))].sort((a, b) => a.at - b.at);
  side.replaceChildren(
    h("div.rs-head", h("strong.grow.ellipsis", chapterTitle(st.ch)), iconBtn("close", "Hide sidebar", () => setReaderPref("sidebar", false))),
    h("button.btn.ghost.sm.block", { type: "button", onclick: async () => {
      const v = await noteDialog("", "");
      if (!v) return;
      const [a] = st.curRange || pageRange();
      const text = st.index.root ? st.index.root.textContent.slice(a, a + 120).replace(/\s+/g, " ").trim() : "";
      st.bm.push(await saveBookmark({ bookId: st.id, ch: st.ch, off: a, pct: bookFrac(), text, note: v, chTitle: chapterTitle(st.ch) }));
      update(); renderSidebar();
    } }, h("span", { html: icon("add"), style: "display:contents" }), "Note on this page"),
    items.length ? h("div.rs-list", items.map(({ kind, x }) => h("button.rs-item" + (kind === "hl" ? ".c-" + (x.color || "yellow") : ".bm"), { type: "button", onclick: () => kind === "hl" ? renderChapter(x.ch, { at: x.start, flash: [x.start, x.end] }) : renderChapter(x.ch, { at: x.off }) },
      kind === "hl" ? h("span.qt", x.text.length > 220 ? x.text.slice(0, 220) + "…" : x.text) : h("span.small.muted", h("span", { html: icon("bookmark"), style: "display:contents" }), " " + (x.text || "").slice(0, 80) + "…"),
      x.note ? h("span.nt", x.note) : null))) : h("p.small.muted", "No highlights or notes in this chapter yet. Select text to highlight it."));
}

/* ============================================================ side by side */
// A second book next to this one (e.g. the original and a translation),
// following along by chapter and position.
async function parallelBook() {
  const st = S;
  if (st.par) { closeParallel(); return; }
  const { allBooks } = await import("./store.js");
  const books = (await allBooks()).filter((b) => b.downloaded && b.id !== st.id && !/^(pdf|cbz)$/.test(b.format || ""));
  if (!books.length) { toast("Download a second book first (for example the same book in another language)."); return; }
  const words = st.record.title.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const score = (b) => (b.author && st.record.author && b.author.split(" ").pop() === st.record.author.split(" ").pop() ? 2 : 0) + words.filter((w) => b.title.toLowerCase().includes(w)).length;
  books.sort((a, b) => score(b) - score(a));
  let close;
  const pick = await new Promise((res) => {
    dialog({ title: "Read side by side with…", wide: true, body: h("div.stack",
      h("p.small.muted", "Pick a second book, such as the original-language edition or another translation. It follows along chapter by chapter."),
      h("div.list", books.slice(0, 40).map((b) => h("button.item", { type: "button", onclick: () => { close(); res(b); } }, h("span.meta", h("span.title", b.title), h("span.sub", [b.author, b.lang].filter(Boolean).join(" · ")))))),
      h("p.small.muted", "Tip: search for the title with a language filter to download a translation.")),
      actions: [{ label: "Cancel" }], onOpen: (_b, c) => { close = () => { c(); }; } }).then(() => res(null));
  });
  if (!pick || S !== st) return;
  try {
    const { openStored } = await import("./books.js");
    const { book, record } = await openStored(pick.id);
    const pane = h("div.rd-par", { lang: record.lang || book.meta.lang || "" },
      h("div.rp-head", h("strong.grow.ellipsis", record.title), iconBtn("close", "Close side-by-side", closeParallel)),
      h("div.rp-body"));
    st.par = { book, record, pane, ch: -1, weights: book.spine.map((x) => x.size) };
    st.root.append(pane);
    st.root.classList.add("par-open");
    setTimeout(() => { if (S === st) { const off = st.curRange ? st.curRange[0] : 0; layout(); goToOffset(off); syncParallel(true); } }, 60);
  } catch (e) { toast("Couldn't open that book: " + e.message); }
}
function closeParallel() {
  const st = S;
  if (!st || !st.par) return;
  st.par.pane.remove(); st.par.book.close(); st.par = null;
  st.root.classList.remove("par-open");
  setTimeout(() => { if (S === st) { const off = st.curRange ? st.curRange[0] : 0; layout(); goToOffset(off); } }, 60);
}
async function syncParallel(chapterChanged) {
  const st = S;
  if (!st || !st.par) return;
  const P2 = st.par, n1 = st.book.spine.length, n2 = P2.book.spine.length;
  // Same structure: same chapter number. Otherwise: same position in the book.
  let ch2;
  if (Math.abs(n1 - n2) <= 2) ch2 = clamp(st.ch - (n1 - n2 > 0 ? Math.min(n1 - n2, st.ch) : 0), 0, n2 - 1);
  else {
    const f = bookFrac(); let acc = 0; const tot = P2.weights.reduce((a, b) => a + b, 0) || 1;
    ch2 = P2.weights.findIndex((w) => (acc += w) / tot >= f); if (ch2 < 0) ch2 = n2 - 1;
  }
  const body = P2.pane.querySelector(".rp-body");
  if (ch2 !== P2.ch) {
    P2.ch = ch2;
    try { const root = await P2.book.chapter(ch2); if (S !== st || !st.par) return; body.replaceChildren(root); } catch { body.replaceChildren(h("p.muted", "Couldn't open this chapter.")); }
  }
  const max = body.scrollHeight - body.clientHeight;
  if (max > 0) body.scrollTop = chapterFrac() * max;
}

/* ============================================================ audiobook sync */
function spineTitles() { const st = S; return st.book.spine.map((_, i) => ({ title: chapterTitle(i) })); }
async function followAudio(a, force = false) {
  const st = S;
  if (!st || !a) return;
  const ab = await AB.loadAudiobook(a.abId).catch(() => null);
  if (!ab || S !== st) return;
  const ch = AB.chapterForTrack(ab.tracks, a.track, spineTitles());
  if (ch !== st.ch || force) renderChapter(ch, { at: 0, dir: ch > st.ch ? 1 : -1 });
}

/* ============================================================ pronunciation */
// Your own pronunciations for read-aloud ("Hermione" -> "her my oh nee").
// Returns the text to speak and a map from spoken positions back to the book's.
const prons = () => store.get("pron", []);
function pronounce(text) {
  const list = prons().filter((p) => p.from && p.to);
  if (!list.length) return { text, map: (i) => i, changed: false };
  const re = new RegExp(`\\b(${list.map((p) => p.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "giu");
  const segs = [];
  let out = "", last = 0, m;
  while ((m = re.exec(text))) {
    out += text.slice(last, m.index);
    const p = list.find((x) => x.from.toLowerCase() === m[0].toLowerCase());
    segs.push({ o: out.length, ol: p.to.length, s: m.index, sl: m[0].length });
    out += p.to;
    last = m.index + m[0].length;
  }
  out += text.slice(last);
  const map = (i) => {
    let shift = 0;
    for (const g of segs) {
      if (i < g.o) break;
      if (i < g.o + g.ol) return g.s;
      shift += g.sl - g.ol;
    }
    return clamp(i + shift, 0, text.length);
  };
  return { text: out, map, changed: segs.length > 0 };
}
function pronDialog() {
  const body = h("div.stack");
  const render = () => {
    const list = prons();
    const from = h("input.input", { placeholder: "Word in the book", "aria-label": "Word" });
    const to = h("input.input", { placeholder: "Say it like…", "aria-label": "Pronunciation" });
    body.replaceChildren(
      h("p.small.muted", "Teach read-aloud how to say names and words. Spell them the way they sound."),
      list.length ? h("div.list", list.map((p, i) => h("div.item", h("span.meta", h("span.title", p.from), h("span.sub", "→ " + p.to)),
        iconBtn("volume", "Try it", async () => { try { const id = await resolveVoice(ttsVid(ttsCfg().voice) || undefined); if (id) await previewVoice(id, p.to); } catch {} }),
        iconBtn("delete", "Remove", () => { store.set("pron", list.filter((_, j) => j !== i)); render(); })))) : null,
      h("form.row.wrap", { onsubmit: (e) => { e.preventDefault(); if (!from.value.trim() || !to.value.trim()) return; store.set("pron", [...list.filter((p) => p.from.toLowerCase() !== from.value.trim().toLowerCase()), { from: from.value.trim(), to: to.value.trim() }]); render(); } },
        h("div.grow", from), h("div.grow", to), h("button.btn.primary", { type: "submit" }, "Add")));
  };
  render();
  dialog({ title: "Pronunciations", body, actions: [{ label: "Done" }] });
}
const plural2 = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
