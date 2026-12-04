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

/* =========================== particles: pure model =========================== */
// Melting and boiling points at 1 atm (°C). Specific heats c in J/(kg·K) (cs solid, cl liquid, cg gas),
// latent heats in J/kg (Lf fusion, Lv vaporisation). Values marked approx are rounded typical values:
// c really changes with temperature, and the lab treats each c as a constant.
const SUBS = {
  water: { name: "Water", mp: 0, bp: 100, cs: 2100, cl: 4186, cg: 2010, Lf: 334000, Lv: 2260000, Tmin: -30, Tmax: 130,
    words: ["ice", "liquid water", "steam"], color: "#38bdf8", approx: [] },
  ethanol: { name: "Ethanol (alcohol)", mp: -114, bp: 78, cs: 1500, cl: 2440, cg: 1420, Lf: 108000, Lv: 841000, Tmin: -140, Tmax: 110,
    words: ["solid ethanol", "liquid ethanol", "ethanol vapour"], color: "#a78bfa", approx: ["cs", "cg"] },
  nitrogen: { name: "Nitrogen", mp: -210, bp: -196, cs: 1600, cl: 2040, cg: 1040, Lf: 25700, Lv: 199000, Tmin: -225, Tmax: -170,
    words: ["solid nitrogen", "liquid nitrogen", "nitrogen gas"], color: "#34d399", approx: ["cs"] },
  oxygen: { name: "Oxygen", mp: -218, bp: -183, cs: 1400, cl: 1700, cg: 918, Lf: 13900, Lv: 213000, Tmin: -235, Tmax: -160,
    words: ["solid oxygen", "liquid oxygen", "oxygen gas"], color: "#f472b6", approx: ["cs"] },
  iron: { name: "Iron", mp: 1538, bp: 2862, cs: 449, cl: 820, cg: 372, Lf: 247000, Lv: 6090000, Tmin: 20, Tmax: 3100,
    words: ["solid iron", "molten iron", "iron vapour"], color: "#fb923c", approx: ["cs", "cl", "cg"] },
};
const SUB_IDS = Object.keys(SUBS);

