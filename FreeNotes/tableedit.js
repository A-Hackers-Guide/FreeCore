// Round 6: a grid editor for Markdown tables. Opens on the table under the
// caret (or a new 3×2 table), edits cells in a spreadsheet-like grid — add,
// remove, move and sort rows and columns, set column alignment — and writes a
// neatly padded Markdown table back into the note.
import { h, dialog } from "../core/core.js";
import { ico } from "./ui.js";
import { normalize, formatTable, emptyTable, insertRow, deleteRow, insertCol, deleteCol, moveRow, moveCol, sortByCol } from "./tablecore.js";

const ALIGNS = ["", "left", "center", "right"];
const ALIGN_LABEL = { "": "Default", left: "Left", center: "Centre", right: "Right" };

// → Markdown text, or null when cancelled.
export async function tableEditor(table, { row = -1, col = 0, isNew = false } = {}) {
  let t = normalize(table || emptyTable());
  let cur = { r: row, c: col }; // r = -1: header row
  const grid = h("div.tbl-grid", { role: "grid", "aria-label": "Table cells" });
  const status = h("p.small.muted.tbl-status", { "aria-live": "polite" });
  const read = () => {
    // pull typed values back into t before any structural change
    grid.querySelectorAll("input[data-r]").forEach((inp) => {
      const r = +inp.dataset.r, c = +inp.dataset.c;
      if (r < 0) t.header[c] = inp.value; else if (t.rows[r]) t.rows[r][c] = inp.value;
    });
  };
  const draw = (focus = true) => {
    const cols = t.header.length;
    grid.style.setProperty("--cols", cols);
    const cell = (r, c, v) => h("input.input.tbl-cell", {
      value: v, dataset: { r, c }, "aria-label": (r < 0 ? "Header" : "Row " + (r + 1)) + ", column " + (c + 1),
      class: (r < 0 ? "head " : "") + (t.align[c] ? "al-" + t.align[c] : ""),
      onfocus: () => { cur = { r, c }; say(); },
      onkeydown: (e) => keys(e, r, c),
    });
    grid.replaceChildren(
      ...t.header.map((v, c) => cell(-1, c, v)),
      ...t.rows.flatMap((row, r) => row.map((v, c) => cell(r, c, v))));
    if (focus) focusCell(cur.r, cur.c);
    say();
  };
  const say = () => { status.textContent = `${t.rows.length} row${t.rows.length === 1 ? "" : "s"} × ${t.header.length} column${t.header.length === 1 ? "" : "s"} · ${cur.r < 0 ? "header" : "row " + (cur.r + 1)}, column ${cur.c + 1} (${ALIGN_LABEL[t.align[cur.c] || ""]})`; };
  const focusCell = (r, c) => {
    r = Math.max(-1, Math.min(r, t.rows.length - 1)); c = Math.max(0, Math.min(c, t.header.length - 1));
    cur = { r, c };
    const el = grid.querySelector(`input[data-r="${r}"][data-c="${c}"]`);
    if (el) { el.focus(); el.select?.(); }
  };
  const change = (fn) => { read(); t = fn(t); draw(); };
  // Enter: next row (adds one at the end) · Tab: next cell (browser default) · Alt+arrows: move
  const keys = (e, r, c) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (r === t.rows.length - 1) { change((x) => insertRow(x)); focusCell(r + 1, c); } else focusCell(r + 1, c);
    } else if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); focusCell(r - 1, c); }
    else if (e.altKey && e.key === "ArrowDown" && r >= 0) { e.preventDefault(); change((x) => moveRow(x, r, r + 1)); focusCell(Math.min(r + 1, t.rows.length - 1), c); }
    else if (e.altKey && e.key === "ArrowUp" && r >= 0) { e.preventDefault(); change((x) => moveRow(x, r, r - 1)); focusCell(Math.max(r - 1, 0), c); }
    else if (e.altKey && e.key === "ArrowRight") { e.preventDefault(); change((x) => moveCol(x, c, c + 1)); focusCell(r, Math.min(c + 1, t.header.length - 1)); }
    else if (e.altKey && e.key === "ArrowLeft") { e.preventDefault(); change((x) => moveCol(x, c, c - 1)); focusCell(r, Math.max(c - 1, 0)); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !e.altKey) { e.preventDefault(); focusCell(r + (e.key === "ArrowDown" ? 1 : -1), c); }
  };
  const tb = (icon, label, fn) => h("button.btn.ghost.sm", { type: "button", title: label, onclick: fn }, h("span", { html: ico(icon), style: "display:contents" }), label);
  const tools = h("div.row.wrap.tbl-tools",
    tb("add", "Row below", () => { const r = cur.r; change((x) => insertRow(x, r + 1)); focusCell(r + 1, cur.c); }),
    tb("add", "Column right", () => { const c = cur.c; change((x) => insertCol(x, c + 1)); focusCell(cur.r, c + 1); }),
    tb("delete", "Delete row", () => { if (cur.r < 0 || !t.rows.length) return; const r = cur.r; change((x) => deleteRow(x, r)); focusCell(Math.min(r, t.rows.length - 1), cur.c); }),
    tb("delete", "Delete column", () => { const c = cur.c; change((x) => deleteCol(x, c)); focusCell(cur.r, Math.min(c, t.header.length - 1)); }),
    tb("sort", "Align", () => { const c = cur.c; change((x) => { const a = x.align.slice(); a[c] = ALIGNS[(ALIGNS.indexOf(a[c] || "") + 1) % ALIGNS.length]; return { ...x, align: a }; }); }),
    tb("sort", "Sort A→Z", () => { const c = cur.c; change((x) => sortByCol(x, c)); }),
    tb("sort", "Sort Z→A", () => { const c = cur.c; change((x) => sortByCol(x, c, true)); }));
  const preview = h("pre.tbl-preview.small");
  const showPreview = () => { read(); preview.textContent = formatTable(t); };
  grid.addEventListener("input", () => requestAnimationFrame(showPreview));
  draw(false);
  showPreview();
  const v = await dialog({
    title: isNew ? "Insert table" : "Edit table", wide: true,
    body: h("div.stack.tbl-editor", tools, h("div.tbl-scroll", grid), status,
      h("details", h("summary.small.muted", "Markdown"), preview),
      h("p.small.muted", "Enter: next row (adds one at the end) · Tab: next cell · Alt+arrows: move a row or column.")),
    actions: [{ label: "Cancel", value: null }, { label: isNew ? "Insert" : "Save table", primary: true, value: () => { read(); return formatTable(t); } }],
    onOpen: () => setTimeout(() => focusCell(cur.r, cur.c), 50),
  });
  return v || null;
}
