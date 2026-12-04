// Greenhouse effect: a zero-dimensional energy-balance model. Sunlight in (minus what clouds and ice
// reflect) vs infrared out (reduced by greenhouse gases). Adjust CO2, clouds and ice and watch the
// planet warm or cool toward a new balance. Photon animation follows a one-layer atmosphere picture.
const ID = "greenhouse";
const P = "sim-greenhouse-";

/* ------------------------------------------------------------------ model (pure) */
const SIGMA = 5.670e-8, S0 = 1361, T_REF = 288, CO2_REF = 280;
const albedo = (clouds, ice) => 0.06 + 0.30 * clouds + 0.40 * ice;          // clouds, ice: fractions 0..1
const forcing = (co2) => 5.35 * Math.log(Math.max(1, co2) / CO2_REF);           // W/m², standard CO2 fit
const ALB_REF = albedo(0.67, 0.10);
const EPS_REF = (S0 / 4) * (1 - ALB_REF) / (SIGMA * T_REF ** 4);                 // calibrated: 15 °C today-ish
function emissivity(co2, clouds = 0.67, feedback = true) {
  const fb = feedback ? 2.6 : 1; // water-vapour & other fast feedbacks roughly multiply CO2's effect
  const e = EPS_REF + 0.04 * (0.67 - clouds) - fb * forcing(co2) / (SIGMA * T_REF ** 4);
  return Math.max(0.3, Math.min(1, e));
}
const tempFor = (alb, eps) => Math.pow((S0 / 4) * (1 - Math.max(0, Math.min(0.95, alb))) / (Math.max(0.3, Math.min(1, eps)) * SIGMA), 0.25);
export const model = {
  SIGMA, S0, CO2_REF, albedo, forcing, emissivity, tempFor,
  energyIn: (alb) => (S0 / 4) * (1 - alb),
  energyOut: (T, eps) => eps * SIGMA * T ** 4,
  equilibrium: ({ co2 = 280, clouds = 0.67, ice = 0.1, feedback = true } = {}) => tempFor(albedo(clouds, ice), emissivity(co2, clouds, feedback)),
  // one time step: heat capacity of the ocean's mixed layer (~ 70 m of water) sets how fast T responds
  step(T, p, years) {
    const C = 2.9e8, alb = albedo(p.clouds, p.ice), eps = emissivity(p.co2, p.clouds, p.feedback);
    const n = Math.max(1, Math.ceil(years / 0.25)), dt = years / n * 3.156e7;
    for (let i = 0; i < n; i++) T += ((S0 / 4) * (1 - alb) - eps * SIGMA * T ** 4) / C * dt;
    return Math.max(150, Math.min(400, T));
  },
  // fraction of surface infrared absorbed by the atmosphere in the matching one-layer picture
  absorbedIR: (eps) => Math.max(0, Math.min(1, 2 * (1 - eps))),
  toC: (K) => K - 273.15,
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
@media (min-width:880px){.${P}cols{grid-template-columns:minmax(0,1.6fr) minmax(240px,1fr)}}
.${P}check{display:flex;gap:8px;align-items:center;min-height:40px;font-size:.92rem}
.${P}check input{width:22px;height:22px;accent-color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const p = { co2: 280, clouds: 0.67, ice: 0.1, feedback: true };
  const S = { T: model.equilibrium(p), years: 0, playing: false };
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" });
  const cv = makeCanvas(stage, (w) => Math.max(280, Math.min(w * 0.7, 560)), "Sunlight and infrared heat moving between space, the atmosphere and Earth's surface");
  const card = h("div", { class: P + "card", "aria-live": "polite" });

  const co2 = slider("Carbon dioxide (CO₂)", 150, 1200, 5, p.co2, (v) => v + " ppm", (v) => { p.co2 = v; touched(); });
  const cl = slider("Cloud cover", 0, 100, 1, 67, (v) => v + "%", (v) => { p.clouds = v / 100; touched(); });
  const ic = slider("Ice and snow cover", 0, 60, 1, 10, (v) => v + "%", (v) => { p.ice = v / 100; touched(); });
  const fb = h("input", { type: "checkbox", id: P + "fb", checked: true });
  fb.addEventListener("change", () => { p.feedback = fb.checked; touched(); });
  const presets = [["Ice age", 185], ["Pre-industrial", 280], ["Mid-2020s", 425], ["Doubled", 560], ["Tripled", 840]].map(([t, v]) => btn(`${t} (${v})`, () => { p.co2 = v; co2.set(v); touched(); }));
  const playBtn = btn(ctx.reducedMotion ? "Step 5 years" : "Play", () => {
    if (ctx.reducedMotion) { S.T = model.step(S.T, p, 5); S.years += 5; update(); changed(); return; }
    S.playing = !S.playing; S.playing ? loop.start() : loop.stop(); syncPlay();
  });
  const syncPlay = () => { if (!ctx.reducedMotion) { playBtn.textContent = S.playing ? "Pause" : "Play"; playBtn.setAttribute("aria-pressed", String(S.playing)); } };
  const eqBtn = btn("Jump to balance", () => { S.T = model.equilibrium(p); update(); changed(); });
  const resetBtn = btn("Reset", () => { Object.assign(p, { co2: 280, clouds: 0.67, ice: 0.1, feedback: true }); co2.set(280); cl.set(67); ic.set(10); fb.checked = true; S.T = model.equilibrium(p); S.years = 0; photons.length = 0; update(); changed(); });
  function touched() { if (!ctx.reducedMotion && !S.playing) { S.playing = true; loop.start(); syncPlay(); } update(); changed(); }

  const sT = stat("Average surface temperature"), sEq = stat("Balance temperature"), sIn = stat("Energy in (absorbed sunlight)"), sOut = stat("Energy out (infrared to space)"), sImb = stat("Imbalance"), sAlb = stat("Albedo (reflected)");
  wrap.append(h("div", { class: P + "cols" }, stage, card), h("div", { class: P + "read" }, sT.el, sEq.el, sIn.el, sOut.el, sImb.el, sAlb.el),
    h("div", { class: P + "btns" }, playBtn, eqBtn, resetBtn), h("div", { class: P + "controls" }, co2.el, cl.el, ic.el),
    h("div", { class: P + "btns", role: "group", "aria-label": "CO2 presets" }, ...presets),
    h("label", { class: P + "check", for: P + "fb" }, fb, "Include water-vapour feedback (warmer air holds more water vapour, a greenhouse gas)"),
    h("p", { class: P + "note" }, "Simplified 0-D model: the whole Earth is one average temperature, clouds only reflect sunlight plus a small warming effect, and ice cover is set by you rather than melting by itself. It is tuned to give about 15 °C at 280 ppm and about 3 °C of warming for doubled CO₂, close to mainstream estimates. Real oceans take decades to centuries to catch up."));
  root.append(wrap);

  // photons: kind "sun" (down), "refl" (up, reflected), "ir" (up from surface), "back" (down from air)
  const photons = []; let acc = 0;
  function geom() { const W = cv.w, H = cv.h; return { W, H, top: H * 0.1, airTop: H * 0.3, airBot: H * 0.62, cloudY: H * 0.42, ground: H * 0.8 }; }
  function spawnStep(dt) {
    const G = geom(), max = ctx.lowEnd ? 40 : 140; acc += dt * (ctx.lowEnd ? 4 : 10);
    while (acc >= 1) { acc -= 1; if (photons.length < max) photons.push({ k: "sun", x: G.W * (0.12 + Math.random() * 0.66), y: G.top, vy: 120, t: 0 }); }
    const alb = albedo(p.clouds, p.ice), eps = emissivity(p.co2, p.clouds, p.feedback), fAbs = model.absorbedIR(eps);
    const cloudShare = (0.30 * p.clouds) / alb, iceShare = (0.40 * p.ice) / alb;
    for (let i = photons.length - 1; i >= 0; i--) {
      const ph = photons[i]; ph.t += dt; ph.y += ph.vy * dt;
      if (ph.k === "sun") {
        if (!ph.rolled && ph.y >= G.cloudY) { ph.rolled = true; if (Math.random() < alb * cloudShare) { ph.k = "refl"; ph.vy = -120; continue; } }
        if (ph.y >= G.ground) { if (Math.random() < alb * (1 - cloudShare) || (iceShare > 0 && isIce(ph.x, G) && Math.random() < 0.6)) { ph.k = "refl"; ph.vy = -120; } else { ph.k = "ir"; ph.vy = -80; ph.rolled = false; ph.phase = Math.random() * 6; } }
      } else if (ph.k === "ir") {
        if (!ph.rolled && ph.y <= (G.airTop + G.airBot) / 2) { ph.rolled = true; if (Math.random() < fAbs) { ph.flash = 0.4; if (Math.random() < 0.5) { ph.k = "back"; ph.vy = 80; } } }
      } else if (ph.k === "back") { if (ph.y >= G.ground) { ph.k = "ir"; ph.vy = -80; ph.rolled = false; } }
      if (ph.flash) ph.flash = Math.max(0, ph.flash - dt);
      if (ph.y < 0 || ph.t > 20) photons.splice(i, 1);
    }
  }
  const isIce = (x, G) => { const w = G.W * p.ice * 0.5; return x < w || x > G.W - w; };
  function draw() {
    const g = cv.g, G = geom(); if (!G.W) return;
    const { W, H } = G, eps = emissivity(p.co2, p.clouds, p.feedback), Tc = model.toC(S.T);
    // space and sun
    g.fillStyle = "#070b1a"; g.fillRect(0, 0, W, G.airTop);
    const sg = g.createRadialGradient(W * 0.45, -30, 10, W * 0.45, -30, 90); sg.addColorStop(0, "#fff7c2"); sg.addColorStop(0.4, "#ffcf3a"); sg.addColorStop(1, "rgba(255,190,40,0)"); g.fillStyle = sg; g.fillRect(0, 0, W, 70);
    // atmosphere: thicker tint with more greenhouse effect
    const gh = Math.min(1, model.absorbedIR(eps));
    const ag = g.createLinearGradient(0, G.airTop, 0, G.ground); ag.addColorStop(0, `rgba(96,165,250,${0.15 + gh * 0.25})`); ag.addColorStop(1, `rgba(147,197,253,${0.35 + gh * 0.35})`);
    g.fillStyle = "#0b1330"; g.fillRect(0, G.airTop, W, G.ground - G.airTop); g.fillStyle = ag; g.fillRect(0, G.airTop, W, G.ground - G.airTop);
    // greenhouse gas molecules (count grows with CO2)
    const nMol = Math.min(ctx.lowEnd ? 20 : 50, Math.round(6 + p.co2 / 25));
    for (let i = 0; i < nMol; i++) { const x = ((i * 97.13) % 1) * W, y = G.airTop + 10 + ((i * 53.71) % 1) * (G.airBot - G.airTop); g.fillStyle = "#1f2937"; g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); g.fillStyle = "#ef4444"; g.beginPath(); g.arc(x - 5, y, 2.4, 0, Math.PI * 2); g.arc(x + 5, y, 2.4, 0, Math.PI * 2); g.fill(); }
    // clouds
    const nC = Math.round(p.clouds * 7);
    for (let i = 0; i < nC; i++) { const x = W * (0.08 + 0.85 * ((i * 0.618) % 1)), y = G.cloudY + ((i % 3) - 1) * 10; g.fillStyle = "rgba(241,245,249,.92)"; for (const [dx, dy, r] of [[-14, 2, 11], [0, -6, 14], [14, 2, 11]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); } }
    // ground colour by temperature, ice at the edges
    // land colour: frosty below 0 °C, green around today's temperature, browner when very hot
    g.fillStyle = Tc < 0 ? "#cbd5e1" : Tc < 8 ? "#7fa36b" : Tc < 22 ? "#4d9f45" : Tc < 30 ? "#9a9a3c" : "#b08447"; g.fillRect(0, G.ground, W, H - G.ground);
    g.fillStyle = "#2b6cb0"; g.fillRect(W * 0.35, G.ground + (H - G.ground) * 0.35, W * 0.3, (H - G.ground) * 0.65);
    const iw = W * p.ice * 0.5; g.fillStyle = "#f8fafc"; g.fillRect(0, G.ground, iw, H - G.ground); g.fillRect(W - iw, G.ground, iw, H - G.ground);
    // photons
    for (const ph of photons) {
      if (ph.k === "sun" || ph.k === "refl") { g.strokeStyle = ph.k === "sun" ? "#facc15" : "#fde68a"; g.lineWidth = 2; g.beginPath(); g.moveTo(ph.x, ph.y); g.lineTo(ph.x, ph.y - Math.sign(ph.vy) * 12); g.stroke(); }
      else { g.strokeStyle = ph.k === "back" ? "#fb7185" : "#ef4444"; g.lineWidth = 2; g.beginPath(); for (let s = 0; s <= 14; s += 2) { const yy = ph.y - Math.sign(ph.vy) * s, xx = ph.x + Math.sin(s * 0.9 + ph.phase) * 3; s ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke(); if (ph.flash) { g.fillStyle = `rgba(239,68,68,${ph.flash * 2})`; g.beginPath(); g.arc(ph.x, ph.y, 7, 0, Math.PI * 2); g.fill(); } }
    }
    g.lineWidth = 1;
    // labels
    g.font = "12px system-ui, sans-serif"; g.textAlign = "left"; g.fillStyle = "#e5e7eb";
    g.fillText("Space", 8, 16); g.fillText("Atmosphere with CO₂ and water vapour", 8, G.airTop + 16);
    g.fillStyle = "#facc15"; g.fillText("— sunlight", W - 112, 16); g.fillStyle = "#f87171"; g.fillText("∿ infrared heat", W - 112, 32);
    // energy bars
    const ein = model.energyIn(albedo(p.clouds, p.ice)), eout = model.energyOut(S.T, eps), bh = (v) => Math.min(G.airBot - G.top, v / 400 * (G.airBot - G.top));
    const bx = W - 70, base = G.airBot;
    g.fillStyle = "rgba(15,23,42,.6)"; g.fillRect(bx - 8, base - (G.airBot - G.top) - 6, 72, G.airBot - G.top + 26);
    g.fillStyle = "#facc15"; g.fillRect(bx, base - bh(ein), 22, bh(ein)); g.fillStyle = "#ef4444"; g.fillRect(bx + 30, base - bh(eout), 22, bh(eout));
    g.fillStyle = "#e5e7eb"; g.font = "10px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("in", bx + 11, base + 12); g.fillText("out", bx + 41, base + 12);
    // thermometer
    const tx = 18, tt = G.airBot - 10, tb = G.ground + (H - G.ground) / 2;
    g.fillStyle = "rgba(255,255,255,.85)"; g.fillRect(tx - 5, tt, 10, tb - tt); g.beginPath(); g.arc(tx, tb, 9, 0, Math.PI * 2); g.fill();
    const fr = Math.max(0, Math.min(1, (Tc + 30) / 70));
    g.fillStyle = "#dc2626"; g.fillRect(tx - 3, tb - (tb - tt) * fr, 6, (tb - tt) * fr); g.beginPath(); g.arc(tx, tb, 7, 0, Math.PI * 2); g.fill();
    g.font = "bold 13px system-ui, sans-serif"; g.textAlign = "left"; g.fillStyle = "#fff"; g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = 3; g.strokeText(Tc.toFixed(1) + " °C", tx + 12, tt + 4); g.fillText(Tc.toFixed(1) + " °C", tx + 12, tt + 4); g.lineWidth = 1;
  }
  function update() {
    const alb = albedo(p.clouds, p.ice), eps = emissivity(p.co2, p.clouds, p.feedback), ein = model.energyIn(alb), eout = model.energyOut(S.T, eps), imb = ein - eout, Teq = model.equilibrium(p);
    sT.set(model.toC(S.T).toFixed(1) + " °C"); sEq.set(model.toC(Teq).toFixed(1) + " °C"); sIn.set(ein.toFixed(1) + " W/m²"); sOut.set(eout.toFixed(1) + " W/m²");
    sImb.set((imb >= 0 ? "+" : "") + imb.toFixed(1) + " W/m²"); sAlb.set(Math.round(alb * 100) + "%");
    fill(card, h("h3", null, Math.abs(imb) < 0.5 ? "In balance" : imb > 0 ? "Warming up" : "Cooling down"),
      h("p", null, Math.abs(imb) < 0.5 ? "Energy in equals energy out, so the temperature holds steady." : imb > 0 ? "More energy is arriving than leaving, so the surface heats up. As it warms it gives off more infrared, until in and out match again." : "More energy is leaving than arriving, so the surface cools until the infrared it gives off drops to match the sunlight it absorbs."),
      h("p", { class: P + "note" }, `CO₂ adds ${model.forcing(p.co2).toFixed(1)} W/m² of extra heat-trapping compared with 280 ppm${p.feedback ? ", amplified by water vapour" : ""}. ${Math.round(alb * 100)}% of sunlight is reflected by clouds, ice and the surface.`));
    draw();
  }
  const loop = makeLoop((dt) => {
    S.T = model.step(S.T, p, dt * 4); S.years += dt * 4; spawnStep(dt); draw();
    if ((S.years * 2 | 0) !== ((S.years - dt * 4) * 2 | 0)) { update(); changed(); }
  });
  cv.draw = draw;
  update();
  return {
    destroy() { loop.destroy(); cv.ro && cv.ro.disconnect(); wrap.remove(); },
    state() { const alb = albedo(p.clouds, p.ice), eps = emissivity(p.co2, p.clouds, p.feedback), imb = model.energyIn(alb) - model.energyOut(S.T, eps);
      return { co2: p.co2, clouds: p.clouds, ice: p.ice, feedback: p.feedback, T: S.T, tempC: model.toC(S.T), eqC: model.toC(model.equilibrium(p)), albedo: alb, imbalance: imb, balanced: Math.abs(imb) < 0.5, years: S.years }; },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const a = r.pick([0.25, 0.3, 0.35, 0.4]), ans = +(S0 / 4 * (1 - a)).toFixed(1);
      return { q: `Sunlight delivers about 1361 W/m² to the top of the atmosphere, which averages to $1361 \\div 4 \\approx 340$ W/m² over the whole globe. If Earth's albedo is ${a} (it reflects ${Math.round(a * 100)}%), how much sunlight is absorbed per square metre on average?`, a: { kind: "num", value: ans, tol: 1 }, unit: "W/m²", data: { a, ans },
        hints: ["Absorbed = average sunlight × (1 − albedo).", `$340.25 \\times (1 - ${a})$`], steps: [`$\\frac{1361}{4} = 340.25$`, `$340.25 \\times ${(1 - a).toFixed(2)} \\approx ${ans}$ W/m²`] }; },
    () => mc(r, "A planet absorbs more energy than it gives off. What happens to its temperature?", "It rises until energy out matches energy in", ["It falls", "It stays exactly the same forever", "It rises forever without limit"],
      ["Think about a bathtub filling faster than it drains.", "A warmer surface gives off more infrared energy."], ["The extra energy warms the planet; a warmer surface radiates more, so it warms until outgoing energy balances incoming energy again."], { kind: "balance" }),
    () => mc(r, "Melting ice and snow uncovers dark ocean and land. What does that do?", "Lowers the albedo, so more sunlight is absorbed and warming increases", ["Raises the albedo, cooling Earth", "Has no effect on temperature", "Reflects more infrared to space"],
      ["Albedo means how much sunlight is reflected.", "White ice reflects; dark ocean absorbs."], ["Less ice means a lower albedo: more sunlight is absorbed, which causes more warming and more melting (a feedback loop)."], { kind: "albedo" }),
    () => mc(r, "How do greenhouse gases like carbon dioxide and water vapour warm Earth?", "They absorb infrared heat from the surface and send some of it back down", ["They block sunlight from reaching Earth", "They make the Sun shine brighter", "They create a hole that lets heat in"],
      ["Sunlight mostly passes through the air.", "The warm ground gives off infrared, which these gases absorb."], ["Greenhouse gases let most sunlight through but absorb infrared from the warm surface and re-emit it in all directions, including back down, so the surface stays warmer."], { kind: "mechanism" }),
    () => { const k = r.pick([2, 4]), ans = +(5.35 * Math.log(k)).toFixed(1);
      return { q: `The extra heat-trapping from CO₂ is often estimated as $\\Delta F = 5.35 \\ln(C / C_0)$ W/m². What is $\\Delta F$ if CO₂ is multiplied by ${k}? (Round to one decimal place.)`, a: { kind: "num", value: ans, tol: 0.06 }, unit: "W/m²", data: { k },
        hints: [`$C / C_0 = ${k}$`, `$\\ln ${k} \\approx ${Math.log(k).toFixed(3)}$`], steps: [`$5.35 \\times \\ln ${k} = 5.35 \\times ${Math.log(k).toFixed(3)} \\approx ${ans}$ W/m²`] }; },
    () => { const T = tempFor(0.3, 1), ans = Math.round(model.toC(T));
      return { q: "If Earth had no greenhouse effect at all (it radiated like a perfect blackbody) but still reflected 30% of sunlight, its average temperature would be about how many °C? Use $T = \\sqrt[4]{\\frac{238}{5.67 \\times 10^{-8}}}$ kelvin, then subtract 273.", a: { kind: "num", value: ans, tol: 1.5 }, unit: "°C", data: { T },
        hints: ["$238 \\div (5.67 \\times 10^{-8}) \\approx 4.2 \\times 10^{9}$", "The fourth root of $4.2 \\times 10^{9}$ is about 255."], steps: [`$T \\approx ${T.toFixed(0)}$ K`, `${T.toFixed(0)} − 273 ≈ ${ans} °C, about 33 °C colder than today's average of about 15 °C.`] }; },
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Greenhouse effect & climate", area: "science", category: "environment",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12", "college"], icon: "🌡️",
  desc: "Change CO₂, clouds and ice and use an energy-balance model to see how Earth's temperature responds.",
  lesson: `# Energy in, energy out

Earth's temperature is set by a balance. **Energy in** is the sunlight Earth absorbs; some sunlight is reflected straight back to space by clouds, ice and bright ground (that reflected fraction is the **albedo**, about 30%). **Energy out** is infrared heat radiated by the warm planet.

If energy in is bigger, Earth warms; a warmer Earth radiates more, so it warms until the two match again. That balance point is the **equilibrium temperature**.

**Greenhouse gases** such as water vapour and carbon dioxide let sunlight through but absorb infrared from the surface and send part of it back down. Without them Earth would average about −18 °C instead of about +15 °C. Adding more CO₂ strengthens the effect, so Earth must warm up to push the same energy out to space.

**Feedbacks** change the result: warmer air holds more water vapour (more warming), and melting ice lowers the albedo (more warming).

*This is a simplified single-number model of the whole planet, but its key ideas match the physics used in full climate models.*`,
  mount,
  challenges: [
    { text: "Change something, then bring Earth back to **pre-industrial CO₂ (280 ppm)** with normal clouds (67%) and ice (10%) and let it settle. What is the balance temperature?", check: (s) => s.co2 === 280 && Math.abs(s.clouds - 0.67) < 0.02 && Math.abs(s.ice - 0.1) < 0.02 && s.balanced && s.years > 0, hint: "Use the Pre-industrial preset and set clouds and ice back, then press Play until the imbalance is near 0 (about 15 °C)." },
    { text: "**Double CO₂** to 560 ppm and let Earth reach its new balance.", check: (s) => s.co2 >= 555 && s.co2 <= 600 && s.balanced, hint: "Use the Doubled preset, then press Play (or Jump to balance) until the imbalance is near 0." },
    { text: "Make Earth **lose more energy than it gains** (imbalance below −2 W/m²).", check: (s) => s.imbalance < -2, hint: "Suddenly add lots of cloud or ice, or lower CO₂." },
    { text: "Turn Earth into an **icy world** with an average below 0 °C.", check: (s) => s.tempC < 0, hint: "High ice cover, lots of cloud and low CO₂, then let it settle." },
    { text: "With doubled CO₂, **turn off the water-vapour feedback** and reach balance. Is the warming bigger or smaller?", check: (s) => !s.feedback && s.co2 >= 555 && s.balanced, hint: "Untick the feedback box, choose Doubled, then Jump to balance." },
  ],
  quiz,
};
