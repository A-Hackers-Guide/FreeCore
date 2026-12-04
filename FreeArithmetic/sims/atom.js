// FreeArithmetic sim: Build an atom. Pure model exported for tests; DOM only inside mount().
// See engine/contract.js section 8. All text and art original.
import { ELEMENTS } from "../subjects/science/physical.js";

/* ------------------------------------------------------------------ model */
// Stable (non-radioactive) isotopes, by proton number, for Z = 1..20 (mass numbers).
const STABLE = {
  1: [1, 2], 2: [3, 4], 3: [6, 7], 4: [9], 5: [10, 11], 6: [12, 13], 7: [14, 15], 8: [16, 17, 18], 9: [19],
  10: [20, 21, 22], 11: [23], 12: [24, 25, 26], 13: [27], 14: [28, 29, 30], 15: [31], 16: [32, 33, 34, 36],
  17: [35, 37], 18: [36, 38, 40], 19: [39, 41], 20: [40, 42, 43, 44, 46],
};
// Well-known radioactive isotopes that still last long enough to matter (half-life note).
const RADIO = { "1-3": "about 12 years", "6-14": "about 5,700 years", "19-40": "about 1.3 billion years", "20-48": "far longer than the age of the universe", "4-10": "about 1.4 million years", "13-26": "about 720,000 years", "17-36": "about 300,000 years", "20-41": "about 100,000 years", "11-22": "about 2.6 years", "15-32": "about 14 days", "16-35": "about 87 days" };
const MAX_P = 20, MAX_N = 30, MAX_E = 20;

