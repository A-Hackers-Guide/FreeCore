// Transit lines at a stop from OSM route relations (pure, no DOM): the
// Overpass query, parsing to unique sorted lines, and readable text colours.
export const MODE_ICON = { bus: "bus", trolleybus: "bus", coach: "bus", minibus: "bus", share_taxi: "car", tram: "train", train: "train", light_rail: "train", subway: "train", monorail: "train", ferry: "directions", funicular: "train" };
const MODE_ORDER = ["subway", "light_rail", "train", "tram", "monorail", "funicular", "trolleybus", "bus", "coach", "minibus", "share_taxi", "ferry"];

// Pure: the Overpass query for a stop. osm = "N123" / "W123" or null; falls back to stops within 60 m.
export function stopLinesQuery({ osm, lat, lon }) {
  const around = `(around:60,${(+lat).toFixed(6)},${(+lon).toFixed(6)})`;
  const near = `node${around}[public_transport~"^(platform|stop_position)$"];node${around}[highway=bus_stop];node${around}[railway~"^(tram_stop|station|halt)$"];`;
  const own = osm && /^[NW]\d+$/.test(osm) ? `${osm[0] === "N" ? "node" : "way"}(${osm.slice(1)});` : "";
  return `[out:json][timeout:15];(${own}${near})->.s;(rel(bn.s)[type=route];rel(bw.s)[type=route];);out tags 60;`;
}

// Pure: route relations → unique lines, sorted by mode then natural ref order.
export function linesFromOverpass(j) {
  const seen = new Map();
  for (const el of (j && j.elements) || []) {
    const t = el.tags || {};
    if (t.type !== "route" || !t.route || !MODE_ICON[t.route]) continue;
    const ref = (t.ref || "").trim(), name = (t.name || "").trim();
    if (!ref && !name) continue;
    const key = t.route + "|" + (ref || name).toLowerCase();
    const dest = t.to || "";
    const prev = seen.get(key);
    if (prev) { if (dest && !prev.dests.includes(dest)) prev.dests.push(dest); continue; }
    seen.set(key, { mode: t.route, ref, name, colour: /^#?[0-9a-f]{3,8}$/i.test(t.colour || "") ? (t.colour[0] === "#" ? t.colour : "#" + t.colour) : null,
      network: t.network || "", operator: t.operator || "", dests: dest ? [dest] : [] });
  }
  const num = (s) => { const m = /^(\d+)/.exec(s); return m ? +m[1] : Infinity; };
  return [...seen.values()].sort((a, b) => MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode) || num(a.ref) - num(b.ref) || a.ref.localeCompare(b.ref) || a.name.localeCompare(b.name));
}

// Black or white text on a line colour, whichever reads better.
export function textOn(hex) {
  let c = hex.replace("#", "");
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  const n = parseInt(c.slice(0, 6), 16);
  if (!isFinite(n)) return "#fff";
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? "#111" : "#fff";
}
