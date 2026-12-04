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

/* =========================== circuits: pure model =========================== */
const GMIN = 1e-9, WIRE_R = 1e-3, CELL_V = 1.5, SHORT_A = 10;
const partR = (p) => (p.type === "wire" ? WIRE_R : p.R);
// Gaussian elimination with partial pivoting (A is copied).
function gaussSolve(A, z) {
  const n = z.length, M = A.map((row, i) => [...row, z[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) continue;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c || M[r][c] === 0) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-300 ? 0 : row[n] / row[i]));
}

export const model = {
  CELL_V, WIRE_R, SHORT_A,
  ohmCurrent: (V, R) => V / R,
  ohmVoltage: (I, R) => I * R,
  power: (V, I) => V * I,
  series: (rs) => rs.reduce((s, r) => s + r, 0),
  parallel: (rs) => 1 / rs.reduce((s, r) => s + 1 / r, 0),
  /* Modified nodal analysis. Node 0 is ground. parts: {type:"battery", a:-, b:+, V} or
     {type:"resistor"|"bulb"|"wire", a, b, R, closed}. closed === false means an open switch.
     Returns { V: node voltages, parts: [{...part, current (a->b, or delivered for a battery), voltage, power}] }. */
  solve({ nodes, parts }) {
    const srcs = parts.filter((p) => p.type === "battery" && p.closed !== false);
    const N = nodes - 1 + srcs.length;
    const A = Array.from({ length: N }, () => new Array(N).fill(0)), z = new Array(N).fill(0);
    for (let i = 1; i < nodes; i++) A[i - 1][i - 1] += GMIN;
    for (const p of parts) {
      if (p.type === "battery" || p.closed === false) continue;
      const G = 1 / partR(p), a = p.a, b = p.b;
      if (a) A[a - 1][a - 1] += G;
      if (b) A[b - 1][b - 1] += G;
      if (a && b) { A[a - 1][b - 1] -= G; A[b - 1][a - 1] -= G; }
    }
    srcs.forEach((p, k) => {
      const r = nodes - 1 + k;
      if (p.b) { A[p.b - 1][r] += 1; A[r][p.b - 1] += 1; }
      if (p.a) { A[p.a - 1][r] -= 1; A[r][p.a - 1] -= 1; }
      z[r] = p.V;
    });
    const x = gaussSolve(A, z);
    const V = [0, ...x.slice(0, nodes - 1)];
    const out = parts.map((p) => {
      if (p.type === "battery") {
        const k = srcs.indexOf(p);
        const I = k < 0 ? 0 : -x[nodes - 1 + k];
        return { ...p, current: I, voltage: k < 0 ? 0 : p.V, power: k < 0 ? 0 : I * p.V };
      }
      if (p.closed === false) return { ...p, current: 0, voltage: V[p.a] - V[p.b], power: 0 };
      const dv = V[p.a] - V[p.b], I = dv / partR(p);
      return { ...p, current: I, voltage: dv, power: I * dv };
    });
    return { V, parts: out };
  },
  /* The builder's layouts. st = { mode: "series"|"parallel"|"mixed", cells, main: bool, slots: [{type, R, closed}] }.
     Nodes: 0 = battery -, 1 = battery +, 2 = after the main switch. */
  buildCircuit(st) {
    const parts = [{ type: "battery", a: 0, b: 1, V: st.cells * CELL_V }, { type: "wire", a: 1, b: 2, closed: st.main !== false, main: true }];
    const n = st.slots.length;
    let nodes = 3;
    const add = (i, a, b) => { const s = st.slots[i]; if (s.type !== "empty") parts.push({ type: s.type, a, b, R: s.R, closed: s.closed !== false, slot: i }); };
    if (st.mode === "series") { st.slots.forEach((_, i) => add(i, 2 + i, i === n - 1 ? 0 : 3 + i)); nodes = n + 2; }
    else if (st.mode === "parallel") st.slots.forEach((_, i) => add(i, 2, 0));
    else { add(0, 2, 3); for (let i = 1; i < n; i++) add(i, 3, 0); nodes = 4; }
    return { nodes, parts };
  },
  analyze(st) {
    const sol = model.solve(model.buildCircuit(st));
    const bat = sol.parts[0], V = bat.voltage, I = bat.current;
    const slots = st.slots.map((s, i) => {
      const p = sol.parts.find((q) => q.slot === i);
      const current = p ? Math.abs(p.current) : 0, voltage = p ? Math.abs(p.voltage) : 0, power = p ? Math.abs(p.power) : 0;
      return { type: s.type, R: s.R, closed: s.closed !== false, current, voltage, power, signed: p ? p.current : 0, lit: s.type === "bulb" && power >= 0.02 };
    });
    return { voltage: V, batteryCurrent: I, Req: I > 1e-6 ? V / I : Infinity, totalPower: V * I, short: I > SHORT_A, slots, V: sol.V };
  },
};

