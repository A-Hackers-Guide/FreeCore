// Maths & science tools: matrix calculator, equation solver, primes/GCD/LCM,
// Roman numerals, number to words, scientific constants, periodic table, physics.
import { h, toast, debounce, haptic, device } from "../../core/core.js";
import * as M from "../lib/matrix.js";
import * as S from "../lib/solve.js";
import * as NT from "../lib/numtheory.js";
import * as W from "../lib/words.js";
import * as P from "../lib/science.js";
import { evaluate, compile, formatNumber } from "../lib/expr.js";
import { toFraction } from "../lib/numbers.js";
import { btn, field, input, num, textarea, select, seg, toggle, kv, kvList, fmtN, copyText, copyBtn, shareRow, errorBox, card, emptyNote, ic, table } from "../ui.js";

// Non-finite results (0/0, √ of a negative) show as a dash rather than "Not a number".
const fN = (x, d = 10) => (typeof x === "number" && !Number.isFinite(x) ? "—" : formatNumber(typeof x === "number" ? (Math.abs(x) < 1e-12 ? 0 : x) : x, d));
// Read a number typed as "1/3", "2pi", "-4.5", "1e-3".
function readNum(s, def = NaN) {
  const t = String(s ?? "").trim();
  if (!t) return def;
  try { const v = evaluate(t); return typeof v === "number" ? v : NaN; } catch { return NaN; }
}
const cplx = (r, d = 8) => (r.im === 0 ? fN(r.re, d) : `${r.re ? fN(r.re, d) + " " : ""}${r.im < 0 ? "−" : r.re ? "+" : ""} ${fN(Math.abs(r.im), d)}i`.replace(/^ /, "").replace(/^\+ /, ""));
const asFrac = (x) => { if (!Number.isFinite(x)) return fN(x); if (Number.isInteger(x)) return String(x); const f = toFraction(x, 1000); return Math.abs(Number(f.n) / Number(f.d) - x) < 1e-9 ? f.toString() : fN(x, 8); };
const iconBtnSm = (label, text, onclick) => h("button.btn.ghost.sm.scx-step", { type: "button", "aria-label": label, title: label, onclick }, text);

/* ================================================================ matrix */
function matView(A, frac) {
  return h("div.table-wrap.scx-matwrap", h("table.scx-mat", h("tbody", A.map((r) => h("tr", r.map((x) => h("td", frac ? asFrac(x) : fN(x, 8))))))));
}
const matText = (A) => A.map((r) => r.map((x) => fN(x, 12)).join("\t")).join("\n");
function matEditor(name, get, set, onchange) {
  const wrap = h("div.scx-med");
  const render = () => {
    const A = get(), [r, c] = M.shape(A);
    const grid = h("div.scx-grid", { style: { gridTemplateColumns: `repeat(${c}, minmax(52px, 1fr))` } },
      A.flatMap((row, i) => row.map((x, j) => input({ class: "input num scx-cell", inputmode: "decimal", value: String(x), "aria-label": `${name} row ${i + 1} column ${j + 1}`,
        oninput: (e) => { const v = readNum(e.target.value, 0); e.target.classList.toggle("bad", !Number.isFinite(v)); const B = get().map((rr) => rr.slice()); B[i][j] = Number.isFinite(v) ? v : 0; set(B); onchange(); } }))));
    const resize = (dr, dc) => {
      const A0 = get(), nr = Math.min(8, Math.max(1, r + dr)), nc = Math.min(8, Math.max(1, c + dc));
      set(Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => A0[i]?.[j] ?? 0))); render(); onchange();
    };
    const paste = textarea({ rows: 3, placeholder: "Paste rows from a spreadsheet, or type e.g. 1 2; 3 4", "aria-label": `Paste ${name}` });
    wrap.replaceChildren(
      h("div.row.wrap.scx-mhead", h("strong.scx-mname", name), h("span.muted.small", `${r}×${c}`),
        h("span.scx-steps", h("span.small.muted", "rows"), iconBtnSm("Fewer rows", "−", () => resize(-1, 0)), iconBtnSm("More rows", "+", () => resize(1, 0))),
        h("span.scx-steps", h("span.small.muted", "cols"), iconBtnSm("Fewer columns", "−", () => resize(0, -1)), iconBtnSm("More columns", "+", () => resize(0, 1)))),
      h("div.scx-gridwrap", grid),
      h("details.scx-paste", h("summary.small", "Paste, identity, clear…"), paste,
        h("div.row.wrap",
          btn("upload", "Use pasted", () => { try { const B = M.parseMatrix(paste.value); if (B.length > 8 || B[0].length > 8) throw new Error("Up to 8×8."); set(B); render(); onchange(); } catch (e) { toast(e.message); } }, "ghost sm"),
          btn("grid", "Identity", () => { const n = Math.max(r, c); set(M.identity(n)); render(); onchange(); }, "ghost sm"),
          btn("delete", "Zeros", () => { set(M.zeros(r, c)); render(); onchange(); }, "ghost sm"),
          btn("shuffle", "Random", () => { set(get().map((rr) => rr.map(() => Math.floor(Math.random() * 19) - 9))); render(); onchange(); }, "ghost sm"),
          copyBtn(() => matText(get()), "Copy"))));
  };
  render();
  wrap.render = render;
  return wrap;
}
export function matrix(ctx) {
  const st = ctx.pref("st", { A: [[2, 1, 0], [1, 3, 1], [0, 1, 4]], B: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], op: "det", k: 2, frac: false, steps: false });
  const save = () => ctx.setPref("st", st);
  const out = h("div.stack"), err = errorBox();
  let last = null;
  const kIn = input({ class: "input num", value: String(st.k), "aria-label": "k (scalar or power)", style: "max-width:90px", oninput: () => { st.k = kIn.value; save(); run(); } });
  const OPS = [["det", "det A"], ["inv", "A⁻¹"], ["tr", "Aᵀ"], ["rank", "rank A"], ["rref", "RREF"], ["trace", "trace A"], ["eig", "eigenvalues"], ["add", "A + B"], ["sub", "A − B"], ["mul", "A × B"], ["bmul", "B × A"], ["scale", "k · A"], ["pow", "Aᵏ"], ["solve", "solve Ax = b"]];
  function run() {
    err.show(""); last = null;
    try {
      const A = st.A, B = st.B, k = readNum(st.k, 2);
      let res, text;
      switch (st.op) {
        case "det": res = M.det(A); break;
        case "trace": res = M.trace(A); break;
        case "rank": res = M.rank(A); break;
        case "inv": res = M.tidy(M.inverse(A)); break;
        case "tr": res = M.transpose(A); break;
        case "add": res = M.add(A, B); break;
        case "sub": res = M.sub(A, B); break;
        case "mul": res = M.tidy(M.mul(A, B)); break;
        case "bmul": res = M.tidy(M.mul(B, A)); break;
        case "scale": if (!Number.isFinite(k)) throw new Error("Type a number for k."); res = M.tidy(M.scale(A, k)); break;
        case "pow": res = M.tidy(M.power(A, k)); break;
        case "rref": { const r = M.rref(A, { steps: true }); res = r.m; text = r; break; }
        case "eig": res = M.eigenvalues(A); break;
        case "solve": {
          const b = B.map((r) => r[0]);
          const s = M.solve(A, b);
          out.replaceChildren(h("p.small.muted", "b is the first column of B."),
            s.kind === "none" ? h("div.err", "No solution: the equations contradict each other.") :
              kvList([...(s.kind === "many" ? [kv("Note", `Infinitely many solutions; free variable${s.free.length > 1 ? "s" : ""} x${s.free.map((f) => f + 1).join(", x")} set to 0 below.`, { copy: false })] : []),
                ...s.x.map((x, i) => kv(`x${i + 1}`, st.frac ? asFrac(x) : fN(x), { mono: true }))]));
          last = s.x ? "x = [" + s.x.map((x) => fN(x)).join(", ") + "]" : "no solution";
          return;
        }
      }
      if (Array.isArray(res) && Array.isArray(res[0])) {
        last = matText(res);
        out.replaceChildren(matView(res, st.frac),
          st.op === "rref" && st.steps ? h("details.card", { open: true }, h("summary", `${text.steps.length} steps`), h("div.stack", text.steps.length ? text.steps.map((s) => h("div.scx-stepbox", h("div.small", s.text), matView(s.m, st.frac))) : emptyNote("Already in reduced form."))) : null,
          h("div.row.wrap", copyBtn(() => last, "Copy result"),
            btn("sort", "Use as A", () => { st.A = res.map((r) => r.slice()); save(); edA.render(); run(); }, "ghost sm"),
            btn("sort", "Use as B", () => { st.B = res.map((r) => r.slice()); save(); edB.render(); run(); }, "ghost sm"),
            btn("check", "Save result", () => { ctx.remember(last, OPS.find((o) => o[0] === st.op)[1]); toast("Saved"); }, "ghost sm")));
      } else if (Array.isArray(res)) {
        last = res.map((e) => cplx(e)).join(", ");
        out.replaceChildren(kvList(res.map((e, i) => kv(`λ${i + 1}`, cplx(e), { mono: true }))),
          h("p.small.muted", "Found numerically (QR iteration); complex pairs are shown with i. Repeated or nearly equal eigenvalues may lose a few digits."),
          h("div.row.wrap", copyBtn(() => last, "Copy"), btn("check", "Save result", () => { ctx.remember(last, "eigenvalues"); toast("Saved"); }, "ghost sm")));
      } else {
        last = st.frac ? asFrac(res) : fN(res);
        out.replaceChildren(kv(OPS.find((o) => o[0] === st.op)[1], last, { big: true }),
          h("div.row.wrap", btn("check", "Save result", () => { ctx.remember(last, OPS.find((o) => o[0] === st.op)[1]); toast("Saved"); }, "ghost sm")));
      }
    } catch (e) { err.show(e.message); out.replaceChildren(); }
  }
  const edA = matEditor("A", () => st.A, (v) => { st.A = v; save(); }, debounce(run, 120));
  const edB = matEditor("B", () => st.B, (v) => { st.B = v; save(); }, debounce(run, 120));
  const opChips = h("div.chips.wrap-chips", OPS.map(([id, l]) => h("button.chip" + (id === st.op ? ".on" : ""), { type: "button", onclick: (e) => { st.op = id; save(); opChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c === e.currentTarget)); run(); } }, l)));
  run();
  return h("div.stack",
    h("div.scx-mats", edA, edB),
    h("h3", "Operation"), opChips,
    h("div.row.wrap", field("k", kIn), toggle("Show fractions", st.frac, (v) => { st.frac = v; save(); run(); }), toggle("RREF steps", st.steps, (v) => { st.steps = v; save(); run(); })),
    err, out,
    h("p.small.muted", "Cells accept fractions and expressions like 1/3, -2.5 or sqrt(2). Up to 8×8."));
}

