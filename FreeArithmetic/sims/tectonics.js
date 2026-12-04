// Plate tectonics: pick a boundary (divergent / convergent / transform) and the plate types
// (oceanic / continental), then watch an animated cross-section build ridges, rifts, trenches,
// volcanoes and mountains. Includes an earthquake magnitude comparer (10^ΔM shaking, ~32^ΔM energy).
const ID = "tectonics";
const P = "sim-tectonics-";

/* ------------------------------------------------------------------ model (pure) */
const BOUNDARIES = ["divergent", "convergent", "transform"];
const TYPES = ["oceanic", "continental"];
function result(boundary, a, b) {
  const F = { ridge: false, rift: false, trench: false, volcanoes: false, mountains: false, islandArc: false, newCrust: false, crustDestroyed: false };
  const out = { boundary, a, b, subducts: null, quakes: "shallow", unusual: false };
  if (boundary === "divergent") {
    F.newCrust = true; F.volcanoes = true;
    if (a === "oceanic" && b === "oceanic") Object.assign(out, { name: "Mid-ocean ridge", example: "the Mid-Atlantic Ridge (Iceland sits on top of it)", text: "The plates pull apart, hot mantle rock rises and partly melts, and lava erupts underwater to make new seafloor along a long undersea mountain ridge." }), F.ridge = true;
    else if (a === "continental" && b === "continental") Object.assign(out, { name: "Rift valley", example: "the East African Rift", text: "A continent is stretched and cracks. Blocks of crust drop down to form a long valley with volcanoes. If it keeps opening, the sea floods in and a new ocean is born (like the Red Sea)." }), F.rift = true;
    else Object.assign(out, { name: "Not a typical pairing", unusual: true, example: "the edge of the Atlantic Ocean along the Americas (a quiet, passive margin)", text: "Where ocean crust meets continent on the same plate, the edge is usually quiet. Spreading happens inside one type of crust; this model shows a ridge forming in the oceanic part." }), F.ridge = true;
  } else if (boundary === "convergent") {
    F.crustDestroyed = a === "oceanic" || b === "oceanic";
    if (a === "oceanic" && b === "continental" || a === "continental" && b === "oceanic") {
      Object.assign(out, { name: "Subduction under a continent", subducts: a === "oceanic" ? "A" : "B", quakes: "shallow to very deep", example: "the Andes in South America and the Cascades in North America", text: "The denser oceanic plate sinks (subducts) under the lighter continent, making a deep trench. Water released from the sinking plate helps the mantle above it melt, and the magma rises to build a chain of volcanic mountains." });
      F.trench = true; F.volcanoes = true; F.mountains = true;
    } else if (a === "oceanic") {
      Object.assign(out, { name: "Ocean–ocean subduction", subducts: "A", quakes: "shallow to very deep", example: "the Mariana Trench (the deepest place in the ocean) and the islands of Japan", text: "The older, colder and denser oceanic plate sinks under the other one, forming a deep trench. Melting above the sinking plate builds a curved chain of volcanic islands: an island arc." });
      F.trench = true; F.volcanoes = true; F.islandArc = true;
    } else {
      Object.assign(out, { name: "Continental collision", quakes: "shallow to medium", example: "the Himalayas, still rising as India pushes into Asia", text: "Both continents are too light to sink, so the crust crumples, folds and stacks up into the highest mountain ranges on Earth. There are few or no volcanoes." });
      F.mountains = true;
    }
  } else {
    Object.assign(out, { name: "Transform fault", example: a === "continental" && b === "continental" ? "the San Andreas Fault in California" : "the fracture zones that cut across mid-ocean ridges", text: "The plates grind sideways past each other. Crust is neither made nor destroyed, there are almost no volcanoes, but stress builds up and is released in sudden, shallow earthquakes." });
  }
  return { ...out, ...F };
}
export const model = {
  BOUNDARIES, TYPES, result,
  // Each whole step of magnitude = 10× the wave height (shaking amplitude on a seismograph)
  amplitudeRatio: (m1, m2) => Math.pow(10, m2 - m1),
  // and about 31.6× (≈ 32×) the energy released: E ∝ 10^(1.5 M)
  energyRatio: (m1, m2) => Math.pow(10, 1.5 * (m2 - m1)),
  energyRatioApprox32: (m1, m2) => Math.pow(32, m2 - m1),
};

