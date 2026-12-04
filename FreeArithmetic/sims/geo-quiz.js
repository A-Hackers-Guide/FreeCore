// FreeArithmetic simulation: World map explorer quiz (continents, oceans, key lines, coordinates).
// The map is a hand-made, deliberately simplified set of polygons on an equirectangular grid
// (x = longitude, y = latitude), drawn for this app. Pure at import time (no DOM).
import { makeRng } from "../engine/rng.js";

/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 3)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;user-select:none}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select,${p}inp{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%;box-sizing:border-box}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

const SVGNS = "http://www.w3.org/2000/svg";
// h("div", attrs, ...kids); tag "svg:path" makes an SVG element.
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") { if (svg) e.setAttribute("class", v); else e.className = v; }
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  const K = {
    P, h, nextId,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}
/* ---- end sim kit ---- */

/* =========================== geo-quiz: data =========================== */
// Each region is a list of polygons; each polygon is [[longitude, latitude], ...] (south and west negative).
// Low point counts on purpose: these are stylised outlines, roughly true in position and size.
const CONTINENTS = {
  "North America": [
    [[-166, 66], [-140, 70], [-110, 72], [-95, 72], [-78, 64], [-62, 58], [-55, 51], [-66, 45], [-76, 37], [-81, 31], [-80, 25], [-83, 29], [-90, 30], [-97, 27], [-97, 20], [-88, 16], [-83, 10], [-78, 8], [-86, 12], [-94, 16], [-105, 20], [-112, 29], [-117, 32], [-124, 41], [-125, 49], [-137, 58], [-152, 59], [-166, 61]],
    [[-72, 78], [-58, 82], [-22, 82], [-20, 70], [-43, 60], [-52, 64], [-58, 75]], // Greenland
  ],
  "South America": [[[-78, 8], [-61, 11], [-51, 4], [-50, 0], [-35, -6], [-39, -22], [-48, -28], [-57, -36], [-63, -42], [-68, -55], [-74, -50], [-73, -37], [-71, -18], [-77, -12], [-81, -5], [-80, 1]]],
  Europe: [
    [[-10, 36], [-9, 43], [-1, 46], [-4, 48], [2, 51], [8, 54], [10, 58], [5, 62], [15, 69], [28, 71], [45, 68], [60, 69], [60, 50], [50, 45], [40, 42], [29, 41], [23, 37], [16, 38], [12, 44], [3, 43], [-5, 36]],
    [[-5, 50], [1, 51], [-2, 56], [-5, 58], [-6, 54]], // Great Britain
  ],
  Africa: [
    [[-17, 21], [-10, 30], [-6, 36], [10, 37], [20, 32], [32, 31], [34, 28], [43, 12], [51, 12], [40, -3], [40, -15], [33, -26], [20, -35], [18, -34.5], [17, -29], [12, -17], [13, -5], [9, 4], [-8, 4], [-17, 14]],
    [[44, -25], [48, -25], [50, -15], [49, -12], [44, -17]], // Madagascar
  ],
  Asia: [
    [[29, 41], [36, 36], [35, 30], [43, 13], [55, 22], [60, 25], [67, 24], [72, 19], [77, 8], [80, 15], [90, 22], [98, 16], [103, 1], [106, 10], [109, 21], [122, 30], [122, 40], [130, 43], [140, 52], [143, 60], [160, 60], [180, 66], [180, 72], [140, 73], [110, 77], [80, 73], [60, 69], [60, 50], [50, 45], [40, 42]],
    [[130, 31], [136, 34], [141, 35], [142, 40], [141, 45], [139, 40], [133, 35]], // Japan
    [[109, -3], [110, 2], [117, 7], [119, 1], [116, -4]], // Borneo (crosses the Equator)
    [[95, 5], [98, 4], [106, -6], [102, -5]], // Sumatra
  ],
  Australia: [[[114, -22], [122, -18], [130, -12], [136, -12], [142, -11], [146, -19], [153, -26], [151, -34], [147, -38], [140, -38], [131, -31], [115, -34]]],
  Antarctica: [[[-180, -72], [-120, -73], [-60, -64], [-20, -72], [30, -69], [90, -66], [150, -68], [180, -72], [180, -90], [-180, -90]]],
};
// Ocean regions are drawn under the land, so their edges may run across land.
const OCEANS = {
  "Arctic Ocean": [[[-180, 90], [180, 90], [180, 66], [-180, 66]]],
  "Southern Ocean": [[[-180, -60], [180, -60], [180, -90], [-180, -90]]],
  "Indian Ocean": [[[20, 30], [60, 30], [95, 22], [100, 16], [101, 8], [98, 8], [105, -6], [125, -10], [130, -20], [147, -38], [147, -60], [20, -60]]],
  "Atlantic Ocean": [[[-95, 66], [20, 66], [30, 48], [42, 45], [37, 36], [36, 29], [20, 29], [20, -60], [-67, -60], [-70, -30], [-75, -5], [-79, 8], [-90, 16], [-98, 20], [-98, 30], [-85, 45]]],
  "Pacific Ocean": [
    [[147, 66], [180, 66], [180, -60], [147, -60], [147, -38], [130, -20], [125, -10], [105, -6], [98, 8], [110, 25], [120, 45], [140, 60]],
    [[-180, 66], [-120, 66], [-98, 30], [-98, 20], [-90, 16], [-79, 8], [-75, -5], [-70, -30], [-67, -60], [-180, -60]],
  ],
};
const CONT_NAMES = Object.keys(CONTINENTS);
const OCEAN_NAMES = Object.keys(OCEANS);
const REGION_NAMES = [...CONT_NAMES, ...OCEAN_NAMES];
// Label anchors [lon, lat] for each region.
const LABELS = {
  "North America": [-102, 47], "South America": [-60, -14], Europe: [22, 53], Africa: [20, 6], Asia: [95, 50], Australia: [134, -26], Antarctica: [0, -80],
  "Arctic Ocean": [0, 78], "Southern Ocean": [-100, -64], "Indian Ocean": [78, -22], "Atlantic Ocean": [-35, 15], "Pacific Ocean": [-140, 5],
};
// Points that sit clearly inside one region of this simplified map, used by the coordinate questions.
const POINTS = [
  { lat: 0, lon: 20, ans: "Africa" }, { lat: 15, lon: 20, ans: "Africa" }, { lat: -20, lon: 25, ans: "Africa" },
  { lat: -10, lon: -55, ans: "South America" }, { lat: -20, lon: -60, ans: "South America" },
  { lat: 40, lon: -100, ans: "North America" }, { lat: 60, lon: -110, ans: "North America" },
  { lat: 50, lon: 10, ans: "Europe" }, { lat: 60, lon: 15, ans: "Europe" },
  { lat: 30, lon: 80, ans: "Asia" }, { lat: 60, lon: 100, ans: "Asia" }, { lat: 40, lon: 110, ans: "Asia" },
  { lat: -25, lon: 135, ans: "Australia" }, { lat: -30, lon: 120, ans: "Australia" },
  { lat: -80, lon: 0, ans: "Antarctica" }, { lat: -75, lon: 100, ans: "Antarctica" },
  { lat: 0, lon: -140, ans: "Pacific Ocean" }, { lat: -30, lon: -120, ans: "Pacific Ocean" }, { lat: 10, lon: 160, ans: "Pacific Ocean" },
  { lat: 0, lon: -25, ans: "Atlantic Ocean" }, { lat: 30, lon: -40, ans: "Atlantic Ocean" }, { lat: -30, lon: -15, ans: "Atlantic Ocean" },
  { lat: -20, lon: 70, ans: "Indian Ocean" }, { lat: -10, lon: 90, ans: "Indian Ocean" },
  { lat: 85, lon: 0, ans: "Arctic Ocean" }, { lat: 80, lon: 150, ans: "Arctic Ocean" },
  { lat: -65, lon: -150, ans: "Southern Ocean" }, { lat: -62, lon: 60, ans: "Southern Ocean" },
];
// Key lines of latitude/longitude. The tropics sit at about 23.44° and the polar circles at about 66.56° (textbooks round to 23.5° and 66.5°).
const LINES = [
  { id: "equator", name: "Equator", kind: "lat", value: 0, label: "0°" },
  { id: "cancer", name: "Tropic of Cancer", kind: "lat", value: 23.44, label: "about 23.5°N" },
  { id: "capricorn", name: "Tropic of Capricorn", kind: "lat", value: -23.44, label: "about 23.5°S" },
  { id: "arctic", name: "Arctic Circle", kind: "lat", value: 66.56, label: "about 66.5°N" },
  { id: "antarctic", name: "Antarctic Circle", kind: "lat", value: -66.56, label: "about 66.5°S" },
  { id: "prime", name: "Prime Meridian", kind: "lon", value: 0, label: "0°" },
];
const OCEAN_FACTS = [
  { q: "Which ocean lies between Africa and Australia?", a: "Indian Ocean" },
  { q: "Which ocean separates the Americas from Europe and Africa?", a: "Atlantic Ocean" },
  { q: "Which is the largest and deepest ocean, between Asia and the Americas?", a: "Pacific Ocean" },
  { q: "Which ocean surrounds Antarctica?", a: "Southern Ocean" },
  { q: "Which ocean surrounds the North Pole?", a: "Arctic Ocean" },
];

