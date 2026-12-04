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

/* =========================== pendulum: pure model =========================== */
const PLANETS = { earth: ["Earth", 9.81], moon: ["Moon", 1.62], mars: ["Mars", 3.71], jupiter: ["Jupiter", 24.79] };
const TAU = 2 * Math.PI;
function agm(a, b) { for (let i = 0; i < 40 && Math.abs(a - b) > 1e-15; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]; return a; }

export const model = {
  PLANETS,
  smallAnglePeriod: (L, g) => TAU * Math.sqrt(L / g),
  // Exact period of an undamped pendulum released from rest at theta0 (radians), via the arithmetic-geometric mean.
  exactPeriod: (L, g, theta0) => TAU * Math.sqrt(L / g) / agm(1, Math.cos(theta0 / 2)),
  lengthForPeriod: (T, g) => g * (T / TAU) ** 2,
  gravityForPeriod: (T, L) => L * (TAU / T) ** 2,
  accel: (theta, omega, L, g, b = 0) => -(g / L) * Math.sin(theta) - b * omega,
  // One RK4 step of theta'' = -(g/L) sin(theta) - b theta'.
  step(s, dt, L, g, b = 0) {
    const f = (th, om) => [om, model.accel(th, om, L, g, b)];
    const [k1a, k1b] = f(s.theta, s.omega);
    const [k2a, k2b] = f(s.theta + k1a * dt / 2, s.omega + k1b * dt / 2);
    const [k3a, k3b] = f(s.theta + k2a * dt / 2, s.omega + k2b * dt / 2);
    const [k4a, k4b] = f(s.theta + k3a * dt, s.omega + k3b * dt);
    return { theta: s.theta + dt / 6 * (k1a + 2 * k2a + 2 * k3a + k4a), omega: s.omega + dt / 6 * (k1b + 2 * k2b + 2 * k3b + k4b) };
  },
  // Numerically measured period: time between successive left-to-right crossings of the vertical.
  simulatePeriod(L, g, theta0, dt = 1e-3) {
    let s = { theta: theta0, omega: 0 }, t = 0;
    const cross = [];
    for (let i = 0; i < 2e6 && cross.length < 3; i++) {
      const n = model.step(s, dt, L, g, 0);
      if (s.theta < 0 && n.theta >= 0) cross.push(t + dt * (-s.theta) / (n.theta - s.theta));
      s = n; t += dt;
    }
    return cross[2] - cross[1];
  },
  energy: (s, L, g, m) => { const pe = m * g * L * (1 - Math.cos(s.theta)), ke = 0.5 * m * (L * s.omega) ** 2; return { ke, pe, total: ke + pe }; },
};

