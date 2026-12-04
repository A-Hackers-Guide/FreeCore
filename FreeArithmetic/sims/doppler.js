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

/* =========================== doppler: pure model =========================== */
const SOUND = 343; // m/s in air at about 20 °C
const deg = (rad) => rad * 180 / Math.PI;

export const model = {
  SOUND,
  // Observed frequency. vs > 0 = source moving TOWARD the observer, vo > 0 = observer moving TOWARD the source.
  // Returns null when the source reaches the observer before its own sound (vs >= v while approaching).
  observed(f, v, vs = 0, vo = 0) {
    const den = v - vs;
    if (den <= 0) return null;
    return f * (v + vo) / den;
  },
  // Frequencies heard straight ahead of / behind a source moving at vs (observer speed vo toward the source).
  ahead: (f, v, vs, vo = 0) => model.observed(f, v, vs, vo),
  behind: (f, v, vs, vo = 0) => model.observed(f, v, -vs, vo),
  // Wavelength squeezed in front / stretched behind a moving source.
  wavelengthAhead: (f, v, vs) => (v - vs) / f,
  wavelengthBehind: (f, v, vs) => (v + vs) / f,
  mach: (vs, v = SOUND) => vs / v,
  // Half-angle of the shock cone in degrees (null below Mach 1).
  machAngle: (M) => (M >= 1 ? deg(Math.asin(1 / M)) : null),
  // Wavefront emitted at time te from a source that moves along +x at speed vs starting at x0:
  // centre and radius at time t (t >= te).
  front(te, t, v, vs, x0 = 0) { return { x: x0 + vs * te, r: v * (t - te) }; },
  // Is point (px, py) inside the shock cone of a supersonic source at (sx, 0) moving along +x?
  insideCone(sx, px, py, M) {
    if (M < 1) return false;
    const back = sx - px;
    if (back <= 0) return false;
    return Math.abs(py) <= back * Math.tan(Math.asin(1 / M)) + 1e-12;
  },
  initialState: () => ({ f: 500, mach: 0.3, vo: 0, obsX: 0.72, sx: 0.12, booms: 0, inCone: false, running: false }),
  snapshot(S) {
    const vs = S.mach * SOUND;
    const fA = model.ahead(S.f, SOUND, vs, S.vo), fB = model.behind(S.f, SOUND, vs, S.vo);
    const approaching = S.sx < S.obsX;
    return {
      f: S.f, v: SOUND, mach: S.mach, vs, vo: S.vo,
      fAhead: fA, fBehind: fB, lambdaAhead: model.wavelengthAhead(S.f, SOUND, vs), lambdaBehind: model.wavelengthBehind(S.f, SOUND, vs),
      machAngle: model.machAngle(S.mach), supersonic: S.mach >= 1,
      observer: approaching ? "ahead" : "behind", fNow: approaching ? fA : fB, booms: S.booms, running: !!S.running,
    };
  },
};

