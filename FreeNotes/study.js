// FreeNotes study tools for the open note: Listen (read aloud with core/voice.js, the sentence being
// read is highlighted), flashcards from the note (preview, edit, remove, Anki CSV) and "Hide answers"
// (blurs `term :: definition` and `A:` answers in the reading view; tap to reveal).
// Everything runs on this device. The pure parts live in studycore.js (tests: tests/study.test.mjs).
import { h, toast, dialog, downloadBlob } from "../core/core.js";
import { prefs } from "./store.js";
import { ibtn, btn, plural } from "./ui.js";
import { speakableSegments, studyCards, toAnkiCsv, answerStart } from "./studycore.js";

const SPEEDS = [0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2];
let hintShown = false; // the "natural voices are optional" hint, once per visit

/* ------------------------------------------------------------ hide answers */
const BLOCKS = new Set(["UL", "OL", "DIV", "TABLE", "PRE", "BLOCKQUOTE", "P", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "HR", "DL", "DETAILS", "FIGURE", "SECTION"]);
const hideSpan = () => h("span.qz-hide", { tabindex: "0", role: "button", "aria-expanded": "false", title: "Hidden answer. Click to show or hide." });
const txt = (s) => document.createTextNode(s);

/** Blur the answer part of every `term :: definition` and `A:` line inside `root` (a rendered note). Returns how many were hidden. */
export function applyQuiz(root) {
  let count = 0;
  for (const el of root.querySelectorAll("p, li, td, dd")) {
    if (el.closest("pre, code, .qz-hide")) continue;
    const out = [];
    let span = null, lineStart = true, changed = false;
    const startHide = () => { if (!span) { span = hideSpan(); out.push(span); changed = true; count++; } };
    const brk = () => { span = null; lineStart = true; };
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3) {
        n.data.split("\n").forEach((part, i) => {
          if (i > 0) brk();
          if (!part) return;
          if (span) { span.append(txt(part)); return; }
          const at = answerStart(part, { partial: !lineStart });
          if (at < 0) { out.push(txt(part)); if (part.trim()) lineStart = false; return; }
          if (at > 0) out.push(txt(part.slice(0, at)));
          startHide();
          if (at < part.length) span.append(txt(part.slice(at)));
        });
      } else if (n.nodeType === 1) {
        if (n.tagName === "BR") { out.push(n); brk(); }
        else if (BLOCKS.has(n.tagName)) { out.push(n); brk(); }
        else { if (span) span.append(n); else out.push(n); lineStart = false; }
      } else out.push(n);
    }
    if (changed) el.replaceChildren(...out);
  }
  return count;
}
function wireQuiz(preview) {
  const toggle = (sp) => { sp.setAttribute("aria-expanded", String(sp.classList.toggle("shown"))); };
  preview.addEventListener("click", (e) => {
    const sp = e.target.closest && e.target.closest(".qz-hide");
    if (!sp || !preview.contains(sp)) return;
    e.preventDefault(); e.stopPropagation(); toggle(sp);
  }, true);
  preview.addEventListener("keydown", (e) => {
    const sp = e.target.classList && e.target.classList.contains("qz-hide") ? e.target : null;
    if (sp && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(sp); }
  });
}

