// Culling and EXIF search maths (pure, no DOM): colour labels, rating / flag /
// label filters, structured search tokens ("iso:100-800 f<2.8 lens:50mm
// label:red rating>=3 from:2024-05-01 to:2024-05-31 camera:fuji keyword:beach"),
// compare-grid layouts and "next photo to cull" logic.

export const LABELS = [
  { id: "red", name: "Red", color: "#e5484d", key: "6" },
  { id: "yellow", name: "Yellow", color: "#e8c22d", key: "7" },
  { id: "green", name: "Green", color: "#3fae4f", key: "8" },
  { id: "blue", name: "Blue", color: "#3a6ff0", key: "9" },
  { id: "purple", name: "Purple", color: "#8b5cf6", key: "" },
];
export const LABEL_IDS = new Set(LABELS.map((l) => l.id));
export const normLabel = (v) => (LABEL_IDS.has(v) ? v : null);
export const labelColor = (id) => (LABELS.find((l) => l.id === id) || {}).color || "";
// Pressing the current label again clears it (Lightroom behaviour).
export const nextLabel = (cur, pressed) => (normLabel(pressed) === (cur || null) ? null : normLabel(pressed));

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const toNum = (s) => { const v = parseFloat(String(s).replace(",", ".")); return Number.isFinite(v) ? v : null; };

// "100-800", ">=3", "<2.8", "50", "1/250" → { min, max } (inclusive), null if unreadable.
export function parseRange(op, value) {
  const v = String(value || "").trim();
  if (!v) return null;
  const m = /^(\d+(?:[.,]\d+)?)\s*(?:-|\.\.|to)\s*(\d+(?:[.,]\d+)?)$/.exec(v);
  if (m) { const a = toNum(m[1]), b = toNum(m[2]); return { min: Math.min(a, b), max: Math.max(a, b) }; }
  const frac = /^1\/(\d+(?:\.\d+)?)$/.exec(v);
  const n = frac ? 1 / toNum(frac[1]) : toNum(v);
  if (n == null) return null;
  const eps = 1e-9;
  switch (op) {
    case ">": return { min: n + eps, max: Infinity };
    case ">=": return { min: n, max: Infinity };
    case "<": return { min: -Infinity, max: n - eps };
    case "<=": return { min: -Infinity, max: n };
    default: return { min: n, max: n };
  }
}
const inRange = (v, r) => v != null && Number.isFinite(+v) && +v >= r.min - 1e-6 && +v <= r.max + 1e-6;

// Day bounds (local time) for "2024", "2024-05" or "2024-05-17".
export function dayBounds(s, end = false) {
  const m = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(String(s || "").trim());
  if (!m) return null;
  const y = +m[1], mo = m[2] ? +m[2] - 1 : end ? 11 : 0;
  const d = m[3] ? +m[3] : end ? new Date(y, mo + 1, 0).getDate() : 1;
  return end ? new Date(y, mo, d, 23, 59, 59, 999).getTime() : new Date(y, mo, d).getTime();
}

const FIELD = { iso: "iso", f: "f", aperture: "f", fnumber: "f", mm: "mm", focal: "mm", shutter: "shutter", exposure: "shutter", rating: "rating", stars: "rating", star: "rating",
  label: "label", color: "label", colour: "label", flag: "flag", lens: "lens", camera: "camera", make: "camera", model: "camera", from: "from", after: "from", since: "from", to: "to", before: "to", until: "to",
  keyword: "tag", tag: "tag", tags: "tag", kw: "tag", name: "name", file: "name", ext: "ext", type: "ext" };

// Pulls structured tokens out of a search query. Returns { filters: [...], rest: "remaining words" }.
export function parseSearchTokens(q) {
  const filters = [];
  const rest = [];
  // "f/2.8" and "f2.8" shorthands
  const src = String(q || "").replace(/\bf\/(\d+(?:[.,]\d+)?)/gi, "f:$1");
  const re = /([a-z]+)\s*(>=|<=|:|=|>|<)\s*("[^"]*"|[^\s]+)/gi;
  let last = 0, m;
  while ((m = re.exec(src))) {
    const field = FIELD[m[1].toLowerCase()];
    if (!field) continue;
    rest.push(src.slice(last, m.index));
    last = re.lastIndex;
    const op = m[2] === ":" || m[2] === "=" ? "=" : m[2];
    const raw = m[3].replace(/^"|"$/g, "");
    if (["iso", "f", "mm", "shutter", "rating"].includes(field)) {
      const r = parseRange(op, raw);
      if (r) filters.push({ field, range: r });
    } else if (field === "from" || field === "to") {
      const t = dayBounds(raw, field === "to");
      if (t != null) filters.push({ field, time: t });
    } else filters.push({ field, text: norm(raw) });
  }
  rest.push(src.slice(last));
  return { filters, rest: rest.join(" ").replace(/\s+/g, " ").trim() };
}

