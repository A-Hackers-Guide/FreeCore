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

/* =========================== carbon-cycle: pure model =========================== */
// A six-box carbon model (GtC = billion tonnes of carbon), tuned to round textbook values:
// pre-industrial atmosphere ≈ 596 GtC (280 ppm), today ≈ 870 GtC; photosynthesis ≈ 120 GtC/yr balanced by
// plant respiration + decay ≈ 120; ≈ 80 GtC/yr each way between air and surface ocean.
const PPM_GTC = 2.13;                 // 1 ppm of CO2 ≈ 2.13 GtC
const PRE = { atm: 596, surf: 900, deep: 37000, plants: 550, soil: 1600, fossil: 5000 };
const GPP0 = 120, RESP0 = 60, LITTER0 = 60, AIRSEA0 = 80, MIX0 = 90;
const BETA = 0.2;                    // CO2 fertilisation of photosynthesis
const REVELLE = 10;                   // buffer factor: surface-ocean CO2 pressure rises ~10x faster than its carbon
const DT = 0.05;                      // years per internal sub-step
const NAMES = { atm: "Atmosphere", surf: "Surface ocean", deep: "Deep ocean", plants: "Land plants", soil: "Soils", fossil: "Fossil fuels" };

function fluxes(R, E = { fossil: 0, defor: 0, refor: 0 }) {
  const gpp = GPP0 * (1 + BETA * Math.log(Math.max(1e-6, R.atm) / PRE.atm));
  return {
    photosynthesis: gpp,
    plantResp: RESP0 * R.plants / PRE.plants,
    litter: LITTER0 * R.plants / PRE.plants,
    decay: LITTER0 * R.soil / PRE.soil,   // soil respiration balances litter fall
    airToSea: AIRSEA0 * R.atm / PRE.atm,
    seaToAir: AIRSEA0 * Math.pow(Math.max(1e-6, R.surf) / PRE.surf, REVELLE),
    down: MIX0 * R.surf / PRE.surf,
    up: MIX0 * R.deep / PRE.deep,
    fossil: Math.min(E.fossil, Math.max(0, R.fossil) / DT),
    defor: E.defor, refor: E.refor,
  };
}
function substep(R, E) {
  const f = fluxes(R, E);
  return {
    atm: R.atm + DT * (f.plantResp + f.decay + f.seaToAir + f.fossil + f.defor - f.photosynthesis - f.airToSea - f.refor),
    plants: R.plants + DT * (f.photosynthesis + f.refor - f.plantResp - f.litter - f.defor),
    soil: R.soil + DT * (f.litter - f.decay),
    surf: R.surf + DT * (f.airToSea + f.up - f.seaToAir - f.down),
    deep: R.deep + DT * (f.down - f.up),
    fossil: R.fossil - DT * f.fossil,
  };
}
function advance(R, E, years) { let x = { ...R }; const n = Math.round(years / DT); for (let i = 0; i < n; i++) x = substep(x, E); return x; }
const total = (R) => R.atm + R.surf + R.deep + R.plants + R.soil + R.fossil;

// Historical spin-up: emissions growing exponentially to ~10 GtC/yr today plus ~1.2 GtC/yr from land clearing,
// run from 1850 to 2024 so the oceans and land are already part-way through absorbing the extra carbon.
const HIST_TAU = 60;
function today() {
  let R = { ...PRE, fossil: PRE.fossil + 500 };
  for (let y = 1850; y < 2024; y++) {
    const E = { fossil: 10 * Math.exp((y + 0.5 - 2024) / HIST_TAU), defor: 1.2, refor: 0 };
    R = advance(R, E, 1);
  }
  return R;
}
let TODAY = null;
const getToday = () => (TODAY || (TODAY = today()));

