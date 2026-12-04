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

/* =========================== forces: pure model =========================== */
const SURFACES = { ice: ["Ice", 0.05, 0.03], wood: ["Wood floor", 0.4, 0.3], carpet: ["Carpet", 0.7, 0.55] };
const OBJECTS = [["10", "Small box (10 kg)"], ["50", "Crate (50 kg)"], ["120", "Fridge (120 kg)"], ["300", "Piano (300 kg)"]];
const VMAX = 25;
const int = (x) => { const t = String(Math.round(x)); return t === "-0" ? "0" : t; };

export const model = {
  SURFACES, VMAX,
  // All forces on the object (positive = right). Static friction cancels the push until it exceeds muS*N.
  forces({ applied, mass, v = 0, frictionOn = true, muS = 0.4, muK = 0.3, g = 9.81 }) {
    const normal = mass * g;
    let friction = 0;
    if (frictionOn) {
      if (Math.abs(v) < 1e-9) friction = Math.abs(applied) <= muS * normal ? -applied : -Math.sign(applied) * muK * normal;
      else friction = -Math.sign(v) * muK * normal;
    }
    const net = applied + friction;
    return { normal, weight: normal, friction, net, a: net / mass };
  },
  netForce: (list) => list.reduce((s, f) => s + f, 0),
  // Advance {x, v} by dt. Kinetic friction can bring the object to rest but never reverses it.
  step(s, dt, p) {
    const F = model.forces({ ...p, v: s.v });
    let v2 = s.v + F.a * dt;
    if (p.frictionOn && s.v !== 0 && Math.sign(v2) !== Math.sign(s.v)) v2 = 0;
    v2 = clamp(v2, -VMAX, VMAX);
    return { x: s.x + (s.v + v2) / 2 * dt, v: v2 };
  },
  stoppingDistance: (v, muK, g = 9.81) => v * v / (2 * muK * g),
  maxStatic: (mass, muS, g = 9.81) => muS * mass * g,
};

