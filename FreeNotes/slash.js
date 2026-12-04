// Notion-style "/" command menu for the Markdown editor. Type "/" at the start
// of a line (or after a space) and pick a block: headings, to-dos, tables,
// callouts, toggles, code, diagrams, maths, link cards, dates, images…
import { h } from "../core/core.js";
import { ico } from "./ui.js";
import { todayYmd, fmtDate, nowHHMM } from "./dates.js";

// Each item: [id, label, icon, keywords, snippet | (ctx) => snippet]. "‸" in a snippet marks the caret
// (a second "‸" selects the text between them).
const ITEMS = [
  ["h1", "Heading 1", "heading", "title big h1", "# ‸"],
  ["h2", "Heading 2", "heading", "subtitle h2", "## ‸"],
  ["h3", "Heading 3", "heading", "h3 small", "### ‸"],
  ["todo", "To-do list", "checkbox", "task check checkbox", "- [ ] ‸"],
  ["bullet", "Bulleted list", "bullets", "ul list", "- ‸"],
  ["number", "Numbered list", "numbers", "ol ordered list", "1. ‸"],
  ["table", "Table", "table", "grid columns rows", "| ‸Column‸ | Column |\n|---|---|\n|  |  |\n"],
  ["tablegrid", "Table (grid editor)", "table", "grid columns rows spreadsheet editor", (c) => c.run("table")],
  ["toc", "Table of contents", "outline", "toc contents headings index", "[TOC]\n‸"],
  ["footnote", "Footnote", "quote", "footnote reference citation note", "[^1]\n\n[^1]: ‸"],
  ["callout", "Callout", "info", "note tip warning admonition box", "> [!note] ‸Note‸\n> "],
  ["tip", "Tip callout", "info", "hint success", "> [!tip] ‸Tip‸\n> "],
  ["warning", "Warning callout", "warning", "caution danger alert", "> [!warning] ‸Careful‸\n> "],
  ["toggle", "Toggle (collapsible)", "chevron", "details collapse fold dropdown", "> [!toggle]- ‸Click to open‸\n> Hidden text"],
  ["quote", "Quote", "quote", "blockquote cite", "> ‸"],
  ["code", "Code block", "code", "snippet programming pre", "```‸js‸\n\n```"],
  ["divider", "Divider", "hr", "line separator rule hr", "---\n‸"],
  ["diagram", "Diagram (flowchart)", "graph", "mermaid flow chart graph boxes arrows", "```flow\ngraph TD\nA[‸Start‸] --> B{Choice}\nB -->|yes| C(Do it)\nB -->|no| D(Skip)\n```"],
  ["math", "Math formula", "code", "latex tex equation formula", "$$‸E = mc^2‸$$"],
  ["inlinemath", "Inline math", "code", "latex tex equation", "$‸x^2‸$"],
  ["card", "Link card (embed)", "link", "bookmark embed url web preview", "@[‸Title‸](https://)"],
  ["link", "Link to a note", "graph", "wiki backlink page", "[[‸"],
  ["blockref", "Block reference", "link", "embed transclude ref block", "((‸"],
  ["embed", "Embed a note", "note", "transclude include embed page section", "![[‸"],
  ["query", "Live list of notes (query)", "search", "dataview query search filter smart list", "```query\n‸tag:‸ sort:updated limit:10\n```"],
  ["tasks", "Live task list (query)", "checkbox", "dataview tasks todo query filter due", "```tasks\n‸due:week‸ sort:due\n```"],
  ["flashcard", "Flashcard (question :: answer)", "book", "anki card spaced repetition study quiz", "‸Question‸ :: Answer"],
  ["image", "Image", "image", "picture photo upload", (c) => c.run("image")],
  ["sketch", "Sketch", "brush", "draw drawing handwriting", (c) => c.run("sketch")],
  ["voice", "Voice memo", "mic", "audio record", (c) => c.run("voice")],
  ["dictate", "Dictate (speech to text)", "mic", "voice speech talk", (c) => c.run("dictate")],
  ["today", "Today's date", "calendar", "date now", () => fmtDate(todayYmd(), { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + "‸"],
  ["date", "Date (YYYY-MM-DD)", "calendar", "iso date", () => todayYmd() + "‸"],
  ["time", "Current time", "timer", "clock now", () => nowHHMM() + "‸"],
  ["tag", "Tag", "tag", "label hashtag", "#‸"],
  ["template", "Insert template", "template", "snippet boilerplate", (c) => c.run("template")],
];

// slashMenu(textarea, { run(action), insert(text) }) → the menu element (place it next to the textarea).
export function slashMenu(ta, { run, insert, caretY }) {
  const box = h("div.slash-menu", { role: "listbox", hidden: true, "aria-label": "Insert block" });
  let start = -1, sel = 0, items = [];
  const close = () => { box.hidden = true; start = -1; };
  const open = () => !box.hidden;
  const choose = (it) => {
    const pos = ta.selectionStart;
    ta.setSelectionRange(start, pos);
    close();
    const snip = it[4];
    if (typeof snip === "function") {
      const out = snip({ run: (a) => { insert(""); run(a); } });
      if (typeof out !== "string") return;
      place(out);
    } else place(snip);
  };
  const place = (snip) => {
    // a block snippet on a non-empty line goes on a new line
    const lineStart = ta.value.lastIndexOf("\n", ta.selectionStart - 1) + 1;
    const block = /^(#|- |1\. |\||>|```|---|\$\$|@\[)/.test(snip);
    const before = block && ta.value.slice(lineStart, ta.selectionStart).trim() ? "\n" : "";
    const parts = snip.split("‸");
    const text = parts.join("");
    const s = ta.selectionStart + before.length;
    insert(before + text);
    if (parts.length >= 2) {
      const a = s + parts[0].length;
      const b = parts.length >= 3 ? a + parts[1].length : a;
      ta.setSelectionRange(a, b);
    }
  };
  const score = (it, q) => {
    if (!q) return 1;
    const label = it[1].toLowerCase(), kw = it[3];
    if (it[0].startsWith(q) || label.startsWith(q)) return 3;
    if (label.includes(q)) return 2;
    if (kw.split(" ").some((k) => k.startsWith(q))) return 1;
    return 0;
  };
  const update = () => {
    const v = ta.value, pos = ta.selectionStart;
    if (ta.selectionEnd !== pos) return close();
    // find "/" token before the caret on this line
    const ls = v.lastIndexOf("\n", pos - 1) + 1;
    const seg = v.slice(ls, pos);
    const m = /(^|\s)\/([\p{L}\p{N}-]{0,20})$/u.exec(seg);
    const fences = (v.slice(0, ls).match(/^ {0,3}(```|~~~)/gm) || []).length;
    if (!m || fences % 2) return close(); // not inside a code block
    start = ls + m.index + m[1].length;
    const q = m[2].toLowerCase();
    items = ITEMS.map((it) => [it, score(it, q)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 12);
    if (!items.length) return close();
    sel = Math.min(sel, items.length - 1);
    box.replaceChildren(...items.map((it, i) => h("button", { type: "button", role: "option", "aria-selected": String(i === sel), class: i === sel ? "on" : "",
      onmousedown: (e) => { e.preventDefault(); choose(it); } }, h("span.slash-ic", { html: ico(it[2]) }), h("span", it[1]))));
    box.hidden = false;
    const y = caretY ? caretY() : 0;
    box.style.top = Math.min(ta.offsetTop + y + 28, ta.offsetTop + ta.offsetHeight + 4) + "px";
    box.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  };
  ta.addEventListener("input", (e) => { if (e.inputType === "insertText" && e.data === "/") sel = 0; update(); });
  ta.addEventListener("click", () => { if (open()) update(); });
  ta.addEventListener("blur", () => setTimeout(close, 150));
  ta.addEventListener("keydown", (e) => {
    if (!open() || e.isComposing || e.keyCode === 229) return; // IME candidate window owns the keys

    if (e.key === "ArrowDown") { e.preventDefault(); e.stopImmediatePropagation(); sel = (sel + 1) % items.length; update(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); e.stopImmediatePropagation(); sel = (sel - 1 + items.length) % items.length; update(); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); choose(items[sel]); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
  }, true);
  return box;
}
export const SLASH_ITEMS = ITEMS;