/* ================================================================ solver */
function miniPlot(f, lo, hi, roots = []) {
  const W0 = 600, H0 = 220;
  const cv = h("canvas.scx-plot", { width: W0, height: H0, "aria-label": "Graph" });
  const g = cv.getContext("2d");
  const xs = [], ys = [];
  for (let i = 0; i <= 300; i++) { const x = lo + ((hi - lo) * i) / 300; let y; try { y = f(x); } catch { y = NaN; } xs.push(x); ys.push(Number.isFinite(y) ? y : NaN); }
  const fin = ys.filter(Number.isFinite).sort((a, b) => a - b);
  if (!fin.length) return cv;
  let ymin = fin[Math.floor(fin.length * 0.02)], ymax = fin[Math.ceil(fin.length * 0.98) - 1];
  ymin = Math.min(ymin, 0); ymax = Math.max(ymax, 0);
  if (ymax - ymin < 1e-9) { ymax += 1; ymin -= 1; }
  const pad = (ymax - ymin) * 0.1; ymin -= pad; ymax += pad;
  const X = (x) => ((x - lo) / (hi - lo)) * W0, Y = (y) => H0 - ((y - ymin) / (ymax - ymin)) * H0;
  const css = getComputedStyle(document.documentElement);
  g.strokeStyle = css.getPropertyValue("--line").trim() || "#8884"; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W0, Y(0)); if (lo < 0 && hi > 0) { g.moveTo(X(0), 0); g.lineTo(X(0), H0); } g.stroke();
  g.strokeStyle = css.getPropertyValue("--accent").trim() || "#36f"; g.lineWidth = 2; g.beginPath();
  let pen = false;
  for (let i = 0; i < xs.length; i++) { const y = ys[i]; if (!Number.isFinite(y) || y > ymax + (ymax - ymin) * 5 || y < ymin - (ymax - ymin) * 5) { pen = false; continue; } pen ? g.lineTo(X(xs[i]), Y(y)) : g.moveTo(X(xs[i]), Y(y)); pen = true; }
  g.stroke();
  g.fillStyle = "#e53935";
  for (const r of roots) { g.beginPath(); g.arc(X(r), Y(0), 5, 0, 7); g.fill(); }
  return cv;
}
const VARS = ["x", "y", "z", "w", "v", "u"];
export function solver(ctx) {
  let mode = ctx.pref("mode", "quadratic");
  const v = ctx.pref("v", { la: "2", lb: "3", lc: "11", qa: "1", qb: "-3", qc: "2", ca: "1", cb: "-6", cc: "11", cd: "-6", n: 2, sys: [["2", "1", "5"], ["1", "-1", "1"]], eq: "x^3 = 2x + 1", lo: "-10", hi: "10" });
  const save = () => { ctx.setPref("v", v); ctx.setPref("mode", mode); };
  const form = h("div.stack"), out = h("div.stack"), err = errorBox();
  let last = "";
  const fld = (k, label, attrs = {}) => field(label, input({ class: "input num", value: v[k], inputmode: "decimal", "aria-label": label, ...attrs, oninput: (e) => { v[k] = e.target.value; save(); calc(); } }));
  const forms = {
    linear: () => [h("div.scx-eq", "a·x + b = c"), h("div.grid3", fld("la", "a"), fld("lb", "b"), fld("lc", "c"))],
    quadratic: () => [h("div.scx-eq", "a·x² + b·x + c = 0"), h("div.grid3", fld("qa", "a"), fld("qb", "b"), fld("qc", "c"))],
    cubic: () => [h("div.scx-eq", "a·x³ + b·x² + c·x + d = 0"), h("div.grid4", fld("ca", "a"), fld("cb", "b"), fld("cc", "c"), fld("cd", "d"))],
    system: () => {
      const n = v.n;
      while (v.sys.length < n) v.sys.push(Array(n + 1).fill("0"));
      v.sys = v.sys.slice(0, n).map((r) => { const rr = r.slice(0, n); while (rr.length < n) rr.push("0"); rr.push(r[r.length - 1] ?? "0"); return rr.length === n + 1 ? rr : rr.slice(0, n + 1); });
      const grid = h("div.scx-sys", { style: { gridTemplateColumns: `repeat(${n}, minmax(64px, 1fr)) auto minmax(64px, 1fr)` } });
      v.sys.forEach((row, i) => {
        row.forEach((x, j) => {
          if (j === n) grid.append(h("span.scx-eqs", "="));
          grid.append(h("label.scx-coef", input({ class: "input num", value: x, inputmode: "decimal", "aria-label": j < n ? `Equation ${i + 1}, coefficient of ${VARS[j]}` : `Equation ${i + 1}, right side`, oninput: (e) => { v.sys[i][j] = e.target.value; save(); calc(); } }), j < n ? h("span.scx-var", VARS[j]) : null));
        });
      });
      return [field("Equations", select([2, 3, 4, 5, 6].map((k) => [k, `${k} equations, ${k} unknowns`]), n, (x) => { v.n = +x; save(); render(); }, { style: "max-width:260px" })), h("div.table-wrap", grid)];
    },
    any: () => [field("Equation in x", input({ class: "input mono", value: v.eq, "aria-label": "Equation", placeholder: "e.g. x^3 = 2x + 1, sin(x) = x/2, 2^x = 10", oninput: (e) => { v.eq = e.target.value; save(); calcSoon(); } })),
      h("div.grid2", fld("lo", "Search from"), fld("hi", "to"))],
  };
  function calc() {
    err.show(""); out.replaceChildren(); last = "";
    try {
      const r = (k) => { const x = readNum(v[k]); if (!Number.isFinite(x)) throw new Error(`"${v[k]}" isn't a number.`); return x; };
      if (mode === "linear") {
        const s = S.linear(r("la"), r("lb"), r("lc"));
        last = s.kind === "one" ? `x = ${fN(s.x)}` : s.kind === "all" ? "every x" : "no solution";
        out.append(kv("Solution", last, { big: true }), h("ol.scx-steps-list", s.steps.map((t) => h("li", t))));
      } else if (mode === "quadratic") {
        const a = r("qa"), b = r("qb"), c = r("qc"), s = S.quadratic(a, b, c);
        last = s.roots.length ? s.roots.map((x, i) => `x${s.roots.length > 1 ? i + 1 : ""} = ${cplx(x)}`).join(", ") : s.kind === "all" ? "every x" : "no solution";
        const real = s.roots.every((x) => x.im === 0);
        out.append(kv(s.roots.length > 1 ? "Roots" : "Root", last, { big: true }),
          s.linear ? null : kvList([kv("Discriminant Δ", fN(s.disc)), kv("Vertex", `(${fN(s.vertex[0])}, ${fN(s.vertex[1])})`), kv("Axis of symmetry", `x = ${fN(s.vertex[0])}`),
            real && s.roots.length ? kv("Factored", `${a === 1 ? "" : fN(a)}${s.roots.map((x) => `(x ${x.re < 0 ? "+" : "−"} ${fN(Math.abs(x.re))})${s.roots.length === 1 ? "²" : ""}`).join("")}`) : null,
            kv("Sum / product of roots", `${fN(-b / a)} / ${fN(c / a)}`)].filter(Boolean)),
          h("ol.scx-steps-list", s.steps.map((t) => h("li", t))));
        if (!s.linear) { const span = Math.max(2, ...s.roots.map((x) => Math.abs(x.re - s.vertex[0]) * 1.6), Math.sqrt(Math.abs(s.vertex[1] / a)) * 1.5); out.append(miniPlot((x) => (a * x + b) * x + c, s.vertex[0] - span, s.vertex[0] + span, s.roots.filter((x) => x.im === 0).map((x) => x.re))); }
      } else if (mode === "cubic") {
        const a = r("ca"), b = r("cb"), c = r("cc"), d = r("cd"), roots = S.cubic(a, b, c, d);
        if (!roots.length) { last = a === 0 && b === 0 && c === 0 && d === 0 ? "every x" : "no solution"; out.append(kv("Solution", last === "every x" ? "Every x works (0 = 0)" : `No solution (${fN(d)} = 0 is never true)`, { big: true })); }
        else last = roots.map((x, i) => `x${i + 1} = ${cplx(x)}`).join(", ");
        if (roots.length) {
          out.append(kvList(roots.map((x, i) => kv(`x${i + 1}`, cplx(x), { mono: true }))));
          const re = roots.filter((x) => x.im === 0).map((x) => x.re);
          const lo = Math.min(...re, -1), hi = Math.max(...re, 1), sp = (hi - lo) * 0.4 + 1;
          out.append(miniPlot((x) => ((a * x + b) * x + c) * x + d, lo - sp, hi + sp, re));
        }
      } else if (mode === "system") {
        const rows = v.sys.map((row) => row.map((x) => { const y = readNum(x); if (!Number.isFinite(y)) throw new Error(`"${x}" isn't a number.`); return y; }));
        const s = S.system(rows);
        if (s.kind === "none") { out.append(h("div.err", "No solution: these equations contradict each other.")); last = "no solution"; }
        else {
          last = s.x.map((x, i) => `${VARS[i]} = ${fN(x)}`).join(", ");
          out.append(s.kind === "many" ? h("p.warn-text", `Infinitely many solutions (the equations aren't independent). One solution, with ${s.free.map((f) => VARS[f]).join(", ")} = 0:`) : null,
            kvList(s.x.map((x, i) => kv(VARS[i], `${fN(x)}${Number.isInteger(x) ? "" : "  (" + asFrac(x) + ")"}`, { mono: true }))));
        }
      } else {
        const parts = v.eq.split("=");
        if (parts.length > 2) throw new Error("Use one = sign.");
        const L = compile(parts[0] || "0"), R = compile(parts[1] ?? "0");
        const f = (x) => L({ x }) - R({ x });
        const lo = r("lo"), hi = r("hi");
        f((lo + hi) / 2);
        const roots = S.numericRoots(f, lo, hi);
        last = roots.length ? roots.map((x) => `x = ${fN(x)}`).join(", ") : "no roots found";
        out.append(roots.length ? kvList(roots.map((x, i) => kv(`x${roots.length > 1 ? i + 1 : ""}`, fN(x, 12), { mono: true }))) : h("p.muted", `No real solutions found between ${fN(lo)} and ${fN(hi)}. Try a wider range.`),
          miniPlot(f, lo, hi, roots), h("p.small.muted", "Roots are found numerically (sign changes, refined by bisection); the graph shows left side − right side."));
      }
      if (last) out.append(h("div.row.wrap", copyBtn(() => last, "Copy answer"), btn("check", "Save result", () => { ctx.remember(last, mode); toast("Saved"); }, "ghost sm")));
    } catch (e) { err.show(e.message); }
  }
  const calcSoon = debounce(calc, 250);
  function render() { save(); form.replaceChildren(...forms[mode]()); calc(); }
  render();
  return h("div.stack",
    seg([["linear", "Linear"], ["quadratic", "Quadratic"], ["cubic", "Cubic"], ["system", "System"], ["any", "Any equation"]], mode, (m) => { mode = m; render(); }, "Equation type"),
    form, err, out, h("p.small.muted", "Coefficients accept fractions and expressions like 1/3 or sqrt(2)."));
}

