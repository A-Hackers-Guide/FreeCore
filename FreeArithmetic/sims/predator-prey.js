// FreeArithmetic sim: Population dynamics (rabbits & foxes predator–prey model, and logistic growth).
// Pure model exported for tests; DOM only inside mount().

/* ------------------------------------------------------------------ model */
// Lotka–Volterra:  dx/dt = a·x − b·x·y   (rabbits: births minus being eaten)
//                  dy/dt = d·x·y − c·y   (foxes: growth from food minus deaths), with d = efficiency · b
const lvDeriv = ([x, y], { a, b, c, d }) => [a * x - b * x * y, d * x * y - c * y];
// One classical Runge–Kutta (RK4) step for any system y' = f(y).
function rk4(f, y, h) {
  const add = (u, v, s) => u.map((ui, i) => ui + s * v[i]);
  const k1 = f(y), k2 = f(add(y, k1, h / 2)), k3 = f(add(y, k2, h / 2)), k4 = f(add(y, k3, h));
  return y.map((yi, i) => yi + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
const lvStep = (y, p, h) => rk4((s) => lvDeriv(s, p), y, h).map((v) => Math.max(0, v));
const equilibrium = ({ a, b, c, d }) => ({ x: c / d, y: a / b });
// Quantity conserved along every Lotka–Volterra orbit (so orbits are closed loops).
const lvInvariant = ([x, y], { a, b, c, d }) => d * x - c * Math.log(x) + b * y - a * Math.log(y);
function simulateLV(p, y0, T, h = 0.01) {
  const out = [[0, y0[0], y0[1]]];
  let y = y0.slice();
  const n = Math.round(T / h);
  for (let i = 1; i <= n; i++) { y = lvStep(y, p, h); out.push([i * h, y[0], y[1]]); }
  return out;
}
// Logistic growth: dN/dt = r·N·(1 − N/K), exact solution below.
const logisticDeriv = (N, r, K) => r * N * (1 - N / K);
const logistic = (t, N0, r, K) => K / (1 + (K / N0 - 1) * Math.exp(-r * t));
const logisticTimeTo = (N, N0, r, K) => Math.log(((K / N0 - 1) * N) / (K - N)) / r; // time to reach N (N0 < N < K)
export const model = { lvDeriv, rk4, lvStep, equilibrium, lvInvariant, simulateLV, logisticDeriv, logistic, logisticTimeTo };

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
const ID = "predator-prey", P = "sim-predator-prey";
const COL = { x: "#16a34a", y: "#ea580c", K: "#7c3aed" };
const CSS = baseCSS(P) + `
.${P}-plots{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:10px}
@media (min-width:1200px){.${P}-plots{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)}}
.${P}-cv{height:min(40vh,280px);min-height:190px;background:var(--panel);border:1px solid var(--line);border-radius:10px}
.${P}-key{display:flex;gap:14px;flex-wrap:wrap;font-size:.85em;padding:0 12px 10px;color:var(--muted)}
.${P}-key i{display:inline-block;width:14px;height:4px;border-radius:2px;vertical-align:middle;margin-right:4px}
`;
const H_STEP = 0.02, SPEED = 4; // model time units per second of animation

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const still = !!ctx.reducedMotion;
  const S = { mode: "lv", a: 1, b: 0.02, c: 0.6, eff: 0.5, x0: 40, y0: 20, t: 0, hist: [[0, 40, 20]], r: 0.5, K: 300, N0: 10, reachedK: false, running: false };
  const par = () => ({ a: S.a, b: S.b, c: S.c, d: S.eff * S.b });
  const cvT = h(`canvas.${P}-cv`, { role: "img" }), cvP = h(`canvas.${P}-cv`, { role: "img" });
  const key = h(`div.${P}-key`);
  const sliders = {};
  const mk = (name, label, min, max, step, fmt) => {
    const out = h(`span.${P}-label`), inp = h("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(S[name]), "aria-label": label });
    inp.addEventListener("input", () => { S[name] = Number(inp.value); restart(); changed(); });
    sliders[name] = { inp, out, label, fmt };
    return h("div", {}, out, inp);
  };
  const lvBox = h(`div.${P}-card`, {},
    mk("a", "Rabbit birth rate a", 0.2, 2, 0.05, (v) => v.toFixed(2)), mk("b", "Predation rate b", 0.005, 0.05, 0.001, (v) => v.toFixed(3)),
    mk("c", "Fox death rate c", 0.1, 1.5, 0.05, (v) => v.toFixed(2)), mk("eff", "Efficiency (food turned into foxes)", 0.1, 1, 0.05, (v) => v.toFixed(2)),
    mk("x0", "Starting rabbits", 1, 300, 1, (v) => v.toFixed(0)), mk("y0", "Starting foxes", 1, 150, 1, (v) => v.toFixed(0)));
  const logBox = h(`div.${P}-card`, {},
    mk("r", "Growth rate r", 0.05, 2, 0.05, (v) => v.toFixed(2)), mk("K", "Carrying capacity K", 50, 500, 10, (v) => v.toFixed(0)), mk("N0", "Starting rabbits", 1, 100, 1, (v) => v.toFixed(0)));
  const modeBtns = [["lv", "Rabbits & foxes"], ["log", "Rabbits only (logistic)"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.mode = k; restart(); changed(); } }, l));
  const runBtn = h(`button.${P}-btn`, { type: "button", onclick: () => (S.running ? pause() : play()) }, "▶ Run");
  const stepBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { advance(10); render(); changed(); } }, "+10 time");
  const resetBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { restart(); changed(); } }, "Reset");
  const dl = h(`dl.${P}-read`, { "aria-live": "polite" });
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, h(`div.${P}-plots`, {}, cvT, cvP), key),
    h(`div.${P}-panel`, {}, h(`div.${P}-row`, {}, ...modeBtns), h(`div.${P}-row`, {}, runBtn, stepBtn, resetBtn), lvBox, logBox, h(`div.${P}-card`, {}, dl)));
  root.append(wrap);
  let TW = 320, TH = 200, PW = 320, PH = 200;
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function restart() {
    pause(); S.t = 0; S.reachedK = false;
    S.hist = S.mode === "lv" ? [[0, S.x0, S.y0]] : [[0, S.N0]];
    render();
  }
  function advance(T) {
    const n = Math.round(T / H_STEP);
    let last = S.hist[S.hist.length - 1];
    for (let i = 0; i < n; i++) {
      if (S.mode === "lv") { const y = lvStep([last[1], last[2]], par(), H_STEP); last = [Math.round((last[0] + H_STEP) * 1e6) / 1e6, y[0], y[1]]; }
      else { const N = rk4(([v]) => [logisticDeriv(v, S.r, S.K)], [last[1]], H_STEP)[0]; last = [Math.round((last[0] + H_STEP) * 1e6) / 1e6, N]; if (N >= 0.95 * S.K) S.reachedK = true; }
      if (i % 2 === 0 || i === n - 1) S.hist.push(last); // keep every other point
    }
    S.t = last[0];
    if (S.hist.length > 12000) S.hist = S.hist.filter((_, i) => i % 2 === 0 || i === S.hist.length - 1);
  }
  let raf = 0, lastT = 0, lastNote = 0;
  function tick(t) {
    const dt = Math.min(0.05, (t - (lastT || t)) / 1000); lastT = t;
    advance(dt * SPEED); render(true);
    if (t - lastNote > 500) { lastNote = t; changed(); }
    if (S.t >= 400) { pause(); changed(); return; }
    raf = requestAnimationFrame(tick);
  }
  function play() { if (still) { advance(40); render(); changed(); return; } S.running = true; lastT = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); render(); }
  function pause() { S.running = false; cancelAnimationFrame(raf); raf = 0; }
  const onVis = () => { if (document.hidden && S.running) { pause(); render(); } };
  document.addEventListener("visibilitychange", onVis);
  function axes(g, W, H, L, B, T, R, xmax, ymax, xl, yl) {
    g.strokeStyle = css("--line", "#ccc"); g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "11px system-ui,sans-serif";
    g.textAlign = "right"; g.fillText(String(Math.round(ymax)), L - 4, T + 8); g.fillText("0", L - 4, B);
    g.textAlign = "left"; g.fillText(String(Math.round(xmax)), R - 22, B + 13);
    g.fillText(xl, (L + R) / 2 - 20, B + 13); g.save(); g.translate(11, (T + B) / 2 + 20); g.rotate(-Math.PI / 2); g.fillText(yl, 0, 0); g.restore();
  }
  const niceMax = (v) => { const p = 10 ** Math.floor(Math.log10(Math.max(v, 1))); return Math.ceil(v / p) * p; };
  function drawT() {
    const g = cvT.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, TW, TH);
    const L = 40, B = TH - 20, T = 10, R = TW - 10;
    const tmax = Math.max(40, Math.ceil(S.t / 10) * 10);
    let ymax = 1;
    for (const p of S.hist) { ymax = Math.max(ymax, p[1], p[2] || 0); }
    if (S.mode === "log") ymax = Math.max(ymax, S.K * 1.1);
    ymax = niceMax(ymax * 1.05);
    axes(g, TW, TH, L, B, T, R, tmax, ymax, "time", "number");
    const X = (t) => L + ((R - L) * t) / tmax, Y = (v) => B - ((B - T) * v) / ymax;
    const step = Math.max(1, Math.floor(S.hist.length / 1500));
    const line = (k, col, w = 2.5) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); S.hist.forEach((p, i) => { if (i % step && i !== S.hist.length - 1) return; i ? g.lineTo(X(p[0]), Y(p[k])) : g.moveTo(X(p[0]), Y(p[k])); }); g.stroke(); };
    if (S.mode === "lv") {
      const e = equilibrium(par());
      g.setLineDash([4, 4]); g.lineWidth = 1;
      for (const [v, col] of [[e.x, COL.x], [e.y, COL.y]]) if (v < ymax) { g.strokeStyle = col; g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(R, Y(v)); g.stroke(); }
      g.setLineDash([]);
      line(1, COL.x); line(2, COL.y);
    } else {
      g.setLineDash([6, 4]); g.strokeStyle = COL.K; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, Y(S.K)); g.lineTo(R, Y(S.K)); g.stroke(); g.setLineDash([]);
      line(1, COL.x);
    }
    const last = S.hist[S.hist.length - 1];
    cvT.setAttribute("aria-label", S.mode === "lv" ? `Time graph: at time ${S.t.toFixed(1)} there are ${last[1].toFixed(0)} rabbits and ${last[2].toFixed(0)} foxes` : `Time graph: at time ${S.t.toFixed(1)} there are ${last[1].toFixed(0)} rabbits; carrying capacity ${S.K}`);
  }
  function drawP() {
    const g = cvP.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, PW, PH);
    const L = 40, B = PH - 20, T = 10, R = PW - 10;
    if (S.mode === "lv") {
      let xm = 1, ym = 1;
      for (const p of S.hist) { xm = Math.max(xm, p[1]); ym = Math.max(ym, p[2]); }
      const e = equilibrium(par());
      xm = niceMax(Math.max(xm, e.x) * 1.1); ym = niceMax(Math.max(ym, e.y) * 1.1);
      axes(g, PW, PH, L, B, T, R, xm, ym, "rabbits", "foxes");
      const X = (v) => L + ((R - L) * v) / xm, Y = (v) => B - ((B - T) * v) / ym;
      g.setLineDash([4, 4]); g.strokeStyle = css("--muted", "#888"); g.lineWidth = 1;
      g.beginPath(); g.moveTo(X(e.x), T); g.lineTo(X(e.x), B); g.moveTo(L, Y(e.y)); g.lineTo(R, Y(e.y)); g.stroke(); g.setLineDash([]);
      g.strokeStyle = css("--accent", "#0284c7"); g.lineWidth = 2; g.beginPath();
      const step = Math.max(1, Math.floor(S.hist.length / 1500));
      S.hist.forEach((p, i) => { if (i % step && i !== S.hist.length - 1) return; i ? g.lineTo(X(p[1]), Y(p[2])) : g.moveTo(X(p[1]), Y(p[2])); }); g.stroke();
      const last = S.hist[S.hist.length - 1];
      g.fillStyle = css("--text", "#222"); g.beginPath(); g.arc(X(last[1]), Y(last[2]), 4.5, 0, 6.283); g.fill();
      g.fillStyle = css("--muted", "#888"); g.fillText("equilibrium ✕", Math.min(X(e.x) + 4, R - 80), Math.max(Y(e.y) - 4, T + 10));
      cvP.setAttribute("aria-label", `Phase plot of foxes against rabbits; equilibrium at ${e.x.toFixed(0)} rabbits and ${e.y.toFixed(0)} foxes`);
    } else {
      // growth rate dN/dt against N: a hill that peaks at K/2
      const xm = niceMax(S.K * 1.1), ym = niceMax(logisticDeriv(S.K / 2, S.r, S.K) * 1.2);
      axes(g, PW, PH, L, B, T, R, xm, ym, "rabbits N", "growth dN/dt");
      const X = (v) => L + ((R - L) * v) / xm, Y = (v) => B - ((B - T) * v) / ym;
      g.strokeStyle = COL.K; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 80; i++) { const N = (S.K * i) / 80; i ? g.lineTo(X(N), Y(logisticDeriv(N, S.r, S.K))) : g.moveTo(X(N), Y(0)); } g.stroke();
      const N = S.hist[S.hist.length - 1][1];
      g.fillStyle = COL.x; g.beginPath(); g.arc(X(N), Y(Math.max(0, logisticDeriv(N, S.r, S.K))), 5, 0, 6.283); g.fill();
      cvP.setAttribute("aria-label", `Growth rate against population: fastest at ${S.K / 2} rabbits, now ${N.toFixed(0)}`);
    }
  }
  function render(fast) {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["lv", "log"][i] === S.mode)));
    lvBox.style.display = S.mode === "lv" ? "" : "none"; logBox.style.display = S.mode === "log" ? "" : "none";
    runBtn.textContent = S.running ? "⏸ Pause" : still ? "▶ Run 40" : "▶ Run";
    if (!fast) for (const [k, s] of Object.entries(sliders)) s.inp.value = String(S[k]);
    for (const [k, s] of Object.entries(sliders)) s.out.textContent = `${s.label}: ${s.fmt(S[k])}`;
    key.innerHTML = S.mode === "lv" ? `<span><i style="background:${COL.x}"></i>rabbits</span><span><i style="background:${COL.y}"></i>foxes</span><span>dashed = equilibrium levels</span>` : `<span><i style="background:${COL.x}"></i>rabbits</span><span><i style="background:${COL.K}"></i>carrying capacity K</span>`;
    const last = S.hist[S.hist.length - 1];
    if (S.mode === "lv") {
      const e = equilibrium(par());
      dl.innerHTML = `<dt>Time</dt><dd>${S.t.toFixed(1)}</dd><dt>Rabbits</dt><dd>${last[1].toFixed(1)}</dd><dt>Foxes</dt><dd>${last[2].toFixed(1)}</dd>` +
        `<dt>Fox gain d = eff × b</dt><dd>${par().d.toFixed(4)}</dd><dt>Equilibrium</dt><dd>${e.x.toFixed(1)} rabbits (c/d), ${e.y.toFixed(1)} foxes (a/b)</dd>` +
        (last[1] < 1 || last[2] < 1 ? `<dt>Note</dt><dd>Fewer than one animal: a real population would have died out.</dd>` : "");
    } else {
      dl.innerHTML = `<dt>Time</dt><dd>${S.t.toFixed(1)}</dd><dt>Rabbits</dt><dd>${last[1].toFixed(1)}</dd><dt>Share of K</dt><dd>${Math.round((100 * last[1]) / S.K)}%</dd><dt>Growth now</dt><dd>${logisticDeriv(last[1], S.r, S.K).toFixed(2)} per time unit</dd><dt>Fastest growth at</dt><dd>N = K/2 = ${S.K / 2}</dd>`;
    }
    drawT(); drawP();
  }
  const ro1 = fitCanvas(cvT, (w, hh) => { TW = w; TH = hh; drawT(); });
  const ro2 = fitCanvas(cvP, (w, hh) => { PW = w; PH = hh; drawP(); });
  restart();
  return {
    destroy() { pause(); ro1.disconnect(); ro2.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() {
      const e = equilibrium(par()), last = S.hist[S.hist.length - 1];
      return { mode: S.mode, t: S.t, a: S.a, b: S.b, c: S.c, eff: S.eff, d: par().d, x0: S.x0, y0: S.y0, x: S.mode === "lv" ? last[1] : null, y: S.mode === "lv" ? last[2] : null,
        eqX: e.x, eqY: e.y, r: S.r, K: S.K, N0: S.N0, N: S.mode === "log" ? last[1] : null, reachedK: S.reachedK };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r1 = (x) => Math.round(x * 10) / 10;
function quiz(r) {
  const makers = [
    () => {
      const a = r.pick([0.5, 0.8, 1, 1.2, 1.5]), b = r.pick([0.01, 0.02, 0.025, 0.05]), c = r.pick([0.4, 0.5, 0.6, 0.8, 1]), d = r.pick([0.005, 0.01, 0.02]);
      const ask = r.pick(["rabbits", "foxes"]), v = ask === "rabbits" ? c / d : a / b;
      return { q: `In the model $\\frac{dx}{dt} = ${a}x - ${b}xy$ (rabbits) and $\\frac{dy}{dt} = ${d}xy - ${c}y$ (foxes), how many **${ask}** are there at the equilibrium where both populations stay constant?`, a: { kind: "num", value: r1(v), tol: 0.05 },
        hints: ["At equilibrium both rates of change are zero.", ask === "rabbits" ? "Set $dy/dt = 0$: $d x y = c y$, so $x = c/d$." : "Set $dx/dt = 0$: $a x = b x y$, so $y = a/b$."],
        steps: [ask === "rabbits" ? `$x = ${c} \\div ${d} = ${r1(v)}$` : `$y = ${a} \\div ${b} = ${r1(v)}$`], data: { a, b, c, d, ask } };
    },
    () => {
      const K = r.pick([200, 300, 400, 500]), N0 = r.pick([10, 20, 25, 50]), rr = r.pick([0.2, 0.3, 0.5, 1]), t = r.pick([2, 4, 5, 10]);
      const v = Math.round(logistic(t, N0, rr, K));
      return { q: `A rabbit population grows logistically with $r = ${rr}$, carrying capacity $K = ${K}$ and $N_0 = ${N0}$. Use $N(t) = \\dfrac{K}{1 + (K/N_0 - 1)e^{-rt}}$ to find $N(${t})$ to the nearest whole rabbit.`, a: { kind: "num", value: v, tol: 1 },
        hints: [`First find $K/N_0 - 1 = ${K / N0 - 1}$.`, `Then $e^{-${rr} \\times ${t}} = e^{-${r1(rr * t)}}$.`],
        steps: [`$N = ${K} \\div (1 + ${K / N0 - 1} e^{-${r1(rr * t)}})$`, `$N \\approx ${v}$`], data: { K, N0, r: rr, t } };
    },
    () => mc(r, { q: "In logistic growth, at what population size is the population growing **fastest** (most new rabbits per unit time)?", correct: "At half the carrying capacity (K/2)",
      wrongs: ["Right at the start, when the population is smallest", "At the carrying capacity K", "At twice the carrying capacity", "The growth rate is always the same"],
      hints: ["Growth needs both many parents (large N) and lots of room (N far below K).", "$rN(1 - N/K)$ is a downward parabola in N."], steps: ["The product $N(1 - N/K)$ is largest at $N = K/2$."], data: {} }),
    () => mc(r, { q: "In a rabbit–fox cycle, how do the fox numbers usually behave compared with the rabbit numbers?", correct: "Fox peaks come a little after rabbit peaks",
      wrongs: ["Fox peaks come a little before rabbit peaks", "Foxes and rabbits always peak at the same moment", "Fox numbers never change", "Foxes always outnumber rabbits"],
      hints: ["Foxes need plenty of food before they can raise many young.", "When rabbits are abundant, foxes increase; then rabbits fall."], steps: ["Predator numbers lag behind prey numbers: plenty of rabbits → more foxes later → fewer rabbits → fewer foxes."], data: {} }),
    () => {
      const a = r.pick([0.5, 1, 1.5]), b = r.pick([0.01, 0.02]), x = r.pick([40, 50, 80, 100]), y = r.pick([10, 20, 30, 60]);
      const v = Math.round((a * x - b * x * y) * 100) / 100;
      return { q: `With $\\frac{dx}{dt} = ${a}x - ${b}xy$, what is the rate of change of the rabbit population when there are $x = ${x}$ rabbits and $y = ${y}$ foxes?`, a: { kind: "num", value: v, tol: 0.01 },
        hints: ["Substitute x and y into the formula.", `Births: ${a} × ${x}. Eaten: ${b} × ${x} × ${y}.`], steps: [`$${a} \\times ${x} - ${b} \\times ${x} \\times ${y} = ${r1(a * x)} - ${r1(b * x * y)} = ${v}$`, v < 0 ? "Negative: rabbits are decreasing." : v > 0 ? "Positive: rabbits are increasing." : "Zero: no change right now."], data: { a, b, x, y } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Predators & prey", area: "science", category: "environment",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "🦊",
  topics: ["population", "population dynamics", "predator", "prey", "ecosystems", "carrying capacity", "logistic growth", "food web", "differential equations", "ecology"],
  desc: "Model rabbits and foxes with adjustable birth, predation and death rates, or grow one population up to its carrying capacity.",
  lesson: `In **Rabbits & foxes** mode, rabbits are born at rate **a** and eaten at a rate that depends on how often rabbits and foxes meet (**b**). Foxes die at rate **c** and turn eaten rabbits into new foxes with some **efficiency**. Press Run and watch the two graphs.

# Why the numbers cycle
Lots of rabbits feed more foxes; more foxes eat more rabbits; as rabbits crash, foxes starve; with fewer foxes, rabbits recover. The fox peaks **lag behind** the rabbit peaks. The right-hand graph plots foxes against rabbits: each cycle traces a closed loop around the **equilibrium point**, where both populations would stay fixed. Setting both rates of change to zero gives rabbits = c/d and foxes = a/b, where d = efficiency × b. Surprisingly, making foxes die faster raises the number of **rabbits** at equilibrium, not foxes.

# Rabbits only: logistic growth
With no predators, food and space still run out. Growth starts almost exponential, slows down, and levels off at the **carrying capacity K**. The growth-rate graph is a hill: growth is fastest at K/2.

This is a simple mathematical model (smooth numbers, no chance events, no seasons). Real populations are messier, but the same feedback ideas apply.`,
  mount,
  challenges: [
    { text: "Run the rabbit–fox model for at least **30** time units and watch the cycles.", check: (s) => s.mode === "lv" && s.t >= 30, hint: "Press Run (or +10 time three times)." },
    { text: "Start **exactly at the equilibrium** (within 5%) so the populations hardly change, and run for 10 time units.", check: (s) => s.mode === "lv" && s.t >= 10 && Math.abs(s.x0 - s.eqX) <= 0.05 * s.eqX && Math.abs(s.y0 - s.eqY) <= 0.05 * s.eqY, hint: "Read the equilibrium values in the panel and set the starting rabbits and foxes to them." },
    { text: "Change the settings so the equilibrium number of **rabbits** is above **150**.", check: (s) => s.mode === "lv" && s.eqX > 150, hint: "Equilibrium rabbits = c / d. Raise the fox death rate or lower the efficiency." },
    { text: "In logistic mode, grow the population to **95%** of its carrying capacity.", check: (s) => s.mode === "log" && s.reachedK, hint: "Switch to Rabbits only and press Run; a higher growth rate gets there faster." },
  ],
  quiz,
};
