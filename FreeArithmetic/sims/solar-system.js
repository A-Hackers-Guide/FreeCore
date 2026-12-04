// Solar system explorer: planets on circular orbits (simplified), true or squeezed distance scale,
// time speed, labels, facts card per planet, Kepler's third law readout and a "your object" orbit.
// Pure model at the bottom of the file header (export const model) so node tests can import it.
import { makeRng } from "../engine/rng.js";

const ID = "solar-system";
const P = "sim-solar-system-";
const YEAR_DAYS = 365.25;

/* ------------------------------------------------------------------ data + model */
// a = semi-major axis (AU), period = sidereal orbit (Earth years), radius km, L0 = mean longitude at
// 1 Jan 2000 (degrees, used only to start the planets in roughly the right places).
const PLANETS = [
  { name: "Mercury", a: 0.387, period: 0.241, radius: 2440, L0: 252, color: "#b8b3ad", size: 3, kind: "rocky", moons: "none", day: "59 Earth days to spin once", temp: "about −170 °C at night to 430 °C by day", fact: "The smallest planet. With almost no air to hold heat, its nights are freezing and its days scorching." },
  { name: "Venus", a: 0.723, period: 0.615, radius: 6052, L0: 181, color: "#e9c77b", size: 4, kind: "rocky", moons: "none", day: "243 Earth days, spinning backwards", temp: "about 465 °C everywhere", fact: "Thick carbon-dioxide air traps heat, making Venus hotter than Mercury even though it is farther from the Sun." },
  { name: "Earth", a: 1.0, period: 1.0, radius: 6371, L0: 100, color: "#4f9cf0", size: 4, kind: "rocky", moons: "1 (the Moon)", day: "about 24 hours", temp: "about 15 °C on average", fact: "The only planet known to have liquid water oceans on its surface and life." },
  { name: "Mars", a: 1.524, period: 1.881, radius: 3390, L0: 355, color: "#e0663a", size: 3.5, kind: "rocky", moons: "2 small moons (Phobos and Deimos)", day: "about 24.6 hours", temp: "about −60 °C on average", fact: "Rusty iron dust makes it red. It has the tallest volcano known, Olympus Mons." },
  { name: "Jupiter", a: 5.203, period: 11.86, radius: 69911, L0: 34, color: "#d9a46c", size: 8, kind: "gas giant", moons: "dozens (more keep being discovered)", day: "about 10 hours", temp: "about −110 °C at the cloud tops", fact: "The largest planet: more than twice the mass of all the other planets put together. Its Great Red Spot is a giant storm." },
  { name: "Saturn", a: 9.537, period: 29.46, radius: 58232, L0: 50, color: "#e8d08f", size: 7, kind: "gas giant", moons: "well over a hundred known", day: "about 10.7 hours", temp: "about −140 °C at the cloud tops", fact: "Its bright rings are made of countless pieces of ice and rock, most smaller than a house." },
  { name: "Uranus", a: 19.19, period: 84.01, radius: 25362, L0: 314, color: "#8fd9e0", size: 5.5, kind: "ice giant", moons: "27 known", day: "about 17 hours", temp: "about −195 °C", fact: "It is tipped on its side (axis tilted about 98°), so each pole gets about 42 years of sunlight, then 42 years of darkness." },
  { name: "Neptune", a: 30.07, period: 164.8, radius: 24622, L0: 304, color: "#4a6fe3", size: 5.5, kind: "ice giant", moons: "16 known", day: "about 16 hours", temp: "about −200 °C", fact: "The windiest planet, with winds faster than 2000 km/h. It has gone around the Sun only once since it was discovered in 1846." },
];

