// Pure helper for the note title (a one-line <input>): text with line breaks
// put into it (Shift+Enter, a multi-line paste, dictation or a drop) splits
// there, the first line stays in the title and the rest leads the body, the
// way a heading and its paragraph would. An <input> would otherwise silently
// drop the newlines and run every line together in the title.
//
// splitTitleInput(value, start, end, text, body)
//   value/start/end: the title and its selection; text: what's being inserted;
//   body: the note's current text.
//   -> null when `text` has no line break (insert it normally), else
//      { title, body, caret }  caret = where the cursor goes in the new body.
export function splitTitleInput(value, start, end, text, body = "") {
  const t = String(text ?? "").replace(/\r\n?/g, "\n");
  const nl = t.indexOf("\n");
  if (nl < 0) return null;
  value = String(value ?? ""); body = String(body ?? "");
  const s = Math.max(0, Math.min(start ?? value.length, value.length));
  const e = Math.max(s, Math.min(end ?? s, value.length));
  const title = (value.slice(0, s) + t.slice(0, nl)).replace(/\s+$/, "");
  // What follows the first line, plus whatever came after the selection in the title.
  const lead = t.slice(nl + 1) + value.slice(e);
  const caret = t.length - nl - 1;
  if (!lead) return { title, body, caret: 0 };
  return { title, body: body ? lead + "\n" + body : lead, caret };
}