/* ================================================================ primes */
export function primes(ctx) {
  const nIn = input({ class: "input mono big-input", value: ctx.pref("n", "360"), inputmode: "numeric", "aria-label": "Whole number" });
  const out = h("div.stack"), err = errorBox();
  const listIn = input({ class: "input mono", value: ctx.pref("list", "12, 18, 30"), "aria-label": "Numbers for GCD and LCM" });
  const gOut = h("div.kvs");
  const lo = input({ class: "input num", value: ctx.pref("lo", "1"), "aria-label": "From", inputmode: "numeric" }), hi = input({ class: "input num", value: ctx.pref("hi", "100"), "aria-label": "To", inputmode: "numeric" });
  const rOut = h("div.stack");
  const one = () => {
    ctx.setPref("n", nIn.value); err.show("");
    let n;
    try { n = NT.toBig(nIn.value); } catch (e) { if (nIn.value.trim()) err.show(e.message); out.replaceChildren(); return; }
    if (n < 0n) n = -n;
    if (n > 10n ** 60n) { err.show("Up to 60 digits."); return; }
    const t0 = performance.now();
    const { factors, complete } = NT.factorize(n, { deadline: Date.now() + 3000 });
    const prime = n > 1n && NT.isPrime(n);
    const rows = [
      kv("Is it prime?", n < 2n ? "No (primes start at 2)" : prime ? (NT.isPrimeCertain(n) ? "Yes, prime ✓" : "Yes (probable prime, extremely likely)") : "No, composite", { copy: false }),
      n > 1n ? kv("Prime factors", NT.formatFactors(factors) + (complete ? "" : "  (not fully factored in 3 s)"), { mono: true, big: true }) : null,
    ];
    if (complete && n > 0n) {
      const cnt = NT.divisorCount(factors);
      rows.push(kv("Number of divisors", String(cnt)), kv("Sum of divisors", String(NT.divisorSum(factors))), kv("Euler's totient φ(n)", String(NT.totient(n, factors))),
        kv("Classification", { perfect: "Perfect (equals the sum of its proper divisors)", abundant: "Abundant (proper divisors add up to more)", deficient: "Deficient (proper divisors add up to less)", neither: "—" }[NT.classify(n, factors)]));
      if (cnt <= 2000n) rows.push(h("details", h("summary", `All ${cnt} divisors`), h("p.mono.small.scx-wrap", NT.divisors(factors).join(", "))));
    }
    const p = NT.prevPrime(n);
    rows.push(kv("Next prime", String(NT.nextPrime(n)), { mono: true }), kv("Previous prime", p ? String(p) : "—", { mono: true }));
    out.replaceChildren(kvList(rows.filter(Boolean)), h("p.small.muted", `Worked out in ${Math.round(performance.now() - t0)} ms on this device.`),
      h("div.row.wrap", copyBtn(() => `${n} = ${NT.formatFactors(factors)}`, "Copy factors"), btn("check", "Save result", () => { ctx.remember(`${n} = ${NT.formatFactors(factors)}`, "factors"); toast("Saved"); }, "ghost sm")));
  };
  const gl = () => {
    ctx.setPref("list", listIn.value);
    try {
      const xs = listIn.value.split(/[\s,;]+/).filter(Boolean).map(NT.toBig);
      if (xs.length < 2) { gOut.replaceChildren(emptyNote("Type two or more numbers.")); return; }
      gOut.replaceChildren(kv("GCD (greatest common divisor)", String(NT.gcdList(xs)), { mono: true, big: true }), kv("LCM (least common multiple)", String(NT.lcmList(xs)), { mono: true, big: true }));
    } catch (e) { gOut.replaceChildren(h("div.err", e.message)); }
  };
  const rng = () => {
    ctx.setPref("lo", lo.value); ctx.setPref("hi", hi.value);
    const a = Number(lo.value.replace(/[\s,]/g, "")), b = Number(hi.value.replace(/[\s,]/g, ""));
    if (!Number.isFinite(a) || !Number.isFinite(b)) { rOut.replaceChildren(h("div.err", "Type two whole numbers.")); return; }
    if (b - a > 5e7) { rOut.replaceChildren(h("div.err", "Ranges up to 50 million numbers wide.")); return; }
    try {
      const r = NT.primesBetween(a, b, 5000);
      rOut.replaceChildren(h("div.small.muted", r.more ? `First ${r.primes.length} primes shown (the range has more).` : `${r.primes.length} prime${r.primes.length === 1 ? "" : "s"} between ${fmtN(a)} and ${fmtN(b)}.`),
        h("p.mono.small.scx-wrap", r.primes.join(", ")), copyBtn(() => r.primes.join(", "), "Copy list"));
    } catch (e) { rOut.replaceChildren(h("div.err", e.message)); }
  };
  nIn.oninput = debounce(one, 200); listIn.oninput = debounce(gl, 150); lo.oninput = hi.oninput = debounce(rng, 250);
  one(); gl(); rng();
  return h("div.stack",
    field("Number (up to 60 digits)", nIn), err, out,
    card(h("h3", "GCD & LCM"), listIn, gOut),
    card(h("h3", "Primes in a range"), h("div.grid2", field("From", lo), field("To", hi)), rOut));
}

