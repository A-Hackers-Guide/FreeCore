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

/* =========================== buoyancy: pure model =========================== */
const G = 9.8; // m/s²
// Typical densities in kg/m³ (handbook values; wood and plastic vary by type).
const MATERIALS = {
  cork: { name: "Cork", rho: 240, color: "#c08a4a" },
  wood: { name: "Pine wood", rho: 500, color: "#d4a15c" },
  ice: { name: "Ice", rho: 917, color: "#bfe6f7" },
  plastic: { name: "Plastic (polyethylene)", rho: 950, color: "#f472b6" },
  aluminium: { name: "Aluminium", rho: 2700, color: "#b8c2cc" },
  steel: { name: "Steel", rho: 7850, color: "#6b7280" },
  custom: { name: "Custom block", rho: null, color: "#a78bfa" },
};
const FLUIDS = {
  fresh: { name: "Fresh water", rho: 1000, color: "rgba(59,130,246,0.35)" },
  sea: { name: "Sea water", rho: 1025, color: "rgba(14,116,144,0.38)" },
  oil: { name: "Vegetable oil", rho: 900, color: "rgba(234,179,8,0.38)" },
  honey: { name: "Honey", rho: 1420, color: "rgba(217,119,6,0.5)" },
  mercury: { name: "Mercury", rho: 13534, color: "rgba(148,163,184,0.75)" },
};

export const model = {
  G, MATERIALS, FLUIDS,
  weight: (m) => m * G,                                   // N, m in kg
  buoyantForce: (rhoFluid, Vsub) => rhoFluid * Vsub * G,  // Archimedes: weight of fluid displaced (V in m³)
  floats: (rhoObj, rhoFluid) => rhoObj < rhoFluid,
  floatFraction: (rhoObj, rhoFluid) => Math.min(1, rhoObj / rhoFluid), // fraction under the surface when floating freely
  // Fraction of the block under the surface when it has been lowered by `lower` block-heights
  // (a floater stops sinking at its floating fraction and the string goes slack).
  submerged: (lower, rhoObj, rhoFluid) => Math.min(clamp(lower, 0, 1), model.floatFraction(rhoObj, rhoFluid)),
  objectMass: (S) => (S.obj === "custom" ? S.mass / 1000 : MATERIALS[S.obj].rho * S.V * 1e-6), // kg
  objectDensity: (S) => (S.obj === "custom" ? (S.mass / 1000) / (S.V * 1e-6) : MATERIALS[S.obj].rho),
  initialState: () => ({ obj: "aluminium", fluid: "fresh", V: 500, mass: 400, lower: 0 }),
  snapshot(S) {
    const rhoObj = model.objectDensity(S), rhoFluid = FLUIDS[S.fluid].rho;
    const mass = model.objectMass(S), W = model.weight(mass);
    const Vm3 = S.V * 1e-6;
    const ff = model.floatFraction(rhoObj, rhoFluid);
    const sub = model.submerged(S.lower, rhoObj, rhoFluid);
    const Fb = model.buoyantForce(rhoFluid, sub * Vm3);
    const floating = model.floats(rhoObj, rhoFluid) && S.lower >= ff - 1e-9;
    return {
      obj: S.obj, fluid: S.fluid, rhoObj, rhoFluid, V: S.V, mass, weight: W, lower: S.lower,
      subFrac: sub, Vsub: sub * S.V, Fb, apparent: Math.max(0, W - Fb),
      floats: model.floats(rhoObj, rhoFluid), floatFrac: ff, floating, slack: floating,
      overflowMl: sub * S.V, overflowMass: rhoFluid * sub * Vm3, overflowWeight: Fb,
    };
  },
};

