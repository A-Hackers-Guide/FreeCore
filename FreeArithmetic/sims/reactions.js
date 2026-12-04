// FreeArithmetic sim: Balancing chemical equations. Pure model exported for tests; DOM only inside mount().
import { ELEMENTS } from "../subjects/science/physical.js";

/* ------------------------------------------------------------------ model */
// [reactants, products, balanced coefficients (lowest whole numbers), level 1..3, name]
const EQUATIONS = [
  [["H2", "O2"], ["H2O"], [2, 1, 2], 1, "Making water"],
  [["N2", "H2"], ["NH3"], [1, 3, 2], 1, "Making ammonia"],
  [["Na", "Cl2"], ["NaCl"], [2, 1, 2], 1, "Making table salt"],
  [["Mg", "O2"], ["MgO"], [2, 1, 2], 1, "Burning magnesium"],
  [["H2", "Cl2"], ["HCl"], [1, 1, 2], 1, "Making hydrogen chloride"],
  [["C", "O2"], ["CO2"], [1, 1, 1], 1, "Burning carbon"],
  [["K", "Br2"], ["KBr"], [2, 1, 2], 1, "Potassium and bromine"],
  [["H2O2"], ["H2O", "O2"], [2, 2, 1], 1, "Hydrogen peroxide breaking down"],
  [["Zn", "HCl"], ["ZnCl2", "H2"], [1, 2, 1, 1], 1, "Zinc in acid"],
  [["CaCO3"], ["CaO", "CO2"], [1, 1, 1], 1, "Heating limestone"],
  [["CH4", "O2"], ["CO2", "H2O"], [1, 2, 1, 2], 2, "Burning methane"],
  [["Al", "O2"], ["Al2O3"], [4, 3, 2], 2, "Aluminium oxide forming"],
  [["Fe", "O2"], ["Fe2O3"], [4, 3, 2], 2, "Iron rusting (simplified)"],
  [["KClO3"], ["KCl", "O2"], [2, 2, 3], 2, "Heating potassium chlorate"],
  [["NaOH", "H2SO4"], ["Na2SO4", "H2O"], [2, 1, 1, 2], 2, "Neutralising sulfuric acid"],
  [["Fe2O3", "CO"], ["Fe", "CO2"], [1, 3, 2, 3], 2, "Blast furnace"],
  [["C3H8", "O2"], ["CO2", "H2O"], [1, 5, 3, 4], 2, "Burning propane"],
  [["Al", "HCl"], ["AlCl3", "H2"], [2, 6, 2, 3], 2, "Aluminium in acid"],
  [["N2", "O2"], ["NO2"], [1, 2, 2], 2, "Making nitrogen dioxide"],
  [["Ca(OH)2", "HCl"], ["CaCl2", "H2O"], [1, 2, 1, 2], 2, "Neutralising with slaked lime"],
  [["P4", "O2"], ["P4O10"], [1, 5, 1], 2, "Burning phosphorus"],
  [["C2H6", "O2"], ["CO2", "H2O"], [2, 7, 4, 6], 3, "Burning ethane"],
  [["C6H12O6", "O2"], ["CO2", "H2O"], [1, 6, 6, 6], 3, "Cellular respiration"],
  [["CO2", "H2O"], ["C6H12O6", "O2"], [6, 6, 1, 6], 3, "Photosynthesis"],
  [["NH3", "O2"], ["NO", "H2O"], [4, 5, 4, 6], 3, "Oxidising ammonia"],
  [["C4H10", "O2"], ["CO2", "H2O"], [2, 13, 8, 10], 3, "Burning butane"],
  [["Fe", "H2O"], ["Fe3O4", "H2"], [3, 4, 1, 4], 3, "Iron and steam"],
  [["Cu", "HNO3"], ["Cu(NO3)2", "NO", "H2O"], [3, 8, 3, 2, 4], 3, "Copper in dilute nitric acid"],
  [["Al2(SO4)3", "Ca(OH)2"], ["Al(OH)3", "CaSO4"], [1, 3, 2, 3], 3, "Water treatment"],
  [["C8H18", "O2"], ["CO2", "H2O"], [2, 25, 16, 18], 3, "Burning octane (petrol)"],
  [["Pb(NO3)2"], ["PbO", "NO2", "O2"], [2, 2, 4, 1], 3, "Heating lead nitrate"],
  [["FeS2", "O2"], ["Fe2O3", "SO2"], [4, 11, 2, 8], 3, "Roasting pyrite"],
  [["Ca3(PO4)2", "H2SO4"], ["CaSO4", "H3PO4"], [1, 3, 3, 2], 3, "Making phosphoric acid"],
].map(([re, pr, co, level, name]) => ({ id: re.join("+") + "=" + pr.join("+"), re, pr, co, level, name }));

