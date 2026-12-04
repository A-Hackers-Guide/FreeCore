/* ---- sim kit: shared helpers, copied into every physics sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 5)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;touch-action:none;user-select:none}
${p}view canvas{display:block;width:100%;height:100%}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  let colorCache = null, colorAt = 0;
  const K = {
    P, h,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    colors() {
      const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
      if (colorCache && now - colorAt < 800) return colorCache;
      const cs = getComputedStyle(root);
      const v = (n, d) => (cs.getPropertyValue(n) || "").trim() || d;
      colorCache = { text: v("--text", "#222"), muted: v("--muted", "#777"), panel: v("--panel", "#fff"), panel2: v("--panel-2", "#eee"),
        line: v("--line", "#ccc"), accent: v("--accent", "#2f6fed"), bg: v("--bg", v("--panel", "#fff")) };
      colorAt = now;
      return colorCache;
    },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    // Responsive DPR-aware canvas. aspect = height/width. draw(g, w, h) is called after each resize.
    canvas({ aspect = 0.6, minH = 220, maxH = 620, label = "simulation view", draw }) {
      const cv = h("canvas", { role: "img", "aria-label": label });
      const view = h("div", { class: P + "view" }, cv);
      const g = cv.getContext("2d");
      const C = { el: view, cv, g, w: 300, h: 200, draw };
      const resize = () => {
        const w = Math.max(200, view.clientWidth || 300);
        const hh = Math.round(clamp(w * aspect, minH, Math.max(minH, Math.min(maxH, (typeof innerHeight !== "undefined" ? innerHeight * 0.7 : maxH)))));
        const dpr = Math.min(3, (typeof devicePixelRatio !== "undefined" && devicePixelRatio) || 1) * (ctx.lowEnd ? 0.75 : 1);
        view.style.height = hh + "px";
        cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        C.w = w; C.h = hh;
        C.draw && C.draw(g, w, hh);
      };
      C.resize = resize;
      if (typeof ResizeObserver !== "undefined") {
        let last = -1;
        const ro = new ResizeObserver(() => { const w = view.clientWidth; if (w !== last) { last = w; resize(); } });
        ro.observe(view);
        cleanups.push(() => ro.disconnect());
      } else K.on(window, "resize", resize);
      requestAnimationFrame(resize);
      return C;
    },
    // Pointer helper: handlers get canvas-CSS-pixel coordinates.
    pointer(el, { down, move, up }) {
      const pos = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      let active = false;
      K.on(el, "pointerdown", (e) => { const [x, y] = pos(e); if (down && down(x, y, e) !== false) { active = true; try { el.setPointerCapture(e.pointerId); } catch (er) { /* ok */ } e.preventDefault(); } });
      K.on(el, "pointermove", (e) => { const [x, y] = pos(e); if (move) move(x, y, e, active); });
      const end = () => { if (active) { active = false; up && up(); } };
      K.on(el, "pointerup", end); K.on(el, "pointercancel", end);
    },
    // rAF loop with dt (s, capped). Pauses while the page is hidden.
    loop(tick) {
      let raf = 0, last = 0, running = false, hiddenPause = false;
      const frame = (t) => {
        raf = requestAnimationFrame(frame);
        const dt = last ? Math.min(0.05, (t - last) / 1000) : 1 / 60;
        last = t;
        tick(dt);
      };
      const L = {
        get running() { return running; },
        start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); L.onstate && L.onstate(true); },
        stop() { if (!running) return; running = false; cancelAnimationFrame(raf); L.onstate && L.onstate(false); },
        toggle() { running ? L.stop() : L.start(); },
      };
      K.on(document, "visibilitychange", () => {
        if (document.hidden && running) { hiddenPause = true; running = false; cancelAnimationFrame(raf); }
        else if (!document.hidden && hiddenPause) { hiddenPause = false; L.start(); }
      });
      cleanups.push(() => { running = false; hiddenPause = false; cancelAnimationFrame(raf); });
      return L;
    },
    // Play/Pause + Step + Reset row bound to a loop.
    transport(loop, { onStep, onReset, playLabel = "Play", pauseLabel = "Pause" } = {}) {
      const play = K.button(playLabel, () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
      loop.onstate = (on) => { play.textContent = on ? pauseLabel : playLabel; play.setAttribute("aria-pressed", String(on)); };
      const kids = [play];
      if (onStep) kids.push(K.button("Step", () => { loop.stop(); onStep(); K.changed(); }));
      if (onReset) kids.push(K.button("Reset", () => { onReset(); K.changed(); }));
      return h("div", { class: P + "btns" }, kids);
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}

// Canvas drawing helpers.
function arrow(g, x1, y1, x2, y2, color, width = 3, head = 10) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
  if (L < 1) return;
  const ux = dx / L, uy = dy / L, hd = Math.min(head, L * 0.6);
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width; g.lineCap = "round";
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * hd * 0.8, y2 - uy * hd * 0.8); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - ux * hd - uy * hd * 0.55, y2 - uy * hd + ux * hd * 0.55);
  g.lineTo(x2 - ux * hd + uy * hd * 0.55, y2 - uy * hd - ux * hd * 0.55); g.closePath(); g.fill();
}
function label(g, text, x, y, color, size = 13, align = "left", base = "alphabetic") {
  g.fillStyle = color; g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.textBaseline = base; g.fillText(text, x, y);
}
/* ---- end sim kit ---- */

