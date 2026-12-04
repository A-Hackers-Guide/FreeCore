// Route comparison helpers (pure, no DOM): what each alternative goes
// through (tolls, motorways, ferries, tunnels, unpaved roads), climb from an
// elevation profile, and CO2 estimates per travel mode with the sources of
// the factors. Used by the directions panel's "Compare" table.

// Fraction of a step's intersections that carry each road class. Valhalla
// and OSRM both report classes ("toll", "motorway", "ferry", "tunnel",
// "restricted") per intersection in the OSRM response format.
export function stepClassShares(intersections) {
  const ints = Array.isArray(intersections) ? intersections : [];
  if (!ints.length) return null;
  const n = {};
  for (const i of ints) for (const c of i.classes || []) n[c] = (n[c] || 0) + 1;
  const out = {};
  for (const [k, v] of Object.entries(n)) out[k] = Math.min(1, v / ints.length);
  return Object.keys(out).length ? out : null;
}

// { toll, motorway, ferry, tunnel, unpaved } in metres along the route
// (approximate: each step's length weighted by its share of flagged
// intersections). unpaved is null until checked (see unpavedFromEdges).
export function routeFlags(route) {
  const f = { toll: 0, motorway: 0, ferry: 0, tunnel: 0, unpaved: route && route.unpaved != null ? route.unpaved : null };
  for (const s of (route && route.steps) || []) {
    const d = +s.distance || 0, c = s.cls || {};
    if (s.ferry) f.ferry += d; else if (c.ferry) f.ferry += d * c.ferry;
    if (c.toll) f.toll += d * c.toll;
    if (c.motorway) f.motorway += d * c.motorway;
    if (c.tunnel) f.tunnel += d * c.tunnel;
  }
  for (const k of ["toll", "motorway", "ferry", "tunnel"]) f[k] = Math.round(f[k]);
  return f;
}

// Valhalla trace_attributes edges → metres of unpaved road.
// Edge lengths come in kilometres (units: "kilometers", the default).
export function unpavedFromEdges(edges) {
  let m = 0;
  for (const e of edges || []) {
    const unp = e.unpaved === true || /^(compacted|dirt|gravel|path|impassable)$/.test(e.surface || "");
    if (unp) m += (+e.length || 0) * 1000;
  }
  return Math.round(m);
}

// Climb and descent from [[along, height], ...]; small wiggles (< 3 m,
// typical DEM noise) are ignored so flat routes don't show phantom climbs.
export function climbOf(profile, threshold = 3) {
  const hs = (profile || []).map((p) => (Array.isArray(p) ? p[1] : p)).filter((v) => v != null && isFinite(v));
  let gain = 0, loss = 0;
  if (hs.length < 2) return { gain: 0, loss: 0, max: hs[0] ?? null, min: hs[0] ?? null };
  let ref = hs[0];
  for (const v of hs) {
    const d = v - ref;
    if (d >= threshold) { gain += d; ref = v; } else if (d <= -threshold) { loss -= d; ref = v; }
  }
  return { gain: Math.round(gain), loss: Math.round(loss), max: Math.max(...hs), min: Math.min(...hs) };
}

/* ------------------------------------------------ CO2 */

// Grams of CO2-equivalent per kilometre. "vehicle" factors are shared by
// the people in the vehicle; "passenger" factors are already per person.
// Values are rounded from the cited tables; real emissions depend on the
// vehicle, how full it is and the local electricity mix.
export const CO2_SOURCES = {
  desnz: { name: "UK Government GHG conversion factors 2024 (DESNZ)", url: "https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting" },
  ecf: { name: "European Cyclists' Federation: Quantifying CO2 savings of cycling (2011)", url: "https://ecf.com/groups/quantifying-co2-savings-cycling" },
};
export const CO2_FACTORS = {
  car: { g: 170, per: "vehicle", what: "average car (petrol, diesel and hybrid mix)", src: "desnz" },
  truck: { g: 900, per: "vehicle", what: "average heavy goods vehicle", src: "desnz" },
  scooter: { g: 83, per: "vehicle", what: "small motorbike or scooter", src: "desnz" },
  bus: { g: 100, per: "passenger", what: "average local bus", src: "desnz" },
  coach: { g: 27, per: "passenger", what: "coach", src: "desnz" },
  rail: { g: 35, per: "passenger", what: "national rail", src: "desnz" },
  tram: { g: 29, per: "passenger", what: "light rail and tram", src: "desnz" },
  subway: { g: 28, per: "passenger", what: "underground / metro", src: "desnz" },
  ferry: { g: 19, per: "passenger", what: "ferry, foot passenger", src: "desnz" },
  air: { g: 246, per: "passenger", what: "domestic flight (with radiative forcing)", src: "desnz" },
  bike: { g: 0, life: 21, per: "passenger", what: "bicycle: nothing from the trip; about 21 g/km over the bike's life including food", src: "ecf" },
  foot: { g: 0, per: "passenger", what: "walking", src: null },
};
const MODE_KEY = { car: "car", truck: "truck", scooter: "scooter", bike: "bike", foot: "foot", hike: "foot", wheelchair: "foot" };
// Transitous (MOTIS) leg modes → factor keys.
export function transitFactorKey(mode) {
  const m = String(mode || "").toUpperCase();
  if (m === "WALK" || m === "BIKE" || m === "CAR_PARKING") return m === "BIKE" ? "bike" : "foot";
  if (m === "BUS") return "bus";
  if (m === "COACH") return "coach";
  if (m === "TRAM" || m === "FUNICULAR" || m === "CABLE_CAR" || m === "AERIAL_LIFT") return "tram";
  if (m === "SUBWAY" || m === "METRO") return "subway";
  if (m === "FERRY") return "ferry";
  if (m === "AIRPLANE") return "air";
  if (/RAIL|TRAIN|LONG_DISTANCE|HIGHSPEED|NIGHT/.test(m)) return "rail";
  return "bus";
}

