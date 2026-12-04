// FreeArithmetic sim: reaction rates & collision theory. Pure model exported for tests; DOM only inside mount().
// Model: rate ∝ [B] × surface area × collision frequency (∝ √T) × Arrhenius factor exp(−Ea/RT).
// The animation is a stochastic version of the same model: each collision with the solid succeeds with
// probability P0 × exp(−Ea/RT) / exp(−Ea/RT₀), capped at 1 (P0 is chosen so effects are visible on screen).

/* ------------------------------------------------------------------ model */
const R = 8.314, T0 = 298.15, EA = 40000, EA_CAT = 32000, P0 = 0.012;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const toK = (c) => c + 273.15;
const arrhenius = (A, Ea, TK) => A * Math.exp(-Ea / (R * TK));            // rate constant k = A e^(−Ea/RT)
const fractionAbove = (Ea, TK) => Math.exp(-Ea / (R * TK));               // fraction of collisions with E ≥ Ea
const tempRatio = (T1K, T2K, Ea) => Math.exp((Ea / R) * (1 / T1K - 1 / T2K)); // k(T2)/k(T1)
const collisionFactor = (TK) => Math.sqrt(TK / T0);                        // mean speed ∝ √T
const surfaceFactor = (k) => k;                                            // cutting a cube into k×k×k cubes multiplies its area by k
const cubeArea = (side, k = 1) => 6 * side * side * k;                     // total area after cutting into k³ cubes
// Relative rate compared with 25 °C, 1 mol/L, one lump, no catalyst.
function relRate({ T = 25, conc = 1, k = 1, catalyst = false }) {
  const TK = toK(T), Ea = catalyst ? EA_CAT : EA;
  return conc * surfaceFactor(k) * collisionFactor(TK) * (fractionAbove(Ea, TK) / fractionAbove(EA, T0));
}
const successProb = (T, catalyst) => Math.min(1, P0 * fractionAbove(catalyst ? EA_CAT : EA, toK(T)) / fractionAbove(EA, T0));
const doublingRule = (T1, T2) => 2 ** ((T2 - T1) / 10);                   // "doubles every 10 °C" rule of thumb
export const model = { R, T0, EA, EA_CAT, P0, toK, arrhenius, fractionAbove, tempRatio, collisionFactor, surfaceFactor, cubeArea, relRate, successProb, doublingRule };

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
const ID = "reaction-rates", P = "sim-reaction-rates";
const WW = 400, WH = 250; // world units
const CSS = baseCSS(P) + `
.${P}-stage{display:flex;flex-direction:column;gap:8px}
.${P}-legend{display:flex;flex-wrap:wrap;gap:10px;font-size:.8em;color:var(--muted);padding:0 4px}
.${P}-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:4px;vertical-align:-1px}
`;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const cleanups = [];
  const changed = () => ctx.onChange && ctx.onChange();
  const rand = rng(12345);
  const S = { T: 25, conc: 1, k: 1, catalyst: false, successes: 0, catSuccesses: 0, collisions: 0, elapsed: 0, bins: [], binAcc: 0, binHits: 0, binTime: 0, running: false };
  let parts = [], solids = [], flashes = [];
  const perConc = ctx.lowEnd ? 12 : 24;

  function buildSolids() {
    const n = S.k * S.k, d = 72 / S.k, gap = S.k === 1 ? 0 : 14 - S.k;
    const cols = S.k === 1 ? 1 : Math.min(n, Math.ceil(Math.sqrt(n * 2.6)));
    const rows = Math.ceil(n / cols), tw = cols * d + (cols - 1) * gap, th = rows * d + (rows - 1) * gap;
    const x0 = (WW - tw) / 2, y0 = WH - 22 - th;
    solids = [];
    for (let i = 0; i < n; i++) { const c = i % cols, r = Math.floor(i / cols); solids.push({ x: x0 + c * (d + gap), y: y0 + r * (d + gap), s: d }); }
  }
  const inSolid = (x, y, rad) => solids.some((q) => x > q.x - rad && x < q.x + q.s + rad && y > q.y - rad && y < q.y + q.s + rad);
  const speed = () => 75 * collisionFactor(toK(S.T));
  function spawn() {
    parts = [];
    const N = Math.round(S.conc * perConc);
    for (let i = 0; i < N; i++) {
      let x, y, tries = 0;
      do { x = 8 + rand() * (WW - 16); y = 8 + rand() * (WH - 16); tries++; } while (inSolid(x, y, 6) && tries < 50);
      const a = rand() * Math.PI * 2, m = 0.6 + rand() * 0.8;
      parts.push({ x, y, vx: Math.cos(a) * m, vy: Math.sin(a) * m, prod: false });
    }
  }
  function resetCounts() { S.successes = 0; S.catSuccesses = 0; S.collisions = 0; S.elapsed = 0; S.bins = []; S.binHits = 0; S.binTime = 0; S.binAcc = 0; flashes = []; }
  function fullReset() { buildSolids(); spawn(); resetCounts(); }

  function step(dt) {
    const v = speed(), rad = 4, p = successProb(S.T, S.catalyst);
    for (const q of parts) {
      q.x += q.vx * v * dt; q.y += q.vy * v * dt;
      if (q.x < rad) { q.x = rad; q.vx = Math.abs(q.vx); } else if (q.x > WW - rad) { q.x = WW - rad; q.vx = -Math.abs(q.vx); }
      if (q.y < rad) { q.y = rad; q.vy = Math.abs(q.vy); } else if (q.y > WH - rad) { q.y = WH - rad; q.vy = -Math.abs(q.vy); }
      for (const b of solids) {
        const cx = clamp(q.x, b.x, b.x + b.s), cy = clamp(q.y, b.y, b.y + b.s);
        const dx = q.x - cx, dy = q.y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= rad * rad) continue;
        // push out and reflect along the contact normal
        if (Math.abs(dx) > Math.abs(dy)) { q.x = cx + Math.sign(dx || 1) * rad; q.vx = Math.sign(dx || 1) * Math.abs(q.vx); }
        else { q.y = cy + Math.sign(dy || 1) * rad; q.vy = Math.sign(dy || 1) * Math.abs(q.vy); }
        if (!q.prod) {
          S.collisions++;
          if (rand() < p) { q.prod = true; S.successes++; S.binHits++; if (S.catalyst) S.catSuccesses++; if (flashes.length < 30) flashes.push({ x: cx, y: cy, t: 0.35 }); }
        }
        break;
      }
    }
    for (const f of flashes) f.t -= dt;
    flashes = flashes.filter((f) => f.t > 0);
    S.elapsed += dt; S.binTime += dt;
    if (S.binTime >= 1) { S.bins.push(S.binHits); if (S.bins.length > 40) S.bins.shift(); S.binHits = 0; S.binTime -= 1; }
  }
  const advance = (sec) => { const n = Math.ceil(sec * 120); for (let i = 0; i < n; i++) step(sec / n); };

  const boxHost = h("div", { style: "min-width:0" }), rateHost = h("div", { style: "min-width:0" });
  const legend = h(`div.${P}-legend`, {},
    h("span", {}, h(`span.${P}-dot`, { style: "background:#3b82f6" }), "reactant particle"),
    h("span", {}, h(`span.${P}-dot`, { style: "background:#f59e0b" }), "product"),
    h("span", {}, h(`span.${P}-dot`, { style: "background:#94a3b8;border-radius:2px" }), "solid reactant"),
    h("span", {}, h(`span.${P}-dot`, { style: "background:none;border:2px solid #22c55e" }), "successful collision"));
  const stage = h(`div.${P}-stage`, {}, boxHost, legend, rateHost);
  const mkRange = (label, min, max, st, val, fmt, on) => {
    const out = h("b", {}, fmt(val));
    const inp = h("input", { type: "range", min: String(min), max: String(max), step: String(st), value: String(val), "aria-label": label,
      oninput: () => { const v = Number(inp.value); out.textContent = fmt(v); on(v); } });
    return { el: h(`div.${P}-field`, {}, h("span", {}, h(`span.${P}-label`, {}, label + ": "), out), inp), inp, out };
  };
  const tR = mkRange("Temperature", 0, 100, 5, S.T, (v) => `${v} °C`, (v) => { S.T = v; resetCounts(); after(); });
  const cR = mkRange("Concentration of B", 0.25, 2, 0.25, S.conc, (v) => `${v.toFixed(2)} mol/L`, (v) => { S.conc = v; spawn(); resetCounts(); after(); });
  const SIZES = ["one big lump", "4 chunks", "9 pieces", "16 small grains"];
  const kR = mkRange("Particle size of the solid", 1, 4, 1, S.k, (v) => SIZES[v - 1], (v) => { S.k = v; buildSolids(); spawn(); resetCounts(); after(); });
  const catBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.catalyst = !S.catalyst; resetCounts(); after(); } }, "Catalyst");
  const playBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.running ? stop() : start(); } }, "Play");
  const stepBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { advance(1); render(); changed(); } }, "Step 1 s");
  const resetBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { fullReset(); render(); changed(); } }, "Refill & reset");
  const dl = h(`dl.${P}-read`, { "aria-live": "polite" }), relEl = h(`div.${P}-big`);
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Predicted rate (vs 25 °C, 1 mol/L, one lump)"), relEl, dl),
      h(`div.${P}-card`, {}, tR.el, cR.el, kR.el),
      h(`div.${P}-row`, {}, catBtn, playBtn, stepBtn, resetBtn)));
  root.append(wrap);

  const box = dprCanvas(boxHost, { aspect: WH / WW, minH: 180, maxH: 420, label: "Box of moving reactant particles hitting a solid", draw: drawBox }, cleanups);
  const graph = dprCanvas(rateHost, { aspect: 0.3, minH: 110, maxH: 200, label: "Graph of successful collisions per second", draw: drawRate }, cleanups);
  function drawBox(g, w, hh) {
    const sx = w / WW, sy = hh / WH, line = cssVar(wrap, "--line", "#ccc");
    g.clearRect(0, 0, w, hh);
    g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, hh - 2);
    g.fillStyle = S.catalyst ? "#64748b" : "#94a3b8";
    for (const b of solids) { g.fillRect(b.x * sx, b.y * sy, b.s * sx, b.s * sy); }
    if (S.catalyst) { g.fillStyle = "#a855f7"; for (const b of solids) { g.fillRect(b.x * sx, b.y * sy, b.s * sx, Math.max(2, 3 * sy)); } }
    const rr = Math.max(2.5, 4 * Math.min(sx, sy));
    for (const q of parts) { g.fillStyle = q.prod ? "#f59e0b" : "#3b82f6"; g.beginPath(); g.arc(q.x * sx, q.y * sy, rr, 0, 7); g.fill(); }
    g.strokeStyle = "#22c55e"; g.lineWidth = 2;
    for (const f of flashes) { g.globalAlpha = clamp(f.t / 0.35, 0, 1); g.beginPath(); g.arc(f.x * sx, f.y * sy, (1 - f.t / 0.35) * 14 * sx + 4, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = cssVar(wrap, "--muted", "#666"); g.font = "12px system-ui,sans-serif"; g.textBaseline = "top";
    g.fillText(`${S.T} °C${S.catalyst ? " · catalyst" : ""}`, 8, 6);
  }
  function drawRate(g, w, hh) {
    const muted = cssVar(wrap, "--muted", "#666"), line = cssVar(wrap, "--line", "#ccc"), accent = cssVar(wrap, "--accent", "#2563eb");
    const L = 30, B = 18, T = 8, W = w - L - 8, H = hh - T - B;
    g.clearRect(0, 0, w, hh);
    const max = Math.max(4, ...S.bins);
    g.strokeStyle = line; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, T + H); g.lineTo(L + W, T + H); g.stroke();
    g.fillStyle = muted; g.font = "10px system-ui,sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
    g.fillText(String(max), L - 4, T + 4); g.fillText("0", L - 4, T + H);
    g.textAlign = "left"; g.textBaseline = "top"; g.fillText("successful collisions per second (last 40 s)", L + 4, T + H + 4);
    const bw = W / 40;
    g.fillStyle = accent;
    S.bins.forEach((v, i) => { const bh = (v / max) * H; g.fillRect(L + i * bw + 1, T + H - bh, Math.max(1, bw - 2), bh); });
  }

  const loopState = { raf: 0, last: 0 };
  const frame = (t) => {
    if (!S.running) return;
    const dt = loopState.last ? Math.min(0.05, (t - loopState.last) / 1000) : 1 / 60;
    loopState.last = t;
    const n = 2; for (let i = 0; i < n; i++) step(dt / n);
    box.draw();
    if (S.bins.length !== loopState.nb) { loopState.nb = S.bins.length; render(); }
    loopState.raf = requestAnimationFrame(frame);
  };
  function start() { if (S.running) return; S.running = true; loopState.last = 0; playBtn.textContent = "Pause"; playBtn.setAttribute("aria-pressed", "true"); loopState.raf = requestAnimationFrame(frame); }
  function stop() { S.running = false; cancelAnimationFrame(loopState.raf); playBtn.textContent = "Play"; playBtn.setAttribute("aria-pressed", "false"); }
  cleanups.push(() => { S.running = false; cancelAnimationFrame(loopState.raf); });
  const onVis = () => { if (document.hidden && S.running) stop(); };
  document.addEventListener("visibilitychange", onVis);
  cleanups.push(() => document.removeEventListener("visibilitychange", onVis));

  function after() { render(); changed(); }
  function render() {
    catBtn.setAttribute("aria-pressed", String(S.catalyst));
    const rel = relRate(S), left = parts.filter((q) => !q.prod).length;
    relEl.textContent = `× ${rel >= 10 ? rel.toFixed(1) : rel.toFixed(2)}`;
    const last = S.bins.slice(-5), meas = last.length ? last.reduce((a, b) => a + b, 0) / last.length : 0;
    dl.innerHTML = `<dt>Energetic enough</dt><dd>${(successProb(S.T, S.catalyst) * 100).toFixed(1)}% of hits (scaled)</dd>`
      + `<dt>Collisions</dt><dd>${S.collisions}</dd><dt>Successful</dt><dd>${S.successes}</dd>`
      + `<dt>Measured rate</dt><dd>${meas.toFixed(1)} per s (5 s average)</dd><dt>Reactant left</dt><dd>${left} of ${parts.length}</dd><dt>Time</dt><dd>${S.elapsed.toFixed(0)} s</dd>`;
    box.draw(); graph.draw();
  }
  fullReset();
  advance(0.01);
  render();
  if (!ctx.reducedMotion) start();
  return {
    destroy() { for (const f of cleanups.splice(0)) { try { f(); } catch { /* ok */ } } wrap.remove(); },
    state() {
      return { T: S.T, conc: S.conc, k: S.k, catalyst: S.catalyst, relRate: relRate(S), successes: S.successes, catSuccesses: S.catSuccesses,
        collisions: S.collisions, elapsed: S.elapsed, reactantsLeft: parts.filter((q) => !q.prod).length, running: S.running };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r3 = (x) => Math.round(x * 1000) / 1000;
function quiz(r) {
  const makers = [
    () => {
      const f = r.pick([2, 3, 4]), c1 = r.pick([0.2, 0.5, 1]);
      return { q: `For a reaction whose rate is directly proportional to [B], the concentration of B is raised from ${c1} mol/L to ${r3(c1 * f)} mol/L. By what factor does the rate increase?`, a: { kind: "num", value: f },
        hints: ["Rate ∝ [B] means the rate changes by the same factor as [B].", "More particles per litre means more collisions per second."],
        steps: [`Factor = ${r3(c1 * f)} ÷ ${c1} = ${f}.`, `So the rate is ${f} times faster.`], data: { f, c1 } };
    },
    () => {
      const t1 = r.pick([10, 20, 25, 30]), n = r.int(1, 4), t2 = t1 + 10 * n;
      return { q: `A reaction's rate roughly **doubles for every 10 °C rise**. How many times faster is it at ${t2} °C than at ${t1} °C?`, a: { kind: "num", value: 2 ** n },
        hints: [`The rise is ${t2 - t1} °C, which is ${n} lots of 10 °C.`, "Double once for each 10 °C step."],
        steps: [`${n} doublings: 2^${n} = ${2 ** n}.`], data: { t1, t2 } };
    },
    () => {
      const Ea = r.pick([40, 50, 60, 75]), T1 = r.pick([290, 300, 310]), dT = r.pick([10, 20]), T2 = T1 + dT;
      const ans = Math.round(tempRatio(T1, T2, Ea * 1000) * 100) / 100;
      return { q: `A reaction has activation energy $E_a = ${Ea}$ kJ/mol. Using $\\dfrac{k_2}{k_1} = e^{\\frac{E_a}{R}\\left(\\frac{1}{T_1} - \\frac{1}{T_2}\\right)}$ with $R = 8.314$ J/(mol·K), find $k_2/k_1$ when the temperature rises from ${T1} K to ${T2} K (2 d.p.).`, a: { kind: "num", value: ans, tol: 0.02 },
        hints: ["Convert Ea to J/mol: multiply by 1000.", `1/T₁ − 1/T₂ = 1/${T1} − 1/${T2}.`],
        steps: [`Ea/R = ${Ea * 1000} ÷ 8.314 = ${(Ea * 1000 / R).toFixed(0)} K.`, `1/${T1} − 1/${T2} = ${(1 / T1 - 1 / T2).toExponential(3)} K⁻¹.`, `k₂/k₁ = e^(${((Ea * 1000 / R) * (1 / T1 - 1 / T2)).toFixed(3)}) ≈ ${ans}.`], data: { Ea, T1, T2 } };
    },
    () => {
      const correct = "It provides a pathway with a lower activation energy";
      return mc(r, { q: "How does a **catalyst** speed up a reaction?", correct,
        wrongs: ["It makes the particles move faster", "It increases the concentration of the reactants", "It is used up and gives the reactants extra energy", "It raises the temperature of the mixture"],
        hints: ["A catalyst is not used up.", "Think about the energy barrier particles must get over."],
        steps: ["A catalyst offers an alternative route with a lower activation energy.", "So a larger fraction of collisions is energetic enough to succeed."], data: {} });
    },
    () => {
      const n = r.pick([2, 3]), small = r.pick([1, 2, 3]), L = n * small;
      const ans = n;
      return { q: `A cube of solid ${L} cm on each side is cut into ${n ** 3} equal cubes of side ${small} cm. By what factor does the **total surface area** increase?`, a: { kind: "num", value: ans },
        hints: [`Area of the big cube = 6 × ${L}² = ${6 * L * L} cm².`, `Each small cube has area 6 × (${small})².`],
        steps: [`Big cube: ${cubeArea(L)} cm².`, `${n ** 3} small cubes: ${n ** 3} × 6 × (${L}/${n})² = ${Number(cubeArea(L, n).toFixed(3))} cm².`, `Factor = ${n}.`], data: { L, n } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Reaction rates lab", area: "science", category: "chemistry",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "💥",
  desc: "Change temperature, concentration, particle size and add a catalyst, then count successful collisions in a box of moving particles.",
  topics: ["reaction rates", "rates of reaction", "collision theory", "activation energy", "catalysts", "catalyst", "arrhenius", "surface area", "kinetics", "temperature", "concentration"],
  lesson: `# What to try
Press **Play** (or **Step 1 s**) and watch blue reactant particles of B bounce around a box. They can only react where they hit the grey solid. A green ring marks a **successful collision**: the particle turns into orange product. Now change one thing at a time: temperature, concentration, the size of the solid pieces, or switch on the catalyst. Compare the predicted rate factor and the bar graph of successes per second. Notice that the rate falls as reactant is used up.

# The science
**Collision theory** says particles react only when they collide, in the right orientation, with at least the **activation energy** $E_a$. So anything that makes energetic collisions more frequent speeds the reaction up.

- **Concentration**: twice as many particles per litre gives twice as many collisions, so here rate ∝ [B].
- **Surface area**: only the surface of a solid can be hit. Cutting a cube into 8 smaller cubes doubles its area; powders react far faster than lumps.
- **Temperature**: particles move faster (more collisions), but much more importantly a bigger fraction has energy ≥ $E_a$. That fraction is about $e^{-E_a/RT}$, the heart of the **Arrhenius equation** $k = Ae^{-E_a/RT}$. For many reactions a 10 °C rise roughly doubles the rate.
- **Catalyst**: offers a different route with a lower activation energy and is not used up.

The lab's reaction has $E_a$ = 40 kJ/mol (32 kJ/mol with the catalyst). On screen the success chance per hit is scaled up so you can see it, but its changes follow the same exponential law.`,
  mount,
  challenges: [
    { text: "Using **temperature only** (1 mol/L, one lump, no catalyst), make the predicted rate at least **2 ×** the start.", check: (s) => !s.catalyst && s.k === 1 && s.conc === 1 && s.relRate >= 2, hint: "Raise the temperature 5 °C at a time; somewhere around 40 °C the factor passes 2." },
    { text: "Show that rate ∝ concentration: at 25 °C with one lump and no catalyst, set B so the rate is exactly **half** the start.", check: (s) => s.T === 25 && s.k === 1 && !s.catalyst && s.conc === 0.5, hint: "Half the rate needs half the concentration." },
    { text: "Grind the solid into the **smallest grains** at 25 °C (1 mol/L, no catalyst) and see the rate rise ×4.", check: (s) => s.k === 4 && s.T === 25 && s.conc === 1 && !s.catalyst, hint: "Move the particle-size slider all the way to 16 small grains." },
    { text: "Switch on the **catalyst** and count **20 successful collisions** with it.", check: (s) => s.catalyst && s.catSuccesses >= 20, hint: "Turn on the catalyst, then press Play or Step until the successful count reaches 20." },
    { text: "**Without** a catalyst, make the predicted rate at least **20 ×** the start.", check: (s) => !s.catalyst && s.relRate >= 20, hint: "Combine factors: 2 mol/L (×2), smallest grains (×4) and a higher temperature." },
  ],
  quiz,
};
