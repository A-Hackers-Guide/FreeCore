// FreeArithmetic sim: Diffusion and osmosis across a membrane, plus cells in different solutions.
// Pure model exported for tests; DOM only inside mount().
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// Water crosses a selectively permeable membrane towards the side with MORE dissolved solute
// (less free water). Returns +1 if net water flows left → right, -1 if right → left, 0 if none.
function netWaterFlow(cLeft, cRight) {
  const d = cRight - cLeft;
  return Math.abs(d) < 1e-12 ? 0 : d > 0 ? 1 : -1;
}
// Water-only membrane: solute amounts stay put, water moves until concentrations match
// (hydrostatic pressure ignored). Volumes in any unit; concentration = amount / volume.
function equilibriumWater(cL, VL, cR, VR) {
  const nL = cL * VL, nR = cR * VR, V = VL + VR, n = nL + nR;
  if (n <= 0) return { VL, VR, c: 0 };
  const c = n / V;
  return { VL: nL / c, VR: nR / c, c };
}
// Membrane that also lets the solute through: solute spreads out, volumes end where they started.
function equilibriumSolute(cL, VL, cR, VR) {
  const c = (cL * VL + cR * VR) / (VL + VR);
  return { VL, VR, c };
}
// Tonicity of the OUTSIDE solution compared with the cell's inside.
function tonicity(inside, outside) {
  const d = outside - inside;
  return Math.abs(d) < 1e-9 ? "isotonic" : d < 0 ? "hypotonic" : "hypertonic";
}
// Ideal osmotic volume change (Boyle–van 't Hoff, ignoring solids): V / V0 = inside / outside.
const volumeFactor = (inside, outside) => (outside <= 0 ? Infinity : inside / outside);
const LYSIS = 1.6; // a red blood cell bursts if it would swell past about 1.6 × its normal volume
function cellOutcome(cell, inside, outside) {
  const t = tonicity(inside, outside), water = t === "hypotonic" ? "in" : t === "hypertonic" ? "out" : "none";
  if (cell === "rbc") {
    if (t === "hypotonic") return { tonicity: t, water, result: volumeFactor(inside, outside) > LYSIS ? "burst" : "swollen" };
    return { tonicity: t, water, result: t === "isotonic" ? "normal" : "shrivelled" };
  }
  return { tonicity: t, water, result: t === "hypotonic" ? "turgid" : t === "isotonic" ? "flaccid" : "plasmolysed" };
}
export const model = { netWaterFlow, equilibriumWater, equilibriumSolute, tonicity, volumeFactor, cellOutcome, LYSIS };

/* ----------------------------------------------------------- tiny DOM kit */
function h(tag, attrs, ...kids) {
  const [t, ...cls] = tag.split(".");
  const e = document.createElement(t || "div");
  if (cls.length) e.className = cls.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
function injectCSS(id, css) {
  if (document.querySelector(`style[data-sim="${id}"]`)) return;
  const s = document.createElement("style"); s.dataset.sim = id; s.textContent = css; document.head.append(s);
}
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:820px){.${P}{grid-template-columns:minmax(0,1.35fr) minmax(270px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} input:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.25em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} input[type=range]{width:100%;accent-color:var(--accent);min-height:32px}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}
function fitCanvas(cv, onSize) {
  const apply = () => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    const w = Math.max(1, r.width || 320), hh = Math.max(1, r.height || 240);
    cv.width = Math.round(w * d); cv.height = Math.round(hh * d);
    const g = cv.getContext("2d"); if (g) g.setTransform(d, 0, 0, d, 0, 0);
    onSize(w, hh);
  };
  if (typeof ResizeObserver === "function") { const ro = new ResizeObserver(apply); ro.observe(cv); return ro; }
  const t = setTimeout(apply, 0); return { disconnect() { clearTimeout(t); } };
}

