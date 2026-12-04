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

/* =========================== momentum: pure model =========================== */
const TRACK = 4;   // metres of air track
export const model = {
  TRACK,
  momentum: (m, v) => m * v,
  ke: (m, v) => 0.5 * m * v * v,
  // 1-D collision with coefficient of restitution e (0 = perfectly inelastic, 1 = perfectly elastic).
  // From m1v1 + m2v2 = m1v1' + m2v2' and v2' − v1' = e (v1 − v2).
  collide(m1, v1, m2, v2, e) {
    const P = m1 * v1 + m2 * v2, M = m1 + m2;
    return { v1: (P + m2 * e * (v2 - v1)) / M, v2: (P + m1 * e * (v1 - v2)) / M };
  },
  restitution: (v1, v2, v1f, v2f) => (v2f - v1f) / (v1 - v2),
  cartWidth: (m) => 0.22 + 0.06 * Math.sqrt(m),
  // Will two carts (1 on the left) ever meet? Only if cart 1 is catching up.
  willCollide: (v1, v2) => v1 > v2,
  initialState: () => ({ m1: 1, m2: 1, v1: 1, v2: 0, e: 1, x1: 0.9, x2: 2.4, u1: 1, u2: 0, collided: false, v1f: null, v2f: null, t: 0, running: false }),
  snapshot(S) {
    const pB = S.m1 * S.v1 + S.m2 * S.v2, kB = model.ke(S.m1, S.v1) + model.ke(S.m2, S.v2);
    const done = S.collided;
    const pA = done ? S.m1 * S.v1f + S.m2 * S.v2f : null, kA = done ? model.ke(S.m1, S.v1f) + model.ke(S.m2, S.v2f) : null;
    return { m1: S.m1, m2: S.m2, v1: S.v1, v2: S.v2, e: S.e, collided: done, v1f: S.v1f, v2f: S.v2f,
      pBefore: pB, pAfter: pA, keBefore: kB, keAfter: kA, keLost: done ? kB - kA : null, willCollide: model.willCollide(S.v1, S.v2), running: !!S.running };
  },
};

