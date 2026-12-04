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

/* =========================== resonance: pure model =========================== */
const MODES = { string: "Stretched string", open: "Pipe open at both ends", closed: "Pipe closed at one end" };

export const model = {
  MODES,
  soundSpeed: (tempC) => 331 + 0.6 * tempC,           // m/s in air (≈ 343 at 20 °C)
  stringSpeed: (T, mu) => Math.sqrt(T / mu),          // m/s, tension T in N, linear density μ in kg/m
  // Harmonic number of the n-th resonance (closed pipes only have odd harmonics).
  harmonicNumber: (mode, n) => (mode === "closed" ? 2 * n - 1 : n),
  // Frequency of the n-th resonance: f = n v / 2L (string, open pipe) or (2n − 1) v / 4L (closed pipe).
  freq: (mode, n, L, v) => (mode === "closed" ? (2 * n - 1) * v / (4 * L) : n * v / (2 * L)),
  wavelength: (mode, n, L) => (mode === "closed" ? 4 * L / (2 * n - 1) : 2 * L / n),
  // Displacement pattern at u = x / L (0..1). Closed pipe: closed end at u = 0.
  shape(mode, n, u) {
    if (mode === "string") return Math.sin(n * Math.PI * u);
    if (mode === "open") return Math.cos(n * Math.PI * u);
    return Math.sin((2 * n - 1) * Math.PI * u / 2);
  },
  nodes(mode, n) {
    const a = [];
    if (mode === "string") for (let k = 0; k <= n; k++) a.push(k / n);
    else if (mode === "open") for (let k = 1; k <= n; k++) a.push((2 * k - 1) / (2 * n));
    else for (let k = 0; k < n; k++) a.push(2 * k / (2 * n - 1));
    return a;
  },
  antinodes(mode, n) {
    const a = [];
    if (mode === "string") for (let k = 1; k <= n; k++) a.push((2 * k - 1) / (2 * n));
    else if (mode === "open") for (let k = 0; k <= n; k++) a.push(k / n);
    else for (let k = 1; k <= n; k++) a.push((2 * k - 1) / (2 * n - 1));
    return a;
  },
  // Steady-state amplitude of a driven, damped oscillator, divided by its value at resonance:
  // A(ω)/A(ω0) = 2ζ / √((1 − x²)² + (2ζx)²), x = f / f0.
  response(f, f0, zeta) { const x = f / f0; return 2 * zeta / Math.sqrt((1 - x * x) ** 2 + (2 * zeta * x) ** 2); },
  waveSpeed: (S) => (S.mode === "string" ? model.stringSpeed(S.T, S.mu) : model.soundSpeed(S.tempC)),
  // Strongest response of the first `count` modes to the driver.
  drive(S, count = 8) {
    const v = model.waveSpeed(S);
    let best = { amp: 0, n: 1 };
    for (let n = 1; n <= count; n++) { const a = model.response(S.drive, model.freq(S.mode, n, S.L, v), S.zeta); if (a > best.amp) best = { amp: a, n }; }
    return best;
  },
  initialState: () => ({ mode: "string", L: 1, T: 100, mu: 0.01, tempC: 20, n: 1, driverOn: false, drive: 120, zeta: 0.02 }),
  snapshot(S) {
    const v = model.waveSpeed(S), d = model.drive(S);
    return {
      mode: S.mode, L: S.L, T: S.T, mu: S.mu, tempC: S.tempC, v, n: S.n,
      harmonic: model.harmonicNumber(S.mode, S.n), f: model.freq(S.mode, S.n, S.L, v), f1: model.freq(S.mode, 1, S.L, v),
      lambda: model.wavelength(S.mode, S.n, S.L), driverOn: S.driverOn, drive: S.drive, zeta: S.zeta,
      driveAmp: d.amp, driveMode: d.n, atResonance: S.driverOn && d.amp >= 0.9,
    };
  },
};

