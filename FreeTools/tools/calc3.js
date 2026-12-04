// FreeTools round 3 (calc3): significant figures, ratios, triangle solver,
// area & volume, probability & combinations, normal distribution, regression,
// derivatives & integrals, complex numbers, bitwise & IEEE 754, sequences,
// modular arithmetic and a chart maker. Maths lives in lib/calc3.js.
import { h, downloadBlob, toast } from "../../core/core.js";
import { evaluate, compile, parse, evalTree } from "../lib/expr.js";
import { factorize, totient } from "../lib/numtheory.js";
import * as M from "../lib/calc3.js";
import { btn, field, input, num, textarea, select, seg, toggle, kv, kvList, fmtN, parseNum, shareRow, copyText, card, emptyNote, errorBox, table } from "../ui.js";

/* ------------------------------------------------------------------ helpers */
// A number as typed ("1,234.5", "12k") or a small expression ("pi/4", "2^10").
function val(el) {
  const s = String(el.value ?? el).trim();
  if (!s) return NaN;
  const n = parseNum(s);
  if (Number.isFinite(n)) return n;
  try { const v = evaluate(s); return typeof v === "number" ? v : NaN; } catch { return NaN; }
}
const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
const sup = (n) => String(n).split("").map((c) => SUP[c] ?? c).join("");
const f = (x, sig = 10) => (Number.isFinite(x) ? fmtN(x, { sig }) : x === Infinity ? "∞" : x === -Infinity ? "−∞" : "—");
const plain = (x, sig = 12) => (Number.isFinite(x) ? String(parseFloat(x.toPrecision(sig))) : f(x));
const fig = (svg, cls = "") => h("div.c3-plot" + cls, { html: svg });
const persist = (ctx, key, els) => {
  const saved = ctx.pref(key, {});
  for (const [k, el] of Object.entries(els)) if (saved[k] != null) el.value = saved[k];
  return () => ctx.setPref(key, Object.fromEntries(Object.entries(els).map(([k, el]) => [k, el.value])));
};
const onInput = (els, fn) => { for (const e of els) { e.addEventListener("input", fn); e.addEventListener("change", fn); } };
const bigText = (b) => { const s = b.toString(); return s.length > 60 ? `${s.slice(0, 24)}…${s.slice(-12)} (${s.length} digits)` : s.replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
const bigBox = (label, b) => typeof b === "string" ? h("div.c3-big", h("div.kv-l", label), h("div.c3-big-v.mono", b)) : h("div.c3-big", h("div.kv-l", label), h("div.c3-big-v.mono", { role: "button", tabindex: "0", title: "Copy all digits", onclick: () => copyText(b.toString()), onkeydown: (e) => { if (e.key === "Enter") copyText(b.toString()); } }, bigText(b)));
const themeColors = () => { const cs = getComputedStyle(document.body); return { text: cs.color || "#222", bg: cs.backgroundColor }; };

/* ============================================================ significant figures */
export function sigfig(ctx) {
  const x = input({ value: ctx.pref("x", "0.004560"), placeholder: "e.g. 0.004560 or 6.02e23", inputmode: "decimal", "aria-label": "Number" });
  let mode = ctx.pref("mode", "sig");
  const n = num({ value: ctx.pref("n", "3"), "aria-label": "How many", style: "max-width:110px" });
  const info = h("div.stack"), rounded = h("div.stack");
  const calc = () => {
    ctx.setPref("x", x.value); ctx.setPref("n", n.value); ctx.setPref("mode", mode);
    const s = x.value.trim().replace(/×\s*10\^?/, "e").replace(/\s/g, "");
    const v = Number(s.replace(/,/g, ""));
    if (!s || !Number.isFinite(v)) { info.replaceChildren(emptyNote("Type a number.")); rounded.replaceChildren(); return; }
    const c = M.countSigFigs(s);
    const cnt = c ? c.count : 15;
    const sci = M.sciParts(v, Math.max(1, cnt)), eng = M.sciParts(v, Math.max(1, cnt), true);
    info.replaceChildren(kvList([
      kv("Significant figures", c ? (c.ambiguous ? `${c.count} to ${c.max} (trailing zeros of a whole number are ambiguous; write ${M.sciParts(v, c.max).mantissa} × 10${sup(M.sciParts(v, c.max).exp)} to show ${c.max})` : String(c.count)) : "—", { big: true }),
      kv("Scientific notation", `${sci.mantissa} × 10${sup(sci.exp)}`, { big: true }),
      kv("Engineering notation", `${eng.mantissa} × 10${sup(eng.exp)}`),
      kv("E notation", `${sci.mantissa}e${sci.exp}`, { mono: true }),
      kv("Plain", M.plainNumber(v.toPrecision(Math.min(21, Math.max(cnt, 1))).replace("e+", "e")), { mono: true }),
    ]));
    const k = Math.max(mode === "sig" ? 1 : 0, Math.min(50, Math.round(val(n)) || 0));
    const r = mode === "sig" ? M.roundSig(v, k) : M.roundDecimals(v, k);
    const rows = [["Figures", "Rounded", "Scientific"]];
    for (let i = 1; i <= 8; i++) { const p = M.sciParts(v, i); rows.push([String(i), M.roundSig(v, i), `${p.mantissa} × 10${sup(p.exp)}`]); }
    rounded.replaceChildren(kvList([kv(mode === "sig" ? `Rounded to ${k} significant figure${k === 1 ? "" : "s"}` : `Rounded to ${k} decimal place${k === 1 ? "" : "s"}`, r, { big: true })]),
      shareRow(() => r), h("details", h("summary", "Rounded to 1-8 significant figures"), table(rows)));
  };
  onInput([x, n], calc);
  calc();
  return h("div.stack.narrow", field("Number", x), info,
    card(h("h3", "Round"), h("div.row.wrap", seg([["sig", "Significant figures"], ["dp", "Decimal places"]], mode, (v) => { mode = v; calc(); }, "Rounding"), n), rounded));
}

/* ======================================================================== ratio */
export function ratio(ctx) {
  // Proportion a : b = c : d
  const p = { a: input({ inputmode: "decimal", placeholder: "a", "aria-label": "a" }), b: input({ inputmode: "decimal", placeholder: "b", "aria-label": "b" }), c: input({ inputmode: "decimal", placeholder: "c", "aria-label": "c" }), d: input({ inputmode: "decimal", placeholder: "x", "aria-label": "d" }) };
  const save1 = persist(ctx, "prop", p);
  if (!p.a.value && !p.b.value && !p.c.value) { p.a.value = "3"; p.b.value = "4"; p.c.value = "9"; }
  const propOut = h("div");
  const calcP = () => {
    save1();
    const v = Object.fromEntries(Object.entries(p).map(([k, e]) => [k, e.value.trim() ? val(e) : null]));
    for (const e of Object.values(p)) e.classList.remove("c3-solved");
    const blanks = Object.entries(v).filter(([, x]) => x === null);
    if (blanks.length !== 1) { propOut.replaceChildren(emptyNote("Leave exactly one box empty; it is worked out.")); return; }
    const r = M.solveProportion(v.a, v.b, v.c, v.d);
    if (!Number.isFinite(r)) { propOut.replaceChildren(emptyNote("Can't solve: check for zeros.")); return; }
    const k = blanks[0][0];
    p[k].placeholder = plain(r); p[k].classList.add("c3-solved");
    const show = { ...v, [k]: r };
    propOut.replaceChildren(kvList([kv(`${k === "d" ? "x" : k} =`, plain(r), { big: true }), kv("Proportion", `${plain(show.a)} : ${plain(show.b)} = ${plain(show.c)} : ${plain(show.d)}`)]));
  };
  onInput(Object.values(p), calcP);
  // Simplify
  const sIn = input({ value: ctx.pref("simp", "1920:1080"), placeholder: "e.g. 1920:1080 or 2.5 : 7.5 : 10", "aria-label": "Ratio" });
  const sOut = h("div");
  const calcS = () => {
    ctx.setPref("simp", sIn.value);
    const parts = sIn.value.split(/\s*(?::|\/|,|x|×|\s)\s*/i).filter(Boolean).map((t) => val(t));
    if (parts.length < 2 || parts.some((x) => !Number.isFinite(x) || x < 0) || parts.every((x) => x === 0)) { sOut.replaceChildren(emptyNote("Type two or more numbers separated by colons.")); return; }
    const s = M.simplifyRatio(parts);
    const min = Math.min(...parts.filter((x) => x > 0));
    const name = parts.length === 2 ? M.aspectName(parts[0], parts[1]) : null;
    const tot = parts.reduce((a, b) => a + b, 0);
    sOut.replaceChildren(kvList([kv("Simplest form", s.join(" : "), { big: true }),
      kv("As 1 : n", parts.map((x) => plain(x / min, 6)).join(" : ")),
      parts.length === 2 ? kv("Decimal", plain(parts[0] / parts[1], 8)) : null,
      tot > 0 ? kv("Shares of the total", parts.map((x) => fmtN((x / tot) * 100, { max: 2 }) + "%").join(" · ")) : null,
      name ? kv("Aspect ratio", name) : null].filter(Boolean)));
  };
  sIn.addEventListener("input", calcS);
  // Aspect resize
  const ar = { w: num({ placeholder: "1920", "aria-label": "Original width" }), h: num({ placeholder: "1080", "aria-label": "Original height" }), nw: num({ placeholder: "New width", "aria-label": "New width" }), nh: num({ placeholder: "New height", "aria-label": "New height" }) };
  const save3 = persist(ctx, "ar", ar);
  if (!ar.w.value) { ar.w.value = "1920"; ar.h.value = "1080"; ar.nw.value = "1280"; }
  const arOut = h("div");
  let last = ar.nh.value && !ar.nw.value ? "nh" : "nw";
  ar.nw.addEventListener("input", () => { last = "nw"; ar.nh.value = ""; });
  ar.nh.addEventListener("input", () => { last = "nh"; ar.nw.value = ""; });
  const calcA = () => {
    save3();
    const W = val(ar.w), H = val(ar.h);
    if (!(W > 0 && H > 0 && W < 1e15 && H < 1e15)) { arOut.replaceChildren(emptyNote("Enter the original width and height.")); return; }
    const r = M.aspectResize(W, H, last === "nw" ? { width: val(ar.nw) } : { height: val(ar.nh) });
    const s = M.simplifyRatio([W, H]);
    arOut.replaceChildren(kvList([r && Number.isFinite(r.width) && Number.isFinite(r.height) ? kv("New size", `${plain(r.width, 8)} × ${plain(r.height, 8)}`, { big: true }) : null,
      r && Number.isFinite(r.width) && Number.isFinite(r.height) ? kv("Rounded to whole pixels", `${Math.round(r.width)} × ${Math.round(r.height)}`) : null,
      kv("Aspect ratio", `${M.aspectName(W, H) || s.join(":")} (${plain(W / H, 6)} : 1)`)].filter(Boolean)));
  };
  onInput(Object.values(ar), calcA);
  calcP(); calcS(); calcA();
  return h("div.stack.narrow",
    card(h("h3", "Proportion"), h("div.c3-prop", p.a, h("span", ":"), p.b, h("span", "="), p.c, h("span", ":"), p.d), propOut),
    card(h("h3", "Simplify a ratio"), sIn, sOut),
    card(h("h3", "Resize keeping the aspect ratio"), h("div.grid2", field("Original width", ar.w), field("Original height", ar.h), field("New width", ar.nw), field("…or new height", ar.nh)), arOut));
}

/* ===================================================================== triangle */
function triangleSVG(t) {
  // A at origin, B along x, C above.
  const A = [0, 0], B = [t.c, 0], Cp = [t.b * Math.cos((t.A * Math.PI) / 180), t.b * Math.sin((t.A * Math.PI) / 180)];
  const xs = [A[0], B[0], Cp[0]], ys = [A[1], B[1], Cp[1]];
  const minX = Math.min(...xs), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const W = 320, H = 220, pad = 34, s = Math.min((W - 2 * pad) / (maxX - minX || 1), (H - 2 * pad) / (maxY || 1));
  const P = ([x, y]) => [pad + (x - minX) * s + ((W - 2 * pad) - (maxX - minX) * s) / 2, H - pad - y * s];
  const [a, b, c] = [P(A), P(B), P(Cp)];
  const mid = (p, q, off) => { const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3; const dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy) || 1; return [mx + (dx / d) * off, my + (dy / d) * off]; };
  const lab = (p, text, cls = "") => `<text x="${p[0].toFixed(1)}" y="${(p[1] + 5).toFixed(1)}" text-anchor="middle" class="${cls}">${text}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" class="c3-tri" role="img" aria-label="Triangle drawing"><polygon points="${[a, b, c].map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ")}" /><g>${lab(mid(b, c, 16), "a", "side")}${lab(mid(a, c, 16), "b", "side")}${lab(mid(a, b, 16), "c", "side")}${lab(mid(a, a, 0).map((v, i) => v + (i ? 14 : -14)), "A")}${lab([b[0] + 14, b[1] + 14], "B")}${lab([c[0], c[1] - 14], "C")}</g></svg>`;
}
export function triangle(ctx) {
  const keys = ["a", "b", "c", "A", "B", "C"];
  const els = Object.fromEntries(keys.map((k) => [k, input({ inputmode: "decimal", placeholder: "?", "aria-label": k === k.toLowerCase() ? `Side ${k}` : `Angle ${k} in degrees` })]));
  const save = persist(ctx, "v", els);
  if (keys.every((k) => !els[k].value)) { els.a.value = "3"; els.b.value = "4"; els.C.value = "90"; }
  const err = errorBox(), out = h("div.stack");
  const calc = () => {
    save();
    const g = Object.fromEntries(keys.filter((k) => els[k].value.trim()).map((k) => [k, val(els[k])]));
    for (const k of keys) els[k].classList.remove("c3-solved");
    if (Object.values(g).some((v) => !Number.isFinite(v))) { err.show("One of the values isn't a number."); out.replaceChildren(); return; }
    let sols;
    try { sols = M.solveTriangle(g); err.show(""); } catch (e) { err.show(Object.keys(g).length < 3 ? "" : e.message); out.replaceChildren(Object.keys(g).length < 3 ? emptyNote(`Enter ${3 - Object.keys(g).length} more value${Object.keys(g).length === 2 ? "" : "s"}.`) : ""); for (const k of keys) els[k].placeholder = "?"; return; }
    for (const k of keys) if (!(k in g)) { els[k].placeholder = plain(sols[0][k], 6); els[k].classList.add("c3-solved"); }
    out.replaceChildren(...sols.map((t, i) => card(
      sols.length > 1 ? h("h3", `Triangle ${i + 1} of 2`) : null,
      h("div.c3-tri-row", fig(triangleSVG(t), ".c3-tri-wrap"),
        kvList([kv("Sides a · b · c", `${plain(t.a, 6)} · ${plain(t.b, 6)} · ${plain(t.c, 6)}`),
          kv("Angles A · B · C", `${plain(t.A, 6)}° · ${plain(t.B, 6)}° · ${plain(t.C, 6)}°`),
          kv("Area", plain(t.area, 8), { big: true }), kv("Perimeter", plain(t.perimeter, 8)),
          kv("Heights to a · b · c", `${plain(t.ha, 6)} · ${plain(t.hb, 6)} · ${plain(t.hc, 6)}`),
          kv("Inradius · circumradius", `${plain(t.inradius, 6)} · ${plain(t.circumradius, 6)}`),
          kv("Type", [Math.abs(t.A - 90) < 1e-7 || Math.abs(t.B - 90) < 1e-7 || Math.abs(t.C - 90) < 1e-7 ? "right" : Math.max(t.A, t.B, t.C) > 90 ? "obtuse" : "acute",
            Math.abs(t.a - t.b) < 1e-9 && Math.abs(t.b - t.c) < 1e-9 ? "equilateral" : Math.abs(t.a - t.b) < 1e-9 || Math.abs(t.b - t.c) < 1e-9 || Math.abs(t.a - t.c) < 1e-9 ? "isosceles" : "scalene"].join(", "))])))),
    sols.length > 1 ? h("p.small.muted", "Two triangles fit these values (the ambiguous side-side-angle case).") : null);
  };
  onInput(Object.values(els), calc);
  calc();
  const cell = (k, label) => field(label, els[k]);
  return h("div.stack.narrow",
    h("div.c3-tri-in", h("div.grid3", cell("a", "Side a"), cell("b", "Side b"), cell("c", "Side c"), cell("A", "Angle A (°)"), cell("B", "Angle B (°)"), cell("C", "Angle C (°)")),
      h("p.small.muted", "Side a is opposite angle A, and so on. Values can be expressions like sqrt(2)."),
      h("div.row.wrap", btn("close", "Clear", () => { for (const k of keys) { els[k].value = ""; } calc(); els.a.focus(); }, "ghost sm"),
        btn("", "Right triangle (C = 90°)", () => { for (const k of keys) els[k].value = ""; els.C.value = "90"; calc(); els.a.focus(); }, "ghost sm"))),
    err, out);
}

