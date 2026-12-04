// FreeArithmetic simulation: Map explorer (latitude/longitude on a stylised world map; scale and
// compass directions on an invented island). All shapes are deliberately simple hand-drawn outlines.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- data: very simplified continent outlines as [longitude, latitude] ---------- */
const CONTINENTS = {
  "North America": [[-168, 66], [-140, 70], [-95, 72], [-80, 63], [-60, 55], [-53, 47], [-66, 44], [-75, 35], [-81, 25], [-90, 29], [-97, 26], [-97, 18], [-87, 15], [-83, 9], [-79, 8], [-92, 15], [-105, 20], [-112, 30], [-117, 32], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-165, 60]],
  Greenland: [[-55, 60], [-42, 60], [-20, 70], [-20, 82], [-60, 82], [-70, 76], [-55, 68]],
  "South America": [[-79, 8], [-60, 10], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -55], [-75, -50], [-73, -38], [-71, -18], [-76, -14], [-78, -11], [-81, -6], [-80, 0]],
  Europe: [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58], [5, 62], [15, 69], [28, 71], [40, 68], [45, 60], [40, 48], [30, 45], [28, 41], [23, 37], [15, 40], [12, 45], [8, 44], [3, 43], [-5, 36]],
  Africa: [[-17, 15], [-17, 21], [-10, 30], [-5, 36], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 12], [40, -3], [40, -15], [35, -25], [20, -35], [18, -35], [17, -29], [12, -17], [13, -5], [9, 4], [-8, 5], [-15, 10]],
  Asia: [[28, 41], [36, 36], [35, 30], [43, 13], [55, 22], [60, 25], [67, 24], [73, 19], [77, 8], [80, 15], [90, 22], [98, 16], [100, 3], [104, 0], [106, 10], [109, 21], [122, 30], [122, 40], [130, 43], [140, 50], [143, 60], [160, 60], [180, 66], [180, 72], [140, 73], [110, 77], [80, 73], [60, 70], [45, 68], [40, 68], [45, 60], [40, 48], [30, 45]],
  Australia: [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -26], [152, -33], [150, -38], [141, -38], [131, -31], [115, -34]],
  Antarctica: [[-180, -70], [-120, -73], [-60, -65], [0, -70], [60, -67], [120, -66], [180, -70], [180, -90], [-180, -90]],
};
const ISLANDS = { "Great Britain": [[-5, 50], [1, 51], [-2, 56], [-5, 58], [-6, 55]], Japan: [[130, 31], [135, 34], [140, 35], [142, 40], [141, 45], [139, 40], [133, 35]],
  Madagascar: [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]], "New Zealand": [[167, -46], [172, -41], [178, -38], [173, -35], [175, -41], [171, -44]] };
// rounded coordinates of well-known cities (degrees; south and west are negative)
const PLACES = [
  { name: "Cairo", lat: 30, lon: 31 }, { name: "Nairobi", lat: -1, lon: 37 }, { name: "Lagos", lat: 6, lon: 3 }, { name: "Cape Town", lat: -34, lon: 18 },
  { name: "London", lat: 51, lon: 0 }, { name: "Moscow", lat: 56, lon: 38 }, { name: "Tokyo", lat: 36, lon: 140 }, { name: "Beijing", lat: 40, lon: 116 },
  { name: "Mumbai", lat: 19, lon: 73 }, { name: "Singapore", lat: 1, lon: 104 }, { name: "Sydney", lat: -34, lon: 151 }, { name: "Rio de Janeiro", lat: -23, lon: -43 },
  { name: "Lima", lat: -12, lon: -77 }, { name: "Buenos Aires", lat: -35, lon: -58 }, { name: "Mexico City", lat: 19, lon: -99 }, { name: "New York", lat: 41, lon: -74 },
  { name: "Los Angeles", lat: 34, lon: -118 }, { name: "Anchorage", lat: 61, lon: -150 },
];
// the invented island: coordinates in km, x east and y north from the south-west corner
const ISLAND = [[5, 30], [10, 12], [30, 4], [60, 8], [90, 5], [112, 18], [116, 45], [108, 70], [112, 84], [85, 88], [60, 80], [35, 86], [12, 72], [3, 50]];
const TOWNS = [
  { name: "Harbor Town", x: 20, y: 20 }, { name: "Pine Ridge", x: 50, y: 60 }, { name: "Millbrook", x: 80, y: 20 }, { name: "Saltmarsh", x: 20, y: 50 },
  { name: "Fox Hollow", x: 65, y: 40 }, { name: "Eagle Point", x: 100, y: 75 }, { name: "Cape Lantern", x: 104, y: 30 },
];
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const DIRNAME = { N: "north", NE: "north-east", E: "east", SE: "south-east", S: "south", SW: "south-west", W: "west", NW: "north-west" };

