// FreeArithmetic sim: pH scale. Pure model exported for tests; DOM only inside mount().
// Model: each liquid is treated as if its acidity came from a strong acid or base (net excess of H+ over OH-),
// so mixing and dilution follow charge balance with Kw = 1e-14 at 25 °C.

/* ------------------------------------------------------------------ model */
const KW = 1e-14;
const LIQUIDS = [
  { id: "stomach", name: "Stomach acid", pH: 1.5, col: "#fde68a" },
  { id: "lemon", name: "Lemon juice", pH: 2.4, col: "#fef08a" },
  { id: "cola", name: "Cola", pH: 2.5, col: "#7c2d12" },
  { id: "vinegar", name: "Vinegar", pH: 2.9, col: "#fef9c3" },
  { id: "orange", name: "Orange juice", pH: 3.5, col: "#fdba74" },
  { id: "tomato", name: "Tomato juice", pH: 4.2, col: "#f87171" },
  { id: "coffee", name: "Black coffee", pH: 5.0, col: "#78350f" },
  { id: "milk", name: "Milk", pH: 6.6, col: "#f8fafc" },
  { id: "water", name: "Pure water", pH: 7.0, col: "#bae6fd" },
  { id: "blood", name: "Blood", pH: 7.4, col: "#b91c1c" },
  { id: "sea", name: "Sea water", pH: 8.1, col: "#7dd3fc" },
  { id: "soda", name: "Baking soda solution", pH: 8.3, col: "#e0f2fe" },
  { id: "soap", name: "Hand soap", pH: 10.0, col: "#ddd6fe" },
  { id: "ammonia", name: "Household ammonia", pH: 11.5, col: "#ecfeff" },
  { id: "bleach", name: "Bleach", pH: 12.5, col: "#fefce8" },
  { id: "drain", name: "Drain cleaner", pH: 13.5, col: "#e2e8f0" },
];
const hFromPH = (pH) => 10 ** -pH;
const pHfromH = (h) => -Math.log10(h);
const pOH = (pH) => 14 - pH;
const ohFromPH = (pH) => 10 ** (pH - 14);
// Net excess concentration of H+ over OH- (mol/L); negative for bases.
const excess = (pH) => hFromPH(pH) - ohFromPH(pH);
function pHfromExcess(c) {
  if (c >= 0) return pHfromH((c + Math.sqrt(c * c + 4 * KW)) / 2);
  const oh = (-c + Math.sqrt(c * c + 4 * KW)) / 2;
  return pHfromH(KW / oh);
}
// parts: [{ v: litres, pH }]
function mix(parts) {
  const V = parts.reduce((s, p) => s + p.v, 0);
  if (V <= 0) return 7;
  return pHfromExcess(parts.reduce((s, p) => s + p.v * excess(p.pH), 0) / V);
}
const dilute = (pH, v1, v2) => pHfromExcess((excess(pH) * v1) / v2);
const classify = (pH) => (pH < 6.995 ? "acidic" : pH > 7.005 ? "basic" : "neutral");
// Universal-indicator style colour stops.
const STOPS = [[0, [220, 38, 38]], [2, [239, 68, 68]], [3, [249, 115, 22]], [4, [251, 146, 60]], [5, [250, 204, 21]], [6, [190, 215, 40]], [7, [34, 197, 94]],
  [8, [20, 184, 166]], [9, [59, 130, 246]], [10, [79, 70, 229]], [11, [124, 58, 237]], [12, [147, 51, 234]], [14, [107, 33, 168]]];
function indicator(pH) {
  const x = Math.max(0, Math.min(14, pH));
  for (let i = 1; i < STOPS.length; i++) {
    const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
    if (x <= b) { const t = (x - a) / (b - a); return `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * t)).join(",")})`; }
  }
  return "rgb(107,33,168)";
}
export const model = { KW, LIQUIDS, hFromPH, pHfromH, pOH, ohFromPH, excess, pHfromExcess, mix, dilute, classify, indicator };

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

