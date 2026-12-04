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

/* =========================== simple-machines: pure model =========================== */
const G = 9.8;          // N per kg
const BAR = 2;          // lever length (m)

export const model = {
  G, BAR,
  weight: (kg) => kg * G,
  torque: (F, d) => F * d,
  // Effort needed to balance a load on a lever (moments about the fulcrum).
  leverEffort: (load, loadArm, effortArm) => load * loadArm / effortArm,
  leverMA: (effortArm, loadArm) => effortArm / loadArm,
  // Lever class from positions along the bar: 1 = fulcrum in the middle, 2 = load in the middle, 3 = effort in the middle.
  leverClass(xF, xL, xE) {
    const between = (a, b, c) => (a - b) * (a - c) < 0; // a strictly between b and c
    if (between(xF, xL, xE)) return 1;
    if (between(xL, xF, xE)) return 2;
    if (between(xE, xF, xL)) return 3;
    return 0; // two things share a spot: not a working lever
  },
  // Net turning effect (load side positive); balanced when |net| is within tol of the load's moment.
  leverNet: (load, xL, effort, xE, xF) => load * Math.abs(xL - xF) - effort * Math.abs(xE - xF),
  leverBalanced(load, xL, effort, xE, xF, tol = 0.02) {
    const mL = load * Math.abs(xL - xF);
    return mL > 0 && Math.abs(model.leverNet(load, xL, effort, xE, xF)) <= tol * mL;
  },
  // Pulleys: ideal mechanical advantage = number of rope strands holding up the load.
  pulleyMA: (strands) => strands,
  pulleyEffort: (load, strands, efficiency = 1) => load / (strands * efficiency),
  ropeNeeded: (height, strands) => height * strands,
  // Inclined plane (length L along the slope, height h).
  inclineMA: (L, hgt) => L / hgt,
  // Push along the slope to move a weight W steadily up it, with friction coefficient mu.
  inclineEffort(W, L, hgt, mu = 0) { const sin = hgt / L, cos = Math.sqrt(Math.max(0, 1 - sin * sin)); return W * (sin + mu * cos); },
  efficiency: (workOut, workIn) => workOut / workIn,
  work: (F, d) => F * d,
  initialState: () => ({ mode: "lever", xF: 1, xL: 0.4, xE: 1.6, loadKg: 10, effort: 50,
    strands: 1, pLoadKg: 20, pulled: 0, L: 4, hgt: 2, iMass: 20, mu: 0 }),
  snapshot(S) {
    const loadN = model.weight(S.loadKg), cls = model.leverClass(S.xF, S.xL, S.xE);
    const balanced = cls > 0 && model.leverBalanced(loadN, S.xL, S.effort, S.xE, S.xF);
    const pLoadN = model.weight(S.pLoadKg), pEff = model.pulleyEffort(pLoadN, S.strands);
    const W = model.weight(S.iMass), iEff = model.inclineEffort(W, S.L, S.hgt, S.mu);
    return {
      mode: S.mode,
      leverClass: cls, xF: S.xF, xL: S.xL, xE: S.xE, leverLoadKg: S.loadKg, leverLoadN: loadN, leverEffort: S.effort,
      leverNeeded: cls > 0 && S.xE !== S.xF ? model.leverEffort(loadN, Math.abs(S.xL - S.xF), Math.abs(S.xE - S.xF)) : null,
      leverBalanced: balanced, leverMA: S.xL !== S.xF ? model.leverMA(Math.abs(S.xE - S.xF), Math.abs(S.xL - S.xF)) : null,
      strands: S.strands, pulleyLoadKg: S.pLoadKg, pulleyLoadN: pLoadN, pulleyEffort: pEff, pulleyPulled: S.pulled, pulleyRaised: S.pulled / S.strands,
      pulleyWorkIn: pEff * S.pulled, pulleyWorkOut: pLoadN * S.pulled / S.strands,
      L: S.L, hgt: S.hgt, mu: S.mu, inclineMass: S.iMass, inclineWeight: W, inclineEffort: iEff,
      idealMA: model.inclineMA(S.L, S.hgt), actualMA: W / iEff, inclineEfficiency: model.efficiency(W * S.hgt, iEff * S.L),
    };
  },
};

