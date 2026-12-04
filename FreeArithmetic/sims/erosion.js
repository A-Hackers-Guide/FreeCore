// Stream table: a river winds across a floodplain to the sea. Slope, water flow and sediment size set
// the water speed; fast water on outer bends cuts the bank, slow water on inner bends drops sediment,
// meanders grow and cut off into oxbow lakes, and a delta builds where the river slows in the sea.
const ID = "erosion";
const P = "sim-erosion-";

/* ------------------------------------------------------------------ model (pure) */
// Simplified, rounded speeds (cm/s) in the spirit of a Hjulström-style diagram. Real values depend on
// water depth, grain shape and packing; these are teaching numbers, not measurements.
const SIZES = [
  { id: "clay", name: "Clay", mm: 0.002, erode: 60, settle: 0.2, col: "#b45309" },
  { id: "silt", name: "Silt", mm: 0.03, erode: 30, settle: 2, col: "#a16207" },
  { id: "sand", name: "Sand", mm: 0.5, erode: 20, settle: 8, col: "#eab308" },
  { id: "gravel", name: "Gravel", mm: 10, erode: 120, settle: 70, col: "#78716c" },
];
const sizeById = (id) => SIZES.find((s) => s.id === id);
// Where the water is: speed multipliers compared with the middle of a straight stretch.
const PLACES = { main: 1, outer: 1.4, inner: 0.3, mouth: 0.08 };
const PLACE_NAMES = { main: "Main channel", outer: "Outer bend", inner: "Inner bend", mouth: "River mouth (sea)" };
// Water speed (cm/s) from slope (%) and flow (relative discharge 1-10): steeper and fuller = faster.
const velocity = (slope, flow) => 12 * Math.sqrt(Math.max(0, slope)) * Math.cbrt(Math.max(0, flow));
// What happens to a grain size at a water speed: picked up from the bed, kept moving, or dropped.
function grainState(sizeId, v) { const s = sizeById(sizeId); return v >= s.erode ? "eroded" : v < s.settle ? "deposited" : "carried"; }
// Transport capacity (relative): the amount a stream can carry rises steeply with speed (~ v³).
const capacity = (v) => Math.pow(Math.max(0, v) / 10, 3);
// As water slows down, the biggest grains drop out first.
const depositionOrder = () => [...SIZES].sort((a, b) => b.settle - a.settle).map((s) => s.id);
// Of the sizes that are moving at speed v0, which is dropped first as the water slows to v1?
function firstDeposited(v0, v1) {
  const moving = SIZES.filter((s) => v0 >= s.settle).sort((a, b) => b.settle - a.settle);
  const dropped = moving.find((s) => v1 < s.settle);
  return dropped ? dropped.id : null;
}
// Every grain size at every place for a given main-channel speed.
function placeStates(v) { const o = {}; for (const p in PLACES) { o[p] = {}; for (const s of SIZES) o[p][s.id] = grainState(s.id, v * PLACES[p]); } return o; }

