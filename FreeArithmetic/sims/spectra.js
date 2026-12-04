// FreeArithmetic sim: emission & absorption spectra, Bohr model of hydrogen and flame tests.
// Pure model exported for tests; DOM only inside mount().
// Hydrogen lines from the Rydberg formula 1/λ = R (1/n₁² − 1/n₂²), R = 1.097 × 10⁷ m⁻¹; photon energy E = hc/λ.

/* ------------------------------------------------------------------ model */
const RYD = 1.097e7, HPL = 6.626e-34, CL = 2.998e8, EV = 1.602e-19;
const lambdaNm = (n1, n2) => 1e9 / (RYD * (1 / (n1 * n1) - 1 / (n2 * n2))); // n2 > n1
const photonJ = (nm) => (HPL * CL) / (nm * 1e-9);
const photonEV = (nm) => photonJ(nm) / EV;
const levelEV = (n) => -13.6 / (n * n);
const transitionEV = (n1, n2) => 13.6 * (1 / (n1 * n1) - 1 / (n2 * n2));
const SERIES = { 1: "Lyman", 2: "Balmer", 3: "Paschen", 4: "Brackett", 5: "Pfund" };
const seriesName = (n1) => SERIES[n1] || "";
const region = (nm) => (nm < 380 ? "ultraviolet" : nm > 750 ? "infrared" : "visible");
function colourName(nm) {
  if (nm < 380) return "ultraviolet";
  if (nm < 450) return "violet";
  if (nm < 495) return "blue";
  if (nm < 570) return "green";
  if (nm < 590) return "yellow";
  if (nm < 620) return "orange";
  if (nm <= 750) return "red";
  return "infrared";
}
// Approximate display colour for a visible wavelength, as [r, g, b] 0..255.
function wavelengthRGB(nm) {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = (440 - nm) / 60; b = 1; }
  else if (nm < 490 && nm >= 440) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510 && nm >= 490) { g = 1; b = (510 - nm) / 20; }
  else if (nm < 580 && nm >= 510) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645 && nm >= 580) { r = 1; g = (645 - nm) / 65; }
  else if (nm <= 750 && nm >= 645) { r = 1; }
  let f = 1;
  if (nm >= 380 && nm < 420) f = 0.3 + (0.7 * (nm - 380)) / 40; else if (nm > 700 && nm <= 750) f = 0.3 + (0.7 * (750 - nm)) / 50;
  return [r, g, b].map((v) => Math.round(255 * Math.pow(v * f, 0.8)));
}
const BALMER = [3, 4, 5, 6].map((n2) => ({ n2, nm: lambdaNm(2, n2) }));
// Flame-test colours (only well-established ones).
const FLAMES = [
  { id: "li", name: "Lithium", colour: "crimson red", css: "#dc143c" },
  { id: "na", name: "Sodium", colour: "bright yellow-orange", css: "#ffb000" },
  { id: "k", name: "Potassium", colour: "lilac (pale purple)", css: "#c8a2c8" },
  { id: "cu", name: "Copper", colour: "blue-green", css: "#14b8a6" },
  { id: "sr", name: "Strontium", colour: "red", css: "#ef1b1b" },
  { id: "ca", name: "Calcium", colour: "orange-red", css: "#ff5a1f" },
];
// Strong visible lines (nm) of gases used in the mystery-tube challenge.
const GASES = [
  { id: "h", name: "Hydrogen", lines: [410.2, 434.0, 486.1, 656.3] },
  { id: "he", name: "Helium", lines: [447.1, 471.3, 492.2, 501.6, 587.6, 667.8] },
  { id: "na", name: "Sodium vapour", lines: [589.0, 589.6] },
  { id: "hg", name: "Mercury vapour", lines: [404.7, 435.8, 546.1, 577.0, 579.1] },
  { id: "ne", name: "Neon", lines: [585.2, 614.3, 640.2, 650.7, 703.2] },
];
export const model = { RYD, HPL, CL, EV, lambdaNm, photonJ, photonEV, levelEV, transitionEV, seriesName, region, colourName, wavelengthRGB, BALMER, FLAMES, GASES };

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
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "spectra", P = "sim-spectra";
const NMAX = 6;
const rgbStr = (c) => `rgb(${c.join(",")})`;
const CSS = `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:860px){.${P}{grid-template-columns:minmax(0,1.3fr) minmax(260px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;min-width:0;padding:10px;display:flex;flex-direction:column;gap:8px}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0;display:flex;flex-direction:column;gap:6px}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.2em;font-weight:700}
.${P} svg{display:block;width:100%}
.${P}-atom svg{max-height:300px}
.${P}-strip{border-radius:6px;overflow:hidden;border:1px solid var(--line)}
.${P}-strip svg{height:44px}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P}-chips{display:flex;flex-wrap:wrap;gap:4px;font-size:.8em}
.${P}-chip{padding:2px 8px;border-radius:999px;border:1px solid var(--line);background:var(--panel)}
.${P}-photon{stroke-dasharray:400;stroke-dashoffset:400;animation:${P}-go 0.9s ease-out forwards}
@keyframes ${P}-go{to{stroke-dashoffset:0}}
.${P}[data-still="1"] .${P}-photon{animation:none;stroke-dashoffset:0}
.${P}-flame{animation:${P}-flick 0.35s ease-in-out infinite alternate;transform-origin:50% 100%}
@keyframes ${P}-flick{from{transform:scaleY(1)}to{transform:scaleY(1.06)}}
.${P}[data-still="1"] .${P}-flame{animation:none}
.${P}-fb{font-weight:600;min-height:1.4em}
`;