/* =========================== pendulum: sim =========================== */
export default {
  id: "pendulum",
  title: "Pendulum lab",
  area: "science",
  category: "physics",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🕰️",
  desc: "Swing a pendulum on Earth, the Moon, Mars or Jupiter and discover what sets its period.",
  lesson: `# What to explore
Drag the bob sideways (or use the release-angle slider) and press **Play**. Watch how long one full swing — out and back — takes. That time is the **period** $T$.

Change one thing at a time: the **length**, the **mass**, the **gravity** and the starting angle. Which ones change the period and which don't? Use the stopwatch or the measured-period readout to check.

# The science
Gravity pulls the bob back toward the lowest point, but the bob overshoots because it is moving, so it swings back and forth. For small swings the period is
$T = 2\\pi\\sqrt{\\dfrac{L}{g}}$
where $L$ is the length in metres and $g$ is the gravitational field strength in $\\text{m/s}^2$. A longer string means a longer period; stronger gravity means a shorter one.

Mass is missing from the formula: a heavier bob feels a bigger pull, but it is also harder to speed up, and the two effects cancel. For big swings (more than about 20°) the true period is a little longer than the formula says. **Damping** (air resistance) slowly turns the swing's energy into heat, so the swings shrink.`,

  mount(root, ctx) {
    const K = makeKit("pendulum", root, ctx);
    const S = { L: 1, m: 0.5, planet: "earth", g: 9.81, customG: 9.81, b: 0, release: 20 * Math.PI / 180,
      theta: 20 * Math.PI / 180, omega: 0, t: 0, cross: [], measured: null, amp: 20 * Math.PI / 180, ampWin: 0, thermal: 0,
      slow: false, dragging: false, watch: { on: false, t: 0 }, trail: [] };
    const E0 = () => S.m * S.g * S.L * (1 - Math.cos(S.release));

    const reset = (angle = S.release) => {
      S.release = angle; S.theta = angle; S.omega = 0; S.t = 0; S.cross = []; S.measured = null; S.amp = Math.abs(angle); S.ampWin = 0; S.thermal = 0; S.trail = [];
    };

    const view = K.canvas({ aspect: 0.75, minH: 280, maxH: 640, label: "Pendulum swinging from a pivot", draw: () => draw() });
    const scale = () => (view.h - 70) / 2.15; // px per metre (fits a 2 m string)
    const pivot = () => [view.w / 2, 26];
    const bobR = () => 8 + 10 * Math.sqrt(S.m);

    function advance(dt) {
      const sub = Math.max(4, Math.ceil(dt / 0.002));
      const h = dt / sub;
      for (let i = 0; i < sub; i++) {
        const before = model.energy(S, S.L, S.g, S.m).total;
        const n = model.step(S, h, S.L, S.g, S.b);
        if (S.theta < 0 && n.theta >= 0) {
          const tc = S.t + h * (-S.theta) / (n.theta - S.theta);
          S.cross.push(tc);
          if (S.cross.length > 3) S.cross.shift();
          if (S.cross.length >= 2) S.measured = S.cross[S.cross.length - 1] - S.cross[S.cross.length - 2];
          S.amp = S.ampWin; S.ampWin = 0;
        }
        S.theta = n.theta; S.omega = n.omega; S.t += h;
        S.ampWin = Math.max(S.ampWin, Math.abs(S.theta));
        if (S.b > 0) S.thermal += Math.max(0, before - model.energy(S, S.L, S.g, S.m).total);
      }
      if (S.cross.length === 0) S.amp = Math.max(S.ampWin, Math.abs(S.release));
      if (S.watch.on) S.watch.t += dt;
    }

    const loop = K.loop((dt) => {
      if (!S.dragging) advance(dt * (S.slow ? 0.25 : 1));
      draw(); update();
    });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const [px, py] = pivot(), sc = scale();
      // protractor arc
      g.strokeStyle = c.line; g.lineWidth = 1; g.setLineDash([4, 5]);
      g.beginPath(); g.arc(px, py, S.L * sc, Math.PI / 2 - 1.4, Math.PI / 2 + 1.4); g.stroke();
      g.beginPath(); g.moveTo(px, py); g.lineTo(px, py + S.L * sc + 20); g.stroke(); g.setLineDash([]);
      for (let d = -80; d <= 80; d += 10) {
        const a = d * Math.PI / 180, r1 = 18, r2 = d % 30 === 0 ? 30 : 24;
        g.beginPath(); g.moveTo(px + r1 * Math.sin(a), py + r1 * Math.cos(a)); g.lineTo(px + r2 * Math.sin(a), py + r2 * Math.cos(a)); g.stroke();
      }
      // ceiling
      g.fillStyle = c.muted; g.fillRect(px - 50, py - 8, 100, 6);
      // ruler for length
      const rx = 16;
      g.strokeStyle = c.muted; g.beginPath(); g.moveTo(rx, py); g.lineTo(rx, py + 2 * sc); g.stroke();
      for (let i = 0; i <= 20; i++) { const y = py + i * 0.1 * sc; g.beginPath(); g.moveTo(rx, y); g.lineTo(rx + (i % 5 ? 5 : 10), y); g.stroke(); if (i % 5 === 0) label(g, fmt(i / 10, 1) + " m", rx + 13, y + 4, c.muted, 11); }
      // trail
      const bx = px + S.L * sc * Math.sin(S.theta), by = py + S.L * sc * Math.cos(S.theta);
      if (!K.lowEnd && loop.running) { S.trail.push([bx, by]); if (S.trail.length > 40) S.trail.shift(); } else if (!loop.running) S.trail = [];
      g.strokeStyle = c.accent; g.globalAlpha = 0.35; g.lineWidth = 2; g.beginPath();
      S.trail.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.globalAlpha = 1;
      // rod and bob
      g.strokeStyle = c.text; g.lineWidth = 2; g.beginPath(); g.moveTo(px, py); g.lineTo(bx, by); g.stroke();
      g.fillStyle = c.accent; g.beginPath(); g.arc(bx, by, bobR(), 0, TAU); g.fill();
      g.strokeStyle = c.text; g.lineWidth = 1.5; g.stroke();
      label(g, fmt(S.theta * 180 / Math.PI, 0) + "°", px + 34 * Math.sign(S.theta || 1), py + 46, c.text, 13, "center");
      // energy bars
      const e = model.energy(S, S.L, S.g, S.m), tot = Math.max(1e-9, E0());
      const bars = [["KE", e.ke, "#16a34a"], ["PE", e.pe, "#2563eb"], ["Heat", S.thermal, "#dc2626"]];
      const bw = 16, baseY = hh - 14, maxH = Math.min(110, hh * 0.3);
      bars.forEach(([n, v, col], i) => {
        const x = w - 26 - (2 - i) * (bw + 12), hgt = clamp(v / tot, 0, 1.05) * maxH;
        g.fillStyle = c.line; g.fillRect(x, baseY - maxH, bw, maxH);
        g.fillStyle = col; g.fillRect(x, baseY - hgt, bw, hgt);
        label(g, n, x + bw / 2, baseY + 11, c.muted, 10, "center");
      });
      label(g, "Energy", w - 26 - 2 * (bw + 12), baseY - maxH - 6, c.muted, 11);
    }

    const out = K.readouts([["T0", "Formula period"], ["Tm", "Measured period"], ["ang", "Angle"], ["spd", "Bob speed"], ["watch", "Stopwatch"], ["g", "Gravity"]]);
    function update() {
      out.set("T0", fmt(model.smallAnglePeriod(S.L, S.g), 2) + " s");
      out.set("Tm", S.measured ? fmt(S.measured, 2) + " s" : "swinging…");
      out.set("ang", fmt(S.theta * 180 / Math.PI, 1) + "°");
      out.set("spd", fmt(Math.abs(S.omega * S.L), 2) + " m/s");
      out.set("watch", fmt(S.watch.t, 2) + " s");
      out.set("g", fmt(S.g, 2) + " m/s²");
    }

    // dragging the bob sets the release angle
    K.pointer(view.cv, {
      down(x, y) {
        const [px, py] = pivot(), sc = scale();
        const bx = px + S.L * sc * Math.sin(S.theta), by = py + S.L * sc * Math.cos(S.theta);
        if (Math.hypot(x - bx, y - by) > bobR() + 18) return false;
        S.dragging = true; return true;
      },
      move(x, y, e, active) {
        if (!active) return;
        const [px, py] = pivot();
        const a = clamp(Math.atan2(x - px, Math.max(1, y - py)), -80 * Math.PI / 180, 80 * Math.PI / 180);
        reset(a); angle.set(Math.round(Math.abs(a) * 180 / Math.PI)); draw(); update();
      },
      up() { S.dragging = false; K.changed(); },
    });

    const len = K.slider({ label: "Length", min: 0.1, max: 2, step: 0.01, value: S.L, fmt: (v) => fmt(v, 2) + " m", onInput: (v) => { S.L = v; reset(); draw(); update(); } });
    const mass = K.slider({ label: "Mass", min: 0.1, max: 2, step: 0.1, value: S.m, fmt: (v) => fmt(v, 1) + " kg", onInput: (v) => { S.m = v; S.thermal = 0; draw(); update(); } });
    const angle = K.slider({ label: "Release angle", min: 5, max: 80, step: 1, value: 20, fmt: (v) => v + "°", onInput: (v) => { reset(v * Math.PI / 180 * (S.theta < 0 ? -1 : 1)); draw(); update(); } });
    const damp = K.slider({ label: "Damping (air resistance)", min: 0, max: 0.5, step: 0.01, value: 0, fmt: (v) => (v ? fmt(v, 2) + " /s" : "none"), onInput: (v) => { S.b = v; } });
    const customG = K.slider({ label: "Custom gravity", min: 1, max: 30, step: 0.01, value: 9.81, fmt: (v) => fmt(v, 2) + " m/s²", onInput: (v) => { S.customG = v; if (S.planet === "custom") { S.g = v; reset(); draw(); update(); } } });
    customG.el.hidden = true;
    const planet = K.select({ label: "Where is the lab?", value: "earth",
      options: [...Object.entries(PLANETS).map(([k, [n, gv]]) => [k, `${n} (${gv} m/s²)`]), ["custom", "Custom planet"]],
      onChange: (v) => { S.planet = v; S.g = v === "custom" ? S.customG : PLANETS[v][1]; customG.el.hidden = v !== "custom"; reset(); draw(); update(); } });
    const slow = K.toggle({ label: "Slow motion (¼ speed)", onChange: (v) => { S.slow = v; } });
    const watchBtn = K.button("Start stopwatch", () => { S.watch.on = !S.watch.on; watchBtn.textContent = S.watch.on ? "Stop stopwatch" : "Start stopwatch"; watchBtn.setAttribute("aria-pressed", String(S.watch.on)); update(); }, { "aria-pressed": "false" });
    const watchClr = K.button("Clear", () => { S.watch.t = 0; update(); });

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { advance(1 / 30); draw(); update(); }, onReset: () => { reset(); draw(); update(); } })],
      [K.heading("Pendulum"), len.el, mass.el, angle.el, damp.el, planet.el, customG.el, slow.el,
        K.heading("Measure"), h("div", { class: K.P + "btns" }, watchBtn, watchClr), out.el,
        h("p", { class: K.P + "note", text: "Tip: drag the bob to choose where it starts." })]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        return { L: S.L, m: S.m, g: S.g, planet: S.planet, damping: S.b, theta: S.theta * 180 / Math.PI,
          release: Math.abs(S.release) * 180 / Math.PI, amplitude: S.amp * 180 / Math.PI,
          T0: model.smallAnglePeriod(S.L, S.g), measured: S.measured, time: S.t, running: loop.running, stopwatch: S.watch.t };
      },
    };
  },

  challenges: [
    { text: "On **Earth**, make a pendulum whose *measured* period is **2.00 s** (within 0.03 s).",
      check: (s) => s.planet === "earth" && s.measured != null && Math.abs(s.measured - 2) <= 0.03,
      hint: "Rearrange $T = 2\\pi\\sqrt{L/g}$: $L = g\\left(\\dfrac{T}{2\\pi}\\right)^2$. Keep the release angle small and let it swing twice." },
    { text: "On the **Moon**, choose a length so the formula period matches a 1.00 m pendulum on Earth (**2.01 s**, within 0.05 s).",
      check: (s) => s.planet === "moon" && Math.abs(s.T0 - 2.006) <= 0.05,
      hint: "Gravity on the Moon is about 1/6 of Earth's, so the string must be about 1/6 as long." },
    { text: "Release from **60° or more** and get a measured period at least **5% longer** than the small-angle formula predicts.",
      check: (s) => s.release >= 59.5 && s.measured != null && s.measured >= 1.05 * s.T0,
      hint: "Set the release angle to 60°–80°, keep damping off, press Play and wait for the measured period." },
    { text: "Turn on damping and let a swing that started at **20° or more** die down to under **5°**.",
      check: (s) => s.damping > 0 && s.release >= 20 && s.amplitude < 5 && s.time > 1,
      hint: "Try damping around 0.3 /s and let it run; the readout of the swing size updates each period." },
    { text: "On a **Custom planet**, make a **0.50 m** pendulum with a formula period of **1.00 s** (within 0.03 s).",
      check: (s) => s.planet === "custom" && Math.abs(s.L - 0.5) < 0.005 && Math.abs(s.T0 - 1) <= 0.03,
      hint: "$g = L\\left(\\dfrac{2\\pi}{T}\\right)^2 = 0.5 \\times (2\\pi)^2 \\approx 19.7\\ \\text{m/s}^2$." },
  ],

  quiz(r) {
    const out = [];
    // 1. period from length and gravity
    const pk = r.pick(Object.keys(PLANETS)), [pn, gv] = PLANETS[pk];
    const L = r.int(2, 25) / 10, T = model.smallAnglePeriod(L, gv);
    out.push(numP({
      q: `A pendulum on ${pn} ($g = ${gv}\\ \\text{m/s}^2$) has a length of ${fmt(L, 1)} m and swings through a small angle. What is its period, to 2 decimal places?`,
      value: round(T, 2), tol: 0.02, unit: "s",
      hints: ["Use $T = 2\\pi\\sqrt{\\dfrac{L}{g}}$.", `Divide first: $\\dfrac{${fmt(L, 1)}}{${gv}} \\approx ${fmt(L / gv, 4)}$, then take the square root.`],
      steps: [`$T = 2\\pi\\sqrt{\\dfrac{${fmt(L, 1)}}{${gv}}} = 2\\pi \\times ${fmt(Math.sqrt(L / gv), 4)} \\approx ${fmt(T, 2)}$ s`],
      data: { L, g: gv },
    }));
    // 2. length for a target period on Earth
    const Tt = r.pick([0.5, 1, 1.5, 2, 2.5, 3]), Lt = model.lengthForPeriod(Tt, 9.81);
    out.push(numP({
      q: `How long must a pendulum on Earth ($g = 9.81\\ \\text{m/s}^2$) be to have a period of ${Tt} s? Give your answer in metres to 2 decimal places.`,
      value: round(Lt, 2), tol: 0.01, unit: "m",
      hints: ["Rearrange $T = 2\\pi\\sqrt{L/g}$ to make $L$ the subject.", "$L = g\\left(\\dfrac{T}{2\\pi}\\right)^2$"],
      steps: [`$L = 9.81 \\times \\left(\\dfrac{${Tt}}{2\\pi}\\right)^2 = 9.81 \\times ${fmt((Tt / TAU) ** 2, 4)} \\approx ${fmt(Lt, 2)}$ m`],
      data: { T: Tt, g: 9.81 },
    }));
    // 3. conceptual: what changes the period
    const v = r.int(0, 2);
    if (v === 0) {
      const k = r.pick([2, 3, 4]);
      out.push(choiceP(r, { q: `A pendulum bob is swapped for one with ${k} times the mass. The length and swing size stay the same. What happens to the period?`,
        correct: "It stays the same", wrong: [`It becomes ${k} times longer`, `It becomes ${k} times shorter`, "It becomes slightly shorter"],
        hints: ["Look for mass in $T = 2\\pi\\sqrt{L/g}$."], steps: ["Mass does not appear in the formula: a heavier bob is pulled harder but is also harder to accelerate, so the period stays the same."], data: { variant: "mass", k } }));
    } else if (v === 1) {
      const k = r.pick([4, 9, 16]);
      out.push(choiceP(r, { q: `A pendulum's length is made ${k} times longer. What happens to its period?`,
        correct: `It becomes ${Math.sqrt(k)} times longer`, wrong: [`It becomes ${k} times longer`, `It becomes ${Math.sqrt(k)} times shorter`, "It stays the same"],
        hints: ["The period depends on the square root of the length."], steps: [`$T \\propto \\sqrt{L}$, so multiplying $L$ by ${k} multiplies $T$ by $\\sqrt{${k}} = ${Math.sqrt(k)}$.`], data: { variant: "length", k } }));
    } else {
      const k = r.pick([4, 9]);
      out.push(choiceP(r, { q: `The same pendulum is taken to a world where gravity is ${k} times stronger. What happens to its period?`,
        correct: `It becomes ${Math.sqrt(k)} times shorter`, wrong: [`It becomes ${Math.sqrt(k)} times longer`, `It becomes ${k} times shorter`, "It stays the same"],
        hints: ["$g$ is in the denominator under the square root."], steps: [`$T \\propto \\dfrac{1}{\\sqrt{g}}$, so ${k} times the gravity gives $\\dfrac{1}{${Math.sqrt(k)}}$ of the period.`], data: { variant: "gravity", k } }));
    }
    // 4. gravity from a measured period
    const L4 = r.int(3, 15) / 10, g4 = r.pick([1.62, 3.71, 8.87, 11.15, 24.79]), T4 = round(model.smallAnglePeriod(L4, g4), 2), gAns = model.gravityForPeriod(T4, L4);
    out.push(numP({
      q: `An astronaut times a ${fmt(L4, 1)} m pendulum on an unknown world and measures a period of ${fmt(T4, 2)} s. What is the gravitational field strength there, to 1 decimal place?`,
      value: round(gAns, 1), tol: 0.15, unit: "m/s²",
      hints: ["Rearrange the period formula for $g$.", "$g = L\\left(\\dfrac{2\\pi}{T}\\right)^2$"],
      steps: [`$g = ${fmt(L4, 1)} \\times \\left(\\dfrac{2\\pi}{${fmt(T4, 2)}}\\right)^2 \\approx ${fmt(gAns, 1)}\\ \\text{m/s}^2$`],
      data: { L: L4, T: T4 },
    }));
    return out;
  },
};
