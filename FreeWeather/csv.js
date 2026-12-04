// CSV export of the forecast (hourly and daily), for spreadsheets. Pure
// functions (tested in tests/); the screen passes column definitions with the
// user's units and the place's local time.

// Text a spreadsheet would read as a formula (=, +, -, @, tab or CR first: a
// place named "=HYPERLINK(...)") gets a leading apostrophe so it stays text.
// Quotes alone don't stop a spreadsheet from running it.
export function cell(v) {
  if (v == null || (typeof v === "number" && !isFinite(v))) return "";
  let s = typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v);
  if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(header, rows) {
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
// cols: [{ h: "Temperature (°C)", get: (i) => value }]; n rows.
export function table(cols, n, from = 0) {
  const rows = [];
  for (let i = from; i < n; i++) rows.push(cols.map((c) => c.get(i)));
  return toCSV(cols.map((c) => c.h), rows);
}
// "2026-12-03 14:00" in the place's own time. `offset`: seconds from UTC, or a
// ts → offset function (DST-aware, from tz.js offsetFn).
export const localStamp = (t, offset, withTime = true) => new Date((t + (typeof offset === "function" ? offset(t) : offset || 0)) * 1000).toISOString().slice(0, withTime ? 16 : 10).replace("T", " ");
export const safeName = (s) => String(s || "forecast").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "forecast";
