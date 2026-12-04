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

/* =========================== energy: pure model =========================== */
const int = (x) => { const t = String(Math.round(x)); return t === "-0" ? "0" : t; };
const WORLDS = { earth: ["Earth", 9.81], moon: ["Moon", 1.62], jupiter: ["Jupiter", 24.79] };
// Track shapes over x in [-5, 5] m; u = x / 5; each returns height / H.
const SHAPES = {
  bowl: ["U bowl", 6, (u) => u * u],
  double: ["Double dip", 6, (u) => (u * u - 0.45) ** 2 / 0.3025],
  hill: ["Ramp & hill", 5, (u) => Math.exp(-(((u + 1) / 0.45) ** 2)) + 0.45 * Math.exp(-((u / 0.25) ** 2)) + 0.7 * Math.exp(-(((u - 1) / 0.35) ** 2))],
  halfpipe: ["Steep half-pipe", 7, (u) => u ** 4],
};
const X0 = -5, X1 = 5;

export const model = {
  WORLDS, SHAPES,
  // A track: height y(x) in metres with numeric slope and curvature. k scales the height (steepness).
  makeTrack(preset = "bowl", k = 1) {
    const [, H0, f] = SHAPES[preset], H = H0 * k;
    const y = (x) => H * f(clamp(x, X0, X1) / 5);
    const yp = (x) => (y(x + 1e-4) - y(x - 1e-4)) / 2e-4;
    const ypp = (x) => (y(x + 1e-3) - 2 * y(x) + y(x - 1e-3)) / 1e-6;
    return { preset, k, H, x0: X0, x1: X1, y, yp, ypp };
  },
  // Time derivatives of (x, v, q): v = signed speed along the track, q = thermal energy per kg.
  deriv(x, v, track, g, mu) {
    const yp = track.yp(x), n = Math.sqrt(1 + yp * yp), kap = track.ypp(x) / (n * n * n);
    const N = Math.max(0, g / n + v * v * kap); // normal force per kg (skater held on the track)
    const f = mu * N;
    return [v / n, -g * yp / n - f * Math.sign(v), f * Math.abs(v)];
  },
  // One RK4 step of s = { x, v, q }.
  step(s, dt, track, g = 9.81, mu = 0) {
    const d = (x, v) => model.deriv(x, v, track, g, mu);
    const k1 = d(s.x, s.v);
    const k2 = d(s.x + k1[0] * dt / 2, s.v + k1[1] * dt / 2);
    const k3 = d(s.x + k2[0] * dt / 2, s.v + k2[1] * dt / 2);
    const k4 = d(s.x + k3[0] * dt, s.v + k3[1] * dt);
    let x = s.x + dt / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    let v = s.v + dt / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    let q = s.q + dt / 6 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    if (mu > 0 && (Math.sign(v) !== Math.sign(s.v) || Math.abs(v) < 1e-3)) {
      const yp = track.yp(x);
      if (Math.abs(yp) <= mu) { q += 0.5 * v * v; v = 0; } // static friction holds; leftover KE becomes heat
    }
    if (x < track.x0) { x = track.x0; v = Math.abs(v); }
    if (x > track.x1) { x = track.x1; v = -Math.abs(v); }
    return { x, v, q };
  },
  energy(s, track, g, m) {
    const ke = 0.5 * m * s.v * s.v, pe = m * g * track.y(s.x), thermal = m * s.q;
    return { ke, pe, thermal, total: ke + pe + thermal };
  },
  speedFromDrop: (h, g = 9.81) => Math.sqrt(2 * g * h),
  heightFromSpeed: (v, g = 9.81) => v * v / (2 * g),
};

