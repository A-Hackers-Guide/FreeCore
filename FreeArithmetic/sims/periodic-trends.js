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

/* =========================== periodic-trends: pure model =========================== */
// symbol, name, period, group, covalent radius (pm), first ionization energy (kJ/mol),
// Pauling electronegativity (- = none listed), melting point (°C, - = none at 1 atm), density (g/cm³ at about 20 °C;
// gases at 0 °C and 1 atm). Well-known reference values, rounded.
const RAW = `H hydrogen 1 1 31 1312 2.20 -259.16 0.00008988
He helium 1 18 28 2372.3 - - 0.0001785
Li lithium 2 1 128 520.2 0.98 180.5 0.534
Be beryllium 2 2 96 899.5 1.57 1287 1.85
B boron 2 13 84 800.6 2.04 2076 2.34
C carbon 2 14 76 1086.5 2.55 3550 2.267
N nitrogen 2 15 71 1402.3 3.04 -210 0.0012506
O oxygen 2 16 66 1313.9 3.44 -218.79 0.001429
F fluorine 2 17 57 1681 3.98 -219.67 0.001696
Ne neon 2 18 58 2080.7 - -248.59 0.0008999
Na sodium 3 1 166 495.8 0.93 97.79 0.968
Mg magnesium 3 2 141 737.7 1.31 650 1.738
Al aluminium 3 13 121 577.5 1.61 660.32 2.70
Si silicon 3 14 111 786.5 1.90 1414 2.329
P phosphorus 3 15 107 1011.8 2.19 44.15 1.823
S sulfur 3 16 105 999.6 2.58 115.21 2.07
Cl chlorine 3 17 102 1251.2 3.16 -101.5 0.003214
Ar argon 3 18 106 1520.6 - -189.34 0.0017837
K potassium 4 1 203 418.8 0.82 63.5 0.862
Ca calcium 4 2 176 589.8 1.00 842 1.55
Sc scandium 4 3 170 633.1 1.36 1541 2.985
Ti titanium 4 4 160 658.8 1.54 1668 4.506
V vanadium 4 5 153 650.9 1.63 1910 6.11
Cr chromium 4 6 139 652.9 1.66 1907 7.19
Mn manganese 4 7 139 717.3 1.55 1246 7.21
Fe iron 4 8 132 762.5 1.83 1538 7.874
Co cobalt 4 9 126 760.4 1.88 1495 8.90
Ni nickel 4 10 124 737.1 1.91 1455 8.908
Cu copper 4 11 132 745.5 1.90 1084.62 8.96
Zn zinc 4 12 122 906.4 1.65 419.53 7.14
Ga gallium 4 13 122 578.8 1.81 29.76 5.91
Ge germanium 4 14 120 762 2.01 938.25 5.323
As arsenic 4 15 119 947 2.18 817 5.727
Se selenium 4 16 120 941 2.55 221 4.81
Br bromine 4 17 120 1139.9 2.96 -7.2 3.1028
Kr krypton 4 18 116 1350.8 3.00 -157.37 0.003733
Rb rubidium 5 1 220 403 0.82 39.3 1.532
Sr strontium 5 2 195 549.5 0.95 777 2.64
Y yttrium 5 3 190 600 1.22 1526 4.472
Zr zirconium 5 4 175 640.1 1.33 1855 6.52
Nb niobium 5 5 164 652.1 1.6 2477 8.57
Mo molybdenum 5 6 154 684.3 2.16 2623 10.28
Tc technetium 5 7 147 702 1.9 2157 11
Ru ruthenium 5 8 146 710.2 2.2 2334 12.45
Rh rhodium 5 9 142 719.7 2.28 1964 12.41
Pd palladium 5 10 139 804.4 2.20 1554.9 12.023
Ag silver 5 11 145 731 1.93 961.78 10.49
Cd cadmium 5 12 144 867.8 1.69 321.07 8.65
In indium 5 13 142 558.3 1.78 156.6 7.31
Sn tin 5 14 139 708.6 1.96 231.93 7.287
Sb antimony 5 15 139 834 2.05 630.63 6.697
Te tellurium 5 16 138 869.3 2.1 449.51 6.24
I iodine 5 17 139 1008.4 2.66 113.7 4.933
Xe xenon 5 18 140 1170.4 2.6 -111.75 0.005887
Cs caesium 6 1 244 375.7 0.79 28.44 1.93
Ba barium 6 2 215 502.9 0.89 727 3.51`;
const num = (t) => (t === "-" ? null : Number(t));
const ELS = RAW.split("\n").map((line, i) => {
  const [sym, name, period, group, radius, ie, en, mp, density] = line.trim().split(/\s+/);
  return { sym, name, Z: i + 1, period: +period, group: +group, radius: num(radius), ie: num(ie), en: num(en), mp: num(mp), density: num(density) };
});
const BY = Object.fromEntries(ELS.map((e) => [e.sym, e]));
const PROPS = {
  radius: { label: "Atomic radius (covalent)", unit: "pm", d: 0 },
  ie: { label: "First ionization energy", unit: "kJ/mol", d: 0 },
  en: { label: "Electronegativity (Pauling)", unit: "", d: 2 },
  mp: { label: "Melting point", unit: "°C", d: 0 },
  density: { label: "Density", unit: "g/cm³", d: 3, log: true },
};
const STOPS = [[30, 58, 138], [14, 116, 144], [21, 128, 61], [180, 83, 9], [185, 28, 28]];
const CHARTS = [...[1, 2, 3, 4, 5].map((p) => [`period-${p}`, `Across period ${p}`]), ...Array.from({ length: 18 }, (_, i) => [`group-${i + 1}`, `Down group ${i + 1}`])];
const EXCEPTIONS = [["N", "O"], ["Be", "B"], ["P", "S"], ["Mg", "Al"]];

