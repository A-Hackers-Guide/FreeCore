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

/* =========================== light: pure model =========================== */
const RAD = Math.PI / 180;
const MEDIA = { air: ["Air", 1.0], water: ["Water", 1.33], glass: ["Glass", 1.5], diamond: ["Diamond", 2.42] };

export const model = {
  MEDIA,
  /* Thin lens / mirror equation 1/f = 1/dObj + 1/dImg, real-is-positive.
     Converging (convex lens, concave mirror): f > 0. Diverging (concave lens, convex mirror): f < 0.
     dImg > 0 = real image (beyond a lens, in front of a mirror); dImg < 0 = virtual. m = -dImg/dObj. */
  thinLens(f, dObj) {
    if (Math.abs(dObj - f) < 1e-9) return { dImg: Infinity, m: Infinity, real: false, upright: false, atInfinity: true };
    const dImg = f * dObj / (dObj - f), m = -dImg / dObj;
    return { dImg, m, real: dImg > 0, upright: m > 0, atInfinity: false };
  },
  focalFromDistances: (dObj, dImg) => 1 / (1 / dObj + 1 / dImg),
  // Snell's law n1 sin θ1 = n2 sin θ2 (degrees). Returns null for total internal reflection.
  snell(n1, n2, theta1) {
    const s = n1 * Math.sin(theta1 * RAD) / n2;
    return Math.abs(s) > 1 ? null : Math.asin(s) / RAD;
  },
  criticalAngle: (n1, n2) => (n1 > n2 ? Math.asin(n2 / n1) / RAD : null),
  speedIn: (n) => 3e8 / n,
  // Schlick's approximation for the fraction reflected at an interface.
  reflectance(n1, n2, theta1) {
    const t2 = model.snell(n1, n2, theta1);
    if (t2 === null) return 1;
    const r0 = ((n1 - n2) / (n1 + n2)) ** 2, c = Math.cos((n1 <= n2 ? theta1 : t2) * RAD);
    return r0 + (1 - r0) * (1 - c) ** 5;
  },
};

/* =========================== light: sim =========================== */
const MODES = { convex: ["Convex (converging) lens", 1, false], concave: ["Concave (diverging) lens", -1, false],
  cmirror: ["Concave mirror", 1, true], vmirror: ["Convex mirror", -1, true], refraction: ["Refraction at a boundary", 0, false] };
const RAY_COL = ["#e11d48", "#16a34a", "#7c3aed"];

function describe(res) {
  if (res.atInfinity) return "no image (rays leave parallel)";
  const am = Math.abs(res.m);
  return `${res.real ? "real" : "virtual"}, ${res.upright ? "upright" : "inverted"}, ${am > 1.02 ? "enlarged" : am < 0.98 ? "smaller" : "same size"}`;
}

