// FreeArithmetic sim: Concentration & molarity. Pure model exported for tests; DOM only inside mount().
// Saturation limits are approximate values at 25 °C (mol per litre of solution), ignoring volume change on dissolving.

/* ------------------------------------------------------------------ model */
const SOLUTES = [
  { id: "cuso4", name: "Copper(II) sulfate", f: "CuSO4", M: 159.61, csat: 1.38, rgb: [37, 99, 235] },
  { id: "kmno4", name: "Potassium permanganate", f: "KMnO4", M: 158.03, csat: 0.48, rgb: [126, 34, 206] },
  { id: "k2cr2o7", name: "Potassium dichromate", f: "K2Cr2O7", M: 294.18, csat: 0.5, rgb: [234, 88, 12] },
  { id: "nacl", name: "Sodium chloride", f: "NaCl", M: 58.44, csat: 5.4, rgb: [148, 163, 184] },
];
const molarity = (n, V) => (V > 0 ? n / V : 0);
const moles = (c, V) => c * V;
const grams = (n, M) => n * M;
const molesFromGrams = (g, M) => g / M;
const dilute = (c1, v1, v2) => (c1 * v1) / v2;
function dissolve(n, V, csat) {
  const cap = csat * V;
  const dissolved = Math.min(n, cap), solid = Math.max(0, n - cap);
  return { dissolved, solid, conc: molarity(dissolved, V), saturated: n >= cap - 1e-9 };
}
export const model = { SOLUTES, molarity, moles, grams, molesFromGrams, dilute, dissolve };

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
@media (min-width:760px){.${P}{grid-template-columns:minmax(0,1.2fr) minmax(260px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}
function fitCanvas(cv, onSize) {
  const ro = new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d));
    const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); onSize(r.width, r.height);
  });
  ro.observe(cv);
  return ro;
}