/* =========================== geo-quiz: pure model =========================== */
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const inRegion = (lon, lat, polys) => polys.some((p) => inPoly(lon, lat, p));
const isOcean = (name) => OCEAN_NAMES.includes(name);
function regionAt(lat, lon) {
  lat = clamp(lat, -89.99, 89.99); lon = clamp(lon, -179.99, 179.99); // keep points off the map's outer edge
  for (const n of CONT_NAMES) if (inRegion(lon, lat, CONTINENTS[n])) return n;
  for (const n of ["Arctic Ocean", "Southern Ocean", "Indian Ocean", "Atlantic Ocean", "Pacific Ocean"]) if (inRegion(lon, lat, OCEANS[n])) return n;
  return "Pacific Ocean";
}
// Which continents a line of latitude (or longitude) passes over on this map, sampled every 0.5°.
function continentsOnLat(lat) {
  const s = new Set();
  for (let lon = -180; lon <= 180; lon += 0.5) { const r = regionAt(lat, lon); if (!isOcean(r)) s.add(r); }
  return [...s].sort();
}
function continentsOnLon(lon) {
  const s = new Set();
  for (let lat = -89.5; lat <= 89.5; lat += 0.5) { const r = regionAt(lat, lon); if (!isOcean(r)) s.add(r); }
  return [...s].sort();
}
const fmtLat = (lat) => (lat === 0 ? "0°" : `${Math.abs(lat)}°${lat > 0 ? "N" : "S"}`);
const fmtLon = (lon) => (lon === 0 || Math.abs(lon) === 180 ? `${Math.abs(lon)}°` : `${Math.abs(lon)}°${lon > 0 ? "E" : "W"}`);
const hemispheres = (lat, lon) => [lat > 0 ? "Northern" : lat < 0 ? "Southern" : "on the Equator", lon > 0 ? "Eastern" : lon < 0 ? "Western" : "on the Prime Meridian"];
const hemiText = (lat, lon) => { const [a, b] = hemispheres(lat, lon); return `${a} and ${b}`; };
const project = (lat, lon, W = 720, H = 360) => [((lon + 180) / 360) * W, ((90 - lat) / 180) * H];

