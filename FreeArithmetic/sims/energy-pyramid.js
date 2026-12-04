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

/* =========================== energy-pyramid: pure model =========================== */
// Organisms by trophic level. per = kJ per year one individual takes from its level in this model
// (used for the pyramid of numbers); stay = how long (years) energy stays stored as standing biomass
// (used for the pyramid of biomass, at about 20 kJ per gram of dry tissue).
const ORGS = {
  grass: { name: "Grass", level: 1, icon: "🌾", per: 5, stay: 1 },
  algae: { name: "Algae", level: 1, icon: "🟢", per: 0.01, stay: 0.01 },
  oak: { name: "Oak tree", level: 1, icon: "🌳", per: 10000, stay: 50 },
  bush: { name: "Berry bush", level: 1, icon: "🫐", per: 200, stay: 5 },
  grasshopper: { name: "Grasshopper", level: 2, icon: "🦗", per: 1, stay: 0.5 },
  caterpillar: { name: "Caterpillar", level: 2, icon: "🐛", per: 0.5, stay: 0.1 },
  rabbit: { name: "Rabbit", level: 2, icon: "🐇", per: 50, stay: 2 },
  zooplankton: { name: "Zooplankton", level: 2, icon: "🦐", per: 0.002, stay: 0.2 },
  deer: { name: "Deer", level: 2, icon: "🦌", per: 400, stay: 5 },
  frog: { name: "Frog", level: 3, icon: "🐸", per: 2, stay: 2 },
  songbird: { name: "Songbird", level: 3, icon: "🐦", per: 4, stay: 3 },
  shrew: { name: "Shrew", level: 3, icon: "🐭", per: 3, stay: 1 },
  smallfish: { name: "Small fish", level: 3, icon: "🐟", per: 1, stay: 2 },
  spider: { name: "Spider", level: 3, icon: "🕷️", per: 0.2, stay: 1 },
  snake: { name: "Snake", level: 4, icon: "🐍", per: 5, stay: 5 },
  fox: { name: "Fox", level: 4, icon: "🦊", per: 20, stay: 5 },
  owl: { name: "Owl", level: 4, icon: "🦉", per: 6, stay: 8 },
  bigfish: { name: "Large fish", level: 4, icon: "🐠", per: 4, stay: 5 },
  hawk: { name: "Hawk", level: 5, icon: "🦅", per: 1, stay: 10 },
  wolf: { name: "Wolf", level: 5, icon: "🐺", per: 5, stay: 8 },
  shark: { name: "Shark", level: 5, icon: "🦈", per: 2, stay: 20 },
  eagle: { name: "Eagle", level: 5, icon: "🪶", per: 1.5, stay: 15 },
};
const LEVEL_NAMES = ["Producers", "Primary consumers", "Secondary consumers", "Tertiary consumers", "Apex predators"];
const byLevel = (L) => Object.keys(ORGS).filter((k) => ORGS[k].level === L);
const KJ_PER_G = 20;

export const model = {
  ORGS, LEVEL_NAMES, KJ_PER_G, byLevel,
  // Energy reaching trophic level L (1 = producers) with a transfer efficiency of effPct %.
  energyAt: (E0, effPct, L) => E0 * (effPct / 100) ** (L - 1),
  levelEnergies(E0, effPct, n) { const a = []; for (let L = 1; L <= n; L++) a.push(model.energyAt(E0, effPct, L)); return a; },
  // Producer energy needed to give `top` kJ at level L.
  producerNeeded: (top, effPct, L) => top / (effPct / 100) ** (L - 1),
  efficiency: (lower, upper) => (100 * upper) / lower,
  // How many levels get at least minE kJ.
  levelsSupported(E0, effPct, minE) { let n = 0; while (n < 50 && model.energyAt(E0, effPct, n + 1) >= minE - 1e-12) n++; return n; },
  numbersOf: (energies, picks) => energies.map((e, i) => e / ORGS[picks[i]].per),
  biomassOf: (energies, picks) => energies.map((e, i) => (e * ORGS[picks[i]].stay) / KJ_PER_G),
  inverted: (arr) => arr.some((v, i) => i > 0 && arr[i - 1] > 0 && v > arr[i - 1] * (1 + 1e-9)),
  // Remove trophic level `removed` (1-based, 0 = none): everything from that level up loses its food.
  afterRemoval: (energies, removed) => energies.map((e, i) => (removed > 0 && i >= removed - 1 ? 0 : e)),
  initialState: () => ({ E0: 5000, eff: 10, n: 3, picks: ["grass", "grasshopper", "frog", "snake", "hawk"], removed: 0, view: "energy", linear: false }),
  snapshot(S) {
    const picks = S.picks.slice(0, S.n);
    const full = model.levelEnergies(S.E0, S.eff, S.n);
    const energies = model.afterRemoval(full, S.removed);
    const numbers = model.numbersOf(energies, picks), biomass = model.biomassOf(energies, picks);
    const fullNumbers = model.numbersOf(full, picks), fullBiomass = model.biomassOf(full, picks);
    return {
      E0: S.E0, eff: S.eff, n: S.n, picks, removed: S.removed, view: S.view,
      energies, top: energies[S.n - 1], lost: full.slice(0, -1).map((e, i) => e - full[i + 1]),
      numbers, biomass,
      numbersInverted: model.inverted(fullNumbers), biomassInverted: model.inverted(fullBiomass),
      levelsOver1kJ: model.levelsSupported(S.E0, S.eff, 1),
    };
  },
};

