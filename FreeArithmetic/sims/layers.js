// Layers of the Earth: dive from the surface to the centre, or climb from the ground to space, and
// read the layer, temperature, pressure and state at each depth/altitude, with profile graphs.
const ID = "layers";
const P = "sim-layers-";

/* ------------------------------------------------------------------ model (pure) */
// Interior: approximate values from seismic models (depth km, temperature °C, pressure GPa).
const R_EARTH = 6371;
const INTERIOR = [
  { name: "Crust", top: 0, bottom: 35, state: "solid rock", density: "2.7–3.0 g/cm³", color: "#a9744f", note: "The thin rocky skin we live on: about 5–10 km thick under oceans and 30–70 km under continents (35 km used here)." },
  { name: "Upper mantle", top: 35, bottom: 660, state: "solid, but the asthenosphere (about 100–350 km) is hot and soft enough to flow very slowly", density: "3.3–4.0 g/cm³", color: "#d9682b", note: "Together with the crust, the stiff top part forms the lithosphere, broken into tectonic plates that slide over the softer asthenosphere." },
  { name: "Lower mantle", top: 660, bottom: 2890, state: "solid rock that creeps over millions of years", density: "4.4–5.6 g/cm³", color: "#b8461f", note: "The biggest layer by volume. Slow convection here helps drive plate tectonics." },
  { name: "Outer core", top: 2890, bottom: 5150, state: "liquid iron and nickel", density: "9.9–12.2 g/cm³", color: "#f2a93b", note: "Swirling liquid metal generates Earth's magnetic field. We know it is liquid because S-waves from earthquakes cannot pass through it." },
  { name: "Inner core", top: 5150, bottom: 6371, state: "solid iron and nickel", density: "12.8–13.1 g/cm³", color: "#fde68a", note: "As hot as the Sun's surface, but the enormous pressure keeps it solid." },
];
const T_IN = [[0, 15], [35, 500], [100, 1300], [410, 1500], [660, 1900], [2700, 2600], [2890, 3800], [5150, 5300], [6371, 5500]];
const P_IN = [[0, 0.0001], [35, 1], [100, 3.2], [410, 14], [660, 24], [2890, 136], [5150, 329], [6371, 364]];
// Atmosphere: International Standard Atmosphere to 86 km, typical thermosphere values above.
const ATMOS = [
  { name: "Troposphere", bottom: 0, top: 12, color: "#7cc4f5", note: "Where all our weather happens and almost all the water vapour is. Temperature falls about 6.5 °C per km as you go up." },
  { name: "Stratosphere", bottom: 12, top: 50, color: "#5b9bd5", note: "Contains the ozone layer (about 15–35 km), which absorbs harmful ultraviolet light; that absorbed energy makes it warmer higher up." },
  { name: "Mesosphere", bottom: 50, top: 85, color: "#3b5ea8", note: "The coldest layer, down to about −90 °C. Most meteors burn up here as shooting stars." },
  { name: "Thermosphere", bottom: 85, top: 600, color: "#25306b", note: "The thin gas is heated by intense sunlight to hundreds or even 1000+ °C, yet it would feel freezing because there are so few molecules. Auroras glow here and the ISS orbits here." },
  { name: "Exosphere", bottom: 600, top: 10000, color: "#141a3d", note: "The outermost fringe, where atoms escape into space." },
];
const T_AT = [[0, 15], [11, -56.5], [20, -56.5], [32, -44.5], [47, -2.5], [51, -2.5], [71, -58.5], [86, -86], [100, -78], [120, -20], [150, 360], [200, 600], [300, 760], [400, 800], [500, 820], [700, 830]];
const P_AT = [[0, 101.325], [5, 54.0], [11, 22.6], [20, 5.47], [32, 0.868], [47, 0.111], [51, 0.0669], [71, 0.00396], [86, 0.000373], [100, 3.2e-5], [150, 4.5e-7], [200, 8.5e-8], [300, 8.8e-9], [400, 1.5e-9], [500, 3e-10], [700, 2e-11]];
const lerpTable = (tab, x, log = false) => {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i], f = (x - x0) / (x1 - x0); return log ? Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0))) : y0 + f * (y1 - y0); }
  return tab[tab.length - 1][1];
};
const FEATURES = [
  { alt: 8.85, name: "Top of Mount Everest" }, { alt: 11, name: "Passenger jets cruise" }, { alt: 25, name: "Ozone layer (densest part)" }, { alt: 39, name: "Highest weather-balloon and skydive records" },
  { alt: 80, name: "Meteors burn up" }, { alt: 100, name: "Kármán line: edge of space (by convention)" }, { alt: 110, name: "Auroras (about 100–300 km)" }, { alt: 410, name: "International Space Station" },
];
export const model = {
  R_EARTH, INTERIOR, ATMOS, FEATURES,
  interiorLayer: (depth) => INTERIOR.find((l) => depth >= l.top && depth < l.bottom) || INTERIOR[INTERIOR.length - 1],
  interiorTemp: (depth) => lerpTable(T_IN, depth),
  interiorPressure: (depth) => lerpTable(P_IN, depth), // GPa (1 GPa ≈ 10,000 atmospheres)
  lithosphere: (depth) => depth < 100,
  atmosLayer: (alt) => ATMOS.find((l) => alt >= l.bottom && alt < l.top) || ATMOS[ATMOS.length - 1],
  atmosTemp: (alt) => lerpTable(T_AT, alt),
  atmosPressure: (alt) => lerpTable(P_AT, alt, true), // kPa
  altFromSlider: (v) => 700 * (v / 1000) ** 2.2,
  sliderFromAlt: (a) => 1000 * (a / 700) ** (1 / 2.2),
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
@media (min-width:880px){.${P}cols{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
`;
const fmtP = (kPa) => (kPa >= 1e6 ? `${(kPa / 1e6).toFixed(kPa >= 1e8 ? 0 : 1)} GPa (${Math.round(kPa / 101.325).toLocaleString("en-US")} atm)` : kPa >= 1 ? `${kPa.toFixed(kPa >= 10 ? 1 : 2)} kPa (${(kPa / 101.325).toFixed(2)} atm)` : `${kPa.toExponential(1)} kPa`);

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { mode: "interior", depth: 0, alt: 0, visitedLayers: new Set(["Crust"]) };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => (w >= 640 ? Math.max(320, Math.min(w * 0.55, 520)) : w * 1.25), "Cut-away of Earth's layers with a marker at the chosen depth or height, and a temperature profile");
  const card = h("div", { class: P + "card", "aria-live": "polite" });
  const modeSeg = seg("Explore", [{ v: "interior", t: "Inside the Earth" }, { v: "atmos", t: "The atmosphere" }], S.mode, (v) => { S.mode = v; showMode(); update(); changed(); });
  const dSl = slider("Depth below the surface", 0, R_EARTH, 1, 0, (v) => Math.round(v).toLocaleString("en-US") + " km", (v) => { S.depth = v; update(); changed(); });
  const aSl = slider("Height above sea level", 0, 1000, 1, 0, (v) => { const a = model.altFromSlider(v); return (a < 10 ? a.toFixed(1) : Math.round(a)) + " km"; }, (v) => { S.alt = model.altFromSlider(v); update(); changed(); });
  const dBtns = INTERIOR.map((l) => btn(l.name, () => { S.depth = Math.round((l.top + l.bottom) / 2); dSl.set(S.depth); update(); changed(); }));
  const aBtns = [["Everest", 8.85], ["Jet", 11], ["Ozone", 25], ["Meteors", 80], ["Space line", 100], ["ISS", 410]].map(([t, a]) => btn(t, () => { S.alt = a; aSl.set(model.sliderFromAlt(a)); update(); changed(); }));
  const dBox = h("div", { class: P + "wrap" }, dSl.el, h("div", { class: P + "btns" }, ...dBtns));
  const aBox = h("div", { class: P + "wrap" }, aSl.el, h("div", { class: P + "btns" }, ...aBtns));
  const sLayer = stat("Layer"), sTemp = stat("Temperature"), sPres = stat("Pressure"), sState = stat("State");
  wrap.append(modeSeg.el, h("div", { class: P + "cols" }, stage, card), h("div", { class: P + "read" }, sLayer.el, sTemp.el, sPres.el, sState.el), dBox, aBox,
    h("p", { class: P + "note" }, "Values are approximate. Deep-Earth temperatures come from indirect evidence (earthquake waves, lab experiments) and are uncertain by hundreds of degrees; thermosphere temperatures change a lot with solar activity. The drawing is not to scale above 100 km."));
  root.append(wrap);
  function showMode() { dBox.style.display = S.mode === "interior" ? "" : "none"; aBox.style.display = S.mode === "atmos" ? "" : "none"; }

  function panels() { const W = cv.w, H = cv.h; return W >= 640 ? [{ x: 0, y: 0, w: W * 0.55, h: H }, { x: W * 0.55, y: 0, w: W * 0.45, h: H }] : [{ x: 0, y: 0, w: W, h: H * 0.55 }, { x: 0, y: H * 0.55, w: W, h: H * 0.45 }]; }
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    const col = themeColors(root), [A, B] = panels();
    g.clearRect(0, 0, W, H);
    if (S.mode === "interior") {
      // cut-away wedge of the Earth
      g.fillStyle = "#0a0f1f"; g.fillRect(A.x, A.y, A.w, A.h);
      const R = Math.min(A.w * 0.9, A.h * 0.92), cx = A.x + A.w * 0.08, cy = A.y + A.h * 0.96;
      for (const l of INTERIOR) { const r = R * (1 - l.top / R_EARTH); g.fillStyle = l.color; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, Math.max(r, 1), -Math.PI / 2, 0); g.closePath(); g.fill(); }
      g.strokeStyle = "rgba(0,0,0,.25)"; for (const l of INTERIOR) { const r = R * (1 - l.top / R_EARTH); g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, 0); g.stroke(); }
      g.fillStyle = "#2f8f3a"; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, 0); g.lineWidth = 4; g.strokeStyle = "#3b82f6"; g.stroke(); g.lineWidth = 1;
      g.font = "12px system-ui, sans-serif"; g.textAlign = "left";
      for (const l of INTERIOR.slice(1)) { const r = R * (1 - (l.top + Math.min(l.bottom, 6371)) / 2 / R_EARTH), a = -Math.PI / 4; const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); g.fillStyle = "#111827"; g.fillText(l.name, Math.max(cx + 4, x - 18), y); }
      g.fillStyle = "#e5e7eb"; g.fillText("crust (too thin to see at this scale)", cx + 6, cy - R - 6 > 12 ? cy - R - 6 : 14);
      // marker at depth
      const rm = R * (1 - S.depth / R_EARTH);
      g.strokeStyle = "#fff"; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(cx, cy, Math.max(rm, 1), -Math.PI / 2, 0); g.stroke(); g.setLineDash([]);
      const mx = cx + rm * Math.cos(-Math.PI / 2.6), my = cy + rm * Math.sin(-Math.PI / 2.6);
      g.fillStyle = "#ec4899"; g.beginPath(); g.arc(mx, my, 7, 0, Math.PI * 2); g.fill(); g.stroke(); g.lineWidth = 1;
      profile(g, B, col, T_IN, R_EARTH, S.depth, "Depth (km)", "Temperature (°C)", 0, 6000, false);
    } else {
      // atmosphere column (piecewise scale: 0–100 km takes 70% of the height)
      const yOf = (alt) => { const bot = A.y + A.h - 10, top = A.y + 10, hh = bot - top; return alt <= 100 ? bot - hh * 0.7 * alt / 100 : bot - hh * (0.7 + 0.3 * Math.min(1, (alt - 100) / 600)); };
      for (const l of ATMOS) { const y1 = yOf(Math.min(l.top, 700)), y0 = yOf(l.bottom); g.fillStyle = l.color; g.fillRect(A.x, y1, A.w, y0 - y1); }
      g.fillStyle = "#2f8f3a"; g.fillRect(A.x, A.y + A.h - 10, A.w, 10);
      g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(A.x, yOf(35), A.w, yOf(15) - yOf(35));
      g.font = "12px system-ui, sans-serif"; g.textAlign = "right";
      for (const l of ATMOS.slice(0, 4)) { const y = (yOf(l.bottom) + yOf(Math.min(l.top, 700))) / 2; g.fillStyle = l.name === "Troposphere" ? "#0f172a" : "#e5e7eb"; g.fillText(l.name, A.x + A.w - 8, y + 4); }
      g.textAlign = "left"; g.font = "11px system-ui, sans-serif";
      for (const f of FEATURES) { const y = yOf(f.alt); g.strokeStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.moveTo(A.x + 6, y); g.lineTo(A.x + 18, y); g.stroke(); g.fillStyle = f.alt < 12 ? "#0f172a" : "#f1f5f9"; g.fillText(f.name, A.x + 22, y + 4); }
      g.fillStyle = "rgba(255,255,255,.7)"; g.textAlign = "left"; g.fillText("(scale squeezed above 100 km)", A.x + 22, yOf(100) - 8);
      const ym = yOf(S.alt); g.strokeStyle = "#ec4899"; g.lineWidth = 3; g.beginPath(); g.moveTo(A.x, ym); g.lineTo(A.x + A.w, ym); g.stroke(); g.lineWidth = 1;
      g.fillStyle = "#ec4899"; g.beginPath(); g.arc(A.x + A.w * 0.6, ym, 7, 0, Math.PI * 2); g.fill();
      profile(g, B, col, T_AT.filter((p) => p[0] <= 140), 140, Math.min(S.alt, 140), "Height (km, to 140)", "Temperature (°C)", -100, 400, true);
    }
  }
  // temperature profile graph: x = temperature, y = depth (down) or altitude (up)
  function profile(g, B, col, tab, maxY, cur, yLab, xLab, tMin, tMax, up) {
    g.fillStyle = col.panel; g.fillRect(B.x, B.y, B.w, B.h);
    const l = B.x + 46, r = B.x + B.w - 12, t = B.y + 26, b = B.y + B.h - 34;
    const X = (T) => l + (r - l) * (T - tMin) / (tMax - tMin), Y = (v) => (up ? b - (b - t) * v / maxY : t + (b - t) * v / maxY);
    g.strokeStyle = col.line; g.strokeRect(l, t, r - l, b - t);
    g.fillStyle = col.muted; g.font = "10px system-ui, sans-serif"; g.textAlign = "center";
    const step = (tMax - tMin) / 4; for (let k = 0; k <= 4; k++) { const T = tMin + k * step; g.fillText(Math.round(T).toLocaleString("en-US"), X(T), b + 12); }
    g.textAlign = "right"; for (let k = 0; k <= 4; k++) { const v = maxY * k / 4; g.fillText(Math.round(v).toLocaleString("en-US"), l - 4, Y(v) + 3); }
    g.textAlign = "center"; g.fillStyle = col.text; g.font = "11px system-ui, sans-serif"; g.fillText(xLab, (l + r) / 2, B.y + B.h - 8);
    g.save(); g.translate(B.x + 10, (t + b) / 2); g.rotate(-Math.PI / 2); g.fillText(yLab, 0, 0); g.restore();
    if (tMin < 0) { g.strokeStyle = col.line; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(0), t); g.lineTo(X(0), b); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = "#ef4444"; g.lineWidth = 2.5; g.beginPath(); tab.forEach((p, i) => { const x = X(Math.max(tMin, Math.min(tMax, p[1]))), y = Y(p[0]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.lineWidth = 1;
    const Tc = lerpTable(tab, cur); g.strokeStyle = "#ec4899"; g.beginPath(); g.moveTo(l, Y(cur)); g.lineTo(r, Y(cur)); g.stroke();
    g.fillStyle = "#ec4899"; g.beginPath(); g.arc(X(Math.max(tMin, Math.min(tMax, Tc))), Y(cur), 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = col.text; g.textAlign = "left"; g.font = "12px system-ui, sans-serif"; g.fillText("Temperature profile", B.x + 8, B.y + 16);
  }
  function update() {
    let layer, T, Pk, state, note, extra = "";
    if (S.mode === "interior") {
      const L = model.interiorLayer(S.depth); layer = L.name; T = model.interiorTemp(S.depth); Pk = model.interiorPressure(S.depth) * 1e6; state = L.state; note = L.note;
      extra = `Density ${L.density}. ${S.depth < 100 ? "You are in the lithosphere (rigid plates)." : S.depth < 350 ? "You are in the asthenosphere (soft, slowly flowing)." : ""} Distance to the centre: ${Math.round(R_EARTH - S.depth).toLocaleString("en-US")} km.`;
      S.visitedLayers.add(L.name);
    } else {
      const L = model.atmosLayer(S.alt); layer = L.name; T = model.atmosTemp(S.alt); Pk = model.atmosPressure(S.alt); state = "gas (air)"; note = L.note;
      const near = FEATURES.filter((f) => Math.abs(f.alt - S.alt) < Math.max(1.5, S.alt * 0.08)).map((f) => f.name);
      extra = `${near.length ? "Nearby: " + near.join(", ") + ". " : ""}Air pressure here is ${(Pk / 101.325 * 100).toPrecision(2)}% of sea level.`;
      S.visitedLayers.add(L.name);
    }
    sLayer.set(layer); sTemp.set(Math.round(T).toLocaleString("en-US") + " °C"); sPres.set(fmtP(Pk)); sState.set(state.split(",")[0]);
    fill(card, h("h3", null, layer), h("p", null, note), h("p", { class: P + "note" }, extra));
    draw();
  }
  cv.draw = draw;
  showMode(); update();
  return {
    destroy() { cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const interior = S.mode === "interior"; return { mode: S.mode, depth: S.depth, alt: S.alt, layer: interior ? model.interiorLayer(S.depth).name : model.atmosLayer(S.alt).name,
      temp: interior ? model.interiorTemp(S.depth) : model.atmosTemp(S.alt), pressureGPa: interior ? model.interiorPressure(S.depth) : model.atmosPressure(S.alt) / 1e6, liquid: interior && model.interiorLayer(S.depth).name === "Outer core", visited: [...S.visitedLayers] }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const names = INTERIOR.map((l) => l.name), anames = ATMOS.slice(0, 4).map((l) => l.name);
  const builders = [
    () => { const L = r.pick(INTERIOR), d = r.int(L.top + 1, Math.min(L.bottom, 6371) - 1);
      return mc(r, `Which layer of Earth is found ${d.toLocaleString("en-US")} km below the surface?`, L.name, r.shuffle(names.filter((n) => n !== L.name)),
        ["Crust 0–35 km, upper mantle to 660 km, lower mantle to 2,890 km, outer core to 5,150 km, inner core to the centre (6,371 km).", "Compare the depth with those boundaries."], [`${d.toLocaleString("en-US")} km is between ${L.top.toLocaleString("en-US")} and ${L.bottom.toLocaleString("en-US")} km: the ${L.name.toLowerCase()}.`], { d }); },
    () => { const L = r.pick(ATMOS.slice(0, 4)), a = r.int(L.bottom + 1, Math.min(L.top, 400) - 1);
      return mc(r, `A balloon or spacecraft is ${a} km above sea level. Which layer of the atmosphere is it in?`, L.name, r.shuffle(anames.filter((n) => n !== L.name)),
        ["Troposphere 0–12 km, stratosphere 12–50 km, mesosphere 50–85 km, thermosphere above.", "Compare the height with those boundaries."], [`${a} km is in the ${L.name.toLowerCase()}.`], { a }); },
    () => mc(r, "Which layer of Earth is liquid?", "Outer core", names.filter((n) => n !== "Outer core"),
      ["Earthquake S-waves cannot travel through liquids.", "S-waves disappear in a layer deep inside Earth, around 2,900 km down."], ["The outer core is liquid iron and nickel. Its swirling motion makes Earth's magnetic field."], { kind: "liquid" }),
    () => mc(r, "Why does the stratosphere get warmer as you go higher?", "Ozone absorbs ultraviolet sunlight and heats the air", ["It is closer to the Sun", "Clouds trap heat there", "Hot air rises from the ground into it"],
      ["Which gas is concentrated in the stratosphere?", "That gas absorbs a type of sunlight."], ["Ozone in the stratosphere absorbs ultraviolet light, warming the upper stratosphere and protecting life below."], { kind: "ozone" }),
    () => { const km = r.pick([2, 3, 4, 5, 6]), drop = +(6.5 * km).toFixed(1);
      return { q: `In the troposphere the temperature drops about 6.5 °C for every kilometre you climb. If it is 20 °C at sea level, about what is the temperature ${km} km up?`, a: { kind: "num", value: +(20 - drop).toFixed(1), tol: 0.5 }, unit: "°C", data: { km },
        hints: [`Work out the drop: $6.5 \\times ${km}$.`, "Subtract it from 20 °C."], steps: [`Drop $= 6.5 \\times ${km} = ${drop}$ °C`, `$20 - ${drop} = ${+(20 - drop).toFixed(1)}$ °C`] }; },
    () => mc(r, "The inner core is hotter than the outer core. Why is it solid?", "The enormous pressure keeps the iron packed into a solid", ["It is made of rock, not metal", "It is cooler than the crust", "Water freezes it"],
      ["Pressure increases all the way to the centre.", "High pressure raises the temperature at which a material melts."], ["Pressure at the centre is about 3.6 million times sea-level air pressure, which raises iron's melting point above the actual temperature, so the inner core is solid."], { kind: "inner" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Layers of the Earth & sky", area: "science", category: "earth",
  grades: ["4", "5", "6", "7", "8", "9"], icon: "🌍",
  desc: "Dive to Earth's centre or climb into space and read the layer, temperature and pressure at every depth and height.",
  lesson: `# Earth in layers

**Inside**, Earth is layered like a peach. The **crust** is a thin rocky skin. Beneath it the **mantle** is hot rock that is solid but creeps slowly, carrying the tectonic plates. The **outer core** is liquid iron and nickel, and the **inner core** is solid metal, squeezed by enormous pressure. Going down, temperature and pressure both rise: the centre is about 5,500 °C.

We have never drilled through the crust (the deepest hole is about 12 km), so scientists learned about the deep layers from **earthquake waves**, which bend, speed up and slow down at each boundary.

**Above** us the atmosphere has layers too, sorted by how temperature changes with height: it **falls** through the troposphere (weather), **rises** in the stratosphere (ozone absorbs UV), **falls** in the mesosphere (meteors) and **rises** steeply in the thin thermosphere (auroras, the ISS). Air pressure falls the whole way: half of all the air is below about 5.5 km.

Move the slider or tap a layer to explore.`,
  mount,
  challenges: [
    { text: "Find the **liquid** layer inside Earth.", check: (s) => s.liquid, hint: "Go deeper than 2,890 km." },
    { text: "Go deep enough that the pressure is over **300 GPa**.", check: (s) => s.mode === "interior" && s.pressureGPa > 300, hint: "That's about 3 million atmospheres: try below about 4,900 km." },
    { text: "Find where the temperature **stops falling** as you go up (the top of the troposphere).", check: (s) => s.mode === "atmos" && s.alt >= 10.5 && s.alt <= 20, hint: "Climb past the jets: around 11–20 km the temperature stays near −56 °C." },
    { text: "Visit the height where the **ozone layer** is densest.", check: (s) => s.mode === "atmos" && s.alt >= 20 && s.alt <= 30, hint: "In the stratosphere, around 25 km (try the Ozone button)." },
    { text: "Visit the **International Space Station's** orbit.", check: (s) => s.mode === "atmos" && s.alt >= 380 && s.alt <= 440, hint: "About 400 km up, in the thermosphere." },
  ],
  quiz,
};