/* ------------------------------------------------------------------- view */
const ID = "solutions", P = "sim-solutions";
const MINV = 0.1, MAXV = 1.0;
const fHTML = (f) => f.replace(/(\d+)/g, "<sub>$1</sub>");
const CSS = baseCSS(P) + `
.${P}-stage canvas{height:min(56vh,420px);min-height:260px}
.${P}-meter{height:14px;border-radius:7px;background:var(--line);overflow:hidden}
.${P}-meter span{display:block;height:100%;background:var(--accent);transition:width .2s}
.${P}-sat{font-weight:700;color:#ea580c}
.${P}-grp{display:grid;grid-template-columns:auto 1fr;gap:6px 8px;align-items:center}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { sol: SOLUTES[0], n: 0, V: 0.5, evapCrystals: false, last: null };
  const cv = h("canvas", { role: "img", "aria-label": "Beaker of solution" });
  const sel = h("select", { "aria-label": "Choose a solute", onchange: () => { S.sol = SOLUTES.find((s) => s.id === sel.value); S.n = 0; S.evapCrystals = false; resetParticles(); render(); changed(); } },
    ...SOLUTES.map((s) => h("option", { value: s.id }, `${s.name} (${s.f})`)));
  const btn = (label, fn, aria) => h(`button.${P}-btn`, { type: "button", onclick: fn, "aria-label": aria || label }, label);
  const bigEl = h(`div.${P}-big`, { "aria-live": "polite" }), satEl = h(`div.${P}-sat`, { "aria-live": "polite" });
  const meter = h(`div.${P}-meter`, { role: "meter", "aria-label": "Concentration compared with saturation", "aria-valuemin": "0", "aria-valuemax": "100" }, h("span"));
  const dl = h(`dl.${P}-read`);
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, cv),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Concentration"), bigEl, meter, satEl, h("div", { style: "height:6px" }), dl),
      h(`div.${P}-row`, {}, sel),
      h(`div.${P}-grp`, {},
        h(`span.${P}-label`, {}, "Solute"), h(`div.${P}-row`, {}, btn("+0.01 mol", () => addSolute(0.01), "Add 0.01 mole of solute"), btn("+0.05 mol", () => addSolute(0.05), "Add 0.05 mole of solute")),
        h(`span.${P}-label`, {}, "Water"), h(`div.${P}-row`, {}, btn("+50 mL", () => addWater(0.05), "Add 50 millilitres of water"), btn("Evaporate 50 mL", () => evaporate(0.05))),
        h(`span.${P}-label`, {}, "Beaker"), h(`div.${P}-row`, {}, btn("Pour out 50 mL", () => drain(0.05), "Pour out 50 millilitres of solution"), btn("Reset", () => { S.n = 0; S.V = 0.5; S.evapCrystals = false; resetParticles(); render(); changed(); }))),
      h(`div.${P}-label`, {}, "Molarity = moles of solute ÷ litres of solution. Coloured solutes look darker as the concentration rises.")));
  root.append(wrap);
  const res = () => dissolve(S.n, S.V, S.sol.csat);
  function addSolute(x) { S.n = Math.round((S.n + x) * 1000) / 1000; S.last = "solute"; render(); changed(); }
  function addWater(x) { S.V = Math.min(MAXV, Math.round((S.V + x) * 1000) / 1000); S.last = "water"; render(); changed(); }
  function evaporate(x) {
    const before = res().solid;
    S.V = Math.max(MINV, Math.round((S.V - x) * 1000) / 1000); S.last = "evap";
    if (before <= 1e-9 && res().solid > 1e-9) S.evapCrystals = true;
    render(); changed();
  }
  function drain(x) {
    const r0 = res(), take = Math.min(x, S.V - MINV);
    if (take <= 0) return;
    S.n = Math.max(0, S.n - r0.conc * take); // dissolved solute leaves with the liquid; solid stays
    S.V = Math.round((S.V - take) * 1000) / 1000; S.last = "drain";
    render(); changed();
  }
  // particles (positions in 0..1 of the liquid box)
  const maxParts = ctx.lowEnd ? 40 : 110;
  let parts = [];
  const resetParticles = () => { parts = []; };
  let W = 300, H = 300;
  const ro = fitCanvas(cv, (w, hh) => { W = w; H = hh; draw(); });
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function draw() {
    const g = cv.getContext("2d"), r0 = res(), sol = S.sol;
    g.clearRect(0, 0, W, H);
    const bw = Math.min(W * 0.62, H * 0.7), bh = Math.min(H * 0.82, bw * 1.2), bx = (W - bw) / 2, by = H - bh - 14;
    const lh = (bh - 10) * (S.V / MAXV), ly = by + bh - lh;
    const frac = Math.min(1, r0.conc / sol.csat);
    const [cr, cg, cb] = sol.rgb;
    g.fillStyle = `rgba(${cr},${cg},${cb},${(sol.id === "nacl" ? 0.05 : 0.08) + (sol.id === "nacl" ? 0.12 : 0.82) * frac})`;
    g.fillRect(bx, ly, bw, lh);
    g.fillStyle = "rgba(125,211,252,.18)";
    g.fillRect(bx, ly, bw, lh);
    // dissolved particles
    const want = Math.round(frac * maxParts);
    while (parts.length < want) parts.push({ x: Math.random(), y: Math.random(), vx: 0, vy: 0 });
    if (parts.length > want) parts.length = want;
    g.fillStyle = `rgb(${cr},${cg},${cb})`;
    for (const p of parts) { g.beginPath(); g.arc(bx + 6 + p.x * (bw - 12), ly + 6 + p.y * Math.max(1, lh - 12), 2.6, 0, 6.283); g.fill(); }
    // undissolved crystals
    const nc = Math.min(80, Math.ceil(r0.solid / 0.01));
    for (let i = 0; i < nc; i++) {
      const row = Math.floor(i / 20), col = i % 20;
      const x = bx + 8 + (col + (row % 2) * 0.5) * ((bw - 16) / 20), y = by + bh - 8 - row * 7;
      g.fillStyle = `rgb(${Math.round(cr * 0.75)},${Math.round(cg * 0.75)},${Math.round(cb * 0.75)})`;
      g.fillRect(x, y - 5, 6, 6);
    }
    // beaker outline and scale
    g.strokeStyle = css("--muted", "#888"); g.lineWidth = 3; g.lineJoin = "round";
    g.beginPath(); g.moveTo(bx - 6, by - 6); g.lineTo(bx, by); g.lineTo(bx, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by); g.lineTo(bx + bw + 6, by - 6); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "11px system-ui,sans-serif"; g.lineWidth = 1.5;
    for (let v = 0.2; v <= MAXV + 1e-9; v += 0.2) {
      const y = by + bh - (bh - 10) * (v / MAXV);
      g.beginPath(); g.moveTo(bx + bw - 14, y); g.lineTo(bx + bw, y); g.stroke();
      g.fillText(`${Math.round(v * 1000)} mL`, bx + bw + 6, y + 4);
    }
    g.fillStyle = css("--text", "#111"); g.font = "600 13px system-ui,sans-serif";
    g.fillText(`${(S.V * 1000).toFixed(0)} mL`, bx + 8, ly - 6 < 14 ? 14 : ly - 6);
  }
  // gentle random motion of particles
  let raf = 0, last = 0;
  const animate = !ctx.reducedMotion;
  function tick(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    for (const p of parts) {
      p.vx += (Math.random() - 0.5) * 0.6 * dt; p.vy += (Math.random() - 0.5) * 0.6 * dt;
      p.vx *= 0.96; p.vy *= 0.96; p.x += p.vx * dt * 4; p.y += p.vy * dt * 4;
      if (p.x < 0 || p.x > 1) { p.vx *= -1; p.x = Math.max(0, Math.min(1, p.x)); }
      if (p.y < 0 || p.y > 1) { p.vy *= -1; p.y = Math.max(0, Math.min(1, p.y)); }
    }
    draw();
    raf = requestAnimationFrame(tick);
  }
  const start = () => { if (animate && !raf && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  function render() {
    const r0 = res(), sol = S.sol;
    bigEl.textContent = `${r0.conc.toFixed(3)} mol/L`;
    const pct = Math.min(100, (r0.conc / sol.csat) * 100);
    meter.firstChild.style.width = `${pct}%`; meter.setAttribute("aria-valuenow", pct.toFixed(0));
    satEl.textContent = r0.saturated && S.n > 0 ? (r0.solid > 1e-9 ? "Saturated: extra solid will not dissolve." : "Just saturated.") : "";
    dl.innerHTML = `<dt>Solute</dt><dd>${sol.name} (${fHTML(sol.f)}), ${sol.M} g/mol</dd><dt>Added</dt><dd>${S.n.toFixed(3)} mol = ${grams(S.n, sol.M).toFixed(1)} g</dd>` +
      `<dt>Dissolved</dt><dd>${r0.dissolved.toFixed(3)} mol</dd><dt>Undissolved</dt><dd>${r0.solid.toFixed(3)} mol</dd><dt>Volume</dt><dd>${S.V.toFixed(3)} L</dd><dt>Saturation limit</dt><dd>≈ ${sol.csat} mol/L</dd>`;
    cv.setAttribute("aria-label", `Beaker: ${(S.V * 1000).toFixed(0)} mL of ${r0.conc.toFixed(2)} molar ${sol.name.toLowerCase()}${r0.solid > 0 ? ", with undissolved crystals" : ""}`);
    draw();
  }
  sel.value = S.sol.id;
  render(); start();
  return {
    destroy() { stop(); ro.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() { const r0 = res(); return { solute: S.sol.id, n: S.n, V: S.V, conc: r0.conc, solid: r0.solid, saturated: r0.saturated && S.n > 0, crystalsByEvaporation: S.evapCrystals }; },
  };
}

/* ------------------------------------------------------------------- quiz */
const r3 = (x) => Math.round(x * 1000) / 1000;
function quiz(r) {
  const makers = [
    () => {
      const n = r.pick([0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2]), V = r.pick([0.25, 0.5, 1, 2]);
      return { q: `${n} mol of solute is dissolved to make ${V} L of solution. What is the molarity?`, a: { kind: "num", value: r3(n / V), tol: 0.001, unit: "M" }, unit: "mol/L",
        hints: ["Molarity = moles ÷ litres of solution.", `Divide ${n} by ${V}.`], steps: [`${n} ÷ ${V} = ${r3(n / V)} mol/L.`], data: { n, V } };
    },
    () => {
      const c = r.pick([0.1, 0.2, 0.4, 0.5, 1.5, 2]), mL = r.pick([100, 250, 500, 750]);
      return { q: `How many moles of solute are in ${mL} mL of a ${c} mol/L solution?`, a: { kind: "num", value: r3((c * mL) / 1000), tol: 0.001 }, unit: "mol",
        hints: ["Change millilitres to litres first (÷ 1000).", "Moles = molarity × litres."], steps: [`${mL} mL = ${mL / 1000} L.`, `${c} × ${mL / 1000} = ${r3((c * mL) / 1000)} mol.`], data: { c, mL } };
    },
    () => {
      const s = r.pick(SOLUTES), c = r.pick([0.1, 0.2, 0.25, 0.5]), V = r.pick([0.5, 1, 2]);
      const g = Math.round(c * V * s.M * 10) / 10;
      return { q: `What mass of ${s.name.toLowerCase()} (${s.f}, molar mass ${s.M} g/mol) is needed to make ${V} L of a ${c} mol/L solution? Round to 1 decimal place.`, a: { kind: "num", value: g, tol: 0.15 }, unit: "g",
        hints: ["First find the moles needed: molarity × volume.", "Then grams = moles × molar mass."], steps: [`Moles = ${c} × ${V} = ${r3(c * V)} mol.`, `Mass = ${r3(c * V)} × ${s.M} ≈ ${g} g.`], data: { id: s.id, c, V } };
    },
    () => {
      const c1 = r.pick([1, 2, 3, 6]), v1 = r.pick([50, 100, 200]), k = r.pick([2, 4, 5, 10]), v2 = v1 * k;
      return { q: `${v1} mL of a ${c1} mol/L solution is diluted with water to ${v2} mL. What is the new concentration?`, a: { kind: "num", value: r3(dilute(c1, v1, v2)), tol: 0.001 }, unit: "mol/L",
        hints: ["The moles of solute do not change when you add water.", "Use $c_1 V_1 = c_2 V_2$."], steps: [`$c_2 = \\dfrac{${c1} \\times ${v1}}{${v2}}$ = ${r3(dilute(c1, v1, v2))} mol/L.`], data: { c1, v1, v2 } };
    },
    () => {
      const s = r.pick(SOLUTES.filter((x) => x.id !== "nacl")), V = r.pick([0.25, 0.5, 1]);
      const fr = r.pick([0.4, 0.7, 1.3, 1.8]), n = Math.round(s.csat * V * fr * 100) / 100, sat = n > s.csat * V;
      return mc(r, { q: `About ${s.csat} mol of ${s.name.toLowerCase()} can dissolve per litre at 25 °C. If ${n} mol is stirred into ${V} L of water, will some solid stay undissolved?`,
        correct: sat ? "Yes, the solution is saturated and extra solid remains" : "No, it all dissolves",
        wrongs: ["Yes, the solution is saturated and extra solid remains", "No, it all dissolves"], n: 2,
        hints: [`The beaker can hold at most ${s.csat} × ${V} mol.`, "Compare that limit with the amount added."], steps: [`Limit: ${r3(s.csat * V)} mol; added: ${n} mol.`, sat ? "More was added than can dissolve, so solid remains." : "Less than the limit, so it all dissolves."], data: { id: s.id, n, V } });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Concentration & molarity", area: "science", category: "chemistry",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "🧫",
  desc: "Add solute, add or evaporate water and see molarity, colour and saturation change.",
  lesson: `A **solution** is a solute (here a coloured salt) spread evenly through a solvent (water). Its **concentration** tells how much solute is in a given volume. Chemists use **molarity**: $\\text{molarity} = \\dfrac{\\text{moles of solute}}{\\text{litres of solution}}$, written mol/L or M.

