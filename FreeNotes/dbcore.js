// Databases (Notion-style collections): pure logic for property values,
// filters, sorts, grouping, totals and CSV. Rows are ordinary notes that carry
// `coll` (the database id) and `props` ({ propId: value }); the database itself
// is { id, name, props: [{ id, name, type, options }], views: [...] }.

export const PROP_TYPES = [
  ["text", "Text"], ["number", "Number"], ["select", "Select"], ["multi", "Multi-select"], ["date", "Date"], ["checkbox", "Checkbox"], ["url", "Link"],
];
export const VIEW_TYPES = [["table", "Table"], ["board", "Board"], ["calendar", "Calendar"], ["gallery", "Gallery"], ["list", "List"]];
export const OPS = {
  text: [["contains", "contains"], ["is", "is"], ["not", "is not"], ["empty", "is empty"], ["filled", "is not empty"]],
  url: [["contains", "contains"], ["empty", "is empty"], ["filled", "is not empty"]],
  number: [["eq", "="], ["ne", "≠"], ["gt", ">"], ["lt", "<"], ["ge", "≥"], ["le", "≤"], ["empty", "is empty"], ["filled", "is not empty"]],
  select: [["is", "is"], ["not", "is not"], ["empty", "is empty"], ["filled", "is not empty"]],
  multi: [["has", "has"], ["lacks", "doesn't have"], ["empty", "is empty"], ["filled", "is not empty"]],
  date: [["is", "is"], ["before", "is before"], ["after", "is after"], ["past", "is in the past"], ["next7", "is in the next 7 days"], ["empty", "is empty"], ["filled", "is not empty"]],
  checkbox: [["checked", "is checked"], ["unchecked", "is not checked"]],
};

// Turn any input into a stored value for that type.
export function coerce(v, type) {
  if (v == null) return type === "checkbox" ? false : type === "multi" ? [] : null;
  switch (type) {
    case "number": { if (v === "" ) return null; const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^\d.eE+-]/g, "")); return isFinite(n) ? n : null; }
    case "checkbox": return v === true || v === "true" || v === "1" || v === 1 || v === "yes" || v === "x";
    case "multi": return (Array.isArray(v) ? v : String(v).split(/\s*[,;]\s*/)).map((x) => String(x).trim()).filter(Boolean);
    case "date": { const s = String(v).trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null; }
    default: { const s = String(v); return s === "" ? null : s; }
  }
}
export const isEmpty = (v) => v == null || v === "" || (Array.isArray(v) && !v.length);
export function formatValue(v, type) {
  if (isEmpty(v)) return "";
  if (type === "checkbox") return v ? "✓" : "";
  if (type === "multi") return v.join(", ");
  if (type === "number") return Number(v).toLocaleString(undefined, { maximumFractionDigits: 6 });
  return String(v);
}

// Read a row's value: "title" is a virtual property (the note title).
export const valueOf = (row, prop, titleOf) => (prop === "title" || prop?.id === "title" ? titleOf(row) : (row.props || {})[typeof prop === "string" ? prop : prop.id]);

