// Round 6: Markdown tables — find the table under the caret, parse it into a
// grid, write a grid back as a neatly padded table, and turn cells copied from
// a spreadsheet (tab-separated) into a table. Pure (tested in Node).
//
// table: { header: string[], align: ("" | "left" | "center" | "right")[], rows: string[][] }

const SEP = /^ *\|? *:?-+:? *(\| *:?-+:? *)*\|? *$/;
const isRow = (l) => /\|/.test(l || "");

// "| a | b \| c |" → ["a", "b | c"]
export function splitCells(line) {
  let s = String(line).trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "", code = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === "|") { cur += "|"; i++; continue; }
    if (c === "`") code = !code;
    if (c === "|" && !code) { cells.push(cur.trim()); cur = ""; continue; }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

export function parseTable(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim());
  if (lines.length < 2 || !SEP.test(lines[1]) || !lines[1].includes("-")) return null;
  const header = splitCells(lines[0]);
  const align = splitCells(lines[1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : /^:-+/.test(c) ? "left" : ""));
  const rows = lines.slice(2).map(splitCells);
  const width = Math.max(header.length, ...rows.map((r) => r.length));
  return normalize({ header, align, rows }, width);
}

// Every row as wide as the widest (missing cells are empty).
export function normalize(t, width = Math.max(t.header.length, ...t.rows.map((r) => r.length), 1)) {
  const fit = (r) => Array.from({ length: width }, (_, i) => String(r[i] ?? ""));
  return { header: fit(t.header), align: Array.from({ length: width }, (_, i) => t.align[i] || ""), rows: t.rows.map(fit) };
}

