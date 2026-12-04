// Rule-based smart albums (pure, no DOM): "all photos rated 4+ taken with
// camera X in the last 90 days", "videos longer than a minute", "every
// December", "not in any album"... A definition is
//   { match: "all" | "any", rules: [{ f: field, op, v }] }
// and is stored on an album record (albums store, so it is in the backup).

export const RULE_FIELDS = [
  { f: "kind", label: "Type", ops: [["is", "is"]], values: [["image", "Photo"], ["video", "Video"]] },
  { f: "fav", label: "Favourite", ops: [["is", "is"]], values: [["yes", "Yes"], ["no", "No"]] },
  { f: "rating", label: "Rating", ops: [["gte", "at least"], ["eq", "exactly"], ["lte", "at most"]], values: [["0", "0 stars"], ["1", "1 star"], ["2", "2 stars"], ["3", "3 stars"], ["4", "4 stars"], ["5", "5 stars"]] },
  { f: "flag", label: "Flag", ops: [["is", "is"]], values: [["pick", "Pick"], ["reject", "Rejected"], ["none", "No flag"]] },
  { f: "label", label: "Colour label", ops: [["is", "is"]], values: [["red", "Red"], ["yellow", "Yellow"], ["green", "Green"], ["blue", "Blue"], ["purple", "Purple"], ["none", "No label"]] },
  { f: "camera", label: "Camera", ops: [["has", "contains"], ["not", "doesn't contain"]], text: true },
  { f: "lens", label: "Lens", ops: [["has", "contains"], ["not", "doesn't contain"]], text: true },
  { f: "tag", label: "Tag", ops: [["has", "is"], ["not", "isn't"]], text: true },
  { f: "text", label: "Name or folder", ops: [["has", "contains"], ["not", "doesn't contain"]], text: true },
  { f: "located", label: "Location", ops: [["is", "is"]], values: [["yes", "Known"], ["no", "Unknown"]] },
  { f: "after", label: "Taken on or after", ops: [["is", "date"]], date: true },
  { f: "before", label: "Taken on or before", ops: [["is", "date"]], date: true },
  { f: "lastdays", label: "Taken in the last", ops: [["is", "days"]], number: true },
  { f: "year", label: "Year", ops: [["is", "is"], ["not", "isn't"]], number: true },
  { f: "month", label: "Month (any year)", ops: [["is", "is"]], values: Array.from({ length: 12 }, (_, i) => [String(i + 1), new Date(2000, i, 1).toLocaleDateString("en", { month: "long" })]) },
  { f: "orient", label: "Shape", ops: [["is", "is"]], values: [["landscape", "Landscape"], ["portrait", "Portrait"], ["square", "Square"], ["panorama", "Panorama"]] },
  { f: "edited", label: "Edited", ops: [["is", "is"]], values: [["yes", "Yes"], ["no", "No"]] },
  { f: "screenshot", label: "Screenshot", ops: [["is", "is"]], values: [["yes", "Yes"], ["no", "No"]] },
  { f: "inalbum", label: "In an album", ops: [["is", "is"]], values: [["yes", "Yes"], ["no", "No"]] },
  { f: "sizemb", label: "File size (MB)", ops: [["gte", "at least"], ["lte", "at most"]], number: true },
  { f: "duration", label: "Video length (seconds)", ops: [["gte", "at least"], ["lte", "at most"]], number: true },
];
const FIELD = new Map(RULE_FIELDS.map((d) => [d.f, d]));

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const DAY = 86400000;
// "2024-05-17" → local midnight ms (NaN when invalid)
export function dayStart(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || "").trim());
  if (!m) return NaN;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getMonth() === +m[2] - 1 ? d.getTime() : NaN;
}