export function matchFilter(row, f, props, titleOf, today) {
  const prop = f.prop === "title" ? { id: "title", type: "text" } : props.find((p) => p.id === f.prop);
  if (!prop) return true;
  const v = valueOf(row, prop, titleOf);
  const fv = f.value;
  switch (f.op) {
    case "empty": return isEmpty(v);
    case "filled": return !isEmpty(v);
    case "contains": return String(v ?? "").toLowerCase().includes(String(fv ?? "").toLowerCase());
    case "is": return prop.type === "date" ? v === fv : String(v ?? "").toLowerCase() === String(fv ?? "").toLowerCase();
    case "not": return String(v ?? "").toLowerCase() !== String(fv ?? "").toLowerCase();
    case "has": return (v || []).includes(fv);
    case "lacks": return !(v || []).includes(fv);
    case "checked": return !!v;
    case "unchecked": return !v;
    case "eq": return v != null && v === Number(fv);
    case "ne": return v == null || v !== Number(fv);
    case "gt": return v != null && v > Number(fv);
    case "lt": return v != null && v < Number(fv);
    case "ge": return v != null && v >= Number(fv);
    case "le": return v != null && v <= Number(fv);
    case "before": return !!v && v < fv;
    case "after": return !!v && v > fv;
    case "past": return !!v && v < today;
    case "next7": { if (!v) return false; const d = (Date.parse(v) - Date.parse(today)) / 86400000; return d >= 0 && d <= 7; }
    default: return true;
  }
}
export function applyFilters(rows, filters, props, titleOf, today = new Date().toISOString().slice(0, 10)) {
  if (!filters || !filters.length) return rows.slice();
  return rows.filter((r) => filters.every((f) => matchFilter(r, f, props, titleOf, today)));
}
export function sortRows(rows, sorts, props, titleOf) {
  const list = (Array.isArray(sorts) ? sorts : sorts ? [sorts] : []).filter((s) => s && s.prop);
  if (!list.length) return rows.slice();
  return rows.slice().sort((a, b) => {
    for (const s of list) {
      const prop = s.prop === "title" ? { id: "title", type: "text" } : props.find((p) => p.id === s.prop);
      if (!prop) continue;
      const va = valueOf(a, prop, titleOf), vb = valueOf(b, prop, titleOf);
      const ea = isEmpty(va), eb = isEmpty(vb);
      if (ea || eb) { if (ea && eb) continue; return ea ? 1 : -1; } // empties last either way
      let c;
      if (prop.type === "number") c = va - vb;
      else if (prop.type === "checkbox") c = (va ? 1 : 0) - (vb ? 1 : 0);
      else if (prop.type === "select") { const o = prop.options || []; c = (o.indexOf(va) + 1 || 999) - (o.indexOf(vb) + 1 || 999) || String(va).localeCompare(String(vb)); }
      else c = String(Array.isArray(va) ? va.join(",") : va).localeCompare(String(Array.isArray(vb) ? vb.join(",") : vb), undefined, { numeric: true, sensitivity: "base" });
      if (c) return s.dir === "desc" ? -c : c;
    }
    return 0;
  });
}
// Board columns for a select / checkbox property: [{ key, label, rows }] incl. "No value".
export function groupRows(rows, prop) {
  if (!prop) return [{ key: "", label: "All", rows }];
  let keys;
  if (prop.type === "checkbox") keys = [true, false];
  else keys = [...(prop.options || [])];
  if (prop.type === "select" || prop.type === "multi") for (const r of rows) { const v = (r.props || {})[prop.id]; for (const x of [].concat(v ?? [])) if (x && !keys.includes(x)) keys.push(x); }
  const groups = keys.map((k) => ({ key: k, label: prop.type === "checkbox" ? (k ? "Checked" : "Not checked") : String(k), rows: [] }));
  const none = { key: null, label: "No " + prop.name.toLowerCase(), rows: [] };
  for (const r of rows) {
    const v = (r.props || {})[prop.id];
    if (prop.type === "checkbox") { groups[v ? 0 : 1].rows.push(r); continue; }
    const vals = [].concat(v ?? []).filter(Boolean);
    if (!vals.length) { none.rows.push(r); continue; }
    for (const x of vals) groups.find((g) => g.key === x).rows.push(r);
  }
  return prop.type === "checkbox" ? groups : [...groups, none];
}
// Footer total for a column.
export function aggregate(rows, prop, fn = "count") {
  const vals = rows.map((r) => (r.props || {})[prop.id]);
  const nums = vals.filter((v) => typeof v === "number");
  switch (fn) {
    case "sum": return nums.reduce((a, b) => a + b, 0);
    case "avg": return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    case "min": return nums.length ? Math.min(...nums) : null;
    case "max": return nums.length ? Math.max(...nums) : null;
    case "filled": return vals.filter((v) => !isEmpty(v) && v !== false).length;
    case "checked": return vals.filter((v) => v === true).length;
    default: return rows.length;
  }
}

/* -------------------------------------------------------------------- CSV */
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function toCSV(rows, props, titleOf) {
  const head = ["Name", ...props.map((p) => p.name)];
  const lines = [head.map(csvCell).join(",")];
  for (const r of rows) lines.push([titleOf(r), ...props.map((p) => formatValue((r.props || {})[p.id], p.type))].map(csvCell).join(","));
  return lines.join("\r\n");
}
export function parseCSV(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  const s = String(text || "").replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ""));
}
// Guess a property type from sample strings (for CSV import).
export function guessType(samples) {
  const s = samples.filter((x) => x !== "" && x != null);
  if (!s.length) return "text";
  if (s.every((x) => /^(true|false|yes|no|x|✓)$/i.test(x))) return "checkbox";
  // round 2: "[\d,]*\.?\d+" backtracked quadratically on a long run of digits
  // that didn't end in one (a 1 MB cell took minutes); now one pass.
  if (s.every((x) => x.length <= 64 && /^-?(?:[\d,]*\.\d+|[\d,]*\d)$/.test(x))) return "number";
  if (s.every((x) => /^\d{4}-\d{2}-\d{2}$/.test(x))) return "date";
  if (s.every((x) => /^https?:\/\//.test(x))) return "url";
  const uniq = new Set(s);
  if (s.length >= 4 && uniq.size <= Math.max(2, s.length / 3) && [...uniq].every((x) => x.length < 30)) return "select";
  return "text";
}
