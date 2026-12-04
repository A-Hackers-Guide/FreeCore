// FreeArithmetic sim: radioactive decay & half-life. Pure model exported for tests; DOM only inside mount().
// Model: N(t) = N0 (1/2)^(t/T). Each nucleus gets a seeded random lifetime drawn from the exponential
// distribution, so the grid decays randomly yet reproducibly, and scrubbing time backwards works.

/* ------------------------------------------------------------------ model */
const ISOTOPES = [
  { id: "x", name: "Isotope X (made up)", short: "X", T: 10, unit: "seconds", daughter: "stable isotope Y", mode: "(fictional)" },
  { id: "c14", name: "Carbon-14", short: "¹⁴C", T: 5730, unit: "years", daughter: "nitrogen-14", mode: "beta decay" },
  { id: "i131", name: "Iodine-131", short: "¹³¹I", T: 8.02, unit: "days", daughter: "xenon-131", mode: "beta decay" },
  { id: "u238", name: "Uranium-238", short: "²³⁸U", T: 4.47e9, unit: "years", daughter: "thorium-234", mode: "alpha decay" },
];
const isotopeById = (id) => ISOTOPES.find((i) => i.id === id) || ISOTOPES[0];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fractionLeft = (t, T) => 0.5 ** (t / T);
const remaining = (N0, t, T) => N0 * fractionLeft(t, T);
const decayConstant = (T) => Math.LN2 / T;
const activity = (N, T) => decayConstant(T) * N;
const halfLivesFor = (fraction) => Math.log2(1 / fraction);
const ageFromFraction = (fraction, T) => T * halfLivesFor(fraction);
const c14Age = (percent) => ageFromFraction(percent / 100, 5730);
const decayProb = (dt, T) => 1 - 0.5 ** (dt / T); // chance one nucleus decays during dt
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Lifetimes measured in half-lives: τ = −log2(u), u uniform in (0, 1].
function lifetimes(n, seed) { const r = seeded(seed); const out = []; for (let i = 0; i < n; i++) out.push(-Math.log2(1 - r())); return out; }
const countLeft = (taus, halfLives) => taus.reduce((s, x) => s + (x > halfLives ? 1 : 0), 0);
function fmtNum(x) {
  if (x >= 1e9) return `${Number((x / 1e9).toPrecision(3))} billion`;
  if (x >= 1e6) return `${Number((x / 1e6).toPrecision(3))} million`;
  if (x >= 100) return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return String(Number(x.toPrecision(3)));
}
const fmtTime = (t, iso) => `${fmtNum(t)} ${iso.unit}`;
export const model = { ISOTOPES, isotopeById, fractionLeft, remaining, decayConstant, activity, halfLivesFor, ageFromFraction, c14Age, decayProb, lifetimes, countLeft, fmtNum, fmtTime };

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
const cssVar = (el, name, fb) => { try { return getComputedStyle(el).getPropertyValue(name).trim() || fb; } catch { return fb; } };
function dprCanvas(host, { aspect = 0.6, minH = 200, maxH = 460, label, draw }, cleanups) {
  const cv = h("canvas", { role: "img", "aria-label": label });
  host.append(cv);
  const g = cv.getContext ? cv.getContext("2d") : null;
  const C = { cv, g, w: 300, h: 200 };
  C.draw = () => { if (g) { g.save(); draw(g, C.w, C.h); g.restore(); } };
  C.resize = (redraw = true) => {
    const w = Math.max(200, host.clientWidth || 300);
    const hh = Math.round(clamp(w * aspect, minH, maxH));
    const dpr = Math.min(3, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
    cv.style.height = hh + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
    if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    C.w = w; C.h = hh; if (redraw) C.draw();
  };
  if (typeof ResizeObserver !== "undefined") {
    let last = -1;
    const ro = new ResizeObserver(() => { const w = host.clientWidth; if (w !== last) { last = w; C.resize(); } });
    ro.observe(host); cleanups.push(() => ro.disconnect());
  } else if (typeof window !== "undefined") { const f = () => C.resize(); window.addEventListener("resize", f); cleanups.push(() => window.removeEventListener("resize", f)); }
  C.resize(false);
  return C;
}
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0;padding:8px}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} input:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
.${P} input[type=range]{width:100%;min-height:32px;accent-color:var(--accent)}
.${P}-field{display:flex;flex-direction:column;gap:2px;min-width:0}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "half-life", P = "sim-half-life";
const HMAX = 6;
const CSS = baseCSS(P) + `
.${P}-stage{display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
@media (min-width:620px){.${P}-stage{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);align-items:start}}
.${P}-count{font-size:1.8em;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const cleanups = [];
  const changed = () => ctx.onChange && ctx.onChange();
  const side = ctx.lowEnd ? 14 : 20, N0 = side * side;
  const S = { iso: "x", h: 0, seed: 20261204, taus: [], log: [], running: false, calc: 50 };
  const newSample = () => { S.taus = lifetimes(N0, S.seed); S.log = [[0, N0]]; };
  newSample();
  const iso = () => isotopeById(S.iso);
  const left = () => countLeft(S.taus, S.h);
  const logPoint = () => {
    const v = Math.round(S.h * 1000) / 1000, c = left();
    const i = S.log.findIndex((q) => Math.abs(q[0] - v) < 1e-6);
    if (i >= 0) S.log[i] = [v, c]; else S.log.push([v, c]);
    S.log.sort((a, b) => a[0] - b[0]);
  };

  const gridHost = h("div", { style: "min-width:0" }), graphHost = h("div", { style: "min-width:0" });
  const stage = h(`div.${P}-stage`, {}, gridHost, graphHost);
  const isoSel = h("select", { "aria-label": "Isotope", onchange: () => { S.iso = isoSel.value; render(); changed(); } }, ...ISOTOPES.map((i) => h("option", { value: i.id }, `${i.name}: half-life ${fmtTime(i.T, i)}`)));
  const slider = h("input", { type: "range", min: "0", max: String(HMAX), step: "0.05", value: "0", "aria-label": "Time passed, in half-lives", oninput: () => setH(Number(slider.value)) });
  const playBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => (S.running ? stop() : start()) }, "Play");
  const halfBtn = h(`button.${P}-btn`, { type: "button", onclick: () => setH(S.h + 0.5) }, "+½ half-life");
  const oneBtn = h(`button.${P}-btn`, { type: "button", onclick: () => setH(S.h + 1) }, "+1 half-life");
  const resetBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { stop(); S.h = 0; S.seed = (S.seed * 1103515245 + 12345) >>> 0; newSample(); render(); changed(); } }, "New sample");
  const countEl = h(`div.${P}-count`, { "aria-live": "polite" }), dl = h(`dl.${P}-read`);
  const calcIn = h("input", { type: "range", min: "1", max: "100", step: "1", value: String(S.calc), "aria-label": "Percent of carbon-14 remaining", oninput: () => { S.calc = Number(calcIn.value); renderCalc(); changed(); } });
  const calcOut = h("div", { "aria-live": "polite" });
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Undecayed nuclei"), countEl, dl),
      h(`div.${P}-row`, {}, isoSel),
      h(`div.${P}-field`, {}, h(`span.${P}-label`, {}, "Time slider (0 to 6 half-lives)"), slider),
      h(`div.${P}-row`, {}, ctx.reducedMotion ? null : playBtn, halfBtn, oneBtn, resetBtn),
      h(`div.${P}-card`, {}, h("b", {}, "Carbon-dating calculator"), h(`div.${P}-label`, {}, "How much carbon-14 is left compared with living tissue?"), calcIn, calcOut)));
  root.append(wrap);

  const grid = dprCanvas(gridHost, { aspect: 1, minH: 200, maxH: 380, label: "Grid of nuclei; grey ones have decayed", draw: drawGrid }, cleanups);
  const graph = dprCanvas(graphHost, { aspect: 0.75, minH: 200, maxH: 380, label: "Graph of undecayed nuclei against time with the half-life curve", draw: drawGraph }, cleanups);
  function drawGrid(g, w, hh) {
    g.clearRect(0, 0, w, hh);
    const sz = Math.min(w, hh), cell = sz / side, ox = (w - sz) / 2, oy = (hh - sz) / 2, rad = cell * 0.38;
    const fresh = ctx.reducedMotion ? 0 : 0.12;
    for (let i = 0; i < N0; i++) {
      const x = ox + (i % side + 0.5) * cell, y = oy + (Math.floor(i / side) + 0.5) * cell, tau = S.taus[i];
      if (tau > S.h) { g.fillStyle = "#16a34a"; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); }
      else {
        g.fillStyle = "#94a3b8"; g.beginPath(); g.arc(x, y, rad * 0.55, 0, 7); g.fill();
        if (S.h - tau < fresh) { g.strokeStyle = "#f59e0b"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, rad * 1.1, 0, 7); g.stroke(); }
      }
    }
  }
  function drawGraph(g, w, hh) {
    const muted = cssVar(wrap, "--muted", "#666"), line = cssVar(wrap, "--line", "#ccc"), text = cssVar(wrap, "--text", "#111"), accent = cssVar(wrap, "--accent", "#2563eb");
    const L = 40, R = 10, T = 10, B = 36, W = w - L - R, H = hh - T - B;
    const X = (hl) => L + (hl / HMAX) * W, Y = (n) => T + (1 - n / N0) * H;
    g.clearRect(0, 0, w, hh);
    g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = muted; g.font = "10px system-ui,sans-serif";
    g.textAlign = "right"; g.textBaseline = "middle";
    for (const f of [0, 0.25, 0.5, 0.75, 1]) { g.beginPath(); g.moveTo(L, Y(f * N0)); g.lineTo(L + W, Y(f * N0)); g.stroke(); g.fillText(String(Math.round(f * N0)), L - 4, Y(f * N0)); }
    g.textAlign = "center"; g.textBaseline = "top";
    for (let k = 0; k <= HMAX; k++) { g.beginPath(); g.moveTo(X(k), T); g.lineTo(X(k), T + H); g.stroke(); g.fillText(k ? fmtNum(k * iso().T) : "0", X(k), T + H + 4); }
    g.fillText(`time (${iso().unit}); grid lines every half-life`, L + W / 2, T + H + 19);
    g.strokeStyle = muted; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath();
    for (let i = 0; i <= 120; i++) { const hl = (HMAX * i) / 120; const y = Y(remaining(N0, hl, 1)); i ? g.lineTo(X(hl), y) : g.moveTo(X(hl), y); }
    g.stroke(); g.setLineDash([]);
    g.fillStyle = accent; g.strokeStyle = accent; g.lineWidth = 2; g.beginPath();
    S.log.forEach(([hl, n], i) => (i ? g.lineTo(X(hl), Y(n)) : g.moveTo(X(hl), Y(n)))); g.stroke();
    if (S.log.length < 150) for (const [hl, n] of S.log) { g.beginPath(); g.arc(X(hl), Y(n), 2.5, 0, 7); g.fill(); }
    g.fillStyle = text; g.beginPath(); g.arc(X(S.h), Y(left()), 5, 0, 7); g.fill();
    g.textAlign = "right"; g.textBaseline = "top"; g.fillStyle = muted; g.fillText("dashed: N₀ × (½)^(t/T)", L + W - 2, T + 2);
  }

  function setH(v) {
    const nv = clamp(Math.round(v * 1000) / 1000, 0, HMAX);
    if (nv === S.h) return;
    S.h = nv; logPoint(); render(); changed();
  }
  let raf = 0, lastT = 0;
  const frame = (t) => {
    if (!S.running) return;
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0; lastT = t;
    S.h = Math.min(HMAX, S.h + dt / 3);
    if (Math.floor(S.h * 20) !== Math.floor((S.h - dt / 3) * 20)) logPoint();
    render();
    if (S.h >= HMAX) { stop(); changed(); return; }
    if (Math.floor(S.h * 4) !== Math.floor((S.h - dt / 3) * 4)) changed();
    raf = requestAnimationFrame(frame);
  };
  function start() { if (S.running) return; if (S.h >= HMAX) { S.h = 0; S.log = [[0, N0]]; } S.running = true; lastT = 0; playBtn.textContent = "Pause"; playBtn.setAttribute("aria-pressed", "true"); raf = requestAnimationFrame(frame); }
  function stop() { if (!S.running) return; S.running = false; cancelAnimationFrame(raf); playBtn.textContent = "Play"; playBtn.setAttribute("aria-pressed", "false"); logPoint(); render(); changed(); }
  cleanups.push(() => { S.running = false; cancelAnimationFrame(raf); });

  function renderCalc() {
    const age = c14Age(S.calc);
    calcOut.innerHTML = `<b>${S.calc}%</b> left → age ≈ <b>${fmtNum(age)} years</b> (${halfLivesFor(S.calc / 100).toFixed(2)} half-lives)`;
  }
  function render() {
    const i = iso(), n = left(), t = S.h * i.T;
    if (Number(slider.value) !== S.h) slider.value = String(S.h);
    slider.setAttribute("aria-valuetext", `${S.h.toFixed(2)} half-lives, ${fmtTime(t, i)}`);
    isoSel.value = S.iso;
    halfBtn.disabled = oneBtn.disabled = S.h >= HMAX;
    countEl.textContent = `${n} / ${N0}`;
    dl.innerHTML = `<dt>Time passed</dt><dd>${fmtTime(t, i)}</dd><dt>Half-lives</dt><dd>${S.h.toFixed(2)}</dd>`
      + `<dt>Predicted</dt><dd>${remaining(N0, S.h, 1).toFixed(1)} (N₀ × ½^${S.h.toFixed(2)})</dd><dt>Counted fraction</dt><dd>${(n / N0 * 100).toFixed(1)}%</dd>`
      + `<dt>Decays into</dt><dd>${i.daughter} (${i.mode})</dd>`;
    grid.draw(); graph.draw();
  }
  render(); renderCalc();
  return {
    destroy() { for (const f of cleanups.splice(0)) { try { f(); } catch { /* ok */ } } wrap.remove(); },
    state() {
      const i = iso(), n = left();
      return { isotope: S.iso, halfLives: S.h, t: S.h * i.T, unit: i.unit, remaining: n, N0, fraction: n / N0, predicted: remaining(N0, S.h, 1), calcPercent: S.calc, calcAge: c14Age(S.calc), running: S.running };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
function quiz(r) {
  const makers = [
    () => {
      const n = r.int(1, 5);
      return { q: `What fraction of a radioactive sample is still undecayed after **${n} half-li${n === 1 ? "fe" : "ves"}**?`, a: { kind: "frac", n: 1, d: 2 ** n },
        hints: ["Each half-life halves what is left.", `Multiply ½ by itself ${n} time${n === 1 ? "" : "s"}.`],
        steps: [`(½)^${n} = 1/${2 ** n}.`], data: { n } };
    },
    () => {
      const n = r.int(2, 4), m0 = r.pick([40, 80, 160, 320]);
      return { q: `Iodine-131 has a half-life of about 8 days. A hospital has ${m0} mg of it. How many milligrams remain after **${8 * n} days**?`, a: { kind: "num", value: m0 / 2 ** n, unit: "mg" }, unit: "mg",
        hints: [`${8 * n} days ÷ 8 days = ${n} half-lives.`, "Halve the mass once for each half-life."],
        steps: [`${n} half-lives: ${m0} × (½)^${n} = ${m0 / 2 ** n} mg.`], data: { n, m0 } };
    },
    () => {
      const n = r.int(2, 6);
      return { q: `A sample now has **1/${2 ** n}** of its original radioactive nuclei. How many half-lives have passed?`, a: { kind: "num", value: n },
        hints: ["Count how many times you halve 1 to reach this fraction.", `2 to the power of what is ${2 ** n}?`],
        steps: [`2^${n} = ${2 ** n}, so ${n} half-lives have passed.`], data: { n } };
    },
    () => {
      const n = r.int(1, 4), pct = 100 / 2 ** n, age = 5730 * n;
      return { q: `A wooden tool has **${pct}%** of the carbon-14 found in living wood. Carbon-14's half-life is 5,730 years. How old is the tool?`, a: { kind: "num", value: age, tol: 1, unit: "years" }, unit: "years",
        hints: [`How many halvings take 100% down to ${pct}%?`, "Multiply the number of half-lives by 5,730 years."],
        steps: [`100% → ${pct}% is ${n} half-li${n === 1 ? "fe" : "ves"}.`, `Age = ${n} × 5,730 = ${fmtNum(age)} years.`], data: { pct } };
    },
    () => {
      const T = r.pick([5, 10, 15, 20]), n = r.int(2, 4), c0 = 2 ** n * r.pick([25, 50]);
      return { q: `A Geiger counter reading falls from ${c0} counts per minute to ${c0 / 2 ** n} counts per minute in ${T * n} minutes. What is the half-life?`, a: { kind: "num", value: T, unit: "min" }, unit: "min",
        hints: [`How many times does ${c0} halve to reach ${c0 / 2 ** n}?`, `Divide ${T * n} minutes by that number.`],
        steps: [`${c0} → ${c0 / 2 ** n} is ${n} halvings.`, `Half-life = ${T * n} ÷ ${n} = ${T} minutes.`], data: { T, n, c0 } };
    },
    () => {
      const correct = "No: decay is random, we only know the chance per unit time";
      return mc(r, { q: "Can you predict exactly **when** one particular radioactive nucleus will decay?", correct,
        wrongs: ["Yes: it decays after exactly one half-life", "Yes: the oldest nuclei always decay first", "Only if you heat the sample"],
        hints: ["Look at which nuclei turn grey in the grid.", "Half-life describes a large group, not one nucleus."],
        steps: ["Each nucleus has the same chance of decaying in any second, whatever its age.", "So we can predict how many decay in a big sample, but not which one or when."], data: {} });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Half-life lab", area: "science", category: "chemistry",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "☢️",
  desc: "Watch a grid of nuclei decay at random, compare the count with the half-life curve and date ancient objects with carbon-14.",
  topics: ["half-life", "half life", "radioactive decay", "radioactivity", "nuclear", "carbon dating", "radiometric dating", "isotopes", "exponential decay"],
  lesson: `# What to try
Pick an isotope and move time forward with **Play**, the half-life buttons or the slider. Green nuclei are still radioactive; grey ones have decayed. Count how many are left after one, two and three half-lives and compare your points with the dashed curve. Press **New sample** and repeat: the random pattern changes, but the curve hardly does. Switch isotope and notice that only the time labels change, from seconds to billions of years.

# The science
A radioactive nucleus is unstable. In any moment it has a fixed chance of decaying, whatever its age, so you can never say when one particular nucleus will go. With many nuclei the randomness averages out and the number left follows
$N = N_0 \\left(\\dfrac{1}{2}\\right)^{t/T}$,
where $T$ is the **half-life**: the time for half of the remaining nuclei to decay. After 3 half-lives, 1/8 is left; after 10, about a thousandth.

Half-lives range enormously: 8.02 days for iodine-131 (used in thyroid treatment), 5,730 years for carbon-14 and 4.47 billion years for uranium-238, about the age of the Earth. Isotope X is invented so you can watch decay in seconds.

**Carbon dating**: living things keep topping up carbon-14 from the air. After death it decays, so the fraction left gives the age: $t = T \\log_2\\left(\\dfrac{N_0}{N}\\right)$. It works for remains up to roughly 50,000 years old.`,
  mount,
  challenges: [
    { text: "With **Isotope X**, let exactly **3 half-lives** (30 s) pass. Is about 1/8 left?", check: (s) => s.isotope === "x" && Math.abs(s.halfLives - 3) <= 0.03, hint: "Press +1 half-life three times, or set the slider to 3.00." },
    { text: "Switch to **carbon-14** and go to **11,460 years**.", check: (s) => s.isotope === "c14" && Math.abs(s.t - 11460) <= 60, hint: "11,460 years is 2 × 5,730: two half-lives." },
    { text: "Keep going until **fewer than 10%** of the nuclei are left.", check: (s) => s.fraction < 0.1, hint: "That takes a little more than 3.3 half-lives, since (½)^3.32 ≈ 0.1." },
    { text: "Use the calculator: date a bone with **25%** of its carbon-14 left.", check: (s) => s.calcPercent === 25, hint: "Move the calculator slider to 25%. Two halvings take 100% to 25%." },
    { text: "Show how long it takes for half of a lump of **uranium-238** to decay.", check: (s) => s.isotope === "u238" && Math.abs(s.halfLives - 1) <= 0.03, hint: "Choose uranium-238 and go to exactly 1 half-life." },
  ],
  quiz,
};
