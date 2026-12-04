// Stars: choose a star's mass, see its main-sequence properties, lifetime and life path on a
// Hertzsprung–Russell diagram, then place real stars on the diagram yourself.
const ID = "stars";
const P = "sim-stars-";

/* ------------------------------------------------------------------ model (pure) */
const T_SUN = 5772;
const log10 = Math.log10;
// main-sequence mass–luminosity and mass–radius rules of thumb (solar units)
const lum = (M) => (M < 0.43 ? 0.23 * M ** 2.3 : M < 2 ? M ** 4 : M < 55 ? 1.4 * M ** 3.5 : 32000 * M);
const radius = (M) => (M < 1 ? M ** 0.8 : M ** 0.57);
const temp = (M) => T_SUN * (lum(M) / radius(M) ** 2) ** 0.25;
const lifetime = (M) => 10 * M / lum(M); // billions of years: fuel ∝ M, burn rate ∝ L
function spectral(T) { return T >= 30000 ? "O" : T >= 10000 ? "B" : T >= 7500 ? "A" : T >= 6000 ? "F" : T >= 5200 ? "G" : T >= 3700 ? "K" : "M"; }
const COLOR = { O: "#8fa8ff", B: "#a9bdff", A: "#d3dfff", F: "#fbf7ff", G: "#fff1a8", K: "#ffc27f", M: "#ff8f5c" };
const COLOR_NAME = { O: "blue", B: "blue-white", A: "white", F: "yellow-white", G: "yellow", K: "orange", M: "red" };
function fate(M) { return M < 0.5 ? "white dwarf (far in the future)" : M < 8 ? "white dwarf" : M < 25 ? "neutron star" : "black hole"; }
function stages(M) {
  const T = temp(M), L = lum(M), life = lifetime(M);
  const ms = { name: "Main sequence", T, L, desc: `Fusing hydrogen into helium in its core for about ${fmtYears(life)}. This is ${M < 0.5 ? "a red dwarf" : "a " + COLOR_NAME[spectral(T)] + " " + spectral(T) + "-type star"}.` };
  const proto = { name: "Protostar", T: Math.min(T, 4000) * 0.9, L: L * 3 + 0.5, desc: "A collapsing cloud of gas and dust heats up until hydrogen fusion begins." };
  if (M < 0.5) return [proto, ms, { name: "White dwarf", T: 9000, L: 2e-4, desc: "Red dwarfs burn so slowly that none has died yet in the universe's 13.8 billion years. In the far future it should fade into a white dwarf." }];
  if (M < 8) return [proto, ms,
    { name: "Red giant", T: 4200, L: Math.min(3e4, 1000 * M), desc: "Hydrogen runs out in the core; the core shrinks and heats while the outer layers swell hundreds of times wider and cool to red." },
    { name: "Planetary nebula", T: 35000, L: Math.min(3e4, 1000 * M) * 0.6, desc: "The outer layers drift away as a glowing shell of gas, exposing the hot core." },
    { name: "White dwarf", T: 20000, L: 0.01, desc: "The leftover core, about the size of Earth, slowly cools and fades. No fusion happens any more." }];
  const sg = { name: "Red supergiant", T: 3600, L: Math.min(9e5, L * 1.4), desc: "Fusion moves on to heavier elements, up to iron, while the star swells to an enormous size." };
  const sn = { name: "Supernova", T: 30000, L: 3e6, desc: "The iron core collapses in under a second and the star explodes, briefly outshining a whole galaxy and spreading new elements into space." };
  return [proto, ms, sg, sn, M < 25
    ? { name: "Neutron star", T: 40000, L: 1e-4, desc: "A city-sized ball of neutrons so dense that a teaspoon would weigh about a billion tonnes. (Not normally shown on an HR diagram.)" }
    : { name: "Black hole", T: null, L: null, desc: "The core collapses so far that not even light can escape. It gives off no light of its own, so it cannot be placed on an HR diagram." }];
}
function fmtYears(gyr) { return gyr >= 1000 ? `${Math.round(gyr / 1000).toLocaleString("en-US")} trillion years` : gyr >= 1 ? `${+gyr.toFixed(gyr >= 10 ? 0 : 1)} billion years` : gyr >= 0.001 ? `${Math.round(gyr * 1000)} million years` : `${Math.round(gyr * 1e6).toLocaleString("en-US")} thousand years`; }
// main-sequence line on the HR diagram: interpolate log L at a given log T along the model track
const TRACK = (() => { const pts = []; for (let lm = -1.1; lm <= 1.8; lm += 0.02) { const M = 10 ** lm; pts.push([log10(temp(M)), log10(lum(M))]); } return pts.sort((a, b) => a[0] - b[0]); })();
function msLogL(logT) {
  if (logT <= TRACK[0][0]) { const [a, b] = [TRACK[0], TRACK[1]]; return a[1] + (logT - a[0]) * (b[1] - a[1]) / (b[0] - a[0]); }
  for (let i = 1; i < TRACK.length; i++) if (logT <= TRACK[i][0]) { const a = TRACK[i - 1], b = TRACK[i]; return a[1] + (logT - a[0]) * (b[1] - a[1]) / (b[0] - a[0]); }
  const a = TRACK[TRACK.length - 2], b = TRACK[TRACK.length - 1]; return b[1] + (logT - b[0]) * (b[1] - a[1]) / (b[0] - a[0]);
}
function region(T, L) {
  const lt = log10(T), ll = log10(L), d = ll - msLogL(lt);
  if (d < -1.5) return "white dwarf";
  if (d > 0.9) return ll >= 3.7 ? "supergiant" : "giant";
  return "main sequence";
}
// real stars (approximate published values: effective temperature K, luminosity in Suns)
const STARS = [
  { name: "The Sun", T: 5772, L: 1, note: "our star, a G-type main-sequence star" },
  { name: "Sirius A", T: 9940, L: 25, note: "the brightest star in the night sky" },
  { name: "Vega", T: 9600, L: 40, note: "a bright white star in Lyra" },
  { name: "Proxima Centauri", T: 3040, L: 0.0017, note: "the closest star to the Sun, a red dwarf" },
  { name: "Barnard's Star", T: 3130, L: 0.0035, note: "a nearby red dwarf" },
  { name: "Arcturus", T: 4290, L: 170, note: "an orange star in Boötes" },
  { name: "Aldebaran", T: 3900, L: 440, note: "the orange 'eye' of Taurus" },
  { name: "Betelgeuse", T: 3600, L: 100000, note: "the red shoulder of Orion" },
  { name: "Rigel", T: 12100, L: 120000, note: "the blue-white foot of Orion" },
  { name: "Antares", T: 3570, L: 75000, note: "the red heart of Scorpius" },
  { name: "Sirius B", T: 25000, L: 0.056, note: "the small companion of Sirius A" },
  { name: "Procyon B", T: 7740, L: 0.00049, note: "the faint companion of Procyon" },
];
export const model = { lum, radius, temp, lifetime, spectral, fate, stages, region, msLogL, STARS, COLOR_NAME, fmtYears,
  massFromSlider: (v) => 0.1 * Math.pow(400, v / 100), sliderFromMass: (M) => 100 * Math.log(M / 0.1) / Math.log(400) };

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
@media (min-width:900px){.${P}cols{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
.${P}side{display:grid;gap:10px;align-content:start}
.${P}ok{color:#16a34a;font-weight:700}.${P}bad{color:#dc2626;font-weight:700}
`;
const AX = { tMax: 4.7, tMin: 3.38, lMin: -4.5, lMax: 6.6 };

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { M: 1, stage: 1, playing: false, prog: 0, mode: "life", target: null, cursor: [3.76, 0], placed: {}, feedback: null };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => Math.max(300, Math.min(w * 0.8, 600)), "Hertzsprung–Russell diagram: temperature across, brightness up");
  cv.c.tabIndex = 0; cv.c.setAttribute("data-nav", "off");
  const starStage = h("div", { class: P + "stage" });
  const scv = makeCanvas(starStage, () => 150, "Picture of the star at its current stage");
  const info = h("div", { class: P + "card", "aria-live": "polite" });

  const mSl = slider("Star mass", 0, 100, 0.5, model.sliderFromMass(1), (v) => { const M = model.massFromSlider(v); return (M < 1 ? M.toFixed(2) : M < 10 ? M.toFixed(1) : M.toFixed(0)) + " × Sun"; }, (v) => { S.M = model.massFromSlider(v); S.stage = 1; S.prog = 0; update(); changed(); });
  const massBtns = [0.2, 1, 3, 12, 30].map((m) => btn(`${m} ☉`, () => { S.M = m; mSl.set(model.sliderFromMass(m)); S.stage = 1; S.prog = 0; update(); changed(); }));
  const playBtn = btn(ctx.reducedMotion ? "Next stage ▶" : "Play its life", () => {
    if (ctx.reducedMotion) { const n = stages(S.M).length; S.stage = Math.min(n - 1, S.stage + 1); update(); changed(); return; }
    if (S.stage >= stages(S.M).length - 1) { S.stage = 0; S.prog = 0; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play its life"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const backBtn = btn("◀ Previous stage", () => { S.stage = Math.max(0, S.stage - 1); S.prog = 0; update(); changed(); });
  const modeSeg = seg("Mode", [{ v: "life", t: "Life of a star" }, { v: "place", t: "Place real stars" }], S.mode, (v) => { S.mode = v; showMode(); update(); changed(); });
  const starBtns = STARS.map((s) => btn(s.name, () => { S.target = s; S.feedback = null; S.cursor = [3.8, 0]; update(); cv.c.focus(); }));
  const placeBox = h("div", { class: P + "card" }, h("p", { class: P + "note" }, "Pick a star, read its temperature and luminosity, then tap where it belongs on the diagram (or focus the diagram and use the arrow keys, then Enter)."), h("div", { class: P + "btns" }, ...starBtns));
  const lifeBox = h("div", { class: P + "side" }, mSl.el, h("div", { class: P + "btns" }, ...massBtns), h("div", { class: P + "btns" }, backBtn, playBtn));
  wrap.append(modeSeg.el, h("div", { class: P + "cols" }, stage, h("div", { class: P + "side" }, starStage, info)), lifeBox, placeBox,
    h("p", { class: P + "note" }, "Simplified: main-sequence values come from rough mass–brightness rules, the life paths are sketched, and the mass limits for each ending (about 8 and 25 Suns) are approximate."));
  root.append(wrap);
  function showMode() { lifeBox.style.display = S.mode === "life" ? "" : "none"; placeBox.style.display = S.mode === "place" ? "" : "none"; }

  const X = (lt) => { const pl = 46, pr = cv.w - 12; return pl + (AX.tMax - lt) / (AX.tMax - AX.tMin) * (pr - pl); };
  const Y = (ll) => { const pt = 14, pb = cv.h - 40; return pb - (ll - AX.lMin) / (AX.lMax - AX.lMin) * (pb - pt); };
  const inv = (x, y) => { const pl = 46, pr = cv.w - 12, pt = 14, pb = cv.h - 40; return [AX.tMax - (x - pl) / (pr - pl) * (AX.tMax - AX.tMin), AX.lMin + (pb - y) / (pb - pt) * (AX.lMax - AX.lMin)]; };
  const clampPt = (T, L) => [Math.max(AX.tMin, Math.min(AX.tMax, log10(T))), Math.max(AX.lMin, Math.min(AX.lMax, log10(L)))];

  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    g.fillStyle = "#0a0f1f"; g.fillRect(0, 0, W, H);
    // colour band along the bottom (hot blue → cool red)
    const cg = g.createLinearGradient(X(AX.tMax), 0, X(AX.tMin), 0); cg.addColorStop(0, COLOR.O); cg.addColorStop(0.35, COLOR.A); cg.addColorStop(0.55, COLOR.G); cg.addColorStop(0.75, COLOR.K); cg.addColorStop(1, COLOR.M);
    g.fillStyle = cg; g.fillRect(X(AX.tMax), H - 38, X(AX.tMin) - X(AX.tMax), 5);
    // grid & labels
    g.strokeStyle = "rgba(255,255,255,.1)"; g.fillStyle = "rgba(229,231,235,.8)"; g.font = "11px system-ui, sans-serif";
    g.textAlign = "right"; for (let l = -4; l <= 6; l += 2) { g.beginPath(); g.moveTo(X(AX.tMax), Y(l)); g.lineTo(X(AX.tMin), Y(l)); g.stroke(); g.fillText(l === 0 ? "1" : "10" + (l < 0 ? "⁻" : "") + ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶"][Math.abs(l)], 40, Y(l) + 4); }
    g.textAlign = "center"; for (const T of W < 500 ? [40000, 20000, 10000, 6000, 3500] : [40000, 20000, 10000, 6000, 4000, 3000]) { const x = X(log10(T)); g.beginPath(); g.moveTo(x, Y(AX.lMax)); g.lineTo(x, H - 40); g.stroke(); g.fillText(T >= 10000 ? T / 1000 + "k" : T.toLocaleString("en-US"), x, H - 22); }
    g.fillText("Surface temperature (K) — hotter on the left", (X(AX.tMax) + X(AX.tMin)) / 2, H - 6);
    g.save(); g.translate(11, (Y(AX.lMin) + Y(AX.lMax)) / 2); g.rotate(-Math.PI / 2); g.fillText("Luminosity (Sun = 1)", 0, 0); g.restore();
    // regions
    g.strokeStyle = "rgba(125,211,252,.35)"; g.lineWidth = 10; g.lineCap = "round"; g.beginPath();
    for (let lt = AX.tMin; lt <= 4.65; lt += 0.02) { const x = X(lt), y = Y(msLogL(lt)); lt === AX.tMin ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); g.lineWidth = 1; g.lineCap = "butt";
    g.fillStyle = "rgba(229,231,235,.65)"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText("main sequence", X(4.1), Y(msLogL(4.1)) - 16);
    g.fillText("giants", X(3.62), Y(2.4)); g.fillText("supergiants", X(3.9), Y(5.6)); g.fillText("white dwarfs", X(4.25), Y(-3.2));
    if (S.mode === "life") drawLife(g); else drawPlace(g);
  }
  function drawLife(g) {
    const st = stages(S.M), pts = st.map((s) => (s.T ? clampPt(s.T, s.L) : null));
    g.strokeStyle = "rgba(250,204,21,.7)"; g.setLineDash([5, 4]); g.lineWidth = 2; g.beginPath(); let first = true;
    for (const p of pts) { if (!p) continue; first ? g.moveTo(X(p[0]), Y(p[1])) : g.lineTo(X(p[0]), Y(p[1])); first = false; } g.stroke(); g.setLineDash([]); g.lineWidth = 1;
    st.forEach((s, i) => { const p = pts[i]; if (!p) return; g.fillStyle = i <= S.stage ? "#facc15" : "rgba(250,204,21,.35)"; g.beginPath(); g.arc(X(p[0]), Y(p[1]), 4, 0, Math.PI * 2); g.fill(); });
    // current position (interpolate toward the next stage while playing)
    const cur = pts[S.stage], nxt = pts[Math.min(st.length - 1, S.stage + 1)];
    if (cur) { const f = S.playing && nxt ? S.prog : 0; const lt = cur[0] + (nxt ? (nxt[0] - cur[0]) * f : 0), ll = cur[1] + (nxt ? (nxt[1] - cur[1]) * f : 0);
      const c = COLOR[spectral(10 ** lt)]; g.fillStyle = c; g.beginPath(); g.arc(X(lt), Y(ll), 8, 0, Math.PI * 2); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(X(lt), Y(ll), 12, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;
      g.fillStyle = "#fff"; g.textAlign = X(lt) > cv.w * 0.7 ? "right" : "left"; g.fillText(st[S.stage].name, X(lt) + (g.textAlign === "left" ? 16 : -16), Y(ll) - 10); }
    else { g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(`${st[S.stage].name}: not on the diagram`, cv.w / 2, 30); }
  }
  function drawPlace(g) {
    for (const [name, ok] of Object.entries(S.placed)) { const s = STARS.find((x) => x.name === name); if (!s) continue; const [lt, ll] = clampPt(s.T, s.L); g.fillStyle = COLOR[spectral(s.T)]; g.beginPath(); g.arc(X(lt), Y(ll), 6, 0, Math.PI * 2); g.fill(); g.fillStyle = ok ? "#86efac" : "#fca5a5"; g.textAlign = "left"; g.font = "11px system-ui, sans-serif"; g.fillText(name, X(lt) + 9, Y(ll) + 4); }
    if (S.target) { const [x, y] = [X(S.cursor[0]), Y(S.cursor[1])]; g.strokeStyle = "#f472b6"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 12, y); g.lineTo(x + 12, y); g.moveTo(x, y - 12); g.lineTo(x, y + 12); g.stroke(); g.lineWidth = 1;
      g.fillStyle = "#f9a8d4"; g.textAlign = "left"; g.font = "12px system-ui, sans-serif"; g.fillText(`Place: ${S.target.name}`, 52, 28); }
  }
  function drawStar() {
    const g = scv.g, W = scv.w, H = scv.h; if (!W) return;
    g.fillStyle = "#05070f"; g.fillRect(0, 0, W, H);
    let name, T, Rr;
    if (S.mode === "place" && S.target) { name = S.target.name; T = S.target.T; Rr = Math.sqrt(S.target.L) * (T_SUN / T) ** 2; }
    else { const st = stages(S.M)[S.stage]; name = st.name; T = st.T; Rr = st.T ? Math.sqrt(st.L) * (T_SUN / st.T) ** 2 : 0; if (st.name === "Neutron star") Rr = 1e-5; }
    const cx = W / 2, cy = H / 2 + 4;
    if (name === "Supernova") { for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; g.strokeStyle = i % 2 ? "#fde68a" : "#fb923c"; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 50); g.stroke(); } g.fillStyle = "#fff"; g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill(); }
    else if (name === "Black hole") { g.fillStyle = "#000"; g.strokeStyle = "#fb923c"; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, 46, 12, 0, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.fill(); g.lineWidth = 1; }
    else if (name === "Planetary nebula") { const ng = g.createRadialGradient(cx, cy, 6, cx, cy, 55); ng.addColorStop(0, "rgba(255,255,255,.9)"); ng.addColorStop(0.3, "rgba(56,189,248,.35)"); ng.addColorStop(0.75, "rgba(236,72,153,.35)"); ng.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = ng; g.beginPath(); g.arc(cx, cy, 55, 0, Math.PI * 2); g.fill(); }
    else { const px = Math.max(2, Math.min(60, 14 + 10 * log10(Math.max(1e-5, Rr)))); const c = COLOR[spectral(T)]; const sg = g.createRadialGradient(cx, cy, px * 0.2, cx, cy, px * 1.6); sg.addColorStop(0, "#fff"); sg.addColorStop(0.45, c); sg.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, px * 1.6, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#e5e7eb"; g.font = "12px system-ui, sans-serif"; g.textAlign = "left"; g.fillText(name, 8, 16);
    if (Rr > 0) { g.textAlign = "right"; g.fillText(`radius ≈ ${Rr >= 10 ? Math.round(Rr).toLocaleString("en-US") : Rr >= 0.1 ? Rr.toFixed(2) : Rr.toFixed(4)} × Sun`, W - 8, 16); }
    g.textAlign = "left"; g.fillStyle = "rgba(229,231,235,.6)"; g.fillText("size on a log scale", 8, H - 8);
  }
  function update() {
    if (S.mode === "life") {
      const st = stages(S.M), ms = st[1], cur = st[S.stage], sp = spectral(ms.T);
      fill(info, h("h3", null, `${S.M < 1 ? S.M.toFixed(2) : S.M.toFixed(1)} solar masses · ${cur.name}`), h("p", null, cur.desc),
        h("div", { class: P + "read" }, ...[["Main-sequence temperature", Math.round(ms.T).toLocaleString("en-US") + " K"], ["Colour & class", `${COLOR_NAME[sp]}, ${sp}`], ["Luminosity", (ms.L >= 100 ? Math.round(ms.L).toLocaleString("en-US") : ms.L >= 0.01 ? ms.L.toFixed(2) : ms.L.toExponential(1)) + " × Sun"], ["Main-sequence life", fmtYears(lifetime(S.M))], ["Ending", fate(S.M)]].map(([a, b]) => { const s = stat(a); s.set(b); return s.el; })));
    } else {
      const t = S.target, fb = S.feedback;
      fill(info, h("h3", null, t ? t.name : "Place real stars"),
        t ? h("p", null, `${t.note[0].toUpperCase() + t.note.slice(1)}. Temperature ≈ ${t.T.toLocaleString("en-US")} K, luminosity ≈ ${t.L >= 1 ? t.L.toLocaleString("en-US") : t.L} × the Sun.`) : h("p", null, "Choose a star below."),
        fb ? h("p", { class: fb.ok ? P + "ok" : P + "bad" }, fb.text) : null,
        h("p", { class: P + "note" }, `Placed correctly: ${Object.values(S.placed).filter(Boolean).length} of ${STARS.length}`));
    }
    draw(); drawStar();
  }
  function place(lt, ll) {
    if (!S.target) return;
    const t = S.target, want = region(t.T, t.L), got = region(10 ** lt, 10 ** ll);
    const close = Math.abs(lt - log10(t.T)) < 0.12 && Math.abs(ll - log10(t.L)) < 1.0;
    const ok = want === got && close;
    S.placed[t.name] = ok || !!S.placed[t.name] && S.placed[t.name];
    S.feedback = { ok, text: ok ? `Yes! ${t.name} is a ${want} star.` : want !== got ? `Not quite: that spot is in the ${got} region, but ${t.name} is a ${want} star. Check its temperature (left = hotter) and luminosity (up = brighter).` : `Right region (${want}), but not close enough. Check the temperature and luminosity values again.` };
    if (!ok) S.placed[t.name] = S.placed[t.name] || false;
    update(); changed();
  }
  cv.c.addEventListener("pointerdown", (e) => { if (S.mode !== "place" || !S.target) return; const r = cv.c.getBoundingClientRect(); const [lt, ll] = inv(e.clientX - r.left, e.clientY - r.top); S.cursor = [lt, ll]; place(lt, ll); });
  cv.c.addEventListener("keydown", (e) => {
    if (S.mode !== "place" || !S.target) return;
    const k = e.key, st = e.shiftKey ? 0.1 : 0.02, sl = e.shiftKey ? 1 : 0.2;
    if (k === "ArrowLeft") S.cursor[0] = Math.min(AX.tMax, S.cursor[0] + st); else if (k === "ArrowRight") S.cursor[0] = Math.max(AX.tMin, S.cursor[0] - st);
    else if (k === "ArrowUp") S.cursor[1] = Math.min(AX.lMax, S.cursor[1] + sl); else if (k === "ArrowDown") S.cursor[1] = Math.max(AX.lMin, S.cursor[1] - sl);
    else if (k === "Enter" || k === " ") { place(S.cursor[0], S.cursor[1]); e.preventDefault(); return; } else return;
    e.preventDefault(); draw();
  });
  const loop = makeLoop((dt) => {
    S.prog += dt * 0.6;
    if (S.prog >= 1) { S.prog = 0; const n = stages(S.M).length; if (S.stage < n - 1) { S.stage++; update(); changed(); } if (S.stage >= n - 1) { S.playing = false; loop.stop(); syncPlay(); update(); return; } }
    draw();
  });
  cv.draw = draw; scv.draw = drawStar;
  showMode(); update();
  return {
    destroy() { loop.destroy(); [cv, scv].forEach((c) => c.ro && c.ro.disconnect()); wrap.remove(); },
    state() { const st = stages(S.M); return { mode: S.mode, mass: S.M, lifetime: lifetime(S.M), fate: fate(S.M), stage: S.stage, stageName: st[S.stage].name, spectral: spectral(temp(S.M)),
      placed: { ...S.placed }, placedCorrect: Object.values(S.placed).filter(Boolean).length, placedRegions: Object.entries(S.placed).filter(([, ok]) => ok).map(([n]) => { const s = STARS.find((x) => x.name === n); return region(s.T, s.L); }) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const M = r.pick([0.3, 1, 2, 5, 12, 18, 30, 40]), f = fate(M).replace(" (far in the future)", "");
      return mc(r, `A star is born with ${M} times the mass of the Sun. How will it most likely end up?`, f === "white dwarf" ? "As a white dwarf" : f === "neutron star" ? "As a neutron star" : "As a black hole", ["As a white dwarf", "As a neutron star", "As a black hole", "As a red dwarf again"],
        ["Low and medium-mass stars (up to about 8 Suns) puff off their outer layers and leave a white dwarf.", "Above about 8 Suns: supernova, leaving a neutron star; above roughly 25 Suns, a black hole."], [`${M} solar masses → ${f}.`], { M }); },
    () => { const [M, L] = r.pick([[2, 16], [3, 60], [0.5, 0.05], [4, 200], [1.5, 5]]), ans = +(10 * M / L).toFixed(2);
      return { q: `A star's main-sequence life is roughly $10 \\text{ billion years} \\times \\frac{M}{L}$ (mass and luminosity compared with the Sun). A star has ${M} times the Sun's mass and shines ${L} times as brightly. About how many **billion** years will it spend on the main sequence?`, a: { kind: "num", value: ans, tol: Math.max(0.01, ans * 0.02) }, unit: "billion years", data: { M, L },
        hints: [`Work out $M \\div L = ${M} \\div ${L}$.`, "Then multiply by 10."], steps: [`$10 \\times \\frac{${M}}{${L}} = ${ans}$ billion years.`, M > 1 ? "Heavier stars burn their fuel much faster, so they live shorter lives." : "Small stars sip their fuel slowly and live much longer than the Sun."] }; },
    () => mc(r, "Which colour star has the hottest surface?", "Blue", ["Red", "Orange", "Yellow"],
      ["Think of a stove element or a flame: which colour is hottest?", "Star colour runs red (cool) → orange → yellow → white → blue (hot)."], ["Blue stars are hottest (over 10,000 K); red stars are coolest (under about 3,700 K)."], { kind: "colour" }),
    () => mc(r, "On an HR diagram, a star that is very hot but very dim is probably a…", "white dwarf", ["red supergiant", "red giant", "main-sequence star like the Sun"],
      ["Hot = left side; dim = bottom.", "To be hot but dim, the star must be tiny."], ["Hot but dim means a very small surface: a white dwarf, the leftover core of a Sun-like star, in the lower left of the diagram."], { kind: "hr" }),
    () => mc(r, "Put the star types in order from hottest to coolest.", "O B A F G K M", ["M K G F A B O", "A B F G K M O", "G K M O B A F"],
      ["The Sun is a G star; red dwarfs are M stars.", "Blue O and B stars are the hottest."], ["Hottest to coolest: O, B, A, F, G, K, M."], { kind: "spectral" }),
    () => { const s = r.pick(STARS), reg = region(s.T, s.L);
      return mc(r, `${s.name} has a surface temperature of about ${s.T.toLocaleString("en-US")} K and is ${s.L >= 1 ? s.L.toLocaleString("en-US") : s.L} times as luminous as the Sun. Where does it sit on an HR diagram?`, `With the ${reg}s`.replace("main sequences", "main sequence"), ["With the main sequence", "With the giants", "With the supergiants", "With the white dwarfs"],
        ["Compare it with the Sun (5,772 K, luminosity 1).", "Much brighter than a main-sequence star of the same temperature means it is a giant or supergiant; much dimmer means a white dwarf."], [`${s.name} belongs with the ${reg}${reg === "main sequence" ? "" : "s"}.`], { star: s.name }); },
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Star life cycles & the HR diagram", area: "science", category: "space",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "⭐",
  desc: "Choose a star's mass, watch its life unfold on an HR diagram, then place real stars on the diagram.",
  lesson: `# A star's life depends on its mass

Stars are born in clouds of gas and dust. Once the core is hot enough, hydrogen fuses into helium and the star settles onto the **main sequence**, where it spends about 90% of its life.

**Mass decides everything.** Heavier stars are hotter, bluer and far brighter, so they burn through their fuel much faster: a star 10 times the Sun's mass lasts only tens of millions of years, while a small red dwarf can last trillions.

**Endings:** a star like the Sun swells into a **red giant**, puffs off a **planetary nebula** and leaves a **white dwarf**. Stars above about 8 Suns become **supergiants** and explode as **supernovas**, leaving a **neutron star** or, for the heaviest, a **black hole**.

**The HR diagram** plots stars by surface temperature (hot on the left!) and luminosity (bright at the top). Most stars lie on the main-sequence band; giants and supergiants sit above it, white dwarfs below.

Switch to **Place real stars** to test yourself.`,
  mount,
  challenges: [
    { text: "Choose a star massive enough to end as a **black hole**.", check: (s) => s.fate === "black hole", hint: "Push the mass above about 25 Suns." },
    { text: "Find a mass whose main-sequence life is about **10 billion years**.", check: (s) => Math.abs(s.lifetime - 10) < 1.5, hint: "That's the Sun's lifetime: try 1 solar mass." },
    { text: "Play the life of a **Sun-like** star until it becomes a **white dwarf**.", check: (s) => s.mode === "life" && s.stageName === "White dwarf" && s.mass >= 0.5 && s.mass < 8, hint: "Mass between 0.5 and 8 Suns, then press Play its life (or Next stage)." },
    { text: "Place **3 real stars** correctly on the HR diagram.", check: (s) => s.placedCorrect >= 3, hint: "Switch to Place real stars. Left = hot, up = bright. The Sun goes at about 5,800 K and luminosity 1." },
    { text: "Place a **white dwarf** correctly.", check: (s) => s.placedRegions.includes("white dwarf"), hint: "Sirius B or Procyon B: hot or warm but very dim, so low on the diagram." },
  ],
  quiz,
};
