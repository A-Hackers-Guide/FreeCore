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

/* =========================== induction: pure model =========================== */
const COIL_R = 0.04;                      // coil radius (m)
const B0 = 0.3;                           // field at the magnet's face, on the coil axis (T)
const PHI0 = B0 * Math.PI * COIL_R ** 2;  // peak flux through one turn (Wb)
const GEN_A = 0.01;                       // generator coil area (m²), a 10 cm square

export const model = {
  COIL_R, B0, PHI0, GEN_A,
  // Flux through ONE turn when the magnet's centre is x metres from the coil centre (dipole-like fall-off).
  flux: (x, a = COIL_R, phi0 = PHI0) => phi0 / (1 + (x / a) ** 2) ** 1.5,
  // dΦ/dx of the flux above (exact derivative).
  dFluxDx: (x, a = COIL_R, phi0 = PHI0) => -3 * phi0 * (x / (a * a)) / (1 + (x / a) ** 2) ** 2.5,
  // Faraday's law: EMF = −N dΦ/dt = −N (dΦ/dx)(dx/dt). polarity = +1 (N pole first) or −1 (flipped).
  emfMagnet: (N, x, v, polarity = 1) => -N * polarity * model.dFluxDx(x) * v,
  // Average EMF for a change in flux: −N ΔΦ/Δt.
  emfAverage: (N, dPhi, dt) => -N * dPhi / dt,
  // Rotating coil: Φ = BA cos(ωt), so EMF = NBAω sin(ωt).
  generatorEmf: (N, B, A, omega, t) => N * B * A * omega * Math.sin(omega * t),
  generatorPeak: (N, B, A, omega) => N * B * A * omega,
  rpmToOmega: (rpm) => rpm * 2 * Math.PI / 60,
  // Ideal transformer. Only a CHANGING (AC) primary current makes a changing flux.
  transformerVs: (Vp, Np, Ns, ac = true) => (ac ? Vp * Ns / Np : 0),
  transformerIs: (Ip, Np, Ns) => Ip * Np / Ns,
  transformerKind: (Np, Ns) => (Ns > Np ? "step-up" : Ns < Np ? "step-down" : "isolation (1 : 1)"),
  initialState: () => ({ mode: "magnet", N: 50, speed: 0.5, polarity: 1, x: -0.22, v: 0, emf: 0, maxEmf: 0, minEmf: 0,
    genN: 100, genB: 0.2, rpm: 600, angle: 0, Np: 100, Ns: 100, Vp: 120, ac: true, running: false }),
  snapshot(S) {
    const omega = model.rpmToOmega(S.rpm);
    return { mode: S.mode, N: S.N, speed: S.speed, polarity: S.polarity, x: S.x, emf: S.emf, maxEmf: S.maxEmf, minEmf: S.minEmf,
      peakEmf: Math.max(S.maxEmf, -S.minEmf), genN: S.genN, genB: S.genB, rpm: S.rpm,
      genPeak: model.generatorPeak(S.genN, S.genB, GEN_A, omega), genFreq: S.rpm / 60,
      Np: S.Np, Ns: S.Ns, Vp: S.Vp, ac: S.ac, Vs: model.transformerVs(S.Vp, S.Np, S.Ns, S.ac), kind: model.transformerKind(S.Np, S.Ns), running: !!S.running };
  },
};

/* =========================== induction: sim =========================== */
const ID = "induction";
const MAG_HALF = 0.06; // half length of the bar magnet (m)
const SLOW = 20;       // generator animation slowed this many times