/* =========================== circuits: sim =========================== */
const DEFAULT = () => ({ mode: "series", cells: 1, main: true, slots: [{ type: "bulb", R: 10, closed: true }, { type: "wire", R: 10, closed: true }, { type: "wire", R: 10, closed: true }, { type: "wire", R: 10, closed: true }] });
const TYPE_NAMES = { bulb: "Bulb", resistor: "Resistor", wire: "Wire", empty: "Nothing (gap)" };

export default {
  id: "circuits",
  title: "Circuit builder",
  area: "science",
  category: "physics",
  grades: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "💡",
  desc: "Wire batteries, bulbs, resistors and switches in series or parallel and watch the current flow.",
  lesson: `# What to explore
Pick a **layout** (series, parallel or mixed), then fill the four slots with bulbs, resistors, plain wire or a gap. Every slot has its own switch, and there is a main switch next to the battery. Add battery cells to raise the voltage. The moving dots show electrons drifting through the wires: faster dots mean more current.

Try these: put two bulbs in series, then in parallel. Which pair glows brighter? Open one bulb's switch in each layout — what happens to the other bulb?

# The science
A battery pushes charge around a closed loop. The push is the **voltage** $V$ (volts), the flow is the **current** $I$ (amps) and anything that limits the flow has **resistance** $R$ (ohms). They are linked by **Ohm's law**: $V = IR$.

In **series** the same current passes through every part and the resistances add: $R = R_1 + R_2 + \\ldots$ One gap anywhere stops everything. In **parallel** each branch gets the full battery voltage, and the total resistance is smaller than any single branch: $\\dfrac{1}{R} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2} + \\ldots$ A bulb's brightness follows the **power** it uses, $P = VI = I^2R$. A plain wire straight across the battery is a **short circuit**: almost no resistance, a huge current, and a hot, quickly drained battery. (Electrons actually drift from the $-$ terminal to the $+$ terminal; "conventional current" is drawn the other way.)`,

  mount(root, ctx) {
    const K = makeKit("circuits", root, ctx, `.sim-circuits-slot{display:grid;gap:6px;padding:8px;border:1px solid var(--line);border-radius:10px;background:var(--panel-2)}`);
    let S = DEFAULT();
    let R = model.analyze(S), t = 0;
    const recompute = () => { R = model.analyze(S); update(); draw(); };

    const view = K.canvas({ aspect: 0.62, minH: 300, maxH: 560, label: "Circuit diagram with battery, switches and the four slots", draw: () => draw() });

    function geometry() {
      const w = view.w, hh = view.h, L = 30, Rr = w - 34, T = 46, B = hh - 54, mid = (T + B) / 2, W = Rr - L;
      const segs = [], comps = [], Ib = R.batteryCurrent, sl = R.slots;
      comps.push({ kind: "battery", x: L, y: mid, vertical: true });
      segs.push([L, B, L, T, Ib]);
      if (S.mode === "series") {
        comps.push({ kind: "main", x: L + W * 0.2, y: B, vertical: false });
        segs.push([L, T, Rr, T, Ib], [Rr, T, Rr, B, Ib], [Rr, B, L, B, Ib]);
        comps.push({ kind: "slot", i: 0, x: L + W * 0.36, y: T }, { kind: "slot", i: 1, x: L + W * 0.76, y: T },
          { kind: "slot", i: 2, x: Rr, y: mid, vertical: true }, { kind: "slot", i: 3, x: L + W * 0.62, y: B });
      } else {
        const first = S.mode === "parallel" ? 0 : 1;
        const fr = S.mode === "parallel" ? [0.34, 0.56, 0.78, 1] : [0, 0.56, 0.78, 1];
        const xs = fr.map((f) => L + W * f);
        comps.push(S.mode === "parallel" ? { kind: "main", x: L + W * 0.13, y: T } : { kind: "main", x: L + W * 0.25, y: B });
        if (S.mode === "mixed") comps.push({ kind: "slot", i: 0, x: L + W * 0.34, y: T });
        segs.push([L, T, xs[first], T, Ib], [xs[first], B, L, B, Ib]);
        for (let i = first; i < 4; i++) {
          const rest = sl.slice(i + 1).reduce((s, q) => s + q.signed, 0);
          if (i < 3) segs.push([xs[i], T, xs[i + 1], T, rest], [xs[i + 1], B, xs[i], B, rest]);
          if (S.slots[i].type !== "empty") { segs.push([xs[i], T, xs[i], B, sl[i].signed]); comps.push({ kind: "slot", i, x: xs[i], y: mid, vertical: true }); }
          else comps.push({ kind: "emptyBranch", i, x: xs[i], T, B });
        }
      }
      return { segs, comps, L, Rr, T, B };
    }

    function glyphSwitch(g, x0, closed, c) {
      g.strokeStyle = c.text; g.lineWidth = 2.5; g.beginPath();
      if (closed) { g.moveTo(x0, 0); g.lineTo(x0 + 30, 0); }
      else { g.moveTo(x0, 0); g.lineTo(x0 + 27, -14); }
      g.stroke();
      g.fillStyle = c.text; for (const xx of [x0, x0 + 30]) { g.beginPath(); g.arc(xx, 0, 3, 0, 2 * Math.PI); g.fill(); }
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const G = geometry();
      // wires
      g.strokeStyle = c.muted; g.lineWidth = 3; g.lineCap = "round";
      for (const [x1, y1, x2, y2] of G.segs) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
      // electrons (move opposite to conventional current)
      const sp = K.lowEnd ? 34 : 20;
      g.fillStyle = "#0ea5e9";
      for (const [x1, y1, x2, y2, I] of G.segs) {
        if (Math.abs(I) < 1e-4) continue;
        const len = Math.hypot(x2 - x1, y2 - y1), off = ((-t * clamp(I * 90, -420, 420)) % sp + sp) % sp;
        for (let d = off; d < len; d += sp) { const f = d / len; g.beginPath(); g.arc(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, 2.6, 0, 2 * Math.PI); g.fill(); }
      }
      // components
      for (const cp of G.comps) {
        if (cp.kind === "emptyBranch") {
          g.strokeStyle = c.line; g.setLineDash([4, 6]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(cp.x, cp.T); g.lineTo(cp.x, cp.B); g.stroke(); g.setLineDash([]);
          const my = (cp.T + cp.B) / 2;
          g.fillStyle = c.panel2; g.fillRect(cp.x - 20, my - 8, 40, 16);
          label(g, "empty", cp.x, my, c.muted, 11, "center", "middle");
          label(g, `${cp.i + 1}`, cp.x - 18, my - 40, c.muted, 13, "center", "middle");
          continue;
        }
        g.save(); g.translate(cp.x, cp.y); if (cp.vertical) g.rotate(Math.PI / 2);
        if (cp.kind === "battery") {
          g.rotate(Math.PI); // local +x = up on screen (toward +)
          g.fillStyle = c.panel2; g.fillRect(-26, -20, 52, 40);
          g.strokeStyle = c.text; g.lineWidth = 2;
          g.beginPath(); g.moveTo(-26, 0); g.lineTo(-10, 0); g.moveTo(10, 0); g.lineTo(26, 0); g.stroke();
          g.lineWidth = 3; g.beginPath(); g.moveTo(-10, -9); g.lineTo(-10, 9); g.moveTo(2, -9); g.lineTo(2, 9); g.stroke();
          g.lineWidth = 2; g.beginPath(); g.moveTo(-4, -16); g.lineTo(-4, 16); g.moveTo(8, -16); g.lineTo(8, 16); g.stroke();
          g.restore();
          label(g, "+", cp.x - 12, cp.y - 20, c.text, 14, "right");
          label(g, "−", cp.x - 12, cp.y + 28, c.text, 14, "right");
          label(g, fmt(R.voltage, 1) + " V", cp.x + 22, cp.y, c.text, 13, "left", "middle");
          continue;
        }
        if (cp.kind === "main") {
          g.fillStyle = c.panel2; g.fillRect(-20, -18, 40, 26);
          glyphSwitch(g, -15, S.main, c);
          g.restore();
          label(g, "main", cp.x, cp.y + (S.mode === "parallel" ? -14 : 18), c.muted, 11, "center", "middle");
          continue;
        }
        const s = S.slots[cp.i], info = R.slots[cp.i];
        g.fillStyle = c.panel2; g.fillRect(-46, -20, 84, 34);
        g.strokeStyle = c.text; g.lineWidth = 2.5;
        glyphSwitch(g, -44, s.closed, c);
        g.beginPath(); g.moveTo(-14, 0); g.lineTo(-8, 0); g.moveTo(34, 0); g.lineTo(38, 0); g.stroke();
        if (s.type === "resistor") {
          g.beginPath(); g.moveTo(-8, 0);
          for (let k = 0; k < 6; k++) g.lineTo(-4 + k * 7, k % 2 ? 7 : -7);
          g.lineTo(34, 0); g.stroke();
        } else if (s.type === "wire") {
          g.beginPath(); g.moveTo(-8, 0); g.lineTo(34, 0); g.stroke();
        } else if (s.type === "empty") {
          g.fillStyle = c.text; for (const xx of [-8, 34]) { g.beginPath(); g.arc(xx, 0, 3, 0, 2 * Math.PI); g.fill(); }
        } else {
          g.beginPath(); g.moveTo(-8, 0); g.lineTo(0, 0); g.moveTo(26, 0); g.lineTo(34, 0); g.stroke();
        }
        g.restore();
        if (s.type === "bulb") {
          // bulb centre in screen coordinates
          const bx = cp.vertical ? cp.x : cp.x + 13, by = cp.vertical ? cp.y + 13 : cp.y;
          const b = clamp(Math.sqrt(info.power / 1.2), 0, 1);
          if (b > 0.02) {
            const rad = 16 + 30 * b, gr = g.createRadialGradient(bx, by, 4, bx, by, rad);
            gr.addColorStop(0, `rgba(255,214,10,${0.9 * b + 0.1})`); gr.addColorStop(1, "rgba(255,214,10,0)");
            g.fillStyle = gr; g.beginPath(); g.arc(bx, by, rad, 0, 2 * Math.PI); g.fill();
          }
          g.fillStyle = b > 0.02 ? `rgba(255,236,120,${0.4 + 0.6 * b})` : c.panel;
          g.strokeStyle = c.text; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, 13, 0, 2 * Math.PI); g.fill(); g.stroke();
          g.beginPath(); g.moveTo(bx - 6, by + 6); g.lineTo(bx - 3, by - 4); g.lineTo(bx, by + 2); g.lineTo(bx + 3, by - 4); g.lineTo(bx + 6, by + 6); g.stroke();
        }
        const tx = cp.vertical ? cp.x : cp.x, ty = cp.vertical ? cp.y + 52 : cp.y + 26;
        label(g, `${cp.i + 1}`, cp.vertical ? cp.x - 18 : cp.x - 54, cp.vertical ? cp.y - 40 : cp.y - 10, c.accent, 13, "center", "middle");
        if (s.type !== "empty") {
          const txt = fmt(info.current, 2) + " A";
          g.font = "12px system-ui, sans-serif";
          const tw = g.measureText(txt).width + 6;
          g.fillStyle = c.panel2; g.fillRect(tx - tw / 2, ty - 8, tw, 16);
          label(g, txt, tx, ty, c.text, 12, "center", "middle");
        }
      }
      if (R.short) label(g, "⚠ Short circuit! Huge current.", w / 2, hh - 16, "#dc2626", 14, "center", "middle");
      else if (R.batteryCurrent < 1e-4) label(g, "No complete loop — no current.", w / 2, hh - 16, c.muted, 13, "center", "middle");
    }

    const loop = K.loop((dt) => { t += dt; draw(); });

    // ---- controls ----
    const cells = K.slider({ label: "Battery cells (1.5 V each)", min: 1, max: 8, step: 1, value: S.cells, fmt: (v) => `${v} × 1.5 V = ${fmt(v * 1.5, 1)} V`, onInput: (v) => { S.cells = v; recompute(); } });
    const mode = K.select({ label: "Layout", value: S.mode, options: [["series", "Series (one loop)"], ["parallel", "Parallel (four branches)"], ["mixed", "Mixed (slot 1 in series, 2–4 in parallel)"]],
      onChange: (v) => {
        S.mode = v;
        // helpful swap: a plain wire as a parallel branch would short the battery; a gap in series breaks the loop
        S.slots.forEach((s, i) => {
          const branch = v === "parallel" || (v === "mixed" && i > 0);
          if (branch && s.type === "wire") s.type = "empty";
          if (!branch && s.type === "empty") s.type = "wire";
        });
        syncSlots(); recompute();
      } });
    const main = K.toggle({ label: "Main switch closed", checked: true, onChange: (v) => { S.main = v; recompute(); } });
    const slotUI = S.slots.map((s, i) => {
      const lineEl = h("p", { class: K.P + "note" });
      const type = K.select({ label: `Slot ${i + 1}`, value: s.type, options: Object.entries(TYPE_NAMES), onChange: (v) => {
        const q = S.slots[i];
        q.type = v;
        if (v === "bulb") q.R = clamp(q.R, 5, 20);
        syncSlots(); recompute();
      } });
      const res = K.slider({ label: "Resistance", min: 5, max: 50, step: 1, value: s.R, fmt: (v) => v + " Ω", onInput: (v) => { S.slots[i].R = v; recompute(); } });
      const sw = K.toggle({ label: "Switch closed", checked: true, onChange: (v) => { S.slots[i].closed = v; recompute(); } });
      const box = h("div", { class: K.P + "slot" }, type.el, res.el, sw.el, lineEl);
      return { type, res, sw, lineEl, box };
    });
    function syncSlots() {
      S.slots.forEach((s, i) => {
        const u = slotUI[i];
        u.type.set(s.type); u.sw.set(s.closed);
        u.res.input.max = s.type === "bulb" ? 20 : 50;
        u.res.set(s.R);
        u.res.el.hidden = !(s.type === "bulb" || s.type === "resistor");
      });
    }
    const out = K.readouts([["V", "Battery voltage"], ["I", "Battery current"], ["Req", "Total resistance"], ["P", "Total power"]]);
    const msg = h("div", { class: K.P + "msg", role: "status" });

    function update() {
      out.set("V", fmt(R.voltage, 1) + " V");
      out.set("I", fmt(R.batteryCurrent, 3) + " A");
      out.set("Req", Number.isFinite(R.Req) && R.Req < 1e6 ? fmt(R.Req, 2) + " Ω" : "open (∞)");
      out.set("P", fmt(R.totalPower, 2) + " W");
      R.slots.forEach((q, i) => {
        const s = S.slots[i];
        slotUI[i].lineEl.textContent = s.type === "empty" ? (S.mode === "series" || (S.mode === "mixed" && i === 0) ? "Gap: breaks the loop." : "No branch here.")
          : `I = ${fmt(q.current, 3)} A · V = ${fmt(q.voltage, 2)} V · P = ${fmt(q.power, 2)} W${q.lit ? " · lit" : ""}`;
      });
      msg.textContent = R.short ? "Short circuit! Open a switch or add resistance." : "";
    }

    const reset = () => { S = DEFAULT(); cells.set(1); mode.set("series"); main.set(true); syncSlots(); recompute(); };
    K.layout(
      [view.el, K.transport(loop, { onStep: () => { t += 0.1; draw(); }, onReset: reset, playLabel: "Animate electrons", pauseLabel: "Freeze electrons" }), msg],
      [K.heading("Power"), cells.el, main.el, mode.el, K.heading("Slots"), ...slotUI.map((u) => u.box), K.heading("Meters"), out.el]
    );
    syncSlots(); update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        return { mode: S.mode, cells: S.cells, voltage: R.voltage, main: S.main, batteryCurrent: R.batteryCurrent, Req: R.Req, short: R.short, totalPower: R.totalPower,
          slots: R.slots.map((q) => ({ type: q.type, R: q.R, closed: q.closed, current: q.current, voltage: q.voltage, power: q.power, lit: q.lit })) };
      },
    };
  },

  challenges: [
    { text: "Light a bulb.", check: (s) => !s.short && s.slots.some((q) => q.lit),
      hint: "A bulb needs a complete loop: main switch closed, the bulb's own switch closed and no gaps in its path." },
    { text: "Make a bulb glow **twice as bright** as the starting 1.5 V, 10 Ω bulb (power 0.45 W, within 7%).",
      check: (s) => !s.short && s.slots.some((q) => q.type === "bulb" && Math.abs(q.power - 0.45) <= 0.45 * 0.07),
      hint: "Brightness follows power, $P = V^2/R$. With 1.5 V, which bulb resistance gives $0.45$ W? Or try more cells with other bulbs in series." },
    { text: "Make the battery deliver exactly **0.5 A** (within 2%).", check: (s) => !s.short && Math.abs(s.batteryCurrent - 0.5) <= 0.01,
      hint: "Ohm's law: $R = V / I$. With 2 cells (3 V) you need a total of 6 Ω." },
    { text: "Build a **parallel** circuit where one bulb's switch is open but another bulb stays lit.",
      check: (s) => s.mode === "parallel" && !s.short && s.slots.some((q) => q.type === "bulb" && !q.closed) && s.slots.some((q) => q.lit),
      hint: "Put bulbs in two branches, then untick “Switch closed” under one of them." },
    { text: "Make the total resistance **smaller than the smallest** bulb or resistor in the circuit (use at least two).",
      check: (s) => {
        const act = s.slots.filter((q) => (q.type === "bulb" || q.type === "resistor") && q.closed && q.current > 1e-4);
        return !s.short && act.length >= 2 && Number.isFinite(s.Req) && s.Req < Math.min(...act.map((q) => q.R)) - 1e-6;
      },
      hint: "Parallel branches give the current extra paths, so the total resistance drops below every single branch." },
  ],

  quiz(r) {
    const out = [];
    // 1. Ohm's law
    const n = r.int(1, 6), V = n * 1.5, R1 = r.pick([2, 3, 5, 6, 10, 12, 15, 20]), I = model.ohmCurrent(V, R1);
    out.push(numP({ q: `A ${fmt(V, 1)} V battery is connected to a single ${R1} Ω resistor. What current flows? Give your answer in amps to 2 decimal places.`,
      value: round(I, 2), tol: 0.01, unit: "A",
      hints: ["Ohm's law links voltage, current and resistance: $V = IR$.", "Rearrange for current: $I = \\dfrac{V}{R}$."],
      steps: [`$I = \\dfrac{V}{R} = \\dfrac{${fmt(V, 1)}}{${R1}} \\approx ${fmt(I, 2)}$ A`], data: { V, R: R1 } }));
    // 2. series circuit
    const ra = r.int(2, 12), rb = r.int(2, 12), Vs = r.pick([3, 6, 9, 12]), Rs = model.series([ra, rb]), Is = Vs / Rs, Va = Is * ra;
    if (r.chance()) {
      out.push(numP({ q: `Resistors of ${ra} Ω and ${rb} Ω are in series with a ${Vs} V battery. What is the current in the circuit, to 2 decimal places?`,
        value: round(Is, 2), tol: 0.01, unit: "A",
        hints: ["In series, resistances add.", `Total resistance $= ${ra} + ${rb} = ${Rs}$ Ω; now use $I = V/R$.`],
        steps: [`$R = ${ra} + ${rb} = ${Rs}$ Ω`, `$I = \\dfrac{${Vs}}{${Rs}} \\approx ${fmt(Is, 2)}$ A`], data: { ra, rb, V: Vs } }));
    } else {
      out.push(numP({ q: `Resistors of ${ra} Ω and ${rb} Ω are in series with a ${Vs} V battery. What is the voltage across the ${ra} Ω resistor, to 2 decimal places?`,
        value: round(Va, 2), tol: 0.01, unit: "V",
        hints: ["Find the current first: in series the resistances add, and the same current flows through both.", "Then $V = IR$ for the one resistor."],
        steps: [`$R = ${ra} + ${rb} = ${Rs}$ Ω, so $I = \\dfrac{${Vs}}{${Rs}} \\approx ${fmt(Is, 3)}$ A`, `$V = IR = ${fmt(Is, 3)} \\times ${ra} \\approx ${fmt(Va, 2)}$ V`], data: { ra, rb, V: Vs } }));
    }
    // 3. parallel equivalent
    const [p1, p2] = r.pick([[6, 3], [4, 4], [10, 15], [12, 6], [20, 5], [8, 24], [30, 60], [6, 12], [10, 10]]), Rp = model.parallel([p1, p2]);
    out.push(numP({ q: `What is the total resistance of a ${p1} Ω resistor and a ${p2} Ω resistor connected in parallel?`,
      value: round(Rp, 2), tol: 0.01, unit: "Ω",
      hints: ["For parallel branches, $\\dfrac{1}{R} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2}$.", "For two resistors this simplifies to $R = \\dfrac{R_1 R_2}{R_1 + R_2}$."],
      steps: [`$R = \\dfrac{${p1} \\times ${p2}}{${p1} + ${p2}} = \\dfrac{${p1 * p2}}{${p1 + p2}} \\approx ${fmt(Rp, 2)}$ Ω`], data: { r1: p1, r2: p2 } }));
    // 4. conceptual
    const v = r.int(0, 2);
    if (v === 0) out.push(choiceP(r, { q: "Two bulbs are wired in **series** with a battery. One bulb burns out (its filament breaks). What happens to the other bulb?",
      correct: "It goes out", wrong: ["It gets brighter", "It stays exactly the same", "It gets dimmer but stays on"],
      hints: ["In series there is only one path for the charge."], steps: ["The broken filament is a gap in the only loop, so no current flows anywhere and the other bulb goes out."], data: { variant: "series-break" } }));
    else if (v === 1) out.push(choiceP(r, { q: "Two identical bulbs are wired in **parallel** with a battery. One bulb is unscrewed. What happens to the other bulb?",
      correct: "It stays lit at the same brightness", wrong: ["It goes out", "It gets twice as bright", "It gets dimmer"],
      hints: ["Each parallel branch is connected straight across the battery."], steps: ["The other branch still has the full battery voltage across it, so its current and brightness do not change (for an ideal battery)."], data: { variant: "parallel-break" } }));
    else out.push(choiceP(r, { q: "Two identical bulbs are connected to the same battery, first in series and then in parallel. In which arrangement does each bulb glow brighter?",
      correct: "Parallel", wrong: ["Series", "Both the same", "It depends on the wire colour"],
      hints: ["Compare the voltage across each bulb in the two layouts."], steps: ["In series each bulb gets half the voltage; in parallel each gets the full voltage, so each uses more power and glows brighter."], data: { variant: "compare" } }));
    // 5. power
    const Vb = r.pick([1.5, 3, 4.5, 6, 9, 12]), Rb = r.pick([3, 5, 6, 10, 12, 15, 20]), P = Vb * Vb / Rb;
    out.push(numP({ q: `A ${Rb} Ω bulb is connected across a ${fmt(Vb, 1)} V battery. How much power does it use? Give your answer in watts to 2 decimal places.`,
      value: round(P, 2), tol: 0.01, unit: "W",
      hints: ["Power is $P = VI$.", "Since $I = V/R$, power is also $P = \\dfrac{V^2}{R}$."],
      steps: [`$P = \\dfrac{V^2}{R} = \\dfrac{${fmt(Vb, 1)}^2}{${Rb}} \\approx ${fmt(P, 2)}$ W`], data: { V: Vb, R: Rb } }));
    return out;
  },
};