/* ---------- model (pure) ---------- */
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const model = {
  CONTINENTS, ISLANDS, PLACES, TOWNS, ISLAND, DIRS, inPoly,
  // equirectangular projection onto a W x H rectangle
  project: (lat, lon, W = 720, H = 360) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H],
  unproject: (x, y, W = 720, H = 360) => [90 - (y / H) * 180, (x / W) * 360 - 180],
  landAt(lat, lon) {
    for (const [n, p] of Object.entries(CONTINENTS)) if (inPoly(lon, lat, p)) return n === "Greenland" ? "Greenland (North America)" : n;
    for (const [n, p] of Object.entries(ISLANDS)) if (inPoly(lon, lat, p)) return n;
    return "ocean";
  },
  hemispheres: (lat, lon) => [lat > 0 ? "Northern" : lat < 0 ? "Southern" : "on the Equator", lon > 0 ? "Eastern" : lon < 0 ? "Western" : "on the Prime Meridian"],
  fmtLat: (lat) => (lat === 0 ? "0°" : `${Math.abs(lat)}°${lat > 0 ? "N" : "S"}`),
  fmtLon: (lon) => (lon === 0 || Math.abs(lon) === 180 ? `${Math.abs(lon)}°` : `${Math.abs(lon)}°${lon > 0 ? "E" : "W"}`),
  // great-circle distance in km (Earth radius 6371 km)
  greatCircle(lat1, lon1, lat2, lon2) {
    const rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
  },
  nearestPlace(lat, lon) {
    let best = null, bd = Infinity;
    for (const p of PLACES) { const dl = Math.abs(p.lon - lon), d = Math.hypot(p.lat - lat, Math.min(dl, 360 - dl)); if (d < bd) { bd = d; best = p; } }
    return { place: best, deg: bd };
  },
  town: (name) => TOWNS.find((t) => t.name === name),
  islandDistance(a, b) { const A = model.town(a), B = model.town(b); return Math.hypot(B.x - A.x, B.y - A.y); },
  bearing(a, b) { const A = model.town(a), B = model.town(b); return ((Math.atan2(B.x - A.x, B.y - A.y) * 180) / Math.PI + 360) % 360; },
  direction8: (deg) => DIRS[Math.round(deg / 45) % 8],
  scaleDistance: (mapCm, kmPerCm) => mapCm * kmPerCm,
  KM_PER_CM: 10, // island map scale: 1 cm on the map = 10 km
  wrapLon: (lon) => (lon > 180 ? lon - 360 : lon < -180 ? lon + 360 : lon),
  initial: () => ({ mode: "world", lat: 20, lon: -40, target: null, found: [], a: null, b: null }),
  describe(s) {
    const near = model.nearestPlace(s.lat, s.lon), [ns, ew] = model.hemispheres(s.lat, s.lon);
    const dist = s.a && s.b && s.a !== s.b ? model.islandDistance(s.a, s.b) : null;
    return { mode: s.mode, lat: s.lat, lon: s.lon, land: model.landAt(s.lat, s.lon), ns, ew, nearest: near.place.name, nearDeg: near.deg,
      target: s.target, found: s.found.slice(), a: s.a, b: s.b, distKm: dist, dir: dist ? model.direction8(model.bearing(s.a, s.b)) : null };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "map-explorer";
const LAND = "#84cc16", SEA = "color-mix(in srgb, #0ea5e9 22%, var(--panel))", PIN = "#ef4444";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-svg{width:100%;max-width:960px;height:auto;border:1px solid var(--line);border-radius:12px;display:block;touch-action:none;cursor:crosshair}
.sim-${ID}-svg text{font:700 22px system-ui,sans-serif;fill:var(--text)}
.sim-${ID}-svg .g{fill:var(--muted);font-weight:600}
.sim-${ID}-pad{display:grid;grid-template-columns:repeat(3,52px);gap:4px;justify-content:start}
.sim-${ID}-pad button{min-height:44px;background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-ctl{display:flex;flex-wrap:wrap;gap:12px;align-items:center;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-ctl select{max-width:100%}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read b{color:var(--accent)}
.sim-${ID}-read .ok{color:#10b981;font-weight:700}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial(), step = 5, nextPin = "a";
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const modeBtns = [["world", "World: latitude & longitude"], ["island", "Island: scale & directions"]].map(([m, l]) => B(l, () => { s.mode = m; changed(); }));
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, role: "img", "data-nav": "off" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const move = (dlat, dlon) => () => { s.lat = Math.max(-85, Math.min(85, s.lat + dlat * step)); s.lon = model.wrapLon(s.lon + dlon * step); checkFound(); changed(); };
  const pad = h("div", { class: `sim-${ID}-pad`, role: "group", "aria-label": "Move crosshair" },
    h("span"), B("N", move(1, 0), "Move north"), h("span"), B("W", move(0, -1), "Move west"), B("·", () => { s.lat = 0; s.lon = 0; checkFound(); changed(); }, "Jump to 0°, 0°"), B("E", move(0, 1), "Move east"), h("span"), B("S", move(-1, 0), "Move south"), h("span"));
  const stepBtn = B("Step: 5°", () => { step = step === 5 ? 1 : step === 1 ? 10 : 5; stepBtn.textContent = `Step: ${step}°`; });
  const findBtn = B("Find a city", () => { const left = PLACES.filter((p) => !s.found.includes(p.name)); const pool = left.length ? left : PLACES; s.target = pool[Math.floor(Math.random() * pool.length)].name; changed(); }, null, "btn sm primary");
  const worldCtl = h("div", { class: `sim-${ID}-ctl` }, pad, h("div", { class: `sim-${ID}-row` }, stepBtn, findBtn));
  const sel = (which) => h("select", { class: "input", "aria-label": which === "a" ? "Measure from" : "Measure to", onchange: (e) => { s[which] = e.target.value || null; changed(); } },
    h("option", { value: "" }, which === "a" ? "From…" : "To…"), ...TOWNS.map((t) => h("option", { value: t.name }, t.name)));
  const selA = sel("a"), selB = sel("b");
  const islandCtl = h("div", { class: `sim-${ID}-ctl` }, h("span", {}, "Measure:"), selA, selB, B("Clear", () => { s.a = s.b = null; nextPin = "a"; changed(); }), h("small", { class: "muted" }, "or tap two towns"));
  const reset = B("Reset", () => { s = model.initial(); nextPin = "a"; changed(); });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row` }, modeBtns), svg, worldCtl, islandCtl, h("div", { class: `sim-${ID}-row` }, reset), read));

  function checkFound() {
    if (!s.target) return;
    const p = PLACES.find((q) => q.name === s.target);
    if (Math.abs(p.lat - s.lat) <= 3 && Math.abs(p.lon - s.lon) <= 3) { if (!s.found.includes(p.name)) s.found.push(p.name); s.target = null; }
  }
  const svgPoint = (e) => { const m = svg.getScreenCTM(); if (!m) return null; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(m.inverse()); };
  let dragging = false;
  const pointAt = (e) => {
    const p = svgPoint(e); if (!p) return;
    if (s.mode === "world") { const [lat, lon] = model.unproject(p.x, p.y); s.lat = Math.max(-85, Math.min(85, Math.round(lat))); s.lon = Math.max(-180, Math.min(180, Math.round(lon))); checkFound(); changed(); }
  };
  svg.addEventListener("pointerdown", (e) => {
    if (s.mode === "world") { dragging = true; svg.setPointerCapture && svg.setPointerCapture(e.pointerId); pointAt(e); return; }
    const p = svgPoint(e); if (!p) return;
    const km = { x: (p.x - IX) / KS, y: (IH - p.y) / KS };
    let best = null, bd = 9;
    for (const t of TOWNS) { const d = Math.hypot(t.x - km.x, t.y - km.y); if (d < bd) { bd = d; best = t; } }
    if (best) { s[nextPin] = best.name; nextPin = nextPin === "a" ? "b" : "a"; changed(); }
  });
  svg.addEventListener("pointermove", (e) => { if (dragging) pointAt(e); });
  const up = () => { dragging = false; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);

  const compass = (x, y, r) => h("svg:g", { "aria-hidden": "true" },
    h("svg:circle", { cx: x, cy: y, r, fill: "var(--panel)", stroke: "var(--line)", "stroke-width": 2, opacity: 0.9 }),
    h("svg:path", { d: `M${x} ${y - r + 4} l7 ${r - 4} l-14 0z`, fill: PIN }), h("svg:path", { d: `M${x} ${y + r - 4} l7 ${-(r - 4)} l-14 0z`, fill: "var(--muted)" }),
    h("svg:path", { d: `M${x - r + 4} ${y} l${r - 4} 6 l0 -12z`, fill: "var(--muted)" }), h("svg:path", { d: `M${x + r - 4} ${y} l${-(r - 4)} 6 l0 -12z`, fill: "var(--muted)" }),
    h("svg:text", { x, y: y - r - 6, "text-anchor": "middle" }, "N"));
  const poly = (pts, f) => pts.map(f).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + "Z";

  function drawWorld() {
    svg.setAttribute("viewBox", "0 0 720 360"); svg.setAttribute("aria-label", "World map with latitude and longitude grid");
    svg.append(h("svg:rect", { x: 0, y: 0, width: 720, height: 360, style: `fill:${SEA}` }));
    for (const pts of [...Object.values(CONTINENTS), ...Object.values(ISLANDS)]) svg.append(h("svg:path", { d: poly(pts, ([lon, lat]) => model.project(lat, lon)), fill: LAND, stroke: "#3f6212", "stroke-width": 1.5 }));
    for (let lat = -60; lat <= 60; lat += 30) { const y = model.project(lat, 0)[1]; svg.append(h("svg:line", { x1: 0, y1: y, x2: 720, y2: y, stroke: lat === 0 ? PIN : "var(--text)", "stroke-width": lat === 0 ? 2.5 : 1, opacity: lat === 0 ? 0.9 : 0.35 })); if (lat) svg.append(h("svg:text", { class: "g", x: 4, y: y - 4 }, model.fmtLat(lat))); }
    for (let lon = -150; lon <= 150; lon += 30) { const x = model.project(0, lon)[0]; svg.append(h("svg:line", { x1: x, y1: 0, x2: x, y2: 360, stroke: lon === 0 ? PIN : "var(--text)", "stroke-width": lon === 0 ? 2.5 : 1, opacity: lon === 0 ? 0.9 : 0.35 })); if (lon % 60 === 0 && lon) svg.append(h("svg:text", { class: "g", x: x + 3, y: 352 }, model.fmtLon(lon))); }
    svg.append(h("svg:text", { class: "g", x: 610, y: 176 - 6 }, "Equator"));
    for (const name of s.found) { const p = PLACES.find((q) => q.name === name), [x, y] = model.project(p.lat, p.lon); svg.append(h("svg:circle", { cx: x, cy: y, r: 5, fill: "#10b981", stroke: "#fff", "stroke-width": 1.5 })); }
    const [cx, cy] = model.project(s.lat, s.lon);
    svg.append(h("svg:line", { x1: cx - 18, y1: cy, x2: cx + 18, y2: cy, stroke: "#be185d", "stroke-width": 3 }), h("svg:line", { x1: cx, y1: cy - 18, x2: cx, y2: cy + 18, stroke: "#be185d", "stroke-width": 3 }),
      h("svg:circle", { cx, cy, r: 9, fill: "none", stroke: "#be185d", "stroke-width": 3 }));
    svg.append(compass(40, 280, 26));
  }
  const IX = 30, IH = 470, KS = 5; // island: x offset, bottom y, px per km
  const ip = ([x, y]) => [IX + x * KS, IH - y * KS];
  function drawIsland() {
    svg.setAttribute("viewBox", "0 0 660 520"); svg.setAttribute("aria-label", "Map of an invented island with towns and a scale bar");
    svg.append(h("svg:rect", { x: 0, y: 0, width: 660, height: 520, style: `fill:${SEA}` }));
    svg.append(h("svg:path", { d: poly(ISLAND, ip), fill: LAND, stroke: "#3f6212", "stroke-width": 2.5 }));
    // a lake, hills and a river for character
    svg.append(h("svg:ellipse", { cx: ip([40, 35])[0], cy: ip([40, 35])[1], rx: 30, ry: 18, style: `fill:${SEA}`, stroke: "#0369a1", "stroke-width": 2 }));
    svg.append(h("svg:path", { d: `M${ip([40, 35]).join(" ")} Q${ip([30, 25]).join(" ")} ${ip([31, 6]).join(" ")}`, fill: "none", stroke: "#0369a1", "stroke-width": 4 }));
    for (const [x, y] of [[70, 65], [78, 62], [86, 66], [74, 72]]) { const [px, py] = ip([x, y]); svg.append(h("svg:path", { d: `M${px - 16} ${py + 10} L${px} ${py - 14} L${px + 16} ${py + 10}Z`, fill: "#a16207", opacity: 0.85 })); }
    for (let x = 0; x <= 120; x += 10) svg.append(h("svg:line", { x1: ip([x, 0])[0], y1: 20, x2: ip([x, 0])[0], y2: IH, stroke: "var(--text)", opacity: 0.08 }));
    for (let y = 0; y <= 90; y += 10) svg.append(h("svg:line", { x1: IX, y1: ip([0, y])[1], x2: IX + 600, y2: ip([0, y])[1], stroke: "var(--text)", opacity: 0.08 }));
    if (s.a && s.b && s.a !== s.b) {
      const A = ip([model.town(s.a).x, model.town(s.a).y]), Bp = ip([model.town(s.b).x, model.town(s.b).y]);
      svg.append(h("svg:line", { x1: A[0], y1: A[1], x2: Bp[0], y2: Bp[1], stroke: "#be185d", "stroke-width": 4, "stroke-dasharray": "12 6" }));
    }
    for (const t of TOWNS) {
      const [x, y] = ip([t.x, t.y]), sel = t.name === s.a || t.name === s.b;
      svg.append(h("svg:circle", { cx: x, cy: y, r: sel ? 10 : 7, fill: sel ? "#be185d" : "#fff", stroke: "#111827", "stroke-width": 2.5 }));
      const right = t.x < 95;
      svg.append(h("svg:text", { x: x + (right ? 12 : -12), y: y - 10, "text-anchor": right ? "start" : "end", style: "paint-order:stroke;stroke:var(--panel);stroke-width:5px" }, t.name));
    }
    // scale bar: 20 km
    const sbx = 40, sby = 500;
    svg.append(h("svg:rect", { x: sbx, y: sby - 10, width: 10 * KS, height: 10, fill: "var(--text)" }), h("svg:rect", { x: sbx + 10 * KS, y: sby - 10, width: 10 * KS, height: 10, fill: "var(--panel)", stroke: "var(--text)", "stroke-width": 2 }));
    svg.append(h("svg:text", { x: sbx + 20 * KS + 10, y: sby }, "20 km  (1 cm = 10 km)"));
    svg.append(compass(610, 470, 26));
  }
  function draw() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["world", "island"][i] === s.mode)));
    worldCtl.style.display = s.mode === "world" ? "" : "none"; islandCtl.style.display = s.mode === "island" ? "" : "none";
    selA.value = s.a || ""; selB.value = s.b || "";
    svg.replaceChildren();
    if (s.mode === "world") drawWorld(); else drawIsland();
    const d = model.describe(s);
    if (s.mode === "world") {
      const tgt = s.target && PLACES.find((p) => p.name === s.target);
      read.replaceChildren(
        h("div", {}, h("b", {}, `${model.fmtLat(d.lat)}, ${model.fmtLon(d.lon)}`), `  ·  ${d.ns} and ${d.ew} hemispheres`),
        h("div", {}, `Under the crosshair: ${d.land}. Nearest listed city: ${d.nearest} (about ${Math.round(model.greatCircle(d.lat, d.lon, PLACES.find((p) => p.name === d.nearest).lat, PLACES.find((p) => p.name === d.nearest).lon)).toLocaleString("en")} km away).`),
        tgt ? h("div", {}, `Find ${tgt.name}: it is at ${model.fmtLat(tgt.lat)}, ${model.fmtLon(tgt.lon)}. Get within 3°.`) : h("div", { class: d.found.length ? "ok" : "" }, d.found.length ? `Found: ${d.found.join(", ")}.` : "Press Find a city for a coordinates challenge."),
      );
    } else {
      read.replaceChildren(d.distKm == null ? h("div", {}, "Choose two towns to measure the straight-line distance and the compass direction.")
        : h("div", {}, h("b", {}, `${s.a} → ${s.b}: `), `${(d.distKm / model.KM_PER_CM).toFixed(1)} cm on the map × 10 km per cm ≈ ${Math.round(d.distKm)} km, heading ${DIRNAME[d.dir]} (${d.dir}).`));
    }
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.describe(s) };
}

/* ---------- quiz ---------- */
const lt = (p) => `${model.fmtLat(p.lat)}, ${model.fmtLon(p.lon)}`;
function quiz(r) {
  const out = [];
  {
    const [p, ...others] = r.sample(PLACES, 4);
    out.push(mc(r, `Which city is at about **${lt(p)}**?`, p.name, others.map((o) => o.name),
      ["The first number is latitude: north or south of the Equator.", "The second number is longitude: east or west of the Prime Meridian."],
      [`${model.fmtLat(p.lat)} means ${p.lat >= 0 ? "north" : "south"} of the Equator; ${model.fmtLon(p.lon)} means ${p.lon >= 0 ? "east" : "west"} of the Prime Meridian.`, `That is ${p.name}.`], { name: p.name }));
  }
  {
    const p = r.pick(PLACES.filter((q) => q.lat !== 0 && q.lon !== 0)), [ns, ew] = model.hemispheres(p.lat, p.lon);
    const right = `${ns} and ${ew}`;
    out.push(mc(r, `${p.name} is at ${lt(p)}. Which hemispheres is it in?`, right, ["Northern and Eastern", "Northern and Western", "Southern and Eastern", "Southern and Western"],
      ["N or S tells you the Northern or Southern hemisphere.", "E or W tells you the Eastern or Western hemisphere."], [`${model.fmtLat(p.lat)} → ${ns}; ${model.fmtLon(p.lon)} → ${ew}.`, `So: ${right}.`], { name: p.name }));
  }
  {
    const k = r.pick([5, 10, 20, 25, 50, 100]), cm = r.int(2, 18) / 2, km = model.scaleDistance(cm, k);
    out.push({ q: `On a map, 1 cm stands for ${k} km. Two towns are ${cm} cm apart on the map. How far apart are they really?`, a: { kind: "num", value: km, unit: "km" }, unit: "km",
      hints: ["Each centimetre on the map is the same real distance.", `Multiply the map distance by ${k}.`], steps: [`$${cm} \\times ${k} = ${km}$`, `They are ${km} km apart.`], data: { k, cm } });
  }
  {
    let a, b, deg;
    for (let i = 0; i < 40; i++) {
      [a, b] = r.sample(TOWNS, 2).map((t) => t.name); deg = model.bearing(a, b);
      const off = Math.abs(((deg + 22.5) % 45) - 22.5); // distance from a pure direction
      if (off <= 12) break;
    }
    const dir = model.direction8(deg);
    out.push(mc(r, `On the island map, ${b} is in which direction from ${a}?`, DIRNAME[dir], r.shuffle(DIRS.filter((x) => x !== dir)).map((x) => DIRNAME[x]),
      ["North is at the top of the map, east is to the right.", `Imagine standing at ${a} and pointing at ${b}.`],
      [`${b} is ${Math.abs(model.town(b).y - model.town(a).y)} km ${model.town(b).y >= model.town(a).y ? "north" : "south"} and ${Math.abs(model.town(b).x - model.town(a).x)} km ${model.town(b).x >= model.town(a).x ? "east" : "west"} of ${a}.`, `The direction is ${DIRNAME[dir]}.`], { a, b }));
  }
  return out;
}

export default {
  id: ID, title: "Map explorer", area: "social", category: "geography",
  grades: ["2", "3", "4", "5", "6", "7", "8"], icon: "🧭",
  desc: "Read latitude and longitude on a simplified world map, then use a scale bar and compass on an invented island.",
  lesson: `# A grid for the whole Earth
Mapmakers wrap the Earth in an invisible grid. **Latitude** lines run east–west and measure how far north or south of the **Equator** (0°) a place is, up to 90° at each pole. **Longitude** lines run north–south and measure how far east or west of the **Prime Meridian** (0°) a place is, up to 180°.

A location is written latitude first: Cairo is at about 30°N, 31°E. The Equator splits the world into the Northern and Southern **hemispheres**; the Prime Meridian splits it into the Eastern and Western hemispheres.

# Try it
Move the crosshair with the N/E/S/W buttons or by tapping the map, and watch the readout. Press **Find a city** and steer to the coordinates you are given. (The coastlines here are rough sketches, made simple on purpose.)

# Scale and direction
Switch to the **island**. Its **scale bar** says how real distance shrinks onto paper: here 1 cm on the map stands for 10 km. Pick two towns to measure, and use the **compass rose** to name the direction: N, NE, E, SE, S, SW, W or NW.`,
  mount,
  challenges: [
    { text: "Move the crosshair into the **Southern** and **Eastern** hemispheres.", check: (s) => s.mode === "world" && s.lat < 0 && s.lon > 0, hint: "Go south past the Equator and east past the Prime Meridian (both red lines)." },
    { text: "Put the crosshair within 5° of **Tokyo** (36°N, 140°E).", check: (s) => s.mode === "world" && s.nearest === "Tokyo" && s.nearDeg <= 5, hint: "Tokyo is far east, a bit north of the Equator. Use the 10° step to travel fast." },
    { text: "Land on **Africa** south of the Equator.", check: (s) => s.mode === "world" && s.land === "Africa" && s.lat < 0, hint: "Africa straddles the Equator. Try about 15°S, 25°E." },
    { text: "On the island, measure from **Harbor Town** to **Pine Ridge**.", check: (s) => s.mode === "island" && [s.a, s.b].includes("Harbor Town") && [s.a, s.b].includes("Pine Ridge") && s.a !== s.b, hint: "Switch to the island, then choose the two towns in the From and To lists." },
    { text: "Find two island towns that are exactly **60 km** apart.", check: (s) => s.mode === "island" && s.distKm != null && Math.abs(s.distKm - 60) < 1e-9, hint: "Look for two towns on the same east–west line, 6 cm apart on the map." },
  ],
  quiz,
};