const element = (p) => (p >= 1 && p <= ELEMENTS.length ? ELEMENTS[p - 1] : null);
const massNumber = (p, n) => p + n;
const charge = (p, e) => p - e;
const chargeLabel = (c) => (c === 0 ? "" : (Math.abs(c) === 1 ? "" : String(Math.abs(c))) + (c > 0 ? "+" : "-"));
// Bohr-style shell filling for up to 20 electrons: 2, 8, 8, then the 4th shell.
function shells(e) {
  const caps = [2, 8, 8, 2];
  const out = [];
  let left = Math.max(0, Math.min(e, 20));
  for (const c of caps) { if (left <= 0) break; const k = Math.min(c, left); out.push(k); left -= k; }
  return out;
}
const isotopeName = (p, n) => { const el = element(p); return el ? `${el.name}-${p + n}` : ""; };
const ionSymbol = (p, e) => { const el = element(p); return el ? el.sym + chargeLabel(charge(p, e)) : ""; };
const notation = (p, n, e) => { const el = element(p); return el ? { A: p + n, Z: p, sym: el.sym, charge: chargeLabel(p - e) } : null; };
function stability(p, n) {
  if (p < 1) return { kind: "none", text: "No protons yet, so this is not an element." };
  const A = p + n, list = STABLE[p] || [];
  if (list.includes(A)) return { kind: "stable", text: "Stable nucleus: this isotope occurs in nature and does not decay." };
  const key = `${p}-${A}`;
  const lo = Math.min(...list) - p, hi = Math.max(...list) - p;
  const dir = n < lo ? "too few neutrons" : n > hi ? "too many neutrons" : "an unlucky neutron count";
  if (RADIO[key]) return { kind: "radioactive", text: `Radioactive: it decays (half-life ${RADIO[key]}). It has ${dir} for lasting stability.` };
  return { kind: "unstable", text: `Unstable: ${dir} for this element. A nucleus like this would quickly break down.` };
}
function ionKind(p, e) {
  if (p < 1) return "";
  const c = p - e;
  return c === 0 ? "neutral atom" : c > 0 ? "positive ion (cation)" : "negative ion (anion)";
}
export const model = { STABLE, RADIO, MAX_P, MAX_N, MAX_E, element, massNumber, charge, chargeLabel, shells, isotopeName, ionSymbol, notation, stability, ionKind };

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
// Multiple choice with the right answer exactly once.
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "atom", P = "sim-atom";
const COL = { p: "#ef4444", n: "#9ca3af", e: "#3b82f6" };
const CSS = baseCSS(P) + `
.${P}-stage{aspect-ratio:1/1;max-height:70vh;display:flex;align-items:center;justify-content:center}
.${P}-stage svg{height:100%;width:auto;max-width:100%}
.${P}-ctl{display:grid;grid-template-columns:1fr auto auto auto;gap:6px;align-items:center}
.${P}-dot{display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-right:6px;vertical-align:-.05em}
.${P}-count{min-width:2.2em;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}
.${P}-sym{display:flex;align-items:center;gap:14px}
.${P}-nuc{display:inline-flex;align-items:center;font-size:2.4em;font-weight:700;line-height:1}
.${P}-pre{display:inline-flex;flex-direction:column;align-items:flex-end;font-size:.42em;line-height:1.15;margin-right:2px}
.${P}-chg{font-size:.42em;align-self:flex-start;margin-left:2px}
.${P}-hint{font-size:.92em}
.${P}-hint[data-k="stable"]{color:#16a34a}.${P}-hint[data-k="unstable"],.${P}-hint[data-k="radioactive"]{color:#ea580c}
@keyframes ${P}-spin{to{transform:rotate(360deg)}}
.${P}-orbit{transform-origin:150px 150px;animation:${P}-spin var(--dur,20s) linear infinite}
.${P}[data-still="1"] .${P}-orbit{animation:none}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { p: 0, n: 0, e: 0 };
  const still = ctx.reducedMotion || ctx.lowEnd;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 300 300");
  svg.setAttribute("role", "img");
  const stage = h(`div.${P}-stage`, {}, svg);

  const counts = {}, btns = {};
  const ctlRow = (k, label) => {
    counts[k] = h(`span.${P}-count`, { "aria-live": "polite" }, "0");
    const minus = h(`button.${P}-btn`, { type: "button", "aria-label": `Remove ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`, onclick: () => set(k, -1) }, "−");
    const plus = h(`button.${P}-btn`, { type: "button", "aria-label": `Add ${/^[aeiou]/i.test(label) ? "an" : "a"} ${label.toLowerCase()}`, onclick: () => set(k, +1) }, "+");
    btns[k] = { minus, plus };
    return [h("span", {}, h(`span.${P}-dot`, { style: `background:${COL[k]}` }), label + "s"), minus, counts[k], plus];
  };
  const nucEl = h(`div.${P}-nuc`, { "aria-hidden": "true" });
  const nameEl = h(`div.${P}-big`);
  const kindEl = h(`div.${P}-label`);
  const readA = h("dd"), readC = h("dd"), readShell = h("dd"), readIso = h("dd");
  const hintEl = h(`div.${P}-hint`, { "aria-live": "polite" });
  const wrap = h(`div.${P}`, { "data-still": still ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-sym`, {}, nucEl, h("div", {}, nameEl, kindEl))),
      h(`div.${P}-card.${P}-ctl`, {}, ...ctlRow("p", "Proton"), ...ctlRow("n", "Neutron"), ...ctlRow("e", "Electron")),
      h(`div.${P}-card`, {}, h(`dl.${P}-read`, {}, h("dt", {}, "Mass number"), readA, h("dt", {}, "Charge"), readC, h("dt", {}, "Shells"), readShell, h("dt", {}, "Isotope"), readIso), hintEl),
      h(`div.${P}-row`, {},
        h(`button.${P}-btn`, { type: "button", onclick: () => { const el = model.element(S.p); if (el) { S.e = S.p; render(); changed(); } } }, "Make neutral"),
        h(`button.${P}-btn`, { type: "button", onclick: () => { S.p = 0; S.n = 0; S.e = 0; render(); changed(); } }, "Reset"))));
  root.append(wrap);
  const changed = () => ctx.onChange && ctx.onChange();
  const MAX = { p: MAX_P, n: MAX_N, e: MAX_E };
  function set(k, d) {
    S[k] = Math.max(0, Math.min(MAX[k], S[k] + d));
    render(); changed();
  }
  const fmtC = (c) => (c === 0 ? "0" : (c > 0 ? "+" : "−") + Math.abs(c));
  function render() {
    for (const k of ["p", "n", "e"]) {
      counts[k].textContent = S[k];
      btns[k].minus.disabled = S[k] <= 0; btns[k].plus.disabled = S[k] >= MAX[k];
    }
    const el = model.element(S.p);
    const c = S.p - S.e;
    if (el) {
      const cl = model.chargeLabel(c).replace("-", "−");
      nucEl.innerHTML = `<span class="${P}-pre"><span>${S.p + S.n}</span><span>${S.p}</span></span>${el.sym}<span class="${P}-chg">${cl}</span>`;
      nameEl.textContent = el.name;
      kindEl.textContent = model.ionKind(S.p, S.e);
      readIso.textContent = model.isotopeName(S.p, S.n);
    } else {
      nucEl.textContent = "?"; nameEl.textContent = "No element"; kindEl.textContent = "Add a proton to start"; readIso.textContent = "—";
    }
    readA.textContent = S.p + S.n;
    readC.textContent = fmtC(c);
    const sh = model.shells(S.e);
    readShell.textContent = sh.length ? sh.join(", ") : "none";
    const st = model.stability(S.p, S.n);
    hintEl.dataset.k = st.kind; hintEl.textContent = st.text + (Math.abs(c) > 3 && el ? " Real ions rarely carry a charge bigger than 3." : "");
    drawSVG(sh);
    svg.setAttribute("aria-label", `Atom with ${S.p} protons, ${S.n} neutrons and ${S.e} electrons`);
  }
  function drawSVG(sh) {
    const R = [58, 86, 112, 136];
    let s = "";
    for (let i = 0; i < 4; i++) s += `<circle cx="150" cy="150" r="${R[i]}" fill="none" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="${i < sh.length ? "0" : "3 5"}"/>`;
    // nucleus: sunflower packing, protons and neutrons interleaved evenly
    const tot = S.p + S.n, pr = tot > 30 ? 5 : 6.5;
    const seq = [];
    let ap = 0, an = 0;
    for (let i = 0; i < tot; i++) {
      if (an >= S.n || (ap < S.p && ap * (S.n || 1) <= an * (S.p || 1))) { seq.push("p"); ap++; } else { seq.push("n"); an++; }
    }
    for (let i = tot - 1; i >= 0; i--) {
      const rad = pr * (tot > 30 ? 1.45 : 1.65) * Math.sqrt(i), ang = i * 2.39996;
      s += `<circle cx="${(150 + rad * Math.cos(ang)).toFixed(1)}" cy="${(150 + rad * Math.sin(ang)).toFixed(1)}" r="${pr}" fill="${COL[seq[i]]}" stroke="rgba(0,0,0,.35)" stroke-width=".8"/>`;
    }
    if (tot === 0) s += `<text x="150" y="155" text-anchor="middle" fill="var(--muted)" font-size="12">empty nucleus</text>`;
    sh.forEach((k, i) => {
      let g = `<g class="${P}-orbit" style="--dur:${14 + i * 7}s">`;
      for (let j = 0; j < k; j++) {
        const a = (j / k) * Math.PI * 2 - Math.PI / 2 + i * 0.4;
        g += `<circle cx="${(150 + R[i] * Math.cos(a)).toFixed(1)}" cy="${(150 + R[i] * Math.sin(a)).toFixed(1)}" r="6" fill="${COL.e}" stroke="#fff" stroke-width="1.2"/>`;
      }
      s += g + "</g>";
    });
    svg.innerHTML = s;
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const el = model.element(S.p);
      return { p: S.p, n: S.n, e: S.e, sym: el ? el.sym : null, mass: S.p + S.n, charge: S.p - S.e, stable: model.stability(S.p, S.n).kind === "stable" };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const IONS = [[11, 1], [12, 2], [13, 3], [17, -1], [8, -2], [9, -1], [16, -2], [19, 1], [20, 2], [3, 1], [7, -3]];
function quiz(r) {
  const makers = [
    () => {
      const z = r.int(1, 20), A = r.pick(STABLE[z]), el = ELEMENTS[z - 1];
      return { q: `How many **neutrons** are in one atom of ${el.name}-${A}?`, a: { kind: "num", value: A - z },
        hints: [`The number after the name is the mass number: protons + neutrons = ${A}.`, `${el.name} always has ${z} protons (its atomic number).`],
        steps: [`Mass number ${A} counts protons and neutrons together.`, `${el.name} has ${z} protons.`, `Neutrons = ${A} − ${z} = ${A - z}.`], data: { z, A } };
    },
    () => {
      const z = r.int(3, 20), c = r.pick([-3, -2, -1, 1, 2, 3]), e = z - c;
      return { q: `A particle has ${z} protons and ${e} electrons. What is its overall **charge**? (Give a signed number, e.g. −2.)`, a: { kind: "num", value: c },
        hints: ["Each proton is +1 and each electron is −1.", `Charge = protons − electrons = ${z} − ${e}.`],
        steps: [`Charge = ${z} − ${e} = ${c > 0 ? "+" : ""}${c}.`], data: { z, e } };
    },
    () => {
      const z = r.int(1, 20), el = ELEMENTS[z - 1];
      const wrongs = [z - 1, z + 1, z + 2, z - 2, z + 8, z - 8].filter((k) => k >= 1 && k <= 36).map((k) => ELEMENTS[k - 1].name);
      return mc(r, { q: `An atom has **${z} protons**. Which element is it?`, correct: el.name, wrongs,
        hints: ["The number of protons (the atomic number) decides the element.", "Count across the periodic table from hydrogen (1)."],
        steps: [`Atomic number ${z} belongs to ${el.name} (${el.sym}).`], data: { z } });
    },
    () => {
      const [z, c] = r.pick(IONS), el = ELEMENTS[z - 1], lab = model.chargeLabel(c).replace("-", "−");
      return { q: `How many **electrons** does the ion ${el.sym}$^{${model.chargeLabel(c)}}$ have?`, a: { kind: "num", value: z - c },
        hints: [`${el.name} has ${z} protons.`, c > 0 ? `A ${lab} charge means ${c} electron${c > 1 ? "s were" : " was"} lost.` : `A ${lab} charge means ${-c} extra electron${c < -1 ? "s were" : " was"} gained.`],
        steps: [`Electrons = protons − charge = ${z} − (${c}) = ${z - c}.`], data: { z, c } };
    },
    () => {
      const z = r.int(1, 20), A = r.pick(STABLE[z]), el = ELEMENTS[z - 1];
      return { q: `An atom of ${el.name.toLowerCase()} has ${z} protons and ${A - z} neutrons. What is its **mass number**?`, a: { kind: "num", value: A },
        hints: ["Electrons are so light they are not counted.", "Add protons and neutrons."], steps: [`${z} + ${A - z} = ${A}.`], data: { z, n: A - z } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Build an atom", area: "science", category: "chemistry",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"], icon: "⚛️",
  desc: "Add protons, neutrons and electrons to build atoms, isotopes and ions.",
  lesson: `Every atom has a tiny, heavy **nucleus** made of protons (+1 charge) and neutrons (no charge), surrounded by much lighter **electrons** (−1 charge).

The number of **protons** decides the element: 1 is hydrogen, 6 is carbon, 8 is oxygen. Change the protons and you change the element.

The **mass number** counts protons plus neutrons. Atoms of one element with different neutron counts are **isotopes**, written like carbon-13 or with the mass number on top and the proton number below the symbol. Only some neutron counts make a stable nucleus.

If electrons and protons are unequal the atom becomes an **ion**: fewer electrons gives a positive ion, extra electrons a negative ion. Electrons fill shells from the inside out: 2 in the first, then 8, then 8.`,
  mount,
  challenges: [
    { text: "Build a neutral **helium-4** atom.", check: (s) => s.p === 2 && s.n === 2 && s.e === 2, hint: "Helium has 2 protons. Mass number 4 means 2 neutrons too." },
    { text: "Build a neutral **carbon-13** atom.", check: (s) => s.p === 6 && s.n === 7 && s.e === 6, hint: "Carbon has 6 protons; 13 − 6 = 7 neutrons." },
    { text: "Make a **sodium ion**, Na$^{+}$, with a stable nucleus.", check: (s) => s.p === 11 && s.e === 10 && s.stable, hint: "Sodium has 11 protons and its only stable isotope is sodium-23. A + charge needs one electron fewer than protons." },
    { text: "Make an **oxide ion**, O$^{2-}$, with a stable nucleus.", check: (s) => s.p === 8 && s.e === 10 && s.stable, hint: "Oxygen has 8 protons; stable isotopes are oxygen-16, 17 and 18. Add two extra electrons." },
    { text: "Build an **unstable** isotope of any element (the hint turns orange).", check: (s) => s.p > 0 && !s.stable, hint: "Give a light element far too many or too few neutrons, e.g. 1 proton and 3 neutrons." },
  ],
  quiz,
};