export const model = {
  PPM_GTC, PRE, NAMES, DT,
  ppmFromGtC: (g) => g / PPM_GTC,
  gtcFromPpm: (p) => p * PPM_GTC,
  // Equilibrium warming: ΔT = S·log2(C / 280).
  warming: (ppm, S = 3) => S * Math.log2(ppm / 280),
  fluxes, advance, total, today: () => ({ ...getToday() }),
  sinks(R) { const f = fluxes(R); return { ocean: f.airToSea - f.seaToAir, land: f.photosynthesis - f.plantResp - f.decay }; },
  initialState() {
    const R = model.today();
    return { year: 2024, R, fossil: 10, defor: 1, refor: 0, S: 3, startAtm: R.atm, cum: 0, history: [{ year: 2024, ppm: R.atm / PPM_GTC, fossil: 10, defor: 1, refor: 0 }], conv: null };
  },
  // Run whole years forward (mutates and returns S).
  run(S, years) {
    for (let k = 0; k < years; k++) {
      const E = { fossil: S.fossil, defor: S.defor, refor: S.refor };
      const before = S.R.fossil;
      S.R = advance(S.R, E, 1);
      S.cum += (before - S.R.fossil) + S.defor - S.refor;
      S.year += 1;
      S.history.push({ year: S.year, ppm: S.R.atm / PPM_GTC, fossil: S.fossil, defor: S.defor, refor: S.refor });
      if (S.history.length > 400) S.history.shift();
    }
    return S;
  },
  snapshot(S) {
    const ppm = S.R.atm / PPM_GTC, sk = model.sinks(S.R), H = S.history;
    const last = H.slice(-11);
    const steadyEmit = last.length === 11 && last.slice(1).every((e) => e.fossil === S.fossil && e.defor === S.defor && e.refor === S.refor);
    const net = S.fossil + S.defor - S.refor;
    return {
      year: S.year, years: S.year - 2024, ppm, atm: S.R.atm, reservoirs: { ...S.R },
      dT: model.warming(ppm, S.S), S: S.S, fossil: S.fossil, defor: S.defor, refor: S.refor, netEmissions: net,
      oceanSink: sk.ocean, landSink: sk.land,
      airborne: S.cum > 1e-9 ? (S.R.atm - S.startAtm) / S.cum : null,
      ppmChange10: last.length === 11 ? last[10].ppm - last[0].ppm : null,
      stable: steadyEmit && S.fossil > 0 && Math.abs(last[10].ppm - last[0].ppm) < 2,
      steadyEmit, conv: S.conv, convOK: S.conv != null && Math.abs(S.conv - 560 * PPM_GTC) <= 6,
    };
  },
};

/* =========================== carbon-cycle: sim =========================== */
const ID = "carbon-cycle";