export const model = {
  SUBS, SUB_IDS,
  heatQ: (m, c, dT) => m * c * dT,          // Q = m c ΔT
  latentQ: (m, L) => m * L,                 // Q = m L
  // The heating curve from Tmin to Tmax as five pieces.
  segments(id, m) {
    const s = SUBS[id];
    return [
      { kind: "heat", phase: "solid", T0: s.Tmin, T1: s.mp, c: s.cs, Q: m * s.cs * (s.mp - s.Tmin) },
      { kind: "latent", phase: "melting", T0: s.mp, T1: s.mp, Q: m * s.Lf },
      { kind: "heat", phase: "liquid", T0: s.mp, T1: s.bp, c: s.cl, Q: m * s.cl * (s.bp - s.mp) },
      { kind: "latent", phase: "boiling", T0: s.bp, T1: s.bp, Q: m * s.Lv },
      { kind: "heat", phase: "gas", T0: s.bp, T1: s.Tmax, c: s.cg, Q: m * s.cg * (s.Tmax - s.bp) },
    ];
  },
  totalEnergy(id, m) { return model.segments(id, m).reduce((a, g) => a + g.Q, 0); },
  // Where are we after adding E joules to m kg that started as a solid at Tmin?
  stateAt(id, m, E) {
    const segs = model.segments(id, m), tot = segs.reduce((a, g) => a + g.Q, 0);
    let e = clamp(E, 0, tot), meltFrac = 0, boilFrac = 0, before = 0;
    for (let i = 0; i < segs.length; i++) {
      const g = segs[i], last = i === segs.length - 1;
      if (g.kind === "heat" && (e <= g.Q || last)) {
        return { T: g.T0 + e / (m * g.c), phase: g.phase, meltFrac, boilFrac, seg: i, left: g.Q - e, start: before };
      }
      if (g.kind === "latent" && e < g.Q) {
        const f = e / g.Q;
        if (g.phase === "melting") meltFrac = f; else { boilFrac = f; meltFrac = 1; }
        return { T: g.T0, phase: g.phase, meltFrac, boilFrac, seg: i, left: g.Q - e, start: before };
      }
      e -= g.Q; before += g.Q;
      if (g.phase === "melting") meltFrac = 1;
      if (g.phase === "boiling") boilFrac = 1;
    }
    return { T: SUBS[id].Tmax, phase: "gas", meltFrac: 1, boilFrac: 1, seg: 4, left: 0, start: tot };
  },
  // Energy needed to warm the substance from Tmin to temperature T (no phase change half-done).
  energyToTemp(id, m, T) {
    const s = SUBS[id];
    let E = 0;
    E += m * s.cs * (clamp(T, s.Tmin, s.mp) - s.Tmin);
    if (T > s.mp) E += m * s.Lf + m * s.cl * (clamp(T, s.mp, s.bp) - s.mp);
    if (T > s.bp) E += m * s.Lv + m * s.cg * (clamp(T, s.bp, s.Tmax) - s.bp);
    return E;
  },
  // Equilibrium state of matter at temperature T (1 atm).
  phaseAt(id, T) { const s = SUBS[id]; return T < s.mp ? "solid" : T > s.bp ? "gas" : T > s.mp && T < s.bp ? "liquid" : T === s.mp ? "melting point" : "boiling point"; },
  cOf(id, phase) { const s = SUBS[id]; return phase === "solid" ? s.cs : phase === "liquid" ? s.cl : phase === "gas" ? s.cg : null; },
  initialState: () => ({ sub: "water", m: 1, E: 0, power: 40, running: false, seen: ["solid"] }),
  // Add (or remove, dE < 0) energy; remembers which states the sample has been in.
  advance(S, dE) {
    S.E = clamp(S.E + dE, 0, model.totalEnergy(S.sub, S.m));
    const ph = model.stateAt(S.sub, S.m, S.E).phase;
    if (!S.seen.includes(ph)) S.seen.push(ph);
    return S;
  },
  setSub(S, id) { S.sub = id; S.E = 0; S.seen = ["solid"]; return S; },
  // Changing the mass keeps the temperature: every energy in the curve is proportional to m.
  setMass(S, m) { S.E = S.E * m / S.m; S.m = m; return S; },
  snapshot(S) {
    const st = model.stateAt(S.sub, S.m, S.E), s = SUBS[S.sub];
    return { sub: S.sub, m: S.m, E: S.E, T: st.T, phase: st.phase, meltFrac: st.meltFrac, boilFrac: st.boilFrac,
      mp: s.mp, bp: s.bp, total: model.totalEnergy(S.sub, S.m), left: st.left, c: model.cOf(S.sub, st.phase),
      seen: S.seen.slice(), power: S.power, running: !!S.running };
  },
};