Adding solute raises the concentration and deepens the colour. Adding water **dilutes** it: the moles stay the same but the volume grows, so $c_1V_1 = c_2V_2$. Evaporating water does the reverse.

Each solute has a limit, its **solubility**. Once a solution is **saturated**, extra solid just sits at the bottom. Evaporate a saturated solution and crystals appear; add water and they dissolve again. Pouring some solution out keeps the concentration the same, because what is left is unchanged.`,
  mount,
  challenges: [
    { text: "Make a **0.50 mol/L copper(II) sulfate** solution.", check: (s) => s.solute === "cuso4" && Math.abs(s.conc - 0.5) <= 0.02, hint: "In 0.5 L you need 0.25 mol (five +0.05 mol scoops)." },
    { text: "Make exactly **0.5 L of a 0.20 mol/L** solution of any solute.", check: (s) => Math.abs(s.V - 0.5) < 0.001 && Math.abs(s.conc - 0.2) <= 0.005, hint: "0.20 × 0.5 = 0.10 mol of solute in 500 mL." },
    { text: "Make a **saturated** solution with solid left at the bottom.", check: (s) => s.solid > 0, hint: "Potassium permanganate saturates quickly (about 0.48 mol/L)." },
    { text: "Grow **crystals by evaporating** water from a solution that had no solid in it.", check: (s) => s.crystalsByEvaporation, hint: "Make a solution just under saturation, then evaporate water until crystals appear." },
  ],
  quiz,
};
