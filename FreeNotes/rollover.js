// Round 6: daily note rollover. When today's journal entry is created, the
// unfinished "- [ ]" items of the latest earlier entry are carried into it
// (with their indented sub-items), so open to-dos don't get lost in old days.
// Pure (tested in Node).

const ITEM = /^(\s*)[-*+]\s+\[ \]\s+(\S.*)$/;
const ANY_ITEM = /^(\s*)[-*+]\s+\[[ xX]\]\s*/;

// Unfinished checklist items of a note body → array of Markdown blocks
// (first line "- [ ] text", children re-indented relative to it). Empty
// placeholders ("- [ ] ") and items inside code fences are skipped.
export function unfinishedItems(body) {
  const lines = String(body || "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^ {0,3}(```|~~~)/.test(l)) { fence = !fence; continue; }
    if (fence) continue;
    const m = ITEM.exec(l);
    if (!m) continue;
    const base = m[1].replace(/\t/g, "    ").length;
    const block = ["- [ ] " + m[2].trim()];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const c = lines[j];
      if (!c.trim()) break;
      const ind = (/^\s*/.exec(c)[0]).replace(/\t/g, "    ").length;
      if (ind <= base) break;
      block.push(" ".repeat(Math.max(0, ind - base)) + c.trim());
    }
    out.push(block.join("\n"));
    i = j - 1; // children belong to this block
  }
  return out;
}

const norm = (s) => String(s).replace(ANY_ITEM, "").trim().toLowerCase();

// Insert items into a (new) body: under a "to do / tasks / today / plan" heading
// when there is one, otherwise as a "Carried over" section at the top. Items
// already in the body (same text) are not added twice.
export function addCarried(body, items, { from = "", heading = "Carried over" } = {}) {
  body = String(body || "");
  const have = new Set(body.split("\n").filter((l) => ANY_ITEM.test(l)).map(norm));
  const fresh = items.filter((b) => !have.has(norm(b.split("\n")[0])));
  if (!fresh.length) return { body, added: 0 };
  const text = fresh.join("\n");
  const lines = body.split("\n");
  // the whole heading must name a task list ("## To do", "## Today's tasks", "### Priorities"),
  // so "## Today I'm grateful for" is not mistaken for one
  const hi = lines.findIndex((l) => /^ {0,3}#{1,6}\s+(?:my |open |today'?s? )?(to ?-?dos?|tasks?|plan(?: for today)?|priorities|action items|carried over)\s*:?\s*#*\s*$/i.test(l));
  if (hi >= 0) {
    // after the heading and any empty "- [ ] " placeholders right under it
    let at = hi + 1;
    while (at < lines.length && /^\s*[-*+]\s+\[ \]\s*$/.test(lines[at])) lines.splice(at, 1);
    lines.splice(at, 0, text);
    return { body: lines.join("\n"), added: fresh.length };
  }
  const head = `## ${heading}${from ? ` (from [[${from}]])` : ""}\n${text}\n`;
  return { body: head + (body ? "\n" + body : ""), added: fresh.length };
}

// The latest journal entry before day `d` (YYYY-MM-DD).
export function previousDaily(notes, d) {
  let best = null;
  for (const n of notes) if (n && n.daily && !n.trashed && n.daily < d && (!best || n.daily > best.daily)) best = n;
  return best;
}