// Parse a formula like "Ca3(PO4)2" into { Ca: 3, P: 2, O: 8 }.
function parseFormula(f) {
  let i = 0;
  const num = () => { let s = ""; while (i < f.length && /\d/.test(f[i])) s += f[i++]; return s ? Number(s) : 1; };
  function group() {
    const out = {};
    while (i < f.length && f[i] !== ")") {
      let part;
      if (f[i] === "(") { i++; part = group(); i++; }
      else {
        const m = /^[A-Z][a-z]?/.exec(f.slice(i));
        if (!m) throw new Error("bad formula " + f);
        i += m[0].length; part = { [m[0]]: 1 };
      }
      const k = num();
      for (const [el, n] of Object.entries(part)) out[el] = (out[el] || 0) + n * k;
    }
    return out;
  }
  return group();
}
function sideCounts(species, coefs) {
  const out = {};
  species.forEach((f, j) => { for (const [el, n] of Object.entries(parseFormula(f))) out[el] = (out[el] || 0) + n * coefs[j]; });
  return out;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
function check(eq, coefs) {
  const nr = eq.re.length;
  const L = sideCounts(eq.re, coefs.slice(0, nr)), R = sideCounts(eq.pr, coefs.slice(nr));
  const els = [...new Set([...Object.keys(L), ...Object.keys(R)])];
  const balanced = coefs.every((c) => c >= 1) && els.every((e) => (L[e] || 0) === (R[e] || 0));
  const simplest = coefs.reduce(gcd, 0) === 1;
  return { L, R, els, balanced, simplest };
}
export const model = { EQUATIONS, parseFormula, sideCounts, check, gcd };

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
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible,.${P} input:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P} svg,.${P} canvas{display:block;width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "reactions", P = "sim-reactions";
const ACOL = { H: "#f1f5f9", C: "#475569", O: "#ef4444", N: "#3b82f6", Cl: "#22c55e", Na: "#a855f7", K: "#8b5cf6", Mg: "#14b8a6", S: "#eab308",
  Fe: "#f97316", Al: "#94a3b8", Ca: "#84cc16", Zn: "#64748b", Br: "#b45309", P: "#fb923c", Cu: "#d97706", Pb: "#6b7280" };
const nameOf = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e.name]));
const fHTML = (f) => f.replace(/(\d+)/g, "<sub>$1</sub>");
const fTeX = (f) => f.replace(/(\d+)/g, "_{$1}");
const CSS = baseCSS(P) + `
.${P}-eq{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:center;gap:6px 8px;padding:14px 8px}
.${P}-sp{display:flex;flex-direction:column;align-items:center;gap:4px}
.${P}-f{font-size:1.25em;font-weight:700;white-space:nowrap}
.${P}-f span{color:var(--accent)}
.${P}-op{font-size:1.4em;padding-bottom:44px;color:var(--muted)}
.${P}-step{display:flex;align-items:center;gap:2px}
.${P}-step .${P}-btn{min-width:36px;padding:4px 0}
.${P}-num{width:3.1em;text-align:center;font:inherit;font-weight:700;min-height:40px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--text)}
.${P}-pics{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;padding:0 10px 10px}
.${P}-side{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-content:center;min-height:70px;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px}
.${P}-mol{display:inline-flex;flex-wrap:wrap;width:max-content;max-width:64px;gap:1px;padding:2px;border-radius:8px;border:1px dashed var(--line)}
.${P}-at{width:11px;height:11px;border-radius:50%;border:1px solid rgba(0,0,0,.45)}
.${P}-more{font-size:.8em;color:var(--muted);align-self:center}
.${P}-bars{display:grid;grid-template-columns:auto 1fr 2.4em 1fr;gap:4px 6px;align-items:center;font-variant-numeric:tabular-nums}
.${P}-bl{height:16px;background:var(--line);border-radius:8px;display:flex;justify-content:flex-end;overflow:hidden}
.${P}-br{height:16px;background:var(--line);border-radius:8px;display:flex;overflow:hidden}
.${P}-fill{height:100%;border-radius:8px;transition:width .2s}
.${P}[data-still="1"] .${P}-fill{transition:none}
.${P}-status{font-weight:700;padding:8px 12px;border-radius:10px;text-align:center}
.${P}-status[data-ok="1"]{background:#16a34a;color:#fff}
.${P}-status[data-ok="0"]{background:var(--panel);border:1px solid var(--line)}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { level: 1, idx: 0, coefs: [], solved: new Set(), reveal: false };
  const list = () => EQUATIONS.filter((e) => e.level === S.level);
  const eqEl = h(`div.${P}-eq`), picsEl = h(`div.${P}-pics`), barsEl = h(`div.${P}-bars`, { role: "table", "aria-label": "Atom counts on each side" });
  const status = h(`div.${P}-status`, { "aria-live": "polite" });
  const titleEl = h(`div.${P}-big`), subEl = h(`div.${P}-label`);
  const levelBtns = [1, 2, 3].map((l) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.level = l; S.idx = 0; load(); changed(); } }, ["Easy", "Medium", "Hard"][l - 1]));
  const solvedEl = h(`div.${P}-label`);
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    h(`div.${P}-stage`, {}, h("div", { style: "padding:10px 12px 0" }, titleEl, subEl), eqEl, picsEl),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, ...levelBtns),
      status,
      h(`div.${P}-card`, {}, h(`div.${P}-label`, { style: "margin-bottom:6px" }, "Atoms on each side (reactants | products)"), barsEl),
      h(`div.${P}-row`, {},
        h(`button.${P}-btn`, { type: "button", "aria-label": "Previous equation", onclick: () => { S.idx = (S.idx - 1 + list().length) % list().length; load(); changed(); } }, "◀ Prev"),
        h(`button.${P}-btn`, { type: "button", "aria-label": "Next equation", onclick: () => { S.idx = (S.idx + 1) % list().length; load(); changed(); } }, "Next ▶"),
        h(`button.${P}-btn`, { type: "button", onclick: () => { S.coefs = S.coefs.map(() => 1); render(); changed(); } }, "Reset"),
        h(`button.${P}-btn`, { type: "button", onclick: () => { const e = cur(); S.coefs = e.co.slice(); S.reveal = true; render(); changed(); } }, "Show answer")),
      solvedEl));
  root.append(wrap);
  const cur = () => list()[S.idx];
  const inputs = [];
  function load() {
    const e = cur();
    S.coefs = e.co.map(() => 1); S.reveal = false;
    levelBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === S.level)));
    titleEl.textContent = e.name;
    subEl.textContent = `Equation ${S.idx + 1} of ${list().length} · ${["easy", "medium", "hard"][S.level - 1]}`;
    eqEl.innerHTML = ""; inputs.length = 0;
    const all = [...e.re, "→", ...e.pr];
    let j = 0;
    all.forEach((f, k) => {
      if (f === "→") { eqEl.append(h(`div.${P}-op`, { "aria-hidden": "true" }, "→")); return; }
      if (k > 0 && all[k - 1] !== "→") eqEl.append(h(`div.${P}-op`, { "aria-hidden": "true" }, "+"));
      const idx = j++;
      const inp = h(`input.${P}-num`, { type: "number", min: "1", max: "30", inputmode: "numeric", value: "1", "aria-label": `Coefficient for ${f}`,
        onchange: () => { setC(idx, parseInt(inp.value, 10) || 1); } });
      inputs.push(inp);
      eqEl.append(h(`div.${P}-sp`, {},
        h(`div.${P}-f`, { html: `<span data-c></span>${fHTML(f)}` }),
        h(`div.${P}-step`, {},
          h(`button.${P}-btn`, { type: "button", "aria-label": `Decrease ${f}`, onclick: () => setC(idx, S.coefs[idx] - 1) }, "−"),
          inp,
          h(`button.${P}-btn`, { type: "button", "aria-label": `Increase ${f}`, onclick: () => setC(idx, S.coefs[idx] + 1) }, "+"))));
    });
    render();
  }
  function setC(i, v) { S.coefs[i] = Math.max(1, Math.min(30, v)); render(); changed(); }
  function molPic(f, n) {
    const counts = parseFormula(f), atoms = [];
    for (const [el, k] of Object.entries(counts)) for (let i = 0; i < k; i++) atoms.push(el);
    const show = Math.min(n, 6), out = [];
    for (let i = 0; i < show; i++) out.push(`<span class="${P}-mol" title="${f}">${atoms.map((a) => `<span class="${P}-at" style="background:${ACOL[a] || "#ddd"}"></span>`).join("")}</span>`);
    if (n > show) out.push(`<span class="${P}-more">+${n - show} more</span>`);
    return out.join("");
  }
  function render() {
    const e = cur(), res = check(e, S.coefs);
    inputs.forEach((inp, i) => { if (document.activeElement !== inp || +inp.value !== S.coefs[i]) inp.value = S.coefs[i]; });
    eqEl.querySelectorAll("[data-c]").forEach((s, i) => { s.textContent = S.coefs[i] > 1 ? S.coefs[i] : ""; });
    const nr = e.re.length;
    picsEl.innerHTML = `<div class="${P}-side" aria-hidden="true">${e.re.map((f, i) => molPic(f, S.coefs[i])).join("")}</div><div class="${P}-op" style="padding:0">→</div><div class="${P}-side" aria-hidden="true">${e.pr.map((f, i) => molPic(f, S.coefs[nr + i])).join("")}</div>`;
    const max = Math.max(1, ...res.els.map((x) => Math.max(res.L[x] || 0, res.R[x] || 0)));
    barsEl.innerHTML = res.els.map((x) => {
      const l = res.L[x] || 0, r = res.R[x] || 0, ok = l === r, c = ok ? "#16a34a" : "#ea580c";
      return `<span role="row" style="display:contents"><span role="cell" title="${nameOf[x] || x}"><span class="${P}-at" style="display:inline-block;vertical-align:-1px;background:${ACOL[x] || "#ddd"}"></span> ${x}</span><span role="cell" class="${P}-bl" aria-label="${l} on the left"><span class="${P}-fill" style="width:${(100 * l) / max}%;background:${c}"></span></span><span role="cell" style="text-align:center;font-weight:700">${l}|${r}</span><span role="cell" class="${P}-br" aria-label="${r} on the right"><span class="${P}-fill" style="width:${(100 * r) / max}%;background:${c}"></span></span></span>`;
    }).join("");
    const done = res.balanced && res.simplest;
    if (done && !S.reveal) S.solved.add(e.id);
    status.dataset.ok = done ? "1" : "0";
    status.textContent = done ? (S.reveal ? "Balanced (answer shown). Try the next one yourself!" : "Balanced! Every atom is accounted for.")
      : res.balanced ? "Balanced, but the coefficients share a factor. Divide them down to the smallest whole numbers."
      : `Not balanced yet: ${res.els.filter((x) => (res.L[x] || 0) !== (res.R[x] || 0)).join(", ")} ${res.els.filter((x) => (res.L[x] || 0) !== (res.R[x] || 0)).length > 1 ? "differ" : "differs"}.`;
    solvedEl.textContent = `Solved by you: ${S.solved.size} equation${S.solved.size === 1 ? "" : "s"}.`;
  }
  load();
  return {
    destroy() { wrap.remove(); },
    state() {
      const e = cur(), res = check(e, S.coefs);
      return { eq: e.id, level: S.level, coefs: S.coefs.slice(), balanced: res.balanced && res.simplest, revealed: S.reveal, solved: [...S.solved], solvedCount: S.solved.size,
        solvedHard: [...S.solved].filter((id) => EQUATIONS.find((q) => q.id === id).level === 3).length };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const eqTeX = (e, co, blank = -1) => {
  const parts = [...e.re, ...e.pr].map((f, i) => (i === blank ? "\\blank\\," : co[i] > 1 ? co[i] : "") + "\\text{" + fTeX(f).replace(/_\{(\d+)\}/g, "}_{$1}\\text{") + "}");
  const nr = e.re.length;
  return "$" + parts.slice(0, nr).join(" + ") + " \\to " + parts.slice(nr).join(" + ") + "$";
};
function quiz(r) {
  const makers = [
    () => {
      const e = r.pick(EQUATIONS.filter((q) => q.level <= 2)), k = r.int(0, e.co.length - 1), f = [...e.re, ...e.pr][k];
      return { q: `Fill the blank so the equation balances (smallest whole numbers):\n\n${eqTeX(e, e.co, k)}`, a: { kind: "num", value: e.co[k] },
        hints: ["Count each kind of atom on both sides using the other coefficients.", `Find an element in ${f} and make its total match on both sides.`],
        steps: [`Balanced: ${eqTeX(e, e.co)}`, `The missing coefficient is ${e.co[k]}.`], data: { eq: e.id, k } };
    },
    () => {
      const e = r.pick(EQUATIONS), side = r.chance(0.5) ? "re" : "pr", nr = e.re.length;
      const co = side === "re" ? e.co.slice(0, nr) : e.co.slice(nr), counts = sideCounts(e[side], co);
      const el = r.pick(Object.keys(counts));
      return { q: `In ${eqTeX(e, e.co)}, how many **${nameOf[el].toLowerCase()} (${el}) atoms** are on the ${side === "re" ? "reactant (left)" : "product (right)"} side?`, a: { kind: "num", value: counts[el] },
        hints: ["Multiply the coefficient by the subscript for each substance that contains the atom.", "Brackets multiply everything inside them."],
        steps: [...e[side].map((f, i) => `${co[i]} × ${f}: ${co[i] * (parseFormula(f)[el] || 0)} ${el}`), `Total: ${counts[el]}.`], data: { eq: e.id, side, el } };
    },
    () => {
      const e = r.pick(EQUATIONS.filter((q) => q.co.length >= 3)), co = e.co.slice();
      const good = r.chance(0.5);
      if (!good) { const k = r.int(0, co.length - 1); co[k] += r.pick([1, 2]); }
      const res = check(e, co);
      return mc(r, { q: `Is this equation balanced?\n\n${eqTeX(e, co)}`, correct: res.balanced ? "Yes, it is balanced" : "No, it is not balanced", wrongs: ["Yes, it is balanced", "No, it is not balanced"], n: 2,
        hints: ["Count every element on both sides.", "One mismatched element is enough to make it unbalanced."],
        steps: [`Left: ${Object.entries(res.L).map(([a, b]) => `${b} ${a}`).join(", ")}; right: ${Object.entries(res.R).map(([a, b]) => `${b} ${a}`).join(", ")}.`, res.balanced ? "Every element matches, so it is balanced." : "The counts differ, so it is not balanced."], data: { eq: e.id, co } });
    },
    () => {
      const f = r.pick(["H2O", "CO2", "NH3", "CH4", "C6H12O6", "Ca(OH)2", "Al2(SO4)3", "H2SO4", "Cu(NO3)2", "C3H8"]), k = r.int(2, 5);
      const counts = parseFormula(f), tot = Object.values(counts).reduce((a, b) => a + b, 0) * k;
      return { q: `How many atoms **in total** are in $${k}\\text{${fTeX(f).replace(/_\{(\d+)\}/g, "}_{$1}\\text{")}}$?`, a: { kind: "num", value: tot },
        hints: ["Count the atoms in one formula unit first.", `Then multiply by the coefficient ${k}.`],
        steps: [`One ${f} has ${Object.entries(counts).map(([a, b]) => `${b} ${a}`).join(" + ")} = ${tot / k} atoms.`, `${k} × ${tot / k} = ${tot}.`], data: { f, k } };
    },
  ];
  return makers.map((f) => f());
}

export default {
  id: ID, title: "Balancing equations", area: "science", category: "chemistry",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "⚖️",
  desc: "Change coefficients until every atom on the left appears on the right.",
  lesson: `In a chemical reaction atoms are **rearranged**, never created or destroyed. That is the law of **conservation of mass**, so a correct equation has the same number of each kind of atom on both sides.

To balance, change only the big numbers in front of each formula, the **coefficients**. Never change the small subscripts: that would turn one substance into a different one (H₂O is water, H₂O₂ is hydrogen peroxide).

A good strategy: balance elements that appear in only one substance on each side first, leave lone elements such as O₂ or H₂ until last, and finish by checking every element. The bars turn green when a side matches. Use the smallest whole-number coefficients.`,
  mount,
  challenges: [
    { text: "Balance the equation for **making water** (Easy).", check: (s) => s.solved.includes("H2+O2=H2O"), hint: "Two water molecules need two oxygen atoms, which one O₂ supplies. Then fix hydrogen." },
    { text: "Balance the **combustion of methane** (Medium).", check: (s) => s.solved.includes("CH4+O2=CO2+H2O"), hint: "Carbon first (1 CO₂), hydrogen next (2 H₂O), oxygen last." },
    { text: "Balance **photosynthesis** (Hard).", check: (s) => s.solved.includes("CO2+H2O=C6H12O6+O2"), hint: "Six carbons in glucose need six CO₂; twelve hydrogens need six H₂O; then count oxygen." },
    { text: "Balance **5 different equations** without using Show answer.", check: (s) => s.solvedCount >= 5, hint: "Easy ones count too. Use Next to move on after each success." },
    { text: "Balance **2 hard equations** by yourself.", check: (s) => s.solvedHard >= 2, hint: "For a combustion, balance C, then H, then O; if O comes out odd, double everything." },
  ],
  quiz,
};
