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

/* =========================== springs: pure model =========================== */
const TAU2 = 2 * Math.PI;
const WORLDS = { earth: ["Earth", 9.81], moon: ["Moon", 1.62], jupiter: ["Jupiter", 24.79] };
const MAX_X = 1.2; // m of stretch before the mass rests on the floor

export const model = {
  WORLDS, MAX_X,
  hooke: (k, x) => k * x,                       // size of the spring force for stretch x
  restStretch: (m, g, k) => m * g / k,           // equilibrium: k x = m g
  period: (m, k) => TAU2 * Math.sqrt(m / k),     // independent of g
  kForPeriod: (T, m) => m * (TAU2 / T) ** 2,
  kFromStretch: (m, g, x) => m * g / x,
  // x = stretch below the natural length (down is positive); b = damping (kg/s).
  accel: (x, v, m, k, g, b = 0) => g - (k / m) * x - (b / m) * v,
  step(s, dt, m, k, g, b = 0) {
    const f = (x, v) => [v, model.accel(x, v, m, k, g, b)];
    const [a1, b1] = f(s.x, s.v), [a2, b2] = f(s.x + a1 * dt / 2, s.v + b1 * dt / 2);
    const [a3, b3] = f(s.x + a2 * dt / 2, s.v + b2 * dt / 2), [a4, b4] = f(s.x + a3 * dt, s.v + b3 * dt);
    return { x: s.x + dt / 6 * (a1 + 2 * a2 + 2 * a3 + a4), v: s.v + dt / 6 * (b1 + 2 * b2 + 2 * b3 + b4) };
  },
  // Elastic + gravitational (zero at natural length) + kinetic energy.
  energy: (s, m, k, g) => { const el = 0.5 * k * s.x * s.x, gp = -m * g * s.x, ke = 0.5 * m * s.v * s.v; return { el, gp, ke, total: el + gp + ke }; },
  // Numerically measured period: time between successive downward crossings of equilibrium.
  simulatePeriod(m, k, g, x0, dt = 1e-3) {
    const xe = model.restStretch(m, g, k);
    let s = { x: x0, v: 0 }, t = 0; const cr = [];
    for (let i = 0; i < 2e6 && cr.length < 3; i++) {
      const n = model.step(s, dt, m, k, g, 0);
      if (s.x < xe && n.x >= xe) cr.push(t + dt * (xe - s.x) / (n.x - s.x));
      s = n; t += dt;
    }
    return cr[2] - cr[1];
  },
};