/* =========================== forces: sim =========================== */
export default {
  id: "forces",
  title: "Forces & motion",
  area: "science",
  category: "physics",
  grades: ["3", "4", "5", "6", "7", "8", "9"],
  icon: "📦",
  desc: "Push a crate across ice, wood or carpet and see how applied force, friction and net force decide its motion.",
  lesson: `# What to explore
Use the **applied force** slider or the push buttons to shove the object. Watch the coloured arrows: the push, **friction**, and the **net force** (what's left over when you add them up). The graph underneath records the speed.

Try pushing gently on carpet — does the object move at all? Then turn friction off and push with the same force. Try a light box and a heavy piano.

# The science
Forces are pushes and pulls with a size (in newtons, N) and a direction. Only the **net force** changes how an object moves. Newton's second law says
$a = \\dfrac{F_{net}}{m}$
so a bigger net force gives a bigger acceleration, and a bigger mass gives a smaller one.

**Friction** between surfaces opposes sliding. When the object is still, *static* friction matches your push up to a limit of $\\mu_s N$, so nothing moves. Once it slides, *kinetic* friction $\\mu_k m g$ acts against the motion. If your push exactly balances friction, the net force is zero and the object keeps moving at a **constant speed** — no force is needed to keep moving, only to change speed.`,

  mount(root, ctx) {
    const K = makeKit("forces", root, ctx);
    const S = { applied: 0, mass: 50, frictionOn: true, surface: "wood", x: 0, v: 0, t: 0, hist: [], capped: false, showNW: false, last: null };
    const params = () => ({ applied: S.applied, mass: S.mass, frictionOn: S.frictionOn, muS: SURFACES[S.surface][1], muK: SURFACES[S.surface][2], g: 9.81 });
    const reset = () => { S.x = 0; S.v = 0; S.t = 0; S.hist = []; S.capped = false; };

    const view = K.canvas({ aspect: 0.62, minH: 300, maxH: 600, label: "Object on the ground with force arrows and a speed graph", draw: () => draw() });

    function advance(dt) {
      const sub = Math.max(2, Math.ceil(dt / 0.005)), h2 = dt / sub;
      for (let i = 0; i < sub; i++) {
        const n = model.step(S, h2, params());
        S.capped = Math.abs(n.v) >= VMAX - 1e-9;
        S.x = n.x; S.v = n.v; S.t += h2;
      }
      S.hist.push([S.t, S.v]);
      while (S.hist.length && S.hist[0][0] < S.t - 10) S.hist.shift();
    }
    const loop = K.loop((dt) => { advance(dt); draw(); update(); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const graphH = Math.max(90, hh * 0.3), groundY = hh - graphH - 58, ppm = clamp(w / 14, 30, 80);
      // ground with scrolling metre ticks (camera follows object)
      g.fillStyle = S.surface === "ice" ? "#7dd3fc" : S.surface === "carpet" ? "#b45309" : "#a16207";
      g.globalAlpha = 0.35; g.fillRect(0, groundY, w, 14); g.globalAlpha = 1;
      g.strokeStyle = c.muted; g.lineWidth = 1;
      const cx = w / 2, first = Math.floor(S.x - cx / ppm) - 1;
      for (let m = first; m < first + w / ppm + 3; m++) {
        const X = cx + (m - S.x) * ppm;
        g.beginPath(); g.moveTo(X, groundY); g.lineTo(X, groundY + (m % 5 ? 6 : 14)); g.stroke();
        if (m % 5 === 0) label(g, m + " m", X, groundY + 27, c.muted, 11, "center");
      }
      g.beginPath(); g.moveTo(0, groundY); g.lineTo(w, groundY); g.strokeStyle = c.text; g.stroke();
      // object
      const side = clamp(28 + Math.sqrt(S.mass) * 4, 34, 110), bx = cx - side / 2, by = groundY - side;
      g.fillStyle = "#c08a4a"; g.fillRect(bx, by, side, side);
      g.strokeStyle = "#6b4423"; g.lineWidth = 2; g.strokeRect(bx, by, side, side);
      g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + side, by + side); g.moveTo(bx + side, by); g.lineTo(bx, by + side); g.stroke();
      label(g, int(S.mass) + " kg", cx, by + side / 2 + 4, "#fff", 12, "center");
      // stick figure pushing
      if (Math.abs(S.applied) > 0) {
        const dir = Math.sign(S.applied), hx = dir > 0 ? bx - 4 : bx + side + 4, fx = hx - dir * 30, top = groundY - 70;
        g.strokeStyle = c.text; g.lineWidth = 3; g.lineCap = "round";
        g.beginPath(); g.arc(fx - dir * 6, top, 9, 0, 2 * Math.PI); g.stroke();
        g.beginPath(); g.moveTo(fx - dir * 4, top + 9); g.lineTo(fx + dir * 4, groundY - 30);
        g.lineTo(fx - dir * 14, groundY); g.moveTo(fx + dir * 4, groundY - 30); g.lineTo(fx + dir * 10, groundY);
        g.moveTo(fx, top + 20); g.lineTo(hx, by + side * 0.45); g.stroke();
      }
      // arrows (scaled); horizontal ones start at the centre, labels sit beyond the tips
      const F = model.forces({ ...params(), v: S.v }), fs = (w * 0.4) / 500;
      const tipLabel = (x1, y, val, txt, col) => {
        const d = Math.sign(val), x2 = x1 + val * fs;
        arrow(g, x1, y, x2, y, col, 4, 12);
        label(g, txt, x2 + d * 6, y + 4, col, 12, d > 0 ? "left" : "right");
      };
      if (Math.abs(S.applied) >= 0.5) tipLabel(cx, by + side * 0.35, S.applied, "Applied " + int(Math.abs(S.applied)) + " N", "#ea580c");
      if (Math.abs(F.friction) >= 0.5) {
        const d = Math.sign(F.friction), x2 = cx + F.friction * fs;
        arrow(g, cx, groundY + 7, x2, groundY + 7, "#dc2626", 4, 12);
        label(g, "Friction " + int(Math.abs(F.friction)) + " N", (cx + x2) / 2, groundY + 46, "#dc2626", 12, "center");
      }
      if (Math.abs(F.net) >= 0.5) tipLabel(cx, 22, F.net, "Net " + int(Math.abs(F.net)) + " N", "#16a34a");
      else label(g, "Net force 0 N", cx, 26, "#16a34a", 12, "center");
      if (S.showNW) {
        const vs = clamp(F.weight * 0.05, 18, Math.max(18, by - 44));
        arrow(g, cx, by, cx, by - vs, "#7c3aed", 3);
        label(g, "Normal " + int(F.normal) + " N", cx + 6, by - vs + 8, "#7c3aed", 11);
        arrow(g, cx + side * 0.25, by + side / 2, cx + side * 0.25, by + side / 2 + vs, "#2563eb", 3);
        label(g, "Weight " + int(F.weight) + " N", cx + side * 0.25 + 6, by + side / 2 + vs, "#2563eb", 11);
      }
      if (S.capped) label(g, "Speed limit reached (25 m/s)!", w / 2, 20, c.accent, 14, "center");
      // speed graph
      const gy = hh - graphH + 6, gh = graphH - 26, gx = 40, gw = w - 52;
      g.strokeStyle = c.line; g.lineWidth = 1; g.strokeRect(gx, gy, gw, gh);
      g.beginPath(); g.moveTo(gx, gy + gh / 2); g.lineTo(gx + gw, gy + gh / 2); g.stroke();
      label(g, "+25", gx - 4, gy + 9, c.muted, 10, "right"); label(g, "0", gx - 4, gy + gh / 2 + 4, c.muted, 10, "right"); label(g, "−25", gx - 4, gy + gh, c.muted, 10, "right");
      label(g, "Speed (m/s) over the last 10 s", gx + 4, gy + gh + 14, c.muted, 11);
      g.strokeStyle = c.accent; g.lineWidth = 2; g.beginPath();
      S.hist.forEach(([t, v], i) => { const X = gx + gw - (S.t - t) / 10 * gw, Y = gy + gh / 2 - v / VMAX * gh / 2; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
    }

    const out = K.readouts([["Fa", "Applied force"], ["Ff", "Friction"], ["Fn", "Net force"], ["a", "Acceleration"], ["v", "Speed"], ["x", "Position"]]);
    function update() {
      const F = model.forces({ ...params(), v: S.v });
      S.last = F;
      out.set("Fa", int(S.applied) + " N"); out.set("Ff", int(F.friction) + " N"); out.set("Fn", int(F.net) + " N");
      out.set("a", fmt(Math.abs(S.v) >= VMAX - 1e-9 && Math.sign(F.a) === Math.sign(S.v) ? 0 : F.a, 2) + " m/s²");
      out.set("v", fmt(S.v, 2) + " m/s"); out.set("x", fmt(S.x, 1) + " m");
    }

    const force = K.slider({ label: "Applied force (+ is right)", min: -500, max: 500, step: 10, value: 0, fmt: (v) => int(v) + " N", onInput: (v) => { S.applied = v; draw(); update(); } });
    const setF = (v) => { S.applied = clamp(v, -500, 500); force.set(S.applied); draw(); update(); K.changed(); };
    const pushBtns = h("div", { class: K.P + "btns" },
      K.button("◀ Push left", () => setF(S.applied - 50)), K.button("Stop pushing", () => setF(0)), K.button("Push right ▶", () => setF(S.applied + 50)));
    const mass = K.slider({ label: "Mass", min: 5, max: 300, step: 5, value: 50, fmt: (v) => v + " kg", onInput: (v) => { S.mass = v; draw(); update(); } });
    const obj = K.select({ label: "Object", value: "50", options: OBJECTS, onChange: (v) => { S.mass = Number(v); mass.set(S.mass); draw(); update(); } });
    const fric = K.toggle({ label: "Friction on", checked: true, onChange: (v) => { S.frictionOn = v; update(); } });
    const surf = K.select({ label: "Surface", value: "wood", options: Object.entries(SURFACES).map(([k, [n, s, kk]]) => [k, `${n} (μs ${s}, μk ${kk})`]), onChange: (v) => { S.surface = v; draw(); update(); } });
    const nw = K.toggle({ label: "Show weight & normal force", onChange: (v) => { S.showNW = v; draw(); } });

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { advance(1 / 10); draw(); update(); }, onReset: () => { reset(); draw(); update(); } })],
      [K.heading("Push"), force.el, pushBtns, K.heading("Object & surface"), obj.el, mass.el, fric.el, surf.el, nw.el, K.heading("Readouts"), out.el]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const F = model.forces({ ...params(), v: S.v });
        return { applied: S.applied, mass: S.mass, frictionOn: S.frictionOn, surface: S.surface, muS: params().muS, muK: params().muK,
          v: S.v, x: S.x, a: F.a, net: F.net, friction: F.friction, t: S.t, running: loop.running };
      },
    };
  },

  challenges: [
    { text: "With friction **on**, get an object of **100 kg or more** sliding on wood or carpet.",
      check: (s) => s.frictionOn && s.muS >= 0.4 && s.mass >= 100 && Math.abs(s.v) > 0.1,
      hint: "Static friction holds until your push is bigger than $\\mu_s m g$. For 120 kg on wood that's $0.4 \\times 120 \\times 9.81 \\approx 471$ N." },
    { text: "Push with **at least 100 N** but keep the object perfectly still, with friction on.",
      check: (s) => s.frictionOn && Math.abs(s.applied) >= 100 && s.v === 0 && Math.abs(s.friction + s.applied) < 1e-6,
      hint: "Use a heavy object on carpet: static friction can match a push up to $\\mu_s m g$." },
    { text: "Keep the object moving at a **constant speed** (faster than 0.5 m/s) while friction is on.",
      check: (s) => s.frictionOn && Math.abs(s.v) > 0.5 && Math.abs(s.a) < 0.05 && s.applied !== 0,
      hint: "Get it moving, then reduce the push until it exactly equals kinetic friction $\\mu_k m g$. The net force becomes (almost) 0 — an acceleration under 0.05 m/s² counts." },
    { text: "Reach a speed of **10 m/s**.",
      check: (s) => Math.abs(s.v) >= 10,
      hint: "Turn friction off or pick ice, use a light object, and push hard for a few seconds." },
    { text: "With friction **off**, give a **50 kg** crate an acceleration of exactly **2 m/s²**.",
      check: (s) => !s.frictionOn && s.mass === 50 && Math.abs(s.a - 2) < 0.05,
      hint: "$F = m a = 50 \\times 2$ newtons." },
  ],

  quiz(r) {
    const out = [];
    const g = 9.81;
    // 1. Newton's second law
    const m1 = r.pick([2, 4, 5, 8, 10, 20, 25, 40, 50]), F1 = r.int(2, 30) * 5, a1 = F1 / m1;
    out.push(numP({
      q: `A net force of ${F1} N acts on a ${m1} kg cart on a frictionless track. What is its acceleration, to 2 decimal places?`,
      value: round(a1, 2), tol: 0.01, unit: "m/s²",
      hints: ["Newton's second law: $a = \\dfrac{F_{net}}{m}$."],
      steps: [`$a = \\dfrac{${F1}}{${m1}} = ${fmt(a1, 2)}\\ \\text{m/s}^2$`], data: { F: F1, m: m1 },
    }));
    // 2. with kinetic friction
    const m2 = r.pick([10, 20, 25, 40, 50]), mu = r.pick([0.1, 0.2, 0.25, 0.3]), fk = mu * m2 * g;
    const F2 = Math.ceil((fk + r.int(10, 80)) / 10) * 10, a2 = (F2 - fk) / m2;
    out.push(numP({
      q: `A ${m2} kg box is already sliding across a floor. You push it with ${F2} N, and the coefficient of kinetic friction is ${mu}. Use $g = 9.81\\ \\text{m/s}^2$. What is the box's acceleration, to 2 decimal places?`,
      value: round(a2, 2), tol: 0.02, unit: "m/s²",
      hints: ["Friction force: $f = \\mu_k m g$.", "Net force = push − friction, then divide by mass."],
      steps: [`$f = ${mu} \\times ${m2} \\times 9.81 = ${fmt(fk, 2)}$ N`, `$F_{net} = ${F2} - ${fmt(fk, 2)} = ${fmt(F2 - fk, 2)}$ N`, `$a = \\dfrac{${fmt(F2 - fk, 2)}}{${m2}} \\approx ${fmt(a2, 2)}\\ \\text{m/s}^2$`],
      data: { m: m2, mu, F: F2, g },
    }));
    // 3. conceptual
    if (r.chance()) {
      const F3 = r.int(4, 20) * 10;
      out.push(choiceP(r, { q: `A crate slides across a floor at a steady ${r.int(1, 4)} m/s while someone pushes it with ${F3} N. What is the friction force on the crate?`,
        correct: `${F3} N, opposite the push`, wrong: [`0 N`, `More than ${F3} N`, `Less than ${F3} N, opposite the push`, `${F3} N, in the same direction as the push`],
        hints: ["Steady speed means no acceleration.", "No acceleration means the net force is zero."],
        steps: [`Constant velocity → $F_{net} = 0$, so friction exactly balances the push: ${F3} N backwards.`], data: { variant: "constant", F: F3 } }));
    } else {
      const m3 = r.pick([20, 40, 60, 80]), muS = r.pick([0.3, 0.5, 0.6]), max = muS * m3 * g, push = Math.floor(max * r.float(0.3, 0.8) / 10) * 10 || 10;
      out.push(choiceP(r, { q: `A ${m3} kg crate at rest can resist up to ${int(max)} N of static friction. Someone pushes it with ${push} N. What happens?`,
        correct: `It stays still; friction is ${push} N`, wrong: [`It stays still; friction is ${int(max)} N`, "It starts to slide", `It slides; friction is ${push} N`],
        hints: ["Static friction only needs to be as large as the push, up to its limit."],
        steps: [`${push} N is less than the ${int(max)} N limit, so static friction matches the push exactly (${push} N) and the net force is 0.`], data: { variant: "static", m: m3, muS, push } }));
    }
    // 4. stopping distance
    const v4 = r.int(2, 12), mu4 = r.pick([0.1, 0.2, 0.3, 0.5]), d = model.stoppingDistance(v4, mu4, g);
    out.push(numP({
      q: `A sled is moving at ${v4} m/s when it starts sliding on a rough patch with a kinetic friction coefficient of ${mu4}. How far does it slide before stopping? Use $g = 9.81\\ \\text{m/s}^2$ and give metres to 1 decimal place.`,
      value: round(d, 1), tol: 0.1, unit: "m",
      hints: ["Friction gives a deceleration of $a = \\mu_k g$.", "Use $v^2 = 2 a d$, so $d = \\dfrac{v^2}{2 \\mu_k g}$."],
      steps: [`$a = ${mu4} \\times 9.81 = ${fmt(mu4 * g, 3)}\\ \\text{m/s}^2$`, `$d = \\dfrac{${v4}^2}{2 \\times ${fmt(mu4 * g, 3)}} \\approx ${fmt(d, 1)}$ m`],
      data: { v: v4, mu: mu4, g },
    }));
    return out;
  },
};
