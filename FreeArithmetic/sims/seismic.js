// Seismic waves & locating an epicentre: a hidden earthquake on an invented map sends out P and S
// waves; three seismograph stations record them. Read each S–P lag, turn it into a distance, draw
// circles and find where they cross. Also compares magnitudes (10× wave height, ≈32× energy per step).
const ID = "seismic";
const P = "sim-seismic-";

/* ------------------------------------------------------------------ model (pure) */
const VP = 6;    // km/s, typical P-wave speed in the crust (simplified, one value)
const VS = 3.5;  // km/s, typical S-wave speed in the crust
const MAP_W = 400, MAP_H = 300; // km
const STATIONS = [
  { id: "A", name: "Kelmoor", x: 60, y: 55 },
  { id: "B", name: "Dunrise", x: 345, y: 85 },
  { id: "C", name: "Ashby Cove", x: 190, y: 265 },
];
const spFactor = (vp = VP, vs = VS) => (vp * vs) / (vp - vs);           // km per second of lag
const spDistance = (lag, vp = VP, vs = VS) => lag * spFactor(vp, vs);   // d = Δt·vp·vs/(vp − vs)
const spLag = (d, vp = VP, vs = VS) => d / vs - d / vp;                 // Δt = d/vs − d/vp
const arrivalP = (d, vp = VP) => d / vp;
const arrivalS = (d, vs = VS) => d / vs;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Least-squares circle intersection: subtract the first circle's equation from the others -> linear system.
function trilaterate(circles) {
  if (!circles || circles.length < 3) return null;
  const [c0] = circles; let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
  for (let i = 1; i < circles.length; i++) {
    const c = circles[i];
    const ax = 2 * (c.x - c0.x), ay = 2 * (c.y - c0.y);
    const rhs = c0.d * c0.d - c.d * c.d + c.x * c.x - c0.x * c0.x + c.y * c.y - c0.y * c0.y;
    a11 += ax * ax; a12 += ax * ay; a22 += ay * ay; b1 += ax * rhs; b2 += ay * rhs;
  }
  const det = a11 * a22 - a12 * a12; if (Math.abs(det) < 1e-9) return null;
  return { x: (b1 * a22 - b2 * a12) / det, y: (a11 * b2 - a12 * b1) / det };
}
function makeQuake(r) {
  for (let k = 0; k < 200; k++) {
    const e = { x: Math.round(r.float(40, MAP_W - 40)), y: Math.round(r.float(30, MAP_H - 30)) };
    if (STATIONS.every((s) => dist(s, e) >= 30)) return e;
  }
  return { x: 200, y: 140 };
}
// A seismogram value (arbitrary units) at time t (s) for a station d km away, magnitude M.
function trace(t, d, M, k = 0) {
  const tp = arrivalP(d), ts = arrivalS(d), A = Math.pow(10, M - 5) * (120 / Math.max(d, 40));
  let v = 0.012 * Math.sin(t * 7.1 + k) * Math.sin(t * 2.3 + 2 * k); // background noise
  if (t >= tp) { const u = t - tp; v += A * 0.32 * Math.sin(2 * Math.PI * 1.6 * u) * Math.exp(-u / 7) * Math.min(1, u / 0.4); }
  if (t >= ts) { const u = t - ts; v += A * Math.sin(2 * Math.PI * 0.9 * u + 0.5) * Math.exp(-u / 14) * Math.min(1, u / 1.2); }
  return v;
}
export const model = {
  VP, VS, MAP_W, MAP_H, STATIONS, spFactor, spDistance, spLag, arrivalP, arrivalS, dist, trilaterate, makeQuake, trace,
  amplitudeRatio: (m1, m2) => Math.pow(10, m2 - m1),     // each whole magnitude = 10× wave height
  energyRatio: (m1, m2) => Math.pow(10, 1.5 * (m2 - m1)), // ≈ 31.6× (about 32×) energy per whole step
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
.${P}st{display:grid;gap:6px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:8px 12px}
.${P}st h4{margin:0;font-size:.95rem}
.${P}big{font-size:1.2rem;font-weight:700;font-variant-numeric:tabular-nums}
`;
const SCOL = ["#e11d48", "#7c3aed", "#0891b2"];
const T_MAX = 150;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  let ra = 12345; // small seeded generator: each "new quake" continues the sequence
  const rr = { float: (lo, hi) => { ra = (Math.imul(ra, 1664525) + 1013904223) >>> 0; return lo + (ra / 4294967296) * (hi - lo); } };
  const S = { epi: makeQuake(rr), mag: 4.5, t: 0, playing: false, readings: [0, 0, 0], circles: [false, false, false], guess: null, cursor: { x: MAP_W / 2, y: MAP_H / 2 }, revealed: false, quakes: 1 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const D = () => STATIONS.map((s) => dist(s, S.epi));
  const tEnd = () => Math.max(...D().map(arrivalS)) + 8;
  const recorded = () => S.t >= tEnd() - 8 + 0.01;

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const stage2 = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const map = makeCanvas(stage, (w) => clamp(w * 0.72, 230, 560), "Map of an invented region with three seismograph stations. Tap or use the arrow keys and Enter to place your epicentre guess.");
  map.c.tabIndex = 0;
  const rec = makeCanvas(stage2, (w) => clamp(w * 0.5, 240, 380), "Seismograph records from the three stations");

  const playBtn = btn(ctx.reducedMotion ? "Advance 15 s" : "Start the earthquake", () => {
    if (ctx.reducedMotion) { S.t = Math.min(tEnd(), S.t + 15); drawAll(); updateInfo(); changed(); return; }
    if (S.t >= tEnd()) S.t = 0;
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const fullBtn = btn("Show full records", () => { S.playing = false; loop.stop(); syncPlay(); S.t = tEnd(); drawAll(); updateInfo(); changed(); });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : S.t > 0 && S.t < tEnd() ? "Resume" : "Start the earthquake"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const newBtn = btn("New hidden earthquake", () => {
    S.quakes++;
    S.epi = makeQuake(rr); S.t = 0; S.playing = false; loop.stop(); syncPlay();
    S.readings = [0, 0, 0]; S.circles = [false, false, false]; S.guess = null; S.revealed = false;
    rd.forEach((x) => x.set(0)); cb.forEach((x) => x.set(false)); drawAll(); updateInfo(); changed();
  });
  const revealBtn = toggle("Reveal epicentre", false, (v) => { S.revealed = v; drawAll(); updateInfo(); changed(); });

  const rd = [], cb = [];
  const stationCards = STATIONS.map((st, i) => {
    rd[i] = slider(`S–P lag read at ${st.name} (${st.id})`, 0, 60, 0.5, 0, (v) => v.toFixed(1) + " s", (v) => { S.readings[i] = v; drawAll(); updateInfo(); changed(); });
    cb[i] = toggle("Draw distance circle", false, (v) => { S.circles[i] = v; drawAll(); updateInfo(); changed(); });
    return h("div", { class: P + "st" }, h("h4", { style: `color:${SCOL[i]}` }, `▲ Station ${st.id}: ${st.name}`), rd[i].el, cb[i].el);
  });
  const magSl = slider("Magnitude of the next quake", 2, 8, 0.1, S.mag, (v) => "M " + v.toFixed(1), (v) => { S.mag = v; drawAll(); updateMag(); changed(); });
  const magOut = h("div", { class: P + "card", "aria-live": "polite" });

  wrap.append(
    h("div", { class: P + "cols" }, stage, info),
    h("div", { class: P + "btns" }, playBtn, fullBtn, newBtn, revealBtn.el),
    stage2,
    h("p", { class: P + "note" }, `Each record starts when the quake happens. The P mark shows when the first (P) wave arrives. Slide the lag reading until the bracket ends where the big S wave starts. Distance = lag × ${fmt(spFactor(), 1)} km per second.`),
    h("div", { class: P + "controls" }, stationCards),
    h("h3", null, "Magnitude"), h("div", { class: P + "controls" }, magSl.el), magOut,
    h("p", { class: P + "note" }, `Simplified model: one P speed (${VP} km/s) and one S speed (${VS} km/s) everywhere, a flat map and an invented region. Real rock layers change wave speeds, so seismologists use travel-time tables and many stations.`));
  root.append(wrap);

  // --- map interaction (pointer + keyboard)
  const toKm = (px, py) => { const sc = map.sc || 1; return { x: clamp((px - map.ox) / sc, 0, MAP_W), y: clamp((py - map.oy) / sc, 0, MAP_H) }; };
  const placeGuess = (p) => { S.guess = { x: Math.round(p.x), y: Math.round(p.y) }; S.cursor = { ...S.guess }; drawAll(); updateInfo(); changed(); };
  const onDown = (e) => { const [x, y] = map.pt(e); placeGuess(toKm(x, y)); };
  const onKey = (e) => {
    const k = e.key, step = e.shiftKey ? 1 : 5; let used = true;
    if (k === "ArrowLeft") S.cursor.x -= step; else if (k === "ArrowRight") S.cursor.x += step; else if (k === "ArrowUp") S.cursor.y -= step; else if (k === "ArrowDown") S.cursor.y += step;
    else if (k === "Enter" || k === " ") { placeGuess(S.cursor); } else used = false;
    if (used) { e.preventDefault(); S.cursor.x = clamp(S.cursor.x, 0, MAP_W); S.cursor.y = clamp(S.cursor.y, 0, MAP_H); S.kbd = true; drawMap(); }
  };
  map.c.addEventListener("pointerdown", onDown); map.c.addEventListener("keydown", onKey);

  function updateInfo() {
    const d = D(), lags = d.map((x) => spLag(x));
    const kids = [h("h3", null, "Find the epicentre")];
    if (!recorded()) kids.push(h("p", null, S.t > 0 ? `Waves spreading… ${Math.round(S.t)} s after the quake. A blue ring on a station means its P wave has arrived; red means the slower S wave has arrived too. (The wave fronts stay hidden until you press Reveal, then replay to watch them.)` : "An earthquake is hidden somewhere on the map. Start it and watch the P and S waves race outward to the three stations."));
    else kids.push(h("p", null, "All three stations have recorded the quake. Read each S–P lag, then draw the circles."));
    S.readings.forEach((L, i) => { if (L > 0) kids.push(h("p", { class: P + "note" }, `${STATIONS[i].id}: lag ${L.toFixed(1)} s → distance ≈ ${fmt(spDistance(L), 0)} km${S.revealed ? `  (true lag ${lags[i].toFixed(1)} s, ${fmt(d[i], 0)} km)` : ""}`)); });
    if (S.guess) {
      const err = dist(S.guess, S.epi);
      kids.push(h("p", null, S.revealed ? `Your guess is ${fmt(err, 0)} km from the real epicentre.${err <= 15 ? " Excellent!" : ""}` : "Guess placed. Press Reveal to check it."));
    } else kids.push(h("p", { class: P + "note" }, "Tap the map (or focus it and use the arrow keys, then Enter) where you think the circles cross."));
    if (S.circles.every(Boolean)) { const m = meet(); if (m && (S.guess || S.revealed)) kids.push(h("p", { class: P + "note" }, `Your three circles come closest near (${Math.round(m.x)} km, ${Math.round(m.y)} km).`)); }
    fill(info, kids);
  }
  const meet = () => trilaterate(STATIONS.map((s, i) => ({ x: s.x, y: s.y, d: spDistance(S.readings[i]) })));
  function updateMag() {
    const a = model.amplitudeRatio(4, S.mag), e = model.energyRatio(4, S.mag);
    const big = (x) => (x >= 1e6 ? (x / 1e6).toFixed(1) + " million" : x >= 100 ? Math.round(x).toLocaleString("en-US") : x >= 1 ? x.toFixed(1) : x.toFixed(3));
    fill(magOut, h("div", null, `Compared with an M 4.0 quake, an M ${S.mag.toFixed(1)} quake makes waves `, h("span", { class: P + "big" }, big(a) + "×"), " as tall and releases ", h("span", { class: P + "big" }, big(e) + "×"), " as much energy."),
      h("p", { class: P + "note" }, "Each whole step = 10× the wave height on a seismograph and about 32× the energy. Watch the records: a big quake goes off the scale."));
  }

  // --- drawing
  function drawMap() {
    const g = map.g, W = map.w, H = map.h; if (!W || !g) return;
    const th = themeColors(root);
    const sc = Math.min((W - 16) / MAP_W, (H - 16) / MAP_H), ox = (W - MAP_W * sc) / 2, oy = (H - MAP_H * sc) / 2;
    map.sc = sc; map.ox = ox; map.oy = oy;
    const X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
    g.clearRect(0, 0, W, H);
    // invented land: green plain, a lake, a range of hills, sea in one corner
    g.fillStyle = "#a7d4a0"; g.fillRect(X(0), Y(0), MAP_W * sc, MAP_H * sc);
    g.fillStyle = "#6fb0e6"; g.beginPath(); g.moveTo(X(MAP_W), Y(170)); g.bezierCurveTo(X(330), Y(200), X(300), Y(260), X(270), Y(MAP_H)); g.lineTo(X(MAP_W), Y(MAP_H)); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(X(120), Y(180), 28 * sc, 16 * sc, 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#8a9a5b"; for (let i = 0; i < 7; i++) { const hx = 150 + i * 22, hy = 70 + Math.sin(i * 1.7) * 18; g.beginPath(); g.moveTo(X(hx - 14), Y(hy + 10)); g.lineTo(X(hx), Y(hy - 12)); g.lineTo(X(hx + 14), Y(hy + 10)); g.fill(); }
    // grid every 50 km
    g.strokeStyle = "rgba(0,0,0,.12)"; g.beginPath(); for (let x = 0; x <= MAP_W; x += 50) { g.moveTo(X(x), Y(0)); g.lineTo(X(x), Y(MAP_H)); } for (let y = 0; y <= MAP_H; y += 50) { g.moveTo(X(0), Y(y)); g.lineTo(X(MAP_W), Y(y)); } g.stroke();
    g.strokeStyle = th.line; g.strokeRect(X(0), Y(0), MAP_W * sc, MAP_H * sc);
    // scale bar
    g.fillStyle = "#111"; g.fillRect(X(12), Y(MAP_H - 14), 100 * sc, 4); label(g, "100 km", X(12 + 50), Y(MAP_H - 20));
    // spreading waves
    if (S.t > 0) {
      const rP = VP * S.t * sc, rS = VS * S.t * sc;
      g.save(); g.beginPath(); g.rect(X(0), Y(0), MAP_W * sc, MAP_H * sc); g.clip();
      if (S.revealed) {
        g.lineWidth = 3; g.strokeStyle = "rgba(37,99,235,.85)"; g.beginPath(); g.arc(X(S.epi.x), Y(S.epi.y), rP, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "rgba(220,38,38,.85)"; g.beginPath(); g.arc(X(S.epi.x), Y(S.epi.y), rS, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;
        if (!recorded()) { label(g, "P", X(S.epi.x) + rP * 0.7, Y(S.epi.y) - rP * 0.7, "#bfdbfe"); label(g, "S", X(S.epi.x) + rS * 0.7, Y(S.epi.y) - rS * 0.7, "#fecaca"); }
      }
      g.restore();
    }
    // distance circles from readings
    S.circles.forEach((on, i) => { if (!on || S.readings[i] <= 0) return; const st = STATIONS[i]; g.setLineDash([7, 5]); g.lineWidth = 2.5; g.strokeStyle = SCOL[i]; g.beginPath(); g.arc(X(st.x), Y(st.y), spDistance(S.readings[i]) * sc, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); g.lineWidth = 1; });
    // stations
    STATIONS.forEach((st, i) => {
      const x = X(st.x), y = Y(st.y), hit = S.t >= arrivalP(dist(st, S.epi));
      g.fillStyle = SCOL[i]; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x + 9, y + 7); g.lineTo(x - 9, y + 7); g.closePath(); g.fill();
      const hitS = S.t >= arrivalS(dist(st, S.epi));
      if (hit) { g.strokeStyle = hitS ? "#dc2626" : "#2563eb"; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 14 + (hitS ? 3 : 0), 0, Math.PI * 2); g.stroke(); g.lineWidth = 1; }
      label(g, `${st.id} ${st.name}`, x, y + 22);
    });
    // guess, cursor, epicentre
    if (S.kbd && document.activeElement === map.c) { g.strokeStyle = th.text; g.beginPath(); const cx = X(S.cursor.x), cy = Y(S.cursor.y); g.moveTo(cx - 10, cy); g.lineTo(cx + 10, cy); g.moveTo(cx, cy - 10); g.lineTo(cx, cy + 10); g.stroke(); }
    if (S.guess) { const gx = X(S.guess.x), gy = Y(S.guess.y); g.strokeStyle = "#111"; g.lineWidth = 3; g.beginPath(); g.moveTo(gx - 8, gy - 8); g.lineTo(gx + 8, gy + 8); g.moveTo(gx + 8, gy - 8); g.lineTo(gx - 8, gy + 8); g.stroke(); g.lineWidth = 1; label(g, "your guess", gx, gy - 12); }
    if (S.revealed) { const ex = X(S.epi.x), ey = Y(S.epi.y); g.fillStyle = "#facc15"; g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, r = k % 2 ? 5 : 12; g.lineTo(ex + r * Math.cos(a), ey + r * Math.sin(a)); } g.closePath(); g.fill(); g.strokeStyle = "#111"; g.stroke(); label(g, "epicentre", ex, ey + 24, "#fef08a"); }
  }
  function drawRec() {
    const g = rec.g, W = rec.w, H = rec.h; if (!W || !g) return;
    const th = themeColors(root), d = D();
    g.clearRect(0, 0, W, H);
    const left = 54, right = 10, rowH = (H - 26) / 3, tx = (t) => left + (t / T_MAX) * (W - left - right);
    // time axis
    g.strokeStyle = th.line; g.fillStyle = th.muted; g.font = "11px system-ui, sans-serif"; g.textAlign = "center";
    for (let t = 0; t <= T_MAX; t += 10) { g.globalAlpha = t % 50 === 0 ? 0.9 : 0.4; g.beginPath(); g.moveTo(tx(t), 4); g.lineTo(tx(t), H - 20); g.stroke(); g.globalAlpha = 1; if (t % 20 === 0 || W > 700) g.fillText(t + " s", tx(t), H - 6); }
    for (let i = 0; i < 3; i++) {
      const y0 = 6 + rowH * (i + 0.5), amp = rowH * 0.46;
      g.fillStyle = SCOL[i]; g.textAlign = "left"; g.font = "bold 12px system-ui, sans-serif"; g.fillText(STATIONS[i].id, 6, y0 + 4);
      g.strokeStyle = th.text; g.lineWidth = 1.2; g.beginPath();
      const tTo = Math.min(S.t, T_MAX), stepT = ctx.lowEnd ? 0.2 : 0.08;
      for (let t = 0; t <= tTo; t += stepT) { const v = clamp(trace(t, d[i], S.mag, i), -1, 1) * amp; const x = tx(t), y = y0 - v; t ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.lineWidth = 1;
      const tp = arrivalP(d[i]);
      if (S.t >= tp) {
        g.strokeStyle = "#2563eb"; g.beginPath(); g.moveTo(tx(tp), y0 - amp); g.lineTo(tx(tp), y0 + amp); g.stroke();
        g.fillStyle = "#2563eb"; g.font = "bold 11px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("P", tx(tp), y0 - amp + 10);
        const L = S.readings[i];
        if (L > 0) { const yb = y0 + amp * 0.8; g.strokeStyle = SCOL[i]; g.lineWidth = 2.5; g.beginPath(); g.moveTo(tx(tp), yb); g.lineTo(tx(tp + L), yb); g.moveTo(tx(tp + L), y0 - amp); g.lineTo(tx(tp + L), y0 + amp); g.stroke(); g.lineWidth = 1; g.fillStyle = SCOL[i]; g.fillText(L.toFixed(1) + " s", tx(tp + L / 2), yb - 4); }
        if (S.revealed && S.t >= arrivalS(d[i])) { g.fillStyle = "#dc2626"; g.fillText("S", tx(arrivalS(d[i])), y0 - amp + 10); }
      }
      if (i < 2) { g.strokeStyle = th.line; g.beginPath(); g.moveTo(left, 6 + rowH * (i + 1)); g.lineTo(W - right, 6 + rowH * (i + 1)); g.stroke(); }
    }
  }
  function drawAll() { drawMap(); drawRec(); }
  const loop = makeLoop((dt) => {
    if (S.playing) { S.t = Math.min(tEnd(), S.t + dt * 22); if (S.t >= tEnd()) { S.playing = false; syncPlay(); updateInfo(); changed(); } }
    drawAll(); if (!S.playing) loop.stop();
  });
  map.draw = drawMap; rec.draw = drawRec;
  map.c.addEventListener("focus", drawMap); map.c.addEventListener("blur", drawMap);
  updateInfo(); updateMag(); drawAll();
  return {
    destroy() { loop.destroy(); map.destroy(); rec.destroy(); map.c.removeEventListener("pointerdown", onDown); map.c.removeEventListener("keydown", onKey); wrap.remove(); },
    state() {
      const d = D(), lags = d.map((x) => spLag(x)), rcd = recorded();
      const readErr = rcd ? Math.max(...lags.map((L, i) => Math.abs(L - S.readings[i]))) : 99;
      return { t: S.t, recorded: rcd, readings: [...S.readings], trueLags: lags, readErr, circleCount: S.circles.filter(Boolean).length, guess: S.guess, guessErr: S.guess ? dist(S.guess, S.epi) : null, revealed: S.revealed, mag: S.mag, epicentre: { ...S.epi } };
    },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const F = fmt(spFactor(), 1);
  const builders = [
    () => { const lag = r.int(4, 40), d = spDistance(lag);
      return { q: `A seismograph records the S wave **${lag} s** after the P wave. Using $v_p = ${VP}$ km/s and $v_s = ${VS}$ km/s, how far away was the earthquake (in km)?`, a: { kind: "num", value: +d.toFixed(1), tol: 0.6, unit: "km" }, unit: "km", data: { lag, vp: VP, vs: VS },
        hints: ["Use $d = \\Delta t \\cdot \\dfrac{v_p v_s}{v_p - v_s}$.", `$\\dfrac{${VP} \\times ${VS}}{${VP} - ${VS}} = ${F}$ km for every second of lag.`],
        steps: [`$\\dfrac{v_p v_s}{v_p - v_s} = \\dfrac{${VP * VS}}{${VP - VS}} = ${F}$ km/s`, `$d = ${lag} \\times ${F} = ${fmt(d, 1)}$ km`] }; },
    () => { const n = r.int(1, 8), d = 42 * n, lag = spLag(d);
      return { q: `A station is **${d} km** from an earthquake. With $v_p = ${VP}$ km/s and $v_s = ${VS}$ km/s, how many seconds after the P wave does the S wave arrive?`, a: { kind: "num", value: +lag.toFixed(2), tol: 0.06, unit: "s" }, unit: "s", data: { d, vp: VP, vs: VS },
        hints: ["Find each travel time: time = distance ÷ speed.", `P: $${d} \\div ${VP}$; S: $${d} \\div ${VS}$. Subtract.`],
        steps: [`P arrives after $${d} \\div ${VP} = ${fmt(d / VP, 2)}$ s`, `S arrives after $${d} \\div ${VS} = ${fmt(d / VS, 2)}$ s`, `Lag $= ${fmt(d / VS, 2)} - ${fmt(d / VP, 2)} = ${fmt(lag, 2)}$ s`] }; },
    () => mc(r, "Why does every seismograph record the P wave before the S wave?", "P waves travel faster than S waves",
      ["S waves start later than P waves", "P waves are bigger than S waves", "S waves only travel through water"],
      ["Both waves leave the focus at the same moment.", "Compare their speeds."], [`Both start together, but P waves (about ${VP} km/s here) outrun S waves (about ${VS} km/s), and the gap grows with distance.`], { topic: "order" }),
    () => mc(r, "What is the smallest number of stations needed to pin down an epicentre on a map using distance circles?", "Three", ["One", "Two", "Five"],
      ["One station only tells you a distance: the quake is somewhere on a circle.", "Two circles usually cross at two points."], ["One circle gives all points at the right distance; two circles cross in two places; a third circle picks out the single point where all three meet."], { topic: "stations" }),
    () => { const dM = r.int(1, 3), lo = r.int(3, 5);
      return { q: `On a seismograph, how many times taller are the waves from a magnitude ${lo + dM} earthquake than from a magnitude ${lo} earthquake (same distance)?`, a: { kind: "num", value: 10 ** dM, tol: 0.01 }, data: { lo, hi: lo + dM },
        hints: ["Each whole step of magnitude multiplies the wave height by 10.", `There are ${dM} step${dM > 1 ? "s" : ""}.`], steps: [`$10^{${dM}} = ${10 ** dM}$ times taller.`] }; },
    () => mc(r, "Seismographs on the far side of Earth record P waves but no S waves. What does this tell scientists?", "Part of the core is liquid, and S waves cannot travel through liquid",
      ["The core is hollow", "S waves are absorbed by the oceans", "The mantle is made of gas"],
      ["S waves shake material side to side.", "Liquids cannot be sheared, so they cannot carry S waves."], ["S waves need a solid to travel through. The missing S waves on the far side show that Earth's outer core is liquid."], { topic: "core" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Seismic waves & epicentres", area: "science", category: "earth",
  grades: ["6", "7", "8", "9", "10", "11", "12"], icon: "📈",
  desc: "Read P and S wave records from three seismograph stations, turn the lag into distance and triangulate a hidden epicentre.",
  topics: ["earthquakes", "seismic waves", "epicentre", "epicenter", "seismograph", "p waves", "s waves", "triangulation", "magnitude", "richter scale", "earth's interior"],
  lesson: `# Finding a hidden earthquake

When rock suddenly slips along a fault, the energy spreads out as **seismic waves**. The point on the surface above where it started is the **epicentre**.

Two body waves leave at the same instant:
- **P waves** (primary) push and pull the rock along their path. They are faster, about ${VP} km/s in this model.
- **S waves** (secondary) shake the rock side to side. They are slower, about ${VS} km/s, and cannot pass through liquids.

Because P waves win the race, the further a station is from the quake, the longer the gap (the **S–P lag**) before the S wave arrives. For a station $d$ km away the lag is $\\Delta t = \\dfrac{d}{v_s} - \\dfrac{d}{v_p}$, so

$d = \\Delta t \\cdot \\dfrac{v_p v_s}{v_p - v_s} \\approx \\Delta t \\times ${fmt(spFactor(), 1)}$ km.

**What to try:** start the quake and watch each station light up as the P wave, then the S wave, arrives. Read the lag on each record, draw a circle of that radius round each station, and tap where all three circles cross. One circle is not enough, two cross in two places, three meet at one point. Then press Reveal.

**Magnitude** is a logarithmic scale: each whole number up means waves about 10 times taller on a seismograph and about 32 times more energy released.`,
  mount,
  challenges: [
    { text: "Start the earthquake and let the **S waves** reach all three stations.", check: (s) => s.recorded, hint: "Press Start (or Show full records) and wait until every record shows the big S wave." },
    { text: "Read the **S–P lag** at every station to within **1 second**.", check: (s) => s.recorded && s.readErr <= 1, hint: "On each record, slide the lag reading until the bracket ends exactly where the large S wiggles begin." },
    { text: "Draw all **three distance circles** from good readings.", check: (s) => s.circleCount === 3 && s.readErr <= 2, hint: "Turn on Draw distance circle for each station after reading its lag." },
    { text: "Place your epicentre guess within **15 km** of the real one.", check: (s) => s.guessErr != null && s.guessErr <= 15, hint: "Tap the spot where all three dashed circles meet." },
    { text: "Set the magnitude so the waves are **100× taller** than an M 4.0 quake.", check: (s) => Math.abs(s.mag - 6) < 0.05, hint: "100 = 10 × 10, so you need two whole steps above 4." },
  ],
  quiz,
};