/* =========================== buoyancy: sim =========================== */
const ID = "buoyancy";
export default {
  id: ID,
  title: "Buoyancy & Archimedes",
  area: "science",
  category: "physics",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🛟",
  desc: "Lower blocks on a spring scale into water, sea water, oil, honey or mercury and measure weight, buoyant force, apparent weight and the overflowing fluid.",
  topics: ["buoyancy", "buoyant force", "archimedes principle", "floating and sinking", "density", "displacement", "apparent weight", "upthrust", "fluids"],
  lesson: `# What to try
Hang a block on the **spring scale** and lower it slowly into the tank (drag the block or use the slider). The tank starts full to the brim, so every bit of block that goes under pushes fluid out of the spout into the **beaker**. Watch three numbers: the block's **weight**, the **buoyant force** pushing up, and the **apparent weight** the scale shows.

Try a sinker (steel, aluminium) and a floater (cork, wood, ice). A floater stops going down by itself: the string goes slack and the scale reads zero. Then swap the fluid: steel floats on mercury, and ice floats higher in sea water than in fresh water.

# Archimedes' principle
A fluid pushes up on anything in it with a force equal to the **weight of the fluid it displaces**:
$F_b = \\rho_{\\text{fluid}}\\, V_{\\text{sub}}\\, g$, with $g = 9.8\\ \\text{N/kg}$.
Compare the buoyant force with the weight of the overflow in the beaker: they always match. The scale reads the **apparent weight** $W - F_b$, where $W = m g$.

# Floating
An object floats when its average density is less than the fluid's. It sinks until the displaced fluid weighs as much as it does, so the **fraction under the surface** is $\\dfrac{\\rho_{\\text{object}}}{\\rho_{\\text{fluid}}}$. Ice ($917\\ \\text{kg/m}^3$) in fresh water ($1000\\ \\text{kg/m}^3$) is about 92% under. If the densities are equal, the object hovers at any depth: **neutral buoyancy**, which is how fish and submarines hover.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    const view = K.canvas({ aspect: 0.62, minH: 280, maxH: 600, label: "Block hanging from a spring scale above a full tank that overflows into a beaker", draw: () => draw() });

    function geo() {
      const w = view.w, hh = view.h;
      const base = Math.min(hh * 0.2, w * 0.16);           // side of a 1000 cm³ block, px
      const side = base * Math.cbrt(S.V / 1000);
      const maxSide = base * Math.cbrt(2);
      const surf = hh * 0.5;                               // fluid surface y
      const tankL = w * 0.18, tankR = w * 0.62, tankB = Math.min(hh - 12, surf + maxSide * 1.45);
      const cx = (tankL + tankR) / 2;
      return { w, hh, base, side, surf, tankL, tankR, tankB, cx };
    }

    function draw() {
      const g = view.g, c = K.colors(), Gm = geo(), st = model.snapshot(S);
      const { w, hh, side, surf, tankL, tankR, tankB, cx } = Gm;
      g.clearRect(0, 0, w, hh);
      const depthPx = (st.floating ? st.floatFrac : S.lower) * side;
      const blockTop = surf + depthPx - side;
      // fluid in tank (always full to the spout)
      g.fillStyle = FLUIDS[S.fluid].color; g.fillRect(tankL, surf, tankR - tankL, tankB - surf);
      // block
      const mat = MATERIALS[S.obj];
      g.fillStyle = mat.color; g.strokeStyle = c.text; g.lineWidth = 1.5;
      g.fillRect(cx - side / 2, blockTop, side, side); g.strokeRect(cx - side / 2, blockTop, side, side);
      // fluid tint over the submerged part
      if (st.subFrac > 0) { g.fillStyle = FLUIDS[S.fluid].color; g.fillRect(cx - side / 2, surf, side, Math.min(side, surf + depthPx - surf)); }
      // tank walls + spout
      g.strokeStyle = c.text; g.lineWidth = 3;
      g.beginPath(); g.moveTo(tankL, surf - side * 0.9); g.lineTo(tankL, tankB); g.lineTo(tankR, tankB); g.lineTo(tankR, surf + 2); g.lineTo(tankR + 30, surf + 12); g.stroke();
      // beaker
      const bL = tankR + 26, bR = Math.min(w - 10, bL + Math.max(60, w * 0.22)), bT = surf + 40, bB = Math.min(hh - 10, tankB);
      const cap = 2000; // mL capacity
      const lvl = (st.overflowMl / cap) * (bB - bT);
      g.fillStyle = FLUIDS[S.fluid].color; g.fillRect(bL, bB - lvl, bR - bL, lvl);
      g.strokeStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.moveTo(bL, bT); g.lineTo(bL, bB); g.lineTo(bR, bB); g.lineTo(bR, bT); g.stroke();
      g.lineWidth = 1; g.strokeStyle = c.muted;
      for (let ml = 500; ml < cap; ml += 500) { const y = bB - (ml / cap) * (bB - bT); g.beginPath(); g.moveTo(bR - 10, y); g.lineTo(bR, y); g.stroke(); label(g, ml + "", bR - 12, y + 4, c.muted, 10, "right"); }
      if (st.overflowMl > 0.5 && !K.reduced) { g.strokeStyle = FLUIDS[S.fluid].color; g.lineWidth = 3; g.beginPath(); g.moveTo(tankR + 30, surf + 12); g.lineTo(tankR + 32, bB - lvl); g.stroke(); }
      label(g, fmt(st.overflowMl, 0) + " mL overflow", (bL + bR) / 2, bB - lvl - 6 > bT ? bT - 6 : bT - 6, c.text, 12, "center");
      label(g, "weighs " + fmt(st.overflowWeight, 2) + " N", (bL + bR) / 2, bT - 22, "#16a34a", 12, "center");
      // spring scale
      const hookY = blockTop - 6, topY = 14;
      g.strokeStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx - 40, topY); g.lineTo(cx + 40, topY); g.stroke();
      const bodyH = 46, bodyY = topY + 6;
      g.fillStyle = c.panel; g.fillRect(cx - 34, bodyY, 68, bodyH); g.strokeRect(cx - 34, bodyY, 68, bodyH);
      label(g, fmt(st.apparent, 2) + " N", cx, bodyY + 20, c.text, 14, "center");
      label(g, "spring scale", cx, bodyY + 38, c.muted, 10, "center");
      const sy0 = bodyY + bodyH, sy1 = hookY;
      if (st.slack) {
        g.strokeStyle = c.muted; g.setLineDash([3, 4]);
        g.beginPath(); g.moveTo(cx, sy0); g.quadraticCurveTo(cx + 18, (sy0 + sy1) / 2, cx, sy1); g.stroke(); g.setLineDash([]);
        label(g, "string slack: floating", cx + 22, (sy0 + sy1) / 2, c.muted, 11);
      } else {
        const coils = 8, amp = 7;
        g.strokeStyle = c.text; g.beginPath(); g.moveTo(cx, sy0);
        for (let i = 1; i <= coils * 2; i++) g.lineTo(cx + (i % 2 ? amp : -amp), sy0 + (sy1 - sy0) * i / (coils * 2 + 1));
        g.lineTo(cx, sy1); g.stroke();
      }
      g.beginPath(); g.moveTo(cx, sy1); g.lineTo(cx, blockTop); g.stroke();
      // forces on the block
      const scaleN = (side * 1.3) / Math.max(1, st.weight, st.Fb);
      const mid = blockTop + side / 2;
      arrow(g, cx - side / 2 - 14, mid, cx - side / 2 - 14, mid + st.weight * scaleN, "#dc2626", 3, 9);
      label(g, "W " + fmt(st.weight, 2) + " N", cx - side / 2 - 20, mid + 14, "#dc2626", 12, "right");
      if (st.Fb > 0.005) {
        arrow(g, cx + side / 2 + 14, mid, cx + side / 2 + 14, mid - st.Fb * scaleN, "#16a34a", 3, 9);
        label(g, "Fb " + fmt(st.Fb, 2) + " N", cx + side / 2 + 20, mid - 4, "#16a34a", 12);
      }
      label(g, FLUIDS[S.fluid].name + " · " + FLUIDS[S.fluid].rho + " kg/m³", tankL + 6, tankB - 8, c.text, 12);
    }

    const out = K.readouts([["W", "Weight W = mg"], ["Fb", "Buoyant force"], ["app", "Apparent weight"], ["sub", "Fraction under"], ["rho", "Object density"], ["m", "Mass"], ["ov", "Overflow"], ["fate", "Sinks or floats?"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("W", fmt(st.weight, 2) + " N");
      out.set("Fb", fmt(st.Fb, 2) + " N");
      out.set("app", fmt(st.apparent, 2) + " N");
      out.set("sub", fmt(st.subFrac * 100, 1) + "%");
      out.set("rho", fmt(st.rhoObj, 0) + " kg/m³");
      out.set("m", fmt(st.mass * 1000, 0) + " g");
      out.set("ov", fmt(st.overflowMl, 0) + " mL = " + fmt(st.overflowWeight, 2) + " N");
      out.set("fate", Math.abs(st.rhoObj - st.rhoFluid) < 0.5 ? "hovers (neutral)" : st.floats ? `floats, ${fmt(st.floatFrac * 100, 1)}% under` : "sinks");
      massS.el.style.display = S.obj === "custom" ? "" : "none";
    }
    const refresh = () => { draw(); update(); };

    const objSel = K.select({ label: "Object", options: Object.entries(MATERIALS).map(([k, m]) => [k, m.rho ? `${m.name} (${m.rho} kg/m³)` : m.name]), value: S.obj, onChange: (v) => { S.obj = v; refresh(); } });
    const fluSel = K.select({ label: "Fluid in the tank", options: Object.entries(FLUIDS).map(([k, f]) => [k, `${f.name} (${f.rho} kg/m³)`]), value: S.fluid, onChange: (v) => { S.fluid = v; refresh(); } });
    const vS = K.slider({ label: "Block volume", min: 100, max: 2000, step: 10, value: S.V, fmt: (v) => v + " cm³", onInput: (v) => { S.V = v; refresh(); } });
    const massS = K.slider({ label: "Custom block mass", min: 10, max: 3000, step: 10, value: S.mass, fmt: (v) => v + " g", onInput: (v) => { S.mass = v; refresh(); } });
    const lS = K.slider({ label: "Lower the block", min: 0, max: 120, step: 1, value: 0, fmt: (v) => (v === 0 ? "just touching" : v >= 100 ? "fully under" + (v > 100 ? " (deeper)" : "") : v + "% of its height"), onInput: (v) => { S.lower = v / 100; refresh(); } });

    K.pointer(view.cv, {
      down(x, y) { const Gm = geo(), st = model.snapshot(S); const top = Gm.surf + (st.floating ? st.floatFrac : S.lower) * Gm.side - Gm.side; return Math.abs(x - Gm.cx) < Gm.side / 2 + 10 && y > top - 30 && y < top + Gm.side + 10; },
      move(x, y, e, active) {
        if (!active) return;
        const Gm = geo();
        S.lower = clamp(Math.round(((y + Gm.side / 2 - Gm.surf) / Gm.side) * 100), 0, 120) / 100;
        lS.set(Math.round(S.lower * 100)); refresh();
      },
      up() { K.changed(); },
    });
    const btn = (t, dv) => K.button(t, () => { S.lower = clamp(Math.round(S.lower * 100 + dv), 0, 120) / 100; lS.set(Math.round(S.lower * 100)); refresh(); K.changed(); });

    K.layout(
      [view.el, h("div", { class: K.P + "btns" }, btn("Raise ▲", -10), btn("Lower ▼", 10), K.button("Lift out", () => { S.lower = 0; lS.set(0); refresh(); K.changed(); }))],
      [K.heading("Object"), objSel.el, vS.el, massS.el, K.heading("Fluid"), fluSel.el, lS.el, out.el,
        h("p", { class: K.P + "note", text: "g = 9.8 N/kg. 1 mL = 1 cm³. The tank starts full to the spout, so the overflow equals the volume under the surface." })]
    );
    refresh();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Make a block **float** with almost exactly **half** of it under the surface.",
      check: (s) => s.floating && Math.abs(s.subFrac - 0.5) < 0.03,
      hint: "The fraction under is $\\rho_{\\text{object}} / \\rho_{\\text{fluid}}$. Pine wood ($500\\ \\text{kg/m}^3$) in fresh water gives $0.5$. Lower it until the string goes slack." },
    { text: "Find a fluid that a **steel** block floats on, and let it float.",
      check: (s) => s.obj === "steel" && s.floating,
      hint: "Steel is $7850\\ \\text{kg/m}^3$, so you need a liquid denser than that. Only one in the list is." },
    { text: "Fully submerge a block so that the buoyant force is **9.8 N**.",
      check: (s) => s.subFrac >= 0.999 && Math.abs(s.Fb - 9.8) < 0.05,
      hint: "$F_b = \\rho V g$. One litre ($1000\\ \\text{cm}^3$) of fresh water weighs $1000 \\times 0.001 \\times 9.8 = 9.8$ N. Use a sinker so it goes all the way under." },
    { text: "Float **ice** in **sea water** and see how much of the iceberg hides below the surface.",
      check: (s) => s.obj === "ice" && s.fluid === "sea" && s.floating,
      hint: "Choose Ice and Sea water, then lower the block until the string goes slack. About $917/1025 \\approx 89\\%$ is under." },
    { text: "Build a **custom** block that **hovers** fully under the surface of **oil** (neutral buoyancy).",
      check: (s) => s.obj === "custom" && s.fluid === "oil" && Math.abs(s.rhoObj - 900) <= 5 && s.subFrac >= 0.999,
      hint: "Its density $m/V$ must equal the oil's, $900\\ \\text{kg/m}^3 = 0.9\\ \\text{g/cm}^3$. For example 900 g with 1000 cm³, then lower it fully." },
  ],

  quiz(r) {
    const out = [];
    const flu = [["fresh water", 1000], ["sea water", 1025], ["oil", 900], ["honey", 1420]];
    // 1. buoyant force on a fully submerged block
    const [fn1, rf1] = r.pick(flu), V1 = r.pick([100, 200, 250, 400, 500, 750, 800, 1000, 1500]);
    const F1 = model.buoyantForce(rf1, V1 * 1e-6);
    out.push(numP({
      q: `A ${V1} cm³ stone is completely under the surface of ${fn1} (density ${rf1} kg/m³). What is the buoyant force on it, in newtons to 2 decimal places? Use $g = 9.8$ N/kg.`,
      value: round(F1, 2), tol: 0.01, unit: "N",
      hints: ["$F_b = \\rho_{\\text{fluid}} V g$, with $V$ in cubic metres.", `$${V1}\\ \\text{cm}^3 = ${fmt(V1 * 1e-6, 6)}\\ \\text{m}^3$`],
      steps: [`$F_b = ${rf1} \\times ${fmt(V1 * 1e-6, 6)} \\times 9.8 = ${fmt(F1, 3)} \\approx ${fmt(round(F1, 2), 2)}$ N`],
      data: { rho: rf1, V: V1 },
    }));
    // 2. apparent weight in water
    const [mn, rm] = r.pick([["aluminium", 2700], ["steel", 7850], ["copper", 8960], ["lead", 11340]]);
    const V2 = r.pick([100, 200, 250, 500]);
    const m2 = rm * V2 * 1e-6, W2 = m2 * G, Fb2 = 1000 * V2 * 1e-6 * G;
    out.push(numP({
      q: `A ${V2} cm³ block of ${mn} (density ${rm} kg/m³) hangs from a spring scale, fully under fresh water. What does the scale read, in newtons to 2 decimal places? ($g = 9.8$ N/kg)`,
      value: round(W2 - Fb2, 2), tol: 0.01, unit: "N",
      hints: ["Apparent weight = weight − buoyant force.", `Mass $= ${rm} \\times ${fmt(V2 * 1e-6, 6)} = ${fmt(m2, 4)}$ kg.`],
      steps: [`$W = ${fmt(m2, 4)} \\times 9.8 = ${fmt(W2, 3)}$ N`, `$F_b = 1000 \\times ${fmt(V2 * 1e-6, 6)} \\times 9.8 = ${fmt(Fb2, 3)}$ N`, `Scale reading $= ${fmt(W2, 3)} - ${fmt(Fb2, 3)} \\approx ${fmt(round(W2 - Fb2, 2), 2)}$ N`],
      data: { rho: rm, V: V2 },
    }));
    // 3. fraction submerged
    const [on, ro] = r.pick([["pine wood", 500], ["cork", 240], ["ice", 917], ["polyethylene plastic", 950], ["oak", 750]]);
    const [fn3, rf3] = r.pick([["fresh water", 1000], ["sea water", 1025], ["honey", 1420]]);
    const pct = 100 * ro / rf3;
    out.push(numP({
      q: `A block of ${on} (density ${ro} kg/m³) floats in ${fn3} (density ${rf3} kg/m³). What percentage of its volume is under the surface, to the nearest whole percent?`,
      value: Math.round(pct), tol: 1, unit: "%",
      hints: ["A floating object sinks until it displaces its own weight of fluid.", "Fraction under $= \\rho_{\\text{object}} / \\rho_{\\text{fluid}}$."],
      steps: [`$\\dfrac{${ro}}{${rf3}} = ${fmt(ro / rf3, 4)} \\approx ${Math.round(pct)}\\%$`],
      data: { rhoObj: ro, rhoFluid: rf3 },
    }));
    // 4. conceptual choice
    const v = r.int(0, 2);
    if (v === 0) {
      out.push(choiceP(r, { q: "Which of these would **float** on mercury (density 13 534 kg/m³)?",
        correct: "a steel bolt", wrong: ["a gold ring (19 300 kg/m³)", "a platinum coin (21 450 kg/m³)", "nothing at all can float on a liquid metal"],
        hints: ["Compare each density with 13 534 kg/m³."], steps: ["Steel (about 7850 kg/m³) is less dense than mercury, so it floats; gold and platinum are denser and sink."], data: { variant: "mercury" } }));
    } else if (v === 1) {
      out.push(choiceP(r, { q: "The same fully submerged block is moved from fresh water into honey. The buoyant force on it…",
        correct: "increases", wrong: ["decreases", "stays the same", "becomes zero"],
        hints: ["$F_b = \\rho_{\\text{fluid}} V g$; which quantity changed?"], steps: ["Honey is denser than water, and the displaced volume is the same, so the displaced fluid weighs more: the buoyant force increases."], data: { variant: "honey" } }));
    } else {
      out.push(choiceP(r, { q: "A ship sails from a river (fresh water) into the sea (salt water). The ship will…",
        correct: "float a little higher", wrong: ["sink a little lower", "float at exactly the same level", "sink completely"],
        hints: ["The ship's weight is unchanged, so it must still displace the same weight of water."], steps: ["Sea water is denser, so a smaller volume of it has the same weight: the ship floats a little higher."], data: { variant: "ship" } }));
    }
    // 5. floating object displaces its own mass
    const m5 = r.pick([120, 250, 300, 450, 600, 800]);
    out.push(numP({
      q: `A toy boat of mass ${m5} g floats in a tank of fresh water that was full to the brim. How many millilitres of water spill out?`,
      value: m5, tol: 0, unit: "mL",
      hints: ["A floating object displaces its own weight of fluid.", "1 mL of fresh water has a mass of 1 g."],
      steps: [`The boat displaces ${m5} g of water, and ${m5} g of fresh water takes up ${m5} mL.`],
      data: { m: m5 },
    }));
    return out;
  },
};
