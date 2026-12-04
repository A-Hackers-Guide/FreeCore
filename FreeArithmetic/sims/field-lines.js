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

/* =========================== field-lines: pure model =========================== */
// World: a 0.40 m × 0.24 m table seen from above, x to the right (east), y up the screen (north).
const MU0 = 4 * Math.PI * 1e-7;   // T·m/A
const KM = MU0 / (4 * Math.PI);   // 1e-7
const WORLD = { w: 0.4, h: 0.24 };
const MAG = { L: 0.06, wid: 0.016, qm: 20 };   // bar magnet: pole separation (m), width, pole strength (A·m)
const SOL = { L: 0.08, R: 0.015 };             // solenoid length and radius (m)
const RMIN = 0.004;                            // softening so the field stays finite right at a pole / wire
const rad = (d) => d * Math.PI / 180;

export const model = {
  MU0, WORLD, MAG, SOL,
  // Long straight wire: B = μ0 I / (2π r)
  wireB: (I, r) => MU0 * Math.abs(I) / (2 * Math.PI * r),
  // Long solenoid: B = μ0 n I with n = N / L turns per metre
  solenoidB: (N, L, I) => MU0 * (N / L) * I,
  // Dipole field magnitudes on the axis and on the perpendicular bisector (far field)
  dipoleAxial: (m, r) => KM * 2 * m / (r ** 3),
  dipoleEquatorial: (m, r) => KM * m / (r ** 3),
  // Field of a magnetic pole of strength qm (A·m): B = (μ0/4π) qm r̂ / r²  (N pole qm > 0, S pole qm < 0)
  poleField(qm, px, py, x, y) {
    const dx = x - px, dy = y - py, r2 = Math.max(dx * dx + dy * dy, RMIN * RMIN), r = Math.sqrt(r2);
    const k = KM * qm / (r2 * r);
    return [k * dx, k * dy];
  },
  // Wire carrying I (I > 0 = out of the page): field circles anticlockwise (right-hand rule).
  wireField(I, wx, wy, x, y) {
    const dx = x - wx, dy = y - wy, r2 = Math.max(dx * dx + dy * dy, RMIN * RMIN);
    const k = MU0 * I / (2 * Math.PI * r2);
    return [-k * dy, k * dx];
  },
  magnetPoles(mg) {
    const ux = Math.cos(rad(mg.angle)), uy = Math.sin(rad(mg.angle)), h = MAG.L / 2;
    return { N: [mg.x + ux * h, mg.y + uy * h], S: [mg.x - ux * h, mg.y - uy * h], u: [ux, uy] };
  },
  magnetField(mg, x, y) {
    const p = model.magnetPoles(mg), a = model.poleField(MAG.qm, p.N[0], p.N[1], x, y), b = model.poleField(-MAG.qm, p.S[0], p.S[1], x, y);
    return [a[0] + b[0], a[1] + b[1]];
  },
  // Solenoid axis direction u points from its S end to its N end when I > 0.
  solenoidInside(sol, x, y) {
    const ux = Math.cos(rad(sol.angle)), uy = Math.sin(rad(sol.angle)), dx = x - sol.x, dy = y - sol.y;
    return Math.abs(dx * ux + dy * uy) <= SOL.L / 2 && Math.abs(-dx * uy + dy * ux) <= SOL.R;
  },
  solenoidField(sol, x, y) {
    const ux = Math.cos(rad(sol.angle)), uy = Math.sin(rad(sol.angle));
    if (model.solenoidInside(sol, x, y)) { const B = model.solenoidB(sol.N, SOL.L, sol.I); return [B * ux, B * uy]; }
    // Outside: equivalent to poles ±n I A at the two ends.
    const qm = (sol.N / SOL.L) * sol.I * Math.PI * SOL.R * SOL.R, h = SOL.L / 2;
    const a = model.poleField(qm, sol.x + ux * h, sol.y + uy * h, x, y), b = model.poleField(-qm, sol.x - ux * h, sol.y - uy * h, x, y);
    return [a[0] + b[0], a[1] + b[1]];
  },
  field(S, x, y, only) {
    let bx = 0, by = 0;
    const add = (v) => { bx += v[0]; by += v[1]; };
    S.magnets.forEach((mg, i) => { if (mg.on && (!only || only === "m" + i)) add(model.magnetField(mg, x, y)); });
    if (S.wire.on && (!only || only === "wire")) add(model.wireField(S.wire.I, S.wire.x, S.wire.y, x, y));
    if (S.sol.on && (!only || only === "sol")) add(model.solenoidField(S.sol, x, y));
    return [bx, by];
  },
  // Direction a compass needle's north end points, degrees anticlockwise from east (90 = north).
  bearing(bx, by) { const a = Math.atan2(by, bx) * 180 / Math.PI; return a < 0 ? a + 360 : a; },
  // Net force on magnet 2's poles from magnet 1: "attract", "repel" or "none".
  interaction(S) {
    const [m1, m2] = S.magnets;
    if (!m1.on || !m2.on) return "none";
    const p = model.magnetPoles(m2);
    const bN = model.magnetField(m1, p.N[0], p.N[1]), bS = model.magnetField(m1, p.S[0], p.S[1]);
    const fx = MAG.qm * (bN[0] - bS[0]), fy = MAG.qm * (bN[1] - bS[1]);
    const dx = m1.x - m2.x, dy = m1.y - m2.y, d = Math.hypot(dx, dy) || 1;
    const along = (fx * dx + fy * dy) / d;
    if (Math.abs(along) < 1e-4) return "none";
    return along > 0 ? "attract" : "repel";
  },
  // Follow the field from (x0, y0) with RK2 steps; dir = +1 along B, -1 against it.
  trace(S, x0, y0, dir = 1, step = 0.002, maxSteps = 500, stops = []) {
    const pts = [[x0, y0]];
    let x = x0, y = y0;
    const unit = (px, py) => { const b = model.field(S, px, py), m = Math.hypot(b[0], b[1]); return m < 1e-12 ? null : [dir * b[0] / m, dir * b[1] / m]; };
    for (let i = 0; i < maxSteps; i++) {
      const k1 = unit(x, y); if (!k1) break;
      const k2 = unit(x + k1[0] * step / 2, y + k1[1] * step / 2); if (!k2) break;
      x += k2[0] * step; y += k2[1] * step;
      pts.push([x, y]);
      if (x < -0.05 || x > WORLD.w + 0.05 || y < -0.05 || y > WORLD.h + 0.05) break;
      if (stops.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 0.004)) break;
      if (i > 30 && Math.hypot(x - x0, y - y0) < step * 1.2) { pts.push([x0, y0]); break; } // closed loop
    }
    return pts;
  },
  initialState: () => ({
    magnets: [{ x: 0.2, y: 0.12, angle: 0, on: true }, { x: 0.32, y: 0.12, angle: 180, on: false }],
    wire: { x: 0.08, y: 0.06, I: 2, on: false },
    sol: { x: 0.2, y: 0.05, angle: 0, N: 100, I: 1, on: false },
    compass: { x: 0.2, y: 0.17 },
  }),
  snapshot(S) {
    const { x, y } = S.compass, b = model.field(S, x, y), B = Math.hypot(b[0], b[1]);
    const mag = (v) => Math.hypot(v[0], v[1]);
    const B1 = S.magnets[0].on ? mag(model.field(S, x, y, "m0")) : 0, B2 = S.magnets[1].on ? mag(model.field(S, x, y, "m1")) : 0;
    const magnets = S.magnets.filter((m) => m.on).length;
    const rWire = Math.hypot(x - S.wire.x, y - S.wire.y);
    return {
      magnets, m1: { ...S.magnets[0] }, m2: { ...S.magnets[1] },
      wireOn: S.wire.on, I: S.wire.I, rWire, Bwire: S.wire.on ? mag(model.field(S, x, y, "wire")) : 0,
      solenoidOn: S.sol.on, N: S.sol.N, Isol: S.sol.I, Binside: S.sol.on ? Math.abs(model.solenoidB(S.sol.N, SOL.L, S.sol.I)) : 0,
      compass: { x, y }, Bx: b[0], By: b[1], B, bearing: B > 1e-12 ? model.bearing(b[0], b[1]) : null,
      B1, B2, interaction: model.interaction(S),
      neutral: magnets === 2 && Math.max(B1, B2) > 2e-5 && B < 0.05 * Math.max(B1, B2),
    };
  },
};

