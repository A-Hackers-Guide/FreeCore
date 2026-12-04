// Science data and formulas: constants (CODATA 2018), the periodic table,
// a molar-mass formula parser, Ohm's law, SUVAT, resistor colour codes, SI prefixes.

/* ------------------------------------------------------------- constants */
// [field, name, symbol, value (string), unit, uncertainty (string|"exact"), note?]
export const CONST_FIELDS = { universal: "Universal", em: "Electromagnetic", atomic: "Atomic & nuclear", chem: "Physico-chemical", adopted: "Adopted & astronomical", math: "Mathematical" };
export const CONSTANTS = [
  ["universal", "Speed of light in vacuum", "c", "299792458", "m s⁻¹", "exact"],
  ["universal", "Planck constant", "h", "6.62607015e-34", "J s", "exact"],
  ["universal", "Reduced Planck constant", "ħ", "1.054571817e-34", "J s", "exact", "h/2π, shown to 10 digits"],
  ["universal", "Newtonian constant of gravitation", "G", "6.67430e-11", "m³ kg⁻¹ s⁻²", "0.00015e-11"],
  ["universal", "Vacuum magnetic permeability", "μ₀", "1.25663706212e-6", "N A⁻²", "0.00000000019e-6"],
  ["universal", "Vacuum electric permittivity", "ε₀", "8.8541878128e-12", "F m⁻¹", "0.0000000013e-12"],
  ["universal", "Characteristic impedance of vacuum", "Z₀", "376.730313668", "Ω", "0.000000057"],
  ["universal", "Planck length", "lP", "1.616255e-35", "m", "0.000018e-35"],
  ["universal", "Planck mass", "mP", "2.176434e-8", "kg", "0.000024e-8"],
  ["universal", "Planck time", "tP", "5.391247e-44", "s", "0.000060e-44"],
  ["universal", "Planck temperature", "TP", "1.416784e32", "K", "0.000016e32"],
  ["em", "Elementary charge", "e", "1.602176634e-19", "C", "exact"],
  ["em", "Magnetic flux quantum", "Φ₀", "2.067833848e-15", "Wb", "exact", "h/2e, shown to 10 digits"],
  ["em", "Conductance quantum", "G₀", "7.748091729e-5", "S", "exact", "2e²/h, shown to 10 digits"],
  ["em", "Josephson constant", "KJ", "483597.8484e9", "Hz V⁻¹", "exact", "2e/h"],
  ["em", "von Klitzing constant", "RK", "25812.80745", "Ω", "exact", "h/e²"],
  ["em", "Bohr magneton", "μB", "9.2740100783e-24", "J T⁻¹", "0.0000000028e-24"],
  ["em", "Nuclear magneton", "μN", "5.0507837461e-27", "J T⁻¹", "0.0000000015e-27"],
  ["atomic", "Fine-structure constant", "α", "7.2973525693e-3", "", "0.0000000011e-3"],
  ["atomic", "Inverse fine-structure constant", "α⁻¹", "137.035999084", "", "0.000000021"],
  ["atomic", "Rydberg constant", "R∞", "10973731.568160", "m⁻¹", "0.000021"],
  ["atomic", "Bohr radius", "a₀", "5.29177210903e-11", "m", "0.00000000080e-11"],
  ["atomic", "Electron mass", "mₑ", "9.1093837015e-31", "kg", "0.0000000028e-31"],
  ["atomic", "Electron mass energy equivalent", "mₑc²", "0.51099895000", "MeV", "0.00000000015"],
  ["atomic", "Proton mass", "mₚ", "1.67262192369e-27", "kg", "0.00000000051e-27"],
  ["atomic", "Proton mass energy equivalent", "mₚc²", "938.27208816", "MeV", "0.00000029"],
  ["atomic", "Neutron mass", "mₙ", "1.67492749804e-27", "kg", "0.00000000095e-27"],
  ["atomic", "Muon mass", "m_μ", "1.883531627e-28", "kg", "0.000000042e-28"],
  ["atomic", "Proton–electron mass ratio", "mₚ/mₑ", "1836.15267343", "", "0.00000011"],
  ["atomic", "Classical electron radius", "rₑ", "2.8179403262e-15", "m", "0.0000000013e-15"],
  ["atomic", "Compton wavelength", "λC", "2.42631023867e-12", "m", "0.00000000073e-12"],
  ["atomic", "Hartree energy", "Eₕ", "4.3597447222071e-18", "J", "0.0000000000085e-18"],
  ["atomic", "Atomic mass constant (dalton)", "mᵤ", "1.66053906660e-27", "kg", "0.00000000050e-27"],
  ["chem", "Avogadro constant", "Nₐ", "6.02214076e23", "mol⁻¹", "exact"],
  ["chem", "Boltzmann constant", "k", "1.380649e-23", "J K⁻¹", "exact"],
  ["chem", "Molar gas constant", "R", "8.314462618", "J mol⁻¹ K⁻¹", "exact", "Nₐ·k, shown to 10 digits"],
  ["chem", "Faraday constant", "F", "96485.33212", "C mol⁻¹", "exact", "Nₐ·e, shown to 10 digits"],
  ["chem", "Stefan–Boltzmann constant", "σ", "5.670374419e-8", "W m⁻² K⁻⁴", "exact", "shown to 10 digits"],
  ["chem", "Electron volt", "eV", "1.602176634e-19", "J", "exact"],
  ["chem", "Molar volume of ideal gas (273.15 K, 101.325 kPa)", "Vₘ", "22.41396954e-3", "m³ mol⁻¹", "exact", "shown to 10 digits"],
  ["chem", "Loschmidt constant (273.15 K, 101.325 kPa)", "n₀", "2.686780111e25", "m⁻³", "exact", "shown to 10 digits"],
  ["chem", "Wien wavelength displacement constant", "b", "2.897771955e-3", "m K", "exact", "shown to 10 digits"],
  ["chem", "First radiation constant", "c₁", "3.741771852e-16", "W m²", "exact", "shown to 10 digits"],
  ["chem", "Second radiation constant", "c₂", "1.438776877e-2", "m K", "exact", "shown to 10 digits"],
  ["adopted", "Standard acceleration of gravity", "g₀", "9.80665", "m s⁻²", "exact"],
  ["adopted", "Standard atmosphere", "atm", "101325", "Pa", "exact"],
  ["adopted", "Caesium hyperfine frequency", "ΔνCs", "9192631770", "Hz", "exact"],
  ["adopted", "Luminous efficacy (540 THz)", "Kcd", "683", "lm W⁻¹", "exact"],
  ["adopted", "Astronomical unit", "au", "149597870700", "m", "exact", "IAU 2012"],
  ["adopted", "Light year", "ly", "9460730472580800", "m", "exact", "Julian year × c"],
  ["adopted", "Parsec", "pc", "3.0856775814913673e16", "m", "exact", "648000/π au"],
  ["adopted", "Solar mass", "M☉", "1.98847e30", "kg", "0.00007e30"],
  ["adopted", "Earth mass", "M⊕", "5.9722e24", "kg", "0.0006e24"],
  ["adopted", "Earth equatorial radius (nominal)", "R⊕", "6378137", "m", "exact", "IAU nominal / WGS 84"],
  ["adopted", "Solar radius (nominal)", "R☉", "6.957e8", "m", "exact", "IAU nominal"],
  ["math", "Pi", "π", "3.14159265358979323846", "", "exact"],
  ["math", "Tau (2π)", "τ", "6.28318530717958647693", "", "exact"],
  ["math", "Euler's number", "e", "2.71828182845904523536", "", "exact"],
  ["math", "Golden ratio", "φ", "1.61803398874989484820", "", "exact"],
  ["math", "Square root of 2", "√2", "1.41421356237309504880", "", "exact"],
  ["math", "Square root of 3", "√3", "1.73205080756887729353", "", "exact"],
  ["math", "Natural log of 2", "ln 2", "0.69314718055994530942", "", "exact"],
  ["math", "Natural log of 10", "ln 10", "2.30258509299404568402", "", "exact"],
  ["math", "Euler–Mascheroni constant", "γ", "0.57721566490153286061", "", "exact"],
  ["math", "Catalan's constant", "G", "0.91596559417721901505", "", "exact"],
  ["math", "Apéry's constant", "ζ(3)", "1.20205690315959428540", "", "exact"],
  ["math", "Feigenbaum constant", "δ", "4.66920160910299067185", "", "exact"],
].map(([field, name, sym, value, unit, unc, note]) => ({ field, name, sym, value, unit, unc, note: note || "" }));