export default {
  id: ID,
  title: "Induction & generators",
  area: "science",
  category: "physics",
  grades: ["8", "9", "10", "11", "12", "college"],
  icon: "🧲",
  desc: "Push a magnet through a coil, spin a generator and wire up a transformer to see how changing magnetic flux makes voltage.",
  topics: ["induction", "electromagnetic induction", "faraday", "lenz", "generator", "transformer", "magnetism", "electricity", "flux", "emf", "alternating current"],
  lesson: `# What to try
**Magnet & coil:** drag the bar magnet into the coil, or use **Push in** and **Pull out**. Watch the meter needle. What happens when the magnet stops? When it moves the other way? When you flip it? Add more turns and move faster.

**Generator:** spin a coil between two magnets and watch the voltage trace go up and down like a wave. Change the turns, the field strength and the speed.

**Transformer:** two coils share an iron ring. Choose the turns on each side and the input voltage, then switch between AC and DC.

# The physics
The **magnetic flux** $\\Phi$ through a coil measures how much magnetic field passes through it (field × area). **Faraday's law** says a voltage (an EMF) appears only while the flux is *changing*:
$\\varepsilon = -N\\dfrac{\\Delta\\Phi}{\\Delta t}$
where $N$ is the number of turns. More turns, a stronger magnet or faster motion give a bigger EMF; a magnet sitting still gives none. The minus sign is **Lenz's law**: the induced current pushes back against the change that made it, so pushing in and pulling out swing the needle opposite ways.

In a **generator** the coil turns at angular speed $\\omega$, so the flux $BA\\cos\\omega t$ keeps changing and the EMF is $NBA\\omega\\sin\\omega t$: alternating current with peak $NBA\\omega$.

A **transformer** feeds AC into a primary coil; the changing flux in the iron core passes through the secondary coil. For an ideal transformer
$\\dfrac{V_s}{V_p} = \\dfrac{N_s}{N_p}$
so more secondary turns step the voltage up and fewer step it down. Steady DC makes a steady flux, so the secondary gives nothing.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-tabs{display:flex;flex-wrap:wrap;gap:6px}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let target = null, needle = 0, tGen = 0, trace = [], dragLast = null, lastPointerT = 0;
    const XMIN = -0.3, XMAX = 0.3;

    const view = K.canvas({ aspect: 0.6, minH: 260, maxH: 580, label: "Electromagnetic induction experiment", draw: () => draw() });
    const sc = () => view.w / (XMAX - XMIN + 0.12);       // px per metre in magnet mode
    const X = (x) => view.w / 2 + x * sc();

    const resetMeter = () => { S.maxEmf = 0; S.minEmf = 0; };
    function setEmf(e) {
      S.emf = e;
      if (e > S.maxEmf) S.maxEmf = e;
      if (e < S.minEmf) S.minEmf = e;
    }

    function advance(dt) {
      if (S.mode === "magnet") {
        if (target != null) {
          const dir = Math.sign(target - S.x), step = S.speed * dt;
          if (Math.abs(target - S.x) <= step) { S.x = target; target = null; S.v = 0; }
          else { S.x += dir * step; S.v = dir * S.speed; }
        } else if (!dragLast) S.v = 0;
        else if (performance.now() - lastPointerT > 80) S.v *= 0.5; // pointer held still: motion dies away
        setEmf(model.emfMagnet(S.N, S.x, S.v, S.polarity));
        needle += (clamp(S.emf / 10, -1, 1) - needle) * Math.min(1, dt * 12);
        if (target == null && !dragLast && Math.abs(needle) < 0.002 && S.mode === "magnet" && !genRun) { needle = 0; loop.stop(); }
      } else if (S.mode === "generator") {
        const omega = model.rpmToOmega(S.rpm);
        tGen += dt / SLOW;
        S.angle = omega * tGen;
        S.emf = model.generatorEmf(S.genN, S.genB, GEN_A, omega, tGen);
        trace.push(S.emf); if (trace.length > 240) trace.shift();
      }
    }
    let genRun = false;

    function drawMeter(g, cx, cy, R, val, c, text) {
      g.strokeStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      for (let i = -5; i <= 5; i++) { const a = -Math.PI / 2 + i * 0.12 * Math.PI / 1.0 * 0.58; g.beginPath(); g.moveTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); g.lineTo(cx + (R - (i % 5 ? 5 : 10)) * Math.cos(a), cy + (R - (i % 5 ? 5 : 10)) * Math.sin(a)); g.stroke(); }
      const a = -Math.PI / 2 + val * 0.35 * Math.PI;
      g.strokeStyle = "#dc2626"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (R - 4) * Math.cos(a), cy + (R - 4) * Math.sin(a)); g.stroke();
      g.fillStyle = c.text; g.beginPath(); g.arc(cx, cy, 4, 0, 2 * Math.PI); g.fill();
      label(g, text, cx, cy + 18, c.text, 13, "center");
    }

    function drawMagnetMode(g, w, hh, c) {
      const cy = hh * 0.42, s = sc(), coilH = COIL_R * 2 * s * 1.6, turnsDrawn = clamp(Math.round(S.N / 10), 3, 30), coilW = Math.max(40, turnsDrawn * 4);
      // coil back half
      g.strokeStyle = "#b45309"; g.lineWidth = 2;
      for (let i = 0; i < turnsDrawn; i++) { const x = w / 2 - coilW / 2 + (i + 0.5) * coilW / turnsDrawn; g.beginPath(); g.ellipse(x, cy, 5, coilH / 2, 0, Math.PI / 2, Math.PI * 1.5); g.stroke(); }
      // magnet
      const mx = X(S.x), mL = MAG_HALF * s, mH = Math.min(26, coilH * 0.5);
      const nLeft = S.polarity < 0; // N pole faces the coil (right side) when polarity = +1
      g.fillStyle = nLeft ? "#dc2626" : "#2563eb"; g.fillRect(mx - mL, cy - mH / 2, mL, mH);
      g.fillStyle = nLeft ? "#2563eb" : "#dc2626"; g.fillRect(mx, cy - mH / 2, mL, mH);
      label(g, nLeft ? "N" : "S", mx - mL / 2, cy + 5, "#fff", 14, "center");
      label(g, nLeft ? "S" : "N", mx + mL / 2, cy + 5, "#fff", 14, "center");
      // coil front half
      g.strokeStyle = "#d97706"; g.lineWidth = 2.5;
      for (let i = 0; i < turnsDrawn; i++) { const x = w / 2 - coilW / 2 + (i + 0.5) * coilW / turnsDrawn; g.beginPath(); g.ellipse(x, cy, 5, coilH / 2, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); }
      // wires to meter
      const my = hh - 40;
      g.strokeStyle = c.muted; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(w / 2 - coilW / 2, cy + coilH / 2); g.lineTo(w / 2 - coilW / 2, my - 30); g.lineTo(w / 2 - 50, my - 30);
      g.moveTo(w / 2 + coilW / 2, cy + coilH / 2); g.lineTo(w / 2 + coilW / 2, my - 30); g.lineTo(w / 2 + 50, my - 30); g.stroke();
      drawMeter(g, w / 2, my, Math.min(60, hh * 0.18), needle, c, `${fmt(S.emf, 2)} V`);
      // bulb
      const glow = clamp(Math.abs(S.emf) / 5, 0, 1);
      g.fillStyle = `rgba(250,204,21,${0.15 + 0.85 * glow})`; g.beginPath(); g.arc(w - 40, my - 20, 14, 0, 2 * Math.PI); g.fill();
      g.strokeStyle = c.text; g.lineWidth = 1; g.stroke();
      label(g, "bulb", w - 40, my + 8, c.muted, 11, "center");
      label(g, `${S.N} turns`, w / 2, cy - coilH / 2 - 10, c.muted, 12, "center");
      label(g, `flux ${fmt(model.flux(S.x) * 1000, 3)} mWb per turn`, 10, 18, c.muted, 12);
    }

    function drawGenerator(g, w, hh, c) {
      const cx = w * 0.3, cy = hh * 0.42, R = Math.min(w * 0.18, hh * 0.3);
      g.fillStyle = "#dc2626"; g.fillRect(cx - R - 46, cy - R * 0.7, 30, R * 1.4);
      g.fillStyle = "#2563eb"; g.fillRect(cx + R + 16, cy - R * 0.7, 30, R * 1.4);
      label(g, "N", cx - R - 31, cy + 5, "#fff", 15, "center"); label(g, "S", cx + R + 31, cy + 5, "#fff", 15, "center");
      // field lines
      g.strokeStyle = c.line; g.lineWidth = 1;
      for (let i = -2; i <= 2; i++) arrow(g, cx - R - 12, cy + i * R * 0.3, cx + R + 12, cy + i * R * 0.3, c.line, 1, 6);
      // coil seen edge-on rotating about the vertical axis: projected width = R|sin(angle)|... use cos for face-on at 0
      const half = R * Math.cos(S.angle);
      g.strokeStyle = "#d97706"; g.lineWidth = 4;
      g.strokeRect(cx - Math.abs(half), cy - R * 0.75, Math.max(2, 2 * Math.abs(half)), R * 1.5);
      g.fillStyle = Math.cos(S.angle) >= 0 ? "rgba(217,119,6,.18)" : "rgba(217,119,6,.06)";
      g.fillRect(cx - Math.abs(half), cy - R * 0.75, Math.max(2, 2 * Math.abs(half)), R * 1.5);
      label(g, "axle", cx, cy - R * 0.75 - 8, c.muted, 11, "center");
      // oscilloscope
      const ox = w * 0.56, ow = w * 0.41, oy = cy - R, oh = 2 * R, peak = model.snapshot(S).genPeak, full = Math.max(10, Math.ceil(peak / 10) * 10);
      g.strokeStyle = c.line; g.strokeRect(ox, oy, ow, oh);
      g.beginPath(); g.moveTo(ox, oy + oh / 2); g.lineTo(ox + ow, oy + oh / 2); g.stroke();
      g.strokeStyle = c.accent; g.lineWidth = 2; g.beginPath();
      const pts = trace.length ? trace : Array.from({ length: 120 }, (_, i) => model.generatorEmf(S.genN, S.genB, GEN_A, model.rpmToOmega(S.rpm), i / 120 * 2 / Math.max(0.5, S.rpm / 60)));
      pts.forEach((e, i) => { const x = ox + i / Math.max(1, (trace.length ? 240 : pts.length) - 1) * ow, y = oy + oh / 2 - e / full * oh / 2; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke();
      label(g, `±${full} V`, ox + 4, oy + 14, c.muted, 11);
      label(g, `${fmt(S.emf, 1)} V now`, ox + ow - 4, oy + oh + 16, c.text, 13, "right");
      label(g, `animation slowed ×${SLOW}`, 10, hh - 10, c.muted, 11);
    }

    function drawTransformer(g, w, hh, c) {
      const st = model.snapshot(S), cx = w / 2, cy = hh * 0.45, cw = Math.min(w * 0.5, 320), ch = Math.min(hh * 0.55, 200), t = 22;
      g.strokeStyle = c.muted; g.lineWidth = t; g.strokeRect(cx - cw / 2 + t / 2, cy - ch / 2 + t / 2, cw - t, ch - t);
      const coil = (x, n, col) => { const k = clamp(Math.round(n / 25), 2, 24), span = ch - 2 * t - 10; g.strokeStyle = col; g.lineWidth = 2.5; for (let i = 0; i < k; i++) { const y = cy - span / 2 + (i + 0.5) * span / k; g.beginPath(); g.ellipse(x, y, t * 0.9, 3, 0, 0, 2 * Math.PI); g.stroke(); } };
      coil(cx - cw / 2 + t / 2, S.Np, "#d97706"); coil(cx + cw / 2 - t / 2, S.Ns, "#16a34a");
      label(g, `Np = ${S.Np}`, cx - cw / 2, cy + ch / 2 + 18, c.text, 13, "center");
      label(g, `Ns = ${S.Ns}`, cx + cw / 2, cy + ch / 2 + 18, c.text, 13, "center");
      label(g, `${S.ac ? "AC" : "DC"} in: ${S.Vp} V`, cx - cw / 2, cy - ch / 2 - 10, c.text, 13, "center");
      label(g, `out: ${fmt(st.Vs, 2)} V`, cx + cw / 2, cy - ch / 2 - 10, "#16a34a", 14, "center");
      const glow = clamp(st.Vs / 240, 0, 1);
      const bx = Math.min(w - 24, cx + cw / 2 + 50);
      g.fillStyle = `rgba(250,204,21,${0.1 + 0.9 * glow})`; g.beginPath(); g.arc(bx, cy, 14, 0, 2 * Math.PI); g.fill(); g.strokeStyle = c.text; g.lineWidth = 1; g.stroke();
      label(g, st.kind, cx, hh - 10, c.muted, 13, "center");
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      if (S.mode === "magnet") drawMagnetMode(g, w, hh, c);
      else if (S.mode === "generator") drawGenerator(g, w, hh, c);
      else drawTransformer(g, w, hh, c);
    }

    const out = K.readouts([["a", ""], ["b", ""], ["c", ""], ["d", ""]]);
    const labs = out.el.querySelectorAll("span");
    const setLab = (i, t) => { if (labs[i] && labs[i].textContent !== t) labs[i].textContent = t; };
    function update() {
      const st = model.snapshot(S);
      if (S.mode === "magnet") {
        setLab(0, "EMF now"); out.set("a", fmt(st.emf, 2) + " V");
        setLab(1, "Biggest + reading"); out.set("b", fmt(st.maxEmf, 2) + " V");
        setLab(2, "Biggest − reading"); out.set("c", fmt(st.minEmf, 2) + " V");
        setLab(3, "Magnet position"); out.set("d", fmt(S.x * 100, 0) + " cm");
      } else if (S.mode === "generator") {
        setLab(0, "Peak voltage"); out.set("a", fmt(st.genPeak, 1) + " V");
        setLab(1, "Frequency"); out.set("b", fmt(st.genFreq, 1) + " Hz");
        setLab(2, "Angular speed ω"); out.set("c", fmt(model.rpmToOmega(S.rpm), 1) + " rad/s");
        setLab(3, "Voltage now"); out.set("d", fmt(S.emf, 1) + " V");
      } else {
        setLab(0, "Output voltage"); out.set("a", fmt(st.Vs, 2) + " V");
        setLab(1, "Turns ratio Ns/Np"); out.set("b", fmt(S.Ns / S.Np, 3));
        setLab(2, "Type"); out.set("c", st.kind);
        setLab(3, "Input"); out.set("d", `${S.Vp} V ${S.ac ? "AC" : "DC"}`);
      }
    }

    const loop = K.loop((dt) => { advance(dt); draw(); update(); });
    const kick = () => { if (!loop.running) loop.start(); };
    const moveTo = (x) => {
      if (K.reduced) {
        // jump in a few big steps so the meter still records the EMF
        const from = S.x, dir = Math.sign(x - from);
        if (!dir) return;
        let peakSigned = 0;
        for (let i = 0; i <= 60; i++) { const xi = from + (x - from) * i / 60, e = model.emfMagnet(S.N, xi, dir * S.speed, S.polarity); setEmf(e); if (Math.abs(e) > Math.abs(peakSigned)) peakSigned = e; }
        S.x = x; S.v = 0; S.emf = 0; needle = clamp(peakSigned / 10, -1, 1);
        draw(); update(); K.changed(); return;
      }
      target = x; kick(); K.changed();
    };

    // ---- magnet controls ----
    const nS = K.slider({ label: "Turns on the coil", min: 10, max: 500, step: 10, value: S.N, fmt: (v) => v + " turns", onInput: (v) => { S.N = v; resetMeter(); draw(); update(); } });
    const spS = K.slider({ label: "Magnet speed (buttons)", min: 0.1, max: 2, step: 0.1, value: S.speed, fmt: (v) => fmt(v, 1) + " m/s", onInput: (v) => { S.speed = v; resetMeter(); update(); } });
    const pushB = K.button("Push in ▶", () => moveTo(S.x < 0.05 ? 0.22 : S.x));
    const pullB = K.button("◀ Pull out", () => moveTo(-0.22));
    const flipB = K.button("Flip magnet", () => { S.polarity *= -1; resetMeter(); draw(); update(); K.changed(); });
    const clrB = K.button("Reset meter", () => { resetMeter(); update(); K.changed(); });
    const magBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, nS.el, spS.el, h("div", { class: K.P + "btns" }, pullB, pushB, flipB, clrB),
      h("p", { class: K.P + "note", text: "Drag the magnet, or focus the picture and use ← → keys." }));

    // ---- generator controls ----
    const gnS = K.slider({ label: "Turns", min: 10, max: 500, step: 10, value: S.genN, fmt: (v) => v + " turns", onInput: (v) => { S.genN = v; draw(); update(); } });
    const gbS = K.slider({ label: "Magnetic field B", min: 0.05, max: 0.5, step: 0.01, value: S.genB, fmt: (v) => fmt(v, 2) + " T", onInput: (v) => { S.genB = v; draw(); update(); } });
    const rpmS = K.slider({ label: "Speed", min: 60, max: 3000, step: 60, value: S.rpm, fmt: (v) => `${v} rpm (${fmt(v / 60, 0)} Hz)`, onInput: (v) => { S.rpm = v; trace = []; draw(); update(); } });
    const spinB = K.button("Spin", () => { genRun = !genRun; spinB.textContent = genRun ? "Stop" : "Spin"; spinB.setAttribute("aria-pressed", String(genRun)); S.running = genRun; if (genRun) kick(); else loop.stop(); K.changed(); }, { "aria-pressed": "false" });
    const genBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, gnS.el, gbS.el, rpmS.el, h("div", { class: K.P + "btns" }, spinB),
      h("p", { class: K.P + "note", text: "Coil area 0.01 m² (10 cm × 10 cm)." }));

    // ---- transformer controls ----
    const npS = K.slider({ label: "Primary turns Np", min: 10, max: 1000, step: 10, value: S.Np, fmt: (v) => String(v), onInput: (v) => { S.Np = v; draw(); update(); } });
    const nsS = K.slider({ label: "Secondary turns Ns", min: 10, max: 1000, step: 10, value: S.Ns, fmt: (v) => String(v), onInput: (v) => { S.Ns = v; draw(); update(); } });
    const vpS = K.slider({ label: "Input voltage Vp", min: 6, max: 240, step: 6, value: S.Vp, fmt: (v) => v + " V", onInput: (v) => { S.Vp = v; draw(); update(); } });
    const acT = K.toggle({ label: "Alternating current (AC)", checked: true, onChange: (v) => { S.ac = v; draw(); update(); } });
    const trBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, npS.el, nsS.el, vpS.el, acT.el);

    const boxes = { magnet: magBox, generator: genBox, transformer: trBox };
    const tabBtns = {};
    const setMode = (m) => {
      S.mode = m; target = null;
      if (m !== "generator") { genRun = false; spinB.textContent = "Spin"; spinB.setAttribute("aria-pressed", "false"); S.running = false; loop.stop(); }
      if (m === "generator" && !K.reduced && !genRun) spinB.click();
      for (const [k, b] of Object.entries(tabBtns)) b.setAttribute("aria-pressed", String(k === m));
      for (const [k, el] of Object.entries(boxes)) el.hidden = k !== m;
      draw(); update();
    };
    const tabs = h("div", { class: `sim-${ID}-tabs`, role: "group", "aria-label": "Experiment" },
      [["magnet", "Magnet & coil"], ["generator", "Generator"], ["transformer", "Transformer"]].map(([k, t]) => (tabBtns[k] = K.button(t, () => { setMode(k); K.changed(); }, { "aria-pressed": String(k === S.mode) }))));

    // dragging the magnet
    view.cv.tabIndex = 0;
    K.pointer(view.cv, {
      down(x, y) {
        if (S.mode !== "magnet") return false;
        const mx = X(S.x), mL = MAG_HALF * sc();
        if (Math.abs(x - mx) > mL + 16 || Math.abs(y - view.h * 0.42) > 40) return false;
        target = null; dragLast = { x, t: performance.now(), off: x - mx }; kick(); return true;
      },
      move(x, y, e, active) {
        if (!active || !dragLast) return;
        const now = performance.now(), dtp = Math.max(1, now - dragLast.t) / 1000;
        const nx = clamp((x - dragLast.off - view.w / 2) / sc(), XMIN, XMAX);
        const v = clamp((nx - S.x) / dtp, -3, 3);
        S.v = S.v * 0.5 + v * 0.5; S.x = nx; dragLast.t = now; lastPointerT = now;
      },
      up() { dragLast = null; S.v = 0; K.changed(); },
    });
    K.on(view.cv, "keydown", (e) => {
      if (S.mode !== "magnet") return;
      if (e.key === "ArrowRight") { moveTo(0.22); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { moveTo(-0.22); e.preventDefault(); }
    });

    K.layout([tabs, view.el], [K.heading("Controls"), magBox, genBox, trBox, out.el]);
    setMode(S.mode);

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "**Magnet & coil:** make the meter read at least **5 V** (either direction).",
      check: (s) => s.peakEmf >= 5,
      hint: "EMF grows with the number of turns and with speed: try 300 turns or more and a fast push." },
    { text: "Get readings of at least **1 V each way**: one positive and one negative, without changing the settings in between.",
      check: (s) => s.maxEmf >= 1 && s.minEmf <= -1,
      hint: "Push the magnet in, then pull it out. Lenz's law makes the needle swing opposite ways." },
    { text: "**Generator:** make the peak voltage **120 V** (within 3 V).",
      check: (s) => Math.abs(s.genPeak - 120) <= 3,
      hint: "Peak $= NBA\\omega$ with $A = 0.01\\ \\text{m}^2$. For example 200 turns, 0.2 T and 2880 rpm... or find your own mix." },
    { text: "**Transformer:** step **240 V AC** down to **12 V**.",
      check: (s) => s.Vp === 240 && s.ac && Math.abs(s.Vs - 12) < 0.05,
      hint: "You need $N_s/N_p = 12/240 = 1/20$, e.g. 1000 primary turns and 50 secondary turns." },
    { text: "Show that a transformer cannot change **DC**: switch to DC with a step-up turns ratio and read the output.",
      check: (s) => !s.ac && s.Ns > s.Np && s.Vs === 0,
      hint: "Untick AC and give the secondary more turns than the primary." },
  ],

  quiz(r) {
    const out = [];
    // 1. average EMF
    const N = r.pick([50, 100, 200, 250, 400]), dPhi = r.pick([2, 3, 4, 5, 6, 8]) / 1000, dt = r.pick([0.1, 0.2, 0.25, 0.5]);
    const e1 = Math.abs(model.emfAverage(N, dPhi, dt));
    out.push(numP({
      q: `The flux through a ${N}-turn coil rises by ${fmt(dPhi * 1000, 0)} mWb in ${dt} s. What is the size of the average induced EMF, in volts?`,
      value: round(e1, 2), tol: 0.01, unit: "V",
      hints: ["Use $|\\varepsilon| = N\\dfrac{\\Delta\\Phi}{\\Delta t}$.", `Convert: ${fmt(dPhi * 1000, 0)} mWb $= ${dPhi}$ Wb.`],
      steps: [`$|\\varepsilon| = ${N} \\times \\dfrac{${dPhi}}{${dt}} = ${fmt(e1, 2)}$ V`],
      data: { N, dPhi, dt },
    }));
    // 2. generator peak
    const gN = r.pick([20, 50, 100, 150]), B = r.pick([0.1, 0.2, 0.25, 0.4]), A = r.pick([0.01, 0.02, 0.05]), w = r.pick([10, 20, 50, 100]);
    const pk = model.generatorPeak(gN, B, A, w);
    out.push(numP({
      q: `A generator coil has ${gN} turns of area ${A} m² and spins at ${w} rad/s in a ${B} T field. What is its peak EMF, in volts?`,
      value: round(pk, 2), tol: 0.01, unit: "V",
      hints: ["The peak EMF of a rotating coil is $NBA\\omega$."],
      steps: [`$\\varepsilon_{\\max} = ${gN} \\times ${B} \\times ${A} \\times ${w} = ${fmt(pk, 2)}$ V`],
      data: { N: gN, B, A, omega: w },
    }));
    // 3. transformer
    const Np = r.pick([100, 200, 400, 500, 1000, 1200]), Ns = r.pick([20, 50, 60, 100, 2000, 2400]), Vp = r.pick([12, 24, 120, 230, 240]);
    const Vs = model.transformerVs(Vp, Np, Ns);
    out.push(numP({
      q: `An ideal transformer has ${Np} primary turns and ${Ns} secondary turns. The primary is connected to ${Vp} V AC. What is the secondary voltage, to 2 decimal places?`,
      value: round(Vs, 2), tol: 0.01, unit: "V",
      hints: ["$\\dfrac{V_s}{V_p} = \\dfrac{N_s}{N_p}$", `So $V_s = ${Vp} \\times \\dfrac{${Ns}}{${Np}}$.`],
      steps: [`$V_s = ${Vp} \\times \\dfrac{${Ns}}{${Np}} = ${fmt(Vs, 2)}$ V`],
      data: { Np, Ns, Vp },
    }));
    // 4. conceptual
    const v = r.int(0, 2);
    if (v === 0) {
      out.push(choiceP(r, { q: "A magnet rests inside a coil connected to a meter. What does the meter show?",
        correct: "zero, because the flux is not changing", wrong: ["a steady positive voltage", "a voltage that grows over time", "it depends only on the number of turns"],
        hints: ["Faraday's law needs a *change* in flux."], steps: ["With no motion the flux is constant, so $\\Delta\\Phi = 0$ and the EMF is zero."], data: { variant: "rest" } }));
    } else if (v === 1) {
      out.push(choiceP(r, { q: "Pushing a magnet into a coil makes the meter swing right. What happens if you pull it out at the same speed?",
        correct: "the meter swings left by the same amount", wrong: ["the meter swings right again", "the meter stays at zero", "the meter swings right twice as far"],
        hints: ["Pulling out reverses the change in flux."], steps: ["The flux now decreases instead of increasing, so the EMF has the opposite sign (Lenz's law) but the same size."], data: { variant: "lenz" } }));
    } else {
      out.push(choiceP(r, { q: "Why won't a transformer work with a steady DC supply?",
        correct: "steady current makes a steady flux, so nothing is induced", wrong: ["DC is too weak to magnetise iron", "DC flows the wrong way through the coils", "DC only works on step-up transformers"],
        hints: ["What must the flux in the core do to induce a voltage?"], steps: ["Only a changing flux induces an EMF; DC gives constant flux, so the secondary voltage is zero."], data: { variant: "dc" } }));
    }
    // 5. transformer kind
    const up = r.chance();
    const a5 = r.pick([50, 100, 200]), b5 = a5 * r.pick([2, 4, 5, 10]);
    const [p5, s5] = up ? [a5, b5] : [b5, a5];
    out.push(choiceP(r, { q: `A transformer has ${p5} turns on its primary and ${s5} on its secondary. What kind is it?`,
      correct: up ? "step-up" : "step-down", wrong: [up ? "step-down" : "step-up", "isolation (1 : 1)", "it cannot work"],
      hints: ["Compare the secondary turns with the primary turns."],
      steps: [`$N_s ${up ? ">" : "<"} N_p$, so the voltage is stepped ${up ? "up" : "down"} by a factor of ${b5 / a5}.`],
      data: { Np: p5, Ns: s5 } }));
    return out;
  },
};