/* =========================== particles: sim =========================== */
const ID = "particles";
const PHASE_WORD = { solid: "solid", melting: "melting", liquid: "liquid", boiling: "boiling", gas: "gas" };
export default {
  id: ID,
  title: "States of matter: particle model",
  area: "science",
  category: "physical",
  grades: ["2", "3", "4", "5", "6", "7", "8", "9", "10"],
  icon: "🧊",
  desc: "Heat or cool water, ethanol, nitrogen, oxygen or iron and watch its particles vibrate, slide and fly while a live heating curve shows the flat melting and boiling plateaus.",
  topics: ["states of matter", "solids liquids and gases", "particle model", "melting", "boiling", "freezing", "condensation", "heating curve", "latent heat", "specific heat", "changes of state", "melting point", "boiling point"],
  lesson: `# What to try
Pick a substance and press **Heat** (or the **Add heat** button). Watch the little balls: they are the **particles** the substance is made of.

In a **solid** the particles sit in neat rows and only **wiggle** in place. Add heat and they wiggle harder until they break out of their rows: the solid **melts** into a **liquid**, where particles stay close together but **slide** past each other. Keep heating and particles escape from the liquid and **fly** around the whole box: now it is a **gas**. Cooling runs everything backwards: gas **condenses**, liquid **freezes**.

Look at the graph. The line climbs while the temperature rises, but it goes **flat** while the substance melts and again while it boils. The heat is still going in, yet the thermometer does not move! That energy is used to pull particles apart instead of making them faster.

Try nitrogen: it boils at −196 °C, so in a normal room it is a gas. Iron does not melt until 1538 °C.

# For older learners
Warming one state uses $Q = mc\\Delta T$, where $c$ is the specific heat. For water $c \\approx 4186$ J/(kg·K) as a liquid, about 2100 as ice and about 2010 as steam. During a change of state $Q = mL$: melting ice takes $L_f = 334$ kJ/kg and boiling water takes $L_v = 2260$ kJ/kg, which is why the boiling plateau is so long. Heating 1 kg of water from 0 °C to 100 °C needs only about 419 kJ, but boiling it all away needs 2260 kJ. The lab treats each $c$ as constant; real values drift a little with temperature, and solid and gas values for some substances are rounded estimates.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-views{display:flex;flex-wrap:wrap;gap:8px}.sim-${ID}-views>div{flex:1 1 260px;min-width:0}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    const N = K.lowEnd ? 30 : 56, COLS = 8, D = 0.1;
    let tAnim = 0;
    // Particle positions in box units (0..1 across, 0..1 down).
    let seedN = 12345;
    const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
    const P = [];
    for (let i = 0; i < N; i++) {
      const row = Math.floor(i / COLS), col = i % COLS;
      const lx = 0.5 - (COLS - 1) * D / 2 + col * D, ly = 0.94 - row * D;
      P.push({ lx, ly, x: lx, y: ly, vx: rnd() - 0.5, vy: rnd() - 0.5, rx: 0.05 + 0.9 * rnd(), ry: rnd(), gx: 0.05 + 0.9 * rnd(), gy: 0.05 + 0.9 * rnd() });
    }

    const box = K.canvas({ aspect: 0.8, minH: 220, maxH: 420, label: "Box of particles", draw: () => drawBox() });
    const graph = K.canvas({ aspect: 0.62, minH: 220, maxH: 420, label: "Heating curve: temperature against energy added", draw: () => drawGraph() });

    const role = (i, st) => {
      if (st.phase === "solid") return "solid";
      if (st.phase === "melting") return i >= N * (1 - st.meltFrac) ? "liquid" : "solid";
      if (st.phase === "liquid") return "liquid";
      if (st.phase === "boiling") return i >= N * (1 - st.boilFrac) ? "gas" : "liquid";
      return "gas";
    };

    function moveParticles(dt) {
      const st = model.snapshot(S), s = SUBS[S.sub];
      const TK = st.T + 273.15, warmth = clamp((st.T - s.Tmin) / Math.max(1, s.mp - s.Tmin), 0, 1);
      let condensed = 0;
      for (let i = 0; i < N; i++) if (role(i, st) !== "gas") condensed++;
      const bandTop = 0.97 - (Math.ceil(condensed / COLS) * D * 1.15 + D * 0.5);
      const gasSpeed = 0.55 * Math.sqrt(TK / (s.bp + 273.15));
      const liqSpeed = 0.12 + 0.1 * clamp((st.T - s.mp) / Math.max(1, s.bp - s.mp), 0, 1);
      tAnim += dt;
      P.forEach((p, i) => {
        const r = role(i, st);
        if (r === "solid") {
          const a = 0.004 + 0.022 * warmth;
          const tx = p.lx + a * Math.sin(tAnim * 23 + i * 1.7), ty = p.ly + a * Math.cos(tAnim * 19 + i * 2.3);
          const k = Math.min(1, dt * 8);
          p.x += (tx - p.x) * k; p.y += (ty - p.y) * k;
        } else if (r === "liquid") {
          p.vx += (Math.random() - 0.5) * dt * 3; p.vy += (Math.random() - 0.5) * dt * 3;
          const sp = Math.hypot(p.vx, p.vy) || 1;
          p.vx = p.vx / sp * liqSpeed; p.vy = p.vy / sp * liqSpeed;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y < bandTop) { p.y += (bandTop - p.y) * Math.min(1, dt * 6); p.vy = Math.abs(p.vy); }
          if (p.y > 0.96) { p.y = 0.96; p.vy = -Math.abs(p.vy); }
          if (p.x < 0.04) { p.x = 0.04; p.vx = Math.abs(p.vx); }
          if (p.x > 0.96) { p.x = 0.96; p.vx = -Math.abs(p.vx); }
        } else {
          const sp = Math.hypot(p.vx, p.vy) || 1;
          p.vx = p.vx / sp * gasSpeed; p.vy = p.vy / sp * gasSpeed;
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.x < 0.04) { p.x = 0.04; p.vx = Math.abs(p.vx); }
          if (p.x > 0.96) { p.x = 0.96; p.vx = -Math.abs(p.vx); }
          if (p.y < 0.04) { p.y = 0.04; p.vy = Math.abs(p.vy); }
          if (p.y > 0.96) { p.y = 0.96; p.vy = -Math.abs(p.vy); }
        }
      });
    }
    // Reduced motion: a still picture with every particle where its state puts it.
    function placeStatic() {
      const st = model.snapshot(S);
      let condensed = 0;
      for (let i = 0; i < N; i++) if (role(i, st) !== "gas") condensed++;
      const bandTop = 0.97 - (Math.ceil(condensed / COLS) * D * 1.15 + D * 0.5);
      P.forEach((p, i) => {
        const r = role(i, st);
        if (r === "solid") { p.x = p.lx; p.y = p.ly; }
        else if (r === "liquid") { p.x = p.rx; p.y = bandTop + (0.96 - bandTop) * p.ry; }
        else { p.x = p.gx; p.y = p.gy; }
      });
    }

    function drawBox() {
      const g = box.g, w = box.w, hh = box.h, c = K.colors(), st = model.snapshot(S), s = SUBS[S.sub];
      g.clearRect(0, 0, w, hh);
      const side = Math.min(w - 20, hh - 40), x0 = (w - side) / 2, y0 = 28;
      g.strokeStyle = c.text; g.lineWidth = 2; g.strokeRect(x0, y0, side, side);
      const rad = Math.max(3, side * 0.032);
      for (const p of P) {
        g.fillStyle = s.color; g.strokeStyle = c.text; g.lineWidth = 1;
        g.beginPath(); g.arc(x0 + p.x * side, y0 + p.y * side, rad, 0, 2 * Math.PI); g.fill(); g.stroke();
      }
      const word = st.phase === "solid" ? s.words[0] : st.phase === "liquid" ? s.words[1] : st.phase === "gas" ? s.words[2] : st.phase === "melting" ? "melting…" : "boiling…";
      label(g, `${s.name}: ${word}`, 8, 18, c.text, 14);
      label(g, `${fmt(st.T, 1)} °C`, w - 8, 18, c.text, 14, "right");
      // heater glow / frost
      const pw = S.running ? S.power : 0;
      if (pw !== 0) { g.fillStyle = pw > 0 ? "rgba(239,68,68,0.8)" : "rgba(59,130,246,0.8)"; g.fillRect(x0, y0 + side + 3, side * Math.abs(pw) / 100, 5); }
    }

    function drawGraph() {
      const g = graph.g, w = graph.w, hh = graph.h, c = K.colors(), s = SUBS[S.sub], st = model.snapshot(S);
      g.clearRect(0, 0, w, hh);
      const L = 46, R = w - 12, T = 16, B = hh - 34;
      const tot = st.total;
      const X = (E) => L + (E / tot) * (R - L), Y = (t) => B - (t - s.Tmin) / (s.Tmax - s.Tmin) * (B - T);
      g.strokeStyle = c.muted; g.lineWidth = 1;
      g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
      label(g, "Energy added →", (L + R) / 2, hh - 8, c.muted, 12, "center");
      label(g, "°C", 6, T + 8, c.muted, 12);
      label(g, fmt(s.Tmin, 0), L - 4, B, c.muted, 11, "right", "middle");
      label(g, fmt(s.Tmax, 0), L - 4, T, c.muted, 11, "right", "middle");
      for (const [t, name] of [[s.mp, "melts"], [s.bp, "boils"]]) {
        g.setLineDash([4, 5]); g.strokeStyle = c.line; g.beginPath(); g.moveTo(L, Y(t)); g.lineTo(R, Y(t)); g.stroke(); g.setLineDash([]);
        label(g, fmt(t, 0), L - 4, Y(t), c.text, 11, "right", "middle");
        label(g, `${name} at ${fmt(t, 0)} °C`, R - 2, Y(t) - 5, c.muted, 11, "right");
      }
      // whole curve faint, travelled part bold
      const pts = [[0, s.Tmin]];
      let acc = 0;
      for (const sg of model.segments(S.sub, S.m)) { acc += sg.Q; pts.push([acc, sg.T1]); }
      g.strokeStyle = c.line; g.lineWidth = 2; g.beginPath();
      pts.forEach(([e, t], i) => (i ? g.lineTo(X(e), Y(t)) : g.moveTo(X(e), Y(t)))); g.stroke();
      g.strokeStyle = c.accent; g.lineWidth = 3.5; g.beginPath(); g.moveTo(X(0), Y(s.Tmin));
      for (let i = 1; i < pts.length; i++) { if (pts[i][0] >= st.E) break; g.lineTo(X(pts[i][0]), Y(pts[i][1])); }
      g.lineTo(X(st.E), Y(st.T)); g.stroke();
      g.fillStyle = "#ef4444"; g.beginPath(); g.arc(X(st.E), Y(st.T), 6, 0, 2 * Math.PI); g.fill();
      label(g, `${fmt(st.E / 1000, 1)} kJ`, X(st.E), clamp(Y(st.T) + 20, T + 12, B - 4), c.text, 12, X(st.E) > (L + R) / 2 ? "right" : "left");
    }

    const out = K.readouts([["T", "Temperature"], ["ph", "State"], ["E", "Energy added"], ["mf", "Melted"], ["bf", "Boiled away"], ["c", "Specific heat now"], ["left", "Energy to next stage"]]);
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    let lastPhase = "solid";
    function update() {
      const st = model.snapshot(S), s = SUBS[S.sub];
      out.set("T", fmt(st.T, 1) + " °C");
      out.set("ph", PHASE_WORD[st.phase]);
      out.set("E", fmt(st.E / 1000, 1) + " kJ");
      out.set("mf", fmt(st.meltFrac * 100, 0) + "%");
      out.set("bf", fmt(st.boilFrac * 100, 0) + "%");
      const key = st.phase === "solid" ? "cs" : st.phase === "liquid" ? "cl" : "cg";
      out.set("c", st.c == null ? (st.phase === "melting" ? `L = ${fmt(s.Lf / 1000, 1)} kJ/kg` : `L = ${fmt(s.Lv / 1000, 0)} kJ/kg`)
        : `${s.approx.includes(key) ? "≈ " : ""}${st.c} J/(kg·K)`);
      out.set("left", fmt(st.left / 1000, 1) + " kJ");
      if (st.phase !== lastPhase) {
        const say = { melting: "Melting! The temperature stops rising.", liquid: "All liquid now.", boiling: "Boiling! The temperature stays flat.", gas: "All gas now: particles fly freely.", solid: "Solid: particles locked in rows." }[st.phase];
        msg.textContent = say; K.say(say); lastPhase = st.phase; K.changed();
      }
    }
    function redraw() { if (K.reduced) placeStatic(); drawBox(); drawGraph(); update(); }

    const loop = K.loop((dt) => {
      if (S.running && S.power !== 0) model.advance(S, S.power / 100 * model.totalEnergy(S.sub, S.m) / 40 * dt);
      if (K.reduced) placeStatic(); else moveParticles(dt);
      drawBox(); drawGraph(); update();
    });
    const runBtn = K.button("Heat / cool: Play", () => { S.running = !S.running; syncRun(); K.changed(); }, { "aria-pressed": "false" });
    function syncRun() {
      runBtn.textContent = S.running ? "Pause heater" : "Heat / cool: Play"; runBtn.setAttribute("aria-pressed", String(S.running));
      if (K.reduced) { if (S.running) loop.start(); else { loop.stop(); redraw(); } }
    }
    const chunk = (sgn) => () => { model.advance(S, sgn * 0.025 * model.totalEnergy(S.sub, S.m)); redraw(); K.changed(); };
    const addBtn = K.button("🔥 Add heat", chunk(1));
    const remBtn = K.button("❄️ Remove heat", chunk(-1));
    const resetBtn = K.button("Reset", () => { S.E = 0; S.seen = ["solid"]; S.running = false; syncRun(); redraw(); K.changed(); });

    const subSel = K.select({ label: "Substance", options: SUB_IDS.map((k) => [k, `${SUBS[k].name} (melts ${SUBS[k].mp} °C, boils ${SUBS[k].bp} °C)`]), value: S.sub,
      onChange: (v) => { model.setSub(S, v); lastPhase = "solid"; msg.textContent = ""; redraw(); } });
    const mS = K.slider({ label: "Mass", min: 0.1, max: 2, step: 0.1, value: S.m, fmt: (v) => fmt(v, 1) + " kg", onInput: (v) => { model.setMass(S, v); redraw(); } });
    const pS = K.slider({ label: "Heater (left = cool, right = heat)", min: -100, max: 100, step: 5, value: S.power,
      fmt: (v) => (v === 0 ? "off" : v > 0 ? `heat ${v}%` : `cool ${-v}%`), onInput: (v) => { S.power = v; } });

    K.layout(
      [h("div", { class: K.P + "views" }, h("div", null, box.el), h("div", null, graph.el)), h("div", { class: K.P + "btns" }, runBtn, addBtn, remBtn, resetBtn), msg],
      [K.heading("Sample"), subSel.el, mS.el, K.heading("Heater"), pS.el, out.el,
        h("p", { class: K.P + "note", text: "Melting and boiling points are at normal air pressure. Each ball stands for many, many real particles." })]
    );
    redraw();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Turn the **ice** into liquid water and warm it to between **20 °C and 30 °C** (room temperature).",
      check: (s) => s.sub === "water" && s.phase === "liquid" && s.T >= 20 && s.T <= 30,
      hint: "Keep heating past the flat melting part of the graph, then a little more. Use Remove heat if you overshoot." },
    { text: "Catch water **halfway through boiling** (between 30% and 70% boiled away) and notice the thermometer.",
      check: (s) => s.sub === "water" && s.phase === "boiling" && s.boilFrac >= 0.3 && s.boilFrac <= 0.7,
      hint: "The long flat part at 100 °C is boiling. It needs $Q = mL_v$, 2260 kJ for every kilogram, so it takes a while." },
    { text: "Make **nitrogen** into a gas.",
      check: (s) => s.sub === "nitrogen" && s.phase === "gas",
      hint: "Choose nitrogen. It boils at −196 °C, so warming it even a little past that turns it into gas." },
    { text: "Melt **iron** completely into molten (liquid) iron.",
      check: (s) => s.sub === "iron" && s.phase === "liquid",
      hint: "Iron melts at 1538 °C. Heat it past the first flat part of its curve." },
    { text: "Take one substance all the way from **solid** to **gas** without switching substance.",
      check: (s) => s.seen.includes("solid") && s.seen.includes("gas"),
      hint: "Turn the heater up to 100% and press Play, or keep pressing Add heat until the particles fly around the whole box." },
  ],

  quiz(r) {
    const out = [];
    // 1. Q = m c ΔT for liquid water
    const m1 = r.pick([0.2, 0.5, 1, 1.5, 2]), T1 = r.pick([10, 15, 20, 25]), dT = r.pick([10, 20, 30, 40, 50, 60]);
    const q1 = round(model.heatQ(m1, 4186, dT) / 1000, 1);
    out.push(numP({
      q: `How much energy does it take to warm ${m1} kg of liquid water from ${T1} °C to ${T1 + dT} °C? Use $c = 4186$ J/(kg·K). Give your answer in kJ.`,
      value: q1, tol: Math.max(0.2, round(q1 * 0.01, 1)), unit: "kJ",
      hints: ["Use $Q = mc\\Delta T$.", `$\\Delta T = ${T1 + dT} - ${T1} = ${dT}$ K.`],
      steps: [`$Q = ${m1} \\times 4186 \\times ${dT} = ${fmt(model.heatQ(m1, 4186, dT), 0)}$ J $\\approx ${fmt(q1, 1)}$ kJ`],
      data: { m: m1, c: 4186, dT },
    }));
    // 2. latent heat
    const m2 = r.pick([0.1, 0.2, 0.25, 0.5, 1, 2]);
    if (r.chance(0.5)) {
      const q2 = round(m2 * 334, 1);
      out.push(numP({ q: `How much energy melts ${m2} kg of ice that is already at 0 °C? The latent heat of fusion of water is $L_f = 334$ kJ/kg. Answer in kJ.`,
        value: q2, tol: 0.5, unit: "kJ", hints: ["During melting the temperature does not change, so use $Q = mL_f$."],
        steps: [`$Q = ${m2} \\times 334 = ${fmt(q2, 1)}$ kJ`], data: { m: m2, L: 334, kind: "fusion" } }));
    } else {
      const q2 = round(m2 * 2260, 1);
      out.push(numP({ q: `How much energy boils away ${m2} kg of water that is already at 100 °C? The latent heat of vaporisation is $L_v = 2260$ kJ/kg. Answer in kJ.`,
        value: q2, tol: Math.max(0.5, round(q2 * 0.005, 1)), unit: "kJ", hints: ["While water boils its temperature stays at 100 °C, so use $Q = mL_v$."],
        steps: [`$Q = ${m2} \\times 2260 = ${fmt(q2, 1)}$ kJ`], data: { m: m2, L: 2260, kind: "vaporisation" } }));
    }
    // 3. plateau idea
    out.push(choiceP(r, { q: "A pot of water is boiling on a stove that is still on. While it keeps boiling, its temperature…",
      correct: "stays at 100 °C", wrong: ["keeps rising", "drops slowly", "jumps to 200 °C"],
      hints: ["Look at the flat part of the heating curve."], steps: ["The energy goes into pulling particles apart (latent heat), so the temperature stays at the boiling point, 100 °C at normal pressure."], data: { variant: "plateau" } }));
    // 4. particle picture
    const st = r.pick(["solid", "liquid", "gas"]);
    const desc = { solid: "stay in fixed places and only vibrate", liquid: "are close together but slide past each other", gas: "are far apart and fly around freely" };
    out.push(choiceP(r, { q: `In which state of matter do the particles ${desc[st]}?`, correct: st, wrong: ["solid", "liquid", "gas"].filter((x) => x !== st),
      hints: ["Picture the particle box in the lab."], steps: [`In a ${st} the particles ${desc[st]}.`], data: { state: st } }));
    // 5. state at room temperature
    const want = r.pick(["liquid", "gas", "solid"]);
    const pool = { liquid: ["water", "ethanol"], gas: ["nitrogen", "oxygen"], solid: ["iron"] };
    const ans = r.pick(pool[want]);
    const wrong = SUB_IDS.filter((k) => model.phaseAt(k, 20) !== want).map((k) => SUBS[k].name);
    out.push(choiceP(r, { q: `Which of these is a **${want}** at room temperature (20 °C)?`, correct: SUBS[ans].name, wrong,
      hints: ["Compare 20 °C with each melting and boiling point: below the melting point it is solid, above the boiling point it is gas."],
      steps: [`${SUBS[ans].name} melts at ${SUBS[ans].mp} °C and boils at ${SUBS[ans].bp} °C, so at 20 °C it is a ${want}.`], data: { want, ans } }));
    return out;
  },
};
