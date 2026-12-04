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

/* =========================== projectile: pure model =========================== */
const G_EARTH = 9.81, RHO_AIR = 1.2, DEG = Math.PI / 180;
const BALLS = {
  cannonball: ["Cannonball", 4, 0.11],
  soccer: ["Soccer ball", 0.43, 0.22],
  baseball: ["Baseball", 0.145, 0.074],
  beach: ["Beach ball", 0.1, 0.4],
};

export const model = {
  BALLS,
  // Closed forms without air resistance (launch height h above flat ground).
  timeOfFlight(v, deg, h = 0, g = G_EARTH) { const vy = v * Math.sin(deg * DEG); return (vy + Math.sqrt(vy * vy + 2 * g * h)) / g; },
  range(v, deg, h = 0, g = G_EARTH) { return v * Math.cos(deg * DEG) * model.timeOfFlight(v, deg, h, g); },
  maxHeight(v, deg, h = 0, g = G_EARTH) { const vy = v * Math.sin(deg * DEG); return h + vy * vy / (2 * g); },
  flatRange: (v, deg, g = G_EARTH) => v * v * Math.sin(2 * deg * DEG) / g,
  // Quadratic drag constant k = rho Cd A / (2 m), so a_drag = -k |v| v.
  dragK: (mass, diameter, cd = 0.47, rho = RHO_AIR) => rho * cd * Math.PI * (diameter / 2) ** 2 / (2 * mass),
  // RK4 flight until the ball returns to y = 0. Returns path samples and landing data.
  simulate({ v, angle, h = 0, g = G_EARTH, k = 0, dt = 0.002, every = 10 }) {
    const f = (s) => { const sp = Math.hypot(s[2], s[3]); return [s[2], s[3], -k * sp * s[2], -g - k * sp * s[3]]; };
    let s = [0, h, v * Math.cos(angle * DEG), v * Math.sin(angle * DEG)], t = 0, maxH = h;
    const path = [[0, h, 0]];
    for (let i = 1; i < 2e6; i++) {
      const a = f(s), b = f(s.map((x, j) => x + a[j] * dt / 2)), c = f(s.map((x, j) => x + b[j] * dt / 2)), d = f(s.map((x, j) => x + c[j] * dt));
      const n = s.map((x, j) => x + dt / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j]));
      if (n[1] < 0 && (n[3] < 0 || h === 0) && i > 1) {
        const fr = s[1] / (s[1] - n[1]);
        const land = [s[0] + fr * (n[0] - s[0]), 0, t + fr * dt];
        path.push(land);
        const vx = s[2] + fr * (n[2] - s[2]), vy = s[3] + fr * (n[3] - s[3]);
        return { path, range: land[0], maxH, t: land[2], vLand: Math.hypot(vx, vy) };
      }
      s = n; t += dt; maxH = Math.max(maxH, s[1]);
      if (i % every === 0) path.push([s[0], s[1], t]);
      if (t > 60) break;
    }
    return { path, range: s[0], maxH, t, vLand: Math.hypot(s[2], s[3]) };
  },
};

