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

/* =========================== electric-field: pure model =========================== */
const KC = 8.99e9;     // Coulomb constant (N·m²/C²)
const UC = 1e-6;       // one microcoulomb
const WORLD_W = 1;     // the view is 1 m wide
const TEST_Q = 1e-6;   // test charge +1 μC

export const model = {
  K: KC, UC, TEST_Q, WORLD_W,
  // Size of the force between two point charges (C) r metres apart.
  force: (q1, q2, r) => KC * Math.abs(q1 * q2) / (r * r),
  // Field of a single point charge at distance r (N/C, magnitude).
  pointField: (q, r) => KC * Math.abs(q) / (r * r),
  // Superposed field at (x, y) from charges [{x, y, q}] (metres, coulombs). Returns components in N/C.
  field(charges, x, y) {
    let Ex = 0, Ey = 0;
    for (const c of charges) {
      const dx = x - c.x, dy = y - c.y, r2 = dx * dx + dy * dy;
      if (r2 < 1e-12) continue;
      const k = KC * c.q / (r2 * Math.sqrt(r2));
      Ex += k * dx; Ey += k * dy;
    }
    return { Ex, Ey, E: Math.hypot(Ex, Ey) };
  },
  // Electric potential (V) at (x, y): sum of k q / r.
  potential(charges, x, y) {
    let V = 0;
    for (const c of charges) { const r = Math.hypot(x - c.x, y - c.y); if (r > 1e-9) V += KC * c.q / r; }
    return V;
  },
  // Force (N) on a test charge q at (x, y).
  forceOn(charges, q, x, y) { const f = model.field(charges, x, y); return { Fx: q * f.Ex, Fy: q * f.Ey, F: Math.abs(q) * f.E }; },
  // Trace a field line from (x, y) by midpoint (RK2) steps of fixed length ds along E (dir = +1) or against it (−1).
  traceLine(charges, x, y, ds, maxSteps, dir = 1, bounds = null) {
    const pts = [[x, y]];
    for (let i = 0; i < maxSteps; i++) {
      const f1 = model.field(charges, x, y); if (f1.E === 0) break;
      const mx = x + dir * 0.5 * ds * f1.Ex / f1.E, my = y + dir * 0.5 * ds * f1.Ey / f1.E;
      const f2 = model.field(charges, mx, my); if (f2.E === 0) break;
      x += dir * ds * f2.Ex / f2.E; y += dir * ds * f2.Ey / f2.E;
      pts.push([x, y]);
      if (bounds && (x < bounds[0] || x > bounds[1] || y < bounds[2] || y > bounds[3])) break;
      let hit = false;
      for (const c of charges) if (Math.hypot(x - c.x, y - c.y) < ds * 1.2) { hit = true; break; }
      if (hit) break;
    }
    return pts;
  },
  // Field and potential of the nearest charge alone (used to judge "nearly zero").
  nearest(charges, x, y) {
    let best = null, bd = Infinity;
    for (const c of charges) { const d = Math.hypot(x - c.x, y - c.y); if (d < bd) { bd = d; best = c; } }
    if (!best || bd < 1e-9) return { E: Infinity, V: Infinity, r: bd };
    return { E: KC * Math.abs(best.q) / (bd * bd), V: KC * Math.abs(best.q) / bd, r: bd };
  },
  // State keeps charges in μC and metres.
  initialState: () => ({ charges: [{ x: 0.5, y: 0.3, q: 2 }], sel: 0, probe: { x: 0.8, y: 0.3 }, vectors: true, lines: true, colour: true, height: 0.6 }),
  snapshot(S) {
    const cs = S.charges.map((c) => ({ x: c.x, y: c.y, q: c.q * UC }));
    const f = model.field(cs, S.probe.x, S.probe.y), V = model.potential(cs, S.probe.x, S.probe.y), n = model.nearest(cs, S.probe.x, S.probe.y);
    const F = model.forceOn(cs, TEST_Q, S.probe.x, S.probe.y);
    return { charges: S.charges.map((c) => ({ x: c.x, y: c.y, q: c.q })), count: S.charges.length, netCharge: S.charges.reduce((a, c) => a + c.q, 0),
      probe: { x: S.probe.x, y: S.probe.y }, probeE: f.E, probeEx: f.Ex, probeEy: f.Ey, probeV: V, probeF: F.F, nearestE: n.E, nearestV: n.V, nearestR: n.r,
      vectors: S.vectors, lines: S.lines, colour: S.colour };
  },
};