export default {
  id: ID,
  title: "Carbon cycle & climate",
  area: "science",
  category: "environment",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "♻️",
  desc: "Move carbon between air, oceans, plants, soils and fossil fuels, then run the years forward to see CO₂ ppm and warming respond to burning and forests.",
  topics: ["carbon cycle", "carbon dioxide", "fossil fuels", "climate change", "carbon sinks", "deforestation", "global warming", "climate sensitivity", "ppm"],
  lesson: `# What to try
The picture shows where Earth's carbon is stored, in **GtC** (gigatonnes, billions of tonnes, of carbon), and the yearly flows between the stores. Set how fast we **burn fossil fuels**, how much forest is **cleared** and how much is **replanted**, then press **Run 10 years** (or **Play**). Watch the atmosphere's CO₂ in **ppm** (parts per million) and the warming it would eventually cause.

Try to reach a **doubling** of pre-industrial CO₂ (560 ppm). Then hunt for the emission rate that keeps CO₂ steady, and check how much of what we emit actually stays in the air.

# The science
Each year plants take about 120 GtC out of the air by **photosynthesis**, and roughly the same amount returns through **respiration** and **decay**. The ocean surface swaps about 80 GtC each way with the air, and slowly mixes carbon into the huge **deep ocean** (about 37,000 GtC). Before industry these flows balanced and the air held about 590-600 GtC, close to 280 ppm. Burning fossil fuels adds roughly 10 GtC a year of carbon that had been locked away for millions of years. Today the air holds about 870 GtC.

To convert, use $1\\text{ ppm} \\approx 2.13\\text{ GtC}$, so $560\\text{ ppm} \\approx 1193\\text{ GtC}$. Land and ocean **sinks** absorb a bit over half of our emissions, so the **airborne fraction** is only about 0.45. The long-term (equilibrium) warming is about
$\\Delta T = S \\log_2\\!\\left(\\dfrac{C}{280}\\right)$
where $S \\approx 3^{\\circ}\\text{C}$ is the **climate sensitivity** for each doubling. All values here are approximate textbook figures, and the model is a simple box model, not a forecast.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-conv{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:.92em}
.sim-${ID}-conv input{width:8em;font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px}`;
    const K = makeKit(ID, root, ctx, extra);
    let S = model.initialState();
    let acc = 0;

    const view = K.canvas({ aspect: 0.62, minH: 280, maxH: 560, label: "Carbon reservoirs and the yearly flows between them", draw: () => draw() });
    const chart = K.canvas({ aspect: 0.4, minH: 170, maxH: 300, label: "Graph of carbon dioxide in parts per million against year", draw: () => drawChart() });

    function box(g, x, y, w, hh, title, val, col, c) {
      g.fillStyle = col; g.globalAlpha = 0.18; g.fillRect(x, y, w, hh); g.globalAlpha = 1;
      g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x, y, w, hh);
      label(g, title, x + w / 2, y + hh / 2 - 7, c.text, 12, "center", "middle");
      label(g, val, x + w / 2, y + hh / 2 + 9, c.text, 13, "center", "middle");
    }
    function flow(g, x1, y1, x2, y2, v, col, c, offset = 0) {
      const wdt = clamp(1 + Math.abs(v) / 18, 1, 7);
      arrow(g, x1, y1, x2, y2, col, wdt, 9);
      label(g, fmt(v, 0), (x1 + x2) / 2 + offset, (y1 + y2) / 2 - 4, c.muted, 11, "center", "bottom");
    }
    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), R = S.R, f = model.fluxes(R, S);
      g.clearRect(0, 0, w, hh);
      const bw = Math.min(150, w * 0.26), bh = 46;
      const atm = [w / 2 - bw / 2, 8], plants = [w * 0.04, hh * 0.42], soil = [w * 0.04, hh * 0.78], fossil = [w / 2 - bw / 2, hh * 0.78], surf = [w * 0.96 - bw, hh * 0.42], deep = [w * 0.96 - bw, hh * 0.78];
      const g1 = "#16a34a", blue = "#0284c7", brown = "#b45309", grey = "#64748b", red = "#dc2626";
      // flows
      flow(g, plants[0] + bw * 0.35, plants[1], atm[0] + 10, atm[1] + bh, f.plantResp + f.decay, g1, c, -16);
      flow(g, atm[0] + 30, atm[1] + bh, plants[0] + bw * 0.75, plants[1], f.photosynthesis, g1, c, 18);
      flow(g, plants[0] + bw / 2, plants[1] + bh, soil[0] + bw / 2, soil[1], f.litter, brown, c, 16);
      flow(g, atm[0] + bw - 30, atm[1] + bh, surf[0] + bw * 0.25, surf[1], f.airToSea, blue, c, -16);
      flow(g, surf[0] + bw * 0.65, surf[1], atm[0] + bw - 10, atm[1] + bh, f.seaToAir, blue, c, 18);
      flow(g, surf[0] + bw * 0.35, surf[1] + bh, deep[0] + bw * 0.35, deep[1], f.down, blue, c, -14);
      flow(g, deep[0] + bw * 0.7, deep[1], surf[0] + bw * 0.7, surf[1] + bh, f.up, blue, c, 14);
      if (S.fossil > 0) flow(g, fossil[0] + bw / 2, fossil[1], atm[0] + bw / 2, atm[1] + bh, S.fossil, red, c, 0);
      if (S.defor > 0) label(g, `clearing +${fmt(S.defor, 1)}`, plants[0] + bw / 2, plants[1] - 18, red, 11, "center");
      if (S.refor > 0) label(g, `replanting −${fmt(S.refor, 1)}`, plants[0] + bw / 2, plants[1] - 32, g1, 11, "center");
      box(g, atm[0], atm[1], bw, bh, "Atmosphere", `${fmt(R.atm, 0)} GtC · ${fmt(R.atm / PPM_GTC, 0)} ppm`, grey, c);
      box(g, plants[0], plants[1], bw, bh, "Land plants", fmt(R.plants, 0) + " GtC", g1, c);
      box(g, soil[0], soil[1], bw, bh, "Soils", fmt(R.soil, 0) + " GtC", brown, c);
      box(g, fossil[0], fossil[1], bw, bh, "Fossil fuels", fmt(R.fossil, 0) + " GtC", red, c);
      box(g, surf[0], surf[1], bw, bh, "Surface ocean", fmt(R.surf, 0) + " GtC", blue, c);
      box(g, deep[0], deep[1], bw, bh, "Deep ocean", fmt(R.deep, 0) + " GtC", blue, c);
      label(g, `Year ${S.year}`, 10, 20, c.text, 14);
      label(g, "Flows in GtC per year", w - 10, 20, c.muted, 11, "right");
    }
    function drawChart() {
      const g = chart.g, w = chart.w, hh = chart.h, c = K.colors(), H = S.history;
      g.clearRect(0, 0, w, hh);
      const L = 44, Rr = w - 10, T = 12, B = hh - 24;
      const ys = H.map((e) => e.ppm), lo = Math.min(260, ...ys), hi = Math.max(600, ...ys);
      const y0 = H[0].year, y1 = Math.max(y0 + 20, H[H.length - 1].year);
      const px = (yr) => L + (Rr - L) * (yr - y0) / (y1 - y0), py = (p) => B - (B - T) * (p - lo) / (hi - lo);
      g.strokeStyle = c.text; g.lineWidth = 1.2; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(Rr, B); g.stroke();
      for (const p of [280, 420, 560]) { if (p < lo || p > hi) continue; g.strokeStyle = c.line; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, py(p)); g.lineTo(Rr, py(p)); g.stroke(); g.setLineDash([]); label(g, String(p), L - 4, py(p), c.muted, 10, "right", "middle"); }
      label(g, "ppm", 4, T, c.muted, 10, "left", "top");
      label(g, String(y0), L, hh - 4, c.muted, 10, "left", "bottom"); label(g, String(y1), Rr, hh - 4, c.muted, 10, "right", "bottom");
      g.strokeStyle = c.accent; g.lineWidth = 2.2; g.beginPath();
      H.forEach((e, i) => (i ? g.lineTo(px(e.year), py(e.ppm)) : g.moveTo(px(e.year), py(e.ppm)))); g.stroke();
      label(g, "560 = doubling", Rr, py(560) - 3, c.muted, 10, "right", "bottom");
    }

    const out = K.readouts([["ppm", "CO₂ now"], ["dT", "Long-term warming"], ["ocean", "Ocean sink"], ["land", "Land sink"], ["af", "Airborne fraction"], ["d10", "Change last 10 yrs"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("ppm", fmt(st.ppm, 1) + " ppm");
      out.set("dT", (st.dT >= 0 ? "+" : "") + fmt(st.dT, 2) + " °C");
      out.set("ocean", fmt(st.oceanSink, 1) + " GtC/yr");
      out.set("land", fmt(st.landSink, 1) + " GtC/yr");
      out.set("af", st.airborne == null ? "run first" : fmt(st.airborne, 2));
      out.set("d10", st.ppmChange10 == null ? "—" : (st.ppmChange10 >= 0 ? "+" : "") + fmt(st.ppmChange10, 1) + " ppm");
      draw(); drawChart();
    }

    const loop = K.loop((dt) => { acc += dt; if (acc >= 0.25) { acc = 0; model.run(S, 1); update(); K.changed(); } });
    const playBtn = K.button("Play", () => { loop.toggle(); K.changed(); }, { "aria-pressed": "false" });
    loop.onstate = (on) => { playBtn.textContent = on ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(on)); };
    const run1 = K.button("Run 1 year", () => { model.run(S, 1); update(); K.changed(); });
    const run10 = K.button("Run 10 years", () => { model.run(S, 10); update(); K.changed(); });
    const resetBtn = K.button("Reset to today", () => { loop.stop(); const conv = S.conv; S = model.initialState(); S.conv = conv; fS.set(S.fossil); dS.set(S.defor); rS.set(S.refor); sS.set(S.S); update(); K.changed(); });

    const fS = K.slider({ label: "Fossil fuel burning", min: 0, max: 30, step: 0.5, value: S.fossil, fmt: (v) => fmt(v, 1) + " GtC/yr", onInput: (v) => { S.fossil = v; update(); } });
    const dS = K.slider({ label: "Deforestation", min: 0, max: 5, step: 0.1, value: S.defor, fmt: (v) => fmt(v, 1) + " GtC/yr", onInput: (v) => { S.defor = v; update(); } });
    const rS = K.slider({ label: "Reforestation", min: 0, max: 5, step: 0.1, value: S.refor, fmt: (v) => fmt(v, 1) + " GtC/yr", onInput: (v) => { S.refor = v; update(); } });
    const sS = K.slider({ label: "Climate sensitivity (per doubling)", min: 1.5, max: 4.5, step: 0.1, value: S.S, fmt: (v) => fmt(v, 1) + " °C", onInput: (v) => { S.S = v; update(); } });

    const convIn = h("input", { type: "number", step: "any", inputmode: "decimal", "aria-label": "Your answer in GtC" });
    const convMsg = h("span", { class: K.P + "msg", "aria-live": "polite" });
    const convBtn = K.button("Check", () => {
      const v = Number(convIn.value);
      if (!convIn.value.trim() || !Number.isFinite(v)) { convMsg.textContent = "Type a number first."; return; }
      S.conv = v;
      convMsg.textContent = Math.abs(v - 560 * PPM_GTC) <= 6 ? "Correct: 560 × 2.13 ≈ 1193 GtC." : "Not quite: multiply ppm by 2.13.";
      K.changed();
    });
    K.on(convIn, "keydown", (e) => { if (e.key === "Enter") convBtn.click(); });

    K.layout(
      [view.el, h("div", { class: K.P + "btns" }, playBtn, run1, run10, resetBtn), chart.el],
      [K.heading("Human activity"), fS.el, dS.el, rS.el, K.heading("Climate"), sS.el, out.el,
        K.heading("Convert"), h("div", { class: K.P + "conv" }, h("span", { text: "560 ppm = ? GtC" }), convIn, convBtn), convMsg,
        h("p", { class: K.P + "note", text: "Approximate textbook values; 1 ppm CO₂ ≈ 2.13 GtC. Warming shown is the long-term (equilibrium) response." })]
    );
    update();
    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Run the model forward until CO₂ reaches **560 ppm**, double the pre-industrial 280 ppm.",
      check: (s) => s.ppm >= 560,
      hint: "Keep (or raise) fossil fuel burning and press **Run 10 years** several times. Look at the warming readout when you get there." },
    { text: "Find a fossil-fuel emission rate (above zero) that keeps CO₂ **steady**: less than 2 ppm change over 10 years with the settings unchanged.",
      check: (s) => s.stable,
      hint: "The sinks take up about 5 GtC/yr today. Try fossil burning near 4-5 GtC/yr with no deforestation, then run 10 years." },
    { text: "Show that only about **half** of our emissions stay in the air: run at least 10 years with emissions of 5 GtC/yr or more and get an airborne fraction between 0.35 and 0.6.",
      check: (s) => s.years >= 10 && s.netEmissions >= 5 && s.airborne != null && s.airborne >= 0.35 && s.airborne <= 0.6,
      hint: "Leave fossil burning at about 10 GtC/yr and run 10 years. Airborne fraction = rise in the air ÷ total emitted." },
    { text: "Convert: type how many **GtC** the atmosphere holds at **560 ppm** in the converter.",
      check: (s) => s.convOK,
      hint: "$1\\text{ ppm} \\approx 2.13\\text{ GtC}$, so multiply 560 by 2.13." },
    { text: "Stop burning fossil fuels and use **reforestation** to bring CO₂ back **below 400 ppm**.",
      check: (s) => s.fossil === 0 && s.refor > 0 && s.years > 0 && s.ppm < 400,
      hint: "Set fossil burning and deforestation to 0, add some reforestation, and run a few years." },
  ],

  quiz(r) {
    const out = [];
    // 1. ppm -> GtC
    const p1 = r.pick([280, 350, 400, 420, 450, 500, 560]);
    out.push(numP({
      q: `Using $1\\text{ ppm} \\approx 2.13\\text{ GtC}$, how many gigatonnes of carbon are in the atmosphere when CO₂ is ${p1} ppm?`,
      value: round(p1 * PPM_GTC, 1), tol: 2, unit: "GtC",
      hints: ["Multiply the ppm by 2.13."], steps: [`$${p1} \\times 2.13 = ${fmt(p1 * PPM_GTC, 1)}$ GtC`], data: { ppm: p1 },
    }));
    // 2. GtC -> ppm change
    const g2 = r.pick([10, 21.3, 42.6, 50, 100]);
    out.push(numP({
      q: `If ${g2} GtC of carbon is added to the atmosphere and all of it stays there, by how many ppm does CO₂ rise? (1 ppm ≈ 2.13 GtC)`,
      value: round(g2 / PPM_GTC, 2), tol: 0.05, unit: "ppm",
      hints: ["Divide the GtC by 2.13."], steps: [`$${g2} \\div 2.13 \\approx ${fmt(g2 / PPM_GTC, 2)}$ ppm`], data: { gtc: g2 },
    }));
    // 3. warming formula
    const C = r.pick([560, 1120, 420, 840]), Sx = r.pick([2, 3, 4]);
    const dT = model.warming(C, Sx);
    out.push(numP({
      q: `Use $\\Delta T = S \\log_2\\!\\left(\\dfrac{C}{280}\\right)$ with a climate sensitivity of $S = ${Sx}^{\\circ}\\text{C}$. What is the long-term warming when CO₂ is ${C} ppm? Give °C to 1 decimal place.`,
      value: round(dT, 1), tol: 0.1, unit: "°C",
      hints: [`First find $\\dfrac{${C}}{280} = ${fmt(C / 280, 3)}$.`, "Each doubling adds S degrees."],
      steps: [`$\\Delta T = ${Sx} \\times \\log_2(${fmt(C / 280, 3)}) \\approx ${fmt(dT, 1)}^{\\circ}\\text{C}$`], data: { C, S: Sx },
    }));
    // 4. airborne fraction
    const em = r.pick([8, 10, 12]), af = r.pick([0.4, 0.45, 0.5]), rise = round(em * af / PPM_GTC, 2);
    out.push(numP({
      q: `Humans emit ${em} GtC in a year and the atmosphere's CO₂ rises by ${fmt(rise, 2)} ppm. Using 1 ppm ≈ 2.13 GtC, what fraction of the emissions stayed in the air (the airborne fraction)? Give 2 decimal places.`,
      value: round(rise * PPM_GTC / em, 2), tol: 0.01,
      hints: ["Turn the ppm rise into GtC, then divide by the emissions."],
      steps: [`$${fmt(rise, 2)} \\times 2.13 = ${fmt(rise * PPM_GTC, 2)}$ GtC stayed`, `$${fmt(rise * PPM_GTC, 2)} \\div ${em} \\approx ${fmt(rise * PPM_GTC / em, 2)}$`], data: { em, rise },
    }));
    // 5. concept
    out.push(choiceP(r, { q: "Which process moves carbon **out of** the atmosphere?",
      correct: "photosynthesis", wrong: ["respiration", "burning fossil fuels", "decay by decomposers", "deforestation"],
      hints: ["Which process uses carbon dioxide as a raw material?"], steps: ["Plants and algae take in CO₂ to make sugars in photosynthesis; the other processes release CO₂."], data: { variant: "sink" } }));
    return out;
  },
};