/* ===================================================================== geometry */
export function geometry(ctx) {
  let shape = ctx.pref("shape", "circle");
  const unit = input({ value: ctx.pref("unit", "cm"), "aria-label": "Unit", style: "max-width:110px", placeholder: "unit" });
  const dimsBox = h("div.grid3"), out = h("div.stack");
  let els = {};
  const saved = ctx.pref("dims", {});
  const renderDims = () => {
    const s = M.SHAPES[shape];
    els = Object.fromEntries(s.d.map(([k, label]) => [k, num({ value: saved[shape]?.[k] ?? "", placeholder: "0", "aria-label": label })]));
    dimsBox.replaceChildren(...s.d.map(([k, label]) => field(label + (k === "deg" || k === "n" ? "" : unit.value ? ` (${unit.value})` : ""), els[k])));
    onInput(Object.values(els), calc);
    calc();
  };
  const calc = () => {
    ctx.setPref("shape", shape); ctx.setPref("unit", unit.value);
    saved[shape] = Object.fromEntries(Object.entries(els).map(([k, e]) => [k, e.value])); ctx.setPref("dims", saved);
    const s = M.SHAPES[shape], r = M.shapeCalc(shape, Object.fromEntries(Object.entries(els).map(([k, e]) => [k, val(e)])));
    if (!r) { out.replaceChildren(emptyNote("Enter every size."), h("p.small.muted", s.formula)); return; }
    const u = unit.value.trim();
    const names = { area: ["Area", 2], perimeter: ["Perimeter", 1], volume: ["Volume", 3], surface: ["Surface area", 2], diameter: ["Diameter", 1], diagonal: ["Diagonal", 1], arc: ["Arc length", 1], lateral: ["Side (lateral) area", 2], slant: ["Slant height", 1] };
    out.replaceChildren(kvList(Object.entries(r).filter(([, v]) => Number.isFinite(v)).map(([k, v]) => kv(names[k][0], `${f(v)}${u ? " " + u + (names[k][1] > 1 ? sup(names[k][1]) : "") : ""}`, { big: k === "area" || k === "volume" }))),
      h("p.small.muted.mono", s.formula));
  };
  unit.addEventListener("input", () => renderDims());
  const sel = select(Object.entries(M.SHAPES).map(([k, s]) => [k, s.name]), shape, (v) => { shape = v; renderDims(); }, { "aria-label": "Shape" });
  renderDims();
  return h("div.stack.narrow", h("div.row.wrap", field("Shape", sel), field("Unit", unit)), dimsBox, out);
}