/* =========================== field-lines: sim =========================== */
const ID = "field-lines";
const fmtB = (B) => (B >= 1e-3 ? fmt(B * 1e3, 2) + " mT" : fmt(B * 1e6, 1) + " µT");
export default {
  id: ID,
  title: "Magnetic field lines",
  area: "science",
  category: "physics",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🧭",
  desc: "Arrange bar magnets, a current-carrying wire and a solenoid, then map their combined field with traced field lines, iron filings and a movable compass.",
  topics: ["magnetic field", "magnetic field lines", "bar magnet", "compass", "right-hand rule", "electromagnetism", "solenoid", "current-carrying wire", "attraction and repulsion"],
  lesson: `# What to try
Field lines show which way a compass would point at every place: they leave a magnet's **north pole**, curve round and enter its **south pole**, and they are crowded where the field is strong. Drag the **compass** (or move it with the arrow buttons) and watch its red north end follow the lines. Switch on **iron filings** to see the pattern the way you would on paper.

Turn on the second magnet. Facing **unlike poles** (N toward S) pull lines across the gap: they attract. Facing **like poles** push the lines apart and leave a **neutral point** between them where the fields cancel. Then switch on the **wire** and the **solenoid** and change their currents.

# Electric currents make magnetic fields
A long straight wire is circled by field lines. By the **right-hand rule**, if your thumb points along the current, your curled fingers show the field direction: current **out of the page** (shown ⊙) gives anticlockwise circles, **into the page** (⊗) clockwise. The strength falls off with distance:
$B = \\dfrac{\\mu_0 I}{2\\pi r}$, with $\\mu_0 = 4\\pi \\times 10^{-7}\\ \\text{T·m/A}$.
Doubling the current doubles $B$; doubling the distance halves it.

A **solenoid** (a long coil) acts like a bar magnet. Inside, its field is nearly uniform: $B = \\mu_0 n I$, where $n$ is the number of turns per metre. Here the coil is $8$ cm long, so $n = N / 0.08$. Curl your right fingers round the coil with the current and your thumb points to its north end. Far from a magnet the field falls off like $1/r^3$ (a **dipole** field).`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    let lines = true, filings = false;
    const view = K.canvas({ aspect: 0.6, minH: 240, maxH: 620, label: "Top view of magnets, a wire and a solenoid with their magnetic field lines and a compass", draw: () => draw() });
    const tf = () => {
      const s = Math.min(view.w / WORLD.w, view.h / WORLD.h);
      const ox = (view.w - WORLD.w * s) / 2, oy = (view.h - WORLD.h * s) / 2;
      return { s, X: (x) => ox + x * s, Y: (y) => view.h - oy - y * s, wx: (px) => (px - ox) / s, wy: (py) => (view.h - oy - py) / s };
    };

    function drawLine(g, T, pts, col) {
      if (pts.length < 2) return;
      g.strokeStyle = col; g.lineWidth = 1.4; g.beginPath(); g.moveTo(T.X(pts[0][0]), T.Y(pts[0][1]));
      for (let i = 1; i < pts.length; i++) g.lineTo(T.X(pts[i][0]), T.Y(pts[i][1]));
      g.stroke();
      for (let i = 40; i < pts.length - 5; i += 70) {
        const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
        const a = Math.atan2(-(y2 - y1), x2 - x1), px = T.X(x2), py = T.Y(y2);
        g.fillStyle = col; g.beginPath(); g.moveTo(px + 6 * Math.cos(a), py + 6 * Math.sin(a));
        g.lineTo(px + 6 * Math.cos(a + 2.5), py + 6 * Math.sin(a + 2.5)); g.lineTo(px + 6 * Math.cos(a - 2.5), py + 6 * Math.sin(a - 2.5)); g.fill();
      }
    }

    function draw() {
      const g = view.g, c = K.colors(), T = tf(), w = view.w, hh = view.h;
      g.clearRect(0, 0, w, hh);
      const any = S.magnets.some((m) => m.on) || S.wire.on || S.sol.on;
      // iron filings
      if (filings && any) {
        const sp = K.lowEnd ? 22 : 15;
        g.strokeStyle = c.text; g.lineWidth = 1.2;
        for (let py = sp / 2; py < hh; py += sp) for (let px = sp / 2; px < w; px += sp) {
          const x = T.wx(px), y = T.wy(py), b = model.field(S, x, y), B = Math.hypot(b[0], b[1]);
          if (B < 1e-7) continue;
          const a = clamp((Math.log10(B) + 6.5) / 4, 0.08, 0.9), L = sp * 0.36;
          g.globalAlpha = a; g.beginPath(); g.moveTo(px - L * b[0] / B, py + L * b[1] / B); g.lineTo(px + L * b[0] / B, py - L * b[1] / B); g.stroke();
        }
        g.globalAlpha = 1;
      }
      // field lines
      if (lines && any) {
        const steps = K.lowEnd ? 320 : 520, seeds = K.lowEnd ? 10 : 14;
        const sPoles = [], nPoles = [];
        S.magnets.forEach((m) => { if (m.on) { const p = model.magnetPoles(m); nPoles.push(p.N); sPoles.push(p.S); } });
        if (S.sol.on && S.sol.I !== 0) {
          const ux = Math.cos(rad(S.sol.angle)), uy = Math.sin(rad(S.sol.angle)), hl = SOL.L / 2, sg = Math.sign(S.sol.I);
          nPoles.push([S.sol.x + sg * ux * hl, S.sol.y + sg * uy * hl]); sPoles.push([S.sol.x - sg * ux * hl, S.sol.y - sg * uy * hl]);
        }
        for (const [px, py] of nPoles) for (let k = 0; k < seeds; k++) {
          const a = (2 * Math.PI * (k + 0.5)) / seeds;
          drawLine(g, T, model.trace(S, px + 0.006 * Math.cos(a), py + 0.006 * Math.sin(a), 1, 0.002, steps, sPoles), c.accent);
        }
        if (S.wire.on && S.wire.I !== 0) for (const r0 of [0.012, 0.024, 0.04, 0.06, 0.085]) {
          drawLine(g, T, model.trace(S, S.wire.x + r0, S.wire.y, 1, 0.002, steps, []), "#7c3aed");
        }
      }
      // solenoid
      {
        g.save(); g.translate(T.X(S.sol.x), T.Y(S.sol.y)); g.rotate(-rad(S.sol.angle));
        const L = SOL.L * T.s, R = SOL.R * T.s;
        g.globalAlpha = S.sol.on ? 1 : 0.35;
        g.strokeStyle = "#b45309"; g.lineWidth = 2;
        for (let i = 0; i <= 10; i++) { const xx = -L / 2 + (L * i) / 10; g.beginPath(); g.ellipse(xx, 0, 3, R, 0, 0, 2 * Math.PI); g.stroke(); }
        g.strokeStyle = c.text; g.lineWidth = 1; g.strokeRect(-L / 2, -R, L, R * 2);
        if (S.sol.on && S.sol.I !== 0) { const sg = Math.sign(S.sol.I); label(g, "N", sg * (L / 2 + 10), 5, "#dc2626", 13, "center"); label(g, "S", -sg * (L / 2 + 10), 5, "#2563eb", 13, "center"); }
        g.restore(); g.globalAlpha = 1;
        label(g, S.sol.on ? `solenoid ${S.sol.N} turns, ${fmt(S.sol.I, 2)} A` : "solenoid (off)", T.X(S.sol.x), T.Y(S.sol.y) + SOL.R * T.s + 16, c.muted, 11, "center");
      }
      // magnets
      S.magnets.forEach((m, i) => {
        g.save(); g.translate(T.X(m.x), T.Y(m.y)); g.rotate(-rad(m.angle));
        const L = (MAG.L + 0.012) * T.s, W = MAG.wid * T.s;
        g.globalAlpha = m.on ? 1 : 0.25;
        g.fillStyle = "#dc2626"; g.fillRect(0, -W / 2, L / 2, W);
        g.fillStyle = "#2563eb"; g.fillRect(-L / 2, -W / 2, L / 2, W);
        g.strokeStyle = c.text; g.lineWidth = 1; g.strokeRect(-L / 2, -W / 2, L, W);
        g.fillStyle = "#fff"; g.font = `bold ${Math.max(10, W * 0.7)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("N", L / 4, 1); g.fillText("S", -L / 4, 1);
        g.restore(); g.globalAlpha = 1;
        if (!m.on) label(g, `magnet ${i + 1} (off)`, T.X(m.x), T.Y(m.y) - W / 2 - 6, c.muted, 11, "center");
      });
      // wire
      {
        const px = T.X(S.wire.x), py = T.Y(S.wire.y);
        g.globalAlpha = S.wire.on ? 1 : 0.35;
        g.fillStyle = c.panel; g.strokeStyle = c.text; g.lineWidth = 2;
        g.beginPath(); g.arc(px, py, 10, 0, 2 * Math.PI); g.fill(); g.stroke();
        if (S.wire.I >= 0) { g.fillStyle = c.text; g.beginPath(); g.arc(px, py, 3, 0, 2 * Math.PI); g.fill(); }
        else { g.beginPath(); g.moveTo(px - 6, py - 6); g.lineTo(px + 6, py + 6); g.moveTo(px - 6, py + 6); g.lineTo(px + 6, py - 6); g.stroke(); }
        g.globalAlpha = 1;
        label(g, S.wire.on ? `${fmt(Math.abs(S.wire.I), 1)} A ${S.wire.I >= 0 ? "out" : "in"}` : "wire (off)", px, py + 24, c.muted, 11, "center");
      }
      // compass
      {
        const st = model.snapshot(S), px = T.X(S.compass.x), py = T.Y(S.compass.y), R = 16;
        g.fillStyle = c.panel; g.strokeStyle = c.text; g.lineWidth = 2;
        g.beginPath(); g.arc(px, py, R, 0, 2 * Math.PI); g.fill(); g.stroke();
        if (st.bearing != null && st.B > 1e-7) {
          const a = -rad(st.bearing);
          g.fillStyle = "#dc2626"; g.beginPath(); g.moveTo(px + R * 0.85 * Math.cos(a), py + R * 0.85 * Math.sin(a)); g.lineTo(px + 4 * Math.cos(a + Math.PI / 2), py + 4 * Math.sin(a + Math.PI / 2)); g.lineTo(px + 4 * Math.cos(a - Math.PI / 2), py + 4 * Math.sin(a - Math.PI / 2)); g.fill();
          g.fillStyle = c.muted; g.beginPath(); g.moveTo(px - R * 0.85 * Math.cos(a), py - R * 0.85 * Math.sin(a)); g.lineTo(px + 4 * Math.cos(a + Math.PI / 2), py + 4 * Math.sin(a + Math.PI / 2)); g.lineTo(px + 4 * Math.cos(a - Math.PI / 2), py + 4 * Math.sin(a - Math.PI / 2)); g.fill();
        } else label(g, "?", px, py + 5, c.muted, 14, "center");
        label(g, fmtB(st.B), px, py - R - 6, c.text, 12, "center");
      }
      label(g, "N ↑", w - 12, 18, c.muted, 12, "right");
    }

    const out = K.readouts([["B", "|B| at compass"], ["dir", "Needle points"], ["bw", "B from wire"], ["r", "Compass–wire distance"], ["bs", "B inside solenoid"], ["int", "Magnets 1 & 2"]]);
    const compassName = (b) => { if (b == null) return "anywhere (no field)"; const names = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"]; return `${names[Math.round(b / 45) % 8]} (${fmt(b, 0)}°)`; };
    function update() {
      const st = model.snapshot(S);
      out.set("B", fmtB(st.B));
      out.set("dir", compassName(st.bearing));
      out.set("bw", st.wireOn ? fmtB(st.Bwire) : "wire off");
      out.set("r", fmt(st.rWire * 100, 1) + " cm");
      out.set("bs", st.solenoidOn ? fmtB(st.Binside) : "solenoid off");
      out.set("int", st.interaction === "none" ? "—" : st.interaction === "attract" ? "attract" : "repel");
      onBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(isOn(i))));
    }
    const refresh = () => { draw(); update(); };

    const SEL = ["m0", "m1", "wire", "sol", "compass"];
    const isOn = (i) => (i < 2 ? S.magnets[i].on : i === 2 ? S.wire.on : S.sol.on);
    const objOf = (k) => (k === "m0" ? S.magnets[0] : k === "m1" ? S.magnets[1] : k === "wire" ? S.wire : k === "sol" ? S.sol : S.compass);
    const onBtns = ["Magnet 1", "Magnet 2", "Wire", "Solenoid"].map((t, i) => K.button(t, () => {
      if (i < 2) S.magnets[i].on = !S.magnets[i].on; else if (i === 2) S.wire.on = !S.wire.on; else S.sol.on = !S.sol.on;
      refresh(); K.changed();
    }, { "aria-pressed": "false" }));
    let sel = "compass";
    const selS = K.select({ label: "Move / turn", options: [["m0", "Magnet 1"], ["m1", "Magnet 2"], ["wire", "Wire"], ["sol", "Solenoid"], ["compass", "Compass"]], value: sel, onChange: (v) => { sel = v; } });
    const snap = (v) => Math.round(v / 0.005) * 0.005;
    const nudge = (dx, dy) => {
      const o = objOf(sel), st = sel === "compass" ? 0.005 : 0.01;
      o.x = clamp(snap(o.x + dx * st), 0, WORLD.w); o.y = clamp(snap(o.y + dy * st), 0, WORLD.h); refresh(); K.changed();
    };
    const moveBtns = h("div", { class: K.P + "btns" },
      K.button("←", () => nudge(-1, 0), { "aria-label": "Move left" }), K.button("→", () => nudge(1, 0), { "aria-label": "Move right" }),
      K.button("↑", () => nudge(0, 1), { "aria-label": "Move up" }), K.button("↓", () => nudge(0, -1), { "aria-label": "Move down" }),
      K.button("Rotate 45°", () => { const o = objOf(sel); if ("angle" in o) { o.angle = (o.angle + 45) % 360; refresh(); K.changed(); } }),
      K.button("Flip", () => { const o = objOf(sel); if ("angle" in o) o.angle = (o.angle + 180) % 360; else if (sel === "wire") { S.wire.I = -S.wire.I; iS.set(S.wire.I); } refresh(); K.changed(); }));
    const iS = K.slider({ label: "Wire current (+ out of page, − into page)", min: -10, max: 10, step: 0.5, value: S.wire.I, fmt: (v) => `${fmt(v, 1)} A`, onInput: (v) => { S.wire.I = v; refresh(); } });
    const nS = K.slider({ label: "Solenoid turns N (length 8 cm)", min: 10, max: 200, step: 10, value: S.sol.N, fmt: (v) => v + " turns", onInput: (v) => { S.sol.N = v; refresh(); } });
    const isS = K.slider({ label: "Solenoid current", min: -3, max: 3, step: 0.25, value: S.sol.I, fmt: (v) => fmt(v, 2) + " A", onInput: (v) => { S.sol.I = v; refresh(); } });
    const linesT = K.toggle({ label: "Field lines", checked: true, onChange: (v) => { lines = v; draw(); } });
    const filT = K.toggle({ label: "Iron filings", checked: false, onChange: (v) => { filings = v; draw(); } });

    // Drag anything (compass first).
    let dragK = null;
    K.pointer(view.cv, {
      down(px, py) {
        const T = tf(), x = T.wx(px), y = T.wy(py), near = (o, r) => Math.hypot(x - o.x, y - o.y) < r;
        if (near(S.compass, 20 / T.s)) dragK = "compass";
        else if (near(S.wire, 16 / T.s)) dragK = "wire";
        else if (near(S.magnets[1], MAG.L / 2 + 0.008) && S.magnets[1].on) dragK = "m1";
        else if (near(S.magnets[0], MAG.L / 2 + 0.008)) dragK = "m0";
        else if (near(S.magnets[1], MAG.L / 2 + 0.008)) dragK = "m1";
        else if (model.solenoidInside(S.sol, x, y)) dragK = "sol";
        else return false;
        sel = dragK; selS.set(sel);
        return true;
      },
      move(px, py, e, active) {
        if (!active || !dragK) return;
        const T = tf(), o = objOf(dragK);
        o.x = clamp(snap(T.wx(px)), 0, WORLD.w); o.y = clamp(snap(T.wy(py)), 0, WORLD.h); refresh();
      },
      up() { dragK = null; K.changed(); },
    });

    K.layout(
      [view.el, h("div", { class: K.P + "btns", role: "group", "aria-label": "Switch sources on or off" }, onBtns), h("div", { class: K.P + "btns" }, linesT.el, filT.el)],
      [K.heading("Move & turn"), selS.el, moveBtns, K.heading("Currents"), iS.el, nS.el, isS.el, out.el,
        h("p", { class: K.P + "note", text: "Top view, 40 cm × 24 cm table. Drag objects or use the buttons. The red end of the compass needle points along the field. Earth's weak field (about 50 µT) is ignored." })]
    );
    refresh();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Switch on both magnets and arrange them so they **attract** each other.",
      check: (s) => s.magnets === 2 && s.interaction === "attract",
      hint: "Unlike poles attract. Magnet 2 starts with its N pole facing magnet 1's N pole: select it and press **Flip**." },
    { text: "Move the compass to a spot where its needle points **north** (straight up the screen, within 10°).",
      check: (s) => s.bearing != null && s.B > 1e-6 && Math.abs(((s.bearing - 90 + 540) % 360) - 180) <= 10,
      hint: "Field lines run from N to S. Try just beside a magnet's middle on the side where the lines run upward, or turn the magnet with **Rotate 45°**." },
    { text: "With **only the wire** switched on, make the field at the compass exactly **40 µT**, double what 2 A gives at 2 cm.",
      check: (s) => s.wireOn && s.magnets === 0 && !s.solenoidOn && Math.abs(s.B - 4e-5) <= 1e-6,
      hint: "$B = \\dfrac{\\mu_0 I}{2\\pi r}$: at $r = 2$ cm, 2 A gives 20 µT, so double the current to 4 A (or halve the distance to 1 cm)." },
    { text: "With two magnets facing **like poles**, find a **neutral point** where their fields cancel.",
      check: (s) => s.neutral,
      hint: "Switch on magnet 2 (its N faces magnet 1's N) and move the compass to the middle of the gap between the two N poles. Fine-tune with the arrow buttons." },
    { text: "Switch on the **solenoid** and make the field inside it at least **3 mT**.",
      check: (s) => s.solenoidOn && s.Binside >= 3e-3,
      hint: "$B = \\mu_0 n I = \\mu_0 \\dfrac{N}{L} I$ with $L = 0.08$ m. With 200 turns you need about 1 A or more." },
  ],

  quiz(r) {
    const out = [];
    // 1. wire field
    const I1 = r.pick([1, 2, 3, 4, 5, 10]), rc = r.pick([1, 2, 4, 5, 10]);
    const B1 = model.wireB(I1, rc / 100) * 1e6;
    out.push(numP({
      q: `A long straight wire carries ${I1} A. What is the magnetic field ${rc} cm from it, in microteslas (µT)? Use $\\mu_0 = 4\\pi \\times 10^{-7}$ T·m/A.`,
      value: round(B1, 1), tol: 0.1, unit: "µT",
      hints: ["$B = \\dfrac{\\mu_0 I}{2\\pi r}$, which simplifies to $B = 2 \\times 10^{-7} \\dfrac{I}{r}$.", `Put $r = ${fmt(rc / 100, 2)}$ m.`],
      steps: [`$B = 2 \\times 10^{-7} \\times \\dfrac{${I1}}{${fmt(rc / 100, 2)}} = ${fmt(B1 * 1e-6, 8)}$ T $= ${fmt(round(B1, 1), 1)}$ µT`],
      data: { I: I1, r: rc / 100 },
    }));
    // 2. solenoid
    const N2 = r.pick([100, 200, 300, 400, 500]), L2 = r.pick([10, 20, 25, 50]), I2 = r.pick([0.5, 1, 2, 3]);
    const B2 = model.solenoidB(N2, L2 / 100, I2) * 1e3;
    out.push(numP({
      q: `A solenoid ${L2} cm long has ${N2} turns and carries ${I2} A. What is the field inside it, in millitesla to 2 decimal places?`,
      value: round(B2, 2), tol: 0.01, unit: "mT",
      hints: ["$B = \\mu_0 n I$, where $n = N / L$ is turns per metre.", `$n = ${N2} / ${fmt(L2 / 100, 2)} = ${fmt(N2 / (L2 / 100), 0)}$ turns per metre.`],
      steps: [`$B = 4\\pi \\times 10^{-7} \\times ${fmt(N2 / (L2 / 100), 0)} \\times ${I2} = ${fmt(B2 / 1e3, 6)}$ T $\\approx ${fmt(round(B2, 2), 2)}$ mT`],
      data: { N: N2, L: L2 / 100, I: I2 },
    }));
    // 3. scaling
    const k = r.pick([2, 3, 4]), what = r.int(0, 1);
    const q3 = what ? `You move a compass ${k} times farther from a long straight wire. The field there becomes…` : `The current in a long straight wire is made ${k} times bigger. The field at the same point becomes…`;
    const corr = what ? `${k} times weaker` : `${k} times stronger`;
    out.push(choiceP(r, { q: q3, correct: corr, wrong: [what ? `${k} times stronger` : `${k} times weaker`, what ? `${k * k} times weaker` : `${k * k} times stronger`, "unchanged"],
      hints: ["$B = \\dfrac{\\mu_0 I}{2\\pi r}$: $B$ is proportional to $I$ and to $1/r$."], steps: [`Since $B \\propto I / r$, the field becomes ${corr}.`], data: { k, what } }));
    // 4. right-hand rule
    const out4 = r.chance();
    out.push(choiceP(r, { q: `Looking at the page, a wire carries current ${out4 ? "**out of** the page (toward you)" : "**into** the page (away from you)"}. Which way do the field lines circle round it?`,
      correct: out4 ? "anticlockwise" : "clockwise", wrong: [out4 ? "clockwise" : "anticlockwise", "straight out from the wire like spokes", "there is no magnetic field"],
      hints: ["Point your right thumb along the current; your fingers curl the way the field goes."], steps: [`Thumb ${out4 ? "toward you" : "away from you"}: the fingers curl ${out4 ? "anticlockwise" : "clockwise"}.`], data: { outOfPage: out4 } }));
    // 5. poles
    const pair = r.pick([["N", "N", "repel"], ["S", "S", "repel"], ["N", "S", "attract"], ["S", "N", "attract"]]);
    out.push(choiceP(r, { q: `The ${pair[0]} pole of one bar magnet is brought near the ${pair[1]} pole of another. The magnets…`,
      correct: pair[2] === "repel" ? "push apart (repel)" : "pull together (attract)", wrong: [pair[2] === "repel" ? "pull together (attract)" : "push apart (repel)", "do nothing", "lose their magnetism"],
      hints: ["Like poles repel, unlike poles attract."], steps: [`${pair[0]} and ${pair[1]} are ${pair[2] === "repel" ? "like" : "unlike"} poles, so they ${pair[2]}.`], data: { a: pair[0], b: pair[1] } }));
    return out;
  },
};
