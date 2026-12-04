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

/* =========================== exoplanets: pure model =========================== */
const R_SUN_IN_EARTH = 109;   // the Sun's radius is about 109 Earth radii
const AU_IN_RSUN = 215;       // 1 AU is about 215 solar radii
const YEAR_DAYS = 365.25;

// Fraction of a uniform stellar disc (radius 1) covered by a planet disc of radius k at centre distance z.
function overlap(z, k) {
  z = Math.abs(z);
  if (k <= 0 || z >= 1 + k) return 0;
  if (z <= k - 1) return 1;
  if (z <= 1 - k) return k * k;
  const k0 = Math.acos(clamp((z * z + k * k - 1) / (2 * z * k), -1, 1));
  const k1 = Math.acos(clamp((z * z + 1 - k * k) / (2 * z), -1, 1));
  const sq = Math.sqrt(Math.max(0, (4 * z * z - (1 + z * z - k * k) ** 2) / 4));
  return (k * k * k0 + k1 - sq) / Math.PI;
}
// Tiny seeded generator for the mystery stars (mulberry32).
function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(rnd) { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export const model = {
  R_SUN_IN_EARTH, AU_IN_RSUN, YEAR_DAYS, overlap,
  // Transit depth for a full transit: (Rp / Rs)^2 with Rp in Earth radii and Rs in solar radii.
  depth: (rpEarth, rsSun) => (rpEarth / (rsSun * R_SUN_IN_EARTH)) ** 2,
  radiusFromDepth: (depth, rsSun) => Math.sqrt(depth) * rsSun * R_SUN_IN_EARTH,
  // Kepler's third law in solar units: a^3 = M P^2 (a in AU, P in years, M in solar masses).
  semiMajorAU: (Pdays, M) => Math.cbrt(M * (Pdays / YEAR_DAYS) ** 2),
  periodDays: (aAU, M) => YEAR_DAYS * Math.sqrt(aAU ** 3 / M),
  luminosity: (M) => M ** 3.5,                     // main-sequence mass–luminosity rule
  habitableZone: (L) => ({ inner: Math.sqrt(L / 1.1), outer: Math.sqrt(L / 0.53) }),
  impact: (aAU, rsSun, incDeg) => ((aAU * AU_IN_RSUN) / rsSun) * Math.cos((incDeg * Math.PI) / 180),
  transitType(b, k) { return b <= 1 - k ? "full" : b < 1 + k ? "grazing" : "none"; },
  // Total transit duration in hours (0 if no transit).
  durationHours(Pdays, aRs, b, k, incDeg) {
    if (b >= 1 + k) return 0;
    const s = Math.sqrt((1 + k) ** 2 - b * b) / (aRs * Math.sin((incDeg * Math.PI) / 180));
    return (Pdays / Math.PI) * Math.asin(Math.min(1, s)) * 24;
  },
  // Relative brightness at time t (days) for a circular orbit, mid-transit at t0.
  flux(t, P) {
    const ph = 2 * Math.PI * ((t - P.t0) / P.P);
    if (Math.cos(ph) <= 0) return 1;  // planet behind the star
    const i = (P.inc * Math.PI) / 180;
    const z = P.aRs * Math.sqrt(Math.sin(ph) ** 2 + (Math.cos(i) * Math.cos(ph)) ** 2);
    return 1 - overlap(z, P.k);
  },
  // Lowest flux inside [ta, tb], used so that short transits are never skipped between samples.
  minFlux(ta, tb, P) {
    const n0 = Math.ceil((ta - P.t0) / P.P - 0.5), n1 = Math.floor((tb - P.t0) / P.P + 0.5);
    let m = Math.min(model.flux(ta, P), model.flux(tb, P));
    for (let n = n0; n <= n1; n++) { const tc = clamp(P.t0 + n * P.P, ta, tb); m = Math.min(m, model.flux(tc, P)); }
    return m;
  },
  // Period from marked dip times: total span divided by the whole number of orbits it contains.
  periodFromMarks(marks) {
    if (marks.length < 2) return null;
    const s = marks.slice().sort((a, b) => a - b);
    let g = Infinity;
    for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] > 1e-6) g = Math.min(g, s[i] - s[i - 1]);
    if (!Number.isFinite(g)) return null;
    const span = s[s.length - 1] - s[0];
    return span / Math.max(1, Math.round(span / g));
  },
  planet(st) {
    const aAU = model.semiMajorAU(st.P, st.ms), aRs = (aAU * AU_IN_RSUN) / st.rs, k = st.rp / (st.rs * R_SUN_IN_EARTH);
    const b = model.impact(aAU, st.rs, st.inc);
    return { P: st.P, t0: st.t0 == null ? st.P / 2 : st.t0, inc: st.inc, aAU, aRs, k, b };
  },
  mystery(n) {
    const rnd = rng32(9001 + n * 7919);
    const rs = 0.6 + 0.6 * rnd(), ms = clamp(rs, 0.5, 1.2), rp = 6 + 8 * rnd(), P = 3.5 + 11 * rnd();
    const m = { n, rs: round(rs, 2), ms: round(ms, 2), rp: round(rp, 1), P: round(P, 2), inc: 90, t0: round(0.5 + rnd() * P * 0.8, 2), window: 60, noise: 0.001 };
    const pts = [], N = 1800, pl = model.planet(m);
    const rn = rng32(424242 + n);
    for (let j = 0; j < N; j++) { const t = (m.window * j) / (N - 1); pts.push([t, model.flux(t, pl) + m.noise * gauss(rn)]); }
    m.points = pts;
    return m;
  },
  initialState: () => ({ rp: 1, rs: 1, ms: 1, P: 10, inc: 90, mystery: false, mysteryN: 0, marks: [] }),
  snapshot(S) {
    const pl = model.planet(S), L = model.luminosity(S.ms), hz = model.habitableZone(L);
    const type = model.transitType(pl.b, pl.k);
    const dep = type === "none" ? 0 : model.overlap(pl.b, pl.k);
    const res = {
      rp: S.rp, rs: S.rs, ms: S.ms, P: S.P, inc: S.inc, aAU: pl.aAU, aRs: pl.aRs, k: pl.k, b: pl.b,
      transit: type, depth: dep, depthPpm: dep * 1e6, fullDepth: model.depth(S.rp, S.rs), durationH: model.durationHours(S.P, pl.aRs, pl.b, pl.k, S.inc),
      L, hzInner: hz.inner, hzOuter: hz.outer, inHZ: pl.aAU >= hz.inner && pl.aAU <= hz.outer,
      mystery: !!S.mystery, marks: S.marks.length, measuredP: model.periodFromMarks(S.marks), periodOK: false,
    };
    if (S.mystery) {
      const m = model.mystery(S.mysteryN);
      res.mysteryP = m.P;
      res.periodOK = res.measuredP != null && Math.abs(res.measuredP - m.P) / m.P < 0.03;
    }
    return res;
  },
};

