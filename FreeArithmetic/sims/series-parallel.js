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

/* =========================== series-parallel: pure model =========================== */
const KINDS = ["wire", "resistor", "bulb", "switch-on", "switch-off", "open"];
const KIND_NAMES = { wire: "Wire", resistor: "Resistor", bulb: "Bulb", "switch-on": "Switch (closed)", "switch-off": "Switch (open)", open: "Gap (open)" };
const R_OPTIONS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];
// Circuit shapes as trees of slot indices: {s: [...]} = in series, {p: [...]} = in parallel.
const TOPOS = {
  series: { name: "Series", tree: { s: [0, 1, 2, 3] } },
  parallel: { name: "Parallel", tree: { p: [0, 1, 2, 3] } },
  mixed: { name: "A + (B ∥ C ∥ D)", tree: { s: [0, { p: [1, 2, 3] }] } },
  pairs: { name: "(A + B) ∥ (C + D)", tree: { p: [{ s: [0, 1] }, { s: [2, 3] }] } },
};
const INF = Infinity;

export const model = {
  KINDS, R_OPTIONS, TOPOS,
  elementR(slot) {
    if (slot.kind === "resistor" || slot.kind === "bulb") return slot.R;
    if (slot.kind === "wire" || slot.kind === "switch-on") return 0;
    return INF; // open switch or gap
  },
  series: (rs) => rs.reduce((a, b) => a + b, 0),
  parallel(rs) {
    if (rs.some((x) => x === 0)) return 0;
    const fin = rs.filter((x) => x !== INF);
    if (!fin.length) return INF;
    return 1 / fin.reduce((a, x) => a + 1 / x, 0);
  },
  resistance(node, rs) {
    if (typeof node === "number") return rs[node];
    const kids = (node.s || node.p).map((k) => model.resistance(k, rs));
    return node.s ? model.series(kids) : model.parallel(kids);
  },
  // Distribute current I / voltage V through the tree; writes {V, I} for each slot into out.
  solveNode(node, I, V, rs, out) {
    if (typeof node === "number") { out[node] = { V, I }; return; }
    const kids = node.s || node.p, Rk = kids.map((k) => model.resistance(k, rs));
    if (node.s) {
      if (Rk.some((x) => x === INF)) {
        const nOpen = Rk.filter((x) => x === INF).length; // no current: the gaps take the whole voltage
        kids.forEach((k, i) => model.solveNode(k, 0, Rk[i] === INF ? V / nOpen : 0, rs, out));
      } else kids.forEach((k, i) => model.solveNode(k, I, I * Rk[i], rs, out));
    } else {
      const nZero = Rk.filter((x) => x === 0).length;
      if (nZero) kids.forEach((k, i) => model.solveNode(k, Rk[i] === 0 ? I / nZero : 0, 0, rs, out));
      else kids.forEach((k, i) => model.solveNode(k, Rk[i] === INF ? 0 : V / Rk[i], V, rs, out));
    }
  },
  solve(topo, slots, Vb) {
    const rs = slots.map(model.elementR), tree = TOPOS[topo].tree;
    const Req = model.resistance(tree, rs);
    if (Req === 0) return { Req: 0, I: null, short: true, open: false, parts: slots.map(() => ({ V: null, I: null })) };
    const I = Req === INF ? 0 : Vb / Req;
    const parts = [];
    model.solveNode(tree, I, Vb, rs, parts);
    return { Req, I, short: false, open: Req === INF, parts };
  },
  power: (V, I) => V * I,
  // Brightness relative to the same bulb connected straight across the battery (1 = 100%).
  brightness: (P, Vb, R) => (Vb > 0 && R > 0 ? P / (Vb * Vb / R) : 0),
  initialState: () => ({ topo: "series", V: 9, slots: [{ kind: "bulb", R: 6 }, { kind: "bulb", R: 6 }, { kind: "wire", R: 6 }, { kind: "wire", R: 6 }] }),
  snapshot(S) {
    const sol = model.solve(S.topo, S.slots, S.V);
    const comps = S.slots.map((sl, i) => {
      const p = sol.parts[i] || { V: 0, I: 0 };
      const P = p.V == null ? null : model.power(p.V, p.I);
      const bright = sl.kind === "bulb" && P != null ? model.brightness(P, S.V, sl.R) : 0;
      return { slot: "ABCD"[i], kind: sl.kind, R: sl.R, V: p.V, I: p.I, P, bright, lit: bright > 0.001 };
    });
    const bulbs = comps.filter((c) => c.kind === "bulb");
    return {
      topo: S.topo, V: S.V, Req: sol.Req === INF ? null : sol.Req, open: sol.open, short: sol.short, I: sol.I,
      P: sol.I == null ? null : S.V * sol.I, comps,
      bulbs: bulbs.length, litBulbs: bulbs.filter((c) => c.lit).length,
      maxBright: bulbs.reduce((a, c) => Math.max(a, c.bright), 0),
      minBulbBright: bulbs.length ? bulbs.reduce((a, c) => Math.min(a, c.bright), INF) : 0,
    };
  },
};

