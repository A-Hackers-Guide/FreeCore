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

/* =========================== magnets: pure model =========================== */
// Positions in cm on a screen-style plane (x right, y down). A magnet is two opposite "poles"
// (N = +s, S = -s) a distance 2d apart along its axis; field from each pole ~ q r̂ / r².
const DISP_K = 2000, EM_K = 0.01, MU0 = 4 * Math.PI * 1e-7, TWO_PI = 2 * Math.PI;

export const model = {
  DISP_K, EM_K, MU0,
  poles(m) {
    const ux = Math.cos(m.angle), uy = Math.sin(m.angle);
    return [[m.x + ux * m.d, m.y + uy * m.d, m.s], [m.x - ux * m.d, m.y - uy * m.d, -m.s]];
  },
  field(m, x, y) {
    let bx = 0, by = 0;
    for (const [px, py, q] of model.poles(m)) {
      const dx = x - px, dy = y - py, r2 = Math.max(dx * dx + dy * dy, 0.04), r3 = r2 * Math.sqrt(r2);
      bx += q * dx / r3; by += q * dy / r3;
    }
    return [bx, by];
  },
  strength: (m, x, y) => Math.hypot(...model.field(m, x, y)),
  toMicroTesla: (b) => b * DISP_K,
  // Direction a compass needle's north end points (radians, screen angle: 0 = right, +π/2 = down).
  needle: (m, x, y) => { const [bx, by] = model.field(m, x, y); return Math.atan2(by, bx); },
  // Electromagnet dipole strength (same units as a bar magnet's s): proportional to turns × current.
  emStrength: (turns, current) => EM_K * turns * current,
  // Long solenoid: B = mu0 n I (tesla), n = turns per metre.
  solenoidB: (turnsPerMetre, current) => MU0 * turnsPerMetre * current,
  // Trace a field line with midpoint (RK2) steps along +B (dir = 1) or -B (dir = -1).
  trace(m, x0, y0, { dir = 1, step = 0.5, max = 600, bounds = [0, 0, 60, 40], stopR = 0.7 } = {}) {
    const pts = [[x0, y0]], south = model.poles(m).find((p) => Math.sign(p[2]) === -dir);
    let x = x0, y = y0;
    const unit = (px, py) => { const [bx, by] = model.field(m, px, py), L = Math.hypot(bx, by) || 1; return [dir * bx / L, dir * by / L]; };
    for (let i = 0; i < max; i++) {
      const [ax, ay] = unit(x, y), [bx2, by2] = unit(x + ax * step / 2, y + ay * step / 2);
      x += bx2 * step; y += by2 * step;
      pts.push([x, y]);
      if (x < bounds[0] - 2 || y < bounds[1] - 2 || x > bounds[2] + 2 || y > bounds[3] + 2) break;
      if (south && Math.hypot(x - south[0], y - south[1]) < stopR) break;
    }
    return pts;
  },
};

/* =========================== magnets: sim =========================== */
const WORLD_W = 60;
const B_START = (() => { const m = { x: 0, y: 0, angle: 0, d: 5, s: 1 }; return model.toMicroTesla(model.strength(m, 16, 0)); })();
const deg = (a) => ((a * 180 / Math.PI) % 360 + 360) % 360;

