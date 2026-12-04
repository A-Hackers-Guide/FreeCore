// FreeTools round 4 (sci4): science tools: logic & truth tables, RC/RL/LC
// circuits, half-life, gas laws, chemical equation balancer, pH & dilution,
// projectile motion, lenses & mirrors, decibels, planets, Punnett squares and
// electronics helpers. Logic lives in lib/sci4.js.
import { h, debounce } from "../../core/core.js";
import * as S from "../lib/sci4.js";
import { parseSI, formatSI, molarMass } from "../lib/science.js";
import { btn, field, input, num, textarea, seg, toggle, kv, kvList, fmtN, copyBtn, shareRow, card, emptyNote, errorBox, select, table } from "../ui.js";

const si = (s) => parseSI(String(s).trim().replace(/(F|H|Hz)$/, "").replace(/ohms?$|Ω$/i, ""));
const val = (el) => { const v = si(el.value); return Number.isFinite(v) ? v : null; };
const g = (x, d = 5) => (Number.isFinite(x) ? fmtN(x, { sig: d }) : "—");
const live = (els, f) => { for (const e of els) e.addEventListener("input", debounce(f, 120)); f(); };
const prefs = (ctx, map) => { for (const [k, el] of Object.entries(map)) { el.value = ctx.pref(k, el.value); el.addEventListener("input", () => ctx.setPref(k, el.value)); } };

/* ==================================================================== logic */
export function logic(ctx) {
  const ex = input({ value: ctx.pref("ex", "A & (B | !C)"), "aria-label": "Boolean expression", class: "mono" });
  let single = ctx.pref("single", true), style = ctx.pref("style", "prime");
  const err = errorBox(), out = h("div.stack");
  const run = () => {
    ctx.setPref("ex", ex.value);
    let tt;
    try { const ast = S.parseBool(ex.value, { singleLetter: single }); tt = S.truthTable(ast); err.show(""); }
    catch (e) { err.show(e.message); out.replaceChildren(); return; }
    const sop = S.formatSOP(S.simplify(tt.minterms, tt.vars.length), tt.vars, style);
    const maxterms = tt.rows.filter((r) => !r.out).map((r) => r.i);
    out.replaceChildren(
      kvList([kv("Simplest sum of products", sop, { big: true, mono: true }), kv("Minterms Σm", tt.minterms.length ? tt.minterms.join(", ") : "none"),
        kv("Maxterms ΠM", maxterms.length ? maxterms.join(", ") : "none"), kv("Variables", tt.vars.join(", ") || "none"),
        kv("Kind", !tt.minterms.length ? "Contradiction (always 0)" : tt.minterms.length === tt.rows.length ? "Tautology (always 1)" : "Depends on the inputs")]),
      tt.rows.length <= 256 ? table([[...tt.vars, "Out"], ...tt.rows.map((r) => [...r.bits.map(String), h("strong" + (r.out ? ".r4-one" : ".r4-zero"), r.out ? "1" : "0")])], { cls: "r4-truth" }) : h("p.small.muted", `${tt.rows.length} rows: too many to list.`),
      shareRow(() => `${ex.value}\n= ${sop}\n\n` + [tt.vars.join(" ") + " | out", ...tt.rows.map((r) => r.bits.join(" ") + " | " + (r.out ? 1 : 0))].join("\n")));
  };
  ex.addEventListener("input", debounce(run, 150));
  run();
  return h("div.stack", field("Expression", ex, "AND: & · * or juxtaposition (AB) · OR: | + · NOT: ! ~ ¬ or A' · XOR: ^ ⊕ · also the words AND OR NOT XOR NAND NOR XNOR"),
    h("div.row.wrap", toggle("Single-letter variables (AB = A AND B)", single, (v) => { single = v; ctx.setPref("single", v); run(); }),
      seg([["prime", "A'B + C"], ["math", "¬A∧B ∨ C"], ["code", "!A & B | C"]], style, (v) => { style = v; ctx.setPref("style", v); run(); }, "Notation")),
    h("div.chips.wrap-chips", ["A & B", "A | B", "A xor B", "!(A & B)", "AB + A'C + BC", "(A+B)(A+C)", "A NAND B"].map((x) => h("button.chip", { type: "button", onclick: () => { ex.value = x; run(); } }, x))),
    err, out);
}