// One quiz question for a mode, from a seeded rng. Every mode returns { mode, prompt, answer, choices, ... }.
function question(r, mode) {
  const others = (ans, pool, n = 3) => r.sample(pool.filter((x) => x !== ans), n);
  const mk = (o) => ({ ...o, choices: r.shuffle([o.answer, ...o.wrong]) });
  if (mode === "find") {
    const t = r.pick(REGION_NAMES);
    return { mode, target: t, answer: t, prompt: `Tap the **${t}** on the map.`, choices: [] };
  }
  if (mode === "name") {
    const t = r.pick(REGION_NAMES), pool = isOcean(t) ? OCEAN_NAMES : CONT_NAMES;
    return mk({ mode, target: t, answer: t, prompt: `What is the name of the highlighted ${isOcean(t) ? "ocean" : "continent"}?`, wrong: others(t, pool) });
  }
  if (mode === "coords") {
    const p = r.pick(POINTS);
    const pool = isOcean(p.ans) ? [...OCEAN_NAMES, ...r.sample(CONT_NAMES, 1)] : [...CONT_NAMES, ...r.sample(OCEAN_NAMES, 1)];
    return mk({ mode, point: p, answer: p.ans, prompt: `Which continent or ocean is at **${fmtLat(p.lat)}, ${fmtLon(p.lon)}**?`, wrong: others(p.ans, pool) });
  }
  // lines & hemispheres
  const kind = r.int(0, 6);
  if (kind === 0) {
    const L = r.pick(LINES);
    return mk({ mode, line: L.id, answer: L.name, prompt: L.kind === "lon" ? "Which line is at **0° longitude**, running from pole to pole through Greenwich?" : `Which line of latitude is at **${L.label}**?`, wrong: others(L.name, LINES.map((x) => x.name)) });
  }
  if (kind === 1) {
    const L = r.pick(LINES.filter((x) => x.kind === "lat" && x.value !== 0));
    return mk({ mode, line: L.id, answer: L.label, prompt: `About where is the **${L.name}**?`, wrong: others(L.label, LINES.filter((x) => x.kind === "lat").map((x) => x.label)) });
  }
  if (kind === 2) {
    const p = r.pick(POINTS.filter((q) => q.lat !== 0 && q.lon !== 0));
    const all = ["Northern and Eastern", "Northern and Western", "Southern and Eastern", "Southern and Western"];
    const ans = hemiText(p.lat, p.lon);
    return mk({ mode, point: p, answer: ans, prompt: `A place at **${fmtLat(p.lat)}, ${fmtLon(p.lon)}** is in which hemispheres?`, wrong: others(ans, all) });
  }
  if (kind === 3) {
    const yes = continentsOnLat(0), ans = r.pick(yes);
    return mk({ mode, line: "equator", answer: ans, prompt: "Which of these continents does the **Equator** cross?", wrong: others(ans, CONT_NAMES.filter((c) => !yes.includes(c))) });
  }
  if (kind === 4) {
    const yes = continentsOnLon(0), ans = r.pick(yes);
    return mk({ mode, line: "prime", answer: ans, prompt: "Which of these continents does the **Prime Meridian** cross?", wrong: others(ans, CONT_NAMES.filter((c) => !yes.includes(c))) });
  }
  if (kind === 5) {
    return mk({ mode, answer: "Africa", prompt: "Which continent do **both** the Equator and the Prime Meridian cross?", wrong: ["South America", "Europe", "Asia"] });
  }
  const f = r.pick(OCEAN_FACTS);
  return mk({ mode, answer: f.a, prompt: f.q, wrong: others(f.a, OCEAN_NAMES) });
}

