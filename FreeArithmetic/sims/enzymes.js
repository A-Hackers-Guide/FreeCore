// FreeArithmetic sim: enzyme activity. Pure model exported for tests; DOM only inside mount().
// Model: Michaelis–Menten v = Vmax[S]/(Km + [S]). Temperature and pH multiply Vmax by bell-shaped factors
// (temperature: gentle rise, steep fall from denaturation). Competitive inhibition raises the apparent Km by
// (1 + [I]/Ki); non-competitive inhibition divides Vmax by (1 + [I]/Ki). Curves are illustrative, not data.

/* ------------------------------------------------------------------ model */
const ENZYMES = [
  { id: "generic", name: "Typical human enzyme", short: "enzyme", Topt: 37, pHopt: 7, Vmax: 100, Km: 2, Ki: 1 },
  { id: "pepsin", name: "Pepsin (stomach protease)", short: "pepsin", Topt: 37, pHopt: 2, Vmax: 100, Km: 2, Ki: 1 },
];
const enzymeById = (id) => ENZYMES.find((e) => e.id === id) || ENZYMES[0];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mm = (S, Vmax, Km) => (S <= 0 ? 0 : (Vmax * S) / (Km + S));
const tempFactor = (T, Topt = 37) => (T <= Topt ? Math.exp(-(((T - Topt) / 20) ** 2)) : Math.exp(-(((T - Topt) / 9) ** 2)));
const pHFactor = (pH, opt = 7) => Math.exp(-(((pH - opt) / 1.5) ** 2));
const kmApparent = (Km, I, Ki, type) => (type === "competitive" ? Km * (1 + I / Ki) : Km);
const vmaxApparent = (Vmax, I, Ki, type) => (type === "noncompetitive" ? Vmax / (1 + I / Ki) : Vmax);
const sForFraction = (f, Km) => (Km * f) / (1 - f); // [S] giving v = f × Vmax
// Full rate for a condition set.
function rate({ enzyme = "generic", T = 37, pH, S = 0, I = 0, inhibitor = "none" }) {
  const e = enzymeById(enzyme), p = pH == null ? e.pHopt : pH;
  const fT = tempFactor(T, e.Topt), fpH = pHFactor(p, e.pHopt);
  const vmaxApp = vmaxApparent(e.Vmax, I, e.Ki, inhibitor) * fT * fpH;
  const kmApp = kmApparent(e.Km, I, e.Ki, inhibitor);
  return { v: mm(S, vmaxApp, kmApp), vmaxApp, kmApp, fT, fpH };
}
export const model = { ENZYMES, enzymeById, mm, tempFactor, pHFactor, kmApparent, vmaxApparent, sForFraction, rate };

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
const ID = "enzymes", P = "sim-enzymes";
const SVALS = [0, 0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50, 75, 100, 150, 200];
const CSS = baseCSS(P) + `
.${P}-stage{display:flex;flex-direction:column;gap:8px}
.${P}-mol svg{max-height:200px}
.${P}-tabs{display:flex;flex-wrap:wrap;gap:6px}
.${P}-rate{font-size:2em;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.1}
.${P}-bar{height:12px;border-radius:6px;background:var(--line);overflow:hidden}
.${P}-bar span{display:block;height:100%;background:var(--accent);transition:width .25s}
.${P}[data-still="1"] .${P}-bar span{transition:none}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const cleanups = [];
  const changed = () => ctx.onChange && ctx.onChange();
  const S = { enzyme: "generic", T: 25, pH: 7, si: SVALS.indexOf(5), I: 0, inhibitor: "none", graph: "S", product: 0, assayT: 0, running: false };
  const sub = () => SVALS[S.si];
  const cur = () => rate({ enzyme: S.enzyme, T: S.T, pH: S.pH, S: sub(), I: S.inhibitor === "none" ? 0 : S.I, inhibitor: S.inhibitor });

  const NS = "http://www.w3.org/2000/svg";
  const mol = document.createElementNS(NS, "svg");
  mol.setAttribute("viewBox", "0 0 360 150"); mol.setAttribute("role", "img");
  const graphHost = h("div", { style: "min-width:0" });
  const tabs = ["S", "T", "pH"].map((g) => h(`button.${P}-btn`, { type: "button", "aria-pressed": String(g === S.graph), onclick: () => { S.graph = g; render(); } },
    { S: "Rate vs [S]", T: "Rate vs temperature", pH: "Rate vs pH" }[g]));
  const stage = h(`div.${P}-stage`, {}, h(`div.${P}-mol`, {}, mol), h(`div.${P}-tabs`, { role: "group", "aria-label": "Graph to show" }, ...tabs), graphHost);
  const mkRange = (label, min, max, st, val, fmt, on) => {
    const out = h("b", {}, fmt(val));
    const inp = h("input", { type: "range", min: String(min), max: String(max), step: String(st), value: String(val), "aria-label": label,
      oninput: () => { const v = Number(inp.value); out.textContent = fmt(v); inp.setAttribute("aria-valuetext", fmt(v)); on(v); } });
    inp.setAttribute("aria-valuetext", fmt(val));
    return { el: h(`div.${P}-field`, {}, h("span", {}, h(`span.${P}-label`, {}, label + ": "), out), inp), inp, out, set(v) { inp.value = String(v); out.textContent = fmt(v); inp.setAttribute("aria-valuetext", fmt(v)); } };
  };
  const tR = mkRange("Temperature", 0, 80, 1, S.T, (v) => `${v} °C`, (v) => { S.T = v; after(); });
  const pR = mkRange("pH", 0, 14, 0.1, S.pH, (v) => v.toFixed(1), (v) => { S.pH = Math.round(v * 10) / 10; after(); });
  const sR = mkRange("Substrate concentration [S]", 0, SVALS.length - 1, 1, S.si, (i) => `${SVALS[i]} mmol/L`, (i) => { S.si = i; after(); });
  const iR = mkRange("Inhibitor concentration [I]", 0, 5, 0.5, S.I, (v) => `${v} µmol/L (Ki = 1 µmol/L)`, (v) => { S.I = v; after(); });
  const enzSel = h("select", { "aria-label": "Enzyme", onchange: () => { S.enzyme = enzSel.value; after(); } }, ...ENZYMES.map((e) => h("option", { value: e.id }, `${e.name}: best near ${e.Topt} °C, pH ${e.pHopt}`)));
  const inhBtns = [["none", "No inhibitor"], ["competitive", "Competitive"], ["noncompetitive", "Non-competitive"]].map(([id, label]) =>
    h(`button.${P}-btn`, { type: "button", "aria-pressed": String(id === S.inhibitor), onclick: () => { S.inhibitor = id; if (id !== "none" && S.I === 0) { S.I = 2; iR.set(2); } after(); } }, label));
  const assayBtn = h(`button.${P}-btn`, { type: "button", onclick: () => runAssay() }, "Run 60 s assay");
  const rateEl = h(`div.${P}-rate`, { "aria-live": "polite" }), barEl = h("span"), dl = h(`dl.${P}-read`), assayEl = h(`div.${P}-label`, { "aria-live": "polite" });
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Reaction rate (µmol product per minute)"), rateEl, h(`div.${P}-bar`, { "aria-hidden": "true" }, barEl), dl),
      h(`div.${P}-row`, {}, enzSel),
      h(`div.${P}-card`, {}, tR.el, pR.el, sR.el),
      h(`div.${P}-card`, {}, h(`div.${P}-row`, { role: "group", "aria-label": "Inhibitor type" }, ...inhBtns), iR.el),
      h(`div.${P}-row`, {}, assayBtn, assayEl)));
  root.append(wrap);

  const graph = dprCanvas(graphHost, { aspect: 0.6, minH: 200, maxH: 400, label: "Graph of reaction rate", draw: drawGraph }, cleanups);
  function drawGraph(g, w, hh) {
    const muted = cssVar(wrap, "--muted", "#666"), line = cssVar(wrap, "--line", "#ccc"), text = cssVar(wrap, "--text", "#111"), accent = cssVar(wrap, "--accent", "#2563eb");
    const L = 40, R = 10, T = 12, B = 34, W = w - L - R, H = hh - T - B, e = enzymeById(S.enzyme);
    const xmax = { S: 50, T: 80, pH: 14 }[S.graph], xlab = { S: "[S] (mmol/L)", T: "temperature (°C)", pH: "pH" }[S.graph];
    const X = (x) => L + (x / xmax) * W, Y = (v) => T + (1 - v / 110) * H;
    const I = S.inhibitor === "none" ? 0 : S.I;
    const f = (x, inh = S.inhibitor) => rate({ enzyme: S.enzyme, T: S.graph === "T" ? x : S.T, pH: S.graph === "pH" ? x : S.pH, S: S.graph === "S" ? x : sub(), I: inh === "none" ? 0 : I, inhibitor: inh });
    g.clearRect(0, 0, w, hh);
    g.strokeStyle = line; g.lineWidth = 1; g.fillStyle = muted; g.font = "10px system-ui,sans-serif"; g.textAlign = "right"; g.textBaseline = "middle";
    for (let v = 0; v <= 100; v += 25) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(L + W, Y(v)); g.stroke(); g.fillText(String(v), L - 4, Y(v)); }
    g.textAlign = "center"; g.textBaseline = "top";
    const stepX = { S: 10, T: 10, pH: 2 }[S.graph];
    for (let x = 0; x <= xmax; x += stepX) { g.beginPath(); g.moveTo(X(x), T); g.lineTo(X(x), T + H); g.stroke(); g.fillText(String(x), X(x), T + H + 4); }
    g.fillText(xlab, L + W / 2, T + H + 18);
    g.save(); g.translate(10, T + H / 2); g.rotate(-Math.PI / 2); g.textBaseline = "middle"; g.fillText("rate", 0, 0); g.restore();
    const plot = (inh, dash, col, lw) => {
      g.setLineDash(dash); g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (let i = 0; i <= 200; i++) { const x = (xmax * i) / 200, y = Y(f(x, inh).v); i ? g.lineTo(X(x), y) : g.moveTo(X(x), y); }
      g.stroke(); g.setLineDash([]);
    };
    if (S.inhibitor !== "none" && I > 0) plot("none", [5, 4], muted, 1.5);
    plot(S.inhibitor, [], accent, 2.5);
    const c = cur();
    if (S.graph === "S") {
      g.setLineDash([2, 4]); g.strokeStyle = text; g.lineWidth = 1;
      g.beginPath(); g.moveTo(L, Y(c.vmaxApp)); g.lineTo(L + W, Y(c.vmaxApp)); g.stroke();
      if (c.kmApp <= xmax) { g.beginPath(); g.moveTo(X(c.kmApp), Y(0)); g.lineTo(X(c.kmApp), Y(c.vmaxApp / 2)); g.lineTo(L, Y(c.vmaxApp / 2)); g.stroke(); }
      g.setLineDash([]); g.fillStyle = text; g.textAlign = "right"; g.textBaseline = "bottom";
      g.fillText(`Vmax ≈ ${c.vmaxApp.toFixed(0)}`, L + W - 2, Y(c.vmaxApp) - 2);
      if (c.kmApp <= xmax) { g.textAlign = "left"; g.textBaseline = "top"; g.fillText(`Km = ${c.kmApp.toFixed(1)}`, X(c.kmApp) + 3, Y(0) - 14); }
    }
    const xc = { S: Math.min(sub(), xmax), T: S.T, pH: S.pH }[S.graph];
    g.fillStyle = text; g.beginPath(); g.arc(X(xc), Y(S.graph === "S" && sub() > xmax ? f(xmax).v : c.v), 5, 0, 7); g.fill();
    if (S.graph === "S" && sub() > xmax) { g.textAlign = "right"; g.textBaseline = "bottom"; g.fillText(`→ ${sub()} mmol/L`, L + W - 2, Y(c.v) - 6); }
    g.textAlign = "left"; g.textBaseline = "top"; g.fillStyle = muted;
    if (S.inhibitor !== "none" && I > 0) g.fillText("dashed: no inhibitor", L + 4, T + 2);
    else g.fillText(e.name, L + 4, T + 2);
  }

  function drawMol() {
    const c = cur(), e = enzymeById(S.enzyme), I = S.inhibitor === "none" ? 0 : S.I;
    const occ = sub() / (c.kmApp + sub() || 1), denat = S.T > e.Topt && c.fT < 0.3, bent = c.fpH < 0.3;
    const n = 6, inhFrac = I > 0 ? (S.inhibitor === "competitive" ? (I / e.Ki) / (1 + I / e.Ki + sub() / e.Km) : (I / e.Ki) / (1 + I / e.Ki)) : 0;
    const nOcc = Math.round(occ * n * (S.inhibitor === "competitive" ? 1 : 1)), nInh = Math.round(inhFrac * n);
    let s = "";
    for (let i = 0; i < n; i++) {
      const cx = 30 + i * 60, cy = 82;
      if (denat) {
        s += `<path d="M${cx - 22} ${cy} q8 -18 14 0 t14 0 t14 0" fill="none" stroke="#94a3b8" stroke-width="7" stroke-linecap="round"/>`;
        continue;
      }
      const dash = bent ? ` stroke-dasharray="4 3"` : "";
      // enzyme with a notch (active site) on top
      s += `<path d="M${cx - 24} ${cy + 22} L${cx - 24} ${cy - 18} L${cx - 9} ${cy - 18} L${cx - 9} ${cy - 6} L${cx + 9} ${cy - 6} L${cx + 9} ${cy - 18} L${cx + 24} ${cy - 18} L${cx + 24} ${cy + 22} Z" fill="#60a5fa" stroke="#1d4ed8" stroke-width="2"${dash}/>`;
      const compBlocked = S.inhibitor === "competitive" && i >= n - nInh;
      const ncBound = S.inhibitor === "noncompetitive" && i >= n - nInh;
      if (compBlocked) s += `<rect x="${cx - 8}" y="${cy - 18}" width="16" height="12" fill="#ef4444"/>`;
      else if (i < nOcc) s += `<rect x="${cx - 8}" y="${cy - 18}" width="16" height="12" fill="#22c55e"/>`;
      if (ncBound) s += `<circle cx="${cx + 24}" cy="${cy + 6}" r="7" fill="#ef4444"/>`;
    }
    const sub2 = Math.min(14, Math.round(sub() / 4) + (sub() > 0 ? 1 : 0));
    for (let i = 0; i < sub2; i++) s += `<rect x="${12 + ((i * 47) % 336)}" y="${14 + ((i * 13) % 26)}" width="12" height="10" rx="2" fill="#22c55e" opacity=".85"/>`;
    s += `<text x="352" y="146" text-anchor="end" font-size="11" fill="var(--muted)">${denat ? "denatured: active sites lost their shape" : bent ? "pH far from optimum: active site distorted" : "green = substrate, red = inhibitor"}</text>`;
    mol.innerHTML = s;
    mol.setAttribute("aria-label", `${n} enzyme molecules; about ${Math.round(occ * 100)}% of active sites hold substrate${denat ? "; enzymes are denatured" : ""}`);
  }

  let raf = 0, lastT = 0;
  function runAssay() {
    cancelAnimationFrame(raf);
    S.product = 0; S.assayT = 0;
    const v = cur().v;
    if (ctx.reducedMotion) { S.assayT = 60; S.product = v; S.running = false; render(); changed(); return; }
    S.running = true; lastT = 0;
    const frame = (t) => {
      if (!S.running) return;
      const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0; lastT = t;
      S.assayT = Math.min(60, S.assayT + dt * 12);   // 60 s of assay in 5 s
      S.product = (cur().v * S.assayT) / 60;          // µmol in that time (rate is per minute)
      renderAssay();
      if (S.assayT >= 60) { S.running = false; render(); changed(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }
  cleanups.push(() => { S.running = false; cancelAnimationFrame(raf); });
  function renderAssay() { assayEl.textContent = S.assayT > 0 ? `${S.assayT.toFixed(0)} s: ${S.product.toFixed(1)} µmol product made` : "Measures product made in one minute."; }

  function after() { S.assayT = 0; S.product = 0; S.running = false; cancelAnimationFrame(raf); render(); changed(); }
  function render() {
    const c = cur(), e = enzymeById(S.enzyme);
    enzSel.value = S.enzyme;
    tabs.forEach((b, i) => b.setAttribute("aria-pressed", String(["S", "T", "pH"][i] === S.graph)));
    inhBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["none", "competitive", "noncompetitive"][i] === S.inhibitor)));
    iR.inp.disabled = S.inhibitor === "none";
    rateEl.textContent = c.v.toFixed(1);
    barEl.style.width = `${clamp(c.v / e.Vmax, 0, 1) * 100}%`;
    dl.innerHTML = `<dt>Temperature factor</dt><dd>${(c.fT * 100).toFixed(0)}%</dd><dt>pH factor</dt><dd>${(c.fpH * 100).toFixed(0)}%</dd>`
      + `<dt>Vmax (now)</dt><dd>${c.vmaxApp.toFixed(1)}</dd><dt>Km (apparent)</dt><dd>${c.kmApp.toFixed(1)} mmol/L</dd><dt>Active sites busy</dt><dd>${((sub() / (c.kmApp + sub() || 1)) * 100).toFixed(0)}%</dd>`;
    renderAssay(); drawMol(); graph.draw();
  }
  render();
  return {
    destroy() { for (const f of cleanups.splice(0)) { try { f(); } catch { /* ok */ } } wrap.remove(); },
    state() {
      const c = cur(), e = enzymeById(S.enzyme), cap = c.vmaxApp;
      return { enzyme: S.enzyme, T: S.T, pH: S.pH, S: sub(), I: S.inhibitor === "none" ? 0 : S.I, inhibitor: S.inhibitor, v: c.v, vmax: e.Vmax, km: e.Km, Topt: e.Topt, pHopt: e.pHopt,
        vmaxApp: c.vmaxApp, kmApp: c.kmApp, fT: c.fT, fpH: c.fpH, satur: cap > 0 ? c.v / cap : 0, product: S.product, assayDone: S.assayT >= 60 };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r1 = (x) => Math.round(x * 10) / 10;
function quiz(r) {
  const makers = [
    () => {
      const Vmax = r.pick([50, 80, 100, 120]), Km = r.pick([2, 4, 5, 10]), S = r.pick([1, 2, 5, 10, 20, 30]), v = r1(mm(S, Vmax, Km));
      return { q: `An enzyme has $V_{max} = ${Vmax}$ µmol/min and $K_m = ${Km}$ mmol/L. Using $v = \\dfrac{V_{max}[S]}{K_m + [S]}$, find the rate when $[S] = ${S}$ mmol/L (1 d.p.).`, a: { kind: "num", value: v, tol: 0.1, unit: "µmol/min" }, unit: "µmol/min",
        hints: ["Substitute the numbers into the Michaelis–Menten equation.", `Denominator: ${Km} + ${S} = ${Km + S}.`],
        steps: [`v = ${Vmax} × ${S} ÷ (${Km} + ${S})`, `v = ${Vmax * S} ÷ ${Km + S} ≈ ${v} µmol/min.`], data: { Vmax, Km, S } };
    },
    () => {
      const Vmax = r.pick([40, 60, 90, 150]);
      return { q: `For an enzyme with $V_{max} = ${Vmax}$ µmol/min, what is the rate when the substrate concentration equals $K_m$?`, a: { kind: "num", value: Vmax / 2, unit: "µmol/min" }, unit: "µmol/min",
        hints: ["Put [S] = Km into v = Vmax[S]/(Km + [S]).", "The fraction becomes Km/(2Km)."],
        steps: ["v = Vmax × Km/(Km + Km) = Vmax/2.", `v = ${Vmax}/2 = ${Vmax / 2} µmol/min.`], data: { Vmax } };
    },
    () => {
      const comp = r.chance(0.5);
      const correct = comp ? "Km increases, Vmax stays the same" : "Vmax decreases, Km stays the same";
      return mc(r, { q: `What does a **${comp ? "competitive" : "non-competitive"}** inhibitor do to an enzyme's kinetics?`, correct,
        wrongs: ["Km increases, Vmax stays the same", "Vmax decreases, Km stays the same", "Both Km and Vmax increase", "Nothing: inhibitors only change the temperature optimum"],
        hints: [comp ? "It competes with substrate for the active site, so lots of substrate can outcompete it." : "It binds somewhere else and stops some enzyme molecules working at all.", "Vmax is the top speed; Km is the [S] for half that speed."],
        steps: [comp ? "More substrate is needed for half speed (higher apparent Km), but at very high [S] the full Vmax is still reached." : "Adding substrate cannot rescue enzyme molecules with inhibitor bound, so Vmax falls; Km is unchanged.", correct + "."], data: { comp } });
    },
    () => {
      const Vmax = r.pick([60, 80, 100, 120]), k = r.pick([1, 2, 3]), ans = r1(Vmax / (1 + k));
      return { q: `A non-competitive inhibitor is added at $[I] = ${k} K_i$. If $V_{max}$ was ${Vmax} µmol/min, what is the new $V_{max}$? Use $V_{max}' = \\dfrac{V_{max}}{1 + [I]/K_i}$.`, a: { kind: "num", value: ans, tol: 0.1, unit: "µmol/min" }, unit: "µmol/min",
        hints: [`[I]/Ki = ${k}.`, `Divide ${Vmax} by ${1 + k}.`],
        steps: [`Vmax' = ${Vmax} ÷ (1 + ${k}) = ${ans} µmol/min.`], data: { Vmax, k } };
    },
    () => {
      const correct = "The enzyme denatures: its active site loses its shape";
      return mc(r, { q: "A typical human enzyme works fastest near 37 °C. Why does its rate fall sharply above about 45 °C?", correct,
        wrongs: ["The substrate molecules move too slowly", "The enzyme is used up in the reaction", "The pH of the solution drops to zero", "The active site gets bigger and holds more substrate"],
        hints: ["Enzymes are proteins held in shape by weak bonds.", "Heat makes the protein vibrate until those bonds break."],
        steps: ["High temperature breaks the bonds that hold the protein's 3-D shape.", "The active site no longer fits the substrate, so the rate collapses."], data: {} });
    },
    () => {
      const correct = "About pH 2";
      return mc(r, { q: "Pepsin digests proteins in the stomach. At about which pH does it work best?", correct, wrongs: ["About pH 7", "About pH 9", "About pH 12", "About pH 5.5"],
        hints: ["The stomach contains hydrochloric acid.", "Enzymes are adapted to where they work."],
        steps: ["Stomach contents are strongly acidic.", "Pepsin's optimum is around pH 2."], data: {} });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Enzyme activity lab", area: "science", category: "life",
  grades: ["9", "10", "11", "12", "college"], icon: "🧬",
  desc: "Change temperature, pH, substrate and inhibitors and see how an enzyme's reaction rate and Michaelis–Menten curve respond.",
  topics: ["enzymes", "enzyme", "michaelis-menten", "active site", "denaturation", "inhibitors", "inhibition", "catalysts", "biochemistry", "proteins", "digestion", "metabolism"],
  lesson: `# What to try
Start with the typical human enzyme. Slide the temperature up from cold and watch the rate climb, peak near 37 °C, then crash. Do the same with pH. Switch the graph to **Rate vs [S]** and raise the substrate: the curve rises steeply, then levels off. Add a **competitive** inhibitor and see the curve stretch sideways; switch to **non-competitive** and see it squash down. Then try **pepsin**, which works in stomach acid.

# The science
An **enzyme** is a protein catalyst. The substrate fits into its **active site**, reacts, and leaves as product, freeing the enzyme to work again.

**Substrate**: at low [S] the rate is nearly proportional to [S]; at high [S] every active site is busy and the rate approaches the maximum $V_{max}$. The **Michaelis–Menten** equation captures this: $v = \\dfrac{V_{max}[S]}{K_m + [S]}$. $K_m$ is the substrate concentration that gives half the maximum rate, so a small $K_m$ means the enzyme grabs substrate easily.

**Temperature**: warming speeds up collisions, so the rate rises, but above the optimum the protein's shape breaks down (**denaturation**) and the rate falls steeply. Real denaturation is usually permanent; here the slider simply shows the rate at each temperature.

**pH** changes the charges in the active site. Each enzyme has an optimum: about 7 for many cell enzymes, about 2 for **pepsin**.

**Inhibitors**: a competitive inhibitor looks like the substrate and blocks the active site, so the apparent $K_m$ rises but enough substrate still reaches $V_{max}$. A non-competitive inhibitor binds elsewhere and switches enzyme molecules off, lowering $V_{max}$. The curves are a teaching model, not measurements of a particular enzyme.`,
  mount,
  challenges: [
    { text: "Get the **typical enzyme** working at **90% or more** of its full speed.", check: (s) => s.enzyme === "generic" && s.v >= 0.9 * s.vmax, hint: "Set 37 °C and pH 7, then raise [S] to at least 20 mmol/L (ten times Km)." },
    { text: "With no inhibitor, set **[S] equal to Km** so the rate is half of the current Vmax.", check: (s) => s.inhibitor === "none" && s.S === s.km, hint: "Km is 2 mmol/L. Read the dashed guide lines on the Rate vs [S] graph." },
    { text: "**Denature** the enzyme: heat it until its rate drops below 10% of the best.", check: (s) => s.T > s.Topt && s.fT < 0.1, hint: "Go well above 37 °C; past about 52 °C the temperature factor falls under 10%." },
    { text: "Switch to **pepsin** and find the pH where it works at 90% or more of its best.", check: (s) => s.enzyme === "pepsin" && s.fpH >= 0.9, hint: "Pepsin works in the stomach. Try pH values near 2." },
    { text: "Add a **competitive** inhibitor (at least 2 µmol/L), then beat it with substrate until the rate is **90%** of the current Vmax.", check: (s) => s.inhibitor === "competitive" && s.I >= 2 && s.satur >= 0.9, hint: "The apparent Km is now bigger, so push [S] to 75 mmol/L or more." },
    { text: "Show that substrate **can't** rescue a **non-competitive** inhibitor: [I] ≥ 1 µmol/L and [S] ≥ 100 mmol/L.", check: (s) => s.inhibitor === "noncompetitive" && s.I >= 1 && s.S >= 100, hint: "Pick non-competitive, then max out [S]. The rate stays stuck at the lowered Vmax." },
  ],
  quiz,
};
