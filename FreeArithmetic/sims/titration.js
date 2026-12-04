// FreeArithmetic sim: acid-base titration. Pure model exported for tests; DOM only inside mount().
// Model: 25 °C, Kw = 1e-14. The live curve solves the full charge balance
//   [H+] + [Na+] = [A-] + [OH-],  [A-] = C_acid * Ka / (Ka + [H+])   (strong acid: [A-] = C_acid)
// by bisection, so it is exact everywhere. The textbook region method (start / Henderson-Hasselbalch buffer /
// equivalence hydrolysis / excess base) is also exported and shown in the readout.

/* ------------------------------------------------------------------ model */
const KW = 1e-14;
const ACIDS = {
  strong: { id: "strong", name: "Hydrochloric acid (HCl)", short: "HCl", Ka: Infinity },
  weak: { id: "weak", name: "Ethanoic (acetic) acid", short: "CH₃COOH", Ka: 1.8e-5 },
};
// Colour-change ranges (pH) of three common indicators and their acid / middle / base colours.
const INDICATORS = [
  { id: "mo", name: "Methyl orange", lo: 3.1, hi: 4.4, acid: [220, 38, 38, 0.85], mid: [249, 115, 22, 0.85], base: [250, 204, 21, 0.85], acidName: "red", baseName: "yellow" },
  { id: "btb", name: "Bromothymol blue", lo: 6.0, hi: 7.6, acid: [234, 179, 8, 0.85], mid: [22, 163, 74, 0.85], base: [37, 99, 235, 0.85], acidName: "yellow", baseName: "blue" },
  { id: "php", name: "Phenolphthalein", lo: 8.2, hi: 10.0, acid: [219, 234, 254, 0.35], mid: [244, 114, 182, 0.7], base: [219, 39, 119, 0.9], acidName: "colourless", baseName: "pink" },
];
const indicatorById = (id) => INDICATORS.find((i) => i.id === id) || null;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pKa = (Ka) => -Math.log10(Ka);