/* ------------------------------------------------------------------- view */
const ID = "ph", P = "sim-ph";
const MAXV = 1.2;
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function sci(x) {
  if (!(x > 0)) return "0";
  let e = Math.floor(Math.log10(x)), m = x / 10 ** e;
  if (m >= 9.995) { m = 1; e += 1; }
  return `${m.toFixed(1)} × 10${String(e).split("").map((c) => SUP[c]).join("")}`;
}
const CSS = baseCSS(P) + `
.${P}-stage{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:10px;align-items:end}
.${P}-stage svg{max-height:52vh}
.${P}-scale{position:relative;height:26px;border-radius:13px;background:linear-gradient(90deg,${[0, 2, 4, 6, 7, 8, 10, 12, 14].map((p) => indicator(p)).join(",")});margin:6px 0 18px}
.${P}-tick{position:absolute;top:28px;font-size:.7em;color:var(--muted);transform:translateX(-50%)}
.${P}-mark{position:absolute;top:-6px;width:4px;height:38px;background:var(--text);border-radius:2px;transform:translateX(-50%);transition:left .25s}
.${P}[data-still="1"] .${P}-mark{transition:none}
.${P}-ph{font-size:2.4em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.${P}-log{display:grid;grid-template-columns:auto 1fr;gap:4px 8px;align-items:center;font-size:.85em}
.${P}-lb{height:14px;background:var(--line);border-radius:7px;overflow:hidden}
.${P}-lb span{display:block;height:100%;border-radius:7px}
.${P}-meter{writing-mode:vertical-lr;transform:rotate(180deg);font-size:.75em;color:var(--muted)}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { pick: "lemon", pour: 0.1, parts: {}, indicator: true };
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 220 240"); svg.setAttribute("role", "img");
  const sel = h("select", { "aria-label": "Choose a liquid", onchange: () => { S.pick = sel.value; render(); } },
    ...LIQUIDS.filter((l) => l.id !== "water").map((l) => h("option", { value: l.id }, `${l.name} (pH ${l.pH})`)));
  sel.value = S.pick;
  const pours = [0.01, 0.05, 0.1].map((v) => h(`button.${P}-btn`, { type: "button", "aria-pressed": String(v === S.pour), onclick: () => { S.pour = v; render(); } }, `${v * 1000} mL`));
  const addBtn = h(`button.${P}-btn`, { type: "button", onclick: () => pourIn(S.pick, S.pour) }, "Add liquid");
  const waterBtn = h(`button.${P}-btn`, { type: "button", onclick: () => pourIn("water", S.pour) }, "Add water");
  const drainBtn = h(`button.${P}-btn`, { type: "button", onclick: () => drain(S.pour) }, "Drain");
  const indBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "true", onclick: () => { S.indicator = !S.indicator; render(); } }, "Universal indicator");
  const phEl = h(`div.${P}-ph`, { "aria-live": "polite" }), kindEl = h(`div.${P}-big`);
  const mark = h(`div.${P}-mark`, { "aria-hidden": "true" });
  const scale = h(`div.${P}-scale`, { "aria-hidden": "true" }, mark, ...[0, 2, 4, 6, 7, 8, 10, 12, 14].map((p) => h(`span.${P}-tick`, { style: `left:${(p / 14) * 100}%` }, p)));
  const dl = h(`dl.${P}-read`), logEl = h(`div.${P}-log`), contentsEl = h(`div.${P}-label`);
  const volLabel = h(`div.${P}-meter`);
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    h(`div.${P}-stage`, {}, svg, volLabel),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-row`, { style: "justify-content:space-between" }, h("div", {}, h(`div.${P}-label`, {}, "pH"), phEl), kindEl), scale, dl),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, { style: "margin-bottom:4px" }, "Concentrations on a log scale (each step is ×10)"), logEl),
      h(`div.${P}-row`, {}, sel),
      h(`div.${P}-row`, {}, h(`span.${P}-label`, {}, "Pour size:"), ...pours),
      h(`div.${P}-row`, {}, addBtn, waterBtn, drainBtn),
      h(`div.${P}-row`, {}, indBtn, h(`button.${P}-btn`, { type: "button", onclick: () => { S.parts = {}; render(); changed(); } }, "Empty beaker")),
      contentsEl));
  root.append(wrap);
  const vol = () => Object.values(S.parts).reduce((a, b) => a + b, 0);
  const curPH = () => mix(Object.entries(S.parts).map(([id, v]) => ({ v, pH: LIQUIDS.find((l) => l.id === id).pH })));
  function pourIn(id, v) {
    const room = MAXV - vol();
    const add = Math.min(v, room);
    if (add <= 1e-9) return;
    S.parts[id] = Math.round(((S.parts[id] || 0) + add) * 1000) / 1000;
    render(); changed();
  }
  function drain(v) {
    const V = vol();
    if (V <= 0) return;
    const k = Math.max(0, (V - v) / V);
    for (const id of Object.keys(S.parts)) { S.parts[id] *= k; if (S.parts[id] < 1e-6) delete S.parts[id]; }
    render(); changed();
  }
  function render() {
    pours.forEach((b, i) => b.setAttribute("aria-pressed", String([0.01, 0.05, 0.1][i] === S.pour)));
    indBtn.setAttribute("aria-pressed", String(S.indicator));
    const V = vol(), pH = curPH(), empty = V <= 1e-9;
    addBtn.textContent = `Add ${LIQUIDS.find((l) => l.id === S.pick).name.toLowerCase()}`;
    addBtn.disabled = waterBtn.disabled = V >= MAXV - 1e-9; drainBtn.disabled = empty;
    phEl.textContent = empty ? "—" : pH.toFixed(2);
    kindEl.textContent = empty ? "Empty" : classify(pH);
    kindEl.style.color = empty ? "" : indicator(pH);
    mark.style.left = `${(Math.max(0, Math.min(14, empty ? 7 : pH)) / 14) * 100}%`;
    mark.style.display = empty ? "none" : "";
    const H = empty ? 0 : hFromPH(pH), OH = empty ? 0 : ohFromPH(pH);
    dl.innerHTML = empty ? `<dt>Volume</dt><dd>0 L</dd>` : `<dt>[H⁺]</dt><dd>${sci(H)} mol/L</dd><dt>[OH⁻]</dt><dd>${sci(OH)} mol/L</dd><dt>pOH</dt><dd>${(14 - pH).toFixed(2)}</dd><dt>Volume</dt><dd>${V.toFixed(3)} L</dd>`;
    const w = (x) => (x > 0 ? Math.max(0, Math.min(100, ((Math.log10(x) + 14) / 14) * 100)) : 0);
    logEl.innerHTML = `<span>H⁺</span><span class="${P}-lb"><span style="width:${w(H)}%;background:#ef4444"></span></span><span>OH⁻</span><span class="${P}-lb"><span style="width:${w(OH)}%;background:#3b82f6"></span></span>`;
    contentsEl.textContent = empty ? "Pick a liquid and pour it in." : "In the beaker: " + Object.entries(S.parts).map(([id, v]) => `${LIQUIDS.find((l) => l.id === id).name.toLowerCase()} ${(v * 1000).toFixed(0)} mL`).join(", ");
    volLabel.textContent = `${(V * 1000).toFixed(0)} / ${MAXV * 1000} mL`;
    // natural colour: volume-weighted mix of liquid colours
    let nat = "#bae6fd";
    if (!empty) {
      const rgb = [0, 0, 0];
      for (const [id, v] of Object.entries(S.parts)) { const c = LIQUIDS.find((l) => l.id === id).col; for (let k = 0; k < 3; k++) rgb[k] += parseInt(c.slice(1 + 2 * k, 3 + 2 * k), 16) * v / V; }
      nat = `rgb(${rgb.map(Math.round).join(",")})`;
    }
    const fill = S.indicator ? indicator(pH) : nat;
    const top = 30, bot = 220, lh = ((bot - top - 10) * V) / MAXV;
    let s = `<path d="M40 ${top} L48 ${bot} Q50 ${bot + 8} 60 ${bot + 8} L160 ${bot + 8} Q170 ${bot + 8} 172 ${bot} L180 ${top}" fill="none" stroke="var(--muted)" stroke-width="4" stroke-linejoin="round"/>`;
    if (!empty) {
      const y = bot - lh, xl = 40 + 8 * ((y - top) / (bot - top)), xr = 180 - 8 * ((y - top) / (bot - top));
      s += `<path d="M${xl + 2} ${y} L50 ${bot} Q52 ${bot + 6} 60 ${bot + 6} L160 ${bot + 6} Q168 ${bot + 6} 170 ${bot} L${xr - 2} ${y} Z" fill="${fill}" opacity=".85"/>`;
      s += `<line x1="${xl + 2}" y1="${y}" x2="${xr - 2}" y2="${y}" stroke="rgba(255,255,255,.6)" stroke-width="2"/>`;
    }
    for (let i = 1; i <= 6; i++) { const y = bot - ((bot - top - 10) * (i * 0.2)) / MAXV; s += `<line x1="182" y1="${y}" x2="194" y2="${y}" stroke="var(--muted)" stroke-width="1.5"/><text x="198" y="${y + 4}" font-size="10" fill="var(--muted)">${i * 200}</text>`; }
    svg.innerHTML = s;
    svg.setAttribute("aria-label", empty ? "Empty beaker" : `Beaker with ${(V * 1000).toFixed(0)} millilitres at pH ${pH.toFixed(2)}`);
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const V = vol(), ids = Object.keys(S.parts).filter((id) => S.parts[id] > 1e-6);
      const lp = ids.map((id) => LIQUIDS.find((l) => l.id === id).pH);
      return { pH: V > 0 ? curPH() : null, volume: V, contents: ids, hasAcid: lp.some((p) => p < 7), hasBase: lp.some((p) => p > 7), indicator: S.indicator };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const sciTeX = (e) => `$1 \\times 10^{${e}}$`;
function quiz(r) {
  const makers = [
    () => {
      const n = r.int(1, 13);
      return { q: `A solution has $[\\text{H}^{+}] = 1 \\times 10^{-${n}}$ mol/L. What is its pH?`, a: { kind: "num", value: n },
        hints: ["pH = −log₁₀[H⁺].", `log₁₀ of 10^(−${n}) is −${n}.`], steps: [`pH = −log₁₀(10^(−${n})) = ${n}.`], data: { n } };
    },
    () => {
      const p = r.int(1, 13);
      return mc(r, { q: `A solution has pH ${p}. What is its hydrogen-ion concentration in mol/L?`, correct: sciTeX(-p),
        wrongs: [sciTeX(p), sciTeX(-(14 - p)), sciTeX(-(p + 1)), sciTeX(-(p - 1)), `$${p} \\times 10^{-1}$`],
        hints: ["[H⁺] = 10^(−pH).", "A bigger pH means a smaller [H⁺]."], steps: [`[H⁺] = 10^(−${p}) = 1 × 10^(−${p}) mol/L.`], data: { p } });
    },
    () => {
      const a = r.int(1, 3), k = r.int(1, 2), f = 10 ** k;
      const ans = Math.round(dilute(a, 1, f) * 100) / 100;
      return { q: `A strong acid has pH ${a}. It is diluted with pure water to ${f} times its original volume. What is the new pH?`, a: { kind: "num", value: ans, tol: 0.05 },
        hints: [`Diluting ${f}× makes [H⁺] ${f} times smaller.`, "Each factor of 10 raises the pH by 1."], steps: [`[H⁺] goes from 10^(−${a}) to 10^(−${a + k}).`, `New pH ≈ ${a + k}.`], data: { a, k } };
    },
    () => {
      const L = r.pick(LIQUIDS);
      const c = classify(L.pH);
      return mc(r, { q: `${L.name} has a pH of about ${L.pH}. It is…`, correct: c, wrongs: ["acidic", "neutral", "basic"], n: 3,
        hints: ["pH 7 is neutral at 25 °C.", "Below 7 is acidic, above 7 is basic (alkaline)."], steps: [`${L.pH} is ${c === "neutral" ? "exactly 7" : c === "acidic" ? "below 7" : "above 7"}, so it is ${c}.`], data: { id: L.id } });
    },
    () => {
      const a = r.int(1, 5), b = a + r.int(1, 4);
      return { q: `How many times greater is $[\\text{H}^{+}]$ in a solution of pH ${a} than in one of pH ${b}?`, a: { kind: "num", value: 10 ** (b - a) },
        hints: ["The pH scale is logarithmic.", "Each pH unit is a factor of 10 in [H⁺]."], steps: [`Difference: ${b} − ${a} = ${b - a} units.`, `10^${b - a} = ${10 ** (b - a)} times.`], data: { a, b } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "pH scale lab", area: "science", category: "chemistry",
  grades: ["6", "7", "8", "9", "10", "11", "12"], icon: "🍋",
  desc: "Pour everyday liquids, dilute them with water and watch pH, indicator colour and ion concentrations change.",
  lesson: `**pH** measures how acidic or basic a water solution is. It is defined from the hydrogen-ion concentration: $\\text{pH} = -\\log_{10}[\\text{H}^{+}]$. Pure water at 25 °C has $[\\text{H}^{+}] = 10^{-7}$ mol/L, so its pH is 7: **neutral**.

Below 7 is **acidic** (more H⁺ than OH⁻); above 7 is **basic** or alkaline (more OH⁻). In any water solution $[\\text{H}^{+}][\\text{OH}^{-}] = 10^{-14}$, so pH + pOH = 14.

Because the scale is logarithmic, each step of 1 is a factor of 10. Diluting an acid ten times raises its pH by about 1, but no amount of water can push it past 7. Mixing an acid with a base **neutralises** them.

In this lab every liquid is treated like a strong acid or base. Real weak acids such as vinegar, and buffered liquids such as blood, change pH less than shown when diluted. Values are typical, not exact.`,
  mount,
  challenges: [
    { text: "Pour in a liquid with a pH **above 12**.", check: (s) => s.pH != null && s.pH > 12, hint: "Strong cleaners such as bleach or drain cleaner are very basic." },
    { text: "Dilute **lemon juice** with water until the pH rises above **3.3**.", check: (s) => s.pH != null && s.pH > 3.3 && s.contents.includes("lemon") && s.contents.every((c) => c === "lemon" || c === "water"), hint: "Start with 100 mL of lemon juice and keep adding water: about ten times the volume raises the pH by 1." },
    { text: "Make $[\\text{H}^{+}] = 1 \\times 10^{-4}$ mol/L (pH between 3.95 and 4.05).", check: (s) => s.pH != null && Math.abs(s.pH - 4) <= 0.05, hint: "Vinegar is pH 2.9. A small amount (e.g. 50 mL) diluted to about 630 mL total gets you there; use the 10 mL pour size to fine-tune." },
    { text: "Mix an **acidic** and a **basic** liquid to get a pH between **6.5 and 7.5**.", check: (s) => s.hasAcid && s.hasBase && s.pH >= 6.5 && s.pH <= 7.5, hint: "Strong ones overshoot easily. Try mild ones: black coffee (pH 5) with baking soda solution (pH 8.3)." },
  ],
  quiz,
};