export const model = {
  CONTINENTS, OCEANS, CONT_NAMES, OCEAN_NAMES, REGION_NAMES, LABELS, POINTS, LINES, OCEAN_FACTS,
  inPoly, regionAt, isOcean, continentsOnLat, continentsOnLon, fmtLat, fmtLon, hemispheres, hemiText, project, question,
  // Learner answer to a question -> was it right?
  isRight: (q, ans) => !!q && ans === q.answer,
  // Apply an answer to the state (pure: returns a new state).
  answer(S, q, ans) {
    const ok = model.isRight(q, ans);
    const correct = { ...S.correct };
    if (ok) correct[q.mode] = (correct[q.mode] || 0) + 1;
    const streak = ok ? S.streak + 1 : 0;
    const oceans = ok && q.target && isOcean(q.target) && !S.oceans.includes(q.target) ? [...S.oceans, q.target].sort() : S.oceans.slice();
    return { ...S, correct, oceans, streak, best: Math.max(S.best, streak), score: S.score + (ok ? 1 : 0), tries: S.tries + 1, last: ok };
  },
  initialState: () => ({ mode: "find", score: 0, tries: 0, streak: 0, best: 0, correct: { find: 0, name: 0, lines: 0, coords: 0 }, oceans: [], probe: { lat: 0, lon: 0 }, labels: false, last: null }),
  snapshot(S) {
    return { mode: S.mode, score: S.score, tries: S.tries, streak: S.streak, best: S.best, correct: { ...S.correct }, oceans: S.oceans.slice(),
      probe: { lat: S.probe.lat, lon: S.probe.lon, region: regionAt(S.probe.lat, S.probe.lon), hemispheres: hemispheres(S.probe.lat, S.probe.lon) },
      labels: !!S.labels, last: S.last };
  },
};

/* =========================== geo-quiz: sim =========================== */
const ID = "geo-quiz";
const LAND_COL = { "North America": "#f59e0b", "South America": "#22c55e", Europe: "#a855f7", Africa: "#ef4444", Asia: "#eab308", Australia: "#f97316", Antarctica: "#94a3b8" };
const MODES = [["find", "Find it"], ["name", "Name it"], ["lines", "Lines & hemispheres"], ["coords", "Coordinates"]];
const pathOf = (polys) => polys.map((p) => "M" + p.map(([lon, lat]) => project(lat, lon).map((v) => round(v, 1)).join(",")).join("L") + "Z").join("");