// Display width (wide East Asian characters and emoji count double).
const cw = (s) => { let n = 0; for (const ch of String(s)) n += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|[\u{1f300}-\u{1faff}]/u.test(ch) ? 2 : 1; return n; };
const esc = (c) => String(c ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();

export function formatTable(t) {
  t = normalize(t);
  const head = t.header.map(esc), rows = t.rows.map((r) => r.map(esc));
  const w = head.map((c, i) => Math.max(3, cw(c), ...rows.map((r) => cw(r[i]))));
  const padTo = (s, n, a) => {
    const gap = n - cw(s);
    if (a === "right") return " ".repeat(gap) + s;
    if (a === "center") { const l = Math.floor(gap / 2); return " ".repeat(l) + s + " ".repeat(gap - l); }
    return s + " ".repeat(gap);
  };
  const line = (cells) => "| " + cells.map((c, i) => padTo(c, w[i], t.align[i])).join(" | ") + " |";
  const sep = "| " + w.map((n, i) => {
    const a = t.align[i];
    return a === "center" ? ":" + "-".repeat(n - 2) + ":" : a === "right" ? "-".repeat(n - 1) + ":" : a === "left" ? ":" + "-".repeat(n - 1) : "-".repeat(n);
  }).join(" | ") + " |";
  return [line(head), sep, ...rows.map(line)].join("\n");
}

// The table around character offset `pos` → { start, end, table, row, col } or null.
// start/end are character offsets of the whole table block (end excludes the final newline).
// row: -1 = header, 0.. = body row; col: cell index under the caret.
export function findTableAt(text, pos) {
  const s = String(text || "");
  const lines = s.split("\n");
  let off = 0, at = -1;
  const starts = [];
  for (let i = 0; i < lines.length; i++) { starts.push(off); if (pos >= off && pos <= off + lines[i].length) at = i; off += lines[i].length + 1; }
  if (at < 0 || !isRow(lines[at])) return null;
  let a = at, b = at;
  while (a > 0 && isRow(lines[a - 1]) && lines[a - 1].trim()) a--;
  while (b < lines.length - 1 && isRow(lines[b + 1]) && lines[b + 1].trim()) b++;
  // the separator must be the second line of the block
  let first = -1;
  for (let i = a; i < b; i++) if (SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) { first = i; break; }
  if (first < 0 || first > at) return null;
  const table = parseTable(lines.slice(first, b + 1).join("\n"));
  if (!table) return null;
  const caretLine = at;
  const inLine = pos - starts[caretLine];
  const col = Math.max(0, (lines[caretLine].slice(0, inLine).replace(/\\\|/g, "").replace(/^\s*\|/, "").match(/\|/g) || []).length);
  const row = caretLine === first ? -1 : caretLine === first + 1 ? -1 : caretLine - first - 2;
  return { start: starts[first], end: starts[b] + lines[b].length, table, row, col: Math.min(col, table.header.length - 1) };
}

export function emptyTable(cols = 3, rows = 2) {
  return { header: Array.from({ length: cols }, (_, i) => "Column " + (i + 1)), align: Array(cols).fill(""), rows: Array.from({ length: rows }, () => Array(cols).fill("")) };
}

// Grid edits (return new tables).
export function insertRow(t, at = t.rows.length) { t = normalize(t); const rows = t.rows.slice(); rows.splice(at, 0, Array(t.header.length).fill("")); return { ...t, rows }; }
export function deleteRow(t, at) { t = normalize(t); return { ...t, rows: t.rows.filter((_, i) => i !== at) }; }
export function insertCol(t, at = t.header.length) {
  t = normalize(t);
  const ins = (arr, v) => { const x = arr.slice(); x.splice(at, 0, v); return x; };
  return { header: ins(t.header, "Column " + (t.header.length + 1)), align: ins(t.align, ""), rows: t.rows.map((r) => ins(r, "")) };
}
export function deleteCol(t, at) {
  t = normalize(t);
  if (t.header.length <= 1) return t;
  const del = (arr) => arr.filter((_, i) => i !== at);
  return { header: del(t.header), align: del(t.align), rows: t.rows.map(del) };
}
export function moveRow(t, from, to) { t = normalize(t); if (to < 0 || to >= t.rows.length) return t; const rows = t.rows.slice(); const [r] = rows.splice(from, 1); rows.splice(to, 0, r); return { ...t, rows }; }
export function moveCol(t, from, to) {
  t = normalize(t);
  if (to < 0 || to >= t.header.length) return t;
  const mv = (arr) => { const x = arr.slice(); const [v] = x.splice(from, 1); x.splice(to, 0, v); return x; };
  return { header: mv(t.header), align: mv(t.align), rows: t.rows.map(mv) };
}
// Sort body rows by a column (numbers numerically, otherwise by locale).
export function sortByCol(t, col, desc = false) {
  t = normalize(t);
  const num = (v) => { const x = String(v).replace(/[,\s]/g, "").replace(/^[$€£¥]/, ""); return x !== "" && !isNaN(+x) ? +x : null; };
  const rows = t.rows.slice().sort((a, b) => {
    const x = num(a[col]), y = num(b[col]);
    const r = x != null && y != null ? x - y : String(a[col]).localeCompare(String(b[col]), undefined, { numeric: true, sensitivity: "base" });
    return desc ? -r : r;
  });
  return { ...t, rows };
}

// Cells copied from a spreadsheet: tab-separated lines, 2+ columns, 2+ rows,
// the same number of columns on every line → a Markdown table (first line = header).
export function tsvToTable(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
  if (lines.length < 2 || !lines.every((l) => l.includes("\t"))) return null;
  const rows = lines.map((l) => l.split("\t").map((c) => c.trim().replace(/^"(.*)"$/s, "$1")));
  const n = rows[0].length;
  if (n < 2 || rows.some((r) => r.length !== n)) return null;
  // tab-indented text (code, outlines) is not a table: leading cells empty, or a header of one word
  if (rows.some((r) => r[0] === "") && rows.every((r) => r[0] === "" || r.slice(1).every((c) => c === ""))) return null;
  if (rows[0].filter(Boolean).length < 2) return null;
  return formatTable({ header: rows[0], align: Array(n).fill(""), rows: rows.slice(1) });
}