/* ------------------------------------------------------------ highlight */
const alnum = (c) => /[\p{L}\p{N}]/u.test(c);
// The rendered text as letters and digits only, with where each one sits in the DOM, so a spoken
// sentence (markdown stripped) can be found again in the page whatever punctuation the renderer adds.
function indexDom(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && n.parentElement.closest("script, style, .remote-img-bar, .rimg-bar") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  let s = "";
  const at = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const d = n.data;
    for (let i = 0; i < d.length; i++) if (alnum(d[i])) { s += d[i].toLowerCase(); at.push([n, i]); }
  }
  return { s, at };
}
/** A Range in `root` for each segment (null when it can't be found there), found in reading order. */
export function rangesFor(root, segments) {
  const { s, at } = indexDom(root);
  let cursor = 0;
  return segments.map((seg) => {
    let key = "";
    for (const c of seg) if (alnum(c)) key += c.toLowerCase();
    if (!key) return null;
    const i = s.indexOf(key, cursor);
    if (i < 0) return null;
    cursor = i + key.length;
    const a = at[i], b = at[i + key.length - 1];
    const r = document.createRange();
    r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + 1);
    return r;
  });
}
const HL = "fn-listen";
const canHighlight = () => typeof CSS !== "undefined" && CSS.highlights && typeof Highlight !== "undefined";
function showHighlight(range, prev) {
  if (prev) prev.classList.remove("listen-now");
  if (!range) { clearHighlight(); return null; }
  let block = null;
  if (canHighlight()) CSS.highlights.set(HL, new Highlight(range));
  else { block = range.startContainer.parentElement && range.startContainer.parentElement.closest("p, li, h1, h2, h3, h4, h5, h6, td, blockquote"); if (block) block.classList.add("listen-now"); }
  const rect = range.getBoundingClientRect();
  if (rect && (rect.top < 70 || rect.bottom > innerHeight - 90)) {
    const el = range.startContainer.parentElement;
    const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }
  return block;
}
function clearHighlight() { try { canHighlight() && CSS.highlights.delete(HL); } catch {} }

/* ------------------------------------------------------------ flashcards */
const slugName = (s) => String(s || "note").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "note";
const TYPE_LABEL = { qa: "Q / A", term: "term :: definition", dash: "term - definition", def: "definition", num: "number", cloze: "fill in the blank" };

/** The "Flashcards from this note" dialog: preview, edit, remove, Anki CSV. */
export function cardsDialog(title, body) {
  const all = studyCards(body, { auto: true }).map((c, i) => ({ ...c, id: i }));
  let auto = true;
  const list = h("div.stack.sc-list");
  const count = h("p.small.muted.sc-count", { "aria-live": "polite" });
  const shown = () => all.filter((c) => c.explicit || auto);
  const autoBox = h("input", { type: "checkbox", checked: true, id: "sc-auto", onchange: () => { auto = autoBox.checked; draw(); } });
  const draw = () => {
    const cs = shown();
    const ex = cs.filter((c) => c.explicit).length;
    count.textContent = cs.length ? `${plural(cs.length, "card")}: ${ex} from your Q/A and :: lines, ${cs.length - ex} made from the text.` : "No cards yet.";
    list.replaceChildren(...cs.map((c, n) => h("div.sc-card", { dataset: { id: c.id } },
      h("div.row.small.muted", h("span.badge", TYPE_LABEL[c.type] || c.type), h("span.grow"),
        ibtn("close", `Remove card ${n + 1}`, () => { all.splice(all.indexOf(c), 1); draw(); const dels = list.querySelectorAll(".sc-del"); const d = dels[Math.min(n, dels.length - 1)]; if (d) d.focus(); else autoBox.focus(); }, "sc-del")),
      h("textarea.input.sc-front", { rows: "2", "aria-label": `Card ${n + 1} front`, value: c.front, oninput: (e) => { c.front = e.target.value; } }),
      h("textarea.input.sc-back", { rows: "2", "aria-label": `Card ${n + 1} back`, value: c.back, oninput: (e) => { c.back = e.target.value; } }),
      c.extra ? h("div.small.muted", "Context: " + c.extra) : null)));
    if (!cs.length) list.append(h("p.muted", "Write cards as “Q: question” then “A: answer”, “term :: definition”, or “- term - definition”, or switch on cards made from the text."));
  };
  draw();
  const csv = () => toAnkiCsv(shown());
  const body_ = h("div.stack.sc-dialog",
    h("label.row.small", autoBox, h("span", "Also make cards from the text (definitions, numbers, fill-in-the-blank)")),
    count, list,
    h("div.row.wrap",
      btn("download", "Download Anki CSV", () => {
        const cs = shown().filter((c) => String(c.front).trim() && String(c.back).trim());
        if (!cs.length) { toast("No cards to export."); return; }
        downloadBlob(new Blob([toAnkiCsv(cs)], { type: "text/csv;charset=utf-8" }), slugName(title) + "-flashcards.csv");
        toast(`Saved ${plural(cs.length, "card")}. In Anki: File, Import, choose the file (front, back).`);
      }, "primary"),
      btn("copy", "Copy as text", () => {
        const t = shown().map((c) => c.front.replace(/\s*\n\s*/g, " ") + " :: " + c.back.replace(/\s*\n\s*/g, " ")).join("\n");
        navigator.clipboard.writeText(t).then(() => toast("Copied. Paste into a note to keep them."), () => toast("Couldn't copy."));
      }, "ghost")),
    h("p.small.muted", "Lines written as “term :: definition” in a note also appear in FreeNotes' own Flashcards (spaced repetition). Nothing leaves this device."));
  body_.csv = csv;
  return dialog({ title: "Flashcards from this note", body: body_, wide: true, actions: [{ label: "Close", value: true, primary: true }] });
}