export const model = {
  ELS, BY, PROPS, CHARTS, EXCEPTIONS,
  value: (sym, prop) => (BY[sym] ? BY[sym][prop] : null),
  range(prop) {
    const vs = ELS.map((e) => e[prop]).filter((v) => v != null);
    return { min: Math.min(...vs), max: Math.max(...vs) };
  },
  // 0..1 position on the colour scale (log scale for density, which spans 5 powers of ten).
  norm(prop, v) {
    if (v == null) return null;
    const { min, max } = model.range(prop);
    const f = PROPS[prop].log ? (x) => Math.log10(x) : (x) => x;
    return clamp((f(v) - f(min)) / (f(max) - f(min)), 0, 1);
  },
  color(t) {
    if (t == null) return null;
    const x = clamp(t, 0, 1) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
    const c = STOPS[i].map((v, k) => Math.round(v + (STOPS[i + 1][k] - v) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  },
  // Elements along a period (left to right) or down a group (top to bottom), up to element 56.
  members(chart) {
    const [kind, n] = chart.split("-");
    return ELS.filter((e) => (kind === "period" ? e.period === +n : e.group === +n)).sort((a, b) => a.Z - b.Z).map((e) => e.sym);
  },
  series(chart, prop) { return model.members(chart).map((s) => ({ sym: s, v: BY[s][prop] })); },
  extreme(list, which = "max") {
    let best = null;
    for (const it of list) if (it.v != null && (best == null || (which === "max" ? it.v > best.v : it.v < best.v))) best = it;
    return best;
  },
  // Overall direction of a list of values: share of steps that go down.
  trend(list) {
    const vs = list.map((x) => x.v).filter((v) => v != null);
    if (vs.length < 2) return "n/a";
    let down = 0;
    for (let i = 1; i < vs.length; i++) if (vs[i] < vs[i - 1]) down++;
    const f = down / (vs.length - 1);
    return f >= 0.75 ? "decreasing" : f <= 0.25 ? "increasing" : "mixed";
  },
  isException(a, b) { return EXCEPTIONS.some(([x, y]) => (a === x && b === y) || (a === y && b === x)); },
  initialState: () => ({ prop: "radius", chart: "period-3", sel: "Na", a: "Na", b: "Cl" }),
  snapshot(S) {
    const list = model.series(S.chart, S.prop);
    return { prop: S.prop, chart: S.chart, selected: S.sel, a: S.a, b: S.b,
      selValue: model.value(S.sel, S.prop), aValue: model.value(S.a, S.prop), bValue: model.value(S.b, S.prop),
      series: list, trend: model.trend(list), chartMax: (model.extreme(list, "max") || {}).sym || null };
  },
};

/* =========================== periodic-trends: sim =========================== */
const ID = "periodic-trends";
const show = (prop, v) => (v == null ? "—" : PROPS[prop].log && v < 0.01 ? v.toExponential(2) : fmt(v, PROPS[prop].d));
export default {
  id: ID,
  title: "Periodic trends explorer",
  area: "science",
  category: "chemistry",
  grades: ["9", "10", "11", "12", "college"],
  icon: "📈",
  desc: "Colour the first 56 elements as a heat map of atomic radius, ionization energy, electronegativity, melting point or density, chart a period or group and compare two elements.",
  topics: ["periodic trends", "atomic radius", "ionization energy", "electronegativity", "periodic table", "effective nuclear charge", "shielding", "groups and periods", "melting point", "density"],
  lesson: `# What to try
Choose a **property** and the table turns into a heat map: dark blue is low, red is high. Tap any element to read its values. Pick a **period** (row) or **group** (column) to see the values as a bar chart, and pick two elements to **compare**.

# The big trends
**Atomic radius** shrinks from left to right across a period and grows down a group. Across a row, each element has one more proton but its outer electrons stay in the same shell, so the stronger pull (higher **effective nuclear charge**) draws them in: lithium 128 pm, fluorine 57 pm. Down a group every step adds a whole new shell, and inner electrons **shield** the outer ones.

**First ionization energy**, the energy to remove one electron from a gaseous atom, does the opposite: it rises across a period (Na 496 → Ar 1521 kJ/mol) and falls down a group (Li 520, Na 496, K 419). Noble gases have the highest values in their rows; helium is highest of all at 2372 kJ/mol.

**Electronegativity**, the pull on shared electrons, rises toward the top right: fluorine 3.98 is the maximum, then oxygen 3.44 and chlorine 3.16. Caesium, 0.79, is the lowest here. Noble gases helium, neon and argon have no Pauling value.

# Exceptions worth explaining
Oxygen's ionization energy (1314) is lower than nitrogen's (1402): nitrogen's three 2p electrons are all unpaired, while oxygen's fourth 2p electron must share an orbital, and the repulsion from its partner makes it easier to remove. Boron (801) is lower than beryllium (900) because boron's electron sits in a 2p orbital, which is higher in energy and shielded by the 2s pair. The same pattern repeats in period 3 (S below P, Al below Mg). Melting point and density do not follow one simple trend: look for peaks in the middle of the rows (carbon, the transition metals).`,

  mount(root, ctx) {
    const P = `.sim-${ID}-`;
    const extra = `${P}tablewrap{overflow-x:auto;max-width:100%;-webkit-overflow-scrolling:touch}
${P}table{display:grid;grid-template-columns:repeat(18,minmax(28px,1fr));gap:2px;min-width:520px}
${P}cell{appearance:none;border:1px solid transparent;border-radius:4px;padding:2px 1px;min-height:38px;font:inherit;font-size:.78em;line-height:1.05;cursor:pointer;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
${P}cell small{font-size:.72em;opacity:.95;white-space:nowrap}
${P}cell${P}nil{background:var(--panel-2);color:var(--muted);border-color:var(--line)}
${P}cell[aria-pressed=true]{outline:3px solid var(--text);outline-offset:-1px}
${P}cell${P}inchart{border-color:var(--text)}
${P}legend{height:12px;border-radius:6px;background:linear-gradient(90deg,rgb(30,58,138),rgb(14,116,144),rgb(21,128,61),rgb(180,83,9),rgb(185,28,28))}
${P}legrow{display:flex;justify-content:space-between;font-size:.8em;color:var(--muted)}
${P}card{font-size:.9em;line-height:1.45}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    const cells = {};
    const table = h("div", { class: K.P + "table", role: "group", "aria-label": "Periodic table, elements 1 to 56" });
    for (const e of ELS) {
      const b = h("button", { type: "button", class: K.P + "cell", style: `grid-column:${e.group};grid-row:${e.period}`, "aria-pressed": "false" });
      b.addEventListener("click", () => { S.sel = e.sym; refresh(); K.changed(); });
      cells[e.sym] = b; table.append(b);
    }
    const legMin = h("span"), legMax = h("span"), legName = h("span");
    const legend = h("div", null, h("div", { class: K.P + "legend" }), h("div", { class: K.P + "legrow" }, legMin, legName, legMax));
    const chart = K.canvas({ aspect: 0.45, minH: 200, maxH: 360, label: "Bar chart of the chosen property along a period or group", draw: () => drawChart() });

    function drawChart() {
      const g = chart.g, w = chart.w, hh = chart.h, c = K.colors(), list = model.series(S.chart, S.prop), pr = PROPS[S.prop];
      g.clearRect(0, 0, w, hh);
      const vals = list.map((x) => x.v).filter((v) => v != null);
      const L = 52, R = w - 10, T = 26, B = hh - 30;
      const lo = Math.min(0, ...vals), hi = Math.max(...vals, 1e-9);
      const Y = (v) => B - (v - lo) / (hi - lo) * (B - T);
      g.strokeStyle = c.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
      label(g, show(S.prop, hi), L - 4, T, c.muted, 11, "right", "middle");
      label(g, show(S.prop, lo), L - 4, B, c.muted, 11, "right", "middle");
      label(g, `${pr.label}${pr.unit ? " (" + pr.unit + ")" : ""}: ${CHARTS.find((x) => x[0] === S.chart)[1].toLowerCase()} · ${model.trend(list)}`, L, 14, c.text, 12);
      const n = list.length, bw = (R - L) / n;
      list.forEach((it, i) => {
        const x = L + i * bw + bw * 0.15, ww = bw * 0.7;
        if (it.v != null) {
          g.fillStyle = model.color(model.norm(S.prop, it.v)); g.fillRect(x, Y(it.v), ww, B - Y(it.v));
          if (it.sym === S.sel) { g.strokeStyle = c.text; g.lineWidth = 2.5; g.strokeRect(x, Y(it.v), ww, B - Y(it.v)); }
          if (bw > 30) label(g, show(S.prop, it.v), x + ww / 2, Y(it.v) - 4, c.text, 10, "center");
        } else label(g, "none", x + ww / 2, B - 8, c.muted, 10, "center");
        label(g, it.sym, x + ww / 2, B + 14, it.sym === S.sel ? c.accent : c.text, 12, "center");
      });
    }

    const card = h("div", { class: K.P + "card", "aria-live": "polite" });
    const cmp = h("div", { class: K.P + "card", "aria-live": "polite" });
    function refresh() {
      const pr = PROPS[S.prop];
      const inChart = new Set(model.members(S.chart));
      for (const e of ELS) {
        const v = e[S.prop], b = cells[e.sym], t = model.norm(S.prop, v);
        b.replaceChildren(h("b", { text: e.sym }), h("small", { text: show(S.prop, v) }));
        b.classList.toggle(K.P + "nil", v == null);
        b.style.background = v == null ? "" : model.color(t);
        b.classList.toggle(K.P + "inchart", inChart.has(e.sym));
        b.setAttribute("aria-pressed", String(e.sym === S.sel));
        b.setAttribute("aria-label", `${e.name}, ${pr.label} ${show(S.prop, v)} ${pr.unit}`);
      }
      const rg = model.range(S.prop);
      legMin.textContent = "low " + show(S.prop, rg.min); legMax.textContent = show(S.prop, rg.max) + " high"; legName.textContent = pr.label + (pr.log ? " (log scale)" : "");
      const e = BY[S.sel];
      card.replaceChildren(h("b", { text: `${e.name[0].toUpperCase() + e.name.slice(1)} (${e.sym}), Z = ${e.Z}, period ${e.period}, group ${e.group}` }),
        ...Object.entries(PROPS).map(([k, p]) => h("div", { text: `${p.label}: ${show(k, e[k])} ${e[k] == null ? "" : p.unit}` })));
      const va = model.value(S.a, S.prop), vb = model.value(S.b, S.prop);
      let verdict = "One of these has no value for this property.";
      if (va != null && vb != null) verdict = va === vb ? "They are equal." : `${va > vb ? S.a : S.b} is higher by ${show(S.prop, Math.abs(va - vb))} ${pr.unit}.`;
      if (S.prop === "ie" && model.isException(S.a, S.b)) verdict += " This pair breaks the usual rise across the period: an exception!";
      cmp.replaceChildren(h("div", { text: `${S.a}: ${show(S.prop, va)} ${pr.unit}   vs   ${S.b}: ${show(S.prop, vb)} ${pr.unit}` }), h("div", { text: verdict }));
      drawChart();
    }

    const propSel = K.select({ label: "Colour the table by", options: Object.entries(PROPS).map(([k, p]) => [k, p.label]), value: S.prop, onChange: (v) => { S.prop = v; refresh(); } });
    const chartSel = K.select({ label: "Bar chart", options: CHARTS, value: S.chart, onChange: (v) => { S.chart = v; refresh(); } });
    const elOpts = ELS.map((e) => [e.sym, `${e.Z} ${e.sym} (${e.name})`]);
    const aSel = K.select({ label: "Compare A", options: elOpts, value: S.a, onChange: (v) => { S.a = v; refresh(); } });
    const bSel = K.select({ label: "with B", options: elOpts, value: S.b, onChange: (v) => { S.b = v; refresh(); } });
    const toA = K.button("Selected → A", () => { S.a = S.sel; aSel.set(S.a); refresh(); K.changed(); });
    const toB = K.button("Selected → B", () => { S.b = S.sel; bSel.set(S.b); refresh(); K.changed(); });

    K.layout([h("div", { class: K.P + "tablewrap" }, table), legend, chart.el],
      [K.heading("Property"), propSel.el, chartSel.el, K.heading("Selected element"), card, K.heading("Compare"), aSel.el, bSel.el, h("div", { class: K.P + "btns" }, toA, toB), cmp,
        h("p", { class: K.P + "note", text: "Radii are covalent radii. Gas densities are at 0 °C and 1 atm. Carbon's melting point is approximate (it sublimes); helium only freezes under pressure." })]);
    refresh();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Find the element with the **highest first ionization energy in period 3** and select it.",
      check: (s) => s.prop === "ie" && s.selected === "Ar",
      hint: "Colour by ionization energy and look along the third row: the reddest cell is at the far right, a noble gas." },
    { text: "Show with the bar chart that **atomic radius decreases across period 2**.",
      check: (s) => s.prop === "radius" && s.chart === "period-2",
      hint: "Colour by atomic radius and choose 'Across period 2' for the chart. Li is 128 pm, F only 57 pm." },
    { text: "Find and select the **most electronegative** element.",
      check: (s) => s.prop === "en" && s.selected === "F",
      hint: "Colour by electronegativity: the hottest cell is near the top right (but noble gases have no value)." },
    { text: "Compare a pair that **breaks the ionization-energy trend** (for example N and O, or Be and B).",
      check: (s) => s.prop === "ie" && model.isException(s.a, s.b),
      hint: "Colour by ionization energy, then set A = N and B = O. Oxygen is lower because its paired 2p electron is repelled by its partner." },
    { text: "Show that ionization energy **falls down group 1**.",
      check: (s) => s.prop === "ie" && s.chart === "group-1",
      hint: "Colour by ionization energy and chart 'Down group 1'. The outer electron is further from the nucleus each row down." },
  ],

  quiz(r) {
    const out = [];
    // 1. bigger radius (same group or same period)
    const sameGroup = r.chance(0.5);
    let pair;
    if (sameGroup) { const g = r.pick([1, 2, 13, 14, 15, 16, 17, 18]); const m = model.members(`group-${g}`).filter((s) => BY[s].radius != null); pair = r.sample(m, 2); }
    else { const p = r.pick([2, 3]); pair = r.sample(model.members(`period-${p}`).filter((s) => BY[s].group <= 17), 2); }
    const big = BY[pair[0]].radius > BY[pair[1]].radius ? pair[0] : pair[1], small = big === pair[0] ? pair[1] : pair[0];
    out.push(choiceP(r, { q: `Which atom has the larger atomic radius: ${BY[pair[0]].name} (${pair[0]}) or ${BY[pair[1]].name} (${pair[1]})?`,
      correct: `${BY[big].name} (${big})`, wrong: [`${BY[small].name} (${small})`, "they are exactly the same size"],
      hints: [sameGroup ? "Both are in the same group: which one has more electron shells?" : "Both are in the same period: which one has more protons pulling on the same shell?"],
      steps: [`${big} is ${BY[big].radius} pm and ${small} is ${BY[small].radius} pm, so ${BY[big].name} is larger.`], data: { pair, big } }));
    // 2. highest electronegativity of four
    const pool = ELS.filter((e) => e.en != null && e.Z <= 38);
    let four = [];
    for (let k = 0; k < 20 && four.length < 4; k++) { const e = r.pick(pool); if (!four.some((x) => x.en === e.en)) four.push(e); }
    const top = four.reduce((a, b) => (b.en > a.en ? b : a));
    out.push(choiceP(r, { q: "Which of these elements is the most electronegative?", correct: `${top.name} (${top.sym})`, wrong: four.filter((e) => e !== top).map((e) => `${e.name} (${e.sym})`),
      hints: ["Electronegativity rises toward the top right of the table (excluding noble gases)."],
      steps: [four.map((e) => `${e.sym} ${e.en.toFixed(2)}`).join(", ") + `: the largest is ${top.sym}.`], data: { syms: four.map((e) => e.sym), top: top.sym } }));
    // 3. trend direction
    const tq = r.pick([["atomic radius", "across a period from left to right", "decreases"], ["atomic radius", "down a group", "increases"],
      ["first ionization energy", "across a period from left to right", "increases"], ["first ionization energy", "down a group", "decreases"],
      ["electronegativity", "across a period from left to right", "increases"], ["electronegativity", "down a group", "decreases"]]);
    out.push(choiceP(r, { q: `In general, how does ${tq[0]} change ${tq[1]}?`, correct: tq[2], wrong: ["increases", "decreases", "stays the same"],
      hints: ["Think about the number of shells (down a group) and the number of protons pulling on the same shell (across a period)."],
      steps: [`${tq[0][0].toUpperCase() + tq[0].slice(1)} generally ${tq[2]} ${tq[1]}.`], data: { prop: tq[0], dir: tq[1] } }));
    // 4. exception
    const ex = r.pick([["N", "O"], ["P", "S"]]);
    out.push(choiceP(r, { q: `${BY[ex[1]].name[0].toUpperCase() + BY[ex[1]].name.slice(1)} (${ex[1]}) has a lower first ionization energy than ${BY[ex[0]].name} (${ex[0]}), even though it is further right. Why?`,
      correct: `${ex[1]}'s outermost electron is paired in a p orbital, and repulsion from its partner makes it easier to remove`,
      wrong: [`${ex[1]} has fewer protons than ${ex[0]}`, `${ex[1]} has one more electron shell than ${ex[0]}`, `${ex[0]} is a noble gas`],
      hints: ["Draw the p orbital boxes: N has three single electrons; O has one box with a pair."],
      steps: [`IE: ${ex[0]} ${BY[ex[0]].ie}, ${ex[1]} ${BY[ex[1]].ie} kJ/mol. The paired p electron in ${ex[1]} feels extra repulsion, so less energy removes it.`], data: { ex } }));
    // 5. read and subtract
    const per = r.pick([2, 3, 4]), mem = model.members(`period-${per}`);
    const [x, y] = r.sample(mem, 2), hiS = BY[x].ie > BY[y].ie ? x : y, loS = hiS === x ? y : x, diff = round(BY[hiS].ie - BY[loS].ie, 1);
    out.push(numP({ q: `The first ionization energy of ${loS} is ${BY[loS].ie} kJ/mol and of ${hiS} is ${BY[hiS].ie} kJ/mol. How much more energy (kJ/mol) does it take to remove the first electron from ${hiS}?`,
      value: diff, tol: 0.5, unit: "kJ/mol", hints: ["Subtract the smaller ionization energy from the larger one."], steps: [`$${BY[hiS].ie} - ${BY[loS].ie} = ${fmt(diff, 1)}$ kJ/mol`], data: { hi: hiS, lo: loS } }));
    return out;
  },
};