/* ================================================================ combinatorics */
export function combinatorics(ctx) {
  const n = num({ value: ctx.pref("n", "49"), "aria-label": "n" }), r = num({ value: ctx.pref("r", "6"), "aria-label": "r" });
  const cOut = h("div.stack");
  const calcC = () => {
    ctx.setPref("n", n.value); ctx.setPref("r", r.value);
    const N = val(n), R = val(r);
    if (!Number.isInteger(N) || !Number.isInteger(R) || N < 0 || R < 0) { cOut.replaceChildren(emptyNote("n and r must be whole numbers ≥ 0.")); return; }
    if (N > 20000) { cOut.replaceChildren(emptyNote("Keep n at 20000 or less.")); return; }
    if (R > 1e9) { cOut.replaceChildren(emptyNote("Keep r at a billion or less.")); return; }
    const nc = M.nCrBig(N, R);
    cOut.replaceChildren(
      bigBox(`Combinations C(${N}, ${R}): order doesn't matter`, nc),
      bigBox(`Permutations P(${N}, ${R}): order matters`, M.nPrBig(N, R)),
      bigBox("Combinations with repetition", M.comboRep(N, R)),
      bigBox(`Permutations with repetition (${N}^${R})`, R > 20000 && N > 1 ? `Too big to show (about 10^${fmtN(Math.round(R * Math.log10(N)))})` : M.permRep(N, R)),
      bigBox(`${N}!`, M.factBig(N)),
      nc > 0n ? h("p.small.muted", `Chance of one particular combination: 1 in ${bigText(nc)}${nc < 10n ** 15n ? ` (${(1 / Number(nc)).toExponential(3)})` : ""}.`) : null);
  };
  onInput([n, r], calcC);
  // Binomial
  const bn = num({ value: ctx.pref("bn", "10"), "aria-label": "Number of tries" }), bk = num({ value: ctx.pref("bk", "3"), "aria-label": "Successes" }), bp = input({ value: ctx.pref("bp", "0.5"), inputmode: "decimal", "aria-label": "Chance of success" });
  const bOut = h("div");
  const pct = (x) => `${fmtN(x * 100, { sig: 6 })}%`;
  const prob = (s) => { const t = String(s).trim(); if (/%$/.test(t)) return parseNum(t.slice(0, -1)) / 100; return val(t); };
  const calcB = () => {
    ctx.setPref("bn", bn.value); ctx.setPref("bk", bk.value); ctx.setPref("bp", bp.value);
    const N = val(bn), K = val(bk), P = prob(bp.value);
    if (!(Number.isInteger(N) && N >= 0 && N <= 1e6 && Number.isInteger(K) && K >= 0 && P >= 0 && P <= 1)) { bOut.replaceChildren(emptyNote("Tries and successes are whole numbers; the chance is between 0 and 1 (or a %).")); return; }
    const b = M.binomial(N, K, P);
    bOut.replaceChildren(kvList([kv(`Exactly ${K}`, pct(b.exactly), { big: true }), kv(`At most ${K}`, pct(b.atMost)), kv(`At least ${K}`, pct(b.atLeast)), kv(`Fewer than ${K}`, pct(b.less)), kv(`More than ${K}`, pct(b.more)), kv("Expected successes · std dev", `${f(b.mean, 6)} · ${f(b.sd, 6)}`)]));
  };
  onInput([bn, bk, bp], calcB);
  // Odds
  const oIn = input({ value: ctx.pref("odds", "1/6"), placeholder: "0.25, 25%, 1/4 or odds 1:3", "aria-label": "Probability or odds" });
  const oOut = h("div");
  const calcO = () => {
    ctx.setPref("odds", oIn.value);
    const t = oIn.value.trim();
    let p = NaN;
    const m = /^(\d*\.?\d+)\s*:\s*(\d*\.?\d+)$/.exec(t);
    if (m) p = +m[1] / (+m[1] + +m[2]); else p = prob(t);
    const o = M.oddsFromP(p);
    if (!o) { oOut.replaceChildren(emptyNote("Type a probability between 0 and 1, a percentage, or odds like 1:3.")); return; }
    oOut.replaceChildren(kvList([kv("Probability", `${plain(p, 8)} (${pct(p)})`, { big: true }), kv("Odds in favour", o.for), kv("Odds against", o.against), kv("Decimal odds (payout per 1)", plain(o.decimal, 6)), kv("1 in …", plain(1 / p, 6))]));
  };
  oIn.addEventListener("input", calcO);
  calcC(); calcB(); calcO();
  return h("div.stack.narrow",
    card(h("h3", "Combinations & permutations"), h("div.grid2", field("n (items to choose from)", n), field("r (how many you pick)", r)), cOut),
    card(h("h3", "Binomial probability"), h("div.grid3", field("Tries (n)", bn), field("Successes (k)", bk), field("Chance each try", bp)), bOut),
    card(h("h3", "Probability ⇄ odds"), oIn, oOut));
}