/* =========================== doppler: sim =========================== */
const ID = "doppler";
export default {
  id: ID,
  title: "Doppler effect & sonic boom",
  area: "science",
  category: "physics",
  grades: ["7", "8", "9", "10", "11", "12", "college"],
  icon: "🚓",
  desc: "Drive a humming sound source past a listener, hear the pitch shift, then push past Mach 1 to form a shock cone.",
  topics: ["doppler", "sound", "waves", "frequency", "pitch", "mach", "sonic boom", "shock wave", "wavelength"],
  lesson: `# What to try
Press **Play** and watch the source glide across the screen, sending out a ring of sound every few moments. Look at the rings **in front** of it: they bunch up. Behind it they spread out. The little figure is the listener; the readout shows the pitch they hear right now.

Raise the **source speed** slowly. At Mach 0.5 the rings ahead are half as far apart as normal. At **Mach 1** the source keeps pace with its own sound, and every ring piles up at its nose. Go past Mach 1 and the rings form a **V-shaped shock cone**; when the cone sweeps over the listener they hear a single loud **boom**. Use **Listen** to hear a tone at the frequency the listener receives.

# The physics
Sound travels through air at about $v = 343\\ \\text{m/s}$. A source moving toward you at speed $v_s$ releases each crest a little closer to you than the last, so crests arrive more often. A listener moving toward the source at $v_o$ meets crests more often too. Together:
$f' = f\\dfrac{v + v_o}{v - v_s}$
(use $-v_s$ in place of $v_s$ when the source moves away, and $-v_o$ when the listener moves away). The wavelength in front shrinks to $\\lambda = \\dfrac{v - v_s}{f}$ and behind grows to $\\dfrac{v + v_s}{f}$.

The **Mach number** is $M = v_s / v$. Above $M = 1$ the source outruns its sound; the edge of the overlapping rings makes a cone whose half-angle $\\theta$ obeys $\\sin\\theta = \\dfrac{1}{M}$. Faster sources make narrower cones.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-boom{font-weight:800;color:#dc2626}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    const CV = 0.16;          // on-screen sound speed (canvas widths per second)
    const EMIT = 0.14;        // seconds between rings on screen
    let fronts = [], tSim = 0, lastEmit = -1, flash = 0;
    let audio = null, osc = null, gain = null, listening = false;

    const view = K.canvas({ aspect: 0.55, minH: 240, maxH: 560, label: "Moving sound source sending out circular wavefronts past a listener", draw: () => draw() });
    const srcY = () => view.h * 0.46;
    const obsDY = 0.07; // listener sits a little below the source's path (canvas widths)

    function restart() { S.sx = 0.12; fronts = []; tSim = 0; lastEmit = -1; S.inCone = false; }

    function advance(dt) {
      tSim += dt;
      S.sx += S.mach * CV * dt;
      if (S.sx > 1.15) restart();
      if (tSim - lastEmit >= EMIT || lastEmit < 0) { fronts.push({ x: S.sx, t: tSim }); lastEmit = tSim; }
      const maxR = 1.7;
      fronts = fronts.filter((fr) => (tSim - fr.t) * CV < maxR);
      if (K.lowEnd && fronts.length > 40) fronts.splice(0, fronts.length - 40);
      const inside = model.insideCone(S.sx, S.obsX, obsDY, S.mach);
      if (inside && !S.inCone) { S.booms++; flash = 0.6; K.say("Boom!"); K.changed(); }
      S.inCone = inside;
      if (flash > 0) flash = Math.max(0, flash - dt);
    }

    // Static picture for reduced motion / paused-before-start: rings from a source that has moved steadily.
    function staticFronts() {
      const list = [], n = K.lowEnd ? 10 : 16;
      for (let k = n; k >= 0; k--) { const age = k * EMIT; list.push({ x: S.sx - S.mach * CV * age, t: -age }); }
      return list;
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), y0 = srcY();
      g.clearRect(0, 0, w, hh);
      if (flash > 0) { g.fillStyle = `rgba(220,38,38,${0.25 * flash})`; g.fillRect(0, 0, w, hh); }
      // ground line for the path
      g.strokeStyle = c.line; g.setLineDash([5, 6]); g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.stroke(); g.setLineDash([]);
      const list = S.running || fronts.length ? fronts : staticFronts();
      const now = S.running || fronts.length ? tSim : 0;
      g.lineWidth = 1.6;
      for (const fr of list) {
        const r = (now - fr.t) * CV * w;
        if (r <= 0) continue;
        const a = clamp(1 - r / (1.6 * w), 0.12, 1);
        g.strokeStyle = c.accent; g.globalAlpha = a;
        g.beginPath(); g.arc(fr.x * w, y0, r, 0, 2 * Math.PI); g.stroke();
      }
      g.globalAlpha = 1;
      // shock cone
      if (S.mach >= 1) {
        const th = Math.asin(1 / S.mach), L = 1.6 * w, sx = S.sx * w;
        g.strokeStyle = "#dc2626"; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(sx - L * Math.cos(th), y0 - L * Math.sin(th)); g.lineTo(sx, y0); g.lineTo(sx - L * Math.cos(th), y0 + L * Math.sin(th)); g.stroke();
        label(g, `θ = ${fmt(deg(th), 1)}°`, sx - 70, y0 - 14, "#dc2626", 13, "right");
      }
      // source (a little siren car)
      const sx = S.sx * w;
      g.fillStyle = c.text; g.beginPath(); g.roundRect ? g.roundRect(sx - 18, y0 - 9, 36, 18, 6) : g.rect(sx - 18, y0 - 9, 36, 18); g.fill();
      g.fillStyle = "#2563eb"; g.beginPath(); g.arc(sx, y0 - 11, 4, 0, 2 * Math.PI); g.fill();
      if (S.mach > 0) arrow(g, sx + 22, y0, sx + 22 + 10 + 40 * Math.min(1.5, S.mach), y0, c.muted, 2, 8);
      // listener
      const ox = S.obsX * w, oy = y0 + obsDY * w;
      g.strokeStyle = c.text; g.fillStyle = c.text; g.lineWidth = 2;
      g.beginPath(); g.arc(ox, oy - 14, 5, 0, 2 * Math.PI); g.fill();
      g.beginPath(); g.moveTo(ox, oy - 9); g.lineTo(ox, oy + 6); g.moveTo(ox - 7, oy - 3); g.lineTo(ox + 7, oy - 3); g.moveTo(ox, oy + 6); g.lineTo(ox - 5, oy + 15); g.moveTo(ox, oy + 6); g.lineTo(ox + 5, oy + 15); g.stroke();
      const st = model.snapshot(S);
      const heard = st.fNow == null ? "silence… boom coming" : fmt(st.fNow, 0) + " Hz";
      label(g, "Listener hears: " + heard, clamp(ox, 90, w - 90), oy + 32, flash > 0 ? "#dc2626" : c.text, 13, "center");
      label(g, `Mach ${fmt(S.mach, 2)}`, 10, 20, c.muted, 13);
      if (flash > 0) label(g, "BOOM!", w / 2, 34, "#dc2626", 26, "center");
    }

    const out = K.readouts([["fA", "Heard ahead"], ["fB", "Heard behind"], ["lA", "λ ahead"], ["lB", "λ behind"], ["vs", "Source speed"], ["ang", "Mach angle"], ["boom", "Booms heard"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("fA", st.fAhead == null ? "none (source first)" : fmt(st.fAhead, 0) + " Hz");
      out.set("fB", fmt(st.fBehind, 0) + " Hz");
      out.set("lA", st.lambdaAhead <= 0 ? "0 (piled up)" : fmt(st.lambdaAhead, 3) + " m");
      out.set("lB", fmt(st.lambdaBehind, 3) + " m");
      out.set("vs", fmt(st.vs, 0) + " m/s");
      out.set("ang", st.machAngle == null ? "no cone" : fmt(st.machAngle, 1) + "°");
      out.set("boom", String(S.booms));
      setTone(st.fNow);
    }

    // ---- optional tone (created only after a click; every call guarded) ----
    function setTone(fq) {
      if (!listening || !osc || !audio) return;
      try {
        const target = fq == null ? 0.0001 : 0.07;
        gain.gain.setTargetAtTime(target, audio.currentTime, 0.03);
        if (fq != null) osc.frequency.setTargetAtTime(clamp(fq, 40, 4000), audio.currentTime, 0.03);
      } catch (e) { /* ignore */ }
    }
    function stopTone() {
      listening = false;
      try { if (osc) osc.stop(); } catch (e) { /* ok */ }
      osc = null;
      listenBtn.textContent = "🔊 Listen"; listenBtn.setAttribute("aria-pressed", "false");
    }
    function toggleTone() {
      if (listening) { stopTone(); return; }
      try {
        const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
        if (!AC) { msg.textContent = "Sound is not available in this browser."; return; }
        if ((ctx && ctx.soundOn && !ctx.soundOn())) { msg.textContent = "Sound is turned off in Settings (Learning → Sound)."; return; }
        if (!audio) audio = new AC();
        if (audio.resume) Promise.resolve(audio.resume()).catch(() => {});
        osc = audio.createOscillator(); gain = audio.createGain();
        osc.type = "sine"; gain.gain.value = 0.0001;
        osc.connect(gain); gain.connect(audio.destination); osc.start();
        listening = true;
        listenBtn.textContent = "🔇 Stop sound"; listenBtn.setAttribute("aria-pressed", "true");
        update();
      } catch (e) { msg.textContent = "Sound could not start."; listening = false; }
    }
    K.cleanup(() => { stopTone(); try { if (audio && audio.close) Promise.resolve(audio.close()).catch(() => {}); } catch (e) { /* ok */ } audio = null; });

    const loop = K.loop((dt) => { advance(dt); draw(); update(); });
    const playBtn = K.button("Play", () => { loop.toggle(); S.running = loop.running; K.changed(); }, { "aria-pressed": "false" });
    loop.onstate = (on) => { S.running = on; playBtn.textContent = on ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(on)); };
    const stepBtn = K.button("Step", () => { loop.stop(); for (let i = 0; i < 6; i++) advance(1 / 30); draw(); update(); K.changed(); });
    const resetBtn = K.button("Restart run", () => { restart(); draw(); update(); K.changed(); });
    const listenBtn = K.button("🔊 Listen", toggleTone, { "aria-pressed": "false" });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });

    const fS = K.slider({ label: "Source frequency", min: 200, max: 1000, step: 10, value: S.f, fmt: (v) => v + " Hz", onInput: (v) => { S.f = v; draw(); update(); } });
    const mS = K.slider({ label: "Source speed (Mach number)", min: 0, max: 1.5, step: 0.05, value: S.mach, fmt: (v) => `Mach ${fmt(v, 2)} = ${fmt(v * SOUND, 0)} m/s`, onInput: (v) => { S.mach = v; if (!loop.running) fronts = []; draw(); update(); } });
    const voS = K.slider({ label: "Listener speed toward source", min: -100, max: 100, step: 1, value: 0, fmt: (v) => (v === 0 ? "standing still" : v > 0 ? `${v} m/s toward` : `${-v} m/s away`), onInput: (v) => { S.vo = v; draw(); update(); } });
    const oS = K.slider({ label: "Listener position", min: 10, max: 95, step: 1, value: Math.round(S.obsX * 100), fmt: (v) => v + "% across", onInput: (v) => { S.obsX = v / 100; draw(); update(); } });

    // Drag the listener along the road.
    K.pointer(view.cv, {
      down(x, y) { const ox = S.obsX * view.w, oy = srcY() + obsDY * view.w; return Math.hypot(x - ox, y - oy) < 34; },
      move(x, y, e, active) { if (!active) return; S.obsX = clamp(x / view.w, 0.1, 0.95); oS.set(Math.round(S.obsX * 100)); draw(); update(); },
      up() { K.changed(); },
    });

    K.layout(
      [view.el, h("div", { class: K.P + "btns" }, playBtn, stepBtn, resetBtn, listenBtn), msg],
      [K.heading("Source"), fS.el, mS.el, K.heading("Listener"), voS.el, oS.el, out.el,
        h("p", { class: K.P + "note", text: "Sound speed is 343 m/s. Drag the listener or use the slider. Screen speeds are slowed down so you can watch the rings." })]
    );
    update();
    if (!K.reduced) loop.start();
    else draw();

    return {
      silence() { stopTone(); },
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "With the listener standing still, make the pitch heard **ahead** of the source exactly **double** the source frequency.",
      check: (s) => s.vo === 0 && s.fAhead != null && Math.abs(s.fAhead / s.f - 2) < 0.02,
      hint: "Solve $2f = f\\dfrac{v}{v - v_s}$: the source must travel at half the speed of sound (Mach 0.5)." },
    { text: "Break the sound barrier and make the shock cone's half-angle **45° or narrower**.",
      check: (s) => s.machAngle != null && s.machAngle <= 45.0001,
      hint: "$\\sin\\theta = 1/M$, and $\\sin 45^{\\circ} \\approx 0.707$, so you need $M \\ge 1.42$ or so." },
    { text: "Park the source (Mach 0) and raise the heard pitch by at least **10%** using only the listener's motion.",
      check: (s) => s.mach === 0 && s.fAhead != null && s.fAhead >= 1.1 * s.f - 1e-9,
      hint: "With a still source $f' = f\\dfrac{v + v_o}{v}$; you need $v_o \\ge 0.1 \\times 343 \\approx 34\\ \\text{m/s}$ toward the source." },
    { text: "Set the source to **440 Hz** and make the pitch heard **behind** it drop below **400 Hz**.",
      check: (s) => s.f === 440 && s.fBehind < 400,
      hint: "Behind the source $f' = f\\dfrac{v}{v + v_s}$. Try a speed of about Mach 0.15 or more." },
    { text: "Go supersonic, press **Play**, and let the shock cone sweep over the listener to hear a **boom**.",
      check: (s) => s.booms >= 1,
      hint: "Set the speed above Mach 1 and wait for the red cone's edge to pass the listener." },
  ],

  quiz(r) {
    const out = [];
    const v = SOUND;
    // 1. approaching source
    const f1 = r.pick([300, 400, 440, 500, 600, 800]), vs1 = r.int(10, 60);
    const a1 = model.ahead(f1, v, vs1);
    out.push(numP({
      q: `An ambulance siren sounds at ${f1} Hz and drives toward you at ${vs1} m/s. Sound travels at ${v} m/s and you are standing still. What frequency do you hear, to the nearest hertz?`,
      value: Math.round(a1), tol: 1, unit: "Hz",
      hints: ["The source is approaching, so the pitch goes up: use $f' = f\\dfrac{v}{v - v_s}$.", `Work out $${v} - ${vs1} = ${v - vs1}$ first.`],
      steps: [`$f' = ${f1} \\times \\dfrac{${v}}{${v} - ${vs1}} = ${f1} \\times \\dfrac{${v}}{${v - vs1}} \\approx ${Math.round(a1)}$ Hz`],
      data: { f: f1, v, vs: vs1, toward: true },
    }));
    // 2. receding source
    const f2 = r.pick([250, 350, 450, 520, 700]), vs2 = r.int(15, 80);
    const a2 = model.behind(f2, v, vs2);
    out.push(numP({
      q: `A train horn sounds at ${f2} Hz. The train moves **away** from you at ${vs2} m/s (sound speed ${v} m/s). What frequency do you hear, to the nearest hertz?`,
      value: Math.round(a2), tol: 1, unit: "Hz",
      hints: ["Moving away stretches the waves, so the pitch drops: $f' = f\\dfrac{v}{v + v_s}$."],
      steps: [`$f' = ${f2} \\times \\dfrac{${v}}{${v} + ${vs2}} = ${f2} \\times \\dfrac{${v}}{${v + vs2}} \\approx ${Math.round(a2)}$ Hz`],
      data: { f: f2, v, vs: vs2, toward: false },
    }));
    // 3. Mach angle
    const M = r.pick([1.2, 1.25, 1.5, 2, 2.5, 3, 4]), ang = model.machAngle(M);
    out.push(numP({
      q: `A jet flies at Mach ${M}. What is the half-angle of its shock cone, in degrees to 1 decimal place?`,
      value: round(ang, 1), tol: 0.2, unit: "°",
      hints: ["Use $\\sin\\theta = \\dfrac{1}{M}$.", `$\\sin\\theta = \\dfrac{1}{${M}} = ${fmt(1 / M, 4)}$; now take the inverse sine.`],
      steps: [`$\\theta = \\arcsin\\left(\\dfrac{1}{${M}}\\right) = \\arcsin(${fmt(1 / M, 4)}) \\approx ${fmt(ang, 1)}^{\\circ}$`],
      data: { M },
    }));
    // 4. conceptual
    const which = r.int(0, 2);
    if (which === 0) {
      out.push(choiceP(r, { q: "A sound source moves toward a listener. Compared with when it is parked, the wavelength of the sound reaching that listener is…",
        correct: "shorter", wrong: ["longer", "the same", "zero"],
        hints: ["Each new crest is sent out from a point closer to the listener."], steps: ["The crests bunch up ahead of a moving source, so the wavelength in front is shorter: $\\lambda = (v - v_s)/f$."], data: { variant: "wavelength" } }));
    } else if (which === 1) {
      out.push(choiceP(r, { q: "A plane flying faster than sound produces a shock cone. If it speeds up further, the cone becomes…",
        correct: "narrower", wrong: ["wider", "exactly the same", "a full circle"],
        hints: ["$\\sin\\theta = 1/M$: what happens to $1/M$ when $M$ grows?"], steps: ["Bigger $M$ makes $1/M$ smaller, so $\\theta$ shrinks: the cone gets narrower."], data: { variant: "cone" } }));
    } else {
      out.push(choiceP(r, { q: "While a car's horn is sounding, what does the driver of that car hear?",
        correct: "the normal pitch of the horn", wrong: ["a higher pitch", "a lower pitch", "a sonic boom"],
        hints: ["Is the driver moving relative to the horn?"], steps: ["The driver moves with the horn, so there is no relative motion and no Doppler shift."], data: { variant: "driver" } }));
    }
    // 5. moving listener
    const f5 = r.pick([200, 300, 400, 500, 1000]), vo = r.int(10, 50);
    const a5 = model.observed(f5, v, 0, vo);
    out.push(numP({
      q: `A cyclist rides at ${vo} m/s toward a parked alarm that beeps at ${f5} Hz. Sound travels at ${v} m/s. What frequency does the cyclist hear, to the nearest hertz?`,
      value: Math.round(a5), tol: 1, unit: "Hz",
      hints: ["Here the listener moves, not the source: $f' = f\\dfrac{v + v_o}{v}$."],
      steps: [`$f' = ${f5} \\times \\dfrac{${v} + ${vo}}{${v}} = ${f5} \\times \\dfrac{${v + vo}}{${v}} \\approx ${Math.round(a5)}$ Hz`],
      data: { f: f5, v, vo },
    }));
    return out;
  },
};