/* ------------------------------------------------------- periodic table */
// symbol,name,standard atomic weight ([n] = mass number of the longest-lived isotope),Pauling electronegativity
const EL = `H,Hydrogen,1.008,2.20|He,Helium,4.0026,|Li,Lithium,6.94,0.98|Be,Beryllium,9.0122,1.57|B,Boron,10.81,2.04|C,Carbon,12.011,2.55|N,Nitrogen,14.007,3.04|O,Oxygen,15.999,3.44|F,Fluorine,18.998,3.98|Ne,Neon,20.180,|
Na,Sodium,22.990,0.93|Mg,Magnesium,24.305,1.31|Al,Aluminium,26.982,1.61|Si,Silicon,28.085,1.90|P,Phosphorus,30.974,2.19|S,Sulfur,32.06,2.58|Cl,Chlorine,35.45,3.16|Ar,Argon,39.95,|
K,Potassium,39.098,0.82|Ca,Calcium,40.078,1.00|Sc,Scandium,44.956,1.36|Ti,Titanium,47.867,1.54|V,Vanadium,50.942,1.63|Cr,Chromium,51.996,1.66|Mn,Manganese,54.938,1.55|Fe,Iron,55.845,1.83|Co,Cobalt,58.933,1.88|Ni,Nickel,58.693,1.91|Cu,Copper,63.546,1.90|Zn,Zinc,65.38,1.65|Ga,Gallium,69.723,1.81|Ge,Germanium,72.630,2.01|As,Arsenic,74.922,2.18|Se,Selenium,78.971,2.55|Br,Bromine,79.904,2.96|Kr,Krypton,83.798,3.00|
Rb,Rubidium,85.468,0.82|Sr,Strontium,87.62,0.95|Y,Yttrium,88.906,1.22|Zr,Zirconium,91.224,1.33|Nb,Niobium,92.906,1.6|Mo,Molybdenum,95.95,2.16|Tc,Technetium,[98],1.9|Ru,Ruthenium,101.07,2.2|Rh,Rhodium,102.91,2.28|Pd,Palladium,106.42,2.20|Ag,Silver,107.87,1.93|Cd,Cadmium,112.41,1.69|In,Indium,114.82,1.78|Sn,Tin,118.71,1.96|Sb,Antimony,121.76,2.05|Te,Tellurium,127.60,2.1|I,Iodine,126.90,2.66|Xe,Xenon,131.29,2.6|
Cs,Caesium,132.91,0.79|Ba,Barium,137.33,0.89|La,Lanthanum,138.91,1.10|Ce,Cerium,140.12,1.12|Pr,Praseodymium,140.91,1.13|Nd,Neodymium,144.24,1.14|Pm,Promethium,[145],|Sm,Samarium,150.36,1.17|Eu,Europium,151.96,|Gd,Gadolinium,157.25,1.20|Tb,Terbium,158.93,|Dy,Dysprosium,162.50,1.22|Ho,Holmium,164.93,1.23|Er,Erbium,167.26,1.24|Tm,Thulium,168.93,1.25|Yb,Ytterbium,173.05,|Lu,Lutetium,174.97,1.27|
Hf,Hafnium,178.49,1.3|Ta,Tantalum,180.95,1.5|W,Tungsten,183.84,2.36|Re,Rhenium,186.21,1.9|Os,Osmium,190.23,2.2|Ir,Iridium,192.22,2.20|Pt,Platinum,195.08,2.28|Au,Gold,196.97,2.54|Hg,Mercury,200.59,2.00|Tl,Thallium,204.38,1.62|Pb,Lead,207.2,2.33|Bi,Bismuth,208.98,2.02|Po,Polonium,[209],2.0|At,Astatine,[210],2.2|Rn,Radon,[222],2.2|
Fr,Francium,[223],0.7|Ra,Radium,[226],0.9|Ac,Actinium,[227],1.1|Th,Thorium,232.04,1.3|Pa,Protactinium,231.04,1.5|U,Uranium,238.03,1.38|Np,Neptunium,[237],1.36|Pu,Plutonium,[244],1.28|Am,Americium,[243],1.3|Cm,Curium,[247],1.3|Bk,Berkelium,[247],1.3|Cf,Californium,[251],1.3|Es,Einsteinium,[252],1.3|Fm,Fermium,[257],1.3|Md,Mendelevium,[258],1.3|No,Nobelium,[259],1.3|Lr,Lawrencium,[266],|
Rf,Rutherfordium,[267],|Db,Dubnium,[268],|Sg,Seaborgium,[269],|Bh,Bohrium,[270],|Hs,Hassium,[269],|Mt,Meitnerium,[278],|Ds,Darmstadtium,[281],|Rg,Roentgenium,[282],|Cn,Copernicium,[285],|Nh,Nihonium,[286],|Fl,Flerovium,[289],|Mc,Moscovium,[290],|Lv,Livermorium,[293],|Ts,Tennessine,[294],|Og,Oganesson,[294],`;

