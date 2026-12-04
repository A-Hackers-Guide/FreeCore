// Air pressure & wind: sea and land breezes from day/night heating, wind blowing from high to low
// pressure (stronger where isobars are tight), the Coriolis deflection (right in the north, left in
// the south), and the global circulation cells with trade winds, westerlies and polar easterlies.
const ID = "winds";
const P = "sim-winds-";

/* ------------------------------------------------------------------ model (pure) */
const OMEGA = 7.2921e-5; // Earth's rotation rate, rad/s
// Simple daily temperature curves (°C): land swings a lot, water hardly changes (it stores heat well).
const landTemp = (hour) => 18 + 8 * Math.sin((2 * Math.PI * (hour - 9)) / 24);
const seaTemp = (hour) => 18 + 1 * Math.sin((2 * Math.PI * (hour - 9)) / 24);
// Warm surface -> air rises -> lower pressure there; surface air flows in from the cooler side.
function breezeFromTemps(land, sea, calm = 1) { const d = land - sea; return Math.abs(d) < calm ? "calm" : d > 0 ? "sea breeze" : "land breeze"; }
const breezeAt = (hour) => breezeFromTemps(landTemp(hour), seaTemp(hour));
const lowPressureOver = (hour) => { const b = breezeAt(hour); return b === "sea breeze" ? "land" : b === "land breeze" ? "sea" : "neither"; };
// Wind speed from the pressure gradient (km/h, simplified scale): bigger difference or closer = stronger.
const windSpeed = (dpHpa, distKm) => (1100 * dpHpa) / Math.max(1, distKm);
const isobarSpacing = (dpHpa, distKm, interval = 4) => distKm / Math.max(1e-9, dpHpa / interval); // km between isobars
// Coriolis: moving air is deflected to the RIGHT in the Northern Hemisphere and LEFT in the Southern.
const coriolisSide = (lat) => (lat > 0 ? "right" : lat < 0 ? "left" : "none");
const coriolisParam = (lat) => 2 * OMEGA * Math.sin((lat * Math.PI) / 180);
// Rotate a wind vector [east, north] by the deflection (right = clockwise seen from above).
function deflectVector(v, lat, angleDeg = 55) {
  const s = coriolisSide(lat); if (s === "none") return [v[0], v[1]];
  const a = ((s === "right" ? -1 : 1) * angleDeg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  return [v[0] * c - v[1] * sn, v[0] * sn + v[1] * c];
}
// Global surface winds by latitude band (three-cell model).
function windBand(lat) { const a = Math.abs(lat); return a < 30 ? "trade winds" : a < 60 ? "westerlies" : "polar easterlies"; }
function cellAt(lat) { const a = Math.abs(lat); return a < 30 ? "Hadley" : a < 60 ? "Ferrel" : "Polar"; }
function windFrom(lat) { const n = lat >= 0, b = windBand(lat); return b === "westerlies" ? (n ? "southwest" : "northwest") : n ? "northeast" : "southeast"; }
// Which way surface air would flow if Earth did not spin (straight along the meridians).
function windFromNoSpin(lat) { const n = lat >= 0, b = windBand(lat); return b === "westerlies" ? (n ? "south" : "north") : n ? "north" : "south"; }
function pressureBelt(lat) {
  const belts = [[0, "equatorial low (doldrums)"], [30, "subtropical high (horse latitudes)"], [-30, "subtropical high (horse latitudes)"], [60, "subpolar low"], [-60, "subpolar low"], [90, "polar high"], [-90, "polar high"]];
  for (const [l, n] of belts) if (Math.abs(lat - l) <= 5) return n;
  return null;
}
export const model = { OMEGA, landTemp, seaTemp, breezeFromTemps, breezeAt, lowPressureOver, windSpeed, isobarSpacing, coriolisSide, coriolisParam, deflectVector, windBand, cellAt, windFrom, windFromNoSpin, pressureBelt };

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
.${P}grp[hidden]{display:none}
.${P}big{font-size:1.2rem;font-weight:700}
`;
const hhmm = (h) => { const H = Math.floor(h) % 24, M = Math.round((h - Math.floor(h)) * 60); return `${String(H).padStart(2, "0")}:${String(M === 60 ? 0 : M).padStart(2, "0")}`; };

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { mode: "breeze", hour: 9, dayPlay: false, dp: 12, dist: 800, coriolis: false, hemi: "N", lat: 45, phase: 0 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const NPART = ctx.lowEnd ? 40 : 120;
  let parts = [];
  const seedParts = () => { parts = Array.from({ length: NPART }, (_, i) => ({ a: (i * 0.618) % 1, b: (i * 0.377) % 1, life: (i * 0.29) % 1 })); };
  seedParts();

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const cv = makeCanvas(stage, (w) => clamp(w * 0.62, 240, 520), "Wind diagram");
  const modeSeg = seg("View", [{ v: "breeze", t: "Sea & land breeze" }, { v: "pressure", t: "Pressure map" }, { v: "global", t: "Global winds" }], S.mode, (v) => { S.mode = v; seedParts(); showGroups(); refresh(); changed(); start(); });

  const hourSl = slider("Time of day", 0, 24, 0.25, S.hour, (v) => hhmm(v), (v) => { S.hour = v; refresh(); changed(); });
  const dayBtn = btn(ctx.reducedMotion ? "+3 hours" : "Play a day", () => {
    if (ctx.reducedMotion) { S.hour = (S.hour + 3) % 24; hourSl.set(S.hour); refresh(); changed(); return; }
    S.dayPlay = !S.dayPlay; dayBtn.textContent = S.dayPlay ? "Pause the day" : "Play a day"; dayBtn.setAttribute("aria-pressed", String(S.dayPlay)); start();
  });
  const dpSl = slider("Pressure difference (high − low)", 4, 32, 1, S.dp, (v) => v + " hPa", (v) => { S.dp = v; refresh(); changed(); });
  const distSl = slider("Distance between the centres", 200, 1200, 50, S.dist, (v) => v + " km", (v) => { S.dist = v; refresh(); changed(); });
  const corT = toggle("Earth's spin (Coriolis effect)", false, (v) => { S.coriolis = v; refresh(); changed(); });
  const hemiSeg = seg("Hemisphere", [{ v: "N", t: "Northern" }, { v: "S", t: "Southern" }], S.hemi, (v) => { S.hemi = v; refresh(); changed(); });
  const latSl = slider("Latitude", -90, 90, 1, S.lat, (v) => (v === 0 ? "0° (equator)" : `${Math.abs(v)}° ${v > 0 ? "N" : "S"}`), (v) => { S.lat = v; refresh(); changed(); });
  const corT2 = toggle("Earth's spin (Coriolis effect)", false, (v) => { S.coriolis = v; corT.set(v); refresh(); changed(); });
  const gBreeze = h("div", { class: P + "grp " + P + "controls" }, hourSl.el, h("div", { class: P + "btns" }, dayBtn));
  const gPress = h("div", { class: P + "grp " + P + "controls" }, dpSl.el, distSl.el, h("div", { class: P + "btns" }, corT.el), hemiSeg.el);
  const gGlobal = h("div", { class: P + "grp " + P + "controls" }, latSl.el, h("div", { class: P + "btns" }, corT2.el));
  const groups = { breeze: gBreeze, pressure: gPress, global: gGlobal };
  function showGroups() { for (const k in groups) groups[k].hidden = k !== S.mode; corT.set(S.coriolis); corT2.set(S.coriolis); }

  wrap.append(modeSeg.el, h("div", { class: P + "cols" }, stage, info), gBreeze, gPress, gGlobal,
    h("p", { class: P + "note" }, "Simplified model: smooth made-up temperature curves, a two-centre pressure map on a rough wind-speed scale, and an idealised three-cell circulation. Real weather is messier: land and sea shapes, mountains and seasons all bend the pattern."));
  root.append(wrap);

  function refresh() {
    const kids = [];
    if (S.mode === "breeze") {
      const L = landTemp(S.hour), Sea = seaTemp(S.hour), b = breezeAt(S.hour);
      kids.push(h("h3", null, b === "calm" ? "Calm" : b === "sea breeze" ? "Sea breeze 🌊→🏖️" : "Land breeze 🏖️→🌊"),
        h("p", null, `At ${hhmm(S.hour)} the land is ${L.toFixed(1)} °C and the sea is ${Sea.toFixed(1)} °C.`),
        h("p", null, b === "sea breeze" ? "The land heats up faster than the water, so the air above it warms, expands and rises, leaving lower pressure over the land. Cooler, denser air from over the sea flows in to replace it." : b === "land breeze" ? "At night the land loses heat quickly but the sea stays mild. Air rises over the warmer sea, so pressure is lower there, and cool air drifts off the land out to sea." : "Land and sea are almost the same temperature, so there is hardly any pressure difference and the air is nearly still."),
        h("p", { class: P + "note" }, "Water needs much more energy to change temperature than rock and soil (it has a high specific heat capacity), and sunlight warms it through a deep, mixing layer."));
    } else if (S.mode === "pressure") {
      const w = windSpeed(S.dp, S.dist), sp = isobarSpacing(S.dp, S.dist);
      kids.push(h("h3", null, "High to low"), h("p", null, "Air is pushed from high pressure toward low pressure (the pressure-gradient force). Each line is an isobar, joining places with the same pressure, drawn every 4 hPa."),
        h("p", null, "Wind between the centres: ", h("span", { class: P + "big" }, `${Math.round(w)} km/h`), ` (isobars about ${Math.round(sp)} km apart). ${w >= 80 ? "Gale-force: the isobars are packed tightly." : "Squeeze the isobars closer for stronger wind."}`),
        h("p", null, S.coriolis ? `With Earth spinning, moving air is deflected to the ${S.hemi === "N" ? "right" : "left"}: winds spiral ${S.hemi === "N" ? "anticlockwise" : "clockwise"} into the low and ${S.hemi === "N" ? "clockwise" : "anticlockwise"} out of the high, crossing the isobars at an angle (friction near the ground stops them running exactly along the lines).` : "Without Earth's spin the wind blows straight across the isobars from high to low."));
    } else {
      const b = windBand(S.lat), belt = pressureBelt(S.lat);
      kids.push(h("h3", null, `${Math.abs(S.lat)}° ${S.lat > 0 ? "N" : S.lat < 0 ? "S" : ""}: ${b}`),
        h("p", null, `Circulation cell: ${cellAt(S.lat)} cell. Surface wind blows from the ${S.coriolis ? windFrom(S.lat) : windFromNoSpin(S.lat)}.`),
        belt ? h("p", null, `You are near the ${belt}: winds here are light and changeable.`) : null,
        h("p", { class: P + "note" }, S.coriolis ? "Turn the spin off to see where the air would go on a non-rotating Earth." : "Turn on Earth's spin: the north–south flows are bent into easterly and westerly winds."),
        h("p", { class: P + "note" }, "Hadley cells: warm air rises at the equator, flows poleward high up and sinks near 30°. Polar cells: cold air sinks at the poles and spreads out. Ferrel cells sit between them."));
    }
    fill(info, kids);
    draw();
  }

  // --- pressure field (map units km, 2000 × 1400)
  const MW = 2000, MH = 1400;
  const centres = () => ({ H: [MW / 2 - S.dist / 2, MH / 2], L: [MW / 2 + S.dist / 2, MH / 2] });
  function pressure(x, y) {
    const { H, L } = centres(), s2 = 2 * Math.pow(Math.max(160, S.dist * 0.55), 2);
    return 1013 + (S.dp / 2) * (Math.exp(-((x - H[0]) ** 2 + (y - H[1]) ** 2) / s2) - Math.exp(-((x - L[0]) ** 2 + (y - L[1]) ** 2) / s2));
  }
  function windAt(x, y) {
    const e = 10, gx = (pressure(x + e, y) - pressure(x - e, y)) / (2 * e), gy = (pressure(x, y + e) - pressure(x, y - e)) / (2 * e);
    let v = [-gx, -gy]; // toward low pressure (screen coords, y down)
    if (S.coriolis) { const lat = S.hemi === "N" ? 45 : -45; const m = deflectVector([v[0], -v[1]], lat); v = [m[0], -m[1]]; }
    return v;
  }
  const cache = { key: "", segs: [] };
  function isolines(out, level) {
    const N = ctx.lowEnd ? 40 : 70, M = Math.round(N * MH / MW), dx = MW / N, dy = MH / M;
    const val = []; for (let j = 0; j <= M; j++) { val.push([]); for (let i = 0; i <= N; i++) val[j].push(pressure(i * dx, j * dy) - level); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = val[j][i], b = val[j][i + 1], c = val[j + 1][i + 1], d = val[j + 1][i], pts = [];
      const edge = (v1, v2, x1, y1, x2, y2) => { if ((v1 < 0) !== (v2 < 0)) { const t = v1 / (v1 - v2); pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]); } };
      const x0 = i * dx, y0 = j * dy;
      edge(a, b, x0, y0, x0 + dx, y0); edge(b, c, x0 + dx, y0, x0 + dx, y0 + dy); edge(d, c, x0, y0 + dy, x0 + dx, y0 + dy); edge(a, d, x0, y0, x0, y0 + dy);
      for (let k = 0; k + 1 < pts.length; k += 2) out.push([pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]]);
    }
  }
  function arrowHead(g, x, y, ang, sz, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x + Math.cos(ang) * sz, y + Math.sin(ang) * sz); g.lineTo(x + Math.cos(ang + 2.5) * sz * 0.8, y + Math.sin(ang + 2.5) * sz * 0.8); g.lineTo(x + Math.cos(ang - 2.5) * sz * 0.8, y + Math.sin(ang - 2.5) * sz * 0.8); g.fill(); }

  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W || !g) return;
    g.clearRect(0, 0, W, H);
    if (S.mode === "breeze") drawBreeze(g, W, H); else if (S.mode === "pressure") drawPressure(g, W, H); else drawGlobal(g, W, H);
  }
  function drawBreeze(g, W, H) {
    const day = S.hour >= 6 && S.hour <= 18, ground = H * 0.72, coast = W * 0.5, b = breezeAt(S.hour);
    const sky = g.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, day ? "#7cc4f5" : "#0f1a3a"); sky.addColorStop(1, day ? "#cfeafc" : "#24345e"); g.fillStyle = sky; g.fillRect(0, 0, W, ground);
    // sun / moon arc
    const f = day ? (S.hour - 6) / 12 : (((S.hour - 18) % 24) + 24) % 24 / 12, ang = Math.PI * (1 - f), cx = W / 2 + Math.cos(ang) * W * 0.4, cy = ground - Math.sin(ang) * ground * 0.8;
    g.fillStyle = day ? "#fde047" : "#e5e7eb"; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.fill();
    if (!day) { g.fillStyle = "#0f1a3a"; g.beginPath(); g.arc(cx + 6, cy - 4, 12, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#8b6b43"; g.fillRect(0, ground, coast, H - ground); g.fillStyle = "#5c9a46"; g.fillRect(0, ground, coast, 6);
    g.fillStyle = "#2f7fd1"; g.fillRect(coast, ground + 8, W - coast, H - ground - 8);
    const lt = landTemp(S.hour), st = seaTemp(S.hour);
    label(g, `land ${lt.toFixed(1)} °C`, coast * 0.5, H - 12, "#fff", "center", 13); label(g, `sea ${st.toFixed(1)} °C`, coast + (W - coast) * 0.5, H - 12, "#fff", "center", 13);
    if (b !== "calm") {
      const warmX = b === "sea breeze" ? coast * 0.5 : coast + (W - coast) * 0.5, coolX = b === "sea breeze" ? coast + (W - coast) * 0.5 : coast * 0.5;
      label(g, "L", warmX, ground - 10, "#fecaca", "center", 20); label(g, "H", coolX, ground - 10, "#bfdbfe", "center", 20);
      // circulation loop (ellipse), direction: surface from cool to warm, rising over warm
      const ex = W / 2, ey = ground - H * 0.3, rx = Math.abs(warmX - coolX) / 2 + 10, ry = H * 0.24, dir = warmX < coolX ? -1 : 1;
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2; g.beginPath(); g.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;
      const strength = Math.min(1, Math.abs(lt - st) / 6);
      for (const p of parts) { const t = (p.a + S.phase * 0.08 * (0.3 + strength)) % 1, th = Math.PI / 2 + dir * t * Math.PI * 2; g.fillStyle = "rgba(255,255,255,.9)"; g.beginPath(); g.arc(ex + Math.cos(th) * rx * (0.85 + p.b * 0.3), ey + Math.sin(th) * ry * (0.85 + p.b * 0.3), 2, 0, Math.PI * 2); g.fill(); }
      // big surface arrow
      const ay = ground - 26, x1 = coolX, x2 = warmX; g.strokeStyle = "#fff"; g.lineWidth = 4; g.beginPath(); g.moveTo(x1, ay); g.lineTo(x2 - Math.sign(x2 - x1) * 16, ay); g.stroke(); g.lineWidth = 1; arrowHead(g, x2 - Math.sign(x2 - x1) * 10, ay, x2 > x1 ? 0 : Math.PI, 14, "#fff");
      label(g, b, (x1 + x2) / 2, ay - 12, "#fff", "center", 14);
      label(g, "warm air rises", warmX, ey - ry - 8, "#fff"); label(g, "cool air sinks", coolX, ey - ry - 8, "#fff");
    } else label(g, "calm: land and sea at nearly the same temperature", W / 2, ground - 30, "#fff", "center", 14);
    label(g, hhmm(S.hour), 10, 20, "#fff", "left", 14);
  }
  function drawPressure(g, W, H) {
    const th = themeColors(root), sc = Math.min(W / MW, H / MH), ox = (W - MW * sc) / 2, oy = (H - MH * sc) / 2, X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
    g.fillStyle = "#e8f1e4"; g.fillRect(X(0), Y(0), MW * sc, MH * sc);
    g.strokeStyle = "#475569"; g.lineWidth = 1.2;
    const key = `${S.dp}|${S.dist}`;
    if (cache.key !== key) { cache.key = key; cache.segs = []; for (let lvl = 1013 - 40; lvl <= 1013 + 40; lvl += 4) isolines(cache.segs, lvl); }
    g.beginPath(); for (const sg of cache.segs) { g.moveTo(X(sg[0]), Y(sg[1])); g.lineTo(X(sg[2]), Y(sg[3])); } g.stroke();
    g.lineWidth = 1;
    const { H: hc, L: lc } = centres();
    label(g, "H", X(hc[0]), Y(hc[1]) + 8, "#1d4ed8", "center", 26); label(g, "L", X(lc[0]), Y(lc[1]) + 8, "#dc2626", "center", 26);
    label(g, `${(1013 + S.dp / 2).toFixed(0)} hPa`, X(hc[0]), Y(hc[1]) + 26, "#1e3a8a", "center", 11); label(g, `${(1013 - S.dp / 2).toFixed(0)} hPa`, X(lc[0]), Y(lc[1]) + 26, "#7f1d1d", "center", 11);
    // wind arrows on a grid
    const step = ctx.lowEnd ? 260 : 190; let vmax = 1e-9;
    const grid = []; for (let y = step / 2; y < MH; y += step) for (let x = step / 2; x < MW; x += step) { const v = windAt(x, y), m = Math.hypot(v[0], v[1]); vmax = Math.max(vmax, m); grid.push([x, y, v, m]); }
    for (const [x, y, v, m] of grid) { if (m < vmax * 0.06) continue; const len = 8 + 22 * (m / vmax), a = Math.atan2(v[1], v[0]), px = X(x), py = Y(y); g.strokeStyle = "rgba(15,23,42,.65)"; g.lineWidth = 2; g.beginPath(); g.moveTo(px - Math.cos(a) * len / 2, py - Math.sin(a) * len / 2); g.lineTo(px + Math.cos(a) * len / 2, py + Math.sin(a) * len / 2); g.stroke(); g.lineWidth = 1; arrowHead(g, px + Math.cos(a) * len / 2, py + Math.sin(a) * len / 2, a, 6, "rgba(15,23,42,.75)"); }
    // moving air parcels
    g.fillStyle = "rgba(14,116,144,.85)";
    for (const p of parts) { const x = p.a * MW, y = p.b * MH; g.beginPath(); g.arc(X(x), Y(y), 2, 0, Math.PI * 2); g.fill(); }
    label(g, S.coriolis ? `${S.hemi === "N" ? "Northern" : "Southern"} Hemisphere: deflected to the ${S.hemi === "N" ? "right" : "left"}` : "No spin: straight from high to low", 10, 18, "#0f172a", "left", 12);
  }
  function stepParts(dt) {
    if (S.mode !== "pressure") return;
    const probe = windAt(MW / 2, MH / 2), vmax = Math.hypot(probe[0], probe[1]) || 1e-9;
    const speed = windSpeed(S.dp, S.dist);
    for (const p of parts) {
      const v = windAt(p.a * MW, p.b * MH), m = Math.hypot(v[0], v[1]) / vmax;
      const k = dt * (40 + speed * 3) * Math.min(2, m);
      if (m > 1e-6) { p.a += (v[0] / Math.hypot(v[0], v[1])) * k / MW; p.b += (v[1] / Math.hypot(v[0], v[1])) * k / MH; }
      p.life -= dt * 0.25;
      const { L } = centres();
      if (p.life <= 0 || p.a < 0 || p.a > 1 || p.b < 0 || p.b > 1 || Math.hypot(p.a * MW - L[0], p.b * MH - L[1]) < 40) { p.life = 0.6 + Math.random() * 0.8; const { H: hc } = centres(), ang = Math.random() * Math.PI * 2, r = 30 + Math.random() * S.dist * 0.6; p.a = clamp((hc[0] + Math.cos(ang) * r) / MW, 0, 1); p.b = clamp((hc[1] + Math.sin(ang) * r) / MH, 0, 1); }
    }
  }
  function drawGlobal(g, W, H) {
    const th = themeColors(root), R = Math.min(H * 0.44, W * 0.32), cx = W * 0.42, cy = H / 2;
    const yAt = (lat) => cy - R * Math.sin((lat * Math.PI) / 180), xHalf = (lat) => R * Math.cos((lat * Math.PI) / 180);
    g.fillStyle = "#0b1730"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#2b6cb0"; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    // band shading
    const bands = [[0, 30, "rgba(250,204,21,.22)"], [30, 60, "rgba(74,222,128,.2)"], [60, 90, "rgba(226,232,240,.28)"]];
    for (const [a, b, col] of bands) for (const s of [1, -1]) { g.fillStyle = col; g.beginPath(); const steps = 24; for (let i = 0; i <= steps; i++) { const l = s * (a + (b - a) * i / steps); g.lineTo(cx - xHalf(l), yAt(l)); } for (let i = steps; i >= 0; i--) { const l = s * (a + (b - a) * i / steps); g.lineTo(cx + xHalf(l), yAt(l)); } g.closePath(); g.fill(); }
    g.strokeStyle = "rgba(255,255,255,.5)"; for (const l of [-60, -30, 0, 30, 60]) { g.beginPath(); g.moveTo(cx - xHalf(l), yAt(l)); g.lineTo(cx + xHalf(l), yAt(l)); g.stroke(); label(g, l === 0 ? "0°" : `${Math.abs(l)}°${l > 0 ? "N" : "S"}`, cx - xHalf(l) - 6, yAt(l) + 4, "#e2e8f0", "right", 11); }
    // surface wind arrows (left part of the disc) for band centres
    for (const l of [-75, -45, -15, 15, 45, 75]) {
      const from = S.coriolis ? windFrom(l) : windFromNoSpin(l);
      const dirs = { north: [0, 1], south: [0, -1], northeast: [0.7, 0.7], southeast: [0.7, -0.7], southwest: [-0.7, -0.7], northwest: [-0.7, 0.7] }; // unit vectors (east, north) pointing to where the wind comes FROM
      const to = dirs[from].map((c) => -c); // the wind blows the opposite way
      const v = [to[0], to[1]];
      for (const k of [-0.45, 0, 0.45]) { const x = cx + k * xHalf(l), y = yAt(l), len = R * 0.12, a = Math.atan2(-v[1], v[0]); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2); g.lineTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2); g.stroke(); g.lineWidth = 1; arrowHead(g, x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2, a, 6, "#fff"); }
      const name = windBand(l); label(g, name, cx + xHalf(l) * 0.62 + R * 0.05, yAt(l) - 9, "#fef9c3", "center", 11);
    }
    // circulation cells drawn as loops beside the globe (right side)
    const lx = cx + R + 16, lw = Math.min(W - lx - 10, R * 0.55);
    if (lw > 30) {
      const cells = [[0, 30, "Hadley", 1], [30, 60, "Ferrel", -1], [60, 90, "Polar", 1]];
      for (const s of [1, -1]) for (const [a, b, n, d] of cells) {
        const y1 = yAt(s * a), y2 = yAt(s * b), ymid = (y1 + y2) / 2, ry = Math.abs(y2 - y1) / 2 - 3;
        g.strokeStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.ellipse(lx + lw / 2, ymid, lw / 2, Math.max(4, ry), 0, 0, Math.PI * 2); g.stroke();
        // left edge of each loop = surface, right edge = high up. Hadley & Polar (d = 1) turn anticlockwise on
        // screen in the north (rise on the equator side, return along the ground); Ferrel turns the other way.
        const th0 = S.phase * 0.9 * -d * s;
        for (let k = 0; k < 3; k++) { const aa = th0 + k * 2.094; g.fillStyle = "#fde047"; g.beginPath(); g.arc(lx + lw / 2 + Math.cos(aa) * lw / 2, ymid + Math.sin(aa) * Math.max(4, ry), 2.5, 0, Math.PI * 2); g.fill(); }
        label(g, n, lx + lw / 2, ymid + 4, "#fff", "center", 11);
      }
    }
    // selected latitude
    const y = yAt(S.lat); g.strokeStyle = "#f472b6"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - xHalf(S.lat) - 10, y); g.lineTo(cx + xHalf(S.lat) + 10, y); g.stroke(); g.lineWidth = 1;
    label(g, `${Math.abs(S.lat)}°${S.lat > 0 ? "N" : S.lat < 0 ? "S" : ""}`, cx + xHalf(S.lat) + 14, y + 4, "#fbcfe8", "left", 12);
    label(g, S.coriolis ? "spinning Earth" : "no spin (imaginary)", 10, 18, "#e2e8f0", "left", 12);
    void th;
  }

  const loop = makeLoop((dt) => {
    S.phase += dt;
    if (S.dayPlay && S.mode === "breeze") { S.hour = (S.hour + dt * 1.6) % 24; hourSl.set(+S.hour.toFixed(2)); S.acc = (S.acc || 0) + dt; if (S.acc > 0.5) { S.acc = 0; refresh(); changed(); return; } }
    stepParts(dt);
    draw();
  });
  function start() { if (!ctx.reducedMotion) loop.start(); }
  cv.draw = draw;
  showGroups(); refresh(); start();
  return {
    destroy() { loop.destroy(); cv.destroy(); wrap.remove(); },
    state() {
      const lat = S.hemi === "N" ? 45 : -45;
      return { mode: S.mode, hour: S.hour, landT: landTemp(S.hour), seaT: seaTemp(S.hour), breeze: breezeAt(S.hour), dp: S.dp, dist: S.dist, wind: windSpeed(S.dp, S.dist), coriolis: S.coriolis, hemi: S.hemi, deflect: S.coriolis ? coriolisSide(lat) : "none", lat: S.lat, band: windBand(S.lat), cell: cellAt(S.lat), from: windFrom(S.lat) };
    },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => mc(r, "Which way does wind blow at the ground?", "From areas of high pressure toward areas of low pressure",
      ["From low pressure toward high pressure", "Always from west to east", "Only from the sea toward the land"],
      ["Air is squeezed more tightly where pressure is high.", "Think of letting air out of a balloon."], ["Air moves from where it is crowded (high pressure) toward where there is less (low pressure). That flow is wind."], { topic: "pgf" }),
    () => mc(r, "On a weather map, where would you expect the strongest winds?", "Where the isobars are packed closest together",
      ["Where the isobars are far apart", "Exactly at the centre of a high", "Wherever the pressure is 1013 hPa"],
      ["Isobars join places with equal pressure.", "Close lines mean the pressure changes quickly over a short distance."], ["Tightly packed isobars mean a steep pressure gradient: a big pressure change over a short distance pushes the air harder, so the wind is stronger."], { topic: "isobars" }),
    () => { const n = r.chance(), hemi = n ? "Northern" : "Southern", right = n ? "To the right" : "To the left";
      return mc(r, `Because Earth spins, which way are winds deflected in the **${hemi} Hemisphere**?`, right, [n ? "To the left" : "To the right", "Not at all", "Straight upward"],
        ["The Coriolis effect depends on the hemisphere.", "Its direction flips at the equator."], [`In the ${hemi} Hemisphere moving air curves ${n ? "right" : "left"} of its path (and there is no deflection right at the equator).`], { hemi: n ? "N" : "S" }); },
    () => { const band = r.pick(["trade winds", "westerlies", "polar easterlies"]), s = r.chance() ? 1 : -1;
      const lat = s * (band === "trade winds" ? r.int(8, 25) : band === "westerlies" ? r.int(35, 55) : r.int(65, 85));
      const nm = `${Math.abs(lat)}° ${lat > 0 ? "N" : "S"}`;
      return mc(r, `Which global wind belt blows at the surface near latitude **${nm}**?`, windBand(lat).replace(/^./, (c) => c.toUpperCase()), ["Trade winds", "Westerlies", "Polar easterlies", "Doldrums (no steady wind)"].filter((x) => x.toLowerCase() !== windBand(lat)),
        ["Belts change at about 30° and 60°.", "0–30°: trade winds; 30–60°: westerlies; 60–90°: polar easterlies."], [`${nm} lies in the ${cellAt(lat)} cell, where the surface winds are the ${windBand(lat)}, blowing from the ${windFrom(lat)}.`], { lat }); },
    () => { const day = r.chance(), when = day ? "a sunny afternoon" : "a clear night";
      return mc(r, `At the coast on **${when}**, which way does the breeze usually blow?`, day ? "From the sea toward the land" : "From the land toward the sea", [day ? "From the land toward the sea" : "From the sea toward the land", "Straight up into the sky", "There is never any breeze at the coast"],
        ["Which warms up and cools down faster: land or water?", "Air rises over the warmer surface, making lower pressure there."], [day ? "By day the land gets warmer than the sea, so air rises over the land and cooler sea air blows in: a sea breeze." : "At night the land cools below the sea's temperature, so air rises over the sea and air flows from the land out to sea: a land breeze."], { day }); },
    () => mc(r, "Why does land heat up and cool down faster than the sea?", "Water needs much more energy to change its temperature, and its heat is spread through a deep layer",
      ["Land is closer to the Sun", "Water reflects all sunlight", "Sand makes its own heat"],
      ["Think about the sand and the water at a beach in the afternoon.", "Compare their specific heat capacities."], ["Water has a high specific heat capacity and mixes, so the Sun's energy is shared through a thick layer. Land heats only a thin surface layer, which warms quickly and cools quickly."], { topic: "heat" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Air pressure & winds", area: "science", category: "earth",
  grades: ["5", "6", "7", "8", "9", "10", "11"], icon: "🌬️",
  desc: "Make sea and land breezes, push air from high to low pressure, switch on Earth's spin and explore the global wind belts.",
  topics: ["wind", "winds", "air pressure", "weather", "sea breeze", "land breeze", "coriolis effect", "isobars", "global winds", "atmosphere", "convection", "climate"],
  lesson: `# Why the wind blows

Wind is air moving from **high pressure** to **low pressure**. Pressure differences come mostly from uneven heating: warm air expands, becomes less dense and rises, leaving lower pressure at the surface; cool, dense air sinks and builds higher pressure.

**Sea and land breezes.** Land warms up and cools down much faster than water. On a sunny day the land is warmer, air rises over it and cooler air flows in from the sea: a **sea breeze**. At night the land is cooler than the sea, so the flow reverses: a **land breeze**.

**Isobars** on a weather map join places with equal pressure. The closer together they are, the steeper the pressure gradient and the **stronger the wind**.

**The Coriolis effect.** Because Earth spins, moving air is deflected: to the **right in the Northern Hemisphere** and to the **left in the Southern Hemisphere** (none at the equator). That is why winds spiral round highs and lows instead of blowing straight in.

**Global circulation.** Strong heating at the equator drives three loops of air in each hemisphere: **Hadley**, **Ferrel** and **Polar** cells. At the surface they give the **trade winds** (0–30°), the **westerlies** (30–60°) and the **polar easterlies** (60–90°).

**What to try:** play a day at the beach, squeeze the isobars on the pressure map, flip between hemispheres with the spin on, and slide the latitude across the globe.`,
  mount,
  challenges: [
    { text: "Make a **sea breeze**.", check: (s) => s.mode === "breeze" && s.breeze === "sea breeze", hint: "Move the time to the afternoon, when the land is warmest." },
    { text: "Make a **land breeze**.", check: (s) => s.mode === "breeze" && s.breeze === "land breeze", hint: "Try the middle of the night." },
    { text: "Make **gale-force** wind (80 km/h or more) on the pressure map.", check: (s) => s.mode === "pressure" && s.wind >= 80, hint: "Increase the pressure difference and bring the high and low closer together." },
    { text: "Turn on Earth's spin in the **Southern Hemisphere** and see the wind bend **left**.", check: (s) => s.mode === "pressure" && s.coriolis && s.hemi === "S", hint: "On the pressure map, switch on the Coriolis effect and choose Southern." },
    { text: "Find the **westerlies** in the **Southern Hemisphere**.", check: (s) => s.mode === "global" && s.lat <= -30 && s.lat > -60, hint: "Slide the latitude to between 30° S and 60° S." },
    { text: "Find the **trade winds**.", check: (s) => s.mode === "global" && Math.abs(s.lat) < 30, hint: "Trade winds blow between the equator and about 30°." },
  ],
  quiz,
};