export default {
  id: ID,
  title: "World map explorer quiz",
  area: "social",
  category: "geography",
  grades: ["k", "1", "2", "3", "4", "5", "6", "7", "8"],
  icon: "🗺️",
  desc: "Find and name the seven continents and five oceans, then use the Equator, tropics, Prime Meridian and latitude–longitude to pinpoint places.",
  topics: ["continents", "oceans", "world map", "seven continents", "five oceans", "equator", "prime meridian", "hemispheres", "latitude and longitude", "tropic of cancer", "tropic of capricorn", "map skills"],
  lesson: `# Seven continents, five oceans
Earth's land is grouped into seven **continents**: Asia (the largest), Africa, North America, South America, Antarctica, Europe and Australia (the smallest). The connected salt water is split into five **oceans**: the Pacific (the largest), Atlantic, Indian, Southern (around Antarctica) and Arctic (around the North Pole).

# Lines that help us find places
The **Equator** circles the middle of Earth at 0° latitude and splits it into the **Northern** and **Southern Hemispheres**. The **Prime Meridian** runs from pole to pole through Greenwich in England at 0° longitude and splits Earth into the **Western** and **Eastern Hemispheres**. The **Tropic of Cancer** (about 23.5°N) and **Tropic of Capricorn** (about 23.5°S) mark the edges of the tropics, where the Sun can be straight overhead; the **Arctic** and **Antarctic Circles** sit at about 66.5°.

**Latitude** says how far north or south a place is; **longitude** says how far east or west. A place at 0°, 20°E is on the Equator, 20° east of the Prime Meridian: that is in the middle of Africa.

# What to try
Pick a mode. **Find it** asks you to tap a region (or Tab to it and press Enter). **Name it** highlights one for you to name. **Lines & hemispheres** asks about the special lines, and **Coordinates** gives you a latitude and longitude to look up using the grid. Use the **probe** sliders to explore any point. This map is a simplified drawing, so coastlines are only roughly right.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-map{display:block;width:100%;height:auto}
.sim-${ID}-sea{fill:#38bdf8;fill-opacity:.18;stroke:#0284c7;stroke-opacity:.35;stroke-width:1;cursor:pointer}
.sim-${ID}-sea:hover,.sim-${ID}-sea:focus{fill-opacity:.36}
.sim-${ID}-land{stroke:#1f2937;stroke-opacity:.55;stroke-width:1;cursor:pointer;fill-opacity:.85}
.sim-${ID}-land:hover,.sim-${ID}-land:focus{fill-opacity:1;stroke-width:2}
.sim-${ID}-hi{stroke:var(--accent)!important;stroke-width:4!important;stroke-opacity:1!important;fill-opacity:1}
.sim-${ID}-ok{stroke:#16a34a!important;stroke-width:4!important;stroke-opacity:1!important}
.sim-${ID}-bad{stroke:#dc2626!important;stroke-width:4!important;stroke-opacity:1!important}
.sim-${ID}-grid{stroke:var(--muted);stroke-opacity:.35;stroke-width:.6;pointer-events:none}
.sim-${ID}-gl{fill:var(--muted);font:10px system-ui,sans-serif;pointer-events:none}
.sim-${ID}-line{stroke-width:1.6;stroke-dasharray:6 4;pointer-events:none}
.sim-${ID}-lab{fill:var(--text);font:700 12px system-ui,sans-serif;paint-order:stroke;stroke:var(--panel);stroke-width:3px;pointer-events:none}
.sim-${ID}-q{font-size:1.1em;font-weight:600;min-height:1.5em}
.sim-${ID}-list{display:flex;flex-wrap:wrap;gap:4px}
.sim-${ID}-list button{font-size:.85em;min-height:34px;padding:4px 10px}
`;
    const K = makeKit(ID, root, ctx, extra);
    let S = model.initialState();
    const rng = makeRng((Math.random() * 4294967296) >>> 0);
    let q = null, answered = false, picked = null;

    const svg = h("svg:svg", { class: K.P + "map", viewBox: "0 0 720 360", role: "group", "aria-label": "Simplified world map. Each continent and ocean is a button." });
    const view = h("div", { class: K.P + "view" }, svg);
    const regionEls = {};
    function regionEl(name, cls, fill) {
      const el = h("svg:path", { d: pathOf((CONTINENTS[name] || OCEANS[name])), class: K.P + cls, tabindex: "0", role: "button", "aria-label": name, fill: fill || null });
      el.addEventListener("click", () => choose(name, "map"));
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(name, "map"); } });
      regionEls[name] = el;
      return el;
    }
    const gGrid = h("svg:g", null), gSea = h("svg:g", null), gLand = h("svg:g", null), gLines = h("svg:g", null), gLab = h("svg:g", null), gMark = h("svg:g", null);
    for (let lon = -150; lon <= 150; lon += 30) { const [x] = project(0, lon); gGrid.append(h("svg:line", { x1: x, y1: 0, x2: x, y2: 360, class: K.P + "grid" }), h("svg:text", { x: x + 2, y: 354, class: K.P + "gl", text: fmtLon(lon) })); }
    for (let lat = -60; lat <= 60; lat += 30) { const [, y] = project(lat, 0); gGrid.append(h("svg:line", { x1: 0, y1: y, x2: 720, y2: y, class: K.P + "grid" }), h("svg:text", { x: 3, y: y - 2, class: K.P + "gl", text: fmtLat(lat) })); }
    OCEAN_NAMES.forEach((n) => gSea.append(regionEl(n, "sea")));
    CONT_NAMES.forEach((n) => gLand.append(regionEl(n, "land", LAND_COL[n])));
    const LCOL = { equator: "#dc2626", cancer: "#d97706", capricorn: "#d97706", arctic: "#2563eb", antarctic: "#2563eb", prime: "#16a34a" };
    for (const L of LINES) {
      if (L.kind === "lat") { const [, y] = project(L.value, 0); gLines.append(h("svg:line", { x1: 0, y1: y, x2: 720, y2: y, class: K.P + "line", stroke: LCOL[L.id] }), h("svg:text", { x: 716, y: y - 3, "text-anchor": "end", class: K.P + "lab", style: "font-size:10px", text: L.name })); }
      else { const [x] = project(0, L.value); gLines.append(h("svg:line", { x1: x, y1: 0, x2: x, y2: 360, class: K.P + "line", stroke: LCOL[L.id] }), h("svg:text", { x: x + 3, y: 14, class: K.P + "lab", style: "font-size:10px", text: L.name })); }
    }
    for (const n of REGION_NAMES) { const [x, y] = project(LABELS[n][1], LABELS[n][0]); gLab.append(h("svg:text", { x, y, "text-anchor": "middle", class: K.P + "lab", text: n })); }
    svg.append(gSea, gGrid, gLand, gLines, gLab, gMark);

    const qEl = h("div", { class: K.P + "q", "aria-live": "polite" });
    const choicesEl = h("div", { class: K.P + "btns" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const nextBtn = K.button("Next question", () => newQ());
    const list = h("div", { class: K.P + "list", role: "group", "aria-label": "Region list (keyboard alternative to the map)" },
      REGION_NAMES.map((n) => K.button(n, () => choose(n, "map"))));
    const listWrap = h("details", null, h("summary", { text: "List of regions (instead of the map)" }), list);

    const modeBtns = MODES.map(([m, t]) => K.button(t, () => { S = { ...S, mode: m }; newQ(); K.changed(); }));
    const labelsTog = K.toggle({ label: "Show labels", checked: false, onChange: (v) => { S = { ...S, labels: v }; draw(); } });
    const linesTog = K.toggle({ label: "Show key lines", checked: false, onChange: () => draw() });
    const latS = K.slider({ label: "Probe latitude", min: -90, max: 90, step: 5, value: 0, fmt: fmtLat, onInput: (v) => { S = { ...S, probe: { ...S.probe, lat: v } }; draw(); update(); } });
    const lonS = K.slider({ label: "Probe longitude", min: -180, max: 180, step: 5, value: 0, fmt: fmtLon, onInput: (v) => { S = { ...S, probe: { ...S.probe, lon: v } }; draw(); update(); } });
    const out = K.readouts([["score", "Mastery score"], ["streak", "Streak"], ["best", "Best streak"], ["oceans", "Oceans found"], ["here", "Probe is over"], ["hemi", "Probe hemispheres"]]);

    function newQ() {
      q = question(rng, S.mode); answered = false; picked = null;
      qEl.textContent = q.prompt.replace(/\*\*/g, "");
      msg.textContent = "";
      choicesEl.replaceChildren(...q.choices.map((c) => K.button(c, () => choose(c, "choice"))));
      nextBtn.disabled = true;
      draw(); update();
    }
    function choose(name, src) {
      if (!q || answered) return;
      // The map and the region list answer only in Find it / Coordinates; elsewhere use the answer buttons.
      if (src === "map" && !(S.mode === "find" || S.mode === "coords")) { msg.textContent = "Use the answer buttons below the map."; return; }
      answered = true; picked = name;
      S = model.answer(S, q, name);
      const ok = S.last;
      let why = "";
      if (q.point) why = q.mode === "coords" ? ` ${fmtLat(q.point.lat)}, ${fmtLon(q.point.lon)} is in ${/Ocean$/.test(q.answer) ? "the " : ""}${q.answer}.` : ` ${fmtLat(q.point.lat)}, ${fmtLon(q.point.lon)} is in the ${hemiText(q.point.lat, q.point.lon)} Hemispheres.`;
      msg.textContent = ok ? `✓ Correct!${why}` : `✗ Not quite: the answer is ${q.answer}.${why}`;
      K.say(ok ? "Correct" : "The answer is " + q.answer);
      [...choicesEl.children].forEach((b) => { b.disabled = true; if (b.textContent === q.answer) b.setAttribute("aria-pressed", "true"); });
      nextBtn.disabled = false;
      draw(); update(); K.changed();
      try { nextBtn.focus({ preventScroll: true }); } catch (e) { /* ok */ }
    }
    function draw() {
      for (const [n, el] of Object.entries(regionEls)) {
        el.classList.remove(K.P + "hi", K.P + "ok", K.P + "bad");
        el.setAttribute("aria-label", S.mode === "name" && !answered ? (q && n === q.target ? "highlighted region" : "map region") : n);
        if (!q) continue;
        if (q.mode === "name" && n === q.target) el.classList.add(K.P + "hi");
        if (answered && (q.mode === "find" || q.mode === "coords")) {
          if (n === q.answer) el.classList.add(K.P + "ok");
          else if (n === picked) el.classList.add(K.P + "bad");
        }
      }
      gLab.style.display = S.labels ? "" : "none";
      gLines.style.display = linesTog.get() || S.mode === "lines" ? "" : "none";
      gMark.replaceChildren();
      const [px, py] = project(S.probe.lat, S.probe.lon);
      gMark.append(h("svg:circle", { cx: px, cy: py, r: 6, fill: "none", stroke: "#db2777", "stroke-width": 3 }), h("svg:circle", { cx: px, cy: py, r: 1.8, fill: "#db2777" }));
      if (q && q.point && (answered || q.mode === "lines")) {
        const [x, y] = project(q.point.lat, q.point.lon);
        gMark.append(h("svg:path", { d: `M${x},${y}l-7,-14a8,8 0 1 1 14,0z`, fill: "#7c3aed", stroke: "#fff", "stroke-width": 1.5 }));
      }
      listWrap.style.display = S.mode === "find" || S.mode === "coords" ? "" : "none";
      modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(MODES[i][0] === S.mode)));
    }
    function update() {
      const st = model.snapshot(S);
      out.set("score", `${st.score} / ${st.tries}`);
      out.set("streak", String(st.streak));
      out.set("best", String(st.best));
      out.set("oceans", `${st.oceans.length} of 5`);
      out.set("here", st.probe.region);
      out.set("hemi", st.probe.hemispheres.join(" / "));
    }

    K.layout(
      [h("div", { class: K.P + "btns", role: "group", "aria-label": "Quiz mode" }, modeBtns), qEl, view, choicesEl, h("div", { class: K.P + "btns" }, nextBtn), msg, listWrap],
      [K.heading("Map"), labelsTog.el, linesTog.el, K.heading("Probe"), latS.el, lonS.el, out.el,
        h("p", { class: K.P + "note", text: "The probe is the pink ring. Grid lines are every 30°. Outlines are simplified, so coasts are only roughly right." })]
    );
    newQ();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Get **5** right in **Find it** mode.", check: (s) => s.correct.find >= 5, hint: "Read the name, then tap that shape. Turn on **Show labels** if you need help at first." },
    { text: "Reach a **streak of 5** correct answers in a row.", check: (s) => s.best >= 5, hint: "Take your time: a wrong answer sets the streak back to zero." },
    { text: "Correctly find or name **all five oceans**.", check: (s) => s.oceans.length === 5, hint: "Pacific, Atlantic, Indian, Southern and Arctic. Keep playing Find it or Name it until each ocean comes up." },
    { text: "Move the probe so it sits over **Australia**.", check: (s) => s.probe.region === "Australia", hint: "Australia is in the Southern and Eastern Hemispheres: try about 25°S, 135°E." },
    { text: "Answer **3** questions right in **Lines & hemispheres**.", check: (s) => s.correct.lines >= 3, hint: "The Equator is 0° latitude, the Prime Meridian is 0° longitude, and the tropics are about 23.5° from the Equator." },
    { text: "Answer **3** questions right in **Coordinates**.", check: (s) => s.correct.coords >= 3, hint: "Latitude first (N/S, up and down), then longitude (E/W, left and right). Use the grid lines every 30°." },
  ],

  quiz(r) {
    const out = [];
    const asP = (qq, hints, steps, data) => choiceP(r, { q: qq.prompt, correct: qq.answer, wrong: qq.choices.filter((c) => c !== qq.answer), hints, steps, data });
    const c = question(r, "coords");
    out.push(asP(c, ["Latitude tells you north or south of the Equator; longitude tells you east or west of the Prime Meridian.", "Picture the world map: 0° longitude runs through western Africa and Europe."],
      [`${fmtLat(c.point.lat)}, ${fmtLon(c.point.lon)} is in the ${hemiText(c.point.lat, c.point.lon).replace(/^on the /, "")} part of the map, inside ${c.answer}.`], { lat: c.point.lat, lon: c.point.lon, answer: c.answer }));
    const L = r.pick(LINES);
    const lq = L.kind === "lon" ? "Which line is at 0° longitude?" : `Which line of latitude is at ${L.label}?`;
    out.push(choiceP(r, { q: lq, correct: L.name, wrong: r.shuffle(LINES.filter((x) => x.id !== L.id).map((x) => x.name)),
      hints: ["Latitude lines run east–west; the Prime Meridian is a line of longitude.", "The tropics are near 23.5°; the polar circles are near 66.5°."], steps: [`The ${L.name} is at ${L.label}.`], data: { line: L.id } }));
    const p = r.pick(POINTS.filter((x) => x.lat !== 0 && x.lon !== 0));
    const hAns = hemiText(p.lat, p.lon);
    out.push(choiceP(r, { q: `A place at ${fmtLat(p.lat)}, ${fmtLon(p.lon)} is in which hemispheres?`, correct: hAns, wrong: ["Northern and Eastern", "Northern and Western", "Southern and Eastern", "Southern and Western"],
      hints: ["N latitude = Northern, S = Southern.", "E longitude = Eastern, W = Western."], steps: [`${fmtLat(p.lat)} → ${hemispheres(p.lat, p.lon)[0]}; ${fmtLon(p.lon)} → ${hemispheres(p.lat, p.lon)[1]}.`], data: { lat: p.lat, lon: p.lon } }));
    const f = r.pick(OCEAN_FACTS);
    out.push(choiceP(r, { q: f.q, correct: f.a, wrong: r.shuffle(OCEAN_NAMES.filter((x) => x !== f.a)), hints: ["There are five oceans: Pacific, Atlantic, Indian, Southern and Arctic."], steps: [`The answer is the ${f.a}.`], data: { ocean: f.a } }));
    const which = r.int(0, 2);
    if (which === 0) {
      const yes = continentsOnLat(0), ans = r.pick(yes);
      out.push(choiceP(r, { q: "Which of these continents does the Equator cross?", correct: ans, wrong: r.shuffle(CONT_NAMES.filter((x) => !yes.includes(x))), hints: ["The Equator runs through the middle of Africa, northern South America and the islands of South-East Asia."], steps: [`The Equator crosses ${yes.join(", ")}; it crosses ${ans}.`], data: { line: "equator", ans } }));
    } else if (which === 1) {
      const yes = continentsOnLon(0), ans = r.pick(yes);
      out.push(choiceP(r, { q: "Which of these continents does the Prime Meridian cross?", correct: ans, wrong: r.shuffle(CONT_NAMES.filter((x) => !yes.includes(x))), hints: ["The Prime Meridian passes through Greenwich, London, then down through western Africa to the South Pole."], steps: [`The Prime Meridian crosses ${yes.join(", ")}; it crosses ${ans}.`], data: { line: "prime", ans } }));
    } else {
      const big = r.chance(0.5);
      out.push(choiceP(r, { q: `Which is the ${big ? "largest" : "smallest"} continent?`, correct: big ? "Asia" : "Australia", wrong: big ? ["Africa", "North America", "Antarctica"] : ["Europe", "Antarctica", "South America"],
        hints: [big ? "It holds China, India and most of Russia." : "It is a continent and a single country."], steps: [big ? "Asia is the largest continent by land and by people." : "Australia is the smallest continent."], data: { big } }));
    }
    return out;
  },
};