export const CATEGORIES = {
  alkali: ["Alkali metal", "#e57373"], alkaline: ["Alkaline earth metal", "#ffb74d"], transition: ["Transition metal", "#f0c75e"],
  post: ["Post-transition metal", "#81c784"], metalloid: ["Metalloid", "#4db6ac"], nonmetal: ["Reactive nonmetal", "#64b5f6"],
  halogen: ["Halogen", "#9fa8da"], noble: ["Noble gas", "#ba68c8"], lanthanide: ["Lanthanide", "#f48fb1"], actinide: ["Actinide", "#ce93d8"], unknown: ["Unknown properties", "#b0bec5"],
};
const SETS = {
  alkali: [3, 11, 19, 37, 55, 87], alkaline: [4, 12, 20, 38, 56, 88], post: [13, 31, 49, 50, 81, 82, 83, 84], metalloid: [5, 14, 32, 33, 51, 52],
  nonmetal: [1, 6, 7, 8, 15, 16, 34], halogen: [9, 17, 35, 53, 85], noble: [2, 10, 18, 36, 54, 86],
};
const PERIOD_END = [2, 10, 18, 36, 54, 86, 118];
const NOBLE = { 2: "He", 10: "Ne", 18: "Ar", 36: "Kr", 54: "Xe", 86: "Rn" };
const ORDER = ["1s", "2s", "2p", "3s", "3p", "4s", "3d", "4p", "5s", "4d", "5p", "6s", "4f", "5d", "6p", "7s", "5f", "6d", "7p"];
const CAP = { s: 2, p: 6, d: 10, f: 14 };
// Ground-state exceptions to the Madelung rule (valence part after the noble-gas core).
const EXC = { 24: "3d5 4s1", 29: "3d10 4s1", 41: "4d4 5s1", 42: "4d5 5s1", 44: "4d7 5s1", 45: "4d8 5s1", 46: "4d10", 47: "4d10 5s1", 57: "5d1 6s2", 58: "4f1 5d1 6s2", 64: "4f7 5d1 6s2", 78: "4f14 5d9 6s1", 79: "4f14 5d10 6s1", 89: "6d1 7s2", 90: "6d2 7s2", 91: "5f2 6d1 7s2", 92: "5f3 6d1 7s2", 93: "5f4 6d1 7s2", 96: "5f7 6d1 7s2", 103: "5f14 7s2 7p1" };
const SUP = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
export function electronConfig(z) {
  const core = Object.keys(NOBLE).map(Number).filter((n) => n < z).pop() || 0;
  let parts;
  if (EXC[z]) parts = EXC[z].split(" ");
  else {
    let left = z;
    const full = [];
    for (const sh of ORDER) { if (left <= 0) break; const k = Math.min(CAP[sh[1]], left); full.push(sh + k); left -= k; }
    // Drop the shells of the core.
    let coreLeft = core;
    parts = [];
    for (const p of full) { const k = +p.slice(2); if (coreLeft >= k) { coreLeft -= k; continue; } parts.push(p); }
  }
  parts.sort((a, b) => +a[0] - +b[0] || "spdf".indexOf(a[1]) - "spdf".indexOf(b[1]));
  const sup = (s) => s.replace(/^(\d[spdf])(\d+)$/, (m, a, b) => a + [...b].map((d) => SUP[d]).join(""));
  return (core ? `[${NOBLE[core]}] ` : "") + parts.map(sup).join(" ");
}
function place(z) {
  const period = PERIOD_END.findIndex((e) => z <= e) + 1;
  const pos = z - (period === 1 ? 0 : PERIOD_END[period - 2]);
  if (period >= 6 && pos >= 3 && pos <= 17) return { period, group: pos === 3 ? 3 : null, row: period + 3, col: pos, block: "f" };
  let group;
  if (period === 1) group = z === 1 ? 1 : 18;
  else if (period <= 3) group = pos <= 2 ? pos : pos + 10;
  else if (period <= 5) group = pos;
  else group = pos <= 2 ? pos : pos - 14;
  const block = group <= 2 || z === 2 ? "s" : group >= 13 ? "p" : "d";
  return { period, group, row: period, col: group, block };
}
function category(z) {
  for (const [k, list] of Object.entries(SETS)) if (list.includes(z)) return k;
  if (z >= 57 && z <= 71) return "lanthanide";
  if (z >= 89 && z <= 103) return "actinide";
  if (z >= 109) return "unknown";
  return "transition";
}
export const ELEMENTS = EL.replace(/\n/g, "").split("|").filter(Boolean).map((s, i) => {
  const [sym, name, mass, en] = s.split(",");
  const z = i + 1, synthetic = mass.startsWith("[");
  return { z, sym, name, massText: mass, mass: parseFloat(mass.replace(/[[\]]/g, "")), stable: !synthetic, en: en ? +en : null, cat: category(z), config: electronConfig(z), predicted: z >= 109, ...place(z) };
});
export const bySymbol = Object.fromEntries(ELEMENTS.map((e) => [e.sym, e]));

