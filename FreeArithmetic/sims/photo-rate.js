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

/* =========================== photo-rate: pure model =========================== */
// Light intensity follows the inverse-square law from a lamp; light and CO2 each give a saturating
// (Michaelis-Menten style) factor; the two are combined with a smooth minimum (non-rectangular
// hyperbola) so whichever is scarcer limits the rate; temperature multiplies by an enzyme curve.
const D_REF = 10, I_REF = 100;   // relative light intensity 100 at 10 cm
const K_I = 40;                  // light giving half the light-limited rate
const K_C = 0.12;                // % sodium hydrogencarbonate giving half the CO2-limited rate
const PMAX = 60;                 // bubbles per minute at best
const T_OPT = 28;
const THETA = 0.97;              // curvature of the smooth minimum (1 = sharp min)
const VARS = ["d", "c", "T"];
const VAR_NAMES = { d: "lamp distance", c: "hydrogencarbonate (CO₂)", T: "temperature" };

export const model = {
  D_REF, I_REF, K_I, K_C, PMAX, T_OPT, THETA, VARS,
  intensity: (d) => I_REF * (D_REF / d) ** 2,
  lightFactor: (I) => Math.max(0, I) / (Math.max(0, I) + K_I),
  co2Factor: (c) => Math.max(0, c) / (Math.max(0, c) + K_C),
  // Peaks at T_OPT; falls slowly when cold, quickly above ~40 °C as enzymes denature.
  tempFactor: (T) => Math.exp(-(((T - T_OPT) / (T <= T_OPT ? 14 : 10)) ** 2)),
  colimit(a, b, th = THETA) { const s = a + b; return (s - Math.sqrt(Math.max(0, s * s - 4 * th * a * b))) / (2 * th); },
  rate: (d, c, T) => PMAX * model.colimit(model.lightFactor(model.intensity(d)), model.co2Factor(c)) * model.tempFactor(T),
  limiting(d, c, T) {
    if (model.tempFactor(T) < 0.5) return "temperature";
    return model.lightFactor(model.intensity(d)) < model.co2Factor(c) ? "light" : "carbon dioxide";
  },
  reading: (d, c, T) => { const rate = model.rate(d, c, T); return { d, c, T, rate, bubbles: Math.round(rate) }; },
  // Fair-test analysis of a data table.
  analyse(rows) {
    const changed = VARS.filter((v) => new Set(rows.map((r) => r[v])).size > 1);
    const fair = changed.length <= 1;
    const indep = rows.length >= 2 && changed.length === 1 ? changed[0] : null;
    const res = { n: rows.length, changed, fair, indep, lightGain: 0, increasingWithLight: false, plateau: false, peakT: null, peakInterior: false, halvedPair: false };
    if (indep === "d") {
      const s = rows.slice().sort((a, b) => model.intensity(a.d) - model.intensity(b.d));
      res.increasingWithLight = s.every((r, i) => i === 0 || r.rate > s[i - 1].rate);
      res.lightGain = s[0].rate > 0 ? s[s.length - 1].rate / s[0].rate : Infinity;
      const a = s[s.length - 2], b = s[s.length - 1];
      res.plateau = model.intensity(b.d) >= 1.5 * model.intensity(a.d) && a.rate > 0 && b.rate <= 1.05 * a.rate;
      res.halvedPair = rows.some((x) => rows.some((y) => Math.abs(x.d - 2 * y.d) < 1e-9));
    }
    if (indep === "T") {
      let best = rows[0];
      for (const r of rows) if (r.rate > best.rate) best = r;
      res.peakT = best.T;
      res.peakInterior = rows.some((r) => r.T < best.T) && rows.some((r) => r.T > best.T);
    }
    return res;
  },
  initialState: () => ({ d: 20, c: 0.2, T: 20, rows: [] }),
  snapshot(S) {
    const r = model.reading(S.d, S.c, S.T), A = model.analyse(S.rows);
    return {
      d: S.d, c: S.c, T: S.T, I: model.intensity(S.d), rate: r.rate, bubbles: r.bubbles, limiting: model.limiting(S.d, S.c, S.T),
      rows: A.n, fair: A.fair, changed: A.changed, indep: A.indep, lightGain: A.lightGain, increasingWithLight: A.increasingWithLight,
      plateau: A.plateau, peakT: A.peakT, peakInterior: A.peakInterior, halvedPair: A.halvedPair,
    };
  },
};

