// "Text from photo", the pure parts (no DOM, no storage, no imports): tidying what OCR returns, deciding whether
// a photo looks like a text document, what to send to FreeNotes, and which photos the library scan still has to read.
// Tests: FreePhotos/tests/ocrtext.test.mjs

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮﻿]/g;

/**
 * Tidies OCR text for reading and editing: unified newlines, no control characters, no trailing spaces,
 * words split by a line-end hyphen joined ("exam-\nple" -> "example", only before a lower-case letter),
 * isolated noise lines ("|", "~", "_ -") dropped, at most one blank line in a row.
 */
export function tidyOcr(text) {
  let s = String(text == null ? "" : text).replace(/\r\n?/g, "\n").replace(CONTROL, "").replace(/\t/g, " ");
  s = s.replace(/(\p{L}{2})-[ ]*\n[ ]*(\p{Ll})/gu, "$1$2");
  const lines = s.split("\n").map((l) => l.replace(/[ ]{2,}/g, " ").trimEnd());
  const keep = lines.filter((l) => l === "" || /[\p{L}\p{N}]/u.test(l) || l.trim().length > 3);
  return keep.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** { words, letters, chars }: "words" are runs of 3 or more letters (numbers and fragments don't count). */
export function textStats(text) {
  const s = String(text || "");
  const words = (s.match(/\p{L}{3,}/gu) || []).length;
  const letters = (s.match(/\p{L}/gu) || []).length;
  const chars = s.replace(/\s/g, "").length;
  return { words, letters, chars };
}

/** Does this OCR result look like a page of text (a document, receipt, letter, slide, sign with a paragraph)? conf is 0..100. */
export function looksLikeDocument({ text, conf } = {}) {
  const { words, letters, chars } = textStats(text);
  if (!chars) return false;
  const c = Number.isFinite(conf) ? conf : 0;
  if (letters / chars < 0.55) return false;
  return words >= 20 || (words >= 10 && c >= 60) || (words >= 6 && c >= 80);
}

const clip = (s, n) => { const a = Array.from(String(s || "")); return a.length > n ? a.slice(0, n - 1).join("").trimEnd() + "…" : a.join(""); };
/** Fields for core/intents.js routes.notesImport(): the text, titled and sourced with the photo's name and date. */
export function noteFields({ text, name, taken, locale } = {}) {
  const d = Number.isFinite(taken) ? new Date(taken) : null;
  const date = d ? d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" }) : "";
  return {
    kind: "text",
    title: clip("Text from photo" + (date ? ", " + date : ""), 120),
    text: String(text || "").trim(),
    source: clip(["Photo" + (name ? " " + name : ""), date].filter(Boolean).join(" · "), 200),
    from: "photos",
  };
}

/* ------------------------------------------------ the library "Documents" scan */

/** A signature for a photo: when it changes the cached result no longer applies. */
export const photoSig = (it) => [it && it.size || 0, it && it.w || 0, it && it.h || 0, it && it.taken || 0].join(":");

/** What the scan stores per photo (small: counts and a short preview, never the photo). */
export function scanRecord(it, result, now = Date.now()) {
  const text = tidyOcr(result && result.text);
  const { words } = textStats(text);
  const conf = Number.isFinite(result && result.conf) ? Math.round(result.conf) : 0;
  return { v: 1, sig: photoSig(it), at: now, words, conf, doc: looksLikeDocument({ text, conf }), preview: clip(text.replace(/\s+/g, " "), 160) };
}

/** Photos the scan still has to read: images that aren't hidden or trashed and have no up-to-date record. `cache` is { [id]: record }. */
export function scanTodo(items, cache) {
  const c = cache || {};
  return (items || []).filter((it) => it && it.kind === "image" && !it.enc && !it.hidden && !it.trashed && !(c[it.id] && c[it.id].v === 1 && c[it.id].sig === photoSig(it)));
}
/** Photos whose record says "document", newest first. */
export function scanDocs(items, cache) {
  const c = cache || {};
  return (items || []).filter((it) => it && !it.enc && !it.hidden && !it.trashed && c[it.id] && c[it.id].v === 1 && c[it.id].sig === photoSig(it) && c[it.id].doc)
    .sort((a, b) => (b.taken || 0) - (a.taken || 0));
}