export default {
  id: "light",
  title: "Lenses, mirrors & refraction",
  area: "science",
  category: "physics",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🔍",
  desc: "Trace rays through lenses and off curved mirrors to find the image, and bend light across a boundary with Snell's law.",
  lesson: `# What to explore
Choose a **lens** or **mirror**, then slide (or drag) the candle-arrow **object** toward and away from it. Three special rays leave the tip of the object; where they meet, an **image** forms. Solid arrows are **real** images (light really arrives there — you could catch it on a screen); dashed arrows are **virtual** images (the rays only *seem* to come from there, like a reflection in a bathroom mirror). Watch what happens as the object passes the focal points F and 2F.

Then pick **Refraction** to shine a single ray from one material into another and change the angle.

# The science
A converging lens or concave mirror bends parallel light so it meets at the **focal point**, a distance $f$ away. The object distance $d_o$, image distance $d_i$ and focal length are linked by
$\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$
and the **magnification** is $m = -\\dfrac{d_i}{d_o}$ (negative means upside down). Diverging lenses and convex mirrors have a negative $f$ and always give small, upright, virtual images.

Light travels more slowly in water or glass than in air. The **refractive index** $n$ says how much slower, and the change of speed bends the ray at a boundary: $n_1 \\sin\\theta_1 = n_2 \\sin\\theta_2$, with angles measured from the **normal** (the dashed line at right angles to the surface). Going into a slower material the ray bends toward the normal. Going into a faster one it bends away — and beyond the **critical angle** it cannot get out at all: **total internal reflection**, the trick that keeps light inside optical fibres.`,

  mount(root, ctx) {
    const K = makeKit("light", root, ctx);
    const S = { mode: "convex", F: 10, dO: 30, hO: 5, n1: "air", n2: "glass", th: 40 };
    const fSigned = () => MODES[S.mode][1] * S.F;
    const isMirror = () => MODES[S.mode][2];
    const lens = () => model.thinLens(fSigned(), S.dO);

    const view = K.canvas({ aspect: 0.6, minH: 260, maxH: 560, label: "Ray diagram", draw: () => draw() });
    let geo = null;
    function layout() {
      const w = view.w, hh = view.h, x0 = isMirror() ? w * 0.56 : w * 0.5, y0 = hh * 0.52;
      const H = Math.min(y0 - 12, hh - y0 - 12), res = lens();
      const hw = Math.max(2.4 * S.F, S.dO * 1.12, 20), tall = Math.max(S.hO, res.atInfinity ? 0 : Math.min(Math.abs(res.m * S.hO), 3 * S.hO));
      let k = Math.min((x0 - 12) / hw, H * 0.92 / tall);
      if (!res.atInfinity) {
        const ix = clamp(isMirror() ? -res.dImg : res.dImg, -2.5 * hw, 2.5 * hw);
        if (ix > 0) k = Math.min(k, (w - x0 - 20) / ix); else if (ix < 0) k = Math.min(k, (x0 - 20) / -ix);
      }
      return { w, hh, x0, y0, k, H };
    }

    function extend(g, x, y, dx, dy, w, hh) {
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      let t = 5000;
      if (dx > 1e-9) t = Math.min(t, (w + 5 - x) / dx); else if (dx < -1e-9) t = Math.min(t, (-5 - x) / dx);
      if (dy > 1e-9) t = Math.min(t, (hh + 5 - y) / dy); else if (dy < -1e-9) t = Math.min(t, (-5 - y) / dy);
      g.lineTo(x + dx * t, y + dy * t);
    }

    function drawOptics(g, c) {
      const G = (geo = layout()), { w, hh, x0, y0, k, H } = G, f = fSigned(), mir = isMirror(), res = lens();
      const X = (xc) => x0 + xc * k, Y = (yc) => y0 - yc * k;
      // axis
      g.strokeStyle = c.line; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.stroke();
      // focal marks
      const marks = mir ? [[-f, "F"], [-2 * f, "C"]] : [[f, "F"], [-f, "F"], [2 * f, "2F"], [-2 * f, "2F"]];
      for (const [xc, t] of marks) {
        const px = X(xc); if (px < 0 || px > w) continue;
        g.fillStyle = c.text; g.beginPath(); g.arc(px, y0, 3, 0, 2 * Math.PI); g.fill();
        label(g, t, px, y0 + 16, c.muted, 12, "center", "middle");
      }
      // lens / mirror
      g.strokeStyle = c.accent; g.fillStyle = c.accent; g.lineWidth = 2.5;
      if (!mir) {
        const bulge = Math.min(14, H * 0.12) * (f > 0 ? 1 : -1);
        g.globalAlpha = 0.18; g.beginPath();
        g.moveTo(x0 - (f > 0 ? 0 : 6), y0 - H); g.quadraticCurveTo(x0 + bulge * 2 + (f > 0 ? 0 : 6), y0, x0 - (f > 0 ? 0 : 6), y0 + H);
        g.lineTo(x0 + (f > 0 ? 0 : 6), y0 + H); g.quadraticCurveTo(x0 - bulge * 2 - (f > 0 ? 0 : 6), y0, x0 + (f > 0 ? 0 : 6), y0 - H); g.closePath(); g.fill();
        g.globalAlpha = 1; g.stroke();
      } else {
        const sag = Math.min(16, H * 0.15) * (f > 0 ? 1 : -1);
        g.beginPath(); g.moveTo(x0 - sag, y0 - H); g.quadraticCurveTo(x0 + sag, y0, x0 - sag, y0 + H); g.stroke();
        g.strokeStyle = c.muted; g.lineWidth = 1;
        for (let yy = -H; yy <= H; yy += 10) { const t = (yy + H) / (2 * H), xx = (1 - t) * (1 - t) * (x0 - sag) + 2 * (1 - t) * t * (x0 + sag) + t * t * (x0 - sag); g.beginPath(); g.moveTo(xx + 2, y0 + yy); g.lineTo(xx + 8, y0 + yy - 5); g.stroke(); }
      }
      // object
      const ox = X(-S.dO), oy = Y(S.hO);
      arrow(g, ox, y0, ox, oy, c.text, 3, 11);
      label(g, "object", ox, y0 + 30, c.muted, 11, "center", "middle");
      // rays: aim each through the image tip (real) or away from it (virtual)
      const imgX = res.atInfinity ? null : (mir ? -res.dImg : res.dImg), imgY = res.atInfinity ? null : res.m * S.hO;
      const hits = [S.hO, 0, -f * S.hO / (S.dO - f)];
      hits.forEach((yh, i) => {
        if (!Number.isFinite(yh) || Math.abs(yh * k) > H * 1.15) return;
        const hx = x0, hy = Y(yh);
        let dx, dy;
        if (res.atInfinity) { dx = mir ? -1 : 1; dy = S.hO / S.dO; } // all leave parallel to the central ray (screen y down)
        else if (res.real) { dx = (X(imgX) - hx); dy = (Y(imgY) - hy); }
        else { dx = hx - X(imgX); dy = hy - Y(imgY); }
        g.strokeStyle = RAY_COL[i]; g.lineWidth = 2; g.beginPath(); g.moveTo(ox, oy); g.lineTo(hx, hy);
        extend(g, hx, hy, dx, dy, w, hh); g.stroke();
        if (!res.real && !res.atInfinity) {
          g.setLineDash([5, 5]); g.globalAlpha = 0.7; g.beginPath(); g.moveTo(hx, hy); g.lineTo(X(imgX), Y(imgY)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
        }
      });
      // image
      if (!res.atInfinity && Math.abs(imgY * k) < hh * 2) {
        const ix = X(imgX), iy = Y(imgY);
        g.globalAlpha = 0.9;
        if (res.real) arrow(g, ix, y0, ix, iy, "#ea580c", 3, 11);
        else { g.setLineDash([6, 4]); arrow(g, ix, y0, ix, iy, "#ea580c", 2.5, 11); g.setLineDash([]); }
        g.globalAlpha = 1;
        if (ix > 0 && ix < w) label(g, "image", ix, iy + (imgY > 0 ? -12 : 14), "#ea580c", 11, "center", "middle");
      }
      label(g, "Drag the object arrow", 8, hh - 8, c.muted, 11);
    }

    function drawRefraction(g, c) {
      const w = view.w, hh = view.h, cx = w / 2, cy = hh / 2, L = Math.hypot(w, hh);
      const [an, n1] = MEDIA[S.n1], [bn, n2] = MEDIA[S.n2];
      g.fillStyle = c.accent; g.globalAlpha = 0.06 + (n1 - 1) * 0.12; g.fillRect(0, 0, w, cy);
      g.globalAlpha = 0.06 + (n2 - 1) * 0.12; g.fillRect(0, cy, w, hh - cy); g.globalAlpha = 1;
      g.strokeStyle = c.text; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.stroke();
      g.strokeStyle = c.muted; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(cx, 8); g.lineTo(cx, hh - 8); g.stroke(); g.setLineDash([]);
      label(g, `${an} (n = ${n1.toFixed(2)})`, 10, 18, c.text, 13);
      label(g, `${bn} (n = ${n2.toFixed(2)})`, 10, hh - 12, c.text, 13);
      label(g, "normal", cx + 6, 18, c.muted, 11);
      const t1 = S.th * RAD, t2d = model.snell(n1, n2, S.th), R = model.reflectance(n1, n2, S.th);
      const sx = cx - Math.sin(t1) * L, sy = cy - Math.cos(t1) * L;
      g.strokeStyle = "#e11d48"; g.lineWidth = 3; g.beginPath(); g.moveTo(sx, sy); g.lineTo(cx, cy); g.stroke();
      arrow(g, cx - Math.sin(t1) * 70, cy - Math.cos(t1) * 70, cx - Math.sin(t1) * 40, cy - Math.cos(t1) * 40, "#e11d48", 3, 11);
      g.globalAlpha = clamp(0.15 + R, 0.15, 1); g.lineWidth = 3;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(t1) * L, cy - Math.cos(t1) * L); g.stroke(); g.globalAlpha = 1;
      const ar = Math.min(60, hh * 0.18);
      g.strokeStyle = c.text; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, ar, -Math.PI / 2 - t1, -Math.PI / 2); g.stroke();
      label(g, `θ₁ = ${S.th}°`, cx - 8, cy - ar - 8, c.text, 13, "right");
      if (t2d !== null) {
        const t2 = t2d * RAD;
        g.strokeStyle = "#e11d48"; g.globalAlpha = clamp(1 - R, 0.2, 1); g.lineWidth = 3;
        g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(t2) * L, cy + Math.cos(t2) * L); g.stroke(); g.globalAlpha = 1;
        g.strokeStyle = c.text; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, ar, Math.PI / 2 - t2, Math.PI / 2); g.stroke();
        label(g, `θ₂ = ${fmt(t2d, 1)}°`, cx + 8, cy + ar + 18, c.text, 13, "left");
      } else label(g, "Total internal reflection!", cx + 10, cy + 30, "#e11d48", 15, "left");
      label(g, "Drag in the top half to aim the ray", w - 8, hh - 12, c.muted, 11, "right");
    }

    function draw() {
      const g = view.g, c = K.colors();
      g.clearRect(0, 0, view.w, view.h);
      if (S.mode === "refraction") drawRefraction(g, c); else drawOptics(g, c);
    }

    K.pointer(view.cv, {
      down(x, y) {
        if (S.mode === "refraction") return y < view.h / 2 ? (aim(x, y), true) : false;
        const G = geo || layout(), ox = G.x0 - S.dO * G.k;
        return Math.abs(x - ox) < 26 && y < G.y0 + 20 && y > G.y0 - S.hO * G.k - 26;
      },
      move(x, y, e, active) {
        if (!active) return;
        if (S.mode === "refraction") { aim(x, y); return; }
        const G = geo || layout();
        S.dO = clamp(Math.round((G.x0 - x) / G.k * 2) / 2, 3, 60); dO.set(S.dO); draw(); update();
      },
      up() { K.changed(); },
    });
    function aim(x, y) {
      const dx = view.w / 2 - x, dy = view.h / 2 - y;
      if (dy <= 0) return;
      S.th = clamp(Math.round(Math.atan2(Math.abs(dx), dy) / RAD), 0, 89); th.set(S.th); draw(); update();
    }

    const mode = K.select({ label: "Optics", value: S.mode, options: Object.entries(MODES).map(([k, v]) => [k, v[0]]), onChange: (v) => { S.mode = v; show(); draw(); update(); } });
    const F = K.slider({ label: "Focal length (size)", min: 5, max: 25, step: 0.5, value: S.F, fmt: (v) => fmt(v, 1) + " cm", onInput: (v) => { S.F = v; draw(); update(); } });
    const dO = K.slider({ label: "Object distance", min: 3, max: 60, step: 0.5, value: S.dO, fmt: (v) => fmt(v, 1) + " cm", onInput: (v) => { S.dO = v; draw(); update(); } });
    const hO = K.slider({ label: "Object height", min: 2, max: 8, step: 0.5, value: S.hO, fmt: (v) => fmt(v, 1) + " cm", onInput: (v) => { S.hO = v; draw(); update(); } });
    const medOpts = Object.entries(MEDIA).map(([k, [n, v]]) => [k, `${n} (n = ${v.toFixed(2)})`]);
    const n1 = K.select({ label: "Top material (ray starts here)", value: S.n1, options: medOpts, onChange: (v) => { S.n1 = v; draw(); update(); } });
    const n2 = K.select({ label: "Bottom material", value: S.n2, options: medOpts, onChange: (v) => { S.n2 = v; draw(); update(); } });
    const th = K.slider({ label: "Angle of incidence", min: 0, max: 89, step: 1, value: S.th, fmt: (v) => v + "°", onInput: (v) => { S.th = v; draw(); update(); } });
    const swap = K.button("Swap materials", () => { [S.n1, S.n2] = [S.n2, S.n1]; n1.set(S.n1); n2.set(S.n2); draw(); update(); K.changed(); });
    const opticsBox = h("div", { class: K.P + "group" }, F.el, dO.el, hO.el);
    const refrBox = h("div", { class: K.P + "group" }, n1.el, n2.el, th.el, h("div", { class: K.P + "btns" }, swap));
    const out = K.readouts([["a", "—"], ["b", "—"], ["c", "—"], ["d", "—"]]);
    const labels = out.el.querySelectorAll("span");
    const setLabels = (arr) => arr.forEach((t, i) => { labels[i].textContent = t; });
    function show() {
      const r = S.mode === "refraction";
      opticsBox.hidden = r; refrBox.hidden = !r;
      setLabels(r ? ["Refracted angle θ₂", "Critical angle", "Reflected", "Light speed below"] : ["Image distance", "Magnification", "Image is", "Focal length f"]);
    }
    function update() {
      if (S.mode === "refraction") {
        const a = MEDIA[S.n1][1], b = MEDIA[S.n2][1], t2 = model.snell(a, b, S.th), cr = model.criticalAngle(a, b);
        out.set("a", t2 === null ? "none (TIR)" : fmt(t2, 1) + "°");
        out.set("b", cr === null ? "none" : fmt(cr, 1) + "°");
        out.set("c", Math.round(model.reflectance(a, b, S.th) * 100) + "%");
        out.set("d", fmt(model.speedIn(b) / 1e8, 2) + "×10⁸ m/s");
      } else {
        const res = lens(), mir = isMirror();
        out.set("a", res.atInfinity ? "∞" : `${fmt(Math.abs(res.dImg), 1)} cm ${res.real ? (mir ? "in front" : "beyond lens") : (mir ? "behind mirror" : "same side")}`);
        out.set("b", res.atInfinity ? "∞" : fmt(res.m, 2) + "×");
        out.set("c", describe(res));
        out.set("d", fmt(fSigned(), 1) + " cm");
      }
    }
    K.layout([view.el], [K.heading("Setup"), mode.el, opticsBox, refrBox, K.heading("Results"), out.el,
      h("p", { class: K.P + "note", text: "Sign rule: real distances are positive; a negative image distance means a virtual image, and a negative magnification means the image is upside down." })]);
    show(); update();

    return {
      destroy() { K.destroy(); },
      state() {
        const a = MEDIA[S.n1][1], b = MEDIA[S.n2][1], t2 = model.snell(a, b, S.th);
        const res = S.mode === "refraction" ? { atInfinity: false, dImg: null, m: null, real: false, upright: false } : lens();
        return { mode: S.mode, f: fSigned(), dO: S.dO, hO: S.hO,
          dI: res.atInfinity ? null : res.dImg, m: res.atInfinity ? null : res.m, real: res.real, upright: res.upright, atInfinity: res.atInfinity,
          n1: a, n2: b, theta1: S.th, theta2: t2, tir: t2 === null, critical: model.criticalAngle(a, b) };
      },
    };
  },

  challenges: [
    { text: "With the **convex lens**, make a real image exactly the **same size** as the object (within 5%).",
      check: (s) => s.mode === "convex" && s.real && s.m != null && Math.abs(Math.abs(s.m) - 1) <= 0.05,
      hint: "Put the object at 2F, twice the focal length from the lens." },
    { text: "Use the **convex lens** as a magnifying glass: a virtual image at least **2×** bigger.",
      check: (s) => s.mode === "convex" && !s.real && s.m != null && s.m >= 2,
      hint: "Move the object inside the focal point (closer than F), but not right at the lens." },
    { text: "With the **concave mirror**, project a real image at least **1.5×** the size of the object.",
      check: (s) => s.mode === "cmirror" && s.real && s.m != null && Math.abs(s.m) >= 1.5,
      hint: "Place the object between F and C (the centre of curvature, at 2F)." },
    { text: "With the **concave lens**, make the image exactly **half** the size of the object.",
      check: (s) => s.mode === "concave" && s.m != null && Math.abs(s.m - 0.5) <= 0.02,
      hint: "For a diverging lens $m = \\dfrac{|f|}{|f| + d_o}$. Try making the object distance equal to the focal length." },
    { text: "In **Refraction**, trap the light with **total internal reflection**.",
      check: (s) => s.mode === "refraction" && s.tir,
      hint: "Start the ray in the slower (higher-$n$) material — e.g. glass or diamond on top, air below — and make the angle bigger than the critical angle." },
    { text: "Send a ray from **air into a denser material** so it bends toward the normal by at least **15°**.",
      check: (s) => s.mode === "refraction" && s.n1 < s.n2 && s.theta2 != null && s.theta1 - s.theta2 >= 15,
      hint: "Air on top, diamond below, and a large angle of incidence gives the biggest bend." },
  ],

  quiz(r) {
    const out = [];
    // 1. thin lens image distance
    let f = r.int(5, 20), dO = r.int(f + 2, 3 * f + 10);
    const res = model.thinLens(f, dO);
    out.push(numP({ q: `An object is ${dO} cm from a converging lens of focal length ${f} cm. How far from the lens is the image? Give your answer in cm to 1 decimal place.`,
      value: round(res.dImg, 1), tol: 0.1, unit: "cm",
      hints: ["Use $\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$.", `$\\dfrac{1}{d_i} = \\dfrac{1}{${f}} - \\dfrac{1}{${dO}}$`],
      steps: [`$\\dfrac{1}{d_i} = \\dfrac{1}{${f}} - \\dfrac{1}{${dO}} = \\dfrac{${dO - f}}{${f * dO}}$`, `$d_i = \\dfrac{${f * dO}}{${dO - f}} \\approx ${fmt(res.dImg, 1)}$ cm`], data: { f, dO } }));
    // 2. magnification / image height
    const d2 = r.int(10, 60), i2 = r.int(5, 60), h2 = r.int(2, 10), m2 = -i2 / d2, hi = Math.abs(m2) * h2;
    out.push(numP({ q: `A lens forms a real image ${i2} cm away from an object that is ${d2} cm away and ${h2} cm tall. How tall is the image (in cm, 2 decimal places)?`,
      value: round(hi, 2), tol: 0.01, unit: "cm",
      hints: ["Magnification $m = -\\dfrac{d_i}{d_o}$; image height $= |m| \\times$ object height."],
      steps: [`$m = -\\dfrac{${i2}}{${d2}} \\approx ${fmt(m2, 3)}$`, `Image height $= ${fmt(Math.abs(m2), 3)} \\times ${h2} \\approx ${fmt(hi, 2)}$ cm (upside down)`], data: { dO: d2, dI: i2, hO: h2 } }));
    // 3. Snell's law
    const pairs = [["air", "water"], ["air", "glass"], ["air", "diamond"], ["water", "glass"], ["glass", "water"], ["water", "air"], ["glass", "air"]];
    let pr, t1, t2;
    for (let k = 0; k < 20; k++) { pr = r.pick(pairs); t1 = r.int(10, 70); t2 = model.snell(MEDIA[pr[0]][1], MEDIA[pr[1]][1], t1); if (t2 !== null) break; }
    if (t2 === null) { pr = ["air", "glass"]; t1 = 30; t2 = model.snell(1, 1.5, 30); }
    const [na, nva] = MEDIA[pr[0]], [nb, nvb] = MEDIA[pr[1]];
    out.push(numP({ q: `A ray of light passes from ${na.toLowerCase()} ($n = ${nva.toFixed(2)}$) into ${nb.toLowerCase()} ($n = ${nvb.toFixed(2)}$), hitting the boundary at ${t1}° from the normal. What is the angle of refraction, to the nearest 0.1°?`,
      value: round(t2, 1), tol: 0.2, unit: "°",
      hints: ["Snell's law: $n_1 \\sin\\theta_1 = n_2 \\sin\\theta_2$.", `$\\sin\\theta_2 = \\dfrac{${nva.toFixed(2)} \\sin ${t1}^{\\circ}}{${nvb.toFixed(2)}}$`],
      steps: [`$\\sin\\theta_2 = \\dfrac{${nva.toFixed(2)} \\times ${fmt(Math.sin(t1 * RAD), 4)}}{${nvb.toFixed(2)}} = ${fmt(nva * Math.sin(t1 * RAD) / nvb, 4)}$`, `$\\theta_2 \\approx ${fmt(t2, 1)}^{\\circ}$`], data: { n1: nva, n2: nvb, theta1: t1 } }));
    // 4. critical angle
    const src = r.pick(["water", "glass", "diamond"]), [sn, sv] = MEDIA[src], crit = model.criticalAngle(sv, 1);
    out.push(numP({ q: `What is the critical angle for light trying to leave ${sn.toLowerCase()} ($n = ${sv.toFixed(2)}$) into air ($n = 1.00$)? Give it to the nearest 0.1°.`,
      value: round(crit, 1), tol: 0.2, unit: "°",
      hints: ["At the critical angle the refracted ray skims along the surface: $\\theta_2 = 90^{\\circ}$.", `$\\sin\\theta_c = \\dfrac{1.00}{${sv.toFixed(2)}}$`],
      steps: [`$\\sin\\theta_c = \\dfrac{1}{${sv.toFixed(2)}} = ${fmt(1 / sv, 4)}$`, `$\\theta_c \\approx ${fmt(crit, 1)}^{\\circ}$`], data: { n: sv } }));
    // 5. conceptual image types
    const v = r.int(0, 3);
    const items = [
      ["An object is placed **closer than the focal point** of a convex lens. What kind of image do you see through the lens?", "virtual, upright, enlarged", "This is how a magnifying glass works: the rays spread out after the lens, so they only appear to come from a bigger, upright image behind the object."],
      ["What kind of image does a **concave (diverging) lens** always form of a real object?", "virtual, upright, smaller", "A diverging lens spreads rays apart, so they seem to come from a smaller upright image between the lens and its focal point."],
      ["What kind of image does a **convex mirror** (like a shop security mirror) form?", "virtual, upright, smaller", "Rays reflect off a convex mirror spreading apart; they appear to come from a small upright image behind the mirror."],
      ["An object is placed **beyond 2F** of a convex lens. What kind of image forms on the other side?", "real, inverted, smaller", "Between F and 2F on the far side the rays really meet, giving an upside-down image smaller than the object (a camera uses this)."],
    ];
    const [q5, corr, why] = items[v];
    const all = ["virtual, upright, enlarged", "virtual, upright, smaller", "real, inverted, smaller", "real, inverted, enlarged", "real, upright, same size"];
    out.push(choiceP(r, { q: q5, correct: corr, wrong: r.shuffle(all.filter((x) => x !== corr)).slice(0, 3), hints: ["Think about whether the rays really meet (real) or only seem to (virtual)."], steps: [why], data: { variant: v } }));
    return out;
  },
};
