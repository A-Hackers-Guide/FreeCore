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

/* =========================== gravity: pure model =========================== */
// Units: astronomical units (AU), years, solar masses. Then G = 4π² exactly.
const G = 4 * Math.PI * Math.PI;
const KMS = 4.7405; // 1 AU/yr in km/s
const MJ = 0.000954; // one Jupiter mass in solar masses
const COLLIDE = 0.03; // AU: closer than this = the planet hits the star

export const model = {
  G, KMS, MJ, COLLIDE,
  // Two bodies on the x axis 1 AU apart (or `r`), planet moving in +y with relative speed v (AU/yr), centre of mass at rest at the origin.
  init(M, m, v, r = 1) {
    const tot = M + m;
    return { M, m, x1: -r * m / tot, y1: 0, vx1: 0, vy1: -v * m / tot, x2: r * M / tot, y2: 0, vx2: 0, vy2: v * M / tot, t: 0 };
  },
  sep: (s) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1),
  // Accelerations of star (1) and planet (2).
  accel(s) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, r2 = dx * dx + dy * dy, inv = 1 / (r2 * Math.sqrt(r2));
    return { ax1: G * s.m * dx * inv, ay1: G * s.m * dy * inv, ax2: -G * s.M * dx * inv, ay2: -G * s.M * dy * inv };
  },
  // One kick-drift-kick leapfrog (velocity Verlet) step; returns a new state.
  step(s, dt) {
    let a = model.accel(s);
    const n = Object.assign({}, s);
    n.vx1 += a.ax1 * dt / 2; n.vy1 += a.ay1 * dt / 2; n.vx2 += a.ax2 * dt / 2; n.vy2 += a.ay2 * dt / 2;
    n.x1 += n.vx1 * dt; n.y1 += n.vy1 * dt; n.x2 += n.vx2 * dt; n.y2 += n.vy2 * dt;
    a = model.accel(n);
    n.vx1 += a.ax1 * dt / 2; n.vy1 += a.ay1 * dt / 2; n.vx2 += a.ax2 * dt / 2; n.vy2 += a.ay2 * dt / 2;
    n.t = s.t + dt;
    return n;
  },
  // Advance by `dt` years with substeps shrinking near the star (a fixed fraction of the local orbital timescale).
  advance(s, dt, frac = 0.004, maxSteps = 20000) {
    let left = dt, k = 0;
    while (left > 1e-12 && k++ < maxSteps) {
      const r = model.sep(s);
      if (r < COLLIDE) return Object.assign(s, { crashed: true });
      const h = Math.min(left, frac * Math.sqrt(r * r * r / (G * (s.M + s.m))));
      s = model.step(s, h); left -= h;
    }
    return s;
  },
  energy(s) {
    return 0.5 * s.M * (s.vx1 ** 2 + s.vy1 ** 2) + 0.5 * s.m * (s.vx2 ** 2 + s.vy2 ** 2) - G * s.M * s.m / model.sep(s);
  },
  angularMomentum: (s) => s.M * (s.x1 * s.vy1 - s.y1 * s.vx1) + s.m * (s.x2 * s.vy2 - s.y2 * s.vx2),
  // Orbital elements of the relative orbit from relative position (x,y) and velocity (vx,vy), total mass Mt.
  elements(x, y, vx, vy, Mt) {
    const mu = G * Mt, r = Math.hypot(x, y), v2 = vx * vx + vy * vy;
    const eps = v2 / 2 - mu / r, hh = x * vy - y * vx;
    const e = Math.sqrt(Math.max(0, 1 + 2 * eps * hh * hh / (mu * mu)));
    const bound = eps < 0;
    const a = bound ? -mu / (2 * eps) : Infinity;
    return { a, e, bound, period: bound ? Math.sqrt(a ** 3 / Mt) : Infinity, energy: eps, h: hh,
      peri: bound ? a * (1 - e) : hh * hh / (mu * (1 + e)), aph: bound ? a * (1 + e) : Infinity };
  },
  elementsOf: (s) => model.elements(s.x2 - s.x1, s.y2 - s.y1, s.vx2 - s.vx1, s.vy2 - s.vy1, s.M + s.m),
  circularSpeed: (Mt, r = 1) => Math.sqrt(G * Mt / r), // AU/yr
  escapeSpeed: (Mt, r = 1) => Math.sqrt(2 * G * Mt / r),
  keplerPeriod: (a, Mt) => Math.sqrt(a ** 3 / Mt),
  // Gravitational force ratio when masses and distance are scaled.
  forceRatio: (kM1, kM2, kR) => kM1 * kM2 / (kR * kR),
};

