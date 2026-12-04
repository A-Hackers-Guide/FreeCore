// FreeArithmetic sim: Periodic table explorer. Pure model exported for tests; DOM only inside mount().
// Electronegativity (Pauling) and covalent radii are approximate reference values typed in for teaching.
import { ELEMENTS } from "../subjects/science/physical.js";

/* ------------------------------------------------------------------ model */
// Pauling electronegativity by Z (null = no reliable value: He, Ne, Ar, superheavies).
const EN = [null, 2.20, null, 0.98, 1.57, 2.04, 2.55, 3.04, 3.44, 3.98, null, 0.93, 1.31, 1.61, 1.90, 2.19, 2.58, 3.16, null,
  0.82, 1.00, 1.36, 1.54, 1.63, 1.66, 1.55, 1.83, 1.88, 1.91, 1.90, 1.65, 1.81, 2.01, 2.18, 2.55, 2.96, 3.00,
  0.82, 0.95, 1.22, 1.33, 1.6, 2.16, 1.9, 2.2, 2.28, 2.20, 1.93, 1.69, 1.78, 1.96, 2.05, 2.1, 2.66, 2.6,
  0.79, 0.89, 1.10, 1.12, 1.13, 1.14, 1.13, 1.17, 1.2, 1.2, 1.1, 1.22, 1.23, 1.24, 1.25, 1.1, 1.27,
  1.3, 1.5, 2.36, 1.9, 2.2, 2.20, 2.28, 2.54, 2.00, 1.62, 2.33, 2.02, 2.0, 2.2, 2.2,
  0.7, 0.9, 1.1, 1.3, 1.5, 1.38, 1.36, 1.28, 1.13, 1.28, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3, 1.3];
// Approximate covalent radius in picometres by Z (null = not measured).
const RAD = [null, 31, 28, 128, 96, 84, 76, 71, 66, 57, 58, 166, 141, 121, 111, 107, 105, 102, 106,
  203, 176, 170, 160, 153, 139, 139, 132, 126, 124, 132, 122, 122, 120, 119, 120, 120, 116,
  220, 195, 190, 175, 164, 154, 147, 146, 142, 139, 145, 144, 142, 139, 139, 138, 139, 140,
  244, 215, 207, 204, 203, 201, 199, 198, 198, 196, 194, 192, 192, 189, 190, 187, 187,
  175, 170, 162, 151, 144, 141, 136, 136, 132, 145, 146, 148, 140, 150, 150,
  260, 221, 215, 206, 200, 196, 190, 187, 180, 169];
const GASES = new Set(["H", "He", "N", "O", "F", "Ne", "Cl", "Ar", "Kr", "Xe", "Rn"]);
const LIQUIDS = new Set(["Br", "Hg"]);
const stateOf = (el) => (el.z >= 100 ? "unknown" : GASES.has(el.sym) ? "gas" : LIQUIDS.has(el.sym) ? "liquid" : "solid");
const en = (z) => EN[z] ?? null;
const radius = (z) => RAD[z] ?? null;
const bySym = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e]));
const get = (s) => (typeof s === "number" ? ELEMENTS[s - 1] : bySym[s]);

// Electron configuration by the filling (Madelung) order plus the well-known exceptions.
const ORDER = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p", "5s", "4d", "5p", "6s", "4f", "5d", "6p", "7s", "5f", "6d", "7p"];
const CAP = { s: 2, p: 6, d: 10, f: 14 };
const EXC = { 24: { "4s": -1, "3d": 1 }, 29: { "4s": -1, "3d": 1 }, 41: { "5s": -1, "4d": 1 }, 42: { "5s": -1, "4d": 1 }, 44: { "5s": -1, "4d": 1 },
  45: { "5s": -1, "4d": 1 }, 46: { "5s": -2, "4d": 2 }, 47: { "5s": -1, "4d": 1 }, 57: { "4f": -1, "5d": 1 }, 58: { "4f": -1, "5d": 1 },
  64: { "4f": -1, "5d": 1 }, 78: { "6s": -1, "5d": 1 }, 79: { "6s": -1, "5d": 1 }, 89: { "5f": -1, "6d": 1 }, 90: { "5f": -2, "6d": 2 },
  91: { "5f": -1, "6d": 1 }, 92: { "5f": -1, "6d": 1 }, 93: { "5f": -1, "6d": 1 }, 96: { "5f": -1, "6d": 1 }, 103: { "6d": -1, "7p": 1 } };
