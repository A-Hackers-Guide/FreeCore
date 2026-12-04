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

/* =========================== waves: pure model =========================== */
const STRING_L = 4; // metres of string on screen

export const model = {
  STRING_L,
  wavelength: (v, f) => v / f,
  frequency: (v, lambda) => v / lambda,
  speed: (f, lambda) => f * lambda,
  period: (f) => 1 / f,
  soundSpeed: (tempC) => 331.3 + 0.606 * tempC, // m/s in dry air
  standingFreq: (n, L, v) => n * v / (2 * L),
  harmonicWavelength: (n, L) => 2 * L / n,
  nodes: (n, L) => Array.from({ length: n + 1 }, (_, k) => k * L / n),
  antinodes: (n, L) => Array.from({ length: n }, (_, k) => (k + 0.5) * L / n),
  // Standing wave on a string fixed at both ends, harmonic n (A = antinode amplitude).
  standing: (x, t, { A, n, L, v }) => A * Math.sin(n * Math.PI * x / L) * Math.cos(2 * Math.PI * model.standingFreq(n, L, v) * t),
  // Wave sent from x = 0 starting at t = 0, plus one reflection from the far end x = L.
  // end: "fixed" (reflects upside-down), "loose" (reflects upright) or "none" (absorbed).
  travelling(x, t, { A, f, v, L, end = "none" }) {
    const w = 2 * Math.PI * f;
    let y = t >= x / v ? A * Math.sin(w * (t - x / v)) : 0;
    const s = end === "fixed" ? -1 : end === "loose" ? 1 : 0;
    const tr = (2 * L - x) / v;
    if (s && t >= tr) y += s * A * Math.sin(w * (t - tr));
    return y;
  },
};