/* =========================== gravity: sim =========================== */
const PMASS = [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30, 100]; // Jupiter masses
const pmassLabel = (mj) => mj < 0.0035 ? "1 Earth" : mj < 0.05 ? Math.round(mj * 317.8) + " Earths" : fmt(mj, 1) + (mj === 1 ? " Jupiter" : " Jupiters");

export default {
  id: "gravity",
  title: "Orbits & gravity",
  area: "science",
  category: "physics",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🪐",
  desc: "Launch a planet around a star, shape its orbit and test Kepler's three laws.",
  lesson: `# What to explore
A planet starts 1 AU (the Earth–Sun distance) from a star and is launched sideways. Press **Play** and watch its path. Then change the **launch speed**, the **star's mass** and the **planet's mass**, and reset to try again.

Too slow and the planet falls inward on a stretched oval; just right and it circles; faster still and the oval grows until, past **escape speed**, it never comes back.

# The science
Every mass pulls on every other mass. Newton found the pull is $F = \\dfrac{G M m}{r^2}$: double the distance and the pull drops to a quarter. The planet is always falling toward the star, but it is also moving sideways so fast that it keeps missing — that is an orbit.

**Kepler's laws** describe the result. (1) Orbits are ellipses with the star at one focus; the **eccentricity** $e$ says how stretched they are (0 = circle). (2) A line from star to planet sweeps out **equal areas in equal times** — turn on the area wedges to see it: the planet speeds up when it is close. (3) The period and the average distance (semi-major axis $a$) obey $T^2 = \\dfrac{a^3}{M}$ with $T$ in years, $a$ in AU and $M$ in solar masses.

The star is pulled too. A heavy planet makes the star **wobble** around their shared centre of mass — astronomers find real exoplanets by spotting exactly that wobble.`,

  mount(root, ctx) {
    const K = makeKit("gravity", root, ctx);
    const S = { M: 1, mi: 5, vKms: 29.8, zoom: 2, speed: 0.5, trails: true, wedges: false, sim: null, trailP: [], trailS: [], wedgeList: [], wedgeT: 0, cur: null, crashed: false, lastArea: null };
    const mOf = () => PMASS[S.mi] * MJ;
    const reset = () => {
      S.sim = model.init(S.M, mOf(), S.vKms / KMS); S.crashed = false;
      S.trailP = []; S.trailS = []; S.wedgeList = []; S.wedgeT = 0; S.cur = null; S.lastArea = null;
    };
    reset();
    // fixed background stars
    const bg = []; { let a = 12345; const rnd = () => ((a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); for (let i = 0; i < 90; i++) bg.push([rnd(), rnd(), rnd()]); }

    const view = K.canvas({ aspect: 0.8, minH: 300, maxH: 680, label: "A planet orbiting a star", draw: () => draw() });
    const scale = () => Math.min(view.w, view.h) / 2 / S.zoom;
    const toPx = (x, y) => [view.w / 2 + x * scale(), view.h / 2 - y * scale()];

    function wedgeInterval() { const el = model.elementsOf(S.sim); return el.bound ? el.period / 12 : 0.1; }
    function advance(dt) {
      if (S.crashed) return;
      const n = Math.max(1, Math.ceil(dt / 0.01));
      for (let i = 0; i < n; i++) {
        S.sim = model.advance(S.sim, dt / n);
        if (S.sim.crashed) { S.crashed = true; loop.stop(); K.say("The planet crashed into the star."); break; }
        const s = S.sim, cap = K.lowEnd ? 400 : 1500;
        if (S.trails) {
          S.trailP.push([s.x2, s.y2]); if (S.trailP.length > cap) S.trailP.shift();
          if (PMASS[S.mi] >= 1) { S.trailS.push([s.x1, s.y1]); if (S.trailS.length > cap) S.trailS.shift(); }
        }
        if (S.wedges) {
          const rel = [s.x2 - s.x1, s.y2 - s.y1];
          if (!S.cur) S.cur = { pts: [rel], t0: s.t };
          else S.cur.pts.push(rel);
          if (s.t - S.cur.t0 >= wedgeInterval()) {
            S.lastArea = polyArea(S.cur.pts);
            S.wedgeList.push(S.cur); if (S.wedgeList.length > 12) S.wedgeList.shift();
            S.cur = { pts: [rel], t0: s.t };
          }
        }
      }
    }
    const polyArea = (pts) => { let A = 0; for (let i = 0; i < pts.length - 1; i++) A += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]; return Math.abs(A) / 2; };

    const loop = K.loop((dt) => { advance(dt * S.speed); draw(); update(); });

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), s = S.sim, sc = scale();
      g.clearRect(0, 0, w, hh);
      g.fillStyle = c.muted;
      for (const [x, y, b] of bg) { g.globalAlpha = 0.25 + 0.4 * b; g.fillRect(x * w, y * hh, 1.5, 1.5); }
      g.globalAlpha = 1;
      // 1 AU scale bar
      g.strokeStyle = c.muted; g.lineWidth = 2; g.beginPath(); g.moveTo(12, hh - 14); g.lineTo(12 + sc, hh - 14); g.stroke();
      label(g, "1 AU", 12 + sc / 2, hh - 20, c.muted, 11, "center");
      // wedges (relative to the star's current position)
      const [sx, sy] = toPx(s.x1, s.y1);
      if (S.wedges) {
        const all = S.cur ? [...S.wedgeList, S.cur] : S.wedgeList;
        all.forEach((wd, i) => {
          g.fillStyle = i % 2 ? "rgba(234,88,12,.30)" : "rgba(37,99,235,.30)";
          g.beginPath(); g.moveTo(sx, sy);
          for (const [x, y] of wd.pts) g.lineTo(sx + x * sc, sy - y * sc);
          g.closePath(); g.fill();
        });
      }
      // trails
      const trail = (pts, col) => { if (pts.length < 2) return; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); pts.forEach(([x, y], i) => { const [px, py] = toPx(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); };
      g.globalAlpha = 0.7; trail(S.trailP, c.accent); trail(S.trailS, "#f59e0b"); g.globalAlpha = 1;
      // centre of mass marker
      const [cx, cy] = toPx(0, 0);
      g.strokeStyle = c.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 5, cy); g.lineTo(cx + 5, cy); g.moveTo(cx, cy - 5); g.lineTo(cx, cy + 5); g.stroke();
      // star
      const rs = 6 + 6 * Math.sqrt(S.M);
      const grd = g.createRadialGradient(sx, sy, 1, sx, sy, rs * 2.2);
      grd.addColorStop(0, "rgba(253,224,71,1)"); grd.addColorStop(0.45, "rgba(251,191,36,.9)"); grd.addColorStop(1, "rgba(251,191,36,0)");
      g.fillStyle = grd; g.beginPath(); g.arc(sx, sy, rs * 2.2, 0, 2 * Math.PI); g.fill();
      // planet
      const [px, py] = toPx(s.x2, s.y2), rp = 3 + 1.8 * Math.log10(PMASS[S.mi] * 1000);
      if (!S.crashed) { g.fillStyle = "#3b82f6"; g.beginPath(); g.arc(px, py, rp, 0, 2 * Math.PI); g.fill(); g.strokeStyle = c.text; g.lineWidth = 1; g.stroke(); }
      // launch arrow before the run starts
      if (s.t === 0) {
        const vr = (s.vy2 - s.vy1);
        arrow(g, px, py, px, py - vr * sc * 0.12, "#16a34a", 3, 10);
        label(g, fmt(S.vKms, 1) + " km/s", px + 10, py - vr * sc * 0.06, c.text, 12);
      }
      if (S.crashed) label(g, "Crashed into the star!", w / 2, 24, "#dc2626", 15, "center");
      else if (!model.elementsOf(s).bound) label(g, "Escape speed reached: this planet will never return", w / 2, 24, "#dc2626", 13, "center");
    }

    const out = K.readouts([["r", "Distance"], ["v", "Speed"], ["T", "Period"], ["e", "Eccentricity"], ["a", "Semi-major axis"], ["t", "Time"], ["A", "Last wedge area"]]);
    function update() {
      const s = S.sim, el = model.elementsOf(s), vrel = Math.hypot(s.vx2 - s.vx1, s.vy2 - s.vy1);
      out.set("r", fmt(model.sep(s), 2) + " AU");
      out.set("v", fmt(vrel * KMS, 1) + " km/s");
      out.set("T", el.bound ? fmt(el.period, 2) + " yr" : "never returns");
      out.set("e", fmt(el.e, 3));
      out.set("a", el.bound ? fmt(el.a, 2) + " AU" : "∞ (escape)");
      out.set("t", fmt(s.t, 2) + " yr");
      out.set("A", S.wedges && S.lastArea != null ? fmt(S.lastArea, 3) + " AU²" : "turn on wedges");
    }
    const redo = () => { reset(); draw(); update(); };

    const speed = K.slider({ label: "Launch speed", min: 5, max: 60, step: 0.1, value: S.vKms, fmt: (v) => fmt(v, 1) + " km/s", onInput: (v) => { S.vKms = v; redo(); } });
    const star = K.slider({ label: "Star mass", min: 0.5, max: 3, step: 0.05, value: 1, fmt: (v) => fmt(v, 2) + " M☉", onInput: (v) => { S.M = v; redo(); } });
    const planet = K.slider({ label: "Planet mass", min: 0, max: PMASS.length - 1, step: 1, value: S.mi, fmt: (i) => pmassLabel(PMASS[i]), onInput: (i) => { S.mi = i; redo(); } });
    const circ = K.button("Set circular speed", () => { S.vKms = round(model.circularSpeed(S.M + mOf()) * KMS, 1); speed.set(S.vKms); redo(); K.changed(); });
    const zoom = K.select({ label: "Zoom", value: "2", options: [["1.25", "Close (2.5 AU across)"], ["2", "Normal (4 AU across)"], ["4", "Wide (8 AU across)"], ["10", "Far (20 AU across)"]], onChange: (v) => { S.zoom = Number(v); draw(); } });
    const rate = K.select({ label: "Time speed", value: "0.5", options: [["0.125", "⅛ year per second"], ["0.25", "¼ year per second"], ["0.5", "½ year per second"], ["1", "1 year per second"], ["2", "2 years per second"]], onChange: (v) => { S.speed = Number(v); } });
    const trails = K.toggle({ label: "Show trails", checked: true, onChange: (v) => { S.trails = v; if (!v) { S.trailP = []; S.trailS = []; } draw(); } });
    const wedges = K.toggle({ label: "Equal-time area wedges (Kepler 2)", onChange: (v) => { S.wedges = v; S.wedgeList = []; S.cur = null; S.lastArea = null; draw(); update(); } });

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { advance(0.05); draw(); update(); }, onReset: () => { redo(); } })],
      [K.heading("Launch"), speed.el, h("div", { class: K.P + "btns" }, circ), star.el, planet.el,
        K.heading("View"), zoom.el, rate.el, trails.el, wedges.el, K.heading("Readouts"), out.el,
        h("p", { class: K.P + "note", text: "Changing a slider puts the planet back at its launch point." })]
    );
    update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const el = model.elementsOf(S.sim);
        return { M: S.M, planetMJ: PMASS[S.mi], vKms: S.vKms, e: el.e, a: el.a, period: el.period, bound: el.bound,
          crashed: S.crashed, time: S.sim.t, wobble: mOf() / (S.M + mOf()), distance: model.sep(S.sim), running: loop.running };
      },
    };
  },

  challenges: [
    { text: "Launch the planet into a nearly **circular** orbit (eccentricity below 0.05) and let it go round.",
      check: (s) => s.bound && !s.crashed && s.e < 0.05 && s.time > 0.2,
      hint: "For a 1 M☉ star the circular speed at 1 AU is about 29.8 km/s. Heavier stars need faster launches." },
    { text: "Make a long, thin **ellipse** with eccentricity greater than 0.5 that does not crash.",
      check: (s) => s.bound && !s.crashed && s.e > 0.5 && s.time > 0.2,
      hint: "Launch more slowly than the circular speed — try about 15 km/s for a 1 M☉ star." },
    { text: "Give the planet enough speed to **escape** the star for ever.",
      check: (s) => !s.bound && !s.crashed,
      hint: "Escape speed is $\\sqrt{2}$ times the circular speed — about 42 km/s at 1 AU from a 1 M☉ star." },
    { text: "Make an orbit with a **period of 2 years** (within 5%).",
      check: (s) => s.bound && !s.crashed && Math.abs(s.period - 2) <= 0.1,
      hint: "Kepler's third law: $T^2 = a^3/M$. A 2-year orbit around 1 M☉ needs $a \\approx 1.59$ AU, so launch faster than circular (about 35 km/s)." },
    { text: "Make the star **wobble**: use a planet of at least 10 Jupiter masses and watch the star circle the centre of mass.",
      check: (s) => s.planetMJ >= 10 && s.bound && !s.crashed && s.time > 0.5,
      hint: "Slide the planet mass to the top and press Play. The small cross marks the centre of mass." },
  ],

  quiz(r) {
    const out = [];
    // 1. Kepler's third law around a 1 M☉ star
    const a1 = r.pick([0.4, 1.5, 2, 3, 4, 5.2, 9, 16]), T1 = model.keplerPeriod(a1, 1);
    out.push(numP({
      q: `A planet orbits a star with the same mass as the Sun. Its average distance (semi-major axis) is ${a1} AU. Using $T^2 = a^3$, what is its period in years, to 2 decimal places?`,
      value: round(T1, 2), tol: 0.02, unit: "years",
      hints: ["Cube the distance, then take the square root.", `$a^3 = ${fmt(a1 ** 3, 3)}$`],
      steps: [`$T = \\sqrt{a^3} = \\sqrt{${fmt(a1 ** 3, 3)}} \\approx ${fmt(T1, 2)}$ years`],
      data: { a: a1, M: 1 },
    }));
    // 2. Semi-major axis from period with a different star mass
    const M2 = r.pick([0.5, 2, 3, 4]), T2 = r.pick([1, 2, 3, 4]), a2 = Math.cbrt(T2 * T2 * M2);
    out.push(numP({
      q: `A planet orbits a star of ${M2} solar masses with a period of ${T2} year${T2 > 1 ? "s" : ""}. Using $T^2 = \\dfrac{a^3}{M}$, find its semi-major axis in AU to 2 decimal places.`,
      value: round(a2, 2), tol: 0.02, unit: "AU",
      hints: ["Rearrange: $a^3 = T^2 M$.", `$a^3 = ${T2}^2 \\times ${M2} = ${T2 * T2 * M2}$, now take the cube root.`],
      steps: [`$a = \\sqrt[3]{${T2 * T2 * M2}} \\approx ${fmt(a2, 2)}$ AU`],
      data: { T: T2, M: M2 },
    }));
    // 3. inverse-square scaling
    const kind = r.int(0, 2);
    if (kind === 0) {
      const k = r.pick([2, 3, 4, 10]);
      out.push(choiceP(r, { q: `Two objects are moved ${k} times farther apart. How does the gravitational force between them change?`,
        correct: `It becomes $\\dfrac{1}{${k * k}}$ as strong`, wrong: [`It becomes $\\dfrac{1}{${k}}$ as strong`, `It becomes ${k * k} times stronger`, "It stays the same", `It becomes ${k} times stronger`],
        hints: ["Gravity follows an inverse-square law: $F \\propto \\dfrac{1}{r^2}$."], steps: [`$F \\propto \\dfrac{1}{r^2}$, so ${k} times the distance gives $\\dfrac{1}{${k}^2} = \\dfrac{1}{${k * k}}$ of the force.`], data: { kind: "distance", k } }));
    } else {
      const k1 = r.pick([2, 3]), k2 = r.pick([2, 3]), f = model.forceRatio(k1, 1, k2);
      out.push(numP({
        q: `One object's mass is multiplied by ${k1} and the distance between the two objects is multiplied by ${k2}. By what factor does the gravitational force change? Give a decimal to 3 places.`,
        value: round(f, 3), tol: 0.002,
        hints: ["$F = \\dfrac{G M m}{r^2}$: force is proportional to each mass and to $\\dfrac{1}{r^2}$."],
        steps: [`Factor $= \\dfrac{${k1}}{${k2}^2} = \\dfrac{${k1}}{${k2 * k2}} \\approx ${fmt(f, 3)}$`],
        data: { kind: "both", k1, k2 },
      }));
    }
    // 4. circular orbit speed
    const M4 = r.pick([0.5, 1, 2, 4]), r4 = r.pick([0.5, 1, 2, 4]), v4 = model.circularSpeed(M4, r4) * KMS;
    out.push(numP({
      q: `The circular orbit speed around a star is $v = 29.8\\sqrt{\\dfrac{M}{r}}$ km/s, with $M$ in solar masses and $r$ in AU. How fast must a planet move to circle a ${M4} M☉ star at ${r4} AU? (1 decimal place)`,
      value: round(v4, 1), tol: 0.2, unit: "km/s",
      hints: [`Work out $\\dfrac{M}{r} = \\dfrac{${M4}}{${r4}}$ first.`],
      steps: [`$v = 29.8 \\times \\sqrt{${fmt(M4 / r4, 3)}} \\approx ${fmt(v4, 1)}$ km/s`],
      data: { M: M4, r: r4 },
    }));
    // 5. Kepler's second law
    out.push(choiceP(r, { q: "On an elliptical orbit, where does a planet move fastest?",
      correct: "Closest to its star", wrong: ["Farthest from its star", "It moves at the same speed everywhere", "Halfway between closest and farthest"],
      hints: ["Equal areas are swept in equal times: a short radius needs a long arc to cover the same area."],
      steps: ["Near the star the line to the planet is short, so to sweep the same area in the same time the planet must cover more distance: it moves fastest at its closest point."], data: { kind: "kepler2" } }));
    return out;
  },
};
