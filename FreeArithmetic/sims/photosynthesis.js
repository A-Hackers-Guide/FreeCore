// FreeArithmetic sim: Photosynthesis rate (pondweed bubbles). Pure model exported for tests; DOM only inside mount().
// Limiting-factor model: rate = min(light-limited, CO2-limited, maximum), where temperature scales the
// enzyme-controlled parts (CO2 fixation and the maximum), not the light-capturing step.

/* ------------------------------------------------------------------ model */
const PMAX = 40;            // O2 bubbles per minute at best
const L_SAT = 60;           // light (% of full sun) at which light stops limiting a fully supplied plant
const C_SAT = 1000;         // CO2 (ppm) at which CO2 stops limiting
const T_OPT = 27;
const AIR_CO2 = 420;
function tempFactor(T) {
  const k = T <= T_OPT ? 13 : 7;
  return Math.exp(-(((T - T_OPT) / k) ** 2));
}
function parts(L, C, T) {
  const tf = tempFactor(T);
  return { light: (PMAX * Math.max(0, L)) / L_SAT, co2: (tf * PMAX * Math.max(0, C)) / C_SAT, temperature: tf * PMAX };
}
function rate(L, C, T) { const p = parts(L, C, T); return Math.min(p.light, p.co2, p.temperature); }
function limitingFactor(L, C, T) {
  const p = parts(L, C, T), m = Math.min(p.light, p.co2, p.temperature);
  if (p.light <= m + 1e-9) return "light";
  if (p.co2 <= m + 1e-9) return "co2";
  return "temperature";
}
export const model = { PMAX, L_SAT, C_SAT, T_OPT, AIR_CO2, tempFactor, parts, rate, limitingFactor };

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
@media (min-width:820px){.${P}{grid-template-columns:minmax(0,1.2fr) minmax(280px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible,.${P} input:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} input[type=range]{width:100%;accent-color:var(--accent);min-height:34px}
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
const ID = "photosynthesis", P = "sim-photosynthesis";
const LIM = { light: "light intensity", co2: "carbon dioxide", temperature: "temperature (enzymes)" };
const AX = { L: { name: "Light intensity", unit: "%", min: 0, max: 100 }, C: { name: "CO₂", unit: "ppm", min: 0, max: 1600 }, T: { name: "Temperature", unit: "°C", min: 0, max: 50 } };
const CSS = baseCSS(P) + `
.${P}-tank{height:min(44vh,320px);min-height:220px}
.${P}-graph{height:180px}
.${P}-sl{display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center}
.${P}-sl output{font-weight:700;font-variant-numeric:tabular-nums;min-width:5.5em;text-align:right}
.${P}-rate{font-size:2em;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}
.${P}-eq{font-size:.9em;text-align:center;padding:6px;color:var(--muted)}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const still = !!ctx.reducedMotion;
  const S = { L: 30, C: AIR_CO2, T: 20, x: "L" };
  const tank = h(`canvas.${P}-tank`, { role: "img" });
  const graphCv = h(`canvas.${P}-graph`, { role: "img" });
  const rateEl = h(`div.${P}-rate`, { "aria-live": "polite" }), limEl = h("div", { "aria-live": "polite" });
  const slider = (k, step) => {
    const a = AX[k];
    const out = h("output");
    const inp = h("input", { type: "range", min: a.min, max: a.max, step, value: S[k], "aria-label": a.name, oninput: () => { S[k] = +inp.value; render(); changed(); } });
    return { el: h(`div.${P}-sl`, {}, h(`span.${P}-label`, {}, a.name), out, h("div", { style: "grid-column:1/-1" }, inp)), out, inp };
  };
  const sl = { L: slider("L", 1), C: slider("C", 20), T: slider("T", 1) };
  const axBtns = Object.keys(AX).map((k) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.x = k; render(); } }, `Graph vs ${AX[k].name.toLowerCase().replace("co₂", "CO₂")}`));
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, tank, h(`div.${P}-eq`, { html: "6CO<sub>2</sub> + 6H<sub>2</sub>O <span aria-label='with light energy'>—light→</span> C<sub>6</sub>H<sub>12</sub>O<sub>6</sub> + 6O<sub>2</sub>" })),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Rate of photosynthesis"), h(`div.${P}-row`, { style: "align-items:baseline" }, rateEl, h(`span.${P}-label`, {}, "O₂ bubbles per minute")), limEl),
      h(`div.${P}-card`, {}, sl.L.el, sl.C.el, sl.T.el,
        h(`div.${P}-row`, { style: "margin-top:6px" }, h(`button.${P}-btn`, { type: "button", onclick: () => { Object.assign(S, { L: 30, C: AIR_CO2, T: 20 }); for (const k of ["L", "C", "T"]) sl[k].inp.value = S[k]; render(); changed(); } }, "Reset"))),
      h(`div.${P}-card`, {}, h(`div.${P}-row`, {}, ...axBtns), graphCv)));
  root.append(wrap);
  let TW = 300, TH = 240, GW = 300, GH = 180;
  const ro1 = fitCanvas(tank, (w, hh) => { TW = w; TH = hh; drawTank(); });
  const ro2 = fitCanvas(graphCv, (w, hh) => { GW = w; GH = hh; drawGraph(); });
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  let bubbles = [], spawn = 0;
  function drawTank() {
    const g = tank.getContext("2d");
    g.clearRect(0, 0, TW, TH);
    const bx = TW * 0.3, bw = TW * 0.45, by = TH * 0.12, bh = TH * 0.8;
    // lamp
    const lx = TW * 0.12, ly = TH * 0.42, glow = S.L / 100;
    g.fillStyle = `rgba(253,224,71,${0.15 + 0.85 * glow})`;
    g.beginPath(); g.arc(lx, ly, 16, 0, 6.283); g.fill();
    g.strokeStyle = css("--muted", "#888"); g.lineWidth = 2; g.stroke();
    if (glow > 0.02) { g.strokeStyle = `rgba(250,204,21,${0.6 * glow})`; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(lx + 22, ly + i * 8); g.lineTo(lx + 22 + 30 * glow, ly + i * 14); g.stroke(); } }
    // water: slightly warmer tint with temperature
    const warm = S.T / 50;
    g.fillStyle = `rgba(${Math.round(125 + 110 * warm)},${Math.round(211 - 60 * warm)},${Math.round(252 - 120 * warm)},.35)`;
    g.fillRect(bx, by + 10, bw, bh - 10);
    // pondweed
    const cx = bx + bw / 2, base = by + bh;
    g.strokeStyle = "#15803d"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx, base); g.quadraticCurveTo(cx - 12, base - bh * 0.4, cx + 4, by + bh * 0.3); g.stroke();
    g.fillStyle = "#22c55e";
    for (let i = 1; i < 9; i++) {
      const t = i / 9, y = base - (base - by - bh * 0.3) * t, x = cx - 8 * Math.sin(t * 3);
      g.beginPath(); g.ellipse(x - 9, y, 9, 3, -0.5, 0, 6.283); g.fill();
      g.beginPath(); g.ellipse(x + 9, y - 3, 9, 3, 0.5, 0, 6.283); g.fill();
    }
    // bubbles
    g.fillStyle = "rgba(255,255,255,.85)"; g.strokeStyle = "rgba(14,116,144,.8)"; g.lineWidth = 1;
    const list = still ? Array.from({ length: Math.round(rate(S.L, S.C, S.T) / 4) }, (_, i) => ({ x: cx + 4 + ((i * 7) % 11) - 5, y: by + bh * 0.3 - 10 - i * ((bh * 0.3) / 11) })) : bubbles;
    for (const b of list) { g.beginPath(); g.arc(b.x, b.y, 3, 0, 6.283); g.fill(); g.stroke(); }
    // beaker
    g.strokeStyle = css("--muted", "#888"); g.lineWidth = 3;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by); g.stroke();
    // thermometer
    const tx = bx + bw + 24, ty = by + 10, th = bh - 30;
    g.strokeStyle = css("--muted", "#888"); g.lineWidth = 2; g.strokeRect(tx - 4, ty, 8, th);
    g.fillStyle = "#ef4444"; const lvl = th * (S.T / 50); g.fillRect(tx - 3, ty + th - lvl, 6, lvl);
    g.beginPath(); g.arc(tx, ty + th + 6, 7, 0, 6.283); g.fill();
    g.fillStyle = css("--text", "#111"); g.font = "11px system-ui,sans-serif"; g.fillText(`${S.T} °C`, tx - 14, ty - 4);
    g.fillText(`CO₂ ${S.C} ppm`, bx + 4, by + 2);
  }
  function drawGraph() {
    const g = graphCv.getContext("2d"), a = AX[S.x];
    g.clearRect(0, 0, GW, GH);
    const L = 34, B = GH - 22, T = 8, R = GW - 8;
    g.strokeStyle = css("--line", "#ccc"); g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "10px system-ui,sans-serif";
    g.fillText(String(PMAX), 8, T + 8); g.fillText("0", 20, B); g.fillText(`${a.min}`, L, GH - 8);
    const lab = `${a.name} (${a.unit})`; g.fillText(lab, (L + R) / 2 - lab.length * 2.5, GH - 8); g.fillText(`${a.max}`, R - 22, GH - 8);
    g.save(); g.translate(10, (T + B) / 2 + 20); g.rotate(-Math.PI / 2); g.fillText("rate", 0, 0); g.restore();
    const X = (v) => L + ((R - L) * (v - a.min)) / (a.max - a.min), Y = (v) => B - ((B - T) * v) / PMAX;
    const f = (v) => rate(S.x === "L" ? v : S.L, S.x === "C" ? v : S.C, S.x === "T" ? v : S.T);
    g.strokeStyle = css("--accent", "#2563eb"); g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i <= 200; i++) { const v = a.min + ((a.max - a.min) * i) / 200; i ? g.lineTo(X(v), Y(f(v))) : g.moveTo(X(v), Y(f(v))); }
    g.stroke();
    if (S.x === "C") { g.setLineDash([3, 4]); g.strokeStyle = css("--muted", "#888"); g.beginPath(); g.moveTo(X(AIR_CO2), T); g.lineTo(X(AIR_CO2), B); g.stroke(); g.setLineDash([]); g.fillText("air", X(AIR_CO2) + 3, T + 10); }
    g.fillStyle = "#16a34a"; g.beginPath(); g.arc(X(S[S.x]), Y(rate(S.L, S.C, S.T)), 5, 0, 6.283); g.fill();
  }
  let raf = 0, last = 0;
  function tick(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    const bx = TW * 0.3, bw = TW * 0.45, by = TH * 0.12, bh = TH * 0.8, cx = bx + bw / 2;
    spawn += (rate(S.L, S.C, S.T) / 60) * dt * 6; // 6x faster than real time so it is visible
    while (spawn >= 1) { spawn -= 1; bubbles.push({ x: cx + 4 + (Math.random() - 0.5) * 8, y: by + bh * 0.3 }); }
    for (const b of bubbles) { b.y -= 60 * dt; b.x += Math.sin(b.y / 9) * 0.3; }
    bubbles = bubbles.filter((b) => b.y > by + 10).slice(-80);
    drawTank();
    raf = requestAnimationFrame(tick);
  }
  const start = () => { if (!raf && !still && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVis);
  function render() {
    for (const k of ["L", "C", "T"]) sl[k].out.textContent = `${S[k]} ${AX[k].unit}`;
    axBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(Object.keys(AX)[i] === S.x)));
    const rt = rate(S.L, S.C, S.T), lim = limitingFactor(S.L, S.C, S.T);
    rateEl.textContent = rt.toFixed(1);
    limEl.innerHTML = rt < 0.05 ? "No photosynthesis: something essential is missing." : `Limiting factor: <b>${LIM[lim]}</b>${lim === "temperature" ? (S.T > T_OPT ? " (too hot: enzymes are being damaged)" : S.T < T_OPT - 2 ? " (too cold: enzymes work slowly)" : " (enzymes are at full speed)") : ""}`;
    tank.setAttribute("aria-label", `Pondweed under a lamp at ${S.L}% light, ${S.C} ppm carbon dioxide and ${S.T} degrees, giving about ${rt.toFixed(0)} bubbles per minute`);
    graphCv.setAttribute("aria-label", `Graph of rate against ${AX[S.x].name}`);
    drawTank(); drawGraph();
  }
  for (const k of ["L", "C", "T"]) sl[k].inp.value = S[k];
  render(); start();
  return {
    destroy() { stop(); ro1.disconnect(); ro2.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() { return { L: S.L, C: S.C, T: S.T, rate: rate(S.L, S.C, S.T), limiting: limitingFactor(S.L, S.C, S.T), graph: S.x }; },
  };
}

/* ------------------------------------------------------------------- quiz */
const LIMQ = { light: "Light intensity", co2: "Carbon dioxide concentration", temperature: "Temperature" };
function quiz(r) {
  const makers = [
    () => mc(r, { q: "Which gas do plants **release** as a product of photosynthesis?", correct: "Oxygen", wrongs: ["Carbon dioxide", "Nitrogen", "Hydrogen", "Methane"],
      hints: ["Look at the right-hand side of the equation.", "It is the gas in the pondweed's bubbles."], steps: ["$6\\text{CO}_{2} + 6\\text{H}_{2}\\text{O} \\to \\text{C}_{6}\\text{H}_{12}\\text{O}_{6} + 6\\text{O}_{2}$: oxygen is released."], data: {} }),
    () => {
      const which = r.pick(["CO2", "H2O", "O2"]);
      const tex = { CO2: "\\text{CO}_{2}", H2O: "\\text{H}_{2}\\text{O}", O2: "\\text{O}_{2}" };
      const eq = ["CO2", "H2O", "O2"].map((k) => (k === which ? "\\blank\\," : "6") + tex[k]);
      return { q: `Complete the balanced equation: $${eq[0]} + ${eq[1]} \\to \\text{C}_{6}\\text{H}_{12}\\text{O}_{6} + ${eq[2]}$`, a: { kind: "num", value: 6 },
        hints: ["Glucose has 6 carbon atoms and 12 hydrogen atoms.", "Count oxygen atoms on both sides."], steps: ["6 CO₂ supply 6 C; 6 H₂O supply 12 H; oxygen: 12 + 6 = 18 = 6 + 2 × 6.", "The missing coefficient is 6."], data: { which } };
    },
    () => {
      for (let i = 0; i < 40; i++) {
        let L = r.pick([5, 10, 20, 40, 70, 100]), C = r.pick([100, 200, 420, 800, 1200]), T = r.pick([5, 15, 25, 27, 30, 38, 42]);
        if (i === 39) { L = 10; C = 1200; T = 27; }
        const lim = limitingFactor(L, C, T), p = parts(L, C, T);
        const sorted = [p.light, p.co2, p.temperature].sort((a, b) => a - b);
        if (sorted[1] - sorted[0] < 1 && i < 39) continue; // avoid near-ties
        return mc(r, { q: `In this lab's model, a pondweed is kept at ${L}% light, ${C} ppm CO₂ and ${T} °C. Which factor is limiting the rate? (Light saturates at about ${L_SAT}%, CO₂ at about ${C_SAT} ppm, and enzymes work best near ${T_OPT} °C.)`,
          correct: LIMQ[lim], wrongs: Object.values(LIMQ), n: 3,
          hints: ["The limiting factor is the one in shortest supply: improving it would speed things up.", "Compare each factor with the level where it stops limiting."],
          steps: [`Light alone would allow ${p.light.toFixed(1)}, CO₂ ${p.co2.toFixed(1)} and temperature ${p.temperature.toFixed(1)} bubbles/min.`, `The smallest is ${LIM[lim]}, so that is the limiting factor.`], data: { L, C, T } });
      }
    },
    () => {
      const raise = r.pick(["light", "co2"]);
      return mc(r, { q: `A plant's photosynthesis is limited by ${raise === "light" ? "the amount of carbon dioxide" : "dim light"}. What happens if you give it more ${raise === "light" ? "light" : "carbon dioxide"}?`,
        correct: "Almost nothing: the rate stays the same", wrongs: ["The rate increases a lot", "The rate drops to zero", "The plant stops needing water"],
        hints: ["Only the limiting factor controls the rate.", "Increasing a factor that is already plentiful does not help."], steps: [`${raise === "light" ? "CO₂" : "Light"} is still in short supply, so the rate does not rise.`], data: { raise } });
    },
    () => {
      const b = r.int(6, 30), m = r.int(2, 6);
      return { q: `A pondweed gives off ${b} bubbles of oxygen per minute. How many bubbles would you expect in ${m} minutes?`, a: { kind: "num", value: b * m },
        hints: ["Rate × time.", `${b} × ${m}.`], steps: [`${b} × ${m} = ${b * m} bubbles.`], data: { b, m } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Photosynthesis lab", area: "science", category: "life",
  grades: ["5", "6", "7", "8", "9", "10", "11"], icon: "🌿",
  desc: "Change light, carbon dioxide and temperature for a pondweed and watch the oxygen bubbles and rate graph respond.",
  lesson: `Plants make their own food by **photosynthesis**. In chloroplasts, light energy is used to turn carbon dioxide and water into glucose, releasing oxygen:

$6\\text{CO}_{2} + 6\\text{H}_{2}\\text{O} \\to \\text{C}_{6}\\text{H}_{12}\\text{O}_{6} + 6\\text{O}_{2}$

A water plant such as pondweed gives off the oxygen as bubbles, so counting bubbles is a simple way to measure the **rate**.

The rate depends on light, carbon dioxide and temperature. Whichever is in shortest supply is the **limiting factor**: adding more of anything else does not help. That is why the graph rises and then levels off.

Temperature works differently. The reactions are run by **enzymes**, which speed up as it gets warmer, up to an optimum. Too hot and the enzymes start to lose their shape (denature), so the rate falls quickly. The numbers here come from a simplified model of a typical plant.`,
  mount,
  challenges: [
    { text: "Get a rate **above 30** bubbles per minute.", check: (s) => s.rate > 30, hint: "Raise all three factors: bright light, plenty of CO₂ and a warm (not hot) temperature." },
    { text: "Make **carbon dioxide** the limiting factor while light is at least 50%.", check: (s) => s.limiting === "co2" && s.L >= 50, hint: "Normal air (about 420 ppm) is often not enough CO₂ for a brightly lit plant." },
    { text: "Make **light** the limiting factor even with at least 1000 ppm CO₂.", check: (s) => s.limiting === "light" && s.C >= 1000 && s.rate > 0, hint: "Dim the lamp." },
    { text: "Show that **too much heat** slows it down: set 40 °C or more.", check: (s) => s.T >= 40, hint: "Watch the rate fall as enzymes denature above the optimum." },
    { text: "Reach the **maximum** rate (at least 39 bubbles per minute).", check: (s) => s.rate >= 39, hint: `Light at least ${L_SAT}%, CO₂ at least ${C_SAT} ppm and temperature close to ${T_OPT} °C.` },
  ],
  quiz,
};