export const model = {
  PLANETS,
  // Kepler's third law for things orbiting the Sun: P² = a³ (P in Earth years, a in AU).
  keplerPeriod: (aAU) => Math.pow(aAU, 1.5),
  distanceForPeriod: (pYears) => Math.pow(pYears, 2 / 3),
  periodRatio: (a1, a2) => Math.pow(a2 / a1, 1.5),
  // average orbital speed for a circular orbit, km/s (Earth ≈ 29.8 km/s)
  orbitalSpeed: (aAU) => (2 * Math.PI * aAU * 1.496e8) / (model.keplerPeriod(aAU) * YEAR_DAYS * 86400),
  // angle (radians, counter-clockwise seen from above the north pole) after `days`
  angleAt(planet, days) {
    const period = planet.period ?? model.keplerPeriod(planet.a);
    return (planet.L0 || 0) * Math.PI / 180 + 2 * Math.PI * days / (period * YEAR_DAYS);
  },
  byName: (n) => PLANETS.find((p) => p.name === n),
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
.${P}main{display:grid;gap:12px;grid-template-columns:minmax(0,1fr)}
@media (min-width:900px){.${P}main{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
.${P}kepler{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.9rem;margin-top:6px}
.${P}kepler td,.${P}kepler th{border-top:1px solid var(--line);padding:4px 6px;text-align:right}
.${P}kepler th:first-child,.${P}kepler td:first-child{text-align:left}
.${P}dot{display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-right:6px;vertical-align:-1px}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { selected: "Earth", trueScale: false, view: "all", labels: true, days: 0, speedExp: 50, objA: 2.5, playing: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const objPeriod = () => model.keplerPeriod(S.objA);
  const daysPerSec = () => Math.round(Math.pow(10, S.speedExp / 25));

  const stage = h("div", { class: P + "stage" });
  const wrap = h("div", { class: P + "wrap" });
  const facts = h("div", { class: P + "card", "aria-live": "polite" });
  const main = h("div", { class: P + "main" }, stage, facts);
  const cv = makeCanvas(stage, (w) => Math.max(280, Math.min(w * 0.82, 640)), "Top view of the planets orbiting the Sun");
  const stars = (() => { const r = makeRng(42); return Array.from({ length: ctx.lowEnd ? 60 : 160 }, () => [r(), r(), r() * 1.2 + 0.2]); })();

  const playBtn = btn(ctx.reducedMotion ? "Step 30 days" : "Play", () => {
    if (ctx.reducedMotion) { S.days += 30; draw(); updateText(); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  function syncPlay() { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing)); } }
  const resetBtn = btn("Reset time", () => { S.days = 0; draw(); updateText(); changed(); });
  const scaleSeg = seg("Distances", [{ v: false, t: "Squeezed" }, { v: true, t: "True scale" }], S.trueScale, (v) => { S.trueScale = v; draw(); changed(); });
  const viewSeg = seg("View", [{ v: "all", t: "Whole system" }, { v: "inner", t: "Inner planets" }], S.view, (v) => { S.view = v; draw(); changed(); });
  const labelSeg = seg("Labels", [{ v: true, t: "On" }, { v: false, t: "Off" }], S.labels, (v) => { S.labels = v; draw(); changed(); });
  const speed = slider("Speed", 0, 100, 1, S.speedExp, () => daysPerSec().toLocaleString("en-US") + " days / s", (v) => { S.speedExp = v; changed(); });
  const objSl = slider("Your object's distance (AU)", 0.3, 40, 0.1, S.objA, (v) => v.toFixed(1) + " AU", (v) => { S.objA = v; draw(); updateText(); changed(); });
  const pick = seg("Choose a planet", [...PLANETS.map((p) => ({ v: p.name, t: p.name })), { v: "object", t: "Your object" }], S.selected, (v) => { S.selected = v; draw(); updateText(); changed(); });

  const tDays = stat("Time since 1 Jan 2000"), tEarth = stat("Earth orbits completed");
  const read = h("div", { class: P + "read" }, tDays.el, tEarth.el);
  wrap.append(main, h("div", { class: P + "btns" }, playBtn, resetBtn), pick.el,
    h("div", { class: P + "controls" }, speed.el, objSl.el, scaleSeg.el, viewSeg.el, labelSeg.el), read,
    h("p", { class: P + "note" }, "Simplified: orbits are drawn as circles (real ones are slightly oval) and planet sizes are hugely exaggerated so you can see them. On a true size scale every planet would be smaller than a pixel."));
  root.append(wrap);

  function radiusFor(a, R, sunR) {
    const maxA = S.view === "inner" ? 1.75 : 31;
    if (S.trueScale) return R * a / maxA;
    return sunR + 8 + (R - sunR - 8) * Math.sqrt(a / maxA);
  }
  function positions() {
    const W = cv.w, H = cv.h, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 16;
    const sunR = S.trueScale ? 4 : 11;
    const list = PLANETS.map((p) => ({ p, r: radiusFor(p.a, R, sunR), th: model.angleAt(p, S.days) }));
    list.push({ p: { name: "object", a: S.objA, L0: 200, color: "#ffffff", size: 2.5 }, r: radiusFor(S.objA, R, sunR), th: model.angleAt({ a: S.objA, L0: 200 }, S.days) });
    const maxR = R + 4;
    return { cx, cy, R, sunR, list: list.map((o) => ({ ...o, x: cx + o.r * Math.cos(o.th), y: cy - o.r * Math.sin(o.th), vis: o.r <= maxR })) };
  }
  function draw() {
    const g = cv.g, W = cv.w, H = cv.h; if (!W) return;
    const pos = positions();
    g.fillStyle = "#0a0f1f"; g.fillRect(0, 0, W, H);
    for (const [x, y, s] of stars) { g.fillStyle = `rgba(255,255,255,${0.25 + s * 0.35})`; g.fillRect(x * W, y * H, s, s); }
    // orbits
    for (const o of pos.list) {
      if (!o.vis) continue;
      const sel = o.p.name === S.selected;
      g.beginPath(); g.arc(pos.cx, pos.cy, o.r, 0, Math.PI * 2);
      g.setLineDash(o.p.name === "object" ? [4, 4] : []);
      g.strokeStyle = sel ? "rgba(125,211,252,.95)" : "rgba(255,255,255,.18)"; g.lineWidth = sel ? 2 : 1; g.stroke();
    }
    g.setLineDash([]);
    // sun
    const sg = g.createRadialGradient(pos.cx, pos.cy, 0, pos.cx, pos.cy, pos.sunR * 2.2);
    sg.addColorStop(0, "#fff7c2"); sg.addColorStop(0.45, "#ffcc33"); sg.addColorStop(1, "rgba(255,170,0,0)");
    g.fillStyle = sg; g.beginPath(); g.arc(pos.cx, pos.cy, pos.sunR * 2.2, 0, Math.PI * 2); g.fill();
    // planets
    g.font = "12px system-ui, sans-serif"; g.textBaseline = "middle";
    for (const o of pos.list) {
      if (!o.vis) continue;
      const r = o.p.size;
      if (o.p.name === "Saturn") { g.strokeStyle = "rgba(240,220,160,.85)"; g.lineWidth = 1.5; g.beginPath(); g.ellipse(o.x, o.y, r * 2, r * 0.8, -0.4, 0, Math.PI * 2); g.stroke(); }
      g.fillStyle = o.p.color; g.beginPath(); g.arc(o.x, o.y, r, 0, Math.PI * 2); g.fill();
      if (o.p.name === S.selected) { g.strokeStyle = "#7dd3fc"; g.lineWidth = 2; g.beginPath(); g.arc(o.x, o.y, r + 5, 0, Math.PI * 2); g.stroke(); }
      if (S.labels || o.p.name === S.selected) {
        g.fillStyle = "#e5e7eb"; const t = o.p.name === "object" ? "your object" : o.p.name;
        const tx = o.x + r + 5, tw = g.measureText(t).width;
        g.fillText(t, tx + tw > W - 2 ? o.x - r - 5 - tw : tx, o.y - r - 4);
      }
    }
    g.fillStyle = "rgba(229,231,235,.8)"; g.textBaseline = "alphabetic";
    g.fillText(S.trueScale ? "Distances to scale (sizes not)" : "Distances squeezed (not to scale)", 8, H - 10);
    if (S.view === "inner") g.fillText("Inner planets only (to 1.75 AU)", 8, 18);
  }
  function updateText() {
    tDays.set(Math.round(S.days).toLocaleString("en-US") + " days");
    tEarth.set(fmt(S.days / YEAR_DAYS, 2));
    const isObj = S.selected === "object";
    const p = isObj ? null : model.byName(S.selected);
    const a = isObj ? S.objA : p.a, per = isObj ? objPeriod() : p.period;
    const rows = h("table", { class: P + "kepler" },
      h("tr", null, h("th", null, "Kepler's 3rd law"), h("th", null, "value")),
      h("tr", null, h("td", null, "distance a (AU)"), h("td", null, fmt(a, 3))),
      h("tr", null, h("td", null, "period P (years)"), h("td", null, fmt(per, 3))),
      h("tr", null, h("td", null, "a³"), h("td", null, fmt(a ** 3, 3))),
      h("tr", null, h("td", null, "P²"), h("td", null, fmt(per ** 2, 3))),
      h("tr", null, h("td", null, "P² ÷ a³"), h("td", null, fmt(per ** 2 / a ** 3, 3))),
      h("tr", null, h("td", null, "average speed"), h("td", null, fmt(model.orbitalSpeed(a), 1) + " km/s")));
    fill(facts);
    if (isObj) {
      facts.append(h("h3", null, h("span", { class: P + "dot", style: "background:#fff;border:1px solid var(--line)" }), "Your object"),
        h("p", { class: P + "note" }, "An imaginary asteroid or comet on a circular orbit. Move its distance slider and watch Kepler's law predict its year: P = a^1.5."),
        h("p", null, "One orbit takes ", h("b", null, fmt(per, 2) + " Earth years"), "."), rows);
    } else {
      facts.append(h("h3", null, h("span", { class: P + "dot", style: "background:" + p.color }), p.name),
        h("p", null, p.fact),
        h("p", { class: P + "note" }, `Type: ${p.kind} · radius ${p.radius.toLocaleString("en-US")} km · moons: ${p.moons} · day: ${p.day} · temperature: ${p.temp}`),
        h("p", null, "One year here = ", h("b", null, p.period < 1 ? Math.round(p.period * YEAR_DAYS) + " Earth days" : fmt(p.period, 2) + " Earth years"), "."), rows);
    }
  }
  const loop = makeLoop((dt) => { S.days += dt * daysPerSec(); draw(); updateText(); if (Math.random() < 0.1) changed(); });
  cv.draw = draw;
  cv.c.addEventListener("pointerdown", (e) => {
    const rect = cv.c.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = null, bd = 26;
    for (const o of positions().list) { if (!o.vis) continue; const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = o.p.name; } }
    if (best) { S.selected = best; pick.set(best); draw(); updateText(); changed(); }
  });
  draw(); updateText();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { return { selected: S.selected, trueScale: S.trueScale, view: S.view, labels: S.labels, days: S.days, objA: S.objA, objPeriod: objPeriod(), playing: S.playing }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const k = r.int(2, 6), a = k * k, per = k ** 3;
      return { q: `An asteroid orbits the Sun at an average distance of ${a} AU. Use Kepler's third law $P^2 = a^3$ (P in Earth years, a in AU). How many years does one orbit take?`,
        a: { kind: "num", value: per, tol: 0.01 }, unit: "years", data: { a, per },
        hints: [`Work out $a^3 = ${a}^3$.`, `Then P is the square root of that number. Tip: $${a} = ${k}^2$, so $P = ${k}^3$.`],
        steps: [`$a^3 = ${a}^3 = ${a ** 3}$`, `$P^2 = ${a ** 3}$, so $P = \\sqrt{${a ** 3}} = ${per}$ years.`] }; },
    () => { const k = r.int(2, 5), per = k ** 3, a = k * k;
      return { q: `A comet takes ${per} Earth years to orbit the Sun once (a circular orbit, to keep it simple). Using $P^2 = a^3$, how far from the Sun is it, in AU?`,
        a: { kind: "num", value: a, tol: 0.01 }, unit: "AU", data: { a, per },
        hints: [`Square the period: $${per}^2 = ${per * per}$. That equals $a^3$.`, `Find the cube root of ${per * per}.`],
        steps: [`$P^2 = ${per}^2 = ${per * per}$`, `$a^3 = ${per * per}$, so $a = \\sqrt[3]{${per * per}} = ${a}$ AU.`] }; },
    () => { const f = r.pick([4, 9, 16]), ans = Math.round(f ** 1.5);
      return { q: `Planet B is ${f} times as far from its star as planet A. By Kepler's third law, how many times longer is planet B's year?`,
        a: { kind: "num", value: ans, tol: 0.01 }, data: { f, ans },
        hints: ["$P^2$ is proportional to $a^3$, so $P$ is proportional to $a^{1.5}$.", `Compute $${f}^{1.5} = (\\sqrt{${f}})^3$.`],
        steps: [`$\\sqrt{${f}} = ${Math.sqrt(f)}$`, `$${Math.sqrt(f)}^3 = ${ans}$, so B's year is ${ans} times as long.`] }; },
    () => { const set = r.sample(PLANETS, 4), right = set.reduce((m, p) => (p.a < m.a ? p : m));
      return mc(r, `Which of these planets has the **shortest** year?`, right.name, set.filter((p) => p !== right).map((p) => p.name),
        ["Kepler's law: the closer a planet is to the Sun, the shorter its year.", "Find the planet closest to the Sun in the list."],
        [`${right.name} is closest to the Sun (${right.a} AU), so it has the shortest orbit and moves fastest: its year is ${right.period} Earth years.`], { names: set.map((p) => p.name) }); },
    () => { const p = r.pick(PLANETS);
      return mc(r, `About how long is one year on ${p.name}?`, p.period < 1 ? `${Math.round(p.period * YEAR_DAYS)} Earth days` : `${fmt(p.period, 1)} Earth years`,
        r.sample(PLANETS.filter((x) => x !== p), 3).map((x) => (x.period < 1 ? `${Math.round(x.period * YEAR_DAYS)} Earth days` : `${fmt(x.period, 1)} Earth years`)),
        [`${p.name} is ${p.a} AU from the Sun.`, `Use $P = a^{1.5}$: $${p.a}^{1.5}$.`], [`$P = ${p.a}^{1.5} \\approx ${fmt(model.keplerPeriod(p.a), 2)}$ Earth years.`], { planet: p.name }); },
    () => mc(r, "Compared with planets close to the Sun, planets far from the Sun…", "move more slowly and take longer to orbit",
      ["move faster and take less time to orbit", "move more slowly but take less time to orbit", "all take exactly one Earth year to orbit"],
      ["Look at the speed readout for Mercury and for Neptune.", "Far planets have a longer path AND move more slowly."],
      ["Farther planets feel a weaker pull from the Sun, so they move more slowly along a much longer path, giving a longer year (Neptune: about 165 years)."], { fact: "speed" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Solar system explorer", area: "science", category: "space",
  grades: ["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"], icon: "🪐",
  desc: "Watch the planets orbit the Sun, switch to true distances and test Kepler's third law.",
  lesson: `# How the planets move

The eight planets all travel around the Sun in the same direction. The closer a planet is, the stronger the Sun's pull, the faster it moves and the shorter its path. That is why Mercury races around in 88 days while Neptune needs about 165 years.

**Distance scale.** Astronomers measure the solar system in **AU** (astronomical units): 1 AU is the average Earth–Sun distance, about 150 million km. Press **True scale** to see how much empty space there is; the squeezed view moves the outer planets in so you can see everything at once.

**Kepler's third law.** For anything orbiting the Sun, $P^2 = a^3$ when the period $P$ is in Earth years and the distance $a$ is in AU. Pick any planet and look at the table: $P^2 \\div a^3$ always comes out close to 1.

**Try it:** move **your object** and predict its year before you read it. A distance of 4 AU should give $P = 4^{1.5} = 8$ years.

*Simplified model: circular orbits and enlarged planets.*`,
  mount,
  challenges: [
    { text: "Select **Jupiter** and read how long its year is.", check: (s) => s.selected === "Jupiter", hint: "Use the planet buttons, or tap Jupiter in the picture (the big tan planet)." },
    { text: "Turn on **True scale** while viewing the **whole system**.", check: (s) => s.trueScale && s.view === "all", hint: "Distances → True scale, and View → Whole system." },
    { text: "Let time run until Earth has gone around the Sun once (365 days or more).", check: (s) => s.days >= YEAR_DAYS, hint: "Press Play and raise the speed, or use the step button." },
    { text: "Put **your object** on an orbit that takes about **8 years**.", check: (s) => Math.abs(s.objPeriod - 8) < 0.3, hint: "P² = a³, so a = 8^(2/3). Try a distance of 4 AU." },
    { text: "Find the planet whose year lasts about **165 Earth years**.", check: (s) => s.selected === "Neptune", hint: "It must be very far from the Sun: check the outermost planet." },
  ],
  quiz,
};