/* =========================== resonance: sim =========================== */
const ID = "resonance";
const ord = (k) => k + (k % 100 >= 11 && k % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][k % 10] || "th");
export default {
  id: ID,
  title: "Sound, standing waves & resonance",
  area: "science",
  category: "physics",
  grades: ["7", "8", "9", "10", "11", "12", "college"],
  icon: "🎻",
  desc: "Set up standing waves on a string and in open and closed air columns, find the harmonics, and sweep a driver to watch the amplitude peak at resonance.",
  topics: ["standing waves", "resonance", "harmonics", "sound", "nodes and antinodes", "air columns", "vibrating strings", "fundamental frequency", "speed of sound"],
  lesson: `# What to try
Choose a **string**, an **open pipe** (open at both ends, like a flute) or a **closed pipe** (closed at one end, like a bottle). Pick a **harmonic** and watch the standing wave: **nodes** (N) never move, **antinodes** (A) swing the most. For pipes the dots show air molecules sliding back and forth along the tube.

Now switch the **driver** on and sweep its frequency. Most frequencies barely shake the system, but at each natural frequency the amplitude shoots up: **resonance**. Less damping makes the peaks taller and sharper. Turn on the **tone** to hear the note (it starts quiet).

# Strings
A wave on a string travels at $v = \\sqrt{T/\\mu}$ ($T$ = tension, $\\mu$ = mass per metre). Both ends are fixed, so both are nodes and a whole number of half-wavelengths must fit: $L = n\\dfrac{\\lambda}{2}$, giving $f_n = \\dfrac{n v}{2L}$. Tighten the string and the pitch rises; make it longer or heavier and it falls.

# Air columns
Sound in air travels at $v \\approx 331 + 0.6\\,T$ m/s ($T$ in °C), which is $343$ m/s at $20$ °C. An **open end** is a displacement antinode; a **closed end** is a node.
**Open pipe**: antinodes at both ends, so $f_n = \\dfrac{n v}{2L}$ with every harmonic $n = 1, 2, 3, \\ldots$ A $0.5$ m pipe has $f_1 = 343$ Hz.
**Closed pipe**: a node at one end and an antinode at the other, so only a quarter-wavelength fits at first: $f = \\dfrac{(2n-1) v}{4L}$. Only **odd harmonics** (1st, 3rd, 5th...) exist, and the fundamental is an octave lower than an open pipe of the same length.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    let phase = 0;
    let audio = null, osc = null, gain = null, playing = false;
    const view = K.canvas({ aspect: 0.62, minH: 300, maxH: 620, label: "Standing wave pattern above a resonance curve of amplitude against driving frequency", draw: () => draw() });

    function draw() {
      const g = view.g, c = K.colors(), w = view.w, hh = view.h, st = model.snapshot(S);
      g.clearRect(0, 0, w, hh);
      const x0 = w * 0.08, x1 = w * 0.92, yc = hh * 0.27, Amax = hh * 0.15;
      const n = st.driverOn ? st.driveMode : S.n;
      const ampF = st.driverOn ? st.driveAmp : 1;
      const cosP = K.reduced ? 1 : Math.cos(phase);
      const X = (u) => x0 + (x1 - x0) * u;
      // medium
      if (S.mode === "string") {
        g.fillStyle = c.text; g.fillRect(x0 - 8, yc - Amax - 6, 8, 2 * Amax + 12); g.fillRect(x1, yc - Amax - 6, 8, 2 * Amax + 12);
      } else {
        g.strokeStyle = c.text; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x0, yc - Amax - 8); g.lineTo(x1, yc - Amax - 8); g.moveTo(x0, yc + Amax + 8); g.lineTo(x1, yc + Amax + 8); g.stroke();
        if (S.mode === "closed") { g.lineWidth = 6; g.beginPath(); g.moveTo(x0, yc - Amax - 10); g.lineTo(x0, yc + Amax + 10); g.stroke(); }
        // air molecules: displaced along the tube
        const cols = K.lowEnd ? 40 : 70, rows = 7, dispMax = (x1 - x0) / cols * 1.6;
        g.fillStyle = c.muted;
        for (let i = 0; i <= cols; i++) for (let j = 0; j < rows; j++) {
          const u = i / cols, dx = dispMax * ampF * model.shape(S.mode, n, u) * cosP;
          const px = clamp(X(u) + dx, x0 + 2, x1), py = yc - Amax + (2 * Amax * (j + 0.5)) / rows;
          g.beginPath(); g.arc(px, py, 1.6, 0, 2 * Math.PI); g.fill();
        }
      }
      // envelope + instantaneous wave
      g.strokeStyle = c.muted; g.lineWidth = 1; g.setLineDash([4, 4]);
      for (const sg of [1, -1]) { g.beginPath(); for (let i = 0; i <= 200; i++) { const u = i / 200, y = yc - sg * Amax * ampF * model.shape(S.mode, n, u); i ? g.lineTo(X(u), y) : g.moveTo(X(u), y); } g.stroke(); }
      g.setLineDash([]);
      g.strokeStyle = c.accent; g.lineWidth = 3; g.beginPath();
      for (let i = 0; i <= 240; i++) { const u = i / 240, y = yc - Amax * ampF * model.shape(S.mode, n, u) * cosP; i ? g.lineTo(X(u), y) : g.moveTo(X(u), y); }
      g.stroke();
      if (ampF > 0.05) {
        for (const u of model.nodes(S.mode, n)) { g.fillStyle = "#dc2626"; g.beginPath(); g.arc(X(u), yc, 4, 0, 2 * Math.PI); g.fill(); label(g, "N", X(u), yc + Amax + 26, "#dc2626", 12, "center"); }
        for (const u of model.antinodes(S.mode, n)) label(g, "A", X(u), yc + Amax + 26, "#16a34a", 12, "center");
      }
      const hn = model.harmonicNumber(S.mode, n);
      label(g, `${ord(hn)} harmonic · f = ${fmt(model.freq(S.mode, n, S.L, st.v), 1)} Hz · λ = ${fmt(model.wavelength(S.mode, n, S.L), 3)} m`, 10, 18, c.text, 13);
      if (S.mode !== "string") label(g, S.mode === "closed" ? "closed end" : "open end", x0, yc - Amax - 16, c.muted, 11, "left");
      // resonance curve
      const py0 = hh * 0.58, py1 = hh - 28, px0 = w * 0.08, px1 = w * 0.96;
      const fTop = model.freq(S.mode, 6, S.L, st.v) * 1.12;
      const PX = (f) => px0 + (px1 - px0) * f / fTop, PY = (a) => py1 - (py1 - py0) * clamp(a, 0, 1);
      g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(px0, py0); g.lineTo(px0, py1); g.lineTo(px1, py1); g.stroke();
      for (let k = 1; k <= 6; k++) { const f = model.freq(S.mode, k, S.L, st.v); g.strokeStyle = c.line; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(PX(f), py0); g.lineTo(PX(f), py1); g.stroke(); g.setLineDash([]); label(g, fmt(f, 0), PX(f), py1 + 14, c.muted, 10, "center"); }
      g.strokeStyle = "#7c3aed"; g.lineWidth = 2; g.beginPath();
      const N = K.lowEnd ? 300 : 700;
      for (let i = 0; i <= N; i++) { const f = (fTop * i) / N + 1e-6, d = model.drive({ ...S, drive: f }); const y = PY(d.amp); i ? g.lineTo(PX(f), y) : g.moveTo(PX(f), y); }
      g.stroke();
      label(g, "amplitude vs driving frequency (Hz)", px0 + 4, py0 - 6, c.muted, 11);
      if (S.driverOn && S.drive <= fTop) {
        g.strokeStyle = "#dc2626"; g.lineWidth = 2; g.beginPath(); g.moveTo(PX(S.drive), py0); g.lineTo(PX(S.drive), py1); g.stroke();
        g.fillStyle = "#dc2626"; g.beginPath(); g.arc(PX(S.drive), PY(st.driveAmp), 5, 0, 2 * Math.PI); g.fill();
        if (st.atResonance) label(g, "RESONANCE!", clamp(PX(S.drive), 50, w - 50), py0 + 14, "#dc2626", 14, "center");
      } else if (S.driverOn) label(g, "driver above the plotted range →", px1, py0 + 14, "#dc2626", 11, "right");
    }

    const out = K.readouts([["v", "Wave speed v"], ["f1", "Fundamental f₁"], ["f", "Selected resonance"], ["lam", "Wavelength λ"], ["amp", "Driven amplitude"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("v", fmt(st.v, 1) + " m/s");
      out.set("f1", fmt(st.f1, 1) + " Hz");
      out.set("f", `${fmt(st.f, 1)} Hz (${ord(st.harmonic)} harm.)`);
      out.set("lam", fmt(st.lambda, 3) + " m");
      out.set("amp", st.driverOn ? fmt(st.driveAmp * 100, 0) + "% of peak" : "driver off");
      harmBtns.forEach((b, i) => { b.textContent = ord(model.harmonicNumber(S.mode, i + 1)); b.setAttribute("aria-pressed", String(S.n === i + 1)); });
      const str = S.mode === "string";
      tS.el.style.display = muS.el.style.display = str ? "" : "none";
      tempS.el.style.display = str ? "none" : "";
      setTone();
    }
    const refresh = () => { draw(); update(); };

    // ---- optional tone (off by default, quiet, every call guarded) ----
    function toneFreq() { const st = model.snapshot(S); return st.driverOn ? st.drive : st.f; }
    function setTone() {
      if (!playing || !osc || !audio) return;
      try { osc.frequency.setTargetAtTime(clamp(toneFreq(), 20, 4000), audio.currentTime, 0.03); } catch (e) { /* ignore */ }
    }
    function stopTone() {
      playing = false;
      try { if (osc) osc.stop(); } catch (e) { /* ok */ }
      osc = null;
      toneBtn.textContent = "🔊 Tone"; toneBtn.setAttribute("aria-pressed", "false");
    }
    function toggleTone() {
      if (playing) { stopTone(); return; }
      try {
        const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AC) { msg.textContent = "Sound is not available in this browser."; return; }
        if ((ctx && ctx.soundOn && !ctx.soundOn())) { msg.textContent = "Sound is turned off in Settings (Learning → Sound)."; return; }
        if (!audio) audio = new AC();
        if (audio.resume) Promise.resolve(audio.resume()).catch(() => {});
        osc = audio.createOscillator(); gain = audio.createGain();
        osc.type = "sine"; gain.gain.value = 0.0001;
        osc.frequency.value = clamp(toneFreq(), 20, 4000);
        osc.connect(gain); gain.connect(audio.destination); osc.start();
        gain.gain.setTargetAtTime(0.04, audio.currentTime, 0.05);
        playing = true; msg.textContent = "";
        toneBtn.textContent = "🔇 Stop tone"; toneBtn.setAttribute("aria-pressed", "true");
      } catch (e) { msg.textContent = "Sound could not start."; playing = false; }
    }
    K.cleanup(() => { stopTone(); try { if (audio && audio.close) Promise.resolve(audio.close()).catch(() => {}); } catch (e) { /* ok */ } audio = null; });

    const modeSel = K.select({ label: "Vibrating system", options: Object.entries(MODES), value: S.mode, onChange: (v) => { S.mode = v; refresh(); } });
    const lS = K.slider({ label: "Length L", min: 0.1, max: 2, step: 0.01, value: S.L, fmt: (v) => fmt(v, 2) + " m", onInput: (v) => { S.L = v; refresh(); } });
    const tS = K.slider({ label: "String tension T", min: 10, max: 500, step: 1, value: S.T, fmt: (v) => v + " N", onInput: (v) => { S.T = v; refresh(); } });
    const muS = K.slider({ label: "Linear density μ", min: 0.0005, max: 0.02, step: 0.0005, value: S.mu, fmt: (v) => fmt(v * 1000, 1) + " g/m", onInput: (v) => { S.mu = v; refresh(); } });
    const tempS = K.slider({ label: "Air temperature", min: -10, max: 40, step: 1, value: S.tempC, fmt: (v) => v + " °C", onInput: (v) => { S.tempC = v; refresh(); } });
    const harmBtns = [1, 2, 3, 4, 5, 6].map((k) => K.button(String(k), () => { S.n = k; refresh(); K.changed(); }, { "aria-pressed": "false" }));
    const drvT = K.toggle({ label: "Driver on (shake at the driving frequency)", checked: false, onChange: (v) => { S.driverOn = v; refresh(); } });
    const dS = K.slider({ label: "Driving frequency", min: 1, max: 2000, step: 0.1, value: S.drive, fmt: (v) => fmt(v, 1) + " Hz", onInput: (v) => { S.drive = v; refresh(); } });
    const nudge = (dv) => K.button((dv > 0 ? "+" : "−") + Math.abs(dv), () => { S.drive = clamp(round(S.drive + dv, 1), 1, 2000); dS.set(S.drive); refresh(); K.changed(); }, { "aria-label": `${dv > 0 ? "Raise" : "Lower"} driving frequency by ${Math.abs(dv)} Hz` });
    const zS = K.slider({ label: "Damping ζ", min: 0.005, max: 0.1, step: 0.005, value: S.zeta, fmt: (v) => fmt(v, 3), onInput: (v) => { S.zeta = v; refresh(); } });
    const toneBtn = K.button("🔊 Tone", toggleTone, { "aria-pressed": "false" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });

    const loop = K.loop((dt) => { phase += dt * 2 * Math.PI * 0.9; draw(); });
    K.layout(
      [view.el, h("div", { class: K.P + "btns", role: "group", "aria-label": "Harmonic" }, harmBtns), h("div", { class: K.P + "btns" }, toneBtn), msg],
      [modeSel.el, lS.el, tS.el, muS.el, tempS.el, K.heading("Driver"), drvT.el, dS.el, h("div", { class: K.P + "btns" }, nudge(-1), nudge(-0.1), nudge(0.1), nudge(1)), zS.el, out.el,
        h("p", { class: K.P + "note", text: "The animation is slowed right down; real strings and pipes vibrate hundreds of times a second. The tone is off until you press it." })]
    );
    refresh();
    if (!K.reduced) loop.start();
    return { silence() { stopTone(); }, destroy() { stopTone(); loop.stop(); K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Find the **fundamental** of a **0.5 m open pipe** at 20 °C. It should be 343 Hz.",
      check: (s) => s.mode === "open" && s.n === 1 && Math.abs(s.f - 343) < 1,
      hint: "Choose the open pipe, set $L = 0.50$ m and 20 °C, and pick the 1st harmonic: $f_1 = \\dfrac{v}{2L} = \\dfrac{343}{1.0}$." },
    { text: "Show the **3rd harmonic** on a string. How many nodes does it have?",
      check: (s) => s.mode === "string" && s.harmonic === 3,
      hint: "Choose the string and press **3**. Counting both fixed ends there are 4 nodes and 3 antinodes (three half-wavelengths)." },
    { text: "Show that a **closed pipe** has only odd harmonics: display its **second** resonance and read which harmonic it is.",
      check: (s) => s.mode === "closed" && s.n === 2,
      hint: "Choose the closed pipe and press the second harmonic button. It is labelled 3rd: its frequency is $3 f_1$, and there is no $2 f_1$ resonance." },
    { text: "Switch on the driver and hit **resonance**: get the amplitude to at least 90% of a peak.",
      check: (s) => s.atResonance,
      hint: "Set the driving frequency equal to one of the natural frequencies shown under the curve (the string starts with $f_1 = 50$ Hz). Use the ±0.1 buttons to fine-tune." },
    { text: "Tune the string so its **fundamental** is concert A, **440 Hz** (within 2 Hz).",
      check: (s) => s.mode === "string" && s.n === 1 && Math.abs(s.f - 440) <= 2,
      hint: "$f_1 = \\dfrac{1}{2L}\\sqrt{T/\\mu}$. For example $L = 0.5$ m and $\\mu = 1$ g/m need $T = (440)^2 \\times 0.001 \\approx 194$ N." },
  ],

  quiz(r) {
    const out = [];
    // 1. string fundamental
    const L1 = r.pick([0.5, 0.6, 0.65, 0.8, 1]), T1 = r.pick([40, 60, 80, 100, 150, 200]), mu1 = r.pick([0.001, 0.002, 0.004, 0.005]);
    const v1 = Math.sqrt(T1 / mu1), f1 = v1 / (2 * L1);
    out.push(numP({
      q: `A ${L1} m guitar string has tension ${T1} N and linear density ${fmt(mu1 * 1000, 0)} g/m (${mu1} kg/m). What is its fundamental frequency, to the nearest hertz?`,
      value: Math.round(f1), tol: 1, unit: "Hz",
      hints: ["First find the wave speed $v = \\sqrt{T/\\mu}$.", "Then $f_1 = \\dfrac{v}{2L}$."],
      steps: [`$v = \\sqrt{${T1} / ${mu1}} = ${fmt(v1, 2)}$ m/s`, `$f_1 = \\dfrac{${fmt(v1, 2)}}{2 \\times ${L1}} \\approx ${Math.round(f1)}$ Hz`],
      data: { L: L1, T: T1, mu: mu1 },
    }));
    // 2. open pipe harmonic
    const L2 = r.pick([0.25, 0.5, 0.7, 0.85, 1, 1.5]), n2 = r.int(1, 4);
    const f2 = model.freq("open", n2, L2, 343);
    out.push(numP({
      q: `A pipe open at both ends is ${L2} m long and the speed of sound is 343 m/s. What is the frequency of its ${ord(n2)} harmonic, to the nearest hertz?`,
      value: Math.round(f2), tol: 1, unit: "Hz",
      hints: ["For an open pipe $f_n = \\dfrac{n v}{2L}$."],
      steps: [`$f_{${n2}} = \\dfrac{${n2} \\times 343}{2 \\times ${L2}} \\approx ${Math.round(f2)}$ Hz`],
      data: { L: L2, n: n2, v: 343 },
    }));
    // 3. closed pipe fundamental
    const L3 = r.pick([0.1, 0.2, 0.25, 0.3, 0.5, 0.75]);
    const f3 = model.freq("closed", 1, L3, 343);
    out.push(numP({
      q: `A bottle acts like a pipe closed at one end, ${L3} m long. With sound at 343 m/s, what is its fundamental frequency, to the nearest hertz?`,
      value: Math.round(f3), tol: 1, unit: "Hz",
      hints: ["A closed pipe holds a quarter of a wavelength at its fundamental: $\\lambda = 4L$.", "$f_1 = \\dfrac{v}{4L}$."],
      steps: [`$f_1 = \\dfrac{343}{4 \\times ${L3}} \\approx ${Math.round(f3)}$ Hz`],
      data: { L: L3, v: 343 },
    }));
    // 4. speed of sound
    const T4 = r.pick([-10, 0, 5, 10, 15, 25, 30, 35]);
    out.push(numP({
      q: `Using $v \\approx 331 + 0.6\\,T$, what is the speed of sound in air at ${T4} °C, in m/s?`,
      value: round(model.soundSpeed(T4), 1), tol: 0.1, unit: "m/s",
      hints: ["Multiply the temperature by 0.6 and add 331."],
      steps: [`$v = 331 + 0.6 \\times (${T4}) = ${fmt(model.soundSpeed(T4), 1)}$ m/s`],
      data: { T: T4 },
    }));
    // 5. concept
    const v5 = r.int(0, 1);
    if (v5 === 0) {
      out.push(choiceP(r, { q: "Which harmonics can a pipe **closed at one end** produce?",
        correct: "only odd harmonics (1st, 3rd, 5th, …)", wrong: ["only even harmonics (2nd, 4th, 6th, …)", "every harmonic (1st, 2nd, 3rd, …)", "only the fundamental"],
        hints: ["The closed end must be a node and the open end an antinode."], steps: ["Only an odd number of quarter-wavelengths fits between a node and an antinode, so only odd harmonics occur."], data: { variant: "closed" } }));
    } else {
      out.push(choiceP(r, { q: "A violinist tightens a string (more tension). The note it plays…",
        correct: "goes up in pitch", wrong: ["goes down in pitch", "stays the same", "becomes silent"],
        hints: ["$v = \\sqrt{T/\\mu}$ and $f = v/2L$."], steps: ["More tension means a faster wave, and with the same length a higher frequency: the pitch rises."], data: { variant: "tension" } }));
    }
    return out;
  },
};