export default {
  id: "magnets",
  title: "Magnets & electromagnets",
  area: "science",
  category: "physics",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"],
  icon: "🧲",
  desc: "Map the invisible field around a bar magnet with a compass, then build an electromagnet from a coil and a battery.",
  lesson: `# What to explore
Drag the **compass** around the **bar magnet** (or use the arrow buttons). Its needle swings to line up with the magnetic field, and the meter shows how strong the field is right there. Turn on the **field lines** and the **needle grid** to see the whole pattern at once. Rotate or flip the magnet, and change its strength.

Then switch to the **electromagnet**: a coil of wire wrapped round an iron core and joined to a battery. Add loops, turn up the current, reverse it, or switch to AC (current that keeps changing direction).

# The science
Every magnet has a **north** and a **south** pole. Field lines leave the north pole, curve round and enter the south pole; where the lines crowd together the field is strong. A compass is itself a tiny magnet, so its north end points along the field. Like poles repel and unlike poles attract — that is why a compass's north end points toward Earth's far north: a magnetic *south* pole is hidden up there.

The field fades fast with distance: twice as far from a small magnet means about $\\dfrac{1}{8}$ of the strength (it falls like $\\dfrac{1}{r^3}$). An electric current also makes a magnetic field. Coiling the wire adds up the fields of all the loops, so the electromagnet's strength grows with **turns × current**. Reverse the current and the poles swap; switch it off and the field disappears. Inside a long coil the field is $B = \\mu_0 n I$, where $n$ is turns per metre.`,

  mount(root, ctx) {
    const K = makeKit("magnets", root, ctx, `.sim-magnets-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.sim-magnets-pad button{padding:8px 0}`);
    const S = { mode: "bar", bar: { x: 30, y: 20, angle: 0, d: 5, s: 1 }, loops: 2, current: 3, ac: false, t: 0,
      compass: { x: 46, y: 20, a: 0, w: 0 }, lines: true, grid: false, move: "compass", worldH: 40, drag: null };
    const magnet = () => {
      if (S.mode === "bar") return S.bar;
      const I = S.ac ? S.current * Math.sin(TWO_PI * 0.5 * S.t) : S.current;
      return { x: S.bar.x, y: S.bar.y, angle: S.bar.angle, d: 4, s: model.emStrength(S.loops * 10, I), I };
    };

    const view = K.canvas({ aspect: 0.62, minH: 260, maxH: 600, label: "Magnet, compass and magnetic field lines", draw: () => { S.worldH = WORLD_W * view.h / view.w; keepInside(); draw(); } });
    const sc = () => view.w / WORLD_W;
    function keepInside() {
      S.bar.x = clamp(S.bar.x, 6, WORLD_W - 6); S.bar.y = clamp(S.bar.y, 4, S.worldH - 4);
      S.compass.x = clamp(S.compass.x, 3, WORLD_W - 3); S.compass.y = clamp(S.compass.y, 3, S.worldH - 3);
    }

    let lineCache = null, lineKey = "";
    function fieldLines(m) {
      const key = [m.x, m.y, m.angle, Math.sign(m.s), Math.round(Math.abs(m.s) * 10), S.worldH, S.mode].join();
      if (key === lineKey) return lineCache;
      lineKey = key;
      if (Math.abs(m.s) < 0.02) return (lineCache = []);
      const n = clamp(Math.round(10 + 8 * Math.abs(m.s)), 8, 26) * (K.lowEnd ? 0.6 : 1) | 0;
      const north = model.poles(m).find((p) => p[2] > 0), south = model.poles(m).find((p) => p[2] < 0);
      const out = [], opt = { bounds: [0, 0, WORLD_W, S.worldH], step: 0.45, max: K.lowEnd ? 300 : 700 };
      for (let i = 0; i < n; i++) {
        const ph = m.angle + (i + 0.5) / n * TWO_PI;
        out.push(model.trace(m, north[0] + 0.6 * Math.cos(ph), north[1] + 0.6 * Math.sin(ph), opt));
        // lines arriving at S from outside the view (traced backwards; skip ones that loop back to N)
        const back = model.trace(m, south[0] + 0.6 * Math.cos(ph), south[1] + 0.6 * Math.sin(ph), Object.assign({ dir: -1 }, opt));
        const [ex, ey] = back[back.length - 1];
        if (Math.hypot(ex - north[0], ey - north[1]) > 1) out.push(back.reverse());
      }
      return (lineCache = out);
    }

    function draw() {
      const g = view.g, w = view.w, hh = view.h, c = K.colors(), k = sc(), m = magnet();
      g.clearRect(0, 0, w, hh);
      // needle grid
      if (S.grid) {
        const gs = 4;
        for (let x = gs / 2; x < WORLD_W; x += gs) for (let y = gs / 2; y < S.worldH; y += gs) {
          const [bx, by] = model.field(m, x, y), B = Math.hypot(bx, by);
          if (B < 1e-6) continue;
          const a = Math.atan2(by, bx), L = gs * k * 0.32, al = clamp(0.25 + 0.25 * Math.log10(model.toMicroTesla(B) + 1), 0.15, 1);
          g.globalAlpha = al;
          g.strokeStyle = "#dc2626"; g.lineWidth = 2; g.beginPath(); g.moveTo(x * k, y * k); g.lineTo(x * k + Math.cos(a) * L, y * k + Math.sin(a) * L); g.stroke();
          g.strokeStyle = c.muted; g.beginPath(); g.moveTo(x * k, y * k); g.lineTo(x * k - Math.cos(a) * L, y * k - Math.sin(a) * L); g.stroke();
        }
        g.globalAlpha = 1;
      }
      // field lines
      if (S.lines) {
        g.strokeStyle = c.accent; g.lineWidth = 1.4; g.globalAlpha = 0.75;
        for (const pts of fieldLines(m)) {
          g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k))); g.stroke();
          const j = Math.floor(pts.length * 0.35);
          if (pts.length > 12) { const [x1, y1] = pts[j], [x2, y2] = pts[j + 2]; arrow(g, x1 * k, y1 * k, x1 * k + (x2 - x1) * k * 3, y1 * k + (y2 - y1) * k * 3, c.accent, 1.4, 7); }
        }
        g.globalAlpha = 1;
      }
      // magnet / electromagnet
      g.save(); g.translate(m.x * k, m.y * k); g.rotate(m.angle);
      if (S.mode === "bar") {
        const L = 6 * k, H = 1.6 * k;
        g.fillStyle = "#dc2626"; g.fillRect(0, -H, L, 2 * H);
        g.fillStyle = "#2563eb"; g.fillRect(-L, -H, L, 2 * H);
        g.strokeStyle = c.text; g.lineWidth = 1.5; g.strokeRect(-L, -H, 2 * L, 2 * H);
        g.fillStyle = "#fff"; g.font = `bold ${Math.round(Math.max(12, H * 1.1))}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("N", L * 0.6, 0); g.fillText("S", -L * 0.6, 0);
      } else {
        const L = 5 * k, H = 1.1 * k, turns = S.loops * 5;
        g.fillStyle = "#8b8f98"; g.fillRect(-L, -H, 2 * L, 2 * H);
        g.strokeStyle = "#b45309"; g.lineWidth = Math.max(2, k * 0.35);
        for (let i = 0; i < turns; i++) { const x = -L * 0.85 + (1.7 * L) * (i + 0.5) / turns; g.beginPath(); g.ellipse(x, 0, k * 0.35, H * 1.45, 0, 0, TWO_PI); g.stroke(); }
        // leads down to the battery
        g.strokeStyle = c.text; g.lineWidth = 2; const by = H * 1.45 + 2.6 * k;
        g.beginPath(); g.moveTo(-L * 0.85, H * 1.45); g.lineTo(-L * 0.85, by); g.lineTo(-k * 0.8, by); g.moveTo(k * 0.8, by); g.lineTo(L * 0.85, by); g.lineTo(L * 0.85, H * 1.45); g.stroke();
        g.lineWidth = 3; g.beginPath(); g.moveTo(-k * 0.8, by - k * 0.9); g.lineTo(-k * 0.8, by + k * 0.9); g.stroke();
        g.lineWidth = 2; g.beginPath(); g.moveTo(k * 0.8, by - k * 0.5); g.lineTo(k * 0.8, by + k * 0.5); g.stroke();
        if (Math.abs(m.I) > 0.05) {
          const pos = m.I > 0 ? -1 : 1; // which plate is +
          g.fillStyle = c.text; g.font = "13px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
          g.fillText("+", pos * k * 0.8 + pos * 10, by - k * 0.9 - 6); g.fillText("−", -pos * k * 0.8 - pos * 10, by - k * 0.9 - 6);
          g.font = `bold ${Math.round(Math.max(12, k * 1.3))}px system-ui, sans-serif`; g.fillStyle = m.s > 0 ? "#dc2626" : "#2563eb";
          g.fillText(m.s > 0 ? "N" : "S", L + k * 1.2, 0); g.fillStyle = m.s > 0 ? "#2563eb" : "#dc2626"; g.fillText(m.s > 0 ? "S" : "N", -L - k * 1.2, 0);
        }
      }
      g.restore();
      // compass
      const cx = S.compass.x * k, cy = S.compass.y * k, cr = Math.max(16, 2.4 * k);
      g.fillStyle = c.panel; g.strokeStyle = c.text; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, cr, 0, TWO_PI); g.fill(); g.stroke();
      const a = S.compass.a, nx = Math.cos(a), ny = Math.sin(a), px = -ny, py = nx, nl = cr * 0.82, nw = cr * 0.2;
      g.fillStyle = "#dc2626"; g.beginPath(); g.moveTo(cx + nx * nl, cy + ny * nl); g.lineTo(cx + px * nw, cy + py * nw); g.lineTo(cx - px * nw, cy - py * nw); g.fill();
      g.fillStyle = c.muted; g.beginPath(); g.moveTo(cx - nx * nl, cy - ny * nl); g.lineTo(cx + px * nw, cy + py * nw); g.lineTo(cx - px * nw, cy - py * nw); g.fill();
      g.fillStyle = c.text; g.beginPath(); g.arc(cx, cy, 2.5, 0, TWO_PI); g.fill();
      label(g, fmt(reading(), 1) + " µT", cx, cy + cr + 14, c.text, 12, "center", "middle");
      label(g, "Drag the compass or the magnet", 8, hh - 8, c.muted, 11);
    }

    const reading = () => model.toMicroTesla(model.strength(magnet(), S.compass.x, S.compass.y));
    const target = () => model.needle(magnet(), S.compass.x, S.compass.y);
    function settleNeedle(dt) {
      const m = magnet(), B = model.strength(m, S.compass.x, S.compass.y);
      if (B < 1e-7) { S.compass.w *= 0.98; S.compass.a += S.compass.w * dt; return; }
      if (K.reduced || !loop.running) { S.compass.a = target(); S.compass.w = 0; return; }
      const stiff = clamp(40 * Math.sqrt(model.toMicroTesla(B)), 4, 400);
      const sub = 4, hdt = dt / sub;
      for (let i = 0; i < sub; i++) {
        const err = Math.atan2(Math.sin(target() - S.compass.a), Math.cos(target() - S.compass.a));
        S.compass.w += (stiff * err - 2.2 * Math.sqrt(stiff) * S.compass.w) * hdt;
        S.compass.a += S.compass.w * hdt;
      }
    }

    const loop = K.loop((dt) => { S.t += dt; settleNeedle(dt); draw(); update(); });

    K.pointer(view.cv, {
      down(x, y) {
        const k = sc(), wx = x / k, wy = y / k;
        if (Math.hypot(wx - S.compass.x, wy - S.compass.y) < Math.max(16, 2.4 * k) / k + 1) { S.drag = { what: "compass", ox: wx - S.compass.x, oy: wy - S.compass.y }; return true; }
        const dx = wx - S.bar.x, dy = wy - S.bar.y, lx = dx * Math.cos(-S.bar.angle) - dy * Math.sin(-S.bar.angle), ly = dx * Math.sin(-S.bar.angle) + dy * Math.cos(-S.bar.angle);
        if (Math.abs(lx) < 7 && Math.abs(ly) < 3) { S.drag = { what: "bar", ox: dx, oy: dy }; return true; }
        return false;
      },
      move(x, y, e, active) {
        if (!active || !S.drag) return;
        const k = sc(), o = S.drag.what === "compass" ? S.compass : S.bar;
        o.x = x / k - S.drag.ox; o.y = y / k - S.drag.oy; keepInside();
        if (!loop.running) settleNeedle(0);
        draw(); update();
      },
      up() { S.drag = null; K.changed(); },
    });

    const nudge = (dx, dy) => { const o = S.move === "compass" ? S.compass : S.bar; o.x += dx; o.y += dy; keepInside(); settleNeedle(0); draw(); update(); K.changed(); };
    const moveSel = K.select({ label: "Arrow buttons move the…", value: "compass", options: [["compass", "Compass"], ["magnet", "Magnet / coil"]], onChange: (v) => { S.move = v; } });
    const pad = h("div", { class: K.P + "pad", role: "group", "aria-label": "Move" },
      K.button("←", () => nudge(-1, 0), { "aria-label": "Move left" }), K.button("↑", () => nudge(0, -1), { "aria-label": "Move up" }),
      K.button("↓", () => nudge(0, 1), { "aria-label": "Move down" }), K.button("→", () => nudge(1, 0), { "aria-label": "Move right" }));
    const rot = K.button("Rotate 45°", () => { S.bar.angle = (S.bar.angle + Math.PI / 4) % TWO_PI; settleNeedle(0); draw(); update(); K.changed(); });
    const flip = K.button("Flip", () => { S.bar.angle = (S.bar.angle + Math.PI) % TWO_PI; settleNeedle(0); draw(); update(); K.changed(); });

    const strength = K.slider({ label: "Magnet strength", min: 0.2, max: 2, step: 0.1, value: 1, fmt: (v) => fmt(v, 1) + "×", onInput: (v) => { S.bar.s = v; settleNeedle(0); draw(); update(); } });
    const loops = K.slider({ label: "Coil loops", min: 1, max: 4, step: 1, value: S.loops, fmt: (v) => `${v} (${v * 10} turns)`, onInput: (v) => { S.loops = v; settleNeedle(0); draw(); update(); } });
    const current = K.slider({ label: "Battery current", min: -5, max: 5, step: 0.5, value: S.current, fmt: (v) => fmt(v, 1) + " A", onInput: (v) => { S.current = v; settleNeedle(0); draw(); update(); } });
    const ac = K.toggle({ label: "AC (current keeps reversing)", onChange: (v) => { S.ac = v; if (v && !loop.running) loop.start(); } });
    const emBox = h("div", { class: K.P + "em" }, loops.el, current.el, ac.el);
    const barBox = h("div", null, strength.el);
    const modeSel = K.select({ label: "Magnet", value: "bar", options: [["bar", "Bar magnet"], ["em", "Electromagnet (coil + battery)"]],
      onChange: (v) => { S.mode = v; emBox.hidden = v !== "em"; barBox.hidden = v !== "bar"; settleNeedle(0); draw(); update(); } });
    emBox.hidden = true;
    const lines = K.toggle({ label: "Show field lines", checked: true, onChange: (v) => { S.lines = v; draw(); } });
    const grid = K.toggle({ label: "Show needle grid", checked: false, onChange: (v) => { S.grid = v; draw(); } });
    const out = K.readouts([["B", "Field at compass"], ["dir", "Needle points"], ["ratio", "vs. start"], ["str", "Magnet strength"]]);

    const words = (a) => { const d = (360 - deg(a)) % 360; return ["right", "up-right", "up", "up-left", "left", "down-left", "down", "down-right"][Math.round(d / 45) % 8] + ` (${Math.round(d)}°)`; };
    function update() {
      const m = magnet(), B = reading();
      out.set("B", fmt(B, B < 10 ? 2 : 1) + " µT");
      out.set("dir", B < 0.01 ? "anywhere" : words(target()));
      out.set("ratio", fmt(B / B_START, 2) + "×");
      out.set("str", fmt(Math.abs(m.s), 2) + (S.mode === "em" ? (m.s < 0 ? " (N on left)" : m.s > 0 ? " (N on right)" : " (off)") : ""));
    }
    const reset = () => {
      Object.assign(S.bar, { x: 30, y: S.worldH / 2, angle: 0, s: 1 }); Object.assign(S.compass, { x: 46, y: S.worldH / 2, w: 0 });
      S.loops = 2; S.current = 3; S.ac = false; S.t = 0; strength.set(1); loops.set(2); current.set(3); ac.set(false);
      S.compass.a = target(); draw(); update();
    };

    K.layout(
      [view.el, K.transport(loop, { onStep: () => { S.t += 0.1; S.compass.a = target(); draw(); update(); }, onReset: reset })],
      [K.heading("Magnet"), modeSel.el, barBox, emBox, h("div", { class: K.P + "btns" }, rot, flip), K.heading("Move"), moveSel.el, pad,
        K.heading("View"), lines.el, grid.el, K.heading("Field meter"), out.el,
        h("p", { class: K.P + "note", text: "µT = microtesla. Earth's own field (about 50 µT) is left out so you can see the magnet's field clearly." })]
    );
    requestAnimationFrame(() => { reset(); });
    S.compass.a = target(); update();
    if (!K.reduced) loop.start();

    return {
      destroy() { loop.stop(); K.destroy(); },
      state() {
        const m = magnet(), B = reading(), a = target();
        return { mode: S.mode, B, ratio: B / B_START, needleDeg: (360 - deg(a)) % 360, compass: { x: S.compass.x, y: S.compass.y },
          magnet: { x: m.x, y: m.y, angle: deg(m.angle), strength: m.s }, loops: S.loops, turns: S.loops * 10, current: S.current, ac: S.ac,
          emStrength: S.mode === "em" ? model.emStrength(S.loops * 10, S.current) : 0,
          emNorth: S.mode === "em" && !S.ac && S.current !== 0 ? ((S.current > 0) === (Math.cos(S.bar.angle) >= 0) ? "right" : "left") : null };
      },
    };
  },

  challenges: [
    { text: "With the bar magnet, make the compass reading at least **4 times** its starting value.",
      check: (s) => s.mode === "bar" && s.ratio >= 4,
      hint: "The field gets much stronger close to a pole. Drag the compass nearer the magnet's ends (or turn up the strength)." },
    { text: "Make the compass needle point **left** (within 15°) near the bar magnet, without flipping or rotating the magnet.",
      check: (s) => s.mode === "bar" && s.B > 1 && Math.abs(s.magnet.angle) < 1 && Math.abs(s.needleDeg - 180) <= 15,
      hint: "Field lines leave N and curve round to S. Directly above or below the middle of the magnet they run from the N end toward the S end." },
    { text: "Find a spot where the bar magnet's field at the compass is **weaker than 2 µT**.",
      check: (s) => s.mode === "bar" && s.B < 2,
      hint: "The field of a magnet fades roughly like $1/r^3$: move the compass far away, or weaken the magnet." },
    { text: "Wire the **electromagnet** so its north pole is on the **left** (steady DC, magnet not rotated).",
      check: (s) => s.mode === "em" && s.emNorth === "left" && Math.abs(s.magnet.angle) < 1,
      hint: "Reversing the current through the coil swaps its poles. Drag the current slider below zero." },
    { text: "Build an electromagnet with a strength of at least **1.5×** (stronger than the default bar magnet).",
      check: (s) => s.mode === "em" && Math.abs(s.emStrength) >= 1.5 - 1e-9,
      hint: "Strength grows with turns × current. Try 4 loops (40 turns) and 4 A or more." },
  ],

  quiz(r) {
    const out = [];
    // 1. poles
    const v = r.int(0, 2);
    if (v === 0) out.push(choiceP(r, { q: "The north pole of one magnet is brought close to the **south** pole of another. What happens?",
      correct: "They attract", wrong: ["They repel", "Nothing happens", "They attract only if both are iron"],
      hints: ["Remember the rule for like and unlike poles."], steps: ["Unlike poles (N and S) attract each other."], data: { variant: "unlike" } }));
    else if (v === 1) out.push(choiceP(r, { q: "Two magnets are pushed together **north pole to north pole**. What do you feel?",
      correct: "They push each other apart", wrong: ["They pull together", "Nothing", "They stick, then spin"],
      hints: ["Are these like or unlike poles?"], steps: ["Like poles (N and N) repel, so they push apart."], data: { variant: "like" } }));
    else out.push(choiceP(r, { q: "Outside a bar magnet, which way do magnetic field lines run?",
      correct: "From the north pole to the south pole", wrong: ["From the south pole to the north pole", "Straight out of the middle", "In circles round the middle only"],
      hints: ["A compass's north end points along the field line."], steps: ["Field lines leave the north pole and loop round to enter the south pole."], data: { variant: "lines" } }));
    // 2. electromagnet scaling
    const n1 = r.pick([20, 40, 50, 100]), i1 = r.pick([1, 2, 3, 4]), b1 = r.pick([2, 3, 4, 5, 6]);
    const n2 = n1 * r.pick([2, 3, 0.5]), i2 = i1 * r.pick([1, 2, 0.5]), b2 = b1 * (model.emStrength(n2, i2) / model.emStrength(n1, i1));
    out.push(numP({ q: `A coil with ${n1} turns carrying ${i1} A makes a field of ${b1} mT at its end. What field does a coil with ${Math.round(n2)} turns carrying ${fmt(i2, 1)} A make at the same place? (Same size coil.)`,
      value: round(b2, 2), tol: 0.01, unit: "mT",
      hints: ["The field is proportional to turns × current.", `Compare $${Math.round(n2)} \\times ${fmt(i2, 1)}$ with $${n1} \\times ${i1}$.`],
      steps: [`Factor $= \\dfrac{${Math.round(n2)} \\times ${fmt(i2, 1)}}{${n1} \\times ${i1}} = ${fmt(n2 * i2 / (n1 * i1), 3)}$`, `$B = ${b1} \\times ${fmt(n2 * i2 / (n1 * i1), 3)} = ${fmt(b2, 2)}$ mT`],
      data: { n1, i1, b1, n2, i2 } }));
    // 3. solenoid field
    const N = r.pick([200, 300, 400, 500, 600, 800, 1000]), len = r.pick([0.1, 0.2, 0.25, 0.4, 0.5]), I = r.pick([0.5, 1, 1.5, 2, 3, 4]);
    const B = model.solenoidB(N / len, I) * 1000;
    out.push(numP({ q: `A long coil has ${N} turns spread over ${fmt(len, 2)} m and carries ${fmt(I, 1)} A. Use $B = \\mu_0 n I$ with $\\mu_0 = 4\\pi \\times 10^{-7}$ T·m/A. What is the field inside, in millitesla (2 decimal places)?`,
      value: round(B, 2), tol: 0.01, unit: "mT",
      hints: ["$n$ is turns per metre.", `$n = \\dfrac{${N}}{${fmt(len, 2)}} = ${Math.round(N / len)}$ turns/m.`],
      steps: [`$n = ${Math.round(N / len)}$ turns/m`, `$B = 4\\pi \\times 10^{-7} \\times ${Math.round(N / len)} \\times ${fmt(I, 1)} \\approx ${fmt(B / 1000, 6)}$ T $= ${fmt(B, 2)}$ mT`],
      data: { N, len, I } }));
    // 4. inverse cube far field
    const B0 = r.pick([40, 64, 80, 120, 160, 200, 240]), kf = r.pick([2, 3, 4]), Bf = B0 / kf ** 3;
    out.push(numP({ q: `Far from a small magnet the field is ${B0} µT at some distance. Using the rule that the field falls off like $\\dfrac{1}{r^3}$, what is it at ${kf} times that distance? (2 decimal places)`,
      value: round(Bf, 2), tol: 0.01, unit: "µT",
      hints: [`Multiplying the distance by ${kf} divides the field by $${kf}^3$.`],
      steps: [`$${kf}^3 = ${kf ** 3}$`, `$B = \\dfrac{${B0}}{${kf ** 3}} \\approx ${fmt(Bf, 2)}$ µT`], data: { B0, k: kf } }));
    // 5. electromagnet control
    out.push(choiceP(r, { q: "Which change would **reverse** the north and south poles of an electromagnet?",
      correct: "Reverse the direction of the current", wrong: ["Add more turns of wire", "Use a bigger battery of the same polarity", "Use a thicker iron core"],
      hints: ["Which change affects the direction of the field rather than its strength?"], steps: ["The field direction follows the current direction; the other changes only make it stronger or weaker."], data: { variant: "reverse" } }));
    return out;
  },
};
