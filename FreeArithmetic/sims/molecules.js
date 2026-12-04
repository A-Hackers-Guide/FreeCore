// FreeArithmetic sim: Molecule builder (valence rules). Pure model exported for tests; DOM only inside mount().

/* ------------------------------------------------------------------ model */
const VALENCE = { H: 1, C: 4, N: 3, O: 2, S: 2, Cl: 1 };
const ION = { Na: 1, Mg: 2, Cl: -1, O: -2, S: -2 };
const METALS = new Set(["Na", "Mg"]);
const PALETTE = ["H", "C", "N", "O", "S", "Cl", "Na", "Mg"];
const NAMES = { H: "Hydrogen", C: "Carbon", N: "Nitrogen", O: "Oxygen", S: "Sulfur", Cl: "Chlorine", Na: "Sodium", Mg: "Magnesium" };
// Known molecules: formula, name, shape, layout atoms [sym, x, y] and bonds [i, j, order].
const LIB = [
  { f: "H2", name: "Hydrogen gas", shape: "linear", atoms: [["H", -0.5, 0], ["H", 0.5, 0]], bonds: [[0, 1, 1]] },
  { f: "O2", name: "Oxygen gas", shape: "linear", atoms: [["O", -0.6, 0], ["O", 0.6, 0]], bonds: [[0, 1, 2]] },
  { f: "N2", name: "Nitrogen gas", shape: "linear", atoms: [["N", -0.6, 0], ["N", 0.6, 0]], bonds: [[0, 1, 3]] },
  { f: "Cl2", name: "Chlorine gas", shape: "linear", atoms: [["Cl", -0.6, 0], ["Cl", 0.6, 0]], bonds: [[0, 1, 1]] },
  { f: "HCl", name: "Hydrogen chloride", shape: "linear", atoms: [["H", -0.6, 0], ["Cl", 0.6, 0]], bonds: [[0, 1, 1]] },
  { f: "H2O", name: "Water", shape: "bent", atoms: [["O", 0, -0.2], ["H", -0.85, 0.45], ["H", 0.85, 0.45]], bonds: [[0, 1, 1], [0, 2, 1]] },
  { f: "H2O2", name: "Hydrogen peroxide", shape: "non-planar chain", atoms: [["H", -1.4, 0.6], ["O", -0.5, 0], ["O", 0.5, 0], ["H", 1.4, -0.6]], bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1]] },
  { f: "H2S", name: "Hydrogen sulfide", shape: "bent", atoms: [["S", 0, -0.2], ["H", -0.85, 0.5], ["H", 0.85, 0.5]], bonds: [[0, 1, 1], [0, 2, 1]] },
  { f: "CO2", name: "Carbon dioxide", shape: "linear", atoms: [["O", -1.1, 0], ["C", 0, 0], ["O", 1.1, 0]], bonds: [[0, 1, 2], [1, 2, 2]] },
  { f: "CS2", name: "Carbon disulfide", shape: "linear", atoms: [["S", -1.15, 0], ["C", 0, 0], ["S", 1.15, 0]], bonds: [[0, 1, 2], [1, 2, 2]] },
  { f: "CH4", name: "Methane", shape: "tetrahedral", atoms: [["C", 0, 0], ["H", 0, -1], ["H", 1, 0], ["H", 0, 1], ["H", -1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  { f: "NH3", name: "Ammonia", shape: "trigonal pyramidal", atoms: [["N", 0, -0.1], ["H", -0.95, 0.5], ["H", 0.95, 0.5], ["H", 0, -1.05]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]] },
  { f: "HCN", name: "Hydrogen cyanide", shape: "linear", atoms: [["H", -1.3, 0], ["C", -0.2, 0], ["N", 1, 0]], bonds: [[0, 1, 1], [1, 2, 3]] },
  { f: "CCl4", name: "Carbon tetrachloride", shape: "tetrahedral", atoms: [["C", 0, 0], ["Cl", 0, -1.1], ["Cl", 1.1, 0], ["Cl", 0, 1.1], ["Cl", -1.1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  { f: "CH3Cl", name: "Chloromethane", shape: "tetrahedral", atoms: [["C", 0, 0], ["H", 0, -1], ["Cl", 1.1, 0], ["H", 0, 1], ["H", -1, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]] },
  { f: "CH2O", name: "Formaldehyde (methanal)", shape: "trigonal planar", atoms: [["C", -0.3, 0], ["O", 0.9, 0], ["H", -1, -0.75], ["H", -1, 0.75]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1]] },
  { f: "CH3OH", name: "Methanol", shape: "tetrahedral around C", atoms: [["C", -0.4, 0], ["O", 0.7, 0], ["H", 1.35, -0.6], ["H", -1.4, 0], ["H", -0.4, -1], ["H", -0.4, 1]], bonds: [[0, 1, 1], [1, 2, 1], [0, 3, 1], [0, 4, 1], [0, 5, 1]] },
  { f: "C2H6", name: "Ethane", shape: "tetrahedral around each C", atoms: [["C", -0.55, 0], ["C", 0.55, 0], ["H", -0.55, -1], ["H", -0.55, 1], ["H", -1.55, 0], ["H", 0.55, -1], ["H", 0.55, 1], ["H", 1.55, 0]], bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1], [1, 5, 1], [1, 6, 1], [1, 7, 1]] },
  { f: "C2H4", name: "Ethene (ethylene)", shape: "trigonal planar around each C", atoms: [["C", -0.6, 0], ["C", 0.6, 0], ["H", -1.3, -0.75], ["H", -1.3, 0.75], ["H", 1.3, -0.75], ["H", 1.3, 0.75]], bonds: [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]] },
  { f: "C2H2", name: "Ethyne (acetylene)", shape: "linear", atoms: [["H", -1.7, 0], ["C", -0.6, 0], ["C", 0.6, 0], ["H", 1.7, 0]], bonds: [[0, 1, 1], [1, 2, 3], [2, 3, 1]] },
  { f: "NaCl", name: "Sodium chloride (table salt)", shape: "ionic lattice", ionic: true, atoms: [["Na", -0.6, 0], ["Cl", 0.6, 0]], bonds: [] },
  { f: "MgO", name: "Magnesium oxide", shape: "ionic lattice", ionic: true, atoms: [["Mg", -0.6, 0], ["O", 0.6, 0]], bonds: [] },
  { f: "MgCl2", name: "Magnesium chloride", shape: "ionic lattice", ionic: true, atoms: [["Cl", -1.2, 0], ["Mg", 0, 0], ["Cl", 1.2, 0]], bonds: [] },
  { f: "Na2O", name: "Sodium oxide", shape: "ionic lattice", ionic: true, atoms: [["Na", -1.2, 0], ["O", 0, 0], ["Na", 1.2, 0]], bonds: [] },
  { f: "Na2S", name: "Sodium sulfide", shape: "ionic lattice", ionic: true, atoms: [["Na", -1.2, 0], ["S", 0, 0], ["Na", 1.2, 0]], bonds: [] },
  { f: "MgS", name: "Magnesium sulfide", shape: "ionic lattice", ionic: true, atoms: [["Mg", -0.6, 0], ["S", 0.6, 0]], bonds: [] },
];
function countsOf(formula) {
  const out = {};
  for (const [, el, n] of formula.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[el] = (out[el] || 0) + (n ? Number(n) : 1);
  return out;
}
const keyOf = (counts) => Object.keys(counts).filter((k) => counts[k] > 0).sort().map((k) => k + counts[k]).join("");
const BY_KEY = Object.fromEntries(LIB.map((m) => [keyOf(countsOf(m.f)), m]));
function hill(counts) {
  const els = Object.keys(counts).filter((k) => counts[k] > 0);
  const order = els.includes("C") ? ["C", ...(els.includes("H") ? ["H"] : []), ...els.filter((e) => e !== "C" && e !== "H").sort()] : els.sort();
  return order.map((e) => e + (counts[e] > 1 ? counts[e] : "")).join("");
}
// Can these atoms join into ONE neutral particle by simple valence (covalent) or charge (ionic) rules?
function canBond(counts) {
  const els = Object.keys(counts).filter((k) => counts[k] > 0);
  const n = els.reduce((s, e) => s + counts[e], 0);
  if (n === 0) return { ok: false, type: null, reason: "Add some atoms." };
  const metals = els.filter((e) => METALS.has(e));
  if (metals.length) {
    const bad = els.filter((e) => !(e in ION));
    if (bad.length) return { ok: false, type: "ionic", reason: `In this kit, metals only pair with Cl, O or S (remove ${bad.join(", ")}).` };
    const nonm = els.filter((e) => !METALS.has(e));
    if (!nonm.length) return { ok: false, type: "ionic", reason: "Metal atoms alone make a metal, not a compound. Add a non-metal." };
    const q = els.reduce((s, e) => s + ION[e] * counts[e], 0);
    if (q !== 0) return { ok: false, type: "ionic", reason: `The ions do not cancel: total charge ${q > 0 ? "+" : ""}${q}.` };
    return { ok: true, type: "ionic", reason: "Positive and negative ion charges cancel exactly." };
  }
  if (n === 1) return { ok: false, type: "covalent", reason: "A single atom has unfilled bonds. Add a partner." };
  const v = [];
  for (const e of els) for (let i = 0; i < counts[e]; i++) v.push(VALENCE[e]);
  const sum = v.reduce((a, b) => a + b, 0), max = Math.max(...v);
  if (sum % 2) return { ok: false, type: "covalent", reason: "One bond is left dangling: the total number of bonding 'hands' is odd." };
  if (max > sum - max) return { ok: false, type: "covalent", reason: "One atom wants more bonds than all the others can give." };
  if (sum < 2 * (n - 1)) return { ok: false, type: "covalent", reason: "Not enough bonds to join every atom into one molecule." };
  if (n === 2 && max > 3) return { ok: false, type: "covalent", reason: "Two atoms can share at most a triple bond." };
  return { ok: true, type: "covalent", reason: "Every atom has exactly its usual number of bonds." };
}
function lookup(counts) { return BY_KEY[keyOf(counts)] || null; }
const maxBond = (m) => (m && m.bonds.length ? Math.max(...m.bonds.map((b) => b[2])) : 0);
export const model = { VALENCE, ION, LIB, countsOf, keyOf, hill, canBond, lookup, maxBond };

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
@media (min-width:760px){.${P}{grid-template-columns:minmax(0,1.3fr) minmax(260px,1fr)}}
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
const ID = "molecules", P = "sim-molecules";
const ACOL = { H: "#f1f5f9", C: "#475569", N: "#3b82f6", O: "#ef4444", S: "#eab308", Cl: "#22c55e", Na: "#a855f7", Mg: "#14b8a6" };
const ATEXT = { H: "#111", C: "#fff", N: "#fff", O: "#fff", S: "#111", Cl: "#111", Na: "#fff", Mg: "#111" };
const RAD = { H: 15, C: 21, N: 20, O: 20, S: 24, Cl: 23, Na: 24, Mg: 22 };
const fHTML = (f) => f.replace(/(\d+)/g, "<sub>$1</sub>");
const CSS = baseCSS(P) + `
.${P}-stage{min-height:260px;display:flex;flex-direction:column}
.${P}-stage svg{flex:1;min-height:240px;max-height:56vh}
.${P}-kitwrap{container-type:inline-size}
.${P}-kit{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px}
.${P}-item{display:grid;grid-template-columns:auto 1fr auto auto auto;align-items:center;gap:4px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:4px 6px}
.${P}-ball{width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.75em;font-weight:700;border:1px solid rgba(0,0,0,.4)}
.${P}-n{min-width:1.4em;text-align:center;font-weight:700}
.${P}-item .${P}-btn{min-width:36px;padding:4px 0}
.${P}-nm{font-size:.85em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@container (max-width:440px){.${P}-nm{display:none}.${P}-item{grid-template-columns:auto auto 1fr auto}.${P}-kit{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}}
.${P}-msg[data-ok="1"]{color:#16a34a;font-weight:600}
.${P}-msg[data-ok="0"]{color:#ea580c}
.${P}-formula{font-size:1.8em;font-weight:700;padding:8px 12px 0}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { counts: Object.fromEntries(PALETTE.map((e) => [e, 0])), made: new Set() };
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "-180 -120 360 240"); svg.setAttribute("role", "img");
  const formulaEl = h(`div.${P}-formula`, { "aria-live": "polite" });
  const nameEl = h(`div.${P}-big`), shapeEl = h(`div.${P}-label`), msgEl = h(`div.${P}-msg`, { "aria-live": "polite" });
  const madeEl = h(`div.${P}-label`);
  const nums = {};
  const kit = h(`div.${P}-kit`, {}, ...PALETTE.map((e) => {
    nums[e] = h(`span.${P}-n`, {}, "0");
    return h(`div.${P}-item`, {},
      h(`span.${P}-ball`, { style: `background:${ACOL[e]};color:${ATEXT[e]}`, "aria-hidden": "true" }, e),
      h(`span.${P}-nm`, {}, NAMES[e]),
      h(`button.${P}-btn`, { type: "button", "aria-label": `Remove ${NAMES[e]}`, onclick: () => add(e, -1) }, "−"), nums[e],
      h(`button.${P}-btn`, { type: "button", "aria-label": `Add ${NAMES[e]}`, onclick: () => add(e, 1) }, "+"));
  }));
  const quick = h("select", { "aria-label": "Load an example molecule", style: "font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px;max-width:100%",
    onchange: () => { const m = LIB.find((x) => x.f === quick.value); if (m) { for (const e of PALETTE) S.counts[e] = 0; Object.assign(S.counts, countsOf(m.f)); render(); changed(); } quick.value = ""; } },
    h("option", { value: "" }, "Peek at an example…"), ...LIB.map((m) => h("option", { value: m.f }, `${m.name} (${m.f})`)));
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, formulaEl, svg),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, nameEl, shapeEl, msgEl),
      h(`div.${P}-label`, {}, "Add atoms. Bonding 'hands' show how many bonds each atom usually makes: H 1, O and S 2, N 3, C 4, Cl 1. Na gives away 1 electron (Na⁺), Mg gives 2 (Mg²⁺)."),
      h(`div.${P}-kitwrap`, {}, kit),
      h(`div.${P}-row`, {}, quick, h(`button.${P}-btn`, { type: "button", onclick: () => { for (const e of PALETTE) S.counts[e] = 0; render(); changed(); } }, "Clear")),
      madeEl));
  root.append(wrap);
  function add(e, d) { S.counts[e] = Math.max(0, Math.min(6, S.counts[e] + d)); render(); changed(); }
  function info() {
    const res = canBond(S.counts), m = res.ok ? lookup(S.counts) : null;
    return { res, m };
  }
  function render() {
    for (const e of PALETTE) nums[e].textContent = S.counts[e];
    const { res, m } = info();
    const tot = PALETTE.reduce((s, e) => s + S.counts[e], 0);
    const f = m ? m.f : tot ? (res.type === "ionic" ? PALETTE.filter((e) => METALS.has(e) && S.counts[e]).concat(PALETTE.filter((e) => !METALS.has(e) && S.counts[e])).map((e) => e + (S.counts[e] > 1 ? S.counts[e] : "")).join("") : hill(S.counts)) : "";
    formulaEl.innerHTML = f ? fHTML(f) : "&nbsp;";
    nameEl.textContent = m ? m.name : res.ok ? "Valid by valence rules" : tot ? "Not a stable molecule yet" : "Empty workbench";
    shapeEl.textContent = m ? `${m.ionic ? "Ionic compound" : "Covalent molecule"} · shape: ${m.shape}` : res.ok ? "Not in our list of common substances, but the bonds work out." : "";
    msgEl.dataset.ok = res.ok ? "1" : "0"; msgEl.textContent = res.reason;
    if (m) S.made.add(m.f);
    madeEl.textContent = S.made.size ? `Made so far: ${[...S.made].join(", ")}` : "";
    draw(m, res);
  }
  function atomSVG(e, x, y, label) {
    return `<circle cx="${x}" cy="${y}" r="${RAD[e]}" fill="${ACOL[e]}" stroke="rgba(0,0,0,.45)" stroke-width="1.5"/><text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="${ATEXT[e]}">${label || e}</text>`;
  }
  function draw(m, res) {
    let s = "";
    if (m) {
      const k = m.atoms.length > 5 ? 62 : 75;
      for (const [i, j, o] of m.bonds) {
        const [, x1, y1] = m.atoms[i], [, x2, y2] = m.atoms[j];
        const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
        for (let t = 0; t < o; t++) {
          const off = (t - (o - 1) / 2) * 7;
          s += `<line x1="${x1 * k + nx * off}" y1="${y1 * k + ny * off}" x2="${x2 * k + nx * off}" y2="${y2 * k + ny * off}" stroke="var(--text)" stroke-width="3" stroke-linecap="round"/>`;
        }
      }
      for (const [e, x, y] of m.atoms) {
        const lab = m.ionic ? e + (ION[e] > 0 ? (ION[e] > 1 ? ION[e] : "") + "+" : (ION[e] < -1 ? -ION[e] : "") + "−") : e;
        s += atomSVG(e, x * k, y * k, lab);
      }
      if (m.ionic) s += `<text x="0" y="100" text-anchor="middle" font-size="12" fill="var(--muted)">ions held together by electric attraction (no shared bonds)</text>`;
    } else {
      const atoms = [];
      for (const e of PALETTE) for (let i = 0; i < S.counts[e]; i++) atoms.push(e);
      if (!atoms.length) s += `<text x="0" y="5" text-anchor="middle" font-size="14" fill="var(--muted)">Add atoms from the kit</text>`;
      const cols = Math.min(atoms.length, 6);
      atoms.forEach((e, i) => {
        const x = (i % 6 - (cols - 1) / 2) * 56, y = (Math.floor(i / 6) - (Math.ceil(atoms.length / 6) - 1) / 2) * 70;
        const v = METALS.has(e) ? 0 : VALENCE[e];
        for (let t = 0; t < v; t++) {
          const a = -Math.PI / 2 + (t * 2 * Math.PI) / v;
          s += `<line x1="${x}" y1="${y}" x2="${x + Math.cos(a) * (RAD[e] + 10)}" y2="${y + Math.sin(a) * (RAD[e] + 10)}" stroke="var(--muted)" stroke-width="3" stroke-dasharray="3 3"/>`;
        }
        s += atomSVG(e, x, y);
      });
      if (res.ok) s += `<text x="0" y="110" text-anchor="middle" font-size="12" fill="var(--muted)">These atoms can bond together</text>`;
    }
    svg.innerHTML = s;
    svg.setAttribute("aria-label", m ? `Structure of ${m.name}` : "Loose atoms on the workbench");
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const { res, m } = info();
      return { counts: { ...S.counts }, ok: res.ok, type: res.type, formula: m ? m.f : null, name: m ? m.name : null, ionic: !!(m && m.ionic), maxBond: maxBond(m), made: [...S.made] };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const TEX = (f) => "$\\text{" + f.replace(/(\d+)/g, "}_{$1}\\text{") + "}$";
function quiz(r) {
  const cov = LIB.filter((m) => !m.ionic);
  const makers = [
    () => {
      const e = r.pick(["H", "C", "N", "O", "Cl", "S"]);
      return { q: `How many covalent bonds does a **${NAMES[e].toLowerCase()}** atom usually form?`, a: { kind: "num", value: VALENCE[e] },
        hints: ["Atoms share electrons until their outer shell is full.", e === "H" ? "Hydrogen's shell holds only 2 electrons." : `Count how many electrons ${NAMES[e].toLowerCase()} needs to reach 8 in its outer shell.`],
        steps: [`${NAMES[e]} usually forms ${VALENCE[e]} bond${VALENCE[e] > 1 ? "s" : ""}.`], data: { e } };
    },
    () => {
      const m = r.pick(cov.filter((x) => x.atoms.length >= 2));
      const wrongs = ["CH3", "CH5", "H3O", "NH4", "OH", "CO", "NH2", "H2Cl", "C2H5", "HO2", "N2H", "HS", "CCl3", "CH2"].filter((w) => !canBond(countsOf(w)).ok);
      return mc(r, { q: "Which formula describes a neutral molecule in which every atom has its usual number of bonds (H 1, O 2, N 3, C 4, Cl 1, S 2)?",
        correct: TEX(m.f), wrongs: wrongs.map(TEX),
        hints: ["Add up the bonding 'hands' of all the atoms: the total must be even.", "No atom may need more bonds than all the others together can offer."],
        steps: [`${m.f} (${m.name.toLowerCase()}) works: ${m.bonds.map(([i, j, o]) => `${m.atoms[i][0]}${["", "–", "=", "≡"][o]}${m.atoms[j][0]}`).join(", ")}.`], data: { f: m.f } });
    },
    () => {
      const m = r.pick(LIB.filter((x) => x.atoms.length >= 2));
      return mc(r, { q: `What is the name of ${TEX(m.f)}?`, correct: m.name, wrongs: LIB.filter((x) => x !== m).map((x) => x.name),
        hints: ["Read the symbols: H hydrogen, C carbon, N nitrogen, O oxygen, Cl chlorine, Na sodium, Mg magnesium.", "The subscripts tell how many of each atom."],
        steps: [`${m.f} is ${m.name.toLowerCase()}.`], data: { f: m.f } });
    },
    () => {
      const [cat, an] = r.pick([["Na", "Cl"], ["Mg", "Cl"], ["Na", "O"], ["Mg", "O"], ["Na", "S"], ["Mg", "S"]]);
      const qc = ION[cat], qa = -ION[an];
      const nc = qa / gcd2(qc, qa), na = qc / gcd2(qc, qa), f = cat + (nc > 1 ? nc : "") + an + (na > 1 ? na : "");
      const sup = (q, s) => `${q > 1 ? q : ""}${s}`;
      const cands = [[1, 1], [1, 2], [2, 1], [1, 3], [2, 3]].map(([a, b]) => cat + (a > 1 ? a : "") + an + (b > 1 ? b : ""));
      return mc(r, { q: `${NAMES[cat]} forms ${cat}$^{${sup(qc, "+")}}$ ions and ${NAMES[an].toLowerCase()} forms ${an}$^{${sup(qa, "-")}}$ ions. What is the formula of the compound?`,
        correct: TEX(f), wrongs: cands.map(TEX),
        hints: ["The total positive charge must cancel the total negative charge.", `Each ${cat} gives +${qc}; each ${an} gives −${qa}.`],
        steps: [`${nc} × (+${qc}) + ${na} × (−${qa}) = 0.`, `Formula: ${f}.`], data: { cat, an } });
    },
  ];
  return makers.map((f) => f());
}
function gcd2(a, b) { return b ? gcd2(b, a % b) : a; }

export default {
  id: ID, title: "Molecule builder", area: "science", category: "chemistry",
  grades: ["5", "6", "7", "8", "9", "10"], icon: "🧬",
  desc: "Combine atoms by their bonding rules to make water, carbon dioxide, methane, salt and more.",
  lesson: `Atoms join together to fill their outer electron shells. In a **covalent** bond two non-metal atoms **share** a pair of electrons. Each kind of atom has a usual number of bonds, its **valence**: hydrogen 1, oxygen 2, nitrogen 3, carbon 4.

Two atoms can share one, two or three pairs: a single, **double** or **triple** bond. In carbon dioxide, carbon makes two double bonds, one to each oxygen, giving it four bonds in total.

Metals such as sodium and magnesium instead **give away** electrons and become positive **ions**, while non-metals take them and become negative ions. Opposite charges attract, forming an **ionic** compound. The charges must cancel, so magnesium (2+) needs two chloride ions (1− each): MgCl₂.`,
  mount,
  challenges: [
    { text: "Build a **water** molecule.", check: (s) => s.formula === "H2O", hint: "Oxygen makes 2 bonds, and each hydrogen makes 1." },
    { text: "Build **carbon dioxide**.", check: (s) => s.formula === "CO2", hint: "Carbon needs 4 bonds and each oxygen 2, so use double bonds." },
    { text: "Build **methane** and **ammonia**.", check: (s) => s.made.includes("CH4") && s.made.includes("NH3"), hint: "Give carbon 4 hydrogens; give nitrogen 3." },
    { text: "Make any **ionic compound**.", check: (s) => s.ionic, hint: "Pair sodium or magnesium with chlorine, oxygen or sulfur so the charges cancel." },
    { text: "Build a molecule containing a **triple bond**.", check: (s) => s.maxBond === 3, hint: "Two nitrogen atoms (3 bonds each) share three pairs; HCN and C₂H₂ also work." },
  ],
  quiz,
};
