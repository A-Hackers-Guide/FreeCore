// FreeArithmetic sim: Disease spread with the SIR model (susceptible, infected, recovered), plus a dot simulation.
// Pure model exported for tests; DOM only inside mount(). Generic teaching model: no medical advice.
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// dS/dt = −β·S·I/N,  dI/dt = β·S·I/N − γ·I,  dR/dt = γ·I.   β = contacts/day × chance per contact; γ = 1 / days infectious.
const sirDeriv = ([S, I, R], { beta, gamma }, N) => { const inf = (beta * S * I) / N, rec = gamma * I; return [-inf, inf - rec, rec]; };
function rk4(f, y, h) {
  const add = (u, v, s) => u.map((ui, i) => ui + s * v[i]);
  const k1 = f(y), k2 = f(add(y, k1, h / 2)), k3 = f(add(y, k2, h / 2)), k4 = f(add(y, k3, h));
  return y.map((yi, i) => yi + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
const sirStep = (y, p, h, N = y[0] + y[1] + y[2]) => rk4((s) => sirDeriv(s, p, N), y, h);
const sirEuler = (y, p, h, N = y[0] + y[1] + y[2]) => { const d = sirDeriv(y, p, N); return y.map((v, i) => v + h * d[i]); };
function simulateSIR(p, y0, days, h = 0.1) {
  const N = y0[0] + y0[1] + y0[2], out = [[0, ...y0]];
  let y = y0.slice();
  const n = Math.round(days / h);
  for (let i = 1; i <= n; i++) { y = sirStep(y, p, h, N); if (i % Math.round(1 / h) === 0) out.push([i * h, ...y]); }
  return out;
}
const R0of = (beta, gamma) => beta / gamma;
const herdThreshold = (R0) => (R0 <= 1 ? 0 : 1 - 1 / R0);
const betaOf = (contacts, chance, protection = 0) => contacts * chance * (1 - protection);
// Final-size relation (fractions of the population): ln(s0 / s∞) = R0 · (1 − s∞ − r0), solved by bisection.
function finalSize(R0, s0, r0 = 0) {
  const i0 = 1 - s0 - r0;
  if (s0 <= 0) return 0;
  if (i0 <= 1e-15 && R0 * s0 <= 1) return s0;
  const g = (s) => Math.log(s0 / s) - R0 * (1 - s - r0);
  let lo = 1e-300, hi = i0 > 1e-15 ? s0 : 1 / R0;
  for (let k = 0; k < 200; k++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// Largest infected fraction: i_max = i0 + s0 − (1 + ln(R0·s0)) / R0 when R0·s0 > 1 (otherwise the start).
function peakInfected(R0, s0, i0 = 0) { return R0 * s0 <= 1 ? i0 : i0 + s0 - (1 + Math.log(R0 * s0)) / R0; }
export const model = { sirDeriv, rk4, sirStep, sirEuler, simulateSIR, R0of, herdThreshold, betaOf, finalSize, peakInfected };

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
@media (min-width:820px){.${P}{grid-template-columns:minmax(0,1.35fr) minmax(270px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} input:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} input[type=range]{width:100%;accent-color:var(--accent);min-height:32px}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}
function fitCanvas(cv, onSize) {
  const apply = () => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    const w = Math.max(1, r.width || 320), hh = Math.max(1, r.height || 200);
    cv.width = Math.round(w * d); cv.height = Math.round(hh * d);
    const g = cv.getContext("2d"); if (g) g.setTransform(d, 0, 0, d, 0, 0);
    onSize(w, hh);
  };
  if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(apply); ro.observe(cv); return ro; }
  const t = setTimeout(apply, 0); return { disconnect() { clearTimeout(t); } };
}

/* ------------------------------------------------------------------- view */
const ID = "epidemic", P = "sim-epidemic";
const CHANCE = 0.05; // chance of passing the illness on per close contact (before protection)
const COL = { S: "#64748b", I: "#dc2626", R: "#16a34a", V: "#7c3aed" };
const CSS = baseCSS(P) + `
.${P}-dots{height:min(38vh,260px);min-height:170px}
.${P}-curve{height:min(30vh,200px);min-height:150px;border-top:1px solid var(--line)}
.${P}-key{display:flex;gap:12px;flex-wrap:wrap;font-size:.85em;padding:6px 12px 10px;color:var(--muted)}
.${P}-key i{display:inline-block;width:11px;height:11px;border-radius:50%;vertical-align:-1px;margin-right:4px}
.${P}-big{font-size:1.5em;font-weight:800}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const still = !!ctx.reducedMotion, NA = ctx.lowEnd ? 80 : 240, DAYS_PER_SEC = 5, TMAX = 180;
  const S = { c: 8, D: 7, prot: 0, v: 0, seedN: 0, day: 0, agents: [], hist: [], ended: false, running: false, flashes: [] };
  const params = () => { const beta = betaOf(S.c, CHANCE, S.prot), gamma = 1 / S.D; return { beta, gamma, R0: R0of(beta, gamma) }; };
  let ode = [];
  function computeODE() {
    const p = params(), i0 = 3 / NA;
    ode = simulateSIR(p, [1 - S.v - i0, i0, S.v], TMAX, 0.1);
  }
  function resetAgents() {
    const rng = makeRng(20261204 + S.seedN * 7919);
    S.rng = rng; S.day = 0; S.ended = false; S.flashes = [];
    const nV = Math.round(S.v * NA);
    S.agents = Array.from({ length: NA }, (_, i) => ({ x: rng(), y: rng(), vx: (rng() - 0.5) * 0.06, vy: (rng() - 0.5) * 0.06, st: i < nV ? "V" : "S" }));
    const sus = S.agents.filter((a) => a.st === "S");
    for (const a of rng.sample(sus, Math.min(3, sus.length))) a.st = "I";
    S.hist = [tally()];
    computeODE();
  }
  function tally() { const t = { S: 0, I: 0, R: 0, V: 0 }; for (const a of S.agents) t[a.st]++; return t; }
  function dayStep() {
    if (S.ended) return;
    const rng = S.rng, p = params(), chance = CHANCE * (1 - S.prot), newly = [];
    for (const a of S.agents) {
      if (a.st !== "I") continue;
      const k = Math.floor(S.c) + (rng() < S.c - Math.floor(S.c) ? 1 : 0);
      for (let j = 0; j < k; j++) {
        const b = S.agents[rng.int(0, S.agents.length - 1)];
        if (b !== a && b.st === "S" && rng() < chance) { newly.push(b); if (S.flashes.length < 40) S.flashes.push({ a, b, t: 1 }); }
      }
    }
    for (const a of S.agents) if (a.st === "I" && rng() < p.gamma) a.st = "R";
    for (const b of newly) b.st = "I";
    S.day++;
    const t = tally();
    S.hist.push(t);
    if (!t.I) S.ended = true;
  }
  const dots = h(`canvas.${P}-dots`, { role: "img" }), curve = h(`canvas.${P}-curve`, { role: "img" });
  const sliders = {};
  const mk = (name, label, min, max, step, fmt) => {
    const out = h(`span.${P}-label`), inp = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(S[name]), "aria-label": label });
    inp.addEventListener("input", () => { S[name] = Number(inp.value); pause(); resetAgents(); render(); changed(); });
    sliders[name] = { out, label, fmt };
    return h("div", {}, out, inp);
  };
  const runBtn = h(`button.${P}-btn`, { type: "button", onclick: () => (S.running ? pause() : play()) }, "▶ Run");
  const stepBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { dayStep(); render(); changed(); } }, "+1 day");
  const endBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { pause(); for (let i = 0; i < 2000 && !S.ended; i++) dayStep(); render(); changed(); } }, "Run to the end");
  const newBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { pause(); S.seedN++; resetAgents(); render(); changed(); } }, "New outbreak");
  const big = h(`div.${P}-big`, { "aria-live": "polite" });
  const dl = h(`dl.${P}-read`);
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, dots, curve, h(`div.${P}-key`, {}, ...[["S", "can catch it"], ["I", "infected"], ["R", "recovered (immune)"], ["V", "vaccinated (immune)"]].map(([k, l]) => h("span", {}, h("i", { style: `background:${COL[k]}` }), l)), h("span", {}, "lines = model, dots = simulation"))),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, runBtn, stepBtn, endBtn, newBtn),
      h(`div.${P}-card`, {}, big, dl),
      h(`div.${P}-card`, {}, mk("c", "Close contacts per day", 1, 20, 1, (v) => `${v}`), mk("D", "Days a person stays infectious", 2, 21, 1, (v) => `${v} days`),
        mk("prot", "Protective habits (hand-washing, masks): cut in chance per contact", 0, 0.6, 0.05, (v) => `${Math.round(v * 100)}%`), mk("v", "Vaccinated before the outbreak", 0, 0.95, 0.01, (v) => `${Math.round(v * 100)}%`))));
  root.append(wrap);
  let DW = 320, DH = 220, CW = 320, CH = 160;
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function drawDots() {
    const g = dots.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, DW, DH);
    const X = (a) => 6 + a.x * (DW - 12), Y = (a) => 6 + a.y * (DH - 12), r = ctx.lowEnd ? 4.5 : DW < 420 ? 3 : 3.8;
    g.lineWidth = 1;
    for (const f of S.flashes) { g.strokeStyle = `rgba(220,38,38,${0.6 * f.t})`; g.beginPath(); g.moveTo(X(f.a), Y(f.a)); g.lineTo(X(f.b), Y(f.b)); g.stroke(); }
    for (const a of S.agents) { g.fillStyle = COL[a.st]; g.beginPath(); g.arc(X(a), Y(a), r, 0, 6.283); g.fill(); }
    const t = S.hist[S.hist.length - 1];
    dots.setAttribute("aria-label", `Day ${S.day}: ${t.S} can catch it, ${t.I} infected, ${t.R} recovered, ${t.V} vaccinated`);
  }
  function drawCurve() {
    const g = curve.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, CW, CH);
    const L = 34, B = CH - 18, T = 8, R = CW - 8, tmax = Math.max(60, Math.min(TMAX, Math.ceil((S.day + 10) / 20) * 20));
    const X = (d) => L + ((R - L) * d) / tmax, Y = (f) => B - (B - T) * f;
    g.strokeStyle = css("--line", "#ccc"); g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "11px system-ui,sans-serif"; g.textAlign = "right";
    g.fillText("100%", L - 3, T + 8); g.fillText("0", L - 3, B); g.textAlign = "left"; g.fillText(`day ${tmax}`, R - 46, CH - 4);
    const hv = herdThreshold(params().R0);
    if (hv > 0) { g.setLineDash([3, 4]); g.strokeStyle = COL.V; g.beginPath(); g.moveTo(L, Y(hv)); g.lineTo(R, Y(hv)); g.stroke(); g.setLineDash([]); g.fillStyle = COL.V; g.fillText("herd threshold", L + 4, Y(hv) - 3); }
    const series = [[1, COL.S], [2, COL.I], [3, COL.R]];
    for (const [k, col] of series) { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); ode.forEach((p, i) => { if (p[0] > tmax) return; const N = p[1] + p[2] + p[3]; i ? g.lineTo(X(p[0]), Y(p[k] / N)) : g.moveTo(X(p[0]), Y(p[k] / N)); }); g.stroke(); }
    const keys = ["S", "I", "R"];
    S.hist.forEach((t, d) => { if (d > tmax) return; keys.forEach((k, j) => { g.fillStyle = COL[k]; g.fillRect(X(d) - 1.5, Y((t[k] + (k === "R" ? t.V : 0)) / NA) - 1.5, 3, 3); }); });
    curve.setAttribute("aria-label", `Curves of the share of people susceptible, infected and recovered over ${tmax} days. Model peak infected ${Math.round(odePeak() * 100)}%.`);
  }
  const odePeak = () => ode.reduce((m, p) => Math.max(m, p[2] / (p[1] + p[2] + p[3])), 0);
  function render() {
    const p = params(), hv = herdThreshold(p.R0), t = S.hist[S.hist.length - 1];
    runBtn.textContent = S.running ? "⏸ Pause" : still ? "▶ +10 days" : "▶ Run";
    runBtn.disabled = stepBtn.disabled = endBtn.disabled = S.ended;
    for (const [k, s] of Object.entries(sliders)) s.out.textContent = `${s.label}: ${s.fmt(S[k])}`;
    big.textContent = `R₀ = ${p.R0.toFixed(2)}`;
    const ever = t.I + t.R;
    dl.innerHTML = `<dt>β (spread per day)</dt><dd>${S.c} × ${CHANCE}${S.prot ? ` × ${(1 - S.prot).toFixed(2)}` : ""} = ${p.beta.toFixed(3)}</dd><dt>γ (recovery per day)</dt><dd>1 / ${S.D} = ${p.gamma.toFixed(3)}</dd>` +
      `<dt>Herd immunity threshold</dt><dd>${hv > 0 ? `1 − 1/R₀ = ${Math.round(hv * 100)}%` : "none needed (R₀ ≤ 1)"}</dd><dt>Vaccinated</dt><dd>${Math.round(S.v * 100)}% ${S.v >= hv ? "✓ at or above threshold" : ""}</dd>` +
      `<dt>Model peak infected</dt><dd>${Math.round(odePeak() * 100)}%</dd><dt>Day</dt><dd>${S.day}${S.ended ? " (outbreak over)" : ""}</dd><dt>Ever infected (dots)</dt><dd>${ever} of ${NA} (${Math.round((100 * ever) / NA)}%)</dd>`;
    drawDots(); drawCurve();
  }
  let raf = 0, lastT = 0, acc = 0, lastNote = 0;
  function tick(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    for (const a of S.agents) {
      a.x += a.vx * dt; a.y += a.vy * dt;
      if (a.x < 0 || a.x > 1) { a.vx *= -1; a.x = Math.max(0, Math.min(1, a.x)); }
      if (a.y < 0 || a.y > 1) { a.vy *= -1; a.y = Math.max(0, Math.min(1, a.y)); }
    }
    for (const f of S.flashes) f.t -= dt * 2;
    S.flashes = S.flashes.filter((f) => f.t > 0);
    acc += dt * DAYS_PER_SEC;
    let stepped = false;
    while (acc >= 1 && !S.ended) { acc -= 1; dayStep(); stepped = true; }
    if (stepped) render(); else drawDots();
    if (stepped && t - lastNote > 300) { lastNote = t; changed(); }
    if (S.ended) { pause(); render(); changed(); return; }
    raf = requestAnimationFrame(tick);
  }
  function play() { if (S.ended) return; if (still) { for (let i = 0; i < 10 && !S.ended; i++) dayStep(); render(); changed(); return; } S.running = true; lastT = 0; acc = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); render(); }
  function pause() { S.running = false; cancelAnimationFrame(raf); raf = 0; }
  const onVis = () => { if (document.hidden && S.running) { pause(); render(); } };
  document.addEventListener("visibilitychange", onVis);
  resetAgents();
  const ro1 = fitCanvas(dots, (w, hh) => { DW = w; DH = hh; drawDots(); });
  const ro2 = fitCanvas(curve, (w, hh) => { CW = w; CH = hh; drawCurve(); });
  render();
  return {
    destroy() { pause(); ro1.disconnect(); ro2.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() {
      const p = params(), t = S.hist[S.hist.length - 1];
      return { day: S.day, ended: S.ended, R0: p.R0, beta: p.beta, gamma: p.gamma, herd: herdThreshold(p.R0), v: S.v, prot: S.prot, contacts: S.c, days: S.D,
        odePeak: odePeak(), finalAttack: (t.I + t.R) / NA, agentPeak: Math.max(...S.hist.map((x) => x.I)) / NA };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r2 = (x) => Math.round(x * 100) / 100;
function quiz(r) {
  const makers = [
    () => {
      const beta = r.pick([0.2, 0.25, 0.3, 0.4, 0.5, 0.6]), D = r.pick([4, 5, 7, 10]), R0 = r2(beta * D);
      return { q: `In an SIR model, $\\beta = ${beta}$ per day and people stay infectious for ${D} days on average, so $\\gamma = \\frac{1}{${D}}$. What is $R_0$?`, a: { kind: "num", value: R0, tol: 0.005 },
        hints: ["$R_0 = \\beta / \\gamma$.", "Dividing by $1/D$ is the same as multiplying by D."], steps: [`$R_0 = ${beta} \\div \\frac{1}{${D}} = ${beta} \\times ${D} = ${R0}$`], data: { beta, D } };
    },
    () => {
      const R0 = r.pick([1.25, 1.5, 2, 2.5, 3, 4, 5, 8, 10]), pct = Math.round(herdThreshold(R0) * 100);
      return { q: `A disease has $R_0 = ${R0}$. Using the herd immunity threshold $1 - \\frac{1}{R_0}$, what percentage of people need to be immune to stop it spreading? (nearest whole percent)`, a: { kind: "num", value: pct, tol: 0.5, unit: "%" }, unit: "%",
        hints: [`First find $1/R_0 = 1/${R0}$.`, "Subtract from 1 and turn it into a percentage."], steps: [`$1 - \\frac{1}{${R0}} = ${r2(1 - 1 / R0)}$`, `About ${pct}%.`], data: { R0 } };
    },
    () => {
      const R0 = r.pick([2, 2.5, 3, 4]), s = r.pick([0.2, 0.25, 0.4, 0.5, 0.6, 0.75]), Re = r2(R0 * s);
      return { q: `$R_0 = ${R0}$, but only ${Math.round(s * 100)}% of people can still catch the disease. What is the effective reproduction number $R = R_0 \\times s$?`, a: { kind: "num", value: Re, tol: 0.005 },
        hints: ["Only contacts with people who can catch it lead to new cases.", `Multiply ${R0} by ${s}.`], steps: [`$R = ${R0} \\times ${s} = ${Re}$`, Re < 1 ? "Below 1: the outbreak shrinks." : Re > 1 ? "Above 1: the outbreak grows." : "Exactly 1: cases stay level."], data: { R0, s } };
    },
    () => mc(r, { q: "Which change would **lower** $R_0$ in this model?", correct: "Having fewer close contacts each day",
      wrongs: ["Staying infectious for more days", "Having more close contacts each day", "A higher chance of passing it on per contact", "Starting with more infected people"],
      hints: ["$R_0 = \\text{contacts} \\times \\text{chance per contact} \\times \\text{days infectious}$.", "Starting numbers do not change $R_0$."], steps: ["Fewer contacts per day means fewer new infections caused by each person, so $R_0$ falls."], data: {} }),
    () => mc(r, { q: "What happens to an outbreak when the effective reproduction number stays **below 1**?", correct: "It shrinks and dies out",
      wrongs: ["It grows faster and faster", "It stays exactly the same size forever", "Everyone catches it", "It always restarts"],
      hints: ["Each infected person passes it on to fewer than one other person, on average.", "Each 'generation' of cases is smaller than the last."], steps: ["With R < 1, case numbers fall each generation until the outbreak ends."], data: {} }),
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Epidemic model", area: "science", category: "body",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "🦠",
  topics: ["disease", "epidemic", "infectious disease", "sir model", "vaccination", "herd immunity", "r0", "public health", "immunity", "exponential growth"],
  desc: "Spread an illness through a town of dots and compare with SIR model curves; change contacts, infectious days, protective habits and vaccination.",
  lesson: `This lab uses the classic **SIR model**. Everyone is **S**usceptible (can catch it), **I**nfected, or **R**ecovered and immune. Purple dots were vaccinated before the outbreak, so they start immune. The coloured lines are the smooth model; the dots are a chance-based simulation of the same rules, so each run differs a little.

# The key number: R₀
**R₀** is the average number of people one infected person passes the illness to when everyone else can still catch it. Here, R₀ = contacts per day × chance per contact × days infectious, which is β ÷ γ. If R₀ is above 1, cases grow at first; below 1, the outbreak fizzles out.

# Flattening the curve
Fewer contacts, protective habits that cut the chance per contact (a generic factor here, not a measured value), or a shorter infectious period all lower R₀, so the peak is lower and later.

# Herd immunity
As people become immune, each case finds fewer people to infect: the effective number is R₀ times the share still susceptible. When at least **1 − 1/R₀** of people are immune, the outbreak cannot take off at all. That is the **herd immunity threshold**, shown as a dashed line on the graph.

This is a simplified teaching model with made-up numbers, not a forecast or health advice.`,
  mount,
  challenges: [
    { text: "Run an outbreak all the way to the **end**.", check: (s) => s.ended && s.day > 0, hint: "Press Run, or Run to the end." },
    { text: "Make **R₀ less than 1**.", check: (s) => s.R0 < 1, hint: "Cut contacts, raise protective habits or shorten the infectious days." },
    { text: "**Flatten the curve**: keep the model's peak below **10%** infected with no vaccination.", check: (s) => s.v === 0 && s.odePeak < 0.1, hint: "Lower R₀ a little at a time; you don't need it below 1." },
    { text: "Keep R₀ at **2 or more**, vaccinate **at or above** the herd immunity threshold, and run the outbreak to the end.", check: (s) => s.R0 >= 2 && s.v >= s.herd && s.ended && s.day > 0, hint: "Read the threshold in the panel, set the vaccination slider just above it, then run." },
    { text: "Run an outbreak where **more than half** of everyone gets infected.", check: (s) => s.ended && s.finalAttack > 0.5, hint: "Raise contacts or infectious days and keep vaccination low." },
  ],
  quiz,
};