/* =========================== momentum: sim =========================== */
const ID = "momentum";
export default {
  id: ID,
  title: "Collisions on an air track",
  area: "science",
  category: "physics",
  grades: ["8", "9", "10", "11", "12", "college"],
  icon: "🛤️",
  desc: "Crash two carts on a frictionless track and compare momentum and kinetic energy before and after, from bouncy to sticky.",
  topics: ["momentum", "collisions", "kinetic energy", "conservation", "elastic", "inelastic", "impulse", "newton's laws", "restitution"],
  lesson: `# What to try
Set each cart's **mass** and **velocity** (positive means moving right), choose how bouncy the bumpers are, then press **Launch**. The bars compare the total **momentum** and **kinetic energy** before and after the crash.

Start with two equal carts, one at rest, and a perfectly bouncy collision. Then make the collision sticky. Try a heavy cart hitting a light one, and a light cart hitting a heavy one. Which quantity always survives the crash? Which one can disappear?

# The physics
**Momentum** is $p = mv$, and it has a direction. When two carts push on each other, the forces are equal and opposite (Newton's third law) and act for the same time, so whatever momentum one cart gains the other loses. With no outside push, total momentum is **conserved** in every collision:
$m_1v_1 + m_2v_2 = m_1v_1' + m_2v_2'$

**Kinetic energy** $\\tfrac{1}{2}mv^2$ is a different story. The **coefficient of restitution** $e$ compares how fast the carts separate with how fast they approached: $v_2' - v_1' = e\\,(v_1 - v_2)$. With $e = 1$ (perfectly elastic) no kinetic energy is lost. With $e = 0$ (perfectly inelastic) the carts stick together and the largest possible share of kinetic energy turns into heat, sound and squashed bumpers. Solving the two equations together gives
$v_1' = \\dfrac{m_1v_1 + m_2v_2 + m_2e(v_2 - v_1)}{m_1 + m_2}$
and a matching formula for $v_2'$.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    const view = K.canvas({ aspect: 0.5, minH: 240, maxH: 520, label: "Two carts on an air track with momentum and energy bars", draw: () => draw() });
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });

    const place = () => { S.x1 = 0.9; S.x2 = 2.4; S.u1 = S.v1; S.u2 = S.v2; S.collided = false; S.v1f = null; S.v2f = null; S.t = 0; };
    function hit() {
      const r = model.collide(S.m1, S.u1, S.m2, S.u2, S.e);
      S.v1f = r.v1; S.v2f = r.v2; S.u1 = r.v1; S.u2 = r.v2; S.collided = true;
      msg.textContent = S.e === 0 ? "Stuck together!" : S.e === 1 ? "Perfectly elastic bounce." : "Collision!";
      K.changed();
    }
    function advance(dt) {
      const w1 = model.cartWidth(S.m1), w2 = model.cartWidth(S.m2);
      const sub = 8;
      for (let i = 0; i < sub; i++) {
        const h2 = dt / sub;
        S.x1 += S.u1 * h2; S.x2 += S.u2 * h2;
        // carts touch and are closing in
        if (!S.collided && S.x2 - S.x1 <= (w1 + w2) / 2 && S.u1 > S.u2) { S.x1 = S.x2 - (w1 + w2) / 2; hit(); }
        else if (S.collided && S.x2 - S.x1 < (w1 + w2) / 2 && S.u1 > S.u2) { // second touch (rare): stay apart
          const r = model.collide(S.m1, S.u1, S.m2, S.u2, S.e); S.u1 = r.v1; S.u2 = r.v2;
        }
        // soft buffers stop a cart at the ends of the track
        if (S.x1 - w1 / 2 < 0) { S.x1 = w1 / 2; S.u1 = 0; }
        if (S.x2 + w2 / 2 > TRACK) { S.x2 = TRACK - w2 / 2; S.u2 = 0; }
        if (S.x1 + w1 / 2 > TRACK) { S.x1 = TRACK - w1 / 2; S.u1 = 0; }
        if (S.x2 - w2 / 2 < 0) { S.x2 = w2 / 2; S.u2 = 0; }
      }
      S.t += dt;
      if ((S.u1 === 0 && S.u2 === 0) || S.t > 30) loop.stop();
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      const pad = 16, s = (w - 2 * pad) / TRACK, ty = hh * 0.36;
      g.fillStyle = c.line; g.fillRect(pad, ty, w - 2 * pad, 8);
      for (let i = 0; i <= TRACK; i++) { g.fillStyle = c.muted; g.fillRect(pad + i * s - 1, ty + 8, 2, 6); label(g, i + " m", pad + i * s, ty + 26, c.muted, 11, "center"); }
      g.fillStyle = c.muted; g.fillRect(pad - 6, ty - 26, 6, 34); g.fillRect(w - pad, ty - 26, 6, 34);
      const cart = (x, m, col, name, u) => {
        const cw = model.cartWidth(m) * s, chh = 18 + 8 * Math.sqrt(m), X0 = pad + x * s - cw / 2;
        g.fillStyle = col; g.fillRect(X0, ty - chh - 2, cw, chh);
        g.strokeStyle = c.text; g.lineWidth = 1; g.strokeRect(X0, ty - chh - 2, cw, chh);
        label(g, `${name} ${fmt(m, 1)} kg`, X0 + cw / 2, ty - chh / 2 + 2, "#fff", 12, "center");
        if (Math.abs(u) > 0.005) arrow(g, X0 + cw / 2, ty - chh - 12, X0 + cw / 2 + u * 40, ty - chh - 12, col, 3, 9);
        label(g, `${fmt(u, 2)} m/s`, X0 + cw / 2, ty - chh - 20, c.text, 12, "center");
      };
      cart(S.x1, S.m1, "#2563eb", "A", S.u1);
      cart(S.x2, S.m2, "#dc2626", "B", S.u2);
      // bars: momentum and KE, before vs after
      const st = model.snapshot(S), by = hh - 22, bh = hh - ty - 70;
      const maxP = Math.max(0.5, Math.abs(st.pBefore), Math.abs(st.pAfter || 0), S.m1 * Math.abs(S.v1) + S.m2 * Math.abs(S.v2));
      const maxK = Math.max(0.5, st.keBefore);
      const bar = (x, val, max, col, lab, signed) => {
        const bw = Math.min(40, w * 0.07), zero = signed ? by - bh / 2 : by, hgt = (val == null ? 0 : val / max) * (signed ? bh / 2 : bh);
        g.fillStyle = c.panel; g.fillRect(x, by - bh, bw, bh); g.strokeStyle = c.line; g.strokeRect(x, by - bh, bw, bh);
        if (val != null) { g.fillStyle = col; g.fillRect(x, zero - Math.max(0, hgt), bw, Math.abs(hgt)); }
        if (signed) { g.strokeStyle = c.muted; g.beginPath(); g.moveTo(x - 3, zero); g.lineTo(x + bw + 3, zero); g.stroke(); }
        label(g, lab, x + bw / 2, by + 14, c.muted, 11, "center");
        label(g, val == null ? "?" : fmt(val, 2), x + bw / 2, by - bh - 4, c.text, 11, "center");
      };
      const bw = Math.min(40, w * 0.07), x0 = w * 0.08;
      label(g, "Momentum (kg·m/s)", x0, by - bh - 20, c.muted, 12);
      bar(x0, st.pBefore, maxP, "#7c3aed", "before", true);
      bar(x0 + bw + 14, st.pAfter, maxP, "#7c3aed", "after", true);
      const x1 = w * 0.55;
      label(g, "Kinetic energy (J)", x1, by - bh - 20, c.muted, 12);
      bar(x1, st.keBefore, maxK, "#16a34a", "before", false);
      bar(x1 + bw + 14, st.keAfter, maxK, "#16a34a", "after", false);
      if (st.collided && st.keLost > 1e-9) bar(x1 + 2 * (bw + 14), st.keLost, maxK, "#f97316", "lost", false);
    }

    const out = K.readouts([["v1f", "A after"], ["v2f", "B after"], ["pB", "Momentum before"], ["pA", "Momentum after"], ["kB", "KE before"], ["kA", "KE after"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("v1f", st.collided ? fmt(st.v1f, 2) + " m/s" : "?");
      out.set("v2f", st.collided ? fmt(st.v2f, 2) + " m/s" : "?");
      out.set("pB", fmt(st.pBefore, 2) + " kg·m/s");
      out.set("pA", st.collided ? fmt(st.pAfter, 2) + " kg·m/s" : "?");
      out.set("kB", fmt(st.keBefore, 2) + " J");
      out.set("kA", st.collided ? fmt(st.keAfter, 2) + " J" : "?");
    }

    const loop = K.loop((dt) => { advance(dt); draw(); update(); });
    const launch = K.button("Launch", () => {
      if (loop.running) { loop.stop(); return; }
      if (S.collided || S.t > 0) place();
      if (!model.willCollide(S.v1, S.v2)) msg.textContent = "These carts will never meet: cart A must be moving right faster than cart B.";
      else msg.textContent = "";
      if (K.reduced) {
        // jump straight to just after the collision
        if (model.willCollide(S.v1, S.v2)) {
          const w1 = model.cartWidth(S.m1), w2 = model.cartWidth(S.m2), gap = S.x2 - S.x1 - (w1 + w2) / 2, tc = gap / (S.v1 - S.v2);
          S.x1 += S.v1 * tc; S.x2 += S.v2 * tc; hit(); S.x1 += S.u1 * 0.4; S.x2 += S.u2 * 0.4; S.t = tc + 0.4;
          S.x1 = clamp(S.x1, w1 / 2, TRACK - w1 / 2); S.x2 = clamp(S.x2, w2 / 2, TRACK - w2 / 2);
        }
        draw(); update(); K.changed(); return;
      }
      loop.start(); K.changed();
    }, { "aria-pressed": "false" });
    loop.onstate = (on) => { S.running = on; launch.textContent = on ? "Pause" : "Launch"; launch.setAttribute("aria-pressed", String(on)); };
    const resetB = K.button("Reset", () => { loop.stop(); place(); msg.textContent = ""; draw(); update(); K.changed(); });

    const changed = () => { loop.stop(); place(); draw(); update(); };
    const m1S = K.slider({ label: "Mass of cart A", min: 0.5, max: 5, step: 0.5, value: S.m1, fmt: (v) => fmt(v, 1) + " kg", onInput: (v) => { S.m1 = v; changed(); } });
    const v1S = K.slider({ label: "Velocity of cart A", min: -3, max: 3, step: 0.1, value: S.v1, fmt: (v) => fmt(v, 1) + " m/s", onInput: (v) => { S.v1 = v; changed(); } });
    const m2S = K.slider({ label: "Mass of cart B", min: 0.5, max: 5, step: 0.5, value: S.m2, fmt: (v) => fmt(v, 1) + " kg", onInput: (v) => { S.m2 = v; changed(); } });
    const v2S = K.slider({ label: "Velocity of cart B", min: -3, max: 3, step: 0.1, value: S.v2, fmt: (v) => fmt(v, 1) + " m/s", onInput: (v) => { S.v2 = v; changed(); } });
    const eS = K.slider({ label: "Bounciness (restitution e)", min: 0, max: 1, step: 0.05, value: S.e, fmt: (v) => (v === 1 ? "1 (perfectly elastic)" : v === 0 ? "0 (sticky)" : fmt(v, 2)), onInput: (v) => { S.e = v; changed(); } });
    const preset = (o) => { Object.assign(S, o); m1S.set(S.m1); m2S.set(S.m2); v1S.set(S.v1); v2S.set(S.v2); eS.set(S.e); changed(); msg.textContent = ""; K.changed(); };
    const presets = h("div", { class: K.P + "btns" },
      K.button("Elastic", () => preset({ e: 1 })), K.button("Sticky", () => preset({ e: 0 })),
      K.button("Heavy hits light", () => preset({ m1: 4, m2: 1, v1: 1, v2: 0 })), K.button("Head-on", () => preset({ m1: 2, m2: 2, v1: 1.5, v2: -1.5 })));

    K.layout([view.el, h("div", { class: K.P + "btns" }, launch, resetB), msg],
      [K.heading("Cart A (left, blue)"), m1S.el, v1S.el, K.heading("Cart B (right, red)"), m2S.el, v2S.el, K.heading("Collision"), eS.el, presets, out.el,
        h("p", { class: K.P + "note", text: "Positive velocity means moving right. The track has no friction; soft buffers stop carts at the ends." })]);
    update();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "With **equal masses** and a **perfectly elastic** collision, make the moving cart **stop dead** after the hit.",
      check: (s) => s.collided && s.m1 === s.m2 && s.e === 1 && Math.abs(s.v1) > 0 && Math.abs(s.v1f) < 0.01,
      hint: "Equal masses, $e = 1$, and cart B parked at 0 m/s. The carts swap velocities." },
    { text: "Make a collision that turns **at least half** of the kinetic energy into other forms.",
      check: (s) => s.collided && s.keAfter <= 0.5 * s.keBefore + 1e-9,
      hint: "Lower the bounciness to 0 (sticky). With equal masses and one at rest, exactly half the KE is lost." },
    { text: "Send cart B off at more than **1.5 times** cart A's starting speed.",
      check: (s) => s.collided && s.v1 > 0 && s.v2f >= 1.5 * s.v1,
      hint: "A heavy cart hitting a light, parked cart in an elastic collision can launch it at almost twice its own speed." },
    { text: "Make cart A **bounce backwards** after hitting cart B.",
      check: (s) => s.collided && s.v1 > 0 && s.v1f < -0.01,
      hint: "A light cart bouncing off a heavier one rebounds: try A = 1 kg, B = 4 kg, with $e$ near 1." },
  ],

  quiz(r) {
    const out = [];
    // 1. sticky collision
    const m1 = r.pick([1, 2, 3, 4]), m2 = r.pick([1, 2, 3, 5]), v1 = r.pick([1, 2, 3, 4, 6]);
    const vf = model.collide(m1, v1, m2, 0, 0).v1;
    out.push(numP({
      q: `A ${m1} kg cart moving at ${v1} m/s hits a parked ${m2} kg cart and they stick together. What is their speed afterwards, to 2 decimal places?`,
      value: round(vf, 2), tol: 0.01, unit: "m/s",
      hints: ["Momentum before = momentum after.", `Before: $${m1} \\times ${v1} = ${m1 * v1}$ kg·m/s. After, both move together with total mass ${m1 + m2} kg.`],
      steps: [`$v' = \\dfrac{${m1} \\times ${v1}}{${m1} + ${m2}} = \\dfrac{${m1 * v1}}{${m1 + m2}} \\approx ${fmt(vf, 2)}$ m/s`],
      data: { m1, v1, m2, v2: 0, e: 0 },
    }));
    // 2. momentum value
    const m = r.pick([0.5, 1.5, 2, 2.5, 4, 8]), v = r.pick([-3, -2, 1.5, 2, 3, 5]);
    out.push(numP({
      q: `What is the momentum of a ${m} kg cart moving at ${v} m/s (positive = right)? Include the sign.`,
      value: round(m * v, 2), tol: 0.01, unit: "kg·m/s",
      hints: ["$p = mv$, and the sign of $v$ carries the direction."],
      steps: [`$p = ${m} \\times (${v}) = ${fmt(m * v, 2)}$ kg·m/s`],
      data: { m, v },
    }));
    // 3. KE lost in a sticky collision of equal masses
    const mm = r.pick([1, 2, 3, 4]), vv = r.pick([2, 3, 4, 5, 6]);
    const before = model.ke(mm, vv), after = model.ke(2 * mm, vv / 2);
    out.push(numP({
      q: `Two ${mm} kg carts collide and stick. One was moving at ${vv} m/s, the other was at rest. How many joules of kinetic energy are lost?`,
      value: round(before - after, 2), tol: 0.01, unit: "J",
      hints: ["First find the shared speed after: equal masses sharing momentum move at half the speed.", "Then compare $\\tfrac12 mv^2$ before and after."],
      steps: [`Before: $\\tfrac12 \\times ${mm} \\times ${vv}^2 = ${fmt(before, 2)}$ J`, `After: $\\tfrac12 \\times ${2 * mm} \\times ${fmt(vv / 2, 2)}^2 = ${fmt(after, 2)}$ J`, `Lost: $${fmt(before, 2)} - ${fmt(after, 2)} = ${fmt(before - after, 2)}$ J`],
      data: { m: mm, v: vv },
    }));
    // 4. elastic equal masses (concept)
    const kind = r.int(0, 1);
    if (kind === 0) {
      out.push(choiceP(r, { q: "A moving cart has a perfectly elastic collision with an identical parked cart. What happens?",
        correct: "the first cart stops and the second moves off with its velocity", wrong: ["both carts move together at half speed", "the first cart bounces back at full speed", "both carts stop"],
        hints: ["Elastic + equal masses: what do the formulas give with $m_1 = m_2$ and $e = 1$?"],
        steps: ["With $m_1 = m_2$, $e = 1$ and $v_2 = 0$: $v_1' = 0$ and $v_2' = v_1$. The carts swap velocities."], data: { variant: "swap" } }));
    } else {
      out.push(choiceP(r, { q: "In which kind of collision is kinetic energy conserved as well as momentum?",
        correct: "perfectly elastic", wrong: ["perfectly inelastic", "any collision where the carts stick", "none: kinetic energy is never conserved"],
        hints: ["Momentum is conserved in all collisions; kinetic energy only when nothing is squashed or heated."],
        steps: ["Only a perfectly elastic collision ($e = 1$) keeps the total kinetic energy the same."], data: { variant: "elastic" } }));
    }
    // 5. coefficient of restitution
    const u1 = r.pick([2, 3, 4, 5]), u2 = 0, ee = r.pick([0.2, 0.4, 0.5, 0.6, 0.8]), ma = r.pick([1, 2]), mb = r.pick([1, 2, 3]);
    const res = model.collide(ma, u1, mb, u2, ee);
    out.push(numP({
      q: `Cart A (${ma} kg) hits parked cart B (${mb} kg) at ${u1} m/s. Afterwards A moves at ${fmt(res.v1, 2)} m/s and B at ${fmt(res.v2, 2)} m/s. What is the coefficient of restitution $e$, to 2 decimal places?`,
      value: round(model.restitution(u1, u2, round(res.v1, 2), round(res.v2, 2)), 2), tol: 0.02,
      hints: ["$e = \\dfrac{\\text{speed of separation}}{\\text{speed of approach}} = \\dfrac{v_2' - v_1'}{v_1 - v_2}$"],
      steps: [`$e = \\dfrac{${fmt(res.v2, 2)} - (${fmt(res.v1, 2)})}{${u1} - 0} \\approx ${fmt(model.restitution(u1, u2, round(res.v1, 2), round(res.v2, 2)), 2)}$`],
      data: { m1: ma, m2: mb, v1: u1, v2: u2, e: ee },
    }));
    return out;
  },
};
