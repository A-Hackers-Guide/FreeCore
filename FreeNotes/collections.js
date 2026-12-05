// Databases (Notion-style): a collection of notes with properties — select,
// multi-select, date, checkbox, number, text, link — shown as a table, board,
// calendar, gallery or list, each view with its own filters and sorts. Every
// row is a normal note (open it to write), so search, links, backups and sync
// all just work. Stored on this device only.
import { h, toast, dialog, confirmDialog, promptDialog, menu, uid, debounce, device, downloadBlob, pickFiles } from "../core/core.js";
import { state, prefs, on, saveMeta, newNote, saveNote, noteTitle, trashNote } from "./store.js";
import { stripMarkdown, previewText } from "./md.js";
import { IMPORT_MAX } from "./notesafe.js";
import { PROP_TYPES, VIEW_TYPES, OPS, coerce, formatValue, applyFilters, sortRows, groupRows, aggregate, toCSV, parseCSV, guessType, isEmpty } from "./dbcore.js";
import { todayYmd, addDays, addMonths, startOfMonth, startOfWeek, parseYmd, monthTitle, fmtDate } from "./dates.js";
import { ico, ibtn, btn, go, emptyState, plural, snippet } from "./ui.js";

const titleOf = (r) => noteTitle(r);
export const rowsOf = (db) => [...state.notes.values()].filter((n) => n.coll === db.id && !n.trashed);
const findDb = (id) => state.collections.find((c) => c.id === id);
async function saveDb(db) { db.updated = Date.now(); state.collections = state.collections.map((c) => (c.id === db.id ? db : c)); await saveMeta("collections"); }
const P = (name, type, options) => ({ id: uid().slice(-6), name, type, ...(options ? { options } : {}) });

const STARTERS = [
  { id: "blank", name: "Blank database", icon: "database", props: () => [P("Status", "select", ["Not started", "In progress", "Done"]), P("Date", "date"), P("Tags", "multi")] },
  { id: "projects", name: "Projects", icon: "board", props: () => [P("Status", "select", ["Planned", "Active", "Paused", "Done"]), P("Priority", "select", ["Low", "Medium", "High"]), P("Due", "date"), P("Progress", "number"), P("Done", "checkbox")] },
  { id: "reading", name: "Reading list", icon: "book", props: () => [P("Author", "text"), P("Status", "select", ["To read", "Reading", "Finished"]), P("Rating", "number"), P("Finished", "date"), P("Link", "url")] },
  { id: "contacts", name: "Contacts", icon: "person", props: () => [P("Email", "text"), P("Phone", "text"), P("Company", "text"), P("Birthday", "date"), P("Groups", "multi", ["Family", "Friends", "Work"])] },
  { id: "trips", name: "Trips & events", icon: "calendar", props: () => [P("Date", "date"), P("Type", "select", ["Trip", "Event", "Booking"]), P("Cost", "number"), P("Booked", "checkbox"), P("Link", "url")] },
];
function defaultViews(props) {
  const v = [{ id: uid().slice(-6), name: "Table", type: "table", filters: [], sorts: [] }];
  const sel = props.find((p) => p.type === "select");
  if (sel) v.push({ id: uid().slice(-6), name: "Board", type: "board", groupBy: sel.id, filters: [], sorts: [] });
  const date = props.find((p) => p.type === "date");
  if (date) v.push({ id: uid().slice(-6), name: "Calendar", type: "calendar", dateProp: date.id, filters: [], sorts: [] });
  v.push({ id: uid().slice(-6), name: "Gallery", type: "gallery", filters: [], sorts: [] });
  return v;
}
export async function createDatabase(starterId) {
  let st = STARTERS.find((s) => s.id === starterId);
  if (!st) {
    st = await dialog({ title: "New database", body: h("div.tpl-grid", STARTERS.map((s) => h("button.tpl", { type: "button", onclick: (e) => { e.currentTarget.closest(".dialog").__pick = s; e.currentTarget.closest(".dialog").querySelector(".btn.primary")?.click(); } },
      h("span.tpl-icon", { html: ico(s.icon) }), h("span", s.name)))), actions: [{ label: "Cancel", value: null }, { label: "Create", primary: true, value: () => document.querySelector(".dialog").__pick || STARTERS[0] }] });
    if (!st) return null;
  }
  const props = st.props();
  const db = { id: uid(), name: st.id === "blank" ? "Untitled database" : st.name, icon: st.icon, props, views: defaultViews(props), created: Date.now(), updated: Date.now() };
  state.collections = [...state.collections, db];
  await saveMeta("collections");
  go("#/db/" + db.id);
  return db;
}
export async function importCSVDatabase() {
  const [file] = await pickFiles({ accept: ".csv,text/csv" });
  if (!file) return;
  // round 2: size, row and column caps (a CSV is just text from anywhere)
  if (file.size > IMPORT_MAX.text) { toast(`That CSV file is too big (over ${Math.round(IMPORT_MAX.text / 1048576)} MB).`); return; }
  const all = parseCSV(await file.text());
  const rows = all.slice(0, IMPORT_MAX.csvRows + 1).map((r) => r.slice(0, IMPORT_MAX.csvCols));
  if (all.length > rows.length) toast(`Only the first ${IMPORT_MAX.csvRows.toLocaleString()} rows are imported.`);
  if (rows.length < 1) { toast("That CSV file is empty."); return; }
  const [head, ...data] = rows;
  const props = head.slice(1).map((name, i) => {
    const samples = data.map((r) => r[i + 1] ?? "");
    const type = guessType(samples);
    const p = P(name || "Column " + (i + 2), type);
    if (type === "select") p.options = [...new Set(samples.filter(Boolean))];
    return p;
  });
  const db = { id: uid(), name: file.name.replace(/\.csv$/i, ""), icon: "database", props, views: defaultViews(props), created: Date.now(), updated: Date.now() };
  state.collections = [...state.collections, db];
  await saveMeta("collections");
  for (const r of data) {
    const n = newNote({ title: r[0] || "", coll: db.id, props: Object.fromEntries(props.map((p, i) => [p.id, coerce(r[i + 1] ?? "", p.type)])), mark: null });
    await saveNote(n, { quiet: true });
  }
  (await import("./store.js")).emit("notes");
  toast(`Imported ${plural(data.length, "row")} into “${db.name}”.`);
  go("#/db/" + db.id);
}

