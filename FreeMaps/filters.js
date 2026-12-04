// Filters for "nearby" lists: open now, wheelchair access, and for EV
// charging the plug type and charging power, read from OpenStreetMap tags
// (socket:<type>=<count>, socket:<type>:output=<power>). Pure, tested.

export const PLUGS = {
  type2: "Type 2", type2_combo: "CCS", type1_combo: "CCS1", chademo: "CHAdeMO", type1: "Type 1",
  tesla_supercharger: "Tesla Supercharger", nacs: "NACS", tesla_destination: "Tesla destination", type2_cable: "Type 2 (cable)",
  schuko: "Household socket", typee: "Type E (household)", typef: "Type F (household)", typeg: "Type G (household)", type1_cable: "Type 1 (cable)", type3c: "Type 3C", gb_dc: "GB/T DC", gb_ac: "GB/T AC", cee_blue: "CEE blue",
};
// Which plug ids count as the same connector for filtering.
const PLUG_GROUP = { type2_cable: "type2", type1_cable: "type1", typef: "schuko", tesla_destination: "tesla_supercharger", nacs: "tesla_supercharger" };
export const plugGroup = (id) => PLUG_GROUP[id] || id;

// "50 kW", "22kW", "11 kW;22 kW", "3700 W", "150 kVA" → highest kW, or null.
export function parseKw(v) {
  if (v == null) return null;
  let best = null;
  for (const part of String(v).split(/[;/]|,\s+/)) {
    const m = /(\d+(?:[.,]\d+)?)\s*(kw|kva|w|mw)?/i.exec(part);
    if (!m) continue;
    let n = parseFloat(m[1].replace(",", "."));
    const u = (m[2] || "kw").toLowerCase();
    if (u === "w") n /= 1000; else if (u === "mw") n *= 1000;
    if (isFinite(n) && n > 0 && (best == null || n > best)) best = n;
  }
  return best;
}

// { plugs: [{ id, label, count, kw }], maxKw, fast } for a charging station's tags.
export function evInfo(tags) {
  const t = tags || {};
  const plugs = [];
  for (const k of Object.keys(t)) {
    const m = /^socket:([a-z0-9_]+)$/.exec(k);
    if (!m || t[k] === "no" || t[k] === "0") continue;
    const id = m[1];
    const count = /^\d+$/.test(t[k]) ? +t[k] : null;
    const kw = parseKw(t[`socket:${id}:output`]);
    plugs.push({ id, label: PLUGS[id] || id.replace(/_/g, " "), count, kw });
  }
  const general = parseKw(t["charging_station:output"] || t.maxpower || t["socket:output"]);
  let maxKw = plugs.reduce((a, p) => (p.kw != null && (a == null || p.kw > a) ? p.kw : a), null);
  if (general != null && (maxKw == null || general > maxKw)) maxKw = general;
  // DC plugs are fast chargers even when the power isn't mapped.
  const dc = plugs.some((p) => /combo|chademo|supercharger|gb_dc|nacs/.test(p.id));
  return { plugs, maxKw, fast: maxKw != null ? maxKw >= 50 : dc };
}

export function evSummary(tags) {
  const e = evInfo(tags);
  const parts = e.plugs.map((p) => p.label + (p.count > 1 ? " ×" + p.count : "") + (p.kw ? ` ${Math.round(p.kw)} kW` : ""));
  if (!parts.length && e.maxKw) parts.push(`up to ${Math.round(e.maxKw)} kW`);
  return parts.join(", ");
}

// Plug groups present in a result list, most common first: [[id, label, n]].
export function plugsIn(list) {
  const n = new Map();
  for (const p of list) for (const g of new Set(evInfo(p.tags).plugs.map((x) => plugGroup(x.id)))) n.set(g, (n.get(g) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([id, c]) => [id, PLUGS[id] || id.replace(/_/g, " "), c]);
}

// Applies { open, wheelchair, plug, fast } to places with .tags.
// isOpen(oh) → true / false / null (unknown); unknown hours are kept out of "open now".
export function filterPlaces(list, f = {}, isOpen = () => null) {
  return list.filter((p) => {
    const t = p.tags || {};
    if (f.open && !(t.opening_hours === "24/7" || (t.opening_hours && isOpen(t.opening_hours) === true))) return false;
    if (f.wheelchair && !(t.wheelchair === "yes" || t.wheelchair === "designated" || (f.wheelchair === "limited" && t.wheelchair === "limited"))) return false;
    if (f.plug || f.fast) {
      const e = evInfo(t);
      if (f.plug && !e.plugs.some((x) => plugGroup(x.id) === f.plug)) return false;
      if (f.fast && !e.fast) return false;
    }
    return true;
  });
}