/* =========================== exoplanets: sim =========================== */
const ID = "exoplanets";

export default {
  id: ID,
  title: "Exoplanet transit hunter",
  area: "science",
  category: "space",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🔭",
  desc: "Send a planet across its star, watch the light curve dip, measure the period and hunt for hidden planets in noisy data.",
  topics: ["exoplanets", "transit method", "light curve", "habitable zone", "kepler's third law", "planets around other stars", "orbital period", "transit depth"],
  lesson: `# What to try
A planet orbits a distant star. When it passes in front, it blocks a little starlight and the **light curve** (brightness against time) dips. Change the **planet's size**, the **star's size and mass**, the **orbital period** and the **inclination** (90° means we see the orbit exactly edge-on). Make a dip of 1%, then tilt the orbit until the planet only clips the edge of the star (a **grazing** transit) or misses it completely.

Switch on **Mystery star** to get real-looking noisy data. Click (or use the marker slider and **Add mark**) at the middle of each dip; the lab works out the period from your marks.

# The science
The fraction of light blocked is the **transit depth**:
$\\delta = \\left(\\dfrac{R_p}{R_s}\\right)^{2}$
The Sun is about 109 times wider than Earth, so Earth crossing the Sun blocks $(1/109)^2 \\approx 84$ parts per million, while Jupiter (about 11.2 Earth radii) blocks about 1%. Small planets are hard to find!

The time between dips is the **orbital period** $P$. **Kepler's third law** then gives the orbit size: $a^{3} = M P^{2}$ with $a$ in AU, $P$ in years and $M$ in solar masses. The **habitable zone** is the range of distances where a planet could keep liquid water; it scales with the square root of the star's luminosity (about 0.95-1.37 AU for the Sun). We only see transits when the orbit is lined up almost edge-on: the **impact parameter** $b = \\dfrac{a}{R_s}\\cos i$ must be less than about 1.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    let tNow = 0, myst = null, markT = 0;

    const view = K.canvas({ aspect: 0.42, minH: 190, maxH: 380, label: "Side view of a planet crossing in front of its star, not to scale", draw: () => draw() });
    const lc = K.canvas({ aspect: 0.36, minH: 170, maxH: 320, label: "Light curve: star brightness against time", draw: () => drawCurve() });

    const cur = () => (S.mystery ? myst : null);
    function planetNow() { const m = cur(); return m ? model.planet(m) : model.planet(S); }
    function windowDays() { const m = cur(); return m ? m.window : clamp(Math.max(3.4 * S.P, 4), 4, 1600); }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const m = cur(), pl = planetNow(), rs = m ? m.rs : S.rs;
      const R = clamp(28 * Math.sqrt(rs) + 10, 16, hh * 0.36), cx = w * 0.42, cy = hh / 2;
      const gr = g.createRadialGradient(cx, cy, R * 0.1, cx, cy, R);
      gr.addColorStop(0, "#fff7cc"); gr.addColorStop(1, rs < 0.7 ? "#f97316" : "#facc15");
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fill();
      // orbit drawn as a squashed ellipse (not to scale)
      const rx = Math.min(w * 0.36, cx - 10), ry = clamp(pl.b * R, 0, hh * 0.45);
      const ph = 2 * Math.PI * ((tNow - pl.t0) / pl.P);
      const px = cx + rx * Math.sin(ph), py = cy + ry * Math.cos(ph) * (pl.b >= 0 ? 1 : -1);
      const pr = Math.max(2.5, pl.k * R);
      const front = Math.cos(ph) > 0;
      g.strokeStyle = c.muted; g.lineWidth = 1; g.setLineDash([4, 5]);
      g.beginPath(); g.ellipse(cx, cy, rx, Math.max(0.5, ry), 0, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
      if (!front) { g.fillStyle = "#475569"; g.beginPath(); g.arc(px, py, pr, 0, 2 * Math.PI); g.fill(); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fill(); }
      else { g.fillStyle = "#1e293b"; g.strokeStyle = "#93c5fd"; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, pr, 0, 2 * Math.PI); g.fill(); g.stroke(); }
      label(g, m ? "Mystery star (planet hidden in the data)" : "Side view (sizes and distances not to scale)", 10, 18, c.muted, 12);
      // top-down inset with habitable zone
      if (!m) {
        const st = model.snapshot(S), box = Math.min(130, hh * 0.8), ox = w - box / 2 - 10, oy = hh / 2;
        const sc = (box / 2 - 6) / Math.max(st.aAU, st.hzOuter) / 1.05;
        g.fillStyle = "rgba(34,197,94,0.25)"; g.beginPath(); g.arc(ox, oy, st.hzOuter * sc, 0, 2 * Math.PI); g.arc(ox, oy, st.hzInner * sc, 0, 2 * Math.PI, true); g.fill();
        g.strokeStyle = c.line; g.strokeRect(ox - box / 2, oy - box / 2, box, box);
        g.strokeStyle = c.accent; g.lineWidth = 1.5; g.beginPath(); g.arc(ox, oy, st.aAU * sc, 0, 2 * Math.PI); g.stroke();
        g.fillStyle = "#facc15"; g.beginPath(); g.arc(ox, oy, 3, 0, 2 * Math.PI); g.fill();
        g.fillStyle = c.accent; g.beginPath(); g.arc(ox + st.aAU * sc * Math.sin(ph), oy + st.aAU * sc * Math.cos(ph), 3.5, 0, 2 * Math.PI); g.fill();
        label(g, "top view · green = habitable zone", ox, oy + box / 2 + 12, c.muted, 10, "center");
      }
    }

    function drawCurve() {
      const g = lc.g, w = lc.w, hh = lc.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const L = 58, R = w - 10, T = 12, B = hh - 26, W = windowDays(), m = cur(), pl = planetNow();
      let lo;
      if (m) lo = 1 - Math.max(model.depth(m.rp, m.rs) * 1.4, m.noise * 5);
      else { const d = Math.max(model.overlap(pl.b, pl.k), 50e-6); lo = 1 - d * 1.35; }
      const hi = 1 + (1 - lo) * 0.25;
      const px = (t) => L + (R - L) * t / W, py = (f) => B - (B - T) * (f - lo) / (hi - lo);
      g.strokeStyle = c.text; g.lineWidth = 1.2; g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
      const ppm = (1 - lo) * 1e6;
      label(g, "100%", L - 4, py(1), c.muted, 10, "right", "middle");
      label(g, ppm >= 10000 ? `−${fmt(ppm / 1e4, 2)}%` : `−${fmt(ppm, 0)} ppm`, L - 4, py(lo), c.muted, 10, "right", "middle");
      label(g, "0 d", L, hh - 6, c.muted, 10, "left", "bottom");
      label(g, `${fmt(W, 1)} days`, R, hh - 6, c.muted, 10, "right", "bottom");
      if (m) {
        g.fillStyle = c.accent;
        for (const [t, f] of m.points) { if (f < lo || f > hi) continue; g.fillRect(px(t) - 1, py(f) - 1, 2, 2); }
      } else {
        g.strokeStyle = c.accent; g.lineWidth = 2; g.beginPath();
        const N = Math.max(100, Math.round(R - L));
        for (let j = 0; j <= N; j++) { const ta = (W * j) / N, tb = (W * (j + 1)) / N; const f = model.minFlux(ta, tb, pl); j ? g.lineTo(px(ta), py(f)) : g.moveTo(px(ta), py(f)); }
        g.stroke();
      }
      for (const t of S.marks) { g.strokeStyle = "#dc2626"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px(t), T); g.lineTo(px(t), B); g.stroke(); }
      g.strokeStyle = c.muted; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(px(markT), T); g.lineTo(px(markT), B); g.stroke(); g.setLineDash([]);
      const tn = ((tNow % W) + W) % W;
      g.fillStyle = c.text; g.beginPath(); g.arc(px(tn), B + 6, 3, 0, 2 * Math.PI); g.fill();
    }

    const out = K.readouts([["dep", "Transit depth"], ["type", "Transit"], ["a", "Orbit size (Kepler)"], ["dur", "Transit lasts"], ["hz", "Habitable zone"], ["mp", "Period from marks"]]);
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    function update() {
      const st = model.snapshot(S);
      if (S.mystery) {
        out.set("dep", "measure it!"); out.set("type", "hidden"); out.set("a", "—"); out.set("dur", "—"); out.set("hz", "—");
      } else {
        out.set("dep", st.depthPpm >= 10000 ? fmt(st.depth * 100, 3) + "%" : fmt(st.depthPpm, 0) + " ppm");
        out.set("type", st.transit === "full" ? "full transit" : st.transit === "grazing" ? "grazing" : "no transit");
        out.set("a", fmt(st.aAU, 3) + " AU");
        out.set("dur", st.durationH ? fmt(st.durationH, 1) + " h" : "—");
        out.set("hz", `${fmt(st.hzInner, 2)}-${fmt(st.hzOuter, 2)} AU${st.inHZ ? " ✓" : ""}`);
      }
      out.set("mp", st.measuredP == null ? "mark 2+ dips" : fmt(st.measuredP, 2) + " d");
      markS.input.max = String(windowDays());
      draw(); drawCurve();
    }

    const loop = K.loop((dt) => { const pl = planetNow(); tNow += dt * pl.P / 6; draw(); drawCurve(); });

    const rpS = K.slider({ label: "Planet radius", min: 0.5, max: 25, step: 0.1, value: S.rp, fmt: (v) => `${fmt(v, 1)} Earth radii`, onInput: (v) => { S.rp = v; update(); } });
    const rsS = K.slider({ label: "Star radius", min: 0.1, max: 3, step: 0.05, value: S.rs, fmt: (v) => `${fmt(v, 2)} Sun radii`, onInput: (v) => { S.rs = v; update(); } });
    const msS = K.slider({ label: "Star mass", min: 0.1, max: 2, step: 0.05, value: S.ms, fmt: (v) => `${fmt(v, 2)} Sun masses`, onInput: (v) => { S.ms = v; update(); } });
    const pS = K.slider({ label: "Orbital period", min: 1, max: 500, step: 0.5, value: S.P, fmt: (v) => `${fmt(v, 1)} days`, onInput: (v) => { S.P = v; S.marks = []; update(); } });
    const iS = K.slider({ label: "Inclination", min: 80, max: 90, step: 0.01, value: S.inc, fmt: (v) => `${fmt(v, 2)}°`, onInput: (v) => { S.inc = v; update(); } });
    const markS = K.slider({ label: "Marker time", min: 0, max: 40, step: 0.01, value: 0, fmt: (v) => `${fmt(v, 2)} d`, onInput: (v) => { markT = v; drawCurve(); } });
    const addMark = K.button("Add mark", () => { S.marks.push(markT); update(); K.changed(); });
    const clearMarks = K.button("Clear marks", () => { S.marks = []; update(); K.changed(); });
    const mystT = K.toggle({ label: "Mystery star (noisy data)", onChange: (on) => {
      S.mystery = on; S.marks = [];
      if (on) { myst = model.mystery(S.mysteryN); msg.textContent = "Find the dips, mark each one, and read the period."; }
      else { myst = null; msg.textContent = ""; }
      [rpS, rsS, msS, pS, iS].forEach((s) => { s.input.disabled = on; });
      update();
    } });
    const newMyst = K.button("New mystery star", () => { S.mysteryN++; S.marks = []; if (S.mystery) myst = model.mystery(S.mysteryN); update(); K.changed(); });
    const reveal = K.button("Reveal answer", () => { if (!myst) { msg.textContent = "Turn on Mystery star first."; return; } const pl = model.planet(myst); msg.textContent = `Period ${fmt(myst.P, 2)} days, depth ${fmt(pl.k * pl.k * 100, 2)}%, planet ${fmt(myst.rp, 1)} Earth radii around a ${fmt(myst.rs, 2)} Sun-radius star.`; });
    const presets = [["Earth & Sun", { rp: 1, rs: 1, ms: 1, P: 365, inc: 90 }], ["Jupiter & Sun", { rp: 11.2, rs: 1, ms: 1, P: 400, inc: 90 }], ["Hot Jupiter", { rp: 13, rs: 1.1, ms: 1.1, P: 3.5, inc: 88 }]].map(([t, v]) => K.button(t, () => {
      if (S.mystery) return;
      Object.assign(S, v); S.marks = []; rpS.set(S.rp); rsS.set(S.rs); msS.set(S.ms); pS.set(S.P); iS.set(S.inc); update(); K.changed();
    }));

    // Click the light curve to mark a dip.
    K.pointer(lc.cv, {
      down(x) { const L = 58, R = lc.w - 10; if (x < L || x > R) return false; markT = clamp(((x - L) / (R - L)) * windowDays(), 0, windowDays()); markS.set(round(markT, 2)); S.marks.push(markT); update(); K.changed(); return false; },
    });

    K.layout(
      [view.el, lc.el, h("div", { class: K.P + "btns" }, presets), h("div", { class: K.P + "btns" }, addMark, clearMarks), markS.el, msg],
      [K.heading("Planet & star"), rpS.el, rsS.el, msS.el, pS.el, iS.el, K.heading("Hunt"), mystT.el, h("div", { class: K.P + "btns" }, newMyst, reveal), out.el,
        h("p", { class: K.P + "note", text: "Click the middle of each dip on the light curve (or move the marker and press Add mark)." })]
    );
    if (K.reduced) tNow = planetNow().t0;
    update();
    if (!K.reduced) loop.start();
    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Make a planet that dims its star by **1%** in a full transit (within 0.05%).",
      check: (s) => !s.mystery && s.transit === "full" && Math.abs(s.depth - 0.01) <= 0.0005,
      hint: "You need $R_p / R_s = 0.1$. Around a Sun-sized star that is about 10.9 Earth radii, close to Jupiter's size." },
    { text: "Turn on **Mystery star** and find the planet's **period** from the light curve (within 3%) by marking at least two dips.",
      check: (s) => s.mystery && s.marks >= 2 && s.periodOK,
      hint: "Click the centre of every dip you can see, including two neighbouring ones. The lab finds the shortest gap and averages over the whole span." },
    { text: "Put a planet in its star's **habitable zone**.",
      check: (s) => !s.mystery && s.inHZ,
      hint: "Around a Sun-like star the zone is about 0.95-1.37 AU. Kepler's third law: a 1-year period gives 1 AU." },
    { text: "Tilt the orbit so the planet makes a **grazing** transit, only clipping the edge of the star.",
      check: (s) => !s.mystery && s.transit === "grazing",
      hint: "Lower the inclination slowly from 90°. The dip gets shallower and V-shaped just before it disappears." },
    { text: "Tilt the orbit until there is **no transit** at all, even though the planet is still there.",
      check: (s) => !s.mystery && s.transit === "none",
      hint: "Keep lowering the inclination. Planets far from their star need only a tiny tilt to miss it." },
  ],

  quiz(r) {
    const out = [];
    // 1. transit depth
    const rp = r.pick([1, 2, 4, 6, 11.2]), rs = r.pick([0.5, 1, 1, 2]);
    const d = model.depth(rp, rs);
    out.push(numP({
      q: `A planet ${rp} times Earth's radius transits a star ${rs} times the Sun's radius. The Sun's radius is 109 Earth radii. What is the transit depth in parts per million (ppm)? Round to the nearest whole ppm.`,
      value: Math.round(d * 1e6), tol: Math.max(1, Math.round(d * 1e6 * 0.005)), unit: "ppm",
      hints: ["Depth = $(R_p / R_s)^2$ with both radii in the same unit.", `$R_s = ${rs} \\times 109 = ${fmt(rs * 109, 1)}$ Earth radii.`],
      steps: [`$\\left(\\dfrac{${rp}}{${fmt(rs * 109, 1)}}\\right)^2 = ${fmt(d, 7)} \\approx ${Math.round(d * 1e6)}$ ppm`],
      data: { rp, rs },
    }));
    // 2. Kepler's third law
    const PY = r.pick([1, 8, 27, 0.125]), M = r.pick([1, 1, 2]);
    const aK = Math.cbrt(M * PY * PY);
    out.push(numP({
      q: `A planet orbits a star of ${M} solar mass${M === 1 ? "" : "es"} once every ${PY} year${PY === 1 ? "" : "s"}. Using $a^3 = M P^2$, how far is it from its star in AU? Give 2 decimal places.`,
      value: round(aK, 2), tol: 0.01, unit: "AU",
      hints: [`Work out $M P^2 = ${M} \\times ${PY}^2 = ${fmt(M * PY * PY, 4)}$.`, "Then take the cube root."],
      steps: [`$a = \\sqrt[3]{${fmt(M * PY * PY, 4)}} \\approx ${fmt(aK, 2)}$ AU`],
      data: { P: PY, M },
    }));
    // 3. radius from depth
    const dp = r.pick([0.0001, 0.0004, 0.0025, 0.01]), rs3 = 1;
    const rp3 = model.radiusFromDepth(dp, rs3);
    out.push(numP({
      q: `A Sun-sized star dims by ${fmt(dp * 100, 2)}% during a transit. How many Earth radii is the planet? (The Sun's radius is 109 Earth radii.) Give 1 decimal place.`,
      value: round(rp3, 1), tol: 0.1, unit: "Earth radii",
      hints: ["$R_p = R_s \\sqrt{\\delta}$.", `$\\delta = ${dp}$ as a decimal.`],
      steps: [`$R_p = 109 \\times \\sqrt{${dp}} = 109 \\times ${fmt(Math.sqrt(dp), 3)} \\approx ${fmt(rp3, 1)}$ Earth radii`],
      data: { depth: dp },
    }));
    // 4. period from dips
    const t1 = r.pick([2.4, 3.1, 5.6]), P4 = r.pick([4.2, 6.5, 9.8, 12.5]), k4 = r.int(2, 4);
    out.push(numP({
      q: `A light curve shows a dip at day ${t1} and another at day ${fmt(t1 + k4 * P4, 2)}, with ${k4 - 1} more evenly spaced dip${k4 - 1 === 1 ? "" : "s"} between them. What is the orbital period in days?`,
      value: P4, tol: 0.01, unit: "days",
      hints: ["Count the gaps, not the dips.", `There are ${k4} gaps between the first and last dip.`],
      steps: [`$\\dfrac{${fmt(t1 + k4 * P4, 2)} - ${t1}}{${k4}} = ${P4}$ days`],
      data: { t1, P: P4, k: k4 },
    }));
    // 5. concept
    out.push(choiceP(r, { q: "Why do we see transits for only a small fraction of planets around other stars?",
      correct: "The orbit must be lined up almost edge-on from our point of view",
      wrong: ["Most planets are too hot to block light", "Planets only orbit in front of stars in winter", "Transits only happen for planets bigger than their star"],
      hints: ["Think about the inclination: what happens if the orbit is tilted?"], steps: ["If the orbit is tilted, the planet passes above or below the star's disc and never blocks its light."], data: { variant: "inclination" } }));
    return out;
  },
};