/* ------------------------------------------------------------------ UI kit (DOM only inside mount) */
let UID = 0;
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
function themeColors(el) {
  const cs = getComputedStyle(el); const g = (n, f) => cs.getPropertyValue(n).trim() || f;
  return { text: g("--text", "#1f2937"), muted: g("--muted", "#6b7280"), panel: g("--panel", "#ffffff"), panel2: g("--panel-2", "#f1f5f9"), line: g("--line", "#cbd5e1"), accent: g("--accent", "#0284c7") };
}
function makeCanvas(parent, heightFor, label) {
  const c = h("canvas", { role: "img", "aria-label": label }); parent.append(c);
  const s = { c, g: c.getContext("2d"), w: 0, h: 0, draw: null, ro: null };
  s.fit = () => {
    const w = Math.round(c.clientWidth || parent.clientWidth || 320); if (!w) return;
    const hh = Math.round(heightFor(w)); const d = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === s.w && hh === s.h && c.width === Math.round(w * d)) return;
    s.w = w; s.h = hh; c.style.height = hh + "px"; c.width = Math.round(w * d); c.height = Math.round(hh * d);
    s.g.setTransform(d, 0, 0, d, 0, 0); if (s.draw) s.draw();
  };
  // refit only when the width changes, one frame later (avoids ResizeObserver feedback loops)
  if (typeof ResizeObserver !== "undefined") { s.ro = new ResizeObserver(() => { if (Math.round(c.clientWidth || parent.clientWidth) !== s.w && !s.pend) { s.pend = requestAnimationFrame(() => { s.pend = 0; s.fit(); }); } }); s.ro.observe(parent); }
  s.fit();
  return s;
}
function makeLoop(tick) {
  let raf = 0, last = 0, on = false;
  const frame = (t) => { raf = 0; if (!on) return; const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t; tick(dt); if (on && !document.hidden) raf = requestAnimationFrame(frame); };
  const vis = () => { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", vis);
  return {
    start() { if (on) return; on = true; last = 0; if (!document.hidden) raf = requestAnimationFrame(frame); },
    stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    get running() { return on; },
    destroy() { this.stop(); document.removeEventListener("visibilitychange", vis); },
  };
}
function btn(text, onclick, attrs = {}) { return h("button", { type: "button", class: P + "btn", onclick, ...attrs }, text); }
function seg(label, opts, value, onchange) {
  const bs = opts.map((o) => h("button", { type: "button", class: P + "btn", "aria-pressed": String(o.v === value), onclick: () => { set(o.v); onchange(o.v); } }, o.t));
  function set(v) { bs.forEach((b, i) => b.setAttribute("aria-pressed", String(opts[i].v === v))); }
  return { el: h("div", { class: P + "seg", role: "group", "aria-label": label }, h("span", { class: P + "lab" }, label), h("div", { class: P + "btns" }, bs)), set };
}
function slider(label, min, max, step, value, fmt, oninput) {
  const id = P + "r" + (++UID);
  const out = h("output", { class: P + "val", for: id });
  const inp = h("input", { type: "range", id, min, max, step, value });
  const set = (v) => { inp.value = v; out.textContent = fmt(+inp.value); };
  inp.addEventListener("input", () => { out.textContent = fmt(+inp.value); oninput(+inp.value); });
  set(value);
  return { el: h("div", { class: P + "field" }, h("label", { for: id, class: P + "lab" }, label), out, inp), inp, set };
}
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); }
function stat(label) { const b = h("b", null, "–"); return { el: h("div", { class: P + "stat" }, h("span", null, label), b), set: (t) => { b.textContent = t; } }; }
const BASE_CSS = `
.${P}wrap{display:grid;gap:12px;color:var(--text);max-width:1200px;margin:0 auto}
.${P}stage{position:relative;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.${P}stage canvas{display:block;width:100%;touch-action:none}
.${P}controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px 16px;align-items:end}
.${P}field{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.9rem}
.${P}field input[type=range]{grid-column:1/-1;width:100%;min-height:34px;accent-color:var(--accent);margin:0}
.${P}val{font-variant-numeric:tabular-nums;font-weight:600}
.${P}lab{font-size:.85rem;color:var(--muted)}
.${P}seg{display:grid;gap:4px}
.${P}btns{display:flex;flex-wrap:wrap;gap:6px}
.${P}btn{min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);font:inherit;font-size:.92rem;cursor:pointer}
.${P}btn:hover{border-color:var(--accent)}
.${P}btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.${P}btn:focus-visible,.${P}wrap input:focus-visible,.${P}wrap canvas:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}read{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}
.${P}stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
.${P}stat span{display:block;font-size:.75rem;color:var(--muted)}
.${P}stat b{font-size:1.02rem;font-variant-numeric:tabular-nums}
.${P}card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;line-height:1.45}
.${P}card h3{margin:0 0 4px;font-size:1.05rem}
.${P}note{font-size:.82rem;color:var(--muted);margin:0}
`;
function mc(r, q, right, wrongs, hints, steps, data) {
  const opts = [right]; for (const w of wrongs) if (!opts.includes(w) && opts.length < 4) opts.push(w);
  const order = r.shuffle(opts.map((_, i) => i));
  return { q, a: { kind: "choice", index: order.indexOf(0) }, choices: order.map((i) => opts[i]), hints, steps, data };
}
const fmt = (n, d = 2) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : (+n.toFixed(d)).toString());

