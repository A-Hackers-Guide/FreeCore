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

/* =========================== density: pure model =========================== */
// Densities in g/cm³ (= kg/L). Volumes in litres, masses in kg, lengths in metres for the dynamics.
const FLUIDS = { water: ["Water", 1.0, "#3b82f6"], oil: ["Vegetable oil", 0.92, "#eab308"], salt: ["Salt water", 1.03, "#0ea5e9"], honey: ["Honey", 1.42, "#d97706"], mercury: ["Mercury", 13.5, "#94a3b8"] };
const MATERIALS = { styrofoam: ["Styrofoam", 0.05, "#f8fafc"], wood: ["Wood (pine)", 0.6, "#c08a4a"], ice: ["Ice", 0.92, "#bae6fd"], plastic: ["Plastic", 0.95, "#f472b6"],
  brick: ["Brick", 2.0, "#b91c1c"], aluminium: ["Aluminium", 2.7, "#cbd5e1"], iron: ["Iron", 7.87, "#57534e"], gold: ["Gold", 19.3, "#facc15"] };
const TANK = { w: 40, d: 40, h: 50, fluidL: 40 }; // cm, cm, cm, litres
const int = (x) => { const t = String(Math.round(x)); return t === "-0" ? "0" : t; };

export const model = {
  FLUIDS, MATERIALS, TANK,
  density: (m, V) => m / V,
  floats: (rhoB, rhoF) => rhoB < rhoF,
  classify: (rhoB, rhoF) => (Math.abs(rhoB - rhoF) < 1e-12 ? "neutral" : rhoB < rhoF ? "floats" : "sinks"),
  submergedFraction: (rhoB, rhoF) => Math.min(1, rhoB / rhoF),
  // Archimedes: weight of displaced fluid. rhoF in kg/L, Vsub in L -> newtons.
  buoyantForce: (rhoF, Vsub, g = 9.81) => rhoF * Vsub * g,
  // Reading of a scale under a block resting at equilibrium (0 if it floats).
  apparentWeight: (m, V, rhoF, g = 9.81) => Math.max(0, m * g - rhoF * Math.min(V, m / rhoF) * g),
  displacedVolume: (m, V, rhoF) => Math.min(V, m / rhoF),
  waterLevelRise: (VsubL, areaCm2) => VsubL * 1000 / areaCm2, // cm
  sideOf: (V) => Math.cbrt(V / 1000), // cube side in m for V litres
  // Vertical motion of a cube (bottom height y in m, velocity v in m/s). p = { m, side, rhoF, level, g, zeta }.
  step(s, dt, p) {
    const g = p.g ?? 9.81, A = p.side * p.side, kf = p.rhoF * 1000 * A * g;
    const sub = clamp(p.level - s.y, 0, p.side);
    const c = sub > 0 ? 2 * (p.zeta ?? 0.6) * Math.sqrt(kf * p.m) : 0.05 * p.m;
    const a = (kf * sub - p.m * g - c * s.v) / p.m;
    let v = s.v + a * dt, y = s.y + v * dt;
    if (y <= 0) { y = 0; v = Math.max(0, v); }
    return { y, v, sub };
  },
};