/* =========================== heat-transfer: pure model =========================== */
// Rods: k = thermal conductivity (W/m·K), c = specific heat (J/g·°C), rho = density (g/cm³ = 1000 kg/m³).
const RODS = {
  copper: { name: "Copper", k: 401, c: 0.385, rho: 8.96, color: "#c2410c" },
  aluminium: { name: "Aluminium", k: 237, c: 0.897, rho: 2.70, color: "#94a3b8" },
  steel: { name: "Steel", k: 50, c: 0.49, rho: 7.85, color: "#64748b" },
  glass: { name: "Glass", k: 1.0, c: 0.84, rho: 2.5, color: "#5eead4" },
  wood: { name: "Wood", k: 0.15, c: 1.7, rho: 0.6, color: "#a16207" },
};
// Specific heats for the mixing bench (J/g·°C).
const SPEC = { water: { name: "Water", c: 4.18 }, copper: { name: "Copper", c: 0.385 }, aluminium: { name: "Aluminium", c: 0.897 }, iron: { name: "Iron", c: 0.449 } };
const SIGMA = 5.67e-8;
const SURF = { black: { name: "Matt black", eps: 0.95 }, grey: { name: "Grey paint", eps: 0.5 }, shiny: { name: "Polished metal", eps: 0.05 } };
const ROD_L = 0.3, ROD_N = 31, PLATE_A = 0.05, ROOM = 20;

export const model = {
  RODS, SPEC, SURF, SIGMA, ROD_L, ROD_N, PLATE_A, ROOM,
  // Thermal diffusivity alpha = k / (rho c) in m²/s (rho in g/cm³ -> ×1000 kg/m³, c in J/g -> ×1000 J/kg).
  diffusivity: (mat) => { const m = RODS[mat]; return m.k / (m.rho * 1000 * m.c * 1000); },
  // Largest explicit (FTCS) time step that stays stable, with a safety margin (limit is dx²/2α).
  stableDt: (alpha, dx) => 0.4 * dx * dx / alpha,
  // One explicit finite-difference step of dT/dt = alpha d²T/dx². Left end held at leftT;
  // right end held at rightT, or insulated (zero gradient) when rightT is null.
  heatStep(T, alpha, dx, dt, leftT, rightT = null) {
    const n = T.length, r = alpha * dt / (dx * dx), N = new Float64Array(n);
    for (let i = 1; i < n - 1; i++) N[i] = T[i] + r * (T[i - 1] - 2 * T[i] + T[i + 1]);
    N[0] = leftT;
    N[n - 1] = rightT == null ? T[n - 1] + 2 * r * (T[n - 2] - T[n - 1]) : rightT;
    return N;
  },
  // Advance a rod by `time` seconds using as many stable sub-steps as needed.
  heatAdvance(T, alpha, dx, time, leftT, rightT = null) {
    const steps = Math.max(1, Math.ceil(time / model.stableDt(alpha, dx)));
    const dt = time / steps;
    let cur = T;
    for (let i = 0; i < steps; i++) cur = model.heatStep(cur, alpha, dx, dt, leftT, rightT);
    return cur;
  },
  heat: (m, c, dT) => m * c * dT,              // Q = m c ΔT  (g, J/g·°C, °C -> J)
  // Final temperature when samples share heat with no losses: sum(m c T) / sum(m c).
  mixFinal(samples) {
    let num = 0, den = 0;
    for (const s of samples) { num += s.m * s.c * s.T; den += s.m * s.c; }
    return den > 0 ? num / den : NaN;
  },
  // Net radiated power of a surface at T (°C) in surroundings at Tenv (°C): eps σ A (T⁴ − Tenv⁴).
  radiated: (eps, A, T, Tenv = ROOM) => eps * SIGMA * A * ((T + 273.15) ** 4 - (Tenv + 273.15) ** 4),
  // Convection cells in a pot of width 2 and depth 1 (y up): stream function ψ = s·sin(πx)·sin(πy).
  // Velocity (u, v) = (∂ψ/∂y, −∂ψ/∂x): warm water rises in the middle, sinks at the walls.
  convection(x, y, s = 1) {
    const p = Math.PI;
    return { u: s * p * Math.sin(p * x) * Math.cos(p * y), v: -s * p * Math.cos(p * x) * Math.sin(p * y) };
  },
  plateTemp: (heater) => ROOM + 4.8 * heater,  // heater 0..100 % -> 20..500 °C
  newRods() { const o = {}; for (const k of Object.keys(RODS)) o[k] = new Float64Array(ROD_N).fill(ROOM); return o; },
  initialState() {
    return { mode: "conduction", hotT: 100, insulated: false, probe: 0.5, speed: 50, time: 0, rods: model.newRods(),
      matA: "water", mA: 200, TA: 80, mB: 200, TB: 20, mixed: false, pour: 0, heater: 17, surface: "black", running: false };
  },
  probeTemp(T, frac) { const x = clamp(frac, 0, 1) * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)), f = x - i; return T[i] * (1 - f) + T[i + 1] * f; },
  snapshot(S) {
    const rodMid = {}, rodProbe = {};
    for (const k of Object.keys(RODS)) { rodMid[k] = model.probeTemp(S.rods[k], 0.5); rodProbe[k] = model.probeTemp(S.rods[k], S.probe); }
    const Tf = model.mixFinal([{ m: S.mA, c: SPEC[S.matA].c, T: S.TA }, { m: S.mB, c: SPEC.water.c, T: S.TB }]);
    const plateT = model.plateTemp(S.heater);
    return { mode: S.mode, time: S.time, hotT: S.hotT, insulated: S.insulated, probe: S.probe, rodMid, rodProbe,
      matA: S.matA, mA: S.mA, TA: S.TA, mB: S.mB, TB: S.TB, Tf, mixed: S.mixed,
      heater: S.heater, plateT, surface: S.surface, radiatedW: model.radiated(SURF[S.surface].eps, PLATE_A, plateT), running: !!S.running };
  },
};

