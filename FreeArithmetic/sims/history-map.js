// FreeArithmetic simulation: Map through time (a schematic world map with an era slider; see which
// civilizations, empires and big events existed together, order them, and count years across BCE/CE).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng } from "../engine/rng.js";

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

/* ---------- data ----------
   Years: negative = BCE, positive = CE (there is no year 0). approx: true marks dates historians give
   only roughly ("about"). kind: civ (civilization / state / empire), event, route. lon/lat place the dot. */
const I = (id, name, from, to, approx, lon, lat, kind, caption) => ({ id, name, from, to, approx, lon, lat, kind, caption });
const ITEMS = [
  I("egypt", "Ancient Egypt", -3100, -30, true, 31, 26, "civ", "Kingdoms of pharaohs along the Nile built pyramids and temples, kept records in hieroglyphs and at times sent armies into Nubia and the Levant."),
  I("mesopotamia", "Mesopotamia", -3500, -539, true, 45, 32, "civ", "Cities of Sumer, Akkad, Babylon and Assyria between the Tigris and Euphrates developed cuneiform writing and law codes, and rival kingdoms fought for control of the region."),
  I("indus", "Indus Valley cities", -2600, -1900, true, 69, 27, "civ", "Planned cities such as Harappa and Mohenjo-daro had grid streets, drains and standard weights; their script has not yet been deciphered."),
  I("shang", "Shang China", -1600, -1046, true, 114, 35, "civ", "Shang kings ruled along the Yellow River, cast bronze vessels and wrote on oracle bones, the oldest known Chinese writing."),
  I("greece", "Ancient Greece", -800, -146, true, 22, 39, "civ", "Greek city-states such as Athens and Sparta produced drama, philosophy and early democracy, founded colonies around the Mediterranean and often fought one another."),
  I("persia", "Persian (Achaemenid) Empire", -550, -330, false, 53, 30, "civ", "Founded by Cyrus the Great through conquest, it linked lands from Egypt to the Indus with royal roads and local governors, until Alexander of Macedon conquered it."),
  I("rome", "Rome", -509, 476, false, 12, 42, "civ", "Rome grew from a republic into an empire that conquered the Mediterranean world, building roads, aqueducts and a body of law; the western empire ended in 476 CE."),
  I("maurya", "Maurya Empire", -322, -185, true, 85, 25, "civ", "The first empire to unite most of the Indian subcontinent; Emperor Ashoka expanded it by war, then promoted Buddhist ideas and carved edicts on pillars."),
  I("han", "Han dynasty", -206, 220, false, 108, 34, "civ", "Han China expanded its borders by war and diplomacy, used exams and officials to govern, improved papermaking and traded along the Silk Road."),
  I("silkroad", "Silk Road trade routes", -130, 1450, true, 75, 41, "route", "Networks of overland routes carried silk, spices, ideas and religions between China, Central Asia, Persia and the Mediterranean."),
  I("aksum", "Kingdom of Aksum", 100, 940, true, 39, 14, "civ", "A trading kingdom in the Horn of Africa that minted coins, raised tall stone stelae and adopted Christianity in the 300s."),
  I("gupta", "Gupta Empire", 320, 550, true, 81, 24, "civ", "Gupta rulers in northern India, who expanded by conquest and alliance, presided over advances in mathematics, astronomy and literature."),
  I("maya", "Classic Maya cities", 250, 900, true, -89, 17, "civ", "Maya city-states such as Tikal built stepped pyramids, used a written script and precise calendars, and often waged war on rival cities."),
  I("byzantine", "Byzantine Empire", 330, 1453, false, 30, 40, "civ", "The eastern Roman Empire, ruled from Constantinople, preserved Roman law and Greek learning and fought many wars on its borders until the Ottomans took the city."),
  I("abbasid", "Abbasid Caliphate", 750, 1258, false, 44, 33, "civ", "Ruled from Baghdad after overthrowing the Umayyads, its scholars translated and extended works on medicine, algebra and astronomy until Mongol forces sacked the city."),
  I("khmer", "Khmer Empire", 802, 1431, true, 104, 13, "civ", "Khmer kings in Southeast Asia built vast reservoirs and temple cities such as Angkor, and expanded through wars with their neighbours."),
  I("mongol", "Mongol Empire", 1206, 1368, false, 103, 47, "civ", "Genghis Khan and his successors conquered the largest connected land empire in history, causing great destruction, and also protected trade and travel across Eurasia."),
  I("mali", "Mali Empire", 1235, 1600, true, -5, 15, "civ", "A West African empire enriched by gold and salt trade; Timbuktu became a centre of Islamic scholarship, and its rulers expanded the realm by conquest."),
  I("ottoman", "Ottoman Empire", 1299, 1922, false, 33, 39, "civ", "Beginning in Anatolia, Ottoman sultans conquered lands in three continents, ruled many peoples and religions, and built great mosques and cities."),
  I("aztec", "Aztec Empire", 1428, 1521, false, -99, 19, "civ", "The Mexica of Tenochtitlan and their allies collected tribute from conquered city-states and built a great island capital, until Spanish forces and Indigenous allies defeated them."),
  I("inca", "Inca Empire", 1438, 1533, true, -72, -14, "civ", "From Cusco the Inca conquered an Andean empire linked by thousands of kilometres of roads and record-keeping knotted cords, until Spanish invaders overthrew it."),
  I("explore", "Ocean voyages of exploration", 1488, 1600, true, -30, 15, "route", "Sailors from Portugal, Spain and other states reached new sea routes around Africa, to the Americas and around the world, opening trade, colonization and conquest."),
  I("mughal", "Mughal Empire", 1526, 1857, false, 77, 28, "civ", "Mughal emperors conquered most of South Asia, governed a diverse population and built monuments such as the Taj Mahal."),
  I("industry", "Industrial Revolution", 1760, 1900, true, -2, 53, "event", "Starting in Britain, steam power, factories and railways changed how goods were made and where people lived and worked."),
  I("ww1", "World War I", 1914, 1918, false, 5, 49, "event", "A war centred on Europe and fought by alliances of empires and nations; millions of soldiers and civilians died."),
  I("ww2", "World War II", 1939, 1945, false, 18, 51, "event", "The most widespread war in history, fought in Europe, Asia, Africa and the oceans; tens of millions of people died."),
  I("decolonize", "Decolonization", 1945, 1975, true, 20, 4, "event", "Dozens of countries in Asia and Africa gained independence from European colonial rule, some through negotiation and some through armed struggle."),
];
// Era stops for the slider (each item is visible at one or more stops).
const STOPS = [-3000, -2500, -2000, -1500, -1200, -1000, -800, -500, -400, -300, -200, -100, 1, 100, 200, 300, 400, 500, 700, 800, 900, 1000, 1100,
  1200, 1300, 1400, 1450, 1500, 1550, 1600, 1700, 1800, 1850, 1900, 1916, 1942, 1960, 1980, 2000];