/* ======================================================================= normal */
export function normal(ctx) {
  const mu = input({ value: ctx.pref("mu", "0"), inputmode: "decimal", "aria-label": "Mean" }), sd = input({ value: ctx.pref("sd", "1"), inputmode: "decimal", "aria-label": "Standard deviation" });
  const x1 = input({ value: ctx.pref("x1", "1.96"), inputmode: "decimal", "aria-label": "Value" }), x2 = input({ value: ctx.pref("x2", "-1.96"), inputmode: "decimal", "aria-label": "Second value" });
  const pIn = input({ value: ctx.pref("p", "95"), inputmode: "decimal", "aria-label": "Percentile" });
  let mode = ctx.pref("mode", "below");
  const inputs = h("div.grid2"), out = h("div.stack");
  const renderInputs = () => inputs.replaceChildren(
    mode === "pct" ? field("Percentile (%)", pIn) : field(mode === "between" || mode === "outside" ? "From" : "Value (x)", mode === "between" || mode === "outside" ? x2 : x1),
    mode === "between" || mode === "outside" ? field("To", x1) : null);
  const calc = () => {
    for (const [k, e] of [["mu", mu], ["sd", sd], ["x1", x1], ["x2", x2], ["p", pIn]]) ctx.setPref(k, e.value);
    ctx.setPref("mode", mode);
    const m = val(mu), s = val(sd);
    if (!Number.isFinite(m) || !(s > 0)) { out.replaceChildren(emptyNote("Enter a mean and a standard deviation above 0.")); return; }
    const pct = (p) => `${fmtN(p * 100, { sig: 7 })}%`;
    let rows = [], fill = null;
    const xmin = m - 4 * s, xmax = m + 4 * s;
    if (mode === "pct") {
      const p = val(pIn) / 100;
      if (!(p > 0 && p < 1)) { out.replaceChildren(emptyNote("The percentile must be between 0 and 100.")); return; }
      const z = M.ppf(p), x = m + z * s;
      rows = [kv(`Value at the ${fmtN(p * 100, { sig: 6 })}th percentile`, plain(x, 8), { big: true }), kv("z-score", plain(z, 8)), kv("Two-sided interval with this much in the middle", `${plain(m + M.ppf((1 - p) / 2) * s, 7)} to ${plain(m - M.ppf((1 - p) / 2) * s, 7)}`)];
      fill = [{ from: xmin, to: x }];
    } else {
      const a = val(x1), b = val(x2);
      if (!Number.isFinite(a) || ((mode === "between" || mode === "outside") && !Number.isFinite(b))) { out.replaceChildren(emptyNote("Enter the value(s).")); return; }
      const lo = Math.min(a, b), hi = Math.max(a, b);
      const z = (a - m) / s;
      if (mode === "below") { const p = M.normCdf(a, m, s); rows = [kv(`P(X < ${plain(a)})`, pct(p), { big: true }), kv("z-score", plain(z, 8)), kv("Percentile", fmtN(p * 100, { sig: 6 }))]; fill = [{ from: xmin, to: a }]; }
      else if (mode === "above") { const p = 1 - M.normCdf(a, m, s); rows = [kv(`P(X > ${plain(a)})`, pct(p), { big: true }), kv("z-score", plain(z, 8)), kv("One-tailed p-value", plain(p, 6))]; fill = [{ from: a, to: xmax }]; }
      else if (mode === "between") { const p = M.normCdf(hi, m, s) - M.normCdf(lo, m, s); rows = [kv(`P(${plain(lo)} < X < ${plain(hi)})`, pct(p), { big: true }), kv("z-scores", `${plain((lo - m) / s, 6)} and ${plain((hi - m) / s, 6)}`)]; fill = [{ from: lo, to: hi }]; }
      else { const p = 1 - (M.normCdf(hi, m, s) - M.normCdf(lo, m, s)); rows = [kv(`P(X < ${plain(lo)} or X > ${plain(hi)})`, pct(p), { big: true }), kv("z-scores", `${plain((lo - m) / s, 6)} and ${plain((hi - m) / s, 6)}`)]; fill = [{ from: xmin, to: lo }, { from: hi, to: xmax }]; }
    }
    const pdf = (x) => M.normPdf(x, m, s);
    const svg = M.plotSVG({ xmin, xmax, ymin: 0, ymax: pdf(m) * 1.12, curves: [{ f: pdf }], fills: fill.map((r) => ({ f: pdf, from: r.from, to: r.to })), w: 600, h: 260 });
    out.replaceChildren(kvList(rows), fig(svg), h("p.small.muted", "About 68% of values fall within 1 standard deviation of the mean, 95% within 1.96 and 99.7% within 3."));
  };
  onInput([mu, sd, x1, x2, pIn], calc);
  renderInputs(); calc();
  return h("div.stack.narrow",
    h("div.grid2", field("Mean (μ)", mu), field("Standard deviation (σ)", sd)),
    seg([["below", "Below x"], ["above", "Above x"], ["between", "Between"], ["outside", "Outside"], ["pct", "Value for a percentile"]], mode, (v) => { mode = v; renderInputs(); calc(); }, "Find"),
    inputs, out);
}

