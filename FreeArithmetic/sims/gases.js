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

/* =========================== gases: pure model =========================== */
const R = 8.314; // J/(mol·K); with volume in litres, nRT/V comes out in kPa
// Specific heats in J/(g·°C), latent heats in J/g, temperatures in °C.
const SUBSTANCES = {
  water: { name: "Water", mp: 0, bp: 100, cs: 2.09, cl: 4.18, cg: 2.01, Lf: 334, Lv: 2257, start: -30, top: 150 },
  ethanol: { name: "Ethanol", mp: -114, bp: 78, cs: 2.0, cl: 2.44, cg: 1.42, Lf: 108, Lv: 841, start: -144, top: 128 },
  oxygen: { name: "Oxygen", mp: -218, bp: -183, cs: 1.7, cl: 1.7, cg: 0.92, Lf: 13.9, Lv: 213, start: -240, top: -133 },
};

export const model = {
  R, SUBSTANCES,
  pressure: (n, T, V) => n * R * T / V, // kPa (V in L, T in K)
  volume: (n, T, P) => n * R * T / P,
  temperature: (P, V, n) => P * V / (n * R),
  moles: (P, V, T) => P * V / (R * T),
  toK: (c) => c + 273.15,
  toC: (k) => k - 273.15,
  // root-mean-square speed in m/s; molar mass in kg/mol
  vrms: (T, M) => Math.sqrt(3 * R * T / M),
  // Energy (J) at the end of each stage for mass m grams, starting as solid at sub.start.
  stages(sub, m = 10) {
    const s = typeof sub === "string" ? SUBSTANCES[sub] : sub;
    const q1 = m * s.cs * (s.mp - s.start), q2 = q1 + m * s.Lf, q3 = q2 + m * s.cl * (s.bp - s.mp), q4 = q3 + m * s.Lv, q5 = q4 + m * s.cg * (s.top - s.bp);
    return [q1, q2, q3, q4, q5];
  },
  // State after adding Q joules to m grams that started as solid at sub.start.
  heatingCurve(sub, Q, m = 10) {
    const s = typeof sub === "string" ? SUBSTANCES[sub] : sub;
    const [q1, q2, q3, q4, q5] = model.stages(s, m);
    Q = clamp(Q, 0, q5);
    if (Q < q1) return { T: s.start + Q / (m * s.cs), phase: "solid", melted: 0, boiled: 0 };
    if (Q < q2) return { T: s.mp, phase: "melting", melted: (Q - q1) / (q2 - q1), boiled: 0 };
    if (Q < q3) return { T: s.mp + (Q - q2) / (m * s.cl), phase: "liquid", melted: 1, boiled: 0 };
    if (Q < q4) return { T: s.bp, phase: "boiling", melted: 1, boiled: (Q - q3) / (q4 - q3) };
    return { T: s.bp + (Q - q4) / (m * s.cg), phase: "gas", melted: 1, boiled: 1 };
  },
};

/* =========================== gases: sim =========================== */
const BOXMAX = 1.8; // box width (in box heights) at 10 L