function configMap(z) {
  const m = {};
  let left = z;
  for (const s of ORDER) { if (left <= 0) break; const k = Math.min(CAP[s[1]], left); m[s] = k; left -= k; }
  for (const [s, d] of Object.entries(EXC[z] || {})) m[s] = (m[s] || 0) + d;
  return m;
}
const L_IDX = { s: 0, p: 1, d: 2, f: 3 };
const sortSub = (a, b) => (a[0] - b[0]) || (L_IDX[a[1]] - L_IDX[b[1]]);
function config(z) {
  const cores = [86, 54, 36, 18, 10, 2], names = { 2: "He", 10: "Ne", 18: "Ar", 36: "Kr", 54: "Xe", 86: "Rn" };
  const core = cores.find((c) => c < z);
  const m = configMap(z), cm = core ? configMap(core) : {};
  const parts = Object.keys(m).filter((s) => m[s] - (cm[s] || 0) > 0).sort(sortSub).map((s) => `${s}${m[s] - (cm[s] || 0)}`);
  return (core ? `[${names[core]}] ` : "") + parts.join(" ");
}
const valence = (el) => (el.group === 1 || el.group === 2 ? el.group : el.group >= 13 ? (el.z === 2 ? 2 : el.group - 10) : null);
export const model = { EN, RAD, ELEMENTS, en, radius, stateOf, config, configMap, valence, get };