function stripSVG(lines, kind) {
  // lines: array of nm. kind: "emission" (bright lines on black) or "absorption" (dark lines on a rainbow)
  let s = `<svg viewBox="380 0 370 40" preserveAspectRatio="none" aria-hidden="true">`;
  if (kind === "absorption") {
    s += `<defs><linearGradient id="${P}-rb-${kind}" x1="380" x2="750" y1="0" y2="0" gradientUnits="userSpaceOnUse">`;
    for (let nm = 380; nm <= 750; nm += 10) s += `<stop offset="${(nm - 380) / 370}" stop-color="${rgbStr(wavelengthRGB(nm))}"/>`;
    s += `</linearGradient></defs><rect x="380" y="0" width="370" height="40" fill="url(#${P}-rb-${kind})"/>`;
    for (const nm of lines) if (nm >= 380 && nm <= 750) s += `<rect x="${nm - 0.9}" y="0" width="1.8" height="40" fill="#000"/>`;
  } else {
    s += `<rect x="380" y="0" width="370" height="40" fill="#05060a"/>`;
    for (const nm of lines) if (nm >= 380 && nm <= 750) s += `<rect x="${nm - 0.9}" y="0" width="1.8" height="40" fill="${rgbStr(wavelengthRGB(nm))}"/>`;
  }
  return s + "</svg>";
}
const scaleSVG = `<svg viewBox="380 0 370 14" preserveAspectRatio="none" aria-hidden="true">${[400, 450, 500, 550, 600, 650, 700].map((nm) => `<line x1="${nm}" x2="${nm}" y1="0" y2="4" stroke="var(--muted)" stroke-width="0.8"/>`).join("")}</svg>`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  let seedN = 7;
  const nextGas = (prev) => { let g; do { seedN = (seedN * 1103515245 + 12345) >>> 0; g = GASES[seedN % GASES.length].id; } while (g === prev); return g; };
  const S = { n: 1, emitted: [], absorbed: [], last: null, flame: null, flames: new Set(), mystery: nextGas(null), solved: 0, answered: false, feedback: "" };

  const NS = "http://www.w3.org/2000/svg";
  const atom = document.createElementNS(NS, "svg");
  atom.setAttribute("viewBox", "0 0 300 300"); atom.setAttribute("role", "img");
  const emStrip = h(`div.${P}-strip`), abStrip = h(`div.${P}-strip`), chips = h(`div.${P}-chips`);
  const levelBtns = Array.from({ length: NMAX }, (_, i) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => jump(i + 1) }, `n = ${i + 1}`));
  const stage = h(`div.${P}-stage`, {},
    h(`div.${P}-atom`, {}, atom),
    h(`div.${P}-row`, { role: "group", "aria-label": "Move the electron to energy level" }, h(`span.${P}-label`, {}, "Move electron to:"), ...levelBtns),
    h("div", {}, h(`div.${P}-label`, {}, "Emission spectrum (photons given out when the electron falls)"), emStrip),
    h("div", {}, h(`div.${P}-label`, {}, "Absorption spectrum (white light with photons taken in when the electron rises)"), abStrip),
    h("div", { html: scaleSVG }),
    h(`div.${P}-row`, { style: "justify-content:space-between;font-size:.75em;color:var(--muted)" }, h("span", {}, "380 nm"), h("span", {}, "visible light"), h("span", {}, "750 nm")),
    chips);
  const lastEl = h(`dl.${P}-read`, { "aria-live": "polite" });
  const clearBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.emitted = []; S.absorbed = []; S.last = null; S.n = 1; render(); changed(); } }, "Clear spectra");
  // flame tests
  const flameSel = h("select", { "aria-label": "Metal salt for flame test" }, ...FLAMES.map((f) => h("option", { value: f.id }, f.name + " salt")));
  const flameBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.flame = flameSel.value; S.flames.add(S.flame); render(); changed(); } }, "Hold in flame");
  const flameSvg = document.createElementNS(NS, "svg");
  flameSvg.setAttribute("viewBox", "0 0 120 110"); flameSvg.setAttribute("role", "img"); flameSvg.style.maxWidth = "160px";
  const flameTxt = h("div", { "aria-live": "polite" });
  // mystery gas
  const mStrip = h(`div.${P}-strip`);
  const guessBtns = GASES.map((g) => h(`button.${P}-btn`, { type: "button", onclick: () => guess(g.id) }, g.name));
  const fb = h(`div.${P}-fb`, { "aria-live": "polite" });
  const newBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.mystery = nextGas(S.mystery); S.answered = false; S.feedback = ""; render(); } }, "New mystery tube");
  const wrap = h(`div.${P}`, { "data-still": ctx.reducedMotion ? "1" : "0" },
    stage,
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-big`, {}, "Last photon"), lastEl, h(`div.${P}-row`, {}, clearBtn)),
      h(`div.${P}-card`, {}, h(`div.${P}-big`, {}, "Flame tests"), h(`div.${P}-row`, {}, flameSel, flameBtn), h(`div.${P}-row`, { style: "flex-wrap:nowrap;gap:10px" }, flameSvg, flameTxt)),
      h(`div.${P}-card`, {}, h(`div.${P}-big`, {}, "Mystery gas"), h(`div.${P}-label`, {}, "Compare this tube's emission lines with the gases below."), mStrip, h(`div.${P}-row`, {}, ...guessBtns), fb, h(`div.${P}-row`, {}, newBtn))));
  root.append(wrap);

  function jump(k) {
    if (k === S.n) return;
    const lo = Math.min(k, S.n), hi = Math.max(k, S.n), nm = lambdaNm(lo, hi);
    const rec = { from: S.n, to: k, lower: lo, upper: hi, nm, ev: transitionEV(lo, hi), kind: k < S.n ? "emit" : "absorb" };
    (rec.kind === "emit" ? S.emitted : S.absorbed).push(rec);
    S.last = rec; S.n = k;
    if (ctx.say && region(nm) === "visible" && rec.kind === "emit") { /* silent: colour shown visually and in text */ }
    render(); changed();
  }
  function guess(id) {
    if (S.answered) return;
    const g = GASES.find((x) => x.id === S.mystery);
    if (id === S.mystery) { S.solved++; S.answered = true; S.feedback = `Correct! It is ${g.name.toLowerCase()}. Every line matches.`; }
    else S.feedback = `Not quite: compare the line positions again. ${GASES.find((x) => x.id === id).name} has lines that are missing here.`;
    render(); changed();
  }
  const R = (n) => 18 + n * 21; // orbit radius (not to scale)
  function drawAtom() {
    let s = `<circle cx="150" cy="150" r="9" fill="#ef4444"/><text x="150" y="154" text-anchor="middle" font-size="10" fill="#fff">p⁺</text>`;
    for (let n = 1; n <= NMAX; n++) s += `<circle cx="150" cy="150" r="${R(n)}" fill="none" stroke="var(--line)" stroke-width="1.5"/><text x="${150 + R(n) * 0.71 + 2}" y="${150 - R(n) * 0.71 - 2}" font-size="10" fill="var(--muted)">${n}</text>`;
    const ang = -Math.PI / 5, ex = 150 + R(S.n) * Math.cos(ang), ey = 150 + R(S.n) * Math.sin(ang);
    if (S.last) {
      const l = S.last, vis = region(l.nm) === "visible", col = vis ? rgbStr(wavelengthRGB(l.nm)) : "var(--muted)";
      let d = "";
      const x0 = l.kind === "emit" ? ex : 6, y0 = l.kind === "emit" ? ey : 290, x1 = l.kind === "emit" ? 294 : ex, y1 = l.kind === "emit" ? 290 : ey;
      const steps = 40, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let i = 0; i <= steps; i++) { const t = i / steps, w = Math.sin(t * Math.PI * 12) * 5; d += `${i ? "L" : "M"}${(x0 + dx * t + nx * w).toFixed(1)} ${(y0 + dy * t + ny * w).toFixed(1)} `; }
      s += `<path class="${P}-photon" d="${d}" fill="none" stroke="${col}" stroke-width="2.5"${vis ? "" : ` stroke-dasharray="3 3"`}/>`;
    }
    s += `<circle cx="${ex}" cy="${ey}" r="7" fill="#3b82f6" stroke="#fff" stroke-width="1.5"/>`;
    s += `<text x="8" y="16" font-size="11" fill="var(--muted)">Hydrogen (Bohr model, not to scale)</text><text x="8" y="30" font-size="11" fill="var(--muted)">E${"ₙ"} = −13.6 eV / n²: n = ${S.n} is ${levelEV(S.n).toFixed(2)} eV</text>`;
    atom.innerHTML = s;
    atom.setAttribute("aria-label", `Hydrogen atom with its electron in level n = ${S.n}`);
  }
  function render() {
    levelBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i + 1 === S.n)));
    drawAtom();
    emStrip.innerHTML = stripSVG(S.emitted.map((e) => e.nm), "emission");
    abStrip.innerHTML = stripSVG(S.absorbed.map((e) => e.nm), "absorption");
    const inv = [...S.emitted, ...S.absorbed].filter((e) => region(e.nm) !== "visible");
    const uniq = [...new Map(inv.map((e) => [`${e.upper}-${e.lower}`, e])).values()];
    chips.innerHTML = uniq.length ? `<span class="${P}-label">Invisible lines:</span>` + uniq.map((e) => `<span class="${P}-chip">${e.upper}↔${e.lower}: ${e.nm.toFixed(0)} nm (${region(e.nm)}, ${seriesName(e.lower)})</span>`).join("") : "";
    const l = S.last;
    lastEl.innerHTML = l
      ? `<dt>Jump</dt><dd>n = ${l.from} → ${l.to} (${l.kind === "emit" ? "emitted" : "absorbed"})</dd><dt>Wavelength</dt><dd>${l.nm.toFixed(1)} nm</dd><dt>Colour</dt><dd>${colourName(l.nm)}${region(l.nm) === "visible" ? "" : " (invisible)"}</dd>`
        + `<dt>Energy</dt><dd>${l.ev.toFixed(2)} eV = ${photonJ(l.nm).toExponential(2).replace("e-", " × 10⁻").replace(/(\d+)$/, (m) => m.split("").map((c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[c]).join(""))} J</dd><dt>Series</dt><dd>${seriesName(l.lower)} (ends or starts at n = ${l.lower})</dd>`
      : `<dt>Tip</dt><dd>Lift the electron to n = 3, then drop it to n = 2.</dd>`;
    const f = FLAMES.find((x) => x.id === S.flame);
    const fc = f ? f.css : "#3b82f6";
    flameSvg.innerHTML = `<rect x="44" y="96" width="32" height="12" rx="3" fill="var(--muted)"/><path class="${P}-flame" d="M60 8 C80 40 88 58 80 80 C76 92 66 96 60 96 C54 96 44 92 40 80 C32 58 40 40 60 8 Z" fill="${fc}" opacity="${f ? 0.9 : 0.5}"/><path d="M60 50 C68 66 70 76 66 86 C64 90 62 92 60 92 C58 92 56 90 54 86 C50 76 52 66 60 50 Z" fill="${f ? "#fff7" : "#93c5fd"}"/>`;
    flameSvg.setAttribute("aria-label", f ? `Flame coloured ${f.colour}` : "Plain blue Bunsen flame");
    flameTxt.innerHTML = f ? `<b>${f.name}</b> gives a <b>${f.colour}</b> flame.<div class="${P}-label">Tested ${S.flames.size} of ${FLAMES.length} metals</div>` : `Pick a metal salt and hold it in the flame.`;
    mStrip.innerHTML = stripSVG(GASES.find((g) => g.id === S.mystery).lines, "emission");
    guessBtns.forEach((b) => (b.disabled = S.answered));
    fb.textContent = S.feedback || `Identified so far: ${S.solved}`;
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const balmer = new Set(S.emitted.filter((e) => e.lower === 2).map((e) => e.upper));
      return { n: S.n, emitted: S.emitted.map((e) => ({ upper: e.upper, lower: e.lower, nm: e.nm })), absorbed: S.absorbed.map((e) => ({ upper: e.upper, lower: e.lower, nm: e.nm })),
        balmerFound: balmer.size, redLine: balmer.has(3), lyman: S.emitted.some((e) => e.lower === 1), absorbedFrom2: S.absorbed.some((e) => e.lower === 2),
        flame: S.flame, flamesTested: S.flames.size, mysterySolved: S.solved, lastNm: S.last ? S.last.nm : null };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r1 = (x) => Math.round(x * 10) / 10;
function quiz(r) {
  const makers = [
    () => {
      const n1 = r.pick([1, 2, 2, 3]), n2 = n1 + r.int(1, 3), nm = lambdaNm(n1, n2);
      return { q: `Use $\\dfrac{1}{\\lambda} = R\\left(\\dfrac{1}{n_1^2} - \\dfrac{1}{n_2^2}\\right)$ with $R = 1.097 \\times 10^{7}\\ \\text{m}^{-1}$ to find the wavelength (in nm) of the photon emitted when a hydrogen electron falls from $n = ${n2}$ to $n = ${n1}$.`,
        a: { kind: "num", value: r1(nm), tol: 1, unit: "nm" }, unit: "nm",
        hints: [`1/${n1}² − 1/${n2}² = ${(1 / (n1 * n1) - 1 / (n2 * n2)).toFixed(5)}.`, "Multiply by R to get 1/λ in m⁻¹, take the reciprocal, then convert metres to nanometres (× 10⁹)."],
        steps: [`1/λ = 1.097 × 10⁷ × ${(1 / (n1 * n1) - 1 / (n2 * n2)).toFixed(5)} = ${(RYD * (1 / (n1 * n1) - 1 / (n2 * n2))).toExponential(4)} m⁻¹.`, `λ = ${(nm * 1e-9).toExponential(4)} m ≈ ${r1(nm)} nm (${region(nm)}).`], data: { n1, n2 } };
    },
    () => {
      const nm = r.pick([410, 434, 486, 589, 656, 700]), ev = Math.round(photonEV(nm) * 100) / 100;
      return { q: `What is the energy, in electronvolts, of a photon of wavelength ${nm} nm? Use $E = \\dfrac{hc}{\\lambda}$, $h = 6.626 \\times 10^{-34}$ J·s, $c = 2.998 \\times 10^{8}$ m/s and 1 eV = $1.602 \\times 10^{-19}$ J.`,
        a: { kind: "num", value: ev, tol: 0.02, unit: "eV" }, unit: "eV",
        hints: [`Convert ${nm} nm to metres: ${nm} × 10⁻⁹ m.`, "Divide the energy in joules by 1.602 × 10⁻¹⁹ to get eV."],
        steps: [`E = (6.626 × 10⁻³⁴ × 2.998 × 10⁸) ÷ (${nm} × 10⁻⁹) = ${photonJ(nm).toExponential(3)} J.`, `E = ${photonJ(nm).toExponential(3)} ÷ 1.602 × 10⁻¹⁹ ≈ ${ev} eV.`], data: { nm } };
    },
    () => {
      const opts = [3, 4, 5, 6].map((n) => `n = ${n} → n = 2`), correct = opts[0];
      return mc(r, { q: "Which hydrogen electron jump gives out the photon with the **longest wavelength**?", correct, wrongs: opts.slice(1),
        hints: ["Longer wavelength means lower photon energy.", "The smallest energy gap gives the longest wavelength."],
        steps: ["The 3 → 2 gap is the smallest of these.", "So it emits the lowest-energy, longest-wavelength photon: the red line at about 656 nm."], data: {} });
    },
    () => {
      const f = r.pick(FLAMES), others = FLAMES.filter((x) => x.colour !== f.colour && !(f.id === "sr" && x.id === "li") && !(f.id === "li" && x.id === "sr") && !(f.id === "ca" && x.id === "sr") && !(f.id === "sr" && x.id === "ca"));
      return mc(r, { q: `What colour flame does a **${f.name.toLowerCase()}** compound give in a flame test?`, correct: f.colour, wrongs: others.map((x) => x.colour),
        hints: ["Each metal ion emits its own set of wavelengths when heated.", "Think of street lights, fireworks or copper pans on a gas stove."],
        steps: [`${f.name} ions give a ${f.colour} flame.`], data: { id: f.id } });
    },
    () => {
      const correct = "Dark lines at the same wavelengths as the gas's bright emission lines";
      return mc(r, { q: "White light shines through cool hydrogen gas. What does its spectrum show?", correct,
        wrongs: ["Bright coloured lines on a black background", "A continuous rainbow with no gaps", "Dark lines at completely different wavelengths from its emission lines", "Only infrared light"],
        hints: ["The gas atoms can only take in photons that exactly match an energy gap.", "The same gaps produce the emission lines."],
        steps: ["Electrons absorb photons whose energies match the level gaps and jump up.", "Those wavelengths go missing, so dark lines appear exactly where the emission lines would be."], data: {} });
    },
    () => {
      const n = r.int(1, 4), ans = Math.round((13.6 / (n * n)) * 100) / 100;
      return { q: `In the Bohr model the energy of level $n$ is $E_n = -\\dfrac{13.6}{n^2}$ eV. How much energy (in eV) is needed to remove the electron completely from level $n = ${n}$?`, a: { kind: "num", value: ans, tol: 0.01, unit: "eV" }, unit: "eV",
        hints: ["Removing the electron means taking it to n = ∞, where E = 0.", `E${n === 1 ? "₁" : ""} = −13.6 / ${n * n}.`],
        steps: [`E = −13.6 / ${n}² = ${(-13.6 / (n * n)).toFixed(2)} eV.`, `Energy needed = 0 − (${(-13.6 / (n * n)).toFixed(2)}) = ${ans} eV.`], data: { n } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Spectra & flame tests", area: "science", category: "chemistry",
  grades: ["9", "10", "11", "12", "college"], icon: "🌈",
  desc: "Make hydrogen's electron jump between energy levels to create emission and absorption lines, run flame tests and identify mystery gases.",
  topics: ["spectra", "spectrum", "emission spectrum", "absorption spectrum", "bohr model", "energy levels", "flame test", "flame tests", "photons", "light", "electromagnetic spectrum", "rydberg", "wavelength", "atomic structure"],
  lesson: `# What to try
Lift the electron to a higher level, then let it fall. Each fall gives out one photon and adds a bright line to the **emission spectrum**; each rise takes in a photon and adds a dark line to the **absorption spectrum**. Find all four visible hydrogen lines, then look for invisible ultraviolet and infrared ones. Try the **flame tests**, then use the line patterns to identify mystery gases.

# The science
In the **Bohr model** an electron can only sit in certain energy levels, $E_n = -\\dfrac{13.6\\ \\text{eV}}{n^2}$. When it drops from a higher level to a lower one it emits a photon carrying exactly the energy difference; to rise it must absorb exactly that much. Photon energy and wavelength are linked by $E = \\dfrac{hc}{\\lambda}$, so big jumps give short wavelengths.

For hydrogen the wavelengths follow the **Rydberg formula** $\\dfrac{1}{\\lambda} = R\\left(\\dfrac{1}{n_1^2} - \\dfrac{1}{n_2^2}\\right)$ with $R = 1.097 \\times 10^{7}\\ \\text{m}^{-1}$. Falls to $n = 2$ (the **Balmer series**) give the visible lines at about 656 nm (red), 486 nm (blue-green), 434 nm and 410 nm (violet). Falls to $n = 1$ (Lyman) are ultraviolet; falls to $n = 3$ (Paschen) are infrared.

Every element has its own set of levels, so its line pattern works like a **fingerprint**. That is how astronomers know what distant stars are made of. In a **flame test** heat excites the metal ions and the strongest lines colour the flame: lithium crimson, sodium yellow-orange, potassium lilac, copper blue-green, strontium red and calcium orange-red.`,
  mount,
  challenges: [
    { text: "Make hydrogen's **red line** (656 nm).", check: (s) => s.redLine, hint: "Move the electron up to n = 3, then drop it to n = 2." },
    { text: "Find **all four visible** hydrogen lines.", check: (s) => s.balmerFound >= 4, hint: "They all end on n = 2: start each fall from n = 3, 4, 5 and 6." },
    { text: "Emit an **ultraviolet** photon.", check: (s) => s.lyman, hint: "Any fall that ends on n = 1 (the Lyman series) is ultraviolet." },
    { text: "Make an **absorption** line by lifting the electron up from n = 2.", check: (s) => s.absorbedFrom2, hint: "Put the electron on n = 2, then click a higher level." },
    { text: "Flame-test **4 different metals**.", check: (s) => s.flamesTested >= 4, hint: "Pick a salt, press Hold in flame, then choose another." },
    { text: "Identify **2 mystery gases** from their spectra.", check: (s) => s.mysterySolved >= 2, hint: "Match the positions of the bright lines. Sodium has a close yellow pair; hydrogen has a strong red line and three in the blue-violet." },
  ],
  quiz,
};
