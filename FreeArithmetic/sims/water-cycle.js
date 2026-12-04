// Water cycle: a simple box model (ocean, water vapour, clouds, surface water & snow, groundwater)
// driven by temperature, sunlight, plant cover and how permeable the ground is. Droplet animation
// plus a "path of a drop" mode that follows one water molecule from place to place.
import { makeRng } from "../engine/rng.js";

const ID = "water-cycle";
const P = "sim-water-cycle-";

/* ------------------------------------------------------------------ model (pure) */
// saturation vapour pressure (kPa), Tetens formula: warm air can hold much more water vapour
const es = (T) => 0.6108 * Math.exp(17.27 * T / (T + 237.3));
const START = { ocean: 940, vapour: 2, cloud: 6, surface: 9, snow: 0, ground: 43 };
function rates(s, p) {
  const warm = es(p.temp) / es(20), sun = p.sun / 100, plants = p.plants / 100, perm = p.perm / 100;
  const evapOcean = 1.6 * sun * warm * Math.min(1, s.ocean / 100);
  const evapLand = 0.03 * sun * warm * s.surface;
  const transp = 0.6 * plants * sun * warm * Math.min(1, s.ground / 30);
  const cond = 0.5 * s.vapour;
  const precip = 0.25 * Math.max(0, s.cloud - 1);
  const snowing = p.temp < 2;
  const melt = p.temp > 0 ? Math.min(s.snow, 0.04 * s.snow * (p.temp / 10 + 0.2)) : 0;
  const infil = 0.06 * perm * s.surface;
  const runoff = 0.06 * (1 - 0.85 * perm) * s.surface;
  const gflow = 0.003 * s.ground;
  return { evapOcean, evapLand, evap: evapOcean + evapLand, transp, cond, precip, snowing, melt, infil, runoff, gflow, landShare: 0.6 };
}
function step(s, p, dt = 1) {
  const r = rates(s, p), n = { ...s };
  const take = (from, amt) => { const a = Math.min(n[from], Math.max(0, amt * dt)); n[from] -= a; return a; };
  n.vapour += take("ocean", r.evapOcean) + take("surface", r.evapLand) + take("ground", r.transp);
  n.cloud += take("vapour", r.cond);
  const fall = take("cloud", r.precip);
  n.ocean += fall * (1 - r.landShare);
  if (r.snowing) n.snow += fall * r.landShare; else n.surface += fall * r.landShare;
  n.surface += take("snow", r.melt);
  const inf = take("surface", r.infil); n.ground += inf;
  n.ocean += take("surface", r.runoff);
  n.ocean += take("ground", r.gflow);
  return n;
}
const total = (s) => s.ocean + s.vapour + s.cloud + s.surface + s.snow + s.ground;
// path-of-a-drop: where can one drop go next from each place, weighted by the current rates
function dropOptions(place, s, p) {
  const r = rates(s, p);
  const per = (flux, store) => (store > 0 ? flux / store : 0);
  switch (place) {
    case "ocean": return [["vapour", per(r.evapOcean, s.ocean) * 50, "evaporated into the air"]];
    case "vapour": return [["cloud", 1, "condensed into a cloud droplet"]];
    case "cloud": return p.temp < 2 ? [["ocean", 0.4, "fell as snow into the ocean"], ["snow", 0.6, "fell as snow on the mountains"]] : [["ocean", 0.4, "fell as rain into the ocean"], ["surface", 0.6, "fell as rain on the land"]];
    case "snow": return [["surface", p.temp > 0 ? 1 : 0, "melted into a stream"]];
    case "surface": return [["ocean", per(r.runoff, s.surface), "ran off downhill into the ocean"], ["ground", per(r.infil, s.surface), "soaked into the ground (infiltration)"], ["vapour", per(r.evapLand, s.surface), "evaporated from a lake"]];
    case "ground": return [["ocean", per(r.gflow, s.ground), "seeped through rock back to the ocean"], ["plant", per(r.transp, s.ground) * 1.5, "was pulled up by plant roots"]];
    case "plant": return [["vapour", p.sun > 0 ? 1 : 0, "left a leaf as vapour (transpiration)"]];
    default: return [];
  }
}
function dropNext(place, s, p, rnd) {
  const opts = dropOptions(place, s, p).filter((o) => o[1] > 0);
  if (!opts.length) return null;
  const tot = opts.reduce((a, o) => a + o[1], 0); let x = rnd() * tot;
  for (const o of opts) { x -= o[1]; if (x <= 0) return { to: o[0], how: o[2] }; }
  const o = opts[opts.length - 1]; return { to: o[0], how: o[2] };
}
export const model = { es, START, rates, step, total, dropOptions, dropNext,
  PLACES: { ocean: "ocean", vapour: "water vapour in the air", cloud: "cloud", snow: "snow on the mountains", surface: "river or lake", ground: "groundwater", plant: "inside a plant" } };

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
.${P}log{margin:0;padding-left:1.3em;font-size:.88rem;line-height:1.5;max-height:9.5em;overflow:auto}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const params = { temp: 20, sun: 60, plants: 50, perm: 60 };
  let store = { ...START };
  const D = { on: false, place: "ocean", log: [], visited: new Set(), rnd: makeRng(2024) };
  const S = { playing: false, t: 0 };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => Math.max(260, Math.min(w * 0.62, 560)), "Landscape showing evaporation, condensation, precipitation, runoff, infiltration and transpiration");
  const baseEvap = rates(START, params).evap;

  const sl = [
    slider("Temperature", -10, 40, 1, params.temp, (v) => v + " °C", (v) => { params.temp = v; refresh(); }),
    slider("Sunlight", 0, 100, 1, params.sun, (v) => v + "%", (v) => { params.sun = v; refresh(); }),
    slider("Plant cover", 0, 100, 1, params.plants, (v) => v + "%", (v) => { params.plants = v; refresh(); }),
    slider("Ground soaks up water", 0, 100, 1, params.perm, (v) => (v < 20 ? "pavement " : v > 75 ? "sandy " : "") + v + "%", (v) => { params.perm = v; refresh(); }),
  ];
  function refresh() { updateText(); if (!loop.running) draw(); changed(); }
  const playBtn = btn(ctx.reducedMotion ? "Step a week" : "Play", () => {
    if (ctx.reducedMotion) { for (let i = 0; i < 7; i++) store = step(store, params, 1); updateText(); draw(); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing));
  });
  const resetBtn = btn("Reset", () => { store = { ...START }; parts.length = 0; Object.assign(params, { temp: 20, sun: 60, plants: 50, perm: 60 }); sl[0].set(20); sl[1].set(60); sl[2].set(50); sl[3].set(60); D.on = false; D.place = "ocean"; D.log = []; D.visited = new Set(); dropBtn.setAttribute("aria-pressed", "false"); updateText(); draw(); changed(); });
  const dropBtn = btn("Follow a drop", () => { D.on = !D.on; dropBtn.setAttribute("aria-pressed", String(D.on)); if (D.on && !D.log.length) { D.place = "ocean"; D.visited = new Set(["ocean"]); D.log = ["Starts in the ocean."]; } updateText(); draw(); changed(); }, { "aria-pressed": "false" });
  const nextBtn = btn("Drop: next step ▶", () => {
    if (!D.on) { D.on = true; dropBtn.setAttribute("aria-pressed", "true"); D.place = "ocean"; D.visited = new Set(["ocean"]); D.log = ["Starts in the ocean."]; }
    const n = dropNext(D.place, store, params, D.rnd);
    if (!n) D.log.push(`Stays put as ${model.PLACES[D.place]} (${D.place === "snow" ? "too cold to melt" : D.place === "ocean" ? "no sunlight to evaporate it" : "nothing moves it right now"}).`);
    else { D.place = n.to; D.visited.add(n.to); D.log.push(`${n.how[0].toUpperCase() + n.how.slice(1)} → ${model.PLACES[n.to]}.`); }
    updateText(); draw(); changed();
  });
  const sEvap = stat("Evaporation"), sTr = stat("Transpiration"), sPr = stat("Precipitation"), sRun = stat("Runoff"), sInf = stat("Infiltration"), sCloud = stat("Clouds");
  const log = h("ol", { class: P + "log", "aria-live": "polite" });
  const dropCard = h("div", { class: P + "card" }, h("h3", null, "Path of a drop"), log);
  wrap.append(stage, h("div", { class: P + "read" }, sEvap.el, sTr.el, sPr.el, sRun.el, sInf.el, sCloud.el),
    h("div", { class: P + "btns" }, playBtn, resetBtn, dropBtn, nextBtn),
    h("div", { class: P + "controls" }, ...sl.map((x) => x.el)), dropCard,
    h("p", { class: P + "note" }, "Simplified model: amounts are in made-up units, and one step is roughly a day. In the real world about 97% of Earth's water is in the oceans, and a water molecule may stay there for thousands of years before evaporating."));
  root.append(wrap);

  // ---- scene geometry
  function geo() {
    const W = cv.w, H = cv.h, sea = H * 0.64, shore = W * 0.42;
    const ground = (x) => { if (x <= shore) return sea; const u = (x - shore) / (W - shore); return sea - H * 0.42 * Math.sin(Math.min(1, u * 1.35) * Math.PI / 2) + (u > 0.75 ? (u - 0.75) * H * 0.5 : 0); };
    return { W, H, sea, shore, ground, peakX: shore + (W - shore) * 0.74, treeX0: shore + 20, treeX1: shore + (W - shore) * 0.42, cloudX: W * 0.68, cloudY: H * 0.14, oCloudX: W * 0.22, oCloudY: H * 0.2 };
  }
  const parts = [];
  const acc = { evap: 0, transp: 0, rain: 0, run: 0, inf: 0, gw: 0 };
  function spawn(dt, r, G) {
    const max = ctx.lowEnd ? 50 : 220, k = ctx.lowEnd ? 0.4 : 1;
    const add = (key, rate, fn) => { acc[key] += rate * dt * k; while (acc[key] >= 1) { acc[key] -= 1; if (parts.length < max) parts.push(fn()); } };
    add("evap", r.evap * 20, () => ({ kind: "vap", x: Math.random() * G.shore, y: G.sea - 2, vx: (Math.random() - 0.3) * 8, vy: -28 - Math.random() * 14, life: 0, max: 4 }));
    add("transp", r.transp * 60, () => { const x = G.treeX0 + Math.random() * (G.treeX1 - G.treeX0); return { kind: "tr", x, y: G.ground(x) - 26, vx: (Math.random() - 0.5) * 6, vy: -24, life: 0, max: 3 }; });
    add("rain", r.precip * 30, () => { const overLand = Math.random() < 0.6; const cx = overLand ? G.cloudX : G.oCloudX, cy = overLand ? G.cloudY : G.oCloudY; return { kind: r.snowing ? "snow" : "rain", x: cx + (Math.random() - 0.5) * G.W * 0.16, y: cy + 14, vx: r.snowing ? (Math.random() - 0.5) * 12 : -6, vy: r.snowing ? 30 : 150, life: 0, max: 6 }; });
    add("run", r.runoff * 20, () => ({ kind: "run", u: 0.62 + Math.random() * 0.2, life: 0, max: 6 }));
    add("inf", r.infil * 20, () => { const x = G.shore + 20 + Math.random() * (G.peakX - G.shore - 20); return { kind: "inf", x, y: G.ground(x) + 2, vx: 0, vy: 14, life: 0, max: 2.2 }; });
    add("gw", r.gflow * 15, () => ({ kind: "gw", x: G.shore + Math.random() * (G.W - G.shore) * 0.6, y: G.sea + G.H * 0.18 + Math.random() * G.H * 0.08, vx: -18, vy: 0, life: 0, max: 5 }));
  }
  function moveParts(dt, G) {
    for (const p of parts) {
      p.life += dt;
      if (p.kind === "run") { p.u -= dt * 0.11; const x = G.shore + (G.W - G.shore) * Math.max(0, p.u); p.x = x; p.y = G.ground(x) - 3; if (p.u <= 0) p.life = p.max; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if ((p.kind === "rain" || p.kind === "snow") && p.y >= (p.x > G.shore ? G.ground(p.x) : G.sea)) p.life = p.max;
      if ((p.kind === "vap" || p.kind === "tr") && p.y < G.cloudY + 20) p.life = p.max;
      if (p.kind === "gw" && p.x < G.shore - 10) p.life = p.max;
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].life >= parts[i].max) parts.splice(i, 1);
  }
  function arrowLabel(g, x1, y1, x2, y2, w, color, text) {
    if (w <= 0.2) return;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.min(7, 1 + w); g.globalAlpha = 0.55;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    const a = Math.atan2(y2 - y1, x2 - x1); g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - 10 * Math.cos(a - 0.45), y2 - 10 * Math.sin(a - 0.45)); g.lineTo(x2 - 10 * Math.cos(a + 0.45), y2 - 10 * Math.sin(a + 0.45)); g.fill();
    g.globalAlpha = 1; g.lineWidth = 1; g.font = "12px system-ui, sans-serif"; g.textAlign = "center";
    g.lineWidth = 3; g.strokeStyle = "rgba(255,255,255,.75)"; g.strokeText(text, (x1 + x2) / 2, (y1 + y2) / 2 - 6); g.fillStyle = "#0f172a"; g.fillText(text, (x1 + x2) / 2, (y1 + y2) / 2 - 6); g.lineWidth = 1;
  }
  function cloud(g, x, y, s, dark) { g.fillStyle = dark ? "#8a94a6" : "#f8fafc"; for (const [dx, dy, r] of [[-1, 0.1, 0.55], [-0.4, -0.3, 0.7], [0.3, -0.25, 0.65], [0.9, 0.1, 0.5], [0, 0.2, 0.6]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); g.fill(); } }
  function placeXY(G) {
    switch (D.place) {
      case "ocean": return [G.shore * 0.45, G.sea + G.H * 0.12];
      case "vapour": return [G.W * 0.45, G.H * 0.32];
      case "cloud": return [G.cloudX, G.cloudY];
      case "snow": return [G.peakX, G.ground(G.peakX) + 6];
      case "surface": { const x = G.shore + (G.W - G.shore) * 0.25; return [x, G.ground(x) - 4]; }
      case "ground": return [G.shore + (G.W - G.shore) * 0.35, G.sea + G.H * 0.2];
      case "plant": { const x = (G.treeX0 + G.treeX1) / 2; return [x, G.ground(x) - 22]; }
    }
    return [0, 0];
  }
  function draw() {
    const g = cv.g; if (!cv.w) return;
    const G = geo(), { W, H } = G, r = rates(store, params);
    // sky brightness follows sunlight
    const sk = g.createLinearGradient(0, 0, 0, G.sea); const b = params.sun / 100;
    sk.addColorStop(0, `rgb(${Math.round(60 + 90 * b)},${Math.round(110 + 90 * b)},${Math.round(170 + 70 * b)})`); sk.addColorStop(1, `rgb(${Math.round(150 + 80 * b)},${Math.round(190 + 50 * b)},${Math.round(225 + 25 * b)})`);
    g.fillStyle = sk; g.fillRect(0, 0, W, H);
    // sun
    if (params.sun > 0) { const sr = 16 + params.sun * 0.12; const sg = g.createRadialGradient(40, 36, 2, 40, 36, sr * 2); sg.addColorStop(0, "#fffbe0"); sg.addColorStop(0.5, "#ffd23f"); sg.addColorStop(1, "rgba(255,200,40,0)"); g.fillStyle = sg; g.beginPath(); g.arc(40, 36, sr * 2, 0, Math.PI * 2); g.fill(); }
    // ocean
    const og = g.createLinearGradient(0, G.sea, 0, H); og.addColorStop(0, "#2d8fd5"); og.addColorStop(1, "#11497f"); g.fillStyle = og; g.fillRect(0, G.sea, G.shore + 30, H - G.sea);
    // land, soil, groundwater
    g.beginPath(); g.moveTo(G.shore, H); for (let x = G.shore; x <= W; x += 4) g.lineTo(x, G.ground(x)); g.lineTo(W, H); g.closePath();
    g.fillStyle = "#8b6a47"; g.fill();
    g.fillStyle = "rgba(40,120,220,.5)"; g.beginPath(); g.moveTo(G.shore, G.sea + H * 0.14); for (let x = G.shore; x <= W; x += 8) g.lineTo(x, G.sea + H * 0.14 - (x - G.shore) * 0.08); g.lineTo(W, H); g.lineTo(G.shore, H); g.fill();
    g.strokeStyle = "#4d9f45"; g.lineWidth = 5; g.beginPath(); for (let x = G.shore; x <= W; x += 4) x === G.shore ? g.moveTo(x, G.ground(x)) : g.lineTo(x, G.ground(x)); g.stroke(); g.lineWidth = 1;
    // snow cap grows with snow store
    if (store.snow > 0.3) { const sw = Math.min((W - G.shore) * 0.3, 10 + store.snow * 0.8); g.fillStyle = "#ffffff"; g.beginPath(); for (let x = G.peakX - sw; x <= G.peakX + sw; x += 3) { const y = G.ground(x); x === G.peakX - sw ? g.moveTo(x, y) : g.lineTo(x, y); } for (let x = G.peakX + sw; x >= G.peakX - sw; x -= 3) g.lineTo(x, G.ground(x) + 6); g.fill(); }
    // river / lake
    const lakeX = G.shore + (W - G.shore) * 0.25, lakeW = 6 + Math.min(40, store.surface * 2);
    g.fillStyle = "#3b9be0"; g.beginPath(); g.ellipse(lakeX, G.ground(lakeX) - 1, lakeW, 4, 0, 0, Math.PI * 2); g.fill();
    // trees
    const nTrees = Math.round(params.plants / 12);
    for (let i = 0; i < nTrees; i++) { const x = G.treeX0 + (G.treeX1 - G.treeX0) * (i + 0.5) / Math.max(1, nTrees), y = G.ground(x); g.fillStyle = "#5b3b22"; g.fillRect(x - 2, y - 14, 4, 14); g.fillStyle = "#2f8f3a"; g.beginPath(); g.arc(x, y - 20, 9, 0, Math.PI * 2); g.fill(); }
    // clouds sized by cloud store
    const cs = Math.max(10, Math.min(46, 6 + store.cloud * 3));
    cloud(g, G.cloudX, G.cloudY, cs, r.precip > 1.5); cloud(g, G.oCloudX, G.oCloudY, cs * 0.7, r.precip > 1.5);
    // process arrows with labels (thickness ~ rate)
    arrowLabel(g, G.shore * 0.55, G.sea - 10, G.oCloudX + 30, G.oCloudY + 34, r.evap * 3, "#0369a1", "evaporation");
    arrowLabel(g, (G.treeX0 + G.treeX1) / 2, G.ground((G.treeX0 + G.treeX1) / 2) - 34, G.cloudX - 30, G.cloudY + 34, r.transp * 15, "#15803d", "transpiration");
    arrowLabel(g, G.oCloudX + 40, G.oCloudY - 6, G.cloudX - 48, G.cloudY - 6, r.cond * 1.5, "#475569", "condensation & wind");
    arrowLabel(g, G.cloudX + 18, G.cloudY + 34, G.cloudX + 30, G.ground(G.cloudX + 30) - 30, r.precip * 3, "#1d4ed8", r.snowing ? "precipitation (snow)" : "precipitation (rain)");
    arrowLabel(g, G.shore + (W - G.shore) * 0.55, G.ground(G.shore + (W - G.shore) * 0.55) - 12, G.shore + 10, G.sea - 8, r.runoff * 8, "#0e7490", "runoff");
    arrowLabel(g, G.shore + (W - G.shore) * 0.45, G.ground(G.shore + (W - G.shore) * 0.45) + 8, G.shore + (W - G.shore) * 0.45, G.sea + H * 0.1, r.infil * 8, "#a16207", "infiltration");
    // particles
    for (const p of parts) {
      if (p.kind === "vap" || p.kind === "tr") { g.fillStyle = p.kind === "tr" ? "rgba(34,197,94,.7)" : "rgba(255,255,255,.75)"; g.beginPath(); g.arc(p.x, p.y, 2, 0, Math.PI * 2); g.fill(); }
      else if (p.kind === "rain") { g.strokeStyle = "#1e40af"; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - 1.5, p.y + 6); g.stroke(); }
      else if (p.kind === "snow") { g.fillStyle = "#fff"; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill(); }
      else { g.fillStyle = p.kind === "inf" ? "rgba(96,165,250,.9)" : p.kind === "gw" ? "rgba(147,197,253,.9)" : "#2563eb"; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill(); }
    }
    // the followed drop
    if (D.on) { const [x, y] = placeXY(G); g.fillStyle = "#ec4899"; g.beginPath(); g.moveTo(x, y - 10); g.quadraticCurveTo(x + 7, y, x, y + 6); g.quadraticCurveTo(x - 7, y, x, y - 10); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 1, 13, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1; }
    g.fillStyle = "#0f172a"; g.font = "13px system-ui, sans-serif"; g.textAlign = "right"; g.fillText(`${params.temp} °C`, W - 10, 20);
    g.textAlign = "left"; g.fillStyle = "rgba(255,255,255,.9)"; g.fillText("groundwater", G.shore + 6, H - 10);
  }
  const f1 = (x) => x.toFixed(2);
  function updateText() {
    const r = rates(store, params);
    sEvap.set(f1(r.evap)); sTr.set(f1(r.transp)); sPr.set(f1(r.precip) + (r.snowing && r.precip > 0.05 ? " (snow)" : r.precip > 0.05 ? " (rain)" : ""));
    sRun.set(f1(r.runoff)); sInf.set(f1(r.infil)); sCloud.set(store.cloud.toFixed(1) + " units");
    fill(log, ...(D.log.length ? D.log.slice(-12) : ["Press “Follow a drop”, then “next step”, to trace one drop of water."]).map((t) => h("li", null, t)));
  }
  const loop = makeLoop((dt) => {
    const G = geo();
    S.t += dt; store = step(store, params, dt * 3);
    spawn(dt, rates(store, params), G); moveParts(dt, G); draw();
    if ((S.t * 4 | 0) !== ((S.t - dt) * 4 | 0)) { updateText(); changed(); }
  });
  cv.draw = draw;
  // warm up the model so clouds and rivers start in a natural state
  for (let i = 0; i < 40; i++) store = step(store, params, 1);
  updateText(); draw();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const r = rates(store, params); return { ...params, evap: r.evap, evapRatio: r.evap / baseEvap, transp: r.transp, precip: r.precip, snowing: r.snowing && r.precip > 0.1, runoff: r.runoff, infil: r.infil, store: { ...store }, dropOn: D.on, dropPlace: D.place, dropVisited: [...D.visited], dropSteps: Math.max(0, D.log.length - 1) }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const proc = [
    ["Evaporation", "Liquid water from a lake turns into invisible water vapour on a sunny day."],
    ["Condensation", "Water vapour cools high in the sky and forms tiny droplets that make a cloud."],
    ["Precipitation", "Water falls from clouds as rain, snow, sleet or hail."],
    ["Transpiration", "Plants release water vapour through tiny holes in their leaves."],
    ["Infiltration", "Rainwater soaks down into the soil."],
    ["Runoff", "Rainwater flows over the ground into streams and rivers."],
  ];
  const builders = [
    () => { const [name, d] = r.pick(proc);
      return mc(r, `Which part of the water cycle is this? *${d}*`, name, r.shuffle(proc.map((x) => x[0]).filter((x) => x !== name)),
        ["Is the water changing state (liquid ↔ gas), falling, or moving over or into the ground?", "Evaporation and transpiration make vapour; condensation makes clouds."], [`That is ${name.toLowerCase()}.`], { name }); },
    () => { const t1 = r.pick([5, 10, 15]), t2 = t1 + 20, ratio = es(t2) / es(t1);
      return mc(r, `A puddle dries on a ${t1} °C day and on a ${t2} °C day with the same sunshine. What happens on the warmer day?`, "It evaporates faster", ["It evaporates slower", "It evaporates at the same speed", "It cannot evaporate"],
        ["Warmer water molecules move faster.", "Warm air can also hold more water vapour."], [`Warmer water evaporates faster. Air at ${t2} °C can hold about ${ratio.toFixed(1)} times as much water vapour as air at ${t1} °C.`], { t1, t2 }); },
    () => mc(r, "Where is most of Earth's water?", "In the oceans (about 97%)", ["In glaciers and ice caps (about 70%)", "In rivers and lakes (about 50%)", "In the air as clouds (about 30%)"],
      ["Think about how much of Earth's surface is covered by sea.", "Ice and groundwater hold most of the fresh water, but fresh water is only a few percent."], ["About 97% of Earth's water is salty ocean water. Most of the rest is ice and groundwater."], { fact: "ocean" }),
    () => mc(r, "A field is paved over to make a car park. What happens to rainwater there?", "More runoff and less infiltration", ["More infiltration and less runoff", "More transpiration", "The rain evaporates before landing"],
      ["Can water soak through pavement?", "Water that can't soak in has to flow somewhere."], ["Pavement doesn't let water soak in, so infiltration drops and more water runs off, which can cause floods."], { fact: "pavement" }),
    () => mc(r, "What powers the water cycle?", "Energy from the Sun (and gravity pulling water down)", ["The Moon's light", "Heat from Earth's core", "Wind from the ocean only"],
      ["What heats water so it evaporates?", "What makes rain fall and rivers flow downhill?"], ["Sunlight evaporates water and drives the weather; gravity brings precipitation down and makes water flow downhill."], { fact: "energy" }),
    () => mc(r, "Clouds form when water vapour…", "cools and condenses into tiny droplets or ice crystals", ["heats up and becomes a gas", "freezes into hailstones on the ground", "mixes with smoke and turns solid"],
      ["Air cools as it rises.", "Cold air can hold less water vapour."], ["Rising air cools; when it can no longer hold all its vapour, the vapour condenses on dust specks into droplets or ice crystals: a cloud."], { fact: "cloud" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "The water cycle", area: "science", category: "earth",
  grades: ["1", "2", "3", "4", "5", "6", "7"], icon: "💧",
  desc: "Change temperature, sunshine, plants and ground to see evaporation, rain, runoff and more, then follow one drop's journey.",
  lesson: `# Water on the move

Earth's water is always moving and changing state, powered by **sunlight** and pulled down by **gravity**.

- **Evaporation:** the Sun warms liquid water and it becomes invisible water vapour.
- **Transpiration:** plants pull water from the soil and release vapour from their leaves.
- **Condensation:** rising air cools, and vapour turns into tiny droplets that make clouds.
- **Precipitation:** droplets join until they are heavy enough to fall as rain, or as snow when it's cold.
- **Runoff:** water flows downhill over the ground into rivers and back to the sea.
- **Infiltration:** water soaks into the ground and becomes groundwater, which seeps slowly toward the sea.

**Try it:** make it hot and sunny and watch evaporation grow. Drop the temperature below freezing to get snow on the mountain. Then press **Follow a drop** to trace one drop's journey: every trip is different!`,
  mount,
  challenges: [
    { text: "Make it **snow** on the mountain.", check: (s) => s.snowing, hint: "Lower the temperature below 2 °C and wait for the clouds to drop their water (press Play)." },
    { text: "Make evaporation at least **twice** as fast as at the start.", check: (s) => s.evapRatio >= 2, hint: "Raise the temperature and the sunlight." },
    { text: "Show strong **transpiration**: lots of plants and lots of sun.", check: (s) => s.plants >= 60 && s.sun >= 60 && s.transp > 0.2, hint: "Raise plant cover and sunlight to 60% or more." },
    { text: "Make **runoff** bigger than **infiltration**.", check: (s) => s.runoff > s.infil, hint: "Turn the ground into pavement so water can't soak in." },
    { text: "Follow a drop through at least **4 different places**.", check: (s) => s.dropVisited.length >= 4, hint: "Press “Drop: next step” several times. If it gets stuck, add sunlight or warmth." },
  ],
  quiz,
};
