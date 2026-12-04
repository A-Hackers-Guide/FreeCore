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

/* =========================== galaxies: pure model =========================== */
// Hubble-sequence classification from simple features.
const STAR_FORMATION = { E: 0, S0: 1, a: 2, b: 3, c: 4, Irr: 5 };
const FORK = ["E0", "E1", "E2", "E3", "E4", "E5", "E6", "E7", "S0", "Sa", "Sb", "Sc", "SBa", "SBb", "SBc", "Irr"];

function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const model = {
  FORK, STAR_FORMATION,
  // Ellipticity number n = 10(1 − b/a), rounded, giving E0 (round) to E7 (most flattened).
  ellipticity: (ba) => 10 * (1 - ba),
  eClass: (ba) => "E" + clamp(Math.round(10 * (1 - ba) + 1e-9), 0, 7),
  // Spiral sub-type from bulge size and arm tightness (both 0..1): big bulge + tight arms = a; small + loose = c.
  spiralLetter: (bulge, tight) => { const s = (bulge + tight) / 2; return s >= 0.6 ? "a" : s >= 0.4 ? "b" : "c"; },
  classify(f) {
    if (f.type === "E") return model.eClass(f.ba);
    if (f.type === "S0") return "S0";
    if (f.type === "Irr") return "Irr";
    return (f.bar ? "SB" : "S") + model.spiralLetter(f.bulge, f.tight);
  },
  family: (cls) => (cls[0] === "E" ? "elliptical" : cls === "S0" ? "lenticular" : cls === "Irr" ? "irregular" : cls.startsWith("SB") ? "barred spiral" : "spiral"),
  // 0 = least star formation (old red stars) ... 5 = most (young blue stars).
  starFormation(cls) {
    if (cls[0] === "E") return STAR_FORMATION.E;
    if (cls === "S0" || cls === "Irr") return STAR_FORMATION[cls];
    return STAR_FORMATION[cls[cls.length - 1]];
  },
  colour: (cls) => (model.starFormation(cls) <= 1 ? "red-yellow (old stars)" : model.starFormation(cls) >= 4 ? "blue (young stars)" : "yellow core, blue arms"),
  // Random galaxy with its features; its class always matches classify(features).
  makeGalaxy(seed, want) {
    const rnd = rng32(seed * 2654435761);
    const pick = want || ["E", "E", "S0", "S", "S", "SB", "SB", "Irr"][Math.floor(rnd() * 8)];
    const g = { seed, type: pick === "SB" ? "S" : pick, bar: pick === "SB", angle: rnd() * Math.PI, ba: 1, bulge: 0.5, tight: 0.5 };
    if (g.type === "E") { const n = Math.floor(rnd() * 8); g.ba = round(1 - n / 10 - 0.02 - 0.02 * rnd(), 3); if (n === 0) g.ba = round(0.97 + 0.03 * rnd(), 3); }
    else if (g.type === "S") {
      const L = Math.floor(rnd() * 3);
      if (L === 0) { g.bulge = 0.7 + 0.2 * rnd(); g.tight = 0.65 + 0.3 * rnd(); }
      else if (L === 1) { g.bulge = 0.42 + 0.12 * rnd(); g.tight = 0.42 + 0.12 * rnd(); }
      else { g.bulge = 0.1 + 0.2 * rnd(); g.tight = 0.1 + 0.2 * rnd(); }
    } else if (g.type === "S0") { g.ba = 0.55 + 0.4 * rnd(); g.bulge = 0.6; }
    g.cls = model.classify(g);
    return g;
  },
  // Pick n galaxies with different star-formation ranks for a sorting round.
  sortSet(seed, n = 4) {
    const types = [["E"], ["S0"], ["S", 0], ["S", 1], ["S", 2], ["Irr"]];
    const rnd = rng32(seed * 97 + 13);
    const all = [0, 1, 2, 3, 4, 5];
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    const ranks = all.slice(0, n);
    return ranks.map((rk, i) => {
      for (let tries = 0; tries < 200; tries++) {
        const g = model.makeGalaxy(seed * 31 + i * 1000 + tries, types[rk][0] === "S" && rnd() < 0.3 ? "SB" : types[rk][0]);
        if (model.starFormation(g.cls) === rk) return g;
      }
      return model.makeGalaxy(seed + i, "Irr");
    });
  },
  isSorted: (list) => list.every((g, i) => i === 0 || model.starFormation(g.cls) >= model.starFormation(list[i - 1].cls)),
  initialState: () => ({ mode: "classify", streak: 0, best: 0, correct: 0, correctBarred: 0, seen: 0, build: { type: "S", ba: 0.8, bulge: 0.5, tight: 0.5, bar: false }, sortSolved: false }),
  snapshot(S) {
    return { mode: S.mode, streak: S.streak, bestStreak: S.best, correct: S.correct, correctBarred: S.correctBarred, seen: S.seen,
      buildClass: model.classify(S.build), build: { ...S.build }, sortSolved: !!S.sortSolved };
  },
};