export default {
  id: "gases",
  title: "Gas laws & states of matter",
  area: "science",
  category: "physics",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🎈",
  desc: "Squeeze, heat and fill a box of gas particles, then melt and boil a substance and watch its particles change.",
  lesson: `# What to explore
**Gas laws:** the box holds bouncing gas particles (100 particles stand for 1 mole). Change the **temperature**, the **volume** (drag the right wall or use the slider) and the **number of particles**, and watch the pressure gauge. Change just one thing at a time and look for a pattern. Try holding the pressure constant and heating the gas — what does the wall do?

**States of matter:** heat (or cool) a 10 g sample with the heater and follow the **heating curve**. Watch the particles go from vibrating in a neat solid, to sliding over each other as a liquid, to flying apart as a gas.

# The science
Gas pressure comes from particles hitting the walls. Hotter particles move faster and hit harder and more often; a smaller box or more particles means more hits. Together this is the **ideal gas law**
$PV = nRT$
with $T$ in **kelvin** ($K = °C + 273$) and $R = 8.314$. So pressure doubles if you halve the volume (Boyle's law) or double the kelvin temperature (Gay-Lussac's law), and at constant pressure the volume grows with temperature (Charles's law).

When a solid melts or a liquid boils, the temperature stops rising even though heat keeps flowing in: the energy goes into pulling particles apart instead of making them move faster. That energy is the **latent heat**. Between the flat parts, the temperature rises by $\\Delta T = \\dfrac{Q}{m c}$, where $c$ is the specific heat.`,

  mount(root, ctx) {
    const K = makeKit("gases", root, ctx, ".sim-gases-wrap [hidden]{display:none!important}.sim-gases-grp{display:flex;flex-direction:column;gap:10px}");
    const S = { tab: "gas", T: 300, V: 5, N: 100, hold: "none", ema: 1, sigma0: 0.35, parts: [],
      sub: "water", Q: 0, heater: 50, sp: [], t: 0 };
    const P = () => model.pressure(S.N / 100, S.T, S.V);
    const snap = () => ({ T: S.T, V: S.V, N: S.N, P: P() });
    S.refV = snap(); S.refT = snap();

    // ---------- gas particles (box heights, per second) ----------
    const sigma = (T) => S.sigma0 * Math.sqrt(T / 300);
    const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const drawnN = () => Math.max(4, Math.round(S.N * (K.lowEnd ? 0.3 : 1)));
    const boxW = () => BOXMAX * S.V / 10;
    function syncParticles() {
      const want = drawnN(), sg = sigma(S.T);
      while (S.parts.length < want) S.parts.push({ x: Math.random() * boxW(), y: Math.random(), vx: gauss() * sg, vy: gauss() * sg });
      S.parts.length = want;
    }
    function setT(T) { const f = Math.sqrt(T / S.T); for (const p of S.parts) { p.vx *= f; p.vy *= f; } S.T = T; }
    syncParticles();

    let imp = 0;
    function stepGas(dt) {
      const W = boxW(); imp = 0;
      for (const p of S.parts) {
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.x < 0) { p.x = -p.x; p.vx = Math.abs(p.vx); imp += 2 * p.vx; }
        if (p.x > W) { p.x = 2 * W - p.x; if (p.x < 0) p.x = Math.random() * W; imp += 2 * Math.abs(p.vx); p.vx = -Math.abs(p.vx); }
        if (p.y < 0) { p.y = -p.y; p.vy = Math.abs(p.vy); imp += 2 * p.vy; }
        if (p.y > 1) { p.y = 2 - p.y; imp += 2 * Math.abs(p.vy); p.vy = -Math.abs(p.vy); }
      }
      // measured 2-D pressure vs the ideal expectation N·σ²/area
      const inst = imp / (2 * (W + 1) * dt), expect = S.parts.length * sigma(S.T) ** 2 / W;
      if (expect > 0) S.ema += (inst / expect - S.ema) * Math.min(1, dt / 1.2);
    }

    // ---------- states-of-matter particles ----------
    const NS = K.lowEnd ? 25 : 36, cols = Math.round(Math.sqrt(NS)), spc = 0.085;
    const sites = [];
    for (let r = 0; r < Math.ceil(NS / cols); r++) for (let c = 0; c < cols; c++) if (sites.length < NS)
      sites.push([0.5 - (cols - 1) / 2 * spc + c * spc, 0.96 - (Math.ceil(NS / cols) - 1 - r) * spc]); // row 0 = top, melts first
    function resetStates() { S.Q = 0; S.sp = sites.map(([x, y]) => ({ x, y, vx: 0, vy: 0, kind: "solid", ph: Math.random() * 6.28, w: 9 + Math.random() * 6 })); }
    resetStates();
    const subst = () => SUBSTANCES[S.sub];
    const cur = () => model.heatingCurve(S.sub, S.Q);
    function stepStates(dt) {
      const sub = subst(), Qmax = model.stages(sub)[4];
      S.Q = clamp(S.Q + S.heater * dt * 10, 0, Qmax); // time runs 10× faster
      const st = cur(), Tk = model.toK(st.T), mpK = model.toK(sub.mp), bpK = model.toK(sub.bp);
      const nLiq = Math.round(st.melted * NS), nGas = Math.round(st.boiled * NS);
      S.sp.forEach((p, i) => {
        const want = i < nGas ? "gas" : i < nLiq ? "liquid" : "solid";
        if (want !== p.kind) {
          if (want === "gas") { const a = Math.random() * 6.28; p.vx = Math.cos(a) * 0.8; p.vy = Math.sin(a) * 0.8; }
          if (want === "solid") { p.x = sites[i][0]; p.y = sites[i][1]; }
          if (p.kind === "gas" && want === "liquid") { p.vx *= 0.2; p.vy *= 0.2; }
          p.kind = want;
        }
      });
      const jig = 0.004 + 0.014 * clamp(Tk / mpK, 0, 1.2), heat = Math.sqrt(Tk / bpK);
      S.t += dt;
      for (let i = 0; i < NS; i++) {
        const p = S.sp[i];
        if (p.kind === "solid") { p.dx = jig * Math.sin(S.t * p.w + p.ph); p.dy = jig * Math.cos(S.t * p.w * 1.3 + p.ph); continue; }
        if (p.kind === "gas") {
          const sp = Math.hypot(p.vx, p.vy) || 1, target = 0.9 * heat;
          p.vx *= 1 + (target / sp - 1) * Math.min(1, dt * 2); p.vy *= 1 + (target / sp - 1) * Math.min(1, dt * 2);
        } else {
          p.vy += 1.6 * dt;
          for (let j = 0; j < NS; j++) {
            if (j === i || S.sp[j].kind === "gas") continue;
            const q = S.sp[j], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1e-6;
            if (d < spc) { const f = (spc - d) * 60 * dt; p.vx += dx / d * f; p.vy += dy / d * f; }
            else if (d < 1.6 * spc && q.kind === "liquid") { const f = 0.6 * dt; p.vx -= dx / d * f; p.vy -= dy / d * f; }
          }
          p.vx += (Math.random() - 0.5) * 0.9 * heat * dt * 6; p.vy += (Math.random() - 0.5) * 0.9 * heat * dt * 6;
          p.vx *= 1 - Math.min(1, 3 * dt); p.vy *= 1 - Math.min(1, 3 * dt);
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
        const r0 = 0.03;
        if (p.x < r0) { p.x = r0; p.vx = Math.abs(p.vx); } if (p.x > 1 - r0) { p.x = 1 - r0; p.vx = -Math.abs(p.vx); }
        if (p.y < r0) { p.y = r0; p.vy = Math.abs(p.vy); } if (p.y > 1 - r0) { p.y = 1 - r0; p.vy = -Math.abs(p.vy); }
      }
    }

    // ---------- drawing ----------
    const view = K.canvas({ aspect: 0.62, minH: 250, maxH: 520, label: "Particles in a box", draw: () => draw() });
    const graph = K.canvas({ aspect: 0.42, minH: 170, maxH: 300, label: "Heating curve: temperature against heat added", draw: () => drawGraph() });
    const gasGeo = () => { const left = 56, right = 92, top = 14, bot = 14; const sc = Math.min((view.w - left - right) / BOXMAX, view.h - top - bot); return { left, top, sc, by: top + (view.h - top - bot - sc) / 2 }; };

    function thermometer(g, c, x, y0, y1, frac, text) {
      g.strokeStyle = c.text; g.lineWidth = 1.5; g.fillStyle = c.panel;
      g.beginPath(); g.roundRect ? g.roundRect(x - 6, y0, 12, y1 - y0, 6) : g.rect(x - 6, y0, 12, y1 - y0); g.fill(); g.stroke();
      g.fillStyle = "#dc2626"; const hgt = clamp(frac, 0.03, 1) * (y1 - y0 - 6);
      g.fillRect(x - 3, y1 - 3 - hgt, 6, hgt);
      g.beginPath(); g.arc(x, y1 + 6, 9, 0, 6.283); g.fill(); g.strokeStyle = c.text; g.stroke();
      label(g, text, x, y0 - 4, c.text, 11, "center");
    }

    function draw() {
      const g = view.g, c = K.colors();
      g.clearRect(0, 0, view.w, view.h);
      if (S.tab === "gas") drawGas(g, c); else drawStates(g, c);
    }
    function drawGas(g, c) {
      const { left, sc, by } = gasGeo(), W = boxW();
      // box
      g.fillStyle = c.panel; g.fillRect(left, by, W * sc, sc);
      g.strokeStyle = c.text; g.lineWidth = 3; g.beginPath(); g.moveTo(left + W * sc, by); g.lineTo(left, by); g.lineTo(left, by + sc); g.lineTo(left + W * sc, by + sc); g.stroke();
      // piston wall + handle
      g.fillStyle = S.hold === "pressure" ? c.muted : c.accent; g.fillRect(left + W * sc - 2, by - 4, 7, sc + 8);
      g.fillRect(left + W * sc + 5, by + sc / 2 - 3, 18, 6); g.fillRect(left + W * sc + 21, by + sc / 2 - 16, 6, 32);
      // particles
      const hot = clamp((S.T - 50) / 950, 0, 1);
      g.fillStyle = `rgb(${Math.round(60 + 190 * hot)},${Math.round(130 - 60 * hot)},${Math.round(240 - 190 * hot)})`;
      for (const p of S.parts) { g.beginPath(); g.arc(left + p.x * sc, by + p.y * sc, 3.2, 0, 6.283); g.fill(); }
      label(g, fmt(S.V, 1) + " L", left + W * sc / 2, by + sc - 6, c.muted, 12, "center");
      thermometer(g, c, 26, by + 18, by + sc - 14, (S.T - 0) / 1000, String(Math.round(S.T)) + " K");
      // gauge
      const gx = view.w - 46, gy = by + 44, gr = 34, p = P();
      const range = [500, 1000, 2000, 5000, 10000, 20000].find((v) => v >= p * 1.05) || 20000;
      g.fillStyle = c.panel; g.strokeStyle = c.text; g.lineWidth = 2; g.beginPath(); g.arc(gx, gy, gr, 0, 6.283); g.fill(); g.stroke();
      for (let i = 0; i <= 10; i++) { const a = Math.PI * (0.75 + 1.5 * i / 10); g.beginPath(); g.moveTo(gx + Math.cos(a) * (gr - 3), gy + Math.sin(a) * (gr - 3)); g.lineTo(gx + Math.cos(a) * (gr - (i % 5 ? 7 : 11)), gy + Math.sin(a) * (gr - (i % 5 ? 7 : 11))); g.stroke(); }
      const shown = p * S.ema, a = Math.PI * (0.75 + 1.5 * clamp(shown / range, 0, 1.03));
      g.strokeStyle = "#dc2626"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + Math.cos(a) * (gr - 6), gy + Math.sin(a) * (gr - 6)); g.stroke();
      label(g, "0–" + String(range) + " kPa", gx, gy + gr + 14, c.muted, 10, "center");
      label(g, String(Math.round(p)) + " kPa", gx, gy + gr + 28, c.text, 12, "center");
    }
    function drawStates(g, c) {
      const sz = Math.min(view.h - 28, view.w - 120), x0 = 70 + (view.w - 120 - sz) / 2, y0 = 14, sub = subst(), st = cur();
      g.fillStyle = c.panel; g.fillRect(x0, y0, sz, sz);
      g.strokeStyle = c.text; g.lineWidth = 2; g.strokeRect(x0, y0, sz, sz);
      // heater glow
      if (S.heater !== 0) { g.fillStyle = S.heater > 0 ? "rgba(239,68,68,.75)" : "rgba(59,130,246,.75)"; g.fillRect(x0, y0 + sz + 3, sz, 5); }
      const col = { solid: "#2563eb", liquid: "#0891b2", gas: "#ea580c" };
      for (const p of S.sp) {
        g.fillStyle = col[p.kind];
        const x = p.kind === "solid" ? p.x + (p.dx || 0) : p.x, y = p.kind === "solid" ? p.y + (p.dy || 0) : p.y;
        g.beginPath(); g.arc(x0 + x * sz, y0 + y * sz, Math.max(3, sz * 0.036), 0, 6.283); g.fill();
      }
      const lo = sub.start, hi = sub.top;
      thermometer(g, c, 30, y0 + 18, y0 + sz - 14, (st.T - lo) / (hi - lo), fmt(st.T, 1) + " °C");
      label(g, sub.name + ": " + st.phase, x0 + sz / 2, y0 + 16, c.text, 13, "center");
    }
    function drawGraph() {
      const g = graph.g, c = K.colors(), w = graph.w, hh = graph.h, sub = subst();
      g.clearRect(0, 0, w, hh);
      const qs = model.stages(sub), Qm = qs[4], l = 46, r = 12, t = 12, b = 30;
      const X = (q) => l + q / Qm * (w - l - r), Y = (T) => t + (1 - (T - sub.start) / (sub.top - sub.start)) * (hh - t - b);
      g.strokeStyle = c.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(l, t); g.lineTo(l, hh - b); g.lineTo(w - r, hh - b); g.stroke();
      label(g, "heat added (kJ) →", w - r, hh - 6, c.muted, 11, "right");
      for (const T of [sub.start, sub.mp, sub.bp, sub.top]) { label(g, String(T) + "°", l - 4, Y(T) + 4, c.muted, 10, "right"); }
      for (let k = 0; k <= Qm / 1000; k += Qm > 20000 ? 10 : Qm > 4000 ? 2 : 1) label(g, String(k), X(k * 1000), hh - b + 12, c.muted, 10, "center");
      const pts = [[0, sub.start], [qs[0], sub.mp], [qs[1], sub.mp], [qs[2], sub.bp], [qs[3], sub.bp], [qs[4], sub.top]];
      g.strokeStyle = c.line; g.lineWidth = 3; g.beginPath(); pts.forEach(([q, T], i) => (i ? g.lineTo(X(q), Y(T)) : g.moveTo(X(q), Y(T)))); g.stroke();
      // done so far
      g.strokeStyle = c.accent; g.beginPath(); g.moveTo(X(0), Y(sub.start));
      for (const [q, T] of pts) { if (q > S.Q) break; g.lineTo(X(q), Y(T)); }
      const st = cur(); g.lineTo(X(S.Q), Y(st.T)); g.stroke();
      g.fillStyle = "#dc2626"; g.beginPath(); g.arc(X(S.Q), Y(st.T), 5, 0, 6.283); g.fill();
      label(g, "melting", X((qs[0] + qs[1]) / 2), Y(sub.mp) - 6, c.muted, 10, "center");
      label(g, "boiling", X((qs[2] + qs[3]) / 2), Y(sub.bp) - 6, c.muted, 10, "center");
    }

    function advance(dt) {
      if (S.tab === "gas") { const n = Math.ceil(dt / 0.01); for (let i = 0; i < n; i++) stepGas(dt / n); }
      else { const n = Math.ceil(dt / 0.01); for (let i = 0; i < n; i++) stepStates(dt / n); }
    }
    const loop = K.loop((dt) => { advance(dt); draw(); if (S.tab === "states") drawGraph(); update(); });

    // ---------- readouts ----------
    const outG = K.readouts([["P", "Pressure (PV = nRT)"], ["Pm", "Measured from wall hits"], ["V", "Volume"], ["T", "Temperature"], ["n", "Amount of gas"], ["k", "PV ÷ nT"]]);
    const outS = K.readouts([["T", "Temperature"], ["ph", "Phase"], ["Q", "Heat added"], ["m", "Melted"], ["b", "Boiled"]]);
    function update() {
      const p = P();
      outG.set("P", String(Math.round(p)) + " kPa");
      outG.set("Pm", loop.running ? String(Math.round(p * S.ema)) + " kPa" : "press Play");
      outG.set("V", fmt(S.V, 1) + " L");
      outG.set("T", Math.round(S.T) + " K (" + Math.round(model.toC(S.T)) + " °C)");
      outG.set("n", fmt(S.N / 100, 2) + " mol");
      outG.set("k", fmt(p * S.V / (S.N / 100 * S.T), 3) + " J/(mol·K)");
      const st = cur();
      outS.set("T", fmt(st.T, 1) + " °C"); outS.set("ph", st.phase); outS.set("Q", fmt(S.Q / 1000, 2) + " kJ");
      outS.set("m", Math.round(st.melted * 100) + "%"); outS.set("b", Math.round(st.boiled * 100) + "%");
    }
    const redraw = () => { draw(); if (S.tab === "states") drawGraph(); update(); };

    // ---------- controls ----------
    const vol = K.slider({ label: "Volume", min: 1, max: 10, step: 0.1, value: S.V, fmt: (v) => fmt(v, 1) + " L", onInput: (v) => setV(v, true) });
    function setV(v, fromSlider) {
      S.V = clamp(round(v, 1), 1, 10);
      if (!fromSlider) vol.set(S.V);
      for (const p of S.parts) if (p.x > boxW()) { p.x = boxW() * Math.random(); }
      S.refT = snap(); redraw();
    }
    const temp = K.slider({ label: "Temperature", min: 50, max: 1000, step: 10, value: S.T, fmt: (v) => v + " K", onInput: (v) => { setT(v); afterTN(); } });
    const num = K.slider({ label: "Particles (100 = 1 mol)", min: 10, max: 200, step: 10, value: S.N, fmt: (v) => String(v), onInput: (v) => { S.N = v; syncParticles(); afterTN(); } });
    function afterTN() {
      if (S.hold === "pressure") {
        const target = model.volume(S.N / 100, S.T, S.holdP);
        if (target > 10 || target < 1) msg.textContent = "The lid hit its limit, so the pressure changed.";
        else msg.textContent = "";
        setV(target, false);
        S.refV = snap();
      } else { S.refV = snap(); S.refT = snap(); }
      redraw();
    }
    const hold = K.select({ label: "Hold constant", value: "none", options: [["none", "Nothing (I change everything)"], ["pressure", "Pressure (the lid slides)"]],
      onChange: (v) => { S.hold = v; S.holdP = P(); vol.input.disabled = v === "pressure"; msg.textContent = ""; S.refV = snap(); S.refT = snap(); redraw(); } });
    const msg = h("p", { class: K.P + "msg", role: "status" });

    const subSel = K.select({ label: "Substance (10 g)", value: "water", options: Object.entries(SUBSTANCES).map(([k, s]) => [k, s.name]), onChange: (v) => { S.sub = v; resetStates(); redraw(); } });
    const heater = K.slider({ label: "Heater (− cools)", min: -150, max: 150, step: 10, value: S.heater, fmt: (v) => (v > 0 ? "+" : "") + v + " W", onInput: (v) => { S.heater = v; draw(); } });

    const tabGas = K.button("Gas laws", () => setTab("gas"), { "aria-pressed": "true" });
    const tabSt = K.button("States of matter", () => setTab("states"), { "aria-pressed": "false" });
    const gasCtl = h("div", { class: K.P + "grp" }, vol.el, temp.el, num.el, hold.el, msg, outG.el);
    const stCtl = h("div", { class: K.P + "grp" }, subSel.el, heater.el,
      h("p", { class: K.P + "note", text: "Press Play and the heater runs (time is sped up 10×). Turn it negative to cool." }), outS.el);
    function setTab(t) {
      S.tab = t; tabGas.setAttribute("aria-pressed", String(t === "gas")); tabSt.setAttribute("aria-pressed", String(t === "states"));
      gasCtl.hidden = t !== "gas"; stCtl.hidden = t !== "states"; graph.el.hidden = t !== "states";
      view.cv.setAttribute("aria-label", t === "gas" ? "Gas particles in a box with a movable wall" : "Particles of a substance being heated");
      if (t === "states") requestAnimationFrame(() => graph.resize());
      redraw(); K.changed();
    }

    // drag the piston
    let dragging = false;
    K.pointer(view.cv, {
      down(x) { if (S.tab !== "gas" || S.hold === "pressure") return false; const { left, sc } = gasGeo(); if (Math.abs(x - (left + boxW() * sc + 12)) > 22) return false; dragging = true; return true; },
      move(x, y, e, active) { if (!active || !dragging) return; const { left, sc } = gasGeo(); setV((x - left - 12) / sc / BOXMAX * 10, false); },
      up() { dragging = false; K.changed(); },
    });

    const resetAll = () => {
      if (S.tab === "gas") { S.T = 300; S.N = 100; S.hold = "none"; hold.set("none"); vol.input.disabled = false; temp.set(300); num.set(100); S.parts = []; syncParticles(); S.ema = 1; msg.textContent = ""; setV(5, false); S.refV = snap(); S.refT = snap(); }
      else resetStates();
      redraw();
    };

    K.layout(
      [h("div", { class: K.P + "btns", role: "group", "aria-label": "Choose a lab" }, tabGas, tabSt), view.el, graph.el,
        K.transport(loop, { onStep: () => { advance(1 / 15); redraw(); }, onReset: resetAll })],
      [gasCtl, stCtl]
    );
    stCtl.hidden = true; graph.el.hidden = true;
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const st = cur();
        return { tab: S.tab, T: S.T, V: S.V, N: S.N, n: S.N / 100, P: P(), hold: S.hold, refV: Object.assign({}, S.refV), refT: Object.assign({}, S.refT),
          substance: S.sub, heat: S.Q, tempC: st.T, phase: st.phase, melted: st.melted, boiled: st.boiled, heater: S.heater, running: loop.running };
      },
    };
  },

  challenges: [
    { text: "**Double the pressure** by changing *only* the volume.",
      check: (s) => s.hold === "none" && s.T === s.refV.T && s.N === s.refV.N && Math.abs(s.P / s.refV.P - 2) <= 0.05,
      hint: "Boyle's law: $P \\propto \\dfrac{1}{V}$. Halve the volume (drag the wall or use the slider)." },
    { text: "**Triple the pressure** by changing *only* the temperature.",
      check: (s) => s.hold === "none" && s.V === s.refT.V && s.N === s.refT.N && Math.abs(s.P / s.refT.P - 3) <= 0.08,
      hint: "Pressure is proportional to the kelvin temperature. From 300 K you need 900 K." },
    { text: "Hold the **pressure constant** and heat the gas to **600 K or more** — watch the box grow.",
      check: (s) => s.hold === "pressure" && s.T >= 600,
      hint: "Choose Hold constant → Pressure, then raise the temperature. Charles's law: $V \\propto T$." },
    { text: "In **States of matter**, melt **all** of the ice in the water sample.",
      check: (s) => s.substance === "water" && ["liquid", "boiling", "gas"].includes(s.phase),
      hint: "Turn the heater up and press Play. The temperature sits at 0 °C until every particle has melted." },
    { text: "Boil the water sample completely into **steam**.",
      check: (s) => s.substance === "water" && s.phase === "gas",
      hint: "Boiling takes far more energy than melting (2257 J per gram!). Keep the heater at full power." },
  ],

  quiz(r) {
    const out = [];
    // 1. ideal gas law
    const n = r.pick([0.5, 1, 1.5, 2, 2.5]), T = r.pick([250, 273, 300, 350, 400, 500]), V = r.pick([5, 8, 10, 20, 25]), Pk = model.pressure(n, T, V);
    out.push(numP({ q: `${n} mol of gas is held at ${T} K in a ${V} L container. Use $P = \\dfrac{nRT}{V}$ with $R = 8.314$ to find the pressure in kPa (to the nearest whole number).`,
      value: Math.round(Pk), tol: 1, unit: "kPa",
      hints: ["Multiply $n$, $R$ and $T$, then divide by the volume in litres.", `$nRT = ${n} \\times 8.314 \\times ${T} = ${fmt(n * R * T, 1)}$`],
      steps: [`$P = \\dfrac{${fmt(n * R * T, 1)}}{${V}} \\approx ${Math.round(Pk)}$ kPa`], data: { n, T, V } }));
    // 2. a two-state gas law
    const law = r.int(0, 2);
    if (law === 0) {
      const P1 = r.pick([100, 120, 150, 200]), V1 = r.pick([2, 3, 4, 6, 8]), V2 = r.pick([1, 1.5, 5, 10, 12].filter((x) => x !== V1)), P2 = P1 * V1 / V2;
      out.push(numP({ q: `A gas at ${P1} kPa fills ${V1} L. At the same temperature it is moved into ${V2} L. What is the new pressure in kPa (1 decimal place)?`,
        value: round(P2, 1), tol: 0.1, unit: "kPa", hints: ["Boyle's law: $P_1 V_1 = P_2 V_2$ when temperature is constant."],
        steps: [`$P_2 = \\dfrac{P_1 V_1}{V_2} = \\dfrac{${P1} \\times ${V1}}{${V2}} \\approx ${fmt(P2, 1)}$ kPa`], data: { law: "boyle", P1, V1, V2 } }));
    } else if (law === 1) {
      const V1 = r.pick([1, 2, 2.5, 4, 5]), c1 = r.pick([0, 10, 20, 27]), c2 = r.pick([50, 77, 100, 127, 200]), V2 = V1 * model.toK(c2) / model.toK(c1);
      out.push(numP({ q: `A balloon holds ${V1} L of air at ${c1} °C. It is heated to ${c2} °C at constant pressure. What is its new volume in litres (2 decimal places)?`,
        value: round(V2, 2), tol: 0.02, unit: "L", hints: ["Charles's law: $\\dfrac{V_1}{T_1} = \\dfrac{V_2}{T_2}$ — but only with kelvin temperatures.", "Add 273.15 to each Celsius temperature."],
        steps: [`$T_1 = ${fmt(model.toK(c1), 2)}$ K, $T_2 = ${fmt(model.toK(c2), 2)}$ K`, `$V_2 = ${V1} \\times \\dfrac{${fmt(model.toK(c2), 2)}}{${fmt(model.toK(c1), 2)}} \\approx ${fmt(V2, 2)}$ L`], data: { law: "charles", V1, c1, c2 } }));
    } else {
      const P1 = r.pick([100, 150, 200, 250]), T1 = r.pick([200, 250, 300, 320]), T2 = r.pick([400, 450, 600, 750]), P2 = P1 * T2 / T1;
      out.push(numP({ q: `A sealed rigid can holds gas at ${P1} kPa and ${T1} K. It is heated to ${T2} K. What is the new pressure in kPa (1 decimal place)?`,
        value: round(P2, 1), tol: 0.1, unit: "kPa", hints: ["Volume is fixed, so $\\dfrac{P_1}{T_1} = \\dfrac{P_2}{T_2}$."],
        steps: [`$P_2 = ${P1} \\times \\dfrac{${T2}}{${T1}} \\approx ${fmt(P2, 1)}$ kPa`], data: { law: "gay-lussac", P1, T1, T2 } }));
    }
    // 3. heat energy
    if (r.chance()) {
      const m = r.pick([5, 10, 20, 25, 50]), Q = m * SUBSTANCES.water.Lf;
      out.push(numP({ q: `How much energy (in joules) does it take to melt ${m} g of ice that is already at 0 °C? The latent heat of melting of ice is 334 J/g.`,
        value: Q, tol: 0.5, unit: "J", hints: ["While melting, the temperature does not change, so use $Q = mL$."],
        steps: [`$Q = mL = ${m} \\times 334 = ${Q}$ J`], data: { kind: "melt", m } }));
    } else {
      const m = r.pick([10, 20, 50, 100]), dT = r.pick([5, 10, 15, 25, 40]), Q = m * SUBSTANCES.water.cl * dT;
      out.push(numP({ q: `How much energy (in joules) warms ${m} g of liquid water by ${dT} °C? Water's specific heat is 4.18 J/(g·°C).`,
        value: round(Q, 1), tol: 0.5, unit: "J", hints: ["Use $Q = m c \\Delta T$."],
        steps: [`$Q = ${m} \\times 4.18 \\times ${dT} = ${fmt(Q, 1)}$ J`], data: { kind: "warm", m, dT } }));
    }
    // 4. conceptual
    const k = r.int(0, 2);
    if (k === 0) out.push(choiceP(r, { q: "Ice is heated steadily. While it is melting, its temperature stays at 0 °C. Where is the heat energy going?",
      correct: "Into breaking the bonds that hold particles in place", wrong: ["Into making the particles move faster", "It is lost because the thermometer is wrong", "Into making the particles bigger"],
      hints: ["A flat part of a heating curve means the particles' average speed is not changing."], steps: ["During a change of state the energy (latent heat) separates particles from their fixed positions instead of speeding them up, so the temperature stays constant."], data: { kind: "latent" } }));
    else if (k === 1) out.push(choiceP(r, { q: "A sealed box of gas is heated. Why does its pressure go up?",
      correct: "The particles move faster and hit the walls harder and more often", wrong: ["The particles get bigger", "More particles appear in the box", "The particles stick to the walls"],
      hints: ["Pressure comes from collisions with the walls."], steps: ["Higher temperature means faster particles: each hit pushes harder and hits happen more often, so the pressure rises."], data: { kind: "kinetic" } }));
    else {
      const c = r.pick([-73, 0, 27, 100, 227]);
      out.push(numP({ q: `Gas-law calculations need kelvin. What is ${c} °C in kelvin? (Use $K = °C + 273$.)`,
        value: c + 273, tol: 0, unit: "K", hints: ["Add 273 to the Celsius temperature."], steps: [`$${c} + 273 = ${c + 273}$ K`], data: { kind: "kelvin", c } }));
    }
    return out;
  },
};
