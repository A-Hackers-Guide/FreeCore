// FreeArithmetic: Science, physical part (physical science, chemistry, physics, scientific method).
// Generator prefix "sp.", skill ids "sp-". Pure ES module, no DOM. See engine/contract.js (sections 2-5, 7).
// Exports: GENERATORS, SKILLS, VISUALS, ELEMENTS (all 118 elements), BANKS (conceptual question banks).
// All question text, lessons and explanations are original writing.
import { fmt, roundTo, gcd } from "../../engine/num.js";
import { dpDisplay, fixedTex } from "./more-util.js";

/* =============================================================== helpers */

const m = (x) => `$${x}$`;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const L = (level, arr) => arr[clamp(level | 0, 1, arr.length) - 1];
const num = (value, unit, tol) => { const a = { kind: "num", value }; if (unit) a.unit = unit; if (tol) a.tol = tol; return a; };
const r2 = (x) => roundTo(x, 2);
const r1 = (x) => roundTo(x, 1);
// Round to n significant figures (returns a number).
export function sig(x, n) {
  if (x === 0 || !Number.isFinite(x)) return x;
  const e = Math.floor(Math.log10(Math.abs(x)));
  const k = n - 1 - e;
  return k >= 0 ? roundTo(x, k) : Math.round(x / 10 ** -k) * 10 ** -k;
}
// Tolerance of one unit in the last kept significant figure.
const sigTol = (x, n) => (x === 0 ? 1e-9 : 10 ** (Math.floor(Math.log10(Math.abs(sig(x, n)))) - n + 1));
const deg = (d) => (d * Math.PI) / 180;
const rad2deg = (x) => (x * 180) / Math.PI;
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const u = (s) => `\\text{ ${s}}`; // unit inside maths

// Multiple choice from string labels (markup). Correct label appears exactly once.
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {}, fixed = false, ...extra }) {
  const seen = new Set([correct]);
  const pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  let opts = [correct, ...r.shuffle(pool).slice(0, n - 1)];
  r.shuffle(opts);
  if (Array.isArray(fixed)) opts.sort((a, b) => fixed.indexOf(a) - fixed.indexOf(b)); // keep a natural order
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct }, ...extra };
}
const P = (o) => o; // plain problem passthrough (readability)

/* ===================================================== periodic table data */

// "symbol name mass category" ; categories: am alkali metal, ae alkaline earth metal, tm transition metal,
// pt post-transition metal, md metalloid, nm reactive nonmetal, hl halogen, ng noble gas, ln lanthanide, ac actinide.
// Masses: standard atomic weights (conventional values); for elements with no stable isotope, the mass number
// of a long-lived isotope.
const ELEMENT_DATA = `H Hydrogen 1.008 nm|He Helium 4.0026 ng|Li Lithium 6.94 am|Be Beryllium 9.0122 ae|B Boron 10.81 md|C Carbon 12.011 nm|N Nitrogen 14.007 nm|O Oxygen 15.999 nm|F Fluorine 18.998 hl|Ne Neon 20.180 ng|Na Sodium 22.990 am|Mg Magnesium 24.305 ae|Al Aluminium 26.982 pt|Si Silicon 28.085 md|P Phosphorus 30.974 nm|S Sulfur 32.06 nm|Cl Chlorine 35.45 hl|Ar Argon 39.948 ng|K Potassium 39.098 am|Ca Calcium 40.078 ae|Sc Scandium 44.956 tm|Ti Titanium 47.867 tm|V Vanadium 50.942 tm|Cr Chromium 51.996 tm|Mn Manganese 54.938 tm|Fe Iron 55.845 tm|Co Cobalt 58.933 tm|Ni Nickel 58.693 tm|Cu Copper 63.546 tm|Zn Zinc 65.38 tm|Ga Gallium 69.723 pt|Ge Germanium 72.630 md|As Arsenic 74.922 md|Se Selenium 78.971 nm|Br Bromine 79.904 hl|Kr Krypton 83.798 ng|Rb Rubidium 85.468 am|Sr Strontium 87.62 ae|Y Yttrium 88.906 tm|Zr Zirconium 91.224 tm|Nb Niobium 92.906 tm|Mo Molybdenum 95.95 tm|Tc Technetium 98 tm|Ru Ruthenium 101.07 tm|Rh Rhodium 102.91 tm|Pd Palladium 106.42 tm|Ag Silver 107.87 tm|Cd Cadmium 112.41 tm|In Indium 114.82 pt|Sn Tin 118.71 pt|Sb Antimony 121.76 md|Te Tellurium 127.60 md|I Iodine 126.90 hl|Xe Xenon 131.29 ng|Cs Caesium 132.91 am|Ba Barium 137.33 ae|La Lanthanum 138.91 ln|Ce Cerium 140.12 ln|Pr Praseodymium 140.91 ln|Nd Neodymium 144.24 ln|Pm Promethium 145 ln|Sm Samarium 150.36 ln|Eu Europium 151.96 ln|Gd Gadolinium 157.25 ln|Tb Terbium 158.93 ln|Dy Dysprosium 162.50 ln|Ho Holmium 164.93 ln|Er Erbium 167.26 ln|Tm Thulium 168.93 ln|Yb Ytterbium 173.05 ln|Lu Lutetium 174.97 ln|Hf Hafnium 178.49 tm|Ta Tantalum 180.95 tm|W Tungsten 183.84 tm|Re Rhenium 186.21 tm|Os Osmium 190.23 tm|Ir Iridium 192.22 tm|Pt Platinum 195.08 tm|Au Gold 196.97 tm|Hg Mercury 200.59 tm|Tl Thallium 204.38 pt|Pb Lead 207.2 pt|Bi Bismuth 208.98 pt|Po Polonium 209 pt|At Astatine 210 hl|Rn Radon 222 ng|Fr Francium 223 am|Ra Radium 226 ae|Ac Actinium 227 ac|Th Thorium 232.04 ac|Pa Protactinium 231.04 ac|U Uranium 238.03 ac|Np Neptunium 237 ac|Pu Plutonium 244 ac|Am Americium 243 ac|Cm Curium 247 ac|Bk Berkelium 247 ac|Cf Californium 251 ac|Es Einsteinium 252 ac|Fm Fermium 257 ac|Md Mendelevium 258 ac|No Nobelium 259 ac|Lr Lawrencium 266 ac|Rf Rutherfordium 267 tm|Db Dubnium 268 tm|Sg Seaborgium 269 tm|Bh Bohrium 270 tm|Hs Hassium 269 tm|Mt Meitnerium 278 tm|Ds Darmstadtium 281 tm|Rg Roentgenium 282 tm|Cn Copernicium 285 tm|Nh Nihonium 286 pt|Fl Flerovium 289 pt|Mc Moscovium 290 pt|Lv Livermorium 293 pt|Ts Tennessine 294 hl|Og Oganesson 294 ng`;
const CAT_NAMES = { am: "alkali metal", ae: "alkaline earth metal", tm: "transition metal", pt: "post-transition metal", md: "metalloid",
  nm: "nonmetal", hl: "halogen", ng: "noble gas", ln: "lanthanide", ac: "actinide" };
const PERIOD_ENDS = [2, 10, 18, 36, 54, 86, 118];
function position(z) {
  const period = PERIOD_ENDS.findIndex((e) => z <= e) + 1;
  const start = period === 1 ? 1 : PERIOD_ENDS[period - 2] + 1;
  const off = z - start + 1;
  let group;
  if (period === 1) group = z === 1 ? 1 : 18;
  else if (period <= 3) group = off <= 2 ? off : off + 10;
  else if (period <= 5) group = off;
  else group = off <= 2 ? off : off <= 16 ? null : off - 14;
  const block = group == null ? "f" : (group <= 2 || z === 2) ? "s" : group <= 12 ? "d" : "p";
  return { period, group, block };
}
export const ELEMENTS = ELEMENT_DATA.split("|").map((row, i) => {
  const [sym, name, mass, c] = row.split(" ");
  return { z: i + 1, sym, name, mass: Number(mass), ...position(i + 1), cat: CAT_NAMES[c] };
});
const EL = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e]));
const isMetal = (e) => ["alkali metal", "alkaline earth metal", "transition metal", "post-transition metal", "lanthanide", "actinide"].includes(e.cat);
const metalClass = (e) => (e.cat === "metalloid" ? "metalloid" : isMetal(e) ? "metal" : "nonmetal");
const mass2 = (sym) => r2(EL[sym].mass); // masses used in calculations: rounded to 0.01

/* ===================================================== chemistry helpers */

// Parse a formula like "Ca(OH)2" or "C2H5OH" into { Ca: 1, O: 2, H: 2 }.
export function parseFormula(f) {
  let i = 0;
  function group() {
    const out = {};
    while (i < f.length && f[i] !== ")") {
      let part;
      if (f[i] === "(") { i++; part = group(); i++; }
      else { const mt = /^[A-Z][a-z]?/.exec(f.slice(i)); part = { [mt[0]]: 1 }; i += mt[0].length; }
      const nm = /^\d+/.exec(f.slice(i));
      const k = nm ? Number(nm[0]) : 1;
      if (nm) i += nm[0].length;
      for (const s in part) out[s] = (out[s] || 0) + part[s] * k;
    }
    return out;
  }
  return group();
}
const molarMass = (f) => { const c = parseFormula(f); let s = 0; for (const k in c) s += mass2(k) * c[k]; return r2(s); };
// TeX for a formula: "Ca(OH)2" -> \text{Ca(OH)}_{2}
const chem = (f) => ("\\text{" + f.replace(/(\d+)/g, "}_{$1}\\text{") + "}").replace(/\\text\{\}/g, "");
const ionTex = (f, q) => chem(f) + `^{${Math.abs(q) === 1 ? "" : Math.abs(q)}${q > 0 ? "+" : "-"}}`;
const coefTex = (c, f, showOne = false) => (c === 1 && !showOne ? "" : c + "\\,") + chem(f);
const sideTex = (side, coefs, hideIdx = -1) => side.map(([c, f], k) => (k === hideIdx ? "\\blank\\," + chem(f) : coefTex(coefs ? coefs[k] : c, f))).join(" + ");
const massList = (syms) => syms.map((s) => `${s} = ${mass2(s).toFixed(2)}`).join(", ");
const elemsOf = (...fs) => [...new Set(fs.flatMap((f) => Object.keys(parseFormula(f))))];

/* ================================================================ VISUALS */

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 12}" text-anchor="${o.anchor || "middle"}" fill="${o.fill || "var(--text)"}"${o.bold ? ' font-weight="bold"' : ""} font-family="system-ui,sans-serif">${esc(s)}</text>`;
const svg = (w, h, body, label = "diagram") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px" role="img" aria-label="${esc(label)}">${body}</svg>`;
const arrowHead = (x, y, ang, col, s = 8) => {
  const a1 = ang + 2.6, a2 = ang - 2.6;
  return `<polygon points="${x},${y} ${x + s * Math.cos(a1)},${y + s * Math.sin(a1)} ${x + s * Math.cos(a2)},${y + s * Math.sin(a2)}" fill="${col}"/>`;
};
const arrow = (x1, y1, x2, y2, col = "var(--accent)", w = 3) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="${w}"/>` + arrowHead(x2, y2, Math.atan2(y2 - y1, x2 - x1), col, 10);
// Tiny deterministic PRNG for particle layouts.
const lcg = (s) => () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);

const SHELL_CAP = [2, 8, 8, 18];
function vAtom(v) {
  const p = v.protons | 0, n = v.neutrons | 0, e = v.electrons | 0;
  const shells = [];
  let left = e;
  for (const c of SHELL_CAP) { if (left <= 0) break; shells.push(Math.min(c, left)); left -= c; }
  const R = 34 + shells.length * 26, W = 2 * R + 20, cx = W / 2, cy = W / 2;
  let b = `<circle cx="${cx}" cy="${cy}" r="26" fill="#f59e0b" fill-opacity="0.35" stroke="#f59e0b"/>`;
  b += T(cx, cy - 2, `${p} p+`, { size: 11, bold: true }) + T(cx, cy + 12, `${n} n`, { size: 11, bold: true });
  shells.forEach((k, si) => {
    const rr = 50 + si * 26;
    b += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="var(--line)" stroke-width="1.5"/>`;
    for (let j = 0; j < k; j++) {
      const a = (2 * Math.PI * j) / k - Math.PI / 2 + si * 0.3;
      b += `<circle cx="${(cx + rr * Math.cos(a)).toFixed(1)}" cy="${(cy + rr * Math.sin(a)).toFixed(1)}" r="5" fill="#3b82f6"/>`;
    }
  });
  if (v.sym) b += T(W - 14, 18, v.sym, { size: 16, bold: true, anchor: "end" });
  return svg(W, W, b, `Bohr model with ${p} protons, ${n} neutrons and ${e} electrons`);
}

function resistor(x, y, vertical, label) {
  const w = vertical ? 16 : 44, h = vertical ? 44 : 16;
  return `<rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>` +
    (vertical ? T(x + 14, y + 4, label, { anchor: "start", size: 12 }) : T(x, y - 14, label, { size: 12 }));
}
function battery(x, y, label) {
  return `<rect x="${x - 14}" y="${y - 10}" width="28" height="20" fill="var(--panel)" stroke="none"/>` +
    `<line x1="${x - 14}" y1="${y - 4}" x2="${x + 14}" y2="${y - 4}" stroke="var(--text)" stroke-width="3"/>` +
    `<line x1="${x - 8}" y1="${y + 4}" x2="${x + 8}" y2="${y + 4}" stroke="var(--text)" stroke-width="5"/>` +
    (label ? T(x - 22, y + 4, label, { anchor: "end", size: 12 }) : "");
}
function vCircuit(v) {
  const R = v.R || [], kind = v.kind || "series", ohm = (x) => `${x} Ω`, wire = 'stroke="var(--text)" stroke-width="2" fill="none"';
  const lab = v.labels || R.map((x) => ohm(x));
  let b = "";
  if (kind === "series") {
    const W = 120 + R.length * 70;
    b += `<rect x="60" y="30" width="${W - 100}" height="110" ${wire}/>`;
    b += battery(60, 85, v.V != null ? `${v.V} V` : "");
    R.forEach((x, i) => { b += resistor(110 + (i + 0.5) * ((W - 140) / R.length), 30, false, lab[i]); });
    return svg(W, 160, b, "series circuit");
  }
  if (kind === "parallel") {
    const W = 140 + R.length * 70;
    b += `<path d="M60 30 H${W - 40} M60 140 H${W - 40} M60 30 V140" ${wire}/>`;
    b += battery(60, 85, v.V != null ? `${v.V} V` : "");
    R.forEach((x, i) => {
      const bx = 130 + i * 70;
      b += `<line x1="${bx}" y1="30" x2="${bx}" y2="140" stroke="var(--text)" stroke-width="2"/>` + resistor(bx, 85, true, lab[i]);
    });
    return svg(W, 160, b, "parallel circuit");
  }
  // mixed: R[0] in series with (R[1] || R[2])
  b += `<path d="M60 30 H300 M60 150 H300 M60 30 V150 M220 30 V150 M300 30 V150" ${wire}/>`;
  b += battery(60, 90, v.V != null ? `${v.V} V` : "");
  b += resistor(140, 30, false, lab[0]) + resistor(220, 90, true, lab[1]) + resistor(300, 90, true, lab[2]);
  return svg(360, 170, b, "series-parallel circuit");
}

function vForces(v) {
  const fs = v.forces || [], max = Math.max(1, ...fs.map((f) => f.mag || 1));
  const cx = 160, cy = 110, half = 30;
  let b = `<rect x="${cx - half}" y="${cy - half}" width="${2 * half}" height="${2 * half}" rx="6" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
  b += T(cx, cy + 9, v.obj || "box", { size: v.obj ? 26 : 12 });
  const dirs = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] };
  const used = {};
  for (const f of fs) {
    const [dx, dy] = dirs[f.dir];
    const k = used[f.dir] = (used[f.dir] || 0) + 1;
    const len = 30 + 70 * ((f.mag || max) / max);
    const off = (k - 1) * 14 * (dx ? 1 : 1);
    const sx = cx + dx * half + (dy ? off - 0 : 0), sy = cy + dy * half + (dx ? off - 0 : 0);
    const ex = sx + dx * len, ey = sy + dy * len;
    const col = f.color || (dx ? "#ef4444" : "#3b82f6");
    b += arrow(sx, sy, ex, ey, col, 3);
    const label = f.label || `${f.mag} N`;
    if (dx) b += T(ex + dx * 6, ey + 4 + (k - 1) * 2, label, { anchor: dx > 0 ? "start" : "end", size: 12 });
    else b += T(ex + 8, ey + (dy > 0 ? 12 : -4), label, { anchor: "start", size: 12 });
  }
  if (v.ground) b += `<line x1="40" y1="${cy + half}" x2="280" y2="${cy + half}" stroke="var(--muted)" stroke-width="2" stroke-dasharray="4 3"/>`;
  return svg(320, 220, b, "force diagram");
}

function vWave(v) {
  const lam = v.lambda || 4, amp = v.amp || 2, cyc = v.cycles || 2, unit = v.unit || "cm";
  const W = 340, H = 180, x0 = 40, x1 = W - 20, y0 = H / 2, sx = (x1 - x0) / (lam * cyc), sy = 60 / amp;
  let b = `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}" stroke="var(--line)" stroke-width="1.5"/>`;
  b += `<line x1="${x0}" y1="${y0 - 70}" x2="${x0}" y2="${y0 + 70}" stroke="var(--line)" stroke-width="1.5"/>`;
  const step = lam / 2;
  for (let k = 0; k * step <= lam * cyc + 1e-9; k++) {
    const x = x0 + k * step * sx;
    b += `<line x1="${x}" y1="${y0 - 4}" x2="${x}" y2="${y0 + 4}" stroke="var(--muted)"/>` + T(x, y0 + 18, fmt(k * step), { size: 10, fill: "var(--muted)" });
  }
  for (const yv of [amp, -amp]) {
    const y = y0 - yv * sy;
    b += `<line x1="${x0 - 4}" y1="${y}" x2="${x1}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 4"/>` + T(x0 - 6, y + 4, fmt(yv), { size: 10, anchor: "end", fill: "var(--muted)" });
  }
  let d = "";
  for (let i = 0; i <= 240; i++) {
    const xv = (lam * cyc * i) / 240, x = x0 + xv * sx, y = y0 - amp * Math.sin((2 * Math.PI * xv) / lam) * sy;
    d += (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
  }
  b += `<path d="${d}" fill="none" stroke="var(--accent)" stroke-width="3"/>`;
  b += T(x1, y0 + 34, `distance (${unit})`, { size: 10, anchor: "end", fill: "var(--muted)" });
  if (v.marks) {
    const xa = x0 + (lam / 4) * sx, xb = x0 + (lam * 5 / 4) * sx, yt = y0 - 66;
    b += `<line x1="${xa}" y1="${yt}" x2="${xb}" y2="${yt}" stroke="#22c55e" stroke-width="2"/>` + T((xa + xb) / 2, yt - 4, "wavelength", { size: 10 });
    b += `<line x1="${xa}" y1="${y0}" x2="${xa}" y2="${y0 - amp * sy}" stroke="#ef4444" stroke-width="2"/>` + T(xa + 4, y0 - amp * sy / 2, "amplitude", { size: 10, anchor: "start" });
  }
  return svg(W, H, b, "transverse wave");
}

function vPtable(v) {
  const cs = 17, x0 = 6, y0 = 6;
  let b = "";
  for (const e of ELEMENTS) {
    let col, row;
    if (e.group == null) { row = e.period + 2.5; col = e.z - (e.period === 6 ? 57 : 89) + 3; }
    else { row = e.period - 1; col = e.group - 1; }
    const x = x0 + col * cs, y = y0 + row * cs, hi = e.z === v.z;
    b += `<rect x="${x}" y="${y}" width="${cs - 1}" height="${cs - 1}" rx="2" fill="${hi ? "var(--accent)" : "var(--panel)"}" stroke="var(--line)" stroke-width="0.6"/>`;
    if (v.symbols !== false || hi) b += T(x + cs / 2 - 0.5, y + cs / 2 + 2.5, e.sym, { size: hi ? 8 : 6.5, fill: hi ? "#fff" : "var(--muted)", bold: hi });
  }
  if (v.labels !== false) {
    for (let g = 1; g <= 18; g++) b += T(x0 + (g - 1) * cs + cs / 2, y0 + 7 * cs + 10, String(g), { size: 6, fill: "var(--muted)" });
  }
  return svg(x0 * 2 + 18 * cs, y0 + 10.5 * cs + 6, b, "periodic table with one element highlighted");
}

function vRamp(v) {
  const W = 320, H = 180, x0 = 30, y0 = 150, x1 = 280, h = clamp(110 * ((v.height || 1) / Math.max(v.height || 1, (v.length || 3) * 0.6)), 30, 110);
  let b = `<polygon points="${x0},${y0} ${x1},${y0} ${x1},${y0 - h}" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
  b += `<rect x="${x1 - 10}" y="${y0 - 10}" width="10" height="10" fill="none" stroke="var(--muted)"/>`;
  const unit = v.unit || "m";
  b += T((x0 + x1) / 2 - 12, y0 - h / 2 - 10, `length ${v.length} ${unit}`, { size: 12 });
  b += T(x1 + 6, y0 - h / 2, `${v.height} ${unit}`, { size: 12, anchor: "start" });
  const ang = Math.atan2(-h, x1 - x0), bx = x0 + (x1 - x0) * 0.45, by = y0 - h * 0.45;
  b += `<g transform="translate(${bx},${by}) rotate(${(ang * 180) / Math.PI})"><rect x="-14" y="-24" width="28" height="24" fill="#f59e0b" stroke="var(--text)"/></g>`;
  if (v.load) b += T(bx - 8, by - 34, v.load, { size: 12 });
  return svg(W, H, b, "ramp (inclined plane)");
}

function vLever(v) {
  const W = 340, H = 170, ea = v.effortArm || 2, la = v.loadArm || 1, tot = ea + la, x0 = 30, x1 = 310;
  const fx = x0 + ((x1 - x0) * la) / tot, y = 100, unit = v.unit || "m";
  let b = `<rect x="${x0}" y="${y - 5}" width="${x1 - x0}" height="10" rx="3" fill="#a16207"/>`;
  b += `<polygon points="${fx},${y + 5} ${fx - 16},${y + 40} ${fx + 16},${y + 40}" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
  b += `<rect x="${x0}" y="${y - 37}" width="32" height="32" fill="#3b82f6" fill-opacity="0.8" stroke="var(--text)"/>`;
  if (v.load) b += T(x0 + 16, y - 44, v.load, { size: 12 });
  b += arrow(x1 - 4, y - 60, x1 - 4, y - 8, "#ef4444", 3);
  if (v.effort) b += T(x1 - 10, y - 64, v.effort, { size: 12, anchor: "end" });
  const dy = y + 56;
  b += `<line x1="${x0 + 16}" y1="${dy}" x2="${fx}" y2="${dy}" stroke="var(--muted)"/>` + T((x0 + 16 + fx) / 2, dy + 14, `${la} ${unit}`, { size: 12 });
  b += `<line x1="${fx}" y1="${dy}" x2="${x1 - 4}" y2="${dy}" stroke="var(--muted)"/>` + T((fx + x1) / 2, dy + 14, `${ea} ${unit}`, { size: 12 });
  return svg(W, H, b, "lever with fulcrum");
}

function vBeaker(v) {
  const levels = v.levels || [v.level || 0], max = v.max || 100, step = v.step || 10, unit = v.unit || "mL";
  const W = 30 + levels.length * 120, H = 220;
  let b = "";
  levels.forEach((lev, i) => {
    const x = 50 + i * 120, top = 20, bot = 190, w = 54, sy = (bot - top) / max;
    b += `<rect x="${x}" y="${bot - lev * sy}" width="${w}" height="${lev * sy}" fill="#38bdf8" fill-opacity="0.55"/>`;
    if (v.object && i === levels.length - 1) b += `<circle cx="${x + w / 2}" cy="${bot - 14}" r="11" fill="#a3a3a3" stroke="var(--text)"/>`;
    b += `<path d="M${x} ${top} V${bot} H${x + w} V${top}" fill="none" stroke="var(--text)" stroke-width="2"/>`;
    for (let t = 0; t <= max + 1e-9; t += step) {
      const yy = bot - t * sy, major = Math.abs((t / (step * (v.every || 2))) - Math.round(t / (step * (v.every || 2)))) < 1e-9;
      b += `<line x1="${x}" y1="${yy}" x2="${x + (major ? 14 : 8)}" y2="${yy}" stroke="var(--text)"/>`;
      if (major) b += T(x - 4, yy + 4, fmt(t), { size: 10, anchor: "end" });
    }
    b += T(x + w / 2, bot + 18, v.names ? v.names[i] : unit, { size: 11, fill: "var(--muted)" });
  });
  return svg(W, H, b, "graduated cylinder");
}

function particleBox(x, y, state, seed) {
  const rnd = lcg(seed), w = 110, h = 110;
  let b = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
  const dot = (px, py) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="#8b5cf6" stroke="var(--text)" stroke-width="0.8"/>`;
  if (state === "solid") {
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) b += dot(x + 15 + j * 20, y + 15 + i * 20);
  } else if (state === "liquid") {
    let k = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) { if (k++ > 16) break; b += dot(x + 12 + j * 17 + (rnd() * 4 - 2) + (i % 2) * 6, y + h - 12 - i * 15 + (rnd() * 4 - 2)); }
  } else {
    const pts = [[20, 20], [80, 15], [50, 50], [90, 70], [20, 85], [60, 92]];
    for (const [px, py] of pts) b += dot(x + px + rnd() * 6 - 3, y + py + rnd() * 6 - 3);
  }
  return b;
}
function vStates(v) {
  if (v.from) {
    let b = particleBox(10, 10, v.from, 7) + arrow(130, 65, 175, 65, "var(--accent)", 3) + particleBox(185, 10, v.to, 11);
    return svg(305, 130, b, "particle change of state");
  }
  return svg(130, 130, particleBox(10, 10, v.state || "solid", 5), "particles in a box");
}

function vThermo(v) {
  const vals = v.values || [v.value || 0], min = v.min ?? 0, max = v.max ?? 100, major = v.major || 10, minor = v.minor || major / 2;
  const W = 40 + vals.length * 110, H = 260;
  let b = "";
  vals.forEach((val, i) => {
    const x = 60 + i * 110, top = 20, bot = 210, sy = (bot - top) / (max - min);
    b += `<rect x="${x - 7}" y="${top - 6}" width="14" height="${bot - top + 12}" rx="7" fill="var(--panel)" stroke="var(--text)" stroke-width="2"/>`;
    b += `<circle cx="${x}" cy="${bot + 18}" r="14" fill="#ef4444" stroke="var(--text)" stroke-width="2"/>`;
    b += `<rect x="${x - 4}" y="${bot - (val - min) * sy}" width="8" height="${(val - min) * sy + 10}" fill="#ef4444"/>`;
    for (let t = min, k = 0; t <= max + 1e-9; k++, t = min + k * minor) {
      const yy = bot - (t - min) * sy, isMaj = Math.abs(t / major - Math.round(t / major)) < 1e-9;
      b += `<line x1="${x + 9}" y1="${yy}" x2="${x + (isMaj ? 22 : 15)}" y2="${yy}" stroke="var(--text)" stroke-width="${isMaj ? 1.5 : 1}"/>`;
      if (isMaj) b += T(x + 26, yy + 4, fmt(t), { size: 10, anchor: "start" });
    }
    b += T(x, 14, v.names ? v.names[i] : v.unit || "°C", { size: 11, fill: "var(--muted)" });
  });
  return svg(W, H + 10, b, "thermometer");
}

export const VISUALS = {
  "sci-p-atom": vAtom,
  "sci-p-circuit": vCircuit,
  "sci-p-forces": vForces,
  "sci-p-wave": vWave,
  "sci-p-ptable": vPtable,
  "sci-p-ramp": vRamp,
  "sci-p-lever": vLever,
  "sci-p-beaker": vBeaker,
  "sci-p-states": vStates,
  "sci-p-thermo": vThermo,
};

const G = {};

/* ======================================================= CONCEPT BANKS */
// Item forms:
//   ["mc", lv, question, correct, [wrongs], why]      multiple choice
//   ["tf", lv, statement, true|false, why]             true / false
//   ["multi", lv, question, [corrects], [wrongs], why] select all that apply
//   ["ord", lv, question, [items in correct order], why]
//   ["txt", lv, question, [accepted words], why]       short typed word
// lv 1..3 = item difficulty (level 1 uses lv 1, level 5 uses lv 3).
export const BANKS = {
  /* ---------------- Pre-K ---------------- */
  senses: {
    lesson: "We learn about the world with our **five senses**.\n\nWe **see** with our eyes, **hear** with our ears, **smell** with our nose, **taste** with our tongue and **touch** (feel) with our skin and fingers.\n\nScientists use their senses to **observe**: to notice things carefully.",
    hint: "Which part of your body would you use?",
    items: [
      ["mc", 1, "[[img:👂]] Which sense do your ears help you with?", "hearing", ["seeing", "tasting", "smelling"], "Ears catch sounds, so they help us hear."],
      ["mc", 1, "[[img:👀]] Which sense do your eyes help you with?", "seeing", ["hearing", "tasting", "touching"], "Eyes take in light so we can see colours and shapes."],
      ["mc", 1, "[[img:👃]] Which sense uses your nose?", "smelling", ["seeing", "hearing", "touching"], "The nose picks up smells, like flowers or toast."],
      ["mc", 1, "[[img:👅]] Which sense uses your tongue?", "tasting", ["hearing", "seeing", "smelling"], "The tongue tells us if food is sweet, salty or sour."],
      ["mc", 2, "[[img:🔔]] A bell rings. Which body part tells you?", "ears", ["eyes", "nose", "tongue"], "Ringing is a sound, and sounds are heard with ears."],
      ["mc", 2, "[[img:🌹]] You want to know how a flower smells. What do you use?", "nose", ["ears", "fingers", "tongue"], "Smells are noticed with the nose."],
      ["mc", 2, "[[img:🧸]] Is the teddy bear soft? Which sense finds out?", "touch", ["hearing", "smell", "taste"], "Soft or hard is something we feel with our skin: touch."],
      ["mc", 3, "[[img:🌈]] Which sense tells you the colours of a rainbow?", "sight", ["hearing", "touch", "taste"], "Colours can only be seen, so we use sight."],
      ["mc", 3, "[[img:🍋]] Is the lemon sour? Which sense tells you?", "taste", ["sight", "hearing", "touch"], "Sour is a taste, found with the tongue."],
      ["mc", 3, "[[img:🧊]] How can you tell the ice is cold?", "by touching it", ["by listening to it", "by smelling it", "by looking only"], "Hot and cold are felt with the skin."],
    ],
  },
  observe: {
    lesson: "To **observe** means to look, listen and feel carefully, then say what you notice.\n\nWe can describe things by their **size** (big or small), **colour**, **shape** and how they **feel** (soft, hard, rough, smooth, bumpy).\n\nGood scientists use describing words!",
    hint: "Picture the thing in your hands. What is it like?",
    items: [
      ["mc", 1, "[[img:🐘]] An elephant is...", "big", ["small", "tiny", "flat"], "Elephants are some of the biggest animals on land."],
      ["mc", 1, "[[img:🐜]] An ant is...", "small", ["big", "huge", "tall"], "An ant can fit on your fingertip."],
      ["mc", 1, "[[img:🪨]] A rock feels...", "hard", ["soft", "fluffy", "squishy"], "You cannot squeeze a rock; it is hard."],
      ["mc", 1, "[[img:☁️]] A cotton ball feels...", "soft", ["hard", "sharp", "rough"], "Cotton is fluffy and squishes when you press it."],
      ["mc", 2, "[[img:🍌]] What colour is a ripe banana?", "yellow", ["blue", "purple", "black"], "Ripe bananas have yellow peels."],
      ["mc", 2, "[[img:🌵]] A cactus feels...", "prickly", ["smooth", "fluffy", "slippery"], "A cactus is covered in sharp spines."],
      ["mc", 2, "[[img:⚽]] What shape is a ball?", "round", ["square", "flat", "pointy"], "A ball is round so it can roll."],
      ["mc", 3, "[[img:🧊]] Ice feels cold and...", "slippery", ["fluffy", "sticky", "furry"], "Melting ice is wet and slippery."],
      ["mc", 3, "[[img:🍯]] Honey feels...", "sticky", ["dry", "rough", "fluffy"], "Honey sticks to your fingers."],
      ["mc", 3, "[[img:🪵]] Tree bark feels...", "rough", ["smooth", "squishy", "wet"], "Bark is bumpy and rough."],
    ],
  },
  sinkfloat0: {
    lesson: "When we put things in water, some **float** on top and some **sink** to the bottom.\n\nLight things like leaves, corks and rubber ducks usually float. Heavy, solid things like rocks, coins and keys usually sink.\n\nYou can test it! Guess first, then try it in a tub of water.",
    hint: "Is it light and full of air, or heavy and solid?",
    items: [
      ["mc", 1, "[[img:🦆]] A rubber duck in the bath will...", "float", ["sink"], "Rubber ducks are light and filled with air."],
      ["mc", 1, "[[img:🪨]] A rock dropped in a pond will...", "sink", ["float"], "A rock is heavy and solid, so it sinks."],
      ["mc", 1, "[[img:🍃]] A leaf on a puddle will...", "float", ["sink"], "Leaves are light and stay on top of water."],
      ["mc", 1, "[[img:🔑]] A metal key in water will...", "sink", ["float"], "Metal keys are heavy for their size."],
      ["mc", 2, "[[img:🪙]] A coin in a glass of water will...", "sink", ["float"], "A coin is small but heavy metal."],
      ["mc", 2, "[[img:🏐]] A beach ball in a pool will...", "float", ["sink"], "A beach ball is full of air."],
      ["mc", 2, "[[img:🪵]] A wooden stick in a stream will...", "float", ["sink"], "Most wood floats."],
      ["mc", 3, "[[img:⚓]] A ship's anchor will...", "sink", ["float"], "Anchors are made heavy so they sink and hold the ship."],
      ["mc", 3, "[[img:🧽]] A dry sponge put in water will at first...", "float", ["sink"], "A dry sponge is full of air holes."],
      ["mc", 3, "[[img:🥄]] A metal spoon in a sink of water will...", "sink", ["float"], "Metal spoons sink."],
    ],
  },
  pushpull0: {
    lesson: "A **push** moves something away from you. A **pull** brings something toward you.\n\nPushes and pulls make things start moving, stop, or change direction.\n\nKicking a ball is a push. Opening a drawer is a pull.",
    hint: "Does it go away from you (push) or come toward you (pull)?",
    items: [
      ["mc", 1, "[[img:🛒]] Moving a shopping cart forward is a...", "push", ["pull"], "Your hands send the cart away from you."],
      ["mc", 1, "[[img:🚪]] Opening a door toward you is a...", "pull", ["push"], "The door comes toward you, so it is a pull."],
      ["mc", 1, "[[img:⚽]] Kicking a ball is a...", "push", ["pull"], "Your foot sends the ball away."],
      ["mc", 1, "[[img:🪁]] Tugging a kite string is a...", "pull", ["push"], "You bring the string toward you."],
      ["mc", 2, "[[img:🛝]] You send your friend's swing away from you. That is a...", "push", ["pull"], "Sending it away is a push."],
      ["mc", 2, "[[img:🐕]] A dog tugging its rope toy is...", "pulling", ["pushing"], "The dog brings the rope toward itself."],
      ["mc", 2, "[[img:🔘]] Pressing a button is a...", "push", ["pull"], "You press it away from your finger."],
      ["mc", 3, "[[img:🥕]] Taking a carrot out of the ground is a...", "pull", ["push"], "You lift it up and toward you."],
      ["mc", 3, "[[img:📦]] Sliding a heavy box across the floor in front of you is a...", "push", ["pull"], "The box moves away from you."],
      ["mc", 3, "[[img:🧲]] A magnet drawing a paperclip to it is a...", "pull", ["push"], "The clip moves toward the magnet."],
    ],
  },
  hotcold: {
    lesson: "Some things are **hot** and some things are **cold**.\n\nThe sun, a stove, and hot soup are hot. Ice, snow, and the freezer are cold.\n\nHot things can burn us, so we stay safe and ask a grown-up.",
    hint: "Would it warm you up or cool you down?",
    items: [
      ["mc", 1, "[[img:☀️]] The sun is...", "hot", ["cold"], "The sun gives off heat that warms the Earth."],
      ["mc", 1, "[[img:🧊]] An ice cube is...", "cold", ["hot"], "Ice is frozen water, so it is cold."],
      ["mc", 1, "[[img:☃️]] A snowman is...", "cold", ["hot"], "Snow is frozen and cold."],
      ["mc", 1, "[[img:🔥]] A campfire is...", "hot", ["cold"], "Fire gives off lots of heat."],
      ["mc", 2, "[[img:🍦]] Ice cream is...", "cold", ["hot"], "Ice cream is kept in the freezer."],
      ["mc", 2, "[[img:☕]] A steaming cup of cocoa is...", "hot", ["cold"], "Steam means it is hot."],
      ["mc", 2, "What happens to ice when it gets warm?", "it melts", ["it gets bigger", "it turns to rock", "nothing"], "Warmth melts ice into water."],
      ["mc", 3, "[[img:🧤]] What do we wear to keep our hands warm on a cold day?", "mittens", ["sandals", "sunglasses", "a sun hat"], "Mittens keep warmth in."],
      ["mc", 3, "Where should we put milk to keep it cold?", "in the fridge", ["in the oven", "in the sun", "on the stove"], "A fridge keeps food cold."],
      ["mc", 3, "Which is the safest thing to do near a hot stove?", "stay back and ask a grown-up", ["touch it", "play next to it", "put toys on it"], "Hot things can burn, so keep away."],
    ],
  },
  sound0: {
    lesson: "Sounds can be **loud** or **quiet** (soft).\n\nA drum or a fire truck is loud. A whisper or a cat's purr is quiet.\n\nSounds can also be **high** like a bird's tweet or **low** like a big drum.",
    hint: "Imagine hearing it. Would you cover your ears?",
    items: [
      ["mc", 1, "[[img:🚒]] A fire truck siren is...", "loud", ["quiet"], "Sirens are loud so everyone hears them."],
      ["mc", 1, "[[img:🤫]] A whisper is...", "quiet", ["loud"], "Whispers are soft sounds."],
      ["mc", 1, "[[img:🥁]] Banging a drum hard is...", "loud", ["quiet"], "A hard bang makes a loud sound."],
      ["mc", 1, "[[img:🐈]] A cat purring is...", "quiet", ["loud"], "Purring is a soft rumble."],
      ["mc", 2, "[[img:🐦]] A little bird's tweet is a...", "high sound", ["low sound"], "Small birds make high, squeaky sounds."],
      ["mc", 2, "[[img:🐻]] A big bear's growl is a...", "low sound", ["high sound"], "Big animals often make low sounds."],
      ["mc", 2, "[[img:⏰]] An alarm clock ringing is...", "loud", ["quiet"], "Alarms are loud to wake you up."],
      ["mc", 3, "Which makes the quietest sound?", "a feather landing", ["a dog barking", "a car horn", "thunder"], "A feather landing is almost silent."],
      ["mc", 3, "Which makes the loudest sound?", "thunder", ["a whisper", "tiptoeing", "a page turning"], "Thunder can be heard far away."],
      ["mc", 3, "How can you make a drum sound quieter?", "tap it gently", ["hit it harder", "hit it faster", "shout"], "Gentle taps make softer sounds."],
    ],
  },
  safety0: {
    lesson: "Scientists stay **safe** while they explore.\n\nWe only taste things a grown-up says are food. We wash our hands after touching dirt, animals or messy things. We keep hands away from hot things and sharp things.\n\nWhen in doubt, ask a grown-up first!",
    hint: "Which choice keeps everyone safe and healthy?",
    items: [
      ["mc", 1, "You find berries in the park. What should you do?", "ask a grown-up and do not eat them", ["eat them", "share them with friends", "taste just one"], "Some berries are poisonous, so we never taste unknown things."],
      ["mc", 1, "[[img:🧼]] After digging in the dirt you should...", "wash your hands", ["eat a snack right away", "rub your eyes", "lick your fingers"], "Washing removes germs and dirt."],
      ["mc", 1, "[[img:✂️]] How do we carry scissors?", "points down, walking", ["running", "pointing at a friend", "throwing them"], "Carrying sharp things carefully keeps everyone safe."],
      ["mc", 2, "[[img:🥽]] What do safety goggles protect?", "your eyes", ["your feet", "your hair", "your knees"], "Goggles cover the eyes."],
      ["mc", 2, "A bottle under the sink has a strange smell. You should...", "leave it and tell a grown-up", ["drink it", "smell it closely", "pour it out"], "Cleaners can be harmful."],
      ["mc", 2, "You spill water on the floor. What should you do?", "tell a grown-up so no one slips", ["run through it", "leave it", "spill more"], "Wet floors are slippery."],
      ["mc", 3, "[[img:🐛]] You want to look at a bug. What is kind and safe?", "look closely without squishing it", ["poke it", "put it in your mouth", "squeeze it"], "We look gently and keep living things safe."],
      ["mc", 3, "Your friend wants to touch a hot pan. You say...", "stop, it can burn you", ["go ahead", "touch it fast", "use your tongue"], "Hot pans can burn skin."],
      ["mc", 3, "When should you wash your hands?", "before eating", ["only on birthdays", "never", "only at bedtime"], "Clean hands before food keep germs out."],
    ],
  },
  /* ---------------- Kindergarten ---------------- */
  materials0: {
    lesson: "Everything around us is made of **materials**.\n\nSome common materials are **wood** (from trees), **metal** (shiny and strong), **plastic**, **glass** (you can see through it), **paper**, **fabric** (cloth) and **rubber** (stretchy).\n\nWe choose materials because of what they are like.",
    hint: "Think about what the object is made from.",
    items: [
      ["mc", 1, "[[img:🪑]] A wooden chair is made of...", "wood", ["glass", "rubber", "fabric"], "Wood comes from trees."],
      ["mc", 1, "[[img:🥄]] A shiny spoon is usually made of...", "metal", ["paper", "fabric", "wood"], "Spoons are often shiny metal."],
      ["mc", 1, "[[img:🪟]] A window you can see through is made of...", "glass", ["wood", "metal", "rubber"], "Glass lets light through."],
      ["mc", 1, "[[img:👕]] A T-shirt is made of...", "fabric", ["glass", "metal", "stone"], "Clothes are made of soft fabric."],
      ["mc", 2, "[[img:📚]] The pages of a book are made of...", "paper", ["metal", "glass", "rubber"], "Paper is made from wood pulp."],
      ["mc", 2, "[[img:🎈]] A stretchy balloon is made of...", "rubber", ["glass", "wood", "stone"], "Rubber stretches."],
      ["mc", 2, "Which material is best for a window?", "glass", ["wood", "metal", "cardboard"], "We need to see through windows."],
      ["mc", 3, "Which material is best for a raincoat?", "plastic", ["paper", "cotton wool", "cardboard"], "Plastic keeps water out."],
      ["mc", 3, "Which material bends and stretches back?", "rubber", ["glass", "brick", "wood"], "Rubber bands stretch and snap back."],
      ["mc", 3, "Which material would make the strongest bridge?", "metal", ["paper", "fabric", "ice"], "Steel bridges are very strong."],
    ],
  },
  motion0: {
    lesson: "Pushes and pulls can make things **move faster**, **slow down**, **stop** or **change direction**.\n\nA **bigger** push makes something go faster and farther. A gentle push makes it go slowly.\n\nWhen a rolling ball hits a wall, the wall pushes back and the ball changes direction.",
    hint: "What would a stronger or weaker push do?",
    items: [
      ["mc", 1, "[[img:⚽]] You kick a ball softly. Then you kick it hard. The hard kick makes it go...", "farther", ["less far", "the same", "backward"], "A stronger push gives more speed."],
      ["mc", 1, "How can you make a toy car go faster?", "push it harder", ["push it softer", "look at it", "sing to it"], "Harder pushes make things speed up."],
      ["mc", 1, "A rolling ball hits a wall. What happens?", "it bounces back", ["it goes through the wall", "it gets faster", "it turns to water"], "The wall pushes it back the other way."],
      ["mc", 2, "How can you stop a rolling ball?", "put your hand in front of it", ["blow on it gently", "watch it", "clap"], "Your hand pushes against it and stops it."],
      ["mc", 2, "[[img:🛝]] To make a swing go higher, you...", "push it harder", ["push it less", "stop pushing", "push sideways once"], "A bigger push makes it swing higher."],
      ["mc", 2, "A ball rolls toward you and you kick it back. Your kick made the ball...", "change direction", ["disappear", "turn into a cube", "stay the same"], "Pushes can change direction."],
      ["mc", 3, "Two marbles roll the same way. One was pushed harder. Which goes farther?", "the one pushed harder", ["the one pushed softer", "they always tie", "neither moves"], "More push, more distance."],
      ["mc", 3, "Which needs the biggest push to move?", "a full wagon of rocks", ["an empty wagon", "a feather", "a paper cup"], "Heavier things need bigger pushes."],
      ["mc", 3, "A toy car rolls down a ramp and onto carpet. It slows down because...", "the carpet rubs against the wheels", ["carpet is a magnet", "the car gets tired", "carpet pushes it faster"], "Rough surfaces slow things down."],
    ],
  },
  sunlight: {
    lesson: "The **sun** warms the Earth.\n\nThings left in sunlight get **warmer**: sand, rocks, water and even a car seat. Places in the **shade** stay cooler.\n\nDark things in the sun usually warm up faster than light-coloured things.",
    hint: "Does sunlight shine on it?",
    items: [
      ["mc", 1, "Where does a puddle dry up faster?", "in the sun", ["in the shade"], "Sunlight warms the water so it dries faster."],
      ["mc", 1, "Sand at the beach in the afternoon sun feels...", "warm", ["icy cold", "wet", "frozen"], "The sun has warmed the sand."],
      ["mc", 1, "Where will an ice cube melt fastest?", "on a sunny sidewalk", ["in a freezer", "in a shady fridge", "in a snowbank"], "Sunlight warms the ice."],
      ["mc", 2, "Which rock will feel warmer at noon?", "the rock in the sun", ["the rock in the shade"], "Sunlight warms surfaces."],
      ["mc", 2, "Which shirt gets warmer in the sun?", "a black shirt", ["a white shirt"], "Dark colours soak up more sunlight."],
      ["mc", 2, "Why do we sit under a tree on a hot day?", "the shade is cooler", ["trees are warm", "it is sunnier", "to get wet"], "The tree blocks sunlight."],
      ["mc", 3, "A metal slide has been in the sun all day. It feels...", "hot", ["cold", "wet", "soft"], "Metal in sunlight gets hot."],
      ["mc", 3, "Two cups of water sit outside. One is in sunlight. After an hour it is...", "warmer than the shady cup", ["colder than the shady cup", "frozen", "the same"], "Sunlight adds warmth."],
      ["mc", 3, "Where does snow last longest on a sunny day?", "in the shade of a building", ["on a sunny roof", "on a dark road in the sun", "on a sunny car"], "Shade blocks the sun's warmth."],
    ],
  },
  magnets0: {
    lesson: "A **magnet** pulls (attracts) things made of **iron** and **steel**, like paperclips, nails and some screws.\n\nMagnets do **not** pull wood, plastic, paper, glass, rubber, copper or aluminium.\n\nA magnet can pull without even touching, and the pull can work through paper!",
    hint: "Is the object made of iron or steel?",
    items: [
      ["mc", 1, "[[img:📎]] Will a magnet pick up a steel paperclip?", "yes", ["no"], "Paperclips are steel, which magnets attract."],
      ["mc", 1, "[[img:🧸]] Will a magnet pick up a teddy bear?", "no", ["yes"], "Fabric and stuffing are not magnetic."],
      ["mc", 1, "[[img:✏️]] Will a magnet pick up a wooden pencil?", "no", ["yes"], "Wood is not magnetic."],
      ["mc", 1, "[[img:🔩]] Will a magnet pick up an iron nail?", "yes", ["no"], "Iron is attracted to magnets."],
      ["mc", 2, "Which one will a magnet attract?", "a steel bottle cap", ["a plastic spoon", "a wooden spoon", "a paper cup"], "Bottle caps are made of steel, which contains iron."],
      ["mc", 2, "Which one will a magnet NOT attract?", "a glass marble", ["an iron nail", "a steel pin", "a paperclip"], "Glass is not magnetic."],
      ["multi", 3, "Select all the things a magnet will pull.", ["paperclip", "iron nail", "steel pin"], ["rubber band", "crayon", "leaf"], "Only iron and steel things are attracted."],
      ["mc", 3, "Can a magnet pull a paperclip through a sheet of paper?", "yes", ["no"], "Magnetic pull passes through thin paper."],
      ["tf", 3, "A magnet attracts every kind of metal.", false, "Aluminium foil and copper wire are not attracted. Mainly iron, steel and a few other metals such as nickel are."],
    ],
  },
  shade: {
    lesson: "On sunny days we can build things to make **shade** and stay cool.\n\nA **shade structure** blocks sunlight. Umbrellas, tents, hats and tree leaves all make shade.\n\nTo block the sun it must be made of something light cannot pass through, and it must be **between** you and the sun.",
    hint: "Will it block the sunlight?",
    items: [
      ["mc", 1, "Which would make the best shade?", "a big umbrella", ["a glass window", "a plastic bag you can see through", "a hula hoop"], "An umbrella blocks sunlight."],
      ["mc", 1, "[[img:👒]] Why wear a wide hat in summer?", "to shade your face", ["to get more sun", "to hear better", "to stay wet"], "The brim blocks the sun."],
      ["mc", 1, "Where is the coolest place to sit on a sunny day?", "under a tent", ["on a sunny blanket", "on a hot slide", "on bare sand"], "A tent makes shade."],
      ["mc", 2, "Which material would block sunlight best for a shade roof?", "thick cloth", ["clear plastic wrap", "glass", "net with big holes"], "Light cannot pass through thick cloth."],
      ["mc", 2, "A sandbox gets too hot. What could help?", "put a sun shade over it", ["paint it black", "remove the trees", "add more sand"], "Shade keeps the sun off."],
      ["mc", 3, "To shade a pet, where should the cover go?", "between the sun and the pet", ["behind the pet away from the sun", "under the pet", "far away"], "Shade forms when the cover blocks the sun's rays."],
      ["mc", 3, "Why do animals rest under trees on hot days?", "the leaves block the sun", ["trees are warmer", "trees make wind", "trees glow"], "Leaves make shade."],
      ["mc", 3, "Which test would show whether a shade works?", "feel the sand under it and in the sun", ["paint it", "look at it from far away", "count its colours"], "Comparing the temperatures shows if it cooled the sand."],
    ],
  },
  compare0: {
    lesson: "Scientists **compare** things to learn about them.\n\nWe can ask: Which is **longer** or **shorter**? Which is **heavier** or **lighter**? Which holds **more** or **less**?\n\nTo compare length, line things up at one end. To compare weight, hold one in each hand or use a balance.",
    hint: "Imagine holding or lining them up side by side.",
    items: [
      ["mc", 1, "[[img:🐘]] Which is heavier: an elephant or a mouse?", "elephant", ["mouse"], "An elephant weighs far more."],
      ["mc", 1, "[[img:🦒]] Which is taller: a giraffe or a cat?", "giraffe", ["cat"], "Giraffes are very tall."],
      ["mc", 1, "Which holds more water: a bathtub or a cup?", "bathtub", ["cup"], "A bathtub is much bigger inside."],
      ["mc", 2, "Which is lighter: a feather or a brick?", "feather", ["brick"], "Feathers weigh very little."],
      ["mc", 2, "Which is longer: a school bus or a bicycle?", "school bus", ["bicycle"], "Buses are long vehicles."],
      ["mc", 2, "To see which pencil is longer, you should...", "line up their ends", ["smell them", "look from far away", "count their colours"], "Lining up ends gives a fair comparison."],
      ["mc", 3, "A balance tips down on the left side. The left object is...", "heavier", ["lighter", "the same", "smaller for sure"], "The heavier side goes down."],
      ["mc", 3, "Which tool helps compare which object is heavier?", "a balance", ["a magnifying glass", "a mirror", "a flashlight"], "A balance compares weights."],
      ["mc", 3, "Which is shorter: your thumb or your arm?", "thumb", ["arm"], "A thumb is much shorter than an arm."],
    ],
  },
  tools: {
    lesson: "Scientists use **tools** to observe and measure.\n\nA **magnifying glass** makes small things look bigger. A **ruler** measures length. A **scale** or **balance** measures how heavy things are. A **thermometer** measures how hot or cold. A **measuring cup** measures how much liquid.\n\nPicking the right tool helps us get good answers.",
    hint: "What do you want to find out: size, weight, temperature, or a closer look?",
    items: [
      ["mc", 1, "[[img:🔍]] Which tool makes a tiny bug look bigger?", "magnifying glass", ["ruler", "thermometer", "scale"], "A magnifying glass enlarges what you see."],
      ["mc", 1, "[[img:📏]] Which tool measures how long a pencil is?", "ruler", ["thermometer", "magnifying glass", "measuring cup"], "Rulers measure length."],
      ["mc", 1, "[[img:🌡️]] Which tool tells how hot the water is?", "thermometer", ["ruler", "scale", "magnet"], "Thermometers measure temperature."],
      ["mc", 2, "[[img:⚖️]] Which tool tells how heavy an apple is?", "scale", ["ruler", "thermometer", "magnifying glass"], "Scales measure weight."],
      ["mc", 2, "Which tool measures how much juice is in a jug?", "measuring cup", ["ruler", "magnet", "magnifying glass"], "Measuring cups measure liquid amounts."],
      ["mc", 2, "Which tool helps you see a bird far away?", "binoculars", ["ruler", "scale", "thermometer"], "Binoculars make distant things look closer."],
      ["mc", 3, "You want to know if today is warmer than yesterday. Use a...", "thermometer", ["ruler", "balance", "magnifying glass"], "Temperature is measured with a thermometer."],
      ["mc", 3, "You want to know how tall your bean plant grew. Use a...", "ruler", ["thermometer", "balance", "magnet"], "Height is a length."],
      ["mc", 3, "You want to see the tiny lines on a leaf. Use a...", "magnifying glass", ["scale", "thermometer", "ruler"], "Magnifiers show small details."],
    ],
  },
  /* ---------------- Grade 1 ---------------- */
  sound1: {
    lesson: "Every sound is made by something **vibrating**: moving back and forth very quickly.\n\nWhen you pluck a guitar string, it shakes and you hear a note. Put your fingers on your throat while you hum: you can feel the vibration!\n\nVibrations can also make things move. Rice on a drum jumps when the drum is hit. When the vibrating stops, the sound stops.",
    hint: "Sound comes from something shaking back and forth.",
    items: [
      ["mc", 1, "What makes a sound?", "something vibrating", ["something that is still", "darkness", "a shadow"], "All sounds come from vibrations."],
      ["mc", 1, "[[img:🎸]] You pluck a guitar string. What does the string do?", "it vibrates", ["it melts", "it glows", "it stays still"], "The string shakes back and forth."],
      ["mc", 1, "[[img:🥁]] Rice on a drum jumps when you hit the drum because...", "the drum skin vibrates", ["the rice is alive", "the rice is hot", "the drum is a magnet"], "Vibrations move the rice."],
      ["mc", 2, "You touch a ringing bell and it stops ringing. Why?", "your hand stops the vibration", ["your hand is cold", "bells hate hands", "the bell gets bigger"], "No vibration means no sound."],
      ["mc", 2, "Hum and touch your throat. What do you feel?", "vibrations", ["nothing at all", "ice", "wind"], "Your voice comes from vibrating vocal cords."],
      ["tf", 2, "A sound can make something else move.", true, "Loud sounds can rattle windows and make rice jump."],
      ["mc", 3, "Which would make a sound?", "a stretched rubber band you pluck", ["a rock lying still", "a sleeping cat that is silent", "a closed book on a shelf"], "Plucking makes the band vibrate."],
      ["mc", 3, "How could you send a message to a friend far away without shouting?", "a cup-and-string telephone", ["whispering into a pillow", "closing your eyes", "turning off the lights"], "The string carries vibrations to your friend's cup."],
      ["mc", 3, "A drum is hit harder. The vibrations get bigger and the sound gets...", "louder", ["quieter", "colder", "darker"], "Bigger vibrations make louder sounds."],
    ],
  },
  light1: {
    lesson: "We need **light** to see. Light comes from the sun, lamps, flashlights and fire.\n\nIn a dark room with no light at all, we cannot see anything, even our own hand.\n\nSome things make their own light (the sun, a candle). Most things do not; we see them because light **bounces** off them into our eyes.",
    hint: "Is there light? Where does it come from?",
    items: [
      ["mc", 1, "What do we need to see things?", "light", ["sound", "wind", "water"], "Our eyes need light."],
      ["mc", 1, "Which of these makes its own light?", "the sun", ["the moon", "a mirror", "a book"], "The sun gives off light; the moon reflects it."],
      ["mc", 1, "In a room with no light at all, you can see...", "nothing", ["everything", "only colours", "only red"], "With no light, eyes cannot see."],
      ["mc", 2, "Which gives off light?", "a flashlight that is on", ["a spoon", "a shoe", "a rock"], "A switched-on flashlight makes light."],
      ["mc", 2, "Why can we see a book in a bright room?", "light bounces off it into our eyes", ["the book glows", "the book makes sound", "our eyes give off light"], "Most objects reflect light."],
      ["tf", 2, "The moon makes its own light.", false, "The moon reflects sunlight."],
      ["mc", 3, "Which does NOT make its own light?", "a mirror", ["a candle flame", "a lamp", "a firefly"], "A mirror only reflects light."],
      ["mc", 3, "A cave is very dark. What helps you see inside?", "a flashlight", ["sunglasses", "closing your eyes", "shouting"], "You need a light source."],
      ["mc", 3, "Light from a flashlight hits a mirror. What happens?", "it bounces off", ["it stops forever", "it turns into sound", "it melts the mirror"], "Mirrors reflect light."],
    ],
  },
  transparency: {
    lesson: "Materials treat light in different ways.\n\n**Transparent** materials let almost all light through. You can see clearly through them (clear glass, clean water, clear plastic).\n\n**Translucent** materials let some light through, but things look blurry (wax paper, frosted glass, tissue paper).\n\n**Opaque** materials block light. You cannot see through them, and they make shadows (wood, metal, a book). **Reflective** materials like mirrors bounce light back.",
    hint: "Can you see through it clearly, a little, or not at all?",
    items: [
      ["mc", 1, "Clear window glass is...", "transparent", ["translucent", "opaque"], "You can see clearly through it."],
      ["mc", 1, "A wooden door is...", "opaque", ["transparent", "translucent"], "No light gets through wood."],
      ["mc", 1, "Wax paper is...", "translucent", ["transparent", "opaque"], "Some light gets through, but things look blurry."],
      ["mc", 2, "A metal pan is...", "opaque", ["transparent", "translucent"], "Metal blocks light."],
      ["mc", 2, "Frosted bathroom glass is...", "translucent", ["transparent", "opaque"], "It lets light in but blurs the view."],
      ["mc", 2, "Clean water in a glass is...", "transparent", ["opaque", "translucent"], "You can see clearly through clean water."],
      ["mc", 3, "Which material makes the darkest shadow?", "cardboard", ["clear plastic", "wax paper", "clear glass"], "Opaque cardboard blocks all the light."],
      ["mc", 3, "Which material bounces light back so you see yourself?", "a mirror", ["tissue paper", "a brick", "clear glass"], "Mirrors reflect light."],
      ["multi", 3, "Select all the opaque things.", ["a brick", "a book", "a metal spoon"], ["clear glass", "clean water", "plastic wrap"], "Opaque things let no light through."],
    ],
  },
  shadow1: {
    lesson: "A **shadow** forms when an object blocks light.\n\nThe shadow is on the side of the object **away** from the light. If the light moves, the shadow moves too.\n\nWhen the object is closer to the light, the shadow gets bigger. Outdoors, shadows are long in the morning and evening and short around noon.",
    hint: "Where is the light coming from, and what is blocking it?",
    items: [
      ["mc", 1, "What do you need to make a shadow?", "light and an object that blocks it", ["only water", "only darkness", "only sound"], "Shadows need light to be blocked."],
      ["mc", 1, "The sun is in front of you. Your shadow is...", "behind you", ["in front of you", "above you", "nowhere"], "Shadows fall on the side away from the light."],
      ["mc", 1, "Which object makes a shadow in sunlight?", "a tree", ["air", "a sound", "a smell"], "A tree blocks sunlight."],
      ["mc", 2, "You move a toy closer to a flashlight. Its shadow gets...", "bigger", ["smaller", "the same", "disappears"], "Closer to the light blocks more light."],
      ["mc", 2, "When is your shadow shortest on a sunny day?", "around noon", ["early morning", "late evening", "at night"], "At noon the sun is highest."],
      ["mc", 2, "Can you see a shadow on a dark night with no lights at all?", "no", ["yes"], "No light means no shadow."],
      ["mc", 3, "A flashlight shines from the left of a block. Where is the shadow?", "on the right side", ["on the left side", "on top", "under the flashlight"], "The shadow is opposite the light."],
      ["mc", 3, "In the late afternoon your shadow is...", "long", ["short", "gone", "round"], "Low sun makes long shadows."],
      ["mc", 3, "Why does a glass of clear water make only a faint shadow?", "most light passes through it", ["water makes light", "glass is opaque", "water is dark"], "Transparent things block little light."],
    ],
  },
  /* ---------------- Grade 2 ---------------- */
  states2: {
    lesson: "Matter comes in three main **states**.\n\nA **solid** keeps its own shape (a rock, an ice cube, a pencil). A **liquid** flows and takes the shape of its container, but keeps the same amount (water, milk, juice). A **gas** spreads out to fill any space (the air, steam, the helium in a balloon).\n\nThe same stuff can change state. Water can be ice (solid), water (liquid) or water vapour (gas).",
    hint: "Does it keep its shape, flow, or spread out to fill the space?",
    items: [
      ["mc", 1, "An ice cube is a...", "solid", ["liquid", "gas"], "Ice keeps its own shape."],
      ["mc", 1, "Milk is a...", "liquid", ["solid", "gas"], "Milk flows and takes the shape of the glass."],
      ["mc", 1, "The air inside a balloon is a...", "gas", ["solid", "liquid"], "Air spreads out to fill the balloon."],
      ["mc", 1, "A wooden block is a...", "solid", ["liquid", "gas"], "It has its own shape."],
      ["txt", 2, "Steam from a kettle is which state of matter? (solid, liquid or gas)", ["gas"], "Steam is water vapour, a gas."],
      ["mc", 2, "Which takes the shape of any cup you pour it into?", "juice", ["a crayon", "a coin", "a stone"], "Liquids take the shape of their container."],
      ["mc", 2, "Which spreads out to fill a whole room?", "the smell of popcorn (a gas)", ["a book", "a puddle", "a chair"], "Gases spread to fill space."],
      ["mc", 3, "Honey pours slowly, but it still flows. Honey is a...", "liquid", ["solid", "gas"], "Even slow-flowing honey is a liquid."],
      ["mc", 3, "Sand pours, but each grain keeps its shape. Each grain is a...", "solid", ["liquid", "gas"], "Each tiny grain is a solid."],
      ["multi", 3, "Select all the liquids.", ["water", "orange juice", "vinegar"], ["a marble", "steam", "a spoon"], "Liquids flow and take the container's shape."],
    ],
  },
  propsUse: {
    lesson: "We pick materials because of their **properties**: what they are like.\n\nSome properties are **hard** or **soft**, **flexible** (bends) or **rigid**, **waterproof**, **absorbent** (soaks up water), **transparent**, **strong**, and **heavy** or **light**.\n\nA good engineer matches the property to the job: a towel should be absorbent; a boot should be waterproof.",
    hint: "What does the job need the material to do?",
    items: [
      ["mc", 1, "Which material is best for a towel?", "soft cotton cloth (absorbent)", ["plastic wrap", "glass", "metal foil"], "Towels must soak up water."],
      ["mc", 1, "Which material is best for rain boots?", "rubber (waterproof)", ["paper", "cotton", "cardboard"], "Rubber keeps water out."],
      ["mc", 1, "Which is best for a window so you can see out?", "glass (transparent)", ["wood", "brick", "metal"], "Transparent materials let you see through."],
      ["mc", 2, "A bendy straw should be...", "flexible", ["rigid", "absorbent", "heavy"], "It needs to bend without breaking."],
      ["mc", 2, "Which property makes metal good for a cooking pot?", "it is strong and does not melt on the stove", ["it is soft", "it is see-through", "it soaks up water"], "Pots must survive heat."],
      ["mc", 2, "Which material would make the best kite?", "light, thin nylon", ["heavy stone", "thick wood", "glass"], "Kites must be light."],
      ["mc", 3, "Why is a pillow filled with feathers or foam?", "they are soft", ["they are hard", "they are waterproof", "they are transparent"], "Pillows need softness."],
      ["mc", 3, "Why are paper towels used to wipe spills?", "paper is absorbent", ["paper is waterproof", "paper is magnetic", "paper is shiny"], "Absorbent things soak up liquid."],
      ["mc", 3, "Which material is best for building a house wall that lasts?", "brick", ["paper", "ice", "cloth"], "Bricks are strong and hard."],
    ],
  },
  heatChange: {
    lesson: "Heating or cooling can **change** materials.\n\nSome changes can be **reversed** (undone). Ice melts into water when warm, and the water freezes back into ice when cold. Chocolate melts and hardens again.\n\nSome changes **cannot** be reversed. Once you cook an egg or bake a cake or burn paper, you cannot turn it back.",
    hint: "Could you change it back by cooling or warming it again?",
    items: [
      ["mc", 1, "Ice melts into water. Can the water be frozen back into ice?", "yes, it can be reversed", ["no, never"], "Freezing turns the water back to ice."],
      ["mc", 1, "An egg is cooked in a pan. Can it become a raw egg again?", "no, it cannot be reversed", ["yes"], "Cooking changes the egg for good."],
      ["mc", 1, "Butter melts in a warm pan. What made it change?", "heating", ["cooling", "freezing", "shaking"], "Heat melts butter."],
      ["mc", 2, "Water in the freezer turns into...", "ice", ["steam", "juice", "sand"], "Cooling water freezes it."],
      ["mc", 2, "Which change can be reversed?", "melting chocolate", ["baking bread", "burning wood", "frying an egg"], "Melted chocolate can harden again."],
      ["mc", 2, "Which change CANNOT be reversed?", "toasting bread", ["melting ice", "freezing juice", "melting wax"], "Toast cannot become soft bread again."],
      ["mc", 3, "A candle's wax melts and drips, then cools. The drips become...", "solid wax again", ["water", "smoke", "air"], "Cooled wax turns solid again."],
      ["mc", 3, "Paper is burned and turns to ash. This change is...", "not reversible", ["reversible"], "You cannot turn ash back into paper."],
      ["mc", 3, "Cake batter goes into a hot oven. Afterward it is...", "a cake that cannot turn back into batter", ["batter again when cooled", "frozen", "a gas"], "Baking makes new materials."],
    ],
  },
  /* ---------------- Grade 3 ---------------- */
  magnets3: {
    lesson: "Every magnet has two ends called **poles**: a **north** pole (N) and a **south** pole (S).\n\n**Opposite poles attract** (N pulls S). **Like poles repel** (N pushes N away, S pushes S away).\n\nMagnetic forces act **without touching**, and they get weaker as the magnets move farther apart. Magnets are useful in fridge doors, compasses, cranes that lift scrap iron, and speakers.",
    hint: "Remember: opposites attract, likes repel.",
    items: [
      ["mc", 1, "A north pole is brought near a south pole. They will...", "attract", ["repel", "do nothing"], "Opposite poles attract."],
      ["mc", 1, "A north pole is brought near another north pole. They will...", "repel", ["attract", "do nothing"], "Like poles push apart."],
      ["mc", 1, "S faces S. The magnets will...", "repel", ["attract", "stick together"], "Like poles repel."],
      ["mc", 2, "Two magnets are moved farther apart. The force between them gets...", "weaker", ["stronger", "the same"], "Magnetic forces weaken with distance."],
      ["mc", 2, "Which is a good use of a magnet?", "keeping a fridge door shut", ["melting ice", "making light", "heating soup"], "Magnetic strips in the seal hold the door shut."],
      ["tf", 2, "Magnets must touch an object to pull it.", false, "Magnetic force acts across a gap."],
      ["mc", 3, "A compass needle points north because...", "it is a small magnet lined up with Earth's magnetism", ["it is heavy on one end", "the wind pushes it", "it is attracted to the sun"], "Earth acts like a giant magnet."],
      ["mc", 3, "Magnet A pushes away magnet B. You flip B around. Now they will...", "attract", ["still repel", "stop being magnets"], "Flipping B turns like poles into opposite poles."],
      ["mc", 3, "A magnet holds a paperclip. That clip then picks up a second clip. Why?", "the first clip became a temporary magnet", ["clips are sticky", "clips are always magnets", "gravity pulls it up"], "Iron near a magnet can become magnetised for a while."],
      ["mc", 3, "Which test proves the end of a mystery bar is a magnet's north pole?", "it repels the north pole of a known magnet", ["it attracts a paperclip", "it is heavy", "it floats"], "Only another north pole is repelled by north; plain iron is attracted to both poles."],
    ],
  },
  motionPattern: {
    lesson: "Some motions follow a **pattern** that repeats, so we can **predict** what will happen next.\n\nA **pendulum** (a weight on a string) swings back and forth in a regular rhythm. A child on a swing, a bouncing ball, and the hands of a clock all show patterns.\n\nBy watching a pattern and measuring it, scientists can predict the future motion: where a swing will be, or when a ball will stop bouncing.",
    hint: "Look for what repeats, then continue the pattern.",
    items: [
      ["mc", 1, "A swing moves forward, back, forward, back... What comes next after 'back'?", "forward", ["back again", "up into the sky", "stops forever"], "The pattern alternates."],
      ["mc", 1, "Which is a motion that repeats?", "a pendulum swinging", ["a rock sitting still", "a dropped plate breaking", "melting ice"], "Pendulums swing back and forth again and again."],
      ["mc", 1, "A ball is dropped and bounces. Each bounce is...", "lower than the one before", ["higher than before", "exactly the same forever", "sideways only"], "Each bounce loses some energy."],
      ["mc", 2, "A pendulum takes 2 seconds for each swing. How long for 3 swings?", "6 seconds", ["2 seconds", "5 seconds", "3 seconds"], "3 × 2 = 6 seconds."],
      ["mc", 2, "A seesaw goes up on one side when...", "the other side goes down", ["both sides go up", "nobody sits on it", "it rains"], "A seesaw tips like a balance."],
      ["mc", 2, "The minute hand of a clock moves in a...", "circle that repeats every hour", ["straight line", "zigzag", "random path"], "Clock hands repeat their circle."],
      ["mc", 3, "A ball bounces 80 cm, then 40 cm, then 20 cm. Predict the next bounce.", "10 cm", ["30 cm", "0 cm", "40 cm"], "Each bounce is half the one before."],
      ["mc", 3, "Which change makes a pendulum take longer for each swing?", "a longer string", ["a shorter string", "a smaller push", "a lighter weight"], "Longer pendulums take more time per swing."],
      ["mc", 3, "Why can we predict when a pendulum will be at the far left?", "its motion repeats at regular times", ["it is magnetic", "it is random", "it never moves"], "Regular patterns can be predicted."],
    ],
  },
  static: {
    lesson: "Rubbing some materials together moves tiny bits of **electric charge** from one to the other. This builds up **static electricity**.\n\nCharged things can **attract** light objects (a rubbed balloon picks up bits of paper or makes your hair stand up) or **repel** each other (two rubbed balloons push apart).\n\nLike charges repel, opposite charges attract. A spark or a small shock happens when built-up charge jumps across a gap.",
    hint: "Rubbing builds up charge. Do the charges match or are they opposite?",
    items: [
      ["mc", 1, "A balloon rubbed on your hair can stick to a wall because of...", "static electricity", ["glue", "magnetism", "gravity"], "Rubbing gives the balloon a charge."],
      ["mc", 1, "A rubbed balloon is held over tiny bits of paper. The paper...", "jumps up to the balloon", ["melts", "moves away forever", "nothing happens"], "Charged objects attract light things."],
      ["mc", 1, "You shuffle across a carpet and touch a doorknob. You may feel...", "a small shock", ["cold rain", "a magnet pull", "nothing ever"], "Built-up charge jumps to the metal knob."],
      ["mc", 2, "Two balloons both rubbed on wool are brought close. They...", "push apart", ["stick together", "pop", "melt"], "They have the same charge, so they repel."],
      ["mc", 2, "Static charge is made by...", "rubbing materials together", ["freezing them", "painting them", "watering them"], "Friction moves charge between materials."],
      ["tf", 2, "Opposite charges attract each other.", true, "Opposite charges pull together."],
      ["mc", 3, "Lightning is a giant...", "spark of static electricity", ["magnet", "sound wave only", "rainbow"], "Charge builds up in clouds and jumps."],
      ["mc", 3, "Why does your hair stand up after you pull off a wool hat?", "each hair gets the same charge and they repel", ["hair is magnetic", "the hat is cold", "gravity reverses"], "Like charges push the hairs apart."],
      ["mc", 3, "Static electricity and magnetism both...", "push or pull without touching", ["need batteries", "only work underwater", "make things hot"], "Both act across a distance."],
    ],
  },
  gravity3: {
    lesson: "**Gravity** is a pull. Earth's gravity pulls everything toward the centre of the Earth, which for us means **down**.\n\nThat is why a dropped ball falls, rain falls from clouds, and water flows downhill.\n\nTo lift something up, you must push or pull **against** gravity. Heavier things need a bigger force to lift.",
    hint: "Gravity always pulls things down toward Earth.",
    items: [
      ["mc", 1, "You drop an apple. Which way does it go?", "down", ["up", "sideways", "it floats"], "Gravity pulls it down."],
      ["mc", 1, "What pulls rain down from the clouds?", "gravity", ["wind only", "magnets", "the moon only"], "Gravity pulls raindrops to the ground."],
      ["mc", 1, "Water poured on a hill flows...", "downhill", ["uphill", "in circles only", "nowhere"], "Gravity pulls water downward."],
      ["mc", 2, "A ball is thrown straight up. What happens next?", "it slows, stops, and falls back down", ["it keeps going up forever", "it stops in the air forever", "it goes sideways"], "Gravity pulls against its upward motion."],
      ["mc", 2, "Which needs more force to lift?", "a big bag of potatoes", ["a single potato chip"], "Heavier objects are pulled harder by gravity."],
      ["tf", 2, "Gravity can pull on things without touching them.", true, "Gravity acts across distance."],
      ["mc", 3, "Why do we not float off the Earth?", "Earth's gravity pulls us down", ["our shoes are sticky", "air pushes us up", "the sun pushes us"], "Gravity holds us to the ground."],
      ["mc", 3, "A person in Australia drops a ball. It falls...", "toward the ground, just like everywhere on Earth", ["up into the sky", "sideways", "it floats"], "Down means toward Earth's centre everywhere."],
      ["mc", 3, "Gravity pulls things toward...", "the centre of the Earth", ["the North Pole only", "the sky", "the nearest wall"], "Earth's gravity points to its centre."],
    ],
  },
  friction: {
    lesson: "**Friction** is a force that acts when two surfaces rub or slide against each other. It **slows** moving things and can stop them.\n\nRough surfaces (carpet, sandpaper, gravel) make **more** friction. Smooth or slippery surfaces (ice, polished floors, oiled metal) make **less**.\n\nFriction is useful: it helps shoes grip and brakes stop bikes. It also makes heat; rub your hands together and feel them warm up.",
    hint: "Are the surfaces rough or smooth? Rough means more friction.",
    items: [
      ["mc", 1, "Which surface has the most friction for a toy car?", "carpet", ["ice", "smooth tile", "a polished table"], "Carpet is rough and slows the car."],
      ["mc", 1, "Why is it easy to slide on ice?", "ice has very little friction", ["ice has lots of friction", "ice is magnetic", "ice pushes you"], "Smooth ice barely grips."],
      ["mc", 1, "Rub your hands together quickly. They feel...", "warm", ["cold", "wet", "sticky"], "Friction makes heat."],
      ["mc", 2, "Bike brakes stop the wheel by using...", "friction", ["magnetism", "light", "sound"], "The brake pads rub on the wheel."],
      ["mc", 2, "Which shoes grip best on a wet floor?", "shoes with rough rubber soles", ["smooth plastic soles", "socks only", "shoes with oil on them"], "Rough rubber makes more friction."],
      ["mc", 2, "A hockey puck slides far on ice because...", "there is little friction to slow it", ["ice pushes it forward", "pucks are light as air", "ice is uphill"], "Less friction means it keeps sliding."],
      ["mc", 3, "Why do people put sand on icy roads?", "to increase friction", ["to melt the ice by magic", "to decrease friction", "to make the road shiny"], "Gritty sand gives tyres more grip."],
      ["mc", 3, "Oil is put on bicycle chains to...", "reduce friction", ["increase friction", "add colour", "make it heavier"], "Oil lets parts slide easily."],
      ["mc", 3, "A box slides across the floor and stops. What stopped it?", "friction between the box and the floor", ["gravity pulling it sideways", "air pushing it forward", "magnetism"], "Friction acts opposite to the motion."],
    ],
  },
  /* ---------------- Grade 4 ---------------- */
  energyForms: {
    lesson: "**Energy** is the ability to make things move, change or happen.\n\nIt comes in many forms: **motion** (kinetic) energy, **thermal** (heat) energy, **light**, **sound**, **electrical** energy, **chemical** energy (stored in food, fuel and batteries), and **stored** energy of position (a stretched spring or a raised object).\n\nEnergy is never used up; it **changes form** and moves from place to place.",
    hint: "What is the object doing or giving off?",
    items: [
      ["mc", 1, "A rolling bowling ball has...", "motion energy", ["sound energy only", "no energy", "light energy"], "Anything moving has motion (kinetic) energy."],
      ["mc", 1, "A lit bulb gives off light energy and...", "heat (thermal) energy", ["sound energy only", "chemical energy", "magnetic energy only"], "Bulbs get warm as well as glowing."],
      ["mc", 1, "Food stores energy as...", "chemical energy", ["sound energy", "light energy", "motion energy"], "Food holds chemical energy your body uses."],
      ["mc", 2, "A battery stores...", "chemical energy", ["sound energy", "motion energy", "light energy"], "Chemicals inside react to make electricity."],
      ["mc", 2, "A drum being played gives off...", "sound energy", ["chemical energy", "electrical energy", "no energy"], "Vibrations carry sound energy."],
      ["mc", 2, "A stretched rubber band has...", "stored (elastic) energy", ["no energy", "light energy", "sound energy only"], "The stretch stores energy until it is let go."],
      ["mc", 3, "Electric current flowing through wires carries...", "electrical energy", ["chemical energy", "sound energy", "nuclear energy"], "Moving charges carry electrical energy."],
      ["mc", 3, "A book on a high shelf has stored energy because of...", "its height", ["its colour", "its smell", "its title"], "Raised objects store gravitational energy."],
      ["multi", 3, "Select all the things that give off a lot of heat (thermal energy).", ["a campfire", "a hot toaster", "the sun"], ["an ice cube", "a closed book", "a cold rock in shade"], "Hot things give off a lot of heat; cold things give off very little."],
    ],
  },
  energySpeed: {
    lesson: "The **faster** an object moves, the **more energy** it has.\n\nA fast-rolling ball can knock over more pins than a slow one. A fast car needs more distance to stop.\n\nWhen objects **collide**, energy moves from one to another. Some of it changes to sound and heat, which is why crashes are noisy and warm things up a little.",
    hint: "Faster means more energy. In a collision, energy moves around.",
    items: [
      ["mc", 1, "Which ball has more energy?", "a ball rolling fast", ["the same ball rolling slowly"], "Faster objects have more energy."],
      ["mc", 1, "Which knocks over more blocks?", "a fast toy car", ["a slow toy car"], "More speed means more energy to transfer."],
      ["mc", 1, "Two cars bump into each other. What do you hear?", "a sound, because some energy became sound", ["nothing ever", "music", "a magnet"], "Collisions turn some energy into sound."],
      ["mc", 2, "A bowling ball hits the pins. The pins move because...", "energy was passed from the ball to the pins", ["the pins were magnetic", "the floor pushed them", "the pins were scared"], "Collisions transfer energy."],
      ["mc", 2, "A soccer ball is kicked harder. It moves faster and has...", "more energy", ["less energy", "the same energy"], "A harder kick gives more energy."],
      ["mc", 2, "After a collision, two balls feel slightly warmer. Why?", "some energy changed into heat", ["they were cooked", "the sun came out", "they lost all energy"], "Some energy becomes thermal energy."],
      ["mc", 3, "A marble rolls down a taller ramp. At the bottom it is...", "faster, with more energy", ["slower, with less energy", "the same speed", "stopped"], "A taller start gives more speed."],
      ["mc", 3, "Why are speed limits lower near schools?", "slower cars have less energy and stop more easily", ["slow cars are louder", "fast cars use less fuel", "it makes cars lighter"], "Less speed means less energy in a crash."],
      ["mc", 3, "A moving marble hits a still marble and stops. The second marble...", "starts moving, carrying the energy", ["stays still", "breaks into dust", "moves backward into the first"], "The energy is passed along."],
    ],
  },
  circuits4: {
    lesson: "Electricity flows in a **circuit**: a complete loop from the battery, through wires and devices, and back to the battery.\n\nIf there is a gap anywhere (an **open circuit**), the current stops and a bulb goes out. A **switch** opens and closes the gap.\n\n**Conductors** let electricity flow easily (copper, aluminium, steel, most metals). **Insulators** block it (plastic, rubber, glass, wood). Wires are metal inside and wrapped in plastic for safety.",
    hint: "Is there a complete loop made of conductors?",
    items: [
      ["mc", 1, "For a bulb to light, the circuit must be...", "a complete loop", ["broken in one place", "made of wood", "wet"], "Current only flows in a closed loop."],
      ["mc", 1, "Which material is a conductor?", "copper", ["plastic", "rubber", "wood"], "Metals like copper conduct electricity."],
      ["mc", 1, "Which material is an insulator?", "rubber", ["copper", "aluminium foil", "a steel nail"], "Rubber blocks electricity."],
      ["mc", 2, "What does a switch do?", "opens or closes a gap in the circuit", ["makes the battery bigger", "changes the bulb colour", "stores electricity"], "Switches control whether the loop is complete."],
      ["mc", 2, "Why are wires covered in plastic?", "plastic is an insulator and keeps us safe", ["plastic conducts better", "to make them heavier", "to make them glow"], "Insulation stops shocks."],
      ["multi", 2, "Select all the conductors.", ["a steel paperclip", "aluminium foil", "a copper wire"], ["a rubber band", "a plastic straw", "a wooden stick"], "Metals conduct electricity."],
      ["mc", 3, "A bulb does not light even though the battery is new. What is a likely cause?", "a wire is loose, so the loop is open", ["the wires are too shiny", "the bulb is too bright", "the battery is too strong"], "A gap stops the current."],
      ["mc", 3, "Pencil 'lead' (graphite) lets a little current through. Graphite is a...", "conductor", ["insulator"], "Graphite conducts, unlike most nonmetals."],
      ["mc", 3, "In a circuit, energy goes from the battery to the bulb, where it becomes...", "light and heat", ["sound only", "chemical energy only", "nothing"], "The bulb transforms electrical energy."],
    ],
  },
  lightEye: {
    lesson: "We see an object when **light reflects off it and enters our eyes**.\n\nLight travels in **straight lines** from a source like the sun or a lamp. When it hits an object, some of it bounces off. If that bounced light reaches your eye, you see the object.\n\nMirrors reflect light neatly, so we see images in them. We cannot see around corners because light does not bend around them on its own.",
    hint: "Trace the path: light source → object → eye.",
    items: [
      ["mc", 1, "How do we see a tree in daylight?", "sunlight bounces off the tree into our eyes", ["our eyes shine light on the tree", "the tree makes sound", "the tree glows by itself"], "Reflected light reaches our eyes."],
      ["mc", 1, "Light travels in...", "straight lines", ["circles", "zigzags only", "curly loops"], "Light goes straight unless something changes its path."],
      ["mc", 1, "A mirror lets you see behind you because it...", "reflects light", ["absorbs all light", "makes its own light", "bends sound"], "Mirrors bounce light."],
      ["mc", 2, "Why can't you see a friend hiding around a corner?", "light travels in straight lines", ["your friend is too quiet", "the corner is magnetic", "eyes only see up"], "The wall blocks the straight path of light."],
      ["mc", 2, "Which order is correct for seeing a book?", "lamp → book → eye", ["eye → book → lamp", "book → lamp → eye", "eye → lamp → book"], "Light starts at the source."],
      ["mc", 2, "A periscope uses two mirrors to...", "see over walls by reflecting light", ["make things hotter", "make sound louder", "create light"], "Mirrors redirect light."],
      ["mc", 3, "Why does a black shirt look black?", "it absorbs most light and reflects little", ["it reflects all colours", "it makes black light", "it is transparent"], "Little reflected light reaches the eye."],
      ["mc", 3, "In a totally dark room, a red ball looks...", "invisible (you cannot see it)", ["bright red", "white", "blue"], "With no light to reflect, nothing reaches your eye."],
      ["mc", 3, "Sunlight goes straight through a window. The glass is...", "transparent", ["opaque", "a mirror"], "Transparent materials let light through."],
    ],
  },
  energyTransform: {
    lesson: "Energy **changes form** all the time. This is called an **energy transformation**.\n\nA flashlight changes **chemical** energy (battery) to **electrical** energy to **light** and some heat. A toaster changes electrical energy to **thermal** energy. A wind turbine changes the **motion** energy of wind into electrical energy.\n\nIn every change, the total amount of energy stays the same, although some usually becomes heat that spreads out.",
    hint: "What form goes in, and what form comes out?",
    items: [
      ["mc", 1, "A toaster changes electrical energy mainly into...", "thermal energy", ["sound energy", "chemical energy", "nuclear energy"], "Toasters get hot."],
      ["mc", 1, "A lamp changes electrical energy into...", "light and heat", ["food", "chemical energy only", "motion only"], "Lamps glow and get warm."],
      ["mc", 1, "A wind turbine changes wind's motion energy into...", "electrical energy", ["chemical energy", "sound only", "food"], "Turbines drive generators."],
      ["mc", 2, "A solar panel changes light energy into...", "electrical energy", ["sound energy", "chemical energy", "motion energy"], "Solar cells make electricity from light."],
      ["mc", 2, "When you eat breakfast and then run, your body changes chemical energy into...", "motion energy and heat", ["light", "electricity for lamps", "sound only"], "Muscles use food energy to move."],
      ["mc", 2, "A speaker changes electrical energy into...", "sound energy", ["chemical energy", "light energy", "nuclear energy"], "Speakers vibrate to make sound."],
      ["ord", 3, "Put the energy forms in order for a battery-powered flashlight.", ["chemical", "electrical", "light"], "The battery's chemicals make current, which the bulb turns into light."],
      ["mc", 3, "A car engine burns fuel. The fuel's chemical energy becomes motion energy and...", "thermal energy (heat)", ["light only", "more fuel", "nothing else"], "Engines get hot."],
      ["mc", 3, "In a hydroelectric dam, falling water's motion energy becomes...", "electrical energy", ["chemical energy", "light only", "food"], "Turbines in the dam spin generators."],
    ],
  },
  heatConduct: {
    lesson: "Heat (thermal energy) moves from **warmer** things to **cooler** things.\n\nSome materials let heat move through them quickly. These are **thermal conductors**, such as metals. A metal spoon in hot soup gets hot fast.\n\nOther materials slow heat down. These are **thermal insulators**, such as wood, plastic, wool, foam and air. Pot handles and oven mitts use insulators to keep our hands safe.",
    hint: "Heat flows from hot to cold. Metals conduct; wood, plastic and wool insulate.",
    items: [
      ["mc", 1, "Which spoon gets hot fastest in hot soup?", "a metal spoon", ["a wooden spoon", "a plastic spoon"], "Metal is a good heat conductor."],
      ["mc", 1, "Oven mitts are made of thick cloth because cloth is a good...", "insulator", ["conductor", "magnet", "mirror"], "Insulators slow heat flow."],
      ["mc", 1, "Heat moves from...", "warmer things to cooler things", ["cooler things to warmer things", "nowhere", "only up"], "Heat always flows from hot to cold."],
      ["mc", 2, "Why do pots often have plastic or wooden handles?", "they are insulators and stay cooler to touch", ["they conduct heat well", "they are shiny", "they cook food faster"], "Insulating handles protect hands."],
      ["mc", 2, "You hold an ice cube. Your hand feels cold because...", "heat moves from your hand into the ice", ["cold moves into your hand", "ice is magnetic", "nothing moves"], "Heat leaves your warm hand."],
      ["mc", 2, "A wool sweater keeps you warm by...", "slowing the heat leaving your body", ["making heat itself", "conducting heat away fast", "reflecting sound"], "Wool traps air, which insulates."],
      ["mc", 3, "Which cup keeps hot cocoa warm longest?", "a foam cup with a lid", ["a thin metal cup without a lid", "a paper plate", "an open glass jar"], "Foam and lids slow heat loss."],
      ["mc", 3, "A metal bench feels colder than a wooden bench at the same temperature because...", "metal conducts heat away from your skin faster", ["metal is actually colder", "wood makes heat", "metal is wet"], "Faster heat flow out of your skin feels colder."],
      ["mc", 3, "A cold drink is left in a warm room. Over time it...", "warms up to room temperature", ["gets colder", "stays the same forever", "freezes"], "Heat flows from the room into the drink."],
    ],
  },
  /* ---------------- Grade 5 ---------------- */
  mixtures: {
    lesson: "A **mixture** is two or more substances mixed together where each keeps its own properties. Trail mix, sand and iron filings, and salad are mixtures; you can separate the parts.\n\nA **solution** is a special mixture where one substance **dissolves** evenly into another, like salt or sugar in water. The dissolved substance is the **solute** and the liquid is the **solvent**.\n\nMixtures can be separated by physical methods: **sieving** (by size), a **magnet** (iron), **filtering** (solid from liquid) and **evaporation** (to get a dissolved solid back).",
    hint: "Think about which property differs between the parts: size, magnetism, or dissolving.",
    items: [
      ["mc", 1, "Sugar stirred into water until you cannot see it forms a...", "solution", ["pure element", "solid", "gas"], "The sugar dissolved evenly."],
      ["mc", 1, "Which is a mixture you can easily pick apart by hand?", "trail mix", ["salt water", "pure gold", "distilled water"], "You can see and separate the pieces."],
      ["mc", 1, "How can you separate iron filings from sand?", "use a magnet", ["add water and stir", "freeze it", "shake it in the dark"], "Iron is magnetic; sand is not."],
      ["mc", 2, "How can you get salt back from salt water?", "evaporate the water", ["use a magnet", "use a sieve", "freeze it quickly"], "The water leaves and the salt stays."],
      ["mc", 2, "In salt water, the salt is the...", "solute", ["solvent", "filter", "mixture"], "The solute is what dissolves."],
      ["mc", 2, "Which tool separates pebbles from fine sand?", "a sieve (screen)", ["a magnet", "a thermometer", "a balance"], "A sieve separates by size."],
      ["mc", 3, "Muddy water is poured through filter paper. What passes through?", "the water", ["the mud", "both stay behind", "nothing"], "Filter paper traps solid particles."],
      ["mc", 3, "Which will dissolve faster in water?", "sugar in warm water, stirred", ["a sugar cube in cold, still water", "sand in water", "a stone in water"], "Heat and stirring speed dissolving."],
      ["multi", 3, "Select all the solutions.", ["salt water", "sugar water", "air"], ["sand and water", "a bowl of cereal and milk", "oil and water"], "In a solution the parts are evenly mixed at the particle level."],
    ],
  },
  identifyProps: {
    lesson: "Scientists **identify** materials by measuring their **properties**.\n\nUseful properties include colour, hardness, **reflectivity** (shiny or dull), **electrical conductivity**, **thermal conductivity**, response to **magnets**, **solubility** (does it dissolve in water?), and the temperature at which it melts or boils.\n\nOne property is often not enough. Two white powders might look the same, but only one dissolves in water or fizzes with vinegar.",
    hint: "Which test would give a different result for the two materials?",
    items: [
      ["mc", 1, "Which property can a magnet test?", "whether a material is attracted to magnets", ["its colour", "its smell", "its taste"], "A magnet test checks magnetism."],
      ["mc", 1, "A material is shiny, bends without breaking, and conducts electricity. It is probably a...", "metal", ["plastic", "wood", "glass"], "These are typical metal properties."],
      ["mc", 1, "Which test shows whether a powder is soluble?", "stir it into water and see if it disappears", ["weigh it", "look at its colour", "hold a magnet near it"], "Solubility means dissolving."],
      ["mc", 2, "Two white powders look alike. Which is a safe way to tell them apart in a lab?", "test how each dissolves in water and reacts with vinegar", ["taste them", "sniff them up close", "check only their colour"], "We never taste lab samples."],
      ["mc", 2, "Baking soda fizzes with vinegar but cornstarch does not. Adding vinegar tests...", "how a substance reacts", ["its magnetism", "its length", "its temperature"], "Reactivity is a property."],
      ["mc", 2, "Which material would a circuit tester show as a conductor?", "aluminium foil", ["a rubber eraser", "a plastic ruler", "a cotton string"], "Aluminium conducts."],
      ["mc", 3, "A mystery metal is not attracted to a magnet. It could be...", "aluminium", ["iron", "steel", "nickel"], "Aluminium is not magnetic; iron, steel and nickel are."],
      ["mc", 3, "Ice and candle wax are both solids, but they melt at very different temperatures. Which property separates them?", "melting point", ["colour", "shape", "smell"], "Melting points differ by substance."],
      ["mc", 3, "Why do scientists use several properties to identify a material?", "different materials can share one property", ["one property is always enough", "properties change daily", "it is quicker"], "Combining tests narrows it down."],
    ],
  },
  chemPhys5: {
    lesson: "In a **physical change** a material changes shape, size or state, but it is still the same substance. Cutting paper, melting ice and dissolving sugar are physical changes.\n\nIn a **chemical change** (a reaction) the particles rearrange to make one or more **new substances** with new properties. Burning wood, rusting iron, baking a cake, and vinegar fizzing with baking soda are chemical changes.\n\nSigns of a chemical change include a new colour, gas bubbles, a new smell, light, a temperature change, or a solid forming when two liquids mix.",
    hint: "Is a new substance made, or is it the same stuff in a different form?",
    items: [
      ["mc", 1, "Cutting paper into pieces is a...", "physical change", ["chemical change"], "It is still paper."],
      ["mc", 1, "Burning a log is a...", "chemical change", ["physical change"], "Burning makes ash, smoke and gases: new substances."],
      ["mc", 1, "Melting ice is a...", "physical change", ["chemical change"], "Water is still water."],
      ["mc", 1, "A nail rusting is a...", "chemical change", ["physical change"], "Rust is a new substance."],
      ["mc", 2, "Vinegar and baking soda fizz and make bubbles. This is a...", "chemical change", ["physical change"], "Gas bubbles show a new substance formed."],
      ["mc", 2, "Dissolving sugar in tea is a...", "physical change", ["chemical change"], "The sugar is still sugar, just spread out."],
      ["mc", 2, "Which is a sign of a chemical change?", "a new smell and colour appear", ["it changes shape", "it is cut in half", "it melts"], "New properties mean a new substance."],
      ["mc", 3, "Baking bread is a chemical change because...", "the dough turns into new substances with new properties", ["it gets bigger", "it is cut", "it was mixed"], "Heat causes reactions in the dough."],
      ["mc", 3, "Water boiling into steam is a...", "physical change", ["chemical change"], "Steam is still water."],
      ["multi", 3, "Select all the chemical changes.", ["frying an egg", "a match burning", "milk going sour"], ["crushing a can", "freezing juice", "tearing cloth"], "Each of these makes new substances."],
    ],
  },
  gravity5: {
    lesson: "Earth's **gravity** pulls objects **toward the centre of the Earth**, so everywhere on Earth 'down' means toward the centre.\n\nThe force of gravity on an object is its **weight**. Objects with more mass have more weight.\n\nGravity also holds the Moon in orbit around Earth and the planets in orbit around the Sun. The Sun's gravity is huge because its mass is huge.",
    hint: "Gravity pulls toward the centre of a massive object.",
    items: [
      ["mc", 1, "Earth's gravity pulls objects toward...", "the centre of the Earth", ["the North Pole", "the Moon", "the sky"], "Down is toward the centre."],
      ["mc", 1, "The force of gravity on you is called your...", "weight", ["height", "speed", "temperature"], "Weight is the pull of gravity."],
      ["mc", 1, "A ball dropped in Brazil falls...", "toward the ground", ["toward the sky", "sideways to the north", "it floats"], "Gravity points to Earth's centre everywhere."],
      ["mc", 2, "What keeps the Moon in orbit around Earth?", "Earth's gravity", ["the Moon's light", "wind", "magnetism"], "Gravity pulls the Moon toward Earth."],
      ["mc", 2, "Which object has more weight on Earth?", "a 10 kg bag of rice", ["a 1 kg bag of rice"], "More mass means more weight."],
      ["tf", 2, "There is no gravity on the Moon.", false, "The Moon has gravity, about one-sixth of Earth's."],
      ["mc", 3, "Why do planets orbit the Sun?", "the Sun's gravity pulls on them", ["the planets are magnetic", "the Sun pushes them away", "they are tied together"], "The Sun has enormous mass and gravity."],
      ["mc", 3, "A drawing shows Earth with people standing at the top and bottom. Which way is 'down' for each person?", "toward Earth's centre", ["toward the bottom of the page", "toward the top of the page", "toward the Sun"], "Down always points to Earth's centre."],
      ["mc", 3, "An astronaut has the same mass on the Moon, but her weight is...", "less", ["more", "the same"], "The Moon's gravity is weaker."],
    ],
  },
  particles: {
    lesson: "All matter is made of **particles** far too small to see, even with a magnifying glass.\n\nWe can find evidence for them. When sugar dissolves, it seems to vanish, yet the water tastes sweet, so the sugar is still there as tiny bits. Air is made of particles too: it fills a balloon and pushes on its walls.\n\nIn solids particles are packed tightly and vibrate in place; in liquids they are close but slide past each other; in gases they are far apart and zoom around.",
    hint: "Think about tiny invisible particles and how they behave.",
    items: [
      ["mc", 1, "Matter is made of particles that are...", "too small to see", ["as big as marbles", "only in solids", "only in gases"], "Particles are far too small for our eyes."],
      ["mc", 1, "A balloon gets bigger when you blow into it because...", "air particles fill it and push on its walls", ["the rubber grows", "your breath is solid", "it gets lighter"], "Gas particles push on the walls."],
      ["mc", 1, "Sugar dissolves in water and you cannot see it. Is the sugar still there?", "yes, as tiny particles mixed in the water", ["no, it is gone forever", "it turned to air", "it turned to salt"], "The water still tastes sweet."],
      ["mc", 2, "In a solid, the particles are...", "packed tightly and vibrate in place", ["far apart and fast", "sliding freely", "not moving at all"], "Solids keep their shape."],
      ["mc", 2, "In a gas, the particles are...", "far apart and moving quickly", ["packed in rows", "touching and still", "stuck together"], "Gases spread out."],
      ["mc", 2, "You can smell perfume across a room because...", "its particles spread through the air", ["sound carries the smell", "the bottle walks over", "light carries smells"], "Particles move and spread."],
      ["mc", 3, "When water is heated, its particles...", "move faster", ["move slower", "get bigger", "disappear"], "Heat speeds up particles."],
      ["mc", 3, "Why can you squash the air in a syringe but not much water?", "air particles have big spaces between them", ["water is lighter", "air is a solid", "water has no particles"], "Gas particles can be pushed closer."],
      ["mc", 3, "Which is evidence that air has mass?", "a pumped-up ball weighs a little more than a flat one", ["air is invisible", "wind is cold", "air smells"], "Adding air adds mass."],
    ],
  },
  /* ---------------- Grade 6 ---------------- */
  heatTransfer: {
    lesson: "Thermal energy moves in three ways.\n\n**Conduction**: energy passes by direct contact, particle to particle. A metal pan handle gets hot from the burner.\n\n**Convection**: a warm fluid (liquid or gas) rises and cooler fluid sinks, forming a circulating **current**. This heats a room from a radiator and drives sea breezes.\n\n**Radiation**: energy travels as electromagnetic waves (mostly infrared) and needs no material at all. The Sun warms Earth across empty space this way, and you feel warmth from a campfire on your face.",
    hint: "Touching = conduction; moving fluid = convection; waves through space = radiation.",
    items: [
      ["mc", 1, "A spoon in hot cocoa gets hot. This is...", "conduction", ["convection", "radiation"], "Heat passes through the spoon by contact."],
      ["mc", 1, "The Sun warms the Earth through space by...", "radiation", ["conduction", "convection"], "Space has almost no particles; only radiation crosses it."],
      ["mc", 1, "Warm air rising from a heater and cool air sinking is...", "convection", ["conduction", "radiation"], "Moving fluid currents carry heat."],
      ["mc", 2, "You feel warmth on your face from a campfire a few metres away. This is mainly...", "radiation", ["conduction", "convection"], "Infrared waves travel to your skin."],
      ["mc", 2, "Water at the bottom of a pot heats, rises, cools, and sinks again. This is...", "convection", ["conduction", "radiation"], "A convection current forms."],
      ["mc", 2, "Your hand on a cold window loses heat by...", "conduction", ["convection", "radiation"], "Direct contact."],
      ["mc", 3, "Why are heaters often placed low in a room?", "warm air rises and sets up convection currents", ["heat sinks", "radiation only goes down", "conduction needs height"], "Rising warm air circulates through the room."],
      ["mc", 3, "A vacuum flask has a vacuum gap between its walls. The vacuum mainly stops...", "conduction and convection", ["radiation only", "gravity", "evaporation of the lid"], "No particles means no conduction or convection; shiny walls cut radiation."],
      ["mc", 3, "Sand heats quickly in the sun and the air above it rises; cooler sea air flows in. This sea breeze is an example of...", "convection", ["conduction", "radiation"], "Uneven heating drives air currents."],
      ["multi", 3, "Select all the examples of conduction.", ["an ice pack cooling a sprained ankle", "a hot pan burning a finger", "a metal rod getting warm at the far end"], ["the Sun tanning skin", "a hot-air balloon rising", "warmth felt from a heat lamp"], "Conduction needs direct contact."],
    ],
  },
  thermal: {
    lesson: "**Temperature** measures the average motion (kinetic energy) of the particles in a substance. Faster particles mean higher temperature.\n\n**Thermal energy** is the total kinetic energy of all the particles. A bathtub of warm water has more thermal energy than a cup of boiling water, because it has so many more particles.\n\nWhen two objects touch, energy flows from the higher temperature to the lower until they reach the **same temperature** (thermal equilibrium). Adding energy to a substance raises its temperature or changes its state.",
    hint: "Temperature is about average particle speed; thermal energy also depends on how much material there is.",
    items: [
      ["mc", 1, "When a substance is heated, its particles...", "move faster", ["move slower", "stop", "shrink"], "Heating raises particle motion."],
      ["mc", 1, "Temperature measures...", "the average motion energy of particles", ["the size of an object", "how heavy something is", "the colour of something"], "Faster particles, higher temperature."],
      ["mc", 1, "A hot cup of tea is left in a cool room. Energy flows...", "from the tea to the room", ["from the room to the tea", "nowhere"], "Energy flows from hotter to cooler."],
      ["mc", 2, "Which has more thermal energy?", "a swimming pool at 25 °C", ["a cup of water at 25 °C"], "Same temperature, many more particles."],
      ["mc", 2, "A warm spoon is placed in cold water. Eventually...", "they reach the same temperature", ["the spoon gets hotter", "the water gets colder than before forever", "nothing changes"], "They reach thermal equilibrium."],
      ["mc", 2, "Which has particles with the highest average speed?", "water at 90 °C", ["water at 40 °C", "water at 10 °C", "ice at −5 °C"], "Highest temperature means fastest average motion."],
      ["mc", 3, "A 1 kg block and a 2 kg block of the same metal get the same energy. Which warms more?", "the 1 kg block", ["the 2 kg block", "they warm the same"], "The energy is shared among fewer particles."],
      ["mc", 3, "While ice is melting at 0 °C, added energy goes into...", "breaking the solid structure, so the temperature stays at 0 °C", ["raising the temperature quickly", "making the ice colder", "nothing"], "During a change of state temperature stays constant."],
      ["mc", 3, "Equal amounts of water at 20 °C and 60 °C are mixed. The final temperature is about...", "40 °C", ["80 °C", "20 °C", "60 °C"], "Equal amounts settle halfway."],
    ],
  },
  /* ---------------- Grade 7 ---------------- */
  classifyMatter: {
    lesson: "An **element** is a pure substance made of only one kind of atom (oxygen O₂, iron Fe, gold Au). Elements are listed on the periodic table.\n\nA **compound** is a pure substance made of two or more elements **chemically bonded** in a fixed ratio (water H₂O, carbon dioxide CO₂, table salt NaCl). A compound has properties very different from its elements.\n\nA **mixture** combines substances physically, in any proportion, and can be separated by physical means (air, salt water, granite). **Molecules** are groups of atoms bonded together; they may be elements (O₂) or compounds (H₂O).",
    hint: "One kind of atom = element; elements bonded in a fixed ratio = compound; physically combined = mixture.",
    items: [
      ["mc", 1, "Gold (Au) is...", "an element", ["a compound", "a mixture"], "Only one kind of atom."],
      ["mc", 1, "Water (H₂O) is...", "a compound", ["an element", "a mixture"], "Hydrogen and oxygen bonded in a fixed 2:1 ratio."],
      ["mc", 1, "Salad is...", "a mixture", ["an element", "a compound"], "The parts are just tossed together."],
      ["mc", 2, "Oxygen gas (O₂) is made of molecules. It is...", "an element", ["a compound", "a mixture"], "Both atoms are oxygen."],
      ["mc", 2, "Carbon dioxide (CO₂) is...", "a compound", ["an element", "a mixture"], "Carbon and oxygen are chemically bonded."],
      ["mc", 2, "Air is...", "a mixture", ["an element", "a compound"], "Air is mostly nitrogen and oxygen, not bonded together."],
      ["mc", 3, "Sodium is a reactive metal and chlorine is a toxic gas, but sodium chloride is table salt. This shows that...", "a compound has different properties from its elements", ["compounds are mixtures", "elements never react", "salt is an element"], "Bonding creates new properties."],
      ["mc", 3, "Which can be separated by filtering or evaporation?", "salt water", ["pure water", "carbon dioxide", "pure iron"], "Mixtures separate physically."],
      ["mc", 3, "A pure sample has a fixed composition and can be broken down only by a chemical reaction. It is...", "a compound", ["a mixture", "an element"], "Compounds need reactions to separate."],
      ["multi", 3, "Select all the compounds.", ["NaCl", "CH₄", "H₂O"], ["O₂", "Fe", "air"], "Compounds contain two or more elements bonded together."],
    ],
  },
  rxnEvidence: {
    lesson: "In a **chemical reaction**, atoms of the starting substances (**reactants**) rearrange to form new substances (**products**). No atoms are created or destroyed, so total mass is conserved.\n\nEvidence that a reaction has happened: a **gas** forms (bubbles not caused by boiling), a **precipitate** (solid) forms when two solutions mix, an unexpected **colour change**, **light** or a **temperature change**, or a new **odour**.\n\nOne sign alone is not proof (boiling makes bubbles too), so chemists look for several clues and test the properties of the products.",
    hint: "Did a new substance form? Look for gas, precipitate, colour, light, temperature or odour.",
    items: [
      ["mc", 1, "Two clear liquids are mixed and a cloudy yellow solid appears. This solid is called a...", "precipitate", ["solvent", "solute", "catalyst"], "A precipitate forms in some reactions."],
      ["mc", 1, "In a reaction, the starting substances are called...", "reactants", ["products", "solutions", "mixtures"], "Reactants react to form products."],
      ["mc", 1, "Which is evidence of a chemical reaction?", "bubbles forming when a fizzy tablet is dropped in water", ["ice melting", "a glass breaking", "water boiling"], "Gas made by a new substance."],
      ["mc", 2, "A steel wool pad turns reddish-brown and flaky in damp air. This shows...", "a new substance (rust) formed", ["a physical change", "the steel melted", "nothing happened"], "Rusting is a reaction with oxygen and water."],
      ["mc", 2, "Why are bubbles in boiling water NOT evidence of a reaction?", "they are just water vapour, the same substance", ["boiling makes new elements", "bubbles are always a reaction", "the water gets heavier"], "Boiling is a change of state."],
      ["mc", 2, "A glow stick gives off light after being bent. The light is evidence of...", "a chemical reaction", ["melting", "dissolving", "evaporation"], "Chemicals mixing produce light."],
      ["mc", 3, "In a sealed bag, baking soda and vinegar react and the bag puffs up. The total mass...", "stays the same", ["increases", "decreases"], "Atoms are conserved in a closed system."],
      ["mc", 3, "An instant cold pack gets cold when squeezed. The temperature drop shows a process that...", "absorbs energy from the surroundings", ["releases energy", "involves no change", "creates new atoms"], "A temperature change signals energy moving in or out."],
      ["mc", 3, "A model shows 4 H atoms and 2 O atoms before a reaction. How many O atoms are in the products?", "2", ["4", "6", "0"], "Atoms are rearranged, never lost."],
    ],
  },
  safety7: {
    lesson: "Good lab work starts with safety.\n\nWear **goggles** whenever chemicals, heat or flying objects are involved. Tie back long hair, roll up loose sleeves and wear closed-toe shoes. **Never eat or drink** in the lab, and never taste chemicals.\n\nTo smell a substance, **waft** the vapour toward your nose with your hand. Point test tubes away from people when heating. Report every spill, cut, burn or broken glass to the teacher at once, and know where the **eyewash station**, **fire extinguisher** and **safety shower** are. Dispose of chemicals as instructed, never down the sink unless told.",
    hint: "Choose the action that protects you and others, and follow the teacher's instructions.",
    items: [
      ["mc", 1, "When should you wear safety goggles in a lab?", "whenever working with chemicals, heat or glass", ["only when the teacher is watching", "never", "only on Fridays"], "Eye protection is always needed for those hazards."],
      ["mc", 1, "Is it OK to eat a snack at your lab bench?", "no, never eat or drink in the lab", ["yes, if you are quick", "yes, if you wash it", "only chips"], "Food can pick up chemicals."],
      ["mc", 1, "You break a glass beaker. What should you do first?", "tell the teacher and do not pick it up with bare hands", ["hide it", "pick up the pieces with your fingers", "keep working"], "Broken glass needs proper clean-up."],
      ["mc", 2, "How should you smell a chemical?", "waft the vapour toward your nose with your hand", ["put your nose right over it", "take a deep sniff from the bottle", "taste it instead"], "Wafting avoids breathing a strong dose."],
      ["mc", 2, "A chemical splashes in your eye. Go straight to the...", "eyewash station and rinse for at least 15 minutes", ["sink to drink water", "fire extinguisher", "window"], "Flushing quickly limits damage."],
      ["mc", 2, "When heating a test tube, point the open end...", "away from yourself and others", ["at your partner", "at your face", "at the ceiling light"], "Hot liquid can spurt out."],
      ["mc", 3, "Long hair should be tied back in the lab because...", "it could catch fire or fall into chemicals", ["it looks neater only", "it makes you faster", "it is a rule with no reason"], "Loose hair near flames is dangerous."],
      ["mc", 3, "What should you do with leftover chemicals?", "follow the teacher's disposal instructions", ["pour them all down the sink", "take them home", "mix them together"], "Some chemicals need special disposal."],
      ["mc", 3, "A small fire starts in a beaker. The best first step is to...", "alert the teacher at once", ["blow on it", "throw water on it whatever the chemical", "leave quietly without telling anyone"], "Some chemical fires spread with water; the teacher knows the right method."],
      ["ord", 3, "Order the steps for ending a lab session.", ["turn off heat sources", "dispose of chemicals and clean your bench", "wash your hands"], "Make it safe, clear up, then wash hands last."],
    ],
  },
  design7: {
    lesson: "Engineers solve problems by designing solutions.\n\nFirst they define the problem clearly, including the **criteria** (what the solution must do to succeed) and the **constraints** (limits such as cost, time, materials, size and safety).\n\nThey brainstorm several ideas, choose the most promising using the criteria, build a **prototype**, test it, collect data and **iterate**: improve and test again. Comparing designs fairly means testing them under the same conditions.",
    hint: "Criteria = goals for success; constraints = limits you must work within.",
    items: [
      ["mc", 1, "A bridge 'must hold 5 kg'. This is a...", "criterion", ["constraint", "hypothesis", "conclusion"], "It describes what success looks like."],
      ["mc", 1, "'You may only use 20 straws.' This is a...", "constraint", ["criterion", "variable", "prototype"], "It limits the materials."],
      ["mc", 1, "A first working model built to test an idea is a...", "prototype", ["constraint", "theory", "criterion"], "Prototypes are tested and improved."],
      ["mc", 2, "After testing, a design fails. What should the engineer do next?", "analyse the results and improve the design", ["give up", "hide the results", "change the criteria to match"], "Iteration improves designs."],
      ["mc", 2, "Two parachute designs are compared. To be fair they should be dropped...", "from the same height with the same load", ["from different heights", "with different loads", "on different days in different winds"], "Control all other variables."],
      ["mc", 2, "Which is a constraint for a school garden project?", "a budget of 50 dollars", ["plants must get enough water", "the garden should grow vegetables", "students should enjoy it"], "Budgets limit options."],
      ["mc", 3, "Why do engineers brainstorm many ideas before building?", "to compare options and pick the best one for the criteria", ["to waste time", "because the first idea is always wrong", "to avoid testing"], "More ideas improve the chance of a good solution."],
      ["mc", 3, "Three insulated cup designs hold hot water. After 20 minutes the water is at 52 °C, 61 °C and 47 °C. Which design insulated best?", "the 61 °C cup", ["the 52 °C cup", "the 47 °C cup"], "It lost the least heat."],
      ["mc", 3, "A design meets all criteria but costs twice the budget limit. It...", "does not meet the constraints, so it must be redesigned", ["is perfect", "should be built anyway", "meets all requirements"], "Constraints must also be satisfied."],
    ],
  },
  /* ---------------- Grade 8 ---------------- */
  newton: {
    lesson: "**Newton's first law** (inertia): an object at rest stays at rest and a moving object keeps moving at the same speed in a straight line **unless a net force acts on it**.\n\n**Newton's second law**: the acceleration of an object is proportional to the net force and inversely proportional to its mass: $F = ma$. More force, more acceleration; more mass, less acceleration.\n\n**Newton's third law**: forces come in pairs. When object A pushes on B, B pushes back on A with an **equal and opposite** force. The two forces act on **different** objects, so they do not cancel.",
    hint: "Inertia → 1st law; F = ma → 2nd law; equal and opposite pairs → 3rd law.",
    items: [
      ["mc", 1, "A passenger lurches forward when a bus brakes suddenly. Which law explains this?", "first law (inertia)", ["second law", "third law"], "The body keeps moving forward."],
      ["mc", 1, "A rocket pushes gas down and the gas pushes the rocket up. Which law?", "third law", ["first law (inertia)", "second law"], "Action-reaction pair."],
      ["mc", 1, "The same push gives an empty cart more acceleration than a full cart. Which law?", "second law", ["first law (inertia)", "third law"], "More mass, less acceleration for the same force."],
      ["mc", 2, "A hockey puck slides across smooth ice at a nearly constant speed. Why?", "almost no net force acts on it", ["a force keeps pushing it", "it has no mass", "gravity pushes it forward"], "No net force means constant velocity."],
      ["mc", 2, "You push a wall with 50 N. The wall pushes you with...", "50 N in the opposite direction", ["0 N", "100 N", "25 N"], "Third-law pairs are equal and opposite."],
      ["mc", 2, "Doubling the net force on an object (same mass) makes its acceleration...", "double", ["halve", "stay the same", "four times bigger"], "a = F/m."],
      ["mc", 3, "Why don't action and reaction forces cancel?", "they act on different objects", ["they are unequal", "they point the same way", "one is always zero"], "Forces cancel only when acting on the same object."],
      ["mc", 3, "A car moves at constant velocity on a highway. The net force on it is...", "zero", ["forward", "backward", "equal to its weight"], "Constant velocity means balanced forces."],
      ["mc", 3, "Seatbelts protect passengers mainly because...", "the belt supplies the force to slow the body along with the car", ["the third law makes cars lighter", "gravity turns off in a crash", "friction with the seat is enough"], "Without a belt, inertia keeps the body moving."],
      ["mc", 3, "A 2 kg ball and a 4 kg ball feel the same net force. The 2 kg ball's acceleration is...", "twice as large", ["half as large", "the same", "four times as large"], "Half the mass, twice the acceleration."],
    ],
  },
  /* ---------------- Grade 11 ---------------- */
  endoexo: {
    lesson: "Every reaction involves breaking bonds (which **absorbs** energy) and forming bonds (which **releases** energy).\n\nIn an **exothermic** reaction more energy is released than absorbed, so energy flows out to the surroundings: they get warmer and the enthalpy change $\\Delta H$ is **negative**. Combustion, respiration and neutralisation are exothermic.\n\nIn an **endothermic** reaction energy flows in from the surroundings: they get cooler and $\\Delta H$ is **positive**. Photosynthesis, thermal decomposition of limestone and dissolving ammonium nitrate (cold packs) are endothermic.\n\nOn an energy diagram, exothermic products sit **below** the reactants; endothermic products sit **above**. The hump between is the **activation energy**.",
    hint: "Surroundings warm up → exothermic (ΔH < 0). Surroundings cool → endothermic (ΔH > 0).",
    items: [
      ["mc", 1, "A reaction makes its beaker feel hot. It is...", "exothermic", ["endothermic"], "Energy is released to the surroundings."],
      ["mc", 1, "A cold pack gets cold when activated. The process is...", "endothermic", ["exothermic"], "It absorbs energy from your hand."],
      ["mc", 1, "Burning methane in a gas stove is...", "exothermic", ["endothermic"], "Combustion releases energy."],
      ["mc", 2, "For an exothermic reaction, ΔH is...", "negative", ["positive", "zero"], "The system loses enthalpy."],
      ["mc", 2, "Photosynthesis stores the Sun's energy in glucose. It is...", "endothermic", ["exothermic"], "It absorbs light energy."],
      ["mc", 2, "On an energy diagram, the products of an endothermic reaction are...", "higher in energy than the reactants", ["lower than the reactants", "at the same level"], "Energy was absorbed."],
      ["mc", 3, "Bond breaking is always...", "endothermic", ["exothermic"], "Energy is needed to pull atoms apart."],
      ["mc", 3, "A reaction absorbs 680 kJ breaking bonds and releases 930 kJ forming bonds. ΔH is...", "−250 kJ (exothermic)", ["+250 kJ (endothermic)", "+1610 kJ", "−1610 kJ"], "ΔH = 680 − 930 = −250 kJ."],
      ["mc", 3, "The energy barrier that must be overcome for reactants to react is the...", "activation energy", ["enthalpy of reaction", "bond length", "specific heat"], "The hump on the energy diagram."],
      ["mc", 3, "A reaction has ΔH = +92 kJ. Its reverse reaction has ΔH =", "−92 kJ", ["+92 kJ", "0 kJ", "+184 kJ"], "Reversing a reaction flips the sign of ΔH."],
    ],
  },
  rates: {
    lesson: "The **rate** of a reaction is how fast reactants are used up or products are made. Collision theory says particles must **collide** with enough energy (at least the **activation energy**) and the right orientation.\n\nRates increase with: higher **temperature** (faster particles, more energetic collisions), higher **concentration** or gas **pressure** (more frequent collisions), greater **surface area** (powder instead of a lump), and a **catalyst**, which provides a pathway with a lower activation energy and is not used up.\n\nA rough rule of thumb: many reactions go about twice as fast for every 10 °C rise.",
    hint: "Ask: does the change make collisions more frequent or more energetic, or lower the activation energy?",
    items: [
      ["mc", 1, "Which speeds up most reactions?", "raising the temperature", ["lowering the temperature", "using bigger lumps", "diluting the reactants"], "Hotter particles collide harder and more often."],
      ["mc", 1, "Powdered sugar dissolves and reacts faster than a sugar cube because of...", "greater surface area", ["lower temperature", "a catalyst", "less mass"], "More exposed particles can collide."],
      ["mc", 1, "A catalyst speeds up a reaction by...", "lowering the activation energy", ["raising the temperature", "being used up", "adding more reactant"], "It offers an easier pathway."],
      ["mc", 2, "Food in a fridge spoils more slowly because...", "lower temperature slows the reactions", ["the fridge is dark", "the fridge adds catalysts", "the food gets bigger"], "Cold slows reaction rates."],
      ["mc", 2, "Using more concentrated acid on zinc makes bubbles form faster because...", "acid particles collide with the zinc more often", ["zinc gets hotter", "the zinc gets bigger", "the acid becomes a catalyst"], "More particles per volume, more collisions."],
      ["mc", 2, "Is a catalyst consumed in a reaction?", "no, it is regenerated at the end", ["yes, completely", "yes, half of it"], "Catalysts are not used up."],
      ["mc", 3, "Enzymes in your body are...", "biological catalysts", ["reactants that are used up", "products of digestion only", "inhibitors only"], "Enzymes lower activation energies."],
      ["mc", 3, "According to collision theory, which collisions lead to a reaction?", "collisions with enough energy and the correct orientation", ["every collision", "only slow collisions", "collisions between identical particles"], "Effective collisions need both."],
      ["mc", 3, "A reaction takes 80 s at 20 °C. Using the 'doubles every 10 °C' rule of thumb, about how long at 40 °C?", "20 s", ["40 s", "160 s", "10 s"], "Two doublings of rate: 80 → 40 → 20 s."],
      ["mc", 3, "Grain dust in a silo can explode while a pile of grain only smoulders. The key factor is...", "the huge surface area of the dust", ["the colour of grain", "a lower temperature", "less oxygen"], "Fine powders react extremely fast."],
    ],
  },
  /* ---------------- Grade 12 ---------------- */
  acidsBases: {
    lesson: "**Arrhenius** definition: acids produce H⁺ (really H₃O⁺) in water; bases produce OH⁻.\n\n**Brønsted–Lowry** definition: an acid is a proton (H⁺) **donor** and a base is a proton **acceptor**. After donating, an acid becomes its **conjugate base**; after accepting, a base becomes its **conjugate acid**.\n\n**Strong** acids (HCl, HNO₃, the first proton of H₂SO₄) ionise completely in water; **weak** acids (acetic acid, HF, carbonic acid) ionise only partly. At 25 °C acids have pH < 7, bases pH > 7, and a neutral solution has pH 7. Acid + base → salt + water is **neutralisation**.",
    hint: "Who gives away H⁺ and who takes it? Strong = fully ionised.",
    items: [
      ["mc", 1, "A solution with pH 3 is...", "acidic", ["basic", "neutral"], "pH below 7 is acidic."],
      ["mc", 1, "A solution with pH 11 is...", "basic", ["acidic", "neutral"], "pH above 7 is basic."],
      ["mc", 1, "In the Brønsted–Lowry model, an acid is a...", "proton donor", ["proton acceptor", "electron donor", "hydroxide acceptor"], "Acids give away H⁺."],
      ["mc", 2, "In NH₃ + H₂O ⇌ NH₄⁺ + OH⁻, which species acts as the base?", "NH₃", ["H₂O", "NH₄⁺", "OH⁻"], "NH₃ accepts a proton from water."],
      ["mc", 2, "The conjugate base of HNO₃ is...", "NO₃⁻", ["H₂NO₃⁺", "HNO₂", "OH⁻"], "Remove one H⁺."],
      ["mc", 2, "Which is a strong acid?", "HCl", ["CH₃COOH", "HF", "H₂CO₃"], "HCl ionises completely in water."],
      ["mc", 3, "In HCO₃⁻ + H₂O ⇌ H₂CO₃ + OH⁻, water acts as...", "an acid", ["a base", "a salt", "a spectator"], "Water donates a proton to HCO₃⁻."],
      ["mc", 3, "The conjugate acid of HPO₄²⁻ is...", "H₂PO₄⁻", ["PO₄³⁻", "H₃PO₄", "HPO₄⁻"], "Add one H⁺: the charge goes up by 1."],
      ["mc", 3, "Hydrochloric acid reacts with sodium hydroxide. The products are...", "sodium chloride and water", ["hydrogen and oxygen", "chlorine and sodium", "sodium hydride and HOCl"], "Neutralisation forms a salt and water."],
      ["mc", 3, "0.1 M acetic acid has a higher pH than 0.1 M HCl because acetic acid...", "is a weak acid that ionises only partly", ["is a base", "is more concentrated", "contains no hydrogen"], "Fewer H⁺ ions are released."],
    ],
  },
};

const bandFilter = (level) => L(level, [[(lv) => lv === 1, (lv) => lv <= 2], [(lv) => lv <= 2], [() => true], [(lv) => lv >= 2], [(lv) => lv === 3, (lv) => lv >= 2]]);

G["sp.bank"] = {
  lesson: (p = {}) => (BANKS[p.topic] || {}).lesson || "",
  gen(r, level, p = {}) {
    const B = BANKS[p.topic];
    let idx = [];
    for (const f of bandFilter(level)) { idx = B.items.map((it, i) => (f(it[1]) ? i : -1)).filter((i) => i >= 0); if (idx.length >= 3) break; }
    if (idx.length < 3) idx = B.items.map((_, i) => i);
    const i = r.pick(idx), it = B.items[i], type = it[0];
    const nOpt = L(level, [3, 3, 4, 4, 5]);
    const data = { topic: p.topic, item: i, type };
    if (type === "mc") {
      const [, , q, correct, wrongs, why] = it;
      const n = Math.min(wrongs.length + 1, Math.max(Math.min(3, wrongs.length + 1), nOpt));
      const pr = mc(r, { q, correct, wrongs, n, hints: [B.hint, why], steps: [why, `So the answer is **${correct}**.`], data });
      if (n === 2) { pr.choices = pr.choices.slice().sort(); pr.a = { kind: "choice", index: pr.choices.indexOf(correct) }; }
      return pr;
    }
    if (type === "tf") {
      const [, , st, val, why] = it;
      return { q: `True or false?\n\n${st}`, choices: ["True", "False"], a: { kind: "choice", index: val ? 0 : 1 }, hints: [B.hint, why], steps: [why, `So the statement is **${val ? "true" : "false"}**.`], data };
    }
    if (type === "multi") {
      const [, , q, cor, wr, why] = it;
      const nw = Math.max(1, Math.min(wr.length, nOpt + 1 - cor.length));
      const opts = r.shuffle([...cor, ...r.sample(wr, nw)]);
      const indices = opts.map((o, k) => (cor.includes(o) ? k : -1)).filter((k) => k >= 0);
      return { q, choices: opts, a: { kind: "multi", indices }, hints: [B.hint, why], steps: [why, `The correct choices are: **${cor.join(", ")}**.`], data };
    }
    if (type === "ord") {
      const [, , q, items, why] = it;
      let opts = r.shuffle(items.slice());
      for (let t = 0; t < 6 && opts.every((o, k) => o === items[k]); t++) opts = r.shuffle(items.slice());
      const order = items.map((x) => opts.indexOf(x));
      return { q, choices: opts, a: { kind: "order", order }, hints: [B.hint, why], steps: [why, `Correct order: ${items.join(" → ")}.`], data };
    }
    const [, , q, acc, why] = it;
    return { q, a: { kind: "text", accept: acc }, keypad: "text", hints: [B.hint, why], steps: [why, `So the answer is **${acc[0]}**.`], data };
  },
};

/* ================================================= numeric problem helper */
function numP(o) {
  const p = { q: o.q, a: num(o.value, o.unit, o.tol), hints: o.hints, steps: o.steps, data: o.data };
  // "Round to 2 decimal places" -> show 85.10, not 85.1 (dp passed in, else from the question wording;
  // "... decimal places if needed" keeps the short form).
  const w = /if needed/i.test(o.q || "") ? null : /(one|two|three|\d) decimal place/.exec(o.q || "");
  const dp = o.dp ?? (w ? ({ one: 1, two: 2, three: 3 }[w[1]] ?? Number(w[1])) : null);
  if (dp > 0 && typeof o.value === "number" && Math.abs(o.value) < 1e15) p.a.display = dpDisplay(o.value, dp, o.unit);
  if (o.unit) p.unit = o.unit;
  if (o.visual) p.visual = o.visual;
  if (o.prompt) p.prompt = o.prompt;
  return p;
}
const roundNote = (dp) => (dp === 0 ? "Round to the nearest whole number." : `Round to ${dp === 1 ? "one decimal place" : dp + " decimal places"}.`);
const tolFor = (dp) => (dp >= 3 ? 10 ** -dp : [1, 0.1, 0.01][dp]);

/* ============================================ sorting objects by property */
// [name, emoji, has, lacks] : only properties listed in has/lacks are ever asked about for that object.
const OBJECTS = [
  ["paperclip", "📎", "mag hard shiny cond", "float trans soft absorb"],
  ["iron nail", "🔩", "mag hard cond", "float trans soft flex absorb"],
  ["rubber duck", "🦆", "float wproof", "mag trans hard cond absorb"],
  ["glass marble", "🔮", "hard trans wproof", "mag float soft flex absorb cond"],
  ["wooden block", "🪵", "float hard", "mag trans soft flex cond shiny"],
  ["cotton sock", "🧦", "soft flex absorb", "mag hard trans shiny cond wproof"],
  ["kitchen sponge", "🧽", "soft flex absorb float", "mag hard trans shiny cond wproof"],
  ["aluminium foil", "", "shiny flex cond", "mag trans absorb"],
  ["rock", "🪨", "hard", "trans soft flex absorb"],
  ["paper towel", "🧻", "absorb flex soft", "mag hard trans shiny cond wproof"],
  ["rubber band", "", "flex wproof", "mag hard trans cond absorb"],
  ["cork", "", "float", "mag trans shiny cond"],
  ["window glass", "🪟", "hard trans wproof", "mag float soft flex absorb cond"],
  ["feather", "🪶", "soft float flex", "mag hard trans cond"],
  ["raincoat", "🧥", "wproof flex", "mag hard absorb cond"],
  ["copper wire", "", "cond flex shiny", "mag float trans soft absorb"],
  ["teddy bear", "🧸", "soft", "mag hard trans shiny cond wproof"],
  ["plastic wrap", "", "trans flex wproof", "mag hard absorb cond"],
  ["metal key", "🔑", "hard shiny cond", "float trans soft flex absorb"],
  ["leaf", "🍃", "float flex", "mag hard trans cond"],
];
const PROP_TEXT = { mag: ["are attracted to a magnet", "magnetic"], float: ["float in water", "floats"], trans: ["are transparent (you can see through them)", "transparent"],
  flex: ["are flexible (bend easily)", "flexible"], hard: ["are hard", "hard"], soft: ["are soft", "soft"], shiny: ["are shiny", "shiny"],
  absorb: ["are absorbent (soak up water)", "absorbent"], wproof: ["are waterproof", "waterproof"], cond: ["conduct electricity", "a conductor"] };
const PROP_SETS = { k: ["mag", "float", "soft", "hard"], 1: ["trans", "flex", "shiny", "absorb", "wproof", "mag"], 2: ["cond", "absorb", "wproof", "flex", "float", "trans"] };
const objLabel = (o) => (o[1] ? o[1] + " " : "") + o[0];

G["sp.sortProps"] = {
  lesson: "Every material has **properties**: what it is like and how it behaves.\n\nWe can test properties: Does it **float**? Is it **attracted to a magnet**? Is it **transparent**? Does it **bend** (flexible)? Does it **soak up** water (absorbent) or keep water out (waterproof)? Does it **conduct electricity**?\n\nSorting objects by a property helps us choose the right material for a job.",
  gen(r, level, p = {}) {
    const prop = r.pick(PROP_SETS[p.set || "k"]);
    const yes = OBJECTS.filter((o) => o[2].split(" ").includes(prop)), no = OBJECTS.filter((o) => o[3].split(" ").includes(prop));
    const total = L(level, [3, 4, 4, 5, 6]);
    const nYes = clamp(r.int(1, total - 1), 1, yes.length);
    const picks = r.shuffle([...r.sample(yes, nYes), ...r.sample(no, Math.min(no.length, total - nYes))]);
    const choices = picks.map(objLabel);
    const indices = picks.map((o, i) => (yes.includes(o) ? i : -1)).filter((i) => i >= 0);
    const [phrase, adj] = PROP_TEXT[prop];
    return {
      q: `Select **all** the objects that ${phrase}.`,
      choices, a: { kind: "multi", indices },
      hints: [`Think about each object on its own: is it ${adj}?`, `${yes.filter((o) => picks.includes(o)).length === 1 ? "Only one" : "More than one"} of these is ${adj}.`],
      steps: [...picks.map((o) => `${cap(o[0])}: ${yes.includes(o) ? "yes" : "no"}.`), `So choose: ${picks.filter((o) => yes.includes(o)).map((o) => o[0]).join(", ")}.`],
      data: { prop, objects: picks.map((o) => o[0]) },
    };
  },
};

/* ====================================== scientific method / design order */
const PROCESS = {
  method: ["Ask a question", "Do background research", "Form a hypothesis", "Test it with an experiment", "Analyse the data", "Draw a conclusion", "Share the results"],
  design: ["Define the problem", "Identify criteria and constraints", "Brainstorm possible solutions", "Choose the most promising solution", "Build a prototype", "Test and evaluate the prototype", "Improve the design and test again"],
};
G["sp.methodOrder"] = {
  lesson: (p = {}) => (p.kind === "design"
    ? "Engineers follow the **engineering design process**: define the problem; identify the **criteria** (what success looks like) and **constraints** (limits like cost, time and materials); brainstorm many solutions; choose the most promising one; build a **prototype**; test and evaluate it; then **improve** it and test again.\n\nThe process is a cycle: testing usually reveals something to improve, so engineers go around more than once."
    : "Scientists investigate questions with the **scientific method**.\n\nThey **ask a question**, do **background research**, and form a **hypothesis** (a testable prediction, often written \"If..., then...\"). Next they **test** it with a fair experiment, **analyse** the data, and **draw a conclusion** about whether the hypothesis was supported. Finally they **share** results so others can check and build on them.\n\nIf the data do not support the hypothesis, that is still useful: the scientist revises the idea and tests again."),
  gen(r, level, p = {}) {
    const kind = p.kind || "method", steps = PROCESS[kind];
    const asNext = level >= 2 && r.chance(0.3);
    if (asNext) {
      const k = r.int(0, steps.length - 2);
      return mc(r, {
        q: `In the ${kind === "design" ? "engineering design process" : "scientific method"}, which step comes right **after** "${steps[k]}"?`,
        correct: steps[k + 1], wrongs: steps.filter((_, i) => i !== k + 1 && i !== k), n: L(level, [3, 3, 4, 4, 5]),
        hints: [`Think about what you need to have finished before each step.`, `After "${steps[k]}" you are ready to ${steps[k + 1].toLowerCase()}.`],
        steps: [`The full order is: ${steps.join(" → ")}.`, `So "${steps[k + 1]}" comes next.`],
        data: { kind, mode: "next", k },
      });
    }
    const n = L(level, [3, 4, 5, 6, 7]);
    const idxs = r.sample(steps.map((_, i) => i), n).sort((a, b) => a - b);
    const items = idxs.map((i) => steps[i]);
    let opts = r.shuffle(items.slice());
    for (let t = 0; t < 6 && opts.every((o, k) => o === items[k]); t++) opts = r.shuffle(items.slice());
    return {
      q: `Put these steps of the ${kind === "design" ? "engineering design process" : "scientific method"} in order, first to last.`,
      choices: opts, a: { kind: "order", order: items.map((x) => opts.indexOf(x)) },
      hints: [kind === "design" ? "You must understand the problem before you can build anything." : "You need a question before you can make a prediction.", `The first of these steps is "${items[0]}".`],
      steps: [`Correct order: ${items.join(" → ")}.`],
      data: { kind, mode: "order", idxs },
    };
  },
};

/* ================================================================ variables */
const EXPERIMENTS = [
  ["Maya gives bean plants 0, 50, 100 or 150 mL of water each day and measures their height after two weeks.", "amount of water", "plant height", ["type of bean", "amount of sunlight", "type of soil", "pot size"]],
  ["Leo drops the same ball from 1 m, 2 m and 3 m and measures how high it bounces.", "drop height", "bounce height", ["the ball used", "the floor surface", "how the ball is released"]],
  ["A class lets a toy car roll down a ramp set at different heights and measures how far it travels across the floor.", "ramp height", "distance travelled", ["the toy car", "the floor surface", "ramp length"]],
  ["Ava stirs the same amount of sugar into water at 10 °C, 30 °C, 50 °C and 70 °C and times how long it takes to dissolve.", "water temperature", "time to dissolve", ["amount of sugar", "amount of water", "stirring speed"]],
  ["Sam tests three brands of paper towel by measuring how much water one sheet of each can soak up.", "brand of paper towel", "amount of water absorbed", ["sheet size", "water temperature", "soaking time"]],
  ["Zoe tapes 1, 2, 3 or 4 paperclips to a paper helicopter and times its fall from the same balcony.", "number of paperclips", "fall time", ["drop height", "helicopter design", "type of paper"]],
  ["Omar wraps identical ice cubes in foil, cloth, plastic or newspaper and times how long each takes to melt.", "wrapping material", "melting time", ["ice cube size", "room temperature", "starting temperature of the ice"]],
  ["A student winds 10, 20, 30 or 40 coils of wire around a nail and counts how many paperclips the electromagnet lifts.", "number of coils", "number of paperclips lifted", ["battery used", "size of the nail", "type of wire"]],
  ["Ben places jars of different sizes over identical burning candles and times how long each flame lasts.", "jar size", "time the flame lasts", ["type of candle", "wick length", "how quickly the jar is placed"]],
  ["Nia changes the length of a pendulum's string and counts its swings in 30 seconds.", "string length", "number of swings in 30 s", ["mass of the bob", "release angle", "timing method"]],
  ["Kai pours the same amount of water into pans of different widths and measures how much evaporates in a day.", "pan width (surface area)", "amount of water evaporated", ["starting amount of water", "location of the pans", "time left out"]],
  ["Ella mixes yeast into warm water with 0, 1, 2 or 3 spoons of sugar and measures the height of the foam after 10 minutes.", "amount of sugar", "foam height", ["amount of yeast", "water temperature", "container size"]],
  ["Ravi shines a lamp on identical plants from 10 cm, 30 cm and 50 cm away and counts the new leaves after a week.", "distance from the lamp", "number of new leaves", ["type of plant", "amount of water", "type of lamp"]],
  ["Tess fills identical balloons to different sizes and measures how far each one flies along a string when released.", "balloon size", "distance flown", ["the string track", "balloon brand", "the straw attached"]],
];
G["sp.variables"] = {
  lesson: "A fair experiment changes **one** thing on purpose and measures what happens.\n\nThe **independent variable** is the one thing the scientist changes on purpose. The **dependent variable** is what is measured: it *depends* on the change. **Controlled variables** (constants) are everything kept the same so the test is fair.\n\nIf two things change at once, you cannot tell which one caused the result. A **control group** (for example, plants given no fertiliser) gives a baseline for comparison.",
  gen(r, level, p = {}) {
    const ei = r.int(0, EXPERIMENTS.length - 1), [desc, iv, dv, ctrls] = EXPERIMENTS[ei];
    const ask = level === 5 && r.chance(0.6) ? "allControls" : r.pick(L(level, [["iv", "dv"], ["iv", "dv"], ["iv", "dv", "control"], ["iv", "dv", "control"], ["iv", "dv", "control"]]));
    const n = L(level, [3, 3, 4, 4, 5]);
    if (ask === "allControls") {
      const opts = r.shuffle([iv, dv, ...ctrls]);
      return {
        q: `${desc}\n\nSelect **all** the controlled variables (things kept the same).`,
        choices: opts, a: { kind: "multi", indices: opts.map((o, k) => (ctrls.includes(o) ? k : -1)).filter((k) => k >= 0) },
        hints: ["Controlled variables are kept the same so the test is fair.", `The one thing changed on purpose is the ${iv}; the thing measured is the ${dv}. Everything else is controlled.`],
        steps: [`Independent variable: ${iv}. Dependent variable: ${dv}.`, `Controlled: ${ctrls.join(", ")}.`],
        data: { exp: ei, ask },
      };
    }
    const correct = ask === "iv" ? iv : ask === "dv" ? dv : r.pick(ctrls);
    const wrongs = ask === "control" ? [iv, dv] : [ask === "iv" ? dv : iv, ...ctrls];
    const what = { iv: "the **independent** variable (the one changed on purpose)", dv: "the **dependent** variable (the one measured)", control: "a **controlled** variable (kept the same)" }[ask];
    return mc(r, {
      q: `${desc}\n\nWhich is ${what}?`, correct, wrongs, n: Math.min(n, wrongs.length + 1),
      hints: ["Ask: what did the scientist change on purpose, and what did they measure?", `Changed on purpose: ${iv}. Measured: ${dv}.`],
      steps: [`Independent variable: ${iv}. Dependent variable: ${dv}. Controlled: ${ctrls.join(", ")}.`, `So the answer is **${correct}**.`],
      data: { exp: ei, ask },
    });
  },
};

/* ===================================================== particle pictures */
const CHANGE_NAME = { "solid>liquid": "melting", "liquid>solid": "freezing", "liquid>gas": "evaporation (boiling)", "gas>liquid": "condensation", "solid>gas": "sublimation", "gas>solid": "deposition" };
const STATE_DESC = { solid: "packed closely in a fixed pattern, vibrating in place", liquid: "close together but able to slide past each other", gas: "far apart and moving freely in all directions" };
G["sp.statesPic"] = {
  lesson: "Particle diagrams show how the tiny particles of matter are arranged.\n\nIn a **solid**, particles are packed tightly in a regular pattern and only vibrate, so a solid keeps its shape. In a **liquid**, particles are still close but can slide past one another, so a liquid flows. In a **gas**, particles are far apart and move quickly in every direction, so a gas spreads out to fill its container.\n\nChanges of state: **melting** (solid → liquid), **freezing** (liquid → solid), **evaporation/boiling** (liquid → gas), **condensation** (gas → liquid), **sublimation** (solid → gas) and **deposition** (gas → solid).",
  gen(r, level) {
    const states = ["solid", "liquid", "gas"];
    if (level >= 4) {
      const pairs = level === 4 ? ["solid>liquid", "liquid>solid", "liquid>gas", "gas>liquid"] : Object.keys(CHANGE_NAME);
      const key = r.pick(pairs), [from, to] = key.split(">");
      return mc(r, {
        q: "The particle pictures show a substance before and after a change. What change of state is shown?",
        correct: CHANGE_NAME[key], wrongs: Object.values(CHANGE_NAME), n: L(level, [3, 3, 4, 4, 5]),
        visual: { type: "sci-p-states", from, to },
        hints: ["First name the state in each box.", `The left box is a ${from}; the right box is a ${to}.`],
        steps: [`Before: ${from} (${STATE_DESC[from]}). After: ${to} (${STATE_DESC[to]}).`, `${cap(from)} → ${to} is **${CHANGE_NAME[key]}**.`],
        data: { mode: "change", from, to },
      });
    }
    const state = r.pick(states);
    if (level === 3) {
      return mc(r, {
        q: "Which description matches the particles in this picture?", correct: STATE_DESC[state], wrongs: states.filter((s) => s !== state).map((s) => STATE_DESC[s]), n: 3,
        visual: { type: "sci-p-states", state },
        hints: ["Look at how close the particles are and whether they line up.", `This picture shows a ${state}.`],
        steps: [`The picture shows a ${state}: its particles are ${STATE_DESC[state]}.`],
        data: { mode: "describe", state },
      });
    }
    return mc(r, {
      q: "Which state of matter does this particle picture show?", correct: state, wrongs: states.filter((s) => s !== state), n: 3,
      visual: { type: "sci-p-states", state },
      hints: ["Rows of touching particles = solid; touching but jumbled = liquid; far apart = gas.", `Its particles are ${STATE_DESC[state]}.`],
      steps: [`The particles are ${STATE_DESC[state]}, so it is a **${state}**.`],
      data: { mode: "identify", state },
    });
  },
};

/* ======================================================= state at a temperature */
const SUBST = [["water", 0, 100], ["ethanol", -114, 78], ["mercury", -39, 357], ["iron", 1538, 2862], ["oxygen", -218, -183], ["nitrogen", -210, -196],
  ["aluminium", 660, 2519], ["lead", 327, 1749], ["copper", 1085, 2562], ["table salt", 801, 1465], ["acetone", -95, 56], ["bromine", -7, 59]];
const stateAt = (s, t) => (t < s[1] ? "solid" : t < s[2] ? "liquid" : "gas");
const farFrom = (s, t) => Math.abs(t - s[1]) >= 8 && Math.abs(t - s[2]) >= 8;
G["sp.stateAtTemp"] = {
  lesson: "Every pure substance has a **melting point** (where solid turns to liquid) and a **boiling point** (where liquid turns to gas).\n\nBelow its melting point a substance is a **solid**. Between the melting and boiling points it is a **liquid**. Above its boiling point it is a **gas**.\n\nWater melts at 0 °C and boils at 100 °C (at normal air pressure), so at room temperature (about 20 °C) it is a liquid. Iron melts at 1538 °C, so it is solid at room temperature; oxygen boils at −183 °C, so it is a gas.",
  gen(r, level) {
    if (level >= 4) {
      const target = level === 5 && r.chance(0.5) ? r.pick(["gas", "solid"]) : "liquid";
      for (let t = 0; t < 200; t++) {
        const T = level === 4 ? r.int(-5, 30) * 5 : r.int(-50, 300) * 5;
        const pool = SUBST.filter((s) => farFrom(s, T));
        const good = pool.filter((s) => stateAt(s, T) === target), bad = pool.filter((s) => stateAt(s, T) !== target);
        if (good.length < 1 || bad.length < 2) continue;
        const s = r.pick(good), wrongS = r.sample(bad, Math.min(bad.length, L(level, [2, 2, 3, 3, 4])));
        const all = [s, ...wrongS];
        const table = { type: "table", head: ["Substance", "Melting point (°C)", "Boiling point (°C)"], rows: r.shuffle(all.slice()).map((x) => [x[0], String(x[1]), String(x[2])]) };
        return mc(r, {
          q: `Which substance in the table is a **${target}** at ${T} °C?`, correct: s[0], wrongs: wrongS.map((x) => x[0]), n: all.length, visual: table,
          hints: ["Compare the temperature with each melting point and boiling point.", `A ${target} at ${T} °C needs ${target === "liquid" ? "melting point < T < boiling point" : target === "gas" ? "boiling point below T" : "melting point above T"}.`],
          steps: [...all.map((x) => `${cap(x[0])}: ${stateAt(x, T)} at ${T} °C.`), `So the answer is **${s[0]}**.`],
          data: { mode: "which", T, target, subs: all.map((x) => x[0]) },
        });
      }
    }
    const pool = L(level, [SUBST.slice(0, 1), SUBST.slice(0, 3), SUBST, SUBST, SUBST]);
    for (let t = 0; t < 200; t++) {
      const s = r.pick(pool);
      const lo = s[1] - 60, hi = s[2] + 60;
      const T = Math.round(r.int(lo, hi) / 5) * 5;
      if (!farFrom(s, T)) continue;
      const st = stateAt(s, T);
      return mc(r, {
        q: `${cap(s[0])} melts at ${s[1]} °C and boils at ${s[2]} °C. What state is ${s[0]} in at **${T} °C**?`,
        correct: st, wrongs: ["solid", "liquid", "gas"].filter((x) => x !== st), n: 3, fixed: ["solid", "liquid", "gas"],
        hints: ["Is the temperature below the melting point, between the two, or above the boiling point?", T < s[1] ? `${T} °C is below the melting point.` : T < s[2] ? `${T} °C is between the melting and boiling points.` : `${T} °C is above the boiling point.`],
        steps: [`Melting point ${s[1]} °C, boiling point ${s[2]} °C, temperature ${T} °C.`, `So ${s[0]} is a **${st}**.`],
        data: { mode: "state", sub: s[0], T },
      });
    }
  },
};

/* =================================================== conservation of mass */
G["sp.conserveMass"] = {
  lesson: "**Mass is conserved.** When matter melts, freezes, dissolves or reacts, the particles are rearranged but none are created or destroyed, so the total mass stays the same.\n\n20 g of ice melts into 20 g of water. 10 g of salt dissolved in 100 g of water makes 110 g of salt water, even though the salt seems to disappear.\n\nIn an **open** container, a reaction that makes a gas seems to lose mass, but only because the gas escapes into the air. In a sealed container the mass stays exactly the same.",
  gen(r, level) {
    const big = L(level, [20, 50, 100, 200, 500]);
    const kind = level <= 2 ? r.pick(["melt", "freeze", "dissolve", "sealed"]) : level <= 4 ? r.pick(["dissolve", "sealed", "missing", "missing"]) : r.pick(["missing", "escape", "escape"]);
    const a = r.int(2, big), b = r.int(5, big * 2);
    const H = ["The particles are rearranged, but none are created or destroyed.", "Total mass before = total mass after."];
    if (kind === "melt" || kind === "freeze") {
      const q = kind === "melt" ? `A ${a} g ice cube melts completely in a sealed bag. What is the mass of the water?` : `${a} g of water is frozen in a closed container. What is the mass of the ice?`;
      return numP({ q, value: a, unit: "g", hints: H, steps: [`Changing state does not change mass.`, `Mass = **${a} g**.`], data: { kind, a } });
    }
    if (kind === "dissolve") return numP({ q: `${a} g of sugar is stirred into ${b} g of water until it dissolves. What is the mass of the sugar water?`, value: a + b, unit: "g", hints: H, steps: [`The sugar is still there, spread out as tiny particles.`, `$${a} + ${b} = ${a + b}$ g.`], data: { kind, a, b } });
    if (kind === "sealed") return numP({ q: `In a sealed bottle, ${a} g of baking soda reacts with ${b} g of vinegar. Bubbles form but nothing escapes. What is the total mass after the reaction?`, value: a + b, unit: "g", hints: H, steps: [`The bottle is sealed, so the gas made stays inside.`, `$${a} + ${b} = ${a + b}$ g.`], data: { kind, a, b } });
    if (kind === "missing") {
      const t = a + b;
      return numP({ q: `Some salt is dissolved in ${b} g of water. The salt water has a mass of ${t} g. How much salt was added?`, value: a, unit: "g", hints: H, steps: [`Salt + water = salt water, so salt = salt water − water.`, `$${t} - ${b} = ${a}$ g.`], data: { kind, a, b, t } });
    }
    const gas = r.int(1, Math.max(2, Math.floor(a / 2)));
    const after = a + b - gas;
    return numP({ q: `In an **open** cup, ${a} g of chalk powder reacts with ${b} g of vinegar and fizzes. Afterward the cup's contents have a mass of ${after} g. What mass of gas escaped into the air?`, value: gas, unit: "g", hints: [...H, "The 'missing' mass left as gas."], steps: [`Mass before: $${a} + ${b} = ${a + b}$ g.`, `Gas escaped: $${a + b} - ${after} = ${gas}$ g.`], data: { kind, a, b, after } });
  },
};

/* ========================================================= reading a thermometer */
G["sp.thermoRead"] = {
  lesson: "A **thermometer** measures temperature. The red liquid rises when it is warmer and falls when it is cooler.\n\nTo read it: find the numbered lines just below and above the top of the liquid. Work out how many degrees each small line is worth (count the spaces between two numbers). Then count up from the lower number.\n\nTemperatures below zero are read downward from 0: the line just below 0 is a negative number.",
  gen(r, level) {
    const cfg = L(level, [{ min: 0, max: 100, major: 10, minor: 10 }, { min: 0, max: 100, major: 10, minor: 5 }, { min: 0, max: 50, major: 10, minor: 2 },
      { min: -20, max: 40, major: 10, minor: 2 }, { min: 0, max: 50, major: 10, minor: 1 }]);
    const ticks = (cfg.max - cfg.min) / cfg.minor;
    const v1 = cfg.min + cfg.minor * r.int(1, ticks - 1);
    if (level < 5) {
      return numP({
        q: "What temperature does the thermometer show?", value: v1, unit: "°C",
        visual: { type: "sci-p-thermo", values: [v1], ...cfg, unit: "°C" },
        hints: [`Each numbered line is ${cfg.major} degrees apart.`, `Each small line is worth ${cfg.minor} degree${cfg.minor === 1 ? "" : "s"}.`],
        steps: [`The liquid top is between ${Math.floor(v1 / cfg.major) * cfg.major} and ${Math.floor(v1 / cfg.major) * cfg.major + cfg.major} °C.`, `Counting small lines of ${cfg.minor}: **${v1} °C**.`],
        data: { values: [v1], ...cfg },
      });
    }
    let v2 = v1;
    while (v2 === v1) v2 = cfg.min + cfg.minor * r.int(1, ticks - 1);
    return numP({
      q: "A cup of water was measured at the start (left) and after 10 minutes (right). By how many degrees did its temperature change? (Give the size of the change.)",
      value: Math.abs(v2 - v1), unit: "°C", visual: { type: "sci-p-thermo", values: [v1, v2], ...cfg, unit: "°C", names: ["start", "10 min"] },
      hints: ["Read each thermometer carefully. Each small line is 1 degree.", `Start: ${v1} °C. After: ${v2} °C.`],
      steps: [`Start ${v1} °C, after ${v2} °C.`, `Change $= |${v2} - ${v1}| = ${Math.abs(v2 - v1)}$ °C (${v2 > v1 ? "warmer" : "cooler"}).`],
      data: { values: [v1, v2], ...cfg },
    });
  },
};

/* ========================================================= measuring with a ruler */
G["sp.ruler"] = {
  lesson: "Scientists **measure** so their observations are exact.\n\nTo measure length with a ruler, line up one end of the object with the **0** mark. Then read the number at the other end of the object. Write the **unit** too: centimetres (cm) or inches (in).\n\nIf the object does not start at 0, subtract: end mark minus start mark.",
  gen(r, level) {
    const unit = level === 3 ? "in" : "cm";
    const len = L(level, [6, 10, 6, 15, 15]);
    const obj = r.int(2, len - 1);
    if (level === 5) {
      const other = r.int(1, obj - 1);
      return numP({ q: `Measure the pencil with the ruler. How much longer is it than a ${other} cm eraser?`, value: obj - other, unit: "cm", visual: { type: "ruler", length: len, unit: "cm", object: obj },
        hints: ["First read the pencil's length from the ruler.", `The pencil is ${obj} cm long.`], steps: [`Pencil: ${obj} cm.`, `$${obj} - ${other} = ${obj - other}$ cm longer.`], data: { obj, other, unit: "cm" } });
    }
    return numP({ q: "How long is the object? Use the ruler.", value: obj, unit, visual: { type: "ruler", length: len, unit, object: obj },
      hints: ["The object starts at the 0 mark.", "Read the number where the object ends."], steps: [`The object ends at ${obj}.`, `It is **${obj} ${unit}** long.`], data: { obj, unit } });
  },
};

/* ===================================================== reading data tables & graphs */
const CONTEXTS = [
  { x: "Day", y: "Plant height (cm)", xs: [0, 2, 4, 6, 8], mk: (r, L5) => { const s = r.int(1, 5), g = r.int(1, L5 ? 6 : 3); return { s, g }; }, f: (c, i) => c.s + c.g * i, what: "the plant's height" },
  { x: "Minute", y: "Water temperature (°C)", xs: [0, 1, 2, 3, 4], mk: (r, L5) => ({ s: r.int(15, 25), g: r.int(3, L5 ? 12 : 8) }), f: (c, i) => c.s + c.g * i, what: "the water temperature" },
  { x: "Minute", y: "Cocoa temperature (°C)", xs: [0, 5, 10, 15, 20], mk: (r, L5) => ({ s: r.int(70, 90), g: -r.int(2, L5 ? 9 : 5) }), f: (c, i) => c.s + c.g * i, what: "the cocoa temperature" },
  { x: "Ramp height (cm)", y: "Distance rolled (cm)", xs: [10, 20, 30, 40, 50], mk: (r, L5) => ({ s: r.int(20, 40), g: r.int(10, L5 ? 40 : 20) }), f: (c, i) => c.s + c.g * i, what: "the distance rolled" },
  { x: "Washers on spring", y: "Spring length (cm)", xs: [0, 1, 2, 3, 4], mk: (r, L5) => ({ s: r.int(5, 12), g: r.int(1, L5 ? 5 : 3) }), f: (c, i) => c.s + c.g * i, what: "the spring's length" },
];
G["sp.dataTable"] = {
  lesson: (p = {}) => (p.mode === "graph"
    ? "A **line graph** shows how one quantity changes as another changes. The independent variable goes along the bottom (x-axis); the measured, dependent variable goes up the side (y-axis).\n\nTo read a value, find the x-value along the bottom, go straight up to the line, then across to the y-axis. A line going **up** to the right means the quantity is increasing; going **down** means decreasing.\n\nIf the points rise by the same amount each step, the pattern is steady and you can **predict** the next value."
    : "A **data table** organises measurements. The first column usually lists what was changed (independent variable) and the next column lists what was measured (dependent variable).\n\nTo find a change, subtract: later value − earlier value. To spot a **trend**, look down the column: are the numbers getting bigger, smaller, or staying the same?\n\nWhen values change by the same amount each step, you can predict the next one by adding that amount again."),
  gen(r, level, p = {}) {
    const ci = r.int(0, CONTEXTS.length - 1), C = CONTEXTS[ci], c = C.mk(r, level >= 4);
    const ys = C.xs.map((_, i) => C.f(c, i));
    const graph = p.mode === "graph";
    const visual = graph ? { type: "linegraph", labels: C.xs.map(String), values: ys, title: `${C.y} vs ${C.x.toLowerCase()}` } : { type: "table", head: [C.x, C.y], rows: C.xs.map((x, i) => [String(x), String(ys[i])]) };
    const ask = r.pick(L(level, [["value", "trend"], ["value", "diff", "trend"], ["diff", "max"], ["diff", "step", "predict"], ["predict", "step", "diff"]]));
    const base = { visual, data: { ctx: ci, xs: C.xs, ys, ask } };
    const H0 = graph ? "Find the x-value on the bottom axis and read up to the line." : "Find the right row in the table.";
    if (ask === "trend") {
      const tr = c.g > 0 ? "increases" : "decreases";
      return { ...mc(r, { q: `As the ${C.x.toLowerCase()} increases, what happens to ${C.what}?`, correct: tr, wrongs: ["increases", "decreases", "stays the same"].filter((x) => x !== tr), n: 3, hints: [graph ? "Does the line go up or down from left to right?" : "Read down the second column.", `It goes from ${ys[0]} to ${ys[4]}.`], steps: [`${cap(C.what)} goes from ${ys[0]} to ${ys[4]}, so it **${tr}**.`], data: base.data }), visual };
    }
    if (ask === "max") {
      const hi = c.g > 0 ? 4 : 0;
      return { ...mc(r, { q: `At which ${C.x.toLowerCase()} was ${C.what} the greatest?`, correct: String(C.xs[hi]), wrongs: C.xs.filter((_, i) => i !== hi).map(String), n: L(level, [3, 3, 4, 4, 5]), hints: ["Look for the biggest value.", `The biggest value is ${Math.max(...ys)}.`], steps: [`Greatest value ${Math.max(...ys)} at ${C.x.toLowerCase()} ${C.xs[hi]}.`], data: base.data }), visual };
    }
    if (ask === "value") {
      const i = r.int(0, 4);
      return numP({ q: `What was ${C.what} at ${C.x.toLowerCase()} ${C.xs[i]}?`, value: ys[i], hints: [H0, `Look at ${C.x.toLowerCase()} ${C.xs[i]}.`], steps: [`At ${C.x.toLowerCase()} ${C.xs[i]}, the value is **${ys[i]}**.`], ...base, data: { ...base.data, i } });
    }
    if (ask === "diff") {
      const i = r.int(0, 3), j = r.int(i + 1, 4);
      return numP({ q: `By how much did ${C.what} change from ${C.x.toLowerCase()} ${C.xs[i]} to ${C.x.toLowerCase()} ${C.xs[j]}? (Give the size of the change.)`, value: Math.abs(ys[j] - ys[i]), hints: [H0, `Read both values: ${ys[i]} and ${ys[j]}.`], steps: [`Values: ${ys[i]} and ${ys[j]}.`, `Change $= |${ys[j]} - ${ys[i]}| = ${Math.abs(ys[j] - ys[i])}$.`], ...base, data: { ...base.data, i, j } });
    }
    if (ask === "step") {
      return numP({ q: `${cap(C.what)} changes by the same amount each step. By how much does it change from one row to the next? (Use a negative number for a decrease.)`, value: c.g, hints: ["Subtract one value from the next.", `${ys[1]} − ${ys[0]} = ?`], steps: [`$${ys[1]} - ${ys[0]} = ${c.g}$, and every step is the same.`], ...base });
    }
    const nx = C.xs[4] + (C.xs[1] - C.xs[0]);
    return numP({ q: `The pattern continues. Predict ${C.what} at ${C.x.toLowerCase()} ${nx}.`, value: ys[4] + c.g, hints: ["Find how much it changes each step.", `Each step changes it by ${c.g}.`], steps: [`Each step: ${c.g >= 0 ? "+" : ""}${c.g}.`, `$${ys[4]} ${c.g >= 0 ? "+" : "-"} ${Math.abs(c.g)} = ${ys[4] + c.g}$.`], ...base, data: { ...base.data, nx } });
  },
};

/* ========================================================= EM spectrum */
const EM = ["gamma rays", "X-rays", "ultraviolet", "visible light", "infrared", "microwaves", "radio waves"]; // increasing wavelength
const COLOURS = ["violet", "blue", "green", "yellow", "orange", "red"]; // increasing wavelength
G["sp.emOrder"] = {
  lesson: "The **electromagnetic (EM) spectrum** is the full family of light-like waves. All travel through a vacuum at the same speed, $c = 3.00 \\times 10^{8}$ m/s.\n\nFrom **longest wavelength** (lowest frequency, lowest energy) to **shortest**: radio waves, microwaves, infrared, visible light, ultraviolet, X-rays, gamma rays.\n\nBecause $c = f\\lambda$ is fixed, a longer wavelength means a lower frequency. Photon energy rises with frequency, so gamma rays carry the most energy per photon. Within visible light, red has the longest wavelength and violet the shortest.",
  gen(r, level) {
    const useColours = level === 5 && r.chance(0.35);
    const list = useColours ? COLOURS : EM;
    const by = r.pick(useColours ? ["wavelength", "frequency"] : ["wavelength", "frequency", "energy"]);
    const up = r.chance(0.5); // increasing?
    if (level === 1) {
      const pick = r.sample(list.map((_, i) => i), 3).sort((a, b) => a - b);
      const wantLongest = r.chance(0.5);
      const key = by === "wavelength" ? (wantLongest ? pick[2] : pick[0]) : (wantLongest ? pick[0] : pick[2]);
      const word = by === "wavelength" ? (wantLongest ? "longest wavelength" : "shortest wavelength") : (wantLongest ? `highest ${by}` : `lowest ${by}`);
      return mc(r, { q: `Which has the **${word}**?`, correct: list[key], wrongs: pick.filter((i) => i !== key).map((i) => list[i]), n: 3,
        hints: ["Order from longest wavelength: radio, microwave, infrared, visible, ultraviolet, X-ray, gamma.", "Longer wavelength means lower frequency and lower energy."],
        steps: [`In order of increasing wavelength: ${pick.map((i) => list[i]).join(", ")}.`, `So the answer is **${list[key]}**.`], data: { mode: "pick", pick, by, wantLongest, list: useColours ? "colours" : "em" } });
    }
    const k = useColours ? r.int(4, 6) : L(level, [3, 3, 4, 5, 6 + r.int(0, 1)]);
    const pick = r.sample(list.map((_, i) => i), k).sort((a, b) => a - b); // increasing wavelength
    // increasing wavelength == decreasing frequency/energy
    const incWl = (by === "wavelength") === up;
    const seq = incWl ? pick : pick.slice().reverse();
    const items = seq.map((i) => list[i]);
    let opts = r.shuffle(items.slice());
    for (let t = 0; t < 6 && opts.every((o, j) => o === items[j]); t++) opts = r.shuffle(items.slice());
    return {
      q: `Put these in order from **${up ? "lowest" : "highest"} to ${up ? "highest" : "lowest"} ${by}**${by === "wavelength" ? (up ? " (shortest to longest)" : " (longest to shortest)") : ""}.`,
      choices: opts, a: { kind: "order", order: items.map((x) => opts.indexOf(x)) },
      hints: [useColours ? "Red light has the longest wavelength; violet the shortest." : "From longest to shortest wavelength: radio, microwave, infrared, visible, ultraviolet, X-ray, gamma.", "Wavelength and frequency go opposite ways; energy follows frequency."],
      steps: [`Correct order: ${items.join(" → ")}.`],
      data: { mode: "order", pick, by, up, list: useColours ? "colours" : "em" },
    };
  },
};

/* ====================================================== periodic table skills */
const elz = (z) => ELEMENTS[z - 1];
const COMMON_Z = [...Array.from({ length: 20 }, (_, i) => i + 1), 26, 29, 30, 47, 79, 82, 50, 53, 80, 28, 35, 36, 54, 78, 86, 92];
const mainGroup = (e) => e.group != null && (e.group <= 2 || e.group >= 13);
const valence = (e) => (e.z === 2 ? 2 : e.group <= 2 ? e.group : e.group - 10);
const FAMILY = { "alkali metal": "alkali metals", "alkaline earth metal": "alkaline earth metals", halogen: "halogens", "noble gas": "noble gases", "transition metal": "transition metals" };
function fakeSymbols(e) {
  const out = new Set();
  const nm = e.name.replace(/[^A-Za-z]/g, "");
  for (let i = 1; i < nm.length; i++) out.add(nm[0].toUpperCase() + nm[i].toLowerCase());
  for (const x of ELEMENTS) if (x.sym[0] === e.sym[0] || x.sym[0] === nm[0].toUpperCase()) out.add(x.sym);
  out.delete(e.sym);
  return [...out];
}
G["sp.ptable"] = {
  lesson: (p = {}) => {
    const m0 = (p.modes || ["sym"])[0];
    if (m0 === "sym") return "Each element has a one- or two-letter **chemical symbol**. The first letter is always a capital and the second (if any) is lower case: Co is cobalt, but CO is carbon monoxide (two elements).\n\nMany symbols come from the English name (H hydrogen, O oxygen, Ca calcium). Some come from older Latin names: Na sodium (*natrium*), K potassium (*kalium*), Fe iron (*ferrum*), Cu copper (*cuprum*), Ag silver (*argentum*), Au gold (*aurum*), Pb lead (*plumbum*), Sn tin (*stannum*), Hg mercury (*hydrargyrum*).";
    if (m0 === "valence") return "**Valence electrons** are the electrons in an atom's outermost shell. They decide how an element bonds.\n\nFor main-group elements the group number tells you: group 1 → 1, group 2 → 2, group 13 → 3, group 14 → 4, group 15 → 5, group 16 → 6, group 17 → 7, group 18 → 8 (helium is the exception with 2).\n\nElements in the same group have the same number of valence electrons, which is why they behave alike.";
    return "The **periodic table** arranges elements by atomic number (protons). Each row is a **period**; each column is a **group** (numbered 1 to 18).\n\nElements in a group have similar properties: group 1 **alkali metals** are soft and very reactive, group 2 are the **alkaline earth metals**, groups 3–12 are **transition metals**, group 17 are the **halogens**, and group 18 are the unreactive **noble gases**.\n\n**Metals** sit on the left and centre, **nonmetals** on the upper right, and the **metalloids** (B, Si, Ge, As, Sb, Te) form a staircase between them. The period number equals the number of occupied electron shells.";
  },
  gen(r, level, p = {}) {
    const mode = r.pick(p.modes || ["sym2name"]);
    const maxZ = L(level, [20, 20, 36, 56, 86]);
    let pool;
    if (mode === "sym2name" || mode === "name2sym") pool = level <= 2 ? COMMON_Z.slice(0, level === 1 ? 20 : COMMON_Z.length) : COMMON_Z.concat(Array.from({ length: maxZ }, (_, i) => i + 1));
    else pool = Array.from({ length: maxZ }, (_, i) => i + 1);
    let filter = (e) => e.group != null;
    if (mode === "valence") filter = mainGroup;
    if (mode === "metal") filter = (e) => e.group != null && e.z !== 84 && e.z !== 85;
    if (mode === "family") filter = (e) => !!FAMILY[e.cat];
    const zs = [...new Set(pool)].filter((z) => z <= 86 && filter(elz(z)));
    const e = elz(r.pick(zs));
    const n = L(level, [3, 4, 4, 5, 5]);
    const showTable = level <= 2 && ["group", "period", "valence"].includes(mode);
    const visual = showTable ? { type: "sci-p-ptable", z: e.z } : undefined;
    const data = { mode, z: e.z };
    const who = showTable ? `the highlighted element (${e.name}, ${e.sym})` : `${e.name} (${e.sym})`;
    if (mode === "sym2name") {
      const near = ELEMENTS.filter((x) => x.z !== e.z && x.z <= 86 && (x.sym[0] === e.sym[0] || x.name[0] === e.name[0])).map((x) => x.name);
      const others = zs.map(elz).filter((x) => x.z !== e.z).map((x) => x.name);
      return mc(r, { q: `Which element has the symbol **${e.sym}**?`, correct: e.name, wrongs: r.shuffle(near).concat(r.shuffle(others)).slice(0, 8), n,
        hints: ["Some symbols come from the English name, others from Latin.", `${e.sym} starts with "${e.sym[0]}".`], steps: [`${e.sym} is the symbol for **${e.name}** (atomic number ${e.z}).`], data });
    }
    if (mode === "name2sym") {
      return mc(r, { q: `What is the chemical symbol for **${e.name.toLowerCase()}**?`, correct: e.sym, wrongs: r.shuffle(fakeSymbols(e)).slice(0, 8), n,
        hints: ["A symbol is one capital letter, sometimes followed by one lower-case letter.", ["Na", "K", "Fe", "Cu", "Ag", "Au", "Pb", "Sn", "Hg", "Sb", "W"].includes(e.sym) ? "This symbol comes from the element's Latin name." : `The symbol starts with "${e.sym[0]}".`],
        steps: [`The symbol for ${e.name.toLowerCase()} is **${e.sym}**.`], data });
    }
    if (mode === "group" || mode === "period") {
      const val = e[mode];
      return numP({ q: `Which ${mode} of the periodic table is ${who} in?`, value: val, visual,
        hints: [mode === "group" ? "Groups are the columns, numbered 1 to 18 from left to right." : "Periods are the rows, numbered from the top.", mode === "period" ? `Atomic number ${e.z}: periods end at elements 2, 10, 18, 36, 54 and 86.` : `Count the columns from the left (groups 3–12 are the transition metals).`],
        steps: [`${e.name} has atomic number ${e.z}; it sits in period ${e.period}, group ${e.group}.`, `So the ${mode} is **${val}**.`], data });
    }
    if (mode === "valence") {
      const v = valence(e);
      return numP({ q: `How many valence electrons does an atom of ${who} have?`, value: v, visual,
        hints: ["For main-group elements, use the group number.", `${e.name} is in group ${e.group}.`],
        steps: [`${e.name} is in group ${e.group}.`, e.z === 2 ? "Helium is special: its only shell holds **2** electrons." : `Group ${e.group} → **${v}** valence electron${v === 1 ? "" : "s"}.`], data });
    }
    if (mode === "metal") {
      const cls = metalClass(e);
      return mc(r, { q: `Is ${e.name} (${e.sym}) a metal, a nonmetal or a metalloid?`, correct: cls, wrongs: ["metal", "nonmetal", "metalloid"].filter((x) => x !== cls), n: 3, fixed: ["metal", "nonmetal", "metalloid"],
        hints: ["Metals are on the left and centre; nonmetals on the upper right; metalloids lie along the staircase line.", `${e.name} is in group ${e.group}, period ${e.period}.`],
        steps: [`${e.name} is classed as ${/^[aeiou]/i.test(e.cat) ? "an" : "a"} ${e.cat}.`, `So it is a **${cls}**.`], data });
    }
    const fam = FAMILY[e.cat];
    return mc(r, { q: `To which family does ${e.name} (${e.sym}) belong?`, correct: fam, wrongs: Object.values(FAMILY).filter((x) => x !== fam), n: Math.min(n, 5),
      hints: ["Group 1 = alkali metals, 2 = alkaline earth metals, 3–12 = transition metals, 17 = halogens, 18 = noble gases.", `${e.name} is in group ${e.group}.`],
      steps: [`Group ${e.group} → **${fam}**.`], data });
  },
};

/* ================================================================ atoms */
const COMMON_A = { 28: 58, 29: 63, 30: 64, 31: 69, 32: 74, 34: 80, 40: 90, 42: 98, 44: 102, 47: 107, 48: 114, 50: 120, 51: 121, 52: 130, 54: 132, 56: 138, 72: 180, 75: 187, 76: 192, 77: 193, 80: 202, 81: 205, 82: 208 };
const commonA = (e) => COMMON_A[e.z] || Math.round(e.mass);
const ISOTOPES = [["H", 1], ["H", 2], ["H", 3], ["Li", 6], ["Li", 7], ["B", 10], ["B", 11], ["C", 12], ["C", 13], ["C", 14], ["N", 14], ["N", 15], ["O", 16], ["O", 17], ["O", 18],
  ["Ne", 20], ["Ne", 22], ["Mg", 24], ["Mg", 25], ["Mg", 26], ["Si", 28], ["Si", 30], ["S", 32], ["S", 34], ["Cl", 35], ["Cl", 37], ["Ar", 36], ["Ar", 40], ["K", 39], ["K", 40], ["K", 41],
  ["Ca", 40], ["Ca", 44], ["Fe", 54], ["Fe", 56], ["Fe", 57], ["Co", 59], ["Co", 60], ["Cu", 63], ["Cu", 65], ["Sr", 88], ["Sr", 90], ["I", 127], ["I", 131], ["Pb", 206], ["Pb", 208], ["U", 235], ["U", 238]];
const IONS = [["Li", 1], ["Na", 1], ["K", 1], ["Ag", 1], ["Mg", 2], ["Ca", 2], ["Ba", 2], ["Sr", 2], ["Zn", 2], ["Cu", 2], ["Fe", 2], ["Fe", 3], ["Al", 3],
  ["F", -1], ["Cl", -1], ["Br", -1], ["I", -1], ["O", -2], ["S", -2], ["N", -3], ["P", -3]];
const ionStr = (sym, q) => `${sym}${Math.abs(q) === 1 ? "" : Math.abs(q)}${q > 0 ? "+" : "−"}`;
G["sp.atom"] = {
  lesson: (p = {}) => ({
    isotope: "**Isotopes** are atoms of the same element (same number of protons) with different numbers of **neutrons**, so they have different mass numbers.\n\nWe name an isotope by its mass number: carbon-12 and carbon-14 both have 6 protons, but carbon-12 has 6 neutrons and carbon-14 has 8.\n\nNeutrons = mass number − atomic number. Isotopes of an element have the same chemistry (same electrons) but different masses, and some are radioactive.",
    ion: "An **ion** is an atom that has gained or lost electrons, so it has a charge. The number of protons never changes.\n\nLosing electrons makes a **positive** ion (cation): Na → Na⁺ has 11 protons and 10 electrons. Gaining electrons makes a **negative** ion (anion): Cl → Cl⁻ has 17 protons and 18 electrons.\n\nCharge = protons − electrons, so electrons = protons − charge.",
  }[p.mode] || "An atom has a tiny, dense **nucleus** containing **protons** (positive) and **neutrons** (no charge), surrounded by **electrons** (negative).\n\nThe **atomic number** $Z$ is the number of protons; it identifies the element. In a neutral atom, electrons = protons. The **mass number** $A$ is protons + neutrons, so neutrons $= A - Z$.\n\nExample: an atom of chlorine-35 has $Z = 17$: 17 protons, 17 electrons and $35 - 17 = 18$ neutrons."),
  gen(r, level, p = {}) {
    const mode = p.mode || "basic";
    if (mode === "isotope") {
      const kind = level >= 4 && r.chance(0.5) ? r.pick(["pair", "differ"]) : "neutrons";
      const pool = level <= 2 ? ISOTOPES.filter(([s]) => EL[s].z <= 20) : ISOTOPES;
      const [sym, A] = r.pick(pool), e = EL[sym];
      if (kind === "neutrons") {
        return numP({ q: `How many **neutrons** are in an atom of ${e.name.toLowerCase()}-${A}? (${e.name} has atomic number ${e.z}.)`, value: A - e.z,
          hints: ["The number after the name is the mass number: protons + neutrons.", `Neutrons = ${A} − ${e.z}.`], steps: [`Mass number ${A}, atomic number ${e.z}.`, `Neutrons $= ${A} - ${e.z} = ${A - e.z}$.`], data: { mode, kind, sym, A } });
      }
      if (kind === "differ") {
        const others = ISOTOPES.filter(([s, a]) => s === sym && a !== A);
        if (others.length) {
          const B = r.pick(others)[1];
          return mc(r, { q: `How do atoms of ${e.name.toLowerCase()}-${A} and ${e.name.toLowerCase()}-${B} differ?`, correct: "number of neutrons", wrongs: ["number of protons", "number of electrons", "atomic number", "element name"], n: L(level, [3, 3, 4, 4, 5]),
            hints: ["Both are the same element.", "Same element means same protons; the mass numbers differ."], steps: [`Both have ${e.z} protons. ${A} − ${e.z} = ${A - e.z} neutrons vs ${B} − ${e.z} = ${B - e.z} neutrons.`, "They differ in the **number of neutrons**."], data: { mode, kind, sym, A, B } });
        }
      }
      // pair: which pair are isotopes of the same element
      const sameEl = ISOTOPES.filter(([s, a]) => s === sym && a !== A);
      const B = sameEl.length ? r.pick(sameEl)[1] : A + 1;
      const label = (s1, a1, s2, a2) => `${EL[s1].name.toLowerCase()}-${a1} and ${EL[s2].name.toLowerCase()}-${a2}`;
      const correct = label(sym, A, sym, B);
      const wrongs = [];
      for (let t = 0; t < 20 && wrongs.length < 4; t++) {
        const [s1, a1] = r.pick(ISOTOPES), [s2, a2] = r.pick(ISOTOPES);
        if (s1 !== s2) wrongs.push(label(s1, a1, s2, a2));
      }
      if (wrongs.length < 2) wrongs.push(label("C", 14, "N", 14), label("K", 40, "Ar", 40));
      return mc(r, { q: "Which pair of atoms are **isotopes** of each other?", correct, wrongs, n: L(level, [3, 3, 4, 4, 4]),
        hints: ["Isotopes are the same element.", "Same mass number is NOT enough: carbon-14 and nitrogen-14 are different elements."], steps: [`Only ${correct} are the same element with different mass numbers.`], data: { mode, kind: "pair", sym, A, B } });
    }
    if (mode === "ion") {
      const pool = level <= 2 ? IONS.filter(([s]) => EL[s].z <= 20) : IONS;
      const [sym, q] = r.pick(pool), e = EL[sym], el = e.z - q;
      const ask = level >= 4 && r.chance(0.5) ? "charge" : "electrons";
      if (ask === "charge") {
        return numP({ q: `An ion of ${e.name.toLowerCase()} has ${e.z} protons and ${el} electrons. What is its charge? (Write a number such as 2 or −1.)`, value: q,
          hints: ["Charge = protons − electrons.", `${e.z} − ${el} = ?`], steps: [`Charge $= ${e.z} - ${el} = ${q}$.`, `The ion is ${ionStr(sym, q)}.`], data: { mode, ask, sym, q } });
      }
      return numP({ q: `How many **electrons** does the ion ${m(ionTex(sym, q))} have? (${e.name} has atomic number ${e.z}.)`, value: el,
        hints: [q > 0 ? "A positive ion has LOST electrons." : "A negative ion has GAINED electrons.", `Electrons = ${e.z} − (${q}).`], steps: [`A neutral ${e.name.toLowerCase()} atom has ${e.z} electrons.`, `${q > 0 ? `It lost ${q}` : `It gained ${-q}`}, so it has **${el}** electrons.`], data: { mode, ask, sym, q } });
    }
    const maxZ = L(level, [10, 20, 36, 56, 86]);
    const zs = Array.from({ length: maxZ }, (_, i) => i + 1).filter((z) => elz(z).group != null);
    const e = elz(r.pick(zs)), A = commonA(e), nN = A - e.z;
    const ask = r.pick(L(level, [["p", "e"], ["p", "n", "e"], ["n", "A"], ["n", "A", "Z"], ["n", "A", "Z"]]));
    const visual = e.z <= 20 && level <= 2 ? { type: "sci-p-atom", protons: e.z, neutrons: nN, electrons: e.z, sym: e.sym } : undefined;
    const base = { data: { mode, z: e.z, A, ask } };
    if (ask === "A") return numP({ q: `A neutral atom has ${e.z} protons and ${nN} neutrons. What is its mass number?`, value: A, visual, hints: ["Mass number = protons + neutrons.", `${e.z} + ${nN}`], steps: [`$A = ${e.z} + ${nN} = ${A}$.`, `It is ${e.name.toLowerCase()}-${A}.`], ...base });
    if (ask === "Z") return numP({ q: `A neutral atom has mass number ${A} and ${nN} neutrons. What is its atomic number?`, value: e.z, hints: ["Atomic number = number of protons.", `Protons = ${A} − ${nN}.`], steps: [`$Z = ${A} - ${nN} = ${e.z}$.`, `The element is ${e.name.toLowerCase()}.`], ...base });
    const word = { p: "protons", n: "neutrons", e: "electrons" }[ask];
    const val = ask === "n" ? nN : e.z;
    return numP({ q: `A neutral atom of ${e.name.toLowerCase()} (atomic number ${e.z}) has a mass number of ${A}. How many **${word}** does it have?`, value: val, visual,
      hints: [ask === "n" ? "Neutrons = mass number − atomic number." : ask === "p" ? "The atomic number is the number of protons." : "In a neutral atom, electrons = protons.", ask === "n" ? `${A} − ${e.z}` : `The atomic number is ${e.z}.`],
      steps: [ask === "n" ? `Neutrons $= ${A} - ${e.z} = ${nN}$.` : `${cap(word)} $= ${e.z}$.`, `So it has **${val}** ${word}.`], ...base });
  },
};

/* ===================================================== electron configuration */
const AUFBAU = [["1s", 2], ["2s", 2], ["2p", 6], ["3s", 2], ["3p", 6], ["4s", 2], ["3d", 10], ["4p", 6]];
function config(z) { const out = []; let left = z; for (const [o, c] of AUFBAU) { if (left <= 0) break; const k = Math.min(c, left); out.push([o, k]); left -= k; } return out; }
const cfgTex = (cfg) => cfg.map(([o, k]) => `${o}^{${k}}`).join("\\,");
const NOBLE = [[2, "He"], [10, "Ne"], [18, "Ar"]];
function cfgShort(cfg, z) {
  const core = NOBLE.filter(([n]) => n < z).pop();
  if (!core) return cfgTex(cfg);
  let left = core[0];
  const rest = [];
  for (const [o, k] of cfg) { if (left >= k) { left -= k; continue; } rest.push([o, k]); }
  return `[\\text{${core[1]}}]\\,` + cfgTex(rest);
}
G["sp.econfig"] = {
  lesson: "Electrons fill **sublevels** (s, p, d, f) in order of increasing energy. An s sublevel holds 2 electrons, p holds 6, d holds 10 and f holds 14.\n\nThe filling order (Aufbau principle) for the first 36 elements is: 1s, 2s, 2p, 3s, 3p, **4s, 3d**, 4p. Note that 4s fills before 3d.\n\nWrite each sublevel with its electron count as a superscript: oxygen (8 electrons) is $1s^{2}\\,2s^{2}\\,2p^{4}$. The superscripts must add up to the atomic number. **Noble-gas shorthand** replaces the inner electrons with the previous noble gas: sodium is $[\\text{Ne}]\\,3s^{1}$.\n\n(Chromium and copper are famous exceptions and are not used here.)",
  gen(r, level) {
    const maxZ = L(level, [10, 18, 20, 30, 36]);
    let z;
    do z = r.int(Math.max(1, Math.floor(maxZ / 3)), maxZ); while (z === 24 || z === 29);
    const e = elz(z), cfg = config(z);
    const ask = level >= 2 && r.chance(0.45) ? "count" : "full";
    if (ask === "count") {
      const present = cfg.map(([o]) => o);
      const orb = r.pick(present);
      const k = cfg.find(([o]) => o === orb)[1];
      return numP({ q: `How many electrons are in the **${orb}** sublevel of a ground-state ${e.name.toLowerCase()} atom (Z = ${z})?`, value: k,
        hints: ["Fill in order: 1s 2s 2p 3s 3p 4s 3d 4p. Capacities: s 2, p 6, d 10.", `Write the full configuration for ${z} electrons.`], steps: [`${e.name}: ${m(cfgTex(cfg))}.`, `The ${orb} sublevel holds **${k}** electrons.`], data: { z, ask, orb } });
    }
    const short = level === 5;
    const fmtC = (c) => (short ? cfgShort(c, z) : cfgTex(c));
    const correct = m(fmtC(cfg));
    const wrongCfgs = [];
    const last = cfg.length - 1;
    if (cfg[last][1] > 1) wrongCfgs.push(cfg.map(([o, k], i) => [o, i === last ? k - 1 : k]));
    if (cfg[last][1] < AUFBAU[last][1]) wrongCfgs.push(cfg.map(([o, k], i) => [o, i === last ? k + 1 : k]));
    if (last >= 1 && cfg[last - 1][1] > 1) { const w = cfg.map(([o, k]) => [o, k]); w[last - 1][1] -= 1; w[last][1] += 1; if (w[last][1] <= AUFBAU[last][1]) wrongCfgs.push(w); }
    if (last + 1 < AUFBAU.length && cfg[last][1] > 1) { const w = cfg.map(([o, k]) => [o, k]); w[last][1] -= 1; w.push([AUFBAU[last + 1][0], 1]); wrongCfgs.push(w); }
    const over = cfg.map(([o, k]) => [o, k]); const pi = over.findIndex(([o]) => o.endsWith("p"));
    if (pi >= 0 && pi < last) { over[pi][1] = 8; wrongCfgs.push(over); }
    if (z > 20) wrongCfgs.push(cfg.filter(([o]) => o !== "4s").map(([o, k]) => [o, o === "3d" ? k + 2 : k]));
    return mc(r, { q: `Which is the ground-state electron configuration of ${e.name.toLowerCase()} (Z = ${z})?`, correct, wrongs: wrongCfgs.map((c) => m(fmtC(c))), n: L(level, [3, 3, 4, 4, 4]),
      hints: [`The superscripts must add up to ${z}.`, "Fill each sublevel completely (s 2, p 6, d 10) before moving on, in the order 1s 2s 2p 3s 3p 4s 3d 4p."],
      steps: [`Filling ${z} electrons in order gives ${m(cfgTex(cfg))}.`, short ? `In noble-gas shorthand: ${correct}.` : `Check: the superscripts add to ${z}.`], data: { z, ask, short } });
  },
};

/* ================================================================ bonding */
const BOND_METALS = ["Li", "Na", "K", "Mg", "Ca", "Ba", "Sr"], BOND_NONMETALS = ["F", "Cl", "Br", "I", "O", "S", "N"];
const ALLOY_METALS = ["Cu", "Zn", "Fe", "Ni", "Sn", "Al", "Ag", "Au", "Mg"];
const COV = ["H", "C", "N", "O", "F", "P", "S", "Cl", "Br", "I"];
const EN = { H: 2.2, C: 2.55, N: 3.04, O: 3.44, F: 3.98, P: 2.19, S: 2.58, Cl: 3.16, Br: 2.96, I: 2.66 };
G["sp.bondType"] = {
  lesson: (p = {}) => (p.polar
    ? "**Electronegativity** (EN) measures how strongly an atom pulls on shared electrons. Fluorine is the most electronegative element.\n\nIn a covalent bond, find the difference $\\Delta EN$. If it is small (here: less than 0.4) the electrons are shared about equally: a **nonpolar covalent** bond. If it is larger (0.4 or more, for two nonmetals) one atom pulls harder, giving partial charges $\\delta^{+}$ and $\\delta^{-}$: a **polar covalent** bond.\n\nBonds between two identical atoms (Cl–Cl, O=O) always have $\\Delta EN = 0$ and are nonpolar."
    : "Atoms bond to reach a more stable arrangement of electrons.\n\n**Ionic bonds** form between a **metal** and a **nonmetal**: the metal gives electrons to the nonmetal, making oppositely charged ions that attract (NaCl, MgO).\n\n**Covalent bonds** form between **nonmetals**, which **share** pairs of electrons (H₂O, CO₂, Cl₂).\n\n**Metallic bonding** holds **metals** together: positive metal ions sit in a 'sea' of shared, free-moving electrons, which is why metals conduct electricity."),
  gen(r, level, p = {}) {
    if (p.polar) {
      for (let t = 0; t < 100; t++) {
        const a = r.pick(COV), b = level <= 2 && r.chance(0.3) ? a : r.pick(COV);
        if ((a === "H" && b === "F") || (a === "F" && b === "H")) continue;
        const d = Math.abs(EN[a] - EN[b]);
        if (Math.abs(d - 0.4) < 0.06) continue;
        const cls = d < 0.4 ? "nonpolar covalent" : "polar covalent";
        return mc(r, { q: `Electronegativities: ${a} = ${EN[a].toFixed(2)}, ${b} = ${EN[b].toFixed(2)}. Classify the ${a}–${b} bond (use ΔEN < 0.4 for nonpolar).`, correct: cls, wrongs: ["nonpolar covalent", "polar covalent", "ionic"].filter((x) => x !== cls), n: level <= 2 ? 2 : 3,
          hints: ["Subtract the two electronegativities.", `ΔEN = |${EN[a].toFixed(2)} − ${EN[b].toFixed(2)}|.`], steps: [`$\\Delta EN = |${EN[a].toFixed(2)} - ${EN[b].toFixed(2)}| = ${fmt(r2(d))}$.`, `${fmt(r2(d))} ${d < 0.4 ? "<" : "≥"} 0.4, so the bond is **${cls}**.`], data: { polar: true, a, b } });
      }
    }
    const kind = r.pick(level === 1 ? ["ionic", "covalent"] : ["ionic", "covalent", "metallic"]);
    let a, b;
    if (kind === "ionic") { a = r.pick(BOND_METALS); b = r.pick(BOND_NONMETALS); }
    else if (kind === "covalent") { a = r.pick(COV); b = r.pick(COV); }
    else { [a, b] = r.sample(ALLOY_METALS, 2); }
    const ea = EL[a], eb = EL[b];
    const desc = (e) => `${e.name.toLowerCase()} (${e.sym}, a ${metalClass(e)})`;
    return mc(r, { q: `What type of bonding forms between ${a === b ? `two ${ea.name.toLowerCase()} atoms` : `${ea.name.toLowerCase()} and ${eb.name.toLowerCase()}`}?`, correct: kind, wrongs: ["ionic", "covalent", "metallic"].filter((x) => x !== kind), n: level === 1 ? 2 : 3,
      hints: ["Decide whether each element is a metal or a nonmetal.", `${desc(ea)}${a === b ? "" : " and " + desc(eb)}.`],
      steps: [kind === "ionic" ? "Metal + nonmetal: electrons are transferred, forming ions." : kind === "covalent" ? "Nonmetal + nonmetal: electrons are shared." : "Metal + metal: a sea of shared electrons.", `So the bonding is **${kind}**.`], data: { a, b } });
  },
};

/* ========================================================= ionic formulas */
const CATIONS = [["Na", 1, "sodium"], ["K", 1, "potassium"], ["Li", 1, "lithium"], ["Ag", 1, "silver"], ["NH4", 1, "ammonium", 1], ["Mg", 2, "magnesium"], ["Ca", 2, "calcium"],
  ["Ba", 2, "barium"], ["Zn", 2, "zinc"], ["Cu", 2, "copper(II)"], ["Fe", 2, "iron(II)"], ["Fe", 3, "iron(III)"], ["Al", 3, "aluminium"]];
const ANIONS = [["Cl", -1, "chloride"], ["Br", -1, "bromide"], ["I", -1, "iodide"], ["F", -1, "fluoride"], ["O", -2, "oxide"], ["S", -2, "sulfide"], ["N", -3, "nitride"],
  ["OH", -1, "hydroxide", 1], ["NO3", -1, "nitrate", 1], ["SO4", -2, "sulfate", 1], ["CO3", -2, "carbonate", 1], ["PO4", -3, "phosphate", 1]];
const ionPart = (f, k, poly) => (k === 1 ? f : poly ? `(${f})${k}` : `${f}${k}`);
export function ionicFormula(cat, an) {
  const g = gcd(cat[1], -an[1]);
  const nc = -an[1] / g, na = cat[1] / g;
  return { nc, na, f: ionPart(cat[0], nc, cat[3]) + ionPart(an[0], na, an[3]) };
}
const okPair = (c, a) => !(c[0] === "NH4" && !a[3] && a[1] < -1) && !(a[0] === "N" && !["Li", "Na", "Mg", "Ca", "Al"].includes(c[0])) && !(a[0] === "CO3" && c[1] === 3) && !(c[0] === "Ag" && a[1] < -1 && !a[3]);
G["sp.ionicFormula"] = {
  lesson: "An ionic compound is electrically **neutral**: the total positive charge equals the total negative charge.\n\nTo write the formula, find the smallest numbers of each ion that balance. A quick method is to **cross over** the charge numbers and then reduce: Al³⁺ and O²⁻ give Al₂O₃ (2 × 3 = 6 positive, 3 × 2 = 6 negative). Ca²⁺ and O²⁻ cross to Ca₂O₂, which reduces to CaO.\n\n**Polyatomic ions** (like OH⁻, NO₃⁻, SO₄²⁻, CO₃²⁻, PO₄³⁻, NH₄⁺) stay together; put brackets around them when you need more than one: Ca(OH)₂, Al₂(SO₄)₃. The cation is written first and named first: magnesium chloride is MgCl₂.",
  gen(r, level) {
    const poly = level >= 3;
    let cat, an;
    for (let t = 0; t < 100; t++) {
      cat = r.pick(poly ? CATIONS : CATIONS.filter((c) => !c[3]));
      an = r.pick(poly ? ANIONS : ANIONS.filter((a) => !a[3]));
      if (!okPair(cat, an)) continue;
      if (level >= 2 && cat[1] === -an[1] && r.chance(0.6)) continue; // prefer unequal charges as level rises
      break;
    }
    const { nc, na, f } = ionicFormula(cat, an);
    const name = `${cat[2]} ${an[2]}`;
    const ionsTxt = `${m(ionTex(cat[0], cat[1]))} and ${m(ionTex(an[0], an[1]))}`;
    const steps = [`Charges: ${ionsTxt}.`, `Need $${nc} \\times ${cat[1]} = ${na} \\times ${-an[1]} = ${nc * cat[1]}$ units of charge each way.`, `Formula: ${m(chem(f))}.`];
    const hints = ["Total positive charge must equal total negative charge.", `Try crossing over: ${-an[1]} of the cation and ${cat[1]} of the anion, then reduce if possible.`];
    if (level === 5 && r.chance(0.6)) {
      const which = r.chance(0.5) ? "cat" : "an";
      return numP({ q: `How many **${which === "cat" ? cat[2] : an[2]}** ions are in one formula unit of ${name}? (Ions: ${ionsTxt}.)`, value: which === "cat" ? nc : na, hints, steps, data: { cat: cat[0], cq: cat[1], an: an[0], aq: an[1], ask: which } });
    }
    const wrongF = new Set();
    wrongF.add(ionPart(cat[0], na, cat[3]) + ionPart(an[0], nc, an[3]));
    wrongF.add(cat[0] + an[0]);
    wrongF.add(ionPart(cat[0], -an[1], cat[3]) + ionPart(an[0], cat[1], an[3]));
    if (an[3] && na > 1) wrongF.add(cat[0] + (nc > 1 ? nc : "") + an[0] + na);
    if (cat[3] && nc > 1) wrongF.add(cat[0] + nc + an[0]);
    wrongF.add(ionPart(cat[0], nc + 1, cat[3]) + ionPart(an[0], na, an[3]));
    wrongF.delete(f);
    // never offer an unreduced form that is chemically the same ratio as a "wrong" answer: drop ones with the same ratio
    const ratio = (s) => { const c = parseFormula(s); return Object.keys(c).sort().map((k) => k + c[k]).join(""); };
    const rf = ratio(f);
    const wrongs = [...wrongF].filter((w) => { const c = parseFormula(w), c0 = parseFormula(f); const keys = Object.keys(c0); const kk = c[keys[0]] / c0[keys[0]]; return ratio(w) !== rf && !keys.every((k) => Math.abs(c[k] / c0[k] - kk) < 1e-9 && Object.keys(c).length === keys.length); });
    return mc(r, { q: `What is the formula of **${name}**? (Ions: ${ionsTxt}.)`, correct: m(chem(f)), wrongs: wrongs.map((w) => m(chem(w))), n: L(level, [3, 3, 4, 4, 4]), hints, steps, data: { cat: cat[0], cq: cat[1], an: an[0], aq: an[1], ask: "formula", f } });
  },
};

/* ======================================================== reactions bank */
// "coef formula + ... -> ...|type" ; type * = also describable as combustion (excluded from type questions)
const RXN_SRC = ["2H2 + O2 -> 2H2O|syn*", "N2 + 3H2 -> 2NH3|syn", "2Na + Cl2 -> 2NaCl|syn", "4Fe + 3O2 -> 2Fe2O3|syn*", "4Al + 3O2 -> 2Al2O3|syn*", "2Mg + O2 -> 2MgO|syn*",
  "CaO + H2O -> Ca(OH)2|syn", "2SO2 + O2 -> 2SO3|syn*", "P4 + 5O2 -> P4O10|syn*", "3Ca + N2 -> Ca3N2|syn", "H2 + Cl2 -> 2HCl|syn", "2K + Br2 -> 2KBr|syn", "3Mg + N2 -> Mg3N2|syn",
  "2H2O2 -> 2H2O + O2|dec", "2KClO3 -> 2KCl + 3O2|dec", "CaCO3 -> CaO + CO2|dec", "2NaN3 -> 2Na + 3N2|dec", "2HgO -> 2Hg + O2|dec", "2H2O -> 2H2 + O2|dec",
  "2NaHCO3 -> Na2CO3 + H2O + CO2|dec", "2NaCl -> 2Na + Cl2|dec",
  "Zn + 2HCl -> ZnCl2 + H2|sr", "2Al + 6HCl -> 2AlCl3 + 3H2|sr", "Fe + CuSO4 -> FeSO4 + Cu|sr", "Cl2 + 2KBr -> 2KCl + Br2|sr", "2Na + 2H2O -> 2NaOH + H2|sr",
  "Cu + 2AgNO3 -> Cu(NO3)2 + 2Ag|sr", "Mg + 2HCl -> MgCl2 + H2|sr", "2Al + Fe2O3 -> Al2O3 + 2Fe|sr", "Cl2 + 2KI -> 2KCl + I2|sr", "2Li + 2H2O -> 2LiOH + H2|sr", "2Fe2O3 + 3C -> 4Fe + 3CO2|sr",
  "AgNO3 + NaCl -> AgCl + NaNO3|dr", "BaCl2 + Na2SO4 -> BaSO4 + 2NaCl|dr", "Pb(NO3)2 + 2KI -> PbI2 + 2KNO3|dr", "HCl + NaOH -> NaCl + H2O|dr", "H2SO4 + 2NaOH -> Na2SO4 + 2H2O|dr",
  "FeCl3 + 3NaOH -> Fe(OH)3 + 3NaCl|dr", "Ca(OH)2 + 2HCl -> CaCl2 + 2H2O|dr", "Na2CO3 + CaCl2 -> CaCO3 + 2NaCl|dr",
  "CH4 + 2O2 -> CO2 + 2H2O|comb", "C3H8 + 5O2 -> 3CO2 + 4H2O|comb", "2C2H6 + 7O2 -> 4CO2 + 6H2O|comb", "C2H5OH + 3O2 -> 2CO2 + 3H2O|comb", "2C4H10 + 13O2 -> 8CO2 + 10H2O|comb",
  "C6H12O6 + 6O2 -> 6CO2 + 6H2O|comb", "2C8H18 + 25O2 -> 16CO2 + 18H2O|comb", "2CH3OH + 3O2 -> 2CO2 + 4H2O|comb", "C2H4 + 3O2 -> 2CO2 + 2H2O|comb"];
const parseSide = (s) => s.split(" + ").map((t) => { const mt = /^(\d*)(.+)$/.exec(t.trim()); return [mt[1] ? Number(mt[1]) : 1, mt[2]]; });
export const REACTIONS = RXN_SRC.map((src) => {
  const [eq, type] = src.split("|"), [lhs, rhs] = eq.split(" -> ");
  return { src: eq, type: type.replace("*", ""), amb: type.endsWith("*"), lhs: parseSide(lhs), rhs: parseSide(rhs) };
});
const RTYPE = { syn: "synthesis", dec: "decomposition", sr: "single replacement", dr: "double replacement", comb: "combustion" };
const eqTex = (rx, opts = {}) => {
  const all = [...rx.lhs, ...rx.rhs];
  const c = opts.coefs || all.map(([k]) => k);
  const hide = opts.hide ?? -1;
  const part = (side, off) => side.map(([, f], j) => (opts.blankAll ? "\\blank\\," + chem(f) : off + j === hide ? "\\blank\\," + chem(f) : coefTex(c[off + j], f))).join(" + ");
  return `${part(rx.lhs, 0)} \\to ${part(rx.rhs, rx.lhs.length)}`;
};
const rxScore = (rx) => [...rx.lhs, ...rx.rhs].reduce((s, [k]) => s + k, 0);
const RX_SORTED = REACTIONS.map((_, i) => i).sort((a, b) => rxScore(REACTIONS[a]) - rxScore(REACTIONS[b]) || a - b);
const bandPick = (r, level, arr) => { const n = arr.length, [lo, hi] = L(level, [[0, 0.35], [0, 0.55], [0.2, 0.75], [0.4, 0.9], [0.6, 1]]); return arr[r.int(Math.floor(lo * (n - 1)), Math.ceil(hi * (n - 1)))]; };
function atomCountSteps(rx) {
  const els = elemsOf(...[...rx.lhs, ...rx.rhs].map(([, f]) => f));
  const side = (s, e) => s.reduce((t, [k, f]) => t + k * (parseFormula(f)[e] || 0), 0);
  return els.map((e) => `${e}: ${side(rx.lhs, e)} on the left, ${side(rx.rhs, e)} on the right.`).join("\n");
}
G["sp.balance"] = {
  lesson: "A chemical equation must obey the **law of conservation of mass**: every atom on the left (reactants) must appear on the right (products).\n\nWe balance an equation by changing the **coefficients** (the big numbers in front of formulas), never the subscripts, because changing a subscript would change the substance itself.\n\nA good strategy: start with the element that appears in the fewest formulas, leave H and O (and lone elements like O₂ or Fe) until last, then check every element. Use the **smallest whole-number** coefficients; a coefficient of 1 is not written.",
  gen(r, level, p = {}) {
    const allOnes = (i) => [...REACTIONS[i].lhs, ...REACTIONS[i].rhs].every(([k]) => k === 1);
    const ri = bandPick(r, level, p.mode === "list" ? RX_SORTED : RX_SORTED.filter((i) => !allOnes(i))), rx = REACTIONS[ri];
    const all = [...rx.lhs, ...rx.rhs], coefs = all.map(([k]) => k);
    if (p.mode === "list") {
      return {
        q: `Balance the equation. Type the coefficients in order, separated by commas (write 1 where no number is needed).\n\n${m(eqTex(rx, { blankAll: true }))}`,
        a: { kind: "list", items: coefs.map((k) => ({ kind: "num", value: k })) },
        hints: ["Count each kind of atom on both sides.", "Balance elements that appear in only one reactant and one product first; save H, O and lone elements for last.", `The first coefficient is ${coefs[0]}.`],
        steps: [`Balanced: ${m(eqTex(rx))}.`, `Check:\n${atomCountSteps(rx)}`, `Coefficients: ${coefs.join(", ")}.`],
        data: { rx: ri, mode: "list" },
      };
    }
    const cand = coefs.map((k, i) => (k > 1 ? i : -1)).filter((i) => i >= 0);
    const hide = cand.length ? r.pick(cand) : r.int(0, all.length - 1);
    const f = all[hide][1], els = Object.keys(parseFormula(f));
    return numP({
      q: `What coefficient belongs in the box to balance this equation?\n\n${m(eqTex(rx, { hide }))}`, value: coefs[hide],
      hints: ["Count each kind of atom on both sides.", `Focus on ${els[0]}: how many ${els[0]} atoms are on the other side?`],
      steps: [`Balanced: ${m(eqTex(rx))}.`, `Check:\n${atomCountSteps(rx)}`, `So the missing coefficient is **${coefs[hide]}**.`],
      data: { rx: ri, mode: "missing", hide },
    });
  },
};
G["sp.rxnType"] = {
  lesson: "Many reactions fit one of five patterns.\n\n**Synthesis** (combination): A + B → AB. **Decomposition**: AB → A + B. **Single replacement**: A + BC → AC + B (one element swaps into a compound). **Double replacement**: AB + CD → AD + CB (partners swap; neutralisation and precipitation reactions are examples). **Combustion**: a fuel (often a hydrocarbon) reacts with O₂, giving CO₂ and H₂O.\n\nLook at the number of reactants and products, and whether lone elements appear.",
  gen(r, level) {
    const pool = REACTIONS.map((_, i) => i).filter((i) => !REACTIONS[i].amb);
    const ri = r.pick(pool), rx = REACTIONS[ri], t = RTYPE[rx.type];
    return mc(r, { q: `What type of reaction is this?\n\n${m(eqTex(rx))}`, correct: t, wrongs: Object.values(RTYPE), n: L(level, [3, 3, 4, 5, 5]),
      hints: ["Count the reactants and products, and look for lone elements.", { syn: "Two or more substances join into one product.", dec: "One reactant breaks into two or more products.", sr: "A lone element replaces another element in a compound.", dr: "Two compounds swap partners.", comb: "A fuel reacts with O₂, giving CO₂ and H₂O." }[rx.type]],
      steps: [`Pattern: ${{ syn: "A + B → AB", dec: "AB → A + B", sr: "A + BC → AC + B", dr: "AB + CD → AD + CB", comb: "fuel + O₂ → CO₂ + H₂O" }[rx.type]}.`, `So it is **${t}**.`], data: { rx: ri } });
  },
};

/* ===================================================== molar mass & moles */
const MM_POOL = [["H2O", "CO2", "NaCl", "O2", "NH3", "CH4", "HCl", "MgO", "KCl", "N2"], ["CaCO3", "H2SO4", "NaOH", "KBr", "C2H6", "SO2", "CaCl2", "NO2", "LiF", "HNO3"],
  ["C6H12O6", "Ca(OH)2", "Na2CO3", "KNO3", "C2H5OH", "NaHCO3", "Fe2O3", "Al2O3", "MgCl2", "CuO"], ["Mg(NO3)2", "(NH4)2SO4", "Ca3(PO4)2", "Al2(SO4)3", "KMnO4", "CuSO4", "Na3PO4", "C12H22O11", "Fe(OH)3", "Ba(OH)2"],
  ["K2Cr2O7", "Ca(NO3)2", "(NH4)3PO4", "C8H18", "Pb(NO3)2", "Fe2(SO4)3", "Mg3(PO4)2", "NH4NO3", "C3H8O3", "Al(NO3)3"]];
const mmSteps = (f) => { const c = parseFormula(f); const parts = Object.keys(c).map((s) => `${c[s]} \\times ${mass2(s).toFixed(2)}`); return [`Count atoms in ${m(chem(f))}: ${Object.keys(c).map((s) => `${s} ${c[s]}`).join(", ")}.`, `$M = ${parts.join(" + ")} = ${molarMass(f).toFixed(2)}$ g/mol.`]; };
G["sp.molarMass"] = {
  lesson: "The **molar mass** of a substance is the mass of one mole of it, in grams per mole (g/mol). It equals the sum of the atomic masses of all the atoms in the formula.\n\nFor water, H₂O: $2 \\times 1.01 + 16.00 = 18.02$ g/mol.\n\nRemember that a subscript after brackets multiplies everything inside: Ca(OH)₂ contains 1 Ca, 2 O and 2 H. Use the atomic masses given in the question.",
  gen(r, level) {
    const f = r.pick(L(level, MM_POOL)), els = Object.keys(parseFormula(f));
    return numP({ q: `Find the molar mass of ${m(chem(f))}. Use ${massList(els)} (g/mol). Give your answer to 2 decimal places.`, value: molarMass(f), unit: "g/mol", tol: 0.01,
      hints: ["Count how many atoms of each element are in the formula.", "Multiply each count by its atomic mass, then add."], steps: mmSteps(f), data: { f } });
  },
};
const NA = 6.02;
const MOLE_POOL = ["H2O", "CO2", "NaCl", "CH4", "NH3", "O2", "CaCO3", "C6H12O6", "NaOH", "H2SO4"];
G["sp.moles"] = {
  lesson: "A **mole** is a counting unit for particles: 1 mol = $6.02 \\times 10^{23}$ particles (Avogadro's number).\n\nMass and moles are linked by molar mass $M$: $n = \\dfrac{m}{M}$ and $m = nM$.\n\nParticles and moles are linked by Avogadro's number: $N = n \\times 6.02 \\times 10^{23}$. To go from mass to particles, convert mass → moles → particles.",
  gen(r, level) {
    const f = r.pick(MOLE_POOL), M = molarMass(f), els = Object.keys(parseFormula(f));
    const mode = L(level, ["m2n", "n2m", "n2N", "N2n", "m2N"]);
    const n = r.pick(L(level, [[0.5, 1, 2, 3, 4], [0.25, 0.5, 1.5, 2.5, 3], [0.25, 0.5, 0.75, 1, 1.25, 1.5], [0.25, 0.5, 0.75, 1.25, 1.5], [0.25, 0.5, 0.75, 1.25, 1.5]]));
    const mass = r2(n * M), Nm = r2(n * NA);
    const mm = `Molar mass of ${m(chem(f))} = ${M.toFixed(2)} g/mol (from ${massList(els)}).`;
    if (mode === "m2n") return numP({ q: `How many moles are in ${fmt(mass)} g of ${m(chem(f))}? Use ${massList(els)}. Round to 2 decimal places.`, value: r2(mass / M), unit: "mol", tol: 0.01, hints: ["First find the molar mass.", "$n = m / M$."], steps: [mm, `$n = \\dfrac{${fmt(mass)}}{${M.toFixed(2)}} = ${fmt(r2(mass / M))}$ mol.`], data: { f, mode, mass } });
    if (mode === "n2m") return numP({ q: `What is the mass of ${fmt(n)} mol of ${m(chem(f))}? Use ${massList(els)}. Round to 2 decimal places.`, value: r2(n * M), unit: "g", tol: 0.01, hints: ["First find the molar mass.", "$m = nM$."], steps: [mm, `$m = ${fmt(n)} \\times ${M.toFixed(2)} = ${fmt(r2(n * M))}$ g.`], data: { f, mode, n } });
    if (mode === "n2N") return numP({ q: `How many molecules (or formula units) are in ${fmt(n)} mol of ${m(chem(f))}? Use $6.02 \\times 10^{23}$ per mole and give the number that goes in front of $\\times 10^{23}$.`, value: Nm, tol: 0.01, prompt: "N = ", unit: "× 10²³", hints: ["Multiply moles by Avogadro's number.", `${fmt(n)} × 6.02 = ?`], steps: [`$N = ${fmt(n)} \\times 6.02 \\times 10^{23} = ${fmt(Nm)} \\times 10^{23}$.`], data: { f, mode, n } });
    if (mode === "N2n") return numP({ q: `A sample contains $${fmt(Nm)} \\times 10^{23}$ molecules of ${m(chem(f))}. How many moles is that? Use $6.02 \\times 10^{23}$ per mole. Round to 2 decimal places.`, value: r2(Nm / NA), unit: "mol", tol: 0.01, hints: ["Divide the number of particles by Avogadro's number.", `${fmt(Nm)} ÷ 6.02`], steps: [`$n = \\dfrac{${fmt(Nm)} \\times 10^{23}}{6.02 \\times 10^{23}} = ${fmt(r2(Nm / NA))}$ mol.`], data: { f, mode, Nm } });
    const nn = mass / M, NN = r2(nn * NA);
    return numP({ q: `How many molecules (or formula units) are in ${fmt(mass)} g of ${m(chem(f))}? Use ${massList(els)} and $6.02 \\times 10^{23}$ per mole. Give the number in front of $\\times 10^{23}$, to 2 decimal places.`, value: NN, tol: 0.01, prompt: "N = ", unit: "× 10²³", hints: ["Convert grams to moles first.", "Then multiply by Avogadro's number."], steps: [mm, `$n = ${fmt(mass)} / ${M.toFixed(2)} = ${fmt(roundTo(nn, 4))}$ mol.`, `$N = ${fmt(roundTo(nn, 4))} \\times 6.02 \\times 10^{23} = ${fmt(NN)} \\times 10^{23}$.`], data: { f, mode, mass } });
  },
};

/* ============================================================ stoichiometry */
const STOICH_RX = REACTIONS.map((_, i) => i).filter((i) => REACTIONS[i].lhs.length === 2);
G["sp.stoich"] = {
  lesson: (p = {}) => (p.mode === "limiting"
    ? "When reactants are not in the exact ratio of the balanced equation, one runs out first: the **limiting reactant**. It decides how much product forms; the other reactant is **in excess**.\n\nMethod: convert each reactant's mass to moles. Divide each by its coefficient; the smallest result identifies the limiting reactant. Then use the limiting reactant's moles and the mole ratio to find the product, and convert to grams.\n\nAlways start from a correctly balanced equation."
    : "**Stoichiometry** uses a balanced equation as a recipe. The coefficients give the **mole ratio** between substances.\n\nIn N₂ + 3H₂ → 2NH₃, 1 mol of N₂ reacts with 3 mol of H₂ to give 2 mol of NH₃.\n\nTo go from mass of A to mass of B: grams A → moles A (÷ molar mass) → moles B (× ratio of coefficients) → grams B (× molar mass). Never compare grams directly; always go through moles."),
  gen(r, level, p = {}) {
    const ri = r.pick(STOICH_RX), rx = REACTIONS[ri], all = [...rx.lhs, ...rx.rhs];
    if (p.mode === "limiting") {
      const [A, B] = rx.lhs, P = r.pick(rx.rhs);
      const MA = molarMass(A[1]), MB = molarMass(B[1]), MP = molarMass(P[1]);
      const nA = r.pick([0.5, 1, 1.5, 2, 2.5, 3]), ratio = r.pick([0.5, 0.75, 1.25, 1.5, 2]);
      const nB = (nA / A[0]) * B[0] * ratio;
      const mA = r1(nA * MA), mB = r1(nB * MB);
      const sA = mA / MA / A[0], sB = mB / MB / B[0];
      const lim = sA < sB ? A : B, nLim = (lim === A ? mA / MA : mB / MB);
      const mP = r1((nLim / lim[0]) * P[0] * MP);
      const els = elemsOf(A[1], B[1], P[1]);
      const qBase = `For the reaction ${m(eqTex(rx))}, ${fmt(mA)} g of ${m(chem(A[1]))} is mixed with ${fmt(mB)} g of ${m(chem(B[1]))}. Use ${massList(els)}.`;
      const steps = [`Moles: ${m(chem(A[1]))} $= ${fmt(mA)} / ${MA.toFixed(2)} = ${fmt(roundTo(mA / MA, 3))}$; ${m(chem(B[1]))} $= ${fmt(mB)} / ${MB.toFixed(2)} = ${fmt(roundTo(mB / MB, 3))}$.`,
        `Divide by coefficients: ${fmt(roundTo(sA, 3))} vs ${fmt(roundTo(sB, 3))}. The smaller belongs to ${m(chem(lim[1]))}, the limiting reactant.`];
      if (level <= 2) {
        return mc(r, { q: `${qBase}\n\nWhich reactant is limiting?`, correct: m(chem(lim[1])), wrongs: [m(chem((lim === A ? B : A)[1]))], n: 2, hints: ["Convert both masses to moles.", "Divide each by its coefficient; the smaller value is limiting."], steps, data: { rx: ri, mode: "limiting", ask: "which", A: A[1], B: B[1], mA, mB } });
      }
      return numP({ q: `${qBase}\n\nWhat mass of ${m(chem(P[1]))} can form? Round to 0.1 g.`, value: mP, unit: "g", tol: 0.1,
        hints: ["Find the limiting reactant first.", "Use the limiting reactant's moles and the mole ratio."], steps: [...steps, `Product: $${fmt(roundTo(nLim, 4))} \\times \\dfrac{${P[0]}}{${lim[0]}} \\times ${MP.toFixed(2)} = ${fmt(mP)}$ g.`], data: { rx: ri, mode: "limiting", ask: "mass", A: A[1], B: B[1], P: P[1], mA, mB } });
    }
    let gi, ti;
    do { gi = r.int(0, all.length - 1); ti = r.int(0, all.length - 1); } while (gi === ti);
    const [cg, fg] = all[gi], [ct, ft] = all[ti];
    if (level <= 2) {
      const ng = r.pick([1, 2, 3, 4, 5, 6, 0.5, 1.5]), nt = r2((ng * ct) / cg);
      return numP({ q: `For the reaction ${m(eqTex(rx))}, how many moles of ${m(chem(ft))} are ${ti < rx.lhs.length ? "needed to react with" : "produced from"} ${fmt(ng)} mol of ${m(chem(fg))}? Round to 2 decimal places if needed.`, value: nt, unit: "mol", tol: 0.01,
        hints: ["Use the coefficients as a mole ratio.", `The ratio is ${ct} ${ft} : ${cg} ${fg}.`], steps: [`$n = ${fmt(ng)} \\times \\dfrac{${ct}}{${cg}} = ${fmt(nt)}$ mol.`], data: { rx: ri, mode: "mole", gi, ti, ng } });
    }
    const Mg = molarMass(fg), Mt = molarMass(ft), els = elemsOf(fg, ft);
    const ng = r.pick([0.25, 0.5, 1, 1.5, 2, 2.5]), mg = r1(ng * Mg);
    const mt = r1((mg / Mg) * (ct / cg) * Mt);
    return numP({ q: `For the reaction ${m(eqTex(rx))}, what mass of ${m(chem(ft))} ${ti < rx.lhs.length ? "is needed to react with" : "is produced from"} ${fmt(mg)} g of ${m(chem(fg))}? Use ${massList(els)}. Round to 0.1 g.`, value: mt, unit: "g", tol: 0.1,
      hints: ["Convert grams to moles using the molar mass.", `Use the mole ratio ${ct} : ${cg}, then convert back to grams.`],
      steps: [`$M(${chem(fg)}) = ${Mg.toFixed(2)}$, $M(${chem(ft)}) = ${Mt.toFixed(2)}$ g/mol.`, `Moles given: $${fmt(mg)} / ${Mg.toFixed(2)} = ${fmt(roundTo(mg / Mg, 4))}$ mol.`, `Moles wanted: $\\times \\dfrac{${ct}}{${cg}} = ${fmt(roundTo((mg / Mg) * ct / cg, 4))}$ mol.`, `Mass: $\\times ${Mt.toFixed(2)} = ${fmt(mt)}$ g.`], data: { rx: ri, mode: "mass", gi, ti, mg } });
  },
};
G["sp.percentComp"] = {
  lesson: "The **percent composition** tells what percentage of a compound's mass comes from each element.\n\n$\\%\\,\\text{element} = \\dfrac{(\\text{number of atoms}) \\times (\\text{atomic mass})}{\\text{molar mass of compound}} \\times 100$\n\nFor water: hydrogen is $\\dfrac{2 \\times 1.01}{18.02} \\times 100 = 11.2\\%$ and oxygen is $88.8\\%$. The percentages of all elements add up to 100%.",
  gen(r, level) {
    const f = r.pick(L(level, MM_POOL)), c = parseFormula(f), els = Object.keys(c), e = r.pick(els), M = molarMass(f);
    const pct = r1((c[e] * mass2(e)) / M * 100);
    return numP({ q: `What is the percent by mass of **${e}** in ${m(chem(f))}? Use ${massList(els)}. Round to one decimal place.`, value: pct, unit: "%", tol: 0.1,
      hints: ["Find the molar mass of the whole compound.", `Mass of ${e} in one mole: ${c[e]} × ${mass2(e).toFixed(2)}.`], steps: [...mmSteps(f), `$\\% ${e} = \\dfrac{${c[e]} \\times ${mass2(e).toFixed(2)}}{${M.toFixed(2)}} \\times 100 = ${fmt(pct)}\\%$.`], data: { f, e } });
  },
};

/* ======================================================== solutions & pH */
const SOLUTES = ["NaCl", "NaOH", "KCl", "C6H12O6", "KNO3", "CaCl2"];
G["sp.molarity"] = {
  lesson: (p = {}) => (p.mode === "dilution"
    ? "**Dilution** adds solvent to a solution. The moles of solute do not change, so $M_1 V_1 = M_2 V_2$.\n\nExample: 50 mL of 2.0 M acid diluted to 200 mL: $M_2 = \\dfrac{2.0 \\times 50}{200} = 0.50$ M.\n\nThe volume units only need to match on both sides (both mL or both L)."
    : "**Molarity** $M$ is the concentration of a solution in moles of solute per litre of solution: $M = \\dfrac{n}{V}$ (mol/L, written M).\n\nConvert millilitres to litres first: 250 mL = 0.250 L. If you are given a mass of solute, convert it to moles with the molar mass.\n\nRearranged: $n = MV$ and $V = \\dfrac{n}{M}$."),
  gen(r, level, p = {}) {
    if (p.mode === "dilution") {
      const M1 = r.pick([0.5, 1, 1.5, 2, 2.5, 3, 4, 6]), V1 = r.pick([10, 20, 25, 50, 100]), k = r.pick([2, 4, 5, 8, 10]);
      const V2 = V1 * k, M2 = M1 / k;
      const ask = r.pick(L(level, [["M2"], ["M2", "V2"], ["M2", "V2", "V1"], ["V1", "M1", "V2"], ["V1", "M1", "add"]]));
      const vals = { M1, V1, M2, V2 };
      const label = { M1: "initial concentration", V1: "initial volume", M2: "final concentration", V2: "final volume" };
      if (ask === "add") return numP({ q: `How much water must be added to ${V1} mL of ${fmt(M1)} M solution to dilute it to ${fmt(roundTo(M2, 4))} M? Round to the nearest mL.`, value: V2 - V1, unit: "mL", tol: 1, hints: ["Find the final volume with $M_1V_1 = M_2V_2$.", "Water added = final volume − initial volume."], steps: [`$V_2 = \\dfrac{${fmt(M1)} \\times ${V1}}{${fmt(roundTo(M2, 4))}} = ${V2}$ mL.`, `Water added $= ${V2} - ${V1} = ${V2 - V1}$ mL.`], data: { mode: "dilution", ask, ...vals } });
      const known = Object.keys(vals).filter((x) => x !== ask);
      const unit = ask.startsWith("M") ? "M" : "mL";
      const dp = unit === "M" ? 3 : 1;
      const ans = roundTo(vals[ask], dp);
      return numP({ q: `A solution is diluted. ${known.map((x) => `${cap(label[x])}: ${fmt(roundTo(vals[x], 4))} ${x.startsWith("M") ? "M" : "mL"}`).join("; ")}. Find the ${label[ask]}. Round to ${dp === 3 ? "3 decimal places" : "1 decimal place"}.`, value: ans, unit, tol: tolFor(dp),
        hints: ["Moles of solute stay the same: $M_1V_1 = M_2V_2$.", "Rearrange for the unknown."], steps: [`$M_1V_1 = M_2V_2$.`, `${ask} $= ${fmt(ans)}$ ${unit}.`], data: { mode: "dilution", ask, ...vals } });
    }
    const f = r.pick(SOLUTES), Mm = molarMass(f);
    let n, V, tries = 0;
    do { n = r.pick([0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2]); V = r.pick([100, 200, 250, 400, 500, 1000, 2000]); } while ((n * 1000) / V > 3 && ++tries < 40);
    if ((n * 1000) / V > 3) V = 1000;
    const M = (n * 1000) / V;
    const ask = r.pick(L(level, [["M"], ["M", "n"], ["M", "n", "V"], ["massM"], ["massM", "massNeeded"]]));
    if (ask === "M") return numP({ q: `${fmt(n)} mol of ${m(chem(f))} is dissolved to make ${V} mL of solution. What is the molarity? Round to 3 decimal places.`, value: roundTo(M, 3), unit: "M", tol: 0.001, hints: ["Convert mL to L.", "$M = n / V$."], steps: [`$V = ${V}\\text{ mL} = ${fmt(V / 1000)}$ L.`, `$M = ${fmt(n)} / ${fmt(V / 1000)} = ${fmt(roundTo(M, 3))}$ M.`], data: { ask, n, V, f } });
    if (ask === "n") return numP({ q: `How many moles of ${m(chem(f))} are in ${V} mL of a ${fmt(roundTo(M, 4))} M solution? Round to 3 decimal places.`, value: roundTo(n, 3), unit: "mol", tol: 0.001, hints: ["Convert mL to L.", "$n = MV$."], steps: [`$n = ${fmt(roundTo(M, 4))} \\times ${fmt(V / 1000)} = ${fmt(n)}$ mol.`], data: { ask, n, V, f } });
    if (ask === "V") return numP({ q: `What volume (in mL) of ${fmt(roundTo(M, 4))} M ${m(chem(f))} solution contains ${fmt(n)} mol? Round to the nearest mL.`, value: V, unit: "mL", tol: 1, hints: ["$V = n / M$ gives litres.", "Multiply litres by 1000 to get mL."], steps: [`$V = ${fmt(n)} / ${fmt(roundTo(M, 4))} = ${fmt(V / 1000)}$ L $= ${V}$ mL.`], data: { ask, n, V, f } });
    const els = Object.keys(parseFormula(f)), mass = r2(n * Mm);
    if (ask === "massM") return numP({ q: `${fmt(mass)} g of ${m(chem(f))} is dissolved to make ${V} mL of solution. Use ${massList(els)}. What is the molarity? Round to 3 decimal places.`, value: roundTo(mass / Mm / (V / 1000), 3), unit: "M", tol: 0.001, hints: ["Convert grams to moles first.", "Then divide by litres."], steps: [`$n = ${fmt(mass)} / ${Mm.toFixed(2)} = ${fmt(roundTo(mass / Mm, 4))}$ mol.`, `$M = ${fmt(roundTo(mass / Mm, 4))} / ${fmt(V / 1000)} = ${fmt(roundTo(mass / Mm / (V / 1000), 3))}$ M.`], data: { ask, mass, V, f } });
    return numP({ q: `What mass of ${m(chem(f))} is needed to make ${V} mL of ${fmt(roundTo(M, 4))} M solution? Use ${massList(els)}. Round to 2 decimal places.`, value: r2(M * (V / 1000) * Mm), unit: "g", tol: 0.01, hints: ["Find moles: $n = MV$.", "Convert moles to grams with the molar mass."], steps: [`$n = ${fmt(roundTo(M, 4))} \\times ${fmt(V / 1000)} = ${fmt(n)}$ mol.`, `$m = ${fmt(n)} \\times ${Mm.toFixed(2)} = ${fmt(r2(M * (V / 1000) * Mm))}$ g.`], data: { ask, n, V, f } });
  },
};
const ACIDS = [["HCl", 1], ["HNO3", 1], ["H2SO4", 2]], BASES = [["NaOH", 1], ["KOH", 1], ["Ba(OH)2", 2]];
G["sp.titration"] = {
  lesson: "In an acid–base **titration**, a solution of known concentration is added until the acid and base exactly neutralise (the **equivalence point**, often shown by an indicator changing colour).\n\nAt that point, moles of H⁺ = moles of OH⁻: $n_{H} M_a V_a = n_{OH} M_b V_b$, where $n_H$ is the number of H⁺ each acid formula releases (1 for HCl, 2 for H₂SO₄) and $n_{OH}$ the number of OH⁻ per base formula (1 for NaOH, 2 for Ba(OH)₂).\n\nSolve for the unknown concentration or volume; volumes can stay in mL as long as both are in mL.",
  gen(r, level) {
    const acid = level >= 4 ? r.pick(ACIDS) : r.pick(ACIDS.slice(0, 2)), base = level >= 4 ? r.pick(BASES) : r.pick(BASES.slice(0, 2));
    const Mb = r.pick([0.1, 0.2, 0.25, 0.5, 0.15]), Vb = r.pick([12.5, 15, 18, 20, 22.4, 25, 30, 36]), Va = r.pick([10, 20, 25, 50]);
    const ask = level === 5 && r.chance(0.5) ? "Vb" : "Ma";
    const Ma = (base[1] * Mb * Vb) / (acid[1] * Va);
    if (ask === "Ma") {
      const ans = sig(Ma, 3);
      return numP({ q: `${Va} mL of ${m(chem(acid[0]))} solution is exactly neutralised by ${fmt(Vb)} mL of ${fmt(Mb)} M ${m(chem(base[0]))}. What is the concentration of the acid? Give 3 significant figures.`, value: ans, unit: "M", tol: sigTol(Ma, 3),
        hints: ["At the equivalence point, moles of H⁺ = moles of OH⁻.", `${acid[0]} gives ${acid[1]} H⁺; ${base[0]} gives ${base[1]} OH⁻.`], steps: [`$${acid[1]} \\times M_a \\times ${Va} = ${base[1]} \\times ${fmt(Mb)} \\times ${fmt(Vb)}$.`, `$M_a = ${fmt(ans)}$ M.`], data: { acid: acid[0], base: base[0], Mb, Vb, Va, ask } });
    }
    const Ma2 = r.pick([0.1, 0.2, 0.3, 0.4]), Vb2 = (acid[1] * Ma2 * Va) / (base[1] * Mb);
    return numP({ q: `What volume of ${fmt(Mb)} M ${m(chem(base[0]))} is needed to neutralise ${Va} mL of ${fmt(Ma2)} M ${m(chem(acid[0]))}? Round to 0.1 mL.`, value: r1(Vb2), unit: "mL", tol: 0.1,
      hints: ["Moles of H⁺ = moles of OH⁻.", "Solve for the base volume."], steps: [`$${base[1]} \\times ${fmt(Mb)} \\times V_b = ${acid[1]} \\times ${fmt(Ma2)} \\times ${Va}$.`, `$V_b = ${fmt(r1(Vb2))}$ mL.`], data: { acid: acid[0], base: base[0], Mb, Ma: Ma2, Va, ask } });
  },
};
G["sp.pH"] = {
  lesson: "The **pH** scale measures acidity: $\\text{pH} = -\\log[\\text{H}^{+}]$, where $[\\text{H}^{+}]$ is in mol/L. Each pH unit is a factor of 10 in $[\\text{H}^{+}]$.\n\nSimilarly $\\text{pOH} = -\\log[\\text{OH}^{-}]$, and in water at 25 °C, $\\text{pH} + \\text{pOH} = 14$.\n\nIf $[\\text{H}^{+}] = 1 \\times 10^{-n}$, then pH $= n$. If the number in front is not 1, use $\\text{pH} = n - \\log a$ for $a \\times 10^{-n}$. pH < 7 is acidic, 7 neutral, > 7 basic.",
  gen(r, level) {
    const n = r.int(1, 13);
    if (level === 1) return numP({ q: `A solution has $[\\text{H}^{+}] = 1 \\times 10^{-${n}}$ M. What is its pH?`, value: n, hints: ["$\\text{pH} = -\\log[\\text{H}^{+}]$.", `$-\\log(10^{-${n}}) = ${n}$.`], steps: [`$\\text{pH} = -\\log(1 \\times 10^{-${n}}) = ${n}$.`, n < 7 ? "The solution is acidic." : n > 7 ? "The solution is basic." : "The solution is neutral."], data: { mode: "H", a: 1, n } });
    if (level === 2) {
      const pH = r1(r.int(10, 130) / 10);
      return numP({ q: `A solution at 25 °C has pH ${fmt(pH)}. What is its pOH?`, value: r1(14 - pH), tol: 0.01, hints: ["pH + pOH = 14.", `14 − ${fmt(pH)}`], steps: [`$\\text{pOH} = 14 - ${fmt(pH)} = ${fmt(r1(14 - pH))}$.`], data: { mode: "pOH", pH } });
    }
    if (level === 3) return numP({ q: `A solution at 25 °C has $[\\text{OH}^{-}] = 1 \\times 10^{-${n}}$ M. What is its pH?`, value: 14 - n, hints: ["Find pOH first.", "pH = 14 − pOH."], steps: [`$\\text{pOH} = ${n}$.`, `$\\text{pH} = 14 - ${n} = ${14 - n}$.`], data: { mode: "OH", a: 1, n } });
    const a = r.int(2, 9), useOH = level === 5 && r.chance(0.6);
    const p1 = n - Math.log10(a);
    if (!useOH) return numP({ q: `A solution has $[\\text{H}^{+}] = ${a} \\times 10^{-${n}}$ M. What is its pH? Round to 2 decimal places.`, value: r2(p1), tol: 0.01, hints: ["$\\text{pH} = -\\log[\\text{H}^{+}]$.", `$-\\log(${a} \\times 10^{-${n}}) = ${n} - \\log ${a}$.`], steps: [`$\\text{pH} = ${n} - \\log ${a} = ${n} - ${fmt(roundTo(Math.log10(a), 3))} = ${fmt(r2(p1))}$.`], data: { mode: "H", a, n } });
    return numP({ q: `A solution at 25 °C has $[\\text{OH}^{-}] = ${a} \\times 10^{-${n}}$ M. What is its pH? Round to 2 decimal places.`, value: r2(14 - p1), tol: 0.01, hints: ["Find pOH from $[\\text{OH}^{-}]$.", "Then pH = 14 − pOH."], steps: [`$\\text{pOH} = ${n} - \\log ${a} = ${fmt(roundTo(p1, 3))}$.`, `$\\text{pH} = 14 - ${fmt(roundTo(p1, 3))} = ${fmt(r2(14 - p1))}$.`], data: { mode: "OH", a, n } });
  },
};

/* ============================================================== nuclear */
const HALF = [["iodine-131", 8.0, "days"], ["carbon-14", 5730, "years"], ["cobalt-60", 5.27, "years"], ["radon-222", 3.8, "days"], ["phosphorus-32", 14.3, "days"],
  ["strontium-90", 28.8, "years"], ["technetium-99m", 6.0, "hours"], ["caesium-137", 30.2, "years"]];
G["sp.halfLife"] = {
  lesson: "The **half-life** of a radioactive isotope is the time for half of the nuclei in a sample to decay. It is constant for each isotope: iodine-131 has a half-life of about 8 days; carbon-14 about 5730 years.\n\nAfter $n$ half-lives the amount left is $A = A_0 \\left(\\tfrac{1}{2}\\right)^{n}$, where $n = \\dfrac{t}{t_{1/2}}$.\n\nExample: 80 g of a substance with a 5-day half-life: after 10 days (2 half-lives) $80 \\to 40 \\to 20$ g remain.",
  gen(r, level, p = {}) {
    const [iso, T, unit] = r.pick(HALF);
    const n = r.int(1, L(level, [2, 3, 4, 5, 6]));
    const m0 = r.pick([16, 32, 64, 80, 96, 128, 160, 200, 240, 320]) * (level >= 4 ? r.pick([1, 5, 10]) : 1);
    const left = m0 / 2 ** n, t = roundTo(n * T, 2);
    const ask = p.mode === "time" ? r.pick(level <= 2 ? ["time"] : ["time", "T", "n"]) : r.pick(level <= 2 ? ["left"] : ["left", "left", "frac"]);
    const tdp = 2, base = { data: { iso, T, m0, n, ask } };
    if (ask === "left") return numP({ q: `${iso} has a half-life of ${fmt(T)} ${unit}. A sample starts with ${m0} g. How much remains after ${fmt(t)} ${unit}? Round to 2 decimal places if needed.`, value: r2(left), unit: "g", tol: 0.01,
      hints: ["Find how many half-lives have passed: time ÷ half-life.", `That is ${n} half-li${n === 1 ? "fe" : "ves"}; halve the mass that many times.`], steps: [`$n = ${fmt(t)} / ${fmt(T)} = ${n}$.`, `$A = ${m0} \\times (\\tfrac{1}{2})^{${n}} = ${fmt(r2(left))}$ g.`], ...base });
    if (ask === "frac") return numP({ q: `What percentage of ${/^[aeiou]/i.test(iso) ? "an" : "a"} ${iso} sample remains after ${fmt(t)} ${unit}? (Half-life ${fmt(T)} ${unit}.) Round to 2 decimal places.`, value: r2(100 / 2 ** n), unit: "%", tol: 0.01,
      hints: ["Count the half-lives.", "Each half-life halves the percentage: 100 → 50 → 25 ..."], steps: [`$n = ${n}$ half-lives.`, `$100\\% \\times (\\tfrac{1}{2})^{${n}} = ${fmt(r2(100 / 2 ** n))}\\%$.`], ...base });
    if (ask === "time") return numP({ q: `${iso} has a half-life of ${fmt(T)} ${unit}. How long does it take for ${m0} g to decay to ${fmt(left)} g?`, value: t, unit, tol: tolFor(tdp),
      hints: ["How many times must you halve the starting mass?", `${m0} → ${m0 / 2} → ... → ${fmt(left)}: count the halvings.`], steps: [`$${m0} / ${fmt(left)} = ${2 ** n} = 2^{${n}}$, so ${n} half-lives.`, `$t = ${n} \\times ${fmt(T)} = ${fmt(t)}$ ${unit}.`], ...base });
    if (ask === "n") return numP({ q: `A sample decays from ${m0} g to ${fmt(left)} g. How many half-lives have passed?`, value: n, hints: ["Keep halving the starting mass.", `${m0} ÷ ${fmt(left)} = ${2 ** n}.`], steps: [`$${m0} / ${fmt(left)} = ${2 ** n} = 2^{${n}}$.`, `So **${n}** half-lives.`], ...base });
    return numP({ q: `A ${m0} g sample of a radioactive isotope decays to ${fmt(left)} g in ${fmt(t)} ${unit}. What is its half-life? Round to 2 decimal places if needed.`, value: roundTo(T, 2), unit, tol: 0.01,
      hints: ["First count the half-lives.", "Half-life = total time ÷ number of half-lives."], steps: [`$${m0} / ${fmt(left)} = 2^{${n}}$, so ${n} half-lives.`, `$t_{1/2} = ${fmt(t)} / ${n} = ${fmt(roundTo(T, 2))}$ ${unit}.`], ...base });
  },
};
// [symbol, A, decay modes in sequence]
const DECAYS = [["U", 238, ["a"]], ["Ra", 226, ["a"]], ["Po", 210, ["a"]], ["Rn", 222, ["a"]], ["Th", 232, ["a"]], ["Am", 241, ["a"]], ["Pu", 239, ["a"]], ["U", 235, ["a"]],
  ["C", 14, ["b-"]], ["H", 3, ["b-"]], ["Sr", 90, ["b-"]], ["I", 131, ["b-"]], ["Co", 60, ["b-"]], ["Cs", 137, ["b-"]], ["P", 32, ["b-"]], ["K", 40, ["b-"]], ["Th", 234, ["b-"]],
  ["F", 18, ["b+"]], ["Na", 22, ["b+"]], ["C", 11, ["b+"]], ["O", 15, ["b+"]], ["N", 13, ["b+"]],
  ["U", 238, ["a", "b-"]], ["Th", 232, ["a", "b-"]], ["Ra", 228, ["b-", "b-"]], ["U", 235, ["a", "b-"]], ["Rn", 222, ["a", "a"]]];
const DNAME = { a: "alpha", "b-": "beta-minus", "b+": "beta-plus (positron)" };
const decayStep = ([z, A], d) => (d === "a" ? [z - 2, A - 4] : d === "b-" ? [z + 1, A] : [z - 1, A]);
G["sp.decay"] = {
  lesson: "Unstable nuclei decay by emitting radiation. In each case **mass number** and **atomic number** are conserved.\n\n**Alpha decay** emits a helium nucleus ($^{4}_{2}\\text{He}$): the mass number drops by 4 and the atomic number by 2. U-238 → Th-234.\n\n**Beta-minus decay** turns a neutron into a proton and emits an electron: the atomic number rises by 1, mass number unchanged. C-14 → N-14.\n\n**Beta-plus (positron) decay** turns a proton into a neutron: the atomic number drops by 1. F-18 → O-18. **Gamma** emission releases energy only; the nucleus stays the same element and mass number.\n\nA new atomic number means a new element: look it up on the periodic table.",
  gen(r, level) {
    const pool = DECAYS.filter((d) => (level === 5 ? d[2].length === 2 : d[2].length === 1) && (level >= 3 || d[2][0] !== "b+"));
    const [sym, A, seq] = r.pick(pool), z0 = EL[sym].z;
    let s = [z0, A];
    for (const d of seq) s = decayStep(s, d);
    const [z1, A1] = s, prod = elz(z1);
    const what = seq.length === 2 ? `undergoes ${DNAME[seq[0]]} decay followed by ${DNAME[seq[1]]} decay` : `undergoes ${DNAME[seq[0]]} decay`;
    const ask = level <= 2 ? r.pick(["A", "Z"]) : r.pick(["A", "Z", "sym", "sym"]);
    const steps = seq.map((d, i) => `${DNAME[d]}: ${d === "a" ? "A − 4, Z − 2" : d === "b-" ? "Z + 1" : "Z − 1"}.`).concat([`Start: Z = ${z0}, A = ${A}. End: Z = ${z1}, A = ${A1}, which is ${prod.name.toLowerCase()}-${A1}.`]);
    const q0 = `A nucleus of ${EL[sym].name.toLowerCase()}-${A} (Z = ${z0}) ${what}.`;
    const hints = ["Alpha: A − 4, Z − 2. Beta-minus: Z + 1. Beta-plus: Z − 1.", "The atomic number tells you the new element."];
    if (ask === "sym") {
      const near = [z1 - 2, z1 - 1, z1 + 1, z1 + 2, z0].filter((z) => z >= 1 && z <= 118 && z !== z1).map((z) => elz(z).sym);
      return mc(r, { q: `${q0} Which element is produced?`, correct: prod.sym, wrongs: near, n: L(level, [3, 3, 4, 4, 5]), hints, steps, data: { sym, A, seq, ask } });
    }
    return numP({ q: `${q0} What is the **${ask === "A" ? "mass number" : "atomic number"}** of the product?`, value: ask === "A" ? A1 : z1, hints, steps, data: { sym, A, seq, ask } });
  },
};

/* ===================================================== equilibrium, Gibbs, 1st law */
const KC_RX = [["H2 + I2", "2HI"], ["N2 + 3H2", "2NH3"], ["2SO2 + O2", "2SO3"], ["PCl5", "PCl3 + Cl2"], ["N2O4", "2NO2"], ["CO + 3H2", "CH4 + H2O"], ["2NO + O2", "2NO2"], ["CO + H2O", "CO2 + H2"]];
const KC_PARSED = KC_RX.map(([a, b]) => ({ lhs: parseSide(a), rhs: parseSide(b) }));
const conc = (f) => `[${chem(f)}]`;
G["sp.kc"] = {
  lesson: "At **equilibrium** the forward and reverse reaction rates are equal, so concentrations stop changing.\n\nFor $a\\text{A} + b\\text{B} \⇌ c\\text{C} + d\\text{D}$ the equilibrium constant is $K_c = \\dfrac{[\\text{C}]^{c}[\\text{D}]^{d}}{[\\text{A}]^{a}[\\text{B}]^{b}}$, using equilibrium concentrations in mol/L. Coefficients become exponents. (Pure solids and liquids are left out; all species here are gases.)\n\nA large $K_c$ (≫ 1) means products are favoured; a small $K_c$ (≪ 1) means reactants are favoured.",
  gen(r, level) {
    const pool = L(level, [[0, 3, 7], [0, 3, 4, 7], [0, 1, 3, 4, 7], [1, 2, 4, 5, 6], [1, 2, 5, 6]]);
    const ki = r.pick(pool), rx = KC_PARSED[ki];
    const vals = [0.1, 0.2, 0.25, 0.4, 0.5, 0.8, 1, 1.5, 2];
    const cs = [...rx.lhs, ...rx.rhs].map(() => r.pick(vals));
    let num_ = 1, den = 1;
    rx.rhs.forEach(([k], i) => { num_ *= cs[rx.lhs.length + i] ** k; });
    rx.lhs.forEach(([k], i) => { den *= cs[i] ** k; });
    const K = num_ / den, ans = sig(K, 3);
    const species = [...rx.lhs, ...rx.rhs].map(([, f]) => f);
    const expr = `\\dfrac{${rx.rhs.map(([k, f]) => conc(f) + (k > 1 ? `^{${k}}` : "")).join("")}}{${rx.lhs.map(([k, f]) => conc(f) + (k > 1 ? `^{${k}}` : "")).join("")}}`;
    const eqn = `${sideTex(rx.lhs)} ⇌ ${sideTex(rx.rhs)}`;
    return numP({ q: `For ${m(eqn)} at equilibrium: ${species.map((f, i) => `${m(conc(f))} = ${fmt(cs[i])} M`).join(", ")}. Calculate $K_c$. Give 3 significant figures.`, value: ans, tol: sigTol(K, 3),
      hints: ["Products over reactants, each raised to the power of its coefficient.", `$K_c = ${expr}$.`], steps: [`$K_c = ${expr}$.`, `Substitute and evaluate: $K_c = ${fmt(ans)}$.`], data: { ki, cs } });
  },
};
G["sp.gibbs"] = {
  lesson: "Whether a reaction is **spontaneous** (thermodynamically favourable) at constant temperature and pressure is decided by the Gibbs free energy change: $\\Delta G = \\Delta H - T\\Delta S$.\n\nIf $\\Delta G < 0$ the reaction is spontaneous; if $\\Delta G > 0$ it is non-spontaneous; at $\\Delta G = 0$ the system is at equilibrium. $T$ must be in kelvin.\n\nWatch units: $\\Delta H$ is usually in kJ/mol while $\\Delta S$ is in J/(mol·K), so divide $\\Delta S$ by 1000 first. When $\\Delta H$ and $\\Delta S$ have the same sign, the reaction switches spontaneity at $T = \\dfrac{\\Delta H}{\\Delta S}$.",
  gen(r, level) {
    const sH = r.sign(), sS = r.sign();
    const dH = sH * r.int(10, 200), dS = sS * r.int(20, 300), T = r.pick([250, 273, 298, 350, 400, 500, 600, 800, 1000]);
    const dG = dH - (T * dS) / 1000;
    const ask = level === 5 && sH === sS ? "Tc" : level === 4 ? "spont" : "dG";
    const base = `A reaction has $\\Delta H = ${dH}$ kJ/mol and $\\Delta S = ${dS}$ J/(mol·K).`;
    if (ask === "Tc") {
      const Tc = (dH * 1000) / dS;
      return numP({ q: `${base} Above or below what temperature does it change between spontaneous and non-spontaneous? Round to the nearest kelvin.`, value: Math.round(Tc), unit: "K", tol: 1,
        hints: ["Set $\\Delta G = 0$.", "$T = \\Delta H / \\Delta S$ (convert ΔH to J or ΔS to kJ)."], steps: [`$T = \\dfrac{${dH * 1000}\\text{ J/mol}}{${dS}\\text{ J/(mol·K)}} = ${fmt(roundTo(Tc, 1))}$ K ≈ ${Math.round(Tc)} K.`], data: { dH, dS, T, ask } });
    }
    if (Math.abs(dG) < 0.5) return G["sp.gibbs"].gen(r, level);
    if (ask === "spont") {
      const s = dG < 0 ? "spontaneous" : "non-spontaneous";
      return mc(r, { q: `${base} Is it spontaneous at ${T} K?`, correct: s, wrongs: ["spontaneous", "non-spontaneous"].filter((x) => x !== s), n: 2, hints: ["Compute $\\Delta G = \\Delta H - T\\Delta S$ (ΔS in kJ).", "Negative ΔG means spontaneous."],
        steps: [`$\\Delta G = ${dH} - ${T} \\times ${fmt(dS / 1000)} = ${fmt(r1(dG))}$ kJ/mol.`, `So it is **${s}**.`], data: { dH, dS, T, ask } });
    }
    return numP({ q: `${base} Calculate $\\Delta G$ at ${T} K, in kJ/mol. Round to one decimal place.`, value: r1(dG), unit: "kJ/mol", tol: 0.1,
      hints: ["Convert ΔS to kJ/(mol·K) by dividing by 1000.", "$\\Delta G = \\Delta H - T\\Delta S$."], steps: [`$\\Delta S = ${fmt(dS / 1000)}$ kJ/(mol·K).`, `$\\Delta G = ${dH} - ${T}(${fmt(dS / 1000)}) = ${fmt(r1(dG))}$ kJ/mol.`], data: { dH, dS, T, ask } });
  },
};
G["sp.thermo1"] = {
  lesson: "The **first law of thermodynamics** is conservation of energy for a system: $\\Delta U = Q - W$.\n\n$\\Delta U$ is the change in internal energy, $Q$ is heat **added to** the system (negative if heat leaves), and $W$ is work done **by** the system on its surroundings (negative if work is done on the system, e.g. compressing a gas).\n\nExample: a gas absorbs 500 J of heat and does 200 J of work pushing a piston: $\\Delta U = 500 - 200 = 300$ J. (Some chemistry books write $\\Delta U = q + w$ with $w$ = work done on the system; the physics is the same.)",
  gen(r, level) {
    const scale = L(level, [10, 10, 50, 100, 100]);
    const Q = r.sign() * r.int(1, 20) * scale, W = r.sign() * r.int(1, 20) * scale, dU = Q - W;
    const qT = Q >= 0 ? `absorbs ${Q} J of heat` : `releases ${-Q} J of heat`;
    const wT = W >= 0 ? `does ${W} J of work on its surroundings` : `has ${-W} J of work done on it`;
    const ask = level <= 2 ? "dU" : r.pick(["dU", "Q", "W"]);
    const H = ["$\\Delta U = Q - W$, with Q = heat added and W = work done by the system.", "Heat leaving makes Q negative; work done on the system makes W negative."];
    if (ask === "dU") return numP({ q: `A gas ${qT} and ${wT}. What is the change in its internal energy, $\\Delta U$?`, value: dU, unit: "J", hints: H, steps: [`$Q = ${Q}$ J, $W = ${W}$ J.`, `$\\Delta U = ${Q} - (${W}) = ${dU}$ J.`], data: { Q, W, ask } });
    if (ask === "Q") return numP({ q: `A gas ${wT}, and its internal energy changes by ${dU} J. How much heat $Q$ was added to it? (Negative means heat left the gas.)`, value: Q, unit: "J", hints: H, steps: [`$Q = \\Delta U + W = ${dU} + (${W}) = ${Q}$ J.`], data: { Q, W, ask } });
    return numP({ q: `A gas ${qT}, and its internal energy changes by ${dU} J. How much work $W$ did the gas do on its surroundings? (Negative means work was done on the gas.)`, value: W, unit: "J", hints: H, steps: [`$W = Q - \\Delta U = ${Q} - (${dU}) = ${W}$ J.`], data: { Q, W, ask } });
  },
};
const SPEC_HEAT = [["water", 4.18], ["aluminium", 0.897], ["copper", 0.385], ["iron", 0.449], ["glass", 0.84], ["lead", 0.129]];
G["sp.heatQ"] = {
  lesson: (p = {}) => (p.mode === "mix"
    ? "When a hot object is placed in cooler water in an insulated cup (a **calorimeter**), heat flows until both reach the same final temperature $T_f$. Energy is conserved: heat lost by the hot object = heat gained by the water.\n\n$m_1 c_1 (T_1 - T_f) = m_2 c_2 (T_f - T_2)$, which solves to $T_f = \\dfrac{m_1 c_1 T_1 + m_2 c_2 T_2}{m_1 c_1 + m_2 c_2}$.\n\nWater's specific heat (4.18 J/(g·°C)) is large, so the water's temperature changes much less than a metal's."
    : "The heat needed to change the temperature of a substance is $Q = mc\\Delta T$.\n\n$m$ is the mass (g), $c$ the **specific heat capacity** (J/(g·°C)): the energy to warm 1 g by 1 °C. $\\Delta T = T_{final} - T_{initial}$. Water has a high specific heat, 4.18 J/(g·°C); metals have low ones (copper 0.385).\n\nRearranged: $m = \\dfrac{Q}{c\\Delta T}$, $c = \\dfrac{Q}{m\\Delta T}$, $\\Delta T = \\dfrac{Q}{mc}$. A negative $Q$ means heat was released."),
  gen(r, level, p = {}) {
    if (p.mode === "mix") {
      const [metal, c1] = r.pick(SPEC_HEAT.slice(1)), m1 = r.int(2, 20) * 10, T1 = r.int(6, 20) * 5, m2 = r.int(5, 30) * 10, T2 = r.int(15, 25);
      const Tf = (m1 * c1 * T1 + m2 * 4.18 * T2) / (m1 * c1 + m2 * 4.18);
      return numP({ q: `A ${m1} g piece of ${metal} ($c = ${c1}$ J/(g·°C)) at ${T1} °C is dropped into ${m2} g of water ($c = 4.18$ J/(g·°C)) at ${T2} °C in an insulated cup. What is the final temperature? Round to one decimal place.`, value: r1(Tf), unit: "°C", tol: 0.1,
        hints: ["Heat lost by the metal = heat gained by the water.", "$T_f = \\dfrac{m_1c_1T_1 + m_2c_2T_2}{m_1c_1 + m_2c_2}$."], steps: [`$T_f = \\dfrac{${m1}(${c1})(${T1}) + ${m2}(4.18)(${T2})}{${m1}(${c1}) + ${m2}(4.18)}$`, `$T_f = ${fmt(r1(Tf))}$ °C.`], data: { mode: "mix", m1, c1, T1, m2, T2 } });
    }
    const [sub, c] = level <= 2 ? SPEC_HEAT[0] : r.pick(SPEC_HEAT), mm = r.int(1, 50) * 10, dT = r.int(2, 30) * (level >= 4 ? r.sign() : 1);
    const Q = roundTo(mm * c * dT, 4);
    const ask = r.pick(L(level, [["Q"], ["Q", "dT"], ["Q", "m", "dT"], ["Q", "m", "c"], ["m", "c", "dT", "kJ"]]));
    const given = `${sub} ($c = ${c}$ J/(g·°C))`;
    const H = ["$Q = mc\\Delta T$.", "Rearrange for the unknown before substituting."];
    if (ask === "Q" || ask === "kJ") {
      const kJ = ask === "kJ";
      return numP({ q: `How much heat is needed to change the temperature of ${mm} g of ${given} by ${dT} °C?${kJ ? " Give the answer in kJ, rounded to 3 decimal places." : " Round to the nearest joule."}`, value: kJ ? roundTo(Q / 1000, 3) : Math.round(Q), unit: kJ ? "kJ" : "J", tol: kJ ? 0.001 : 1, hints: H,
        steps: [`$Q = ${mm} \\times ${c} \\times ${dT} = ${fmt(Q)}$ J${kJ ? ` $= ${fmt(roundTo(Q / 1000, 3))}$ kJ` : ""}.`, dT < 0 ? "Negative: heat is released as it cools." : "Positive: heat is absorbed."], data: { sub, c, m: mm, dT, ask } });
    }
    if (ask === "m") return numP({ q: `${fmt(Q)} J of heat changes the temperature of a sample of ${given} by ${dT} °C. What is the mass of the sample? Round to 0.1 g.`, value: mm, unit: "g", tol: 0.1, hints: H, steps: [`$m = \\dfrac{Q}{c\\Delta T} = \\dfrac{${fmt(Q)}}{${c} \\times ${dT}} = ${mm}$ g.`], data: { sub, c, m: mm, dT, ask } });
    if (ask === "dT") return numP({ q: `${fmt(Q)} J of heat is ${Q >= 0 ? "added to" : "removed from"} ${mm} g of ${given}. What is the temperature change? Round to 0.1 °C (negative for a drop).`, value: dT, unit: "°C", tol: 0.1, hints: H, steps: [`$\\Delta T = \\dfrac{Q}{mc} = \\dfrac{${fmt(Q)}}{${mm} \\times ${c}} = ${dT}$ °C.`], data: { sub, c, m: mm, dT, ask } });
    return numP({ q: `It takes ${fmt(Q)} J to change the temperature of ${mm} g of an unknown substance by ${dT} °C. What is its specific heat? Round to 3 decimal places.`, value: roundTo(c, 3), unit: "J/(g·°C)", tol: 0.001, hints: H, steps: [`$c = \\dfrac{Q}{m\\Delta T} = \\dfrac{${fmt(Q)}}{${mm} \\times ${dT}} = ${c}$ J/(g·°C).`, `This matches ${sub}.`], data: { sub, c, m: mm, dT, ask } });
  },
};

/* ================================================================ PHYSICS */
const g = 9.8;
const NAMES = ["Mia", "Leo", "Ava", "Sam", "Zoe", "Ben", "Ivy", "Max", "Nia", "Omar", "Ruby", "Kai", "Ella", "Finn", "Rosa", "Ravi", "June", "Amir", "Tess", "Hugo"];

// Generic "three-variable formula" problem: vars = { key: [label, unit] }, values has all three.
function solveFor(r, { ask, values, labels, formulaTex, rearr, dp, intro, data, visual, hints, extraSteps = [] }) {
  const exact = values[ask], val = dp == null ? exact : roundTo(exact, dp);
  const known = Object.keys(labels).filter((k) => k !== ask);
  const kTxt = known.map((k) => `${labels[k][0]} = ${fmt(values[k])} ${labels[k][1]}`).join(", ");
  const same = rearr[ask].replace(/\s/g, "") === formulaTex.replace(/\s/g, "");
  return numP({
    q: `${intro ? intro + " " : ""}${known.length ? `Given ${kTxt}, find the ${labels[ask][0]}.` : ""}${dp != null ? " " + roundNote(dp) : ""}`.trim(),
    value: val, unit: labels[ask][1] || undefined, tol: dp != null ? tolFor(dp) : undefined, dp, visual,
    hints: hints || [`Use ${m(formulaTex)}.`, same ? "Substitute the given values and calculate." : `Rearranged: ${m(rearr[ask])}.`],
    steps: [same ? `${m(formulaTex)}.` : `${m(formulaTex)}, so ${m(rearr[ask])}.`, ...extraSteps, `${cap(labels[ask][0])} $= ${dp > 0 ? fixedTex(val, dp) : fmt(val)}$ ${labels[ask][1]}.`],
    data: { ask, ...data },
  });
}

G["sp.speed"] = {
  lesson: "**Speed** tells how far something travels in a certain time: $v = \\dfrac{d}{t}$ (distance ÷ time).\n\nIf a cyclist rides 30 km in 2 hours, her average speed is $30 \\div 2 = 15$ km/h. Rearranging: distance $d = vt$ and time $t = \\dfrac{d}{v}$.\n\nKeep units consistent: metres and seconds give m/s; kilometres and hours give km/h. **Velocity** is speed in a stated direction.",
  gen(r, level, p = {}) {
    const ask = p.solve === "any" ? r.pick(["v", "d", "t"]) : r.pick(p.solve ? [p.solve] : ["v"]);
    const set = L(level, [{ v: [2, 10], t: [2, 10], du: "m", tu: "s", vu: "m/s" }, { v: [5, 25], t: [3, 20], du: "m", tu: "s", vu: "m/s" }, { v: [20, 110], t: [2, 6], du: "km", tu: "h", vu: "km/h" },
      { v: [40, 120], t: [1, 9], half: true, du: "km", tu: "h", vu: "km/h" }, { v: [3, 30], t: [10, 90], du: "m", tu: "s", vu: "m/s" }]);
    const v = r.int(...set.v) * (level === 3 ? 1 : 1), t = set.half ? r.int(...set.t) / 2 + 0.5 : r.int(...set.t);
    const d = roundTo(v * t, 4), who = r.pick(NAMES), what = r.pick(set.du === "km" ? ["a car", "a train", "a bus"] : ["a runner", "a cyclist", "a toy car", "a dog"]);
    const labels = { v: ["speed", set.vu], d: ["distance", set.du], t: ["time", set.tu] };
    const intro = ask === "v" ? `${cap(what)} travels ${fmt(d)} ${set.du} in ${fmt(t)} ${set.tu}. What is its average speed?` : ask === "d" ? `${who} rides at an average speed of ${v} ${set.vu} for ${fmt(t)} ${set.tu}. How far does ${who} go?` : `${cap(what)} moves at ${v} ${set.vu}. How long does it take to cover ${fmt(d)} ${set.du}?`;
    return numP({ q: intro, value: { v, d, t }[ask], unit: labels[ask][1], hints: ["$v = d / t$.", { v: `$v = ${fmt(d)} \\div ${fmt(t)}$`, d: `$d = ${v} \\times ${fmt(t)}$`, t: `$t = ${fmt(d)} \\div ${v}$` }[ask]],
      steps: [{ v: "$v = \\dfrac{d}{t}$", d: "$d = vt$", t: "$t = \\dfrac{d}{v}$" }[ask], `${cap(labels[ask][0])} $= ${fmt({ v, d, t }[ask])}$ ${labels[ask][1]}.`], data: { ask, v, d, t } });
  },
};
G["sp.accel"] = {
  lesson: "**Acceleration** is the rate at which velocity changes: $a = \\dfrac{v_f - v_i}{t}$, measured in m/s² (metres per second, per second).\n\nA car going from 0 to 20 m/s in 4 s has $a = \\dfrac{20 - 0}{4} = 5$ m/s². Speeding up gives a positive acceleration (in the direction of motion); slowing down gives a negative one (often called deceleration).\n\nRearranged: $v_f = v_i + at$ and $t = \\dfrac{v_f - v_i}{a}$.",
  gen(r, level) {
    const a = L(level, [r.int(1, 6), r.int(1, 10), r.int(1, 8), -r.int(1, 8), r.sign() * r.int(1, 9)]);
    const t = r.int(2, 10), vi = level <= 2 ? 0 : r.int(0, 20) + (a < 0 ? -a * t : 0), vf = vi + a * t;
    const ask = level === 5 ? r.pick(["vf", "t", "a"]) : "a";
    const ctx = a >= 0 ? "speeds up" : "slows down";
    const qs = { a: `A cart ${ctx} from ${vi} m/s to ${vf} m/s in ${t} s. What is its acceleration? (Use a negative number for slowing down.)`, vf: `A cart moving at ${vi} m/s accelerates at ${a} m/s² for ${t} s. What is its final velocity?`, t: `How long does it take a cart to go from ${vi} m/s to ${vf} m/s with an acceleration of ${a} m/s²?` };
    const val = { a, vf, t }[ask], unit = { a: "m/s²", vf: "m/s", t: "s" }[ask];
    return numP({ q: qs[ask], value: val, unit, hints: ["$a = \\dfrac{v_f - v_i}{t}$.", ask === "a" ? `Change in velocity: ${vf} − ${vi}.` : "Rearrange the formula for the unknown."],
      steps: [`$a = \\dfrac{v_f - v_i}{t}$.`, ask === "a" ? `$a = \\dfrac{${vf} - ${vi}}{${t}} = ${a}$ m/s².` : ask === "vf" ? `$v_f = ${vi} + (${a})(${t}) = ${vf}$ m/s.` : `$t = \\dfrac{${vf} - ${vi}}{${a}} = ${t}$ s.`], data: { ask, vi, vf, t, a } });
  },
};
G["sp.netForce"] = {
  lesson: (p = {}) => (p.mode === "simple"
    ? "Forces are pushes and pulls with a size (in **newtons**, N) and a direction.\n\nWhen forces on an object are equal and opposite, they are **balanced**: the object does not start moving (or keeps moving steadily). When one side is bigger, the forces are **unbalanced** and the object starts to move, speeds up, or slows down in the direction of the bigger force.\n\nIn a tug-of-war, the team pulling harder wins: the rope moves toward them."
    : "The **net force** is the overall force on an object after combining all the forces.\n\nForces in the **same** direction add. Forces in **opposite** directions subtract, and the net force points the way of the larger side.\n\nIf the net force is zero, the forces are **balanced** and the motion does not change. Forces at right angles (up/down vs left/right) do not affect each other's direction."),
  gen(r, level, p = {}) {
    const simple = p.mode === "simple";
    const nR = simple ? 1 : L(level, [1, 1, 2, 2, 3]), nL = simple ? 1 : L(level, [1, 2, 1, 2, 2]);
    const unit = simple ? 5 : L(level, [5, 5, 10, 2, 1]);
    const right = Array.from({ length: nR }, () => unit * r.int(1, simple ? 8 : 12));
    const left = Array.from({ length: nL }, () => unit * r.int(1, simple ? 8 : 12));
    if (simple && r.chance(0.3)) left[0] = right[0];
    const R = right.reduce((s, x) => s + x, 0), Lf = left.reduce((s, x) => s + x, 0), net = R - Lf;
    const vertical = !simple && level >= 4;
    const W = vertical ? r.int(2, 9) * 10 : 0;
    const forces = [...right.map((x) => ({ dir: "right", mag: x })), ...left.map((x) => ({ dir: "left", mag: x }))];
    if (vertical) forces.push({ dir: "up", mag: W, label: `${W} N (normal)` }, { dir: "down", mag: W, label: `${W} N (weight)` });
    const visual = { type: "sci-p-forces", forces, obj: simple ? "📦" : undefined, ground: true };
    const dirTxt = net > 0 ? "right" : net < 0 ? "left" : "none";
    const steps = [`Right: ${right.join(" + ")} = ${R} N. Left: ${left.join(" + ")} = ${Lf} N.`, vertical ? `The up and down forces (${W} N each) cancel.` : null,
      net === 0 ? "Net force = 0 N: balanced." : `Net force $= ${R} - ${Lf} = ${Math.abs(net)}$ N to the ${dirTxt}.`].filter(Boolean);
    if (simple) {
      const correct = net === 0 ? "It stays still (balanced forces)" : `It moves to the ${dirTxt} (unbalanced forces)`;
      return mc(r, { q: "Two people push a box from opposite sides with the forces shown. What happens to the box?", correct, wrongs: ["It stays still (balanced forces)", "It moves to the right (unbalanced forces)", "It moves to the left (unbalanced forces)"], n: 3, fixed: ["It moves to the left (unbalanced forces)", "It stays still (balanced forces)", "It moves to the right (unbalanced forces)"], visual,
        hints: ["Compare the two arrows' sizes.", net === 0 ? "The pushes are equal." : `The bigger push is to the ${dirTxt}.`], steps, data: { mode: "simple", right, left } });
    }
    if (level >= 4) {
      const lab = (n) => (n === 0 ? "0 N (balanced)" : `${Math.abs(n)} N ${n > 0 ? "right" : "left"}`);
      return mc(r, { q: "What is the net force on the crate?", correct: lab(net), wrongs: [lab(-net), lab(R + Lf), lab(-(R + Lf)), lab(net + W), lab(0), lab(net + 2 * unit)].filter((x) => x !== lab(net)), n: L(level, [3, 3, 4, 4, 5]), visual,
        hints: ["Add forces in the same direction; subtract opposite ones.", "The vertical forces are equal and opposite."], steps, data: { mode: "full", right, left, W } });
    }
    return numP({ q: "What is the **size** of the net force on the crate?", value: Math.abs(net), unit: "N", visual, hints: ["Add the forces pointing the same way.", "Subtract the smaller total from the larger."], steps, data: { mode: "full", right, left } });
  },
};
G["sp.newton2"] = {
  lesson: "**Newton's second law**: $F = ma$. The net force $F$ (newtons, N) on an object equals its mass $m$ (kg) times its acceleration $a$ (m/s²).\n\nOne newton is the force that gives 1 kg an acceleration of 1 m/s². Push a 2 kg cart with 10 N (no friction) and it accelerates at $10 \\div 2 = 5$ m/s².\n\nRearranged: $a = \\dfrac{F}{m}$ and $m = \\dfrac{F}{a}$. If several forces act, find the **net** force first.",
  gen(r, level) {
    const mm = level >= 4 ? r.int(2, 40) / 2 : r.int(1, 20), a = level >= 4 ? r.int(1, 20) / 2 : r.int(1, 10);
    const F = roundTo(mm * a, 4);
    if (level === 5 && r.chance(0.6)) {
      const fr = r.int(1, 10) * 2, push = roundTo(F + fr, 4);
      return numP({ q: `A ${fmt(mm)} kg sled is pulled forward with ${fmt(push)} N while friction pushes back with ${fr} N. What is its acceleration?`, value: a, unit: "m/s²", tol: 0.01,
        hints: ["Find the net force first.", "Then $a = F_{net} / m$."], steps: [`$F_{net} = ${fmt(push)} - ${fr} = ${fmt(F)}$ N.`, `$a = ${fmt(F)} / ${fmt(mm)} = ${fmt(a)}$ m/s².`], data: { ask: "a", F, m: mm, a, push, fr } });
    }
    const ask = r.pick(L(level, [["F"], ["F", "a"], ["F", "a", "m"], ["F", "a", "m"], ["a", "m"]]));
    return solveFor(r, { ask, values: { F, m: mm, a }, labels: { F: ["net force", "N"], m: ["mass", "kg"], a: ["acceleration", "m/s²"] }, formulaTex: "F = ma", rearr: { F: "F = ma", m: "m = \\dfrac{F}{a}", a: "a = \\dfrac{F}{m}" }, data: { F, m: mm, a } });
  },
};
const PLANETS = [["the Moon", 1.6], ["Mars", 3.7], ["Jupiter", 24.8], ["Venus", 8.9], ["Mercury", 3.7]];
G["sp.weight"] = {
  lesson: "**Mass** is the amount of matter in an object (kilograms). It is the same everywhere. **Weight** is the force of gravity on that mass (newtons), so it depends on where you are.\n\n$W = mg$, where $g$ is the gravitational field strength. On Earth $g = 9.8$ N/kg (the same as 9.8 m/s²). On the Moon $g$ is about 1.6 N/kg, so you would weigh about one-sixth as much.\n\nA 50 kg student weighs $50 \\times 9.8 = 490$ N on Earth.",
  gen(r, level, p = {}) {
    const planet = p.mode === "planet" || (level >= 4 && r.chance(0.5));
    const [place, gg] = planet ? r.pick(PLANETS) : ["Earth", g];
    const mm = level <= 2 ? r.int(1, 20) * (level === 2 ? 5 : 1) : r.int(5, 120);
    const W = roundTo(mm * gg, 4);
    const ask = level <= 2 ? "W" : r.pick(["W", "m"]);
    const intro = `On ${place}, $g = ${gg}$ N/kg.`;
    if (ask === "W") return numP({ q: `${intro} What does a ${mm} kg ${r.pick(["backpack", "dog", "box", "rover", "astronaut"])} weigh there? Round to 0.1 N.`, value: r1(W), unit: "N", tol: 0.1, hints: ["$W = mg$.", `$W = ${mm} \\times ${gg}$`], steps: [`$W = mg = ${mm} \\times ${gg} = ${fmt(r1(W))}$ N.`], data: { ask, m: mm, g: gg } });
    return numP({ q: `${intro} An object weighs ${fmt(W)} N there. What is its mass? Round to 0.1 kg.`, value: mm, unit: "kg", tol: 0.1, hints: ["$W = mg$, so $m = W/g$.", `$m = ${fmt(W)} \\div ${gg}$`], steps: [`$m = \\dfrac{W}{g} = \\dfrac{${fmt(W)}}{${gg}} = ${mm}$ kg.`], data: { ask, m: mm, g: gg } });
  },
};
G["sp.momentum"] = {
  lesson: (p = {}) => (p.mode === "impulse"
    ? "**Impulse** is a force acting over a time: $J = F\\Delta t$ (N·s). The impulse on an object equals its **change in momentum**: $F\\Delta t = m\\Delta v$.\n\nThat is why airbags and crumple zones help: by stretching out the stopping time $\\Delta t$, the same change in momentum needs a smaller force.\n\nIn a collision where objects stick together, total momentum is conserved: $m_1v_1 + m_2v_2 = (m_1 + m_2)v_f$."
    : "**Momentum** is mass in motion: $p = mv$, measured in kg·m/s. It has a direction, the same as the velocity.\n\nA 1000 kg car at 20 m/s has $p = 20\\,000$ kg·m/s; a 0.15 kg baseball at 40 m/s has only 6 kg·m/s.\n\nIn a closed system the total momentum before a collision equals the total after (**conservation of momentum**)."),
  gen(r, level, p = {}) {
    if (p.mode === "impulse") {
      const kind = level <= 2 ? "J" : level === 3 ? "F" : r.pick(["F", "collide"]);
      if (kind === "collide") {
        const m1 = r.int(1, 10) * 100, m2 = r.int(1, 10) * 100, v1 = r.int(5, 25), v2 = level === 5 ? -r.int(0, 15) : 0;
        const vf = (m1 * v1 + m2 * v2) / (m1 + m2);
        return numP({ q: `A ${m1} kg cart moving at ${v1} m/s collides with a ${m2} kg cart ${v2 === 0 ? "at rest" : `moving at ${-v2} m/s in the opposite direction`}. They stick together. What is their velocity just after? Round to 0.01 m/s (positive = the first cart's original direction).`, value: r2(vf), unit: "m/s", tol: 0.01,
          hints: ["Total momentum before = total momentum after.", "$v_f = \\dfrac{m_1v_1 + m_2v_2}{m_1 + m_2}$."], steps: [`$p_{before} = ${m1}(${v1}) + ${m2}(${v2}) = ${m1 * v1 + m2 * v2}$ kg·m/s.`, `$v_f = \\dfrac{${m1 * v1 + m2 * v2}}{${m1 + m2}} = ${fmt(r2(vf))}$ m/s.`], data: { kind, m1, m2, v1, v2 } });
      }
      const mm = r.int(1, 20) / (level >= 3 ? 10 : 1), dv = r.int(5, 40), dt = r.pick([0.01, 0.02, 0.05, 0.1, 0.2, 0.5]);
      const J = roundTo(mm * dv, 4), F = roundTo(J / dt, 4);
      if (kind === "J") return numP({ q: `A ${fmt(mm)} kg ball's speed changes by ${dv} m/s when it is kicked. What impulse did it receive?`, value: J, unit: "N·s", tol: 0.01, hints: ["Impulse = change in momentum.", "$J = m\\Delta v$."], steps: [`$J = m\\Delta v = ${fmt(mm)} \\times ${dv} = ${fmt(J)}$ N·s.`], data: { kind, m: mm, dv } });
      return numP({ q: `A ${fmt(mm)} kg ball's speed changes by ${dv} m/s during a contact lasting ${dt} s. What average force acted on it? Round to the nearest newton.`, value: Math.round(F), unit: "N", tol: 1, hints: ["$F\\Delta t = m\\Delta v$.", "$F = \\dfrac{m\\Delta v}{\\Delta t}$."], steps: [`$m\\Delta v = ${fmt(mm)} \\times ${dv} = ${fmt(J)}$ kg·m/s.`, `$F = ${fmt(J)} / ${dt} = ${fmt(F)}$ N.`], data: { kind, m: mm, dv, dt } });
    }
    const mm = level <= 2 ? r.int(1, 20) : r.int(1, 200) / (level >= 4 ? 10 : 1), v = level <= 2 ? r.int(1, 15) : r.int(2, 60) / (level >= 4 ? 2 : 1);
    const P0 = roundTo(mm * v, 4);
    const ask = level <= 2 ? "p" : r.pick(["p", "m", "v"]);
    return solveFor(r, { ask, values: { p: P0, m: mm, v }, labels: { p: ["momentum", "kg·m/s"], m: ["mass", "kg"], v: ["velocity", "m/s"] }, formulaTex: "p = mv", rearr: { p: "p = mv", m: "m = \\dfrac{p}{v}", v: "v = \\dfrac{p}{m}" }, dp: 2, data: { p: P0, m: mm, v } });
  },
};
G["sp.work"] = {
  lesson: (p = {}) => (p.mode === "power"
    ? "**Power** is how fast work is done (or energy is transferred): $P = \\dfrac{W}{t}$, measured in **watts** (W). 1 W = 1 J/s.\n\nTwo students climb the same stairs and do the same work, but the faster one has more power.\n\nCombine with $W = Fd$: $P = \\dfrac{Fd}{t}$."
    : "In physics, **work** is done when a force moves an object in the direction of the force: $W = Fd$. Work is measured in **joules** (J); 1 J = 1 N·m.\n\nLifting a 20 N box up 2 m takes $20 \\times 2 = 40$ J. Holding the box still does no work on it (no distance moved), and carrying it horizontally at constant speed does no work against gravity.\n\nRearranged: $F = \\dfrac{W}{d}$ and $d = \\dfrac{W}{F}$."),
  gen(r, level, p = {}) {
    const F = level <= 2 ? r.int(2, 50) : r.int(10, 500), d = level <= 2 ? r.int(1, 10) : r.int(2, 40) / 2;
    const Wk = roundTo(F * d, 4);
    if (p.mode === "power") {
      const t = r.int(2, 20);
      const ask = r.pick(L(level, [["P"], ["P", "t"], ["P", "W", "t"], ["Pfd"], ["Pfd", "t"]]));
      if (ask === "Pfd") return numP({ q: `A motor lifts a load with a force of ${F} N through ${fmt(d)} m in ${t} s. What is its power output? Round to 0.1 W.`, value: r1(Wk / t), unit: "W", tol: 0.1, hints: ["Find the work first: $W = Fd$.", "Then $P = W/t$."], steps: [`$W = ${F} \\times ${fmt(d)} = ${fmt(Wk)}$ J.`, `$P = ${fmt(Wk)} / ${t} = ${fmt(r1(Wk / t))}$ W.`], data: { ask, F, d, t } });
      const P0 = Wk / t;
      return solveFor(r, { ask, values: { P: P0, W: Wk, t }, labels: { P: ["power", "W"], W: ["work", "J"], t: ["time", "s"] }, formulaTex: "P = \\dfrac{W}{t}", rearr: { P: "P = \\dfrac{W}{t}", W: "W = Pt", t: "t = \\dfrac{W}{P}" }, dp: 1, data: { P: P0, W: Wk, t } });
    }
    const ask = r.pick(L(level, [["W"], ["W"], ["W", "F", "d"], ["W", "F", "d"], ["F", "d"]]));
    return solveFor(r, { ask, values: { W: Wk, F, d }, labels: { W: ["work", "J"], F: ["force", "N"], d: ["distance", "m"] }, formulaTex: "W = Fd", rearr: { W: "W = Fd", F: "F = \\dfrac{W}{d}", d: "d = \\dfrac{W}{F}" }, dp: 2, data: { W: Wk, F, d } });
  },
};
G["sp.energy"] = {
  lesson: (p = {}) => (p.mode === "cons"
    ? "**Conservation of mechanical energy**: without friction or air resistance, kinetic + potential energy stays constant: $KE_1 + PE_1 = KE_2 + PE_2$.\n\nAn object dropped from height $h$ loses $mgh$ of potential energy and gains the same kinetic energy, so $\\tfrac{1}{2}mv^{2} = mgh$, giving $v = \\sqrt{2gh}$. The mass cancels!\n\nGoing the other way, a ball thrown upward at speed $v$ rises to $h = \\dfrac{v^{2}}{2g}$."
    : "**Kinetic energy** is energy of motion: $KE = \\tfrac{1}{2}mv^{2}$. Doubling the speed makes KE four times bigger.\n\n**Gravitational potential energy** is stored energy due to height: $PE = mgh$, with $g = 9.8$ m/s² on Earth.\n\nBoth are measured in joules (J), with mass in kg, speed in m/s and height in m."),
  gen(r, level, p = {}) {
    if (p.mode === "cons") {
      const ask = level <= 2 ? "v" : r.pick(["v", "h", "vmid"]);
      const h = r.int(1, level <= 2 ? 20 : 80) / (level >= 4 ? 2 : 1);
      if (ask === "v") return numP({ q: `A ball is dropped from rest from a height of ${fmt(h)} m. Ignoring air resistance and using $g = 9.8$ m/s², how fast is it moving just before it hits the ground? Round to 0.1 m/s.`, value: r1(Math.sqrt(2 * g * h)), unit: "m/s", tol: 0.1,
        hints: ["PE at the top becomes KE at the bottom.", "$v = \\sqrt{2gh}$ (the mass cancels)."], steps: [`$mgh = \\tfrac{1}{2}mv^{2} \\Rightarrow v = \\sqrt{2gh}$.`, `$v = \\sqrt{2 \\times 9.8 \\times ${fmt(h)}} = ${fmt(r1(Math.sqrt(2 * g * h)))}$ m/s.`], data: { ask, h } });
      if (ask === "h") {
        const v = r.int(3, 30);
        return numP({ q: `A ball is thrown straight up at ${v} m/s. Ignoring air resistance ($g = 9.8$ m/s²), how high does it rise? Round to 0.01 m.`, value: r2((v * v) / (2 * g)), unit: "m", tol: 0.01, hints: ["KE at launch becomes PE at the top.", "$h = \\dfrac{v^{2}}{2g}$."], steps: [`$\\tfrac{1}{2}mv^{2} = mgh \\Rightarrow h = \\dfrac{v^{2}}{2g}$.`, `$h = \\dfrac{${v}^{2}}{2 \\times 9.8} = ${fmt(r2((v * v) / (2 * g)))}$ m.`], data: { ask, v } });
      }
      const H = Math.max(4, h), h2 = r.int(1, Math.ceil(H) - 1);
      const vv = Math.sqrt(2 * g * (H - h2));
      return numP({ q: `A roller-coaster car starts from rest at a height of ${fmt(H)} m. Ignoring friction ($g = 9.8$ m/s²), how fast is it moving when it is ${h2} m above the ground? Round to 0.1 m/s.`, value: r1(vv), unit: "m/s", tol: 0.1, hints: ["Only the height *dropped* turns into kinetic energy.", `It has dropped ${fmt(H)} − ${h2} m.`], steps: [`Drop $= ${fmt(H)} - ${h2} = ${fmt(H - h2)}$ m.`, `$v = \\sqrt{2 \\times 9.8 \\times ${fmt(H - h2)}} = ${fmt(r1(vv))}$ m/s.`], data: { ask, h: H, h2 } });
    }
    const which = p.mode === "ke" ? "ke" : p.mode === "pe" ? "pe" : r.pick(["ke", "pe"]);
    const mm = level <= 2 ? r.int(1, 10) * 2 : r.int(1, 100) / (level >= 4 ? 2 : 1);
    if (which === "ke") {
      const v = level <= 2 ? r.int(1, 10) : r.int(2, 30);
      const KE = 0.5 * mm * v * v;
      if (level === 5 && r.chance(0.5)) return numP({ q: `A ${fmt(mm)} kg object has ${fmt(KE)} J of kinetic energy. How fast is it moving? Round to 0.1 m/s.`, value: v, unit: "m/s", tol: 0.1, hints: ["$KE = \\tfrac{1}{2}mv^{2}$.", "$v = \\sqrt{2KE/m}$."], steps: [`$v = \\sqrt{\\dfrac{2 \\times ${fmt(KE)}}{${fmt(mm)}}} = ${v}$ m/s.`], data: { which, ask: "v", m: mm, v } });
      return numP({ q: `What is the kinetic energy of a ${fmt(mm)} kg ${r.pick(["cart", "ball", "skateboarder", "bowling ball"])} moving at ${v} m/s? Round to 0.1 J if needed.`, value: r1(KE), unit: "J", tol: 0.1, hints: ["$KE = \\tfrac{1}{2}mv^{2}$.", "Square the speed before multiplying."], steps: [`$KE = \\tfrac{1}{2} \\times ${fmt(mm)} \\times ${v}^{2} = ${fmt(r1(KE))}$ J.`], data: { which, ask: "KE", m: mm, v } });
    }
    const h = level <= 2 ? r.int(1, 10) : r.int(1, 60) / (level >= 4 ? 2 : 1);
    const PE = mm * g * h;
    if (level === 5 && r.chance(0.5)) return numP({ q: `A ${fmt(mm)} kg box has ${fmt(roundTo(PE, 4))} J of gravitational potential energy relative to the floor ($g = 9.8$ m/s²). How high is it? Round to 0.01 m.`, value: r2(h), unit: "m", tol: 0.01, hints: ["$PE = mgh$.", "$h = \\dfrac{PE}{mg}$."], steps: [`$h = \\dfrac{${fmt(roundTo(PE, 4))}}{${fmt(mm)} \\times 9.8} = ${fmt(h)}$ m.`], data: { which, ask: "h", m: mm, h } });
    return numP({ q: `How much gravitational potential energy does a ${fmt(mm)} kg ${r.pick(["book", "box", "rock", "flowerpot"])} have on a shelf ${fmt(h)} m above the floor? Use $g = 9.8$ m/s². Round to 0.1 J.`, value: r1(PE), unit: "J", tol: 0.1, hints: ["$PE = mgh$.", `$${fmt(mm)} \\times 9.8 \\times ${fmt(h)}$`], steps: [`$PE = mgh = ${fmt(mm)} \\times 9.8 \\times ${fmt(h)} = ${fmt(r1(PE))}$ J.`], data: { which, ask: "PE", m: mm, h } });
  },
};
G["sp.machine"] = {
  lesson: "**Simple machines** (levers, pulleys, ramps, wheels and axles, wedges, screws) make work easier by changing the size or direction of a force. They do not reduce the work needed: a smaller force must act over a longer distance.\n\nThe **mechanical advantage** (MA) is how many times the machine multiplies your force: $MA = \\dfrac{\\text{output force}}{\\text{input force}}$. For an ideal machine: lever $MA = \\dfrac{\\text{effort arm}}{\\text{load arm}}$; ramp $MA = \\dfrac{\\text{length}}{\\text{height}}$; pulley system $MA$ = number of rope sections supporting the load.\n\nReal machines lose some energy to friction: **efficiency** $= \\dfrac{\\text{work output}}{\\text{work input}} \\times 100\\%$.",
  gen(r, level) {
    const kind = r.pick(L(level, [["lever"], ["lever", "ramp"], ["lever", "ramp", "pulley"], ["lever", "ramp", "pulley"], ["lever", "ramp", "eff"]]));
    const ask = level === 1 ? "MA" : r.pick(["MA", "effort"]);
    if (kind === "lever") {
      const la = r.int(1, 4) / (level >= 3 ? 2 : 1), MA = r.int(2, 6), ea = roundTo(la * MA, 4), load = MA * r.int(5, 40) * (level >= 3 ? 2 : 1);
      const visual = { type: "sci-p-lever", effortArm: ea, loadArm: la, load: `${load} N`, effort: ask === "effort" ? "?" : undefined };
      if (ask === "MA") return numP({ q: `A lever has its effort applied ${fmt(ea)} m from the fulcrum and the load ${fmt(la)} m from the fulcrum. What is its ideal mechanical advantage?`, value: MA, visual, hints: ["$MA = \\dfrac{\\text{effort arm}}{\\text{load arm}}$.", `${fmt(ea)} ÷ ${fmt(la)}`], steps: [`$MA = ${fmt(ea)} \\div ${fmt(la)} = ${MA}$.`], data: { kind, ask, ea, la, load } });
      return numP({ q: `A ${load} N load sits ${fmt(la)} m from the fulcrum of a lever. You push down ${fmt(ea)} m from the fulcrum on the other side. What effort force balances the load (ideal lever)? Round to 0.1 N.`, value: r1(load / MA), unit: "N", tol: 0.1, visual,
        hints: ["Balance: effort × effort arm = load × load arm.", `Effort $= ${load} \\times ${fmt(la)} \\div ${fmt(ea)}$.`], steps: [`$MA = ${fmt(ea)} / ${fmt(la)} = ${MA}$.`, `Effort $= ${load} / ${MA} = ${fmt(r1(load / MA))}$ N.`], data: { kind, ask, ea, la, load } });
    }
    if (kind === "ramp") {
      const h = r.int(1, 5) / (level >= 3 ? 2 : 1), MA = r.int(2, 6), len = roundTo(h * MA, 4), W = MA * r.int(10, 100);
      const visual = { type: "sci-p-ramp", length: len, height: h, load: `${W} N` };
      if (ask === "MA") return numP({ q: `A ramp is ${fmt(len)} m long and rises ${fmt(h)} m. What is its ideal mechanical advantage?`, value: MA, visual, hints: ["$MA = \\dfrac{\\text{ramp length}}{\\text{height}}$.", `${fmt(len)} ÷ ${fmt(h)}`], steps: [`$MA = ${fmt(len)} \\div ${fmt(h)} = ${MA}$.`], data: { kind, ask, len, h, W } });
      return numP({ q: `A ${W} N crate is pushed up a frictionless ramp ${fmt(len)} m long to a height of ${fmt(h)} m. What force (parallel to the ramp) is needed? Round to 0.1 N.`, value: r1((W * h) / len), unit: "N", tol: 0.1, visual,
        hints: ["Work in = work out: $F \\times L = W \\times h$.", `$F = ${W} \\times ${fmt(h)} \\div ${fmt(len)}$`], steps: [`$F = \\dfrac{Wh}{L} = \\dfrac{${W} \\times ${fmt(h)}}{${fmt(len)}} = ${fmt(r1((W * h) / len))}$ N.`], data: { kind, ask, len, h, W } });
    }
    if (kind === "pulley") {
      const n = r.int(2, 6), load = n * r.int(10, 80);
      if (ask === "MA") return numP({ q: `A pulley system has ${n} sections of rope holding up the load. What is its ideal mechanical advantage?`, value: n, hints: ["Count the supporting rope sections.", "Each section carries an equal share of the load."], steps: [`$MA$ = number of supporting sections = ${n}.`], data: { kind, ask, n, load } });
      return numP({ q: `A pulley system with ${n} supporting rope sections lifts a ${load} N load. What pulling force is needed (ideal, frictionless)?`, value: load / n, unit: "N", hints: ["The load is shared by the rope sections.", `${load} ÷ ${n}`], steps: [`Effort $= ${load} \\div ${n} = ${load / n}$ N.`], data: { kind, ask, n, load } });
    }
    const Win = r.int(10, 100) * 10, eff = r.int(40, 95), Wout = (Win * eff) / 100;
    return numP({ q: `A machine needs ${Win} J of input work to do ${fmt(Wout)} J of useful output work. What is its efficiency? Round to the nearest percent.`, value: eff, unit: "%", tol: 1, hints: ["Efficiency = output ÷ input × 100%.", `${fmt(Wout)} ÷ ${Win} × 100`], steps: [`Efficiency $= \\dfrac{${fmt(Wout)}}{${Win}} \\times 100 = ${eff}\\%$.`, "The rest of the energy becomes heat from friction."], data: { kind, ask: "eff", Win, Wout } });
  },
};
G["sp.wave"] = {
  lesson: "Waves carry energy from place to place. Key quantities: **wavelength** $\\lambda$ (distance from one crest to the next, m), **frequency** $f$ (waves per second, hertz Hz), **period** $T$ (time for one wave, s) and **speed** $v$ (m/s).\n\nThe **wave equation**: $v = f\\lambda$. Also $T = \\dfrac{1}{f}$.\n\nSound in air travels about 343 m/s; light in a vacuum travels $c = 3.00 \\times 10^{8}$ m/s. For a given speed, higher frequency means shorter wavelength.",
  gen(r, level) {
    if (level === 5 && r.chance(0.5)) {
      const lam = r.pick([300, 400, 450, 500, 600, 750]), f = 3000 / lam;
      return numP({ q: `Light in a vacuum has a wavelength of ${lam} nm ($1 \\text{ nm} = 10^{-9}$ m). Using $c = 3.00 \\times 10^{8}$ m/s, find its frequency. Give the number in front of $\\times 10^{14}$ Hz, rounded to 2 decimal places.`, value: r2(f), unit: "× 10¹⁴ Hz", tol: 0.01, prompt: "f = ",
        hints: ["$f = c / \\lambda$.", `Convert: ${lam} nm = $${lam} \\times 10^{-9}$ m.`], steps: [`$f = \\dfrac{3.00 \\times 10^{8}}{${lam} \\times 10^{-9}} = ${fmt(r2(f))} \\times 10^{14}$ Hz.`], data: { ask: "light", lam } });
    }
    if (level === 4 && r.chance(0.4)) {
      const f = r.pick([2, 4, 5, 8, 10, 20, 25, 50, 100]), T = 1 / f;
      return numP({ q: `A wave has a frequency of ${f} Hz. What is its period? Round to 3 decimal places.`, value: roundTo(T, 3), unit: "s", tol: 0.001, hints: ["Period is the time for one wave.", "$T = 1/f$."], steps: [`$T = \\dfrac{1}{${f}} = ${fmt(roundTo(T, 3))}$ s.`], data: { ask: "T", f } });
    }
    const f = level <= 2 ? r.int(1, 20) : r.int(2, 500), lam = level <= 2 ? r.int(1, 10) : r.int(1, 40) / 4;
    const v = roundTo(f * lam, 4);
    const ask = r.pick(L(level, [["v"], ["v", "f"], ["v", "f", "lambda"], ["v", "f", "lambda"], ["f", "lambda"]]));
    return solveFor(r, { ask, values: { v, f, lambda: lam }, labels: { v: ["wave speed", "m/s"], f: ["frequency", "Hz"], lambda: ["wavelength", "m"] }, formulaTex: "v = f\\lambda", rearr: { v: "v = f\\lambda", f: "f = \\dfrac{v}{\\lambda}", lambda: "\\lambda = \\dfrac{v}{f}" }, dp: 2, data: { v, f, lambda: lam } });
  },
};
G["sp.waveRead"] = {
  lesson: "A **transverse wave** looks like a row of hills and valleys. The top of a hill is a **crest**; the bottom of a valley is a **trough**.\n\nThe **wavelength** is the distance from one crest to the next (or trough to trough): one full repeat of the pattern. The **amplitude** is the height of a crest above the middle (rest) line, not the full crest-to-trough height.\n\nA bigger amplitude means more energy (a louder sound, a brighter light). A shorter wavelength means the waves are packed more closely.",
  gen(r, level) {
    const lam = r.int(1, L(level, [4, 6, 8, 10, 12])) * 2, amp = r.int(1, L(level, [3, 4, 5, 6, 8])), cyc = level >= 4 ? 3 : 2;
    const ask = level === 5 ? r.pick(["lambda", "amp", "ct"]) : r.pick(["lambda", "amp"]);
    const visual = { type: "sci-p-wave", lambda: lam, amp, cycles: cyc, unit: "cm", marks: level === 1 };
    if (ask === "ct") return numP({ q: "How far is it from a crest to the next trough, measured along the distance axis?", value: lam / 2, unit: "cm", visual, hints: ["A crest and the next trough are half a wavelength apart.", "Find the wavelength first."], steps: [`Wavelength = ${lam} cm.`, `Crest to next trough = half a wavelength = ${lam / 2} cm.`], data: { lambda: lam, amp, ask } });
    return numP({ q: `What is the ${ask === "amp" ? "**amplitude**" : "**wavelength**"} of this wave?`, value: ask === "amp" ? amp : lam, unit: "cm", visual,
      hints: [ask === "amp" ? "Amplitude is measured from the middle line up to a crest." : "Wavelength is the distance from one crest to the next crest.", ask === "amp" ? "Read the height of a crest on the side scale." : "Find two neighbouring crests on the distance axis."],
      steps: [ask === "amp" ? `The crest reaches ${amp} cm above the middle line, so the amplitude is ${amp} cm.` : `One full wave repeats every ${lam} cm, so the wavelength is ${lam} cm.`], data: { lambda: lam, amp, ask } });
  },
};
G["sp.ohm"] = {
  lesson: "**Ohm's law** links voltage, current and resistance: $V = IR$.\n\n**Voltage** $V$ (volts, V) is the electrical 'push' from the source. **Current** $I$ (amperes, A) is the rate of flow of charge. **Resistance** $R$ (ohms, Ω) is how strongly a component opposes the current.\n\nA 12 V battery across a 4 Ω resistor drives $I = 12 \\div 4 = 3$ A. Rearranged: $I = \\dfrac{V}{R}$ and $R = \\dfrac{V}{I}$.",
  gen(r, level) {
    const R = level <= 2 ? r.int(1, 12) : r.int(2, 100), I = level <= 2 ? r.int(1, 6) : r.int(1, 40) / (level >= 4 ? 10 : 2);
    const V = roundTo(I * R, 4);
    const ask = r.pick(L(level, [["V", "I"], ["V", "I", "R"], ["V", "I", "R"], ["I", "R"], ["I", "R"]]));
    return solveFor(r, { ask, values: { V, I, R }, labels: { V: ["voltage", "V"], I: ["current", "A"], R: ["resistance", "Ω"] }, formulaTex: "V = IR", rearr: { V: "V = IR", I: "I = \\dfrac{V}{R}", R: "R = \\dfrac{V}{I}" }, dp: 2,
      visual: { type: "sci-p-circuit", kind: "series", R: [R], V: ask === "V" ? undefined : V, labels: [ask === "R" ? "R = ?" : `${R} Ω`] }, data: { V, I, R } });
  },
};
const PAR_SETS = [[6, 3], [12, 6], [4, 4], [10, 10], [20, 30], [6, 12, 4], [12, 12, 6], [30, 60], [8, 24], [10, 15], [20, 20, 10], [36, 18, 12]];
const parR = (rs) => 1 / rs.reduce((s, x) => s + 1 / x, 0);
G["sp.resist"] = {
  lesson: "**Series**: components in one loop, one after another. The same current flows through each, and resistances add: $R_{total} = R_1 + R_2 + \\cdots$.\n\n**Parallel**: components on separate branches. Each gets the full voltage, and the total resistance is *less* than the smallest branch: $\\dfrac{1}{R_{total}} = \\dfrac{1}{R_1} + \\dfrac{1}{R_2} + \\cdots$. For two resistors, $R = \\dfrac{R_1R_2}{R_1 + R_2}$.\n\nFor a combination, simplify step by step (first the parallel group, then add the series part). Then use $I = \\dfrac{V}{R_{total}}$ for the current from the battery.",
  gen(r, level) {
    const kind = r.pick(L(level, [["series"], ["series", "parallel"], ["parallel"], ["parallel", "mixed"], ["mixed"]]));
    const askI = level >= 4 && r.chance(0.5);
    let R, Rt;
    if (kind === "series") { R = Array.from({ length: r.int(2, 3) }, () => r.int(1, 20) * (level >= 2 ? 2 : 1)); Rt = R.reduce((s, x) => s + x, 0); }
    else if (kind === "parallel") { R = r.shuffle(r.pick(level <= 3 ? PAR_SETS.filter((s) => s.length === 2) : PAR_SETS).slice()); Rt = parR(R); }
    else { const pr = r.pick(PAR_SETS.filter((s) => s.length === 2)); R = [r.int(1, 10) * 2, ...pr]; Rt = R[0] + parR(pr); }
    const V = askI ? r.pick([6, 9, 12, 24]) : undefined;
    const visual = { type: "sci-p-circuit", kind, R, V };
    const steps = kind === "series" ? [`Series: $R = ${R.join(" + ")} = ${fmt(Rt)}$ Ω.`] : kind === "parallel" ? [`Parallel: $\\dfrac{1}{R} = ${R.map((x) => `\\dfrac{1}{${x}}`).join(" + ")}$, so $R = ${fmt(r2(Rt))}$ Ω.`]
      : [`Parallel part: $\\dfrac{${R[1]} \\times ${R[2]}}{${R[1]} + ${R[2]}} = ${fmt(r2(parR([R[1], R[2]])))}$ Ω.`, `Add the series resistor: $R = ${R[0]} + ${fmt(r2(parR([R[1], R[2]])))} = ${fmt(r2(Rt))}$ Ω.`];
    const H = [kind === "series" ? "In series, resistances simply add." : kind === "parallel" ? "In parallel, add the reciprocals: 1/R = 1/R₁ + 1/R₂ + ..." : "Combine the parallel pair first, then add the series resistor.", "Parallel totals are always smaller than the smallest branch."];
    if (askI) return numP({ q: `The battery supplies ${V} V. What current flows from the battery? Round to 0.01 A.`, value: r2(V / Rt), unit: "A", tol: 0.01, visual, hints: [...H, "Then $I = V / R_{total}$."], steps: [...steps, `$I = ${V} / ${fmt(r2(Rt))} = ${fmt(r2(V / Rt))}$ A.`], data: { kind, R, V, ask: "I" } });
    return numP({ q: "What is the total (equivalent) resistance of the resistors in this circuit? Round to 0.01 Ω.", value: r2(Rt), unit: "Ω", tol: 0.01, visual, hints: H, steps, data: { kind, R, ask: "R" } });
  },
};
G["sp.elecPower"] = {
  lesson: "**Electrical power** is the rate of energy transfer: $P = VI$ (watts = volts × amps). Combined with Ohm's law, $P = I^{2}R = \\dfrac{V^{2}}{R}$.\n\nEnergy used = power × time. Electricity companies bill in **kilowatt-hours** (kWh): a 2 kW heater running for 3 hours uses $2 \\times 3 = 6$ kWh.\n\nCost = energy (kWh) × price per kWh.",
  gen(r, level) {
    const kind = L(level, ["pvi", "pvi", "pir", "kwh", r.pick(["pir", "kwh", "cost"])]);
    if (kind === "pvi") {
      const V = r.pick([1.5, 3, 6, 9, 12, 120, 230]), I = r.int(1, 20) / (V > 100 ? 10 : 2), P0 = roundTo(V * I, 4);
      const ask = level === 1 ? "P" : r.pick(["P", "I"]);
      return solveFor(r, { ask, values: { P: P0, V, I }, labels: { P: ["power", "W"], V: ["voltage", "V"], I: ["current", "A"] }, formulaTex: "P = VI", rearr: { P: "P = VI", V: "V = \\dfrac{P}{I}", I: "I = \\dfrac{P}{V}" }, dp: 2, data: { P: P0, V, I } });
    }
    if (kind === "pir") {
      const I = r.int(1, 10) / 2, R = r.int(2, 50);
      return numP({ q: `A current of ${fmt(I)} A flows through a ${R} Ω resistor. What power does it dissipate? Round to 0.01 W.`, value: r2(I * I * R), unit: "W", tol: 0.01, hints: ["$P = I^{2}R$.", "Square the current first."], steps: [`$P = I^{2}R = ${fmt(I)}^{2} \\times ${R} = ${fmt(r2(I * I * R))}$ W.`], data: { kind, I, R } });
    }
    const Pw = r.pick([60, 100, 500, 750, 1000, 1200, 1500, 2000, 2500]), h = r.int(1, 12) / (level >= 5 ? 2 : 1), kWh = (Pw / 1000) * h;
    if (kind === "kwh") return numP({ q: `A ${Pw} W appliance runs for ${fmt(h)} hours. How much energy does it use, in kWh? Round to 3 decimal places.`, value: roundTo(kWh, 3), unit: "kWh", tol: 0.001, hints: ["Convert watts to kilowatts (÷ 1000).", "Energy = power × time."], steps: [`$${Pw}\\text{ W} = ${fmt(Pw / 1000)}$ kW.`, `$E = ${fmt(Pw / 1000)} \\times ${fmt(h)} = ${fmt(roundTo(kWh, 3))}$ kWh.`], data: { kind, P: Pw, h } });
    const price = r.int(10, 30);
    return numP({ q: `A ${Pw} W heater runs for ${fmt(h)} hours. Electricity costs ${price} cents per kWh. What does it cost to run, in cents? Round to 0.1 cent.`, value: r1(kWh * price), unit: "cents", tol: 0.1, hints: ["Find the energy in kWh first.", "Multiply by the price per kWh."], steps: [`$E = ${fmt(Pw / 1000)} \\times ${fmt(h)} = ${fmt(roundTo(kWh, 4))}$ kWh.`, `Cost $= ${fmt(roundTo(kWh, 4))} \\times ${price} = ${fmt(r1(kWh * price))}$ cents.`], data: { kind, P: Pw, h, price } });
  },
};
G["sp.density"] = {
  lesson: (p = {}) => (p.mode === "float"
    ? "Whether an object sinks or floats depends on its **density** compared with the liquid's. Water's density is 1.00 g/cm³ (1 g/mL).\n\nAn object **denser** than water (more than 1.00 g/cm³) **sinks**. An object **less dense** floats. Wood (about 0.6 g/cm³) floats; iron (7.87 g/cm³) sinks; ice (0.92 g/cm³) floats.\n\nTo decide, compute $\\rho = \\dfrac{m}{V}$ and compare with 1.00 g/cm³."
    : "**Density** is how much mass is packed into a given volume: $\\rho = \\dfrac{m}{V}$, often in g/cm³ or g/mL (1 mL = 1 cm³).\n\nA block of mass 54 g and volume 20 cm³ has density $54 \\div 20 = 2.7$ g/cm³ (that is aluminium).\n\nFor an irregular object, measure volume by **water displacement**: the rise in water level in a graduated cylinder equals the object's volume. Rearranged: $m = \\rho V$ and $V = \\dfrac{m}{\\rho}$."),
  gen(r, level, p = {}) {
    if (p.mode === "float") {
      let rho;
      do rho = r.int(level <= 2 ? 2 : 5, level <= 2 ? 30 : 120) / (level <= 2 ? 10 : 20); while (Math.abs(rho - 1) < 0.05);
      const V = r.int(2, 40) * (level >= 4 ? 5 : 1), mass = roundTo(rho * V, 4);
      const res = rho > 1 ? "sinks" : "floats";
      if (level >= 4) {
        const displace = level === 5;
        const v1 = r.int(2, 6) * 10, v2 = v1 + V;
        const visual = displace ? { type: "sci-p-beaker", levels: [v1, v2], max: Math.ceil((v2 + 10) / 20) * 20, step: 2, every: 5, unit: "mL", object: true, names: ["before", "after"] } : undefined;
        return numP({ q: displace ? `A ${fmt(mass)} g object is lowered into a graduated cylinder (it sinks fully or is held under). Use the water levels to find its density in g/mL. Round to 2 decimal places.` : `An object has a mass of ${fmt(mass)} g and a volume of ${V} cm³. What is its density? Round to 2 decimal places.`, value: r2(rho), unit: displace ? "g/mL" : "g/cm³", tol: 0.01, visual,
          hints: [displace ? "The rise in water level is the object's volume." : "$\\rho = m/V$.", `It would ${res} in water (1.00 g/cm³).`], steps: [displace ? `Volume $= ${v2} - ${v1} = ${V}$ mL.` : `$V = ${V}$ cm³.`, `$\\rho = ${fmt(mass)} / ${V} = ${fmt(r2(rho))}$.`, `${fmt(r2(rho))} ${rho > 1 ? ">" : "<"} 1.00, so it ${res} in water.`], data: { mode: "float", mass, V, ask: "rho", v1, v2: displace ? v2 : undefined } });
      }
      return mc(r, { q: `An object has a mass of ${fmt(mass)} g and a volume of ${V} cm³. Will it sink or float in water (density 1.00 g/cm³)?`, correct: res, wrongs: ["sinks", "floats"].filter((x) => x !== res), n: 2, fixed: ["floats", "sinks"],
        hints: ["Calculate its density: $\\rho = m/V$.", "Compare with water's 1.00 g/cm³."], steps: [`$\\rho = ${fmt(mass)} / ${V} = ${fmt(r2(rho))}$ g/cm³.`, `${fmt(r2(rho))} ${rho > 1 ? ">" : "<"} 1.00, so it **${res === "sinks" ? "sinks" : "floats"}**.`], data: { mode: "float", mass, V, ask: "sinkfloat" } });
    }
    const MATS = [["aluminium", 2.7], ["iron", 7.87], ["copper", 8.96], ["gold", 19.3], ["lead", 11.3], ["oak wood", 0.75], ["ice", 0.92], ["glass", 2.5], ["silver", 10.5], ["cork", 0.24]];
    const [mat, rho] = level <= 2 ? [null, r.int(1, 12)] : r.pick(MATS);
    const V = level <= 2 ? r.int(2, 20) : r.int(2, 50) * 2, mass = roundTo(rho * V, 4);
    const ask = r.pick(L(level, [["rho"], ["rho", "m"], ["rho", "m", "V"], ["rho", "m", "V"], ["m", "V"]]));
    return solveFor(r, { ask, values: { rho, m: mass, V }, labels: { rho: ["density", "g/cm³"], m: ["mass", "g"], V: ["volume", "cm³"] }, formulaTex: "\\rho = \\dfrac{m}{V}", rearr: { rho: "\\rho = \\dfrac{m}{V}", m: "m = \\rho V", V: "V = \\dfrac{m}{\\rho}" }, dp: 2,
      intro: mat ? `A sample of ${mat}.` : "", data: { rho, m: mass, V } });
  },
};
G["sp.pressure"] = {
  lesson: (p = {}) => (p.mode === "fluid"
    ? "Pressure in a fluid increases with depth because of the weight of fluid above: $P = \\rho g h$ (the **gauge pressure**, the extra pressure above the surface's).\n\nWith water's density 1000 kg/m³ and $g = 9.8$ m/s², each metre of depth adds 9800 Pa (9.8 kPa). The **absolute pressure** adds the atmospheric pressure at the surface (about 101 kPa).\n\nThe shape of the container does not matter, only the depth below the surface."
    : "**Pressure** is force spread over an area: $P = \\dfrac{F}{A}$. The SI unit is the **pascal** (Pa): 1 Pa = 1 N/m².\n\nThe same force on a smaller area gives a bigger pressure. That is why a sharp knife cuts easily and why snowshoes (large area) stop you sinking into snow.\n\nRearranged: $F = PA$ and $A = \\dfrac{F}{P}$."),
  gen(r, level, p = {}) {
    if (p.mode === "fluid") {
      const fluids = [["water", 1000], ["seawater", 1025], ["oil", 900], ["mercury", 13600]];
      const [fl, rho] = level <= 2 ? fluids[0] : r.pick(fluids), h = r.int(1, 40) / (level >= 3 ? 2 : 1);
      const Pg = rho * g * h;
      if (level >= 4 && r.chance(0.5)) return numP({ q: `What is the **absolute** pressure ${fmt(h)} m below the surface of ${fl} ($\\rho = ${rho}$ kg/m³)? Use $g = 9.8$ m/s² and atmospheric pressure 101 kPa. Give your answer in kPa to 1 decimal place.`, value: r1(Pg / 1000 + 101), unit: "kPa", tol: 0.1,
        hints: ["Gauge pressure: $P = \\rho g h$.", "Absolute = gauge + atmospheric."], steps: [`$\\rho g h = ${rho} \\times 9.8 \\times ${fmt(h)} = ${fmt(roundTo(Pg, 2))}$ Pa $= ${fmt(roundTo(Pg / 1000, 3))}$ kPa.`, `Absolute $= ${fmt(roundTo(Pg / 1000, 3))} + 101 = ${fmt(r1(Pg / 1000 + 101))}$ kPa.`], data: { mode: "fluid", rho, h, abs: true } });
      return numP({ q: `What is the gauge pressure ${fmt(h)} m below the surface of ${fl} ($\\rho = ${rho}$ kg/m³)? Use $g = 9.8$ m/s². Give your answer in kPa to 2 decimal places.`, value: r2(Pg / 1000), unit: "kPa", tol: 0.01,
        hints: ["$P = \\rho g h$ gives pascals.", "Divide by 1000 for kPa."], steps: [`$P = ${rho} \\times 9.8 \\times ${fmt(h)} = ${fmt(roundTo(Pg, 2))}$ Pa $= ${fmt(r2(Pg / 1000))}$ kPa.`], data: { mode: "fluid", rho, h, abs: false } });
    }
    const A = level <= 2 ? r.int(1, 10) : r.int(1, 40) / (level >= 4 ? 100 : 10), Pp = level <= 2 ? r.int(2, 50) : r.int(2, 200) * 10;
    const F = roundTo(Pp * A, 4);
    const ask = r.pick(L(level, [["P"], ["P", "F"], ["P", "F", "A"], ["P", "F", "A"], ["F", "A"]]));
    return solveFor(r, { ask, values: { P: Pp, F, A }, labels: { P: ["pressure", "Pa"], F: ["force", "N"], A: ["area", "m²"] }, formulaTex: "P = \\dfrac{F}{A}", rearr: { P: "P = \\dfrac{F}{A}", F: "F = PA", A: "A = \\dfrac{F}{P}" }, dp: ask === "A" ? 3 : 2, data: { P: Pp, F, A } });
  },
};
G["sp.gasLaw"] = {
  lesson: (p = {}) => ({
    simple: "For a fixed amount of gas, the **gas laws** link pressure $P$, volume $V$ and temperature $T$ (always in **kelvin**: $T(\\text{K}) = T(°\\text{C}) + 273$).\n\n**Boyle's law** (constant $T$): $P_1V_1 = P_2V_2$. Squeeze a gas into half the volume and its pressure doubles.\n\n**Charles's law** (constant $P$): $\\dfrac{V_1}{T_1} = \\dfrac{V_2}{T_2}$. Heating a gas makes it expand.\n\n**Gay-Lussac's law** (constant $V$): $\\dfrac{P_1}{T_1} = \\dfrac{P_2}{T_2}$. Heating a sealed can raises its pressure.",
    combined: "The **combined gas law** joins Boyle's, Charles's and Gay-Lussac's laws for a fixed amount of gas: $\\dfrac{P_1V_1}{T_1} = \\dfrac{P_2V_2}{T_2}$.\n\nTemperatures must be in kelvin ($T = °\\text{C} + 273$). Pressure and volume can be in any units, as long as both sides use the same ones.\n\nTo solve, rearrange for the unknown, e.g. $V_2 = \\dfrac{P_1V_1T_2}{T_1P_2}$.",
    ideal: "The **ideal gas law** describes a gas sample completely: $PV = nRT$.\n\n$P$ in atmospheres (atm), $V$ in litres (L), $n$ in moles, $T$ in kelvin, and $R = 0.0821$ L·atm/(mol·K). (In SI units, $R = 8.314$ J/(mol·K) with $P$ in Pa and $V$ in m³.)\n\nRearrange for the unknown: $P = \\dfrac{nRT}{V}$, $V = \\dfrac{nRT}{P}$, $n = \\dfrac{PV}{RT}$, $T = \\dfrac{PV}{nR}$.",
  }[p.law || "simple"]),
  gen(r, level, p = {}) {
    const law = p.law || "simple";
    const useC = level >= 3;
    const Tpick = () => (useC ? r.int(-5, 30) * 5 + 273 : r.int(25, 80) * 10);
    const tTxt = (T) => (useC ? `${T - 273} °C` : `${T} K`);
    if (law === "ideal") {
      const n = r.int(1, 40) / 10, T = r.int(25, 60) * 10, V = r.int(2, 50), R = 0.0821;
      const P0 = (n * R * T) / V;
      const ask = r.pick(L(level, [["P"], ["P", "V"], ["P", "V", "n"], ["P", "V", "n", "T"], ["V", "n", "T"]]));
      const vals = { P: P0, V, n, T };
      const labels = { P: ["pressure", "atm"], V: ["volume", "L"], n: ["amount", "mol"], T: ["temperature", "K"] };
      const given = Object.keys(vals).filter((k) => k !== ask).map((k) => `${labels[k][0]} ${fmt(k === "P" ? roundTo(P0, 4) : vals[k])} ${labels[k][1]}`).join(", ");
      const exact = ask === "P" ? P0 : ask === "V" ? (n * R * T) / roundTo(P0, 4) : ask === "n" ? (roundTo(P0, 4) * V) / (R * T) : (roundTo(P0, 4) * V) / (n * R);
      const dp = ask === "T" ? 0 : 2;
      return numP({ q: `A gas sample has ${given}. Using $PV = nRT$ with $R = 0.0821$ L·atm/(mol·K), find the ${labels[ask][0]}. ${roundNote(dp)}`, value: roundTo(exact, dp), unit: labels[ask][1], tol: tolFor(dp),
        hints: ["Write $PV = nRT$ and rearrange for the unknown.", { P: "$P = nRT/V$", V: "$V = nRT/P$", n: "$n = PV/(RT)$", T: "$T = PV/(nR)$" }[ask]],
        steps: [`${{ P: "$P = \\dfrac{nRT}{V}$", V: "$V = \\dfrac{nRT}{P}$", n: "$n = \\dfrac{PV}{RT}$", T: "$T = \\dfrac{PV}{nR}$" }[ask]}.`, `${cap(labels[ask][0])} $= ${fmt(roundTo(exact, dp))}$ ${labels[ask][1]}.`], data: { law, ask, P: roundTo(P0, 4), V, n, T } });
    }
    const P1 = r.int(5, 40) / 10 * (level >= 4 ? 1 : 1), V1 = r.int(1, 20), T1 = Tpick();
    let sub = law === "combined" ? "combined" : r.pick(L(level, [["boyle"], ["boyle", "charles"], ["boyle", "charles", "gay"], ["boyle", "charles", "gay"], ["boyle", "charles", "gay"]]));
    let P2 = P1, V2 = V1, T2 = T1;
    if (sub === "boyle") { V2 = r.int(1, 20); while (V2 === V1) V2 = r.int(1, 30); P2 = (P1 * V1) / V2; }
    if (sub === "charles") { do T2 = Tpick(); while (T2 === T1); V2 = (V1 * T2) / T1; }
    if (sub === "gay") { do T2 = Tpick(); while (T2 === T1); P2 = (P1 * T2) / T1; }
    if (sub === "combined") { do T2 = Tpick(); while (T2 === T1); P2 = r.int(5, 40) / 10; V2 = (P1 * V1 * T2) / (T1 * P2); }
    const ask = sub === "boyle" ? r.pick(level <= 1 ? ["V2"] : ["V2", "P2"]) : sub === "charles" ? (level >= 3 && r.chance(0.3) ? "T2" : "V2") : sub === "gay" ? (level >= 4 && r.chance(0.3) ? "T2" : "P2") : r.pick(["V2", "V2", "P2", "T2"]);
    const vals = { P1, V1, T1, P2, V2, T2 };
    const lawName = { boyle: "Boyle's law (constant temperature)", charles: "Charles's law (constant pressure)", gay: "Gay-Lussac's law (constant volume)", combined: "the combined gas law" }[sub];
    const show = { P1: `${fmt(P1)} atm`, V1: `${V1} L`, T1: tTxt(T1), P2: `${fmt(roundTo(P2, 4))} atm`, V2: `${fmt(roundTo(V2, 4))} L`, T2: tTxt(T2) };
    const involved = sub === "boyle" ? ["P1", "V1", "P2", "V2"] : sub === "charles" ? ["V1", "T1", "V2", "T2"] : sub === "gay" ? ["P1", "T1", "P2", "T2"] : ["P1", "V1", "T1", "P2", "V2", "T2"];
    const given = involved.filter((k) => k !== ask);
    const asked = ask === "T2" ? (useC ? "final temperature in °C" : "final temperature in K") : ask === "V2" ? "final volume in L" : "final pressure in atm";
    // recompute from the shown (rounded) values for consistency
    const sv = { P1, V1, T1, P2: roundTo(P2, 4), V2: roundTo(V2, 4), T2 };
    const eqs = { boyle: { V2: () => (sv.P1 * sv.V1) / sv.P2, P2: () => (sv.P1 * sv.V1) / sv.V2 }, charles: { V2: () => (sv.V1 * sv.T2) / sv.T1, T2: () => (sv.V2 * sv.T1) / sv.V1 }, gay: { P2: () => (sv.P1 * sv.T2) / sv.T1, T2: () => (sv.P2 * sv.T1) / sv.P1 },
      combined: { V2: () => (sv.P1 * sv.V1 * sv.T2) / (sv.T1 * sv.P2), P2: () => (sv.P1 * sv.V1 * sv.T2) / (sv.T1 * sv.V2), T2: () => (sv.P2 * sv.V2 * sv.T1) / (sv.P1 * sv.V1) } };
    let exact = eqs[sub][ask]();
    if (ask === "T2" && useC) exact -= 273;
    const dp = ask === "T2" ? 0 : 2;
    const formula = { boyle: "P_1V_1 = P_2V_2", charles: "\\dfrac{V_1}{T_1} = \\dfrac{V_2}{T_2}", gay: "\\dfrac{P_1}{T_1} = \\dfrac{P_2}{T_2}", combined: "\\dfrac{P_1V_1}{T_1} = \\dfrac{P_2V_2}{T_2}" }[sub];
    return numP({ q: `A fixed amount of gas obeys ${lawName}. Initially and finally: ${given.map((k) => `$${k[0]}_${k[1]}$ = ${show[k]}`).join(", ")}. Find the ${asked}.${useC ? " Use K = °C + 273." : ""} ${roundNote(dp)}`, value: roundTo(exact, dp), unit: ask === "T2" ? (useC ? "°C" : "K") : ask === "V2" ? "L" : "atm", tol: tolFor(dp),
      hints: [`Use $${formula}$.`, useC ? "Convert every Celsius temperature to kelvin first." : "Rearrange for the unknown before substituting."],
      steps: [`$${formula}$.`, useC ? `Kelvin: ${involved.filter((k) => k[0] === "T" && k !== ask).map((k) => `${tTxt(vals[k])} = ${vals[k]} K`).join(", ")}.` : null, `${ask} $= ${fmt(roundTo(exact, dp))}$ ${ask === "T2" ? (useC ? "°C" : "K") : ask === "V2" ? "L" : "atm"}.`].filter(Boolean),
      data: { law, sub, ask, ...sv, useC } });
  },
};
G["sp.spring"] = {
  lesson: "**Hooke's law**: the force needed to stretch or compress a spring is proportional to the extension: $F = kx$.\n\n$k$ is the **spring constant** (N/m): a stiff spring has a large $k$. $x$ is the stretch or compression from the natural length, in **metres** (convert cm by dividing by 100).\n\nThe energy stored in the spring is the elastic potential energy $PE = \\tfrac{1}{2}kx^{2}$. Hooke's law only holds up to the spring's elastic limit.",
  gen(r, level) {
    const k = r.int(5, 100) * (level >= 3 ? 10 : 1), xcm = r.int(1, 30), x = xcm / 100, F = roundTo(k * x, 4);
    const ask = r.pick(L(level, [["F"], ["F", "k"], ["F", "k", "x"], ["F", "k", "PE"], ["x", "PE", "k"]]));
    const xTxt = level >= 2 ? `${xcm} cm` : `${fmt(x)} m`;
    const conv = level >= 2 ? `$x = ${xcm}\\text{ cm} = ${fmt(x)}$ m.` : null;
    if (ask === "PE") return numP({ q: `A spring with $k = ${k}$ N/m is stretched ${xTxt}. How much elastic potential energy does it store? Round to 3 decimal places.`, value: roundTo(0.5 * k * x * x, 3), unit: "J", tol: 0.001, hints: ["$PE = \\tfrac{1}{2}kx^{2}$ with $x$ in metres.", "Square the extension."], steps: [conv, `$PE = \\tfrac{1}{2} \\times ${k} \\times ${fmt(x)}^{2} = ${fmt(roundTo(0.5 * k * x * x, 3))}$ J.`].filter(Boolean), data: { ask, k, x } });
    if (ask === "x") return numP({ q: `A spring with $k = ${k}$ N/m is pulled with a force of ${fmt(F)} N. How far does it stretch, in cm?`, value: xcm, unit: "cm", tol: 0.1, hints: ["$x = F/k$ gives metres.", "Multiply by 100 for cm."], steps: [`$x = ${fmt(F)} / ${k} = ${fmt(x)}$ m $= ${xcm}$ cm.`], data: { ask, k, x } });
    if (ask === "k") return numP({ q: `A force of ${fmt(F)} N stretches a spring by ${xTxt}. What is its spring constant? Round to 0.1 N/m.`, value: k, unit: "N/m", tol: 0.1, hints: ["$k = F/x$ with $x$ in metres.", level >= 2 ? "Convert cm to m first." : "Divide force by extension."], steps: [conv, `$k = ${fmt(F)} / ${fmt(x)} = ${k}$ N/m.`].filter(Boolean), data: { ask, k, x } });
    return numP({ q: `A spring with $k = ${k}$ N/m is stretched ${xTxt}. What force is needed? Round to 0.01 N.`, value: r2(F), unit: "N", tol: 0.01, hints: ["$F = kx$ with $x$ in metres.", level >= 2 ? "Convert cm to m first." : "Multiply k by x."], steps: [conv, `$F = ${k} \\times ${fmt(x)} = ${fmt(r2(F))}$ N.`].filter(Boolean), data: { ask, k, x } });
  },
};
G["sp.kinematics"] = {
  lesson: "For motion with **constant acceleration** $a$, starting velocity $v_0$, final velocity $v$, displacement $\\Delta x$ and time $t$:\n\n$v = v_0 + at$\n$\\Delta x = v_0t + \\tfrac{1}{2}at^{2}$\n$v^{2} = v_0^{2} + 2a\\Delta x$\n\nPick the equation that contains your three known quantities and the unknown. For free fall near Earth, $a = g = 9.8$ m/s² downward: an object dropped from height $h$ lands after $t = \\sqrt{2h/g}$ at speed $\\sqrt{2gh}$. Braking cars have negative acceleration.",
  gen(r, level) {
    const kind = L(level, ["v", "x", "v2", "fall", r.pick(["brake", "fall", "v2"])]);
    if (kind === "v") { const v0 = r.int(0, 20), a = r.int(1, 8), t = r.int(1, 12); return numP({ q: `A car moving at ${v0} m/s accelerates at ${a} m/s² for ${t} s. What is its final velocity?`, value: v0 + a * t, unit: "m/s", hints: ["$v = v_0 + at$.", `${v0} + ${a} × ${t}`], steps: [`$v = ${v0} + ${a}(${t}) = ${v0 + a * t}$ m/s.`], data: { kind, v0, a, t } }); }
    if (kind === "x") { const v0 = r.int(0, 15), a = r.int(1, 6), t = r.int(1, 10), dx = v0 * t + 0.5 * a * t * t; return numP({ q: `A cyclist starts at ${v0} m/s and accelerates at ${a} m/s² for ${t} s. How far does she travel? Round to 0.1 m if needed.`, value: r1(dx), unit: "m", tol: 0.1, hints: ["$\\Delta x = v_0t + \\tfrac{1}{2}at^{2}$.", "Square the time."], steps: [`$\\Delta x = ${v0}(${t}) + \\tfrac{1}{2}(${a})(${t})^{2} = ${fmt(dx)}$ m.`], data: { kind, v0, a, t } }); }
    if (kind === "v2") { const v0 = r.int(0, 20), a = r.int(1, 8), dx = r.int(5, 100); const v = Math.sqrt(v0 * v0 + 2 * a * dx); return numP({ q: `A cart moving at ${v0} m/s accelerates at ${a} m/s² over a distance of ${dx} m. What is its final speed? Round to 0.1 m/s.`, value: r1(v), unit: "m/s", tol: 0.1, hints: ["No time is given, so use $v^{2} = v_0^{2} + 2a\\Delta x$.", "Take the square root at the end."], steps: [`$v^{2} = ${v0}^{2} + 2(${a})(${dx}) = ${v0 * v0 + 2 * a * dx}$.`, `$v = \\sqrt{${v0 * v0 + 2 * a * dx}} = ${fmt(r1(v))}$ m/s.`], data: { kind, v0, a, dx } }); }
    if (kind === "fall") { const h = r.int(2, 120); const t = Math.sqrt((2 * h) / g); return numP({ q: `A stone is dropped from rest from a ${h} m cliff. Ignoring air resistance ($g = 9.8$ m/s²), how long does it take to reach the ground? Round to 0.01 s.`, value: r2(t), unit: "s", tol: 0.01, hints: ["Use $\\Delta x = \\tfrac{1}{2}gt^{2}$ with $v_0 = 0$.", "$t = \\sqrt{2h/g}$."], steps: [`$t = \\sqrt{\\dfrac{2 \\times ${h}}{9.8}} = ${fmt(r2(t))}$ s.`], data: { kind, h } }); }
    const v0 = r.int(10, 35), a = -r.int(3, 9), d = (v0 * v0) / (2 * -a);
    return numP({ q: `A car travelling at ${v0} m/s brakes with a constant deceleration of ${-a} m/s². How far does it travel before stopping? Round to 0.1 m.`, value: r1(d), unit: "m", tol: 0.1, hints: ["Final velocity is 0; use $v^{2} = v_0^{2} + 2a\\Delta x$ with negative $a$.", "$\\Delta x = \\dfrac{-v_0^{2}}{2a}$."], steps: [`$0 = ${v0}^{2} + 2(${a})\\Delta x$.`, `$\\Delta x = \\dfrac{${v0 * v0}}{${-2 * a}} = ${fmt(r1(d))}$ m.`], data: { kind, v0, a } });
  },
};
G["sp.projectile"] = {
  lesson: "A **projectile** moves under gravity alone (ignoring air resistance). Treat the horizontal and vertical motions separately: horizontally the velocity is constant; vertically the acceleration is $g = 9.8$ m/s² downward.\n\n**Horizontal launch** from height $h$ at speed $v$: fall time $t = \\sqrt{2h/g}$, horizontal distance $x = vt$.\n\n**Launch at angle θ** with speed $v_0$ on level ground: time of flight $T = \\dfrac{2v_0\\sin\\theta}{g}$, range $R = \\dfrac{v_0^{2}\\sin 2\\theta}{g}$, maximum height $H = \\dfrac{v_0^{2}\\sin^{2}\\theta}{2g}$. Range is greatest at 45°, and complementary angles (30° and 60°) give the same range.",
  gen(r, level) {
    if (level <= 2) {
      const h = r.int(2, 60), v = r.int(2, 25), t = Math.sqrt((2 * h) / g);
      if (level === 1) return numP({ q: `A ball rolls off a ${h} m high cliff horizontally at ${v} m/s. How long is it in the air? Ignore air resistance; $g = 9.8$ m/s². Round to 0.01 s.`, value: r2(t), unit: "s", tol: 0.01, hints: ["The horizontal speed does not affect the fall time.", "$t = \\sqrt{2h/g}$."], steps: [`$t = \\sqrt{2 \\times ${h} / 9.8} = ${fmt(r2(t))}$ s.`], data: { kind: "htime", h, v } });
      return numP({ q: `A ball rolls off a ${h} m high cliff horizontally at ${v} m/s. How far from the base of the cliff does it land? Ignore air resistance; $g = 9.8$ m/s². Round to 0.1 m.`, value: r1(v * t), unit: "m", tol: 0.1, hints: ["Find the fall time first: $t = \\sqrt{2h/g}$.", "Horizontal distance = speed × time."], steps: [`$t = \\sqrt{2 \\times ${h} / 9.8} = ${fmt(roundTo(t, 4))}$ s.`, `$x = ${v} \\times ${fmt(roundTo(t, 4))} = ${fmt(r1(v * t))}$ m.`], data: { kind: "hrange", h, v } });
    }
    const v0 = r.int(5, 40), th = r.pick([15, 20, 30, 37, 45, 53, 60, 70, 75]);
    const kind = L(level, ["", "", "T", "R", r.pick(["H", "R"])]);
    const s = Math.sin(deg(th));
    if (kind === "T") { const T = (2 * v0 * s) / g; return numP({ q: `A ball is launched at ${v0} m/s at ${th}° above level ground. Ignoring air resistance ($g = 9.8$ m/s²), how long is it in the air? Round to 0.01 s.`, value: r2(T), unit: "s", tol: 0.01, hints: ["Vertical launch speed: $v_0\\sin\\theta$.", "$T = 2v_0\\sin\\theta / g$."], steps: [`$v_y = ${v0}\\sin ${th}^{\\circ} = ${fmt(roundTo(v0 * s, 3))}$ m/s.`, `$T = 2 \\times ${fmt(roundTo(v0 * s, 3))} / 9.8 = ${fmt(r2(T))}$ s.`], data: { kind, v0, th } }); }
    if (kind === "R") { const R = (v0 * v0 * Math.sin(deg(2 * th))) / g; return numP({ q: `A projectile is launched at ${v0} m/s at ${th}° above level ground. Ignoring air resistance ($g = 9.8$ m/s²), what is its range? Round to 0.1 m.`, value: r1(R), unit: "m", tol: 0.1, hints: ["$R = \\dfrac{v_0^{2}\\sin 2\\theta}{g}$.", `$\\sin ${2 * th}^{\\circ}$ = ${fmt(roundTo(Math.sin(deg(2 * th)), 4))}`], steps: [`$R = \\dfrac{${v0}^{2}\\sin ${2 * th}^{\\circ}}{9.8} = ${fmt(r1(R))}$ m.`], data: { kind, v0, th } }); }
    const H = (v0 * v0 * s * s) / (2 * g);
    return numP({ q: `A projectile is launched at ${v0} m/s at ${th}° above the horizontal. Ignoring air resistance ($g = 9.8$ m/s²), what maximum height does it reach? Round to 0.1 m.`, value: r1(H), unit: "m", tol: 0.1, hints: ["Only the vertical part of the velocity matters for height.", "$H = \\dfrac{(v_0\\sin\\theta)^{2}}{2g}$."], steps: [`$v_y = ${v0}\\sin ${th}^{\\circ} = ${fmt(roundTo(v0 * s, 3))}$ m/s.`, `$H = \\dfrac{${fmt(roundTo(v0 * s, 3))}^{2}}{2 \\times 9.8} = ${fmt(r1(H))}$ m.`], data: { kind, v0, th } });
  },
};
G["sp.circular"] = {
  lesson: "An object moving in a circle at constant speed is still **accelerating**, because its direction keeps changing. This **centripetal acceleration** points toward the centre: $a_c = \\dfrac{v^{2}}{r}$.\n\nThe net force toward the centre needed to keep it on the circle is $F_c = ma_c = \\dfrac{mv^{2}}{r}$. It is supplied by something real: tension in a string, friction on tyres, or gravity for a satellite.\n\nIf the object completes one circle in time $T$ (the period), its speed is $v = \\dfrac{2\\pi r}{T}$.",
  gen(r, level) {
    const kind = L(level, ["a", "a", "F", "F", r.pick(["T", "F"])]);
    // Realistic sizes: road curves 5-60 m, a car (800-2,000 kg) on a 10-100 m curve, a carousel 1-8 m.
    const rr = kind === "F" ? r.int(20, 200) / 2 : kind === "T" ? r.int(2, 16) / 2 : r.int(5, 60), v = r.int(2, 30), mm = r.int(16, 40) * 50;
    if (kind === "a") return numP({ q: `A car drives around a curve of radius ${fmt(rr)} m at ${v} m/s. What is its centripetal acceleration? Round to 0.01 m/s².`, value: r2((v * v) / rr), unit: "m/s²", tol: 0.01, hints: ["$a_c = v^{2}/r$.", "Square the speed first."], steps: [`$a_c = \\dfrac{${v}^{2}}{${fmt(rr)}} = ${fmt(r2((v * v) / rr))}$ m/s².`], data: { kind, r: rr, v } });
    if (kind === "F") return numP({ q: `A ${mm} kg car moves in a circle of radius ${fmt(rr)} m at ${v} m/s. What centripetal force is needed? Round to 0.1 N.`, value: r1((mm * v * v) / rr), unit: "N", tol: 0.1, hints: ["$F_c = mv^{2}/r$.", "Find $v^{2}/r$ and multiply by the mass."], steps: [`$F_c = \\dfrac{${mm} \\times ${v}^{2}}{${fmt(rr)}} = ${fmt(r1((mm * v * v) / rr))}$ N.`], data: { kind, r: rr, v, m: mm } });
    const T = r.int(2, 20), vv = (2 * Math.PI * rr) / T, a = (vv * vv) / rr;
    return numP({ q: `A rider on a carousel ${fmt(rr)} m from the centre goes around once every ${T} s. What is the rider's centripetal acceleration? Round to 0.01 m/s².`, value: r2(a), unit: "m/s²", tol: 0.01, hints: ["Find the speed: $v = 2\\pi r / T$.", "Then $a_c = v^{2}/r$."], steps: [`$v = \\dfrac{2\\pi(${fmt(rr)})}{${T}} = ${fmt(roundTo(vv, 4))}$ m/s.`, `$a_c = \\dfrac{v^{2}}{r} = ${fmt(r2(a))}$ m/s².`], data: { kind, r: rr, T } });
  },
};
const KC = 8.99e9;
G["sp.coulomb"] = {
  lesson: "**Coulomb's law** gives the electric force between two point charges: $F = k\\dfrac{|q_1q_2|}{r^{2}}$, with $k = 8.99 \\times 10^{9}$ N·m²/C².\n\nCharges are in coulombs (C); 1 μC = $10^{-6}$ C. The distance $r$ is in metres. Like charges repel; opposite charges attract.\n\nThe force follows an **inverse-square law**: doubling the distance cuts the force to one quarter; doubling one charge doubles the force.",
  gen(r, level) {
    const q1 = r.int(1, 9) * r.sign(), q2 = r.int(1, 9) * r.sign(), useCm = level >= 3;
    const rcm = r.int(2, 10) * (useCm ? 5 : 10), rm = rcm / 100;
    const F = (KC * Math.abs(q1 * q2) * 1e-12) / (rm * rm);
    const nature = q1 * q2 > 0 ? "repel" : "attract";
    if (level === 5 && r.chance(0.5)) {
      const Fs = sig(F, 3), rr = Math.sqrt((KC * Math.abs(q1 * q2) * 1e-12) / Fs);
      return numP({ q: `Two charges of ${q1} μC and ${q2} μC exert a force of ${fmt(Fs)} N on each other. How far apart are they, in metres? Use $k = 8.99 \\times 10^{9}$ N·m²/C². Give 3 significant figures.`, value: sig(rr, 3), unit: "m", tol: sigTol(rr, 3),
        hints: ["Rearrange: $r = \\sqrt{k|q_1q_2|/F}$.", "Convert μC to C."], steps: [`$r = \\sqrt{\\dfrac{8.99 \\times 10^{9} \\times ${Math.abs(q1 * q2)} \\times 10^{-12}}{${fmt(Fs)}}} = ${fmt(sig(rr, 3))}$ m.`], data: { ask: "r", q1, q2, F: Fs } });
    }
    return numP({ q: `Two point charges, ${q1} μC and ${q2} μC, are ${useCm ? `${rcm} cm` : `${fmt(rm)} m`} apart. What is the size of the electric force between them? Use $k = 8.99 \\times 10^{9}$ N·m²/C². Give 3 significant figures.`, value: sig(F, 3), unit: "N", tol: sigTol(F, 3),
      hints: ["Convert μC to C" + (useCm ? " and cm to m." : "."), "$F = k|q_1q_2|/r^{2}$."], steps: [useCm ? `$r = ${fmt(rm)}$ m.` : null, `$F = \\dfrac{8.99 \\times 10^{9} \\times ${Math.abs(q1)} \\times 10^{-6} \\times ${Math.abs(q2)} \\times 10^{-6}}{${fmt(rm)}^{2}} = ${fmt(sig(F, 3))}$ N.`, `The charges ${nature}.`].filter(Boolean), data: { ask: "F", q1, q2, r: rm } });
  },
};
const MEDIA = [["air", 1.0], ["water", 1.33], ["glass", 1.5], ["acrylic", 1.49], ["diamond", 2.42], ["ice", 1.31]];
G["sp.snell"] = {
  lesson: "**Refraction** is the bending of light as it passes from one material into another, because its speed changes. The **index of refraction** is $n = c/v$ (air ≈ 1.00, water 1.33, glass about 1.50, diamond 2.42).\n\n**Snell's law**: $n_1\\sin\\theta_1 = n_2\\sin\\theta_2$, with angles measured from the **normal** (the line perpendicular to the surface).\n\nGoing into a higher-$n$ material, light bends **toward** the normal. Going into a lower-$n$ material it bends away, and beyond the **critical angle** $\\theta_c = \\sin^{-1}(n_2/n_1)$ all the light reflects back (total internal reflection).",
  gen(r, level) {
    if (level === 5 && r.chance(0.6)) {
      const [m1, n1] = r.pick(MEDIA.slice(1)), [m2, n2] = n1 > 1.4 && r.chance(0.4) ? MEDIA[1] : MEDIA[0];
      if (n2 >= n1) return G["sp.snell"].gen(r, 4);
      const tc = rad2deg(Math.asin(n2 / n1));
      return numP({ q: `What is the critical angle for light going from ${m1} ($n = ${n1}$) into ${m2} ($n = ${n2}$)? Round to 0.1°.`, value: r1(tc), unit: "°", tol: 0.1, hints: ["At the critical angle the refracted ray travels along the surface (90°).", "$\\sin\\theta_c = n_2/n_1$."], steps: [`$\\theta_c = \\sin^{-1}(${n2}/${n1}) = ${fmt(r1(tc))}^{\\circ}$.`], data: { ask: "crit", n1, n2 } });
    }
    let [m1, n1] = MEDIA[0], [m2, n2] = r.pick(MEDIA.slice(1));
    if (level >= 4 && r.chance(0.5)) [m1, n1, m2, n2] = [m2, n2, m1, n1];
    let th1;
    for (let t = 0; t < 50; t++) { th1 = r.int(1, 16) * 5; if ((n1 * Math.sin(deg(th1))) / n2 < 0.98) break; }
    const th2 = rad2deg(Math.asin((n1 * Math.sin(deg(th1))) / n2));
    return numP({ q: `Light travels from ${m1} ($n = ${n1.toFixed(2)}$) into ${m2} ($n = ${n2.toFixed(2)}$), hitting the surface at ${th1}° from the normal. What is the angle of refraction? Round to 0.1°.`, value: r1(th2), unit: "°", tol: 0.1,
      hints: ["$n_1\\sin\\theta_1 = n_2\\sin\\theta_2$.", `$\\sin\\theta_2 = ${n1.toFixed(2)}\\sin ${th1}^{\\circ} / ${n2.toFixed(2)}$.`], steps: [`$\\sin\\theta_2 = \\dfrac{${n1.toFixed(2)} \\sin ${th1}^{\\circ}}{${n2.toFixed(2)}} = ${fmt(roundTo((n1 * Math.sin(deg(th1))) / n2, 4))}$.`, `$\\theta_2 = ${fmt(r1(th2))}^{\\circ}$ (${n2 > n1 ? "toward" : "away from"} the normal).`], data: { ask: "theta2", n1, n2, th1 } });
  },
};
G["sp.lens"] = {
  lesson: "The **thin lens equation** relates focal length $f$, object distance $d_o$ and image distance $d_i$: $\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$.\n\nSign convention used here: converging (convex) lenses have $f > 0$, diverging (concave) lenses $f < 0$. A positive $d_i$ means a **real** image on the far side of the lens (it can be projected); a negative $d_i$ means a **virtual** image on the same side as the object.\n\n**Magnification** $M = -\\dfrac{d_i}{d_o}$: negative $M$ means the image is inverted; $|M| > 1$ means enlarged.",
  gen(r, level) {
    const div = level === 5 && r.chance(0.5);
    const f = (div ? -1 : 1) * r.pick([5, 8, 10, 12, 15, 20, 25]);
    let d_o;
    do d_o = r.int(2, 30) * (level <= 2 ? 5 : 1) / (level <= 2 ? 1 : 1); while (d_o === f || Math.abs(d_o - f) < 1);
    const di = 1 / (1 / f - 1 / d_o), Mg = -di / d_o;
    const ask = L(level, ["di", "M", "nature", "f", "di"]);
    if (ask === "f") { const dI = r1(di); const ff = 1 / (1 / d_o + 1 / dI); return numP({ q: `An object ${d_o} cm from a lens forms an image at $d_i = ${fmt(dI)}$ cm (positive = real image on the far side). What is the focal length? Round to 0.1 cm.`, value: r1(ff), unit: "cm", tol: 0.1, hints: ["$\\dfrac{1}{f} = \\dfrac{1}{d_o} + \\dfrac{1}{d_i}$.", "Add the reciprocals, then flip."], steps: [`$\\dfrac{1}{f} = \\dfrac{1}{${d_o}} + \\dfrac{1}{${fmt(dI)}}$.`, `$f = ${fmt(r1(ff))}$ cm.`], data: { ask, d_o, di: dI } }); }
    if (ask === "nature") {
      const real = di > 0;
      const lab = real ? (Math.abs(Mg) > 1 ? "real, inverted, enlarged" : "real, inverted, reduced") : "virtual, upright, enlarged";
      return mc(r, { q: `An object is ${d_o} cm from a converging lens with focal length ${f} cm. Describe the image.`, correct: lab, wrongs: ["real, inverted, enlarged", "real, inverted, reduced", "virtual, upright, enlarged", "virtual, upright, reduced"], n: 4,
        hints: ["Find $d_i$ with the lens equation.", "Positive $d_i$ = real and inverted; then compare $|d_i|$ with $d_o$ for size."], steps: [`$d_i = ${fmt(r1(di))}$ cm, $M = ${fmt(r2(Mg))}$.`, `So the image is **${lab}**.`], data: { ask, f, d_o } });
    }
    if (ask === "M") return numP({ q: `An object is ${d_o} cm from a converging lens of focal length ${f} cm. What is the magnification? Round to 0.01 (negative = inverted).`, value: r2(Mg), tol: 0.01, hints: ["First find $d_i$.", "$M = -d_i/d_o$."], steps: [`$d_i = \\dfrac{1}{1/${f} - 1/${d_o}} = ${fmt(roundTo(di, 3))}$ cm.`, `$M = -\\dfrac{${fmt(roundTo(di, 3))}}{${d_o}} = ${fmt(r2(Mg))}$.`], data: { ask, f, d_o } });
    return numP({ q: `An object is ${d_o} cm from a ${div ? "diverging" : "converging"} lens with focal length ${f} cm. Where is the image? Give $d_i$ in cm, rounded to 0.1 (negative = virtual, same side as the object).`, value: r1(di), unit: "cm", tol: 0.1, prompt: "d_i =", hints: ["$\\dfrac{1}{d_i} = \\dfrac{1}{f} - \\dfrac{1}{d_o}$.", div ? "For a diverging lens, f is negative." : "Subtract the fractions, then flip."], steps: [`$\\dfrac{1}{d_i} = \\dfrac{1}{${f}} - \\dfrac{1}{${d_o}}$.`, `$d_i = ${fmt(r1(di))}$ cm (${di > 0 ? "real" : "virtual"} image).`], data: { ask, f, d_o } });
  },
};
G["sp.photon"] = {
  lesson: "Light comes in packets of energy called **photons**. A photon's energy depends only on its frequency: $E = hf$, with Planck's constant $h = 6.63 \\times 10^{-34}$ J·s.\n\nUsing $c = f\\lambda$, this can also be written $E = \\dfrac{hc}{\\lambda}$ with $c = 3.00 \\times 10^{8}$ m/s. Shorter wavelength → higher frequency → more energetic photons. That is why ultraviolet can damage skin while radio waves cannot.\n\nVisible photons carry roughly $3$–$5 \\times 10^{-19}$ J each.",
  gen(r, level) {
    if (level <= 2) {
      const f = r.int(10, 99) / 10 + (level === 2 ? r.int(0, 20) : 0);
      const E = 0.663 * f; // ×10^-19 J when f in ×10^14 Hz
      return numP({ q: `A photon has frequency $${fmt(f)} \\times 10^{14}$ Hz. Using $h = 6.63 \\times 10^{-34}$ J·s, find its energy. Give the number in front of $\\times 10^{-19}$ J, to 2 decimal places.`, value: r2(E), unit: "× 10⁻¹⁹ J", tol: 0.01, prompt: "E = ",
        hints: ["$E = hf$.", "$6.63 \\times 10^{-34} \\times 10^{14} = 6.63 \\times 10^{-20} = 0.663 \\times 10^{-19}$."], steps: [`$E = 6.63 \\times 10^{-34} \\times ${fmt(f)} \\times 10^{14} = ${fmt(r2(E))} \\times 10^{-19}$ J.`], data: { ask: "Ef", f } });
    }
    const lam = r.int(20, 80) * 10, E = 1989 / lam; // ×10^-19 J
    if (level === 5 && r.chance(0.5)) {
      const Es = r2(E), lam2 = 1989 / Es;
      return numP({ q: `A photon has energy $${fmt(Es)} \\times 10^{-19}$ J. Using $h = 6.63 \\times 10^{-34}$ J·s and $c = 3.00 \\times 10^{8}$ m/s, find its wavelength in nm. Round to the nearest nm.`, value: Math.round(lam2), unit: "nm", tol: 1, hints: ["$\\lambda = hc/E$.", "$hc = 1.989 \\times 10^{-25}$ J·m."], steps: [`$\\lambda = \\dfrac{1.989 \\times 10^{-25}}{${fmt(Es)} \\times 10^{-19}} = ${fmt(roundTo(lam2, 2))} \\times 10^{-9}$ m ≈ ${Math.round(lam2)} nm.`], data: { ask: "lam", E: Es } });
    }
    return numP({ q: `What is the energy of a photon of wavelength ${lam} nm? Use $h = 6.63 \\times 10^{-34}$ J·s and $c = 3.00 \\times 10^{8}$ m/s. Give the number in front of $\\times 10^{-19}$ J, to 2 decimal places.`, value: r2(E), unit: "× 10⁻¹⁹ J", tol: 0.01, prompt: "E = ",
      hints: ["$E = hc/\\lambda$; convert nm to m.", "$hc = 6.63 \\times 10^{-34} \\times 3.00 \\times 10^{8} = 1.989 \\times 10^{-25}$ J·m."], steps: [`$E = \\dfrac{1.989 \\times 10^{-25}}{${lam} \\times 10^{-9}} = ${fmt(r2(E))} \\times 10^{-19}$ J.`], data: { ask: "Elam", lam } });
  },
};

/* ========================================================= measurement & data */
const ACCEPTED = [["the acceleration due to gravity", 9.8, "m/s²"], ["the density of water", 1.0, "g/mL"], ["the boiling point of water", 100, "°C"], ["the speed of sound in air", 343, "m/s"],
  ["the density of aluminium", 2.7, "g/cm³"], ["the mass of a standard weight", 50, "g"], ["the length of a metre stick", 100, "cm"]];
G["sp.percentError"] = {
  lesson: "**Percent error** compares a measured (experimental) value with the accepted (true) value:\n\n$\\%\\,\\text{error} = \\dfrac{|\\text{measured} - \\text{accepted}|}{\\text{accepted}} \\times 100\\%$\n\nA small percent error means the measurement was **accurate**. Repeated measurements that agree closely are **precise**, even if they are all wrong in the same way (a systematic error, such as a badly zeroed balance).",
  gen(r, level) {
    const [what, acc, unit] = r.pick(ACCEPTED);
    const dp = level <= 3 ? 1 : 2;
    let meas, pe;
    do { const step = acc >= 50 ? (level <= 2 ? 1 : 0.5) : acc >= 5 ? 0.01 * (level <= 2 ? 10 : 1) : 0.01; meas = roundTo(acc + r.sign() * r.int(1, 15) * step, 4); pe = (Math.abs(meas - acc) / acc) * 100; } while (pe === 0 || pe > 30);
    return numP({ q: `A student measures ${what} as ${fmt(meas)} ${unit}. The accepted value is ${fmt(acc)} ${unit}. What is the percent error? Round to ${dp === 1 ? "one decimal place" : "two decimal places"}.`, value: roundTo(pe, dp), unit: "%", tol: tolFor(dp),
      hints: ["Find the size of the difference between measured and accepted.", "Divide by the accepted value and multiply by 100."], steps: [`Difference: $|${fmt(meas)} - ${fmt(acc)}| = ${fmt(roundTo(Math.abs(meas - acc), 4))}$.`, `$\\dfrac{${fmt(roundTo(Math.abs(meas - acc), 4))}}{${fmt(acc)}} \\times 100 = ${fmt(roundTo(pe, dp))}\\%$.`], data: { meas, acc } });
  },
};
// count significant figures in a written number string
export function countSig(str) {
  let s = str.replace(/\s*×\s*10\^\{?-?\d+\}?/, "").replace(/^-/, "");
  const hasDot = s.includes(".");
  let digits = s.replace(".", "");
  digits = digits.replace(/^0+/, "");
  if (!hasDot) digits = digits.replace(/0+$/, "");
  return digits.length;
}
function sigNumber(r, level) {
  const kind = r.pick(L(level, [["int"], ["int", "lead"], ["int", "lead", "trail"], ["lead", "trail", "sci"], ["lead", "trail", "sci", "captive"]]));
  const nd = r.int(2, L(level, [3, 4, 4, 5, 5]));
  const body = [r.int(1, 9)];
  for (let i = 1; i < nd; i++) body.push(kind === "captive" && i < nd - 1 ? (r.chance(0.6) ? 0 : r.int(1, 9)) : r.int(0, 9));
  if (body[body.length - 1] === 0 && kind !== "trail") body[body.length - 1] = r.int(1, 9);
  const d = body.join("");
  if (kind === "int" || kind === "captive") return d;
  if (kind === "lead") return "0." + "0".repeat(r.int(0, 3)) + d;
  if (kind === "trail") { const cut = r.int(1, d.length - 1); return d.slice(0, cut) + "." + d.slice(cut) + "0".repeat(r.int(1, 2)); }
  return `${d[0]}.${d.slice(1)}${r.chance(0.4) ? "0" : ""} × 10^{${r.sign() * r.int(2, 8)}}`;
}
G["sp.sigfigs"] = {
  lesson: (p = {}) => (p.mode === "round"
    ? "To **round to n significant figures**, start counting at the first non-zero digit, keep n digits, and look at the next digit: 5 or more rounds up, less than 5 rounds down.\n\n0.004 862 to 2 s.f. → 0.0049. 73 451 to 3 s.f. → 73 500 (the placeholder zeros keep the size of the number).\n\nIn calculations, multiply/divide results keep the **fewest significant figures** of the inputs; add/subtract results keep the fewest **decimal places**."
    : "**Significant figures** (s.f.) are the digits in a measurement that carry real information.\n\nRules: (1) All non-zero digits count. (2) Zeros **between** non-zero digits count (4005 has 4). (3) **Leading** zeros never count (0.0032 has 2). (4) **Trailing** zeros count only if there is a decimal point (2.50 has 3; 12.000 has 5). In this practice, whole numbers are written so that their last digit is non-zero.\n\nIn scientific notation, every digit of the number in front counts: $3.20 \\times 10^{4}$ has 3."),
  gen(r, level, p = {}) {
    if (p.mode === "round") {
      for (let t = 0; t < 100; t++) {
        const n = r.int(1, L(level, [2, 3, 3, 4, 4]));
        const e = r.int(L(level, [0, -2, -3, -4, -5]), L(level, [3, 4, 4, 5, 5]));
        const x = roundTo(r.int(10000, 99999) * 10 ** (e - 4), 10);
        const y = sig(x, n);
        const lastDigit = Math.round(Math.abs(y) / 10 ** (Math.floor(Math.log10(Math.abs(y))) - n + 1)) % 10;
        if (lastDigit === 0 || y === sig(x, n + 1)) continue;
        return numP({ q: `Round ${fmt(x)} to **${n}** significant figure${n === 1 ? "" : "s"}.`, value: y, tol: 1e-9 * Math.max(1, Math.abs(y)),
          hints: ["Start counting at the first non-zero digit.", `Keep ${n} digit${n === 1 ? "" : "s"} and look at the next one to decide whether to round up.`], steps: [`The first ${n} significant digit${n === 1 ? "" : "s"} of ${fmt(x)}, rounded: **${fmt(y)}**.`], data: { mode: "round", x, n } });
      }
    }
    const s = sigNumber(r, level), k = countSig(s);
    return numP({ q: `How many significant figures are in ${s.includes("×") ? m(s.replace("×", "\\times")) : s}?`, value: k,
      hints: ["Leading zeros never count; zeros between non-zero digits always count.", "Trailing zeros count only when there is a decimal point."], steps: [`Applying the rules to ${s.includes("×") ? m(s.replace("×", "\\times")) : s}: **${k}** significant figures.`], data: { mode: "count", s } });
  },
};
const PREFIX = { G: 9, M: 6, k: 3, "": 0, c: -2, m: -3, "μ": -6, n: -9 };
const PREFIX_NAME = { G: "giga", M: "mega", k: "kilo", "": "", c: "centi", m: "milli", "μ": "micro", n: "nano" };
G["sp.siPrefix"] = {
  lesson: "Scientists use the **SI (metric) system**. Base units include the metre (m), gram (g, with the kilogram as the official base), litre (L) and second (s). **Prefixes** scale them by powers of ten:\n\ngiga (G) $10^{9}$, mega (M) $10^{6}$, kilo (k) $10^{3}$, centi (c) $10^{-2}$, milli (m) $10^{-3}$, micro (μ) $10^{-6}$, nano (n) $10^{-9}$.\n\nTo convert, find how many powers of ten separate the prefixes. Going to a **smaller** unit gives a **bigger** number: 2.5 km = 2500 m. Going to a larger unit gives a smaller number: 350 mg = 0.35 g.",
  gen(r, level) {
    const sets = L(level, [{ base: ["m"], pre: ["", "c", "m"] }, { base: ["m", "g", "L"], pre: ["k", "", "c", "m"] }, { base: ["m", "g", "L"], pre: ["k", "", "m", "μ"] }, { base: ["m", "g", "s", "Hz", "W"], pre: ["G", "M", "k", "", "m", "μ", "n"] }, { base: ["m", "g", "s", "Hz", "W", "L"], pre: ["G", "M", "k", "", "c", "m", "μ", "n"] }]);
    const base = r.pick(sets.base);
    let p1, p2;
    for (let t = 0; t < 50; t++) {
      p1 = r.pick(sets.pre); p2 = r.pick(sets.pre);
      if (p1 === p2) continue;
      if (base === "L" && !["k", "", "m", "c", "μ"].includes(p1 + "") ) continue;
      if (base === "L" && (p1 === "k" || p2 === "k" || p1 === "c" || p2 === "c") && level < 5) continue;
      if (Math.abs(PREFIX[p1] - PREFIX[p2]) <= L(level, [3, 3, 6, 9, 12])) break;
    }
    const digits = r.int(1, 999) * (level >= 3 ? 1 : 1), dec = r.int(0, level >= 3 ? 2 : 1);
    const v = Number((digits / 10 ** dec).toFixed(dec));
    const shift = PREFIX[p1] - PREFIX[p2];
    const ans = Number(`${v}e${shift}`);
    const u1 = p1 + base, u2 = p2 + base;
    return numP({ q: `Convert ${fmt(v)} ${u1} to ${u2}.`, value: Number(ans.toPrecision(12)), unit: u2, tol: Math.abs(ans) * 1e-9,
      hints: [`${PREFIX_NAME[p1] || "(no prefix)"} = $10^{${PREFIX[p1]}}$, ${PREFIX_NAME[p2] || "(no prefix)"} = $10^{${PREFIX[p2]}}$.`, shift > 0 ? `You are going to a smaller unit, so multiply by $10^{${shift}}$.` : `You are going to a larger unit, so divide by $10^{${-shift}}$.`],
      steps: [`$1\\text{ ${u1}} = 10^{${shift}}\\text{ ${u2}}$.`, `$${fmt(v)} \\times 10^{${shift}} = ${fmt(ans)}$ ${u2}.`], data: { v, p1, p2, base } });
  },
};
G["sp.tempConvert"] = {
  lesson: "Three temperature scales are common in science.\n\n**Celsius** (°C): water freezes at 0 °C and boils at 100 °C. **Fahrenheit** (°F): water freezes at 32 °F and boils at 212 °F. **Kelvin** (K): starts at absolute zero, the coldest possible temperature; a change of 1 K equals a change of 1 °C.\n\n$F = \\tfrac{9}{5}C + 32$, $C = \\tfrac{5}{9}(F - 32)$, and $K = C + 273$ (more precisely 273.15; use 273 here).",
  gen(r, level) {
    const kind = r.pick(L(level, [["CF"], ["CF", "FC"], ["CK", "KC", "CF", "FC"], ["CK", "KC", "FC"], ["FK", "KF", "FC"]]));
    const C = r.int(-8, 24) * 5, F = (9 / 5) * C + 32, K = C + 273;
    const map = { CF: [C, "°C", F, "°F", `$F = \\tfrac{9}{5}(${C}) + 32 = ${F}$`], FC: [F, "°F", C, "°C", `$C = \\tfrac{5}{9}(${F} - 32) = ${C}$`], CK: [C, "°C", K, "K", `$K = ${C} + 273 = ${K}$`],
      KC: [K, "K", C, "°C", `$C = ${K} - 273 = ${C}$`], FK: [F, "°F", K, "K", `$C = \\tfrac{5}{9}(${F} - 32) = ${C}$, then $K = ${C} + 273 = ${K}$`], KF: [K, "K", F, "°F", `$C = ${K} - 273 = ${C}$, then $F = \\tfrac{9}{5}(${C}) + 32 = ${F}$`] };
    const [v1, u1, v2, u2, st] = map[kind];
    return numP({ q: `Convert ${v1} ${u1} to ${u2}.${kind.includes("K") ? " Use K = °C + 273." : ""}`, value: v2, unit: u2,
      hints: [kind.includes("K") ? "Kelvin and Celsius differ by 273." : "$F = \\tfrac{9}{5}C + 32$.", kind[0] === "F" || kind[1] === "F" ? "Remember to add or subtract 32 at the right moment." : "Add 273 to go from °C to K; subtract to go back."],
      steps: [st + ".", `So ${v1} ${u1} = **${v2} ${u2}**.`], data: { kind, C } });
  },
};

export const GENERATORS = G;

/* ================================================================ SKILLS */
const S = (id, name, grade, category, topic, std, gen, params = {}, keywords) => ({ id, name, grade, category, topic, std, gen, params, ...(keywords ? { keywords } : {}) });
const B = (topic) => ({ topic });

export const SKILLS = [
  /* ---------- Pre-K ---------- */
  S("sp-pk-senses", "My five senses", "prek", "physical", "Senses & observing", "PK-SCI", "sp.bank", B("senses"), ["see", "hear", "smell", "taste", "touch"]),
  S("sp-pk-observe", "Describe what you observe", "prek", "physical", "Senses & observing", "PK-SCI", "sp.bank", B("observe"), ["big", "small", "soft", "hard"]),
  S("sp-pk-sinkfloat", "Sink or float?", "prek", "physical", "Properties of materials", "PK-SCI", "sp.bank", B("sinkfloat0")),
  S("sp-pk-pushpull", "Push or pull?", "prek", "physical", "Forces & motion", "K-PS2-1", "sp.bank", B("pushpull0")),
  S("sp-pk-hotcold", "Hot or cold?", "prek", "physical", "Heat", "PK-SCI", "sp.bank", B("hotcold")),
  S("sp-pk-sounds", "Loud and quiet sounds", "prek", "physical", "Sound", "PK-SCI", "sp.bank", B("sound0")),
  S("sp-pk-safety", "Staying safe while exploring", "prek", "method", "Safety", "PK-SCI", "sp.bank", B("safety0")),
  /* ---------- Kindergarten ---------- */
  S("sp-k-materials", "What is it made of?", "k", "physical", "Properties of materials", "K-PS1", "sp.bank", B("materials0"), ["wood", "metal", "plastic", "glass"]),
  S("sp-k-sort-props", "Sort objects by property", "k", "physical", "Properties of materials", "K-PS1", "sp.sortProps", { set: "k" }, ["magnet", "float", "soft", "hard"]),
  S("sp-k-motion", "Bigger pushes, faster motion", "k", "physical", "Forces & motion", "K-PS2-1", "sp.bank", B("motion0")),
  S("sp-k-sunlight", "Sunlight warms the Earth", "k", "physical", "Heat", "K-PS3-1", "sp.bank", B("sunlight")),
  S("sp-k-shade", "Design a shade", "k", "method", "Engineering design", "K-PS3-2", "sp.bank", B("shade")),
  S("sp-k-magnets", "What do magnets attract?", "k", "physical", "Magnets", "K-PS2", "sp.bank", B("magnets0")),
  S("sp-k-compare", "Compare: heavier, longer, more", "k", "method", "Measurement & data", "K-MD", "sp.bank", B("compare0")),
  S("sp-k-tools", "Science tools", "k", "method", "Measurement & data", "K-SCI", "sp.bank", B("tools"), ["ruler", "thermometer", "magnifying glass"]),
  /* ---------- Grade 1 ---------- */
  S("sp-1-vibration", "Sound comes from vibrations", "1", "physical", "Sound", "1-PS4-1", "sp.bank", B("sound1")),
  S("sp-1-light", "We need light to see", "1", "physical", "Light", "1-PS4-2", "sp.bank", B("light1")),
  S("sp-1-transparency", "Transparent, translucent, opaque", "1", "physical", "Light", "1-PS4-3", "sp.bank", B("transparency")),
  S("sp-1-shadows", "Shadows", "1", "physical", "Light", "1-PS4-3", "sp.bank", B("shadow1")),
  S("sp-1-sort-props", "Sort materials by property", "1", "physical", "Properties of materials", "2-PS1-1", "sp.sortProps", { set: "1" }),
  S("sp-1-ruler", "Measure length with a ruler", "1", "method", "Measurement & data", "1.MD.A.2", "sp.ruler"),
  /* ---------- Grade 2 ---------- */
  S("sp-2-states", "Solids, liquids and gases", "2", "physical", "States of matter", "2-PS1-1", "sp.bank", B("states2")),
  S("sp-2-states-particles", "Particle pictures of matter", "2", "physical", "States of matter", "2-PS1-1", "sp.statesPic"),
  S("sp-2-props-use", "Best material for the job", "2", "physical", "Properties of materials", "2-PS1-2", "sp.bank", B("propsUse")),
  S("sp-2-heat-change", "Heating and cooling: reversible?", "2", "physical", "Changes of matter", "2-PS1-4", "sp.bank", B("heatChange")),
  S("sp-2-sort-props", "Sort materials: conduct, absorb, waterproof", "2", "physical", "Properties of materials", "2-PS1-1", "sp.sortProps", { set: "2" }),
  S("sp-2-thermometer", "Read a thermometer", "2", "method", "Measurement & data", "2-PS1", "sp.thermoRead"),
  S("sp-2-method-order", "Steps of a science investigation", "2", "method", "Scientific method", "K-2-ETS1", "sp.methodOrder", { kind: "method" }),
  /* ---------- Grade 3 ---------- */
  S("sp-3-balanced", "Balanced and unbalanced forces", "3", "physical", "Forces & motion", "3-PS2-1", "sp.netForce", { mode: "simple" }),
  S("sp-3-magnet-poles", "Magnetic poles: attract or repel", "3", "physical", "Magnets", "3-PS2-3", "sp.bank", B("magnets3")),
  S("sp-3-motion-patterns", "Patterns of motion", "3", "physical", "Forces & motion", "3-PS2-2", "sp.bank", B("motionPattern"), ["pendulum"]),
  S("sp-3-static", "Static electricity", "3", "physical", "Electricity & magnetism", "3-PS2-3", "sp.bank", B("static")),
  S("sp-3-gravity", "Gravity pulls down", "3", "physical", "Forces & motion", "3-PS2-1", "sp.bank", B("gravity3")),
  S("sp-3-friction", "Friction", "3", "physical", "Forces & motion", "3-PS2-1", "sp.bank", B("friction")),
  S("sp-3-data-table", "Read a data table", "3", "method", "Measurement & data", "3-5-ETS1-3", "sp.dataTable", { mode: "table" }),
  S("sp-3-design-order", "Engineering design steps", "3", "method", "Engineering design", "3-5-ETS1-1", "sp.methodOrder", { kind: "design" }),
  /* ---------- Grade 4 ---------- */
  S("sp-4-energy-forms", "Forms of energy", "4", "physical", "Energy", "4-PS3-2", "sp.bank", B("energyForms")),
  S("sp-4-energy-speed", "Speed, energy and collisions", "4", "physical", "Energy", "4-PS3-1", "sp.bank", B("energySpeed")),
  S("sp-4-energy-transform", "Energy transformations", "4", "physical", "Energy", "4-PS3-4", "sp.bank", B("energyTransform")),
  S("sp-4-circuits", "Circuits, conductors and insulators", "4", "physical", "Electricity & magnetism", "4-PS3-2", "sp.bank", B("circuits4")),
  S("sp-4-heat-conduct", "Thermal conductors and insulators", "4", "physical", "Heat", "4-PS3-2", "sp.bank", B("heatConduct")),
  S("sp-4-wave-parts", "Wavelength and amplitude", "4", "physical", "Waves", "4-PS4-1", "sp.waveRead"),
  S("sp-4-light-eye", "How we see: reflected light", "4", "physical", "Light", "4-PS4-2", "sp.bank", B("lightEye")),
  S("sp-4-fair-test", "Variables in a fair test", "4", "method", "Scientific method", "3-5-ETS1-3", "sp.variables"),
  /* ---------- Grade 5 ---------- */
  S("sp-5-particles", "Matter is made of particles", "5", "physical", "Structure of matter", "5-PS1-1", "sp.bank", B("particles")),
  S("sp-5-conserve-mass", "Conservation of mass", "5", "physical", "Changes of matter", "5-PS1-2", "sp.conserveMass"),
  S("sp-5-identify", "Identify materials by properties", "5", "physical", "Properties of materials", "5-PS1-3", "sp.bank", B("identifyProps")),
  S("sp-5-mixtures", "Mixtures and solutions", "5", "physical", "Mixtures & solutions", "5-PS1-4", "sp.bank", B("mixtures")),
  S("sp-5-chem-phys", "Physical or chemical change?", "5", "physical", "Changes of matter", "5-PS1-4", "sp.bank", B("chemPhys5")),
  S("sp-5-gravity", "Gravity and weight", "5", "physical", "Forces & motion", "5-PS2-1", "sp.bank", B("gravity5")),
  S("sp-5-speed", "Calculate speed", "5", "physics", "Motion", "5-PS2", "sp.speed", { solve: "v" }),
  S("sp-5-method-order", "The scientific method", "5", "method", "Scientific method", "3-5-ETS1", "sp.methodOrder", { kind: "method" }),
  S("sp-5-graph", "Read a line graph", "5", "method", "Measurement & data", "5.MD", "sp.dataTable", { mode: "graph" }),
  /* ---------- Grade 6 ---------- */
  S("sp-6-state-temp", "State of matter at a temperature", "6", "chemistry", "States of matter", "MS-PS1-4", "sp.stateAtTemp", {}, ["melting point", "boiling point"]),
  S("sp-6-heat-transfer", "Conduction, convection, radiation", "6", "physical", "Heat", "MS-PS3-3", "sp.bank", B("heatTransfer")),
  S("sp-6-thermal-energy", "Temperature and thermal energy", "6", "physical", "Heat", "MS-PS3-4", "sp.bank", B("thermal")),
  S("sp-6-density", "Calculate density", "6", "physics", "Density", "MS-PS1", "sp.density", { mode: "calc" }),
  S("sp-6-speed", "Speed, distance and time", "6", "physics", "Motion", "MS-PS2", "sp.speed", { solve: "any" }),
  S("sp-6-weight", "Mass and weight (W = mg)", "6", "physics", "Forces & gravity", "MS-PS2-4", "sp.weight", { mode: "earth" }),
  S("sp-6-variables", "Independent, dependent and controlled variables", "6", "method", "Scientific method", "MS-ETS1", "sp.variables"),
  S("sp-6-metric", "Metric units and prefixes", "6", "method", "Measurement & data", "6.RP.A.3d", "sp.siPrefix"),
  S("sp-6-temp-convert", "Convert temperature scales", "6", "method", "Measurement & data", "MS-PS3", "sp.tempConvert"),
  /* ---------- Grade 7 ---------- */
  S("sp-7-classify-matter", "Elements, compounds and mixtures", "7", "chemistry", "Structure of matter", "MS-PS1-1", "sp.bank", B("classifyMatter")),
  S("sp-7-reaction-evidence", "Evidence of chemical reactions", "7", "chemistry", "Chemical reactions", "MS-PS1-2", "sp.bank", B("rxnEvidence")),
  S("sp-7-symbols", "Element names and symbols", "7", "chemistry", "Periodic table", "MS-PS1-1", "sp.ptable", { modes: ["sym2name", "name2sym"] }),
  S("sp-7-sink-float", "Density: sink or float?", "7", "physics", "Density", "MS-PS1", "sp.density", { mode: "float" }),
  S("sp-7-pressure", "Pressure = force ÷ area", "7", "physics", "Forces & pressure", "MS-PS2", "sp.pressure", { mode: "solid" }),
  S("sp-7-work", "Work = force × distance", "7", "physics", "Work & energy", "MS-PS3", "sp.work", { mode: "work" }),
  S("sp-7-ke-pe", "Kinetic and potential energy", "7", "physics", "Work & energy", "MS-PS3-1", "sp.energy", { mode: "both" }),
  S("sp-7-lab-safety", "Lab safety rules", "7", "method", "Safety", "MS-SCI", "sp.bank", B("safety7")),
  S("sp-7-design", "Criteria, constraints and prototypes", "7", "method", "Engineering design", "MS-ETS1-1", "sp.bank", B("design7")),
  /* ---------- Grade 8 ---------- */
  S("sp-8-newton-laws", "Newton's three laws", "8", "physics", "Forces & motion", "MS-PS2-1", "sp.bank", B("newton")),
  S("sp-8-f-ma", "F = ma", "8", "physics", "Forces & motion", "MS-PS2-2", "sp.newton2"),
  S("sp-8-net-force", "Net force", "8", "physics", "Forces & motion", "MS-PS2-2", "sp.netForce", { mode: "full" }),
  S("sp-8-accel", "Acceleration", "8", "physics", "Motion", "MS-PS2-2", "sp.accel"),
  S("sp-8-wave-eq", "Wave speed, frequency, wavelength", "8", "physics", "Waves", "MS-PS4-1", "sp.wave"),
  S("sp-8-em-spectrum", "The electromagnetic spectrum", "8", "physics", "Waves", "MS-PS4-2", "sp.emOrder"),
  S("sp-8-atom-parts", "Protons, neutrons and electrons", "8", "chemistry", "Atoms", "MS-PS1-1", "sp.atom", { mode: "basic" }),
  S("sp-8-machines", "Simple machines and mechanical advantage", "8", "physics", "Work & energy", "MS-PS3", "sp.machine"),
  S("sp-8-percent-error", "Percent error", "8", "method", "Measurement & data", "MS-SCI", "sp.percentError"),
  /* ---------- Grade 9 ---------- */
  S("sp-9-momentum", "Momentum (p = mv)", "9", "physics", "Momentum", "HS-PS2-2", "sp.momentum", { mode: "p" }),
  S("sp-9-ohm", "Ohm's law", "9", "physics", "Electricity", "HS-PS3", "sp.ohm"),
  S("sp-9-elec-power", "Electrical power and energy", "9", "physics", "Electricity", "HS-PS3-3", "sp.elecPower"),
  S("sp-9-energy-cons", "Conservation of mechanical energy", "9", "physics", "Work & energy", "HS-PS3-1", "sp.energy", { mode: "cons" }),
  S("sp-9-power", "Work and power", "9", "physics", "Work & energy", "HS-PS3", "sp.work", { mode: "power" }),
  S("sp-9-ptable", "Groups, periods and families", "9", "chemistry", "Periodic table", "HS-PS1-1", "sp.ptable", { modes: ["group", "period", "metal", "family"] }),
  S("sp-9-valence", "Valence electrons", "9", "chemistry", "Periodic table", "HS-PS1-1", "sp.ptable", { modes: ["valence"] }),
  S("sp-9-isotopes", "Isotopes", "9", "chemistry", "Atoms", "HS-PS1-8", "sp.atom", { mode: "isotope" }),
  S("sp-9-ions", "Ions and charge", "9", "chemistry", "Atoms", "HS-PS1-1", "sp.atom", { mode: "ion" }),
  S("sp-9-sigfigs", "Counting significant figures", "9", "method", "Measurement & data", "HS-SCI", "sp.sigfigs", { mode: "count" }),
  /* ---------- Grade 10 ---------- */
  S("sp-10-balance", "Balance equations: missing coefficient", "10", "chemistry", "Chemical equations", "HS-PS1-7", "sp.balance", { mode: "missing" }),
  S("sp-10-rxn-types", "Types of chemical reactions", "10", "chemistry", "Chemical reactions", "HS-PS1-2", "sp.rxnType"),
  S("sp-10-ionic-formula", "Formulas of ionic compounds", "10", "chemistry", "Bonding", "HS-PS1-2", "sp.ionicFormula"),
  S("sp-10-bond-type", "Ionic, covalent or metallic?", "10", "chemistry", "Bonding", "HS-PS1-3", "sp.bondType"),
  S("sp-10-molar-mass", "Molar mass", "10", "chemistry", "The mole", "HS-PS1-7", "sp.molarMass"),
  S("sp-10-econfig", "Electron configurations", "10", "chemistry", "Atoms", "HS-PS1-1", "sp.econfig"),
  S("sp-10-resistors", "Series and parallel resistors", "10", "physics", "Electricity", "HS-PS3", "sp.resist"),
  S("sp-10-impulse", "Impulse and collisions", "10", "physics", "Momentum", "HS-PS2-2", "sp.momentum", { mode: "impulse" }),
  S("sp-10-sigfig-round", "Round to significant figures", "10", "method", "Measurement & data", "HS-SCI", "sp.sigfigs", { mode: "round" }),
  S("sp-10-half-life", "Half-life", "10", "chemistry", "Nuclear chemistry", "HS-PS1-8", "sp.halfLife", { mode: "basic" }),
  /* ---------- Grade 11 ---------- */
  S("sp-11-balance-full", "Balance full equations", "11", "chemistry", "Chemical equations", "HS-PS1-7", "sp.balance", { mode: "list" }),
  S("sp-11-moles", "Moles, mass and particles", "11", "chemistry", "The mole", "HS-PS1-7", "sp.moles"),
  S("sp-11-stoich", "Stoichiometry", "11", "chemistry", "The mole", "HS-PS1-7", "sp.stoich", { mode: "mass" }),
  S("sp-11-percent-comp", "Percent composition", "11", "chemistry", "The mole", "HS-PS1-7", "sp.percentComp"),
  S("sp-11-molarity", "Molarity", "11", "chemistry", "Solutions", "HS-PS1", "sp.molarity", { mode: "molarity" }),
  S("sp-11-gas-laws", "Boyle's, Charles's and Gay-Lussac's laws", "11", "chemistry", "Gases", "HS-PS3", "sp.gasLaw", { law: "simple" }),
  S("sp-11-ph", "pH and pOH", "11", "chemistry", "Acids & bases", "HS-PS1", "sp.pH"),
  S("sp-11-endo-exo", "Endothermic and exothermic reactions", "11", "chemistry", "Energy in reactions", "HS-PS1-4", "sp.bank", B("endoexo")),
  S("sp-11-rates", "Reaction rates", "11", "chemistry", "Chemical reactions", "HS-PS1-5", "sp.bank", B("rates")),
  S("sp-11-hooke", "Springs and Hooke's law", "11", "physics", "Forces & energy", "HS-PS3", "sp.spring"),
  /* ---------- Grade 12 ---------- */
  S("sp-12-combined-gas", "Combined gas law", "12", "chemistry", "Gases", "HS-PS3", "sp.gasLaw", { law: "combined" }),
  S("sp-12-ideal-gas", "Ideal gas law (PV = nRT)", "12", "chemistry", "Gases", "HS-PS3", "sp.gasLaw", { law: "ideal" }),
  S("sp-12-dilution", "Dilution (M₁V₁ = M₂V₂)", "12", "chemistry", "Solutions", "HS-PS1", "sp.molarity", { mode: "dilution" }),
  S("sp-12-titration", "Acid–base titration", "12", "chemistry", "Acids & bases", "HS-PS1", "sp.titration"),
  S("sp-12-acids-bases", "Brønsted–Lowry acids and bases", "12", "chemistry", "Acids & bases", "HS-PS1", "sp.bank", B("acidsBases")),
  S("sp-12-decay", "Nuclear decay equations", "12", "chemistry", "Nuclear chemistry", "HS-PS1-8", "sp.decay"),
  S("sp-12-half-life-time", "Half-life: time and rate", "12", "chemistry", "Nuclear chemistry", "HS-PS1-8", "sp.halfLife", { mode: "time" }),
  S("sp-12-kinematics", "Kinematics equations", "12", "physics", "Motion", "HS-PS2-1", "sp.kinematics"),
  S("sp-12-circular", "Circular motion", "12", "physics", "Motion", "HS-PS2", "sp.circular"),
  S("sp-12-photon", "Photon energy", "12", "physics", "Waves & light", "HS-PS4-3", "sp.photon"),
  /* ---------- College ---------- */
  S("sp-c-projectile", "Projectile motion", "college", "physics", "Mechanics", "PHYS-101", "sp.projectile"),
  S("sp-c-coulomb", "Coulomb's law", "college", "physics", "Electricity & magnetism", "PHYS-102", "sp.coulomb"),
  S("sp-c-heat-q", "Specific heat (Q = mcΔT)", "college", "physics", "Thermodynamics", "PHYS-101", "sp.heatQ", { mode: "q" }),
  S("sp-c-calorimetry", "Calorimetry: final temperature", "college", "chemistry", "Thermochemistry", "CHEM-101", "sp.heatQ", { mode: "mix" }),
  S("sp-c-first-law", "First law of thermodynamics", "college", "physics", "Thermodynamics", "PHYS-101", "sp.thermo1"),
  S("sp-c-snell", "Refraction and Snell's law", "college", "physics", "Optics", "PHYS-102", "sp.snell"),
  S("sp-c-lens", "Thin lens equation", "college", "physics", "Optics", "PHYS-102", "sp.lens"),
  S("sp-c-fluid-pressure", "Fluid pressure (P = ρgh)", "college", "physics", "Fluids", "PHYS-101", "sp.pressure", { mode: "fluid" }),
  S("sp-c-gibbs", "Gibbs free energy", "college", "chemistry", "Thermochemistry", "CHEM-102", "sp.gibbs"),
  S("sp-c-equilibrium", "Equilibrium constant Kc", "college", "chemistry", "Equilibrium", "CHEM-102", "sp.kc"),
  S("sp-c-limiting", "Limiting reactant", "college", "chemistry", "Stoichiometry", "CHEM-101", "sp.stoich", { mode: "limiting" }),
  S("sp-c-polarity", "Bond polarity from electronegativity", "college", "chemistry", "Bonding", "CHEM-101", "sp.bondType", { polar: true }),
];