/* ------------------------------------------------------------- list page */
export function databasesPage() {
  const list = state.collections;
  return h("div.page.db-list-page",
    h("div.page-head", h("h1", "Databases"), h("span.grow"), btn("upload", "Import CSV", importCSVDatabase, "ghost sm"), btn("add", "New database", () => createDatabase(), "primary sm")),
    h("p.small.muted", "Track anything — projects, books, contacts, trips — as rows with properties. Each row is a note you can open and write in. Everything stays on this device."),
    list.length ? h("div.db-cards", list.map((db) => {
      const n = rowsOf(db).length;
      return h("a.card.db-card", { href: "#/db/" + db.id }, h("span.db-ic", { html: ico(db.icon || "database") }), h("div", h("b", db.name), h("div.small.muted", `${plural(n, "row")} · ${db.props.length} properties`)));
    })) : h("div.stack",
      emptyState("database", "No databases yet", "Start from a template:"),
      h("div.tpl-grid", STARTERS.map((s) => h("button.tpl", { type: "button", onclick: () => createDatabase(s.id) }, h("span.tpl-icon", { html: ico(s.icon) }), h("span", s.name))))));
}

/* ------------------------------------------------------------- db page */
export function databasePage(params, query) {
  const db = findDb(params.id);
  if (!db) return h("div.page", emptyState("database", "Database not found", "It may have been deleted.", h("a.btn.primary", { href: "#/db" }, "All databases")));
  let view = db.views.find((v) => v.id === query.v) || db.views[0];
  let search = "";
  let month = query.m ? query.m + "-01" : startOfMonth(todayYmd());
  const page = h("div.page.db-page");
  const body = h("div.db-body");
  const bar = h("div.db-bar");
  const head = h("div.page-head.db-head");

  const setView = (v) => { view = v; history.replaceState(null, "", "#/db/" + db.id + "?v=" + v.id); draw(); };
  const drawHead = () => {
    const name = h("input.db-name", { value: db.name, "aria-label": "Database name", onchange: async (e) => { db.name = e.target.value.trim() || "Untitled database"; await saveDb(db); } });
    head.replaceChildren(h("span.db-ic", { html: ico(db.icon || "database") }), name, h("span.grow"),
      btn("add", "New", () => addRow({}), "primary sm"),
      ibtn("more", "Database options", (e) => menu(e, [
        { label: "Properties…", icon: "tune", onclick: () => propsDialog(db).then(draw) },
        { label: "Export CSV", icon: "download", onclick: () => downloadBlob(new Blob(["﻿" + toCSV(visibleRows(), db.props, titleOf)], { type: "text/csv;charset=utf-8" }), db.name.replace(/[\\/:*?"<>|]+/g, " ") + ".csv") },
        { label: "Add rows from CSV", icon: "upload", onclick: () => importRows(db) },
        "-",
        { label: "Delete database", icon: "delete", danger: true, onclick: async () => {
          const rows = rowsOf(db);
          if (!(await confirmDialog("Delete database?", `“${db.name}” and its ${plural(rows.length, "row")} move to the trash (rows can be restored for 30 days as notes).`, "Delete", true))) return;
          for (const r of rows) await trashNote(r);
          state.collections = state.collections.filter((c) => c.id !== db.id);
          await saveMeta("collections");
          go("#/db");
        } },
      ])));
  };
  const visibleRows = () => {
    let rows = rowsOf(db);
    if (search) { const q = search.toLowerCase(); rows = rows.filter((r) => (titleOf(r) + " " + Object.values(r.props || {}).flat().join(" ") + " " + stripMarkdown(r.body || "")).toLowerCase().includes(q)); }
    rows = applyFilters(rows, view.filters, db.props, titleOf, todayYmd());
    rows = view.sorts && view.sorts.length ? sortRows(rows, view.sorts, db.props, titleOf) : rows.sort((a, b) => (a.order ?? a.created) - (b.order ?? b.created));
    return rows;
  };
  async function addRow(props, open = false) {
    const fixed = {};
    // new rows match the view's "is"/"checked" filters so they don't vanish
    for (const f of view.filters || []) {
      const p = db.props.find((x) => x.id === f.prop);
      if (!p) continue;
      if (f.op === "is") fixed[p.id] = coerce(f.value, p.type);
      else if (f.op === "has") fixed[p.id] = [f.value];
      else if (f.op === "checked") fixed[p.id] = true;
    }
    const n = newNote({ title: "", coll: db.id, props: { ...fixed, ...props }, order: Date.now() });
    await saveNote(n);
    if (open || view.type === "gallery" || view.type === "list") go("#/note/" + n.id);
    else setTimeout(() => body.querySelector(`[data-cell="${n.id}:title"]`)?.focus(), 80);
    return n;
  }
  const setValue = async (row, prop, v) => {
    row.props = { ...(row.props || {}), [prop.id]: coerce(v, prop.type) };
    if ((prop.type === "select" || prop.type === "multi") && !isEmpty(row.props[prop.id])) {
      const add = [].concat(row.props[prop.id]).filter((x) => !(prop.options || []).includes(x));
      if (add.length) { prop.options = [...(prop.options || []), ...add]; await saveDb(db); }
    }
    await saveNote(row);
  };

  /* ---- toolbar: views, filters, sorts */
  const drawBar = () => {
    const tabs = h("div.seg.db-views", { role: "tablist" }, db.views.map((v) => h("button", { type: "button", role: "tab", "aria-selected": String(v === view), class: v === view ? "on" : "",
      onclick: () => setView(v), oncontextmenu: (e) => { e.preventDefault(); viewMenu(e, v); } }, h("span", { html: ico(VIEW_ICON[v.type] || "grid"), style: "display:contents" }), " " + v.name)),
      h("button", { type: "button", title: "Add a view", "aria-label": "Add a view", onclick: (e) => menu(e, VIEW_TYPES.map(([t, l]) => ({ label: l, icon: VIEW_ICON[t], onclick: async () => {
        const v = { id: uid().slice(-6), name: l, type: t, filters: [], sorts: [] };
        if (t === "board") v.groupBy = (db.props.find((p) => p.type === "select") || {}).id;
        if (t === "calendar") v.dateProp = (db.props.find((p) => p.type === "date") || {}).id;
        db.views = [...db.views, v]; await saveDb(db); setView(v);
      } }))) }, "+"));
    const filters = h("div.db-filters.row.wrap", (view.filters || []).map((f, i) => {
      const p = f.prop === "title" ? { id: "title", name: "Name", type: "text" } : db.props.find((x) => x.id === f.prop);
      if (!p) return null;
      const opLabel = ((OPS[p.type] || OPS.text).find((o) => o[0] === f.op) || ["", f.op])[1];
      const needsValue = !["empty", "filled", "checked", "unchecked", "past", "next7"].includes(f.op);
      return h("span.chip.on.db-filter", { title: "Click to change" }, h("button", { type: "button", onclick: () => filterDialog(i) }, `${p.name} ${opLabel}${needsValue ? " " + (f.value ?? "") : ""}`),
        h("button.chip-x", { type: "button", "aria-label": "Remove filter", onclick: async () => { view.filters.splice(i, 1); await saveDb(db); draw(); } }, "×"));
    }), h("button.chip", { type: "button", onclick: () => filterDialog(-1) }, "+ Filter"),
      h("button.chip", { type: "button", onclick: (e) => sortMenu(e) }, view.sorts && view.sorts.length ? "Sort: " + view.sorts.map((s) => (s.prop === "title" ? "Name" : (db.props.find((p) => p.id === s.prop) || {}).name) + (s.dir === "desc" ? " ↓" : " ↑")).join(", ") : "Sort"),
      view.type === "board" ? h("button.chip", { type: "button", onclick: (e) => menu(e, db.props.filter((p) => p.type === "select" || p.type === "checkbox" || p.type === "multi").map((p) => ({ label: (view.groupBy === p.id ? "✓ " : "   ") + "Group by " + p.name, onclick: async () => { view.groupBy = p.id; await saveDb(db); draw(); } }))) }, "Group: " + ((db.props.find((p) => p.id === view.groupBy) || {}).name || "none")) : null,
      view.type === "calendar" ? h("button.chip", { type: "button", onclick: (e) => menu(e, db.props.filter((p) => p.type === "date").map((p) => ({ label: (view.dateProp === p.id ? "✓ " : "   ") + p.name, onclick: async () => { view.dateProp = p.id; await saveDb(db); draw(); } }))) }, "Date: " + ((db.props.find((p) => p.id === view.dateProp) || {}).name || "none")) : null,
      h("span.grow"),
      h("input.input.db-search", { type: "search", placeholder: "Search rows", value: search, "aria-label": "Search rows", oninput: debounce((e) => { search = e.target.value; drawBody(); }, 120) }));
    bar.replaceChildren(tabs, filters);
  };
  const viewMenu = (e, v) => menu(e, [
    { label: "Rename view", icon: "edit", onclick: async () => { const n = ((await promptDialog("Rename view", { value: v.name })) || "").trim(); if (n) { v.name = n; await saveDb(db); draw(); } } },
    { label: "Duplicate view", icon: "copy", onclick: async () => { const c = { ...JSON.parse(JSON.stringify(v)), id: uid().slice(-6), name: v.name + " copy" }; db.views = [...db.views, c]; await saveDb(db); setView(c); } },
    db.views.length > 1 ? { label: "Delete view", icon: "delete", danger: true, onclick: async () => { db.views = db.views.filter((x) => x !== v); await saveDb(db); setView(db.views[0]); } } : null,
  ]);
  const sortMenu = (e) => menu(e, [
    ...[{ id: "title", name: "Name" }, ...db.props].flatMap((p) => [
      { label: `${p.name} ↑ (A→Z, 1→9)`, onclick: async () => { view.sorts = [{ prop: p.id, dir: "asc" }]; await saveDb(db); draw(); } },
      { label: `${p.name} ↓`, onclick: async () => { view.sorts = [{ prop: p.id, dir: "desc" }]; await saveDb(db); draw(); } },
    ]),
    "-", { label: "Manual order", onclick: async () => { view.sorts = []; await saveDb(db); draw(); } },
  ]);
  async function filterDialog(i, propId) {
    const cur = i >= 0 ? { ...view.filters[i] } : { prop: propId || db.props[0]?.id || "title", op: null, value: "" };
    const all = [{ id: "title", name: "Name", type: "text" }, ...db.props];
    const propSel = h("select.input", { "aria-label": "Property" }, all.map((p) => h("option", { value: p.id, selected: p.id === cur.prop }, p.name)));
    const opSel = h("select.input", { "aria-label": "Condition" });
    const valBox = h("div");
    let valEl;
    const sync = () => {
      const p = all.find((x) => x.id === propSel.value);
      const ops = OPS[p.type] || OPS.text;
      opSel.replaceChildren(...ops.map(([v, l]) => h("option", { value: v, selected: v === cur.op }, l)));
      const op = opSel.value;
      const needs = !["empty", "filled", "checked", "unchecked", "past", "next7"].includes(op);
      if (!needs) { valEl = null; valBox.replaceChildren(); return; }
      if (p.type === "select" || p.type === "multi") valEl = h("select.input", { "aria-label": "Value" }, (p.options || []).map((o) => h("option", { value: o, selected: o === cur.value }, o)));
      else if (p.type === "date") valEl = h("input.input", { type: "date", value: cur.value || todayYmd(), "aria-label": "Value" });
      else if (p.type === "number") valEl = h("input.input", { type: "number", value: cur.value ?? "", "aria-label": "Value" });
      else valEl = h("input.input", { value: cur.value ?? "", "aria-label": "Value" });
      valBox.replaceChildren(valEl);
    };
    propSel.onchange = () => { cur.op = null; cur.value = ""; sync(); };
    opSel.onchange = () => { cur.op = opSel.value; sync(); };
    sync();
    const v = await dialog({ title: i >= 0 ? "Edit filter" : "Add filter", body: h("div.stack", propSel, opSel, valBox), actions: [{ label: "Cancel", value: null }, { label: "Apply", primary: true, value: () => ({ prop: propSel.value, op: opSel.value, value: valEl ? valEl.value : null }) }] });
    if (!v) return;
    view.filters = view.filters || [];
    if (i >= 0) view.filters[i] = v; else view.filters.push(v);
    await saveDb(db);
    draw();
  }

  /* ---- cells */
  const cellEditor = (row, p) => {
    const key = row.id + ":" + p.id;
    const v = (row.props || {})[p.id];
    switch (p.type) {
      case "checkbox": return h("input.db-check", { type: "checkbox", checked: !!v, "aria-label": p.name, dataset: { cell: key }, onchange: (e) => setValue(row, p, e.target.checked) });
      case "select": {
        const s = h("select.db-cell.db-select", { "aria-label": p.name, dataset: { cell: key, v: v || "" }, onchange: async (e) => {
          if (e.target.value === "\u0000") { const o = ((await promptDialog("New option for " + p.name, { okLabel: "Add" })) || "").trim(); if (!o) { e.target.value = v || ""; return; } return setValue(row, p, o); }
          setValue(row, p, e.target.value);
        } }, h("option", { value: "" }, "—"), (p.options || []).map((o) => h("option", { value: o, selected: o === v }, o)), h("option", { value: "\u0000" }, "New option…"));
        s.style.setProperty("--opt", optColor(p, v));
        return s;
      }
      case "date": return h("input.db-cell", { type: "date", value: v || "", "aria-label": p.name, dataset: { cell: key }, onchange: (e) => setValue(row, p, e.target.value) });
      case "number": return h("input.db-cell.num", { type: "number", step: "any", value: v ?? "", "aria-label": p.name, dataset: { cell: key }, onchange: (e) => setValue(row, p, e.target.value) });
      case "multi": return h("input.db-cell", { value: (v || []).join(", "), placeholder: "a, b", "aria-label": p.name, dataset: { cell: key }, list: "dl-" + p.id, onchange: (e) => setValue(row, p, e.target.value) });
      case "url": return h("div.db-url", h("input.db-cell", { type: "url", value: v || "", "aria-label": p.name, dataset: { cell: key }, onchange: (e) => setValue(row, p, e.target.value) }),
        v && /^https?:/.test(v) ? h("a.db-open", { href: v, target: "_blank", rel: "noopener noreferrer", title: "Open link", html: ico("link") }) : null);
      default: return h("input.db-cell", { value: v ?? "", "aria-label": p.name, dataset: { cell: key }, onchange: (e) => setValue(row, p, e.target.value) });
    }
  };
  const nameCell = (row) => h("div.db-namecell",
    h("input.db-cell.db-title", { value: row.title || "", placeholder: "Untitled", "aria-label": "Name", dataset: { cell: row.id + ":title" },
      onchange: async (e) => { row.title = e.target.value; await saveNote(row); },
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } } }),
    h("a.db-open", { href: "#/note/" + row.id, title: "Open as a note", "aria-label": "Open " + (row.title || "row"), html: ico("note") }));
  const chips = (row, max = 4) => db.props.filter((p) => !isEmpty((row.props || {})[p.id]) && (row.props[p.id] !== false)).slice(0, max).map((p) =>
    h("span.db-chip", { style: { "--opt": optColor(p, row.props[p.id]) }, title: p.name }, p.type === "checkbox" ? "✓ " + p.name : p.type === "date" ? fmtDate(row.props[p.id]) : formatValue(row.props[p.id], p.type)));

  /* ---- views */
  const tableView = (rows) => {
    const th = (p) => h("th", { scope: "col" }, h("button.db-th", { type: "button", onclick: (e) => propMenu(e, p) }, h("span", { html: ico(TYPE_ICON[p.type] || "note"), style: "display:contents" }), " " + p.name));
    const sums = db.props.filter((p) => p.type === "number" || p.type === "checkbox");
    return h("div.db-table-wrap", h("table.db-table",
      h("thead", h("tr", h("th", { scope: "col" }, "Name"), db.props.map(th), h("th.db-addcol", h("button.db-th", { type: "button", title: "Add a property", "aria-label": "Add a property", onclick: () => addProp() }, "+")))),
      h("tbody", rows.map((r) => h("tr", { dataset: { id: r.id } }, h("td", nameCell(r)), db.props.map((p) => h("td", { class: "t-" + p.type }, cellEditor(r, p))), h("td")))),
      h("tfoot", h("tr", h("td.small.muted", plural(rows.length, "row")), db.props.map((p) => h("td.small.muted", sums.includes(p) ? (p.type === "number" ? "Σ " + formatValue(aggregate(rows, p, "sum"), "number") : aggregate(rows, p, "checked") + " ✓") : "")), h("td")))),
      db.props.filter((p) => p.type === "multi").map((p) => h("datalist", { id: "dl-" + p.id }, (p.options || []).map((o) => h("option", { value: o })))),
      h("button.btn.ghost.sm.db-newrow", { type: "button", onclick: () => addRow({}) }, h("span", { html: ico("add"), style: "display:contents" }), "New row"));
  };
  const boardView = (rows) => {
    const p = db.props.find((x) => x.id === view.groupBy);
    if (!p) return emptyState("board", "Pick a property to group by", "Boards group rows by a Select or Checkbox property.", btn("add", "Add a Status property", async () => { const np = P("Status", "select", ["To do", "Doing", "Done"]); db.props.push(np); view.groupBy = np.id; await saveDb(db); draw(); }, "primary"));
    const groups = groupRows(rows, p).filter((g) => g.key !== null || g.rows.length);
    return h("div.db-board", groups.map((g) => {
      const col = h("section.db-col", { dataset: { key: String(g.key) } },
        h("h2.group-title", h("span.db-chip", { style: { "--opt": optColor(p, g.key) } }, g.label), h("span.small.muted", " " + g.rows.length)),
        h("div.db-cards", g.rows.map((r) => {
          const c = h("article.db-card", { draggable: device.touch ? null : "true", tabindex: "0" },
            h("a.db-ctitle", { href: "#/note/" + r.id }, titleOf(r)), h("div.db-chips", chips(r).filter((x) => x.title !== p.name)),
            p.type === "select" ? h("select.db-cell.db-move", { "aria-label": "Move to", onchange: (e) => setValue(r, p, e.target.value) }, h("option", { value: "" }, "—"), (p.options || []).map((o) => h("option", { value: o, selected: o === (r.props || {})[p.id] }, o))) : null);
          c.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-fn-row", r.id); e.dataTransfer.effectAllowed = "move"; });
          return c;
        })),
        h("button.btn.ghost.sm", { type: "button", onclick: () => addRow({ [p.id]: g.key === null ? null : p.type === "multi" ? [g.key] : g.key }, true) }, "+ New"));
      col.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-fn-row")) { e.preventDefault(); col.classList.add("drop"); } });
      col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drop"); });
      col.addEventListener("drop", async (e) => {
        col.classList.remove("drop");
        const r = state.notes.get(e.dataTransfer.getData("text/x-fn-row"));
        if (!r) return;
        e.preventDefault();
        await setValue(r, p, g.key === null ? null : p.type === "multi" ? [g.key] : g.key);
      });
      return col;
    }));
  };
  const calendarView = (rows) => {
    const p = db.props.find((x) => x.id === view.dateProp);
    if (!p) return emptyState("calendar", "No date property", "Add a Date property to see rows on a calendar.", btn("add", "Add a Date property", async () => { const np = P("Date", "date"); db.props.push(np); view.dateProp = np.id; await saveDb(db); draw(); }, "primary"));
    const ws = prefs.get("weekStart", 1);
    const gs = startOfWeek(month, ws);
    const today = todayYmd();
    const byDay = new Map();
    for (const r of rows) { const d = (r.props || {})[p.id]; if (d) { if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); } }
    const noDate = rows.filter((r) => !(r.props || {})[p.id]);
    return h("div.db-cal",
      h("div.row", ibtn("chevron", "Previous month", () => { month = addMonths(month, -1); drawBody(); }, "flip"), h("h2.grow.center", monthTitle(month)), btn(null, "Today", () => { month = startOfMonth(today); drawBody(); }, "ghost sm"), ibtn("chevron", "Next month", () => { month = addMonths(month, 1); drawBody(); })),
      h("div.month.db-month", [...Array(7)].map((_, i) => h("div.dow", parseYmd(addDays(gs, i)).toLocaleDateString(undefined, { weekday: "short" }))),
        [...Array(42)].map((_, i) => {
          const d = addDays(gs, i);
          const cell = h("div.mday", { class: (d.slice(0, 7) !== month.slice(0, 7) ? "other " : "") + (d === today ? "today" : ""), dataset: { date: d } },
            h("button.mnum", { type: "button", title: "New row on " + fmtDate(d), onclick: () => addRow({ [p.id]: d }, true) }, String(parseYmd(d).getDate())),
            h("div.mitems", (byDay.get(d) || []).map((r) => {
              const a = h("a.chip-ev.allday", { href: "#/note/" + r.id, draggable: device.touch ? null : "true", style: { "--ec": "var(--accent)" } }, h("span.ellipsis", titleOf(r)));
              a.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/x-fn-row", r.id); });
              return a;
            })));
          cell.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("text/x-fn-row")) { e.preventDefault(); cell.classList.add("drop"); } });
          cell.addEventListener("dragleave", () => cell.classList.remove("drop"));
          cell.addEventListener("drop", async (e) => { cell.classList.remove("drop"); const r = state.notes.get(e.dataTransfer.getData("text/x-fn-row")); if (r) { e.preventDefault(); await setValue(r, p, d); } });
          return cell;
        })),
      noDate.length ? h("details.small", h("summary", `${plural(noDate.length, "row")} without a ${p.name.toLowerCase()}`), h("div.row.wrap", noDate.map((r) => h("a.chip", { href: "#/note/" + r.id }, titleOf(r))))) : null);
  };
  const galleryView = (rows) => h("div.db-gallery", rows.map((r) => h("a.card.db-gcard", { href: "#/note/" + r.id, dataset: { color: r.color || "" } },
    h("b.ellipsis", titleOf(r)), h("p.small.muted", r.locked ? "Locked" : snippet(previewText(r.body || ""), "", 140) || "Empty page"), h("div.db-chips", chips(r, 6)))),
    h("button.card.db-gcard.db-gnew", { type: "button", onclick: () => addRow({}, true) }, h("span", { html: ico("add"), style: "display:contents" }), "New"));
  const listView = (rows) => h("div.list.db-listview", rows.map((r) => h("a.item", { href: "#/note/" + r.id }, h("div.meta", h("div.title", titleOf(r)), h("div.db-chips", chips(r, 6))))),
    rows.length ? null : h("p.small.muted", "No rows."));

  /* ---- properties */
  async function addProp() {
    const name = h("input.input", { placeholder: "Property name", "aria-label": "Name" });
    const type = h("select.input", { "aria-label": "Type" }, PROP_TYPES.map(([v, l]) => h("option", { value: v }, l)));
    const v = await dialog({ title: "Add property", body: h("div.stack", name, type), actions: [{ label: "Cancel", value: null }, { label: "Add", primary: true, value: () => ({ name: name.value.trim(), type: type.value }) }] });
    if (!v || !v.name) return;
    db.props = [...db.props, P(v.name, v.type, v.type === "select" || v.type === "multi" ? [] : undefined)];
    await saveDb(db);
    draw();
  }
  function propMenu(e, p) {
    menu(e, [
      { label: "Sort ascending", onclick: async () => { view.sorts = [{ prop: p.id, dir: "asc" }]; await saveDb(db); draw(); } },
      { label: "Sort descending", onclick: async () => { view.sorts = [{ prop: p.id, dir: "desc" }]; await saveDb(db); draw(); } },
      { label: "Filter by " + p.name, icon: "search", onclick: () => filterDialog(-1, p.id) },
      "-",
      { label: "Edit property…", icon: "edit", onclick: () => propsDialog(db, p).then(draw) },
      { label: "Delete property", icon: "delete", danger: true, onclick: async () => {
        if (!(await confirmDialog(`Delete “${p.name}”?`, "Its values are removed from every row.", "Delete", true))) return;
        db.props = db.props.filter((x) => x !== p);
        for (const r of rowsOf(db)) if (r.props && p.id in r.props) { delete r.props[p.id]; await saveNote(r, { touch: false, quiet: true }); }
        for (const v of db.views) { v.filters = (v.filters || []).filter((f) => f.prop !== p.id); v.sorts = (v.sorts || []).filter((s) => s.prop !== p.id); }
        await saveDb(db);
        draw();
      } },
    ]);
  }

  const drawBody = () => {
    const focus = document.activeElement?.dataset?.cell;
    const rows = visibleRows();
    const total = rowsOf(db).length;
    let content;
    if (!total && view.type !== "calendar") content = emptyState(db.icon || "database", "No rows yet", "Add your first row — each one is a note you can open and write in.", btn("add", "New row", () => addRow({}), "primary"));
    else if (view.type === "board") content = boardView(rows);
    else if (view.type === "calendar") content = calendarView(rows);
    else if (view.type === "gallery") content = galleryView(rows);
    else if (view.type === "list") content = listView(rows);
    else content = tableView(rows);
    body.replaceChildren(content, total && rows.length < total ? h("p.small.muted", `${rows.length} of ${total} rows shown (filters/search).`) : null);
    if (focus) body.querySelector(`[data-cell="${focus}"]`)?.focus();
  };
  const draw = () => { if (!page.isConnected && body.firstChild) return off(); drawHead(); drawBar(); drawBody(); };
  // Don't redraw while typing in a cell; redraw when it loses focus.
  const soon = debounce(() => { const a = document.activeElement; if (a && body.contains(a) && a.matches("input:not([type=checkbox]), textarea")) { a.addEventListener("blur", () => setTimeout(soon, 0), { once: true }); return; } draw(); }, 80);
  const offs = [on("notes", soon), on("meta:collections", soon)];
  const off = () => offs.forEach((f) => f());
  page.append(head, bar, body);
  draw();
  return page;
}
const VIEW_ICON = { table: "table", board: "board", calendar: "calendar", gallery: "grid", list: "agenda" };
const TYPE_ICON = { text: "note", number: "stats", select: "chevron", multi: "tag", date: "calendar", checkbox: "checkbox", url: "link" };
const OPT_COLORS = ["#e5484d", "#f76b15", "#e0a800", "#30a46c", "#12a594", "#3e63dd", "#8e4ec6", "#d6409f", "#a07553", "#8b8d98"];
function optColor(p, v) {
  if (v == null || v === "" || p.type !== "select" && p.type !== "multi") return "var(--muted)";
  const i = (p.options || []).indexOf(Array.isArray(v) ? v[0] : v);
  return OPT_COLORS[(i < 0 ? 9 : i) % OPT_COLORS.length];
}