// Solve the charge balance for [H+]. ca = total acid in the flask (mol/L), na = Na+ from the base (mol/L).
function solveH(ca, Ka, na) {
  const f = (h) => h + na - (Number.isFinite(Ka) ? (ca * Ka) / (Ka + h) : ca) - KW / h;
  let lo = -16, hi = 1; // log10 [H+]
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (f(10 ** mid) > 0) hi = mid; else lo = mid;
  }
  return 10 ** ((lo + hi) / 2);
}
// cfg: { Ca (mol/L), Va (mL), Cb (mol/L), Vb (mL), Ka }  (mmol / mL = mol/L)
function pHAt({ Ca, Va, Cb, Vb, Ka }) {
  const V = Va + Vb;
  return -Math.log10(solveH((Ca * Va) / V, Ka, (Cb * Vb) / V));
}
const eqVolume = ({ Ca, Va, Cb }) => (Ca * Va) / Cb;
const halfEqVolume = (cfg) => eqVolume(cfg) / 2;
function pHfromExcess(c) {
  if (c >= 0) return -Math.log10((c + Math.sqrt(c * c + 4 * KW)) / 2);
  const oh = (-c + Math.sqrt(c * c + 4 * KW)) / 2;
  return 14 + Math.log10(oh);
}
function region({ Ca, Va, Cb, Vb, Ka }) {
  const nA = Ca * Va, nB = Cb * Vb, tol = 1e-9 * Math.max(1, nA);
  if (Math.abs(nB - nA) <= tol) return "equivalence";
  if (nB > nA) return "after";
  if (nB <= tol) return "start";
  return Number.isFinite(Ka) ? "buffer" : "before";
}
// Textbook region formulas.
function pHTextbook(cfg) {
  const { Ca, Va, Cb, Vb, Ka } = cfg;
  const nA = Ca * Va, nB = Cb * Vb, V = Va + Vb, reg = region(cfg);
  if (!Number.isFinite(Ka)) return pHfromExcess((nA - nB) / V);
  if (reg === "start") { const C = nA / V; return -Math.log10((-Ka + Math.sqrt(Ka * Ka + 4 * Ka * C)) / 2); }
  if (reg === "buffer") return pKa(Ka) + Math.log10(nB / (nA - nB)); // Henderson-Hasselbalch
  if (reg === "equivalence") { const Kb = KW / Ka, Cs = nA / V; const oh = (-Kb + Math.sqrt(Kb * Kb + 4 * Kb * Cs)) / 2; return 14 + Math.log10(oh); }
  return 14 + Math.log10((nB - nA) / V); // excess strong base
}
function curve(cfg, vmax = 50, n = 200) {
  const out = [];
  for (let i = 0; i <= n; i++) { const Vb = (vmax * i) / n; out.push([Vb, pHAt({ ...cfg, Vb })]); }
  return out;
}
// Indicator colour at a pH, as [r,g,b,a].
function indicatorColour(id, pH) {
  const ind = indicatorById(id);
  if (!ind) return [191, 219, 254, 0.35];
  const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
  if (pH <= ind.lo) return ind.acid.slice();
  if (pH >= ind.hi) return ind.base.slice();
  const t = (pH - ind.lo) / (ind.hi - ind.lo);
  return t < 0.5 ? mix(ind.acid, ind.mid, t * 2) : mix(ind.mid, ind.base, (t - 0.5) * 2);
}
const indicatorState = (id, pH) => { const ind = indicatorById(id); if (!ind) return "none"; return pH < ind.lo ? "acid" : pH > ind.hi ? "base" : "changing"; };
// Best of the three for an equivalence pH: the one whose range midpoint is closest.
function bestIndicator(eqPH) {
  let best = INDICATORS[0];
  for (const i of INDICATORS) if (Math.abs((i.lo + i.hi) / 2 - eqPH) < Math.abs((best.lo + best.hi) / 2 - eqPH)) best = i;
  return best.id;
}
// Steepest recorded segment: points [[V,pH],...] sorted by V. Returns {a, b, mid} or null.
function steepest(points) {
  let best = null, bs = 0;
  for (let i = 1; i < points.length; i++) {
    const dv = points[i][0] - points[i - 1][0];
    if (dv <= 1e-9) continue;
    const s = (points[i][1] - points[i - 1][1]) / dv;
    if (s > bs) { bs = s; best = { a: points[i - 1][0], b: points[i][0], mid: (points[i - 1][0] + points[i][0]) / 2, slope: s }; }
  }
  return best;
}
export const model = { KW, ACIDS, INDICATORS, indicatorById, pKa, solveH, pHAt, eqVolume, halfEqVolume, pHfromExcess, region, pHTextbook, curve, indicatorColour, indicatorState, bestIndicator, steepest };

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
const cssVar = (el, name, fb) => { try { return getComputedStyle(el).getPropertyValue(name).trim() || fb; } catch { return fb; } };
function dprCanvas(host, { aspect = 0.6, minH = 200, maxH = 460, label, draw }, cleanups) {
  const cv = h("canvas", { role: "img", "aria-label": label });
  host.append(cv);
  const g = cv.getContext ? cv.getContext("2d") : null;
  const C = { cv, g, w: 300, h: 200 };
  C.draw = () => { if (g) { g.save(); draw(g, C.w, C.h); g.restore(); } };
  C.resize = (redraw = true) => {
    const w = Math.max(200, host.clientWidth || 300);
    const hh = Math.round(clamp(w * aspect, minH, maxH));
    const dpr = Math.min(3, (typeof devicePixelRatio === "number" && devicePixelRatio) || 1);
    cv.style.height = hh + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
    if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    C.w = w; C.h = hh; if (redraw) C.draw();
  };
  if (typeof ResizeObserver !== "undefined") {
    let last = -1;
    const ro = new ResizeObserver(() => { const w = host.clientWidth; if (w !== last) { last = w; C.resize(); } });
    ro.observe(host); cleanups.push(() => ro.disconnect());
  } else if (typeof window !== "undefined") { const f = () => C.resize(); window.addEventListener("resize", f); cleanups.push(() => window.removeEventListener("resize", f)); }
  C.resize(false);
  return C;
}
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.5fr) minmax(260px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0;padding:8px}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} input:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
.${P} input[type=range]{width:100%;min-height:32px;accent-color:var(--accent)}
.${P}-field{display:flex;flex-direction:column;gap:2px;min-width:0}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "titration", P = "sim-titration";
const VA = 25, CB = 0.1, VMAX = 50;
const rgba = (c) => `rgba(${c.slice(0, 3).map(Math.round).join(",")},${c[3]})`;
const CSS = baseCSS(P) + `
.${P}-stage{display:grid;gap:8px;grid-template-columns:minmax(0,1fr)}
@media (min-width:560px){.${P}-stage{grid-template-columns:minmax(120px,190px) minmax(0,1fr);align-items:center}}
.${P}-app{max-width:190px;margin:0 auto;width:100%}
.${P}-app svg{max-height:340px}
.${P}-ph{font-size:2.2em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.${P}-drop{animation:${P}-fall .45s linear infinite}
@keyframes ${P}-fall{from{transform:translateY(0);opacity:1}to{transform:translateY(46px);opacity:0}}
.${P}[data-still="1"] .${P}-drop{animation:none}
.${P}-note{font-size:.9em;padding:8px 10px;border-radius:10px;background:var(--panel-2,var(--panel));border:1px dashed var(--line)}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const cleanups = [];
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { acid: "strong", Ca: 0.1, indicator: "php", Vb: 0, points: [[0, 0]], theory: false, pouring: false, rate: 1 };
  const cfg = () => ({ Ca: S.Ca, Va: VA, Cb: CB, Vb: S.Vb, Ka: ACIDS[S.acid].Ka });
  const pH = () => pHAt(cfg());
  const record = () => {
    const p = pH(), v = Math.round(S.Vb * 1000) / 1000;
    const i = S.points.findIndex((q) => Math.abs(q[0] - v) < 1e-6);
    if (i >= 0) S.points[i] = [v, p]; else S.points.push([v, p]);
    S.points.sort((a, b) => a[0] - b[0]);
  };
  const reset = () => { S.Vb = 0; S.points = []; record(); };

  const NS = "http://www.w3.org/2000/svg";
  const app = document.createElementNS(NS, "svg");
  app.setAttribute("viewBox", "0 0 160 320"); app.setAttribute("role", "img");
  const graphHost = h("div", { style: "min-width:0" });
  const stage = h(`div.${P}-stage`, {}, h(`div.${P}-app`, {}, app), graphHost);

  const acidSel = h("select", { "aria-label": "Acid in the flask", onchange: () => { S.acid = acidSel.value; reset(); render(); changed(); } },
    h("option", { value: "strong" }, "Strong: hydrochloric acid"), h("option", { value: "weak" }, "Weak: ethanoic acid (Ka 1.8 × 10⁻⁵)"));
  const concSel = h("select", { "aria-label": "Acid concentration", onchange: () => { S.Ca = Number(concSel.value); reset(); render(); changed(); } },
    ...[0.05, 0.1, 0.15].map((c) => h("option", { value: String(c) }, `${c.toFixed(2)} mol/L`)));
  concSel.value = "0.1";
  const indSel = h("select", { "aria-label": "Indicator", onchange: () => { S.indicator = indSel.value; render(); changed(); } },
    ...INDICATORS.map((i) => h("option", { value: i.id }, `${i.name} (pH ${i.lo}–${i.hi})`)), h("option", { value: "none" }, "No indicator"));
  indSel.value = S.indicator;
  const slider = h("input", { type: "range", min: "0", max: String(VMAX), step: "0.05", value: "0", "aria-label": "Volume of base added (mL)",
    oninput: () => { setVb(Number(slider.value)); } });
  const add = (dv) => setVb(S.Vb + dv);
  const dropBtn = h(`button.${P}-btn`, { type: "button", onclick: () => add(0.05) }, "1 drop (0.05 mL)");
  const mlBtn = h(`button.${P}-btn`, { type: "button", onclick: () => add(1) }, "+1 mL");
  const fiveBtn = h(`button.${P}-btn`, { type: "button", onclick: () => add(5) }, "+5 mL");
  const holdBtn = h(`button.${P}-btn`, { type: "button", "aria-label": "Hold to pour (keyboard: press to add 0.5 mL)" }, "Hold to pour");
  const rateSel = h("select", { "aria-label": "Pour speed", onchange: () => { S.rate = Number(rateSel.value); } },
    h("option", { value: "0.3" }, "Slow pour (0.3 mL/s)"), h("option", { value: "1" }, "Medium pour (1 mL/s)"), h("option", { value: "3" }, "Fast pour (3 mL/s)"));
  rateSel.value = "1";
  const theoryBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.theory = !S.theory; render(); } }, "Show full theory curve");
  const resetBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { reset(); render(); changed(); } }, "Refill & restart");
  const phEl = h(`div.${P}-ph`, { "aria-live": "polite" }), kindEl = h(`div.${P}-label`), dl = h(`dl.${P}-read`), note = h(`div.${P}-note`, { "aria-live": "polite" });
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-row`, { style: "justify-content:space-between;align-items:flex-end" }, h("div", {}, h(`div.${P}-label`, {}, "pH in flask"), phEl), kindEl), dl),
      h(`div.${P}-row`, {}, acidSel, concSel),
      h(`div.${P}-row`, {}, indSel),
      h(`div.${P}-field`, {}, h(`span.${P}-label`, {}, "Burette tap: volume of 0.100 mol/L NaOH added"), slider),
      h(`div.${P}-row`, {}, dropBtn, mlBtn, fiveBtn),
      h(`div.${P}-row`, {}, holdBtn, rateSel),
      h(`div.${P}-row`, {}, theoryBtn, resetBtn),
      note));
  root.append(wrap);

  // Hold-to-pour: pointer held = continuous pour; keyboard/assistive click = 0.5 mL.
  let raf = 0, lastT = 0;
  const pourFrame = (t) => {
    if (!S.pouring) return;
    const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
    lastT = t;
    if (dt > 0) add(S.rate * dt);
    if (S.Vb >= VMAX) { stopPour(); return; }
    raf = requestAnimationFrame(pourFrame);
  };
  const startPour = (e) => { if (S.pouring) return; S.pouring = true; lastT = 0; try { holdBtn.setPointerCapture(e.pointerId); } catch { /* ok */ } holdBtn.setAttribute("aria-pressed", "true"); raf = requestAnimationFrame(pourFrame); e.preventDefault(); };
  function stopPour() { if (!S.pouring) return; S.pouring = false; cancelAnimationFrame(raf); holdBtn.setAttribute("aria-pressed", "false"); render(); }
  holdBtn.addEventListener("pointerdown", startPour);
  holdBtn.addEventListener("pointerup", stopPour);
  holdBtn.addEventListener("pointercancel", stopPour);
  holdBtn.addEventListener("lostpointercapture", stopPour);
  holdBtn.addEventListener("click", (e) => { if (e.detail === 0) add(0.5); });
  holdBtn.addEventListener("contextmenu", (e) => e.preventDefault());
  cleanups.push(() => { S.pouring = false; cancelAnimationFrame(raf); });

  function setVb(v) {
    const nv = clamp(Math.round(v * 1000) / 1000, 0, VMAX);
    if (nv === S.Vb && S.points.length) return;
    S.Vb = nv; record(); render(); changed();
  }

  const graph = dprCanvas(graphHost, { aspect: 0.68, minH: 220, maxH: 440, label: "Titration curve: pH against volume of base added", draw: drawGraph }, cleanups);
  function drawGraph(g, w, hh) {
    const text = cssVar(wrap, "--text", "#111"), muted = cssVar(wrap, "--muted", "#666"), line = cssVar(wrap, "--line", "#ccc"), accent = cssVar(wrap, "--accent", "#2563eb");
    const L = 36, R = 10, T = 12, B = 32, W = w - L - R, H = hh - T - B;
    const X = (v) => L + (v / VMAX) * W, Y = (p) => T + (1 - p / 14) * H;
    g.clearRect(0, 0, w, hh);
    const ind = indicatorById(S.indicator);
    if (ind) { g.fillStyle = rgba([...ind.mid.slice(0, 3), 0.16]); g.fillRect(L, Y(ind.hi), W, Y(ind.lo) - Y(ind.hi)); }
    g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = muted; g.font = "11px system-ui,sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
    for (let p = 0; p <= 14; p += 2) { g.beginPath(); g.moveTo(L, Y(p)); g.lineTo(L + W, Y(p)); g.stroke(); g.fillText(String(p), L - 5, Y(p)); }
    g.textAlign = "center"; g.textBaseline = "top";
    for (let v = 0; v <= VMAX; v += 10) { g.beginPath(); g.moveTo(X(v), T); g.lineTo(X(v), T + H); g.stroke(); g.fillText(String(v), X(v), T + H + 4); }
    g.fillText("Volume of NaOH added (mL)", L + W / 2, T + H + 17);
    g.save(); g.translate(10, T + H / 2); g.rotate(-Math.PI / 2); g.textBaseline = "middle"; g.fillText("pH", 0, 0); g.restore();
    if (S.theory) {
      g.setLineDash([4, 4]); g.strokeStyle = muted; g.lineWidth = 1.5; g.beginPath();
      curve(cfg(), VMAX, 250).forEach(([v, p], i) => (i ? g.lineTo(X(v), Y(p)) : g.moveTo(X(v), Y(p)))); g.stroke(); g.setLineDash([]);
    }
    const pts = S.points;
    g.strokeStyle = accent; g.lineWidth = 2.5; g.beginPath();
    pts.forEach(([v, p], i) => (i ? g.lineTo(X(v), Y(p)) : g.moveTo(X(v), Y(p)))); g.stroke();
    g.fillStyle = accent;
    if (pts.length < 120) for (const [v, p] of pts) { g.beginPath(); g.arc(X(v), Y(p), 2.5, 0, 7); g.fill(); }
    const st = detected();
    if (st) {
      g.strokeStyle = text; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(st.mid), T); g.lineTo(X(st.mid), T + H); g.stroke(); g.setLineDash([]);
      g.fillStyle = text; g.textAlign = st.mid > VMAX * 0.7 ? "right" : "left"; g.textBaseline = "top"; g.fillText("equivalence", X(st.mid) + (st.mid > VMAX * 0.7 ? -4 : 4), T + 2);
    }
    const cp = pH();
    g.fillStyle = text; g.beginPath(); g.arc(X(S.Vb), Y(cp), 5, 0, 7); g.fill();
  }
  function detected() { return S.Vb > eqVolume(cfg()) + 0.3 ? steepest(S.points) : null; }

  function drawApparatus(p) {
    const level = 1 - S.Vb / VMAX; // burette fraction remaining
    const top = 14, bot = 168, liqTop = top + (bot - top) * (1 - level);
    const col = rgba(indicatorColour(S.indicator, p));
    let s = "";
    // stand + burette
    s += `<rect x="70" y="${top - 4}" width="20" height="${bot - top + 8}" rx="4" fill="none" stroke="var(--muted)" stroke-width="2.5"/>`;
    if (level > 0.001) s += `<rect x="72" y="${liqTop}" width="16" height="${bot - liqTop}" fill="rgba(147,197,253,.55)"/>`;
    for (let i = 0; i <= 5; i++) { const y = top + ((bot - top) * i) / 5; s += `<line x1="90" y1="${y}" x2="98" y2="${y}" stroke="var(--muted)" stroke-width="1.5"/><text x="101" y="${y + 3.5}" font-size="9" fill="var(--muted)">${i * 10}</text>`; }
    s += `<path d="M74 ${bot + 4} L80 ${bot + 20} L86 ${bot + 4}" fill="none" stroke="var(--muted)" stroke-width="2.5"/>`;
    s += `<rect x="64" y="${bot + 8}" width="32" height="7" rx="3" fill="${S.pouring ? "var(--accent)" : "var(--muted)"}"/>`;
    if (S.pouring) s += `<circle class="${P}-drop" cx="80" cy="${bot + 26}" r="3" fill="rgba(147,197,253,.9)"/>`;
    // conical flask
    const fy = 230, liquid = 0.32 + 0.25 * (S.Vb / VMAX);
    const fBot = 306, fTop = fy, neckL = 66, neckR = 94, baseL = 20, baseR = 140;
    const yl = fBot - (fBot - (fTop + 22)) * liquid;
    const xAt = (y, left) => { const t = (y - (fTop + 22)) / (fBot - (fTop + 22)); return left ? neckL + (baseL - neckL) * t : neckR + (baseR - neckR) * t; };
    s += `<path d="M${xAt(yl, true)} ${yl} L${baseL + 2} ${fBot - 2} L${baseR - 2} ${fBot - 2} L${xAt(yl, false)} ${yl} Z" fill="${col}"/>`;
    s += `<path d="M${neckL} ${fTop} L${neckL} ${fTop + 22} L${baseL} ${fBot} L${baseR} ${fBot} L${neckR} ${fTop + 22} L${neckR} ${fTop}" fill="none" stroke="var(--muted)" stroke-width="2.5" stroke-linejoin="round"/>`;
    app.innerHTML = s;
    app.setAttribute("aria-label", `Burette with ${(VMAX - S.Vb).toFixed(2)} mL left above a flask at pH ${p.toFixed(2)}`);
  }

  function render() {
    const c = cfg(), p = pH(), reg = region(c), veq = eqVolume(c), acid = ACIDS[S.acid];
    if (Number(slider.value) !== S.Vb) slider.value = String(S.Vb);
    theoryBtn.setAttribute("aria-pressed", String(S.theory));
    dropBtn.disabled = mlBtn.disabled = fiveBtn.disabled = holdBtn.disabled = S.Vb >= VMAX;
    phEl.textContent = p.toFixed(2);
    const ist = indicatorState(S.indicator, p), ind = indicatorById(S.indicator);
    kindEl.textContent = ind ? `${ind.name}: ${ist === "acid" ? ind.acidName : ist === "base" ? ind.baseName : "changing colour"}` : "no indicator";
    const tb = pHTextbook(c);
    const regText = { start: "start: only acid", before: "before equivalence: excess strong acid", buffer: "buffer region (Henderson–Hasselbalch)", equivalence: "equivalence point", after: "after equivalence: excess OH⁻" }[reg];
    dl.innerHTML = `<dt>Base added</dt><dd>${S.Vb.toFixed(2)} mL</dd><dt>Acid</dt><dd>${VA} mL of ${S.Ca.toFixed(3)} M ${acid.short}</dd>`
      + `<dt>Equivalence at</dt><dd>${veq.toFixed(2)} mL</dd>`
      + (Number.isFinite(acid.Ka) ? `<dt>pKa</dt><dd>${pKa(acid.Ka).toFixed(2)}</dd>` : "")
      + `<dt>Region</dt><dd>${regText}</dd><dt>Textbook pH</dt><dd>${tb.toFixed(2)}</dd>`;
    const st = detected();
    note.innerHTML = st
      ? `Steepest jump recorded between <b>${st.a.toFixed(2)}</b> and <b>${st.b.toFixed(2)} mL</b>, so the equivalence point is about <b>${st.mid.toFixed(2)} mL</b>${st.b - st.a > 0.5 ? ". Restart and add drops near there to pin it down." : "."}`
      : reg === "buffer" ? `Buffer: pH = pKa + log([A⁻]/[HA]) = ${pKa(acid.Ka).toFixed(2)} + log(${(CB * S.Vb).toFixed(2)} / ${(S.Ca * VA - CB * S.Vb).toFixed(2)})`
      : "Add base and watch for the sudden jump in pH: that is the equivalence point.";
    drawApparatus(p);
    graph.draw();
  }
  reset(); render();
  return {
    destroy() { for (const f of cleanups.splice(0)) { try { f(); } catch { /* ok */ } } wrap.remove(); },
    state() {
      const c = cfg(), p = pH();
      return { acid: S.acid, Ca: S.Ca, vb: S.Vb, veq: eqVolume(c), pH: p, pKa: Number.isFinite(c.Ka) ? pKa(c.Ka) : null, indicator: S.indicator,
        indicatorState: indicatorState(S.indicator, p), region: region(c), points: S.points.length, detected: !!detected() };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const WEAK = [["ethanoic acid", 1.8e-5], ["methanoic acid", 1.8e-4], ["benzoic acid", 6.3e-5]];
const r2 = (x) => Math.round(x * 100) / 100;
const kaTeX = (k) => { const e = Math.floor(Math.log10(k)), m = Math.round((k / 10 ** e) * 10) / 10; return `${m} \\times 10^{${e}}`; };
function quiz(r) {
  const makers = [
    () => {
      const Va = r.pick([10, 20, 25, 40]), Ca = r.pick([0.1, 0.2, 0.05]), Cb = r.pick([0.1, 0.2, 0.25]);
      const v = r2((Ca * Va) / Cb);
      return { q: `${Va} mL of ${Ca} mol/L hydrochloric acid is titrated with ${Cb} mol/L sodium hydroxide. What volume of base reaches the equivalence point?`, a: { kind: "num", value: v, tol: 0.01, unit: "mL" }, unit: "mL",
        hints: ["At equivalence, moles of OH⁻ added = moles of H⁺ at the start (1 : 1 reaction).", `Moles of acid = ${Ca} × ${Va} mmol.`],
        steps: [`n(HCl) = ${Ca} mol/L × ${Va} mL = ${r2(Ca * Va)} mmol.`, `V(NaOH) = ${r2(Ca * Va)} mmol ÷ ${Cb} mol/L = ${v} mL.`], data: { Va, Ca, Cb } };
    },
    () => {
      const [name, Ka] = r.pick(WEAK), ans = r2(pKa(Ka));
      return { q: `During the titration of ${name} ($K_a = ${kaTeX(Ka)}$) with NaOH, what is the pH when exactly **half** of the acid has been neutralised?`, a: { kind: "num", value: ans, tol: 0.02 },
        hints: ["Half-way to equivalence, [HA] = [A⁻].", "Henderson–Hasselbalch: pH = pKa + log([A⁻]/[HA]), and log 1 = 0."],
        steps: [`At half-equivalence pH = pKa.`, `pKa = −log(${Ka}) ≈ ${ans}.`], data: { Ka } };
    },
    () => {
      const weak = r.chance(0.5), wk = r.pick(WEAK);
      const eqPH = weak ? pHTextbook({ Ca: 0.1, Va: 25, Cb: 0.1, Vb: 25, Ka: wk[1] }) : 7;
      const correct = indicatorById(bestIndicator(eqPH)).name;
      return mc(r, { q: `Which indicator is best for titrating ${weak ? wk[0] + " (a weak acid)" : "hydrochloric acid (a strong acid)"} with sodium hydroxide? The equivalence pH is about ${eqPH.toFixed(1)}.`,
        correct, wrongs: INDICATORS.map((i) => i.name), n: 3,
        hints: ["Choose the indicator whose colour-change range sits around the equivalence pH.", "Methyl orange 3.1–4.4, bromothymol blue 6.0–7.6, phenolphthalein 8.2–10.0."],
        steps: [`The equivalence pH is ${eqPH.toFixed(1)}.`, `${correct} changes colour closest to that pH.`], data: { weak, eqPH: r2(eqPH) } });
    },
    () => {
      const extra = r.pick([1, 2, 5, 10]), Vt = 50 + extra, ans = r2(14 + Math.log10((0.1 * extra) / Vt));
      return { q: `25.0 mL of 0.100 mol/L HCl is titrated with 0.100 mol/L NaOH. What is the pH after **${25 + extra}.0 mL** of base has been added?`, a: { kind: "num", value: ans, tol: 0.02 },
        hints: ["Equivalence is at 25.0 mL, so there is excess OH⁻.", `Excess OH⁻ = 0.100 × ${extra} mmol in a total of ${Vt} mL.`],
        steps: [`[OH⁻] = ${r2(0.1 * extra)} mmol ÷ ${Vt} mL = ${((0.1 * extra) / Vt).toPrecision(3)} mol/L.`, `pOH = ${r2(-Math.log10((0.1 * extra) / Vt))}, so pH = 14 − pOH = ${ans}.`], data: { extra } };
    },
    () => {
      const correct = "Above 7, because the conjugate base A⁻ reacts with water to make OH⁻";
      return mc(r, { q: "A **weak acid** is titrated with a **strong base**. What is the pH at the equivalence point?", correct,
        wrongs: ["Exactly 7, because all the acid has been neutralised", "Below 7, because some weak acid is left over", "Equal to the pKa of the acid"], n: 4,
        hints: ["At equivalence the flask holds only the salt, e.g. sodium ethanoate.", "The ethanoate ion is a weak base."],
        steps: ["A⁻ + H₂O ⇌ HA + OH⁻ makes the solution slightly basic.", "So the equivalence pH is above 7 (about 8.7 for ethanoic acid)."], data: {} });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Titration lab", area: "science", category: "chemistry",
  grades: ["10", "11", "12", "college"], icon: "⚗️",
  desc: "Drip sodium hydroxide from a burette into an acid, plot the pH curve live and find the equivalence point with an indicator.",
  topics: ["titration", "acids", "bases", "ph", "neutralisation", "neutralization", "indicators", "buffers", "equivalence point", "henderson-hasselbalch", "pka"],
  lesson: `# What to try
Choose an acid, pick an indicator and add 0.100 mol/L sodium hydroxide from the burette with the drop buttons, the slider, or by holding **Hold to pour**. Each addition is plotted, so you build the **titration curve** yourself. Near the end, switch to single drops: the pH leaps by several units for a tiny volume. The middle of that leap is the **equivalence point**, where moles of OH⁻ added equal the moles of acid you started with.

# The science
For a **strong acid** such as HCl every molecule is already ionised, so before equivalence the pH comes from the leftover H⁺, at equivalence the flask holds only salt water (pH 7), and afterwards the excess OH⁻ sets the pH.

A **weak acid** such as ethanoic acid only partly ionises. Once some base is added the flask holds both HA and its conjugate base A⁻: a **buffer**, which resists change. There the pH follows $\\text{pH} = \\text{p}K_a + \\log\\dfrac{[\\text{A}^{-}]}{[\\text{HA}]}$, so half-way to equivalence $\\text{pH} = \\text{p}K_a$. At equivalence A⁻ reacts with water to make a little OH⁻, so the pH is **above 7**.

An **indicator** is itself a weak acid whose two forms have different colours, so it changes over a range of about 1–2 pH units. Pick one whose range falls inside the steep jump: phenolphthalein (colourless → pink, 8.2–10.0) suits weak acid + strong base; bromothymol blue (yellow → blue, 6.0–7.6) suits strong + strong; methyl orange (red → yellow, 3.1–4.4) changes in acid. The lab assumes 25 °C and solves the full equilibrium, so values are exact for the model.`,
  mount,
  challenges: [
    { text: "Titrate **hydrochloric acid** (0.10 mol/L) and stop within **0.10 mL** of the equivalence point.", check: (s) => s.acid === "strong" && s.Ca === 0.1 && Math.abs(s.vb - s.veq) <= 0.1, hint: "Equivalence is at 25.00 mL. Pour to about 24 mL, then add single drops while watching the indicator." },
    { text: "With **ethanoic acid**, stop exactly at **half-equivalence** (within 0.25 mL) and compare the pH with the pKa.", check: (s) => s.acid === "weak" && s.vb > 0 && Math.abs(s.vb - s.veq / 2) <= 0.25, hint: "Half of the equivalence volume: 12.5 mL for 0.10 mol/L acid. The pH there should read about 4.74." },
    { text: "Use the best indicator for the **weak acid** and stop at the **first permanent pink** (phenolphthalein changing, no more than 0.3 mL past equivalence).", check: (s) => s.acid === "weak" && s.indicator === "php" && s.indicatorState !== "acid" && s.vb <= s.veq + 0.3, hint: "Pick phenolphthalein. Pour to about 24.5 mL, then add one drop at a time until the flask turns pink." },
    { text: "Record a **complete curve**: add base until you reach **1.5 ×** the equivalence volume and let the lab detect the equivalence point.", check: (s) => s.vb >= 1.5 * s.veq && s.detected && s.points >= 8, hint: "Add 1 mL steps (or hold to pour) so there are plenty of recorded points; keep going past the jump." },
  ],
  quiz,
};