// ---- meander geometry (model units: floodplain 100 wide, sea starts at y = SEA)
const SEA = 62, SP = 1.6, XMIN = 4, XMAX = 96;
function resample(pts, sp = SP) {
  const out = [pts[0].slice()]; let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; const seg = Math.hypot(bx - ax, by - ay); if (!seg) continue; let t0 = 0;
    while (carry + seg * (1 - t0) >= sp) { const t = t0 + (sp - carry) / seg; out.push([ax + (bx - ax) * t, ay + (by - ay) * t]); t0 = t; carry = 0; }
    carry += seg * (1 - t0);
  }
  const last = pts[pts.length - 1], pl = out[out.length - 1];
  if (out.length > 1 && Math.hypot(last[0] - pl[0], last[1] - pl[1]) < sp * 0.5) out[out.length - 1] = last.slice(); else out.push(last.slice());
  return out;
}
// Signed curvature at each point (turning angle per unit length; + = turning toward the left normal).
function curvatures(pts) {
  const k = new Array(pts.length).fill(0);
  for (let i = 1; i < pts.length - 1; i++) {
    const ax = pts[i][0] - pts[i - 1][0], ay = pts[i][1] - pts[i - 1][1], bx = pts[i + 1][0] - pts[i][0], by = pts[i + 1][1] - pts[i][1];
    k[i] = Math.atan2(ax * by - ay * bx, ax * bx + ay * by) / (((Math.hypot(ax, ay) + Math.hypot(bx, by)) / 2) || 1);
  }
  return k;
}
// Upstream-weighted curvature: the fastest water reaches the outer bank a little downstream of the bend apex.
function laggedCurvature(pts) {
  const k = curvatures(pts), n = pts.length, ks = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { let s = 0, w = 0; for (let j = 0; j < 8 && i - j >= 0; j++) { const wj = Math.exp(-j / 2.5); s += wj * k[i - j]; w += wj; } ks[i] = s / w; }
  return ks;
}
// One step of bank migration: each point moves AWAY from its centre of curvature (outer bank erodes,
// inner bank builds a point bar), by an amount proportional to the (lagged) curvature and the rate.
function migrateStep(pts, rate, smooth = 0.03) {
  const n = pts.length, ks = laggedCurvature(pts), out = pts.map((p) => p.slice());
  for (let i = 1; i < n - 1; i++) {
    let tx = pts[i + 1][0] - pts[i - 1][0], ty = pts[i + 1][1] - pts[i - 1][1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    out[i][0] -= rate * ks[i] * -ty; out[i][1] -= rate * ks[i] * tx;
    out[i][0] = Math.min(XMAX, Math.max(XMIN, out[i][0])); out[i][1] = Math.min(SEA - 1, Math.max(1, out[i][1]));
  }
  const sm = out.map((p) => p.slice());
  for (let i = 1; i < n - 1; i++) for (let a = 0; a < 2; a++) sm[i][a] = out[i][a] * (1 - 2 * smooth) + (out[i - 1][a] + out[i + 1][a]) * smooth;
  return resample(sm);
}
// Two parts of the channel far apart along the river but almost touching across the neck -> cut-off.
function findCutoff(pts, minDist = 2.2, minGap = 14) {
  for (let i = 0; i < pts.length; i++) for (let j = i + minGap; j < pts.length; j++) if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < minDist) return { i, j };
  return null;
}
function applyCutoff(pts, c) { return { pts: resample([...pts.slice(0, c.i + 1), ...pts.slice(c.j)]), oxbow: pts.slice(c.i, c.j + 1).map((p) => p.slice()) }; }
const pathLength = (pts) => pts.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
const sinuosity = (pts) => pathLength(pts) / (Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]) || 1);
function startRiver(seed = 1) {
  const a = 1.2 + (seed % 5) * 0.08, ph = seed * 0.7, pts = [];
  for (let y = 0; y < SEA; y += SP) pts.push([50 + a * Math.sin(y / 2.6 + ph) + 0.6 * Math.sin(y * 0.9 + 1 + ph), y]);
  pts[0] = [50, 0]; pts.push([50, SEA]);
  return resample(pts);
}
// Bank migration rate: faster water and an outer bank made of easily eroded material = faster change.
function bankRate(v, sizeId) { return 0.25 * (v / 33) * (grainState(sizeId, v * PLACES.outer) === "eroded" ? 1 : 0.2); }
// Sediment reaching the sea per step (relative): what the main channel carries, dropped at the mouth.
function deltaSupply(v, sizeId) { return capacity(v) * (grainState(sizeId, v) === "deposited" ? 0.05 : 1) * 0.004; }