/* ------------------------------------------------------------ the bar */
/**
 * studyBar({ note, getBody, preview, getMode, setMode, rerender }) -> { el, afterRender, setMode, stop, destroy, listening }
 * getMode/setMode: the editor's view; rerender(): redraw the preview (after Hide answers changes).
 */
export function studyBar({ note, getBody, preview, getMode, setMode, rerender }) {
  let reader = null, status = "idle", ranges = [], segs = [], lastBlock = null, hideOn = false, seq = 0;
  wireQuiz(preview);

  const listenBtn = h("button.btn.sm.study-listen", { type: "button", onclick: () => toggleListen() });
  const stopBtn = ibtn("stop", "Stop reading", () => { const had = document.activeElement === stopBtn; stop(); if (had) listenBtn.focus(); }, "sm study-stop"); // it hides itself, so hand focus on
  const live = h("span.sr-only", { role: "status", "aria-live": "polite" }); // one short message per state change, never one per sentence
  const SAY = { playing: "Reading", paused: "Paused", idle: "Stopped reading" };
  let said = "idle";
  const voiceBtn = ibtn("volume", "Choose a reading voice", () => pickVoice(), "sm study-voice");
  const speedSel = h("select.input.sm.study-speed", { "aria-label": "Reading speed", onchange: () => { const v = +speedSel.value; prefs.set("listenSpeed", v); if (reader) reader.setSpeed(v); } },
    SPEEDS.map((v) => h("option", { value: String(v) }, v + "×")));
  const sp0 = +prefs.get("listenSpeed", 1);
  speedSel.value = String(SPEEDS.includes(sp0) ? sp0 : 1);
  const cardsBtn = h("button.btn.sm.study-cards", { type: "button", onclick: () => { stop(); cardsDialog(note.title || "note", getBody()); } }, "Flashcards");
  const hideBtn = h("button.btn.sm.study-hide", { type: "button", "aria-pressed": "false", title: "Blur the answers in term :: definition and A: lines; tap one to reveal it", onclick: () => {
    hideOn = !hideOn; syncHide(); if (getMode() === "edit") setMode("read"); else rerender();
  } }, "Hide answers");
  const el = h("div.study-bar.row.wrap", { role: "group", "aria-label": "Study tools" }, listenBtn, stopBtn, voiceBtn, speedSel, h("span.grow"), cardsBtn, hideBtn, live);

  const syncHide = () => { hideBtn.setAttribute("aria-pressed", String(hideOn)); hideBtn.classList.toggle("on", hideOn); hideBtn.title = hideOn ? "Answers are hidden. Press to show them again." : "Blur the answers in term :: definition and A: lines; tap one to reveal it"; }; // the label stays "Hide answers"; aria-pressed carries the state
  const paint = () => {

    listenBtn.textContent = status === "idle" ? "Listen" : status === "paused" ? "Resume" : status === "loading" ? "Loading…" : "Pause";
    listenBtn.classList.toggle("primary", status !== "idle");
    stopBtn.hidden = status === "idle";
    el.dataset.listen = status;
    if (status !== said && SAY[status]) { said = status; live.textContent = ""; setTimeout(() => { live.textContent = SAY[status]; }, 30); } else if (status === "loading") said = "loading";
  };
  paint(); syncHide();

  function highlight(i) { lastBlock = showHighlight(ranges[i] || null, lastBlock); }
  function relocate() { if (reader && segs.length) ranges = rangesFor(preview, segs); }

  async function toggleListen() {
    if (status === "playing" || status === "loading") { reader.pause(); status = "paused"; paint(); return; }
    if (status === "paused" && reader) { reader.play(); return; }
    await start();
  }
  async function pickVoiceId() {
    const { resolveVoice, voiceOptions } = await import("../core/voice.js");
    return resolveVoice(prefs.get("listenVoice", null) || voiceOptions().lastVoice || null);
  }
  async function start() {
    const mine = ++seq;
    // The page shows the sentence being read, so make sure the preview is on screen (outline mode saves first).
    const m = getMode();
    if (m === "edit") setMode("split"); else if (m === "outline") setMode("read");
    segs = speakableSegments(getBody());
    // A note written only as a title (quick capture) is still worth hearing.
    if (!segs.length && note.title) segs = speakableSegments(note.title);
    if (!segs.length) { toast("There is nothing to read yet."); return; }
    status = "loading"; paint();
    try {
      const v = await import("../core/voice.js");
      let voice = await pickVoiceId();
      // A page that just loaded may not know the system voices yet: ask once more.
      if (!voice) { await new Promise((r) => setTimeout(r, 700)); voice = await pickVoiceId(); }
      if (mine !== seq) return;
      if (!voice) { status = "idle"; paint(); toast("This device has no reading voices. Try Choose a voice.", { action: "Choose a voice", onAction: () => pickVoice() }); return; }
      // Never start the 92 MB natural-voice download behind the person's back: speak with the system voice and offer the picker.
      if (!/^kokoro:/.test(voice) && !hintShown) {
        hintShown = true;
        toast("Reading with this device's voice. Natural voices are an optional download.", { action: "Choose a voice", onAction: () => pickVoice(), ms: 7000 });
      }
      relocate0();
      reader = v.createReader({ voice, speed: +speedSel.value || 1 });
      const r = reader;
      r.on("segment", (i) => { if (r === reader) highlight(i); });
      r.on("state", (s) => {
        if (r !== reader) return;
        if (s === "playing") { status = "playing"; paint(); }
        else if (s === "loading" || s === "seeking") { if (status !== "paused") { status = "loading"; paint(); } }
        else if (s === "paused") { status = "paused"; paint(); }
        else if (s === "ended" || s === "idle") finish();
      });
      r.on("error", (e) => { if (r !== reader) return; toast("Couldn't read this note aloud: " + ((e && e.message) || e)); finish(); });
      r.load(segs);
      r.play();
    } catch (e) { status = "idle"; paint(); toast("Couldn't start reading: " + ((e && e.message) || e)); }
  }
  const relocate0 = () => { ranges = rangesFor(preview, segs); };
  function finish() {
    seq++;
    const r = reader; reader = null; status = "idle"; ranges = []; segs = [];
    if (r) { try { r.destroy(); } catch {} }
    if (lastBlock) lastBlock.classList.remove("listen-now"); lastBlock = null;
    clearHighlight(); paint();
  }
  function stop() { finish(); }
  async function pickVoice() {
    try {
      const { openVoicePicker } = await import("../core/voice.js");
      const cur = await pickVoiceId();
      const id = await openVoicePicker({ value: cur || undefined, title: "Reading voice" });
      if (!id) return;
      prefs.set("listenVoice", id);
      if (reader) reader.setVoice(id);
    } catch (e) { toast("Couldn't open the voice picker: " + ((e && e.message) || e)); }
  }

  return {
    el,
    listen: () => toggleListen(),
    cards: () => { stop(); return cardsDialog(note.title || "note", getBody()); },
    toggleHide: () => hideBtn.click(),
    get listening() { return status !== "idle"; },
    get hiding() { return hideOn; },
    /** After the preview was redrawn: apply Hide answers, and find the sentences again. */
    afterRender() { if (hideOn) applyQuiz(preview); relocate(); },
    setMode(m) { hideBtn.hidden = m === "edit" || m === "outline"; if (m === "edit" || m === "outline") finish(); },
    stop,
    destroy() { finish(); },
    _state: () => ({ status, voice: reader && reader.voice, segs: segs.length, ranges: ranges.filter(Boolean).length }),
  };
}