// Molar mass of a formula: H2SO4, Ca(OH)2, CuSO4·5H2O, [Fe(CN)6]3-  → { mass, counts: {El: n}, parts: [{ sym, count, mass, pct }] }
export function molarMass(formula) {
  let s = String(formula).trim().replace(/\s+/g, "").replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080));
  if (!s) throw new Error("Type a formula like H2O or Ca(OH)2.");
  s = s.replace(/\^?\d*[+\-−]+$/, ""); // drop an ionic charge
  const counts = {};
  const groups = s.split(/[·.*•]/);
  for (const g0 of groups) {
    if (!g0) continue;
    const m = /^(\d+)(.*)$/.exec(g0);
    const mult = m && /^[A-Z([{]/.test(m[2]) ? +m[1] : 1, g = m && /^[A-Z([{]/.test(m[2]) ? m[2] : g0;
    let i = 0;
    const parse = (close) => {
      const c = {};
      while (i < g.length) {
        const ch = g[i];
        if ("([{".includes(ch)) { i++; const inner = parse({ "(": ")", "[": "]", "{": "}" }[ch]); const n = num(); for (const k in inner) c[k] = (c[k] || 0) + inner[k] * n; continue; }
        if (")]}".includes(ch)) { if (ch !== close) throw new Error(`Unexpected "${ch}" in the formula.`); i++; return c; }
        const em = /^[A-Z][a-z]?/.exec(g.slice(i));
        if (!em) throw new Error(`Can't read "${g.slice(i, i + 3)}": elements start with a capital letter (e.g. Co, not co or CO for cobalt).`);
        let sym = em[0];
        if (!bySymbol[sym] && sym.length === 2 && bySymbol[sym[0]]) sym = sym[0];
        if (!bySymbol[sym]) throw new Error(`"${sym}" isn't an element symbol.`);
        i += sym.length;
        const n = num();
        c[sym] = (c[sym] || 0) + n;
      }
      if (close) throw new Error(`A bracket isn't closed (missing "${close}").`);
      return c;
    };
    const num = () => { const nm = /^\d+/.exec(g.slice(i)); if (!nm) return 1; i += nm[0].length; return +nm[0]; };
    const c = parse(null);
    for (const k in c) counts[k] = (counts[k] || 0) + c[k] * mult;
  }
  if (!Object.keys(counts).length) throw new Error("No elements found.");
  let mass = 0;
  for (const [k, n] of Object.entries(counts)) mass += bySymbol[k].mass * n;
  const parts = Object.entries(counts).map(([sym, count]) => ({ sym, count, mass: bySymbol[sym].mass * count, pct: (bySymbol[sym].mass * count / mass) * 100 }));
  return { mass, counts, parts };
}

/* ------------------------------------------------------------ SI prefixes */
const PREFIX = { T: 1e12, G: 1e9, M: 1e6, k: 1e3, K: 1e3, h: 1e2, "": 1, d: 1e-1, c: 1e-2, m: 1e-3, u: 1e-6, "µ": 1e-6, "μ": 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
// "4.7k" → 4700, "220m" → 0.22, "10µ" → 1e-5, "1e3" → 1000. Trailing unit letters (Ω, V, A, W, m/s…) are ignored.
export function parseSI(s) {
  const t = String(s ?? "").trim().replace(/,/g, "").replace(/\s+/g, "");
  if (!t) return NaN;
  const m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)([TGMkKhdcmuµμnpf]?)(?:Ω|ohms?|V|A|W|J|N|Pa|Hz|s|g|m\/s²?|m)?$/i.exec(t);
  if (!m) return NaN;
  // Case matters for m/M; the regex was case-insensitive only for unit words.
  const p = t.slice(m[1].length).charAt(0);
  const mult = m[2] ? (PREFIX[p] ?? PREFIX[m[2]]) : 1;
  return mult < 1 ? Number(m[1]) / Math.round(1 / mult) : Number(m[1]) * mult;
}
export function formatSI(x, unit = "", digits = 4) {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0 " + unit;
  const ps = [[1e12, "T"], [1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"]];
  const a = Math.abs(x);
  const [f, p] = ps.find(([f]) => a >= f * 0.9995) || ps[ps.length - 1];
  return `${+(x / f).toPrecision(digits)} ${p}${unit}`.trim();
}

/* ------------------------------------------------------------- Ohm's law */
// Give any two of V, I, R, P (numbers, others null) → all four.
export function ohm({ V = null, I = null, R = null, P = null }) {
  const has = (x) => x != null && Number.isFinite(x);
  const n = [V, I, R, P].filter(has).length;
  if (n !== 2) throw new Error("Enter exactly two of voltage, current, resistance and power.");
  if (has(V) && has(I)) return { V, I, R: V / I, P: V * I };
  if (has(V) && has(R)) return { V, R, I: V / R, P: (V * V) / R };
  if (has(V) && has(P)) return { V, P, I: P / V, R: (V * V) / P };
  if (has(I) && has(R)) return { I, R, V: I * R, P: I * I * R };
  if (has(I) && has(P)) return { I, P, V: P / I, R: P / (I * I) };
  return { R, P, V: Math.sqrt(P * R), I: Math.sqrt(P / R) };
}
export const seriesR = (rs) => rs.reduce((a, b) => a + b, 0);
export const parallelR = (rs) => 1 / rs.reduce((a, b) => a + 1 / b, 0);

/* ----------------------------------------------------------------- SUVAT */
// Give any three of s, u, v, a, t → all five. For square-root cases the positive root is used.
export function suvat(g) {
  const k = ["s", "u", "v", "a", "t"].filter((x) => g[x] != null && Number.isFinite(g[x]));
  if (k.length !== 3) throw new Error("Enter exactly three of s, u, v, a and t.");
  let { s, u, v, a, t } = g;
  const key = k.join("");
  const sq = (x) => { if (x < -1e-12) throw new Error("No real solution with these values."); return Math.sqrt(Math.max(0, x)); };
  switch (key) {
    case "sua": v = sq(u * u + 2 * a * s); t = a ? (v - u) / a : s / u; break;
    case "sva": u = sq(v * v - 2 * a * s); t = a ? (v - u) / a : s / v; break;
    case "sut": v = (2 * s) / t - u; a = (v - u) / t; break;
    case "svt": u = (2 * s) / t - v; a = (v - u) / t; break;
    case "sat": u = s / t - (a * t) / 2; v = u + a * t; break;
    case "uva": t = (v - u) / a; s = (v * v - u * u) / (2 * a); break;
    case "uvt": a = (v - u) / t; s = ((u + v) / 2) * t; break;
    case "uat": v = u + a * t; s = u * t + (a * t * t) / 2; break;
    case "vat": u = v - a * t; s = v * t - (a * t * t) / 2; break;
    case "suv": t = (2 * s) / (u + v); a = (v * v - u * u) / (2 * s); break;
  }
  return { s, u, v, a, t };
}

/* --------------------------------------------------- resistor colour code */
export const COLORS = [
  // name, digit, multiplier, tolerance %, tempco ppm/K, css
  ["black", 0, 1, null, 250, "#111"], ["brown", 1, 10, 1, 100, "#7b4a24"], ["red", 2, 100, 2, 50, "#d32f2f"], ["orange", 3, 1e3, 0.05, 15, "#f57c00"],
  ["yellow", 4, 1e4, 0.02, 25, "#fbc02d"], ["green", 5, 1e5, 0.5, 20, "#388e3c"], ["blue", 6, 1e6, 0.25, 10, "#1976d2"], ["violet", 7, 1e7, 0.1, 5, "#7b1fa2"],
  ["grey", 8, 1e8, 0.01, 1, "#9e9e9e"], ["white", 9, 1e9, null, null, "#fafafa"], ["gold", null, 0.1, 5, null, "#c9a227"], ["silver", null, 0.01, 10, null, "#c0c0c0"], ["none", null, null, 20, null, "transparent"],
].map(([name, digit, mult, tol, tc, css]) => ({ name, digit, mult, tol, tc, css }));
const C = Object.fromEntries(COLORS.map((c) => [c.name, c]));
// bands: colour names. 4 = d d mult tol; 5 = d d d mult tol; 6 = + tempco.
export function decodeBands(bands) {
  const n = bands.length;
  if (![4, 5, 6].includes(n)) throw new Error("Use 4, 5 or 6 bands.");
  const nd = n === 4 ? 2 : 3;
  let v = 0;
  for (let i = 0; i < nd; i++) { const d = C[bands[i]]?.digit; if (d == null) throw new Error(`Band ${i + 1} must be a digit colour (black to white).`); v = v * 10 + d; }
  const m = C[bands[nd]]?.mult;
  if (m == null) throw new Error("That multiplier colour isn't valid.");
  const tol = C[bands[nd + 1]]?.tol;
  return { ohms: +(v * m).toPrecision(12), tol: tol ?? null, tc: n === 6 ? C[bands[5]]?.tc ?? null : null };
}
export function encodeBands(ohms, { bands = 4, tol = 5 } = {}) {
  if (!(ohms > 0)) throw new Error("Enter a resistance above 0.");
  const nd = bands === 4 ? 2 : 3;
  let exp = Math.floor(Math.log10(ohms)) - (nd - 1);
  let digits = Math.round(ohms / 10 ** exp);
  if (digits >= 10 ** nd) { digits = Math.round(digits / 10); exp++; }
  if (exp < -2 || exp > 9) throw new Error("That value can't be shown with colour bands.");
  const exact = Math.abs(digits * 10 ** exp - ohms) / ohms < 1e-9;
  const ds = String(digits).padStart(nd, "0").split("").map((d) => COLORS[+d].name);
  const mult = COLORS.find((c) => c.mult != null && Math.abs(Math.log10(c.mult) - exp) < 1e-9).name;
  const tolC = COLORS.find((c) => c.tol === tol)?.name || "gold";
  const out = [...ds, mult, tolC];
  if (bands === 6) out.push("brown");
  return { bands: out, ohms: +(digits * 10 ** exp).toPrecision(12), exact };
}
const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
const E12 = E24.filter((_, i) => i % 2 === 0);
export function nearestE(ohms, series = "E24") {
  const list = series === "E12" ? E12 : E24;
  const exp = Math.floor(Math.log10(ohms)) - 1, base = ohms / 10 ** exp;
  let best = list[0], bd = Infinity;
  for (const x of [...list, 100]) { const d = Math.abs(Math.log(x / base)); if (d < bd) { bd = d; best = x; } }
  return +(best * 10 ** exp).toPrecision(6);
}