// Drops unknown fields / ops and empty values; null when nothing usable is left.
export function normalizeRules(def) {
  if (!def || !Array.isArray(def.rules)) return null;
  const rules = [];
  for (const r of def.rules.slice(0, 30)) {
    const d = r && FIELD.get(r.f);
    if (!d) continue;
    const op = d.ops.some(([o]) => o === r.op) ? r.op : d.ops[0][0];
    let v = r.v == null ? "" : String(r.v).trim().slice(0, 120);
    if (d.values && !d.values.some(([x]) => x === v)) continue;
    if (d.number && !(v !== "" && isFinite(+v))) continue;
    if (d.date && !isFinite(dayStart(v))) continue;
    if (d.text && !v) continue;
    rules.push({ f: d.f, op, v });
  }
  return rules.length ? { match: def.match === "any" ? "any" : "all", rules } : null;
}

export function orientationOf(it) {
  const w = it.w || 0, h = it.h || 0;
  if (!w || !h) return "";
  const r = w / h;
  if (r >= 2.2 || r <= 1 / 2.2) return "panorama";
  if (Math.abs(r - 1) < 0.04) return "square";
  return r > 1 ? "landscape" : "portrait";
}

// ctx: { now, inAlbum: Set<itemId> }
export function matchRule(it, r, ctx = {}) {
  const v = r.v;
  const yes = v === "yes";
  switch (r.f) {
    case "kind": return it.kind === v;
    case "fav": return !!it.fav === yes;
    case "rating": { const n = it.rating || 0, x = +v; return r.op === "eq" ? n === x : r.op === "lte" ? n <= x : n >= x; }
    case "flag": return v === "none" ? !it.flag : it.flag === v;
    case "label": return v === "none" ? !it.label : it.label === v;
    case "camera": case "lens": case "text": {
      const hay = norm(r.f === "camera" ? [it.camera, it.exif && it.exif.make, it.exif && it.exif.model].join(" ") : r.f === "lens" ? it.exif && it.exif.lens : [it.name, it.path].join(" "));
      const has = hay.includes(norm(v));
      return r.op === "not" ? !has : has;
    }
    case "tag": { const has = (it.tags || []).some((t) => norm(t) === norm(v)); return r.op === "not" ? !has : has; }
    case "located": return !!(it.gps && isFinite(it.gps.lat)) === yes;
    case "after": return it.taken >= dayStart(v);
    case "before": return it.taken < dayStart(v) + DAY;
    case "lastdays": return it.taken >= (ctx.now || Date.now()) - +v * DAY;
    case "year": { const y = new Date(it.taken).getFullYear() === +v; return r.op === "not" ? !y : y; }
    case "month": return new Date(it.taken).getMonth() + 1 === +v;
    case "orient": return orientationOf(it) === v;
    case "edited": return !!(it.edited || it.copyOf) === yes;
    case "screenshot": return !!it.screenshot === yes;
    case "inalbum": return !!(ctx.inAlbum && ctx.inAlbum.has(it.id)) === yes;
    case "sizemb": { const mb = (it.size || 0) / 1048576; return r.op === "lte" ? mb <= +v : mb >= +v; }
    case "duration": { if (it.kind !== "video") return false; const d = it.duration || 0; return r.op === "lte" ? d <= +v : d >= +v; }
    default: return false;
  }
}

export function matchRules(it, def, ctx = {}) {
  const d = def && def.rules ? def : null;
  if (!d || !d.rules.length) return false;
  return d.match === "any" ? d.rules.some((r) => matchRule(it, r, ctx)) : d.rules.every((r) => matchRule(it, r, ctx));
}

export function filterByRules(items, def, ctx = {}) {
  const d = normalizeRules(def);
  return d ? items.filter((it) => matchRules(it, d, ctx)) : [];
}

// "Rating at least 4 stars", "Camera contains pixel"
export function describeRule(r) {
  const d = FIELD.get(r.f);
  if (!d) return "";
  const op = (d.ops.find(([o]) => o === r.op) || d.ops[0])[1];
  const val = d.values ? (d.values.find(([x]) => x === r.v) || [, r.v])[1] : r.v;
  if (r.f === "lastdays") return `Taken in the last ${val} day${+val === 1 ? "" : "s"}`;
  if (d.date) return `${d.label} ${val}`;
  return `${d.label} ${op} ${val}`;
}
export function describeRules(def) {
  const d = normalizeRules(def);
  if (!d) return "No rules";
  return d.rules.map(describeRule).join(d.match === "any" ? " or " : " and ");
}