/* =========================== energy: sim =========================== */
export default {
  id: "energy",
  title: "Energy skate park",
  area: "science",
  category: "physics",
  grades: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🛹",
  desc: "Send a skater along bowls, dips and hills and watch kinetic, potential and thermal energy trade places.",
  lesson: `# What to explore
Drag the skater to a starting point on the track (or use the release slider) and press **Play**. Watch the energy bars as the skater rolls down and up again. Try the different track shapes, make the track steeper, change the skater's mass and the gravity, and add some **friction**.

Can a skater get over the middle hump of the double dip if they start too low? How high does the skater get on the other side?

# The science
A skater high up has **gravitational potential energy** $PE = m g h$. Rolling down turns it into **kinetic energy** $KE = \\tfrac{1}{2} m v^2$, the energy of motion. Climbing turns it back into potential energy.

Energy is never created or destroyed — it only changes form. With no friction, $KE + PE$ stays the same, so the skater rises to exactly the starting height on the other side, and the speed at any point depends only on how far below the start it is: $v = \\sqrt{2 g \\Delta h}$. Notice the mass cancels out!

**Friction** turns some energy into **thermal energy** (the wheels and track warm up). The total still stays the same, but less is left for motion, so each swing gets lower until the skater stops.`,

  mount(root, ctx) {
    const K = makeKit("energy", root, ctx);
    const S = { preset: "bowl", k: 1, m: 60, world: "earth", g: 9.81, mu: 0, x: -4, v: 0, q: 0, relX: -4, maxSpeed: 0, maxOpp: 0, dragging: false, pie: false, t: 0 };
    let track = model.makeTrack(S.preset, S.k);
    const release = (x = S.relX) => { S.relX = clamp(x, X0, X1); S.x = S.relX; S.v = 0; S.q = 0; S.maxSpeed = 0; S.maxOpp = 0; S.t = 0; };
    const relH = () => track.y(S.relX);

    const view = K.canvas({ aspect: 0.58, minH: 260, maxH: 560, label: "Skater on a track", draw: () => draw() });
    const chart = K.canvas({ aspect: 0.32, minH: 140, maxH: 220, label: "Energy bar chart", draw: () => drawChart() });
    const geom = () => {
      let top = 0; for (let x = X0; x <= X1; x += 0.25) top = Math.max(top, track.y(x));
      const sc = Math.min((view.w - 20) / 10.6, (view.h - 34) / (top + 1.2));
      return { sc, ox: view.w / 2, oy: view.h - 18 };
    };

    function advance(dt) {
      const n = Math.max(4, Math.ceil(dt / 0.002)), hs = dt / n;
      for (let i = 0; i < n; i++) {
        const s = model.step(S, hs, track, S.g, S.mu);
        S.x = s.x; S.v = s.v; S.q = s.q; S.t += hs;
        S.maxSpeed = Math.max(S.maxSpeed, Math.abs(S.v));
        if (Math.sign(S.x) !== Math.sign(S.relX) && Math.abs(S.x) > 0.5) S.maxOpp = Math.max(S.maxOpp, track.y(S.x));
      }
    }
    const loop = K.loop((dt) => { if (!S.dragging) advance(dt); draw(); drawChart(); update(); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), { sc, ox, oy } = geom();
      const P = (x, y) => [ox + x * sc, oy - y * sc];
      g.clearRect(0, 0, w, hh);
      // grid
      g.strokeStyle = c.line; g.lineWidth = 1;
      for (let m = 0; oy - m * sc > 0; m++) { const y = oy - m * sc; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); if (m % 2 === 0) label(g, m + " m", 4, y - 3, c.muted, 10); }
      // track
      g.beginPath();
      for (let i = 0; i <= 200; i++) { const x = X0 + (X1 - X0) * i / 200, [px, py] = P(x, track.y(x)); i ? g.lineTo(px, py) : g.moveTo(px, py); }
      const [ex] = P(X1, 0), [sx] = P(X0, 0);
      g.lineTo(ex, oy + 18); g.lineTo(sx, oy + 18); g.closePath();
      g.fillStyle = c.panel; g.fill();
      g.strokeStyle = c.text; g.lineWidth = 4; g.stroke();
      // release height reference
      const [, ry] = P(0, relH());
      g.setLineDash([6, 5]); g.strokeStyle = c.accent; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, ry); g.lineTo(w, ry); g.stroke(); g.setLineDash([]);
      label(g, "start height " + fmt(relH(), 2) + " m", w - 6, ry - 5, c.accent, 11, "right");
      // skater (perpendicular to the track)
      const yp = track.yp(S.x), n = Math.hypot(1, yp), nx = -yp / n, ny = 1 / n;
      const [bx, by] = P(S.x, track.y(S.x)), L = clamp(sc * 0.9, 18, 48);
      const tx = 1 / n, ty = yp / n;
      g.strokeStyle = c.text; g.lineWidth = 4; g.lineCap = "round";
      g.beginPath(); g.moveTo(bx - tx * L * 0.45, by + ty * L * 0.45); g.lineTo(bx + tx * L * 0.45, by - ty * L * 0.45); g.stroke();
      const hx = bx + nx * L, hy = by - ny * L;
      g.strokeStyle = c.accent; g.lineWidth = 5;
      g.beginPath(); g.moveTo(bx + nx * 5, by - ny * 5); g.lineTo(hx, hy); g.stroke();
      g.fillStyle = c.accent; g.beginPath(); g.arc(hx + nx * 7, hy - ny * 7, 8, 0, 2 * Math.PI); g.fill();
      // speedometer
      const r = 26, cx = w / 2, cy = 40, frac = clamp(Math.abs(S.v) / 20, 0, 1);
      g.strokeStyle = c.line; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, r, Math.PI, 2 * Math.PI); g.stroke();
      g.strokeStyle = c.accent; g.beginPath(); g.arc(cx, cy, r, Math.PI, Math.PI + frac * Math.PI); g.stroke();
      label(g, fmt(Math.abs(S.v), 1) + " m/s", cx, cy + 14, c.text, 12, "center");
    }

    function drawChart() {
      const g = chart.g, w = chart.w, hh = chart.h, c = K.colors(), e = model.energy(S, track, S.g, S.m);
      g.clearRect(0, 0, w, hh);
      const ref = Math.max(1, S.m * S.g * Math.max(relH(), 0.01), e.total);
      const bars = [["Kinetic", e.ke, "#16a34a"], ["Potential", e.pe, "#2563eb"], ["Thermal", e.thermal, "#dc2626"], ["Total", e.total, c.text]];
      const pieW = S.pie ? Math.min(hh, w * 0.35) : 0, bw = Math.min(70, (w - pieW - 30) / 4 - 12), top = 18, base = hh - 30;
      bars.forEach(([n, v, col], i) => {
        const x = 20 + i * (bw + 12), hgt = clamp(v / ref, 0, 1) * (base - top);
        g.fillStyle = c.line; g.fillRect(x, top, bw, base - top);
        g.fillStyle = col; g.fillRect(x, base - hgt, bw, hgt);
        label(g, n, x + bw / 2, base + 13, c.muted, 11, "center");
        label(g, int(v) + " J", x + bw / 2, base + 26, c.text, 11, "center");
      });
      if (S.pie && e.total > 0) {
        const R = pieW / 2 - 14, cx = w - pieW / 2, cy = hh / 2; let a0 = -Math.PI / 2;
        for (const [, v, col] of bars.slice(0, 3)) { const a = v / e.total * 2 * Math.PI; if (a > 0) { g.fillStyle = col; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a0, a0 + a); g.closePath(); g.fill(); } a0 += a; }
      }
    }

    const out = K.readouts([["v", "Speed"], ["h", "Height"], ["ke", "Kinetic energy"], ["pe", "Potential energy"], ["th", "Thermal energy"], ["tot", "Total energy"]]);
    function update() {
      const e = model.energy(S, track, S.g, S.m);
      out.set("v", fmt(Math.abs(S.v), 2) + " m/s"); out.set("h", fmt(track.y(S.x), 2) + " m");
      out.set("ke", int(e.ke) + " J"); out.set("pe", int(e.pe) + " J"); out.set("th", int(e.thermal) + " J"); out.set("tot", int(e.total) + " J");
    }
    const redraw = () => { draw(); drawChart(); update(); };

    K.pointer(view.cv, {
      down(px, py) {
        const { sc, ox, oy } = geom(), bx = ox + S.x * sc, by = oy - track.y(S.x) * sc;
        if (Math.hypot(px - bx, py - by) > 40 && Math.hypot(px - bx, py - (by - sc)) > 40) return false;
        S.dragging = true; return true;
      },
      move(px, py, e, active) {
        if (!active) return;
        const { sc, ox } = geom();
        release(round((px - ox) / sc, 2)); relS.set(round(S.relX, 1)); redraw();
      },
      up() { S.dragging = false; if (!loop.running && !K.reduced) loop.start(); K.changed(); },
    });

    const relS = K.slider({ label: "Release point", min: -5, max: 5, step: 0.1, value: S.relX, fmt: (v) => fmt(v, 1) + " m", onInput: (v) => { release(v); redraw(); } });
    const shape = K.select({ label: "Track", value: "bowl", options: Object.entries(SHAPES).map(([k, [n]]) => [k, n]), onChange: (v) => { S.preset = v; track = model.makeTrack(S.preset, S.k); release(); redraw(); } });
    const steep = K.slider({ label: "Steepness (height)", min: 0.5, max: 1.5, step: 0.05, value: 1, fmt: (v) => "×" + fmt(v, 2), onInput: (v) => { S.k = v; track = model.makeTrack(S.preset, S.k); release(); redraw(); } });
    const mass = K.slider({ label: "Skater mass", min: 20, max: 100, step: 5, value: S.m, fmt: (v) => v + " kg", onInput: (v) => { S.m = v; redraw(); } });
    const fric = K.slider({ label: "Friction", min: 0, max: 0.3, step: 0.01, value: 0, fmt: (v) => (v ? fmt(v, 2) : "none"), onInput: (v) => { S.mu = v; } });
    const world = K.select({ label: "Gravity", value: "earth", options: Object.entries(WORLDS).map(([k, [n, gv]]) => [k, `${n} (${gv} m/s²)`]), onChange: (v) => { S.world = v; S.g = WORLDS[v][1]; release(); redraw(); } });
    const pie = K.toggle({ label: "Show pie chart", onChange: (v) => { S.pie = v; drawChart(); } });

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { advance(1 / 15); redraw(); }, onReset: () => { release(); redraw(); } }), chart.el],
      [K.heading("Track"), shape.el, steep.el, relS.el, K.heading("Skater & world"), mass.el, fric.el, world.el, pie.el, K.heading("Readouts"), out.el,
        h("p", { class: K.P + "note", text: "Tip: drag the skater to a new starting point." })]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const e = model.energy(S, track, S.g, S.m), rh = relH();
        return { preset: S.preset, steepness: S.k, mass: S.m, g: S.g, world: S.world, friction: S.mu, x: S.x, speed: Math.abs(S.v), height: track.y(S.x),
          ke: e.ke, pe: e.pe, thermal: e.thermal, total: e.total, releaseX: S.relX, releaseH: rh, maxSpeed: S.maxSpeed,
          oppRatio: rh > 0 ? S.maxOpp / rh : 0, humpH: S.preset === "double" ? track.y(0) : null, time: S.t, running: loop.running };
      },
    };
  },

  challenges: [
    { text: "With **no friction**, start near one rim of the U bowl or half-pipe (at least 4.5 m from the centre) and reach the **same height on the other side**.",
      check: (s) => s.friction === 0 && (s.preset === "bowl" || s.preset === "halfpipe") && Math.abs(s.releaseX) >= 4.5 && s.oppRatio >= 0.98,
      hint: "Without friction, $KE + PE$ never changes, so the skater climbs back to the starting height." },
    { text: "Use friction to turn **at least half** of the total energy into **thermal energy**.",
      check: (s) => s.total > 0 && s.thermal / s.total >= 0.5,
      hint: "Set friction to about 0.1 and let the skater roll back and forth for a while." },
    { text: "Reach a top speed of at least **8 m/s**.",
      check: (s) => s.maxSpeed >= 8,
      hint: "$v = \\sqrt{2 g h}$: on Earth you need a drop of about 3.3 m. Make the track steeper or start higher." },
    { text: "On the **Moon**, reach a top speed of at least **4 m/s**.",
      check: (s) => s.world === "moon" && s.maxSpeed >= 4,
      hint: "Weak gravity needs a big drop: $h = \\dfrac{v^2}{2g} = \\dfrac{16}{2 \\times 1.62} \\approx 4.9$ m." },
    { text: "On the frictionless **double dip**, start so low that the skater is **trapped** in one valley and can never cross the middle hump.",
      check: (s) => s.preset === "double" && s.friction === 0 && s.humpH != null && s.releaseH < s.humpH - 0.05 && s.maxSpeed > 1,
      hint: "To get over the hump the skater needs more total energy than $m g h_{hump}$. Start below the hump's height." },
  ],

  quiz(r) {
    const out = [];
    const g = 9.8;
    // 1. speed at the bottom
    const h1 = r.int(5, 60) / 10, v1 = model.speedFromDrop(h1, g);
    out.push(numP({
      q: `A skater starts at rest ${fmt(h1, 1)} m above the bottom of a frictionless ramp. How fast is the skater going at the bottom? Use $g = 9.8\\ \\text{m/s}^2$ and give 2 decimal places.`,
      value: round(v1, 2), tol: 0.02, unit: "m/s",
      hints: ["All the potential energy becomes kinetic energy: $m g h = \\tfrac{1}{2} m v^2$.", "The mass cancels: $v = \\sqrt{2 g h}$."],
      steps: [`$v = \\sqrt{2 \\times 9.8 \\times ${fmt(h1, 1)}} = \\sqrt{${fmt(2 * g * h1, 2)}} \\approx ${fmt(v1, 2)}$ m/s`], data: { h: h1, g },
    }));
    // 2. PE or KE
    if (r.chance()) {
      const m = r.int(4, 18) * 5, h = r.int(1, 12) / 2, pe = m * g * h;
      out.push(numP({ q: `How much gravitational potential energy does a ${m} kg skater have ${fmt(h, 1)} m above the ground? Use $g = 9.8\\ \\text{m/s}^2$.`,
        value: round(pe, 1), tol: 0.1, unit: "J", hints: ["$PE = m g h$."], steps: [`$PE = ${m} \\times 9.8 \\times ${fmt(h, 1)} = ${fmt(pe, 1)}$ J`], data: { m, h, g } }));
    } else {
      const m = r.int(4, 18) * 5, v = r.int(2, 12), ke = 0.5 * m * v * v;
      out.push(numP({ q: `What is the kinetic energy of a ${m} kg skater moving at ${v} m/s?`,
        value: ke, tol: 0.1, unit: "J", hints: ["$KE = \\tfrac{1}{2} m v^2$.", "Square the speed first."], steps: [`$KE = \\tfrac{1}{2} \\times ${m} \\times ${v}^2 = ${fmt(ke, 1)}$ J`], data: { m, v } }));
    }
    // 3. how high can it climb
    const v3 = r.int(3, 14), h3 = model.heightFromSpeed(v3, g);
    out.push(numP({
      q: `A skater zooms across the bottom of a frictionless half-pipe at ${v3} m/s. How high above the bottom can they rise? Use $g = 9.8\\ \\text{m/s}^2$ and give 2 decimal places.`,
      value: round(h3, 2), tol: 0.02, unit: "m",
      hints: ["Kinetic energy at the bottom becomes potential energy at the top.", "$h = \\dfrac{v^2}{2g}$"],
      steps: [`$h = \\dfrac{${v3}^2}{2 \\times 9.8} = \\dfrac{${v3 * v3}}{19.6} \\approx ${fmt(h3, 2)}$ m`], data: { v: v3, g },
    }));
    // 4. conceptual
    const which = r.int(0, 2);
    if (which === 0) {
      out.push(choiceP(r, { q: "Two skaters, one twice as heavy as the other, start from rest at the same height on a frictionless ramp. At the bottom, the heavier skater is…",
        correct: "going the same speed", wrong: ["going twice as fast", "going half as fast", "going about 1.4 times as fast"],
        hints: ["Write $m g h = \\tfrac{1}{2} m v^2$ and see what cancels."], steps: ["The mass cancels, so $v = \\sqrt{2gh}$ is the same for both (the heavier skater does have twice the energy)."], data: { variant: "mass" } }));
    } else if (which === 1) {
      out.push(choiceP(r, { q: "A skater rolls back and forth on a track with friction. What happens to the total of kinetic + potential + thermal energy?",
        correct: "It stays the same", wrong: ["It decreases", "It increases", "It drops to zero when the skater stops"],
        hints: ["Energy is never destroyed, only changed into other forms."], steps: ["Friction turns kinetic energy into thermal energy, so $KE + PE$ falls, but $KE + PE + \\text{thermal}$ stays constant."], data: { variant: "friction" } }));
    } else {
      const k = r.pick([2, 3, 4]);
      out.push(choiceP(r, { q: `A skater starts ${k} times higher up the same frictionless ramp. Their kinetic energy at the bottom becomes…`,
        correct: `${k} times bigger`, wrong: [`${k * k} times bigger`, `$\\sqrt{${k}}$ times bigger`, "the same"],
        hints: ["$KE_{bottom} = m g h$."], steps: [`$KE = mgh$ is proportional to $h$, so it is ${k} times bigger (the speed only grows by $\\sqrt{${k}}$).`], data: { variant: "height", k } }));
    }
    return out;
  },
};
