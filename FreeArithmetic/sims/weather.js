// Weather: air masses and fronts (cold / warm front cross-sections passing a town, high and low
// pressure systems, make-a-forecast mode) plus a station-model reader with a relative-humidity estimate.
const ID = "weather";
const P = "sim-weather-";

/* ------------------------------------------------------------------ model (pure) */
// relative humidity from temperature and dew point (°C), Magnus formula
const magnus = (T) => Math.exp(17.625 * T / (243.04 + T));
function townWeather(front, d) {
  // d = distance (km) of the town AHEAD of the front's ground position: d > 0 not yet passed, d < 0 passed
  if (front === "cold") {
    if (d > 0) return { temp: 24, dew: 18, pressure: +(1004 + Math.min(d, 300) / 300 * 6).toFixed(1), trend: "falling",
      sky: d < 60 ? "towering thunderclouds (cumulonimbus)" : d < 200 ? "clouds building" : "hazy sunshine, warm and humid",
      precip: d < 60 ? "heavy showers and thunderstorms" : "none", wind: "from the south-west" };
    return { temp: d > -80 ? 18 : 15, dew: d > -80 ? 10 : 5, pressure: +(1004 + Math.min(-d, 300) / 300 * 12).toFixed(1), trend: "rising",
      sky: d > -40 ? "showers ending, clouds breaking" : "clear, crisp and dry", precip: d > -40 ? "showers ending" : "none", wind: "from the north-west, gusty" };
  }
  if (front === "warm") {
    if (d > 0) return { temp: 10, dew: d < 300 ? 9 : 5, pressure: +(1002 + Math.min(d, 1000) / 1000 * 10).toFixed(1), trend: "falling",
      sky: d < 300 ? "low grey layer cloud (nimbostratus)" : d < 650 ? "thickening grey sheet (altostratus)" : d < 1000 ? "thin high wisps (cirrus)" : "fair and cool",
      precip: d < 300 ? "steady rain or drizzle for hours" : "none", wind: "from the south-east" };
    return { temp: 18, dew: 15, pressure: 1002, trend: "steady", sky: "partly cloudy, warm and humid", precip: d > -30 ? "drizzle ending" : "none", wind: "from the south-west" };
  }
  return null;
}
export const model = {
  rh: (T, Td) => Math.max(0, Math.min(100, 100 * magnus(Math.min(Td, T)) / magnus(T))),
  // station-model pressure code: last three digits of the pressure in tenths of a hectopascal (mb)
  pressureCode: (p) => String(Math.round(p * 10) % 1000).padStart(3, "0"),
  decodePressure: (code) => { const c = Number(code); return c >= 500 ? 900 + c / 10 : 1000 + c / 10; },
  // wind barb parts for a speed in knots (rounded to 5): pennant = 50, long barb = 10, short barb = 5
  barbs(kt) { const s = Math.round(kt / 5) * 5; return { pennants: Math.floor(s / 50), full: Math.floor((s % 50) / 10), half: s % 10 >= 5 ? 1 : 0, speed: s }; },
  townWeather,
  FRONTS: {
    cold: { speed: 35, slope: "steep", after: "cooler", rain: "short and heavy" },
    warm: { speed: 20, slope: "gentle", after: "warmer", rain: "long and steady" },
  },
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
.${P}tabs{display:flex;gap:6px;flex-wrap:wrap}
.${P}cols{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:880px){.${P}cols{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
.${P}ok{color:#16a34a;font-weight:700}.${P}bad{color:#dc2626;font-weight:700}
`;
const KM_PER_H = { cold: 35, warm: 20 };
const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { tab: "fronts", system: "cold", hours: 0, playing: false, hemi: "N", forecast: { temp: null, rain: null }, forecastLocked: false, forecastResult: null, passedSeen: false,
    T: 22, Td: 12, p: 1013.2, wdir: 220, wspd: 15, oktas: 4, spin: 0 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const tabs = seg("Mode", [{ v: "fronts", t: "Fronts & pressure" }, { v: "station", t: "Station model" }], S.tab, (v) => { S.tab = v; showTab(); changed(); });

  /* ---------- fronts panel */
  const frontsBox = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => Math.max(250, Math.min(w * 0.55, 480)), "Cross-section of a weather front moving toward a town");
  const townCard = h("div", { class: P + "card", "aria-live": "polite" });
  const sysSeg = seg("Weather maker", [{ v: "cold", t: "Cold front" }, { v: "warm", t: "Warm front" }, { v: "high", t: "High pressure" }, { v: "low", t: "Low pressure" }], S.system, (v) => { S.system = v; resetFront(); changed(); });
  const hemiSeg = seg("Hemisphere (for highs & lows)", [{ v: "N", t: "Northern" }, { v: "S", t: "Southern" }], S.hemi, (v) => { S.hemi = v; draw(); changed(); });
  const playBtn = btn(ctx.reducedMotion ? "Step 3 hours" : "Play", () => {
    if (ctx.reducedMotion) { advance(3); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const resetBtn = btn("Reset", () => { resetFront(); changed(); });
  const fTemp = seg("My forecast: after the front passes it will be…", [{ v: "warmer", t: "Warmer" }, { v: "cooler", t: "Cooler" }, { v: "same", t: "About the same" }], null, (v) => { S.forecast.temp = v; updateFront(); changed(); });
  const fRain = seg("…and the rain will be", [{ v: "short and heavy", t: "Short & heavy" }, { v: "long and steady", t: "Long & steady" }, { v: "none", t: "No rain" }], null, (v) => { S.forecast.rain = v; updateFront(); changed(); });
  const forecastBox = h("div", { class: P + "card" }, h("h3", null, "Make a forecast"), h("p", { class: P + "note" }, "Choose before the front reaches the town (the house), then press Play to check."), fTemp.el, fRain.el);
  const graph = h("div", { class: P + "stage" });
  const gcv = makeCanvas(graph, () => 130, "Graph of the town's temperature and pressure over time");
  frontsBox.append(tabs.el, h("div", { class: P + "cols" }, stage, townCard), h("div", { class: P + "btns" }, playBtn, resetBtn), sysSeg.el, hemiSeg.el, forecastBox, graph);

  const front0 = () => (S.system === "warm" ? -1100 : -420); // km: front starts this far west of the town (positive = east)
  const frontX = () => front0() + (KM_PER_H[S.system] || 0) * S.hours;
  let record = [];
  function resetFront() {
    S.hours = 0; S.playing = false; loop.stop(); syncPlay(); record = []; S.forecastLocked = false; S.forecastResult = null; S.passedSeen = false;
    S.forecast = { temp: null, rain: null }; fTemp.set(null); fRain.set(null);
    forecastBox.style.display = S.system === "cold" || S.system === "warm" ? "" : "none";
    hemiSeg.el.style.display = S.system === "high" || S.system === "low" ? "" : "none";
    recordNow(); updateFront();
  }
  function recordNow() { if (S.system !== "cold" && S.system !== "warm") return; const w = townWeather(S.system, -frontX()); record.push([S.hours, w.temp, w.pressure]); }
  function advance(hrs) {
    if (S.system === "high" || S.system === "low") { S.spin += hrs * 0.15; draw(); return; }
    const before = -frontX();
    if (before > 0 && (S.forecast.temp || S.forecast.rain)) S.forecastLocked = true;
    S.hours += hrs; recordNow();
    const d = -frontX();
    if (d < -120 && !S.passedSeen) {
      S.passedSeen = true;
      if (S.forecastLocked && S.forecast.temp && S.forecast.rain) { const F = model.FRONTS[S.system]; S.forecastResult = S.forecast.temp === F.after && S.forecast.rain === F.rain; }
      changed();
    }
    const end = S.system === "warm" ? 75 : 30;
    if (S.hours >= end) { S.playing = false; loop.stop(); syncPlay(); changed(); }
    updateFront();
  }
  function updateFront() {
    if (S.system === "high" || S.system === "low") {
      const hi = S.system === "high", cw = (hi ? S.hemi === "N" : S.hemi === "S");
      fill(townCard, h("h3", null, hi ? "High pressure (anticyclone)" : "Low pressure (cyclone / depression)"),
        h("p", null, hi ? "Air sinks and warms as it comes down, so clouds dry up: usually clear skies and light winds (but frosty nights and fog in winter)." : "Air spirals in and rises. Rising air cools, its water vapour condenses, and clouds, rain and stronger winds follow."),
        h("p", { class: P + "note" }, `Surface winds blow ${hi ? "outward" : "inward"} and turn ${cw ? "clockwise" : "anticlockwise"} in the ${S.hemi === "N" ? "northern" : "southern"} hemisphere, because Earth's spin deflects moving air (the Coriolis effect).`));
      draw(); return;
    }
    const d = -frontX(), w = townWeather(S.system, d);
    const passed = d < 0;
    const res = S.forecastResult;
    fill(townCard, h("h3", null, `Town weather · hour ${Math.round(S.hours)}`),
      h("p", null, `Front is ${Math.abs(Math.round(d))} km ${passed ? "past (east of) the town" : "west of the town, moving east"} at about ${KM_PER_H[S.system]} km/h.`),
      h("div", { class: P + "read" }, ...[["Temperature", w.temp + " °C"], ["Dew point", w.dew + " °C"], ["Humidity", Math.round(model.rh(w.temp, w.dew)) + "%"], ["Pressure", w.pressure + " hPa, " + w.trend], ["Wind", w.wind]].map(([a, b]) => { const s = stat(a); s.set(b); return s.el; })),
      h("p", null, "Sky: " + w.sky + ". Rain: " + w.precip + "."),
      res == null ? null : h("p", { class: res ? P + "ok" : P + "bad" }, res ? "Your forecast was right!" : `Not quite: a ${S.system} front brings ${model.FRONTS[S.system].rain} rain and leaves it ${model.FRONTS[S.system].after}.`));
    draw(); drawGraph();
  }
  function cloudBlob(g, x, y, s, col) { g.fillStyle = col; for (const [dx, dy, r] of [[-1, 0.1, 0.6], [-0.3, -0.3, 0.75], [0.4, -0.2, 0.7], [1, 0.1, 0.55], [0, 0.25, 0.65]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); } }
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    g.clearRect(0, 0, W, H);
    if (S.system === "high" || S.system === "low") return drawSystem(g, W, H);
    const ground = H - 34, kmPerPx = (S.system === "warm" ? 1600 : 700) / W, townX = W * 0.62;
    const fx = townX + frontX() / kmPerPx;
    // sky
    g.fillStyle = "#cfe8fb"; g.fillRect(0, 0, W, ground);
    const cold = S.system === "cold";
    // air masses: cold = blue, warm = orange. Cold front: cold air behind (west) as a steep wedge;
    // warm front: warm air behind (west) riding up over cold air ahead with a gentle slope.
    const slope = cold ? 1.8 : 0.22; // height per horizontal px
    g.beginPath();
    if (cold) { g.moveTo(0, ground); g.lineTo(fx, ground); g.quadraticCurveTo(fx - 12, ground - 50, Math.max(0, fx - (ground - 30) / slope), 30); g.lineTo(0, 30); g.closePath(); g.fillStyle = "rgba(59,130,246,.35)"; g.fill(); g.fillStyle = "rgba(249,115,22,.22)"; g.fillRect(fx, 30, W - fx, ground - 30); }
    else { g.moveTo(W, ground); g.lineTo(fx, ground); g.lineTo(Math.min(W + 2000, fx + (ground - 30) / slope), 30); g.lineTo(W, 30); g.closePath(); g.fillStyle = "rgba(59,130,246,.35)"; g.fill();
      g.beginPath(); g.moveTo(0, ground); g.lineTo(fx, ground); g.lineTo(fx + (ground - 30) / slope, 30); g.lineTo(0, 30); g.closePath(); g.fillStyle = "rgba(249,115,22,.22)"; g.fill(); }
    // front line
    g.strokeStyle = cold ? "#1d4ed8" : "#dc2626"; g.lineWidth = 3; g.beginPath();
    if (cold) { g.moveTo(fx, ground); g.quadraticCurveTo(fx - 12, ground - 50, Math.max(0, fx - (ground - 30) / slope), 30); }
    else { g.moveTo(fx, ground); g.lineTo(fx + (ground - 30) / slope, 30); }
    g.stroke(); g.lineWidth = 1;
    // clouds and rain
    if (cold) {
      const cx = fx + 10, top = 40;
      g.fillStyle = "#94a3b8"; g.beginPath(); g.moveTo(cx - 40, ground - 70); g.lineTo(cx - 22, top + 20); g.lineTo(cx - 60, top); g.lineTo(cx + 70, top); g.lineTo(cx + 34, top + 20); g.lineTo(cx + 50, ground - 70); g.closePath(); g.fill();
      cloudBlob(g, cx + 5, ground - 72, 26, "#64748b");
      g.strokeStyle = "#1e40af"; for (let i = 0; i < 16; i++) { const x = cx - 30 + i * 5 + ((S.hours * 40 + i * 7) % 5); g.beginPath(); g.moveTo(x, ground - 50); g.lineTo(x - 3, ground - 4); g.stroke(); }
      if ((S.hours * 3) % 2 < 0.4 && S.playing) { g.strokeStyle = "#facc15"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + 10, ground - 70); g.lineTo(cx, ground - 45); g.lineTo(cx + 8, ground - 45); g.lineTo(cx - 4, ground - 15); g.stroke(); g.lineWidth = 1; }
      g.font = "12px system-ui, sans-serif"; g.fillStyle = "#0f172a"; g.textAlign = "center"; g.fillText("cumulonimbus", cx + 5, top - 6);
    } else {
      const ys = [[0.15, "nimbostratus", "#64748b"], [0.45, "altostratus", "#94a3b8"], [0.8, "cirrus", "#e2e8f0"]];
      for (const [f, name, col] of ys) { const x = fx + (ground - 30) / slope * f; const y = ground - (ground - 30) * f; cloudBlob(g, x, y - 10, f > 0.7 ? 8 : 16, col); if (f > 0.7) { g.strokeStyle = "#fff"; g.beginPath(); g.moveTo(x - 30, y - 22); g.quadraticCurveTo(x, y - 30, x + 30, y - 26); g.stroke(); } g.fillStyle = "#0f172a"; g.font = "11px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(name, x, y - 30); }
      g.strokeStyle = "rgba(30,64,175,.6)"; const rx0 = fx, rx1 = fx + 300 / kmPerPx; for (let x = rx0; x < rx1; x += 7) { const yt = ground - (x - fx) * slope * 0.5 - 20; g.beginPath(); g.moveTo(x, Math.max(30, yt)); g.lineTo(x - 2, ground - 4); g.stroke(); }
    }
    // ground and town
    g.fillStyle = "#65a34a"; g.fillRect(0, ground, W, H - ground);
    g.fillStyle = "#f8fafc"; g.fillRect(townX - 10, ground - 16, 20, 16); g.fillStyle = "#b91c1c"; g.beginPath(); g.moveTo(townX - 13, ground - 16); g.lineTo(townX, ground - 28); g.lineTo(townX + 13, ground - 16); g.fill();
    g.fillStyle = "#0f172a"; g.font = "12px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("town", townX, ground + 14);
    g.textAlign = "left"; g.fillText(cold ? "cold air pushes in ➜" : "warm air glides up ➜", 8, ground + 26 > H - 4 ? H - 6 : ground + 26);
    g.textAlign = "right"; g.fillText(cold ? "warm, humid air" : "cool air ahead", W - 8, 22);
    g.textAlign = "left"; g.fillText(cold ? "cold, dry air" : "warm, moist air", 8, 22);
  }
  function drawSystem(g, W, H) {
    const hi = S.system === "high", cx = W / 2, cy = H / 2, cw = (hi ? S.hemi === "N" : S.hemi === "S") ? 1 : -1;
    g.fillStyle = hi ? "#e0f2fe" : "#e2e8f0"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#64748b"; g.fillStyle = "#334155"; g.font = "11px system-ui, sans-serif"; g.textAlign = "center";
    for (let k = 1; k <= 4; k++) { const r = k * Math.min(W, H) * 0.11; g.beginPath(); g.ellipse(cx, cy, r * 1.3, r, 0, 0, Math.PI * 2); g.stroke(); const t = `${hi ? 1032 - k * 4 : 992 + k * 4}${k === 4 ? " hPa" : ""}`, tw = g.measureText(t).width + 6; g.fillStyle = hi ? "#e0f2fe" : "#e2e8f0"; g.fillRect(cx - tw / 2, cy + r - 7, tw, 13); g.fillStyle = "#334155"; g.fillText(t, cx, cy + r + 4); }
    if (!hi) { cloudBlob(g, cx - 40, cy - 20, 20, "rgba(100,116,139,.75)"); cloudBlob(g, cx + 30, cy + 10, 24, "rgba(100,116,139,.75)"); }
    else { g.fillStyle = "#facc15"; g.beginPath(); g.arc(cx + Math.min(W, H) * 0.3, cy - Math.min(W, H) * 0.3, 16, 0, Math.PI * 2); g.fill(); }
    // spiralling wind arrows
    const n = ctx.lowEnd ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2 + S.spin * cw, rr = Math.min(W, H) * 0.32;
      const pts = []; for (let s = 0; s <= 10; s++) { const f = s / 10, r = hi ? rr * (0.35 + f * 0.65) : rr * (1 - f * 0.65), a = a0 + cw * f * 0.9; pts.push([cx + r * 1.3 * Math.cos(a), cy + r * Math.sin(a)]); }
      g.strokeStyle = hi ? "#0369a1" : "#b91c1c"; g.lineWidth = 2; g.beginPath(); pts.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
      const [x2, y2] = pts[10], [x1, y1] = pts[9], a = Math.atan2(y2 - y1, x2 - x1);
      g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - 9 * Math.cos(a - 0.5), y2 - 9 * Math.sin(a - 0.5)); g.lineTo(x2 - 9 * Math.cos(a + 0.5), y2 - 9 * Math.sin(a + 0.5)); g.fill();
    }
    g.lineWidth = 1; g.font = "bold 34px system-ui, sans-serif"; g.fillStyle = hi ? "#1d4ed8" : "#dc2626"; g.fillText(hi ? "H" : "L", cx, cy + 12);
    g.font = "12px system-ui, sans-serif"; g.fillStyle = "#0f172a"; g.textAlign = "left";
    g.fillText(`Map view, ${S.hemi === "N" ? "northern" : "southern"} hemisphere: air ${hi ? "sinks and spreads out" : "spirals in and rises"}`, 8, 18);
  }
  function drawGraph() {
    const g = gcv.g, W = gcv.w, H = gcv.h; if (!W) return;
    const col = themeColors(root);
    g.fillStyle = col.panel; g.fillRect(0, 0, W, H);
    g.fillStyle = col.text; g.font = "12px system-ui, sans-serif"; g.textAlign = "left";
    g.fillText("Town record: temperature (orange) and pressure (blue)", 8, 15);
    if (S.system !== "cold" && S.system !== "warm") return;
    const end = S.system === "warm" ? 75 : 30, l = 36, r = W - 40, t = 24, b = H - 18;
    g.strokeStyle = col.line; g.strokeRect(l, t, r - l, b - t);
    g.fillStyle = col.muted; g.font = "10px system-ui, sans-serif"; g.fillText("0 h", l, H - 4); g.textAlign = "right"; g.fillText(end + " h", r, H - 4);
    const line = (idx, lo, hi, color) => { g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); record.forEach((p, i) => { const x = l + (r - l) * p[0] / end, y = b - (b - t) * (p[idx] - lo) / (hi - lo); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.lineWidth = 1; };
    line(1, 0, 30, "#f97316"); line(2, 995, 1020, "#2563eb");
    g.fillStyle = "#f97316"; g.textAlign = "right"; g.fillText("30 °C", l - 2, t + 8); g.fillText("0", l - 2, b);
    g.fillStyle = "#2563eb"; g.textAlign = "left"; g.fillText("1020", r + 2, t + 8); g.fillText("995 hPa", r + 2, b);
  }

  /* ---------- station model panel */
  const stBox = h("div", { class: P + "wrap" });
  const stStage = h("div", { class: P + "stage" });
  const scv = makeCanvas(stStage, (w) => Math.max(240, Math.min(w * 0.6, 360)), "Weather station model symbol");
  const stCard = h("div", { class: P + "card", "aria-live": "polite" });
  const sT = slider("Temperature", -20, 40, 1, S.T, (v) => v + " °C", (v) => { S.T = v; if (S.Td > v) { S.Td = v; sTd.set(v); } updStation(); });
  const sTd = slider("Dew point", -30, 40, 1, S.Td, (v) => v + " °C", (v) => { if (v > S.T) { v = S.T; sTd.set(v); } S.Td = v; updStation(); });
  const sP = slider("Pressure", 960, 1050, 0.1, S.p, (v) => v.toFixed(1) + " hPa", (v) => { S.p = v; updStation(); });
  const sWd = slider("Wind comes from", 0, 350, 10, S.wdir, (v) => `${v}° (${DIRS[Math.round(v / 22.5) % 16]})`, (v) => { S.wdir = v; updStation(); });
  const sWs = slider("Wind speed", 0, 75, 5, S.wspd, (v) => v + " knots", (v) => { S.wspd = v; updStation(); });
  const sOk = slider("Cloud cover", 0, 8, 1, S.oktas, (v) => `${v}/8 of the sky`, (v) => { S.oktas = v; updStation(); });
  stBox.append(h("div", { class: P + "cols" }, stStage, stCard), h("div", { class: P + "controls" }, sT.el, sTd.el, sP.el, sWd.el, sWs.el, sOk.el),
    h("p", { class: P + "note" }, "Station models in the USA usually show °F; this one uses °C. Cloud cover is drawn as a filled fraction of the circle. The humidity value is an estimate from the Magnus formula."));
  function updStation() { drawStation(); const rh = model.rh(S.T, S.Td), sp = S.T - S.Td;
    fill(stCard, h("h3", null, "Reading the station"),
      h("p", null, `Temperature ${S.T} °C (top left), dew point ${S.Td} °C (bottom left). Pressure ${S.p.toFixed(1)} hPa is coded as “${model.pressureCode(S.p)}” (top right): the last three digits without the decimal point.`),
      h("p", null, "Relative humidity ≈ ", h("b", null, Math.round(rh) + "%"), sp <= 2 ? ". The air is nearly saturated: fog, dew or low cloud are likely." : sp >= 15 ? ". Very dry air." : "."),
      h("p", { class: P + "note" }, `The wind barb points to where the wind comes from (${DIRS[Math.round(S.wdir / 22.5) % 16]}). Long feather = 10 knots, short = 5, triangle = 50. Now: ${model.barbs(S.wspd).speed} knots.`));
    changed(); }
  function drawStation() {
    const g = scv.g, W = scv.w, H = scv.h; if (!W) return;
    const col = themeColors(root), cx = W / 2, cy = H / 2 + 6, r = Math.min(W, H) * 0.09;
    g.fillStyle = col.panel; g.fillRect(0, 0, W, H);
    // wind barb: shaft toward the direction the wind comes FROM (0° = north = up)
    const a = (S.wdir - 90) * Math.PI / 180, L = r * 4.2, ux = Math.cos(a), uy = Math.sin(a);
    g.strokeStyle = col.text; g.fillStyle = col.text; g.lineWidth = 2;
    if (S.wspd > 0) {
      g.beginPath(); g.moveTo(cx + ux * r, cy + uy * r); g.lineTo(cx + ux * (r + L), cy + uy * (r + L)); g.stroke();
      const B = model.barbs(S.wspd); let pos = r + L; const px = -uy, py = ux; const fl = r * 1.5;
      for (let i = 0; i < B.pennants; i++) { g.beginPath(); g.moveTo(cx + ux * pos, cy + uy * pos); g.lineTo(cx + ux * pos + px * fl, cy + uy * pos + py * fl); g.lineTo(cx + ux * (pos - 10), cy + uy * (pos - 10)); g.fill(); pos -= 13; }
      for (let i = 0; i < B.full; i++) { g.beginPath(); g.moveTo(cx + ux * pos, cy + uy * pos); g.lineTo(cx + ux * (pos + 6) + px * fl, cy + uy * (pos + 6) + py * fl); g.stroke(); pos -= 9; }
      if (B.half) { if (B.full === 0 && B.pennants === 0) pos -= 9; g.beginPath(); g.moveTo(cx + ux * pos, cy + uy * pos); g.lineTo(cx + ux * (pos + 3) + px * fl * 0.5, cy + uy * (pos + 3) + py * fl * 0.5); g.stroke(); }
    }
    // cloud cover circle
    g.lineWidth = 2; g.fillStyle = col.panel; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
    if (S.oktas > 0) { g.fillStyle = col.text; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * S.oktas / 8); g.closePath(); g.fill(); }
    g.lineWidth = 1;
    g.font = `bold ${Math.round(r * 0.95)}px system-ui, sans-serif`; g.fillStyle = "#dc2626"; g.textAlign = "right"; g.fillText(String(S.T), cx - r * 1.4, cy - r * 0.9);
    g.fillStyle = "#16a34a"; g.fillText(String(S.Td), cx - r * 1.4, cy + r * 1.7);
    g.fillStyle = "#2563eb"; g.textAlign = "left"; g.fillText(model.pressureCode(S.p), cx + r * 1.4, cy - r * 0.9);
    g.font = "11px system-ui, sans-serif"; g.fillStyle = col.muted; g.textAlign = "left";
    g.fillText("temperature", 8, 16); g.fillStyle = "#16a34a"; g.fillText("dew point", 8, 30); g.fillStyle = "#2563eb"; g.fillText("pressure code", 8, 44);
    g.fillStyle = col.muted; g.textAlign = "center"; g.fillText("N ↑", W - 22, 16);
  }

  wrap.append(frontsBox, stBox, h("p", { class: P + "note" }, "Simplified: real fronts bend, stall and combine, and actual temperatures vary a lot. The town's numbers here are typical values for illustration."));
  root.append(wrap);
  function showTab() { frontsBox.style.display = S.tab === "fronts" ? "" : "none"; stBox.style.display = S.tab === "station" ? "" : "none"; stBox.prepend(tabs.el); if (S.tab === "fronts") frontsBox.prepend(tabs.el); if (S.tab === "station") { scv.fit(); drawStation(); } else { cv.fit(); gcv.fit(); draw(); drawGraph(); } }
  const loop = makeLoop((dt) => { advance(dt * (S.system === "warm" ? 5 : 2.5)); });
  cv.draw = draw; gcv.draw = drawGraph; scv.draw = drawStation;
  resetFront(); showTab(); updStation();
  return {
    destroy() { loop.destroy(); [cv, gcv, scv].forEach((c) => c.ro && c.ro.disconnect()); wrap.remove(); },
    state() { const d = -frontX(), tw = (S.system === "cold" || S.system === "warm") ? townWeather(S.system, d) : null;
      return { tab: S.tab, system: S.system, hours: S.hours, frontPassed: (S.system === "cold" || S.system === "warm") && d < -120, townTemp: tw ? tw.temp : null, forecast: { ...S.forecast }, forecastCorrect: S.forecastResult === true,
        T: S.T, Td: S.Td, rh: model.rh(S.T, S.Td), pressure: S.p, pressureCode: model.pressureCode(S.p), windDir: S.wdir, windSpeed: S.wspd, oktas: S.oktas, hemi: S.hemi }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const p = +(r.pick([r.float(985, 999.9), r.float(1000, 1039.9)])).toFixed(1), code = model.pressureCode(p);
      return { q: `A station model shows the pressure code **${code}**. What is the pressure in hectopascals (hPa)? (Real sea-level pressures are between about 950 and 1050 hPa.)`, a: { kind: "num", value: p, tol: 0.01 }, unit: "hPa", data: { code, p },
        hints: ["Put a decimal point before the last digit.", `Then put a 9 or a 10 in front, whichever gives a value closest to 1000.`],
        steps: [`${code} → ${code.slice(0, 2)}.${code[2]}`, `Adding ${Number(code) >= 500 ? "900" : "1000"} gives ${p.toFixed(1)} hPa.`] }; },
    () => { const T = 20, Td = r.pick([20, 15, 10, 0]), right = Math.round(model.rh(T, Td)), all = [20, 15, 10, 0].map((d) => `about ${Math.round(model.rh(T, d))}%`);
      return mc(r, `The temperature is ${T} °C and the dew point is ${Td} °C. Estimate the relative humidity.`, `about ${right}%`, all.filter((x) => x !== `about ${right}%`),
        ["When the dew point equals the temperature, the air is saturated (100%).", "The bigger the gap between temperature and dew point, the drier the air."], [`A gap of ${T - Td} °C gives a relative humidity of about ${right}%.`], { T, Td }); },
    () => mc(r, "Which front usually brings a short burst of heavy rain or thunderstorms, followed by cooler, drier air?", "A cold front", ["A warm front", "A high-pressure system", "A sea breeze"],
      ["Which front has a steep edge that shoves warm air up quickly?", "Fast-rising air builds tall thunderclouds."], ["A cold front's steep wedge of cold air forces warm air up fast, building cumulonimbus clouds and short heavy storms; cooler, drier air follows."], { front: "cold" }),
    () => mc(r, "After a warm front passes a town, the weather usually becomes…", "warmer and more humid", ["colder and drier", "snowy", "exactly the same"],
      ["Think about which air mass arrives behind the front.", "A warm front is the leading edge of warm air."], ["Behind a warm front the warm, moist air mass arrives, so temperatures and humidity rise."], { front: "warm" }),
    () => mc(r, "A big high-pressure system sits over your area. What weather is most likely?", "Clear skies and light winds", ["Heavy rain and strong winds", "Thunderstorms every afternoon", "Thick cloud all day"],
      ["In a high, does air rise or sink?", "Sinking air warms and dries out."], ["Air sinks in a high, warming and drying as it descends, so clouds can't form: clear, settled weather."], { system: "high" }),
    () => { const kt = r.pick([15, 25, 35, 55, 65]), B = model.barbs(kt);
      return { q: `A wind barb has ${B.pennants ? B.pennants + " triangle" + (B.pennants > 1 ? "s" : "") + ", " : ""}${B.full} long feather${B.full === 1 ? "" : "s"} and ${B.half} short feather${B.half === 1 ? "" : "s"}. What is the wind speed in knots? (triangle = 50, long = 10, short = 5)`, a: { kind: "num", value: kt, tol: 0.01 }, unit: "knots", data: B,
        hints: ["Add up the parts.", "Triangle 50, long 10, short 5."], steps: [`$${B.pennants} \\times 50 + ${B.full} \\times 10 + ${B.half} \\times 5 = ${kt}$ knots.`] }; },
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Fronts, pressure & forecasting", area: "science", category: "earth",
  grades: ["3", "4", "5", "6", "7", "8", "9"], icon: "🌦️",
  desc: "Watch cold and warm fronts pass a town, explore highs and lows, make a forecast and read a station model.",
  lesson: `# What makes the weather change

An **air mass** is a huge body of air that has the temperature and moisture of where it formed: cold and dry over the Arctic, warm and humid over tropical seas. A **front** is the boundary where two air masses meet.

- **Cold front:** dense cold air pushes under warm air like a wedge. The warm air is forced up quickly, building tall thunderclouds: short, heavy rain, then cooler, drier air and rising pressure.
- **Warm front:** warm air slides gently up over cold air. Clouds arrive far ahead (wispy cirrus, then grey sheets), followed by long, steady rain, and then warmer, humid air.
- **High pressure:** sinking air → clear, calm weather. **Low pressure:** rising air → clouds, rain and wind.

**Station models** pack a weather report into one symbol: temperature (top left), dew point (bottom left), pressure code (top right), cloud cover (the circle) and wind (the barb). The closer the dew point is to the temperature, the higher the **relative humidity**.

Make a forecast before pressing Play, then see if you were right!`,
  mount,
  challenges: [
    { text: "Watch a **cold front** pass the town and see what happens to the temperature.", check: (s) => s.system === "cold" && s.frontPassed, hint: "Choose Cold front and press Play until the front is well past the house." },
    { text: "Make a **correct forecast** before a front reaches the town.", check: (s) => s.forecastCorrect, hint: "Cold fronts: short heavy rain, then cooler. Warm fronts: long steady rain, then warmer. Choose both answers before pressing Play." },
    { text: "On the station model, make the relative humidity **100%**.", check: (s) => s.rh >= 99.5, hint: "Set the dew point equal to the temperature." },
    { text: "Show a completely **overcast** sky with a **25-knot** wind.", check: (s) => s.oktas === 8 && s.windSpeed === 25, hint: "Cloud cover 8/8, wind speed 25 knots (two long feathers and one short)." },
    { text: "Find a relative humidity of about **50%**.", check: (s) => Math.abs(s.rh - 50) <= 3, hint: "Try a temperature of 20 °C and lower the dew point to about 9 °C." },
  ],
  quiz,
};