/* =========================== galaxies: drawing =========================== */
function drawGalaxy(g, gal, cx, cy, R, lowEnd) {
  const rnd = rng32(gal.seed * 7 + 1);
  const gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const N = lowEnd ? 500 : 1400;
  const ca = Math.cos(gal.angle), sa = Math.sin(gal.angle);
  const dot = (x, y, r, col, a) => { const X = cx + (x * ca - y * sa) * R, Y = cy + (x * sa + y * ca) * R; g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(X, Y, r, 0, 2 * Math.PI); g.fill(); };
  const glow = (rad, sy, col) => {
    g.save(); g.translate(cx, cy); g.rotate(gal.angle); g.scale(1, sy);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad * R); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.globalAlpha = 1; g.beginPath(); g.arc(0, 0, rad * R, 0, 2 * Math.PI); g.fill(); g.restore();
  };
  if (gal.type === "E") {
    glow(0.75, gal.ba, "rgba(255,214,150,0.9)");
    for (let i = 0; i < N * 0.6; i++) { const x = gauss() * 0.28, y = gauss() * 0.28 * gal.ba; dot(x, y, 0.9, rnd() < 0.5 ? "#ffd8a0" : "#ffb37a", 0.7); }
  } else if (gal.type === "S0") {
    glow(0.9, gal.ba * 0.45, "rgba(255,220,170,0.75)");
    glow(0.35, 0.9, "rgba(255,236,200,0.95)");
    for (let i = 0; i < N * 0.5; i++) { const x = gauss() * 0.35, y = gauss() * 0.35 * gal.ba * 0.45; dot(x, y, 0.8, "#ffe0b0", 0.6); }
  } else if (gal.type === "Irr") {
    const clumps = 5 + Math.floor(rnd() * 4), cs = [];
    for (let k = 0; k < clumps; k++) cs.push([(rnd() - 0.5) * 1.1, (rnd() - 0.5) * 0.8, 0.08 + rnd() * 0.15]);
    for (let i = 0; i < N * 0.6; i++) { const c = cs[Math.floor(rnd() * clumps)]; dot(c[0] + gauss() * c[2], c[1] + gauss() * c[2], 0.9, rnd() < 0.7 ? "#9cc9ff" : "#ff9ecb", 0.75); }
  } else {
    const bul = 0.08 + 0.3 * gal.bulge;
    const pitch = (32 - 24 * gal.tight) * Math.PI / 180, cot = 1 / Math.tan(pitch);
    const r0 = gal.bar ? 0.3 : Math.max(0.12, bul * 0.8);
    glow(1.0, 1, "rgba(160,190,255,0.25)");
    for (let i = 0; i < N; i++) {
      const arm = i % 2, th = rnd() * 3.2;
      const r = r0 * Math.exp(th / cot * 1.0);
      if (r > 1) continue;
      const a0 = th + arm * Math.PI, sc = 0.035 + 0.05 * r;
      const x = r * Math.cos(a0) + gauss() * sc, y = r * Math.sin(a0) + gauss() * sc;
      dot(x, y, rnd() < 0.06 ? 1.8 : 0.9, rnd() < 0.08 ? "#ff8fc0" : "#a9ccff", 0.8);
    }
    if (gal.bar) { for (let i = 0; i < N * 0.25; i++) dot((rnd() * 2 - 1) * 0.32, gauss() * 0.035, 0.9, "#ffe2b5", 0.8); }
    glow(bul * 1.6, 1, "rgba(255,226,170,0.95)");
  }
  g.globalAlpha = 1;
}

/* =========================== galaxies: sim =========================== */
const ID = "galaxies";
const SPACE = "#0b1020";

