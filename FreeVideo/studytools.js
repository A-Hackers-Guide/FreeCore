// Study tools built on the transcript (pure: no DOM, no storage; unit-tested in
// tests/studytools.test.mjs): transcript sentences with times, the timestamped
// summary, shadowing ("pause after each caption line"), loop-this-line, the
// plain-text note export for FreeNotes and the flashcard text.
import { splitIntoSegments } from "../core/voice-text.js";
import { pickRecap, paragraphStarts } from "../core/study.js";
import { hms, lineAt } from "./learn.js";

const flat = (s) => String(s || "").replace(/\s+/g, " ").trim();

// Caption lines [{ start, end, text }] -> sentences with the time each begins:
// [{ text, start }]. Captions break mid-sentence, so lines are joined first and
// split again; each sentence starts at the line holding its first character.
export function transcriptSentences(lines = []) {
  let joined = "";
  const offs = [];
  for (const l of lines) {
    const t = flat(l && l.text);
    if (!t) continue;
    offs.push({ at: joined.length, start: +l.start || 0 });
    joined += (joined ? " " : "") + t;
  }
  if (!joined) return [];
  const out = [];
  let from = 0, k = 0;
  for (const seg of splitIntoSegments(joined)) {
    const text = flat(seg);
    if (!text) continue;
    let at = joined.indexOf(text, from);
    if (at < 0) at = from;
    from = at + text.length;
    while (k + 1 < offs.length && offs[k + 1].at <= at) k++;
    out.push({ text, start: offs[k].start });
  }
  return out;
}

// The text handed to the flashcard generator: one paragraph per ~12 sentences.
export function transcriptText(lines = []) {
  const s = transcriptSentences(lines).map((x) => x.text);
  const paras = [];
  for (let i = 0; i < s.length; i += 12) paras.push(s.slice(i, i + 12).join(" "));
  return paras.join("\n\n");
}

// Key sentences (core/study.js pickRecap) as [{ start, text }] in video order.
// Captions with no punctuation have no sentences to pick: the list is empty.
export function transcriptSummary(lines = [], { max = 6, min = 3 } = {}) {
  const sents = transcriptSentences(lines);
  if (!sents.length) return [];
  // A paragraph start every ~8 sentences: the opening sentence of each stretch scores higher.
  const starts = sents.map((_, i) => i).filter((i) => i % 8 === 0);
  return pickRecap(sents.map((x) => x.text), { starts, max, min }).map((p) => ({ start: sents[p.index].start, text: p.text }));
}
export const summaryLine = (x) => `${hms(x.start)}  ${x.text}`;

/* ------------------------------------------------------- shadowing */

// Shadowing: playback stops at the end of each caption line so the learner can say it,
// then carries on after a pause as long as the line (plus a second), 1.5-8 s.
// st: { cur, done } (start with {}). t: media time minus the subtitle offset.
// -> { st, pause: seconds | null, seek? } where pause is set the moment a line has just finished
// (seek: the time to step back to when the tick landed after the line's end).
export const shadowWait = (line) => Math.max(1.5, Math.min(8, Math.round(((line.end - line.start) * 1 + 1) * 10) / 10));
export function shadowStep(lines = [], t = 0, st = {}) {
  const cur = lineAt(lines, t), prev = st.cur;
  let { done = -1 } = st;
  // Playback ticks ~4 times a second: when lines run back to back we can land inside the next line.
  // Stop anyway and step back to the end of the line that just finished.
  if (cur !== prev && prev >= 0 && cur > prev && done !== prev && t - lines[prev].end < 0.6) {
    return { st: { cur, done: prev }, pause: shadowWait(lines[prev]), seek: lines[prev].end };
  }
  if (cur !== prev) done = -1;
  if (cur < 0) return { st: { cur, done }, pause: null };
  const l = lines[cur];
  if (done !== cur && t >= l.end - 0.08 && t < l.end + 1.5) return { st: { cur, done: cur }, pause: shadowWait(l) };
  return { st: { cur, done }, pause: null };
}

// "Loop this line": A and B around the caption line playing at t (cue time).
export function lineLoop(lines = [], t = 0) {
  const i = lineAt(lines, t);
  if (i < 0) return null;
  const l = lines[i];
  return { a: Math.round(l.start * 100) / 100, b: Math.round(Math.max(l.end, l.start + 0.5) * 100) / 100 };
}

/* ----------------------------------------------------- notes export */

// Notes for FreeNotes: plain text, times written out ("03:12 text"), title and link on top.
// A note holds `max` characters; whole notes are kept until they would not fit.
// -> { title, text, count, total }
export function notesPlainText({ title = "Video", url = "", notes = [], max = 3900 } = {}) {
  const sorted = [...notes].sort((a, b) => a.t - b.t);
  const mm = (t) => { const s = Math.max(0, Math.floor(t || 0)); const h = Math.floor(s / 3600); return (h ? h + ":" + String(Math.floor((s % 3600) / 60)).padStart(2, "0") : String(Math.floor(s / 60)).padStart(2, "0")) + ":" + String(s % 60).padStart(2, "0"); };
  const head = [flat(title) || "Video", url ? "Link: " + url : "", "", "Notes:"].filter((x, i) => x || i === 2).join("\n");
  let text = head, count = 0;
  for (const n of sorted) {
    const line = `\n${mm(n.t)} ${String(n.text || "").trim().replace(/\r?\n/g, "\n    ")}`;
    if ((text + line).length > max) break;
    text += line; count++;
  }
  return { title: (flat(title) || "Video") + " — notes", text, count, total: sorted.length };
}