// exploration routes as [lon, lat] polylines
const ROUTES = [
  { name: "Columbus 1492", pts: [[-6, 37], [-16, 28], [-45, 25], [-75, 24]] },
  { name: "da Gama 1497-98", pts: [[-9, 38], [-20, 10], [-25, -20], [18, -36], [40, -15], [42, -3], [76, 11]] },
  { name: "Magellan-Elcano 1519-22", pts: [[-6, 37], [-30, 0], [-43, -24], [-68, -54], [-100, -30], [-150, -5], [124, 10]] },
];
// very rough, hand-drawn continent outlines [lon, lat] (schematic only, not to be used for real geography)
const LAND = [
  [[-165, 65], [-150, 71], [-120, 70], [-95, 70], [-80, 64], [-62, 58], [-55, 50], [-68, 44], [-76, 38], [-81, 31], [-80, 26], [-84, 30], [-90, 29], [-97, 27], [-97, 21], [-90, 21], [-87, 15], [-83, 10], [-78, 8], [-85, 12], [-95, 16], [-106, 23], [-112, 31], [-118, 34], [-123, 39], [-124, 46], [-131, 54], [-140, 59], [-152, 59], [-160, 56], [-165, 60]],
  [[-50, 62], [-40, 64], [-22, 70], [-18, 78], [-40, 78], [-65, 78], [-58, 72]],
  [[-78, 8], [-62, 11], [-51, 4], [-36, -5], [-39, -15], [-42, -23], [-50, -29], [-57, -36], [-63, -41], [-66, -48], [-69, -54], [-74, -50], [-72, -40], [-71, -30], [-71, -18], [-77, -12], [-81, -5], [-80, 1]],
  [[-9, 37], [-9, 43], [-1, 44], [-4, 48], [2, 50], [6, 53], [9, 57], [11, 55], [14, 56], [18, 60], [22, 65], [24, 70], [31, 70], [42, 67], [50, 68], [58, 68], [60, 55], [50, 46], [40, 46], [37, 47], [30, 46], [29, 41], [26, 40], [23, 36], [21, 39], [19, 42], [14, 45], [16, 41], [12, 38], [10, 44], [6, 43], [3, 43], [0, 39], [-5, 36]],
  [[26, 40], [36, 36], [35, 31], [33, 29], [43, 12], [52, 15], [58, 22], [62, 25], [67, 24], [70, 21], [73, 16], [77, 8], [80, 13], [81, 16], [87, 21], [92, 22], [94, 17], [98, 10], [101, 3], [104, 1], [103, 8], [106, 10], [109, 13], [108, 21], [115, 22], [121, 28], [122, 32], [120, 37], [122, 40], [126, 38], [129, 35], [129, 42], [135, 44], [141, 52], [136, 55], [143, 59], [156, 58], [162, 62], [178, 65], [180, 69], [160, 70], [140, 72], [113, 74], [100, 77], [80, 73], [68, 69], [58, 68], [60, 55], [50, 46], [40, 46], [37, 47], [30, 46], [29, 41]],
  [[-17, 15], [-17, 21], [-13, 28], [-6, 35], [10, 37], [11, 33], [20, 31], [25, 32], [32, 31], [34, 28], [38, 18], [43, 12], [51, 12], [48, 5], [41, -2], [40, -11], [36, -20], [33, -26], [28, -33], [20, -35], [18, -31], [13, -23], [12, -14], [13, -6], [9, -1], [9, 4], [4, 6], [-8, 4], [-13, 8]],
  [[114, -22], [122, -17], [130, -12], [136, -12], [137, -16], [141, -11], [146, -19], [153, -25], [153, -31], [150, -37], [144, -39], [138, -35], [131, -31], [124, -34], [115, -34]],
  [[-5, 50], [1, 51], [0, 53], [-2, 57], [-5, 58], [-6, 55], [-3, 54]],
  [[130, 31], [134, 34], [140, 35], [141, 40], [142, 45], [139, 41], [135, 35]],
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  [[95, 5], [105, -6], [115, -8], [120, -9], [110, -3], [100, 0]],
  [[167, -46], [172, -41], [178, -38], [173, -35], [175, -41], [171, -44]],
  [[-180, -63], [180, -63], [180, -66], [-180, -66]],
];
// exact-dated moments for the "years between" questions
const MOMENTS = [
  ["Cyrus founds the Persian Empire", -550], ["the Roman Republic is founded (traditional date)", -509], ["Alexander conquers the Persian Empire", -330],
  ["the Han dynasty begins", -206], ["Rome destroys Carthage and conquers Greece", -146], ["the Han dynasty ends", 220], ["Constantinople is founded as a capital", 330],
  ["the western Roman Empire ends", 476], ["the Abbasid Caliphate begins", 750], ["Genghis Khan unites the Mongols", 1206], ["Mongol forces sack Baghdad", 1258],
  ["the Ottoman state is founded", 1299], ["the Aztec Triple Alliance forms", 1428], ["Constantinople falls to the Ottomans", 1453], ["Tenochtitlan falls", 1521],
];