/* ============================================================ RC / RL / LC */
export function rcl(ctx) {
  let kind = ctx.pref("kind", "rc");
  const R = input({ value: "1k", "aria-label": "Resistance" }), C = input({ value: "10µF", "aria-label": "Capacitance" }), Lh = input({ value: "10mH", "aria-label": "Inductance" });
  const V = input({ value: "5", "aria-label": "Supply voltage" }), f = input({ value: "1k", "aria-label": "Frequency" });
  prefs(ctx, { R, C, L: Lh, V, f });
  const out = h("div.stack"), err = errorBox();
  const run = () => {
    const r = val(R), c = val(C), l = val(Lh), v = val(V), fr = val(f);
    try {
      err.show("");
      if (kind === "rc") {
        if (!(r > 0 && c > 0)) throw new Error("Enter R and C, e.g. 1k and 10µF.");
        const x = S.rc(r, c), pts = [1, 2, 3, 4, 5].map((n) => [`${n}τ = ${formatSI(n * x.tau, "s")}`, `${fmtN((1 - Math.exp(-n)) * 100, { max: 1 })}%`, v ? formatSI(S.chargeV(v, x.tau, n * x.tau), "V") : "—"]);
        out.replaceChildren(kvList([kv("Time constant τ = RC", formatSI(x.tau, "s"), { big: true }), kv("Cut-off frequency 1/(2πRC)", formatSI(x.fc, "Hz")), kv("Fully charged (≈5τ)", formatSI(5 * x.tau, "s")), fr ? kv(`Reactance of C at ${formatSI(fr, "Hz")}`, formatSI(S.reactanceC(fr, c), "Ω")) : null].filter(Boolean)),
          card(h("h3", "Charging"), table([["Time", "Charged", "Voltage"], ...pts])), svgCurve(x.tau, false));
      } else if (kind === "rl") {
        if (!(r > 0 && l > 0)) throw new Error("Enter R and L, e.g. 100 and 10mH.");
        const x = S.rl(r, l);
        out.replaceChildren(kvList([kv("Time constant τ = L/R", formatSI(x.tau, "s"), { big: true }), kv("Cut-off frequency R/(2πL)", formatSI(x.fc, "Hz")), v ? kv("Final current V/R", formatSI(v / r, "A")) : null, fr ? kv(`Reactance of L at ${formatSI(fr, "Hz")}`, formatSI(S.reactanceL(fr, l), "Ω")) : null].filter(Boolean)), svgCurve(x.tau, false));
      } else {
        if (!(l > 0 && c > 0)) throw new Error("Enter L and C.");
        const x = S.lc(l, c, r || 0);
        out.replaceChildren(kvList([kv("Resonant frequency 1/(2π√LC)", formatSI(x.f0, "Hz"), { big: true }), kv("Characteristic impedance √(L/C)", formatSI(x.Z0, "Ω")), r ? kv("Q factor (series R)", g(x.Q, 4)) : null, r ? kv("Bandwidth f₀/Q", formatSI(x.f0 / x.Q, "Hz")) : null, kv("Period", formatSI(1 / x.f0, "s"))].filter(Boolean)));
      }
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  const svgCurve = (tau, dis) => {
    const pts = Array.from({ length: 61 }, (_, i) => { const t = (i / 60) * 5; return `${20 + i * 4.6},${130 - (dis ? Math.exp(-t) : 1 - Math.exp(-t)) * 110}`; }).join(" ");
    const marks = [1, 2, 3, 4, 5].map((n) => `<line x1="${20 + n * 55.2}" y1="20" x2="${20 + n * 55.2}" y2="130" class="r4-gridl"/><text x="${20 + n * 55.2}" y="146" class="r4-small">${n}τ</text>`).join("");
    return h("div.r4-svg.r4-chart", { html: `<svg viewBox="0 0 320 150" role="img" aria-label="Charging curve"><line x1="20" y1="130" x2="300" y2="130" class="r4-axis"/><line x1="20" y1="20" x2="20" y2="130" class="r4-axis"/>${marks}<polyline points="${pts}" class="r4-curve"/><text x="24" y="16" class="r4-small">100%</text></svg>` });
  };
  const fields = h("div.grid3");
  const renderFields = () => fields.replaceChildren(...(kind === "rc" ? [field("Resistance R (Ω)", R), field("Capacitance C (F)", C), field("Supply V (optional)", V), field("Frequency (optional)", f)] : kind === "rl" ? [field("Resistance R (Ω)", R), field("Inductance L (H)", Lh), field("Supply V (optional)", V), field("Frequency (optional)", f)] : [field("Inductance L (H)", Lh), field("Capacitance C (F)", C), field("Series R for Q (optional)", R)]));
  renderFields();
  live([R, C, Lh, V, f], run);
  return h("div.stack", seg([["rc", "RC"], ["rl", "RL"], ["lc", "LC resonance"]], kind, (v) => { kind = v; ctx.setPref("kind", v); renderFields(); run(); }, "Circuit"),
    fields, h("p.small.muted", "Prefixes work: 4.7k, 100n, 10µ (or 10u), 2.2m. Units are optional."), err, out);
}

/* ============================================================ half-life */
export function halflife(ctx) {
  const N0 = num({ value: "100", "aria-label": "Starting amount" }), N = num({ value: "", "aria-label": "Amount left" }), t = num({ value: "11460", "aria-label": "Time" }), T = num({ value: "5730", "aria-label": "Half-life" });
  prefs(ctx, { N0, N, t, T });
  const out = h("div.stack"), err = errorBox();
  const iso = select([["", "Pick an isotope…"], ...S.ISOTOPES.map(([n, s], i) => [i, `${n} (${fmtYears(s)})`])], "", (v) => { if (v === "") return; const sec = S.ISOTOPES[v][1]; T.value = String(+(sec / unitSec[unit.value]).toPrecision(6)); run(); }, { "aria-label": "Isotope" });
  const unitSec = { s: 1, min: 60, h: 3600, d: 86400, y: 365.25 * 86400 };
  const unit = select([["y", "years"], ["d", "days"], ["h", "hours"], ["min", "minutes"], ["s", "seconds"]], ctx.pref("unit", "y"), (v) => { ctx.setPref("unit", v); run(); }, { "aria-label": "Time unit" });
  const run = () => {
    const v = (el) => (el.value.trim() === "" ? null : Number(el.value));
    try {
      const r = S.decay({ N0: v(N0), N: v(N), t: v(t), T: v(T) });
      err.show("");
      const u = unit.value === "min" ? "min" : unit.value;
      out.replaceChildren(kvList([kv("Starting amount N₀", g(r.N0)), kv("Amount left N", g(r.N), { big: v(N) == null }), kv("Time elapsed", `${g(r.t)} ${u}`, { big: v(t) == null }), kv("Half-life", `${g(r.T)} ${u}`, { big: v(T) == null }),
        kv("Fraction left", `${g(r.fraction * 100, 4)}% (${g(r.t / r.T, 4)} half-lives)`), kv("Decay constant λ", `${g(r.lambda)} per ${u}`), kv("Mean lifetime τ", `${g(r.mean)} ${u}`)]),
        h("div.r4-bars", Array.from({ length: 7 }, (_, k) => h("div.r4-bar", h("span", { style: { height: Math.pow(0.5, k) * 100 + "%" } }), h("small", k ? `${k}×` : "start"), h("small.muted", fmtN(Math.pow(0.5, k) * 100, { max: 1 }) + "%")))));
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  live([N0, N, t, T], run);
  return h("div.stack", h("div.row.wrap", iso, unit), h("div.grid2", field("Starting amount N₀", N0), field("Amount left N", N), field("Time elapsed t", t), field("Half-life T½", T)),
    h("p.small.muted", "Leave one box empty: it's worked out from the other three. Amounts can be grams, atoms, %, counts per minute…"), err, out);
}
const fmtYears = (s) => { const y = s / (365.25 * 86400); return y >= 1 ? `${fmtN(y, { sig: 4 })} y` : s >= 86400 ? `${fmtN(s / 86400, { sig: 4 })} d` : s >= 3600 ? `${fmtN(s / 3600, { sig: 4 })} h` : `${fmtN(s / 60, { sig: 4 })} min`; };

/* ============================================================ gas laws */
const PU = { Pa: 1, kPa: 1000, bar: 1e5, atm: 101325, mmHg: 133.322, psi: 6894.757 };
const VU = { "m³": 1, L: 1e-3, mL: 1e-6, "ft³": 0.0283168 };
const toK = (v, u) => (u === "°C" ? v + 273.15 : u === "°F" ? ((v - 32) * 5) / 9 + 273.15 : v);
const fromK = (k, u) => (u === "°C" ? k - 273.15 : u === "°F" ? ((k - 273.15) * 9) / 5 + 32 : k);
export function gaslaw(ctx) {
  let mode = ctx.pref("mode", "ideal");
  const mk = (k, v, l) => num({ value: ctx.pref(k, v), "aria-label": l });
  const P = mk("P", "1", "Pressure"), V = mk("V", "", "Volume"), n = mk("n", "1", "Moles"), T = mk("T", "0", "Temperature");
  const uP = select(Object.keys(PU).map((k) => [k, k]), ctx.pref("uP", "atm"), () => run()), uV = select(Object.keys(VU).map((k) => [k, k]), ctx.pref("uV", "L"), () => run()), uT = select([["K", "K"], ["°C", "°C"], ["°F", "°F"]], ctx.pref("uT", "°C"), () => run());
  const c = Object.fromEntries(["P1", "V1", "T1", "P2", "V2", "T2"].map((k, i) => [k, mk(k, ["1", "2", "300", "2", "", "600"][i], k)]));
  const out = h("div.stack"), err = errorBox();
  const run = () => {
    for (const [k, el] of Object.entries({ P, V, n, T, ...c })) ctx.setPref(k, el.value);
    ctx.setPref("uP", uP.value); ctx.setPref("uV", uV.value); ctx.setPref("uT", uT.value);
    const v = (el) => (el.value.trim() === "" ? null : Number(el.value));
    try {
      err.show("");
      if (mode === "ideal") {
        const r = S.idealGas({ P: v(P) == null ? null : v(P) * PU[uP.value], V: v(V) == null ? null : v(V) * VU[uV.value], n: v(n), T: v(T) == null ? null : toK(v(T), uT.value) });
        if (r.T <= 0) throw new Error("Temperature must be above absolute zero.");
        out.replaceChildren(kvList([kv("Pressure", `${g(r.P / PU[uP.value])} ${uP.value}`, { big: v(P) == null }), kv("Volume", `${g(r.V / VU[uV.value])} ${uV.value}`, { big: v(V) == null }), kv("Amount", `${g(r.n)} mol`, { big: v(n) == null }), kv("Temperature", `${g(fromK(r.T, uT.value))} ${uT.value} (${g(r.T)} K)`, { big: v(T) == null }), kv("Molecules", g(r.n * 6.02214076e23, 4))]));
      } else {
        const vals = Object.fromEntries(Object.entries(c).map(([k, el]) => [k, v(el) == null ? null : k[0] === "T" ? toK(v(el), uT.value) : v(el)]));
        const r = S.combinedGas(vals);
        const miss = Object.keys(vals).find((k) => vals[k] == null);
        out.replaceChildren(kvList([kv(miss, `${g(miss[0] === "T" ? fromK(r[miss], uT.value) : r[miss])} ${miss[0] === "P" ? uP.value : miss[0] === "V" ? uV.value : uT.value}`, { big: true })]),
          h("p.small.muted", "P₁V₁/T₁ = P₂V₂/T₂. Hold one quantity the same on both sides for Boyle's (T), Charles's (P) or Gay-Lussac's (V) law."));
      }
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  const area = h("div.stack");
  const render = () => area.replaceChildren(mode === "ideal" ? h("div.grid2", field("Pressure P", P), field("Volume V", V), field("Amount n (mol)", n), field("Temperature T", T)) :
    h("div.stack", h("div.grid3", field("P₁", c.P1), field("V₁", c.V1), field("T₁", c.T1), field("P₂", c.P2), field("V₂", c.V2), field("T₂", c.T2))));
  render();
  live([P, V, n, T, ...Object.values(c)], run);
  return h("div.stack", seg([["ideal", "PV = nRT"], ["combined", "Combined gas law"]], mode, (m) => { mode = m; ctx.setPref("mode", m); render(); run(); }, "Law"),
    h("div.row.wrap", field("Pressure unit", uP), field("Volume unit", uV), field("Temperature unit", uT)), area, h("p.small.muted", "Leave exactly one box empty."), err, out);
}

/* ============================================================ chem balancer */
export function chembalance(ctx) {
  const eq = input({ value: ctx.pref("eq", "C3H8 + O2 -> CO2 + H2O"), "aria-label": "Chemical equation", class: "mono" });
  const err = errorBox(), out = h("div.stack");
  const run = () => {
    ctx.setPref("eq", eq.value);
    try {
      const r = S.balance(eq.value);
      err.show("");
      const all = [...r.left, ...r.right];
      const counts = all.map(S.parseFormula);
      const rows = r.elements.map((el) => [el, String(r.left.reduce((s, sp, i) => s + (counts[i].counts[el] || 0) * r.coef[i], 0)), String(r.right.reduce((s, sp, i) => s + (counts[r.left.length + i].counts[el] || 0) * r.coef[r.left.length + i], 0))]);
      let masses = null;
      try { masses = all.map((sp) => (/\^/.test(sp) || sp === "e" ? null : molarMass(sp))); } catch {}
      out.replaceChildren(h("div.r4-eq", { html: prettyEq(r) }),
        kvList([kv("Balanced", r.text, { big: true, mono: true }), kv("Coefficients", r.coef.join(" : "))]),
        card(h("h3", "Atoms on each side"), table([["Element", "Left", "Right"], ...rows])),
        masses && masses.every((m) => m) ? card(h("h3", "Mass balance"), table([["Substance", "Molar mass", "× coefficient"], ...all.map((sp, i) => [sp, `${fmtN(masses[i].mass, { max: 3 })} g/mol`, `${fmtN(masses[i].mass * r.coef[i], { max: 3 })} g`])])) : null,
        shareRow(() => r.text));
      ctx.remember(r.text);
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  eq.addEventListener("input", debounce(run, 250));
  run();
  return h("div.stack", field("Equation", eq, "Use -> or = between sides and + between substances. Brackets and hydrates (CuSO4·5H2O) work; write ions like Fe^3+ or MnO4^- and electrons as e^-."),
    h("div.chips.wrap-chips", ["H2 + O2 -> H2O", "Fe + O2 -> Fe2O3", "KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2", "C6H12O6 + O2 -> CO2 + H2O", "Al + CuSO4 -> Al2(SO4)3 + Cu", "MnO4^- + Fe^2+ + H^+ -> Mn^2+ + Fe^3+ + H2O"].map((x) => h("button.chip", { type: "button", onclick: () => { eq.value = x; run(); } }, x))),
    err, out);
}
const prettyEq = (r) => {
  const sp = (s, c) => (c > 1 ? `<b>${c}</b>` : "") + s.replace(/[<&>]/g, "").replace(/\^(\d*[+-])/g, "<sup>$1</sup>").replace(/(\d+)/g, (m, d, i, str) => (str[i - 1] === ">" || /[A-Za-z)\]]/.test(str[i - 1] || "") ? `<sub>${d}</sub>` : d));
  return r.left.map((s, i) => sp(s, r.coef[i])).join(" + ") + " → " + r.right.map((s, i) => sp(s, r.coef[r.left.length + i])).join(" + ");
};

/* ================================================================== pH */
export function ph(ctx) {
  let mode = ctx.pref("mode", "ph");
  const box = h("div.stack");
  const render = () => {
    if (mode === "ph") {
      const which = select([["pH", "pH"], ["pOH", "pOH"], ["H", "[H⁺] mol/L"], ["OH", "[OH⁻] mol/L"]], ctx.pref("which", "pH"), () => run(), { "aria-label": "Known value" });
      const v = num({ value: ctx.pref("v", "3"), "aria-label": "Value" });
      const out = h("div.stack"), err = errorBox();
      const run = () => {
        ctx.setPref("which", which.value); ctx.setPref("v", v.value);
        try {
          const x = Number(v.value); if (!Number.isFinite(x) || (["H", "OH"].includes(which.value) && x <= 0)) throw new Error("Enter a number (concentrations above 0, e.g. 1e-3).");
          const r = S.phFrom({ [which.value]: x }); err.show("");
          const pos = Math.max(0, Math.min(14, r.pH)) / 14 * 100;
          out.replaceChildren(h("div.r4-phscale", h("span.r4-phmark", { style: { left: pos + "%" } })), h("div.row.small.muted", { style: "justify-content:space-between" }, h("span", "0 acidic"), h("span", "7 neutral"), h("span", "14 basic")),
            kvList([kv("pH", g(r.pH, 4), { big: true }), kv("pOH", g(r.pOH, 4)), kv("[H⁺]", `${r.H.toExponential(3)} mol/L`), kv("[OH⁻]", `${r.OH.toExponential(3)} mol/L`), kv("The solution is", r.kind)]));
        } catch (e) { err.show(e.message); out.replaceChildren(); }
      };
      live([v], run);
      box.replaceChildren(h("div.row.wrap", field("I know the", which), field("Value", v)), err, out, h("p.small.muted", "At 25 °C, where pH + pOH = 14."));
    } else if (mode === "weak") {
      let base = ctx.pref("base", false);
      const C = num({ value: ctx.pref("C", "0.1"), "aria-label": "Concentration" }), K = num({ value: ctx.pref("K", "1.8e-5"), "aria-label": "Ka or Kb" });
      const out = h("div.stack");
      const typeSeg = seg([[false, "Weak acid (Ka)"], [true, "Weak base (Kb)"]], base, (v) => { base = v === true; ctx.setPref("base", base); run(); }, "Type");
      const acid = select([["", "Common acids and bases…"], ...S.ACIDS.map(([n, k, t], i) => [i, `${n}: K${t} = ${k.toExponential(1)}`])], "", (v) => { if (v === "") return; const [, k, t] = S.ACIDS[v]; K.value = String(k); base = t === "b"; typeSeg.value = base; ctx.setPref("base", base); run(); }, { "aria-label": "Acid or base" });
      const run = () => {
        ctx.setPref("C", C.value); ctx.setPref("K", K.value);
        const c = Number(C.value), k = Number(K.value);
        if (!(c > 0 && k > 0)) { out.replaceChildren(emptyNote("Enter a concentration and Ka/Kb.")); return; }
        const r = base ? S.weakBasePH(c, k) : S.weakAcidPH(c, k);
        out.replaceChildren(kvList([kv("pH", g(r.pH, 4), { big: true }), kv(base ? "[OH⁻]" : "[H⁺]", `${(base ? r.OH : r.H).toExponential(3)} mol/L`), kv("Ionised", `${fmtN(r.ionised * 100, { sig: 3 })}%`)]));
      };
      live([C, K], run);
      box.replaceChildren(typeSeg, acid, h("div.grid2", field("Concentration (mol/L)", C), field("Ka or Kb", K)), out);
    } else {
      const els = Object.fromEntries(["C1", "V1", "C2", "V2"].map((k, i) => [k, num({ value: ctx.pref(k, ["2", "", "0.5", "100"][i]), "aria-label": k })]));
      const out = h("div.stack"), err = errorBox();
      const run = () => {
        for (const [k, el] of Object.entries(els)) ctx.setPref(k, el.value);
        try {
          const r = S.dilution(Object.fromEntries(Object.entries(els).map(([k, el]) => [k, el.value.trim() === "" ? null : Number(el.value)]))); err.show("");
          out.replaceChildren(kvList([kv("C₁", g(r.C1)), kv("V₁", g(r.V1)), kv("C₂", g(r.C2)), kv("V₂", g(r.V2)), kv("Solvent to add (V₂ − V₁)", g(r.add), { big: true })]));
        } catch (e) { err.show(e.message); out.replaceChildren(); }
      };
      live(Object.values(els), run);
      box.replaceChildren(h("div.grid2", field("Stock concentration C₁", els.C1), field("Stock volume V₁", els.V1), field("Final concentration C₂", els.C2), field("Final volume V₂", els.V2)), h("p.small.muted", "C₁V₁ = C₂V₂. Leave one box empty; use the same units on both sides."), err, out);
    }
  };
  render();
  return h("div.stack", seg([["ph", "pH ⇄ [H⁺]"], ["weak", "Weak acid / base"], ["dil", "Dilution"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Calculator"), box);
}

/* ============================================================ projectile */
export function projectile(ctx) {
  const v = num({ value: "20", "aria-label": "Launch speed" }), a = num({ value: "45", "aria-label": "Angle" }), h0 = num({ value: "0", "aria-label": "Launch height" }), gg = num({ value: "9.81", "aria-label": "Gravity" });
  prefs(ctx, { v, a, h0, g: gg });
  const out = h("div.stack");
  const run = () => {
    const V = Number(v.value), A = Number(a.value), H = Number(h0.value) || 0, G = Number(gg.value);
    if (!(V > 0) || !(G > 0) || !Number.isFinite(A) || A < -90 || A > 90 || H < 0) { out.replaceChildren(emptyNote("Enter a speed, an angle between −90° and 90°, a height ≥ 0 and gravity.")); return; }
    const r = S.projectile(V, A, H, G), pts = S.trajectory(V, A, H, G, 80);
    const maxX = Math.max(1, r.range), maxY = Math.max(1, r.maxHeight), W = 320, Hh = 170, sx = (W - 30) / maxX, sy = (Hh - 30) / maxY, s = Math.min(sx, sy * 3);
    const P = pts.map(([x, y]) => `${15 + x * Math.min(sx, s)},${Hh - 15 - y * Math.min(sy, s * 3)}`).join(" ");
    out.replaceChildren(
      h("div.r4-svg.r4-chart", { html: `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Trajectory"><line x1="15" y1="${Hh - 15}" x2="${W - 5}" y2="${Hh - 15}" class="r4-axis"/><line x1="15" y1="5" x2="15" y2="${Hh - 15}" class="r4-axis"/><polyline points="${P}" class="r4-curve"/><text x="${W - 10}" y="${Hh - 2}" text-anchor="end" class="r4-small">${g(r.range, 4)} m</text><text x="18" y="12" class="r4-small">${g(r.maxHeight, 4)} m</text></svg>` }),
      kvList([kv("Range", `${g(r.range)} m`, { big: true }), kv("Time of flight", `${g(r.tFlight)} s`), kv("Maximum height", `${g(r.maxHeight)} m (at ${g(r.tPeak, 4)} s)`),
        kv("Horizontal / vertical speed", `${g(r.vx, 4)} / ${g(r.vy, 4)} m/s`), kv("Impact speed", `${g(r.impactSpeed, 4)} m/s at ${g(r.impactAngle, 3)}° below horizontal`)]),
      h("p.small.muted", H === 0 ? "On flat ground, 45° gives the longest range (ignoring air resistance)." : "Air resistance is ignored, so real throws fall shorter."));
  };
  live([v, a, h0, gg], run);
  return h("div.stack", h("div.grid2", field("Launch speed (m/s)", v), field("Angle (degrees)", a), field("Launch height (m)", h0), field("Gravity (m/s²)", gg)),
    h("div.chips.wrap-chips", [["Earth", 9.81], ["Moon", 1.62], ["Mars", 3.71], ["Jupiter", 24.79]].map(([n, x]) => h("button.chip", { type: "button", onclick: () => { gg.value = String(x); run(); } }, n))), out);
}

/* ============================================================ optics */
export function optics(ctx) {
  let kind = ctx.pref("kind", "convex");
  const f = num({ value: "10", "aria-label": "Focal length" }), dO = num({ value: "30", "aria-label": "Object distance" }), hO = num({ value: "4", "aria-label": "Object height" });
  prefs(ctx, { f, dO, hO });
  const out = h("div.stack"), err = errorBox();
  const run = () => {
    let F = Math.abs(Number(f.value)); const D = Number(dO.value), Ho = Number.isFinite(Number(hO.value)) && Math.abs(Number(hO.value)) < 1e12 ? Number(hO.value) || 1 : 1;
    if (!(F > 0 && D > 0 && F < 1e12 && D < 1e12)) { err.show("Enter a focal length and object distance above 0 (and below a trillion)."); out.replaceChildren(); return; }
    err.show("");
    if (kind === "concave-lens" || kind === "convex-mirror") F = -F;
    const r = S.thinLens({ f: F, dO: D });
    const mirror = kind.includes("mirror");
    const img = Number.isFinite(r.dI) ? (r.real ? (mirror ? "real, in front of the mirror" : "real, on the far side") : (mirror ? "virtual, behind the mirror" : "virtual, same side as the object")) : "at infinity (no image forms)";
    out.replaceChildren(raySVG(F, D, r.dI, Ho, r.m, mirror),
      kvList([kv("Image distance", Number.isFinite(r.dI) ? g(r.dI, 4) : "∞", { big: true }), kv("Magnification", Number.isFinite(r.m) ? g(r.m, 4) + "×" : "∞"), kv("Image height", Number.isFinite(r.m) ? g(Ho * r.m, 4) : "∞"),
        kv("Image is", Number.isFinite(r.dI) ? `${img}, ${r.upright ? "upright" : "upside down"}, ${r.size}` : img), kv("Power", `${g(100 / F, 4)} dioptres (if distances are in cm)`)]),
      h("p.small.muted", "1/f = 1/dₒ + 1/dᵢ. Negative image distance = virtual image. Distances in any one unit."));
  };
  const raySVG = (F, D, dI, Ho, m, mirror) => {
    const span = Math.max(D, Math.abs(F) * 2, Number.isFinite(dI) ? Math.abs(dI) : 0) * 1.15, W = 340, Hh = 180, cx = W / 2, cy = Hh / 2, k = (W / 2 - 10) / span;
    const hs = Math.min(1, 60 / Math.max(Math.abs(Ho), Number.isFinite(m) ? Math.abs(Ho * m) : 0, 1)) * 1;
    const X = (d) => cx + d * k, Y = (y) => cy - y * hs;
    const ox = X(-D), oy = Y(Ho);
    const ix = Number.isFinite(dI) ? (mirror ? X(-dI) : X(dI)) : null, iy = Number.isFinite(m) ? Y(Ho * m) : null;
    let rays = `<line x1="${ox}" y1="${oy}" x2="${cx}" y2="${oy}" class="r4-ray"/>`;
    if (ix != null) rays += `<line x1="${cx}" y1="${oy}" x2="${ix}" y2="${iy}" class="r4-ray${(dI < 0) ? " r4-virt" : ""}"/><line x1="${ox}" y1="${oy}" x2="${ix}" y2="${iy}" class="r4-ray2${(dI < 0) ? " r4-virt" : ""}"/>`;
    const obj = mirror ? "" : "";
    return h("div.r4-svg.r4-chart", { html: `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Ray diagram"><line x1="0" y1="${cy}" x2="${W}" y2="${cy}" class="r4-axis"/>
      ${mirror ? `<path d="M${cx} 20 Q${cx + (F > 0 ? 10 : -10)} ${cy} ${cx} ${Hh - 20}" class="r4-lens"/>` : `<ellipse cx="${cx}" cy="${cy}" rx="${F > 0 ? 7 : 3}" ry="${cy - 18}" class="r4-lens"/>`}
      <circle cx="${X(mirror ? -F : F)}" cy="${cy}" r="3" class="r4-focal"/><circle cx="${X(mirror ? F : -F)}" cy="${cy}" r="3" class="r4-focal"/><text x="${X(mirror ? -F : F)}" y="${cy + 14}" class="r4-small">F</text>
      ${rays}<line x1="${ox}" y1="${cy}" x2="${ox}" y2="${oy}" class="r4-obj"/>${ix != null && iy != null ? `<line x1="${ix}" y1="${cy}" x2="${ix}" y2="${iy}" class="r4-img${dI < 0 ? " r4-virt" : ""}"/>` : ""}${obj}</svg>` });
  };
  live([f, dO, hO], run);
  return h("div.stack", seg([["convex", "Converging lens"], ["concave-lens", "Diverging lens"], ["concave-mirror", "Concave mirror"], ["convex-mirror", "Convex mirror"]], kind, (v) => { kind = v; ctx.setPref("kind", v); run(); }, "Optic"),
    h("div.grid3", field("Focal length f", f), field("Object distance dₒ", dO), field("Object height", hO)), err, out);
}

/* ============================================================ decibels */
export function decibel(ctx) {
  let mode = ctx.pref("mode", "add");
  const box = h("div.stack");
  const render = () => {
    const out = h("div.stack");
    if (mode === "add") {
      const t = input({ value: ctx.pref("levels", "80, 80, 75"), "aria-label": "Levels in dB" });
      const run = () => { ctx.setPref("levels", t.value); const L = t.value.split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isFinite).slice(0, 10000); out.replaceChildren(L.length ? kvList([kv("Combined level", `${g(S.addLevels(L), 4)} dB`, { big: true }), kv("Loudest single source", `${g(L.reduce((m, x) => Math.max(m, x), -Infinity), 6)} dB`)]) : emptyNote("Type some levels.")); };
      live([t], run);
      box.replaceChildren(field("Sound levels to add (dB)", t, "Two equal sources add 3 dB, not double the number."), out);
    } else if (mode === "ratio") {
      const r = num({ value: ctx.pref("ratio", "2"), "aria-label": "Ratio" }), d = num({ value: ctx.pref("db", "6"), "aria-label": "Decibels" });
      const run = () => { ctx.setPref("ratio", r.value); ctx.setPref("db", d.value); const R = Number(r.value), D = Number(d.value);
        out.replaceChildren(kvList([R > 0 ? kv(`Power ratio ${g(R)} →`, `${g(S.powerDb(R), 4)} dB`) : null, R > 0 ? kv(`Amplitude (voltage) ratio ${g(R)} →`, `${g(S.ampDb(R), 4)} dB`) : null,
          Number.isFinite(D) ? kv(`${g(D)} dB as a power ratio`, `${g(S.dbToPower(D), 5)}×`) : null, Number.isFinite(D) ? kv(`${g(D)} dB as an amplitude ratio`, `${g(S.dbToAmp(D), 5)}×`) : null].filter(Boolean))); };
      live([r, d], run);
      box.replaceChildren(h("div.grid2", field("Ratio", r), field("Decibels", d)), out);
    } else {
      const L1 = num({ value: ctx.pref("L1", "90"), "aria-label": "Level" }), r1 = num({ value: ctx.pref("r1", "1"), "aria-label": "Distance 1" }), r2 = num({ value: ctx.pref("r2", "10"), "aria-label": "Distance 2" });
      const run = () => { ctx.setPref("L1", L1.value); ctx.setPref("r1", r1.value); ctx.setPref("r2", r2.value); const a = Number(L1.value), b = Number(r1.value), c = Number(r2.value);
        out.replaceChildren(b > 0 && c > 0 ? kvList([kv(`Level at ${g(c)}`, `${g(S.levelAtDistance(a, b, c), 4)} dB`, { big: true }), kv("Rule of thumb", "−6 dB each time the distance doubles (free field)")]) : emptyNote("Enter distances above 0.")); };
      live([L1, r1, r2], run);
      box.replaceChildren(h("div.grid3", field("Level (dB)", L1), field("Measured at distance", r1), field("New distance", r2)), out);
    }
  };
  render();
  return h("div.stack", seg([["add", "Add levels"], ["ratio", "Ratio ⇄ dB"], ["dist", "Distance"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Calculator"), box,
    card(h("h3", "Typical sound levels"), table([["dB", "Example"], ...S.SOUND_LEVELS.map(([d, t]) => [String(d), t])])));
}

/* ============================================================ planets */
export function planets(ctx) {
  const kg = num({ value: ctx.pref("kg", "70"), "aria-label": "Your weight on Earth" });
  const bd = input({ type: "date", value: ctx.pref("bd", "2000-01-01"), "aria-label": "Birthday" });
  const jump = num({ value: ctx.pref("jump", "0.5"), "aria-label": "Jump height on Earth (m)" });
  const out = h("div");
  const run = () => {
    ctx.setPref("kg", kg.value); ctx.setPref("bd", bd.value); ctx.setPref("jump", jump.value);
    const w = Number(kg.value), days = bd.value ? (Date.now() - new Date(bd.value)) / 864e5 : NaN, j = Number(jump.value);
    out.replaceChildren(table([["Body", "Your weight", "Your age", "Jump", "Gravity", "Day length", "Year"], ...S.PLANETS.map(([n, gr, per, day]) => [
      h("strong", n), Number.isFinite(w) ? `${fmtN(S.weightOn(w, gr), { max: 1 })}` : "—", per && Number.isFinite(days) && days > 0 ? fmtN(S.ageOn(days, per), { max: 2 }) : "—",
      Number.isFinite(j) && j > 0 ? `${fmtN(j * 9.80665 / gr, { max: 2 })} m` : "—", `${fmtN(gr / 9.80665, { max: 2 })} g`, day >= 48 ? `${fmtN(day / 24, { max: 1 })} Earth days` : `${fmtN(day, { max: 1 })} h`,
      per ? (per >= 730 ? `${fmtN(per / 365.256, { max: 1 })} years` : `${fmtN(per, { max: 1 })} days`) : "—"])], { cls: "r4-planets" }),
      h("p.small.muted", "Weight is in the same unit you typed (it shows what a scale would read). Day = solar day. The Moon's “year” is its orbit around Earth; the Sun has no year here."));
  };
  live([kg, bd, jump], run);
  return h("div.stack", h("div.grid3", field("Weight on Earth", kg), field("Birthday", bd), field("Jump height on Earth (m)", jump)), out);
}

/* ============================================================ Punnett */
export function punnett(ctx) {
  const p1 = input({ value: ctx.pref("p1", "Aa"), "aria-label": "Parent 1 genotype", class: "mono" }), p2 = input({ value: ctx.pref("p2", "Aa"), "aria-label": "Parent 2 genotype", class: "mono" });
  const err = errorBox(), out = h("div.stack");
  const run = () => {
    ctx.setPref("p1", p1.value); ctx.setPref("p2", p2.value);
    try {
      const r = S.punnett(p1.value, p2.value); err.show("");
      const pct = (n) => `${fmtN((n / r.total) * 100, { max: 2 })}%`;
      out.replaceChildren(r.total <= 256 ? h("div.table-wrap", h("table.r4-punnett", h("thead", h("tr", h("th", ""), r.cols.map((c) => h("th", c)))), h("tbody", r.rows.map((row, i) => h("tr", h("th", row), r.grid[i].map((cell) => h("td", { class: /[A-Z]/.test(cell[0]) ? "r4-dom" : "" }, cell))))))) : null,
        card(h("h3", "Genotypes"), table([["Genotype", "Count", "Chance"], ...r.genotypes.map(([gt, n]) => [gt, `${n}/${r.total}`, pct(n)])])),
        card(h("h3", "Phenotypes"), table([["Phenotype", "Ratio", "Chance"], ...r.phenotypes.map(([ph, n]) => [ph.replace(/([A-Z])_/g, "$1 dominant · ").replace(/([a-z])\1/g, "$1 recessive · ").replace(/ · $/, ""), String(n), pct(n)])]), h("p.small.muted", `Ratio ${r.phenotypes.map((x) => x[1]).join(" : ")}. Upper case = dominant allele.`)));
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  };
  live([p1, p2], run);
  return h("div.stack", h("div.grid2", field("Parent 1", p1), field("Parent 2", p2)), h("div.chips.wrap-chips", [["Aa", "Aa"], ["AA", "aa"], ["Aa", "aa"], ["AaBb", "AaBb"], ["AaBb", "aabb"]].map(([a, b]) => h("button.chip", { type: "button", onclick: () => { p1.value = a; p2.value = b; run(); } }, `${a} × ${b}`))), err, out);
}

/* ============================================================ electronics */
export function electronics(ctx) {
  let mode = ctx.pref("mode", "divider");
  const box = h("div.stack");
  const render = () => {
    const out = h("div.stack"), err = errorBox();
    if (mode === "divider") {
      const vin = input({ value: ctx.pref("vin", "12"), "aria-label": "Input voltage" }), r1 = input({ value: ctx.pref("r1", "10k"), "aria-label": "R1" }), r2 = input({ value: ctx.pref("r2", "4.7k"), "aria-label": "R2" });
      const run = () => { ctx.setPref("vin", vin.value); ctx.setPref("r1", r1.value); ctx.setPref("r2", r2.value); const a = val(vin), b = val(r1), c = val(r2);
        out.replaceChildren(a != null && b > 0 && c > 0 ? kvList([kv("Vout = Vin × R2 / (R1 + R2)", formatSI(S.divider(a, b, c).Vout, "V"), { big: true }), kv("Current", formatSI(S.divider(a, b, c).I, "A")), kv("Power in R1 / R2", `${formatSI(S.divider(a, b, c).I ** 2 * b, "W")} / ${formatSI(S.divider(a, b, c).I ** 2 * c, "W")}`)]) : emptyNote("Enter Vin, R1 and R2.")); };
      live([vin, r1, r2], run);
      box.replaceChildren(h("div.grid3", field("Vin (V)", vin), field("R1 (top)", r1), field("R2 (bottom)", r2)), out, h("p.small.muted", "Unloaded output: anything connected to Vout changes it."));
    } else if (mode === "led") {
      const vs = input({ value: ctx.pref("vs", "5"), "aria-label": "Supply voltage" }), vf = input({ value: ctx.pref("vf", "2"), "aria-label": "LED forward voltage" }), i = input({ value: ctx.pref("i", "20m"), "aria-label": "LED current" }), n = num({ value: ctx.pref("n", "1"), "aria-label": "LEDs in series" });
      const run = () => { for (const [k, el] of [["vs", vs], ["vf", vf], ["i", i], ["n", n]]) ctx.setPref(k, el.value);
        try { const r = S.ledResistor(val(vs), val(vf), val(i), Number(n.value) || 1); err.show("");
          const e24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
          let next = null; for (let dec = 0.1; dec <= 1e6 && !next; dec *= 10) for (const e of e24) if (e * dec >= r.R - 1e-9) { next = e * dec; break; }
          out.replaceChildren(kvList([kv("Resistor", formatSI(r.R, "Ω"), { big: true }), next ? kv("Next standard value up (E24)", formatSI(next, "Ω")) : null, kv("Resistor power", `${formatSI(r.P, "W")} (use a ${r.P > 0.2 ? "½ W or bigger" : "¼ W"} resistor)`)].filter(Boolean)));
        } catch (e) { err.show(e.message); out.replaceChildren(); } };
      live([vs, vf, i, n], run);
      box.replaceChildren(h("div.grid2", field("Supply (V)", vs), field("LED voltage (red ≈2, blue/white ≈3)", vf), field("Current (20m = 20 mA)", i), field("LEDs in series", n)), err, out);
    } else if (mode === "smd") {
      const c = input({ value: ctx.pref("smd", "472"), "aria-label": "SMD code", class: "mono" });
      const run = () => { ctx.setPref("smd", c.value); try { const v = S.smdResistor(c.value); err.show(""); out.replaceChildren(kv("Resistance", formatSI(v, "Ω"), { big: true })); } catch (e) { err.show(e.message); out.replaceChildren(); } };
      live([c], run);
      box.replaceChildren(field("Code printed on the resistor", c, "3-digit (472), 4-digit (1002), R for the decimal point (4R7) or EIA-96 (01C)."), err, out);
    } else {
      const c = input({ value: ctx.pref("cap", "104K"), "aria-label": "Capacitor code", class: "mono" });
      const run = () => { ctx.setPref("cap", c.value); try { const r = S.capCode(c.value); err.show(""); out.replaceChildren(kvList([kv("Capacitance", formatSI(r.farads, "F"), { big: true }), kv("In pF / nF / µF", `${fmtN(r.pf)} pF · ${fmtN(r.pf / 1000, { sig: 6 })} nF · ${fmtN(r.pf / 1e6, { sig: 6 })} µF`), r.tolerance ? kv("Tolerance", r.tolerance) : null].filter(Boolean))); } catch (e) { err.show(e.message); out.replaceChildren(); } };
      live([c], run);
      box.replaceChildren(field("Code printed on the capacitor", c, "Two digits and a multiplier in picofarads: 104 = 10 × 10⁴ pF = 100 nF. A letter after it is the tolerance."), err, out);
    }
  };
  render();
  return h("div.stack", seg([["divider", "Voltage divider"], ["led", "LED resistor"], ["smd", "SMD resistor code"], ["cap", "Capacitor code"]], mode, (v) => { mode = v; ctx.setPref("mode", v); render(); }, "Helper"), box,
    h("p.small.muted", "Resistor colour bands and Ohm's law are in Physics calculators."));
}
