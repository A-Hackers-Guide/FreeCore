// Expanding universe: galaxies sit in a stretching "dough". Measure distances now and after some time
// passes, work out each galaxy's recession speed, plot speed against distance and read Hubble's
// constant from the slope. Then convert to redshift (z ≈ v/c) and an age estimate (≈ 1/H₀).
const ID = "hubble";
const P = "sim-hubble-";

/* ------------------------------------------------------------------ model (pure) */
const C_KMS = 299792.458;           // speed of light, km/s
const MPC_KM = 3.0857e19;           // 1 megaparsec in km (about 3.26 million light-years)
const SEC_PER_YEAR = 3.15576e7;     // seconds in a year
const H0_REF = 70;                  // km/s/Mpc, a commonly used round reference value
const SEC_PER_MYR = SEC_PER_YEAR * 1e6;
const mpcToKm = (d) => d * MPC_KM;
const kmToMpc = (km) => km / MPC_KM;
const recession = (d, H0 = H0_REF) => H0 * d;                 // Hubble's law v = H₀ d (km/s)
const distanceFor = (v, H0 = H0_REF) => v / H0;
const redshift = (v) => v / C_KMS;                             // z ≈ v/c (good for v much less than c)
const velocityFromZ = (z) => z * C_KMS;
const hubbleTimeSec = (H0) => MPC_KM / H0;                     // 1/H₀ with H₀ converted to 1/s
const hubbleTimeYears = (H0) => hubbleTimeSec(H0) / SEC_PER_YEAR;
// Coasting expansion for the lab: every distance grows as d(t) = d₀(1 + H₀ t), so a galaxy keeps
// a constant speed v = H₀ d₀ and measuring at t = 0 and t = Δt recovers H₀ exactly.
const scaleAt = (H0, tMyr) => 1 + (H0 * tMyr * SEC_PER_MYR) / MPC_KM;
const distanceAt = (d0, H0, tMyr) => d0 * scaleAt(H0, tMyr);
function measuredSpeed(d1Mpc, d2Mpc, dtMyr) { return mpcToKm(d2Mpc - d1Mpc) / (dtMyr * SEC_PER_MYR); } // km/s
// Least-squares slope of a line through the origin, v = H d.
function fitSlope(points) { let sxy = 0, sxx = 0; for (const [d, v] of points) { sxy += d * v; sxx += d * d; } return sxx > 0 ? sxy / sxx : NaN; }
// Galaxies scattered in a square region (Mpc) around the origin, avoiding the very centre.
function makeGalaxies(r, n = 26, half = 420) {
  const out = [];
  for (let k = 0; out.length < n && k < n * 50; k++) {
    const x = r.float(-half, half), y = r.float(-half * 0.7, half * 0.7);
    if (Math.hypot(x, y) < 25) continue;
    if (out.some((g) => Math.hypot(g.x - x, g.y - y) < 35)) continue;
    out.push({ x: Math.round(x), y: Math.round(y), kind: r.int(0, 2), pec: Math.round(r.float(-1, 1) * 400) });
  }
  return out;
}
export const model = {
  C_KMS, MPC_KM, SEC_PER_YEAR, H0_REF, mpcToKm, kmToMpc, recession, distanceFor, redshift, velocityFromZ,
  hubbleTimeSec, hubbleTimeYears, scaleAt, distanceAt, measuredSpeed, fitSlope, makeGalaxies,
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
.${P}tbl{width:100%;border-collapse:collapse;font-size:.85rem;font-variant-numeric:tabular-nums}
.${P}tbl th,.${P}tbl td{border:1px solid var(--line);padding:3px 6px;text-align:right}
.${P}tbl th{background:var(--panel-2);text-align:center}
.${P}scroll{overflow-x:auto;max-height:260px;overflow-y:auto}
.${P}big{font-size:1.25rem;font-weight:700}
`;
function seeded(seed) { let a = seed >>> 0; const r = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; }; r.float = (lo, hi) => lo + r() * (hi - lo); r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)); return r; }
const KIND_COL = ["#fde68a", "#c4b5fd", "#93c5fd"];

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const S = { seed: 7, H: 0, gals: [], home: 0, t: 0, dt: 1000, phase: "start", snap1: null, measured: new Set(), scatter: false, show: false, homeChanged: false, anim: 0, animFrom: 0 };
  function newUniverse() {
    const r = seeded(S.seed * 2654435761);
    S.H = 55 + Math.round(r() * 30); S.gals = makeGalaxies(r, ctx.lowEnd ? 18 : 28); S.gals.unshift({ x: 0, y: 0, kind: 1, pec: 0, homeStart: true });
    S.home = 0; S.t = 0; S.phase = "start"; S.snap1 = null; S.measured = new Set(); S.show = false;
  }
  newUniverse();
  const changed = () => { if (ctx.onChange) ctx.onChange(); };
  // position relative to the home galaxy at time t (Mpc): the whole pattern scales about any point
  const pos = (gi, t) => { const a = scaleAt(S.H, t), g = S.gals[gi], hm = S.gals[S.home]; return { x: (g.x - hm.x) * a, y: (g.y - hm.y) * a }; };
  const distNow = (gi, t) => { const p = pos(gi, t); return Math.hypot(p.x, p.y); };
  // a speed with optional "peculiar velocity" scatter (galaxies also move around locally)
  function speedOf(gi) {
    const d1 = S.snap1[gi], d2 = distNow(gi, S.dt);
    let v = measuredSpeed(d1, d2, S.dt);
    if (S.scatter) v += S.gals[gi].pec - S.gals[S.home].pec;
    return v;
  }
  const rows = () => [...S.measured].map((gi) => { const d = S.snap1[gi]; const v = S.phase === "done" ? speedOf(gi) : null; return { gi, d, v }; });
  const estimate = () => { const pts = rows().filter((r) => r.v != null).map((r) => [r.d, r.v]); return pts.length >= 2 ? fitSlope(pts) : null; };

  const wrap = h("div", { class: P + "wrap" });
  const stage = h("div", { class: P + "stage" }), stage2 = h("div", { class: P + "stage" });
  const info = h("div", { class: P + "card", "aria-live": "polite" });
  const sky = makeCanvas(stage, (w) => clamp(w * 0.62, 240, 520), "A region of the universe with galaxies; your home galaxy is at the centre. Tap a galaxy to measure it.");
  sky.c.tabIndex = 0;
  const plot = makeCanvas(stage2, (w) => clamp(w * 0.5, 220, 400), "Graph of recession speed against distance for the galaxies you measured");
  const tbl = h("div", { class: P + "card " + P + "scroll" });
  const read = h("div", { class: P + "read" });
  const st = { n: stat("Galaxies measured"), H: stat("Your H₀ (slope)"), age: stat("Age ≈ 1/H₀"), z: stat("Largest redshift z") };
  read.append(...Object.values(st).map((x) => x.el));

  const snapBtn = btn("1. Measure distances now", () => { takeSnap1(); });
  const waitBtn = btn("2. Let time pass", () => { if (S.phase !== "snap1") return; if (ctx.reducedMotion) { S.t = S.dt; S.phase = "done"; refresh(); changed(); return; } S.phase = "waiting"; S.animFrom = S.t; loop.start(); refresh(); });
  function measureNext() { if (!S.snap1) takeSnap1(); const cand = S.gals.map((_, i) => i).filter((i) => i !== S.home && !S.measured.has(i)).sort((a, b) => S.snap1[a] - S.snap1[b]); if (cand.length) { S.measured.add(cand[0]); refresh(); changed(); } }
  const autoBtn = btn("Measure the next nearest galaxy", measureNext);
  const dtSeg = seg("Time between measurements", [{ v: 500, t: "500 million yr" }, { v: 1000, t: "1 billion yr" }, { v: 2000, t: "2 billion yr" }], S.dt, (v) => { S.dt = v; if (S.phase === "done") { S.t = S.dt; } refresh(); changed(); });
  const homeBtn = btn("Move to another home galaxy", () => {
    const opts = S.gals.map((_, i) => i).filter((i) => i !== S.home && Math.hypot(S.gals[i].x, S.gals[i].y) < 250);
    S.home = opts.length ? opts[(S.home * 7 + 3) % opts.length] : (S.home + 1) % S.gals.length;
    S.homeChanged = true; S.t = 0; S.phase = "start"; S.snap1 = null; S.measured = new Set(); refresh(); changed();
  });
  const scatterT = toggle("Real-world scatter", false, (v) => { S.scatter = v; refresh(); changed(); });
  const showT = toggle("Show the true H₀", false, (v) => { S.show = v; refresh(); changed(); });
  const newBtn = btn("New universe", () => { S.seed++; newUniverse(); showT.set(false); refresh(); changed(); });

  wrap.append(h("div", { class: P + "cols" }, stage, info),
    h("div", { class: P + "btns" }, snapBtn, waitBtn, autoBtn),
    h("div", { class: P + "controls" }, dtSeg.el, h("div", { class: P + "btns" }, homeBtn, scatterT.el, showT.el, newBtn)),
    read, h("div", { class: P + "cols" }, stage2, tbl),
    h("p", { class: P + "note" }, "Simplified model: a flat slice of space that stretches at a steady rate, distances in megaparsecs (1 Mpc ≈ 3.26 million light-years). Real galaxies are spread in 3-D, the expansion rate has changed over time, and measuring distances is the hardest part of the job."));
  root.append(wrap);

  function takeSnap1() { S.t = 0; S.snap1 = S.gals.map((_, i) => distNow(i, 0)); if (S.phase === "start" || S.phase === "done") S.phase = "snap1"; refresh(); changed(); }

  // --- pointer / keyboard picking
  const view = { sc: 1, cx: 0, cy: 0 };
  function pick(px, py) {
    let best = -1, bd = 1e9; S.gals.forEach((_, i) => { if (i === S.home) return; const p = pos(i, S.t); const dx = view.cx + p.x * view.sc - px, dy = view.cy + p.y * view.sc - py, d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && bd < 26) { if (!S.snap1) takeSnap1(); S.measured.has(best) ? S.measured.delete(best) : S.measured.add(best); refresh(); changed(); }
  }
  const onDown = (e) => { const [x, y] = sky.pt(e); pick(x, y); };
  const onKey = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); measureNext(); } };
  sky.c.addEventListener("pointerdown", onDown); sky.c.addEventListener("keydown", onKey);

  function refresh() {
    snapBtn.disabled = S.phase === "waiting"; waitBtn.disabled = S.phase !== "snap1";
    const est = estimate(), rs = rows();
    const zs = rs.filter((r) => r.v != null).map((r) => redshift(r.v));
    st.n.set(String(rs.filter((r) => r.v != null).length) + (rs.length ? ` (of ${rs.length} chosen)` : ""));
    st.H.set(est ? est.toFixed(1) + " km/s/Mpc" : "–");
    st.age.set(est && est > 0 ? (hubbleTimeYears(est) / 1e9).toFixed(1) + " billion yr" : "–");
    st.z.set(zs.length ? Math.max(...zs).toFixed(3) : "–");
    fill(tbl, h("table", { class: P + "tbl" }, h("thead", null, h("tr", null, h("th", null, "Galaxy"), h("th", null, "Distance d (Mpc)"), h("th", null, "Later (Mpc)"), h("th", null, "Speed v (km/s)"), h("th", null, "z ≈ v/c"))),
      h("tbody", null, rs.length ? rs.sort((a, b) => a.d - b.d).map((r) => h("tr", null, h("td", null, "G" + r.gi), h("td", null, r.d.toFixed(1)), h("td", null, S.phase === "done" ? distNow(r.gi, S.dt).toFixed(1) : "?"), h("td", null, r.v != null ? Math.round(r.v).toLocaleString("en-US") : "?"), h("td", null, r.v != null ? redshift(r.v).toFixed(4) : "?")))
        : h("tr", null, h("td", { colspan: "5", style: "text-align:left" }, "Tap galaxies (or press Measure the next nearest galaxy) to add them.")))));
    const steps = { start: "Step 1: measure every galaxy's distance from your home galaxy now.", snap1: "Step 2: choose some galaxies to follow, then let time pass and measure again.", waiting: "Time is passing… space is stretching between every pair of galaxies.", done: "Every galaxy you measured has moved away. Each speed is (later distance − first distance) ÷ time." };
    const kids = [h("h3", null, "Measure the expansion"), h("p", null, steps[S.phase])];
    if (est) {
      kids.push(h("p", null, "Slope of your graph: ", h("span", { class: P + "big" }, `H₀ ≈ ${est.toFixed(1)} km/s/Mpc`)));
      kids.push(h("p", { class: P + "note" }, `So a galaxy 100 Mpc away recedes at about ${Math.round(est * 100).toLocaleString("en-US")} km/s, and running the expansion backwards gives an age of about 1/H₀ ≈ ${(hubbleTimeYears(est) / 1e9).toFixed(1)} billion years.`));
    }
    if (S.show) kids.push(h("p", null, `True expansion rate of this universe: ${S.H} km/s/Mpc${est ? ` (you are ${(Math.abs(est - S.H) / S.H * 100).toFixed(1)}% off)` : ""}. Our real universe: about ${H0_REF}.`));
    if (S.homeChanged) kids.push(h("p", { class: P + "note" }, "Notice: from the new home galaxy everything still rushes away, faster the further it is. There is no centre."));
    fill(info, kids);
    drawAll();
  }

  function drawSky() {
    const g = sky.g, W = sky.w, H = sky.h; if (!W || !g) return;
    const th = themeColors(root);
    view.sc = Math.min(W / 1000, H / 700) * 1.05; view.cx = W / 2; view.cy = H / 2;
    g.fillStyle = "#0b1020"; g.fillRect(0, 0, W, H);
    // faint grid that stretches with space (comoving grid lines)
    const a = scaleAt(S.H, S.t), hm = S.gals[S.home];
    g.strokeStyle = "rgba(148,163,184,.16)"; g.beginPath();
    for (let k = -6; k <= 6; k++) { const x = view.cx + (k * 100 - hm.x) * a * view.sc, y = view.cy + (k * 100 - hm.y) * a * view.sc; g.moveTo(x, 0); g.lineTo(x, H); g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    // background stars (fixed)
    g.fillStyle = "rgba(255,255,255,.5)"; for (let i = 0; i < (ctx.lowEnd ? 30 : 80); i++) { g.fillRect((i * 97.3) % W, (i * 57.7) % H, 1, 1); }
    S.gals.forEach((gl, i) => {
      const p = pos(i, S.t), x = view.cx + p.x * view.sc, y = view.cy + p.y * view.sc;
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return;
      const isHome = i === S.home, meas = S.measured.has(i);
      if (meas && S.phase === "done") { const p0 = pos(i, 0); g.strokeStyle = "rgba(250,204,21,.8)"; g.lineWidth = 2; g.beginPath(); g.moveTo(view.cx + p0.x * view.sc, view.cy + p0.y * view.sc); g.lineTo(x, y); g.stroke(); g.lineWidth = 1; }
      if (meas) { g.strokeStyle = "rgba(255,255,255,.25)"; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(view.cx, view.cy); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
      g.save(); g.translate(x, y); g.rotate(i * 0.9);
      g.fillStyle = isHome ? "#86efac" : KIND_COL[gl.kind]; g.globalAlpha = 0.9;
      g.beginPath(); g.ellipse(0, 0, isHome ? 9 : 7, isHome ? 4.5 : 3.2, 0, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1; g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 1.8, 0, Math.PI * 2); g.fill(); g.restore();
      if (meas) { g.strokeStyle = "#facc15"; g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.stroke(); label(g, "G" + i, x, y - 14, "#fde68a", "center", 11); }
      if (isHome) label(g, "home", x, y + 20, "#bbf7d0");
    });
    label(g, `time: +${Math.round(S.t)} million years`, 8, 18, "#e2e8f0", "left");
    const bar = 100 * view.sc; g.fillStyle = "#e2e8f0"; g.fillRect(8, H - 14, bar, 3); label(g, "100 Mpc (at the start)", 8 + bar / 2, H - 20, "#e2e8f0", "center", 11);
    void th;
  }
  function drawPlot() {
    const g = plot.g, W = plot.w, H = plot.h; if (!W || !g) return;
    const th = themeColors(root);
    g.clearRect(0, 0, W, H);
    const pts = rows().filter((r) => r.v != null);
    const dMax = Math.max(200, ...pts.map((p) => p.d)) * 1.1, vMax = Math.max(15000, ...pts.map((p) => p.v)) * 1.1;
    const L = 56, R = 12, T = 12, B = 34, X = (d) => L + (d / dMax) * (W - L - R), Y = (v) => H - B - (v / vMax) * (H - T - B);
    g.strokeStyle = th.line; g.fillStyle = th.muted; g.font = "11px system-ui, sans-serif";
    const nice = (m) => { const e = Math.pow(10, Math.floor(Math.log10(m / 4))), f = m / 4 / e; return (f < 2 ? 2 : f < 5 ? 5 : 10) * e; };
    const dx = nice(dMax), dv = nice(vMax);
    g.textAlign = "center"; for (let d = 0; d <= dMax; d += dx) { g.beginPath(); g.moveTo(X(d), T); g.lineTo(X(d), H - B); g.stroke(); g.fillText(String(d), X(d), H - B + 14); }
    g.textAlign = "right"; for (let v = 0; v <= vMax; v += dv) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); g.fillText(v >= 1000 ? v / 1000 + "k" : String(v), L - 4, Y(v) + 4); }
    g.fillStyle = th.text; g.textAlign = "center"; g.fillText("distance d (Mpc)", (L + W - R) / 2, H - 4);
    g.save(); g.translate(12, (T + H - B) / 2); g.rotate(-Math.PI / 2); g.fillText("speed v (km/s)", 0, 0); g.restore();
    const est = estimate();
    if (S.show) { g.strokeStyle = th.muted; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(dMax), Y(S.H * dMax)); g.stroke(); g.setLineDash([]); }
    if (est) { g.strokeStyle = th.accent; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), Y(0)); const dEnd = Math.min(dMax, vMax / est); g.lineTo(X(dEnd), Y(est * dEnd)); g.stroke(); g.lineWidth = 1; }
    g.fillStyle = "#f59e0b"; for (const p of pts) { g.beginPath(); g.arc(X(p.d), Y(p.v), 4, 0, Math.PI * 2); g.fill(); }
    if (!pts.length) { g.fillStyle = th.muted; g.textAlign = "center"; g.fillText("Your measurements will appear here", (L + W) / 2, H / 2); }
  }
  function drawAll() { drawSky(); drawPlot(); }
  const loop = makeLoop((dt) => {
    if (S.phase === "waiting") { S.t = Math.min(S.dt, S.t + dt * S.dt / 2.5); if (S.t >= S.dt) { S.phase = "done"; loop.stop(); refresh(); changed(); return; } }
    drawSky(); if (S.phase !== "waiting") loop.stop();
  });
  sky.draw = drawSky; plot.draw = drawPlot;
  refresh();
  return {
    destroy() { loop.destroy(); sky.destroy(); plot.destroy(); sky.c.removeEventListener("pointerdown", onDown); sky.c.removeEventListener("keydown", onKey); wrap.remove(); },
    state() {
      const est = estimate(), rs = rows().filter((r) => r.v != null);
      return { phase: S.phase, measured: rs.length, chosen: S.measured.size, estimate: est, trueH: S.H, error: est ? Math.abs(est - S.H) / S.H : null, age: est && est > 0 ? hubbleTimeYears(est) : null, maxZ: rs.length ? Math.max(...rs.map((r) => redshift(r.v))) : 0, scatter: S.scatter, homeChanged: S.homeChanged, dt: S.dt };
    },
  };
}

/* ------------------------------------------------------------------ quiz */
function quiz(r) {
  const builders = [
    () => { const H0 = r.pick([65, 70, 72, 75]), d = r.int(2, 9) * 50, v = H0 * d;
      return { q: `Using Hubble's law with $H_0 = ${H0}$ km/s/Mpc, how fast (in km/s) is a galaxy ${d} Mpc away moving away from us?`, a: { kind: "num", value: v, unit: "km/s" }, unit: "km/s", data: { H0, d },
        hints: ["Hubble's law: $v = H_0 \\times d$.", `Multiply $${H0} \\times ${d}$.`], steps: [`$v = ${H0} \\times ${d} = ${v}$ km/s`] }; },
    () => { const H0 = 70, d = r.int(1, 12) * 20, v = H0 * d;
      return { q: `A galaxy is receding at ${v.toLocaleString("en-US")} km/s. If $H_0 = 70$ km/s/Mpc, how far away is it (in Mpc)?`, a: { kind: "num", value: d, unit: "Mpc" }, unit: "Mpc", data: { H0, v },
        hints: ["Rearrange $v = H_0 d$ to get $d = v \\div H_0$."], steps: [`$d = ${v} \\div 70 = ${d}$ Mpc`] }; },
    () => { const v = r.int(2, 30) * 1000, z = v / C_KMS;
      return { q: `A galaxy moves away at ${v.toLocaleString("en-US")} km/s. Using $z \\approx v/c$ with $c \\approx 300\\,000$ km/s, what is its redshift $z$? (Give 3 decimal places.)`, a: { kind: "num", value: +(v / 300000).toFixed(4), tol: 0.0011 }, data: { v, c: 300000 },
        hints: ["Divide the speed by the speed of light.", `$${v} \\div 300\\,000$`], steps: [`$z \\approx ${v} \\div 300\\,000 = ${(v / 300000).toFixed(4)}$`, `(With $c = 299\\,792$ km/s it is ${z.toFixed(4)}; either is fine.)`] }; },
    () => { const H0 = r.pick([50, 60, 70, 80, 100]), age = hubbleTimeYears(H0) / 1e9, right = `About ${age.toFixed(0)} billion years`;
      const wrongs = [50, 60, 70, 80, 100].filter((x) => x !== H0).map((x) => `About ${(hubbleTimeYears(x) / 1e9).toFixed(0)} billion years`);
      return mc(r, `If $H_0 = ${H0}$ km/s/Mpc, roughly how old is the universe, using age $\\approx 1/H_0$? (1 Mpc $\\approx 3.09 \\times 10^{19}$ km, 1 year $\\approx 3.16 \\times 10^{7}$ s)`, right, r.shuffle(wrongs),
        ["Turn $H_0$ into 1/seconds: divide by the number of km in a megaparsec.", "Then $1/H_0$ is a time in seconds; divide by seconds per year."],
        [`$1/H_0 = 3.09 \\times 10^{19} \\div ${H0}$ s $\\approx ${(MPC_KM / H0).toExponential(2).replace(/e\+?(-?\d+)/, " \\times 10^{$1}")}$ s`, `$\\div 3.16 \\times 10^{7}$ s/yr $\\approx ${age.toFixed(1)}$ billion years. A smaller $H_0$ means a slower expansion and an older universe.`], { H0 }); },
    () => { const n = r.int(2, 9), km = n * MPC_KM;
      const fmtSci = (x) => { const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `$${m.toFixed(1)} \\times 10^{${e}}$ km`; };
      return mc(r, `One megaparsec is about $3.09 \\times 10^{19}$ km. About how many kilometres is ${n} Mpc?`, fmtSci(km), [fmtSci(km / 10), fmtSci(km * 10), fmtSci(MPC_KM / n), fmtSci(km * 1000)],
        [`Multiply $${n} \\times 3.09 \\times 10^{19}$.`, "Multiply the front numbers, keep the power of ten (adjust if the front number passes 10)."], [`$${n} \\times 3.09 \\times 10^{19} = ${fmtSci(km).slice(1, -4)}$ km`], { n }); },
    () => mc(r, "In the raisin-bread model, why do farther raisins move away from any chosen raisin faster than nearer ones?", "There is more stretching dough between them, and all the dough expands at the same rate",
      ["Farther raisins were pushed harder at the start", "The chosen raisin is at the centre of the loaf", "Nearer raisins are heavier"],
      ["Every centimetre of dough doubles at the same time.", "Twice as far means twice as much dough to stretch."], ["Every bit of dough stretches by the same factor, so a raisin twice as far gains twice the distance in the same time: speed ∝ distance. This is true from every raisin, so there is no centre."], { topic: "raisin" }),
  ];
  return r.sample(builders, 4).map((b) => b());
}