export const model = {
  SIZES, PLACES, SEA, velocity, grainState, capacity, depositionOrder, firstDeposited, placeStates,
  resample, curvatures, laggedCurvature, migrateStep, findCutoff, applyCutoff, pathLength, sinuosity, startRiver, bankRate, deltaSupply,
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
  const s = { c, g: c.getContext("2d"), w: 0, h: 0, draw: null, ro: null, pend: 0 };
  s.fit = () => {
    const w = Math.round(c.clientWidth || parent.clientWidth || 320); if (!w) return;
    const hh = Math.round(heightFor(w)); const d = Math.min(window.devicePixelRatio || 1, 2.5);
    if (w === s.w && hh === s.h && c.width === Math.round(w * d)) return;
    s.w = w; s.h = hh; c.style.height = hh + "px"; c.width = Math.round(w * d); c.height = Math.round(hh * d);
    if (s.g) s.g.setTransform(d, 0, 0, d, 0, 0);
    if (s.draw) s.draw();
  };
  // refit only when the width changes, one frame later (avoids ResizeObserver feedback loops)
  if (typeof ResizeObserver !== "undefined") { s.ro = new ResizeObserver(() => { if (Math.round(c.clientWidth || parent.clientWidth) !== s.w && !s.pend) { s.pend = requestAnimationFrame(() => { s.pend = 0; s.fit(); }); } }); s.ro.observe(parent); }
  s.fit();
  s.destroy = () => { if (s.ro) s.ro.disconnect(); if (s.pend) cancelAnimationFrame(s.pend); s.pend = 0; };
  // pointer position in CSS pixels
  s.pt = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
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
function toggle(label, value, onchange) {
  const b = h("button", { type: "button", class: P + "btn", "aria-pressed": String(!!value), onclick: () => { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); onchange(v); } }, label);
  return { el: b, set: (v) => b.setAttribute("aria-pressed", String(!!v)) };
}
function fill(el, ...kids) { el.replaceChildren(...kids.flat().filter((k) => k != null && k !== false)); }
function stat(label) { const b = h("b", null, "–"); return { el: h("div", { class: P + "stat" }, h("span", null, label), b), set: (t) => { b.textContent = t; } }; }
function label(g, t, x, y, color = "#fff", align = "center", size = 12) { g.font = `${size}px system-ui, sans-serif`; g.textAlign = align; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.55)"; g.strokeText(t, x, y); g.fillStyle = color; g.fillText(t, x, y); g.lineWidth = 1; }
const BASE_CSS = `
.${P}wrap{display:grid;gap:12px;color:var(--text);max-width:1200px;margin:0 auto;min-width:0}
.${P}stage{position:relative;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;min-width:0}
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
.${P}btn:disabled{opacity:.5;cursor:default}
.${P}btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:#fff}
.${P}btn:focus-visible,.${P}wrap input:focus-visible,.${P}wrap canvas:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}read{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:8px}
.${P}stat{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
.${P}stat span{display:block;font-size:.75rem;color:var(--muted)}
.${P}stat b{font-size:1.02rem;font-variant-numeric:tabular-nums}
.${P}card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 14px;line-height:1.45;min-width:0}
.${P}card h3{margin:0 0 4px;font-size:1.05rem}
.${P}card p{margin:4px 0}
.${P}note{font-size:.82rem;color:var(--muted);margin:0}
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr)}}
@media (min-width:1500px){.${P}wrap{font-size:1.08rem}}
`;
function mc(r, q, right, wrongs, hints, steps, data) {
  const opts = [right]; for (const w of wrongs) if (!opts.includes(w) && opts.length < 4) opts.push(w);
  const order = r.shuffle(opts.map((_, i) => i));
  return { q, a: { kind: "choice", index: order.indexOf(0) }, choices: order.map((i) => opts[i]), hints, steps, data };
}
function orderProb(r, q, items, hints, steps, data) {
  // items are in the correct order; choices are shuffled; a.order lists choice indices in correct order
  let idx = items.map((_, i) => i);
  for (let k = 0; k < 5; k++) { r.shuffle(idx); if (idx.some((v, i) => v !== i)) break; }
  const choices = idx.map((i) => items[i]);
  return { q, a: { kind: "order", order: items.map((_, i) => idx.indexOf(i)) }, choices, hints, steps, data };
}
const fmt = (n, d = 2) => (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString("en-US") : (+n.toFixed(d)).toString());
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/* ------------------------------------------------------------------ simulation */
const CSS = BASE_CSS + `
.${P}tbl{width:100%;border-collapse:collapse;font-size:.85rem}
.${P}tbl th,.${P}tbl td{border:1px solid var(--line);padding:4px 6px;text-align:center}
.${P}tbl th{background:var(--panel-2);font-weight:600}
.${P}chip{display:inline-block;padding:1px 6px;border-radius:999px;font-size:.78rem;font-weight:600}
.${P}eroded{background:#fecaca;color:#7f1d1d}.${P}carried{background:#bfdbfe;color:#1e3a8a}.${P}deposited{background:#fde68a;color:#713f12}
.${P}scroll{overflow-x:auto}
`;
const STATE_TXT = { eroded: "picked up", carried: "carried", deposited: "dropped" };

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { slope: 3, flow: 4, size: "sand", years: 0, playing: false, seed: 1, cutoffs: 0, delta: 0, pts: startRiver(1), oxbows: [], phase: 0 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const V = () => velocity(S.slope, S.flow);
  const NP = ctx.lowEnd ? 40 : 110;
  const grains = Array.from({ length: NP }, (_, i) => ({ s: (i * 0.618) % 1, off: ((i * 0.37) % 1) - 0.5 }));

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const cv = makeCanvas(stage, (w) => clamp(w * 0.72, 250, 600), "Top view of a river winding across a floodplain into the sea");
  const read = h("div", { class: P + "read" });
  const st = { v: stat("Water speed (main channel)"), cap: stat("Carrying capacity"), sin: stat("Sinuosity (bendiness)"), ox: stat("Oxbow lakes"), del: stat("Delta size"), yr: stat("Time") };
  read.append(...Object.values(st).map((x) => x.el));
  const tbl = h("div", { class: P + "card " + P + "scroll", "aria-live": "polite" });

  const slopeSl = slider("Slope of the land", 1, 10, 0.5, S.slope, (v) => v.toFixed(1) + " %", (v) => { S.slope = v; refresh(); changed(); });
  const flowSl = slider("Water flow", 1, 10, 0.5, S.flow, (v) => (v <= 2 ? "trickle " : v >= 8 ? "flood " : "") + v.toFixed(1), (v) => { S.flow = v; refresh(); changed(); });
  const sizeSeg = seg("Bank & bed sediment", SIZES.map((s) => ({ v: s.id, t: s.name })), S.size, (v) => { S.size = v; refresh(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Run 50 years" : "Run", () => {
    if (ctx.reducedMotion) { for (let i = 0; i < 60; i++) evolve(); refresh(); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Run"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const resetBtn = btn("New river", () => { S.seed++; S.pts = startRiver(S.seed); S.oxbows = []; S.cutoffs = 0; S.delta = 0; S.years = 0; refresh(); changed(); });

  wrap.append(h("div", { class: P + "cols" }, stage, info), h("div", { class: P + "btns" }, playBtn, resetBtn), read,
    h("div", { class: P + "controls" }, slopeSl.el, flowSl.el, sizeSeg.el), tbl,
    h("p", { class: P + "note" }, "Simplified model: one speed for each place, rounded threshold speeds, and a river that changes centuries in seconds. Real rivers also depend on depth, floods, plants on the banks and much more."));
  root.append(wrap);

  function evolve() {
    const v = V(), rate = S.pts.length > 260 ? 0 : bankRate(v, S.size);
    S.pts = migrateStep(S.pts, rate);
    const c = findCutoff(S.pts);
    if (c) { const r = applyCutoff(S.pts, c); S.pts = r.pts; S.oxbows.push(r.oxbow); if (S.oxbows.length > 6) S.oxbows.shift(); S.cutoffs++; }
    S.delta = Math.min(400, S.delta + deltaSupply(v, S.size));
    S.years += 0.8;
  }
  function refresh() {
    const v = V(), sin = sinuosity(S.pts);
    st.v.set(v.toFixed(0) + " cm/s"); st.cap.set(capacity(v).toFixed(1) + " units"); st.sin.set(sin.toFixed(2)); st.ox.set(String(S.cutoffs)); st.del.set(S.delta.toFixed(0) + " units"); st.yr.set(Math.round(S.years) + " years");
    const ps = placeStates(v);
    fill(tbl, h("table", { class: P + "tbl" }, h("caption", { class: P + "lab" }, `What each grain size does at ${v.toFixed(0)} cm/s (and at the faster/slower places)`),
      h("thead", null, h("tr", null, h("th", null, "Place (speed)"), SIZES.map((s) => h("th", null, s.name)))),
      h("tbody", null, Object.keys(PLACES).map((p) => h("tr", null, h("th", null, `${PLACE_NAMES[p]} (${(v * PLACES[p]).toFixed(v * PLACES[p] < 10 ? 1 : 0)})`),
        SIZES.map((s) => h("td", null, h("span", { class: P + "chip " + P + ps[p][s.id] }, STATE_TXT[ps[p][s.id]]))))))));
    const o = ps.outer[S.size], inn = ps.inner[S.size], m = ps.mouth[S.size];
    const sz = sizeById(S.size).name.toLowerCase();
    fill(info, h("h3", null, "What is the river doing?"),
      h("p", null, `Outer bends: water is fastest, so ${sz} is ${STATE_TXT[o]}${o === "eroded" ? ": the bank is cut back into a steep river cliff." : o === "carried" ? ", but the bank is not being cut much." : "."}`),
      h("p", null, `Inner bends: water is slowest, so ${sz} is ${STATE_TXT[inn]}${inn === "deposited" ? ", building a gently sloping point bar (beach)." : "."}`),
      h("p", null, `At the mouth the river slows right down in the sea and drops its load: ${m === "deposited" ? `the ${sz} settles out and the delta grows.` : `${sz} keeps drifting out to sea.`}`),
      h("p", { class: P + "note" }, `Grains drop in this order as the water slows: ${depositionOrder().join(" → ")}.`));
    draw();
  }

  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W || !g) return;
    const sc = Math.min(W / 100, H / 75), ox = (W - 100 * sc) / 2, oy = (H - 75 * sc) / 2;
    const X = (x) => ox + x * sc, Y = (y) => oy + y * sc, v = V(), ps = placeStates(v);
    g.clearRect(0, 0, W, H);
    g.fillStyle = "#9ccc83"; g.fillRect(X(0), Y(0), 100 * sc, 75 * sc);
    // contour-ish hint of slope
    g.strokeStyle = "rgba(40,80,30,.18)"; for (let y = 6; y < SEA; y += 12 - S.slope * 0.6) { g.beginPath(); g.moveTo(X(0), Y(y)); g.lineTo(X(100), Y(y)); g.stroke(); }
    // sea and delta fan
    g.fillStyle = "#4f9fe0"; g.fillRect(X(0), Y(SEA), 100 * sc, (75 - SEA) * sc);
    const mouth = S.pts[S.pts.length - 1], dr = Math.sqrt(S.delta) * 0.9;
    if (dr > 0.3) {
      const col = sizeById(S.size).col;
      g.fillStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(X(mouth[0]), Y(SEA), dr * 1.6 * sc, dr * sc, 0, 0, Math.PI); g.fill(); g.globalAlpha = 1;
      g.fillStyle = "#c9b27a"; g.beginPath(); g.ellipse(X(mouth[0]), Y(SEA), dr * 1.2 * sc, dr * 0.7 * sc, 0, 0, Math.PI); g.fill();
      g.strokeStyle = "#4f9fe0"; g.lineWidth = Math.max(1, sc * 0.6);
      for (const a of [-0.9, -0.3, 0.35, 0.95]) { g.beginPath(); g.moveTo(X(mouth[0]), Y(SEA)); g.quadraticCurveTo(X(mouth[0] + a * dr * 0.5), Y(SEA + dr * 0.4), X(mouth[0] + a * dr * 1.15), Y(SEA + dr * 0.75)); g.stroke(); }
      g.lineWidth = 1;
      if (dr > 4) label(g, "delta", X(mouth[0] + dr * 1.3 + 4), Y(SEA + dr * 0.4), "#fff", "left");
    }
    // oxbow lakes
    g.strokeStyle = "#7cc0f0"; g.lineCap = "round"; g.lineWidth = Math.max(2, sc * 1.6);
    for (const o of S.oxbows) { g.beginPath(); o.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); }
    // point bars (inner) and cut banks (outer)
    const ks = laggedCurvature(S.pts), wid = (1.2 + S.flow * 0.22);
    for (let i = 1; i < S.pts.length - 1; i++) {
      const k = ks[i]; if (Math.abs(k) < 0.06) continue;
      let tx = S.pts[i + 1][0] - S.pts[i - 1][0], ty = S.pts[i + 1][1] - S.pts[i - 1][1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      const s = Math.sign(k), nx = -ty * s, ny = tx * s; // toward the centre of the bend (inner side)
      const p = S.pts[i], a = Math.min(1, Math.abs(k) * 4);
      if (ps.inner[S.size] === "deposited") { g.fillStyle = `rgba(234,208,140,${0.5 + a * 0.5})`; g.beginPath(); g.arc(X(p[0] + nx * wid * 1.1), Y(p[1] + ny * wid * 1.1), sc * wid * 0.8 * a + 1, 0, Math.PI * 2); g.fill(); }
      if (ps.outer[S.size] === "eroded") { g.fillStyle = `rgba(110,62,30,${0.4 + a * 0.6})`; g.beginPath(); g.arc(X(p[0] - nx * wid * 0.9), Y(p[1] - ny * wid * 0.9), sc * 0.55 + 0.8, 0, Math.PI * 2); g.fill(); }
    }
    // the river
    g.strokeStyle = "#2f7fd1"; g.lineWidth = Math.max(3, sc * wid * 1.2); g.lineJoin = "round";
    g.beginPath(); S.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke();
    g.lineWidth = 1; g.lineCap = "butt";
    // moving grains
    const col = sizeById(S.size).col, cum = [0];
    for (let i = 1; i < S.pts.length; i++) cum.push(cum[i - 1] + Math.hypot(S.pts[i][0] - S.pts[i - 1][0], S.pts[i][1] - S.pts[i - 1][1]));
    const tot = cum[cum.length - 1] || 1;
    if (ps.main[S.size] !== "deposited") {
      g.fillStyle = col;
      for (const gr of grains) {
        const d = gr.s * tot; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
        const a = S.pts[i - 1], b = S.pts[i], t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
        const x = a[0] + tx * t - (ty / L) * gr.off * wid, y = a[1] + ty * t + (tx / L) * gr.off * wid;
        g.beginPath(); g.arc(X(x), Y(y), S.size === "gravel" ? 2.6 : S.size === "sand" ? 1.8 : 1.3, 0, Math.PI * 2); g.fill();
      }
    }
    label(g, "source (upland)", X(50), Y(0) + 14);
    label(g, "sea", X(8), Y(70), "#fff", "left");
  }

  const loop = makeLoop((dt) => {
    S.phase += dt;
    const v = V();
    for (const gr of grains) gr.s = (gr.s + dt * v * 0.0009 * (0.7 + Math.abs(gr.off))) % 1;
    if (S.playing) { S.acc = (S.acc || 0) + dt * 30; let n = 0; while (S.acc >= 1 && n < 4) { evolve(); S.acc -= 1; n++; } if (S.acc > 4) S.acc = 0; S.tick = (S.tick || 0) + dt; if (S.tick > 0.4) { S.tick = 0; refresh(); changed(); return; } }
    draw();
    if (!S.playing) loop.stop();
  });
  cv.draw = draw;
  refresh();
  return {
    destroy() { loop.destroy(); cv.destroy(); wrap.remove(); },
    state() { const v = V(); return { slope: S.slope, flow: S.flow, size: S.size, v, capacity: capacity(v), sinuosity: sinuosity(S.pts), cutoffs: S.cutoffs, deltaArea: S.delta, years: S.years, places: placeStates(v) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => mc(r, "On a river bend, where is the bank worn away (eroded) fastest?", "On the outside of the bend, where the water flows fastest",
      ["On the inside of the bend, where the water is slowest", "Equally on both sides of the bend", "Only at the river mouth"],
      ["Water swings toward the outside of a curve.", "Faster water has more energy to pick up and carry grains."], ["Water is flung toward the outer bank, so it flows fastest and deepest there and cuts the bank back into a river cliff. On the inner bank the slow water drops sediment as a point bar."], { topic: "bends" }),
    () => orderProb(r, "A fast river carrying gravel, sand, silt and clay slowly comes to a stop. Put the sediments in the order they settle out, **first to last**.", ["Gravel", "Sand", "Silt", "Clay"],
      ["Heavier, larger grains need faster water to stay moving.", "The tiniest grains stay floating the longest."], ["As the water slows, the largest grains drop first: gravel, then sand, then silt, and clay last (it can stay suspended in almost still water)."], { order: depositionOrder() }),
    () => mc(r, "What happens to the amount of sediment a river can carry when its water speeds up?", "It increases, and steeply: a little faster can carry a lot more",
      ["It decreases", "It stays the same", "It only changes for clay"],
      ["Think about a flood: the water turns brown and rolls boulders.", "Faster water has much more energy."], ["Transport capacity rises steeply with speed, so a flood moves far more sediment (and bigger grains) than normal flow."], { topic: "capacity" }),
    () => mc(r, "Why does a delta form where a river flows into the sea or a lake?", "The water slows down suddenly, so it drops the sediment it was carrying",
      ["Waves carry sand from the sea up to the river", "The salt water makes the river flow faster", "The river freezes where it meets the sea"],
      ["What happens to the river's speed when it spreads out into still water?", "Slow water cannot carry much sediment."], ["Entering still water, the current spreads out and slows, so the load settles. Layer by layer it builds a fan-shaped delta of new land."], { topic: "delta" }),
    () => mc(r, "How does an oxbow lake form?", "A meander bend grows until its narrow neck is cut through, leaving the old loop cut off",
      ["A glacier digs a round hollow", "Rain fills a hole left by a landslide", "The river splits into many small channels at the sea"],
      ["Outer banks keep eroding, so bends get loopier.", "Eventually two parts of the river almost touch."], ["Erosion on the outer banks makes a loop so tight that its neck is breached, usually in a flood. The river takes the short cut and deposition seals off the old loop as a curved lake."], { topic: "oxbow" }),
    () => mc(r, "Clay grains are much smaller than sand grains, yet a river needs faster water to lift clay off its bed. Why?", "Clay particles stick together and lie in a smooth, packed layer",
      ["Clay is heavier than sand", "Clay grains are magnetic", "Sand is lighter than water"],
      ["Think about wet clay in your hands.", "Tiny flat grains pack tightly and cling to each other."], ["Clay is cohesive: its tiny flat grains cling together in a smooth layer, so it takes fast water to tear them loose. Once moving, though, clay stays suspended even in very slow water."], { topic: "cohesion" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Rivers: erosion & deposition", area: "science", category: "earth",
  grades: ["4", "5", "6", "7", "8", "9", "10"], icon: "🏞️",
  desc: "Tilt a stream table, change the flow and the sediment, and watch meanders grow, oxbow lakes cut off and a delta build.",
  topics: ["erosion", "deposition", "weathering and erosion", "rivers", "meanders", "deltas", "sediment", "landforms", "oxbow lake", "stream table", "water erosion"],
  lesson: `# Shaping the land with running water

A river is a conveyor belt for rock. **Erosion** is when moving water picks up grains and carries them away; **deposition** is when it slows down and drops them.

The faster the water, the more it can carry. Speed depends on the **slope** of the land and how much **water** is flowing. The amount a stream can carry (its **capacity**) rises steeply with speed, which is why floods move boulders.

Different grain sizes need different speeds (a simplified idea from river studies):
- **Gravel** needs fast water to move and drops out first as the river slows.
- **Sand** is the easiest grain to pick up.
- **Silt** and **clay** stay floating in slow water; clay is sticky, so lifting it off the bed takes surprisingly fast water.

On a **bend**, water swings to the outside. The **outer bank** is eroded into a steep river cliff while the slow **inner bank** gets a sandy point bar. So bends grow loopier (**meanders**) until a neck is cut through, leaving an **oxbow lake**. Where the river meets the sea it slows suddenly and builds a **delta**.

**What to try:** press Run and watch the river wander. Change the slope and flow and check the table to see which grains are picked up, carried or dropped in each place. The speeds in this lab are rounded teaching values.`,
  mount,
  challenges: [
    { text: "Let the river meander until its **sinuosity** reaches **1.5**.", check: (s) => s.sinuosity >= 1.5, hint: "Press Run and wait. Steeper slopes, more water and an easily eroded bank (sand or silt) speed it up." },
    { text: "Make an **oxbow lake**.", check: (s) => s.cutoffs >= 1, hint: "Keep the river running until a loop's neck is cut through." },
    { text: "Set up the river so **sand** is picked up on outer bends but **dropped** on inner bends.", check: (s) => s.places.outer.sand === "eroded" && s.places.inner.sand === "deposited", hint: "Look at the Sand column of the table. Try a gentle slope with low flow." },
    { text: "Make the river fast enough to keep **gravel** moving in the main channel.", check: (s) => s.places.main.gravel !== "deposited", hint: "Gravel needs at least 70 cm/s in this model: a steep slope and a big flow." },
    { text: "Build a big **delta** (size 60 or more).", check: (s) => s.deltaArea >= 60, hint: "Faster water carries much more sediment to the sea. Run the river for a while." },
  ],
  quiz,
};