/* =========================== simple-machines: sim =========================== */
const ID = "simple-machines";
export default {
  id: ID,
  title: "Simple machines",
  area: "science",
  category: "physics",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10"],
  icon: "⚙️",
  desc: "Balance levers, rig pulleys and build ramps to see how machines trade a smaller force for a longer distance.",
  topics: ["simple machines", "lever", "pulley", "inclined plane", "mechanical advantage", "torque", "moment", "work", "force", "efficiency", "fulcrum"],
  lesson: `# What to try
**Lever:** slide the fulcrum, the load and the place where you push. Change the push (the **effort**) until the bar sits level. Can you lift a heavy load with a small push? Notice how the **class** of lever changes when you reorder the three points.

**Pulleys:** add rope strands and see how much less force it takes to hold the load. Then pull the rope and compare how far your hands move with how far the load rises.

**Inclined plane:** change the ramp's length and height and add friction. A long gentle ramp needs only a small push, but you push for longer.

# The physics
A lever balances when the turning effects (**moments**) on each side of the fulcrum are equal:
$F_{\\text{effort}} \\times d_{\\text{effort}} = F_{\\text{load}} \\times d_{\\text{load}}$
Pushing far from the fulcrum gives a big **mechanical advantage** $MA = \\dfrac{d_{\\text{effort}}}{d_{\\text{load}}}$. In a class 1 lever (seesaw) the fulcrum is in the middle; in class 2 (wheelbarrow) the load is in the middle; in class 3 (tweezers, your forearm) the effort is in the middle, so you push harder but the load moves further and faster.

With pulleys, every strand that holds up the load pulls with the same tension, so $n$ strands share the weight: effort $= \\dfrac{W}{n}$. For a ramp, the ideal $MA = \\dfrac{L}{h}$. No machine gives free energy: with no friction, **work in = work out** ($F \\times d$ is the same on both sides), so a smaller force always means a longer distance. Friction makes the work in larger, and the efficiency $\\dfrac{W_{\\text{out}}}{W_{\\text{in}}}$ drops below 100%.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-tabs{display:flex;flex-wrap:wrap;gap:6px}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let tilt = 0, raf = 0;

    const view = K.canvas({ aspect: 0.6, minH: 260, maxH: 560, label: "Simple machine diagram", draw: () => draw() });

    // Smoothly ease the lever's tilt (a single short animation; skipped in reduced motion).
    function targetTilt() {
      const st = model.snapshot(S);
      if (!st.leverClass || st.leverBalanced) return 0;
      const net = model.leverNet(st.leverLoadN, S.xL, S.effort, S.xE, S.xF);
      // Whichever moment wins, the load's side of the fulcrum dips (load wins) or rises (effort wins).
      // Positive tilt raises the right-hand end of the bar.
      const loadSide = Math.sign(S.xL - S.xF) || 1;
      return -loadSide * clamp(net / Math.max(1, st.leverLoadN * Math.abs(S.xL - S.xF)), -1, 1) * 0.16;
    }
    function settle() {
      const want = targetTilt();
      if (K.reduced || typeof requestAnimationFrame === "undefined") { tilt = want; draw(); return; }
      cancelAnimationFrame(raf);
      const frame = () => {
        tilt += (want - tilt) * 0.2;
        draw();
        if (Math.abs(want - tilt) > 0.0005) raf = requestAnimationFrame(frame); else { tilt = want; draw(); }
      };
      raf = requestAnimationFrame(frame);
    }
    K.cleanup(() => cancelAnimationFrame(raf));

    function drawLever(g, w, hh, c) {
      const st = model.snapshot(S), pad = 30, s = (w - 2 * pad) / BAR, by = hh * 0.55;
      const px = pad + S.xF * s;
      const P = (x) => { const dx = (x - S.xF) * s; return [px + dx * Math.cos(tilt), by - dx * Math.sin(tilt)]; };
      // fulcrum
      g.fillStyle = c.muted; g.beginPath(); g.moveTo(px, by + 4); g.lineTo(px - 18, by + 36); g.lineTo(px + 18, by + 36); g.closePath(); g.fill();
      g.fillStyle = c.line; g.fillRect(0, by + 36, w, 4);
      // bar with marks
      const [ax, ay] = P(0), [bx, bby] = P(BAR);
      g.strokeStyle = "#a16207"; g.lineWidth = 9; g.lineCap = "round"; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, bby); g.stroke();
      for (let i = 0; i <= 20; i++) { const [mx, my] = P(i / 10); g.fillStyle = c.panel; g.fillRect(mx - 0.5, my - 3, 1, i % 5 ? 3 : 6); }
      // load
      const [lx, ly] = P(S.xL), side = 18 + 4 * Math.sqrt(S.loadKg);
      g.fillStyle = "#2563eb"; g.fillRect(lx - side / 2, ly - 5 - side, side, side);
      label(g, `${S.loadKg} kg`, lx, ly - 10 - side, c.text, 12, "center");
      arrow(g, lx, ly + 6, lx, ly + 6 + Math.min(70, st.leverLoadN / 4), "#2563eb", 2.5, 8);
      // effort (push direction opposes the load's turning)
      const [ex, ey] = P(S.xE);
      const down = st.leverClass === 1;
      const L = Math.min(80, 10 + S.effort / 4);
      if (down) arrow(g, ex, ey - 8 - L, ex, ey - 8, "#dc2626", 3, 10);
      else arrow(g, ex, ey + 8 + L, ex, ey + 8, "#dc2626", 3, 10);
      label(g, `${S.effort} N`, ex, down ? ey - 14 - L : ey + 24 + L, "#dc2626", 12, "center");
      label(g, st.leverClass ? `Class ${st.leverClass} lever` : "Move the points apart", 10, 20, c.text, 14);
      label(g, st.leverBalanced ? "Balanced ✓" : "Not balanced", w - 10, 20, st.leverBalanced ? "#16a34a" : c.muted, 14, "right");
    }

    function drawPulley(g, w, hh, c) {
      const st = model.snapshot(S), n = S.strands, top = 22, R = 14;
      g.fillStyle = c.muted; g.fillRect(w * 0.15, top - 10, w * 0.7, 8);
      const loadTop0 = hh - 70, raisedPx = Math.min(loadTop0 - 120, st.pulleyRaised * 60);
      const ly = loadTop0 - raisedPx;
      const cx = w / 2, sp = Math.min(34, (w * 0.5) / Math.max(1, n));
      const fixedY = top + 24, moveY = ly - 26;
      // strands supporting the load
      g.strokeStyle = c.text; g.lineWidth = 2;
      for (let i = 0; i < n; i++) { const x = cx - (n - 1) * sp / 2 + i * sp; g.beginPath(); g.moveTo(x, n === 1 ? fixedY : fixedY); g.lineTo(x, n === 1 ? ly : moveY); g.stroke(); }
      // fixed pulley wheel(s)
      g.fillStyle = c.panel; g.strokeStyle = c.text;
      const wheels = Math.max(1, Math.ceil(n / 2));
      for (let i = 0; i < wheels; i++) { const x = cx - (n - 1) * sp / 2 + (i * 2 + 0.5) * sp; g.beginPath(); g.arc(Math.min(x, cx + (n - 1) * sp / 2 + sp / 2), fixedY, R, 0, 2 * Math.PI); g.fill(); g.stroke(); }
      if (n >= 2) { g.fillStyle = c.panel; for (let i = 0; i < Math.floor(n / 2); i++) { const x = cx - (n - 1) * sp / 2 + (i * 2 + 1.5) * sp; g.beginPath(); g.arc(Math.min(x, cx + (n - 1) * sp / 2), moveY, R, 0, 2 * Math.PI); g.fill(); g.stroke(); } }
      // free rope end to the hand
      const hx = cx + (n - 1) * sp / 2 + sp + 20, handY = top + 120 + Math.min(hh - 200, st.pulleyPulled * 60 / Math.max(1, n) * n / 4);
      g.beginPath(); g.moveTo(cx + (n - 1) * sp / 2 + R, fixedY); g.lineTo(hx, handY); g.stroke();
      arrow(g, hx, handY, hx, handY + 30, "#dc2626", 3, 9);
      label(g, `${fmt(st.pulleyEffort, 1)} N`, hx + 8, handY + 24, "#dc2626", 13);
      // load
      const bw = 50 + 2 * Math.sqrt(S.pLoadKg);
      g.fillStyle = "#2563eb"; g.fillRect(cx - bw / 2, ly, bw, 42);
      label(g, `${S.pLoadKg} kg`, cx, ly + 26, "#fff", 13, "center");
      g.fillStyle = c.line; g.fillRect(0, hh - 26, w, 4);
      label(g, `${n} supporting strand${n > 1 ? "s" : ""} · load raised ${fmt(st.pulleyRaised, 2)} m`, 10, hh - 8, c.muted, 12);
    }

    function drawIncline(g, w, hh, c) {
      const st = model.snapshot(S), pad = 30, base = Math.sqrt(S.L * S.L - S.hgt * S.hgt);
      const s = Math.min((w - 2 * pad) / Math.max(base, 1), (hh - 80) / Math.max(S.hgt, 0.5));
      const x0 = pad, y0 = hh - 30, x1 = x0 + base * s, y1 = y0 - S.hgt * s;
      g.fillStyle = "rgba(161,98,7,.25)"; g.strokeStyle = "#a16207"; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.closePath(); g.fill(); g.stroke();
      // crate halfway up
      const t = 0.5, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t, ang = Math.atan2(y0 - y1, x1 - x0), b = 22 + Math.sqrt(S.iMass) * 2;
      g.save(); g.translate(cx, cy); g.rotate(-ang); g.fillStyle = "#2563eb"; g.fillRect(-b / 2, -b, b, b); g.restore();
      const ux = Math.cos(ang), uy = -Math.sin(ang);
      arrow(g, cx - ux * (b + 50) - 0, cy - uy * (b + 50) - b / 2, cx - ux * (b / 2 + 4), cy - uy * (b / 2 + 4) - b / 2, "#dc2626", 3, 9);
      label(g, `push ${fmt(st.inclineEffort, 1)} N`, cx - ux * (b + 54), cy - uy * (b + 54) - b / 2 - 8, "#dc2626", 12, "center");
      label(g, `L = ${fmt(S.L, 1)} m`, (x0 + x1) / 2 - 12, (y0 + y1) / 2 - 14, c.text, 12, "right");
      label(g, `h = ${fmt(S.hgt, 1)} m`, x1 + 6, (y0 + y1) / 2, c.text, 12);
      label(g, `${fmt(ang * 180 / Math.PI, 1)}°`, x0 + 40, y0 - 6, c.muted, 12);
      label(g, `lifting straight up would take ${fmt(st.inclineWeight, 0)} N`, 10, 20, c.muted, 12);
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors();
      g.clearRect(0, 0, w, hh);
      if (S.mode === "lever") drawLever(g, w, hh, c);
      else if (S.mode === "pulley") drawPulley(g, w, hh, c);
      else drawIncline(g, w, hh, c);
    }

    const out = K.readouts([["a", ""], ["b", ""], ["c", ""], ["d", ""]]);
    const labs = out.el.querySelectorAll("span");
    const setLab = (i, t) => { if (labs[i] && labs[i].textContent !== t) labs[i].textContent = t; };
    function update() {
      const st = model.snapshot(S);
      if (S.mode === "lever") {
        setLab(0, "Load moment"); out.set("a", fmt(st.leverLoadN * Math.abs(S.xL - S.xF), 1) + " N·m");
        setLab(1, "Effort moment"); out.set("b", fmt(S.effort * Math.abs(S.xE - S.xF), 1) + " N·m");
        setLab(2, "Load weight"); out.set("c", fmt(st.leverLoadN, 1) + " N");
        setLab(3, "Mechanical advantage"); out.set("d", st.leverMA == null ? "—" : fmt(st.leverMA, 2));
      } else if (S.mode === "pulley") {
        setLab(0, "Effort"); out.set("a", fmt(st.pulleyEffort, 1) + " N");
        setLab(1, "Mechanical advantage"); out.set("b", String(S.strands));
        setLab(2, "Work in (effort × rope)"); out.set("c", fmt(st.pulleyWorkIn, 1) + " J");
        setLab(3, "Work out (weight × rise)"); out.set("d", fmt(st.pulleyWorkOut, 1) + " J");
      } else {
        setLab(0, "Ideal MA (L/h)"); out.set("a", fmt(st.idealMA, 2));
        setLab(1, "Actual MA"); out.set("b", fmt(st.actualMA, 2));
        setLab(2, "Efficiency"); out.set("c", fmt(st.inclineEfficiency * 100, 1) + "%");
        setLab(3, "Push needed"); out.set("d", fmt(st.inclineEffort, 1) + " N");
      }
    }
    const refresh = () => { update(); if (S.mode === "lever") settle(); else draw(); };

    // ---- lever controls (positions in 0.1 m steps) ----
    const posFmt = (v) => fmt(v, 1) + " m";
    const fS = K.slider({ label: "Fulcrum position", min: 0, max: 2, step: 0.1, value: S.xF, fmt: posFmt, onInput: (v) => { S.xF = v; refresh(); } });
    const lS = K.slider({ label: "Load position", min: 0, max: 2, step: 0.1, value: S.xL, fmt: posFmt, onInput: (v) => { S.xL = v; refresh(); } });
    const eS = K.slider({ label: "Effort position", min: 0, max: 2, step: 0.1, value: S.xE, fmt: posFmt, onInput: (v) => { S.xE = v; refresh(); } });
    const lmS = K.slider({ label: "Load mass", min: 1, max: 50, step: 1, value: S.loadKg, fmt: (v) => `${v} kg (${fmt(v * G, 1)} N)`, onInput: (v) => { S.loadKg = v; refresh(); } });
    const efS = K.slider({ label: "Effort force", min: 1, max: 1000, step: 1, value: S.effort, fmt: (v) => v + " N", onInput: (v) => { S.effort = v; refresh(); } });
    const nudge = (d) => K.button(d > 0 ? "+1 N" : "−1 N", () => { S.effort = clamp(S.effort + d, 1, 1000); efS.set(S.effort); refresh(); K.changed(); });
    const leverBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, fS.el, lS.el, eS.el, lmS.el, efS.el, h("div", { class: K.P + "btns" }, nudge(-1), nudge(1)));

    // ---- pulley controls ----
    const nSel = K.select({ label: "Pulley system", value: "1", options: [["1", "Single fixed pulley (1 strand)"], ["2", "Movable pulley (2 strands)"], ["3", "Block & tackle (3 strands)"], ["4", "Block & tackle (4 strands)"], ["5", "Block & tackle (5 strands)"], ["6", "Block & tackle (6 strands)"]],
      onChange: (v) => { S.strands = Number(v); pullS.input.max = 3 * S.strands; if (S.pulled > 3 * S.strands) { S.pulled = 3 * S.strands; pullS.set(S.pulled); } refresh(); } });
    const plS = K.slider({ label: "Load mass", min: 5, max: 120, step: 5, value: S.pLoadKg, fmt: (v) => `${v} kg (${fmt(v * G, 0)} N)`, onInput: (v) => { S.pLoadKg = v; refresh(); } });
    const pullS = K.slider({ label: "Rope pulled", min: 0, max: 3, step: 0.1, value: 0, fmt: (v) => fmt(v, 1) + " m", onInput: (v) => { S.pulled = v; refresh(); } });
    const pulleyBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, nSel.el, plS.el, pullS.el);

    // ---- incline controls ----
    const LS = K.slider({ label: "Ramp length L", min: 1, max: 10, step: 0.5, value: S.L, fmt: (v) => fmt(v, 1) + " m", onInput: (v) => { S.L = v; if (S.hgt >= S.L) { S.hgt = Math.max(0.5, S.L - 0.5); hS.set(S.hgt); } refresh(); } });
    const hS = K.slider({ label: "Ramp height h", min: 0.5, max: 5, step: 0.5, value: S.hgt, fmt: (v) => fmt(v, 1) + " m", onInput: (v) => { S.hgt = Math.min(v, S.L - 0.5); if (S.hgt < 0.5) S.hgt = 0.5; if (S.hgt !== v) hS.set(S.hgt); refresh(); } });
    const imS = K.slider({ label: "Crate mass", min: 5, max: 100, step: 5, value: S.iMass, fmt: (v) => v + " kg", onInput: (v) => { S.iMass = v; refresh(); } });
    const muS = K.slider({ label: "Friction μ", min: 0, max: 0.6, step: 0.05, value: S.mu, fmt: (v) => (v === 0 ? "none (ideal)" : fmt(v, 2)), onInput: (v) => { S.mu = v; refresh(); } });
    const inclineBox = h("div", { class: K.P + "btns", style: "flex-direction:column;align-items:stretch" }, LS.el, hS.el, imS.el, muS.el);

    const boxes = { lever: leverBox, pulley: pulleyBox, incline: inclineBox };
    const tabBtns = {};
    const setMode = (m) => {
      S.mode = m;
      for (const [k, b] of Object.entries(tabBtns)) b.setAttribute("aria-pressed", String(k === m));
      for (const [k, el] of Object.entries(boxes)) el.hidden = k !== m;
      if (m === "lever") tilt = targetTilt();
      update(); draw();
    };
    const tabs = h("div", { class: `sim-${ID}-tabs`, role: "group", "aria-label": "Machine" },
      [["lever", "Lever"], ["pulley", "Pulleys"], ["incline", "Inclined plane"]].map(([k, t]) => (tabBtns[k] = K.button(t, () => { setMode(k); K.changed(); }, { "aria-pressed": String(k === S.mode) }))));

    K.layout([tabs, view.el], [K.heading("Controls"), leverBox, pulleyBox, inclineBox, out.el,
      h("p", { class: K.P + "note", text: "Gravity is taken as 9.8 N per kg. Lever positions are measured from the left end of a 2 m bar." })]);
    setMode(S.mode);

    return {
      destroy() { cancelAnimationFrame(raf); K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "**Lever:** balance the lever using an effort **less than half** of the load's weight.",
      check: (s) => s.leverBalanced && s.leverEffort <= 0.5 * s.leverLoadN,
      hint: "Put the load close to the fulcrum and push far away from it. Effort needed $= W \\times \\dfrac{d_{\\text{load}}}{d_{\\text{effort}}}$." },
    { text: "**Lever:** balance a **class 3** lever (effort between the fulcrum and the load).",
      check: (s) => s.leverClass === 3 && s.leverBalanced,
      hint: "Fulcrum at one end, load at the other, effort in between. The effort must be bigger than the load's weight." },
    { text: "**Pulleys:** raise a load of at least **60 kg** by **1 m** or more while pulling with less than **150 N**.",
      check: (s) => s.pulleyLoadKg >= 60 && s.pulleyEffort < 150 && s.pulleyRaised >= 1 - 1e-9,
      hint: "60 kg weighs 588 N, so you need at least 4 strands. With $n$ strands you must pull $n$ metres of rope for each metre of lift." },
    { text: "**Inclined plane:** build a ramp with an ideal MA of exactly **4**, add friction (μ ≥ 0.1), and compare the actual MA.",
      check: (s) => Math.abs(s.idealMA - 4) < 1e-9 && s.mu >= 0.1 - 1e-9,
      hint: "$MA = L/h$: for example $L = 8$ m and $h = 2$ m. Friction makes the actual MA smaller than 4." },
  ],

  quiz(r) {
    const out = [];
    // 1. lever effort
    const W = r.pick([100, 150, 200, 300, 400, 600]), dl = r.pick([0.2, 0.25, 0.4, 0.5]), de = r.pick([1, 1.2, 1.5, 2]);
    const F = model.leverEffort(W, dl, de);
    out.push(numP({
      q: `A ${W} N load sits ${dl} m from a lever's fulcrum. You push ${de} m from the fulcrum on the other side. What effort balances the lever, in newtons to 1 decimal place?`,
      value: round(F, 1), tol: 0.1, unit: "N",
      hints: ["Balance the moments: $F \\times d_{\\text{effort}} = W \\times d_{\\text{load}}$."],
      steps: [`$F = \\dfrac{${W} \\times ${dl}}{${de}} = \\dfrac{${fmt(W * dl, 2)}}{${de}} \\approx ${fmt(F, 1)}$ N`],
      data: { W, dl, de },
    }));
    // 2. pulley effort and rope
    const n = r.int(2, 6), load = r.pick([120, 240, 300, 360, 600]), hgt = r.pick([1, 2, 3]);
    const which = r.chance();
    if (which) {
      out.push(numP({
        q: `A block and tackle has ${n} rope strands supporting a ${load} N load. Ignoring friction, what effort is needed to lift it? (1 decimal place)`,
        value: round(model.pulleyEffort(load, n), 1), tol: 0.1, unit: "N",
        hints: ["The strands share the load equally.", "Effort $= \\dfrac{W}{n}$."],
        steps: [`Effort $= \\dfrac{${load}}{${n}} \\approx ${fmt(load / n, 1)}$ N`],
        data: { n, load },
      }));
    } else {
      out.push(numP({
        q: `To lift a load ${hgt} m with a pulley system that has ${n} supporting strands, how many metres of rope must you pull?`,
        value: model.ropeNeeded(hgt, n), unit: "m",
        hints: ["Each strand must shorten by the height lifted."],
        steps: [`Rope pulled $= ${n} \\times ${hgt} = ${n * hgt}$ m`],
        data: { n, h: hgt },
      }));
    }
    // 3. incline MA and effort
    const L = r.pick([3, 4, 5, 6, 8, 10]), hh = r.pick([0.5, 1, 1.5, 2]), Wt = r.pick([200, 300, 500, 800]);
    const eff = model.inclineEffort(Wt, L, hh, 0);
    out.push(numP({
      q: `A frictionless ramp is ${L} m long and ${hh} m high. What push along the ramp moves a ${Wt} N crate steadily up it? (1 decimal place)`,
      value: round(eff, 1), tol: 0.1, unit: "N",
      hints: ["Work in = work out with no friction: $F \\times L = W \\times h$."],
      steps: [`$F = \\dfrac{W h}{L} = \\dfrac{${Wt} \\times ${hh}}{${L}} \\approx ${fmt(eff, 1)}$ N`, `(The ideal mechanical advantage is $L/h = ${fmt(L / hh, 2)}$.)`],
      data: { L, h: hh, W: Wt },
    }));
    // 4. lever class
    const cls = r.int(1, 3);
    const items = { 1: ["a seesaw", "a crowbar prying up a lid", "a pair of scissors"], 2: ["a wheelbarrow", "a nutcracker", "a bottle opener"], 3: ["a pair of tweezers", "a fishing rod", "your forearm lifting a cup"] };
    const thing = r.pick(items[cls]);
    out.push(choiceP(r, { q: `Which class of lever is ${thing}?`,
      correct: `Class ${cls}`, wrong: ["Class 1", "Class 2", "Class 3"].filter((x) => x !== `Class ${cls}`),
      hints: ["Class 1: fulcrum in the middle. Class 2: load in the middle. Class 3: effort in the middle."],
      steps: [`In ${thing} the ${cls === 1 ? "fulcrum" : cls === 2 ? "load" : "effort"} is between the other two, so it is a class ${cls} lever.`],
      data: { cls, thing } }));
    // 5. concept: work
    out.push(choiceP(r, { q: "A pulley system halves the force you need to lift a box. Compared with lifting it straight up, the work you do (with no friction) is…",
      correct: "the same, because you pull twice as far", wrong: ["half as much", "twice as much", "zero"],
      hints: ["Work = force × distance."],
      steps: ["Half the force over twice the distance gives the same work: machines trade force for distance, they do not save energy."], data: { variant: "work" } }));
    return out;
  },
};