/* =========================== photo-rate: sim =========================== */
const ID = "photo-rate";
const MAX_ROWS = 12;

export default {
  id: ID,
  title: "Photosynthesis rate lab",
  area: "science",
  category: "life",
  grades: ["6", "7", "8", "9", "10", "11", "12"],
  icon: "🫧",
  desc: "Run a fair test on pondweed under a lamp: move the lamp, add hydrogencarbonate or warm the water, count oxygen bubbles and graph your results.",
  topics: ["rate of photosynthesis", "limiting factors", "inverse square law", "fair test", "independent variable", "controlled variables", "photosynthesis", "enzymes and temperature"],
  lesson: `# What to try
A sprig of pondweed sits in a test tube of water next to a lamp. As it photosynthesises it gives off **oxygen bubbles**; the number per minute is your measure of the **rate**. Choose one **independent variable** to change: the **lamp distance**, the amount of **sodium hydrogencarbonate** (which releases dissolved CO₂) or the **water temperature**. Press **Count 1 minute** to record a reading in the table, change your variable, and record again. The graph plots your results.

Keep it a **fair test**: change only one variable and keep the others controlled. If two variables change in one table, the lab flags it, because you could not tell which one caused the change.

# The science
Light spreads out from a lamp, so its intensity follows the **inverse-square law**:
$I \\propto \\dfrac{1}{d^{2}}$
Halving the distance gives $2^2 = 4$ times the light; moving three times closer gives 9 times.

Photosynthesis needs light **and** carbon dioxide, and its enzymes need a suitable temperature. Whichever factor is in shortest supply is the **limiting factor**. In dim light, more light speeds things up. In bright light with little CO₂ the graph **levels off**: more light no longer helps because CO₂ now limits. Warming speeds up the enzymes until about 25-30 °C; above roughly 40 °C they begin to **denature** and the rate falls quickly. In this model each factor follows a saturating curve, light and CO₂ combine like a smooth minimum, and temperature scales the result.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-tbl{width:100%;border-collapse:collapse;font-size:.88em;font-variant-numeric:tabular-nums}
.sim-${ID}-tbl th,.sim-${ID}-tbl td{border:1px solid var(--line);padding:4px 6px;text-align:right}
.sim-${ID}-tbl th{color:var(--muted);font-weight:600}
.sim-${ID}-tbl td.chg{color:var(--accent);font-weight:700}
.sim-${ID}-tblwrap{max-height:240px;overflow:auto}
.sim-${ID}-warn{color:#dc2626;font-weight:700;font-size:.9em;margin:0}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let bubbles = [], phase = 0, counting = null; // counting: { t, n, target }
    let lastRows = 0;

    const view = K.canvas({ aspect: 0.5, minH: 220, maxH: 420, label: "Pondweed in a test tube beside a lamp giving off oxygen bubbles", draw: () => draw() });
    const graph = K.canvas({ aspect: 0.55, minH: 200, maxH: 380, label: "Graph of bubbles per minute against the variable you changed", draw: () => drawGraph() });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const tubeX = w * 0.68, tubeW = Math.min(54, w * 0.09), tubeTop = hh * 0.12, tubeBot = hh * 0.88;
      // ruler for distance (5..50 cm)
      const pxPerCm = (tubeX - tubeW / 2 - 40) / 52;
      const lampX = tubeX - tubeW / 2 - S.d * pxPerCm;
      g.strokeStyle = c.line; g.lineWidth = 1;
      g.beginPath(); g.moveTo(tubeX - tubeW / 2, hh - 14); g.lineTo(tubeX - tubeW / 2 - 50 * pxPerCm, hh - 14); g.stroke();
      for (let cm = 0; cm <= 50; cm += 10) { const x = tubeX - tubeW / 2 - cm * pxPerCm; g.beginPath(); g.moveTo(x, hh - 18); g.lineTo(x, hh - 10); g.stroke(); label(g, String(cm), x, hh - 1, c.muted, 10, "center", "bottom"); }
      // light beam: brightness falls with distance squared
      const I = model.intensity(S.d), a = clamp(I / 400, 0.05, 0.6);
      const grad = g.createLinearGradient(lampX, 0, tubeX, 0);
      grad.addColorStop(0, `rgba(250,204,21,${a})`); grad.addColorStop(1, `rgba(250,204,21,${a * 0.5})`);
      g.fillStyle = grad;
      g.beginPath(); g.moveTo(lampX + 14, hh * 0.45); g.lineTo(tubeX + tubeW / 2, tubeTop); g.lineTo(tubeX + tubeW / 2, tubeBot); g.closePath(); g.fill();
      // lamp
      g.fillStyle = "#facc15"; g.beginPath(); g.arc(lampX, hh * 0.45, 14, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = c.text; g.lineWidth = 2; g.beginPath(); g.moveTo(lampX - 18, hh * 0.45 - 18); g.lineTo(lampX - 18, hh * 0.45 + 18); g.lineTo(lampX, hh * 0.45 + 30); g.lineTo(lampX, hh - 20); g.stroke();
      label(g, `${S.d} cm`, lampX, hh * 0.45 - 24, c.text, 12, "center");
      // water bath tint by temperature
      const hot = clamp((S.T - 5) / 45, 0, 1);
      g.fillStyle = `rgba(${Math.round(60 + 180 * hot)},${Math.round(140 - 60 * hot)},${Math.round(230 - 170 * hot)},0.22)`;
      g.fillRect(tubeX - tubeW / 2, tubeTop + 10, tubeW, tubeBot - tubeTop - 10);
      g.strokeStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.moveTo(tubeX - tubeW / 2, tubeTop); g.lineTo(tubeX - tubeW / 2, tubeBot - tubeW / 2); g.arc(tubeX, tubeBot - tubeW / 2, tubeW / 2, Math.PI, 0, true); g.lineTo(tubeX + tubeW / 2, tubeTop); g.stroke();
      // pondweed
      g.strokeStyle = "#16a34a"; g.lineWidth = 3;
      const stemTop = tubeTop + (tubeBot - tubeTop) * 0.45;
      g.beginPath(); g.moveTo(tubeX, tubeBot - 8); g.lineTo(tubeX, stemTop); g.stroke();
      for (let k = 0; k < 7; k++) { const y = tubeBot - 14 - k * (tubeBot - 14 - stemTop) / 7; g.beginPath(); g.moveTo(tubeX, y); g.lineTo(tubeX - tubeW * 0.32, y - 7); g.moveTo(tubeX, y); g.lineTo(tubeX + tubeW * 0.32, y - 7); g.stroke(); }
      // bubbles
      g.strokeStyle = c.accent; g.lineWidth = 1.5;
      for (const b of bubbles) { g.beginPath(); g.arc(tubeX + b.x * tubeW * 0.3, stemTop - b.y * (stemTop - tubeTop - 12), 3, 0, 2 * Math.PI); g.stroke(); }
      label(g, `${S.T} °C`, tubeX, tubeTop - 4, c.muted, 12, "center", "bottom");
      const st = model.snapshot(S);
      label(g, `Light intensity: ${fmt(st.I, 1)} (100 at 10 cm)`, 10, 18, c.text, 13);
      label(g, `Rate: about ${st.bubbles} bubbles/min`, 10, 36, c.text, 13);
      label(g, `Limiting factor: ${st.limiting}`, 10, 54, c.muted, 12);
      if (counting) label(g, `Counting… ${counting.n} bubbles`, 10, 74, c.accent, 14);
    }

    function xOf(row, v) { return v === "d" ? model.intensity(row.d) : row[v]; }
    function drawGraph() {
      const g = graph.g, w = graph.w, hh = graph.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const A = model.analyse(S.rows);
      const v = A.indep || (S.rows.length ? (A.changed[0] || "d") : "d");
      const xl = v === "d" ? "light intensity (relative)" : v === "c" ? "hydrogencarbonate (%)" : "temperature (°C)";
      const L = 46, R = w - 14, T = 16, B = hh - 36;
      g.strokeStyle = c.text; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
      label(g, "bubbles/min", 6, T - 4, c.muted, 11, "left", "top");
      label(g, xl, (L + R) / 2, hh - 4, c.muted, 11, "center", "bottom");
      if (!S.rows.length) { label(g, "Record readings to plot them here.", (L + R) / 2, (T + B) / 2, c.muted, 13, "center", "middle"); return; }
      const xs = S.rows.map((r) => xOf(r, v)), ys = S.rows.map((r) => r.bubbles);
      const xMax = Math.max(...xs) * 1.1 || 1, xMin = 0, yMax = Math.max(10, ...ys) * 1.15;
      const px = (x) => L + (R - L) * (x - xMin) / (xMax - xMin), py = (y) => B - (B - T) * y / yMax;
      for (let k = 0; k <= 4; k++) { const y = (yMax * k) / 4; label(g, fmt(y, 0), L - 4, py(y), c.muted, 10, "right", "middle"); label(g, fmt(xMin + (xMax - xMin) * k / 4, v === "c" ? 2 : 0), px(xMin + (xMax - xMin) * k / 4), B + 12, c.muted, 10, "center"); }
      const pts = S.rows.map((r, i) => [xs[i], ys[i]]).sort((a, b) => a[0] - b[0]);
      if (A.fair && A.indep) { g.strokeStyle = c.accent; g.lineWidth = 2; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y)))); g.stroke(); }
      for (const [x, y] of pts) { g.fillStyle = A.fair ? c.accent : "#dc2626"; g.beginPath(); g.arc(px(x), py(y), 4.5, 0, 2 * Math.PI); g.fill(); }
      if (!A.fair) label(g, "Not a fair test: more than one variable changed", (L + R) / 2, T + 6, "#dc2626", 12, "center", "top");
    }

    const tbody = h("tbody");
    const table = h("table", { class: K.P + "tbl" }, h("thead", null, h("tr", null, h("th", { text: "#" }), h("th", { text: "Distance (cm)" }), h("th", { text: "Light" }), h("th", { text: "NaHCO₃ (%)" }), h("th", { text: "Temp (°C)" }), h("th", { text: "Bubbles/min" }))), tbody);
    const warn = h("p", { class: K.P + "warn", "aria-live": "polite" });
    function renderTable() {
      const A = model.analyse(S.rows);
      tbody.textContent = "";
      S.rows.forEach((r, i) => {
        const cls = (v) => (A.changed.includes(v) ? "chg" : null);
        tbody.append(h("tr", null, h("td", { text: String(i + 1) }), h("td", { class: cls("d"), text: String(r.d) }), h("td", { class: cls("d"), text: fmt(model.intensity(r.d), 1) }),
          h("td", { class: cls("c"), text: fmt(r.c, 2) }), h("td", { class: cls("T"), text: String(r.T) }), h("td", { text: String(r.bubbles) })));
      });
      if (!A.fair) warn.textContent = `Unfair test: you changed ${A.changed.map((v) => VAR_NAMES[v]).join(" and ")}. Change only one variable, or clear the table.`;
      else if (A.indep) warn.textContent = "";
      else warn.textContent = "";
      indepNote.textContent = A.indep ? `Independent variable: ${VAR_NAMES[A.indep]}. Controlled: ${model.VARS.filter((v) => v !== A.indep).map((v) => VAR_NAMES[v]).join(", ")}.` : "";
    }
    const indepNote = h("p", { class: K.P + "note" });

    const out = K.readouts([["I", "Light intensity"], ["rate", "Rate now"], ["lim", "Limiting factor"], ["n", "Readings"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("I", fmt(st.I, 1));
      out.set("rate", st.bubbles + " /min");
      out.set("lim", st.limiting);
      out.set("n", String(S.rows.length));
      renderTable(); draw(); drawGraph();
    }

    function record() {
      if (S.rows.length >= MAX_ROWS) { warn.textContent = `The table holds ${MAX_ROWS} readings. Clear it to start a new test.`; return; }
      S.rows.push(model.reading(S.d, S.c, S.T));
      K.say(`${S.rows[S.rows.length - 1].bubbles} bubbles per minute`);
      update(); K.changed();
    }
    function startCount() {
      if (counting) return;
      if (K.reduced) { record(); return; }
      counting = { t: 0, n: 0, target: model.reading(S.d, S.c, S.T).bubbles };
      countBtn.disabled = true;
    }

    const loop = K.loop((dt) => {
      const rate = model.rate(S.d, S.c, S.T);
      const speed = counting ? 20 : 1; // a counted minute is shown sped up (3 s)
      phase += (rate / 60) * dt * speed;
      while (phase >= 1) { phase -= 1; if (bubbles.length < (K.lowEnd ? 12 : 30)) bubbles.push({ x: (Math.random() - 0.5) * 0.6, y: 0 }); }
      for (const b of bubbles) b.y += dt * (counting ? 1.6 : 0.5);
      bubbles = bubbles.filter((b) => b.y < 1);
      if (counting) {
        counting.t += dt;
        counting.n = Math.min(counting.target, Math.round(counting.target * counting.t / 3));
        if (counting.t >= 3) { counting = null; countBtn.disabled = false; record(); }
      }
      draw();
    });

    const dS = K.slider({ label: "Lamp distance", min: 5, max: 50, step: 5, value: S.d, fmt: (v) => `${v} cm (light ${fmt(model.intensity(v), 1)})`, onInput: (v) => { S.d = v; update(); } });
    const cS = K.slider({ label: "Sodium hydrogencarbonate (CO₂ source)", min: 0, max: 1, step: 0.05, value: S.c, fmt: (v) => fmt(v, 2) + "%", onInput: (v) => { S.c = v; update(); } });
    const tS = K.slider({ label: "Water temperature", min: 5, max: 50, step: 1, value: S.T, fmt: (v) => v + " °C", onInput: (v) => { S.T = v; update(); } });
    const countBtn = K.button("⏱ Count 1 minute", startCount);
    const undoBtn = K.button("Remove last", () => { S.rows.pop(); update(); K.changed(); });
    const clearBtn = K.button("Clear table", () => { S.rows = []; update(); K.changed(); });

    K.layout(
      [view.el, h("div", { class: K.P + "btns" }, countBtn, undoBtn, clearBtn), graph.el],
      [K.heading("Variables"), dS.el, cS.el, tS.el, out.el, K.heading("Results"), warn, indepNote, h("div", { class: K.P + "tblwrap" }, table),
        h("p", { class: K.P + "note", text: "Light is relative: 100 at 10 cm from the lamp. A counted minute is sped up to 3 seconds." })]
    );
    update();
    if (!K.reduced) loop.start();
    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Show that **light is the limiting factor**: record at least 3 readings changing **only the lamp distance**, where the rate rises every time the light gets brighter and at least **1.5 times** overall.",
      check: (s) => s.indep === "d" && s.rows >= 3 && s.increasingWithLight && s.lightGain >= 1.5,
      hint: "Use plenty of hydrogencarbonate (e.g. 1%) and a warm room temperature, then measure at 50, 30 and 15 cm." },
    { text: "Find the **plateau**: change only the distance until moving the lamp much closer (at least 1.5 times the light) raises the rate by **5% or less**, because CO₂ now limits.",
      check: (s) => s.indep === "d" && s.plateau,
      hint: "Use very little hydrogencarbonate (0.05%), then record at 10 cm and 5 cm." },
    { text: "Find the **optimum temperature**: record at least 5 readings changing only the temperature, with the fastest one in the middle of your range.",
      check: (s) => s.indep === "T" && s.rows >= 5 && s.peakInterior && s.peakT >= 24 && s.peakT <= 32,
      hint: "Try 10, 20, 28, 35 and 45 °C with the lamp and hydrogencarbonate fixed." },
    { text: "**Halve the distance**: in a fair test of lamp distance, record two readings where one distance is half the other. How many times brighter is the light?",
      check: (s) => s.indep === "d" && s.halvedPair,
      hint: "For example 20 cm and 10 cm. By the inverse-square law the light is $2^2 = 4$ times as bright." },
  ],

  quiz(r) {
    const out = [];
    // 1. inverse-square factor
    const pair = r.pick([[20, 10], [30, 10], [40, 20], [10, 20], [15, 5], [40, 10], [10, 30]]);
    const f1 = (pair[0] / pair[1]) ** 2;
    out.push(numP({
      q: `A lamp is moved from ${pair[0]} cm to ${pair[1]} cm away from some pondweed. By what factor does the light intensity change? (Give a decimal if it gets dimmer.)`,
      value: round(f1, 4), tol: 0.01,
      hints: ["Light intensity $\\propto \\dfrac{1}{d^2}$.", `The new intensity ÷ the old one is $\\left(\\dfrac{${pair[0]}}{${pair[1]}}\\right)^2$.`],
      steps: [`$\\left(\\dfrac{${pair[0]}}{${pair[1]}}\\right)^2 = ${fmt(f1, 4)}$`],
      data: { d1: pair[0], d2: pair[1] },
    }));
    // 2. intensity at a distance
    const d = r.pick([5, 20, 25, 40, 50]), I = model.intensity(d);
    out.push(numP({
      q: `The light intensity is 100 units when a lamp is 10 cm away. What is it when the lamp is ${d} cm away?`,
      value: round(I, 2), tol: 0.05, unit: "units",
      hints: ["Use $I = 100 \\times \\left(\\dfrac{10}{d}\\right)^2$."],
      steps: [`$I = 100 \\times \\left(\\dfrac{10}{${d}}\\right)^2 = ${fmt(I, 2)}$`],
      data: { d },
    }));
    // 3. limiting factor
    out.push(choiceP(r, { q: "A student moves the lamp closer and closer to the pondweed, but after a while the number of bubbles per minute stops increasing. The water is at 25 °C. What is most likely limiting the rate now?",
      correct: "the amount of carbon dioxide", wrong: ["the light intensity", "the number of bubbles", "the size of the test tube"],
      hints: ["If more light no longer helps, something else is in short supply."], steps: ["Light is no longer limiting, and 25 °C is near the optimum, so carbon dioxide is the limiting factor."], data: { variant: "plateau" } }));
    // 4. fair test
    const iv = r.pick(["lamp distance", "temperature", "amount of hydrogencarbonate"]);
    const others = { "lamp distance": ["temperature", "amount of hydrogencarbonate"], temperature: ["lamp distance", "amount of hydrogencarbonate"], "amount of hydrogencarbonate": ["lamp distance", "temperature"] }[iv];
    out.push(choiceP(r, { q: `To make a fair test of how the **${iv}** affects the rate of photosynthesis, what should the student do?`,
      correct: `Change only the ${iv} and keep the ${others[0]} and ${others[1]} the same`,
      wrong: [`Change the ${iv} and the ${others[0]} together`, `Keep the ${iv} the same and change everything else`, "Use a different piece of pondweed for every reading"],
      hints: ["A fair test changes one variable at a time."], steps: [`The independent variable is the ${iv}; the ${others[0]} and ${others[1]} are control variables kept constant.`], data: { iv } }));
    // 5. high temperature
    out.push(choiceP(r, { q: "Why does the rate of photosynthesis fall sharply when the water is heated above about 40 °C?",
      correct: "The enzymes that control photosynthesis start to denature",
      wrong: ["There is too much light", "Warm water holds more carbon dioxide", "The plant makes too much oxygen"],
      hints: ["Photosynthesis is a chain of enzyme-controlled reactions."], steps: ["High temperatures change the shape of enzyme active sites (denaturing), so the reactions slow down."], data: { variant: "denature" } }));
    return out;
  },
};