/* =================================================================== regression */
export function regression(ctx) {
  const ta = textarea({ rows: 7, value: ctx.pref("data", "1, 2.1\n2, 3.9\n3, 6.2\n4, 7.8\n5, 10.1\n6, 12.2"), placeholder: "x, y (one pair per line)", "aria-label": "x,y pairs" });
  let model = ctx.pref("model", "linear");
  const px = input({ value: ctx.pref("px", ""), inputmode: "decimal", placeholder: "x", "aria-label": "Predict at x", style: "max-width:160px" });
  const err = errorBox(), out = h("div.stack"), pred = h("div");
  let fit = null;
  const calcPred = () => {
    ctx.setPref("px", px.value);
    const x = val(px);
    pred.replaceChildren(fit && Number.isFinite(x) ? kvList([kv(`Predicted y at x = ${plain(x)}`, plain(fit.predict(x), 8), { big: true })]) : "");
  };
  const calc = () => {
    ctx.setPref("data", ta.value); ctx.setPref("model", model);
    const pts = M.parsePairs(ta.value);
    try { fit = M.regress(pts, model); err.show(""); } catch (e) { fit = null; err.show(pts.length ? e.message : ""); out.replaceChildren(pts.length ? "" : emptyNote("Paste x, y pairs, one per line.")); calcPred(); return; }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    let xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys);
    const px_ = (xmax - xmin) * 0.08 || 1, py = (ymax - ymin) * 0.12 || 1;
    xmin -= px_; xmax += px_; ymin -= py; ymax += py;
    const svg = M.plotSVG({ xmin, xmax, ymin, ymax, curves: [{ f: fit.predict }], points: pts, w: 600, h: 320 });
    const lin = model === "linear" ? M.regress(pts, "linear") : null;
    out.replaceChildren(kvList([kv("Best fit", fit.equation, { big: true, mono: true }),
      kv("R² (share of variation explained)", plain(fit.r2, 6)),
      lin ? kv("Correlation r", `${plain(lin.r, 6)} (${Math.abs(lin.r) > 0.8 ? "strong" : Math.abs(lin.r) > 0.5 ? "moderate" : Math.abs(lin.r) > 0.3 ? "weak" : "very weak or none"}${lin.r > 0 ? ", positive" : lin.r < 0 ? ", negative" : ""})`) : null,
      kv("Points", String(pts.length))].filter(Boolean)), fig(svg), shareRow(() => `${fit.equation} (R² = ${plain(fit.r2, 6)}, n = ${pts.length})`));
    calcPred();
  };
  ta.addEventListener("input", calc); px.addEventListener("input", calcPred);
  calc();
  return h("div.stack.narrow", field("Data (x, y per line)", ta),
    seg([["linear", "Linear"], ["quad", "Quadratic"], ["exp", "Exponential"], ["power", "Power"], ["log", "Logarithmic"]], model, (v) => { model = v; calc(); }, "Model"),
    err, out, card(h("h3", "Predict"), field("x", px), pred));
}

/* ===================================================================== calculus */
export function calculus(ctx) {
  const fx = input({ value: ctx.pref("f", "x^2*sin(x)"), placeholder: "f(x), e.g. x^3 - 2x", "aria-label": "Function of x", class: "mono" });
  const at = input({ value: ctx.pref("at", "1"), inputmode: "decimal", "aria-label": "Point" });
  const ia = input({ value: ctx.pref("ia", "0"), inputmode: "decimal", "aria-label": "From" }), ib = input({ value: ctx.pref("ib", "pi"), inputmode: "decimal", "aria-label": "To" });
  const la = input({ value: ctx.pref("la", "0"), "aria-label": "Limit point", placeholder: "0, inf or -inf" });
  const sa = num({ value: ctx.pref("sa", "1"), "aria-label": "Sum from" }), sb = num({ value: ctx.pref("sb", "100"), "aria-label": "Sum to" });
  const err = errorBox(), dOut = h("div"), iOut = h("div"), lOut = h("div"), sOut = h("div"), plot = h("div");
  const calc = () => {
    for (const [k, e] of [["f", fx], ["at", at], ["ia", ia], ["ib", ib], ["la", la], ["sa", sa], ["sb", sb]]) ctx.setPref(k, e.value);
    let tree, F, d, d2, dF;
    try {
      tree = parse(fx.value);
      F = (x) => { try { return evalTree(tree, { vars: { x } }); } catch { return NaN; } };
      F(1);
      evalTree(tree, { vars: { x: 0.5 } });
      err.show("");
    } catch (e) { err.show(fx.value.trim() ? e.message : ""); [dOut, iOut, lOut, sOut, plot].forEach((el) => el.replaceChildren()); return; }
    try { d = M.derivative(fx.value); d2 = M.derivative(d.text); dF = (x) => { try { return evalTree(d.tree, { vars: { x } }); } catch { return NaN; } }; }
    catch (e) { d = null; dF = (x) => M.numDerivative(F, x); }
    const a = val(at);
    const fa = F(a), sl = Number.isFinite(a) ? dF(a) : NaN;
    dOut.replaceChildren(kvList([
      d ? kv("f′(x)", d.text, { big: true, mono: true }) : kv("f′(x)", "Can't find a formula; using numbers only"),
      d2 ? kv("f″(x)", d2.text, { mono: true }) : null,
      Number.isFinite(a) ? kv(`f(${plain(a)})`, plain(fa, 10)) : null,
      Number.isFinite(a) ? kv(`f′(${plain(a)}) (slope)`, plain(sl, 10)) : null,
      Number.isFinite(a) && Number.isFinite(sl) && Number.isFinite(fa) ? kv("Tangent line", `y = ${plain(sl, 8)}x ${fa - sl * a < 0 ? "−" : "+"} ${plain(Math.abs(fa - sl * a), 8)}`, { mono: true }) : null].filter(Boolean)));
    const A = val(ia), B = val(ib);
    let I = NaN;
    if (Number.isFinite(A) && Number.isFinite(B)) { I = M.integrate(F, A, B); }
    iOut.replaceChildren(kvList([kv(`∫ from ${ia.value} to ${ib.value} of f(x) dx`, Number.isFinite(I) ? plain(I, 10) : "No finite value here (it may not converge)", { big: true })]));
    const lt = la.value.trim().toLowerCase();
    const L = /^[+]?(inf|infinity|∞)$/.test(lt) ? Infinity : /^-(inf|infinity|∞)$/.test(lt) ? -Infinity : val(la);
    if (lt && !Number.isNaN(L)) {
      const r = M.limit(F, L);
      lOut.replaceChildren(kvList([kv(`lim x→${la.value} f(x)`, Number.isNaN(r.value) ? "Doesn't exist (sides differ)" : f(r.value, 8), { big: true }),
        Number.isFinite(L) ? kv("From the left · from the right", `${f(r.left, 8)} · ${f(r.right, 8)}`) : null].filter(Boolean)));
    } else lOut.replaceChildren(emptyNote("Type a point, inf or -inf."));
    const s0 = val(sa), s1 = val(sb);
    try { const S = M.sumSeries(F, s0, s1); sOut.replaceChildren(kvList([kv(`Σ f(n), n = ${s0} to ${s1}`, plain(S, 12), { big: true })])); }
    catch (e) { sOut.replaceChildren(emptyNote(e.message)); }
    // Plot around the interesting region.
    let xmin = Math.min(Number.isFinite(A) ? A : -5, Number.isFinite(a) ? a : 0) , xmax = Math.max(Number.isFinite(B) ? B : 5, Number.isFinite(a) ? a : 0);
    const pad = (xmax - xmin) * 0.25 || 2; xmin -= pad; xmax += pad;
    const ys = [];
    for (let i = 0; i <= 200; i++) { const x = xmin + ((xmax - xmin) * i) / 200, y = F(x); if (Number.isFinite(y)) ys.push(y); }
    ys.sort((p, q) => p - q);
    let ymin = ys.length ? ys[Math.floor(ys.length * 0.02)] : -5, ymax = ys.length ? ys[Math.ceil(ys.length * 0.98) - 1] : 5;
    ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0);
    const yp = (ymax - ymin) * 0.15 || 1; ymin -= yp; ymax += yp;
    const curves = [{ f: F }, { f: dF, color: "#e8590c", width: 1.8, dash: true }];
    if (Number.isFinite(sl) && Number.isFinite(fa)) curves.push({ f: (x) => fa + sl * (x - a), color: "#2f9e44", width: 1.5 });
    plot.replaceChildren(fig(M.plotSVG({ xmin, xmax, ymin, ymax, curves, fills: Number.isFinite(I) ? [{ f: F, from: Math.min(A, B), to: Math.max(A, B) }] : [], w: 600, h: 300 })),
      h("div.c3-legend.small", h("span.c3-key", { style: { "--k": "var(--accent)" } }, "f(x)"), h("span.c3-key.dash", { style: { "--k": "#e8590c" } }, "f′(x)"), h("span.c3-key", { style: { "--k": "#2f9e44" } }, "tangent"), h("span.c3-key.area", "integral")));
  };
  onInput([fx, at, ia, ib, la, sa, sb], calc);
  calc();
  return h("div.stack.narrow",
    field("f(x)", fx), h("p.small.muted", "Use x, + − * / ^, sin cos tan ln log sqrt exp abs, pi and e. Angles are in radians."), err,
    card(h("h3", "Derivative"), field("At x =", at), dOut),
    plot,
    card(h("h3", "Definite integral"), h("div.grid2", field("From", ia), field("To", ib)), iOut),
    card(h("h3", "Limit"), field("As x approaches", la), lOut),
    card(h("h3", "Sum (Σ)"), h("div.grid2", field("n from", sa), field("n to", sb)), sOut));
}