/* ------------------------------------------------------------------- view */
const ID = "osmosis", P = "sim-osmosis";
const INSIDE = 0.3; // cell interior, mol/L of dissolved particles
const CSS = baseCSS(P) + `
.${P}-cv{height:min(48vh,340px);min-height:230px}
.${P}-cellsvg{max-height:46vh;aspect-ratio:3/2}
.${P}-tabs{display:flex;gap:6px;padding:10px 10px 0;flex-wrap:wrap}
.${P}-msg{padding:6px 12px 12px;min-height:1.4em}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x3c6ef372) >>> 0);
  const still = !!ctx.reducedMotion, MAXN = ctx.lowEnd ? 20 : 40;
  const S = { tab: "tank", membrane: "water", VL: 1, VR: 1, parts: [], running: false, t: 0, equalized: false, startUnequal: false, maxVL: 1, cell: "rbc", outside: 0.45, seenCells: new Set() };
  const counts = () => { let L = 0; for (const p of S.parts) if (p.side === 0) L++; return [L, S.parts.length - L]; };
  function setParticles(nL, nR) {
    S.parts = [];
    for (let i = 0; i < nL + nR; i++) S.parts.push({ side: i < nL ? 0 : 1, u: rng(), v: rng(), a: rng() * 6.283 });
    S.startUnequal = Math.abs(nL / S.VL - nR / S.VR) > 3; S.equalized = false;
  }
  setParticles(Math.round(MAXN / 4), Math.round(MAXN / 4));
  const cv = h(`canvas.${P}-cv`, { role: "img" });
  const cellHost = h("div", { role: "img" });
  const msg = h(`div.${P}-msg`, { "aria-live": "polite" });
  const tabBtns = [["tank", "Membrane tank"], ["cells", "Cells"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.tab = k; if (k !== "tank") pause(); render(); changed(); } }, l));
  const slider = (label, max, val, on) => { const i = h("input", { type: "range", min: "0", max: String(max), value: String(val), "aria-label": label }); i.addEventListener("input", () => on(Number(i.value))); return i; };
  const lIn = slider("Solute particles on the left", MAXN, Math.round(MAXN / 4), () => resetTank());
  const rIn = slider("Solute particles on the right", MAXN, Math.round(MAXN / 4), () => resetTank());
  const lOut = h(`span.${P}-label`), rOut = h(`span.${P}-label`);
  const memBtns = [["water", "Water only"], ["solute", "Water + solute"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.membrane = k; const [a, b] = counts(); S.startUnequal = Math.abs(a / S.VL - b / S.VR) > 3; S.equalized = false; render(); changed(); } }, l));
  const runBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { if (S.running) pause(); else play(); } }, "▶ Start");
  const stepBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { for (let i = 0; i < 100; i++) advance(0.05); render(); changed(); } }, "Step 5 s");
  const eqBtn = h(`button.${P}-btn`, { type: "button", onclick: jumpEq }, "Jump to equilibrium");
  const resetBtn = h(`button.${P}-btn`, { type: "button", onclick: () => resetTank() }, "Reset");
  const dl = h(`dl.${P}-read`);
  const cellBtns = [["rbc", "Red blood cell"], ["plant", "Plant cell"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.cell = k; render(); changed(); } }, l));
  const outIn = h("input", { type: "range", min: "0", max: "12", value: String(Math.round(S.outside / 0.05)), "aria-label": "Solute concentration outside the cell" });
  outIn.addEventListener("input", () => { S.outside = Math.round(Number(outIn.value) * 5) / 100; render(); changed(); });
  const outOut = h(`span.${P}-label`);
  const tankPanel = h("div", { style: "display:flex;flex-direction:column;gap:10px" },
    h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Membrane lets through:"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...memBtns)),
    h(`div.${P}-card`, {}, lOut, lIn, rOut, rIn),
    h(`div.${P}-row`, {}, runBtn, stepBtn, eqBtn, resetBtn));
  const cellPanel = h("div", { style: "display:flex;flex-direction:column;gap:10px" },
    h(`div.${P}-row`, {}, ...cellBtns),
    h(`div.${P}-card`, {}, outOut, outIn, h(`div.${P}-label`, {}, `Inside the cell: ${INSIDE.toFixed(2)} mol/L`)));
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, h(`div.${P}-tabs`, {}, ...tabBtns), cv, cellHost, msg),
    h(`div.${P}-panel`, {}, tankPanel, cellPanel, h(`div.${P}-card`, {}, dl)));
  root.append(wrap);
  let W = 320, H = 240;
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function resetTank() {
    pause(); S.VL = 1; S.VR = 1; S.t = 0; S.maxVL = 1;
    setParticles(Number(lIn.value), Number(rIn.value));
    render(); changed();
  }
  function conc() { const [a, b] = counts(); return [a / S.VL, b / S.VR, a, b]; }
  function advance(dt) {
    S.t += dt;
    const [cL, cR] = conc();
    if (S.membrane === "water") {
      // osmosis: dV_L/dt proportional to (c_L - c_R); total volume conserved
      const k = 0.012, dV = k * (cL - cR) * dt;
      const nv = Math.max(0.25, Math.min(1.75, S.VL + dV));
      S.VL = nv; S.VR = 2 - nv; S.maxVL = Math.max(S.maxVL, S.VL);
    }
    // solute particles wander: steady speed, randomly turning (a persistent random walk)
    for (const p of S.parts) {
      p.a += (rng() - 0.5) * 7 * dt;
      p.u += Math.cos(p.a) * 0.55 * dt; p.v += Math.sin(p.a) * 0.55 * dt;
      if (p.v < 0) { p.v = -p.v; p.a = -p.a; } if (p.v > 1) { p.v = 2 - p.v; p.a = -p.a; }
      const atMem = p.side === 0 ? p.u > 1 : p.u < 0, atWall = p.side === 0 ? p.u < 0 : p.u > 1;
      if (atWall) { p.u = p.side === 0 ? -p.u : 2 - p.u; p.a = Math.PI - p.a; }
      if (atMem) {
        const yAbs = p.v * (p.side === 0 ? S.VL : S.VR), other = p.side === 0 ? S.VR : S.VL;
        if (S.membrane === "solute" && yAbs < other) { p.side = 1 - p.side; p.u = p.side === 1 ? p.u - 1 : p.u + 1; p.v = yAbs / other; }
        else { p.u = p.side === 0 ? 2 - p.u : -p.u; p.a = Math.PI - p.a; }
      }
      p.u = Math.max(0, Math.min(1, p.u)); p.v = Math.max(0, Math.min(1, p.v));
    }
    if (S.membrane === "solute" && S.startUnequal) {
      const [a, b] = counts(), target = (a + b) * S.VL / (S.VL + S.VR);
      if (Math.abs(a - target) <= Math.max(1, 0.06 * (a + b))) S.equalized = true;
    }
  }
  function jumpEq() {
    pause();
    const [cL, cR, a, b] = conc();
    if (S.membrane === "water") {
      const e = equilibriumWater(cL, S.VL, cR, S.VR);
      S.VL = Math.max(0.25, Math.min(1.75, e.VL)); S.VR = 2 - S.VL; S.maxVL = Math.max(S.maxVL, S.VL);
    } else {
      const nL = Math.round((a + b) * S.VL / (S.VL + S.VR));
      S.parts.forEach((p, i) => { p.side = i < nL ? 0 : 1; p.u = rng(); p.v = rng(); });
      if (S.startUnequal) S.equalized = true;
    }
    render(); changed();
  }
  let raf = 0, last = 0, lastNotify = 0;
  function tick(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    advance(dt); draw();
    if (t - lastNotify > 400) { lastNotify = t; renderRead(); changed(); }
    raf = requestAnimationFrame(tick);
  }
  function play() { if (still) { for (let i = 0; i < 100; i++) advance(0.05); render(); changed(); return; } S.running = true; last = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); render(); }
  function pause() { S.running = false; cancelAnimationFrame(raf); raf = 0; if (runBtn) render(); }
  const onVis = () => { if (document.hidden && S.running) pause(); };
  document.addEventListener("visibilitychange", onVis);
  function draw() {
    const g = cv.getContext("2d"); if (!g) return;
    g.clearRect(0, 0, W, H);
    const pad = 16, top = 26, bot = H - 22, cw = (W - 2 * pad) / 2, full = bot - top, scale = full / 2; // V = 2 fills the tube
    const lvl = (V) => bot - V * scale;
    const water = "rgba(56,189,248,.35)";
    g.fillStyle = water;
    g.fillRect(pad, lvl(S.VL), cw, S.VL * scale); g.fillRect(pad + cw, lvl(S.VR), cw, S.VR * scale);
    g.strokeStyle = css("--text", "#222"); g.lineWidth = 2;
    g.beginPath(); g.moveTo(pad, top); g.lineTo(pad, bot); g.lineTo(W - pad, bot); g.lineTo(W - pad, top); g.stroke();
    g.setLineDash(S.membrane === "water" ? [3, 4] : [8, 6]); g.strokeStyle = css("--accent", "#0284c7"); g.lineWidth = 3;
    g.beginPath(); g.moveTo(pad + cw, top); g.lineTo(pad + cw, bot); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#f59e0b"; g.strokeStyle = "#92400e"; g.lineWidth = 1;
    for (const p of S.parts) {
      const V = p.side === 0 ? S.VL : S.VR, x0 = pad + p.side * cw;
      const x = x0 + 6 + p.u * (cw - 12), y = bot - 5 - p.v * Math.max(0, V * scale - 10);
      g.beginPath(); g.arc(x, y, 4.5, 0, 6.283); g.fill(); g.stroke();
    }
    const [cL, cR] = conc(), f = netWaterFlow(cL, cR);
    g.fillStyle = css("--text", "#222"); g.font = "12px system-ui,sans-serif"; g.textAlign = "center";
    g.fillText(`Left: ${S.VL.toFixed(2)} L`, pad + cw / 2, 16); g.fillText(`Right: ${S.VR.toFixed(2)} L`, pad + cw * 1.5, 16);
    if (S.membrane === "water" && f && Math.abs(cL - cR) > 0.5 && !(f > 0 ? S.VL <= 0.251 : S.VR <= 0.251)) {
      const y = bot - 18, x = pad + cw;
      g.strokeStyle = "#0ea5e9"; g.fillStyle = "#0ea5e9"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x - 22 * f, y); g.lineTo(x + 22 * f, y); g.stroke();
      g.beginPath(); g.moveTo(x + 26 * f, y); g.lineTo(x + 16 * f, y - 6); g.lineTo(x + 16 * f, y + 6); g.closePath(); g.fill();
      g.fillText("water", x, y - 10);
    }
    g.textAlign = "left";
    cv.setAttribute("aria-label", `Tank: left ${S.VL.toFixed(2)} L with ${counts()[0]} solute particles, right ${S.VR.toFixed(2)} L with ${counts()[1]}.`);
  }
  function cellSVG() {
    const o = cellOutcome(S.cell, INSIDE, S.outside);
    const bg = `color-mix(in srgb, #38bdf8 ${Math.round(10 + S.outside * 70)}%, transparent)`;
    let s = `<rect x="0" y="0" width="300" height="200" fill="${bg}"/>`;
    const arrows = o.water === "none" ? "" : [[60, 100], [240, 100], [150, 30], [150, 170]].map(([x, y]) => {
      const dx = 150 - x, dy = 100 - y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, sgn = o.water === "in" ? 1 : -1;
      const ax = x + ux * (sgn > 0 ? 0 : 24), ay = y + uy * (sgn > 0 ? 0 : 24), bx = ax + ux * 24 * sgn, by = ay + uy * 24 * sgn;
      return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#0ea5e9" stroke-width="3" marker-end="url(#${P}-ar)"/>`;
    }).join("");
    const defs = `<defs><marker id="${P}-ar" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0ea5e9"/></marker></defs>`;
    if (S.cell === "rbc") {
      const f = Math.min(LYSIS, volumeFactor(INSIDE, Math.max(S.outside, 0.01))), r = 52 * Math.sqrt(f);
      if (o.result === "burst") {
        s += [...Array(10)].map((_, i) => { const a = (i / 10) * 6.283; return `<path d="M${150 + Math.cos(a) * 60} ${100 + Math.sin(a) * 60} l${Math.cos(a + 0.4) * 18} ${Math.sin(a + 0.4) * 18}" stroke="#dc2626" stroke-width="5" stroke-linecap="round" opacity=".7"/>`; }).join("");
        s += `<text x="150" y="105" text-anchor="middle" font-size="16" font-weight="700" fill="var(--text)">burst!</text>`;
      } else if (o.result === "shrivelled") {
        const pts = [...Array(28)].map((_, i) => { const a = (i / 28) * 6.283, rr = r * (i % 2 ? 0.86 : 1.08); return `${150 + Math.cos(a) * rr},${100 + Math.sin(a) * rr}`; }).join(" ");
        s += `<polygon points="${pts}" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>`;
      } else {
        s += `<circle cx="150" cy="100" r="${r}" fill="#dc2626" stroke="#7f1d1d" stroke-width="2"/>`;
        if (o.result === "normal") s += `<circle cx="150" cy="100" r="${r * 0.42}" fill="#f87171"/>`;
      }
    } else {
      const shrink = o.result === "plasmolysed" ? Math.min(0.45, 0.2 + (S.outside - INSIDE) * 1.2) : o.result === "flaccid" ? 0.05 : 0;
      const ix = 70 + 80 * shrink, iy = 40 + 60 * shrink, iw = 160 - 160 * shrink, ih = 120 - 120 * shrink;
      s += `<rect x="64" y="34" width="172" height="132" rx="6" fill="none" stroke="#15803d" stroke-width="7"/>`;
      s += `<rect x="${ix}" y="${iy}" width="${iw}" height="${ih}" rx="${10 + 30 * shrink}" fill="#86efac" stroke="#166534" stroke-width="2"/>`;
      s += `<rect x="${ix + iw * 0.2}" y="${iy + ih * 0.2}" width="${iw * 0.6}" height="${ih * 0.6}" rx="${8 + 20 * shrink}" fill="rgba(56,189,248,.55)"/>`;
      for (let i = 0; i < 5; i++) s += `<ellipse cx="${ix + 12 + (i * (iw - 24)) / 4}" cy="${iy + 9}" rx="6" ry="3.5" fill="#16a34a"/>`;
    }
    return `<svg class="${P}-cellsvg" viewBox="0 0 300 200" aria-hidden="true">${defs}${s}${arrows}</svg>`;
  }
  function renderRead() {
    if (S.tab === "tank") {
      const [cL, cR, a, b] = conc(), f = netWaterFlow(cL, cR);
      dl.innerHTML = `<dt>Left</dt><dd>${a} particles in ${S.VL.toFixed(2)} L = ${cL.toFixed(1)} per L</dd><dt>Right</dt><dd>${b} particles in ${S.VR.toFixed(2)} L = ${cR.toFixed(1)} per L</dd>` +
        `<dt>Time</dt><dd>${S.t.toFixed(1)} s</dd>`;
      msg.textContent = S.membrane === "water"
        ? (f === 0 ? "Equal concentrations: water crosses both ways equally, so there is no net flow." : `Net water flow: ${f > 0 ? "left → right" : "right → left"}, towards the more concentrated side.`)
        : (Math.abs(cL - cR) < 2 ? "Solute is spread evenly: dynamic equilibrium." : "Solute particles diffuse through the membrane from high to low concentration.");
    } else {
      const o = cellOutcome(S.cell, INSIDE, S.outside);
      S.seenCells.add(`${S.cell}:${o.result}`);
      dl.innerHTML = `<dt>Outside</dt><dd>${S.outside.toFixed(2)} mol/L</dd><dt>Inside</dt><dd>${INSIDE.toFixed(2)} mol/L</dd><dt>Solution is</dt><dd>${o.tonicity}</dd><dt>Net water</dt><dd>${o.water === "in" ? "into the cell" : o.water === "out" ? "out of the cell" : "no net movement"}</dd><dt>Cell is</dt><dd>${o.result}</dd>`;
      msg.textContent = { burst: "So much water rushed in that the membrane tore (lysis).", swollen: "Water enters and the cell swells.", normal: "Isotonic: water moves in and out at the same rate.", shrivelled: "Water leaves and the cell shrinks and crinkles.",
        turgid: "Water fills the vacuole and presses the membrane firmly against the cell wall: turgid and firm.", flaccid: "No net water movement: the cell is soft (flaccid).", plasmolysed: "Water leaves the vacuole and the membrane pulls away from the wall: plasmolysis." }[o.result];
      cellHost.setAttribute("aria-label", `${S.cell === "rbc" ? "Red blood cell" : "Plant cell"} in a ${o.tonicity} solution: ${o.result}`);
    }
  }
  function render() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["tank", "cells"][i] === S.tab)));
    const tank = S.tab === "tank";
    cv.style.display = tank ? "" : "none"; cellHost.style.display = tank ? "none" : ""; tankPanel.style.display = tank ? "flex" : "none"; cellPanel.style.display = tank ? "none" : "flex";
    memBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["water", "solute"][i] === S.membrane)));
    runBtn.textContent = S.running ? "⏸ Pause" : still ? "▶ Run 5 s" : "▶ Start";
    lOut.textContent = `Left solute particles: ${lIn.value}`; rOut.textContent = `Right solute particles: ${rIn.value}`;
    cellBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["rbc", "plant"][i] === S.cell)));
    outOut.textContent = `Outside solution: ${S.outside.toFixed(2)} mol/L dissolved particles`;
    if (!tank) cellHost.innerHTML = cellSVG();
    renderRead(); draw();
  }
  const ro = fitCanvas(cv, (w, hh) => { W = w; H = hh; draw(); });
  render();
  return {
    destroy() { S.running = false; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() {
      const [cL, cR, a, b] = conc(), o = cellOutcome(S.cell, INSIDE, S.outside);
      return { tab: S.tab, membrane: S.membrane, VL: S.VL, VR: S.VR, maxVL: S.maxVL, nL: a, nR: b, cL, cR, equalized: S.equalized, t: S.t,
        cell: S.cell, outside: S.outside, tonicity: o.tonicity, result: o.result, seenCells: [...S.seenCells] };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r2 = (x) => Math.round(x * 100) / 100;
function quiz(r) {
  const makers = [
    () => {
      const [a, b] = r.sample([0.1, 0.2, 0.3, 0.4, 0.5, 0.6], 2), f = netWaterFlow(a, b);
      const correct = f > 0 ? "From left to right" : "From right to left";
      return mc(r, { q: `A membrane lets water through but not sugar. The left side has ${a} mol/L sugar and the right side has ${b} mol/L. Which way does water move overall?`, correct,
        wrongs: ["From left to right", "From right to left", "No net movement", "Sugar moves instead of water"], hints: ["Water moves towards the side with more dissolved solute.", "More solute means less free water."],
        steps: [`The ${f > 0 ? "right" : "left"} side is more concentrated, so water flows ${correct.toLowerCase()}.`], data: { a, b } });
    },
    () => {
      const [cL, cR] = r.pick([[0.2, 0.6], [0.6, 0.2], [0.1, 0.3], [0.3, 0.1], [0.2, 0.3], [0.4, 0.1], [0.1, 0.4], [0.3, 0.5]]);
      const e = equilibriumWater(cL, 1, cR, 1), side = r.pick(["left", "right"]), v = r2(side === "left" ? e.VL : e.VR);
      return { q: `Two 1.00 L chambers are separated by a membrane that only water can cross. The left has ${cL} mol/L solute and the right has ${cR} mol/L. Ignoring water pressure, what is the volume of the **${side}** side at equilibrium (in L)?`,
        a: { kind: "num", value: v, tol: 0.011, unit: "L" }, unit: "L",
        hints: ["The solute amounts do not change; only water moves.", "At equilibrium both sides have the same concentration: total solute ÷ total volume."],
        steps: [`Solute: left ${cL} mol, right ${cR} mol; total ${r2(cL + cR)} mol in 2.00 L.`, `Equilibrium concentration $c = ${r2(cL + cR)} \\div 2 = ${r2(e.c)}$ mol/L.`, `${side} volume $= ${side === "left" ? cL : cR} \\div ${r2(e.c)} \\approx ${v}$ L.`], data: { cL, cR, side } };
    },
    () => {
      const cell = r.pick(["rbc", "plant"]), out = r.pick([0.05, 0.3, 0.7]), o = cellOutcome(cell, 0.3, out);
      const words = { burst: "It swells and bursts", swollen: "It swells", normal: "It keeps its normal shape", shrivelled: "It shrinks and shrivels", turgid: "It becomes firm (turgid)", flaccid: "It becomes soft (flaccid)", plasmolysed: "Its membrane pulls away from the cell wall (plasmolysis)" };
      const pool = cell === "rbc" ? ["burst", "normal", "shrivelled"] : ["turgid", "flaccid", "plasmolysed"];
      return mc(r, { q: `A ${cell === "rbc" ? "red blood cell" : "plant cell"} (inside about 0.3 mol/L) is placed in a solution of ${out} mol/L. What happens?`, correct: words[o.result],
        wrongs: [...pool.map((k) => words[k]), cell === "rbc" ? words.plasmolysed : words.burst], hints: ["Compare the outside concentration with the inside.", cell === "rbc" ? "Animal cells have no cell wall to stop them swelling." : "The cell wall stops a plant cell from bursting."],
        steps: [`The solution is ${o.tonicity}.`, `${words[o.result]}.`], data: { cell, out } });
    },
    () => {
      const kind = r.pick(["hypertonic", "hypotonic", "isotonic"]);
      const desc = { hypertonic: "has a higher solute concentration than the cell", hypotonic: "has a lower solute concentration than the cell", isotonic: "has the same solute concentration as the cell" }[kind];
      return mc(r, { q: `A solution that ${desc} is called…`, correct: kind, wrongs: ["hypertonic", "hypotonic", "isotonic", "saturated"], hints: ["hyper = more, hypo = less, iso = equal.", "These words compare the outside solution with the cell."], steps: [`It is ${kind}.`], data: { kind } });
    },
    () => {
      const [cL, cR] = r.pick([[0.2, 0.6], [0.1, 0.5], [0.4, 0.2], [0.3, 0.9]]), [VL, VR] = r.pick([[1, 1], [1, 3], [2, 2], [3, 1]]);
      const c = r2(equilibriumSolute(cL, VL, cR, VR).c);
      return { q: `A membrane lets both water and a small solute through. The left holds ${VL} L at ${cL} mol/L and the right holds ${VR} L at ${cR} mol/L. What is the concentration on each side at equilibrium (mol/L)?`,
        a: { kind: "num", value: c, tol: 0.006 }, hints: ["The solute spreads out until it is even everywhere.", "Total solute ÷ total volume."],
        steps: [`Total solute: ${cL} × ${VL} + ${cR} × ${VR} = ${r2(cL * VL + cR * VR)} mol.`, `Total volume ${VL + VR} L, so $c = ${r2(cL * VL + cR * VR)} \\div ${VL + VR} \\approx ${c}$ mol/L.`], data: { cL, cR, VL, VR } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Diffusion & osmosis", area: "science", category: "life",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"], icon: "💧",
  topics: ["osmosis", "diffusion", "membrane", "cell membrane", "tonicity", "hypertonic", "hypotonic", "isotonic", "concentration", "cells", "transport"],
  desc: "Watch water and solute cross a membrane, then put red blood cells and plant cells into weak, matching and strong solutions.",
  lesson: `**Diffusion** is the spreading of particles from where they are crowded to where they are sparse, simply because they move about at random. Nothing pushes them; there are just more ways to be spread out than bunched up.

A cell membrane is **selectively permeable**: water crosses it easily, but many dissolved substances cannot. **Osmosis** is the net movement of water across such a membrane, from the side with fewer dissolved particles to the side with more. Water molecules still cross both ways, but more arrive on the concentrated side than leave it.

# Try the tank
Set different particle numbers on each side with a **water only** membrane and press Start: watch the water level rise on the crowded side until the concentrations match. Switch to **water + solute** and the particles themselves spread out, so the levels don't need to change.

# Try the cells
A solution outside a cell is **hypotonic** (weaker than the inside), **isotonic** (equal) or **hypertonic** (stronger). In a hypotonic solution a red blood cell gains water, swells and can burst; in a hypertonic one it loses water and shrivels. A plant cell has a tough wall: in weak solutions it becomes firm (**turgid**), which is what keeps leaves upright, and in strong solutions its membrane pulls away from the wall (**plasmolysis**), so the plant wilts.`,
  mount,
  challenges: [
    { text: "With a **water-only** membrane, make the left side rise to at least **1.30 L**.", check: (s) => s.membrane === "water" && s.VL >= 1.3, hint: "Put many more solute particles on the left than the right, then press Start." },
    { text: "With a **water + solute** membrane, start with uneven particles and let them spread out evenly.", check: (s) => s.equalized, hint: "Choose Water + solute, set very different particle numbers, then run it." },
    { text: "Make a red blood cell **burst**.", check: (s) => s.cell === "rbc" && s.result === "burst", hint: "Open Cells and use a very weak (hypotonic) outside solution." },
    { text: "Find the **isotonic** solution for a red blood cell.", check: (s) => s.cell === "rbc" && s.tonicity === "isotonic", hint: "Match the outside concentration to the inside value." },
    { text: "**Plasmolyse** a plant cell.", check: (s) => s.cell === "plant" && s.result === "plasmolysed", hint: "Choose Plant cell and make the outside more concentrated than the inside." },
  ],
  quiz,
};
