// Indoor mapping helpers (pure, no DOM): OpenStreetMap level tags
// ("0", "-1;0", "1-3", "0.5"), which elements belong to which floor, what to
// draw for each (rooms, corridors, areas, shops, stairs, lifts, toilets,
// entrances), building heights for the 2.5D view, and geometry from
// Overpass "out geom" elements.

// "0;1" → [0, 1]; "-1--3" → [-3, -2, -1]; "1-3" → [1, 2, 3]; "0.5" → [0.5].
export function parseLevels(v) {
  if (v == null) return [];
  const out = new Set();
  for (const part0 of String(v).split(";")) {
    const part = part0.trim().replace(/,/g, ".");
    if (!part) continue;
    const m = /^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/.exec(part);
    if (m) {
      let a = +m[1], b = +m[2];
      if (a > b) [a, b] = [b, a];
      if (Number.isInteger(a) && Number.isInteger(b) && b - a <= 60) { for (let x = a; x <= b; x++) out.add(x); continue; }
      out.add(a); out.add(b); continue;
    }
    const n = Number(part);
    if (part !== "" && isFinite(n)) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}
// Levels an element is on: level, plus repeat_on (stairs, lifts...).
export const levelsOf = (t) => {
  if (!t) return [];
  const s = new Set([...parseLevels(t.level), ...parseLevels(t.repeat_on), ...parseLevels(t["level:ref"] && /^-?\d+(\.\d+)?$/.test(t["level:ref"]) ? t["level:ref"] : null)]);
  return [...s].sort((a, b) => a - b);
};

// Short label for a floor button; uses the building's own name when one
// element on that floor says so (level:ref / level_name, e.g. "G", "UG").
export function levelLabel(l, names = null) {
  if (names && names.has(l)) return names.get(l);
  return Number.isInteger(l) ? String(l) : l.toFixed(1);
}
export function levelNames(features) {
  const m = new Map();
  for (const f of features || []) {
    const t = f.tags || {};
    const ref = t["level:ref"] || t.level_name || t["level:name"];
    if (!ref || String(ref).length > 6) continue;
    const ls = parseLevels(t.level);
    if (ls.length === 1 && !m.has(ls[0])) m.set(ls[0], String(ref));
  }
  return m;
}

// What an element is, for drawing and listing.
export function indoorKind(t) {
  if (!t) return null;
  if (t.entrance) return "entrance";
  if (t.highway === "elevator" || (t.elevator === "yes" && t.indoor)) return "elevator";
  if (t.highway === "steps" || t.stairs === "yes" || t.indoor === "stairs") return "stairs";
  if (t.amenity === "toilets" || (t.toilets === "yes" && t.indoor === "room")) return "toilets";
  if (t.indoor === "corridor") return "corridor";
  if (t.indoor === "room") return t.shop || t.amenity ? "shop" : "room";
  if (t.indoor === "area") return "area";
  if (t.indoor === "wall") return "wall";
  if (t.indoor === "level" || t.indoor === "yes") return "level";
  if (t.shop || t.amenity || t.office || t.tourism || t.craft || t.healthcare) return "shop";
  if (t.railway === "platform" || t.public_transport === "platform") return "platform";
  if (t["building:part"]) return "part";
  if (t.building) return "building";
  return null;
}

// Places where floor plans or entrances are worth looking for.
export function indoorWorthy(t) {
  if (!t) return false;
  if (t.level != null || t.indoor) return true;
  if (/^(mall|department_store)$/.test(t.shop || "")) return true;
  if (/^(station|halt)$/.test(t.railway || "") || t.public_transport === "station" || t.amenity === "bus_station") return true;
  if (/^(terminal|aerodrome)$/.test(t.aeroway || "")) return true;
  if (/^(university|college|hospital|library|townhall|courthouse|conference_centre|exhibition_centre|events_venue)$/.test(t.amenity || "")) return true;
  if (/^(museum|gallery)$/.test(t.tourism || "")) return true;
  if (/^(train_station|transportation|retail|commercial|university|hospital|civic|public|office|government|stadium)$/.test(t.building || "")) return true;
  return +t["building:levels"] >= 3;
}

// Metres: "12", "12 m", "40'", "40 ft" → number, else NaN.
export function parseHeight(v) {
  if (v == null) return NaN;
  const s = String(v).trim().toLowerCase().replace(",", ".");
  let m = /^(-?\d+(?:\.\d+)?)\s*(m|metres|meters)?$/.exec(s);
  if (m) return +m[1];
  m = /^(\d+(?:\.\d+)?)\s*(ft|feet|')$/.exec(s);
  if (m) return +m[1] * 0.3048;
  m = /^(\d+)'\s*(\d+)"?$/.exec(s);
  if (m) return +m[1] * 0.3048 + +m[2] * 0.0254;
  return NaN;
}
// { base, top } metres above ground for the 2.5D view.
export function buildingHeight(t) {
  const lv = +t["building:levels"], roof = +t["roof:levels"] || 0, minLv = +t["building:min_level"] || 0;
  let top = parseHeight(t.height);
  if (!isFinite(top)) top = isFinite(lv) && lv > 0 ? (lv + roof) * 3.2 : t.building === "house" || t.building === "garage" || t.building === "shed" ? 5 : 9;
  let base = parseHeight(t.min_height);
  if (!isFinite(base)) base = minLv > 0 ? minLv * 3.2 : 0;
  return { base: Math.max(0, base), top: Math.max(base + 1, Math.min(top, 830)) };
}

// Overpass "out geom" element → { type: "poly", rings } | { type: "line", coords } | { type: "pt", coord }.
export function geomOf(el) {
  if (!el) return null;
  if (el.type === "node" && isFinite(el.lat)) return { type: "pt", coord: [el.lon, el.lat] };
  if (el.type === "way" && Array.isArray(el.geometry) && el.geometry.length > 1) {
    const c = el.geometry.map((g) => [g.lon, g.lat]);
    const closed = c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1];
    return closed ? { type: "poly", rings: [c] } : { type: "line", coords: c };
  }
  if (el.type === "relation" && Array.isArray(el.members)) {
    const rings = el.members.filter((m) => m.role === "outer" && Array.isArray(m.geometry) && m.geometry.length > 2).map((m) => m.geometry.map((g) => [g.lon, g.lat]));
    if (rings.length) return { type: "poly", rings };
  }
  return null;
}
// Centre of a geometry (average of the first ring's vertices; good enough for labels).
export function centerOf(g) {
  if (!g) return null;
  if (g.type === "pt") return g.coord;
  const c = g.type === "poly" ? g.rings[0] : g.coords;
  let x = 0, y = 0;
  for (const p of c) { x += p[0]; y += p[1]; }
  return [x / c.length, y / c.length];
}

// Overpass elements → features + the sorted list of levels that have something.
export function indoorFeatures(elements) {
  const feats = [];
  for (const el of elements || []) {
    const t = el.tags || {};
    const kind = indoorKind(t);
    if (!kind) continue;
    const geom = geomOf(el);
    if (!geom) continue;
    feats.push({ id: el.type[0].toUpperCase() + el.id, el, tags: t, kind, levels: levelsOf(t), geom, center: centerOf(geom), name: t.name || t.ref || "" });
  }
  // Floors with mapped rooms/corridors always count. A floor known only from
  // points (one shop node tagged level=17 in a nearby tower) counts when it's
  // next to those floors or has a few things on it, so stray tags don't fill
  // the floor switcher.
  const shaped = new Set(), points = new Map();
  for (const f of feats) {
    if (f.kind === "building" || f.kind === "part" || f.kind === "entrance") continue;
    for (const l of f.levels) {
      if (f.geom.type === "pt") points.set(l, (points.get(l) || 0) + 1);
      else shaped.add(l);
    }
  }
  const lv = new Set(shaped);
  const lo = Math.min(...shaped) - 1, hi = Math.max(...shaped) + 1;
  for (const [l, n] of points) if (!shaped.size || n >= 2 || (l >= lo && l <= hi)) lv.add(l);
  return { feats, levels: [...lv].sort((a, b) => a - b) };
}
export const onLevel = (f, level) => f.levels.includes(level);
// Floor to start on: the place's own level, else 0, else the one closest to 0.
export function defaultLevel(levels, placeTags) {
  if (!levels.length) return null;
  const own = parseLevels(placeTags && placeTags.level);
  if (own.length && levels.includes(own[0])) return own[0];
  if (levels.includes(0)) return 0;
  return levels.slice().sort((a, b) => Math.abs(a) - Math.abs(b) || b - a)[0];
}
// Entrance description: "Main entrance · step-free" etc.
export function entranceText(t) {
  const kind = { main: "Main entrance", service: "Service entrance", emergency: "Emergency exit", exit: "Exit only", staircase: "Staircase entrance", garage: "Garage entrance", home: "Entrance" }[t.entrance] || "Entrance";
  const parts = [t.name || (t.ref ? `${kind} ${t.ref}` : kind)];
  if (t.wheelchair === "yes") parts.push("step-free");
  else if (t.wheelchair === "limited") parts.push("limited wheelchair access");
  else if (t.wheelchair === "no") parts.push("not step-free");
  if (t.automatic_door === "yes" || /automatic/.test(t.door || "")) parts.push("automatic door");
  if (t.level != null && t.level !== "0") parts.push("level " + t.level);
  return parts.join(" · ");
}