/* ----------------------------------------------------------- tiny DOM kit */
function h(tag, attrs, ...kids) {
  const [t, ...cls] = tag.split(".");
  const e = document.createElement(t || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "ptable", P = "sim-ptable";
const CAT_COL = { "alkali metal": "#f87171", "alkaline earth metal": "#fb923c", "transition metal": "#facc15", "post-transition metal": "#a3e635",
  metalloid: "#2dd4bf", nonmetal: "#60a5fa", halogen: "#c084fc", "noble gas": "#f472b6", lanthanide: "#fdba74", actinide: "#d9a7f5" };
const STATE_COL = { solid: "#94a3b8", liquid: "#38bdf8", gas: "#fbbf24", unknown: "#e5e7eb" };
const BLOCK_COL = { s: "#f87171", p: "#60a5fa", d: "#facc15", f: "#4ade80" };
const MODES = [["cat", "Category"], ["state", "State at 25 °C"], ["en", "Electronegativity"], ["rad", "Atomic radius"], ["block", "Block"]];
const ramp = (t) => `hsl(${Math.round(225 - 225 * t)} 80% 62%)`;
const EN_MIN = 0.7, EN_MAX = 3.98, R_MIN = 28, R_MAX = 260;
function colourOf(el, mode) {
  if (mode === "cat") return CAT_COL[el.cat] || "#ccc";
  if (mode === "state") return STATE_COL[stateOf(el)];
  if (mode === "block") return BLOCK_COL[el.block];
  if (mode === "en") { const v = en(el.z); return v == null ? "transparent" : ramp((v - EN_MIN) / (EN_MAX - EN_MIN)); }
  const v = radius(el.z); return v == null ? "transparent" : ramp((v - R_MIN) / (R_MAX - R_MIN));
}
function cellPos(el) {
  if (el.group != null) return [el.period, el.group];
  // f-block rows below the main table
  return [el.period === 6 ? 9 : 10, el.z - (el.period === 6 ? 57 : 89) + 3];
}
const CSS = baseCSS(P) + `
.${P}-scroll{overflow-x:auto;padding:8px;-webkit-overflow-scrolling:touch}
.${P}-grid{display:grid;grid-template-columns:repeat(18,minmax(17px,1fr));grid-template-rows:repeat(7,auto) 10px auto auto;gap:2px;min-width:330px}
.${P}-el{font:inherit;border:1px solid var(--line);border-radius:5px;padding:2px 0;min-height:34px;color:#111;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;touch-action:manipulation}
.${P}-el[data-blank="1"]{color:var(--muted);background:var(--panel)}
.${P}-el b{font-size:.82em}.${P}-el small{font-size:.55em;opacity:.8}
.${P}-el[aria-pressed="true"]{outline:3px solid var(--text);outline-offset:0;z-index:1}
.${P}-el[data-dim="1"]{opacity:.28}
.${P}-legend{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:.8em;padding:0 10px 10px}
.${P}-sw{display:inline-block;width:.9em;height:.9em;border-radius:3px;margin-right:4px;vertical-align:-.1em;border:1px solid var(--line)}
.${P}-bar{height:10px;border-radius:5px;flex:1 1 120px;background:linear-gradient(90deg,${ramp(0)},${ramp(.5)},${ramp(1)})}
@media (min-width:900px){.${P}{grid-template-columns:minmax(0,2fr) minmax(250px,1fr)}}
.${P}-tile{display:flex;gap:12px;align-items:center}
.${P}-tilebox{width:64px;height:64px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#111;border:1px solid var(--line);flex:none}
.${P}-tilebox b{font-size:1.6em;line-height:1}
@media (max-width:560px){.${P}-el small{display:none}.${P}-el b{font-size:.66em}.${P}-el{min-height:28px;border-radius:4px}.${P}-grid{gap:1px}.${P}-scroll{padding:6px 4px}}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { sel: "H", mode: "cat", viewed: new Set(["H"]) };
  const changed = () => ctx.onChange && ctx.onChange();
  const grid = h(`div.${P}-grid`, { role: "grid", "aria-label": "Periodic table" });
  const cells = new Map();
  for (const el of ELEMENTS) {
    const [row, col] = cellPos(el);
    const b = h(`button.${P}-el`, { type: "button", tabindex: "-1", "aria-label": `${el.name}, ${el.sym}, atomic number ${el.z}`, style: `grid-row:${row};grid-column:${col}`, onclick: () => select(el.sym, false) },
      h("small", {}, el.z), h("b", {}, el.sym));
    b.dataset.r = row; b.dataset.c = col;
    cells.set(el.sym, b);
    grid.append(b);
  }
  grid.addEventListener("keydown", (ev) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[ev.key];
    if (!d) return;
    const cur = cells.get(S.sel);
    let r = +cur.dataset.r, c = +cur.dataset.c;
    for (let i = 0; i < 18; i++) {
      r += d[0]; c += d[1];
      if (r === 8) r += d[0];
      if (r < 1 || r > 10 || c < 1 || c > 18) return; // let remote/spatial navigation leave the table
      const hit = [...cells.values()].find((b) => +b.dataset.r === r && +b.dataset.c === c);
      if (hit) { ev.preventDefault(); ev.stopPropagation(); select(ELEMENTS.find((e) => cells.get(e.sym) === hit).sym, true); return; }
    }
  });
  const legend = h(`div.${P}-legend`, { "aria-live": "polite" });
  const modeBtns = MODES.map(([k, lab]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": String(k === S.mode), onclick: () => { S.mode = k; paint(); changed(); } }, lab));
  const tilebox = h(`div.${P}-tilebox`);
  const nameEl = h(`div.${P}-big`), catEl = h(`div.${P}-label`);
  const dl = h(`dl.${P}-read`);
  const findIn = h("input", { type: "search", placeholder: "Find element…", "aria-label": "Find an element by name or symbol", style: "font:inherit;padding:8px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);min-height:40px;flex:1 1 140px;min-width:0",
    oninput: () => paint(), onkeydown: (e) => { if (e.key === "Enter") { const m = matches(); if (m.length) select(m[0].sym, true); } } });
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, h(`div.${P}-row`, { style: "padding:10px 10px 0" }, ...modeBtns), h(`div.${P}-scroll`, {}, grid), legend),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, findIn),
      h(`div.${P}-card`, { "aria-live": "polite" }, h(`div.${P}-tile`, {}, tilebox, h("div", {}, nameEl, catEl)), h("div", { style: "height:8px" }), dl),
      h(`div.${P}-card.${P}-label`, {}, "Trends: across a period atoms get smaller and electronegativity rises; down a group atoms get bigger and electronegativity falls. Noble gases rarely bond, so most have no electronegativity value."),
      h(`div.${P}-row`, {}, h(`button.${P}-btn`, { type: "button", onclick: () => { S.mode = "cat"; findIn.value = ""; S.viewed = new Set(); select("H", false); } }, "Reset"))));
  root.append(wrap);

  function matches() {
    const q = findIn.value.trim().toLowerCase();
    if (!q) return [];
    return ELEMENTS.filter((e) => e.sym.toLowerCase() === q || e.name.toLowerCase().startsWith(q) || String(e.z) === q);
  }
  function select(sym, focus) {
    const prev = cells.get(S.sel);
    if (prev) prev.tabIndex = -1;
    S.sel = sym; S.viewed.add(sym);
    const b = cells.get(sym); b.tabIndex = 0;
    if (focus) b.focus();
    paint(); card(); changed();
  }
  function paint() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(MODES[i][0] === S.mode)));
    const m = new Set(matches().map((e) => e.sym));
    for (const el of ELEMENTS) {
      const b = cells.get(el.sym), c = colourOf(el, S.mode);
      b.style.background = c;
      b.dataset.blank = c === "transparent" ? "1" : "0";
      b.dataset.dim = m.size && !m.has(el.sym) ? "1" : "0";
      b.setAttribute("aria-pressed", String(el.sym === S.sel));
    }
    let lg = "";
    if (S.mode === "cat") lg = Object.entries(CAT_COL).map(([k, c]) => `<span><span class="${P}-sw" style="background:${c}"></span>${k}</span>`).join("");
    else if (S.mode === "state") lg = Object.entries(STATE_COL).map(([k, c]) => `<span><span class="${P}-sw" style="background:${c}"></span>${k}</span>`).join("");
    else if (S.mode === "block") lg = Object.entries(BLOCK_COL).map(([k, c]) => `<span><span class="${P}-sw" style="background:${c}"></span>${k}-block</span>`).join("");
    else if (S.mode === "en") lg = `<span>${EN_MIN} (low)</span><span class="${P}-bar"></span><span>3.98 (high)</span><span>blank = no value</span>`;
    else lg = `<span>${R_MIN} pm (small)</span><span class="${P}-bar"></span><span>${R_MAX} pm (large)</span><span>blank = not measured</span>`;
    legend.innerHTML = lg;
  }
  function card() {
    const el = get(S.sel);
    tilebox.style.background = colourOf(el, S.mode) === "transparent" ? "var(--panel-2,var(--panel))" : colourOf(el, S.mode);
    tilebox.innerHTML = `<small>${el.z}</small><b>${el.sym}</b><small>${el.mass}</small>`;
    nameEl.textContent = el.name;
    catEl.textContent = el.cat;
    const v = valence(el), e = en(el.z), rr = radius(el.z);
    const rows = [["Atomic number", el.z], ["Atomic mass", `${el.mass} u`], ["Group", el.group ?? "f-block (no group number)"], ["Period", el.period], ["Block", el.block],
      ["State at 25 °C", stateOf(el)], ["Electronegativity", e ?? "—"], ["Covalent radius", rr ? `≈ ${rr} pm` : "—"], ["Electron configuration", config(el.z)]];
    if (v != null) rows.push(["Valence electrons", v]);
    dl.innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("");
  }
  cells.get("H").tabIndex = 0;
  paint(); card();
  return {
    destroy() { wrap.remove(); },
    state() { return { selected: S.sel, mode: S.mode, viewed: S.viewed.size }; },
  };
}

/* ------------------------------------------------------------------- quiz */
const MAIN = ELEMENTS.filter((e) => e.z <= 56 && e.group != null && (e.group <= 2 || e.group >= 13));
function quiz(r) {
  const makers = [
    () => { // radius down a group
      for (let i = 0; i < 50; i++) {
        const g = r.pick([1, 2, 13, 14, 15, 16, 17]);
        const col = MAIN.filter((e) => e.group === g && radius(e.z));
        const [a, b] = r.sample(col, 2);
        if (radius(a.z) === radius(b.z)) continue;
        const big = radius(a.z) > radius(b.z) ? a : b, small = big === a ? b : a;
        return { q: `Which atom is **larger**: ${a.name} or ${b.name}?`, choices: [a.name, b.name], a: { kind: "choice", index: big === a ? 0 : 1 },
          hints: ["Both are in the same group (column).", "Going down a group adds a whole new electron shell."],
          steps: [`${big.name} is lower in group ${g} (period ${big.period} vs ${small.period}), so it has more shells.`, `${big.name} is larger (about ${radius(big.z)} pm vs ${radius(small.z)} pm).`], data: { a: a.sym, b: b.sym, correct: big.name } };
      }
    },
    () => { // electronegativity across a period
      for (let i = 0; i < 50; i++) {
        const p = r.int(2, 4);
        const row = MAIN.filter((e) => e.period === p && en(e.z) != null);
        const [a, b] = r.sample(row, 2);
        if (en(a.z) === en(b.z)) continue;
        const hi = en(a.z) > en(b.z) ? a : b, lo = hi === a ? b : a;
        return { q: `Which element is **more electronegative** (pulls shared electrons harder): ${a.name} or ${b.name}?`, choices: [a.name, b.name], a: { kind: "choice", index: hi === a ? 0 : 1 },
          hints: ["They are in the same period (row).", "Electronegativity rises from left to right across a period (ignoring noble gases)."],
          steps: [`${hi.name} is in group ${hi.group}, further right than ${lo.name} (group ${lo.group}).`, `${hi.name} is more electronegative (${en(hi.z)} vs ${en(lo.z)}).`], data: { a: a.sym, b: b.sym, correct: hi.name } };
      }
    },
    () => {
      const el = r.pick(MAIN);
      return { q: `What **group** number is ${el.name} (${el.sym}) in?`, a: { kind: "num", value: el.group },
        hints: ["Groups are the 18 columns, numbered from the left.", `${el.name} is a${/^[aeiou]/.test(el.cat) ? "n" : ""} ${el.cat}.`],
        steps: [`${el.name} sits in column ${el.group} of period ${el.period}.`, `Group ${el.group}.`], data: { z: el.z } };
    },
    () => {
      const el = r.pick(ELEMENTS.filter((e) => e.z <= 86));
      return mc(r, { q: `Which category does **${el.name}** belong to?`, correct: el.cat, wrongs: Object.keys(CAT_COL).filter((c) => c !== el.cat),
        hints: [`Find ${el.sym} at group ${el.group ?? "(f-block)"}, period ${el.period}.`, "The category depends on where it sits in the table."],
        steps: [`${el.name} is a${/^[aeiou]/.test(el.cat) ? "n" : ""} ${el.cat}.`], data: { z: el.z } });
    },
    () => {
      const pool = r.chance(0.5) ? [...GASES, ...LIQUIDS] : ["Fe", "Na", "C", "S", "Cu", "Al", "Si", "I", "Mg", "Au"];
      const el = get(r.pick(pool)), st = stateOf(el);
      return mc(r, { q: `At room temperature (25 °C), ${el.name} is a…`, correct: st, wrongs: ["solid", "liquid", "gas"], n: 3,
        hints: ["Only two elements are liquids at 25 °C.", "Eleven elements are gases: hydrogen, nitrogen, oxygen, fluorine, chlorine and the noble gases."],
        steps: [`${el.name} is a ${st} at 25 °C.`], data: { z: el.z } });
    },
    () => {
      const el = r.pick(ELEMENTS.filter((e) => e.z <= 86));
      return { q: `In which **period** (row) is ${el.name} found?`, a: { kind: "num", value: el.period },
        hints: ["Periods are the 7 rows.", "The period number equals the number of occupied electron shells."],
        steps: [`${el.name} (atomic number ${el.z}) is in period ${el.period}.`], data: { z: el.z } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Periodic table explorer", area: "science", category: "chemistry",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "🧪",
  desc: "Tap any of the 118 elements, colour the table by category, state or trend, and spot the patterns.",
  lesson: `The periodic table lists elements in order of **atomic number** (protons). Rows are **periods**; columns are **groups**. Elements in a group have the same number of outer electrons, so they behave alike: the alkali metals in group 1 all react with water, the noble gases in group 18 hardly react at all.

Switch the colouring to see trends. **Atomic radius** grows down a group (more shells) and shrinks across a period (more protons pull the same shell in tighter). **Electronegativity**, how strongly an atom pulls on shared electrons, does the opposite: fluorine, top right, is the strongest.

The two rows at the bottom (lanthanides and actinides) belong in periods 6 and 7; they are printed separately so the table fits on a page.`,
  mount,
  challenges: [
    { text: "Find the **most electronegative** element.", check: (s) => s.selected === "F", hint: "Colour by electronegativity and look for the hottest colour at the top right (but not the noble gases)." },
    { text: "Find the only **metal that is liquid** at room temperature.", check: (s) => s.selected === "Hg", hint: "Colour by state. One of the two liquids is a metal in period 6." },
    { text: "Colour the table by **atomic radius**.", check: (s) => s.mode === "rad", hint: "Use the Atomic radius button above the table." },
    { text: "Select the **largest atom in period 3**.", check: (s) => s.selected === "Na", hint: "Radius shrinks across a period, so look at the far left of row 3." },
    { text: "Select the **noble gas in period 4**.", check: (s) => s.selected === "Kr", hint: "Noble gases are group 18, the last column." },
  ],
  quiz,
};