/* =========================== electric-field: sim =========================== */
const ID = "electric-field";
const MAXQ = 4;
// Short scientific notation for canvas/readouts: 2.25 × 10⁵
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function sci(x, d = 3) {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e < 4) return fmt(x, Math.max(0, d - 1 - e));
  const m = x / 10 ** e;
  return `${fmt(m, d - 1)} × 10${String(e).split("").map((ch) => SUP[ch]).join("")}`;
}
// Markup scientific notation for quiz text: 2.25 \times 10^{5}
function sciTex(x, d = 3) {
  if (x === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e < 4) return fmt(x, Math.max(0, d - 1 - e));
  return `${fmt(x / 10 ** e, d - 1)} \\times 10^{${e}}`;
}
const sig = (x, n = 3) => (x === 0 ? 0 : Number(x.toPrecision(n)));

export default {
  id: ID,
  title: "Electric field lab",
  area: "science",
  category: "physics",
  grades: ["9", "10", "11", "12", "college"],
  icon: "⚡",
  desc: "Place and drag up to four point charges and explore the field vectors, field lines, equipotentials and Coulomb forces they create.",
  topics: ["electric field", "electric charge", "coulomb", "coulomb's law", "electrostatics", "potential", "voltage", "field lines", "superposition", "static electricity", "force"],
  lesson: `# What to try
Add positive and negative charges (up to four) and drag them around. Tap a charge to select it, then change its size or use the arrow keys to nudge it. The arrows show the **field** at many points; the curves are **field lines**; the background colour shows the **potential** (warm = positive, cool = negative).

Drag the small **test charge** (+1 μC) to read the field, the potential and the force it feels. Try a pair of opposite charges (a **dipole**), then two charges of the same sign. Can you find a spot where the field cancels out completely?

# The physics
Charges push and pull each other with a force given by **Coulomb's law**:
$F = k\\dfrac{|q_1 q_2|}{r^2}$, with $k = 8.99 \\times 10^{9}\\ \\text{N}\\cdot\\text{m}^2/\\text{C}^2$
Like charges repel and opposite charges attract. Doubling the distance cuts the force to a quarter.

The **electric field** $\\vec{E}$ is the force per coulomb that a small positive test charge would feel, so a single charge makes a field of size $E = \\dfrac{k|q|}{r^2}$ pointing away from $+$ and toward $-$. With several charges, the fields simply add as vectors (**superposition**). Field lines start on positive charges and end on negative ones; they are crowded where the field is strong and never cross.

The **potential** $V = \\sum \\dfrac{kq}{r}$ is a number, not a vector, measured in volts. Lines of equal potential (equipotentials) always cross field lines at right angles. Halfway between equal and opposite charges the potential is zero, yet the field there is strong.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    let drag = null;      // { kind: "charge", i } | { kind: "probe" }
    let pending = 0;

    const view = K.canvas({ aspect: 0.6, minH: 260, maxH: 620, label: "Electric field around point charges", draw: () => draw() });
    view.cv.tabIndex = 0;
    const s = () => view.w / WORLD_W;            // px per metre
    const worldH = () => view.h / s();
    const toPx = (x, y) => [x * s(), y * s()];
    const cs = () => S.charges.map((c) => ({ x: c.x, y: c.y, q: c.q * UC }));

    function schedule() {
      // coalesce redraws while dragging
      if (pending) return;
      if (typeof requestAnimationFrame === "undefined") { draw(); update(); return; }
      pending = requestAnimationFrame(() => { pending = 0; draw(); update(); });
    }
    K.cleanup(() => { if (pending) cancelAnimationFrame(pending); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), ch = cs(), sc = s();
      S.height = worldH();
      g.clearRect(0, 0, w, hh);
      // equipotential colouring
      if (S.colour && ch.length) {
        const cell = K.lowEnd ? 14 : 8;
        const Vref = KC * 1 * UC / 0.08; // potential of 1 μC at 8 cm sets the colour scale
        for (let py = 0; py < hh; py += cell) for (let px = 0; px < w; px += cell) {
          const V = model.potential(ch, (px + cell / 2) / sc, (py + cell / 2) / sc);
          const u = clamp(Math.sign(V) * Math.log10(1 + Math.abs(V) / Vref * 9), -1, 1);
          if (Math.abs(u) < 0.01) continue;
          // banded contours make equipotentials visible
          const band = Math.floor(Math.abs(u) * 8) % 2 ? 0.85 : 1;
          g.fillStyle = u > 0 ? `rgba(239,68,68,${0.45 * Math.abs(u) * band})` : `rgba(59,130,246,${0.45 * Math.abs(u) * band})`;
          g.fillRect(px, py, cell, cell);
        }
      }
      // field vectors grid
      if (S.vectors && ch.length) {
        const step = K.lowEnd ? 48 : 36;
        for (let py = step / 2; py < hh; py += step) for (let px = step / 2; px < w; px += step) {
          const f = model.field(ch, px / sc, py / sc);
          if (!f.E) continue;
          const len = clamp(Math.log10(1 + f.E / 2e4) * 9, 3, step * 0.45);
          const ux = f.Ex / f.E, uy = f.Ey / f.E;
          arrow(g, px - ux * len / 2, py - uy * len / 2, px + ux * len / 2, py + uy * len / 2, c.muted, 1.4, 5);
        }
      }
      // field lines
      if (S.lines && ch.length) {
        const pos = ch.filter((q) => q.q > 0), neg = ch.filter((q) => q.q < 0);
        const seeds = pos.length ? pos : neg, dir = pos.length ? 1 : -1;
        const per = K.lowEnd ? 5 : 8, ds = 4 / sc, bounds = [-0.05, WORLD_W + 0.05, -0.05, worldH() + 0.05];
        g.strokeStyle = c.accent; g.lineWidth = 1.5;
        for (const q of seeds) {
          const n = per * Math.round(Math.abs(q.q) / UC);
          for (let k = 0; k < n; k++) {
            const a = (k + 0.5) / n * 2 * Math.PI, r0 = 12 / sc;
            const pts = model.traceLine(ch, q.x + r0 * Math.cos(a), q.y + r0 * Math.sin(a), ds, K.lowEnd ? 300 : 600, dir, bounds);
            g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * sc, y * sc) : g.moveTo(x * sc, y * sc))); g.stroke();
            if (pts.length > 20) { const [x1, y1] = pts[10], [x2, y2] = pts[12]; const sgn = dir; arrow(g, x1 * sc, y1 * sc, (x1 + sgn * (x2 - x1)) * sc, (y1 + sgn * (y2 - y1)) * sc, c.accent, 1.5, 7); }
          }
        }
      }
      // charges
      S.charges.forEach((q, i) => {
        const [x, y] = toPx(q.x, q.y), R = 11 + 3 * Math.abs(q.q);
        g.fillStyle = q.q > 0 ? "#dc2626" : "#2563eb"; g.beginPath(); g.arc(x, y, R, 0, 2 * Math.PI); g.fill();
        if (i === S.sel) { g.strokeStyle = c.text; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R + 4, 0, 2 * Math.PI); g.stroke(); }
        label(g, (q.q > 0 ? "+" : "−") + Math.abs(q.q), x, y + 5, "#fff", 13, "center");
      });
      // probe and force arrow
      const st = model.snapshot(S), [px, py] = toPx(S.probe.x, S.probe.y);
      if (st.probeF > 0 && Number.isFinite(st.probeF)) {
        const L = clamp(Math.log10(1 + st.probeF * 50) * 22, 6, 90), ux = st.probeEx / st.probeE, uy = st.probeEy / st.probeE;
        arrow(g, px, py, px + ux * L, py + uy * L, "#16a34a", 3, 10);
      }
      g.fillStyle = "#facc15"; g.strokeStyle = c.text; g.lineWidth = 1.5;
      g.beginPath(); g.arc(px, py, 7, 0, 2 * Math.PI); g.fill(); g.stroke();
      label(g, "test +1 μC", px + 10, py - 10, c.text, 11);
      // scale bar
      g.fillStyle = c.text; g.fillRect(10, hh - 14, 0.1 * sc, 3); label(g, "10 cm", 10, hh - 18, c.muted, 11);
    }

    const out = K.readouts([["E", "Field at test charge"], ["V", "Potential there"], ["F", "Force on +1 μC"], ["n", "Charges"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("E", sci(st.probeE) + " N/C");
      out.set("V", sci(st.probeV) + " V");
      out.set("F", sci(st.probeF) + " N");
      out.set("n", `${st.count} of ${MAXQ}`);
      addP.disabled = S.charges.length >= MAXQ; addN.disabled = S.charges.length >= MAXQ;
      delB.disabled = !S.charges.length;
      const q = S.charges[S.sel];
      selInfo.textContent = q ? `Selected: ${q.q > 0 ? "+" : "−"}${Math.abs(q.q)} μC at (${fmt(q.x * 100, 0)} cm, ${fmt(q.y * 100, 0)} cm)` : "No charge selected";
      for (const [v, b] of Object.entries(magBtns)) b.setAttribute("aria-pressed", String(!!q && Math.abs(q.q) === Number(v)));
    }
    const refresh = () => { draw(); update(); };

    // free spot for a new charge
    function addCharge(sign) {
      if (S.charges.length >= MAXQ) return;
      const spots = [[0.3, 0.3], [0.7, 0.3], [0.5, 0.15], [0.5, 0.45], [0.2, 0.15], [0.8, 0.45]];
      const H = worldH();
      let best = spots[0], bd = -1;
      for (const [x, y0] of spots) {
        const y = y0 * H / 0.6;
        const d = Math.min(...S.charges.map((c) => Math.hypot(c.x - x, c.y - y)), Math.hypot(S.probe.x - x, S.probe.y - y), 9);
        if (d > bd) { bd = d; best = [x, y]; }
      }
      S.charges.push({ x: best[0], y: best[1], q: sign });
      S.sel = S.charges.length - 1;
      refresh(); K.changed();
    }
    const addP = K.button("Add + charge", () => addCharge(1));
    const addN = K.button("Add − charge", () => addCharge(-1));
    const delB = K.button("Remove selected", () => { if (!S.charges.length) return; S.charges.splice(S.sel, 1); S.sel = Math.max(0, Math.min(S.sel, S.charges.length - 1)); refresh(); K.changed(); });
    const nextB = K.button("Select next", () => { if (S.charges.length) S.sel = (S.sel + 1) % S.charges.length; refresh(); });
    const flipB = K.button("Flip sign", () => { const q = S.charges[S.sel]; if (q) { q.q = -q.q; refresh(); K.changed(); } });
    const magBtns = {};
    const magRow = h("div", { class: K.P + "btns", role: "group", "aria-label": "Charge size" },
      [1, 2, 3].map((v) => (magBtns[v] = K.button(`${v} μC`, () => { const q = S.charges[S.sel]; if (q) { q.q = Math.sign(q.q) * v; refresh(); K.changed(); } }, { "aria-pressed": "false" }))));
    const selInfo = h("p", { class: K.P + "note", "aria-live": "polite" });
    const vecT = K.toggle({ label: "Field vectors", checked: S.vectors, onChange: (v) => { S.vectors = v; refresh(); } });
    const linT = K.toggle({ label: "Field lines", checked: S.lines, onChange: (v) => { S.lines = v; refresh(); } });
    const colT = K.toggle({ label: "Potential colours (equipotentials)", checked: S.colour, onChange: (v) => { S.colour = v; refresh(); } });
    const probeMode = K.toggle({ label: "Arrow keys move the test charge", checked: false, onChange: () => {} });

    K.pointer(view.cv, {
      down(x, y) {
        const pr = toPx(S.probe.x, S.probe.y);
        if (Math.hypot(x - pr[0], y - pr[1]) < 18) { drag = { kind: "probe" }; return true; }
        for (let i = S.charges.length - 1; i >= 0; i--) {
          const [cx, cy] = toPx(S.charges[i].x, S.charges[i].y);
          if (Math.hypot(x - cx, y - cy) < 14 + 3 * Math.abs(S.charges[i].q) + 6) { drag = { kind: "charge", i }; S.sel = i; refresh(); return true; }
        }
        return false;
      },
      move(x, y, e, active) {
        if (!active || !drag) return;
        const wx = clamp(x / s(), 0.01, WORLD_W - 0.01), wy = clamp(y / s(), 0.01, worldH() - 0.01);
        if (drag.kind === "probe") { S.probe.x = wx; S.probe.y = wy; } else if (S.charges[drag.i]) { S.charges[drag.i].x = wx; S.charges[drag.i].y = wy; }
        schedule();
      },
      up() { drag = null; refresh(); K.changed(); },
    });
    K.on(view.cv, "keydown", (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const st = e.shiftKey ? 0.002 : 0.01;
      const tgt = probeMode.get() ? S.probe : S.charges[S.sel];
      if (!tgt) return;
      tgt.x = clamp(tgt.x + d[0] * st, 0.01, WORLD_W - 0.01); tgt.y = clamp(tgt.y + d[1] * st, 0.01, worldH() - 0.01);
      refresh(); K.changed();
    });

    K.layout([view.el, h("p", { class: K.P + "note", text: "Drag charges or the yellow test charge. Focus the picture and use the arrow keys to nudge (hold Shift for tiny steps)." })],
      [K.heading("Charges"), h("div", { class: K.P + "btns" }, addP, addN, delB), h("div", { class: K.P + "btns" }, nextB, flipB), magRow, selInfo,
        K.heading("Show"), vecT.el, linT.el, colT.el, probeMode.el, out.el,
        h("p", { class: K.P + "note", text: "The view is 1 m wide. k = 8.99 × 10⁹ N·m²/C²." })]);
    update();

    return {
      destroy() { K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Make a **dipole**: exactly two charges, equal in size and opposite in sign.",
      check: (s) => s.count === 2 && s.netCharge === 0 && s.charges[0].q !== 0,
      hint: "Add a negative charge next to the positive one and give both the same size." },
    { text: "Find a **null point**: with at least two charges, move the test charge where the field is less than 5% of what the nearest charge alone would make there.",
      check: (s) => s.count >= 2 && s.probeE < 0.05 * s.nearestE,
      hint: "Use two charges of the same sign. The null point lies on the line between them, closer to the smaller charge. Shift + arrow keys give tiny steps." },
    { text: "Make the test charge feel a force of at least **1 N**.",
      check: (s) => s.probeF >= 1,
      hint: "$F = k\\dfrac{q_1q_2}{r^2}$. With a 3 μC charge the test charge must be closer than about 16 cm." },
    { text: "Put the test charge where the **potential is zero** (within 5%) but the **field is not** (over 1000 N/C).",
      check: (s) => s.count >= 2 && Math.abs(s.probeV) < 0.05 * s.nearestV && s.probeE > 1000,
      hint: "Halfway between equal and opposite charges the potentials cancel, but the fields add up." },
  ],

  quiz(r) {
    const out = [];
    // 1. Coulomb force
    const q1 = r.int(1, 5), q2 = r.int(1, 5), rc = r.pick([5, 10, 15, 20, 25, 30]);
    const F = model.force(q1 * UC, q2 * UC, rc / 100);
    out.push(numP({
      q: `Two charges of ${q1} μC and ${q2} μC are ${rc} cm apart. What is the size of the force between them, in newtons to 3 significant figures? ($k = 8.99 \\times 10^{9}\\ \\text{N}\\cdot\\text{m}^2/\\text{C}^2$)`,
      value: sig(F, 3), tol: Number((Math.abs(sig(F, 3)) * 0.005).toPrecision(2)), unit: "N",
      hints: ["Use $F = k\\dfrac{|q_1q_2|}{r^2}$ with charges in coulombs and distance in metres.", `${q1} μC $= ${q1} \\times 10^{-6}$ C and ${rc} cm $= ${rc / 100}$ m.`],
      steps: [`$F = 8.99 \\times 10^{9} \\times \\dfrac{(${q1} \\times 10^{-6})(${q2} \\times 10^{-6})}{${rc / 100}^2} \\approx ${sciTex(F)}$ N`],
      data: { q1: q1 * UC, q2: q2 * UC, r: rc / 100 },
    }));
    // 2. field of a point charge
    const q = r.int(1, 9), rr = r.pick([0.1, 0.2, 0.3, 0.5]);
    const E = model.pointField(q * UC, rr);
    out.push(numP({
      q: `What is the electric field strength ${rr} m from a ${q} μC point charge, in N/C to 3 significant figures?`,
      value: sig(E, 3), tol: Number((sig(E, 3) * 0.005).toPrecision(2)), unit: "N/C",
      hints: ["$E = \\dfrac{k|q|}{r^2}$"],
      steps: [`$E = \\dfrac{8.99 \\times 10^{9} \\times ${q} \\times 10^{-6}}{${rr}^2} \\approx ${sciTex(E)}$ N/C`],
      data: { q: q * UC, r: rr },
    }));
    // 3. superposition on a line: field at the midpoint of two charges
    const a = r.int(1, 4), sameSign = r.chance(), d = r.pick([0.2, 0.4, 0.6]);
    let b = r.int(1, 4);
    if (sameSign && b === a) b = (a % 4) + 1; // equal like charges would cancel exactly
    const qa = a * UC, qb = (sameSign ? b : -b) * UC;
    const mid = model.field([{ x: 0, y: 0, q: qa }, { x: d, y: 0, q: qb }], d / 2, 0);
    out.push(numP({
      q: `A +${a} μC charge sits at $x = 0$ and a ${sameSign ? "+" : "−"}${b} μC charge at $x = ${d}$ m. What is the size of the electric field at the midpoint, in N/C to 3 significant figures?`,
      value: sig(mid.E, 3), tol: Math.max(1, Number((sig(mid.E, 3) * 0.005).toPrecision(2))), unit: "N/C",
      hints: ["Find each charge's field at the midpoint ($r = " + fmt(d / 2, 2) + "$ m), then add them as vectors.",
        sameSign ? "Like charges: their fields point in opposite directions at the midpoint, so subtract." : "Opposite charges: both fields point the same way (toward the negative charge), so add."],
      steps: [`$E_1 = \\dfrac{k(${a} \\times 10^{-6})}{${fmt(d / 2, 2)}^2} \\approx ${sciTex(model.pointField(qa, d / 2))}$, $E_2 = \\dfrac{k(${b} \\times 10^{-6})}{${fmt(d / 2, 2)}^2} \\approx ${sciTex(model.pointField(qb, d / 2))}$ N/C`,
        `Net: $${sameSign ? "|E_1 - E_2|" : "E_1 + E_2"} \\approx ${sciTex(mid.E)}$ N/C`],
      data: { qa, qb, d },
    }));
    // 4. inverse square
    const k = r.pick([2, 3, 4]);
    out.push(choiceP(r, { q: `The distance between two charges is made ${k} times bigger. What happens to the force between them?`,
      correct: `It becomes ${k * k} times smaller`, wrong: [`It becomes ${k} times smaller`, `It becomes ${k * k} times bigger`, `It becomes ${k} times bigger`, "It stays the same"],
      hints: ["Coulomb's law has $r^2$ on the bottom."], steps: [`$F \\propto \\dfrac{1}{r^2}$, so ${k} times the distance gives $\\dfrac{1}{${k * k}}$ of the force.`], data: { k } }));
    // 5. direction / concept
    const v = r.int(0, 1);
    if (v === 0) {
      out.push(choiceP(r, { q: "Which way does the electric field point near an isolated negative charge?",
        correct: "toward the charge", wrong: ["away from the charge", "in circles around the charge", "there is no field"],
        hints: ["The field shows the push on a small positive test charge."], steps: ["A positive test charge is attracted to a negative charge, so the field points toward it."], data: { variant: "neg" } }));
    } else {
      out.push(choiceP(r, { q: "Halfway between a +2 μC and a −2 μC charge, which statement is true?",
        correct: "the potential is zero but the field is not", wrong: ["the field is zero but the potential is not", "both the field and potential are zero", "the field points toward the positive charge"],
        hints: ["Potential is a scalar (signs cancel); field is a vector (directions matter)."], steps: ["$V = kq/r + k(-q)/r = 0$, but both fields point toward the negative charge, so they add."], data: { variant: "dipole" } }));
    }
    return out;
  },
};