/* =========================== waves: sim =========================== */
export default {
  id: "waves",
  title: "Waves on a string & sound",
  area: "science",
  category: "physics",
  grades: ["4", "5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🌊",
  desc: "Shake a string or play a sound and see how frequency, wavelength and speed are linked.",
  lesson: `# What to explore
On the **string**, an oscillator on the left shakes the end up and down. Change the **frequency** (shakes per second), the **amplitude** (how big each shake is) and the **wave speed**, and watch the **wavelength** — the distance from one crest to the next — change. Try the far end **fixed**, **loose** or **absorbing** and look at the reflection.

Switch to **standing waves** to see a string that vibrates in loops, like a guitar string. Then try **sound in air**: the dots are air particles squeezed together (compressions) and spread apart (rarefactions). The **Play tone** button lets you hear the frequency.

# The science
Every wave obeys the **wave equation**
$v = f \\lambda$
speed = frequency × wavelength. The speed is set by the **medium** (a tighter string or warmer air is faster), so if you raise the frequency the wavelength gets shorter.

A standing wave forms when waves reflect back and forth between two fixed ends. Only whole numbers of half-wavelengths fit: $\\lambda_n = \\dfrac{2L}{n}$, so the allowed frequencies are $f_n = \\dfrac{n v}{2L}$. Points that never move are **nodes**; they are half a wavelength apart.

On a string the particles move up and down while the wave travels sideways (**transverse**). In sound the air moves back and forth along the direction the wave travels (**longitudinal**). Higher frequency sounds higher in pitch; bigger amplitude sounds louder.`,

  mount(root, ctx) {
    const K = makeKit("waves", root, ctx, ".sim-waves-wrap [hidden]{display:none!important}");
    const L = STRING_L;
    const S = { medium: "string", mode: "travel", end: "fixed", f: 0.5, A: 0.2, v: 1, n: 2, sf: 440, loud: 0.6, tempC: 20, t: 0, phase: 0, tone: false };
    let ac = null, osc = null, gain = null;

    const eff = () => {
      if (S.medium === "sound") { const v = model.soundSpeed(S.tempC); return { f: S.sf, v, lambda: model.wavelength(v, S.sf) }; }
      const f = S.mode === "standing" ? model.standingFreq(S.n, L, S.v) : S.f;
      return { f, v: S.v, lambda: model.wavelength(S.v, f) };
    };

    const view = K.canvas({ aspect: 0.55, minH: 240, maxH: 520, label: "Wave view", draw: () => draw() });
    const geo = () => { const x0 = 46, x1 = view.w - 24; return { x0, x1, sx: (x1 - x0) / L, mid: view.h * 0.5 }; };

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), G2 = geo(), e = eff();
      g.clearRect(0, 0, w, hh);
      // ruler
      g.strokeStyle = c.muted; g.lineWidth = 1;
      const ry = hh - 18;
      g.beginPath(); g.moveTo(G2.x0, ry); g.lineTo(G2.x1, ry); g.stroke();
      for (let i = 0; i <= L * 4; i++) { const x = G2.x0 + i * 0.25 * G2.sx; g.beginPath(); g.moveTo(x, ry); g.lineTo(x, ry - (i % 4 ? 4 : 9)); g.stroke(); if (i % 4 === 0) label(g, i / 4 + " m", x, ry + 13, c.muted, 11, "center"); }
      if (S.medium === "string") drawString(g, c, G2, e); else drawSound(g, c, G2, e);
    }

    function bracket(g, c, xa, xb, y, text) {
      g.strokeStyle = "#ea580c"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(xa, y + 6); g.lineTo(xa, y); g.lineTo(xb, y); g.lineTo(xb, y + 6); g.stroke();
      label(g, text, (xa + xb) / 2, y - 5, "#ea580c", 12, "center");
    }

    function drawString(g, c, G2, e) {
      const vs = (view.h * 0.32) / 0.8; // px per metre of displacement
      const N = K.lowEnd ? 80 : 200, ys = [];
      for (let i = 0; i <= N; i++) {
        const x = i / N * L;
        ys.push(S.mode === "standing" ? model.standing(x, S.t, { A: S.A, n: S.n, L, v: S.v }) : model.travelling(x, S.t, { A: S.A, f: S.f, v: S.v, L, end: S.end }));
      }
      // equilibrium line
      g.strokeStyle = c.line; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(G2.x0, G2.mid); g.lineTo(G2.x1, G2.mid); g.stroke(); g.setLineDash([]);
      // string
      g.strokeStyle = c.accent; g.lineWidth = 3; g.beginPath();
      ys.forEach((y, i) => { const px = G2.x0 + i / N * L * G2.sx, py = G2.mid - y * vs; i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke();
      // a few beads to show transverse motion
      g.fillStyle = c.text;
      for (let i = 0; i <= N; i += N / 10) { const px = G2.x0 + i / N * L * G2.sx, py = G2.mid - ys[i] * vs; g.beginPath(); g.arc(px, py, 3.5, 0, 2 * Math.PI); g.fill(); }
      // left driver
      const y0 = G2.mid - ys[0] * vs;
      g.fillStyle = c.muted; g.fillRect(G2.x0 - 30, y0 - 12, 26, 24); g.fillRect(G2.x0 - 6, y0 - 2, 6, 4);
      // right end
      if (S.mode === "standing" || S.end === "fixed") { g.fillStyle = c.muted; g.fillRect(G2.x1, G2.mid - 40, 8, 80); }
      else if (S.end === "loose") { g.strokeStyle = c.muted; g.lineWidth = 3; g.beginPath(); g.moveTo(G2.x1 + 4, G2.mid - 60); g.lineTo(G2.x1 + 4, G2.mid + 60); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(G2.x1, G2.mid - ys[N] * vs, 6, 0, 2 * Math.PI); g.stroke(); }
      else { const gr = g.createLinearGradient(G2.x1 - 30, 0, G2.x1 + 20, 0); gr.addColorStop(0, "rgba(128,128,128,0)"); gr.addColorStop(1, "rgba(128,128,128,.45)"); g.fillStyle = gr; g.fillRect(G2.x1 - 30, G2.mid - 70, 50, 140); }
      // nodes
      if (S.mode === "standing") {
        g.fillStyle = "#dc2626";
        for (const x of model.nodes(S.n, L)) { g.beginPath(); g.arc(G2.x0 + x * G2.sx, G2.mid, 5, 0, 2 * Math.PI); g.fill(); }
        label(g, "● nodes", G2.x0, 18, "#dc2626", 12);
        const lam = e.lambda;
        bracket(g, c, G2.x0, G2.x0 + Math.min(lam, L) * G2.sx, G2.mid - S.A * vs - 22, "λ = " + fmt(lam, 2) + " m");
      } else {
        const front = Math.min(L, S.v * S.t), lam = e.lambda;
        let xc = ((S.v * S.t - 0.25 * lam) % lam + lam) % lam;
        if (xc + lam <= front) bracket(g, c, G2.x0 + xc * G2.sx, G2.x0 + (xc + lam) * G2.sx, G2.mid - S.A * vs - 24, "λ = " + fmt(lam, 2) + " m");
        else label(g, "λ = " + fmt(lam, 2) + " m", G2.x0, 18, "#ea580c", 12);
      }
    }

    function drawSound(g, c, G2, e) {
      const lam = e.lambda, k = 2 * Math.PI / lam;
      const s0 = Math.min(0.2 * lam, 0.25) * S.loud;
      const cols = Math.round(clamp(view.w / 8, 30, K.lowEnd ? 45 : 90)), rows = K.lowEnd ? 6 : 9, top = 30, bot = view.h * 0.62;
      // speaker
      const cone = Math.sin(-S.phase) * s0 * G2.sx;
      g.fillStyle = c.muted; g.fillRect(6, (top + bot) / 2 - 28, 16, 56);
      g.beginPath(); g.moveTo(22, (top + bot) / 2 - 16); g.lineTo(32 + cone, (top + bot) / 2 - 34); g.lineTo(32 + cone, (top + bot) / 2 + 34); g.lineTo(22, (top + bot) / 2 + 16); g.closePath(); g.fill();
      // particles
      g.fillStyle = c.text;
      for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
        const x0 = (i + (r % 2) * 0.5) / cols * L, s = s0 * Math.sin(k * x0 - S.phase);
        const px = G2.x0 + (x0 + s) * G2.sx; if (px > G2.x1 + 4) continue;
        g.globalAlpha = r === Math.floor(rows / 2) ? 1 : 0.55;
        g.fillRect(px - 1.5, top + r * (bot - top) / (rows - 1) - 1.5, 3, 3);
      }
      g.globalAlpha = 1;
      // highlighted particle
      const xh = Math.round(L * 0.3 * cols / L) / cols * L, sh = s0 * Math.sin(k * xh - S.phase);
      g.fillStyle = "#dc2626"; g.beginPath(); g.arc(G2.x0 + (xh + sh) * G2.sx, top + Math.floor(rows / 2) * (bot - top) / (rows - 1), 4.5, 0, 2 * Math.PI); g.fill();
      // pressure graph
      const gy = view.h * 0.78, ga = view.h * 0.08;
      g.strokeStyle = c.line; g.beginPath(); g.moveTo(G2.x0, gy); g.lineTo(G2.x1, gy); g.stroke();
      g.strokeStyle = "#2563eb"; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i <= 200; i++) { const x = i / 200 * L, p = -Math.cos(k * x - S.phase) * S.loud; const px = G2.x0 + x * G2.sx, py = gy - p * ga; i ? g.lineTo(px, py) : g.moveTo(px, py); }
      g.stroke();
      label(g, "pressure", G2.x0, gy - ga - 4, "#2563eb", 11);
      // wavelength between compressions: compressions where cos(kx - φ) = 1
      let xc = (((S.phase) / k) % lam + lam) % lam;
      if (xc + lam <= L) bracket(g, c, G2.x0 + xc * G2.sx, G2.x0 + (xc + lam) * G2.sx, 14, "λ = " + fmt(lam, 2) + " m");
      else label(g, "λ = " + fmt(lam, 2) + " m (longer than the view)", G2.x0, 16, "#ea580c", 12);
      label(g, "slowed down so you can see it", G2.x1, view.h - 34, c.muted, 11, "right");
    }

    function advance(dt) {
      S.t += dt;
      if (S.medium === "sound") S.phase += 2 * Math.PI * 0.7 * dt; // visual: 0.7 cycles per real second
    }
    const loop = K.loop((dt) => { advance(dt); draw(); update(); });

    // ---- sound (only after a click) ----
    function startTone() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        if ((ctx && ctx.soundOn && !ctx.soundOn())) { toneBtn.title = "Sound is turned off in Settings"; return; }
        if (!ac) ac = new AC();
        if (ac.state === "suspended") Promise.resolve(ac.resume()).catch(() => {});
        osc = ac.createOscillator(); gain = ac.createGain();
        osc.type = "sine"; osc.frequency.value = S.sf; gain.gain.value = 0;
        osc.connect(gain).connect(ac.destination); osc.start();
        gain.gain.setTargetAtTime(0.12 * S.loud, ac.currentTime, 0.03);
        S.tone = true;
      } catch (e) { S.tone = false; }
      toneBtn.textContent = S.tone ? "Stop tone" : "Play tone"; toneBtn.setAttribute("aria-pressed", String(S.tone));
    }
    function stopTone() {
      if (osc) { try { gain.gain.setTargetAtTime(0, ac.currentTime, 0.02); const o = osc; setTimeout(() => { try { o.stop(); o.disconnect(); } catch (e) { /* gone */ } }, 120); } catch (e) { /* gone */ } }
      osc = null; S.tone = false;
      if (toneBtn) { toneBtn.textContent = "Play tone"; toneBtn.setAttribute("aria-pressed", "false"); }
    }
    const toneLive = () => { if (osc && ac) { osc.frequency.setTargetAtTime(S.sf, ac.currentTime, 0.02); gain.gain.setTargetAtTime(0.12 * S.loud, ac.currentTime, 0.03); } };
    K.on(document, "visibilitychange", () => { if (document.hidden) stopTone(); });

    const out = K.readouts([["lam", "Wavelength λ"], ["f", "Frequency f"], ["T", "Period T"], ["v", "Wave speed v"]]);
    function update() {
      const e = eff();
      out.set("lam", fmt(e.lambda, 3) + " m");
      out.set("f", (S.medium === "sound" ? String(Math.round(e.f)) : fmt(e.f, 3)) + " Hz");
      out.set("T", S.medium === "sound" ? fmt(1000 / e.f, 2) + " ms" : fmt(1 / e.f, 2) + " s");
      out.set("v", fmt(e.v, 1) + " m/s");
    }
    const redraw = () => { draw(); update(); };
    const restart = () => { S.t = 0; redraw(); };

    const medium = K.select({ label: "Medium", value: "string", options: [["string", "Wave on a string"], ["sound", "Sound in air"]], onChange: (v) => { S.medium = v; if (v === "string") stopTone(); sync(); restart(); } });
    const mode = K.select({ label: "Wave type", value: "travel", options: [["travel", "Travelling wave"], ["standing", "Standing wave"]], onChange: (v) => { S.mode = v; sync(); restart(); } });
    const end = K.select({ label: "Far end of the string", value: "fixed", options: [["fixed", "Fixed (clamped)"], ["loose", "Loose (ring on a pole)"], ["none", "No end (absorbed)"]], onChange: (v) => { S.end = v; restart(); } });
    const fq = K.slider({ label: "Frequency", min: 0.2, max: 3, step: 0.05, value: S.f, fmt: (v) => fmt(v, 2) + " Hz", onInput: (v) => { S.f = v; restart(); } });
    const amp = K.slider({ label: "Amplitude", min: 0.05, max: 0.4, step: 0.01, value: S.A, fmt: (v) => Math.round(v * 100) + " cm", onInput: (v) => { S.A = v; redraw(); } });
    const spd = K.slider({ label: "Wave speed (tension)", min: 0.5, max: 4, step: 0.1, value: S.v, fmt: (v) => fmt(v, 1) + " m/s", onInput: (v) => { S.v = v; restart(); } });
    const harm = K.slider({ label: "Harmonic n", min: 1, max: 6, step: 1, value: S.n, fmt: (v) => "n = " + v, onInput: (v) => { S.n = v; restart(); } });
    const sfq = K.slider({ label: "Sound frequency (pitch)", min: 100, max: 1000, step: 1, value: S.sf, fmt: (v) => v + " Hz", onInput: (v) => { S.sf = v; toneLive(); redraw(); } });
    const loud = K.slider({ label: "Loudness (amplitude)", min: 0.1, max: 1, step: 0.05, value: S.loud, fmt: (v) => Math.round(v * 100) + "%", onInput: (v) => { S.loud = v; toneLive(); redraw(); } });
    const temp = K.slider({ label: "Air temperature", min: -20, max: 40, step: 1, value: S.tempC, fmt: (v) => v + " °C", onInput: (v) => { S.tempC = v; redraw(); } });
    const toneBtn = K.button("Play tone", () => { if (S.tone) stopTone(); else startTone(); K.changed(); }, { "aria-pressed": "false" });
    const toneRow = h("div", { class: K.P + "btns" }, toneBtn);
    const fNote = h("p", { class: K.P + "note" });

    function sync() {
      const str = S.medium === "string";
      mode.el.hidden = !str; end.el.hidden = !str || S.mode === "standing"; amp.el.hidden = !str; spd.el.hidden = !str;
      fq.el.hidden = !str || S.mode === "standing"; harm.el.hidden = !str || S.mode !== "standing";
      sfq.el.hidden = str; loud.el.hidden = str; temp.el.hidden = str; toneRow.hidden = str;
      fNote.textContent = str ? (S.mode === "standing" ? "In a standing wave the driver shakes at a resonant frequency: f = n·v / 2L with L = 4 m." : "Tip: with a fixed or loose end, watch the reflected wave come back.") : "Sound in air moves at about 343 m/s at 20 °C — far too fast to see, so the picture is slowed down.";
    }
    sync();

    const tr = K.transport(loop, { onStep: () => { advance(1 / 20); redraw(); }, onReset: restart });
    const orig = loop.onstate;
    loop.onstate = (on) => { orig(on); if (!on) stopTone(); };

    K.layout(
      [view.el, tr],
      [K.heading("Set up"), medium.el, mode.el, end.el, fq.el, harm.el, amp.el, spd.el, sfq.el, loud.el, temp.el, toneRow, fNote, K.heading("Measure"), out.el]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      silence() { stopTone(); },
      destroy() { stopTone(); loop.stop(); if (ac) { try { ac.close(); } catch (e) { /* closed */ } ac = null; } K.destroy(); },
      state() {
        const e = eff();
        return { medium: S.medium, mode: S.mode, n: S.n, f: e.f, A: S.A, v: e.v, lambda: e.lambda, end: S.end, tempC: S.tempC, loudness: S.loud, tone: S.tone, time: S.t, running: loop.running };
      },
    };
  },

  challenges: [
    { text: "On the **string**, make a wave with a wavelength of **2 m** (within 5%).",
      check: (s) => s.medium === "string" && Math.abs(s.lambda - 2) <= 0.1,
      hint: "$\\lambda = \\dfrac{v}{f}$. For example, a speed of 1 m/s needs a frequency of 0.5 Hz." },
    { text: "Make a **standing wave** on the string with exactly **3 loops** (the third harmonic).",
      check: (s) => s.medium === "string" && s.mode === "standing" && s.n === 3,
      hint: "Choose Wave type → Standing wave, then set the harmonic to n = 3. Count the loops between the nodes." },
    { text: "Make a string wave with a **period of 0.5 s** that travels at **2 m/s**.",
      check: (s) => s.medium === "string" && s.mode === "travel" && Math.abs(s.f - 2) < 0.01 && Math.abs(s.v - 2) < 0.01,
      hint: "Period $T = \\dfrac{1}{f}$, so a 0.5 s period means $f = 2$ Hz." },
    { text: "In **sound**, make a wavelength of **1 m** (within 3%).",
      check: (s) => s.medium === "sound" && Math.abs(s.lambda - 1) <= 0.03,
      hint: "At 20 °C sound travels at about 343 m/s, so $f = \\dfrac{v}{\\lambda} \\approx 343$ Hz." },
    { text: "Warm the air to **30 °C or more** and see the speed of sound rise above 349 m/s.",
      check: (s) => s.medium === "sound" && s.tempC >= 30 && s.v > 349,
      hint: "Switch the medium to Sound in air and slide the air temperature up. Watch the wavelength stretch too." },
  ],

  quiz(r) {
    const out = [];
    // 1. wavelength from v and f
    if (r.chance()) {
      const v = r.pick([1, 1.5, 2, 2.4, 3, 4]), f = r.pick([0.5, 0.8, 1.2, 2, 2.5]), lam = model.wavelength(v, f);
      out.push(numP({ q: `A wave travels along a rope at ${v} m/s. The rope is shaken ${f} times per second. What is the wavelength, to 2 decimal places?`,
        value: round(lam, 2), tol: 0.01, unit: "m",
        hints: ["Use $v = f\\lambda$ and rearrange for $\\lambda$.", "$\\lambda = \\dfrac{v}{f}$"],
        steps: [`$\\lambda = \\dfrac{${v}}{${f}} \\approx ${fmt(lam, 2)}$ m`], data: { v, f } }));
    } else {
      const f = r.pick([110, 220, 256, 330, 440, 512, 686, 880]), lam = model.wavelength(343, f);
      out.push(numP({ q: `Sound travels at 343 m/s in air. What is the wavelength of a ${f} Hz note, in metres to 2 decimal places?`,
        value: round(lam, 2), tol: 0.01, unit: "m",
        hints: ["Use $\\lambda = \\dfrac{v}{f}$."], steps: [`$\\lambda = \\dfrac{343}{${f}} \\approx ${fmt(lam, 2)}$ m`], data: { v: 343, f } }));
    }
    // 2. speed from f and lambda
    const f2 = r.int(2, 12), l2 = r.pick([0.25, 0.5, 0.75, 1.5, 2, 3]), v2 = model.speed(f2, l2);
    out.push(numP({ q: `Water waves pass a post: ${f2} crests every second, and the crests are ${l2} m apart. How fast are the waves moving?`,
      value: round(v2, 2), tol: 0.01, unit: "m/s",
      hints: ["Frequency is crests per second; wavelength is the crest spacing.", "$v = f\\lambda$"],
      steps: [`$v = ${f2} \\times ${l2} = ${fmt(v2, 2)}$ m/s`], data: { f: f2, lambda: l2 } }));
    // 3. standing wave harmonic
    const n = r.int(1, 4), L3 = r.pick([0.5, 0.6, 0.65, 0.8, 1, 1.2]), v3 = r.pick([120, 180, 240, 300, 400]), f3 = model.standingFreq(n, L3, v3);
    const ord = ["", "1st (fundamental)", "2nd", "3rd", "4th"][n];
    out.push(numP({ q: `A guitar string ${L3} m long is fixed at both ends. Waves travel along it at ${v3} m/s. What is the frequency of its ${ord} harmonic? Round to the nearest hertz.`,
      value: Math.round(f3), tol: 1, unit: "Hz",
      hints: [`Harmonic $n$ fits $n$ half-wavelengths: $\\lambda_n = \\dfrac{2L}{n}$.`, "Then $f_n = \\dfrac{v}{\\lambda_n} = \\dfrac{n v}{2L}$."],
      steps: [`$\\lambda_{${n}} = \\dfrac{2 \\times ${L3}}{${n}} = ${fmt(2 * L3 / n, 3)}$ m`, `$f_{${n}} = \\dfrac{${v3}}{${fmt(2 * L3 / n, 3)}} \\approx ${Math.round(f3)}$ Hz`],
      data: { n, L: L3, v: v3 } }));
    // 4. conceptual
    const k = r.int(0, 2);
    if (k === 0) {
      const m = r.pick([2, 3, 4]);
      out.push(choiceP(r, { q: `A wave's frequency is made ${m} times higher, but it stays in the same medium. What happens to its wavelength?`,
        correct: `It becomes ${m} times shorter`, wrong: [`It becomes ${m} times longer`, "It stays the same", `It becomes ${m * m} times shorter`],
        hints: ["The medium sets the speed, so $v$ stays the same in $v = f\\lambda$."], steps: [`With $v$ fixed, $\\lambda = \\dfrac{v}{f}$: ${m} times the frequency gives $\\dfrac{1}{${m}}$ of the wavelength.`], data: { kind: "freq", m } }));
    } else if (k === 1) {
      out.push(choiceP(r, { q: "On a standing wave, how far apart are two neighbouring nodes?",
        correct: "Half a wavelength", wrong: ["One wavelength", "A quarter of a wavelength", "Two wavelengths"],
        hints: ["Each loop of a standing wave runs from one node to the next."], steps: ["One full wavelength contains two loops, so neighbouring nodes are $\\dfrac{\\lambda}{2}$ apart."], data: { kind: "nodes" } }));
    } else {
      out.push(choiceP(r, { q: "Which change makes a sound **louder** without changing its pitch?",
        correct: "A bigger amplitude", wrong: ["A higher frequency", "A shorter wavelength", "A lower frequency"],
        hints: ["Pitch depends on frequency. What else describes a wave?"], steps: ["Loudness depends on amplitude (how far the air is pushed); pitch depends on frequency. Keep the frequency and raise the amplitude."], data: { kind: "loud" } }));
    }
    return out;
  },
};