/* =========================== heat-transfer: sim =========================== */
const ID = "heat-transfer";
// Colour for a temperature: blue (cold) -> yellow -> red (hot).
function tempColor(T, lo = 0, hi = 200) {
  const u = clamp((T - lo) / (hi - lo), 0, 1);
  const hue = 240 - 240 * u;
  return `hsl(${hue},85%,${48 + 6 * Math.sin(u * Math.PI)}%)`;
}

export default {
  id: ID,
  title: "Heat transfer lab",
  area: "science",
  category: "physical",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🔥",
  desc: "Heat five rods from one end, mix hot and cold samples, and watch convection currents and glowing radiation.",
  topics: ["heat", "temperature", "conduction", "convection", "radiation", "thermal energy", "specific heat", "insulator", "conductor", "calorimetry"],
  lesson: `# What to try
**Conduction:** five rods of the same size touch a hot block on the left. Press **Play** and watch which rod warms up fastest. Move the probe to read temperatures along the rods. Try insulating the far end, or making the block hotter.

**Mixing:** choose a sample (water or a metal block), set its mass and temperature, then **Mix** it with the beaker of water. Predict the final temperature before you press the button.

**Convection & radiation:** turn up the heater under a pot of water and watch warm water rise in the middle and sink at the sides. The hot plate also glows and radiates; change its surface to see how much energy it gives off.

# The physics
Heat always flows from hotter to colder places. In **conduction**, fast-jiggling particles nudge their neighbours. Metals conduct well because their free electrons carry energy quickly; glass and wood are **insulators**. The lab solves the heat equation $\\dfrac{\\partial T}{\\partial t} = \\alpha \\dfrac{\\partial^2 T}{\\partial x^2}$ step by step, where the diffusivity $\\alpha = \\dfrac{k}{\\rho c}$ is large for copper and tiny for wood. With both ends held at fixed temperatures, each rod eventually settles into a straight-line temperature profile.

When samples are mixed in an insulated cup, the energy lost by the hot one equals the energy gained by the cold one. Using $Q = mc\\Delta T$:
$T_f = \\dfrac{m_1 c_1 T_1 + m_2 c_2 T_2}{m_1 c_1 + m_2 c_2}$
Water's specific heat ($4.18\\ \\text{J/g}\\cdot{}^{\\circ}\\text{C}$) is huge compared with copper ($0.385$), aluminium ($0.897$) or iron ($0.449$), so a hot metal block barely warms a beaker of water.

In **convection**, warmed fluid expands, becomes less dense and rises, while cooler fluid sinks to take its place. **Radiation** needs no material at all: every surface emits infrared light at a rate $P = \\varepsilon\\sigma A T^4$ (with $T$ in kelvin), so doubling the kelvin temperature multiplies the output by 16. Dark, matt surfaces have $\\varepsilon$ near 1; shiny ones near 0.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-tabs{display:flex;flex-wrap:wrap;gap:6px}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    const DX = ROD_L / (ROD_N - 1);
    const mats = Object.keys(RODS);
    let parts = [];
    const seedParts = () => {
      const n = K.lowEnd ? 60 : 160; parts = [];
      for (let i = 0; i < n; i++) parts.push({ x: 0.03 + 1.94 * ((i * 0.618034) % 1), y: 0.03 + 0.94 * ((i * 0.381966 + 0.5) % 1) });
    };
    seedParts();

    const view = K.canvas({ aspect: 0.62, minH: 260, maxH: 600, label: "Heat transfer experiment", draw: () => draw() });

    function advance(dt) {
      if (S.mode === "conduction") {
        const simDt = dt * S.speed;
        for (const k of mats) S.rods[k] = model.heatAdvance(S.rods[k], model.diffusivity(k), DX, simDt, S.hotT, S.insulated ? null : ROOM);
        S.time += simDt;
      } else if (S.mode === "mixing") {
        if (S.pour > 0 && S.pour < 1) { S.pour = Math.min(1, S.pour + dt / 1.6); if (S.pour >= 1) { S.mixed = true; K.changed(); } }
      } else {
        const s = 0.02 + 0.25 * S.heater / 100;
        for (const p of parts) {
          const v = model.convection(p.x, p.y, s);
          p.x = clamp(p.x + v.u * dt, 0.01, 1.99); p.y = clamp(p.y + v.v * dt, 0.01, 0.99);
        }
      }
    }

    function drawConduction(g, w, hh, c) {
      const left = 70, right = w - 18, rodW = right - left, top = 26, gap = (hh - 64) / mats.length, rh = Math.min(26, gap * 0.55);
      // hot block
      g.fillStyle = tempColor(S.hotT); g.fillRect(8, top - 8, 44, gap * mats.length);
      label(g, fmt(S.hotT, 0) + "°C", 30, top + gap * mats.length + 14, c.text, 12, "center");
      if (!S.insulated) { g.fillStyle = tempColor(ROOM); g.fillRect(right + 2, top - 8, 10, gap * mats.length); }
      mats.forEach((k, j) => {
        const y = top + j * gap, T = S.rods[k], n = T.length, cw = rodW / (n - 1);
        for (let i = 0; i < n - 1; i++) { g.fillStyle = tempColor((T[i] + T[i + 1]) / 2); g.fillRect(left + i * cw, y, cw + 0.6, rh); }
        g.strokeStyle = c.line; g.lineWidth = 1; g.strokeRect(left, y, rodW, rh);
        label(g, RODS[k].name, left + 4, y + rh + 12, c.text, 12);
        label(g, fmt(model.probeTemp(T, S.probe), 1) + "°C", right, y + rh + 12, c.muted, 12, "right");
        g.fillStyle = "#16a34a"; g.fillRect(left - 6, y, 4, rh);
      });
      const px = left + S.probe * rodW;
      g.strokeStyle = c.accent; g.lineWidth = 2; g.setLineDash([4, 4]);
      g.beginPath(); g.moveTo(px, top - 14); g.lineTo(px, top + gap * mats.length - 6); g.stroke(); g.setLineDash([]);
      label(g, "probe", px, top - 16, c.accent, 11, "center");
      label(g, `time ${fmt(S.time / 60, 1)} min`, w - 18, hh - 10, c.muted, 12, "right");
      label(g, S.insulated ? "far end insulated" : "far end held at 20°C", left, hh - 10, c.muted, 12);
    }

    function beaker(g, x, y, bw, bh, fill, T, c, metal) {
      g.strokeStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + bh); g.lineTo(x + bw, y + bh); g.lineTo(x + bw, y); g.stroke();
      if (fill > 0) { g.fillStyle = tempColor(T, 0, 100); g.globalAlpha = 0.55; g.fillRect(x + 2, y + bh * (1 - fill), bw - 4, bh * fill - 2); g.globalAlpha = 1; }
      if (metal) { g.fillStyle = metal; g.fillRect(x + bw * 0.3, y + bh - bw * 0.42, bw * 0.4, bw * 0.4); }
      label(g, fmt(T, 1) + "°C", x + bw / 2, y - 8, c.text, 13, "center");
    }

    function drawMixing(g, w, hh, c) {
      const st = model.snapshot(S), bw = Math.min(120, w * 0.24), bh = Math.min(150, hh * 0.5), y = hh * 0.3;
      const metal = S.matA !== "water" ? (RODS[S.matA === "iron" ? "steel" : S.matA] || RODS.steel).color : null;
      const p = S.mixed ? 1 : S.pour;
      if (p <= 0) {
        beaker(g, w * 0.18, y, bw, bh, S.matA === "water" ? clamp(S.mA / 600, 0.1, 0.9) : 0, S.TA, c, metal);
        beaker(g, w * 0.62, y, bw, bh, clamp(S.mB / 600, 0.1, 0.9), S.TB, c, null);
        label(g, `A: ${fmt(S.mA, 0)} g ${SPEC[S.matA].name.toLowerCase()}`, w * 0.18 + bw / 2, y + bh + 20, c.muted, 12, "center");
        label(g, `B: ${fmt(S.mB, 0)} g water`, w * 0.62 + bw / 2, y + bh + 20, c.muted, 12, "center");
      } else {
        // temperatures relax exponentially toward the final value while mixing
        const k = 1 - Math.exp(-4 * p), TA = S.TA + (st.Tf - S.TA) * k, TB = S.TB + (st.Tf - S.TB) * k;
        const fill = clamp((S.mB + (S.matA === "water" ? S.mA : 0)) / 600, 0.1, 0.95);
        beaker(g, w / 2 - bw * 0.6, y, bw * 1.2, bh, fill, p >= 1 ? st.Tf : TB, c, metal);
        if (p < 1 && S.matA !== "water") label(g, `block ${fmt(TA, 1)}°C`, w / 2, y + bh + 20, c.muted, 12, "center");
        if (p >= 1) label(g, `Final temperature ${fmt(st.Tf, 1)}°C`, w / 2, y + bh + 22, c.accent, 14, "center");
      }
    }

    function drawConvection(g, w, hh, c) {
      const potX = w * 0.12, potW = w * 0.76, potY = 24, potH = hh - 96;
      g.strokeStyle = c.text; g.lineWidth = 3;
      g.beginPath(); g.moveTo(potX, potY); g.lineTo(potX, potY + potH); g.lineTo(potX + potW, potY + potH); g.lineTo(potX + potW, potY); g.stroke();
      g.fillStyle = "rgba(56,189,248,0.12)"; g.fillRect(potX + 2, potY + 8, potW - 4, potH - 10);
      const st = model.snapshot(S), s = 0.02 + 0.25 * S.heater / 100;
      for (const p of parts) {
        const v = model.convection(p.x, p.y, 1);
        const warm = clamp(0.5 + v.v / 6 + (1 - p.y) * 0.2 - Math.abs(p.x - 1) * 0.2, 0, 1) * (S.heater / 100);
        g.fillStyle = `hsl(${220 - 220 * warm},80%,52%)`;
        g.beginPath(); g.arc(potX + p.x / 2 * potW, potY + potH - p.y * (potH - 8), K.lowEnd ? 3 : 2.6, 0, 2 * Math.PI); g.fill();
      }
      if (K.reduced && S.heater > 0) {
        // show the flow pattern as arrows instead of moving particles
        for (let i = 1; i < 8; i++) for (let j = 1; j < 4; j++) {
          const x = i / 4, y = j / 4, v = model.convection(x, y, 1), L = 12;
          const X = potX + x / 2 * potW, Y = potY + potH - y * (potH - 8), m = Math.hypot(v.u, v.v) || 1;
          arrow(g, X, Y, X + v.u / m * L, Y - v.v / m * L, c.muted, 1.5, 6);
        }
      }
      // hot plate & radiation
      const pT = st.plateT, plY = potY + potH + 6;
      g.fillStyle = pT > 400 ? "#f97316" : pT > 250 ? "#dc2626" : c.muted;
      g.fillRect(potX + potW * 0.3, plY, potW * 0.4, 12);
      const nWaves = Math.min(10, Math.round(st.radiatedW / 50));
      g.strokeStyle = "#dc2626"; g.lineWidth = 1.5;
      for (let i = 0; i < nWaves; i++) {
        const x0 = potX + potW * 0.3 + (i + 0.5) * potW * 0.4 / Math.max(1, nWaves);
        g.beginPath(); for (let t = 0; t <= 20; t++) { const yy = plY + 16 + t * 1.6; const xx = x0 + 3 * Math.sin(t * 0.9); t ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke();
      }
      label(g, `plate ${fmt(pT, 0)}°C · radiates ${fmt(st.radiatedW, 0)} W`, w / 2, hh - 8, c.text, 13, "center");
      if (s < 0.03) label(g, "heater off: no currents", w / 2, potY + 24, c.muted, 12, "center");
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      if (S.mode === "conduction") drawConduction(g, w, hh, c);
      else if (S.mode === "mixing") drawMixing(g, w, hh, c);
      else drawConvection(g, w, hh, c);
    }

    const out = K.readouts([["a", ""], ["b", ""], ["c", ""], ["d", ""]]);
    const labs = out.el.querySelectorAll("span");
    const setLab = (i, t) => { if (labs[i] && labs[i].textContent !== t) labs[i].textContent = t; };
    function update() {
      const st = model.snapshot(S);
      if (S.mode === "conduction") {
        setLab(0, "Copper at probe"); out.set("a", fmt(st.rodProbe.copper, 1) + "°C");
        setLab(1, "Steel at probe"); out.set("b", fmt(st.rodProbe.steel, 1) + "°C");
        setLab(2, "Wood at probe"); out.set("c", fmt(st.rodProbe.wood, 1) + "°C");
        setLab(3, "Time heated"); out.set("d", fmt(S.time, 0) + " s");
      } else if (S.mode === "mixing") {
        const qA = model.heat(S.mA, SPEC[S.matA].c, st.Tf - S.TA), qB = model.heat(S.mB, SPEC.water.c, st.Tf - S.TB);
        setLab(0, "Final temperature"); out.set("a", S.mixed ? fmt(st.Tf, 1) + "°C" : "mix to find out");
        setLab(1, "Heat change of A"); out.set("b", S.mixed ? fmt(qA, 0) + " J" : "?");
        setLab(2, "Heat change of B"); out.set("c", S.mixed ? fmt(qB, 0) + " J" : "?");
        setLab(3, "c of sample A"); out.set("d", SPEC[S.matA].c + " J/g·°C");
      } else {
        setLab(0, "Plate temperature"); out.set("a", fmt(st.plateT, 0) + "°C");
        setLab(1, "Radiated power"); out.set("b", fmt(st.radiatedW, 0) + " W");
        setLab(2, "Emissivity ε"); out.set("c", String(SURF[S.surface].eps));
        setLab(3, "Plate (kelvin)"); out.set("d", fmt(st.plateT + 273.15, 0) + " K");
      }
    }

    const loop = K.loop((dt) => { advance(dt); draw(); update(); });
    loop.onstate = (on) => { S.running = on; };

    // ---- controls per mode ----
    const hotS = K.slider({ label: "Hot block temperature", min: 40, max: 200, step: 5, value: S.hotT, fmt: (v) => v + "°C", onInput: (v) => { S.hotT = v; draw(); update(); } });
    const probeS = K.slider({ label: "Probe position along the rods", min: 0, max: 100, step: 1, value: 50, fmt: (v) => `${v}% (${fmt(v * 0.3, 0)} cm)`, onInput: (v) => { S.probe = v / 100; draw(); update(); } });
    const speedS = K.select({ label: "Time speed", value: "50", options: [["10", "×10"], ["50", "×50"], ["200", "×200"], ["1000", "×1000"]], onChange: (v) => { S.speed = Number(v); } });
    const insT = K.toggle({ label: "Insulate the far end", onChange: (v) => { S.insulated = v; draw(); update(); } });
    const rodReset = K.button("Cool rods", () => { S.rods = model.newRods(); S.time = 0; draw(); update(); K.changed(); });
    const condBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, hotS.el, probeS.el, speedS.el, insT.el, h("div", { class: K.P + "btns" }, rodReset));

    const unmix = () => { S.mixed = false; S.pour = 0; };
    const matSel = K.select({ label: "Sample A", value: "water", options: Object.entries(SPEC).map(([k, v]) => [k, `${v.name} (c = ${v.c})`]), onChange: (v) => { S.matA = v; unmix(); if (v === "water" && S.TA > 100) { S.TA = 100; taS.set(100); } taS.input.max = v === "water" ? 100 : 200; draw(); update(); } });
    const maS = K.slider({ label: "Mass of A", min: 10, max: 500, step: 10, value: S.mA, fmt: (v) => v + " g", onInput: (v) => { S.mA = v; unmix(); draw(); update(); } });
    const taS = K.slider({ label: "Temperature of A", min: 0, max: 100, step: 1, value: S.TA, fmt: (v) => v + "°C", onInput: (v) => { S.TA = v; unmix(); draw(); update(); } });
    const mbS = K.slider({ label: "Mass of water B", min: 10, max: 500, step: 10, value: S.mB, fmt: (v) => v + " g", onInput: (v) => { S.mB = v; unmix(); draw(); update(); } });
    const tbS = K.slider({ label: "Temperature of B", min: 0, max: 100, step: 1, value: S.TB, fmt: (v) => v + "°C", onInput: (v) => { S.TB = v; unmix(); draw(); update(); } });
    const mixBtn = K.button("Mix!", () => {
      if (S.mixed) return;
      if (K.reduced) { S.pour = 1; S.mixed = true; draw(); update(); K.changed(); return; }
      S.pour = 0.001; if (!loop.running) loop.start(); K.changed();
    });
    const unmixBtn = K.button("Separate again", () => { unmix(); draw(); update(); K.changed(); });
    const mixBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, matSel.el, maS.el, taS.el, mbS.el, tbS.el, h("div", { class: K.P + "btns" }, mixBtn, unmixBtn));

    const heatS = K.slider({ label: "Heater power", min: 0, max: 100, step: 1, value: S.heater, fmt: (v) => v + "%", onInput: (v) => { S.heater = v; draw(); update(); } });
    const surfSel = K.select({ label: "Hot plate surface", value: S.surface, options: Object.entries(SURF).map(([k, v]) => [k, `${v.name} (ε = ${v.eps})`]), onChange: (v) => { S.surface = v; draw(); update(); } });
    const convBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, heatS.el, surfSel.el);

    const boxes = { conduction: condBox, mixing: mixBox, convection: convBox };
    const tabBtns = {};
    const setMode = (m) => {
      S.mode = m;
      for (const [k, b] of Object.entries(tabBtns)) b.setAttribute("aria-pressed", String(k === m));
      for (const [k, el] of Object.entries(boxes)) el.hidden = k !== m;
      draw(); update();
    };
    const tabs = h("div", { class: `sim-${ID}-tabs`, role: "group", "aria-label": "Experiment" },
      [["conduction", "Conduction"], ["mixing", "Mixing"], ["convection", "Convection & radiation"]].map(([k, t]) => (tabBtns[k] = K.button(t, () => { setMode(k); K.changed(); }, { "aria-pressed": String(k === S.mode) }))));

    const playBtn = K.button("Play", () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
    loop.onstate = (on) => { S.running = on; playBtn.textContent = on ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(on)); };
    const stepBtn = K.button("Step", () => { loop.stop(); advance(0.5); draw(); update(); K.changed(); });

    K.layout([tabs, view.el, h("div", { class: K.P + "btns" }, playBtn, stepBtn)],
      [K.heading("Controls"), condBox, mixBox, convBox, out.el,
        h("p", { class: K.P + "note", text: "Rods are 30 cm long. The mixing cup is perfectly insulated, so no heat escapes." })]);
    setMode(S.mode);
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "**Conduction:** heat the rods until the middle of the **copper** rod passes **55°C** while the middle of the **wood** rod is still below **25°C**.",
      check: (s) => s.rodMid.copper >= 55 && s.rodMid.wood < 25,
      hint: "Keep the hot block at 100°C or more and press Play. A faster time speed helps; wood is a superb insulator." },
    { text: "**Mixing:** mix two water samples to get a final temperature of **35°C** (within 0.5°C).",
      check: (s) => s.mixed && s.matA === "water" && Math.abs(s.Tf - 35) <= 0.5,
      hint: "Equal masses end halfway between their temperatures. For example 100 g at 50°C with 100 g at 20°C." },
    { text: "**Mixing:** drop a metal block that is at least **30°C** hotter than the water, yet warm the water by less than **5°C**.",
      check: (s) => s.mixed && s.matA !== "water" && s.TA - s.TB >= 30 && s.Tf - s.TB < 5 && s.Tf - s.TB >= 0,
      hint: "Metals have small specific heats. Try a 100 g copper block at 90°C in 300 g of water at 20°C." },
    { text: "**Radiation:** make the hot plate radiate more than **500 W**.",
      check: (s) => s.mode === "convection" && s.radiatedW > 500,
      hint: "Power grows with the fourth power of the kelvin temperature, and a matt black surface radiates best." },
  ],

  quiz(r) {
    const out = [];
    const cw = SPEC.water.c;
    // 1. mixing water
    const m1 = r.pick([100, 150, 200, 250, 300]), T1 = r.int(50, 90), m2 = r.pick([100, 200, 300, 400]), T2 = r.int(5, 30);
    const Tf = model.mixFinal([{ m: m1, c: cw, T: T1 }, { m: m2, c: cw, T: T2 }]);
    out.push(numP({
      q: `${m1} g of water at ${T1}°C is poured into ${m2} g of water at ${T2}°C in an insulated cup. What is the final temperature, to 1 decimal place?`,
      value: round(Tf, 1), tol: 0.15, unit: "°C",
      hints: ["Heat lost by the hot water = heat gained by the cold water.", "Both are water, so $c$ cancels: $T_f = \\dfrac{m_1T_1 + m_2T_2}{m_1 + m_2}$."],
      steps: [`$T_f = \\dfrac{${m1} \\times ${T1} + ${m2} \\times ${T2}}{${m1} + ${m2}} = \\dfrac{${m1 * T1 + m2 * T2}}{${m1 + m2}} \\approx ${fmt(Tf, 1)}^{\\circ}\\text{C}$`],
      data: { m1, T1, m2, T2, c: cw },
    }));
    // 2. heat needed
    const mat = r.pick(["water", "copper", "aluminium", "iron"]), m = r.pick([50, 100, 200, 250, 500]), dT = r.int(5, 40);
    const Q = model.heat(m, SPEC[mat].c, dT);
    out.push(numP({
      q: `How much heat, in joules, warms ${m} g of ${SPEC[mat].name.toLowerCase()} by ${dT}°C? ($c = ${SPEC[mat].c}\\ \\text{J/g}\\cdot{}^{\\circ}\\text{C}$) Round to the nearest joule.`,
      value: Math.round(Q), tol: 1, unit: "J",
      hints: ["Use $Q = mc\\Delta T$."],
      steps: [`$Q = ${m} \\times ${SPEC[mat].c} \\times ${dT} \\approx ${Math.round(Q)}$ J`],
      data: { m, c: SPEC[mat].c, dT },
    }));
    // 3. metal block into water
    const metal = r.pick(["copper", "aluminium", "iron"]), mm = r.pick([100, 200, 300]), Tm = r.int(80, 150), mw = r.pick([200, 300, 500]), Tw = r.int(15, 25);
    const Tf3 = model.mixFinal([{ m: mm, c: SPEC[metal].c, T: Tm }, { m: mw, c: cw, T: Tw }]);
    out.push(numP({
      q: `A ${mm} g ${SPEC[metal].name.toLowerCase()} block at ${Tm}°C is dropped into ${mw} g of water at ${Tw}°C. Using $c_{\\text{metal}} = ${SPEC[metal].c}$ and $c_{\\text{water}} = 4.18\\ \\text{J/g}\\cdot{}^{\\circ}\\text{C}$, find the final temperature to 1 decimal place.`,
      value: round(Tf3, 1), tol: 0.15, unit: "°C",
      hints: ["Set heat lost by the block equal to heat gained by the water.", "$T_f = \\dfrac{m_1c_1T_1 + m_2c_2T_2}{m_1c_1 + m_2c_2}$"],
      steps: [`$m_1c_1 = ${mm} \\times ${SPEC[metal].c} = ${fmt(mm * SPEC[metal].c, 2)}$, $m_2c_2 = ${mw} \\times 4.18 = ${fmt(mw * cw, 2)}$`,
        `$T_f = \\dfrac{${fmt(mm * SPEC[metal].c, 2)} \\times ${Tm} + ${fmt(mw * cw, 2)} \\times ${Tw}}{${fmt(mm * SPEC[metal].c, 2)} + ${fmt(mw * cw, 2)}} \\approx ${fmt(Tf3, 1)}^{\\circ}\\text{C}$`],
      data: { mm, cm: SPEC[metal].c, Tm, mw, cw, Tw },
    }));
    // 4. conceptual
    const v = r.int(0, 2);
    if (v === 0) {
      out.push(choiceP(r, { q: "Rods of copper, steel, glass and wood are heated at one end. Which one's far end warms up first?",
        correct: "copper", wrong: ["steel", "glass", "wood"],
        hints: ["Which material has the highest thermal conductivity?"], steps: ["Copper conducts heat far better than steel, glass or wood, so heat reaches its far end first."], data: { variant: "conductor" } }));
    } else if (v === 1) {
      out.push(choiceP(r, { q: "Why does the water near a heater at the bottom of a pot rise?",
        correct: "it expands, becomes less dense and floats up", wrong: ["heat is lighter than water", "cold water is pulled down by magnetism", "hot water has fewer molecules in total"],
        hints: ["Think about density."], steps: ["Warm water expands, so it is less dense than the cooler water around it and is pushed upward: a convection current."], data: { variant: "convection" } }));
    } else {
      out.push(choiceP(r, { q: "How does the Sun's energy reach Earth across empty space?",
        correct: "radiation", wrong: ["conduction", "convection", "evaporation"],
        hints: ["Conduction and convection both need particles."], steps: ["Space is nearly empty, so only radiation (light, including infrared) can carry the energy."], data: { variant: "radiation" } }));
    }
    return out;
  },
};