/* ------------------------------------------------------------------ simulation */
const CSS = BASE_CSS + `
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr)}}
.${P}quake{display:grid;gap:8px}
.${P}big{font-size:1.3rem;font-weight:700;font-variant-numeric:tabular-nums}
`;
const COL = { oceanic: "#4b5563", continental: "#b98a5a", lith: "#7a5a46", water: "#2f7fd1", mantleTop: "#e08a3c", mantleBot: "#a8431f", magma: "#ff4b1f" };
const big = (x) => (x >= 1e6 ? (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + " million" : x >= 1000 ? Math.round(x).toLocaleString("en-US") : x >= 10 ? Math.round(x).toString() : (+x.toFixed(2)).toString());

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { boundary: "convergent", a: "oceanic", b: "continental", t: 0, playing: false, m1: 5, m2: 7, phase: 0, flash: 0 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const R = () => result(S.boundary, S.a, S.b);
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const cv = makeCanvas(stage, (w) => Math.max(240, Math.min(w * 0.62, 520)), "Animated cross-section of a plate boundary");

  const bSeg = seg("Boundary", BOUNDARIES.map((v) => ({ v, t: v[0].toUpperCase() + v.slice(1) })), S.boundary, (v) => { S.boundary = v; restart(); });
  const aSeg = seg("Plate A (left)", TYPES.map((v) => ({ v, t: v[0].toUpperCase() + v.slice(1) })), S.a, (v) => { S.a = v; restart(); });
  const bbSeg = seg("Plate B (right)", TYPES.map((v) => ({ v, t: v[0].toUpperCase() + v.slice(1) })), S.b, (v) => { S.b = v; restart(); });
  const tSl = slider("Time (simplified)", 0, 1, 0.01, 0, (v) => `${(v * 10).toFixed(1)} million years`, (v) => { S.t = v; draw(); updateInfo(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Step 1 million years" : "Play", () => {
    if (ctx.reducedMotion) { S.t = Math.min(1, S.t + 0.1); tSl.set(S.t); draw(); updateInfo(); changed(); return; }
    if (S.t >= 1) S.t = 0;
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const resetBtn = btn("Reset", () => { nextQuake = 0.2; S.playing = false; loop.stop(); syncPlay(); S.t = 0; tSl.set(0); draw(); updateInfo(); changed(); });
  function restart() { nextQuake = 0.2; S.t = 0; tSl.set(0); draw(); updateInfo(); changed(); if (!ctx.reducedMotion && !S.playing) { S.playing = true; loop.start(); syncPlay(); } }

  // earthquake comparer
  const qOut = h("div", { class: P + "card", "aria-live": "polite" });
  const m1 = slider("Earthquake 1 magnitude", 2, 9.5, 0.1, S.m1, (v) => "M " + v.toFixed(1), (v) => { S.m1 = v; updateQuake(); changed(); });
  const m2 = slider("Earthquake 2 magnitude", 2, 9.5, 0.1, S.m2, (v) => "M " + v.toFixed(1), (v) => { S.m2 = v; updateQuake(); changed(); });
  function updateQuake() {
    const lo = Math.min(S.m1, S.m2), hi = Math.max(S.m1, S.m2), d = +(hi - lo).toFixed(1);
    fill(qOut, 
      h("div", null, `Difference: ${d.toFixed(1)} magnitude steps`),
      h("div", null, "Shaking (wave height on a seismograph): ", h("span", { class: P + "big" }, big(model.amplitudeRatio(lo, hi)) + "×"), " bigger  (10 to the power " + d.toFixed(1) + ")"),
      h("div", null, "Energy released: ", h("span", { class: P + "big" }, big(model.energyRatio(lo, hi)) + "×"), " more  (about 32 to the power " + d.toFixed(1) + ")"),
      h("p", { class: P + "note" }, d >= 0.95 ? `So one M ${hi.toFixed(1)} quake releases as much energy as about ${big(model.energyRatio(lo, hi))} quakes of M ${lo.toFixed(1)}.` : "Make the magnitudes differ by 1 or 2 to see the jump."));
  }

  wrap.append(h("div", { class: P + "cols" }, stage, info),
    h("div", { class: P + "controls" }, bSeg.el, aSeg.el, bbSeg.el),
    h("div", { class: P + "btns" }, playBtn, resetBtn), h("div", { class: P + "controls" }, tSl.el),
    h("h3", null, "Compare earthquakes"), h("div", { class: P + "controls" }, m1.el, m2.el), qOut,
    h("p", { class: P + "note" }, "Simplified cartoon: thicknesses and heights are exaggerated, and real plates move only a few centimetres a year (about as fast as your fingernails grow)."));
  root.append(wrap);

  function updateInfo() {
    const r = R();
    const found = [r.ridge && "mid-ocean ridge", r.rift && "rift valley", r.trench && "deep trench", r.islandArc && "volcanic island arc", r.volcanoes && !r.islandArc && "volcanoes", r.mountains && (r.boundary === "convergent" && r.a === "continental" && r.b === "continental" ? "very high folded mountains" : "volcanic mountains"), r.boundary === "transform" && "earthquakes along a fault"].filter(Boolean);
    fill(info, h("h3", null, r.name), h("p", null, r.text),
      h("p", { class: P + "note" }, `Forms: ${found.join(", ")}. Earthquakes: ${r.quakes}. Crust created: ${r.newCrust ? "yes" : "no"}; destroyed: ${r.crustDestroyed ? "yes" : "no"}.${r.subducts ? ` Sinking plate: ${r.subducts} (oceanic${r.a === r.b ? ", older and denser" : ""}).` : ""} Real example: ${r.example}.`));
  }

  // --- drawing helpers
  function ribbon(g, pts, top, bot, fill) {
    // pts: centreline [[x,y],...]; draws the band between offsets -top (upwards) and +bot along normals
    const up = [], dn = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
      if (ny < 0) { nx = -nx; ny = -ny; }
      up.push([pts[i][0] - nx * top, pts[i][1] - ny * top]); dn.push([pts[i][0] + nx * bot, pts[i][1] + ny * bot]);
    }
    g.beginPath(); up.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); for (let i = dn.length - 1; i >= 0; i--) g.lineTo(dn[i][0], dn[i][1]); g.closePath(); g.fillStyle = fill; g.fill();
  }
  function volcano(g, x, baseY, hgt, w) {
    if (hgt < 2) return;
    g.fillStyle = "#6b4f3a"; g.beginPath(); g.moveTo(x - w, baseY); g.lineTo(x - w * 0.12, baseY - hgt); g.lineTo(x + w * 0.12, baseY - hgt); g.lineTo(x + w, baseY); g.closePath(); g.fill();
    g.fillStyle = COL.magma; g.beginPath(); g.moveTo(x - w * 0.12, baseY - hgt); g.lineTo(x, baseY - hgt + 5); g.lineTo(x + w * 0.12, baseY - hgt); g.fill();
    if (hgt > 12) { g.fillStyle = "rgba(120,120,130,.55)"; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + i * 6 - 4 + Math.sin(S.phase * 2 + i) * 2, baseY - hgt - 8 - i * 7, 4 + i * 1.5, 0, Math.PI * 2); g.fill(); } }
  }
  function arrow(g, x, y, dir, color = "#fff") {
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3; g.beginPath(); g.moveTo(x - dir * 18, y); g.lineTo(x + dir * 14, y); g.stroke();
    g.beginPath(); g.moveTo(x + dir * 22, y); g.lineTo(x + dir * 12, y - 7); g.lineTo(x + dir * 12, y + 7); g.fill(); g.lineWidth = 1;
  }
  function label(g, t, x, y, color = "#fff", align = "center") { g.font = "12px system-ui, sans-serif"; g.textAlign = align; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); g.lineWidth = 1; }

  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    const r = R(), t = S.t, mid = W / 2;
    g.clearRect(0, 0, W, H);
    if (r.boundary === "transform") return drawTransform(g, W, H, r, t);
    const sea = H * 0.3, ocTop = H * 0.42, coTop = H * 0.22, ocTh = H * 0.06, coTh = H * 0.15, lith = H * 0.09;
    // sky, sea, mantle
    g.fillStyle = "#bfe3fb"; g.fillRect(0, 0, W, sea);
    g.fillStyle = COL.water; g.fillRect(0, sea, W, H * 0.3);
    const mg = g.createLinearGradient(0, H * 0.46, 0, H); mg.addColorStop(0, COL.mantleTop); mg.addColorStop(1, COL.mantleBot); g.fillStyle = mg; g.fillRect(0, H * 0.46, W, H * 0.54);
    // convection hint
    g.strokeStyle = "rgba(255,230,200,.35)"; g.lineWidth = 2;
    const sweep = (S.phase * 0.6) % 1;
    for (const cx of [W * 0.25, W * 0.75]) { g.beginPath(); g.ellipse(cx, H * 0.8, W * 0.2, H * 0.12, 0, 0, Math.PI * 2); g.stroke(); const ang = sweep * Math.PI * 2 * (cx < mid ? -1 : 1); g.fillStyle = "rgba(255,230,200,.6)"; g.beginPath(); g.arc(cx + W * 0.2 * Math.cos(ang), H * 0.8 + H * 0.12 * Math.sin(ang), 3, 0, Math.PI * 2); g.fill(); }
    g.lineWidth = 1;
    const top = (type) => (type === "oceanic" ? ocTop : coTop), th = (type) => (type === "oceanic" ? ocTh : coTh);
    const plateRect = (x0, x1, type) => { g.fillStyle = COL.lith; g.fillRect(x0, top(type) + th(type), x1 - x0, lith); g.fillStyle = COL[type]; g.fillRect(x0, top(type), x1 - x0, th(type)); };

    if (r.boundary === "divergent") {
      const gap = 6 + t * W * 0.04;
      if (r.ridge) {
        const type = "oceanic", tp = top(type), ridgeH = H * 0.07;
        // magma chamber + rising magma
        g.fillStyle = COL.magma; g.beginPath(); g.ellipse(mid, tp + ocTh + lith * 0.8, W * 0.05, lith * 0.6, 0, 0, Math.PI * 2); g.fill();
        const lt = S.a === "continental" ? "continental" : "oceanic", rt = S.b === "continental" ? "continental" : "oceanic";
        plateRect(0, mid - gap, lt === "continental" ? "oceanic" : "oceanic"); plateRect(mid + gap, W, "oceanic");
        if (S.a === "continental") plateRect(0, W * 0.15, "continental");
        if (S.b === "continental") plateRect(W * 0.85, W, "continental");
        void rt;
        // magnetic stripes of new crust, symmetric about the ridge
        const spread = t * W * 0.3, sw = Math.max(6, W * 0.025);
        for (let k = 0; k * sw < spread; k++) { g.fillStyle = k % 2 ? "#6b7280" : "#374151"; g.fillRect(mid + gap + k * sw, tp, Math.min(sw, spread - k * sw), ocTh); g.fillRect(mid - gap - (k + 1) * sw + Math.max(0, (k + 1) * sw - spread), tp, Math.min(sw, spread - k * sw), ocTh); }
        // ridge
        g.fillStyle = "#4b5563"; g.beginPath(); g.moveTo(mid - W * 0.16, tp); g.lineTo(mid - gap, tp - ridgeH); g.lineTo(mid + gap, tp - ridgeH); g.lineTo(mid + W * 0.16, tp); g.fill();
        g.fillStyle = COL.magma; g.fillRect(mid - gap, tp - ridgeH, gap * 2, ocTh + ridgeH + lith * 0.4);
        label(g, "mid-ocean ridge", mid, tp - ridgeH - 8);
        if (spread > 30) label(g, "new seafloor (stripes record Earth's magnetic flips)", mid, tp + ocTh + lith + 16);
        arrow(g, W * 0.2, H * 0.47, -1); arrow(g, W * 0.8, H * 0.47, 1);
      } else {
        // continental rift: down-dropped block, thinning crust, small volcanoes, sea floods late
        const tp = coTop, drop = t * H * 0.09, rw = W * 0.08 + t * W * 0.06;
        g.fillStyle = COL.magma; g.beginPath(); g.ellipse(mid, tp + coTh + lith, W * 0.1, lith * (0.4 + t * 0.5), 0, 0, Math.PI * 2); g.fill();
        plateRect(0, mid - rw, "continental"); plateRect(mid + rw, W, "continental");
        g.fillStyle = COL.lith; g.fillRect(mid - rw, tp + coTh + drop, rw * 2, lith * (1 - t * 0.5));
        g.fillStyle = COL.continental; g.beginPath(); g.moveTo(mid - rw, tp); g.lineTo(mid - rw * 0.6, tp + drop); g.lineTo(mid + rw * 0.6, tp + drop); g.lineTo(mid + rw, tp); g.lineTo(mid + rw, tp + coTh + drop); g.lineTo(mid - rw, tp + coTh + drop); g.fill();
        g.fillStyle = "#bfe3fb"; g.beginPath(); g.moveTo(mid - rw, tp); g.lineTo(mid - rw * 0.6, tp + drop); g.lineTo(mid + rw * 0.6, tp + drop); g.lineTo(mid + rw, tp); g.fill();
        if (t > 0.85) { g.fillStyle = COL.water; g.fillRect(mid - rw * 0.62, tp + drop - (t - 0.85) * H * 0.3, rw * 1.24, (t - 0.85) * H * 0.3); label(g, "the sea floods in: a new ocean begins", mid, tp - 8); }
        volcano(g, mid + rw * 0.95, tp, t * H * 0.06, W * 0.03);
        g.strokeStyle = "#3b2a1e"; g.lineWidth = 2; g.beginPath(); g.moveTo(mid - rw, tp); g.lineTo(mid - rw * 0.6, tp + coTh + drop); g.moveTo(mid + rw, tp); g.lineTo(mid + rw * 0.6, tp + coTh + drop); g.stroke(); g.lineWidth = 1;
        if (t > 0.1 && t <= 0.85) label(g, "rift valley", mid, tp + drop + 16);
        label(g, "faults", mid - rw - 18, tp + coTh * 0.7, "#fff", "right");
        arrow(g, W * 0.2, H * 0.47, -1); arrow(g, W * 0.8, H * 0.47, 1);
      }
    } else if (r.boundary === "convergent") {
      if (r.a === "continental" && r.b === "continental") {
        const tp = coTop, mh = t * H * 0.2, mw = W * 0.18 + t * W * 0.08, root = t * H * 0.12;
        plateRect(0, mid, "continental"); plateRect(mid, W, "continental");
        // mountain root
        g.fillStyle = COL.continental; g.beginPath(); g.ellipse(mid, tp + coTh, mw * 0.8, Math.max(1, root), 0, 0, Math.PI); g.fill();
        // jagged mountains with folded layers
        g.fillStyle = "#8b6b4a"; g.beginPath(); g.moveTo(mid - mw, tp);
        const peaks = 7; for (let i = 1; i < peaks * 2; i++) { const x = mid - mw + (2 * mw) * i / (peaks * 2), hh = (i % 2 ? 1 : 0.55) * mh * (1 - Math.abs(i - peaks) / (peaks + 1)); g.lineTo(x, tp - hh); }
        g.lineTo(mid + mw, tp); g.closePath(); g.fill();
        if (mh > 25) { g.fillStyle = "#f8fafc"; g.beginPath(); g.moveTo(mid - 12, tp - mh * 0.75); g.lineTo(mid, tp - mh * 0.88); g.lineTo(mid + 12, tp - mh * 0.75); g.fill(); }
        g.strokeStyle = "rgba(60,40,25,.6)"; for (let k = 1; k <= 3; k++) { g.beginPath(); for (let x = -mw; x <= mw; x += 6) { const y = tp + coTh * k / 4 - (mh * 0.4 + root * 0.3) * Math.cos(x / mw * Math.PI / 2) * 0.6 + Math.sin(x / 10) * t * 4; x === -mw ? g.moveTo(mid + x, y) : g.lineTo(mid + x, y); } g.stroke(); }
        if (t > 0.15) label(g, "folded mountains", mid, Math.max(14, tp - mh - 8));
        arrow(g, W * 0.15, H * 0.47, 1); arrow(g, W * 0.85, H * 0.47, -1);
      } else {
        const mirror = r.subducts === "B";
        const sinkType = "oceanic", overType = mirror ? r.a : r.b;
        g.save(); if (mirror) { g.translate(W, 0); g.scale(-1, 1); }
        const tpS = top(sinkType), cyS = tpS + (ocTh + lith) / 2;
        const len = W * (0.18 + 0.32 * t);
        const pts = []; let x = 0, y = cyS; for (; x < mid - 4; x += 8) pts.push([x, y]);
        let head = 0, s = 0; while (s < len) { head = Math.min(0.62, s / 80 * 0.62); x += 6 * Math.cos(head); y += 6 * Math.sin(head); s += 6; pts.push([x, y]); }
        ribbon(g, pts, (ocTh + lith) / 2, (ocTh + lith) / 2, COL.lith);
        ribbon(g, pts, (ocTh + lith) / 2, (ocTh + lith) / 2 - ocTh, COL.oceanic);
        // overriding plate, edge sloping down to the trench
        const ot = top(overType), oth = th(overType);
        g.fillStyle = COL.lith; g.fillRect(mid + 18, ot + oth, W - mid, lith);
        g.fillStyle = COL[overType]; g.beginPath(); g.moveTo(mid + 4, tpS + 6); g.lineTo(mid + 30, ot); g.lineTo(W, ot); g.lineTo(W, ot + oth); g.lineTo(mid + 20, ot + oth + lith * 0.5); g.closePath(); g.fill();
        // quakes along the slab (shallow near trench, deep further down)
        const nq = ctx.lowEnd ? 4 : 8; for (let i = 1; i <= nq; i++) { const p = pts[Math.min(pts.length - 1, Math.floor(pts.length * (0.55 + 0.45 * i / nq)))]; if (((S.phase * 3 + i * 0.37) % 1) < 0.25) { g.fillStyle = "#fde047"; g.beginPath(); g.arc(p[0], p[1] - (ocTh + lith) / 2, 3.5, 0, Math.PI * 2); g.fill(); } }
        // melting above the slab and magma rising to the volcano
        const vx = mid + W * (overType === "oceanic" ? 0.14 : 0.2);
        const pDeep = pts.find((p) => p[0] >= vx) || pts[pts.length - 1];
        const meltOn = pDeep[0] >= vx - 2 && t > 0.15;
        if (meltOn) {
          g.fillStyle = COL.magma; g.beginPath(); g.ellipse(vx, pDeep[1] - (ocTh + lith) / 2 - 6, 12, 7, 0, 0, Math.PI * 2); g.fill();
          for (let k = 0; k < 5; k++) { const f = ((S.phase * 0.5 + k / 5) % 1), yy = pDeep[1] - (ocTh + lith) / 2 - 6 - f * (pDeep[1] - (ocTh + lith) / 2 - ot); g.beginPath(); g.arc(vx + Math.sin(k * 2 + f * 6) * 3, yy, 3, 0, Math.PI * 2); g.fill(); }
          volcano(g, vx, ot, Math.min(1, (t - 0.15) / 0.6) * (overType === "oceanic" ? H * 0.2 : H * 0.14), W * 0.06);
        }
        g.restore();
        const X = (xx) => (mirror ? W - xx : xx);
        label(g, "trench", X(mid + 8), tpS - 4);
        label(g, "sinking (subducting) plate", X(mid + W * 0.12), Math.min(H - 26, H * 0.66 + t * H * 0.2));
        if (meltOn) label(g, overType === "oceanic" ? (t > 0.55 ? "volcanic island arc" : "volcano growing on the seafloor") : "volcanic mountains", X(vx), Math.max(14, ot - (overType === "oceanic" ? H * 0.2 : H * 0.14) * Math.min(1, (t - 0.15) / 0.6) - 16));
        if (meltOn) label(g, "melting", X(vx + 26), pDeep[1] - (ocTh + lith) / 2 - 4, "#fff", mirror ? "right" : "left");
        arrow(g, X(W * 0.15), H * 0.47, mirror ? -1 : 1); arrow(g, X(W * 0.88), H * 0.47 + 14, mirror ? 1 : -1);
      }
    }
    label(g, `Plate A: ${S.a}`, 8, H - 10, "#fff", "left"); label(g, `Plate B: ${S.b}`, W - 8, H - 10, "#fff", "right");
    label(g, "sea level", W - 8, sea - 4, "#0b3a66", "right");
  }
  function drawTransform(g, W, H, r, t) {
    const mid = H / 2, off = t * W * 0.22;
    g.fillStyle = S.a === "oceanic" ? "#3b6ea8" : "#9bbf6b"; g.fillRect(0, 0, W, mid);
    g.fillStyle = S.b === "oceanic" ? "#2f5f96" : "#86ad58"; g.fillRect(0, mid, W, H - mid);
    // fault line
    g.strokeStyle = "#3b2a1e"; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W; x += 10) { const y = mid + Math.sin(x / 23) * 2; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    // a road (or seafloor ridge segment) crossing the fault, offset over time
    const rx = W * 0.5;
    g.strokeStyle = S.a === "oceanic" || S.b === "oceanic" ? "#ff7a45" : "#374151"; g.lineWidth = 12;
    g.beginPath(); g.moveTo(rx - off / 2, 0); g.lineTo(rx - off / 2, mid); g.stroke();
    g.beginPath(); g.moveTo(rx + off / 2, mid); g.lineTo(rx + off / 2, H); g.stroke();
    if (!(S.a === "oceanic" || S.b === "oceanic")) { g.strokeStyle = "#facc15"; g.lineWidth = 2; g.setLineDash([8, 8]); g.beginPath(); g.moveTo(rx - off / 2, 0); g.lineTo(rx - off / 2, mid); g.moveTo(rx + off / 2, mid); g.lineTo(rx + off / 2, H); g.stroke(); g.setLineDash([]); }
    g.lineWidth = 1;
    // trees / houses as markers
    for (let i = 0; i < 6; i++) { const x = ((i * W / 6 + 30) - off / 2 + W) % W, x2 = ((i * W / 6 + 70) + off / 2) % W; g.fillStyle = "rgba(20,60,20,.5)"; g.beginPath(); g.arc(x, mid * 0.45, 7, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x2, mid + (H - mid) * 0.55, 7, 0, Math.PI * 2); g.fill(); }
    if (S.flash > 0) { g.fillStyle = `rgba(253,224,71,${S.flash})`; const fx = W * (0.2 + ((S.phase * 0.37) % 0.6)); g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, rr = k % 2 ? 8 : 20; g.lineTo(fx + rr * Math.cos(a), mid + rr * Math.sin(a)); } g.fill(); label(g, "earthquake!", fx, mid - 24, "#fff"); }
    arrow(g, W * 0.18, mid * 0.75, -1); arrow(g, W * 0.82, mid + (H - mid) * 0.3, 1);
    label(g, "Map view (looking down): plates slide past each other", 8, 18, "#fff", "left");
    label(g, r.a === "continental" && r.b === "continental" ? "road offset by the fault" : "ridge segment offset by the fault", W - 8, H - 12, "#fff", "right");
  }
  let nextQuake = 0.2;
  const loop = makeLoop((dt) => {
    S.phase += dt;
    if (S.playing && S.t < 1) { S.t = Math.min(1, S.t + dt * 0.08); tSl.set(S.t); updateInfoMaybe(); }
    if (S.boundary === "transform") { if (S.t >= nextQuake) { S.flash = 1; nextQuake = S.t + 0.15; } S.flash = Math.max(0, S.flash - dt * 1.5); }
    if (S.t >= 1 && S.playing) { S.playing = false; syncPlay(); changed(); }
    draw();
    if (!S.playing && S.flash <= 0) loop.stop();
  });
  let lastInfo = 0; function updateInfoMaybe() { if (S.t - lastInfo > 0.1 || S.t >= 1) { lastInfo = S.t; changed(); } }
  cv.draw = draw;
  updateInfo(); updateQuake(); draw();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const r = R(); return { boundary: S.boundary, a: S.a, b: S.b, t: S.t, name: r.name, volcanoes: r.volcanoes, mountains: r.mountains, trench: r.trench, rift: r.rift, ridge: r.ridge, islandArc: r.islandArc, m1: S.m1, m2: S.m2, dM: Math.abs(S.m2 - S.m1) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => mc(r, "An oceanic plate collides with a continental plate. What happens?", "The oceanic plate sinks under the continent, making a trench and volcanoes",
      ["The continental plate sinks under the ocean plate", "Both plates crumple into tall mountains with no volcanoes", "The plates pull apart and make a rift valley"],
      ["Which kind of crust is denser (heavier for its size)?", "Oceanic crust is made of dense basalt; continental crust is lighter granite."], ["Oceanic crust is denser, so it subducts under the continent. That makes a deep trench, and melting above the sinking plate feeds volcanoes (like the Andes)."], { a: "oceanic", b: "continental" }),
    () => { const cases = [["divergent", "oceanic", "oceanic"], ["divergent", "continental", "continental"], ["convergent", "oceanic", "oceanic"], ["convergent", "continental", "continental"], ["transform", "continental", "continental"]];
      const c = r.pick(cases), res = result(...c), names = cases.map((k) => result(...k).name);
      return mc(r, `What forms at a **${c[0]}** boundary between two **${c[1]}** plates?`, res.name, r.shuffle(names.filter((n) => n !== res.name)),
        [c[0] === "divergent" ? "Divergent: the plates move apart." : c[0] === "convergent" ? "Convergent: the plates push together." : "Transform: the plates slide sideways.", `Think about whether ${c[1]} crust can sink.`], [`${res.name}: ${res.text}`], { boundary: c[0], type: c[1] }); },
    () => { const d = r.int(1, 3), ans = 10 ** d, lo = r.int(3, 5);
      return { q: `How many times bigger is the shaking (wave height on a seismograph) of a magnitude ${lo + d} earthquake than a magnitude ${lo} earthquake?`, a: { kind: "num", value: ans, tol: 0.01 }, data: { lo, hi: lo + d },
        hints: ["Each step up in magnitude means 10 times the wave height.", `There are ${d} steps.`], steps: [`$10^{${d}} = ${ans}$ times bigger.`] }; },
    () => { const lo = r.int(3, 6);
      return { q: `About how many times more energy does a magnitude ${lo + 2} earthquake release than a magnitude ${lo} one?`, a: { kind: "num", value: 1000, tol: 25 }, data: { lo, hi: lo + 2 },
        hints: ["Each magnitude step releases about 32 times more energy.", "Two steps: $32 \\times 32$, or exactly $10^{1.5 \\times 2}$."], steps: ["$10^{1.5 \\times 2} = 10^{3} = 1000$ (and $32^2 = 1024$, about the same)."] }; },
    () => mc(r, "Along a **transform** boundary such as the San Andreas Fault, crust is…", "neither created nor destroyed, but there are many earthquakes",
      ["created, building a mid-ocean ridge", "destroyed, sinking into a trench", "piled up into tall volcanoes"],
      ["The plates slide sideways past each other.", "Nothing pulls apart and nothing sinks."], ["At a transform boundary the plates slide past each other, so crust is neither made nor destroyed; locked sections slip suddenly, causing earthquakes."], { boundary: "transform" }),
    () => mc(r, "Why are there almost no volcanoes where two continents collide (like the Himalayas)?", "Neither continent sinks deep enough to melt, so the crust just crumples upward",
      ["The mountains are too cold for volcanoes", "The ocean puts out any magma", "Continents are made of ice deep down"],
      ["Volcanoes at convergent boundaries need a sinking plate.", "Continental crust is light and buoyant."], ["Volcanoes at convergent boundaries come from melting above a sinking oceanic plate. Two buoyant continents don't subduct, so instead the crust folds and thickens into high mountains."], { boundary: "collision" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Plate boundaries & earthquakes", area: "science", category: "earth",
  grades: ["4", "5", "6", "7", "8", "9", "10"], icon: "🌋",
  desc: "Push, pull or slide two plates and watch ridges, rift valleys, trenches, volcanoes and mountains form.",
  lesson: `# Moving plates

Earth's outer shell is broken into large **plates** that ride on hot, slowly flowing rock in the mantle. They move only a few centimetres a year, but over millions of years that builds whole mountain ranges and oceans.

There are two kinds of crust. **Oceanic** crust is thin and dense (basalt). **Continental** crust is thick and lighter (mostly granite), so it floats higher.

- **Divergent** boundaries pull apart: magma rises to fill the gap, making mid-ocean ridges under the sea or rift valleys on land.
- **Convergent** boundaries push together: a dense oceanic plate sinks (**subducts**) into a trench and feeds volcanoes; two continents crumple into huge mountains.
- **Transform** boundaries slide sideways: no crust is made or lost, but they cause many earthquakes.

**Earthquake magnitude** is logarithmic: one step up means about **10×** the shaking and about **32×** the energy. Two steps is about 1000× the energy!

Choose plate types, press Play, and compare the results.`,
  mount,
  challenges: [
    { text: "Make a **volcano** at a **convergent** boundary.", check: (s) => s.boundary === "convergent" && s.volcanoes && s.t >= 0.6, hint: "Convergent with at least one oceanic plate, then let time run past 6 million years." },
    { text: "Make a **rift valley**.", check: (s) => s.boundary === "divergent" && s.rift && s.t >= 0.5, hint: "Pull apart two continental plates." },
    { text: "Build the **highest, folded mountains** (like the Himalayas).", check: (s) => s.boundary === "convergent" && s.a === "continental" && s.b === "continental" && s.t >= 0.8, hint: "Push two continents together and let it run." },
    { text: "Make a deep **trench** with a chain of **volcanic islands**.", check: (s) => s.islandArc && s.t >= 0.6, hint: "Convergent boundary, both plates oceanic." },
    { text: "Compare an **M 5** and an **M 7** earthquake. How much more energy?", check: (s) => Math.abs(Math.min(s.m1, s.m2) - 5) < 0.05 && Math.abs(Math.max(s.m1, s.m2) - 7) < 0.05, hint: "Set one slider to 5.0 and the other to 7.0. Two steps ≈ 1000× the energy." },
  ],
  quiz,
};