export default {
  id: ID,
  title: "Galaxy classification",
  area: "science",
  category: "space",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🌀",
  desc: "Classify procedurally drawn galaxies on Hubble's tuning-fork diagram, build your own, and sort them by how many new stars they are making.",
  topics: ["galaxies", "galaxy classification", "hubble sequence", "tuning fork diagram", "spiral galaxy", "elliptical galaxy", "milky way", "andromeda"],
  lesson: `# What to try
In **Classify** mode a galaxy appears. Decide which family it belongs to and press its button on the **tuning-fork diagram**. For an elliptical, judge how flattened it is: press **Measure** to see its long axis $a$ and short axis $b$. Try to get five right in a row. In **Build** mode, use the sliders to make a galaxy of any type and read its class. In **Sort** mode, put four galaxies in order from the least to the most star formation.

# The science
Edwin Hubble sorted galaxies by shape. **Ellipticals** are smooth balls of stars named E0 (round) to E7 (very flattened), using
$n = 10\\left(1 - \\dfrac{b}{a}\\right)$
so a galaxy with $b/a = 0.5$ is an E5. **Spirals** (S) have a flat disc with arms: type **a** has a big central bulge and tightly wound arms, type **c** a small bulge and loose, open arms, and **b** is in between. **Barred spirals** (SBa, SBb, SBc) have a straight bar of stars through the middle with the arms starting at its ends. **Lenticular** galaxies (S0) have a disc and bulge but no arms, and **irregular** galaxies have no clear shape.

Colour tells you about the stars. Ellipticals and S0s look **red-yellow** because their stars are old and they make few new ones. The arms of spirals and irregulars glow **blue** with hot young stars and pink gas clouds where stars are forming. Our **Milky Way** is a barred spiral (about SBb or SBc), and the **Andromeda** galaxy, a big spiral, is about 2.5 million light-years away, so we see it as it was 2.5 million years ago.`,

  mount(root, ctx) {
    const extra = `.sim-${ID}-fork{display:grid;gap:6px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.sim-${ID}-row .sim-${ID}-btn{min-width:52px;padding:8px 10px}
.sim-${ID}-lab{font-size:.8em;color:var(--muted);min-width:5.5em}
.sim-${ID}-sort{display:grid;gap:6px}
.sim-${ID}-item{display:flex;gap:8px;align-items:center;background:var(--panel-2);border:1px solid var(--line);border-radius:10px;padding:6px}
.sim-${ID}-item canvas{width:84px;height:64px;border-radius:8px;background:${SPACE};flex:none}
.sim-${ID}-item span{flex:1;font-size:.92em}`;
    const K = makeKit(ID, root, ctx, extra);
    const S = model.initialState();
    let counter = Math.floor(Math.random() * 100000) + 1;
    let current = model.makeGalaxy(counter), measure = false, answered = false;
    let sortList = model.sortSet(counter);

    const view = K.canvas({ aspect: 0.62, minH: 240, maxH: 520, label: "A galaxy to classify", draw: () => draw() });
    function shown() { return S.mode === "build" ? Object.assign({ seed: 777, angle: 0.5 }, S.build, { type: S.build.type === "SB" ? "S" : S.build.type }) : current; }
    function draw() {
      const g = view.g, w = view.w, hh = view.h;
      g.fillStyle = SPACE; g.fillRect(0, 0, w, hh);
      const bg = rng32(counter + 5);
      for (let i = 0; i < 60; i++) { g.fillStyle = "rgba(255,255,255,0.5)"; g.fillRect(bg() * w, bg() * hh, 1, 1); }
      const gal = shown(), R = Math.min(w, hh) * 0.42, cx = w / 2, cy = hh / 2;
      drawGalaxy(g, gal, cx, cy, R, K.lowEnd);
      if (measure && (gal.type === "E" || gal.type === "S0")) {
        const ca = Math.cos(gal.angle), sa = Math.sin(gal.angle), A = R * 0.62, B = A * gal.ba * (gal.type === "S0" ? 0.45 : 1);
        g.strokeStyle = "#5eead4"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(cx - A * ca, cy - A * sa); g.lineTo(cx + A * ca, cy + A * sa); g.stroke();
        g.beginPath(); g.moveTo(cx + B * sa, cy - B * ca); g.lineTo(cx - B * sa, cy + B * ca); g.stroke();
        g.strokeStyle = "rgba(94,234,212,0.6)"; g.beginPath(); g.ellipse(cx, cy, A, B, gal.angle, 0, 2 * Math.PI); g.stroke();
        const ba = gal.type === "S0" ? gal.ba * 0.45 : gal.ba;
        label(g, `b/a = ${fmt(ba, 2)}  →  10(1 − b/a) = ${fmt(model.ellipticity(ba), 1)}`, 10, hh - 10, "#5eead4", 13);
      }
      const top = S.mode === "build" ? `Your galaxy: ${model.classify(S.build)}` : S.mode === "classify" ? `Galaxy #${S.seen + 1}${answered ? ": " + current.cls : ""}` : "Sorting round";
      label(g, top, 10, 20, "#e2e8f0", 14);
      label(g, S.mode === "classify" ? `streak ${S.streak} · best ${S.best}` : "", w - 10, 20, "#e2e8f0", 13, "right");
    }

    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const forkBtns = {};
    const mk = (cls) => (forkBtns[cls] = K.button(cls, () => answer(cls), { "aria-label": `Classify as ${cls} (${model.family(cls)})` }));
    const fork = h("div", { class: K.P + "fork", role: "group", "aria-label": "Hubble tuning-fork diagram" },
      h("div", { class: K.P + "row" }, h("span", { class: K.P + "lab", text: "Ellipticals" }), ["E0", "E1", "E2", "E3", "E4", "E5", "E6", "E7"].map(mk)),
      h("div", { class: K.P + "row" }, h("span", { class: K.P + "lab", text: "Lenticular" }), mk("S0")),
      h("div", { class: K.P + "row" }, h("span", { class: K.P + "lab", text: "Spirals" }), ["Sa", "Sb", "Sc"].map(mk)),
      h("div", { class: K.P + "row" }, h("span", { class: K.P + "lab", text: "Barred" }), ["SBa", "SBb", "SBc"].map(mk)),
      h("div", { class: K.P + "row" }, h("span", { class: K.P + "lab", text: "No shape" }), mk("Irr")));
    function answer(cls) {
      if (S.mode !== "classify" || answered) return;
      answered = true; S.seen++;
      if (cls === current.cls) {
        S.streak++; S.correct++; S.best = Math.max(S.best, S.streak);
        if (current.cls.startsWith("SB")) S.correctBarred++;
        msg.textContent = `Correct! ${current.cls} is ${/^[aeiou]/.test(model.family(current.cls)) ? "an" : "a"} ${model.family(current.cls)}. Colour: ${model.colour(current.cls)}.`;
      } else {
        S.streak = 0;
        let why = "";
        if (current.cls[0] === "E" && cls[0] === "E") why = " Measure the axes: n = 10(1 − b/a).";
        else if (current.cls.startsWith("SB") !== cls.startsWith("SB") && cls !== "Irr" && cls !== "S0" && cls[0] !== "E") why = current.bar ? " Look for the straight bar through the centre." : " There is no bar here.";
        else if (/^S[abc]|^SB/.test(current.cls) && /^S[abc]|^SB/.test(cls)) why = " Compare the bulge size and how tightly the arms wind.";
        msg.textContent = `Not quite: this one is ${current.cls} (${model.family(current.cls)}).${why}`;
      }
      K.say(msg.textContent);
      draw(); K.changed();
    }
    const nextBtn = K.button("Next galaxy", () => { counter++; current = model.makeGalaxy(counter); answered = false; msg.textContent = ""; draw(); K.changed(); });
    const measBtn = K.button("Measure", () => { measure = !measure; measBtn.setAttribute("aria-pressed", String(measure)); draw(); }, { "aria-pressed": "false" });

    // ---- build mode ----
    const typeSel = K.select({ label: "Galaxy type", options: [["E", "Elliptical"], ["S0", "Lenticular (S0)"], ["S", "Spiral"], ["SB", "Barred spiral"], ["Irr", "Irregular"]], value: "S",
      onChange: (v) => { S.build.type = v === "SB" ? "S" : v; S.build.bar = v === "SB"; updateBuild(); } });
    const baS = K.slider({ label: "Axis ratio b/a (ellipticals)", min: 0.25, max: 1, step: 0.01, value: S.build.ba, fmt: (v) => fmt(v, 2) + `  (n = ${fmt(10 * (1 - v), 1)})`, onInput: (v) => { S.build.ba = v; updateBuild(); } });
    const bulS = K.slider({ label: "Central bulge size", min: 0, max: 1, step: 0.05, value: S.build.bulge, fmt: (v) => (v >= 0.66 ? "large" : v >= 0.33 ? "medium" : "small") + ` (${fmt(v, 2)})`, onInput: (v) => { S.build.bulge = v; updateBuild(); } });
    const tS = K.slider({ label: "Arm tightness", min: 0, max: 1, step: 0.05, value: S.build.tight, fmt: (v) => (v >= 0.66 ? "tightly wound" : v >= 0.33 ? "medium" : "loose, open") + ` (${fmt(v, 2)})`, onInput: (v) => { S.build.tight = v; updateBuild(); } });
    const buildOut = K.readouts([["cls", "Class"], ["fam", "Family"], ["sf", "Star formation"], ["col", "Colour"]]);
    function updateBuild() {
      const cls = model.classify(S.build);
      buildOut.set("cls", cls); buildOut.set("fam", model.family(cls));
      buildOut.set("sf", ["very low", "low", "moderate", "fairly high", "high", "very high"][model.starFormation(cls)]);
      buildOut.set("col", model.colour(cls));
      baS.el.style.display = S.build.type === "E" ? "" : "none";
      bulS.el.style.display = tS.el.style.display = S.build.type === "S" ? "" : "none";
      draw();
    }
    const buildBox = h("div", { class: K.P + "fork" }, typeSel.el, baS.el, bulS.el, tS.el, buildOut.el, h("p", { class: K.P + "note", text: "The Milky Way is thought to be a barred spiral of about type SBb-SBc." }));

    // ---- sort mode ----
    const sortBox = h("div", { class: K.P + "sort" });
    const thumbs = [];
    function renderSort() {
      sortBox.textContent = ""; thumbs.length = 0;
      sortBox.append(h("p", { class: K.P + "note", text: "Least star formation (old, red) at the top → most (young, blue) at the bottom." }));
      sortList.forEach((gal, i) => {
        const cv = h("canvas", { width: 168, height: 128, role: "img", "aria-label": `Galaxy ${String.fromCharCode(65 + gal.seed % 26)} thumbnail` });
        const up = K.button("↑", () => { if (i > 0) { [sortList[i - 1], sortList[i]] = [sortList[i], sortList[i - 1]]; S.sortSolved = false; renderSort(); } }, { "aria-label": "Move up", disabled: i === 0 });
        const dn = K.button("↓", () => { if (i < sortList.length - 1) { [sortList[i + 1], sortList[i]] = [sortList[i], sortList[i + 1]]; S.sortSolved = false; renderSort(); } }, { "aria-label": "Move down", disabled: i === sortList.length - 1 });
        sortBox.append(h("div", { class: K.P + "item" }, cv, h("span", { text: `Galaxy ${i + 1}` }), up, dn));
        const g = cv.getContext("2d"); g.fillStyle = SPACE; g.fillRect(0, 0, 168, 128); drawGalaxy(g, gal, 84, 64, 54, true);
      });
      sortBox.append(h("div", { class: K.P + "btns" },
        K.button("Check order", () => {
          const ok = model.isSorted(sortList);
          if (ok) S.sortSolved = true;
          sortMsg.textContent = ok ? "Correct order: " + sortList.map((g) => g.cls).join(" → ") : "Not yet. Redder, smoother galaxies make fewer new stars; blue clumpy ones make the most.";
          K.changed();
        }),
        K.button("New set", () => { counter++; sortList = model.sortSet(counter); sortMsg.textContent = ""; renderSort(); })), sortMsg);
    }
    const sortMsg = h("div", { class: K.P + "msg", "aria-live": "polite" });

    const classifyBox = h("div", { class: K.P + "fork" }, fork);
    const modeBtns = [["classify", "Classify"], ["build", "Build"], ["sort", "Sort"]].map(([m, t]) => K.button(t, () => setMode(m), { "data-m": m, "aria-pressed": String(m === S.mode) }));
    function setMode(m) {
      S.mode = m;
      modeBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
      classifyBox.style.display = m === "classify" ? "" : "none";
      buildBox.style.display = m === "build" ? "" : "none";
      sortBox.style.display = m === "sort" ? "" : "none";
      view.el.style.display = m === "sort" ? "none" : "";
      nextBtn.style.display = measBtn.style.display = m === "classify" ? "" : "none";
      if (m === "sort") renderSort();
      draw(); K.changed();
    }

    K.layout(
      [h("div", { class: K.P + "btns", role: "group", "aria-label": "Mode" }, modeBtns), view.el, h("div", { class: K.P + "btns" }, nextBtn, measBtn), msg],
      [K.heading("Tuning fork"), classifyBox, buildBox, sortBox,
        h("p", { class: K.P + "note", text: "Galaxies here are drawn by the computer from simple rules; real ones are messier." })]
    );
    updateBuild(); setMode("classify");
    return {
      destroy() { K.destroy(); },
      state() { return model.snapshot(S); },
    };
  },

  challenges: [
    { text: "Classify **5 galaxies correctly in a row**.",
      check: (s) => s.bestStreak >= 5,
      hint: "Smooth and featureless means elliptical: use **Measure** to get the E number. Look for a bar before choosing a spiral type." },
    { text: "In **Build** mode, make the most flattened elliptical: an **E7**.",
      check: (s) => s.buildClass === "E7",
      hint: "$n = 10(1 - b/a) = 7$ means $b/a \\approx 0.3$." },
    { text: "Correctly identify a **barred spiral** in Classify mode.",
      check: (s) => s.correctBarred >= 1,
      hint: "A barred spiral has a straight, bright bar through its centre, with the arms starting at the bar's ends." },
    { text: "In **Sort** mode, put the galaxies in order of **star formation**, least to most.",
      check: (s) => s.sortSolved,
      hint: "Red, smooth ellipticals make the fewest new stars; S0 next; then Sa, Sb, Sc; blue irregulars make the most." },
    { text: "Build a galaxy like our own **Milky Way**: a barred spiral of type **SBb**.",
      check: (s) => s.buildClass === "SBb",
      hint: "Choose **Barred spiral**, then a medium bulge and medium arm tightness." },
  ],

  quiz(r) {
    const out = [];
    // 1. ellipticity number
    const a = r.pick([10, 20, 40, 50]), n = r.int(0, 7), b = (a * (10 - n)) / 10;
    out.push(numP({
      q: `An elliptical galaxy's image has a long axis of ${a} mm and a short axis of ${fmt(b, 1)} mm. What is its ellipticity number $n = 10(1 - b/a)$? (It is classified E$n$.)`,
      value: n, tol: 0.01,
      hints: [`First find $b/a = ${fmt(b, 1)} \\div ${a}$.`],
      steps: [`$b/a = ${fmt(b / a, 2)}$`, `$n = 10(1 - ${fmt(b / a, 2)}) = ${n}$, so it is an E${n}.`],
      data: { a, b },
    }));
    // 2. describe -> class
    const cases = [
      ["a flat disc with a straight bar through the centre, a small bulge and loose, open arms", "SBc"],
      ["a flat disc with a large bulge and tightly wound arms but no bar", "Sa"],
      ["a disc and a bulge but no spiral arms at all", "S0"],
      ["no clear shape, with scattered blue clumps of young stars", "Irr"],
      ["a flat disc with a central bar, a large bulge and tightly wound arms", "SBa"],
    ];
    const [desc, cls] = r.pick(cases);
    out.push(choiceP(r, { q: `A galaxy has ${desc}. What is its Hubble class?`,
      correct: cls, wrong: ["E3", "Sa", "Sc", "SBc", "SBa", "S0", "Irr"].filter((x) => x !== cls).slice(0, 4),
      hints: ["Bar → SB. Big bulge and tight arms → a; small bulge and loose arms → c."], steps: [`That description matches ${cls}.`], data: { desc, cls } }));
    // 3. Milky Way
    out.push(choiceP(r, { q: "What kind of galaxy is our Milky Way?",
      correct: "a barred spiral", wrong: ["an elliptical", "an irregular galaxy", "a lenticular (S0) galaxy"],
      hints: ["Astronomers have found a long bar of stars at its centre."], steps: ["The Milky Way is a barred spiral, roughly type SBb-SBc."], data: { variant: "milky-way" } }));
    // 4. light travel time
    const dist = r.pick([2.5, 2.5, 3, 12, 23, 60]);
    out.push(numP({
      q: dist === 2.5 ? "The Andromeda galaxy is about 2.5 million light-years away. How many million years ago did the light we see from it today set off?"
        : `A galaxy is about ${dist} million light-years away. How many million years ago did the light we see from it today set off?`,
      value: dist, tol: 0.01, unit: "million years",
      hints: ["A light-year is the distance light travels in one year."], steps: [`Light needs one year per light-year, so it left ${dist} million years ago.`], data: { dist },
    }));
    // 5. colour
    out.push(choiceP(r, { q: "Elliptical galaxies usually look red-yellow, while spiral arms look blue. What does the red-yellow colour tell us?",
      correct: "Its stars are mostly old and few new stars are forming", wrong: ["It is moving towards us very fast", "It is full of hot young stars", "It is made of gas with no stars"],
      hints: ["Hot young stars are blue and do not live long."], steps: ["Without new star formation the blue stars die out, leaving old, cooler, redder stars."], data: { variant: "colour" } }));
    return out;
  },
};