/* =========================== series-parallel: sim =========================== */
const ID = "series-parallel";
export default {
  id: ID,
  title: "Series & parallel circuit builder",
  area: "science",
  category: "physics",
  grades: ["6", "7", "8", "9", "10", "11", "12"],
  icon: "🔋",
  desc: "Fill four slots with wires, resistors, bulbs and switches in series, parallel or combination circuits and read every voltage, current, power and the equivalent resistance.",
  topics: ["series circuits", "parallel circuits", "equivalent resistance", "ohm's law", "electric current", "voltage", "electric power", "resistors", "bulb brightness"],
  lesson: `# What to try
Choose a **circuit shape**, then tap a slot (on the diagram or with its button) to cycle it through **wire, resistor, bulb, closed switch, open switch** and **gap**. Pick each part's resistance from its menu and set the **battery voltage**. The table shows the voltage across, current through and power of every part; bulbs glow with a brightness proportional to their power.

Put one bulb in a series loop, then add a second and a third: each one dims. Now switch to **parallel**: every bulb glows as brightly as a lone bulb, but the battery has to push more current. Open a switch in each shape and see which bulbs go out.

# The rules
**Ohm's law**: $V = I R$. **Power**: $P = V I = I^2 R = \\dfrac{V^2}{R}$.
**Series**: the same current flows through every part, the voltages add up to the battery's, and $R_{\\text{total}} = R_1 + R_2 + \\ldots$
**Parallel**: every branch gets the full battery voltage, the branch currents add up, and $\\dfrac{1}{R_{\\text{total}}} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2} + \\ldots$ So two $6\\ \\Omega$ resistors in parallel act like $3\\ \\Omega$, and adding branches **lowers** the total resistance.
A combination circuit is solved from the inside out: replace each parallel group with its equivalent, add up the series parts, find the total current $I = V/R_{\\text{total}}$, then work back out to each part. A wire straight across the battery has almost no resistance: a **short circuit**.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx, `.sim-${ID}-tbl{width:100%;border-collapse:collapse;font-size:.85em;font-variant-numeric:tabular-nums}.sim-${ID}-tbl th,.sim-${ID}-tbl td{border-bottom:1px solid var(--line);padding:3px 4px;text-align:right}.sim-${ID}-tbl th:first-child,.sim-${ID}-tbl td:first-child{text-align:left}.sim-${ID}-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.sim-${ID}-row select{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:6px;min-height:38px}.sim-${ID}-warn{color:#dc2626;font-weight:700}`);
    const S = model.initialState();
    const view = K.canvas({ aspect: 0.6, minH: 240, maxH: 520, label: "Circuit diagram with a battery and four component slots", draw: () => draw() });

    function layout() {
      const w = view.w, hh = view.h;
      const xL = w * 0.1, xR = w * 0.9, yT = hh * 0.2, yB = hh * 0.84, yM = (yT + yB) / 2, W = xR - xL;
      const wires = [], slots = [];
      const L = Math.min(64, W / 6);
      const bat = { x: xL, y: yM };
      if (S.topo === "series") {
        wires.push([xL, yT, xR, yT], [xR, yT, xR, yB], [xR, yB, xL, yB], [xL, yB, xL, yT]);
        for (let i = 0; i < 4; i++) slots.push({ x: xL + W * (i + 0.5) / 4, y: yT, v: false });
      } else if (S.topo === "parallel") {
        const xs = [0.3, 0.5, 0.7, 0.9].map((t) => xL + W * t / 0.9 * 0.9);
        wires.push([xL, yT, xs[3], yT], [xL, yB, xs[3], yB], [xL, yT, xL, yB]);
        xs.forEach((x) => { wires.push([x, yT, x, yB]); slots.push({ x, y: yM, v: true }); });
      } else if (S.topo === "mixed") {
        const xs = [0.55, 0.75, 0.95].map((t) => xL + W * t / 0.95);
        wires.push([xL, yT, xs[2], yT], [xL, yB, xs[2], yB], [xL, yT, xL, yB]);
        slots.push({ x: xL + W * 0.25, y: yT, v: false });
        xs.forEach((x) => { wires.push([x, yT, x, yB]); slots.push({ x, y: yM + (yB - yM) * 0.1, v: true }); });
      } else {
        const x1 = xL + W * 0.16, y2 = yM + (yB - yM) * 0.15;
        wires.push([xL, yT, xR, yT], [x1, yT, x1, y2], [x1, y2, xR, y2], [xR, yT, xR, yB], [xR, yB, xL, yB], [xL, yB, xL, yT]);
        const a = x1 + (xR - x1) / 3, b = x1 + 2 * (xR - x1) / 3;
        slots.push({ x: a, y: yT, v: false }, { x: b, y: yT, v: false }, { x: a, y: y2, v: false }, { x: b, y: y2, v: false });
      }
      return { w, hh, wires, slots, L, bat };
    }

    function drawPart(g, c, kind, x, y, vert, L, comp) {
      const bg = c.panel2;
      // clear the wire under the part
      g.strokeStyle = bg; g.lineWidth = 8; g.beginPath();
      if (vert) { g.moveTo(x, y - L / 2); g.lineTo(x, y + L / 2); } else { g.moveTo(x - L / 2, y); g.lineTo(x + L / 2, y); }
      g.stroke();
      g.save(); g.translate(x, y); if (vert) g.rotate(Math.PI / 2);
      g.strokeStyle = c.text; g.lineWidth = 2.5; g.lineCap = "round";
      const hl = L / 2;
      if (kind === "wire") { g.beginPath(); g.moveTo(-hl, 0); g.lineTo(hl, 0); g.stroke(); }
      else if (kind === "resistor") {
        g.beginPath(); g.moveTo(-hl, 0); g.lineTo(-hl * 0.6, 0);
        for (let i = 0; i < 6; i++) g.lineTo(-hl * 0.6 + (i + 0.5) * (hl * 1.2 / 6), i % 2 ? 7 : -7);
        g.lineTo(hl * 0.6, 0); g.lineTo(hl, 0); g.stroke();
      } else if (kind === "bulb") {
        const rr = Math.min(14, hl * 0.55), b = comp ? clamp(comp.bright, 0, 1.2) : 0;
        if (b > 0.001) {
          const gr = g.createRadialGradient(0, 0, 2, 0, 0, rr * 3);
          gr.addColorStop(0, `rgba(250,204,21,${Math.min(1, 0.25 + b)})`); gr.addColorStop(1, "rgba(250,204,21,0)");
          g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr * 3, 0, 2 * Math.PI); g.fill();
        }
        g.beginPath(); g.moveTo(-hl, 0); g.lineTo(-rr, 0); g.moveTo(rr, 0); g.lineTo(hl, 0); g.stroke();
        g.fillStyle = b > 0.001 ? `rgba(253,224,71,${0.35 + 0.65 * Math.min(1, b)})` : c.panel;
        g.beginPath(); g.arc(0, 0, rr, 0, 2 * Math.PI); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(-rr * 0.7, -rr * 0.7); g.lineTo(rr * 0.7, rr * 0.7); g.moveTo(-rr * 0.7, rr * 0.7); g.lineTo(rr * 0.7, -rr * 0.7); g.stroke();
      } else if (kind === "switch-on" || kind === "switch-off") {
        g.beginPath(); g.moveTo(-hl, 0); g.lineTo(-hl * 0.45, 0); g.moveTo(hl * 0.45, 0); g.lineTo(hl, 0); g.stroke();
        g.fillStyle = c.text; g.beginPath(); g.arc(-hl * 0.45, 0, 3.5, 0, 2 * Math.PI); g.arc(hl * 0.45, 0, 3.5, 0, 2 * Math.PI); g.fill();
        g.beginPath(); g.moveTo(-hl * 0.45, 0);
        if (kind === "switch-on") g.lineTo(hl * 0.45, -2); else g.lineTo(hl * 0.3, -hl * 0.55);
        g.stroke();
      } else {
        g.beginPath(); g.moveTo(-hl, 0); g.lineTo(-hl * 0.35, 0); g.moveTo(hl * 0.35, 0); g.lineTo(hl, 0); g.stroke();
        g.setLineDash([3, 4]); g.strokeStyle = c.muted; g.beginPath(); g.moveTo(-hl * 0.3, 0); g.lineTo(hl * 0.3, 0); g.stroke(); g.setLineDash([]);
      }
      g.restore();
    }

    function draw() {
      const g = view.g, c = K.colors(), Lt = layout(), st = model.snapshot(S);
      g.clearRect(0, 0, Lt.w, Lt.hh);
      const live = !st.open && !st.short && st.I > 0;
      g.strokeStyle = st.short ? "#dc2626" : live ? c.accent : c.muted; g.lineWidth = 3; g.lineCap = "round";
      for (const [a, b, x2, y2] of Lt.wires) { g.beginPath(); g.moveTo(a, b); g.lineTo(x2, y2); g.stroke(); }
      // battery
      const { x, y } = Lt.bat;
      g.strokeStyle = c.panel2; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x, y + 14); g.stroke();
      g.strokeStyle = c.text; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 16, y - 6); g.lineTo(x + 16, y - 6); g.stroke();
      g.lineWidth = 6; g.beginPath(); g.moveTo(x - 8, y + 6); g.lineTo(x + 8, y + 6); g.stroke();
      label(g, "+", x + 20, y - 4, c.text, 14);
      label(g, fmt(S.V, 1) + " V", x + 20, y + 16, c.text, 13);
      Lt.slots.forEach((sl, i) => {
        const comp = st.comps[i];
        drawPart(g, c, S.slots[i].kind, sl.x, sl.y, sl.v, Lt.L, comp);
        const lx = sl.v ? sl.x - 8 : sl.x, ly = sl.v ? sl.y - Lt.L / 2 - 8 : sl.y - 16;
        const ohm = S.slots[i].kind === "resistor" || S.slots[i].kind === "bulb" ? " " + S.slots[i].R + "Ω" : "";
        label(g, "ABCD"[i] + ohm, lx, ly, c.text, 12, sl.v ? "right" : "center");
        if (comp.I != null && comp.I > 0) label(g, fmt(comp.I, 2) + " A", sl.v ? sl.x + 10 : sl.x, sl.v ? sl.y + 4 : sl.y + 26, c.muted, 11, sl.v ? "left" : "center");
      });
      if (st.short) label(g, "Short circuit! A wire path goes straight across the battery.", Lt.w / 2, Lt.hh - 8, "#dc2626", 13, "center");
      else label(g, `I = ${fmt(st.I, 3)} A    R = ${st.Req == null ? "∞ (open)" : fmt(st.Req, 2) + " Ω"}`, 10, 18, c.text, 13);
    }

    const out = K.readouts([["Req", "Equivalent resistance"], ["I", "Ammeter (total current)"], ["V", "Voltmeter (battery)"], ["P", "Total power"]]);
    const tbl = h("table", { class: K.P + "tbl" });
    const warn = h("div", { class: K.P + "warn", "aria-live": "polite" });
    function update() {
      const st = model.snapshot(S);
      out.set("Req", st.short ? "0 Ω (short)" : st.Req == null ? "∞ (open circuit)" : fmt(st.Req, 2) + " Ω");
      out.set("I", st.short ? "huge!" : fmt(st.I, 3) + " A");
      out.set("V", fmt(S.V, 1) + " V");
      out.set("P", st.short ? "—" : fmt(st.P, 2) + " W");
      warn.textContent = st.short ? "Short circuit: in real life the wire and battery would get dangerously hot." : "";
      tbl.replaceChildren(h("tr", null, ["Part", "V", "I", "P", "Glow"].map((t) => h("th", { text: t }))),
        ...st.comps.map((cp) => h("tr", null,
          h("td", { text: `${cp.slot} ${KIND_NAMES[cp.kind]}` }),
          h("td", { text: cp.V == null ? "—" : fmt(cp.V, 2) + " V" }),
          h("td", { text: cp.I == null ? "—" : fmt(cp.I, 3) + " A" }),
          h("td", { text: cp.P == null ? "—" : fmt(cp.P, 2) + " W" }),
          h("td", { text: cp.kind === "bulb" ? fmt(cp.bright * 100, 0) + "%" : "" }))));
      slotBtns.forEach((b, i) => { b.textContent = `${"ABCD"[i]}: ${KIND_NAMES[S.slots[i].kind]}`; });
      rSels.forEach((s, i) => { s.disabled = !(S.slots[i].kind === "resistor" || S.slots[i].kind === "bulb"); });
    }
    const refresh = () => { draw(); update(); };

    const cycle = (i) => { const k = KINDS.indexOf(S.slots[i].kind); S.slots[i].kind = KINDS[(k + 1) % KINDS.length]; refresh(); K.changed(); };
    const slotBtns = [0, 1, 2, 3].map((i) => K.button("", () => cycle(i), { "aria-label": `Change part in slot ${"ABCD"[i]}` }));
    const rSels = [0, 1, 2, 3].map((i) => {
      const sel = h("select", { "aria-label": `Resistance of slot ${"ABCD"[i]}` }, R_OPTIONS.map((v) => h("option", { value: v, text: v + " Ω" })));
      sel.value = String(S.slots[i].R);
      sel.addEventListener("change", () => { S.slots[i].R = Number(sel.value); refresh(); K.changed(); });
      return sel;
    });
    const topoKeys = Object.keys(TOPOS);
    const topoBtns = topoKeys.map((k) => K.button(TOPOS[k].name, () => { S.topo = k; topoBtns.forEach((b, j) => b.setAttribute("aria-pressed", String(topoKeys[j] === k))); refresh(); K.changed(); }, { "aria-pressed": String(k === S.topo) }));
    const vS = K.slider({ label: "Battery voltage", min: 1.5, max: 24, step: 0.5, value: S.V, fmt: (v) => fmt(v, 1) + " V", onInput: (v) => { S.V = v; refresh(); } });

    K.pointer(view.cv, {
      down(x, y) {
        const Lt = layout();
        const i = Lt.slots.findIndex((sl) => Math.hypot(x - sl.x, y - sl.y) < Lt.L / 2 + 6);
        if (i >= 0) { cycle(i); return false; }
        return false;
      },
    });

    K.layout(
      [view.el, h("div", { class: K.P + "btns", role: "group", "aria-label": "Circuit shape" }, topoBtns), warn],
      [K.heading("Battery"), vS.el, K.heading("Slots (tap to change)"),
        ...[0, 1, 2, 3].map((i) => h("div", { class: K.P + "row" }, slotBtns[i], rSels[i])),
        out.el, tbl,
        h("p", { class: K.P + "note", text: "Ideal battery and wires. Glow compares each bulb's power with the same bulb connected straight to the battery." })]
    );
    refresh();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Show that bulbs in **series** dim each other: light **three** bulbs in a series loop so that each glows at less than 15% of full brightness.",
      check: (s) => s.topo === "series" && !s.short && s.litBulbs >= 3 && s.litBulbs === s.bulbs && s.maxBright < 0.15,
      hint: "Three equal bulbs in series share the battery voltage, so each gets a third of it and $\\left(\\tfrac13\\right)^2 \\approx 11\\%$ of the power." },
    { text: "Show that **parallel** branches keep bulbs bright: light **three or more** bulbs at full (100%) brightness at once.",
      check: (s) => s.topo === "parallel" && !s.short && s.litBulbs >= 3 && s.litBulbs === s.bulbs && s.minBulbBright > 0.99,
      hint: "Choose Parallel and put a bulb in at least three branches (no plain wires: a wire branch is a short circuit). Every branch gets the full battery voltage." },
    { text: "Make the ammeter read a total current of exactly **3 A**.",
      check: (s) => !s.short && s.I != null && Math.abs(s.I - 3) < 0.005,
      hint: "$I = V / R_{\\text{total}}$. For example 9 V across 3 Ω (two 6 Ω in parallel), or 12 V across 4 Ω." },
    { text: "Find the equivalent resistance of **two 6 Ω resistors in parallel**: build just that circuit.",
      check: (s) => s.topo === "parallel" && s.Req != null && Math.abs(s.Req - 3) < 1e-9 && s.comps.filter((c) => c.kind === "resistor" && c.R === 6).length === 2 && s.comps.every((c) => c.kind === "resistor" || c.kind === "open" || c.kind === "switch-off"),
      hint: "Use Parallel, make two slots 6 Ω resistors and the other two gaps or open switches. $\\dfrac{1}{R} = \\dfrac16 + \\dfrac16$, so $R = 3\\ \\Omega$." },
    { text: "In the **A + (B ∥ C ∥ D)** circuit, make bulb **A** glow brighter than each bulb in the parallel group (with at least two of them lit).",
      check: (s) => s.topo === "mixed" && !s.short && s.comps[0].kind === "bulb" && s.comps[0].lit && s.comps.slice(1).filter((c) => c.kind === "bulb" && c.lit).length >= 2 && s.comps.slice(1).every((c) => c.kind !== "bulb" || c.bright < s.comps[0].bright),
      hint: "All the current passes through A, then splits between the parallel bulbs, so with equal bulbs A carries the most current and glows brightest." },
  ],

  quiz(r) {
    const out = [];
    // 1. series total
    const rs = [r.pick([2, 3, 4, 5]), r.pick([6, 8, 10]), r.pick([12, 15, 20])];
    out.push(numP({
      q: `Resistors of ${rs[0]} Ω, ${rs[1]} Ω and ${rs[2]} Ω are connected in series. What is the total resistance, in ohms?`,
      value: rs[0] + rs[1] + rs[2], tol: 0, unit: "Ω",
      hints: ["In series the resistances simply add."], steps: [`$R = ${rs[0]} + ${rs[1]} + ${rs[2]} = ${rs[0] + rs[1] + rs[2]}\\ \\Omega$`], data: { rs },
    }));
    // 2. parallel pair
    const [a, b] = r.pick([[6, 3], [4, 4], [12, 6], [10, 15], [20, 30], [6, 12], [8, 8], [12, 4]]);
    const Rp = model.parallel([a, b]);
    out.push(numP({
      q: `A ${a} Ω resistor and a ${b} Ω resistor are connected in parallel. What is their equivalent resistance, in ohms?`,
      value: round(Rp, 2), tol: 0.01, unit: "Ω",
      hints: ["$\\dfrac{1}{R} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2}$, or for two resistors $R = \\dfrac{R_1 R_2}{R_1 + R_2}$."],
      steps: [`$R = \\dfrac{${a} \\times ${b}}{${a} + ${b}} = \\dfrac{${a * b}}{${a + b}} = ${fmt(Rp, 2)}\\ \\Omega$`], data: { a, b },
    }));
    // 3. series current
    const V3 = r.pick([6, 9, 12, 24]), r3 = [r.pick([1, 2, 3]), r.pick([3, 4, 5, 6])];
    const I3 = V3 / (r3[0] + r3[1]);
    out.push(numP({
      q: `A ${V3} V battery is connected to a ${r3[0]} Ω and a ${r3[1]} Ω resistor in series. What current flows, in amps to 2 decimal places?`,
      value: round(I3, 2), tol: 0.01, unit: "A",
      hints: ["Find the total resistance first, then use $I = V / R$."],
      steps: [`$R = ${r3[0]} + ${r3[1]} = ${r3[0] + r3[1]}\\ \\Omega$`, `$I = \\dfrac{${V3}}{${r3[0] + r3[1]}} \\approx ${fmt(round(I3, 2), 2)}$ A`], data: { V: V3, rs: r3 },
    }));
    // 4. power
    const V4 = r.pick([3, 6, 9, 12]), R4 = r.pick([2, 3, 4, 6, 12]);
    const P4 = V4 * V4 / R4;
    out.push(numP({
      q: `A ${R4} Ω bulb is connected straight across a ${V4} V battery. How much power does it use, in watts (to 2 decimal places)?`,
      value: round(P4, 2), tol: 0.01, unit: "W",
      hints: ["$I = V/R$, then $P = V I$. Or use $P = \\dfrac{V^2}{R}$ directly."],
      steps: [`$P = \\dfrac{${V4}^2}{${R4}} = \\dfrac{${V4 * V4}}{${R4}} \\approx ${fmt(round(P4, 2), 2)}$ W`], data: { V: V4, R: R4 },
    }));
    // 5. concept
    if (r.chance()) {
      out.push(choiceP(r, { q: "Three bulbs are wired in **series**. One bulb's filament breaks. What happens to the other two?",
        correct: "they both go out", wrong: ["they glow brighter", "they stay exactly the same", "only the next bulb goes out"],
        hints: ["A series circuit has only one path for the current."], steps: ["The break opens the only path, so no current flows anywhere: all the bulbs go out."], data: { variant: "series-break" } }));
    } else {
      out.push(choiceP(r, { q: "Three bulbs are wired in **parallel** to a battery. One bulb's filament breaks. What happens to the other two?",
        correct: "they stay lit at the same brightness", wrong: ["they both go out", "they glow brighter", "they glow dimmer"],
        hints: ["Each parallel branch is connected straight across the battery."], steps: ["The other branches still get the full battery voltage, so their current and brightness do not change (the battery just supplies less total current)."], data: { variant: "parallel-break" } }));
    }
    return out;
  },
};
