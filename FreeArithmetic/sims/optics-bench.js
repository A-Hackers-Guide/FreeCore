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

/* =========================== optics-bench: pure model =========================== */
// Sign convention ("real is positive"): object distance d > 0; focal length f > 0 for converging
// devices (convex lens, concave mirror) and f < 0 for diverging ones (concave lens, convex mirror);
// image distance di > 0 means a REAL image (beyond a lens / in front of a mirror), di < 0 a VIRTUAL one.
const DEVICES = {
  "convex-lens": { kind: "lens", sign: 1, name: "Converging (convex) lens" },
  "concave-lens": { kind: "lens", sign: -1, name: "Diverging (concave) lens" },
  "concave-mirror": { kind: "mirror", sign: 1, name: "Concave (converging) mirror" },
  "convex-mirror": { kind: "mirror", sign: -1, name: "Convex (diverging) mirror" },
};

export const model = {
  DEVICES,
  signedF: (device, fmag) => DEVICES[device].sign * Math.abs(fmag),
  // Thin lens / mirror equation 1/f = 1/d + 1/di, solved for di. null = image at infinity (d = f).
  imageDistance(f, d) {
    const inv = 1 / f - 1 / d;
    if (Math.abs(inv) < 1e-12) return null;
    return 1 / inv;
  },
  magnification: (d, di) => (di == null ? null : -di / d),
  image(device, fmag, d, ho = 1) {
    const f = model.signedF(device, fmag), di = model.imageDistance(f, d);
    if (di == null) return { f, di: null, m: null, hi: null, real: null, upright: null, magnified: null, atInfinity: true };
    const m = -di / d;
    return { f, di, m, hi: m * ho, real: di > 0, upright: m > 0, magnified: Math.abs(m) > 1 + 1e-9, atInfinity: false };
  },
  describe(img) {
    if (!img || img.atInfinity) return "no image (rays leave parallel)";
    const size = Math.abs(Math.abs(img.m) - 1) < 1e-6 ? "same size" : img.magnified ? "magnified" : "reduced";
    return `${img.real ? "real" : "virtual"}, ${img.upright ? "upright" : "inverted"}, ${size}`;
  },
  // Three principal rays, in cm, with the device at x = 0 and the object's tip at (-d, ho).
  // Each ray: hit = point on the device, dir = direction after the device (lens: onward, mirror: reflected back).
  rays(kind, f, d, ho) {
    const s = Math.sign(f), out = [];
    const y3 = Math.abs(d - f) < 1e-9 ? null : -ho * f / (d - f); // height where the focal ray meets the device
    if (kind === "lens") {
      out.push({ name: "parallel", hit: [0, ho], dir: [Math.abs(f), -ho * s] });
      out.push({ name: "centre", hit: [0, 0], dir: [d, -ho] });
      if (y3 != null) out.push({ name: "focal", hit: [0, y3], dir: [1, 0] });
    } else {
      out.push({ name: "parallel", hit: [0, ho], dir: [-Math.abs(f), -ho * s] });
      out.push({ name: "vertex", hit: [0, 0], dir: [-d, -ho] });
      if (y3 != null) out.push({ name: "focal", hit: [0, y3], dir: [-1, 0] });
    }
    return out;
  },
  // Where the image tip sits in the same coordinates (a mirror's real image is in front, i.e. at x < 0).
  imagePoint: (kind, di, hi) => (kind === "lens" ? [di, hi] : [-di, hi]),
  initialState: () => ({ device: "convex-lens", f: 10, d: 30, ho: 4 }),
  snapshot(S) {
    const dev = DEVICES[S.device], img = model.image(S.device, S.f, S.d, S.ho);
    return {
      device: S.device, kind: dev.kind, fmag: S.f, f: img.f, d: S.d, ho: S.ho,
      di: img.di, m: img.m, hi: img.hi, real: img.real, upright: img.upright, magnified: img.magnified, atInfinity: img.atInfinity,
      atTwoF: dev.sign > 0 && Math.abs(S.d - 2 * S.f) < 0.26,
      nature: model.describe(img),
    };
  },
};