async function propsDialog(db, only) {
  const list = only ? [only] : db.props;
  const box = h("div.stack.props-edit");
  const draw = () => box.replaceChildren(...list.map((p) => h("div.card.prop-row",
    h("div.row.wrap", h("input.input.grow", { value: p.name, "aria-label": "Property name", oninput: (e) => { p.name = e.target.value; } }),
      h("select.input", { "aria-label": "Type", onchange: (e) => { p.type = e.target.value; if ((p.type === "select" || p.type === "multi") && !p.options) p.options = []; draw(); } }, PROP_TYPES.map(([v, l]) => h("option", { value: v, selected: v === p.type }, l)))),
    p.type === "select" || p.type === "multi" ? h("label.field", h("span.small", "Options (one per line, in order)"), h("textarea.input", { rows: 3, oninput: (e) => { p.options = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean); } }, (p.options || []).join("\n"))) : null)),
    only ? null : h("button.btn.ghost.sm", { type: "button", onclick: () => { db.props.push(P("New property", "text")); draw(); } }, "+ Add property"));
  draw();
  const ok = await dialog({ title: only ? "Edit property" : "Properties", body: box, wide: true, actions: [{ label: "Done", value: true, primary: true }] });
  // re-coerce row values for type changes
  for (const r of rowsOf(db)) {
    let ch = false;
    for (const p of db.props) if (r.props && p.id in r.props) { const v = coerce(Array.isArray(r.props[p.id]) ? r.props[p.id].join(", ") : r.props[p.id], p.type); if (JSON.stringify(v) !== JSON.stringify(r.props[p.id])) { r.props[p.id] = v; ch = true; } }
    if (ch) await saveNote(r, { touch: false, quiet: true });
  }
  await saveDb(db);
}
async function importRows(db) {
  const [file] = await pickFiles({ accept: ".csv,text/csv" });
  if (!file) return;
  const [head, ...data] = parseCSV(await file.text());
  if (!head) return;
  const map = head.map((name, i) => (i === 0 ? "title" : (db.props.find((p) => p.name.toLowerCase() === String(name).trim().toLowerCase()) || {}).id));
  for (const r of data) {
    const props = {};
    map.forEach((pid, i) => { if (pid && pid !== "title") { const p = db.props.find((x) => x.id === pid); props[pid] = coerce(r[i] ?? "", p.type); } });
    await saveNote(newNote({ title: r[0] || "", coll: db.id, props }), { quiet: true });
  }
  (await import("./store.js")).emit("notes");
  toast(`Added ${plural(data.length, "row")}. Columns matched by name: ${map.filter(Boolean).length - 1} of ${head.length - 1}.`);
}