/* =========================== springs: sim =========================== */
const MASSES = [["0.05", "50 g"], ["0.1", "100 g"], ["0.2", "200 g"], ["0.25", "250 g"], ["0.5", "500 g"], ["1", "1 kg"], ["custom", "Custom mass"]];
export default {
  id: "springs",
  title: "Springs & Hooke's law",
  area: "science",
  category: "physics",
  grades: ["7", "8", "9", "10", "11", "12", "college"],
  icon: "🪀",
  desc: "Hang masses on a spring, measure the stretch, and time the bounce to explore Hooke's law and oscillation.",
  lesson: `# What to explore
Pick a mass and watch the spring stretch. Use the ruler (in centimetres) to measure **how far it stretches** once it settles; turn up the damping to make it settle faster. Then change the **spring constant** $k$ and try again.

Pull the mass down (drag it, or use the nudge buttons) and let go to make it **bounce**. Time the bounce with the measured-period readout. Does a heavier mass bounce faster or slower? Does the bounce change on the Moon?

# The science
A spring pulls back harder the more you stretch it. **Hooke's law** says the force is proportional to the stretch:
$F = kx$
where $k$ is the spring constant in newtons per metre (N/m). A stiff spring has a big $k$.

A hanging mass comes to rest where the spring's pull balances its weight: $kx = mg$, so the resting stretch is $x = \\dfrac{mg}{k}$. Double the mass and the stretch doubles.

When it bounces, the mass moves in **simple harmonic motion** with period $T = 2\\pi\\sqrt{\\dfrac{m}{k}}$. Gravity is not in that formula: on the Moon the spring stretches less, but the bounce takes exactly as long. During the bounce, energy swaps between the spring (elastic), height (gravitational) and motion (kinetic); damping turns it into heat.`,

  mount(root, ctx) {
    const K = makeKit("springs", root, ctx);
    const S = { m: 0.25, mSel: "0.25", custom: 0.3, k: 25, world: "earth", g: 9.81, b: 0, x: 0, v: 0, t: 0,
      cross: [], measured: null, start: 0, swing: 0, swingWin: 0, floor: false, dragging: false, byWorld: {} };
    const xe = () => model.restStretch(S.m, S.g, S.k);
    const key = () => `${S.m}|${S.k}`;
    const settleAt = (x) => { S.x = clamp(x, -0.3, MAX_X); S.v = 0; S.t = 0; S.cross = []; S.measured = null; S.start = Math.abs(S.x - xe()); S.swing = S.start; S.swingWin = 0; S.floor = false; };

    const view = K.canvas({ aspect: 0.85, minH: 320, maxH: 640, label: "A mass hanging from a spring next to a ruler", draw: () => draw() });
    const geo = () => { const top = 24, natural = 70, sc = (view.h - top - natural - 40) / (MAX_X + 0.06); return { top, natural, sc, cx: view.w * 0.42 }; };
    const blockH = () => 18 + 26 * Math.cbrt(S.m);

    function advance(dt) {
      const sub = Math.max(4, Math.ceil(dt / 0.002)), hs = dt / sub, e = xe();
      for (let i = 0; i < sub; i++) {
        const n = model.step(S, hs, S.m, S.k, S.g, S.b);
        if (n.x >= MAX_X) { n.x = MAX_X; n.v = Math.min(0, n.v); S.floor = true; }
        if (S.x < e && n.x >= e) {
          const tc = S.t + hs * (e - S.x) / (n.x - S.x);
          S.cross.push(tc); if (S.cross.length > 3) S.cross.shift();
          if (S.cross.length >= 2 && !S.floor) { S.measured = S.cross[S.cross.length - 1] - S.cross[S.cross.length - 2]; S.byWorld[S.world] = { key: key(), T: S.measured }; }
          S.swing = S.swingWin; S.swingWin = 0;
        }
        S.x = n.x; S.v = n.v; S.t += hs;
        S.swingWin = Math.max(S.swingWin, Math.abs(S.x - e));
      }
      if (S.cross.length === 0) S.swing = Math.max(S.swingWin, S.start);
    }
    const loop = K.loop((dt) => { if (!S.dragging) advance(dt); draw(); update(); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), { top, natural, sc, cx } = geo();
      g.clearRect(0, 0, w, hh);
      g.fillStyle = c.muted; g.fillRect(cx - 60, top - 8, 120, 8);
      const yNat = top + natural, yEnd = yNat + S.x * sc, bh = blockH();
      // ruler: 0 at the natural length
      const rx = Math.min(w - 54, cx + 90);
      g.fillStyle = c.panel; g.fillRect(rx, yNat - 0.3 * sc - 6, 40, (MAX_X + 0.3) * sc + 12);
      g.strokeStyle = c.line; g.strokeRect(rx, yNat - 0.3 * sc - 6, 40, (MAX_X + 0.3) * sc + 12);
      g.strokeStyle = c.muted; g.lineWidth = 1;
      for (let cm = -30; cm <= MAX_X * 100; cm += 2) {
        const y = yNat + cm / 100 * sc, big = cm % 10 === 0;
        if (!big && sc < 150 && cm % 5) continue;
        g.beginPath(); g.moveTo(rx, y); g.lineTo(rx + (big ? 12 : 6), y); g.stroke();
        if (big) label(g, String(cm), rx + 15, y + 4, c.muted, 10);
      }
      label(g, "cm", rx + 20, yNat - 0.3 * sc - 10, c.muted, 10, "center");
      // reference lines
      g.setLineDash([5, 5]); g.lineWidth = 1;
      g.strokeStyle = c.muted; g.beginPath(); g.moveTo(8, yNat); g.lineTo(rx, yNat); g.stroke();
      label(g, "natural length", 8, yNat - 4, c.muted, 10);
      if (xe() <= MAX_X) { g.strokeStyle = "#16a34a"; const ye = yNat + xe() * sc; g.beginPath(); g.moveTo(8, ye); g.lineTo(rx, ye); g.stroke(); label(g, "rest position", 8, ye + 12, "#16a34a", 10); }
      g.setLineDash([]);
      // floor
      const yFloor = yNat + MAX_X * sc + bh;
      g.fillStyle = c.line; g.fillRect(cx - 70, yFloor, 140, 4);
      // spring coil (fixed number of turns so it visibly thins when stretched)
      const coils = 14, L = yEnd - top, lead = Math.min(12, Math.max(2, L * 0.08)), amp = 14 + 4 * Math.sqrt(S.k / 25);
      g.strokeStyle = c.text; g.lineWidth = 1.5 + S.k / 50; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx, top + lead);
      for (let i = 1; i <= coils * 2; i++) { const y = top + lead + (L - 2 * lead) * i / (coils * 2); g.lineTo(cx + (i === coils * 2 ? 0 : (i % 2 ? amp : -amp)), y); }
      g.lineTo(cx, yEnd); g.stroke();
      // mass block
      g.fillStyle = c.accent; g.fillRect(cx - bh * 0.7, yEnd, bh * 1.4, bh);
      g.strokeStyle = c.text; g.lineWidth = 1.5; g.strokeRect(cx - bh * 0.7, yEnd, bh * 1.4, bh);
      label(g, S.m >= 1 ? fmt(S.m, 2) + " kg" : Math.round(S.m * 1000) + " g", cx, yEnd + bh / 2, c.panel, 12, "center", "middle");
      // pointer to the ruler
      g.strokeStyle = c.accent; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + bh * 0.7, yEnd); g.lineTo(rx, yEnd); g.stroke();
      // force arrows (spring up, weight down), scaled
      const fs = 30 / Math.max(1, S.m * S.g);
      arrow(g, cx - bh * 0.7 - 14, yEnd + bh / 2, cx - bh * 0.7 - 14, yEnd + bh / 2 - Math.min(140, S.k * Math.max(0, S.x) * fs), "#2563eb", 3, 9);
      arrow(g, cx + bh * 0.7 + 14, yEnd + bh / 2, cx + bh * 0.7 + 14, yEnd + bh / 2 + Math.min(140, S.m * S.g * fs), "#dc2626", 3, 9);
      if (S.floor) label(g, "Resting on the floor — spring too weak!", cx, yFloor + 18, "#dc2626", 12, "center");
      // energy bars
      const e = model.energy(S, S.m, S.k, S.g), base = model.energy({ x: xe(), v: 0 }, S.m, S.k, S.g).total;
      const items = [["Kinetic", e.ke, "#16a34a"], ["Spring+height", e.total - e.ke - base, "#2563eb"]];
      const ref = Math.max(0.02, model.energy({ x: xe() + Math.max(S.start, 0.02), v: 0 }, S.m, S.k, S.g).total - base);
      if (cx - 150 > 30) items.forEach(([n, v, col], i) => {
        const x0 = 8, y0 = 16 + i * 14, wd = Math.min(90, cx - 150);
        g.fillStyle = c.line; g.fillRect(x0 + 74, y0 - 8, wd, 9);
        g.fillStyle = col; g.fillRect(x0 + 74, y0 - 8, clamp(v / ref, 0, 1.2) * wd, 9);
        label(g, n, x0, y0, c.muted, 10);
      });
    }

    const out = K.readouts([["x", "Stretch now"], ["xe", "Stretch at rest"], ["F", "Spring force"], ["T0", "Formula period"], ["Tm", "Measured period"], ["W", "Weight"]]);
    function update() {
      out.set("x", fmt(S.x * 100, 1) + " cm");
      out.set("xe", fmt(xe() * 100, 1) + " cm");
      out.set("F", fmt(model.hooke(S.k, Math.max(0, S.x)), 2) + " N");
      out.set("T0", fmt(model.period(S.m, S.k), 2) + " s");
      out.set("Tm", S.measured ? fmt(S.measured, 2) + " s" : (Math.abs(S.x - xe()) < 0.002 && Math.abs(S.v) < 0.01 ? "at rest" : "bouncing…"));
      out.set("W", fmt(S.m * S.g, 2) + " N");
    }
    const refresh = () => { draw(); update(); };

    K.pointer(view.cv, {
      down(x, y) { const { natural, top, sc, cx } = geo(), yEnd = top + natural + S.x * sc, bh = blockH(); if (Math.abs(x - cx) > bh + 20 || y < yEnd - 20 || y > yEnd + bh + 20) return false; S.dragging = true; S.grab = y - yEnd; return true; },
      move(x, y, e, active) { if (!active) return; const { natural, top, sc } = geo(); settleAt((y - S.grab - top - natural) / sc); refresh(); },
      up() { S.dragging = false; S.start = Math.abs(S.x - xe()); K.changed(); },
    });

    const reworld = () => { S.cross = []; S.measured = null; };
    const custom = K.slider({ label: "Custom mass", min: 0.02, max: 1, step: 0.002, value: S.custom, fmt: (v) => Math.round(v * 1000) + " g", onInput: (v) => { S.custom = v; if (S.mSel === "custom") { S.m = v; reworld(); refresh(); } } });
    custom.el.hidden = true;
    const mass = K.select({ label: "Hanging mass", value: "0.25", options: MASSES, onChange: (v) => { S.mSel = v; S.m = v === "custom" ? S.custom : Number(v); custom.el.hidden = v !== "custom"; reworld(); refresh(); } });
    const kS = K.slider({ label: "Spring constant k", min: 5, max: 100, step: 0.5, value: S.k, fmt: (v) => fmt(v, 1) + " N/m", onInput: (v) => { S.k = v; S.floor = false; reworld(); refresh(); } });
    const damp = K.slider({ label: "Damping", min: 0, max: 2, step: 0.05, value: 0, fmt: (v) => (v ? fmt(v, 2) + " kg/s" : "none"), onInput: (v) => { S.b = v; } });
    const world = K.select({ label: "Where is the lab?", value: "earth", options: Object.entries(WORLDS).map(([id, [n, gv]]) => [id, `${n} (${gv} m/s²)`]), onChange: (v) => { S.world = v; S.g = WORLDS[v][1]; S.floor = false; reworld(); refresh(); } });
    const nudge = (d) => () => { settleAt(S.x + d); refresh(); K.changed(); };
    const restBtn = K.button("Settle at rest", () => { settleAt(xe()); refresh(); K.changed(); });

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { advance(1 / 30); refresh(); }, onReset: () => { settleAt(0); refresh(); } })],
      [K.heading("Spring and mass"), mass.el, custom.el, kS.el, damp.el, world.el,
        K.heading("Pull and release"), h("div", { class: K.P + "btns" }, K.button("Pull down 5 cm", nudge(0.05)), K.button("Lift 5 cm", nudge(-0.05)), restBtn),
        out.el, h("p", { class: K.P + "note", text: "Drag the mass to pull it, then let go. Blue arrow: spring force; red arrow: weight." })]
    );
    settleAt(0); update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const e = xe();
        return { m: S.m, k: S.k, g: S.g, world: S.world, damping: S.b, x: S.x, v: S.v, restStretch: e, springForce: model.hooke(S.k, Math.max(0, S.x)),
          atRest: Math.abs(S.x - e) < 0.003 && Math.abs(S.v) < 0.02 && !S.floor, T0: model.period(S.m, S.k), measured: S.measured,
          startAmp: S.start, amplitude: S.swing, floor: S.floor, time: S.t, byWorld: JSON.parse(JSON.stringify(S.byWorld)), running: loop.running };
      },
    };
  },

  challenges: [
    { text: "Make the mass hang **at rest** with the spring stretched **20 cm** (within 1 cm).",
      check: (s) => s.atRest && Math.abs(s.x - 0.2) <= 0.01,
      hint: "At rest $kx = mg$. Choose $k$ and $m$ so that $\\dfrac{mg}{k} = 0.20$ m, then add damping or press *Settle at rest*." },
    { text: "Get a *measured* bounce period of **1.00 s** (within 0.03 s).",
      check: (s) => s.measured != null && Math.abs(s.measured - 1) <= 0.03,
      hint: "$T = 2\\pi\\sqrt{m/k}$. With 250 g you need $k = m(2\\pi)^2 \\approx 9.9$ N/m. Pull the mass and let go." },
    { text: "Prove gravity doesn't change the bounce: measure the period with the **same mass and spring** on Earth and on another world, matching within 0.03 s.",
      check: (s) => { const e = s.byWorld.earth; return !!e && Object.entries(s.byWorld).some(([w, o]) => w !== "earth" && o.key === e.key && Math.abs(o.T - e.T) <= 0.03); },
      hint: "Bounce it on Earth until a period shows, switch to the Moon without touching mass or $k$, then bounce again." },
    { text: "Make the spring pull up with a force of **2.0 N** while the mass hangs at rest on Earth (within 0.05 N).",
      check: (s) => s.world === "earth" && s.atRest && Math.abs(s.springForce - 2) <= 0.05,
      hint: "At rest the spring force equals the weight $mg$. What mass weighs 2.0 N when $g = 9.81\\ \\text{m/s}^2$? Use a custom mass." },
    { text: "Start a bounce of at least **10 cm** and use damping to let it die down to less than **1 cm**.",
      check: (s) => s.damping > 0 && s.startAmp >= 0.1 && s.amplitude < 0.01 && s.time > 0.5,
      hint: "Pull the mass 10 cm or more from its rest position, turn damping up to about 0.5 kg/s and press Play." },
  ],

  quiz(r) {
    const out = [];
    // 1. Hooke's law force
    const k1 = r.pick([10, 20, 25, 40, 50, 80, 120, 200]), x1 = r.int(2, 30);
    out.push(numP({
      q: `A spring with spring constant ${k1} N/m is stretched by ${x1} cm. What force does it pull back with? Give your answer in newtons.`,
      value: round(k1 * x1 / 100, 2), tol: 0.01, unit: "N",
      hints: ["Hooke's law: $F = kx$.", `Convert the stretch to metres first: ${x1} cm = ${fmt(x1 / 100, 2)} m.`],
      steps: [`$F = kx = ${k1} \\times ${fmt(x1 / 100, 2)} = ${fmt(k1 * x1 / 100, 2)}$ N`],
      data: { k: k1, xcm: x1 },
    }));
    // 2. resting stretch
    const m2 = r.pick([0.1, 0.2, 0.25, 0.4, 0.5, 1]), k2 = r.pick([10, 20, 25, 40, 50]), x2 = model.restStretch(m2, 9.81, k2) * 100;
    out.push(numP({
      q: `A ${Math.round(m2 * 1000)} g mass hangs at rest from a spring with $k = ${k2}$ N/m on Earth ($g = 9.81\\ \\text{m/s}^2$). How far is the spring stretched, in centimetres? Round to 1 decimal place.`,
      value: round(x2, 1), tol: 0.1, unit: "cm",
      hints: ["At rest the spring force balances the weight: $kx = mg$.", "So $x = \\dfrac{mg}{k}$ — use the mass in kilograms."],
      steps: [`$x = \\dfrac{${m2} \\times 9.81}{${k2}} = ${fmt(x2 / 100, 4)}$ m $\\approx ${fmt(x2, 1)}$ cm`],
      data: { m: m2, k: k2, g: 9.81 },
    }));
    // 3. period
    const m3 = r.pick([0.1, 0.2, 0.3, 0.5, 0.8, 1, 2]), k3 = r.pick([5, 10, 20, 30, 50, 100]), T3 = model.period(m3, k3);
    out.push(numP({
      q: `A ${m3} kg mass bounces on a spring with $k = ${k3}$ N/m. What is the period of the bounce, to 2 decimal places?`,
      value: round(T3, 2), tol: 0.02, unit: "s",
      hints: ["Use $T = 2\\pi\\sqrt{\\dfrac{m}{k}}$.", "Gravity doesn't appear in this formula."],
      steps: [`$T = 2\\pi\\sqrt{\\dfrac{${m3}}{${k3}}} = 2\\pi \\times ${fmt(Math.sqrt(m3 / k3), 4)} \\approx ${fmt(T3, 2)}$ s`],
      data: { m: m3, k: k3 },
    }));
    // 4. conceptual
    const v = r.int(0, 2);
    if (v === 0) {
      out.push(choiceP(r, { q: "A mass bouncing on a spring is taken from Earth to the Moon. What happens to the time for one bounce?",
        correct: "It stays the same", wrong: ["It gets about 6 times longer", "It gets about 2.5 times longer", "It gets shorter"],
        hints: ["Check whether $g$ appears in $T = 2\\pi\\sqrt{m/k}$."], steps: ["The period depends only on $m$ and $k$. The spring stretches less on the Moon, but the bounce takes the same time."], data: { v } }));
    } else if (v === 1) {
      const n = r.pick([4, 9]);
      out.push(choiceP(r, { q: `The mass on a spring is made ${n} times heavier. What happens to the bounce period?`,
        correct: `It becomes ${Math.sqrt(n)} times longer`, wrong: [`It becomes ${n} times longer`, `It becomes ${Math.sqrt(n)} times shorter`, "It stays the same"],
        hints: ["$T \\propto \\sqrt{m}$."], steps: [`Multiplying $m$ by ${n} multiplies $T$ by $\\sqrt{${n}} = ${Math.sqrt(n)}$.`], data: { v, n } }));
    } else {
      const n = r.pick([2, 3, 4]);
      out.push(choiceP(r, { q: `A spring is swapped for one ${n} times stiffer (${n} times the $k$). The same mass hangs at rest. What happens to the stretch?`,
        correct: `It becomes ${n} times smaller`, wrong: [`It becomes ${n} times bigger`, "It stays the same", `It becomes ${n * n} times smaller`],
        hints: ["At rest $x = \\dfrac{mg}{k}$."], steps: [`$x = mg/k$, so ${n} times the $k$ gives $\\dfrac{1}{${n}}$ of the stretch.`], data: { v, n } }));
    }
    // 5. find k from a period
    const m5 = r.pick([0.2, 0.25, 0.5, 1]), T5 = r.pick([0.5, 0.8, 1, 1.5, 2]), k5 = model.kForPeriod(T5, m5);
    out.push(numP({
      q: `What spring constant makes a ${m5} kg mass bounce with a period of ${T5} s? Round to 1 decimal place.`,
      value: round(k5, 1), tol: 0.1 + k5 * 0.002, unit: "N/m",
      hints: ["Rearrange $T = 2\\pi\\sqrt{m/k}$ for $k$.", "$k = m\\left(\\dfrac{2\\pi}{T}\\right)^2$"],
      steps: [`$k = ${m5} \\times \\left(\\dfrac{2\\pi}{${T5}}\\right)^2 \\approx ${fmt(k5, 1)}$ N/m`],
      data: { m: m5, T: T5 },
    }));
    return out;
  },
};