// Grams of CO2e for one person travelling `metres` by a FreeMaps mode.
// occupants: people sharing a car/scooter/truck (1..9).
export function co2ForMode(mode, metres, { occupants = 1 } = {}) {
  const f = CO2_FACTORS[MODE_KEY[mode] || mode];
  if (!f || !isFinite(metres)) return null;
  const km = Math.max(0, metres) / 1000;
  const share = f.per === "vehicle" ? Math.max(1, Math.min(9, Math.round(occupants) || 1)) : 1;
  return Math.round((f.g * km) / share);
}
// Transit itinerary: sum of each ridden leg (walking legs are zero).
// legs: [{ mode, distance? (m), coords? }] — distance falls back to `lenOf(coords)`.
export function co2ForLegs(legs, lenOf) {
  let g = 0;
  for (const l of legs || []) {
    const key = l.walk ? "foot" : transitFactorKey(l.mode);
    const d = isFinite(l.distance) && l.distance > 0 ? l.distance : lenOf && l.coords ? lenOf(l.coords) : 0;
    g += (CO2_FACTORS[key].g * d) / 1000;
  }
  return Math.round(g);
}
// Rough public-transport figure when there's no itinerary: a mix of bus
// and rail (the average of the two factors). Marked as an estimate.
export const TRANSIT_MIX_G = Math.round((CO2_FACTORS.bus.g + CO2_FACTORS.rail.g) / 2);

export function co2Text(g) {
  if (g == null || !isFinite(g)) return "–";
  if (g === 0) return "0 g";
  if (g < 1000) return `${Math.max(1, Math.round(g / 10) * 10)} g`;
  return `${(g / 1000).toFixed(g < 10000 ? 1 : 0)} kg`;
}

// Same trip by car, transit, bike and on foot (for one person), from a
// distance. transit: grams from a real itinerary if there is one.
export function co2ByMode(metres, { occupants = 1, transitG = null } = {}) {
  return [
    { mode: "car", g: co2ForMode("car", metres, { occupants }), note: occupants > 1 ? `shared by ${occupants}` : "driving alone" },
    { mode: "transit", g: transitG != null ? transitG : Math.round((TRANSIT_MIX_G * metres) / 1000), note: transitG != null ? "this connection" : "bus/rail average" },
    { mode: "bike", g: 0, note: `about ${co2Text((CO2_FACTORS.bike.life * metres) / 1000)} over the bike's life` },
    { mode: "foot", g: 0, note: "" },
  ];
}

// One row per alternative for the comparison table.
export function compareRows(routes, { mode = "car", occupants = 1, elev = null } = {}) {
  return (routes || []).map((r, i) => {
    const prof = elev ? elev(r) : null;
    const c = prof ? climbOf(prof) : null;
    return {
      i, duration: r.duration, distance: r.distance, summary: r.summary || "",
      flags: routeFlags(r), gain: c ? c.gain : null, loss: c ? c.loss : null,
      co2: co2ForMode(mode, r.distance, { occupants }),
    };
  });
}
// Which alternative is best in each column (index or -1).
export function bestOf(rows) {
  const min = (k) => { let b = -1; rows.forEach((r, i) => { if (r[k] != null && (b < 0 || r[k] < rows[b][k])) b = i; }); return b; };
  return { duration: min("duration"), distance: min("distance"), gain: rows.some((r) => r.gain != null) ? min("gain") : -1, co2: min("co2") };
}