/* ================================================================= roman */
function romanNode(s) {
  const { over, rest } = NT.splitVinculum(s);
  return h("span.scx-roman", over ? h("span.scx-over", over) : null, rest);
}
export function roman(ctx) {
  let mode = ctx.pref("mode", "toRoman"), big = ctx.pref("big", false);
  const inp = input({ class: "input mono big-input", value: ctx.pref("in", "2026"), "aria-label": "Input", autocomplete: "off" });
  const out = h("div.scx-romanout", { "aria-live": "polite" }), err = errorBox(), sub = h("div.small.muted");
  let plain = "";
  const hints = { toRoman: "A number, e.g. 1994", fromRoman: "A Roman numeral, e.g. MCMXCIV", date: "A date, e.g. 2026-12-03" };
  const run = () => {
    ctx.setPref("in", inp.value); ctx.setPref("mode", mode); ctx.setPref("big", big);
    inp.placeholder = hints[mode]; err.show(""); out.replaceChildren(); sub.textContent = ""; plain = "";
    const t = inp.value.trim();
    if (!t) return;
    try {
      if (mode === "toRoman") {
        const n = Number(t.replace(/[\s,]/g, ""));
        plain = NT.toRoman(n, { vinculum: big });
        out.append(romanNode(plain));
        if (n > 3999) sub.textContent = "A line over letters multiplies them by 1,000.";
      } else if (mode === "fromRoman") {
        const n = NT.fromRoman(t);
        plain = String(n);
        out.append(fmtN(n));
      } else {
        plain = NT.romanDate(t);
        out.append(plain);
        sub.textContent = "Year · month · day";
      }
    } catch (e) { err.show(e.message); }
  };
  inp.oninput = run;
  const today = new Date();
  run();
  return h("div.stack.narrow",
    seg([["toRoman", "Number → Roman"], ["fromRoman", "Roman → number"], ["date", "Date"]], mode, (m) => { mode = m; if (m === "date") inp.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`; else if (m === "fromRoman" && /^\d/.test(inp.value)) inp.value = plain && /^[IVXLCDM]/.test(plain) ? plain : "MCMXCIV"; else if (m === "toRoman" && !/^\d/.test(inp.value)) inp.value = plain && /^\d+$/.test(plain) ? plain : "2026"; run(); }, "Direction"),
    inp, toggle("Large numbers (up to 3,999,999 with overlines)", big, (v) => { big = v; run(); }),
    err, out, sub, h("div.row.wrap", copyBtn(() => plain, "Copy", "primary")),
    card(h("h3", "The symbols"), table([["Symbol", "Value", "Symbol", "Value"], ["I", "1", "C", "100"], ["V", "5", "D", "500"], ["X", "10", "M", "1,000"], ["L", "50", h("span.scx-over", "V"), "5,000"]]),
      h("p.small.muted", "A smaller symbol before a bigger one subtracts: IV = 4, IX = 9, XL = 40, XC = 90, CD = 400, CM = 900. A symbol never repeats more than three times in a row.")));
}

/* ============================================================== numwords */
export function numwords(ctx) {
  const st = ctx.pref("st", { n: "1234.56", lang: "en", mode: "words", cur: "USD", cheque: "cheque", caps: "sentence" });
  const save = () => ctx.setPref("st", st);
  const inp = input({ class: "input mono big-input", value: st.n, inputmode: "decimal", "aria-label": "Number" });
  const out = h("div.scx-words", { "aria-live": "polite" }), err = errorBox(), all = h("div.kvs");
  const opts = h("div.row.wrap");
  let text = "";
  const run = () => {
    st.n = inp.value; save(); err.show(""); text = "";
    try {
      if (!inp.value.trim()) { out.textContent = ""; all.replaceChildren(); return; }
      if (st.mode === "money") text = W.moneyToWords(inp.value, { currency: st.cur, style: st.cheque, uk: st.lang === "en-gb" });
      else text = W.numberToWords(inp.value, { lang: st.lang, ordinal: st.mode === "ordinal" });
      text = W.capitalize(text, st.caps);
      out.textContent = text;
      if (st.mode === "words") all.replaceChildren(...Object.entries(W.LANGS).filter(([k]) => k !== st.lang).map(([k, l]) => { try { return kv(l, W.numberToWords(inp.value, { lang: k })); } catch { return null; } }).filter(Boolean));
      else all.replaceChildren();
    } catch (e) { err.show(e.message); out.textContent = ""; all.replaceChildren(); }
  };
  const renderOpts = () => opts.replaceChildren(
    st.mode === "money" ? null : field("Language", select(Object.entries(W.LANGS).filter(([k]) => st.mode !== "ordinal" || k.startsWith("en")), st.lang, (v) => { st.lang = v; run(); })),
    st.mode === "money" ? field("Currency", select(Object.entries(W.CURRENCIES).map(([k, c]) => [k, `${k} · ${c[1]}`]), st.cur, (v) => { st.cur = v; run(); })) : null,
    st.mode === "money" ? field("Style", select([["cheque", "Cheque (and 56/100)"], ["words", "All words (and fifty-six cents)"]], st.cheque, (v) => { st.cheque = v; run(); })) : null,
    st.mode === "money" ? field("English", select([["en", "US (no 'and')"], ["en-gb", "UK (with 'and')"]], st.lang === "en-gb" ? "en-gb" : "en", (v) => { st.lang = v; run(); })) : null,
    field("Capitals", select([["lower", "lower case"], ["sentence", "Sentence case"], ["title", "Title Case"], ["upper", "UPPER CASE"]], st.caps, (v) => { st.caps = v; run(); })));
  inp.oninput = run;
  renderOpts(); run();
  return h("div.stack",
    inp,
    seg([["words", "Words"], ["ordinal", "Ordinal (English)"], ["money", "Money / cheque"]], st.mode, (m) => { st.mode = m; if (m === "ordinal" && !st.lang.startsWith("en")) st.lang = "en"; renderOpts(); run(); }, "Style"),
    opts, err, out, shareRow(() => text),
    h("details", { open: device.form !== "phone" }, h("summary", "In other languages"), all),
    h("p.small.muted", "Up to 10¹⁵ and beyond in English (quadrillions). Decimals are read digit by digit. Portuguese uses Brazilian spelling."));
}

/* ============================================================= constants */
const SUPD = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function sci(v) {
  const m = /^(-?[\d.]+)e([-+]?\d+)$/i.exec(v);
  if (!m) return v.replace(/(\d)(?=(\d{3})+(?!\d)(?=\.|$))/g, "$1 ");
  return `${m[1]} × 10${m[2].replace(/^\+/, "").split("").map((c) => SUPD[c] || c).join("")}`;
}
export function constants(ctx) {
  let field_ = ctx.pref("field", "all");
  const q = input({ type: "search", placeholder: "Search: Planck, electron, gas, pi…", "aria-label": "Search constants", value: ctx.pref("q", "") });
  const list = h("div.list.scx-consts");
  const render = () => {
    ctx.setPref("q", q.value); ctx.setPref("field", field_);
    const t = q.value.trim().toLowerCase();
    const rows = P.CONSTANTS.filter((c) => (field_ === "all" || c.field === field_) && (!t || `${c.name} ${c.sym} ${c.unit} ${P.CONST_FIELDS[c.field]}`.toLowerCase().includes(t)));
    list.replaceChildren(...(rows.length ? rows.map((c) => h("div.item.scx-const",
      h("div.scx-sym", c.sym),
      h("div.meta", h("div.title", c.name), h("div.sub.mono", sci(c.value), c.unit ? " " + c.unit : ""),
        h("div.sub.small", c.unc === "exact" ? (c.field === "math" ? "Mathematical constant" : "Exact by definition") : `Uncertainty ± ${sci(c.unc)}`, c.note ? ` · ${c.note}` : "")),
      btn("check", "Copy", () => copyText(c.value, `${c.sym} copied: ${c.value}`), "ghost sm"))) : [emptyNote("No constant matches.")]));
  };
  q.oninput = render; render();
  return h("div.stack", q,
    seg([["all", "All"], ...Object.entries(P.CONST_FIELDS)], field_, (f) => { field_ = f; render(); }, "Field"),
    list, h("p.small.muted", "Values are CODATA 2018 (the SI has fixed c, h, e, k and Nₐ exactly since 2019). Copy gives plain digits like 6.62607015e-34, which the Calculator understands: paste it there."));
}

/* ============================================================== periodic */
export function periodic(ctx) {
  const grid = h("div.scx-pt", { role: "grid", "aria-label": "Periodic table" });
  const detail = h("div.stack");
  const q = input({ type: "search", placeholder: "Find: iron, Fe, 26…", "aria-label": "Find element" });
  let cat = null, sel = ctx.pref("sel", 26);
  const cells = new Map();
  for (const e of P.ELEMENTS) {
    const c = h("button.scx-el", { type: "button", style: { gridRow: String(e.row > 7 ? e.row + 1 : e.row), gridColumn: String(e.col), "--c": P.CATEGORIES[e.cat][1] }, title: `${e.name} (${e.z})`, "aria-label": `${e.z} ${e.name}`, onclick: () => show(e) },
      h("span.scx-z", String(e.z)), h("span.scx-s", e.sym), h("span.scx-m", e.stable ? String(+e.mass.toPrecision(5)) : e.massText));
    cells.set(e.z, c); grid.append(c);
  }
  grid.append(h("div.scx-ph", { style: { gridRow: "6", gridColumn: "3", "--c": P.CATEGORIES.lanthanide[1] } }, "57–71"), h("div.scx-ph", { style: { gridRow: "7", gridColumn: "3", "--c": P.CATEGORIES.actinide[1] } }, "89–103"));
  const legend = h("div.chips.wrap-chips.scx-legend", Object.entries(P.CATEGORIES).map(([k, [name, col]]) => h("button.chip", { type: "button", dataset: { k }, onclick: () => { cat = cat === k ? null : k; filter(); } }, h("span.scx-dot", { style: { background: col } }), name)));
  function filter() {
    const t = q.value.trim().toLowerCase();
    for (const e of P.ELEMENTS) {
      const hit = (!cat || e.cat === cat) && (!t || e.name.toLowerCase().includes(t) || e.sym.toLowerCase() === t || String(e.z) === t);
      cells.get(e.z).classList.toggle("dim", !hit);
    }
    legend.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.k === cat));
  }
  function show(e) {
    sel = e.z; ctx.setPref("sel", e.z);
    cells.forEach((c, z) => c.classList.toggle("sel", z === e.z));
    detail.replaceChildren(card(
      h("div.scx-dhead", h("div.scx-big", { style: { "--c": P.CATEGORIES[e.cat][1] } }, h("span.scx-z", String(e.z)), h("span.scx-s", e.sym)), h("div", h("h3", e.name), h("div.small.muted", P.CATEGORIES[e.cat][0]))),
      kvList([kv("Atomic number", String(e.z)), kv("Standard atomic weight", e.stable ? `${e.massText} u` : `${e.massText} (mass number of its longest-lived isotope)`),
        kv("Group", e.group ? String(e.group) : "— (f-block)"), kv("Period", String(e.period)), kv("Block", e.block + "-block"),
        kv("Electron configuration", e.config + (e.predicted ? " (predicted)" : ""), { mono: true }),
        kv("Electronegativity (Pauling)", e.en != null ? String(e.en) : "not established")])));
  }
  q.oninput = filter;
  show(P.ELEMENTS[sel - 1] || P.ELEMENTS[0]);
  // Molar mass
  const fIn = input({ class: "input mono", value: ctx.pref("formula", "CuSO4·5H2O"), "aria-label": "Chemical formula", placeholder: "e.g. H2SO4, Ca(OH)2, CuSO4·5H2O" });
  const mOut = h("div.stack");
  const mm = () => {
    ctx.setPref("formula", fIn.value);
    if (!fIn.value.trim()) { mOut.replaceChildren(); return; }
    try {
      const r = P.molarMass(fIn.value);
      mOut.replaceChildren(kv("Molar mass", `${r.mass.toFixed(3)} g/mol`, { big: true }),
        table([["Element", "Atoms", "Mass (g/mol)", "Mass %"], ...r.parts.map((p) => [`${P.bySymbol[p.sym].name} (${p.sym})`, String(p.count), p.mass.toFixed(3), p.pct.toFixed(2) + "%"])]),
        h("div.row.wrap", copyBtn(() => r.mass.toFixed(3), "Copy"), btn("check", "Save result", () => { ctx.remember(`${fIn.value}: ${r.mass.toFixed(3)} g/mol`, "molar mass"); toast("Saved"); }, "ghost sm")));
    } catch (e) { mOut.replaceChildren(h("div.err", e.message)); }
  };
  fIn.oninput = debounce(mm, 150); mm();
  return h("div.stack",
    q, legend,
    h("div.scx-ptwrap", { tabindex: "0", "aria-label": "Periodic table (scrolls sideways on small screens)" }, grid),
    detail,
    card(h("h3", "Molar mass calculator"), fIn, h("p.small.muted", "Brackets (), [] and hydrates with · or . work. Charges at the end (like 3- or 2+) are ignored."), mOut));
}

/* =============================================================== physics */
const fmtSI = (x, unit) => (Number.isFinite(x) ? P.formatSI(x, unit, 5) : "—");
function solveBlock(title, vars, solve, note) {
  // vars: [[key, label, unit]]; fill any (n-1) → the last one is computed. solve(known) → all values.
  const ins = {}, out = h("div.small.scx-bout"), err = h("div.err", { hidden: true });
  const run = () => {
    const known = {};
    for (const [k] of vars) { const v = P.parseSI(ins[k].value); if (ins[k].value.trim()) known[k] = v; }
    err.hidden = true; out.textContent = "";
    for (const [k] of vars) ins[k].classList.remove("scx-calc");
    const keys = Object.keys(known);
    if (keys.some((k) => !Number.isFinite(known[k]))) { err.textContent = "One of the values isn't a number (prefixes like k, M, m, µ are fine)."; err.hidden = false; return; }
    if (keys.length !== vars.length - 1) { out.textContent = `Fill in any ${vars.length - 1}; the other is worked out.`; return; }
    try {
      const all = solve(known);
      const miss = vars.find(([k]) => !(k in known));
      const v = all[miss[0]];
      if (!Number.isFinite(v)) throw new Error(`${miss[1]} can't be worked out from these values (check for zeros or negative numbers under a square root).`);
      out.replaceChildren(h("strong", `${miss[1]} = ${fmtSI(v, miss[2])}`), h("span.muted", `  (${fN(v, 8)} ${miss[2]})`), copyBtn(() => `${fN(v, 10)} ${miss[2]}`, "Copy"));
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  };
  return card(h("h3", title), h("div.scx-vars", vars.map(([k, l, u]) => field(`${l}${u ? " (" + u + ")" : ""}`, (ins[k] = input({ class: "input num", inputmode: "decimal", "aria-label": l, oninput: run }))))),
    err, out, note ? h("p.small.muted", note) : null, btn("delete", "Clear", () => { for (const k in ins) ins[k].value = ""; run(); }, "ghost sm"));
}
export function physics(ctx) {
  let tab = ctx.pref("tab", "ohm");
  const body = h("div.stack");
  const TABS = {
    ohm: () => {
      const vars = [["V", "Voltage", "V"], ["I", "Current", "A"], ["R", "Resistance", "Ω"], ["P", "Power", "W"]];
      const ins = {}, out = h("div"), err = errorBox();
      const run = () => {
        err.show(""); out.replaceChildren();
        const g = {};
        for (const [k] of vars) if (ins[k].value.trim()) g[k] = P.parseSI(ins[k].value);
        if (Object.values(g).some((x) => !Number.isFinite(x))) { err.show("One of the values isn't a number."); return; }
        if (Object.keys(g).length !== 2) { out.replaceChildren(emptyNote("Fill in any two of the four.")); return; }
        try { const r = P.ohm(g); out.replaceChildren(kvList(vars.map(([k, l, u]) => kv(l, fmtSI(r[k], u), { big: !(k in g) })))); } catch (e) { err.show(e.message); }
      };
      const node = h("div.stack", h("div.scx-vars", vars.map(([k, l, u]) => field(`${l} (${u})`, (ins[k] = input({ class: "input num", inputmode: "decimal", "aria-label": l, oninput: run }))))),
        err, out, h("p.small.muted", "V = I × R, P = V × I. Prefixes work: 4.7k, 220m, 10µ, 2M."), btn("delete", "Clear", () => { for (const k in ins) ins[k].value = ""; run(); }, "ghost sm"));
      run(); return node;
    },
    resist: () => {
      const ta = textarea({ rows: 3, value: ctx.pref("rs", "100, 220, 4.7k"), "aria-label": "Resistor values", placeholder: "e.g. 100, 220, 4.7k" });
      const out = h("div.kvs");
      const run = () => {
        ctx.setPref("rs", ta.value);
        const rs = ta.value.split(/[\s,;]+/).filter(Boolean).map(P.parseSI);
        if (!rs.length || rs.some((x) => !(x > 0))) { out.replaceChildren(h("div.err", "Type positive values like 100, 2.2k, 1M.")); return; }
        out.replaceChildren(kv("In series", fmtSI(P.seriesR(rs), "Ω"), { big: true }), kv("In parallel", fmtSI(P.parallelR(rs), "Ω"), { big: true }), kv("Resistors", String(rs.length)));
      };
      ta.oninput = run; run();
      return h("div.stack", ta, out);
    },
    colour: () => {
      let n = ctx.pref("bands", 4);
      let bands = ctx.pref("bc", ["yellow", "violet", "red", "gold", "brown", "brown"]);
      const pic = h("div.scx-resistor"), sels = h("div.scx-bandsel"), out = h("div.kvs");
      const vIn = input({ class: "input num", value: ctx.pref("rv", "4.7k"), "aria-label": "Resistance", inputmode: "decimal" });
      const tolSel = select([[1, "±1%"], [2, "±2%"], [5, "±5%"], [10, "±10%"], [0.5, "±0.5%"]], ctx.pref("tol", 5), (v) => { ctx.setPref("tol", Number(v)); enc(); }, { "aria-label": "Tolerance" });
      const encOut = h("div.stack");
      const digitC = P.COLORS.filter((c) => c.digit != null), multC = P.COLORS.filter((c) => c.mult != null), tolC = P.COLORS.filter((c) => c.tol != null), tcC = P.COLORS.filter((c) => c.tc != null);
      const roles = () => { const nd = n === 4 ? 2 : 3; return [...Array(nd).fill("digit"), "mult", "tol", ...(n === 6 ? ["tc"] : [])]; };
      const draw = (bs) => h("div.scx-res", h("span.scx-lead"), h("div.scx-body", bs.map((b) => h("span.scx-band", { style: { background: P.COLORS.find((c) => c.name === b)?.css || "transparent" }, title: b }))), h("span.scx-lead"));
      const dec = () => {
        ctx.setPref("bands", n); ctx.setPref("bc", bands);
        const rs = roles(), bs = rs.map((_, i) => bands[i]);
        sels.replaceChildren(...rs.map((role, i) => field(`Band ${i + 1} · ${{ digit: "digit", mult: "multiplier", tol: "tolerance", tc: "temp. coeff." }[role]}`,
          select(({ digit: digitC, mult: multC, tol: tolC, tc: tcC })[role].map((c) => [c.name, c.name + (role === "digit" ? ` (${c.digit})` : role === "mult" ? ` (×${fmtN(c.mult)})` : role === "tol" ? ` (±${c.tol}%)` : ` (${c.tc} ppm/K)`)]), bs[i],
            (v) => { bands[i] = v; dec(); }))));
        pic.replaceChildren(draw(bs));
        try { const r = P.decodeBands(bs); out.replaceChildren(kv("Resistance", fmtSI(r.ohms, "Ω"), { big: true }), r.tol != null ? kv("Tolerance", `±${r.tol}% (${fmtSI(r.ohms * (1 - r.tol / 100), "Ω")} – ${fmtSI(r.ohms * (1 + r.tol / 100), "Ω")})`) : null, r.tc != null ? kv("Temperature coefficient", `${r.tc} ppm/K`) : null); }
        catch (e) { out.replaceChildren(h("div.err", e.message)); }
      };
      const fix = () => { const rs = roles(); rs.forEach((role, i) => { const ok = ({ digit: digitC, mult: multC, tol: tolC, tc: tcC })[role].some((c) => c.name === bands[i]); if (!ok) bands[i] = role === "digit" ? "brown" : role === "mult" ? "black" : "brown"; }); };
      const enc = () => {
        ctx.setPref("rv", vIn.value);
        const v = P.parseSI(vIn.value);
        try {
          const r = P.encodeBands(v, { bands: n, tol: Number(tolSel.value) });
          const e24 = P.nearestE(v);
          encOut.replaceChildren(draw(r.bands), h("div.small", r.bands.join(" · ")), r.exact ? null : h("p.warn-text", `Rounded to ${fmtSI(r.ohms, "Ω")} (${n === 4 ? 2 : 3} significant digits).`),
            Math.abs(e24 - v) / v > 1e-9 ? h("p.small.muted", `Nearest standard (E24) value: ${fmtSI(e24, "Ω")}`) : h("p.small.muted", "A standard E24 value ✓"));
        } catch (e) { encOut.replaceChildren(h("div.err", e.message)); }
      };
      vIn.oninput = enc;
      fix(); dec(); enc();
      return h("div.stack", seg([[4, "4 bands"], [5, "5 bands"], [6, "6 bands"]], n, (v) => { n = Number(v); fix(); dec(); enc(); }, "Bands"),
        card(h("h3", "Colours → value"), pic, sels, out), card(h("h3", "Value → colours"), h("div.grid2", field("Resistance (Ω)", vIn), field("Tolerance", tolSel)), encOut));
    },
    suvat: () => {
      const vars = [["s", "Displacement s", "m"], ["u", "Initial velocity u", "m/s"], ["v", "Final velocity v", "m/s"], ["a", "Acceleration a", "m/s²"], ["t", "Time t", "s"]];
      const ins = {}, out = h("div"), err = errorBox();
      const run = () => {
        err.show(""); out.replaceChildren();
        const g = {};
        for (const [k] of vars) if (ins[k].value.trim()) g[k] = readNum(ins[k].value);
        if (Object.values(g).some((x) => !Number.isFinite(x))) { err.show("One of the values isn't a number."); return; }
        if (Object.keys(g).length !== 3) { out.replaceChildren(emptyNote("Fill in any three of the five.")); return; }
        try { const r = S_suvat(g); out.replaceChildren(kvList(vars.map(([k, l, u]) => kv(l, `${fN(r[k], 8)} ${u}`, { big: !(k in g) })))); } catch (e) { err.show(e.message); }
      };
      const node = h("div.stack", h("div.scx-vars", vars.map(([k, l, u]) => field(`${l} (${u})`, (ins[k] = input({ class: "input num", inputmode: "decimal", "aria-label": l, oninput: run }))))),
        err, out, h("p.small.muted", "Constant acceleration only. v = u + at, s = ut + ½at², v² = u² + 2as, s = ½(u + v)t. Use 9.81 for gravity (negative if up is positive). Where a square root is needed, the positive answer is shown."),
        btn("delete", "Clear", () => { for (const k in ins) ins[k].value = ""; run(); }, "ghost sm"));
      run(); return node;
    },
    energy: () => h("div.stack",
      solveBlock("Kinetic energy  E = ½ m v²", [["E", "Energy", "J"], ["m", "Mass", "kg"], ["v", "Speed", "m/s"]], (k) => ({ E: k.E ?? 0.5 * k.m * k.v ** 2, m: k.m ?? (2 * k.E) / k.v ** 2, v: k.v ?? Math.sqrt((2 * k.E) / k.m) })),
      solveBlock("Potential energy  E = m g h", [["E", "Energy", "J"], ["m", "Mass", "kg"], ["h", "Height", "m"]], (k) => ({ E: k.E ?? k.m * 9.80665 * k.h, m: k.m ?? k.E / (9.80665 * k.h), h: k.h ?? k.E / (9.80665 * k.m) }), "Uses g = 9.80665 m/s²."),
      solveBlock("Work  W = F d", [["W", "Work", "J"], ["F", "Force", "N"], ["d", "Distance", "m"]], (k) => ({ W: k.W ?? k.F * k.d, F: k.F ?? k.W / k.d, d: k.d ?? k.W / k.F })),
      solveBlock("Power  P = E / t", [["P", "Power", "W"], ["E", "Energy", "J"], ["t", "Time", "s"]], (k) => ({ P: k.P ?? k.E / k.t, E: k.E ?? k.P * k.t, t: k.t ?? k.E / k.P }))),
    force: () => h("div.stack",
      solveBlock("Newton's second law  F = m a", [["F", "Force", "N"], ["m", "Mass", "kg"], ["a", "Acceleration", "m/s²"]], (k) => ({ F: k.F ?? k.m * k.a, m: k.m ?? k.F / k.a, a: k.a ?? k.F / k.m })),
      solveBlock("Pressure  p = F / A", [["p", "Pressure", "Pa"], ["F", "Force", "N"], ["A", "Area", "m²"]], (k) => ({ p: k.p ?? k.F / k.A, F: k.F ?? k.p * k.A, A: k.A ?? k.F / k.p })),
      solveBlock("Density  ρ = m / V", [["rho", "Density", "kg/m³"], ["m", "Mass", "kg"], ["V", "Volume", "m³"]], (k) => ({ rho: k.rho ?? k.m / k.V, m: k.m ?? k.rho * k.V, V: k.V ?? k.m / k.rho })),
      solveBlock("Weight  W = m g", [["W", "Weight", "N"], ["m", "Mass", "kg"]], (k) => ({ W: k.W ?? k.m * 9.80665, m: k.m ?? k.W / 9.80665 }), "Uses g = 9.80665 m/s².")),
    waves: () => h("div.stack",
      solveBlock("Wave speed  v = f λ", [["v", "Speed", "m/s"], ["f", "Frequency", "Hz"], ["l", "Wavelength", "m"]], (k) => ({ v: k.v ?? k.f * k.l, f: k.f ?? k.v / k.l, l: k.l ?? k.v / k.f }), "Light in vacuum: 299792458 m/s. Sound in air at 20 °C: about 343 m/s."),
      solveBlock("Period  T = 1 / f", [["T", "Period", "s"], ["f", "Frequency", "Hz"]], (k) => ({ T: k.T ?? 1 / k.f, f: k.f ?? 1 / k.T })),
      solveBlock("Photon energy  E = h f", [["E", "Energy", "J"], ["f", "Frequency", "Hz"]], (k) => ({ E: k.E ?? 6.62607015e-34 * k.f, f: k.f ?? k.E / 6.62607015e-34 }))),
  };
  const S_suvat = P.suvat;
  const render = () => { ctx.setPref("tab", tab); body.replaceChildren(TABS[tab]()); };
  render();
  return h("div.stack",
    seg([["ohm", "Ohm's law"], ["resist", "Series / parallel"], ["colour", "Colour code"], ["suvat", "Motion (SUVAT)"], ["energy", "Energy"], ["force", "Force & density"], ["waves", "Waves"]], tab, (t) => { tab = t; render(); }, "Calculator"),
    body);
}