// Does an item match one structured filter?
export function matchFilter(it, f) {
  const e = it.exif || {};
  switch (f.field) {
    case "iso": return inRange(e.iso, f.range);
    case "f": return inRange(e.fNumber, f.range);
    case "mm": return inRange(e.focal35 || e.focal, f.range);
    case "shutter": return inRange(e.exposure, f.range);
    case "rating": return inRange(it.rating || 0, f.range);
    case "label": return f.text === "none" ? !it.label : (it.label || "") === f.text || norm(labelName(it.label)) === f.text;
    case "flag": return f.text === "none" || f.text === "unflagged" ? !it.flag : f.text.startsWith("pick") ? it.flag === "pick" : f.text.startsWith("rej") ? it.flag === "reject" : false;
    case "lens": return norm(e.lens).includes(f.text);
    case "camera": return norm([it.camera, e.make, e.model].join(" ")).includes(f.text);
    case "from": return (it.taken || 0) >= f.time;
    case "to": return (it.taken || 0) <= f.time;
    case "tag": return (it.tags || []).some((t) => norm(t).includes(f.text));
    case "name": return norm(it.name).includes(f.text);
    case "ext": return norm(it.name).endsWith("." + f.text.replace(/^\./, ""));
    default: return true;
  }
}
const labelName = (id) => (LABELS.find((l) => l.id === id) || {}).name || "";

// Culling filter: { minRating, flag: "any"|"pick"|"reject"|"unflagged"|"notReject", label: "any"|"none"|id, query }
export function cullFilter(items, f = {}) {
  const { filters } = parseSearchTokens(f.query || "");
  return items.filter((it) => {
    if (f.minRating && (it.rating || 0) < f.minRating) return false;
    if (f.flag === "pick" && it.flag !== "pick") return false;
    if (f.flag === "reject" && it.flag !== "reject") return false;
    if (f.flag === "unflagged" && it.flag) return false;
    if (f.flag === "notReject" && it.flag === "reject") return false;
    if (f.label && f.label !== "any" && (f.label === "none" ? it.label : it.label !== f.label)) return false;
    if (f.unrated && (it.rating || 0) > 0) return false;
    return filters.every((x) => matchFilter(it, x));
  });
}

// Index of the next photo still to decide (no rating, flag or label) after `from`, wrapping; -1 if all done.
export function nextUndecided(items, from = -1) {
  const n = items.length;
  for (let k = 1; k <= n; k++) { const i = (from + k + n) % n; const it = items[i]; if (!it.flag && !(it.rating > 0) && !it.label) return i; }
  return -1;
}
// Cells for the compare grid: [x, y, w, h] fractions for 1, 2 or 4 photos (2-up side by side on wide screens, stacked on tall).
export function compareCells(n, wide = true) {
  if (n <= 1) return [[0, 0, 1, 1]];
  if (n === 2) return wide ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]];
  if (n === 3) return wide ? [[0, 0, 1 / 3, 1], [1 / 3, 0, 1 / 3, 1], [2 / 3, 0, 1 / 3, 1]] : [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 1 / 3], [0, 2 / 3, 1, 1 / 3]];
  return [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
}
// Counts for the culling summary bar.
export function cullStats(items) {
  const s = { total: items.length, picks: 0, rejects: 0, rated: 0, labelled: 0, undecided: 0, stars: [0, 0, 0, 0, 0, 0] };
  for (const it of items) {
    if (it.flag === "pick") s.picks++; else if (it.flag === "reject") s.rejects++;
    if (it.rating > 0) s.rated++;
    if (it.label) s.labelled++;
    s.stars[Math.max(0, Math.min(5, it.rating || 0))]++;
    if (!it.flag && !(it.rating > 0) && !it.label) s.undecided++;
  }
  return s;
}
// Swipe → culling action for phones: right = next, left = previous, up = pick, down = reject.
export function swipeAction(dx, dy, min = 50) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (Math.max(ax, ay) < min) return null;
  if (ax > ay * 1.3) return dx < 0 ? "next" : "prev";
  if (ay > ax * 1.3) return dy < 0 ? "pick" : "reject";
  return null;
}