/* ---------- model (pure) ---------- */
const byId = (id) => ITEMS.find((x) => x.id === id);
const fmtYear = (y) => (y < 0 ? `${-y} BCE` : `${y} CE`);
export const model = {
  ITEMS, STOPS, ROUTES, LAND, MOMENTS, byId, fmtYear,
  // years between two calendar years; there is no year 0 (1 BCE is followed by 1 CE)
  yearsBetween(y1, y2) { const a = Math.min(y1, y2), b = Math.max(y1, y2); return a < 0 && b > 0 ? b - a - 1 : b - a; },
  crossesZero: (y1, y2) => Math.min(y1, y2) < 0 && Math.max(y1, y2) > 0,
  existsAt: (it, y) => it.from <= y && y <= it.to,
  activeAt: (y) => ITEMS.filter((it) => it.from <= y && y <= it.to).map((it) => it.id),
  // overlap of two items: null if they never existed at the same time
  overlap(a, b) {
    const A = byId(a), B = byId(b);
    const lo = Math.max(A.from, B.from), hi = Math.min(A.to, B.to);
    return lo <= hi ? { from: lo, to: hi, years: model.yearsBetween(lo, hi) } : null;
  },
  dateRange: (it) => `${it.approx ? "about " : ""}${fmtYear(it.from)} to ${it.approx ? "about " : ""}${fmtYear(it.to)}`,
  sortByStart: (ids) => ids.slice().sort((a, b) => byId(a).from - byId(b).from),
  isOrdered: (ids) => ids.every((id, i) => i === 0 || byId(ids[i - 1]).from <= byId(id).from),
  project: (lon, lat) => [(lon + 180) * 2, (78 - lat) * 2],
  // Label boxes for the dots shown in one era: each label tries above, below, right, left,
  // then further out, and takes the first spot that hits no other label, no dot and stays
  // on the map (so neighbours like Egypt and Mesopotamia never overlap).
  labelBox: (name, x, y, anchor) => {
    const w = name.length * 6.6 + 4, h = 12;
    const x0 = anchor === "start" ? x : anchor === "end" ? x - w : x - w / 2;
    return { x0, x1: x0 + w, y0: y - h + 2, y1: y + 2 };
  },
  placeLabels(ids) {
    const pts = ids.map((id) => { const it = byId(id); const [x, y] = model.project(it.lon, it.lat); return { id, name: it.name, x, y }; });
    const dots = pts.map((p) => ({ x0: p.x - 8, x1: p.x + 8, y0: p.y - 8, y1: p.y + 8 }));
    const hit = (b, c) => b.x0 < c.x1 && c.x0 < b.x1 && b.y0 < c.y1 && c.y0 < b.y1;
    const placed = [];
    return pts.map((p) => {
      const mid = p.x < 60 ? "start" : p.x > 660 ? "end" : "middle";
      const tries = [[0, -11, mid], [0, 19, mid], [11, 4, "start"], [-11, 4, "end"], [0, -25, mid], [0, 33, mid], [11, -10, "start"], [-11, -10, "end"], [11, 18, "start"], [-11, 18, "end"]];
      let best = null;
      for (const [dx, dy, anchor] of tries) {
        const x = anchor === "middle" ? Math.max(4, Math.min(716, p.x + dx)) : p.x + dx, y = p.y + dy;
        const box = model.labelBox(p.name, x, y, anchor);
        const out = box.x0 < 0 || box.x1 > 720 || box.y0 < 0 || box.y1 > 268;
        const n = (out ? 10 : 0) + placed.filter((b) => hit(box, b)).length + dots.filter((d) => hit(box, d)).length;
        if (!best || n < best.n) best = { x, y, anchor, box, n };
        if (n === 0) break;
      }
      placed.push(best.box);
      return { id: p.id, x: best.x, y: best.y, anchor: best.anchor, box: best.box, clear: best.n === 0 };
    });
  },
  // a deck of n civilizations with distinct start years, never already in order
  makeDeck(r, n = 4) {
    const pool = ITEMS.filter((it) => it.kind === "civ").map((it) => it.id);
    let ids = r.sample(pool, n);
    for (let k = 0; k < 20 && new Set(ids.map((id) => byId(id).from)).size < n; k++) ids = r.sample(pool, n);
    if (model.isOrdered(ids)) [ids[0], ids[n - 1]] = [ids[n - 1], ids[0]];
    return ids;
  },
  // a "years between" question: two moments, always on opposite sides of year 1 when cross = true
  makeCalc(r, cross = true) {
    for (let k = 0; k < 50; k++) {
      const [a, b] = r.sample(MOMENTS, 2);
      if (a[1] === b[1]) continue;
      if (cross === model.crossesZero(a[1], b[1])) { const [p, q] = a[1] < b[1] ? [a, b] : [b, a]; return { a: p[0], ya: p[1], b: q[0], yb: q[1], answer: model.yearsBetween(p[1], q[1]) }; }
    }
    return { a: MOMENTS[3][0], ya: -206, b: MOMENTS[7][0], yb: 476, answer: 681 };
  },
  initialState: () => ({ stop: 0, selected: [], deck: model.makeDeck(makeRng(77)), orderChecked: false, ordersSolved: 0,
    calc: model.makeCalc(makeRng(5)), calcSeed: 5, calcResult: null, calcRight: 0, calcCrossRight: 0 }),
  setStop: (s, i) => ({ ...s, stop: Math.max(0, Math.min(STOPS.length - 1, Math.round(i))) }),
  // select an item (keeps the last two picks)
  select(s, id) {
    if (!byId(id)) return s;
    if (s.selected.includes(id)) return { ...s, selected: s.selected.filter((x) => x !== id) };
    return { ...s, selected: [...s.selected, id].slice(-2) };
  },
  moveCard(s, i, d) {
    const j = i + d; if (j < 0 || j >= s.deck.length) return s;
    const deck = s.deck.slice(); [deck[i], deck[j]] = [deck[j], deck[i]];
    return { ...s, deck, orderChecked: false };
  },
  checkOrder: (s) => ({ ...s, orderChecked: true, ordersSolved: s.ordersSolved + (model.isOrdered(s.deck) ? 1 : 0) }),
  newDeck: (s, seed) => ({ ...s, deck: model.makeDeck(makeRng(seed)), orderChecked: false }),
  answerCalc(s, value) {
    const ok = Number(value) === s.calc.answer;
    const cross = model.crossesZero(s.calc.ya, s.calc.yb);
    return { ...s, calcResult: ok ? "right" : "wrong", calcRight: s.calcRight + (ok ? 1 : 0), calcCrossRight: s.calcCrossRight + (ok && cross ? 1 : 0) };
  },
  newCalc: (s, seed) => ({ ...s, calc: model.makeCalc(makeRng(seed), makeRng(seed + 1).chance(0.7)), calcSeed: seed, calcResult: null }),
  snapshot(s) {
    const year = STOPS[s.stop], [a, b] = s.selected;
    const ov = a && b ? model.overlap(a, b) : null;
    return { stop: s.stop, year, active: model.activeAt(year), selected: s.selected.slice(), overlap: a && b ? !!ov : null, overlapYears: ov ? ov.years : null,
      deck: s.deck.slice(), orderChecked: s.orderChecked, orderCorrect: s.orderChecked && model.isOrdered(s.deck), ordersSolved: s.ordersSolved,
      calcResult: s.calcResult, calcRight: s.calcRight, calcCrossRight: s.calcCrossRight };
  },
};