/* ====================================================================== complex */
export function complex(ctx) {
  const ex = input({ value: ctx.pref("ex", "(3+4i)*(1-2i)/2"), placeholder: "e.g. (2+3i)^2 or sqrt(-4) or e^(i*pi)", "aria-label": "Complex expression", class: "mono" });
  const n = num({ value: ctx.pref("n", "3"), "aria-label": "n for roots", style: "max-width:100px" });
  const err = errorBox(), out = h("div.stack"), rOut = h("div.stack");
  let z = null;
  const deg = (r) => (r * 180) / Math.PI;
  const calcR = () => {
    ctx.setPref("n", n.value);
    const k = Math.round(val(n));
    if (!z || !(k >= 1 && k <= 64)) { rOut.replaceChildren(emptyNote("n must be 1-64.")); return; }
    const rs = M.cRoots(z, k);
    const R = Math.max(1e-12, ...rs.map((w) => Math.hypot(w.re, w.im))) * 1.25;
    const S = 120, P = (w) => [S + (w.re / R) * (S - 10), S - (w.im / R) * (S - 10)];
    const svg = `<svg viewBox="0 0 ${2 * S} ${2 * S}" class="c3-argand"><line x1="0" x2="${2 * S}" y1="${S}" y2="${S}"/><line y1="0" y2="${2 * S}" x1="${S}" x2="${S}"/><circle cx="${S}" cy="${S}" r="${(S - 10) / 1.25}" class="ring"/>${rs.map((w) => { const [x, y] = P(w); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" class="pt"/>`; }).join("")}</svg>`;
    rOut.replaceChildren(h("div.c3-tri-row", fig(svg, ".c3-argand-wrap"), h("ol.c3-roots.mono", rs.map((w) => h("li", M.fmtComplex(w, 8))))));
  };
  const calc = () => {
    ctx.setPref("ex", ex.value);
    try { z = M.evalComplex(ex.value); err.show(""); }
    catch (e) { z = null; err.show(ex.value.trim() ? e.message : ""); out.replaceChildren(); rOut.replaceChildren(); return; }
    const p = M.polar(z);
    const s = M.fmtComplex(z);
    out.replaceChildren(kvList([kv("Result", s, { big: true, mono: true }),
      kv("Polar (r ∠ θ)", `${plain(p.r, 10)} ∠ ${plain(deg(p.theta), 10)}°`, { mono: true }),
      kv("Exponential form", `${plain(p.r, 8)}·e^(${plain(p.theta, 8)}i)`, { mono: true }),
      kv("Modulus |z|", plain(p.r, 12)), kv("Argument", `${plain(p.theta, 10)} rad = ${plain(deg(p.theta), 10)}°`),
      kv("Conjugate", M.fmtComplex({ re: z.re, im: -z.im }), { mono: true }),
      kv("Real · imaginary part", `${plain(z.re, 12)} · ${plain(z.im, 12)}`)]), shareRow(() => s));
    calcR();
  };
  ex.addEventListener("input", calc); n.addEventListener("input", calcR);
  calc();
  return h("div.stack.narrow", field("Expression", ex), h("p.small.muted", "Use i (or j), + − * / ^, sqrt exp ln log sin cos tan, abs, conj, re, im, arg, pi and e."), err, out,
    card(h("h3", "n-th roots of the result"), field("n", n), rOut));
}

/* ====================================================================== bitwise */
export function bitwise(ctx) {
  const a = input({ value: ctx.pref("a", "0b1100"), "aria-label": "A", class: "mono" }), b = input({ value: ctx.pref("b", "10"), "aria-label": "B", class: "mono" });
  const sh = num({ value: ctx.pref("sh", "1"), "aria-label": "Shift by", style: "max-width:90px" });
  let w = ctx.pref("w", 8);
  const err = errorBox(), grid = h("div.c3-bits"), out = h("div");
  const calc = () => {
    ctx.setPref("a", a.value); ctx.setPref("b", b.value); ctx.setPref("sh", sh.value); ctx.setPref("w", w);
    const A = M.parseIntBig(a.value), B = M.parseIntBig(b.value || "0");
    if (A === null || B === null) { err.show("Use whole numbers: decimal, 0x hex, 0b binary or 0o octal."); out.replaceChildren(); grid.replaceChildren(); return; }
    err.show("");
    const shift = Math.round(val(sh)), s = Number.isFinite(shift) ? Math.max(-4096, Math.min(4096, shift)) : 0; // a huge shift just clears every bit
    const r = M.bitOps(A, B, w, s);
    const ua = M.toUnsigned(A, w);
    grid.replaceChildren(...M.toBin(A, w).split("").map((bit, i) => h("button.c3-bit" + (bit === "1" ? ".on" : ""), { type: "button", title: `Bit ${w - 1 - i}`, "aria-label": `Bit ${w - 1 - i} is ${bit}`, onclick: () => { a.value = "0b" + M.toBin(ua ^ (1n << BigInt(w - 1 - i)), w).replace(/^0+(?=.)/, ""); calc(); } }, h("span", bit), h("small", String(w - 1 - i)))));
    const row = (name, v) => [name, M.toUnsigned(v, w).toString(), M.toSigned(v, w).toString(), "0x" + M.toHexW(v, w), M.toBin(v, w).replace(/(.{4})(?=.)/g, "$1 ")];
    out.replaceChildren(table([["", "Unsigned", "Signed", "Hex", "Binary"],
      row("A", A), row("B", B), row("A AND B", r.and), row("A OR B", r.or), row("A XOR B", r.xor), row("NOT A", r.notA), row("A NAND B", r.nand), row("A NOR B", r.nor),
      row(`A << ${s}`, r.shl), row(`A >> ${s} (arithmetic)`, r.shr), row(`A >>> ${s} (logical)`, r.ushr), row(`A rotate left ${s}`, r.rotl)], { cls: "mono c3-bittbl" }),
    h("p.small.muted", `A has ${r.popA} bit${r.popA === 1 ? "" : "s"} set. Values wider than ${w} bits are cut to the lowest ${w}.`));
  };
  onInput([a, b, sh], calc);
  // IEEE 754
  const fl = input({ value: ctx.pref("fl", "0.1"), inputmode: "decimal", "aria-label": "Floating-point number", class: "mono" });
  const hx = input({ value: "", placeholder: "or hex bits, e.g. 3DCCCCCD", "aria-label": "Hex bits", class: "mono" });
  const fOut = h("div.stack");
  const showFloat = (x) => {
    const parts = [32, 64].map((width) => {
      const fb = M.floatBits(x, width);
      const e = fb.exponentBits.length;
      return card(h("h3", width === 32 ? "Single precision (32-bit float)" : "Double precision (64-bit double)"),
        h("div.c3-fbits.mono", h("span.s", { title: "Sign" }, fb.bits[0]), h("span.e", { title: "Exponent" }, fb.exponentBits), h("span.m", { title: "Fraction (mantissa)" }, fb.mantissaBits)),
        h("div.c3-legend.small", h("span.c3-key", { style: { "--k": "#e03131" } }, "sign"), h("span.c3-key", { style: { "--k": "#2f9e44" } }, `exponent (${e} bits)`), h("span.c3-key", { style: { "--k": "#3d6fd8" } }, `fraction (${fb.mb} bits)`)),
        kvList([kv("Hex", "0x" + fb.hex, { mono: true }), kv("Sign", fb.sign ? "negative" : "positive"),
          kv("Exponent", fb.exponent === null ? `${fb.expRaw} (${fb.kind})` : `${fb.expRaw} − ${fb.bias} = ${fb.exponent}${fb.kind === "subnormal" ? " (subnormal)" : ""}`),
          kv("Value actually stored", Number.isFinite(fb.stored) ? (width === 32 ? fb.stored.toPrecision(9) : fb.stored.toPrecision(17)) : String(fb.stored), { mono: true }),
          kv("Rounding error", Number.isFinite(fb.error) ? fb.error.toExponential(3) : "—", { mono: true })]));
    });
    fOut.replaceChildren(...parts);
  };
  fl.addEventListener("input", () => { ctx.setPref("fl", fl.value); hx.value = ""; const x = Number(fl.value.replace(/,/g, "")); if (fl.value.trim() && (Number.isFinite(x) || /nan|inf/i.test(fl.value))) showFloat(/nan/i.test(fl.value) ? NaN : /-inf/i.test(fl.value) ? -Infinity : /inf/i.test(fl.value) ? Infinity : x); else fOut.replaceChildren(emptyNote("Type a number.")); });
  hx.addEventListener("input", () => { const t = hx.value.replace(/^0x/i, "").replace(/\s/g, ""); if (/^[0-9a-f]{1,16}$/i.test(t)) { const x = M.bitsToFloat(t, t.length > 8 ? 64 : 32); fl.value = String(x); showFloat(x); } });
  calc(); fl.dispatchEvent(new Event("input"));
  return h("div.stack",
    card(h("h3", "Bitwise operations"), h("div.grid3", field("A", a), field("B", b), field("Shift by", sh)),
      seg([[8, "8-bit"], [16, "16-bit"], [32, "32-bit"], [64, "64-bit"]], w, (v) => { w = v; calc(); }, "Width"), err,
      h("p.small.muted", "Tap a bit of A to flip it."), h("div.c3-bits-wrap", grid), out),
    card(h("h3", "Floating point (IEEE 754)"), h("div.grid2", field("Number", fl), field("Hex bits", hx)), fOut));
}

/* ==================================================================== sequences */
export function sequences(ctx) {
  let mode = ctx.pref("mode", "find");
  const area = h("div.stack");
  const views = {
    arith() {
      const a1 = input({ value: ctx.pref("a1", "3"), inputmode: "decimal", "aria-label": "First term" }), d = input({ value: ctx.pref("d", "4"), inputmode: "decimal", "aria-label": "Difference" }), n = num({ value: ctx.pref("n", "10"), "aria-label": "n" });
      const out = h("div");
      const calc = () => { ctx.setPref("a1", a1.value); ctx.setPref("d", d.value); ctx.setPref("n", n.value);
        const A = val(a1), D = val(d), N = Math.round(val(n));
        if (![A, D].every(Number.isFinite) || !(N >= 1)) return out.replaceChildren(emptyNote("Enter the first term, the difference and n ≥ 1."));
        const r = M.arithmetic(A, D, N);
        out.replaceChildren(kvList([kv(`Term ${N}`, plain(r.term), { big: true }), kv(`Sum of the first ${N} terms`, plain(r.sum), { big: true }), kv("Formula", `aₙ = ${plain(A)} + (n − 1)·${plain(D)}`, { mono: true }), kv("First terms", r.terms.map((x) => plain(x)).join(", ") + (N > 12 ? ", …" : ""))])); };
      onInput([a1, d, n], calc); calc();
      return [h("div.grid3", field("First term a₁", a1), field("Common difference d", d), field("n", n)), out];
    },
    geo() {
      const a1 = input({ value: ctx.pref("g1", "2"), inputmode: "decimal", "aria-label": "First term" }), r = input({ value: ctx.pref("gr", "3"), inputmode: "decimal", "aria-label": "Ratio" }), n = num({ value: ctx.pref("gn", "8"), "aria-label": "n" });
      const out = h("div");
      const calc = () => { ctx.setPref("g1", a1.value); ctx.setPref("gr", r.value); ctx.setPref("gn", n.value);
        const A = val(a1), R = val(r), N = Math.round(val(n));
        if (![A, R].every(Number.isFinite) || !(N >= 1)) return out.replaceChildren(emptyNote("Enter the first term, the ratio and n ≥ 1."));
        const g = M.geometric(A, R, N);
        out.replaceChildren(kvList([kv(`Term ${N}`, plain(g.term), { big: true }), kv(`Sum of the first ${N} terms`, plain(g.sum), { big: true }),
          kv("Sum to infinity", g.infinite === null ? "Doesn't converge (|r| ≥ 1)" : plain(g.infinite)), kv("Formula", `aₙ = ${plain(A)}·${plain(R)}ⁿ⁻¹`, { mono: true }), kv("First terms", g.terms.map((x) => plain(x, 8)).join(", ") + (N > 12 ? ", …" : ""))])); };
      onInput([a1, r, n], calc); calc();
      return [h("div.grid3", field("First term a₁", a1), field("Common ratio r", r), field("n", n)), out];
    },
    fib() {
      const n = num({ value: ctx.pref("fn", "50"), "aria-label": "n" });
      const out = h("div.stack");
      const calc = () => { ctx.setPref("fn", n.value);
        const N = Math.round(val(n));
        if (!(N >= 0 && N <= 20000)) return out.replaceChildren(emptyNote("n must be 0-20000."));
        const list = []; for (let i = 0; i <= Math.min(N, 20); i++) list.push(M.fibonacci(i).toString());
        out.replaceChildren(bigBox(`F(${N})`, M.fibonacci(N)), h("p.small.mono.c3-wrap", list.join(", ") + (N > 20 ? ", …" : "")), h("p.small.muted", "F(0) = 0, F(1) = 1, and each number is the sum of the two before it. The ratio of neighbours approaches φ = 1.6180339887…")); };
      n.addEventListener("input", calc); calc();
      return [field("n", n), out];
    },
    find() {
      const t = input({ value: ctx.pref("seq", "2, 6, 12, 20, 30"), placeholder: "e.g. 1, 4, 9, 16", "aria-label": "Numbers", class: "mono" });
      const out = h("div");
      const calc = () => { ctx.setPref("seq", t.value);
        const xs = t.value.split(/[\s,;]+/).filter(Boolean).map((s) => val(s));
        if (xs.length < 3 || xs.some((x) => !Number.isFinite(x))) return out.replaceChildren(emptyNote("Type at least three numbers."));
        const r = M.detectSequence(xs);
        out.replaceChildren(r ? kvList([kv("Next numbers", r.next.map((x) => plain(x)).join(", "), { big: true }), kv("Rule", r.rule)]) : emptyNote("No simple rule found (tried arithmetic, geometric, Fibonacci-like and polynomial patterns)."));
      };
      t.addEventListener("input", calc); calc();
      return [field("Numbers", t), out];
    },
  };
  const render = () => { ctx.setPref("mode", mode); area.replaceChildren(...views[mode]()); };
  render();
  return h("div.stack.narrow", seg([["find", "Find the pattern"], ["arith", "Arithmetic"], ["geo", "Geometric"], ["fib", "Fibonacci"]], mode, (v) => { mode = v; render(); }, "Sequence"), area);
}

/* ====================================================================== modcalc */
export function modcalc(ctx) {
  const a = input({ value: ctx.pref("a", "7"), "aria-label": "a", class: "mono" }), b = input({ value: ctx.pref("b", "128"), "aria-label": "b (exponent)", class: "mono" }), m = input({ value: ctx.pref("m", "13"), "aria-label": "m (modulus)", class: "mono" });
  const out = h("div");
  const big = (s) => { try { const t = String(s).trim().replace(/[\s_,]/g, ""); return /^-?\d+$/.test(t) ? BigInt(t) : null; } catch { return null; } };
  const calc = () => {
    ctx.setPref("a", a.value); ctx.setPref("b", b.value); ctx.setPref("m", m.value);
    const A = big(a.value), B = big(b.value), Mo = big(m.value);
    if (A === null || Mo === null || Mo <= 0n) { out.replaceChildren(emptyNote("a and m must be whole numbers, with m > 0.")); return; }
    const inv = M.modInverse(A, Mo);
    const g = M.egcd(A < 0n ? -A : A, Mo).g;
    let tot = "—";
    try { if (Mo < 10n ** 30n) tot = totient(Mo, factorize(Mo)).toString(); } catch {}
    const pw = B !== null ? M.modPow(A, B, Mo) : null;
    out.replaceChildren(kvList([
      kv(`${a.value} mod ${m.value}`, M.modN(A, Mo).toString(), { big: true, mono: true }),
      B !== null ? kv(`${a.value}^${b.value} mod ${m.value}`, pw === null ? "No inverse, so a negative power is undefined" : pw.toString(), { big: true, mono: true }) : null,
      kv(`Inverse of ${a.value} mod ${m.value}`, inv === null ? `None (gcd = ${g}, they share a factor)` : inv.toString(), { mono: true }),
      kv("gcd(a, m)", g.toString(), { mono: true }),
      kv("Euler's totient φ(m)", tot, { mono: true })].filter(Boolean)));
  };
  onInput([a, b, m], calc);
  const ta = textarea({ rows: 4, value: ctx.pref("crt", "2 mod 3\n3 mod 5\n2 mod 7"), "aria-label": "Congruences", placeholder: "a mod m, one per line" });
  const cOut = h("div");
  const calcC = () => {
    ctx.setPref("crt", ta.value);
    const list = [];
    for (const line of ta.value.split(/\n/)) {
      const nums = line.match(/-?\d+/g);
      if (!nums) continue;
      if (nums.length < 2) { cOut.replaceChildren(emptyNote(`"${line.trim()}" needs a value and a modulus.`)); return; }
      list.push([BigInt(nums[nums.length - 2]), BigInt(nums[nums.length - 1])]);
    }
    if (!list.length) { cOut.replaceChildren(emptyNote("Type lines like 2 mod 3.")); return; }
    try {
      const r = M.crt(list);
      cOut.replaceChildren(r ? kvList([kv("x ≡", `${r.x} (mod ${r.m})`, { big: true, mono: true }), kv("Smallest positive solution", (r.x === 0n ? r.m : r.x).toString(), { mono: true })]) : emptyNote("No solution: these congruences contradict each other."));
    } catch (e) { cOut.replaceChildren(emptyNote(e.message)); }
  };
  ta.addEventListener("input", calcC);
  calc(); calcC();
  return h("div.stack.narrow", card(h("div.grid3", field("a", a), field("b (power)", b), field("m (modulus)", m)), out),
    card(h("h3", "Chinese remainder theorem"), h("p.small.muted", "Solve x ≡ a (mod m) for every line at once."), ta, cOut));
}

/* ======================================================================== chart */
export function chart(ctx) {
  const ta = textarea({ rows: 7, value: ctx.pref("data", "Mon, 12\nTue, 19\nWed, 7\nThu, 15\nFri, 22\nSat, 30\nSun, 26"), placeholder: "Label, value per line, or a table copied from a spreadsheet", "aria-label": "Chart data" });
  const title = input({ value: ctx.pref("title", "Visitors this week"), placeholder: "Title (optional)", "aria-label": "Title" });
  let type = ctx.pref("type", "bar"), stacked = ctx.pref("stacked", false), whiteBg = ctx.pref("white", true);
  const pal = Object.fromEntries(Object.entries(ctx.pref("pal", {})));
  const preview = h("div.c3-chart"), colors = h("div.row.wrap.c3-colors");
  let data = null;
  const series = () => M.PALETTE.map((c, i) => pal[i] || c);
  const svgFor = (forExport) => {
    const tc = themeColors();
    const small = !forExport && preview.clientWidth > 0 && preview.clientWidth < 520;
    return M.chartSVG(data, { type, title: title.value.trim(), stacked, w: small ? 480 : 800, h: small ? 400 : 500,
      colors: forExport ? { text: whiteBg ? "#222222" : tc.text, grid: whiteBg ? "#dddddd" : "rgba(128,128,128,.35)", bg: whiteBg ? "#ffffff" : "transparent", series: series() }
        : { text: tc.text, grid: "rgba(128,128,128,.3)", bg: "transparent", series: series() } });
  };
  const render = () => {
    ctx.setPref("data", ta.value); ctx.setPref("title", title.value); ctx.setPref("type", type); ctx.setPref("stacked", stacked); ctx.setPref("white", whiteBg); ctx.setPref("pal", pal);
    data = M.parseChartData(ta.value);
    if (!data) { preview.replaceChildren(emptyNote("Type label, value lines.")); colors.replaceChildren(); return; }
    preview.innerHTML = svgFor(false);
    const n = type === "pie" || type === "donut" ? data.labels.length : data.series.length;
    const names = type === "pie" || type === "donut" ? data.labels : data.series.map((s) => s.name);
    colors.replaceChildren(...names.slice(0, 10).map((nm, i) => h("label.c3-color", h("input", { type: "color", value: series()[i % 10], "aria-label": `Colour for ${nm}`, oninput: (e) => { pal[i] = e.target.value; render(); } }), h("span.small.ellipsis", nm))));
    if (n > 10) colors.append(h("span.small.muted", "Colours repeat after 10."));
  };
  const savePNG = () => {
    if (!data) return;
    const svg = svgFor(true);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = 1600; c.height = 1000;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0, 1600, 1000);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && downloadBlob(b, (title.value.trim() || "chart").replace(/[^\w-]+/g, "-") + ".png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast("Couldn't draw the chart."); };
    img.src = url;
  };
  onInput([ta, title], render);
  render();
  requestAnimationFrame(render); // re-render once laid out, at the preview's real width
  let lastW = 0;
  ctx.on(window, "resize", () => { const w = preview.clientWidth; if ((w < 520) !== (lastW < 520)) render(); lastW = w; });
  return h("div.stack",
    h("div.c3-chart-grid",
      h("div.stack", field("Data", ta), field("Title", title),
        seg([["bar", "Bar"], ["line", "Line"], ["area", "Area"], ["pie", "Pie"], ["donut", "Donut"]], type, (v) => { type = v; render(); }, "Chart type"),
        toggle("Stack bars (several series)", stacked, (v) => { stacked = v; render(); }),
        toggle("White background when saving", whiteBg, (v) => { whiteBg = v; }),
        field("Colours", colors),
        h("div.row.wrap", btn("download", "Save PNG", savePNG, "primary"), btn("download", "Save SVG", () => data && downloadBlob(new Blob([svgFor(true)], { type: "image/svg+xml" }), (title.value.trim() || "chart").replace(/[^\w-]+/g, "-") + ".svg"), "ghost"))),
      preview),
    h("p.small.muted", "Tip: paste a table with a header row (Month, Sales, Costs) to draw several series."));
}