/* =========================== projectile: sim =========================== */
const WORLD_W = 112, WORLD_H = 62;
export default {
  id: "projectile",
  title: "Projectile launcher",
  area: "science",
  category: "physics",
  grades: ["8", "9", "10", "11", "12", "college"],
  icon: "🎯",
  desc: "Fire a cannon at different angles, speeds and heights, with or without air resistance, and map the trajectories.",
  lesson: `# What to explore
Set the **angle**, **launch speed** and **height** of the cannon, then press **Fire**. The path stays on screen so you can compare shots. Move the target and try to hit it, then try to hit the same target with a *different* angle.

Turn on **air resistance** and fire the same shot again, especially with the light beach ball. How much shorter is it, and is the path still symmetrical?

# The science
Once the ball leaves the barrel, the only force (without air) is gravity, pulling straight down. So the motion splits into two independent parts:
- **Sideways:** no force, so the horizontal velocity $v\\cos\\theta$ never changes.
- **Up and down:** constant downward acceleration $g = 9.81\\ \\text{m/s}^2$, just like a dropped ball.

Together these make a **parabola**. From flat ground the range is $R = \\dfrac{v^2 \\sin 2\\theta}{g}$, which is largest at 45°, and angles that add to 90° (like 30° and 60°) land in the same spot. The peak height is $\\dfrac{(v\\sin\\theta)^2}{2g}$ above the launch point.

Air resistance pushes against the motion and grows with speed squared. It hits light, wide objects hardest, shortens the range, and makes the way down steeper than the way up. The best angle with drag is a bit below 45°.`,

  mount(root, ctx) {
    const K = makeKit("projectile", root, ctx);
    const S = { angle: 30, speed: 20, height: 0, drag: false, ball: "cannonball", target: 55, shots: [], flying: null, last: null, hitAngles: [] };
    const k = () => (S.drag ? model.dragK(BALLS[S.ball][1], BALLS[S.ball][2]) : 0);
    const resetHits = () => { S.hitAngles = []; };

    const view = K.canvas({ aspect: 0.6, minH: 230, maxH: 600, label: "Cannon, flight paths and target on a field", draw: () => draw() });
    const geo = () => { const s = Math.min((view.w - 30) / WORLD_W, (view.h - 34) / WORLD_H); return { s, ox: 18, oy: view.h - 22 }; };

    function fire() {
      const r = model.simulate({ v: S.speed, angle: S.angle, h: S.height, k: k() });
      const shot = Object.assign(r, { angle: S.angle, speed: S.speed, height: S.height, drag: S.drag, ball: S.ball,
        rangeNoDrag: model.range(S.speed, S.angle, S.height), hit: Math.abs(r.range - S.target) <= 1.5 });
      S.shots.push(shot); if (S.shots.length > 6) S.shots.shift();
      S.flying = { shot, t: 0 };
      if (K.reduced) finish();
      else loop.start();
    }
    function finish() {
      const shot = S.flying.shot; S.flying = null; S.last = shot;
      if (shot.hit && !S.hitAngles.includes(shot.angle)) S.hitAngles.push(shot.angle);
      msg.textContent = shot.hit ? "🎯 Hit! " + fmt(shot.range, 1) + " m" : (shot.range < S.target ? "Short by " : "Long by ") + fmt(Math.abs(shot.range - S.target), 1) + " m";
      loop.stop(); draw(); update(); K.changed();
    }
    const loop = K.loop((dt) => {
      if (!S.flying) { loop.stop(); return; }
      S.flying.t += dt * (slow.get() ? 0.3 : 1);
      if (S.flying.t >= S.flying.shot.t) finish(); else draw();
    });

    function pointAt(path, t) {
      for (let i = 1; i < path.length; i++) if (path[i][2] >= t) { const a = path[i - 1], b = path[i], f = (t - a[2]) / ((b[2] - a[2]) || 1); return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]; }
      return path[path.length - 1];
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), { s, ox, oy } = geo();
      const X = (x) => ox + x * s, Y = (y) => oy - y * s;
      g.clearRect(0, 0, w, hh);
      // grid & axis
      g.strokeStyle = c.line; g.lineWidth = 1;
      for (let x = 0; x <= 110; x += 10) { g.beginPath(); g.moveTo(X(x), oy); g.lineTo(X(x), Y(WORLD_H - 2)); g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1; if (x % 20 === 0) label(g, x + " m", X(x), oy + 15, c.muted, 10, "center"); }
      for (let y = 10; y < WORLD_H; y += 10) { g.globalAlpha = 0.45; g.beginPath(); g.moveTo(ox, Y(y)); g.lineTo(X(110), Y(y)); g.stroke(); g.globalAlpha = 1; label(g, y + " m", ox + 2, Y(y) - 3, c.muted, 10); }
      g.fillStyle = "#16a34a"; g.fillRect(0, oy, w, 3);
      // target
      const tx = X(S.target);
      g.fillStyle = "#dc2626"; g.fillRect(tx - 1.5 * s, oy - 4, 3 * s, 5);
      g.strokeStyle = "#dc2626"; g.lineWidth = 2; g.beginPath(); g.moveTo(tx, oy - 4); g.lineTo(tx, oy - 26); g.stroke();
      g.fillStyle = "#dc2626"; g.beginPath(); g.moveTo(tx, oy - 26); g.lineTo(tx + 14, oy - 21); g.lineTo(tx, oy - 16); g.fill();
      // platform + cannon
      if (S.height > 0) { g.fillStyle = c.muted; g.globalAlpha = 0.5; g.fillRect(X(0) - 12, Y(S.height), 24, S.height * s); g.globalAlpha = 1; }
      g.save(); g.translate(X(0), Y(S.height)); g.rotate(-S.angle * DEG);
      g.fillStyle = c.text; g.fillRect(-4, -5, 26, 10); g.restore();
      g.fillStyle = c.muted; g.beginPath(); g.arc(X(0), Y(S.height), 7, 0, Math.PI * 2); g.fill();
      // trails
      S.shots.forEach((sh, i) => {
        const cur = S.flying && S.flying.shot === sh;
        const old = i < S.shots.length - 1 && !cur;
        g.strokeStyle = sh.drag ? "#ea580c" : c.accent; g.globalAlpha = old ? 0.35 : 1; g.lineWidth = old ? 1.5 : 2.5;
        g.beginPath();
        for (const p of sh.path) { if (cur && p[2] > S.flying.t) break; p === sh.path[0] ? g.moveTo(X(p[0]), Y(p[1])) : g.lineTo(X(p[0]), Y(p[1])); }
        if (cur) { const p = pointAt(sh.path, S.flying.t); g.lineTo(X(p[0]), Y(p[1])); }
        g.stroke(); g.globalAlpha = 1;
        if (!cur && !old) {
          // peak marker
          let pk = sh.path[0]; for (const p of sh.path) if (p[1] > pk[1]) pk = p;
          g.fillStyle = c.text; g.beginPath(); g.arc(X(pk[0]), Y(pk[1]), 3, 0, 7); g.fill();
          label(g, fmt(pk[1], 1) + " m", X(pk[0]), Y(pk[1]) - 8, c.text, 11, "center");
        }
      });
      if (S.flying) {
        const p = pointAt(S.flying.shot.path, S.flying.t), rr = Math.max(4, BALLS[S.ball][2] * s * 3);
        g.fillStyle = c.text; g.beginPath(); g.arc(X(p[0]), Y(p[1]), Math.min(rr, 10), 0, 7); g.fill();
      }
    }

    const out = K.readouts([["range", "Range"], ["maxh", "Max height"], ["time", "Time of flight"], ["vland", "Landing speed"], ["pred", "Predicted range (no air)"], ["target", "Target at"]]);
    function update() {
      const L = S.last;
      out.set("range", L ? fmt(L.range, 1) + " m" : "—");
      out.set("maxh", L ? fmt(L.maxH, 1) + " m" : "—");
      out.set("time", L ? fmt(L.t, 2) + " s" : "—");
      out.set("vland", L ? fmt(L.vLand, 1) + " m/s" : "—");
      out.set("pred", fmt(model.range(S.speed, S.angle, S.height), 1) + " m");
      out.set("target", fmt(S.target, 0) + " m");
    }
    const changed = () => { draw(); update(); };
    const ang = K.slider({ label: "Angle", min: 0, max: 90, step: 1, value: S.angle, fmt: (v) => v + "°", onInput: (v) => { S.angle = v; changed(); } });
    const spd = K.slider({ label: "Launch speed", min: 5, max: 30, step: 0.5, value: S.speed, fmt: (v) => fmt(v, 1) + " m/s", onInput: (v) => { S.speed = v; resetHits(); changed(); } });
    const hgt = K.slider({ label: "Launch height", min: 0, max: 15, step: 0.5, value: 0, fmt: (v) => fmt(v, 1) + " m", onInput: (v) => { S.height = v; resetHits(); changed(); } });
    const tgt = K.slider({ label: "Target distance", min: 5, max: 100, step: 1, value: S.target, fmt: (v) => v + " m", onInput: (v) => { S.target = v; resetHits(); changed(); } });
    const ball = K.select({ label: "Projectile", value: S.ball, options: Object.entries(BALLS).map(([id, [n, m, d]]) => [id, `${n} (${m} kg, ${Math.round(d * 100)} cm)`]), onChange: (v) => { S.ball = v; resetHits(); changed(); } });
    const drag = K.toggle({ label: "Air resistance", onChange: (v) => { S.drag = v; resetHits(); changed(); } });
    const slow = K.toggle({ label: "Slow motion" });
    const fireBtn = K.button("🔥 Fire", () => { fire(); }, { class: K.P + "btn " + K.P + "fire" });
    const clearBtn = K.button("Clear paths", () => { S.shots = []; S.flying = null; loop.stop(); msg.textContent = ""; changed(); K.changed(); });
    const msg = h("div", { class: K.P + "msg", role: "status" });

    K.layout(
      [view.el, h("div", { class: K.P + "btns" }, fireBtn, clearBtn), msg],
      [K.heading("Cannon"), ang.el, spd.el, hgt.el, ball.el, drag.el, K.heading("Field"), tgt.el, slow.el, out.el,
        h("p", { class: K.P + "note", text: "Orange paths had air resistance; the dot marks each peak." })]
    );
    // drag on the field to aim: horizontal position sets the target, or drag near the cannon to set the angle
    K.pointer(view.cv, {
      down(x, y) { const { s, ox, oy } = geo(); return Math.hypot(x - ox, y - (oy - S.height * s)) < 60 ? true : false; },
      move(x, y, e, active) { if (!active) return; const { s, ox, oy } = geo(); const a = Math.round(clamp(Math.atan2((oy - S.height * s) - y, x - ox) / DEG, 0, 90)); S.angle = a; ang.set(a); changed(); },
      up() { K.changed(); },
    });
    update();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const L = S.last;
        return { angle: S.angle, speed: S.speed, height: S.height, drag: S.drag, ball: S.ball, target: S.target, shots: S.shots.length,
          flying: !!S.flying, hitAngles: S.hitAngles.slice(),
          last: L ? { range: L.range, maxH: L.maxH, t: L.t, hit: L.hit, angle: L.angle, speed: L.speed, height: L.height, drag: L.drag, ball: L.ball, rangeNoDrag: L.rangeNoDrag } : null };
      },
    };
  },

  challenges: [
    { text: "Hit the target: land within **1.5 m** of the flag.",
      check: (s) => !!(s.last && s.last.hit),
      hint: "Look at the *predicted range* readout as you change the angle or speed, then fire." },
    { text: "From ground level with no air resistance, fire at the angle that gives the **longest possible range**.",
      check: (s) => !!(s.last && !s.last.drag && s.last.height === 0 && s.last.angle === 45),
      hint: "Range is $\\dfrac{v^2\\sin 2\\theta}{g}$, and $\\sin 2\\theta$ is biggest when $2\\theta = 90^{\\circ}$." },
    { text: "Hit the same target with **two different angles** at least 10° apart (same speed and height).",
      check: (s) => s.hitAngles.length >= 2 && Math.max(...s.hitAngles) - Math.min(...s.hitAngles) >= 10,
      hint: "Without air, angles that add up to 90° (like 30° and 60°) land in the same place from ground level." },
    { text: "Launch a ball that rises at least **15 m** above the ground.",
      check: (s) => !!(s.last && s.last.maxH >= 15),
      hint: "Peak height is the launch height plus $\\dfrac{(v\\sin\\theta)^2}{2g}$: aim high and fire fast." },
    { text: "With **air resistance** on, fire a shot that lands at least **20% shorter** than it would without air.",
      check: (s) => !!(s.last && s.last.drag && s.last.range <= 0.8 * s.last.rangeNoDrag),
      hint: "Drag matters most for light, wide objects moving fast. Try the beach ball at high speed." },
  ],

  quiz(r) {
    const g = G_EARTH, out = [];
    // 1. flat-ground range
    const v1 = r.pick([10, 12, 15, 18, 20, 25]), a1 = r.pick([15, 30, 45, 60, 75]), R1 = model.flatRange(v1, a1);
    out.push(numP({
      q: `A ball is launched from flat ground at ${v1} m/s, ${a1}° above the horizontal. Ignoring air resistance ($g = 9.81\\ \\text{m/s}^2$), how far away does it land? Round to 1 decimal place.`,
      value: round(R1, 1), tol: 0.15, unit: "m",
      hints: ["Use $R = \\dfrac{v^2 \\sin 2\\theta}{g}$.", `$2\\theta = ${2 * a1}^{\\circ}$ and $\\sin ${2 * a1}^{\\circ} \\approx ${fmt(Math.sin(2 * a1 * DEG), 4)}$.`],
      steps: [`$R = \\dfrac{${v1}^2 \\times \\sin ${2 * a1}^{\\circ}}{9.81} = \\dfrac{${v1 * v1} \\times ${fmt(Math.sin(2 * a1 * DEG), 4)}}{9.81} \\approx ${fmt(R1, 1)}$ m`],
      data: { v: v1, angle: a1, g },
    }));
    // 2. maximum height
    const v2 = r.pick([8, 10, 14, 16, 20, 24]), a2 = r.pick([30, 45, 60, 90]), H2 = model.maxHeight(v2, a2, 0);
    out.push(numP({
      q: `A rock is thrown at ${v2} m/s at ${a2}° above the horizontal. How high above the launch point does it rise? Ignore air resistance and round to 1 decimal place.`,
      value: round(H2, 1), tol: 0.15, unit: "m",
      hints: ["Only the vertical part of the velocity matters for height: $v_y = v\\sin\\theta$.", "At the top $v_y = 0$, so $H = \\dfrac{v_y^2}{2g}$."],
      steps: [`$v_y = ${v2} \\sin ${a2}^{\\circ} \\approx ${fmt(v2 * Math.sin(a2 * DEG), 3)}$ m/s`, `$H = \\dfrac{${fmt(v2 * Math.sin(a2 * DEG), 3)}^2}{2 \\times 9.81} \\approx ${fmt(H2, 1)}$ m`],
      data: { v: v2, angle: a2, g },
    }));
    // 3. horizontal launch from a height
    const h3 = r.pick([5, 10, 15, 20, 45]), v3 = r.int(3, 12), t3 = Math.sqrt(2 * h3 / g), d3 = v3 * t3;
    out.push(numP({
      q: `A ball rolls off a ${h3} m high cliff moving horizontally at ${v3} m/s. How far from the foot of the cliff does it land? Ignore air resistance and round to 1 decimal place.`,
      value: round(d3, 1), tol: 0.15, unit: "m",
      hints: ["First find the fall time from $h = \\tfrac{1}{2}gt^2$ — the sideways speed doesn't change it.", "Then distance = horizontal speed × time."],
      steps: [`$t = \\sqrt{\\dfrac{2 \\times ${h3}}{9.81}} \\approx ${fmt(t3, 3)}$ s`, `$d = ${v3} \\times ${fmt(t3, 3)} \\approx ${fmt(d3, 1)}$ m`],
      data: { h: h3, v: v3, g },
    }));
    // 4. conceptual
    const kind = r.int(0, 2);
    if (kind === 0) {
      const a = r.pick([15, 20, 25, 30, 35, 40]);
      out.push(choiceP(r, { q: `From flat ground with no air resistance, a ball launched at ${a}° lands at a certain spot. Which other angle (same speed) lands at exactly the same spot?`,
        correct: `${90 - a}°`, wrong: [`${2 * a}°`, `${a + 45}°`, `${180 - a}°`, "45°"].filter((x) => x !== `${90 - a}°`),
        hints: ["Range depends on $\\sin 2\\theta$."], steps: [`$\\sin(2 \\times ${a}^{\\circ}) = \\sin(2 \\times ${90 - a}^{\\circ})$ because $2\\theta$ and $180^{\\circ} - 2\\theta$ have the same sine, so ${a}° and ${90 - a}° (which add to 90°) give the same range.`], data: { kind, a } }));
    } else if (kind === 1) {
      out.push(choiceP(r, { q: "Ignoring air resistance, what is true of a cannonball's velocity at the very top of its path?",
        correct: "It is horizontal and equal to the launch speed times cos θ", wrong: ["It is zero", "It is vertical", "It equals the launch speed"],
        hints: ["Split the velocity into horizontal and vertical parts. Which part does gravity change?"], steps: ["Gravity only changes the vertical part. At the top the vertical part is momentarily zero, so what is left is the unchanged horizontal part, $v\\cos\\theta$."], data: { kind } }));
    } else {
      out.push(choiceP(r, { q: "How does air resistance change the path of a fast, light ball compared with no air?",
        correct: "Shorter range, lower peak, and a steeper way down", wrong: ["Longer range and higher peak", "Exactly the same parabola, just slower", "Shorter range but a perfectly symmetric path"],
        hints: ["Drag always points opposite to the motion and grows with speed."], steps: ["Drag removes energy the whole flight, so the ball does not go as high or as far. It has slowed sideways by the time it comes down, so the descent is steeper than the climb."], data: { kind } }));
    }
    return out;
  },
};