/* =========================== energy-pyramid: sim =========================== */
const ID = "energy-pyramid";
const COLORS = ["#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#7c3aed"];
const big = (x) => { if (!Number.isFinite(x)) return "—"; if (x === 0) return "0"; const a = Math.abs(x); if (a >= 1e6) return fmt(x / 1e6, 2) + " million"; if (a >= 1000) return Math.round(x).toLocaleString("en-US"); if (a >= 1) return fmt(x, 2); return fmt(x, a >= 0.01 ? 3 : 5); };

export default {
  id: ID,
  title: "Energy pyramid",
  area: "science",
  category: "life",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🔺",
  desc: "Stack organisms into a 3-5 level food chain, set the sunlight energy and transfer efficiency, and compare pyramids of energy, biomass and numbers.",
  topics: ["energy pyramid", "trophic levels", "10% rule", "food chains", "producers and consumers", "pyramid of numbers", "pyramid of biomass", "energy transfer", "ecosystems"],
  lesson: `# What to try
Pick an organism for each **trophic level**: producers at the bottom, then primary, secondary and tertiary consumers and an apex predator. Use the **Levels** control to build a chain of 3, 4 or 5 links. Set how much energy the producers capture from sunlight and the **transfer efficiency** (how much of one level's energy ends up stored in the next).

Switch the picture between the **energy**, **biomass** and **numbers** pyramids. Try an **oak tree** with **caterpillars** and look at the numbers pyramid: one huge tree feeds thousands of insects, so that pyramid stands on its point. Then use **Remove a level** to see what happens to the levels above when one link disappears.

# The science
Each level keeps only a small share of the energy it eats, usually about **10%**. The rest is used for moving, keeping warm and other life processes, and leaves as heat, or is never eaten or digested. So the energy at level $L$ is
$E_L = E_1 \\times \\left(\\dfrac{e}{100}\\right)^{L-1}$
where $E_1$ is the producer energy and $e$ the efficiency in percent. With $10\\,000$ kJ and 10%: $10\\,000 \\to 1000 \\to 100 \\to 10 \\to 1$ kJ. Working backwards, 1 kJ of a level-3 predator needs $1 \\div 0.1^2 = 100$ kJ of producers.

Because the energy shrinks so fast, a fifth or sixth level would have too little to support a population, which is why food chains rarely have more than 4 or 5 links. Energy pyramids are always upright, but pyramids of **numbers** (one tree, many insects) and sometimes **biomass** (fast-growing algae eaten quickly by plankton) can be inverted.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-chain{display:grid;gap:6px}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();

    const view = K.canvas({ aspect: 0.62, minH: 260, maxH: 560, label: "Energy pyramid with one bar per trophic level", draw: () => draw() });

    function series(st) {
      if (S.view === "numbers") return { vals: st.numbers, unit: "individuals", fmtv: (v) => big(v) + (v > 0 && v < 1 ? " (less than one!)" : "") };
      if (S.view === "biomass") return { vals: st.biomass, unit: "g dry mass", fmtv: (v) => big(v) + " g" };
      return { vals: st.energies, unit: "kJ", fmtv: (v) => big(v) + " kJ" };
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), st = model.snapshot(S);
      g.clearRect(0, 0, w, hh);
      const { vals, fmtv } = series(st);
      const pos = vals.filter((v) => v > 0);
      const mx = pos.length ? Math.max(...pos) : 1, mn = pos.length ? Math.min(...pos) : 1;
      const lo = Math.log10(mn) - 0.6, hi = Math.log10(mx);
      const top = 34, bottom = hh - 12, rowH = (bottom - top) / S.n, maxW = w * 0.62, minW = 26, cx = w * 0.42;
      label(g, `${S.view === "energy" ? "Energy" : S.view === "biomass" ? "Biomass" : "Numbers"} pyramid${S.linear ? " (true-scale widths)" : " (log-scale widths)"}`, 10, 20, c.muted, 13);
      for (let i = 0; i < S.n; i++) {
        const v = vals[i], y = bottom - (i + 1) * rowH + 3, bh = rowH - 6;
        let bw;
        if (v <= 0) bw = minW;
        else if (S.linear) bw = Math.max(3, maxW * v / mx);
        else bw = minW + (maxW - minW) * (hi - lo > 1e-9 ? (Math.log10(v) - lo) / (hi - lo) : 1);
        const x = cx - bw / 2;
        if (v <= 0) {
          g.strokeStyle = c.muted; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.strokeRect(x, y, bw, bh); g.setLineDash([]);
        } else {
          g.fillStyle = COLORS[i]; g.globalAlpha = 0.85; g.fillRect(x, y, bw, bh); g.globalAlpha = 1;
        }
        const o = ORGS[st.picks[i]];
        const fs = Math.max(11, Math.min(15, bh * 0.38));
        label(g, `${o.icon} ${o.name}`, cx + maxW / 2 + 12, y + bh * 0.42, c.text, fs, "left", "middle");
        label(g, v <= 0 && S.removed && i >= S.removed - 1 ? (i === S.removed - 1 ? "removed" : "0 — no food") : fmtv(v), cx + maxW / 2 + 12, y + bh * 0.42 + fs + 2, v <= 0 ? "#dc2626" : c.muted, fs - 1, "left", "middle");
        label(g, `L${i + 1}`, Math.max(14, x - 8), y + bh / 2, c.muted, 12, "right", "middle");
      }
      if (S.view === "numbers" && st.numbersInverted) label(g, "Inverted! A level has more individuals than the one below.", w / 2, hh - 2, "#dc2626", 12, "center", "bottom");
      if (S.view === "biomass" && st.biomassInverted) label(g, "Inverted biomass: producers are eaten as fast as they grow.", w / 2, hh - 2, "#dc2626", 12, "center", "bottom");
    }

    const out = K.readouts([["top", "Energy at top level"], ["pct", "Top ÷ producers"], ["lost", "Lost as heat etc. (L1→L2)"], ["sup", "Levels with ≥ 1 kJ"]]);
    const effect = h("p", { class: K.P + "note", "aria-live": "polite" });
    function update() {
      const st = model.snapshot(S);
      out.set("top", big(st.top) + " kJ");
      out.set("pct", fmt((100 * st.top) / st.E0, 6) + "%");
      out.set("lost", big(st.lost[0]) + " kJ");
      out.set("sup", String(st.levelsOver1kJ));
      let t = "";
      if (S.removed === 1) t = "Without producers no energy enters the chain: every consumer level starves.";
      else if (S.removed > 1) {
        const below = ORGS[st.picks[S.removed - 2]].name, gone = ORGS[st.picks[S.removed - 1]].name;
        t = `${gone} removed: the levels above it lose their food, while ${below.toLowerCase()} numbers would boom with no predator, then crash as they overeat their own food.`;
      } else t = `Each step keeps ${S.eff}% of the energy; ${100 - S.eff}% is used for life processes and lost as heat, or never eaten.`;
      effect.textContent = t;
      draw();
    }

    const E0S = K.slider({ label: "Energy captured by producers", min: 100, max: 20000, step: 100, value: S.E0, fmt: (v) => v.toLocaleString("en-US") + " kJ", onInput: (v) => { S.E0 = v; update(); } });
    const effS = K.slider({ label: "Transfer efficiency", min: 5, max: 20, step: 1, value: S.eff, fmt: (v) => v + "%", onInput: (v) => { S.eff = v; update(); } });
    const nSel = K.select({ label: "Levels in the chain", options: [["3", "3 levels"], ["4", "4 levels"], ["5", "5 levels"]], value: String(S.n), onChange: (v) => { S.n = Number(v); if (S.removed > S.n) { S.removed = 0; remSel.set("0"); } refreshRemove(); refreshPickers(); update(); } });
    const pickers = [1, 2, 3, 4, 5].map((L) => K.select({ label: `L${L}: ${LEVEL_NAMES[L - 1]}`, options: byLevel(L).map((k) => [k, `${ORGS[k].icon} ${ORGS[k].name}`]), value: S.picks[L - 1], onChange: (v) => { S.picks[L - 1] = v; update(); } }));
    // A level-L slot can hold any organism of level L; for a 3-level chain, level 3 is the top.
    function refreshPickers() { pickers.forEach((p, i) => { p.el.style.display = i < S.n ? "" : "none"; }); }
    const remSel = K.select({ label: "Remove a level", options: [["0", "Keep every level"]], value: "0", onChange: (v) => { S.removed = Number(v); update(); } });
    function refreshRemove() {
      const sel = remSel.input, cur = String(S.removed);
      sel.textContent = "";
      sel.append(h("option", { value: "0", text: "Keep every level" }));
      for (let L = 1; L <= S.n; L++) sel.append(h("option", { value: String(L), text: `Remove L${L} (${LEVEL_NAMES[L - 1].toLowerCase()})` }));
      sel.value = cur;
    }
    const viewBtns = [["energy", "Energy"], ["biomass", "Biomass"], ["numbers", "Numbers"]].map(([v, t]) => K.button(t, () => { S.view = v; viewBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v))); update(); K.changed(); }, { "data-v": v, "aria-pressed": String(v === S.view) }));
    const linT = K.toggle({ label: "True-scale bar widths", checked: false, onChange: (v) => { S.linear = v; update(); } });
    const oakBtn = K.button("Example: one oak tree", () => {
      S.picks[0] = "oak"; S.picks[1] = "caterpillar"; S.picks[2] = "songbird"; S.view = "numbers"; S.removed = 0;
      pickers[0].set("oak"); pickers[1].set("caterpillar"); pickers[2].set("songbird"); remSel.set("0");
      viewBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === "numbers")));
      update(); K.changed();
    });
    const resetBtn = K.button("Reset", () => {
      Object.assign(S, model.initialState());
      E0S.set(S.E0); effS.set(S.eff); nSel.set(String(S.n)); pickers.forEach((p, i) => p.set(S.picks[i])); linT.set(false);
      viewBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === "energy")));
      refreshRemove(); refreshPickers(); update(); K.changed();
    });

    K.layout(
      [view.el, h("div", { class: K.P + "btns", role: "group", "aria-label": "Pyramid type" }, viewBtns), h("div", { class: K.P + "btns" }, oakBtn, resetBtn), effect],
      [K.heading("Energy"), E0S.el, effS.el, K.heading("Food chain"), nSel.el, h("div", { class: K.P + "chain" }, pickers.map((p) => p.el)), remSel.el, linT.el, out.el,
        h("p", { class: K.P + "note", text: "Numbers and biomass use typical sizes in this model, so treat them as estimates. Energy is per year." })]
    );
    refreshRemove(); refreshPickers(); update();
    return {
      destroy() { K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Start with **10,000 kJ** of producer energy at **10%** efficiency and get exactly **10 kJ** to level 4.",
      check: (s) => s.E0 === 10000 && s.eff === 10 && s.n >= 4 && s.removed === 0 && Math.abs(s.energies[3] - 10) < 1e-6,
      hint: "Set the energy slider to 10,000 kJ and build at least 4 levels: $10\\,000 \\times 0.1^3 = 10$ kJ." },
    { text: "Build a full **5-level** chain whose apex predators get **less than 1 kJ**. Could a sixth level survive?",
      check: (s) => s.n === 5 && s.removed === 0 && s.top < 1,
      hint: "At 10% the fifth level gets $E_1 \\div 10\\,000$. Lower the efficiency or the sunlight energy." },
    { text: "Find how much producer energy supports **1 kJ** of top predator at **level 3** (at 10%). Set it on the slider.",
      check: (s) => s.n === 3 && s.eff === 10 && s.removed === 0 && Math.abs(s.top - 1) < 1e-6,
      hint: "Work backwards: $1 \\div 0.1 \\div 0.1 = 100$ kJ." },
    { text: "Make an **inverted pyramid of numbers**, where a level has more individuals than the level below it.",
      check: (s) => s.numbersInverted,
      hint: "Try one big producer that feeds lots of small consumers, such as an oak tree with caterpillars." },
    { text: "**Remove the primary consumers** from a chain of 3 or more levels and see what happens to the levels above.",
      check: (s) => s.removed === 2 && s.n >= 3,
      hint: "Use the **Remove a level** menu and choose L2." },
  ],

  quiz(r) {
    const out = [];
    // 1. energy at a level
    const E0 = r.pick([1000, 2000, 5000, 10000, 20000, 50000]), eff = r.pick([10, 10, 5, 20]), L = r.int(2, 4);
    const v1 = model.energyAt(E0, eff, L);
    out.push(numP({
      q: `Producers in a meadow store ${E0.toLocaleString("en-US")} kJ of energy. If ${eff}% of the energy passes from each level to the next, how much energy reaches trophic level ${L} (${LEVEL_NAMES[L - 1].toLowerCase()})?`,
      value: round(v1, 6), tol: Math.max(1e-6, v1 * 0.001), unit: "kJ",
      hints: [`Each step multiplies the energy by ${eff / 100}.`, `Level ${L} is ${L - 1} step${L > 2 ? "s" : ""} above the producers.`],
      steps: [`$E = ${E0} \\times ${eff / 100}^{${L - 1}} = ${fmt(v1, 6)}$ kJ`],
      data: { E0, eff, L },
    }));
    // 2. producer energy needed
    const top = r.pick([1, 2, 5, 10, 20]), L2 = r.int(3, 4);
    const v2 = model.producerNeeded(top, 10, L2);
    out.push(numP({
      q: `A top predator at trophic level ${L2} needs ${top} kJ of energy. Using the 10% rule, how much energy must the producers capture?`,
      value: round(v2, 6), tol: 0.5, unit: "kJ",
      hints: ["Work backwards: each level down needs 10 times as much energy.", `There are ${L2 - 1} steps between the producers and level ${L2}.`],
      steps: [`$${top} \\times 10^{${L2 - 1}} = ${fmt(v2, 2)}$ kJ`],
      data: { top, L: L2, eff: 10 },
    }));
    // 3. efficiency from two levels
    const e3 = r.pick([5, 8, 10, 12, 15, 20]), low = r.pick([2000, 4000, 5000, 10000]), up = (low * e3) / 100;
    out.push(numP({
      q: `Grasses store ${low.toLocaleString("en-US")} kJ and the rabbits that eat them store ${fmt(up, 2)} kJ. What is the energy transfer efficiency, in percent?`,
      value: e3, tol: 0.01, unit: "%",
      hints: ["Efficiency = energy in the higher level ÷ energy in the lower level × 100."],
      steps: [`$\\dfrac{${fmt(up, 2)}}{${low}} \\times 100 = ${e3}$%`],
      data: { lower: low, upper: up },
    }));
    // 4. conceptual
    if (r.int(0, 1) === 0) {
      out.push(choiceP(r, { q: "Why do food chains rarely have more than four or five levels?",
        correct: "So little energy is left at the top that it cannot support another population",
        wrong: ["Predators at the top are too big to hunt", "Producers cannot make enough oxygen", "Energy increases at each level until it overflows"],
        hints: ["About 90% of the energy is lost at every step."], steps: ["After four or five steps only a tiny fraction (0.01% or less) of the producers' energy remains, too little to feed another level."], data: { variant: "levels" } }));
    } else {
      out.push(choiceP(r, { q: "Most of the energy that a rabbit eats does NOT end up in a fox that eats the rabbit. Where does most of it go?",
        correct: "It is used for the rabbit's life processes and lost as heat",
        wrong: ["It is stored as extra fat in the fox", "It is turned back into sunlight", "It is passed back down to the grass"],
        hints: ["Think about what living things use energy for: moving, breathing, staying warm."], steps: ["Respiration powers movement, growth and body heat, so most energy leaves the chain as heat or in waste that is never eaten."], data: { variant: "loss" } }));
    }
    // 5. inverted numbers pyramid
    out.push(choiceP(r, { q: "Which food chain is most likely to give an **inverted** pyramid of numbers?",
      correct: "One oak tree → thousands of caterpillars → a few songbirds",
      wrong: ["Grass → grasshoppers → frogs", "Algae → zooplankton → small fish", "Grass → rabbits → foxes"],
      hints: ["Inverted means a level has more individuals than the level below it."], steps: ["A single large tree can feed thousands of small insects, so the second bar is wider than the first."], data: { variant: "inverted" } }));
    return out;
  },
};