/* =========================== optics-bench: sim =========================== */
const ID = "optics-bench";
const RAY_COLORS = ["#e11d48", "#16a34a", "#f59e0b"];
export default {
  id: ID,
  title: "Lenses & mirrors ray bench",
  area: "science",
  category: "physics",
  grades: ["7", "8", "9", "10", "11", "12", "college"],
  icon: "🔦",
  desc: "Slide an object along an optical bench in front of a lens or curved mirror, watch the three principal rays find the image and read do, di, f and magnification.",
  topics: ["lenses", "mirrors", "ray diagrams", "thin lens equation", "mirror equation", "magnification", "focal length", "real and virtual images", "optics"],
  lesson: `# What to try
Pick a **device**, then drag the blue object arrow (or use the **object distance** slider). Three coloured **principal rays** leave the tip of the object; where they cross (or seem to cross) is the tip of the **image**, drawn in red. A solid red arrow is a **real** image you could catch on a screen; a dashed one is **virtual** and can only be seen by looking into the lens or mirror.

Start with the converging lens far away, then walk the object in past **2F** and **F**. Watch the image grow, flip, rush off to infinity at F, and come back upright and huge on the same side as the object: that is a magnifying glass.

# The rules for the rays
For a lens: a ray **parallel** to the axis bends through the far focal point F; a ray through the **centre** goes straight on; a ray through the near focal point leaves **parallel**. A mirror reflects instead: parallel rays go through F, rays through F come back parallel, and a ray striking the centre (vertex) bounces off at an equal angle. Diverging devices make rays spread as if they came from F, so the backward (dashed) extensions meet.

# The equation and the signs
$\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$, and the magnification is $m = -\\dfrac{d_i}{d_o}$.
We use **real-is-positive** signs: $d_o > 0$; $f > 0$ for converging devices (convex lens, concave mirror) and $f < 0$ for diverging ones; $d_i > 0$ means a real image, $d_i < 0$ a virtual one. A negative $m$ means inverted, $|m| > 1$ means magnified. For a curved mirror, the centre of curvature C sits at $2f$.`,

  mount(root, ctx) {
    const K = makeKit(ID, root, ctx);
    const S = model.initialState();
    const view = K.canvas({ aspect: 0.56, minH: 240, maxH: 560, label: "Optical bench with an object, a lens or mirror, principal rays and the image", draw: () => draw() });
    const geo = () => {
      const w = view.w, hh = view.h, kind = DEVICES[S.device].kind;
      const sx = w / 132;                       // px per cm along the axis
      const sy = (hh * 0.36) / 9;               // px per cm across (diagrams stretch heights for clarity)
      const ox = kind === "lens" ? w * 0.52 : w * 0.66;
      return { w, hh, sx, sy, ox, oy: hh * 0.55, kind };
    };

    function draw() {
      const g = view.g, c = K.colors(), G = geo(), st = model.snapshot(S);
      const X = (x) => G.ox + x * G.sx, Y = (y) => G.oy - y * G.sy;
      g.clearRect(0, 0, G.w, G.hh);
      // axis
      g.strokeStyle = c.muted; g.lineWidth = 1; g.setLineDash([6, 5]);
      g.beginPath(); g.moveTo(0, G.oy); g.lineTo(G.w, G.oy); g.stroke(); g.setLineDash([]);
      // focal marks
      const f = st.f, fm = Math.abs(f);
      const marks = G.kind === "lens" ? [[-fm, "F"], [fm, "F"], [-2 * fm, "2F"], [2 * fm, "2F"]] : [[-f, "F"], [-2 * f, "C"]];
      for (const [x, t] of marks) {
        g.fillStyle = c.text; g.beginPath(); g.arc(X(x), G.oy, 3.5, 0, 2 * Math.PI); g.fill();
        label(g, t, X(x), G.oy + 18, c.muted, 12, "center");
      }
      // device
      const top = G.oy - G.hh * 0.42, bot = G.oy + G.hh * 0.38;
      g.strokeStyle = c.accent; g.lineWidth = 3;
      if (G.kind === "lens") {
        g.fillStyle = c.accent; g.globalAlpha = 0.15;
        const bul = f > 0 ? 10 : -6;
        g.beginPath(); g.moveTo(G.ox, top); g.quadraticCurveTo(G.ox + bul + 4, G.oy, G.ox, bot); g.quadraticCurveTo(G.ox - bul - 4, G.oy, G.ox, top); g.fill();
        g.globalAlpha = 1;
        g.beginPath(); g.moveTo(G.ox, top); g.lineTo(G.ox, bot); g.stroke();
        const a = f > 0 ? 8 : -8; // arrowheads: outward for converging, inward for diverging
        g.beginPath(); g.moveTo(G.ox - 8, top + a); g.lineTo(G.ox, top); g.lineTo(G.ox + 8, top + a); g.stroke();
        g.beginPath(); g.moveTo(G.ox - 8, bot - a); g.lineTo(G.ox, bot); g.lineTo(G.ox + 8, bot - a); g.stroke();
      } else {
        const bend = f > 0 ? 14 : -14; // concave mirror curves toward the object (left)
        g.beginPath(); g.moveTo(G.ox + bend, top); g.quadraticCurveTo(G.ox - bend, G.oy, G.ox + bend, bot); g.stroke();
        g.strokeStyle = c.muted; g.lineWidth = 1;
        for (let yy = top + 6; yy < bot; yy += 12) { const t = (yy - top) / (bot - top), xm = G.ox + bend * (1 - 4 * t * (1 - t)); g.beginPath(); g.moveTo(xm + 3, yy); g.lineTo(xm + 11, yy - 7); g.stroke(); }
      }
      // rays
      const rays = model.rays(G.kind, f, S.d, S.ho);
      const tip = [-S.d, S.ho];
      const ip = st.atInfinity ? null : model.imagePoint(G.kind, st.di, st.hi);
      rays.forEach((ry, i) => {
        const col = RAY_COLORS[i];
        g.strokeStyle = col; g.lineWidth = 2;
        g.beginPath(); g.moveTo(X(tip[0]), Y(tip[1])); g.lineTo(X(ry.hit[0]), Y(ry.hit[1])); g.stroke();
        const L = 400 / Math.hypot(ry.dir[0], ry.dir[1]);
        g.beginPath(); g.moveTo(X(ry.hit[0]), Y(ry.hit[1])); g.lineTo(X(ry.hit[0] + ry.dir[0] * L), Y(ry.hit[1] + ry.dir[1] * L)); g.stroke();
        if (ip && st.real === false) {
          g.setLineDash([5, 5]); g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(X(ry.hit[0]), Y(ry.hit[1])); g.lineTo(X(ip[0]), Y(ip[1])); g.stroke(); g.setLineDash([]);
        }
      });
      // object
      arrow(g, X(-S.d), G.oy, X(-S.d), Y(S.ho), "#2563eb", 4, 12);
      label(g, "object", X(-S.d), G.oy + 34, "#2563eb", 12, "center");
      // image
      if (ip) {
        if (!st.real) g.setLineDash([6, 4]);
        arrow(g, X(ip[0]), G.oy, X(ip[0]), Y(ip[1]), "#dc2626", 4, 12);
        g.setLineDash([]);
        label(g, "image", clamp(X(ip[0]), 24, G.w - 24), clamp(st.hi > 0 ? G.oy + 34 : G.oy - 10, 14, G.hh - 6), "#dc2626", 12, "center");
      }
      label(g, DEVICES[S.device].name, 10, 20, c.text, 13);
      label(g, st.atInfinity ? "Object at F: no image forms" : "Image: " + st.nature, 10, 38, st.atInfinity ? c.muted : "#dc2626", 13);
    }

    const out = K.readouts([["do", "Object distance dₒ"], ["di", "Image distance dᵢ"], ["f", "Focal length f"], ["m", "Magnification m"], ["hi", "Image height"], ["nat", "Image"]]);
    function update() {
      const st = model.snapshot(S);
      out.set("do", fmt(st.d, 1) + " cm");
      out.set("di", st.atInfinity ? "at infinity" : fmt(st.di, 1) + " cm");
      out.set("f", fmt(st.f, 1) + " cm");
      out.set("m", st.atInfinity ? "—" : fmt(st.m, 2) + "×");
      out.set("hi", st.atInfinity ? "—" : fmt(st.hi, 1) + " cm");
      out.set("nat", st.nature);
    }
    const refresh = () => { draw(); update(); };

    const keys = Object.keys(DEVICES), names = ["Convex lens", "Concave lens", "Concave mirror", "Convex mirror"];
    const devBtns = keys.map((k, i) => K.button(names[i], () => {
      S.device = k; devBtns.forEach((b, j) => b.setAttribute("aria-pressed", String(keys[j] === k))); refresh(); K.changed();
    }, { "aria-pressed": String(k === S.device), title: DEVICES[k].name }));
    const dS = K.slider({ label: "Object distance dₒ", min: 2, max: 60, step: 0.5, value: S.d, fmt: (v) => fmt(v, 1) + " cm", onInput: (v) => { S.d = v; refresh(); } });
    const fS = K.slider({ label: "Focal length |f|", min: 4, max: 25, step: 1, value: S.f, fmt: (v) => v + " cm", onInput: (v) => { S.f = v; refresh(); } });
    const hS = K.slider({ label: "Object height", min: 1, max: 8, step: 0.5, value: S.ho, fmt: (v) => fmt(v, 1) + " cm", onInput: (v) => { S.ho = v; refresh(); } });

    K.pointer(view.cv, {
      down(x) { const G = geo(); return Math.abs(x - (G.ox - S.d * G.sx)) < 22; },
      move(x, y, e, active) {
        if (!active) return;
        const G = geo();
        S.d = clamp(Math.round(((G.ox - x) / G.sx) * 2) / 2, 2, 60); dS.set(S.d); refresh();
      },
      up() { K.changed(); },
    });

    K.layout(
      [view.el, h("div", { class: K.P + "btns", role: "group", "aria-label": "Device" }, devBtns)],
      [K.heading("Object"), dS.el, hS.el, K.heading("Lens or mirror"), fS.el, out.el,
        h("p", { class: K.P + "note", text: "Signs: f is negative for diverging devices; dᵢ is negative for a virtual image; m is negative for an inverted image. Heights are stretched for clarity." })]
    );
    refresh();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Make a **real, inverted** image exactly **twice** the size of the object ($m = -2$).",
      check: (s) => s.real === true && s.m != null && Math.abs(s.m + 2) < 0.05,
      hint: "Use a converging device and put the object between F and 2F. With $f = 10$ cm try $d_o = 15$ cm: $d_i = 30$ cm and $m = -2$." },
    { text: "Turn the convex lens into a **magnifying glass**: make a **virtual, upright, magnified** image.",
      check: (s) => s.device === "convex-lens" && s.real === false && s.m > 1,
      hint: "Bring the object closer to the lens than the focal point ($d_o < f$). The rays spread out, and their dashed extensions meet behind the object." },
    { text: "Place the object exactly at **2F** of the convex lens. What do you notice about the image?",
      check: (s) => s.device === "convex-lens" && s.atTwoF,
      hint: "Set $d_o = 2f$ (for example $f = 10$ cm, $d_o = 20$ cm). The image is real, inverted, the same size and also at 2F on the other side." },
    { text: "Use the **concave mirror** to make an image that appears **behind the mirror**.",
      check: (s) => s.device === "concave-mirror" && s.real === false,
      hint: "Put the object inside the focal length ($d_o < f$). The reflected rays spread out; their extensions meet behind the mirror, like a make-up mirror." },
    { text: "With the **diverging lens**, make an upright image exactly **one third** of the object's height.",
      check: (s) => s.device === "concave-lens" && s.m != null && Math.abs(s.m - 1 / 3) < 0.01,
      hint: "For a diverging lens $m = \\dfrac{|f|}{d_o + |f|}$, so $m = \\tfrac13$ when $d_o = 2|f|$, e.g. $f = -10$ cm and $d_o = 20$ cm." },
  ],

  quiz(r) {
    const out = [];
    // 1. converging lens image distance
    const f1 = r.pick([5, 8, 10, 12, 15, 20]), k1 = r.pick([1.5, 2, 2.5, 3, 4, 5]), d1 = f1 * k1;
    const di1 = model.imageDistance(f1, d1);
    out.push(numP({
      q: `An object stands ${fmt(d1, 1)} cm from a converging lens of focal length ${f1} cm. How far from the lens is the image, in cm (to 1 decimal place)?`,
      value: round(di1, 1), tol: 0.1, unit: "cm",
      hints: ["Use $\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$, so $\\dfrac{1}{d_i} = \\dfrac{1}{f} - \\dfrac{1}{d_o}$.", `$\\dfrac{1}{d_i} = \\dfrac{1}{${f1}} - \\dfrac{1}{${fmt(d1, 1)}}$`],
      steps: [`$\\dfrac{1}{d_i} = \\dfrac{1}{${f1}} - \\dfrac{1}{${fmt(d1, 1)}} = ${fmt(1 / di1, 4)}$`, `$d_i = ${fmt(di1, 2)} \\approx ${fmt(round(di1, 1), 1)}$ cm (positive, so the image is real)`],
      data: { f: f1, d: d1 },
    }));
    // 2. magnification
    const d2 = r.pick([10, 12, 15, 20, 24, 30, 40]), di2 = r.pick([-30, -15, 5, 6, 10, 20, 36, 60]);
    const m2 = -di2 / d2;
    out.push(numP({
      q: `An object is ${d2} cm from a lens and its image forms at $d_i = ${di2}$ cm. What is the magnification $m$ (to 2 decimal places)?`,
      value: round(m2, 2), tol: 0.01,
      hints: ["$m = -\\dfrac{d_i}{d_o}$. Keep the sign: negative means inverted."],
      steps: [`$m = -\\dfrac{${di2}}{${d2}} = ${fmt(m2, 3)} \\approx ${fmt(round(m2, 2), 2)}$`],
      data: { d: d2, di: di2 },
    }));
    // 3. image nature
    const NATURES = ["real, inverted and reduced", "real, inverted and magnified", "real, inverted and the same size", "virtual, upright and magnified", "virtual, upright and reduced"];
    const cases = [
      ["An object is placed **beyond 2F** of a converging lens. The image is…", 0],
      ["An object is placed **between F and 2F** of a converging lens. The image is…", 1],
      ["An object is placed **exactly at 2F** of a converging lens. The image is…", 2],
      ["An object is placed **closer than F** to a converging lens (a magnifying glass). The image is…", 3],
      ["Any object in front of a **convex mirror** (like a car's wing mirror) gives an image that is…", 4],
      ["Any object in front of a **diverging lens** gives an image that is…", 4],
    ];
    const [q3, ci] = r.pick(cases);
    out.push(choiceP(r, { q: q3, correct: NATURES[ci], wrong: NATURES.filter((_, i) => i !== ci),
      hints: ["Sketch two principal rays: one parallel to the axis, one through the centre (or vertex)."],
      steps: [`The rays meet to give an image that is ${NATURES[ci]}.`], data: { case: ci } }));
    // 4. concave mirror
    const f4 = r.pick([6, 10, 12, 15, 20]), k4 = r.pick([0.5, 1.5, 3, 4]), d4 = f4 * k4;
    const di4 = model.imageDistance(f4, d4);
    out.push(numP({
      q: `A concave mirror has a focal length of ${f4} cm. An object is ${fmt(d4, 1)} cm in front of it. Find the image distance $d_i$ in cm, to 1 decimal place (negative if the image is behind the mirror).`,
      value: round(di4, 1), tol: 0.1, unit: "cm",
      hints: ["The mirror equation is the same as the lens equation: $\\dfrac{1}{d_i} = \\dfrac{1}{f} - \\dfrac{1}{d_o}$, with $f > 0$ for a concave mirror."],
      steps: [`$\\dfrac{1}{d_i} = \\dfrac{1}{${f4}} - \\dfrac{1}{${fmt(d4, 1)}} = ${fmt(1 / di4, 4)}$, so $d_i \\approx ${fmt(round(di4, 1), 1)}$ cm${di4 < 0 ? " (virtual, behind the mirror)" : " (real, in front of the mirror)"}`],
      data: { f: f4, d: d4 },
    }));
    // 5. diverging lens
    const f5 = r.pick([5, 10, 15, 20]), d5 = r.pick([5, 10, 15, 20, 30]);
    const di5 = model.imageDistance(-f5, d5);
    out.push(numP({
      q: `A diverging lens has focal length $f = -${f5}$ cm. An object is ${d5} cm away. What is the image distance in cm, to 1 decimal place? (Use a negative sign for a virtual image.)`,
      value: round(di5, 1), tol: 0.1, unit: "cm",
      hints: ["Put $f = -" + f5 + "$ into $\\dfrac{1}{d_i} = \\dfrac{1}{f} - \\dfrac{1}{d_o}$."],
      steps: [`$\\dfrac{1}{d_i} = -\\dfrac{1}{${f5}} - \\dfrac{1}{${d5}} = ${fmt(1 / di5, 4)}$, so $d_i \\approx ${fmt(round(di5, 1), 1)}$ cm (virtual)`],
      data: { f: -f5, d: d5 },
    }));
    return out;
  },
};