/* ---------- view ---------- */
const ID = "history-map";
const KCOL = { civ: "#f59e0b", event: "#ec4899", route: "#06b6d4" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;height:auto;display:block;border:1px solid var(--line);border-radius:12px;background:color-mix(in srgb,#0ea5e9 16%,var(--panel))}
.sim-${ID}-svg text{font:700 11px system-ui,sans-serif;fill:var(--text);paint-order:stroke;stroke:var(--panel);stroke-width:3px}
.sim-${ID}-svg .mk{cursor:pointer}
.sim-${ID}-ctl{display:grid;gap:6px;background:var(--panel-2);border-radius:12px;padding:10px}
.sim-${ID}-ctl input[type=range]{width:100%}
.sim-${ID}-year{font-size:1.4em;font-weight:800;color:var(--accent)}
.sim-${ID}-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-list{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.sim-${ID}-list button{width:100%;text-align:left;white-space:normal;display:flex;gap:8px;align-items:center}
.sim-${ID}-list button[aria-pressed="true"]{outline:3px solid var(--accent);background:color-mix(in srgb,var(--accent) 18%,var(--panel))}
.sim-${ID}-dot{flex:none;display:inline-block;width:12px;height:12px;border-radius:50%}
.sim-${ID}-card{display:grid;grid-template-columns:1fr auto;gap:6px;align-items:center;background:var(--panel);border:2px solid var(--line);border-radius:10px;padding:6px}
.sim-${ID}-card.ok{border-color:#10b981}.sim-${ID}-card.bad{border-color:#ef4444}
.sim-${ID}-read{background:var(--panel);border-radius:10px;padding:8px;line-height:1.5}
.sim-${ID}-read b{color:var(--accent)}
.sim-${ID}-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initialState();
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite" });
  const say = (t) => { live.textContent = t; };
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const seed = () => (Math.random() * 4294967296) >>> 0;
  const yearOut = h("span", { class: `sim-${ID}-year` });
  const slider = h("input", { type: "range", min: 0, max: STOPS.length - 1, step: 1, value: 0, "aria-label": "Era (year)", id: `sim-${ID}-era` });
  slider.addEventListener("input", () => { s = model.setStop(s, +slider.value); changed(); announceEra(); });
  const stepEra = (d) => () => { s = model.setStop(s, s.stop + d); changed(); announceEra(); };
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 720 290", role: "img", "aria-label": "World map" });
  const shownList = h("ul", { class: `sim-${ID}-list`, "aria-label": "Shown in this era" });
  const otherList = h("ul", { class: `sim-${ID}-list`, "aria-label": "Other times" });
  const selRead = h("div", { class: `sim-${ID}-read` });
  const deckEl = h("ol", { class: `sim-${ID}-list`, "aria-label": "Civilizations to order, earliest start first" });
  const orderRead = h("div", { class: `sim-${ID}-read` });
  const calcQ = h("div", { class: `sim-${ID}-read` });
  const calcIn = h("input", { class: "input sm", type: "number", inputmode: "numeric", min: 0, step: 1, "aria-label": "Your answer in years", style: "width:8em" });
  const calcRead = h("div", { class: `sim-${ID}-read` });
  const calcBtn = B("Check answer", () => { if (calcIn.value === "") { calcRead.textContent = "Type a number of years first."; return; } s = model.answerCalc(s, calcIn.value); changed();
    const ok = s.calcResult === "right"; say(ok ? "Correct!" : "Not quite. Try again."); }, null, "btn sm primary");
  calcIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); calcBtn.click(); } });

  root.append(h("div", { class: `sim-${ID}-wrap` },
    h("div", { class: `sim-${ID}-ctl` },
      h("label", { for: `sim-${ID}-era` }, "Era: ", yearOut),
      slider,
      h("div", { class: `sim-${ID}-row` }, B("◀ Earlier", stepEra(-1), "Earlier era"), B("Later ▶", stepEra(1), "Later era"),
        h("span", { class: "small muted" }, "Dots: ", h("span", { class: `sim-${ID}-dot`, style: `background:${KCOL.civ}` }), " civilization or empire  ",
          h("span", { class: `sim-${ID}-dot`, style: `background:${KCOL.event}` }), " event  ", h("span", { class: `sim-${ID}-dot`, style: `background:${KCOL.route}` }), " trade or travel routes"))),
    svg,
    h("div", { class: `sim-${ID}-grid` },
      h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Markers: pick two to compare"),
        h("div", { class: "small muted" }, "Shown in this era"), shownList, selRead,
        h("details", {}, h("summary", {}, "Other times (not on the map now)"), otherList)),
      h("div", { class: `sim-${ID}-box` }, h("h4", {}, "Order by start date"),
        h("div", { class: "small muted" }, "Move the earliest civilization to the top with the arrows, then check."), deckEl,
        h("div", { class: `sim-${ID}-row` }, B("Check order", () => { s = model.checkOrder(s); changed(); say(model.snapshot(s).orderCorrect ? "In order!" : "Not in order yet."); }, null, "btn sm primary"),
          B("New set", () => { s = model.newDeck(s, seed()); changed(); say("New set of civilizations."); })), orderRead),
      h("div", { class: `sim-${ID}-box` }, h("h4", {}, "How many years between?"), calcQ,
        h("div", { class: `sim-${ID}-row` }, calcIn, calcBtn, B("New question", () => { s = model.newCalc(s, seed()); calcIn.value = ""; changed(); say("New question."); })), calcRead)),
    h("p", { class: "small muted" }, "A simplified schematic map: dots show roughly where each civilization or event was centred, not its borders. \"About\" marks dates that historians can give only roughly."),
    live));

  function announceEra() {
    const d = model.snapshot(s);
    say(`${fmtYear(d.year)}: ${d.active.length ? d.active.map((id) => byId(id).name).join(", ") : "no markers"}.`);
  }
  const itemBtn = (it) => h("li", {}, h("button", { class: "btn sm", type: "button", "aria-pressed": String(s.selected.includes(it.id)),
    onclick: () => { s = model.select(s, it.id); changed(); const d = model.snapshot(s); say(d.overlap == null ? `${it.name} ${s.selected.includes(it.id) ? "selected" : "unselected"}.` : selText(d)); } },
  h("span", { class: `sim-${ID}-dot`, style: `background:${KCOL[it.kind]}`, "aria-hidden": "true" }), h("span", {}, h("b", {}, it.name), ` (${model.dateRange(it)})`)));
  function selText(d) {
    const [a, b] = d.selected.map(byId);
    if (!a || !b) return "";
    const ov = model.overlap(a.id, b.id);
    return ov ? `${a.name} and ${b.name} existed at the same time, from ${fmtYear(ov.from)} to ${fmtYear(ov.to)}, about ${ov.years} years.`
      : `${a.name} and ${b.name} did not exist at the same time.`;
  }
  function draw() {
    const d = model.snapshot(s), year = d.year;
    slider.value = String(s.stop);
    slider.setAttribute("aria-valuetext", fmtYear(year));
    yearOut.textContent = fmtYear(year);
    // map
    const P = model.project;
    const kids = LAND.map((poly) => h("svg:polygon", { points: poly.map(([lo, la]) => P(lo, la).join(",")).join(" "), fill: "color-mix(in srgb,#84cc16 55%,var(--panel))", stroke: "var(--line)", "stroke-width": 1 }));
    if (d.active.includes("explore")) for (const rt of ROUTES) kids.push(h("svg:polyline", { points: rt.pts.map(([lo, la]) => P(lo, la).join(",")).join(" "), fill: "none", stroke: KCOL.route, "stroke-width": 2.5, "stroke-dasharray": "6 4" }));
    if (d.active.includes("silkroad")) kids.push(h("svg:polyline", { points: [[109, 34], [94, 40], [75, 40], [60, 38], [44, 35], [36, 34]].map(([lo, la]) => P(lo, la).join(",")).join(" "), fill: "none", stroke: KCOL.route, "stroke-width": 2.5, "stroke-dasharray": "2 4" }));
    const labels = model.placeLabels(d.active);
    d.active.forEach((id, k) => {
      const it = byId(id), [x, y] = P(it.lon, it.lat), sel = s.selected.includes(id), L = labels[k];
      const g = h("svg:g", { class: "mk", onclick: () => { s = model.select(s, id); changed(); } },
        h("svg:circle", { cx: x, cy: y, r: sel ? 9 : 6, fill: KCOL[it.kind], stroke: sel ? "var(--text)" : "var(--panel)", "stroke-width": sel ? 3 : 2 }),
        h("svg:text", { x: L.x, y: L.y, "text-anchor": L.anchor }, it.name));
      kids.push(g);
    });
    kids.push(h("svg:text", { x: 10, y: 282, style: "font-size:16px" }, fmtYear(year)));
    svg.replaceChildren(...kids);
    svg.setAttribute("aria-label", `Schematic world map in ${fmtYear(year)}. ${d.active.length ? "Shown: " + d.active.map((id) => byId(id).name).join(", ") : "No markers shown"}.${d.active.includes("explore") ? " Dashed lines show ocean voyages." : ""}`);
    // lists
    shownList.replaceChildren(...(d.active.length ? d.active.map((id) => itemBtn(byId(id))) : [h("li", { class: "small muted" }, "Nothing marked in this era.")]));
    otherList.replaceChildren(...ITEMS.filter((it) => !d.active.includes(it.id)).map(itemBtn));
    const caps = s.selected.map(byId).map((it) => h("div", {}, h("b", {}, it.name + ": "), it.caption));
    selRead.replaceChildren(...caps, d.overlap == null ? h("div", { class: "small muted" }, s.selected.length ? "Pick one more marker to compare." : "Pick a marker to read about it.")
      : h("div", {}, h("b", {}, d.overlap ? "Same time! " : "Different times. "), selText(d)));
    // order deck
    deckEl.replaceChildren(...s.deck.map((id, i) => {
      const it = byId(id), ok = s.orderChecked ? (model.sortByStart(s.deck)[i] === id ? " ok" : " bad") : "";
      return h("li", { class: `sim-${ID}-card${ok}` }, h("span", {}, it.name, s.orderChecked ? h("span", { class: "small muted" }, ` began ${it.approx ? "about " : ""}${fmtYear(it.from)}`) : ""),
        h("span", { class: `sim-${ID}-row` }, B("↑", () => { s = model.moveCard(s, i, -1); changed(); }, `Move ${it.name} earlier`), B("↓", () => { s = model.moveCard(s, i, 1); changed(); }, `Move ${it.name} later`)));
    }));
    orderRead.textContent = s.orderChecked ? (d.orderCorrect ? `In order! Sets solved: ${s.ordersSolved}.` : "Not yet: red cards are out of place. Their start dates are shown now.") : `Sets solved: ${s.ordersSolved}.`;
    // calc
    const c = s.calc;
    calcQ.replaceChildren(`How many years passed from when ${c.a} (${fmtYear(c.ya)}) to when ${c.b} (${fmtYear(c.yb)})?`);
    calcRead.textContent = s.calcResult === "right" ? `Correct: ${c.answer} years.${model.crossesZero(c.ya, c.yb) ? ` (${-c.ya} + ${c.yb} − 1, because there is no year 0.)` : ""}`
      : s.calcResult === "wrong" ? (model.crossesZero(c.ya, c.yb) ? "Not quite. Add the BCE and CE numbers, then subtract 1 (there is no year 0)." : "Not quite. Both years are on the same side of year 1, so subtract.")
        : `Correct answers: ${s.calcRight}.`;
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const civs = ITEMS.filter((it) => it.kind === "civ");
  {
    const c = model.makeCalc(r, true);
    out.push({ q: `How many years passed from ${fmtYear(c.ya)} (${c.a}) to ${fmtYear(c.yb)} (${c.b})?`, a: { kind: "num", value: c.answer }, unit: "years",
      hints: [`Count from ${fmtYear(c.ya)} up to 1 BCE, then from 1 CE to ${fmtYear(c.yb)}.`, "There is no year 0, so add the two numbers and subtract 1."],
      steps: [`$${-c.ya} + ${c.yb} = ${-c.ya + c.yb}$`, `No year 0: $${-c.ya + c.yb} - 1 = ${c.answer}$ years.`], data: { ya: c.ya, yb: c.yb } });
  }
  {
    // which existed at the same time as X?
    let x, partner, wrongs = [];
    for (let k = 0; k < 40; k++) {
      x = r.pick(civs);
      const yes = civs.filter((c) => c.id !== x.id && model.overlap(x.id, c.id)), no = civs.filter((c) => c.id !== x.id && !model.overlap(x.id, c.id));
      if (yes.length && no.length >= 2) { partner = r.pick(yes); wrongs = r.sample(no, 3); break; }
    }
    const ov = model.overlap(x.id, partner.id);
    out.push(mc(r, `Which of these existed at the **same time** as ${x.name} (${model.dateRange(x)})?`, partner.name, wrongs.map((w) => w.name),
      ["Two civilizations overlap if one began before the other ended.", `Compare each date range with ${model.dateRange(x)}.`],
      [`${partner.name}: ${model.dateRange(partner)}.`, `Both existed from ${fmtYear(ov.from)} to ${fmtYear(ov.to)}.`], { x: x.id, answer: partner.id, wrongs: wrongs.map((w) => w.id) }));
  }
  {
    const ids = model.makeDeck(r, 4), sorted = model.sortByStart(ids);
    out.push({ q: "Put these in order by when they **began**, earliest first.", choices: ids.map((id) => byId(id).name), a: { kind: "order", order: sorted.map((id) => ids.indexOf(id)) }, keypad: "choice",
      hints: ["Any BCE start comes before any CE start.", "Bigger BCE numbers are further back in time."],
      steps: sorted.map((id, i) => `${i + 1}. ${byId(id).name} (began ${byId(id).approx ? "about " : ""}${fmtYear(byId(id).from)})`), data: { ids } });
  }
  {
    // which existed in year Y?
    const y = r.pick(STOPS.filter((t) => model.activeAt(t).some((id) => byId(id).kind === "civ")));
    const act = civs.filter((c) => model.existsAt(c, y)), not = civs.filter((c) => !model.existsAt(c, y));
    const right = r.pick(act), wrongs = r.sample(not, 3);
    out.push(mc(r, `On the map set to **${fmtYear(y)}**, which of these is shown?`, right.name, wrongs.map((w) => w.name),
      [`Find a civilization whose start is before ${fmtYear(y)} and whose end is after it.`, "BCE years count down toward year 1."],
      [`${right.name}: ${model.dateRange(right)}.`, `${fmtYear(y)} falls inside that range.`], { year: y, answer: right.id, wrongs: wrongs.map((w) => w.id) }));
  }
  return out;
}