/* =========================== density: sim =========================== */
export default {
  id: "density",
  title: "Density & buoyancy",
  area: "science",
  category: "physics",
  grades: ["5", "6", "7", "8", "9", "10"],
  icon: "🧊",
  desc: "Drop blocks of wood, ice, iron or gold into water, oil, honey or mercury and predict whether they sink or float.",
  lesson: `# What to explore
Pick a material and a liquid, then press **Drop into tank** (or drag the block into the tank). Does it sink or float? How much of a floating block stays under the surface? Watch the liquid level rise as the block pushes liquid out of the way.

Use **Custom** to set mass and volume yourself. Try to predict what will happen before you drop each block.

# The science
**Density** is how much mass is packed into each unit of volume:
$\\rho = \\dfrac{m}{V}$
measured here in $\\text{g/cm}^3$ (the same number as kg per litre). Water's density is about 1.

A liquid pushes up on anything in it with a **buoyant force** equal to the weight of the liquid that has been pushed aside (Archimedes' principle). A block sinks until it has displaced its own weight of liquid. If it is less dense than the liquid, that happens before it is fully under, so it **floats**, with the fraction $\\dfrac{\\rho_{block}}{\\rho_{liquid}}$ below the surface. If it is denser, even full submersion is not enough, so it **sinks** — but it still feels lighter: its apparent weight is its real weight minus the buoyant force.`,

  mount(root, ctx) {
    const K = makeKit("density", root, ctx);
    const S = { material: "wood", fluid: "water", V: 2, m: 1.2, x: 0, y: 0.6, v: 0, sub: 0, level: 0, dragging: false, still: 0, dropped: false };
    const rhoB = () => S.m / S.V, rhoF = () => FLUIDS[S.fluid][1];
    const side = () => model.sideOf(S.V);
    const base = TANK.fluidL * 1000 / (TANK.w * TANK.d) / 100; // m
    const area = TANK.w * TANK.d / 1e4; // m²
    const levelFor = (y) => { let L = base; for (let i = 0; i < 6; i++) { const sub = clamp(L - y, 0, side()); L = base + side() * side() * sub / area; } return L; };
    const above = () => TANK.h / 100 + 0.04;
    const lift = () => { S.y = above(); S.v = 0; S.x = 0; S.still = 0; S.dropped = false; S.level = levelFor(S.y); };
    const setMaterial = () => { if (S.material !== "custom") S.m = round(MATERIALS[S.material][1] * S.V, 3); };
    lift();

    const view = K.canvas({ aspect: 0.9, minH: 340, maxH: 640, label: "Tank of liquid with a block", draw: () => draw() });
    const geom = () => {
      const worldW = TANK.w + 30, worldH = TANK.h + 34, sc = Math.min((view.w - 20) / worldW, (view.h - 20) / worldH); // px per cm
      const left = view.w / 2 - TANK.w / 2 * sc, floor = view.h - 14;
      return { sc, left, floor };
    };

    function advance(dt) {
      if (S.dragging) return;
      const sub = Math.max(1, Math.ceil(dt / 0.002)), hs = dt / sub;
      for (let i = 0; i < sub; i++) {
        S.level = levelFor(S.y);
        const n = model.step(S, hs, { m: S.m, side: side(), rhoF: rhoF(), level: S.level, g: 9.81 });
        S.y = n.y; S.v = n.v; S.sub = n.sub;
      }
      S.level = levelFor(S.y);
      S.still = Math.abs(S.v) < 0.003 && S.y < above() - 0.01 ? S.still + dt : 0;
    }
    const loop = K.loop((dt) => { advance(dt); draw(); update(); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), { sc, left, floor } = geom();
      g.clearRect(0, 0, w, hh);
      const tw = TANK.w * sc, th = TANK.h * sc, top = floor - th;
      // fluid
      const [, , fcol] = FLUIDS[S.fluid];
      const lv = floor - S.level * 100 * sc, lv0 = floor - base * 100 * sc;
      g.fillStyle = fcol; g.globalAlpha = 0.35; g.fillRect(left, lv, tw, floor - lv); g.globalAlpha = 1;
      g.strokeStyle = fcol; g.lineWidth = 2; g.beginPath(); g.moveTo(left, lv); g.lineTo(left + tw, lv); g.stroke();
      // starting level marker
      g.setLineDash([4, 4]); g.strokeStyle = c.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(left + tw, lv0); g.lineTo(left + tw + 12, lv0); g.stroke(); g.setLineDash([]);
      // block
      const a = side() * 100 * sc, bx = left + tw / 2 + S.x * 100 * sc - a / 2, by = floor - S.y * 100 * sc - a;
      const col = S.material === "custom" ? c.accent : MATERIALS[S.material][2];
      g.fillStyle = col; g.fillRect(bx, by, a, a); g.strokeStyle = c.text; g.lineWidth = 1.5; g.strokeRect(bx, by, a, a);
      if (a > 30) label(g, fmt(rhoB(), 2), bx + a / 2, by + a / 2 + 4, ["iron", "brick", "custom"].includes(S.material) ? "#fff" : "#111", Math.min(14, a / 3), "center");
      // tank walls and level scale
      g.strokeStyle = c.text; g.lineWidth = 3; g.beginPath(); g.moveTo(left, top); g.lineTo(left, floor); g.lineTo(left + tw, floor); g.lineTo(left + tw, top); g.stroke();
      g.lineWidth = 1; g.strokeStyle = c.muted;
      for (let cm = 0; cm <= TANK.h; cm += 5) { const y = floor - cm * sc; g.beginPath(); g.moveTo(left - (cm % 10 ? 5 : 10), y); g.lineTo(left, y); g.stroke(); if (cm % 10 === 0) label(g, cm + " cm", left - 12, y + 4, c.muted, 10, "right"); }
      label(g, `${FLUIDS[S.fluid][0]} · ${fmt(rhoF(), 2)} g/cm³`, left + 6, floor - 6, c.text, 12);
      // force arrows when touching fluid
      if (S.sub > 0 || S.y < above() - 0.01) {
        const wN = S.m * 9.81, bN = model.buoyantForce(rhoF(), side() * side() * S.sub * 1000), fs = Math.min(1.2, 60 / Math.max(wN, bN, 1));
        const cx = bx + a / 2, cy = by + a / 2;
        arrow(g, cx + 6, cy, cx + 6, cy + Math.max(8, wN * fs), "#2563eb", 3);
        if (bN > 0.05) arrow(g, cx - 6, cy, cx - 6, cy - Math.max(8, bN * fs), "#16a34a", 3);
      }
      label(g, "↓ weight  ↑ buoyancy", w - 8, 16, c.muted, 11, "right");
    }

    const out = K.readouts([["rb", "Block density"], ["rf", "Liquid density"], ["m", "Block mass"], ["sub", "Under the surface"], ["disp", "Liquid displaced"],
      ["lev", "Liquid level"], ["W", "Weight"], ["B", "Buoyant force"], ["app", "Scale reading (apparent weight)"]]);
    const verdict = h("div", { class: K.P + "msg", "aria-live": "polite" });
    function update() {
      const subFrac = S.sub / side(), disp = side() * side() * S.sub * 1000, W = S.m * 9.81, B = model.buoyantForce(rhoF(), disp);
      const onFloor = S.y <= 1e-9 && !S.dragging;
      out.set("rb", fmt(rhoB(), 2) + " g/cm³"); out.set("rf", fmt(rhoF(), 2) + " g/cm³"); out.set("m", fmt(S.m, 2) + " kg");
      out.set("sub", int(subFrac * 100) + "%"); out.set("disp", fmt(disp, 2) + " L"); out.set("lev", fmt(S.level * 100, 1) + " cm");
      out.set("W", fmt(W, 1) + " N"); out.set("B", fmt(B, 1) + " N"); out.set("app", fmt(onFloor ? Math.max(0, W - B) : 0, 1) + " N");
      const cls = model.classify(rhoB(), rhoF());
      verdict.textContent = `Prediction: ${MATERIALS[S.material] ? MATERIALS[S.material][0] : "This block"} ${cls === "floats" ? "floats" : cls === "sinks" ? "sinks" : "hovers"} in ${FLUIDS[S.fluid][0].toLowerCase()}.`;
    }

    K.pointer(view.cv, {
      down(px, py) {
        const { sc, left, floor } = geom(), a = side() * 100 * sc, bx = left + TANK.w * sc / 2 + S.x * 100 * sc - a / 2, by = floor - S.y * 100 * sc - a;
        if (px < bx - 12 || px > bx + a + 12 || py < by - 12 || py > by + a + 12) return false;
        S.dragging = true; S.grab = [px - bx, py - by]; return true;
      },
      move(px, py, e, active) {
        if (!active) return;
        const { sc, left, floor } = geom(), a = side() * 100 * sc;
        const half = (TANK.w / 100 - side()) / 2;
        S.x = clamp(((px - S.grab[0] + a / 2) - (left + TANK.w * sc / 2)) / sc / 100, -half, half);
        S.y = clamp((floor - (py - S.grab[1]) - a) / sc / 100, 0, above() + 0.2);
        S.v = 0; S.still = 0; S.level = levelFor(S.y); S.sub = clamp(S.level - S.y, 0, side()); S.dropped = true;
        draw(); update();
      },
      up() { S.dragging = false; if (!loop.running) loop.start(); K.changed(); },
    });

    const volume = K.slider({ label: "Volume", min: 0.5, max: 8, step: 0.1, value: S.V, fmt: (v) => fmt(v, 1) + " L", onInput: (v) => { S.V = v; setMaterial(); if (S.material === "custom") massS.set(S.m); fit(); } });
    const massS = K.slider({ label: "Mass (custom block)", min: 0.1, max: 40, step: 0.1, value: S.m, fmt: (v) => fmt(v, 1) + " kg", onInput: (v) => { S.m = v; fit(); } });
    massS.input.disabled = true;
    const fit = () => {
      const half = (TANK.w / 100 - side()) / 2; S.x = clamp(S.x, -half, half);
      if (S.y >= above() - 0.01) S.y = above();
      S.still = 0; S.level = levelFor(S.y); draw(); update();
    };
    const mat = K.select({ label: "Block material", value: "wood", options: [...Object.entries(MATERIALS).map(([k, [n, r]]) => [k, `${n} (${r} g/cm³)`]), ["custom", "Custom (set mass & volume)"]],
      onChange: (v) => { S.material = v; massS.input.disabled = v !== "custom"; setMaterial(); massS.set(Math.min(40, S.m)); fit(); } });
    const fl = K.select({ label: "Liquid in the tank", value: "water", options: Object.entries(FLUIDS).map(([k, [n, r]]) => [k, `${n} (${r} g/cm³)`]), onChange: (v) => { S.fluid = v; S.still = 0; fit(); if (!loop.running && S.dropped && !K.reduced) loop.start(); } });
    const drop = K.button("Drop into tank", () => { S.y = above(); S.v = 0; S.still = 0; S.dropped = true; if (!loop.running) loop.start(); K.changed(); });
    const liftB = K.button("Lift out", () => { lift(); draw(); update(); K.changed(); });

    K.layout(
      [view.el, verdict, K.transport(loop, { onStep: () => { advance(1 / 15); draw(); update(); }, onReset: () => { lift(); draw(); update(); } })],
      [K.heading("Block"), mat.el, volume.el, massS.el, h("div", { class: K.P + "btns" }, drop, liftB), K.heading("Liquid"), fl.el, K.heading("Measurements"), out.el,
        h("p", { class: K.P + "note", text: "Tip: drag the block to dunk it or lift it." })]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const subFrac = S.sub / side(), disp = side() * side() * S.sub * 1000, W = S.m * 9.81, B = model.buoyantForce(rhoF(), disp);
        const onFloor = S.y <= 1e-9 && !S.dragging;
        return { material: S.material, fluid: S.fluid, rhoB: rhoB(), rhoF: rhoF(), m: S.m, V: S.V, inFluid: S.sub > 0 && !S.dragging,
          settled: S.still > 0.4 && !S.dragging, floating: rhoB() < rhoF(), subFrac, displaced: disp, level: S.level * 100,
          weight: W, buoyant: B, apparent: onFloor ? Math.max(0, W - B) : 0, onFloor, dragging: S.dragging, running: loop.running };
      },
    };
  },

  challenges: [
    { text: "Make a block float with **exactly half** of it under the surface.",
      check: (s) => s.inFluid && s.settled && s.floating && Math.abs(s.subFrac - 0.5) <= 0.03,
      hint: "The fraction under the surface is $\\rho_{block} / \\rho_{liquid}$. In water you need a block with density 0.5 — try Custom with mass = half the volume." },
    { text: "Make an **iron** block float.",
      check: (s) => s.material === "iron" && s.inFluid && s.settled && s.subFrac < 0.99,
      hint: "Iron is 7.87 g/cm³. Which liquid in the list is denser than that?" },
    { text: "Find a block that **floats in honey** but would **sink in water**.",
      check: (s) => s.fluid === "honey" && s.rhoB > 1 && s.rhoB < 1.42 && s.inFluid && s.settled,
      hint: "Its density must be between 1.00 and 1.42 g/cm³. Use Custom, e.g. 1.2 kg in 1 L." },
    { text: "Make a floating block push aside exactly **3.0 L** of water (±0.1 L).",
      check: (s) => s.fluid === "water" && s.settled && s.floating && Math.abs(s.displaced - 3) <= 0.1,
      hint: "A floating block displaces its own mass of liquid: 1 kg of water is 1 L." },
    { text: "Sink a block whose scale reading underwater is **half its real weight**.",
      check: (s) => s.fluid === "water" && s.onFloor && s.settled && s.weight > 0 && Math.abs(s.apparent / s.weight - 0.5) <= 0.03,
      hint: "Fully under water, the buoyant force equals the weight of the water displaced. For half, the block must be twice as dense as water." },
  ],

  quiz(r) {
    const out = [];
    const mats = Object.values(MATERIALS), fls = Object.values(FLUIDS);
    // 1. density from mass and volume
    const [mn, mr] = r.pick(mats), V1 = r.int(2, 40) * 5, m1 = round(mr * V1, 0) || 1, d1 = m1 / V1;
    out.push(numP({
      q: `A block has a mass of ${m1} g and a volume of ${V1} cm³. What is its density in g/cm³, to 2 decimal places?`,
      value: round(d1, 2), tol: 0.01, unit: "g/cm³",
      hints: ["Density = mass ÷ volume."], steps: [`$\\rho = \\dfrac{m}{V} = \\dfrac{${m1}}{${V1}} \\approx ${fmt(d1, 2)}\\ \\text{g/cm}^3$`], data: { m: m1, V: V1, material: mn },
    }));
    // 2. sink or float
    let pair;
    for (let i = 0; i < 20; i++) { pair = [r.pick(mats), r.pick(fls)]; if (Math.abs(pair[0][1] - pair[1][1]) > 0.01) break; }
    const [[bn, br], [fn, fr]] = pair, fl = br < fr;
    out.push(choiceP(r, { q: `${bn} has a density of ${br} g/cm³. A solid block of it is placed in ${fn.toLowerCase()} (${fr} g/cm³). What happens?`,
      correct: fl ? "It floats" : "It sinks", wrong: [fl ? "It sinks" : "It floats", "It stays wherever it is put, half way down"],
      hints: ["Compare the two densities.", "Less dense than the liquid → floats."], steps: [`${br} ${fl ? "<" : ">"} ${fr}, so the block ${fl ? "floats" : "sinks"}.`], data: { rhoB: br, rhoF: fr } }));
    // 3. fraction under the surface
    const [b3, r3] = r.pick(mats.filter((m) => m[1] < 1.42)), fluids3 = fls.filter((f) => f[1] > r3), [f3, rf3] = r.pick(fluids3), pct = model.submergedFraction(r3, rf3) * 100;
    out.push(numP({
      q: `A block of ${b3.toLowerCase()} (${r3} g/cm³) floats in ${f3.toLowerCase()} (${rf3} g/cm³). What percentage of the block is under the surface, to 1 decimal place?`,
      value: round(pct, 1), tol: 0.2, unit: "%",
      hints: ["A floating object displaces its own weight of liquid.", "Fraction under = $\\dfrac{\\rho_{block}}{\\rho_{liquid}}$."],
      steps: [`$\\dfrac{${r3}}{${rf3}} \\approx ${fmt(r3 / rf3, 4)}$, so about ${fmt(pct, 1)}% is under the surface.`], data: { rhoB: r3, rhoF: rf3 },
    }));
    // 4. buoyant force or apparent weight
    if (r.chance()) {
      const [f4, rf4] = r.pick(fls.slice(0, 4)), V4 = r.int(2, 30) / 10, B = model.buoyantForce(rf4, V4, 9.8);
      out.push(numP({
        q: `A ${fmt(V4, 1)} L stone is held completely under ${f4.toLowerCase()} (${rf4} kg/L). Using $g = 9.8\\ \\text{N/kg}$, what buoyant force acts on it, to 1 decimal place?`,
        value: round(B, 1), tol: 0.1, unit: "N",
        hints: ["Buoyant force = weight of liquid displaced.", "Mass of liquid displaced = density × volume."],
        steps: [`Mass displaced $= ${rf4} \\times ${fmt(V4, 1)} = ${fmt(rf4 * V4, 3)}$ kg`, `$F_B = ${fmt(rf4 * V4, 3)} \\times 9.8 \\approx ${fmt(B, 1)}$ N`], data: { rhoF: rf4, V: V4, g: 9.8 },
      }));
    } else {
      const V5 = r.int(1, 10) / 2, [n5, r5] = r.pick(mats.filter((m) => m[1] > 1.5)), m5 = round(r5 * V5, 2), app = m5 * 9.8 - 1.0 * V5 * 9.8;
      out.push(numP({
        q: `A ${n5.toLowerCase()} block has a mass of ${fmt(m5, 2)} kg and a volume of ${fmt(V5, 1)} L. It rests on a scale at the bottom of a tank of water (1.00 kg/L). Using $g = 9.8\\ \\text{N/kg}$, what does the scale read, to 1 decimal place?`,
        value: round(app, 1), tol: 0.15, unit: "N",
        hints: ["Apparent weight = real weight − buoyant force.", "The block displaces its whole volume of water."],
        steps: [`Weight $= ${fmt(m5, 2)} \\times 9.8 = ${fmt(m5 * 9.8, 2)}$ N`, `Buoyant force $= 1.00 \\times ${fmt(V5, 1)} \\times 9.8 = ${fmt(V5 * 9.8, 2)}$ N`, `Scale reads $${fmt(m5 * 9.8, 2)} - ${fmt(V5 * 9.8, 2)} \\approx ${fmt(app, 1)}$ N`],
        data: { m: m5, V: V5, rhoF: 1, g: 9.8 },
      }));
    }
    return out;
  },
};