export default {
  id: ID, title: "Expanding universe & Hubble's law", area: "science", category: "space",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "🌌",
  desc: "Measure galaxies before and after space stretches, plot speed against distance, and find Hubble's constant and the age of the universe.",
  topics: ["expanding universe", "hubble's law", "big bang", "galaxies", "redshift", "age of the universe", "cosmology", "universe"],
  lesson: `# A universe that stretches

Picture a loaf of raisin bread rising in the oven, or dots drawn on a balloon being blown up. Every raisin moves away from every other raisin, and raisins that are farther apart separate **faster**, because there is more dough between them to stretch. No raisin is the centre.

Galaxies behave the same way. Light from distant galaxies is stretched to longer, redder wavelengths (a **redshift**). For speeds much less than light, $z \\approx v/c$.

**Hubble's law:** recession speed is proportional to distance, $v = H_0 d$. The slope $H_0$ (the **Hubble constant**) is roughly ${H0_REF} km/s per megaparsec in our universe (1 Mpc ≈ 3.26 million light-years ≈ $3.09 \\times 10^{19}$ km).

Run the film backwards and everything was together at one time. If the speed had never changed, that was a time $1/H_0$ ago. Converting units, $1/H_0 = \\dfrac{3.09 \\times 10^{19}\\text{ km}}{${H0_REF}\\text{ km/s}} \\approx 4.4 \\times 10^{17}$ s ≈ **14 billion years**.

**What to try:** measure distances now, pick several galaxies, let time pass and measure again. Each speed is the change in distance divided by the time. Your graph's slope is $H_0$. Move to another home galaxy and check that the pattern looks the same. Turn on scatter to see why astronomers need many galaxies.`,
  mount,
  challenges: [
    { text: "Measure the speeds of at least **5 galaxies**.", check: (s) => s.measured >= 5, hint: "Measure distances now, choose 5 galaxies, then press Let time pass." },
    { text: "Find $H_0$ to within **5%** of this universe's true value.", check: (s) => s.measured >= 3 && s.error != null && s.error <= 0.05, hint: "Without scatter, any three galaxies give an accurate slope. Turn on Show the true H₀ to check." },
    { text: "Find a galaxy with a redshift **z greater than 0.02**.", check: (s) => s.maxZ > 0.02, hint: "z = v/c, so you need a speed above about 6000 km/s: choose distant galaxies." },
    { text: "Move to a **different home galaxy** and show the expansion looks the same from there.", check: (s) => s.homeChanged && s.measured >= 3, hint: "Press Move to another home galaxy, then measure three galaxies again." },
    { text: "With **real-world scatter** on, still get $H_0$ within **10%** using at least **8 galaxies**.", check: (s) => s.scatter && s.measured >= 8 && s.error != null && s.error <= 0.1, hint: "Distant galaxies help: their local wobble is small compared with their huge recession speed." },
  ],
  quiz,
};