export default {
  id: ID, title: "Map through time", area: "social", category: "worldhistory",
  grades: ["6", "7", "8", "9", "10", "11", "12"], icon: "🏛️",
  desc: "Slide through 5,000 years on a schematic world map to see which civilizations, empires and big events existed together, order them, and count years across BCE and CE.",
  topics: ["world history", "ancient civilizations", "empires", "river valley civilizations", "classical civilizations", "silk road", "age of exploration", "industrial revolution", "world wars", "decolonization", "bce and ce", "historical maps", "chronology"],
  lesson: `# A map that moves through time
Drag the **era slider** (or use the Earlier and Later buttons) to travel from 3000 BCE to 2000 CE. Dots appear for the civilizations, empires and big events of each era, placed roughly where they were centred. Every dot is also a button in the **Markers** list, so you can explore with the keyboard.

# Who lived at the same time?
History is not one story after another: many societies existed side by side. Rome and Han China were both powerful around 1 CE, and the Aztec and Inca empires both existed in the 1400s. Pick two markers to see whether their dates **overlap**. Two civilizations overlap when one began before the other ended.

# Counting years across BCE and CE
Years **before** the Common Era (BCE) count **down** toward year 1; years in the Common Era (CE) count up. To find the years between a BCE date and a CE date, add the two numbers and subtract 1, because the calendar goes straight from 1 BCE to 1 CE with **no year 0**. From 44 BCE to 79 CE is $44 + 79 - 1 = 122$ years.

# Reading the captions
Each caption gives a short, factual summary. Empires often built roads, cities, laws and works of science and art, and they usually grew by conquering other peoples. Historians study both sides. Many early dates are only known roughly, so they are marked **about**.`,
  mount,
  challenges: [
    { text: "Move the slider to an era when both **Rome** and the **Han dynasty** are on the map.", check: (s) => s.active.includes("rome") && s.active.includes("han"), hint: "Han China began in 206 BCE and ended in 220 CE. Try the years around 1 CE." },
    { text: "Pick two markers that existed **at the same time**.", check: (s) => s.overlap === true, hint: "Two markers that both show on the map in the same era always overlap." },
    { text: "Find an era when both the **Aztec** and **Inca** empires are on the map.", check: (s) => s.active.includes("aztec") && s.active.includes("inca"), hint: "Both empires were at their height in the late 1400s." },
    { text: "Put a set of civilizations in order by start date and press **Check order**.", check: (s) => s.orderCorrect === true, hint: "Anything BCE comes first; among BCE dates, the bigger number is earlier." },
    { text: "Correctly answer a **years between** question that crosses from BCE to CE.", check: (s) => s.calcCrossRight >= 1, hint: "Add the BCE number and the CE number, then subtract 1." },
  ],
  quiz,
};