/* ------------------------------------------------ properties on the note */
// Shown at the top of a note that is a database row.
export function rowPropsPanel(note) {
  const db = findDb(note.coll);
  if (!db) return null;
  const box = h("div.row-props");
  const set = async (p, v) => { note.props = { ...(note.props || {}), [p.id]: coerce(v, p.type) }; await saveNote(note, { touch: false }); };
  box.append(h("a.small.row-db", { href: "#/db/" + db.id }, h("span", { html: ico(db.icon || "database"), style: "display:contents" }), " " + db.name),
    h("div.rp-grid", db.props.map((p) => {
      const v = (note.props || {})[p.id];
      let el;
      if (p.type === "checkbox") el = h("input", { type: "checkbox", checked: !!v, onchange: (e) => set(p, e.target.checked) });
      else if (p.type === "select") el = h("select.input", { onchange: (e) => set(p, e.target.value) }, h("option", { value: "" }, "—"), (p.options || []).map((o) => h("option", { value: o, selected: o === v }, o)));
      else if (p.type === "date") el = h("input.input", { type: "date", value: v || "", onchange: (e) => set(p, e.target.value) });
      else if (p.type === "number") el = h("input.input", { type: "number", step: "any", value: v ?? "", onchange: (e) => set(p, e.target.value) });
      else if (p.type === "multi") el = h("input.input", { value: (v || []).join(", "), placeholder: (p.options || []).join(", "), onchange: (e) => set(p, e.target.value) });
      else el = h("input.input", { value: v ?? "", type: p.type === "url" ? "url" : "text", onchange: (e) => set(p, e.target.value) });
      el.setAttribute("aria-label", p.name);
      return h("label.rp-row", h("span.small.muted", p.name), el);
    })));
  return box;
}
