// FreeArithmetic simulation: Fractions on a number line (partition, place, equivalent fractions, compare, mixed numbers).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.
import { makeRng, randomSeed } from "../engine/rng.js";

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ----------
   A marker position is a whole number of pieces k on a line cut into `den` equal pieces per whole,
   so its value is exactly k/den (no floating-point drift). */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const ORD = { 1: ["whole", "wholes"], 2: ["half", "halves"], 3: ["third", "thirds"], 4: ["fourth", "fourths"], 5: ["fifth", "fifths"], 6: ["sixth", "sixths"],
  7: ["seventh", "sevenths"], 8: ["eighth", "eighths"], 9: ["ninth", "ninths"], 10: ["tenth", "tenths"], 11: ["eleventh", "elevenths"], 12: ["twelfth", "twelfths"] };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const model = {
  gcd,
  DENS: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  FAMILIES: { halves: [2, 4, 8], thirds: [3, 6, 12], fifths: [5, 10] },
  simplify(n, d) { const g = gcd(n, d); return { n: n / g, d: d / g }; },
  pieceName: (d, plural = true) => (ORD[d] ? ORD[d][plural ? 1 : 0] : `${d}ths`),
  // "3/4", or "1 3/4" when mixed and n > d, whole numbers as "2"
  label(n, d, mixed = false) {
    if (n === 0) return "0";
    if (n % d === 0) return String(n / d);
    if (mixed && n > d) return `${Math.floor(n / d)} ${n % d}/${d}`;
    return `${n}/${d}`;
  },
  words(n, d) {
    if (n === 0) return "zero";
    const w = Math.floor(n / d), r = n % d;
    const part = r ? `${r} ${model.pieceName(d, r !== 1)}` : "";
    if (!w) return part;
    return r ? `${w} and ${part}` : `${w} ${w === 1 ? "whole" : "wholes"}`;
  },
  // numerator that names n/d on a line cut into dd pieces, or null if n/d is not a tick there
  numeratorOn: (n, d, dd) => ((n * dd) % d === 0 ? (n * dd) / d : null),
  equivalents(n, d, dens) { const out = []; for (const dd of dens) { const k = model.numeratorOn(n, d, dd); if (k != null) out.push({ n: k, d: dd }); } return out; },
  compare: (n1, d1, n2, d2) => { const x = n1 * d2 - n2 * d1; return x < 0 ? "<" : x > 0 ? ">" : "="; },
  initial: () => ({ den: 4, pos: 0, den2: 8, pos2: 0, max: 1, family: "halves", mixed: false, target: null, hits: 0, tries: 0, last: null }),
  setDen(S, d) { d = clamp(Math.round(d), 2, 12); return { ...S, den: d, pos: clamp(Math.round((S.pos * d) / S.den), 0, d * S.max), target: null, last: null }; },
  setDen2(S, d) { d = clamp(Math.round(d), 2, 12); return { ...S, den2: d, pos2: clamp(Math.round((S.pos2 * d) / S.den2), 0, d * S.max) }; },
  setMax(S, m) { m = clamp(Math.round(m), 1, 3); return { ...S, max: m, pos: clamp(S.pos, 0, S.den * m), pos2: clamp(S.pos2, 0, S.den2 * m), target: S.target && S.target.n > S.target.d * m ? null : S.target }; },
  setA: (S, k) => ({ ...S, pos: clamp(Math.round(k), 0, S.den * S.max) }),
  setB: (S, k) => ({ ...S, pos2: clamp(Math.round(k), 0, S.den2 * S.max) }),
  moveA: (S, dk) => model.setA(S, S.pos + dk),
  moveB: (S, dk) => model.setB(S, S.pos2 + dk),
  setFamily: (S, f) => (model.FAMILIES[f] ? { ...S, family: f } : S),
  setMixed: (S, on) => ({ ...S, mixed: !!on }),
  // a target on the current line (never 0, never the marker's current spot)
  newTarget(S, r) {
    const top = S.den * S.max;
    let n = r.int(1, top - 1);
    if (n === S.pos) n = n + 1 < top ? n + 1 : n - 1;
    return { ...S, target: { n, d: S.den }, last: null };
  },
  checkTarget(S) {
    if (!S.target) return S;
    const ok = S.pos * S.target.d === S.target.n * S.den;
    return { ...S, tries: S.tries + 1, hits: S.hits + (ok ? 1 : 0), last: ok ? "hit" : "miss", target: ok ? null : S.target };
  },
  snapshot(S) {
    const fam = model.FAMILIES[S.family];
    return { den: S.den, pos: S.pos, den2: S.den2, pos2: S.pos2, max: S.max, family: S.family, mixed: S.mixed,
      target: S.target ? { ...S.target } : null, hits: S.hits, tries: S.tries, last: S.last,
      value: S.pos / S.den, value2: S.pos2 / S.den2, cmp: model.compare(S.pos, S.den, S.pos2, S.den2),
      simplest: model.simplify(S.pos, S.den), label: model.label(S.pos, S.den, S.mixed), label2: model.label(S.pos2, S.den2, S.mixed),
      equivalents: model.equivalents(S.pos, S.den, fam).map((f) => `${f.n}/${f.d}`) };
  },
  initialState: () => model.initial(),
};

/* ---------- view ---------- */
const ID = "fraction-line";
const COL_A = "#f59e0b", COL_B = "#3b82f6", COL_EQ = "#10b981", COL_T = "#ef4444";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-sr{position:absolute!important;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-wrap button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-ctrls{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))}
.sim-${ID}-grp{display:grid;gap:6px;background:var(--panel-2);border-radius:12px;padding:8px}
.sim-${ID}-grp > b{font-weight:700}
.sim-${ID}-grp label,.sim-${ID}-slide{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-slide input[type=range]{flex:1 1 140px;min-width:0;accent-color:var(--accent)}
.sim-${ID}-grp button{background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-grp output{font-weight:700;min-width:3.5em;text-align:center;font-variant-numeric:tabular-nums}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block;touch-action:none;cursor:pointer}
.sim-${ID}-svg text{fill:var(--text);font:600 17px system-ui,sans-serif}
.sim-${ID}-svg .m{fill:var(--muted);font-size:14px}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read b{color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const rnd = makeRng(randomSeed());
  let S = model.initialState();
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };
  const set = (next, msg) => { S = next; draw(); if (msg) announce(typeof msg === "function" ? msg() : msg); ctx.onChange && ctx.onChange(); };
  const L = (n, d) => model.label(n, d, S.mixed);
  const B = (label, fn, aria) => h("button", { class: "btn sm", type: "button", "aria-label": aria || null, onclick: fn }, label);
  const opt = (v, t) => h("option", { value: v }, t);

  const denSel = h("select", { class: "input", onchange: (e) => set(model.setDen(S, +e.target.value), () => `Line A cut into ${S.den} ${model.pieceName(S.den)}.`) }, model.DENS.map((d) => opt(d, `${d} (${model.pieceName(d)})`)));
  const den2Sel = h("select", { class: "input", onchange: (e) => set(model.setDen2(S, +e.target.value), () => `Line B cut into ${S.den2} ${model.pieceName(S.den2)}.`) }, model.DENS.map((d) => opt(d, `${d} (${model.pieceName(d)})`)));
  const maxSel = h("select", { class: "input", onchange: (e) => set(model.setMax(S, +e.target.value), () => `Lines now go from 0 to ${S.max}.`) }, [1, 2, 3].map((m) => opt(m, `0 to ${m}`)));
  const famSel = h("select", { class: "input", onchange: (e) => set(model.setFamily(S, e.target.value)) }, opt("halves", "halves, fourths, eighths"), opt("thirds", "thirds, sixths, twelfths"), opt("fifths", "fifths, tenths"));
  const mixedBox = h("input", { type: "checkbox", onchange: (e) => set(model.setMixed(S, e.target.checked)) });
  const rangeA = h("input", { type: "range", min: 0, step: 1, "aria-label": "Marker A position", oninput: (e) => set(model.setA(S, +e.target.value)) });
  const rangeB = h("input", { type: "range", min: 0, step: 1, "aria-label": "Marker B position", oninput: (e) => set(model.setB(S, +e.target.value)) });
  const outA = h("output", {}), outB = h("output", {});
  const tgtOut = h("div", { "aria-hidden": "true" });
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 660 410", role: "img", tabindex: 0, "aria-label": "Fraction number lines", "data-nav": "off" });
  const read = h("div", { class: `sim-${ID}-read` });

  const grpA = h("div", { class: `sim-${ID}-grp` }, h("b", { style: `color:${COL_A}` }, "Line A (marker A)"),
    h("label", {}, "Equal parts per whole", denSel),
    h("div", { class: `sim-${ID}-slide` }, B("−", () => set(model.moveA(S, -1), () => `A at ${L(S.pos, S.den)}`), "Move A one part left"), rangeA, B("+", () => set(model.moveA(S, 1), () => `A at ${L(S.pos, S.den)}`), "Move A one part right"), outA));
  const grpB = h("div", { class: `sim-${ID}-grp` }, h("b", { style: `color:${COL_B}` }, "Line B (marker B) for comparing"),
    h("label", {}, "Equal parts per whole", den2Sel),
    h("div", { class: `sim-${ID}-slide` }, B("−", () => set(model.moveB(S, -1), () => `B at ${L(S.pos2, S.den2)}`), "Move B one part left"), rangeB, B("+", () => set(model.moveB(S, 1), () => `B at ${L(S.pos2, S.den2)}`), "Move B one part right"), outB));
  const grpV = h("div", { class: `sim-${ID}-grp` }, h("b", {}, "View"),
    h("label", {}, "Number line length", maxSel), h("label", {}, "Equivalent lines", famSel), h("label", {}, mixedBox, "Show mixed numbers (1 1/4)"));
  const grpT = h("div", { class: `sim-${ID}-grp` }, h("b", { style: `color:${COL_T}` }, "Target practice"), tgtOut,
    h("div", { class: `sim-${ID}-row` },
      B("New target", () => set(model.newTarget(S, rnd), () => `Target: put marker A on ${L(S.target.n, S.target.d)}.`)),
      B("Check A", () => { if (!S.target) { announce("Press New target first."); return; } set(model.checkTarget(S), () => (S.last === "hit" ? `Yes! A is on the target. ${S.hits} of ${S.tries} correct.` : `Not yet: A is at ${L(S.pos, S.den)}. Try again.`)); }),
      B("Reset", () => set(model.initialState(), "Lab reset."))));

  root.append(h("div", { class: `sim-${ID}-wrap` }, svg,
    h("p", { class: "small muted" }, "Drag the markers, or focus the picture and use ← → for A and Shift + ← → for B."),
    h("div", { class: `sim-${ID}-ctrls` }, grpA, grpB, grpV, grpT), read, live));

  // geometry
  const X0 = 40, XW = 580, YA = 70, YB = 170, YF = 255, GAP = 52;
  const xOf = (v) => X0 + (v / S.max) * XW;
  const toK = (e, den) => {
    const m = svg.getScreenCTM(); if (!m) return null;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(m.inverse());
    return { k: Math.round(((p.x - X0) / XW) * S.max * den), y: p.y };
  };
  let drag = null;
  const dragTo = (e) => {
    const den = drag === "B" ? S.den2 : S.den, r = toK(e, den); if (!r) return;
    const next = drag === "B" ? model.setB(S, r.k) : model.setA(S, r.k);
    if (next.pos !== S.pos || next.pos2 !== S.pos2) set(next);
  };
  svg.addEventListener("pointerdown", (e) => {
    const r = toK(e, S.den); if (!r) return;
    drag = r.y > (YA + YB) / 2 && r.y < YF - 20 ? "B" : "A";
    svg.setPointerCapture && svg.setPointerCapture(e.pointerId); dragTo(e);
  });
  svg.addEventListener("pointermove", (e) => { if (drag) dragTo(e); });
  const up = () => { if (drag) announce(drag === "A" ? `A at ${L(S.pos, S.den)}` : `B at ${L(S.pos2, S.den2)}`); drag = null; };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("keydown", (e) => {
    const isB = e.shiftKey;
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = isB ? model.moveB(S, 1) : model.moveA(S, 1);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = isB ? model.moveB(S, -1) : model.moveA(S, -1);
    else if (e.key === "Home") next = isB ? model.setB(S, 0) : model.setA(S, 0);
    else if (e.key === "End") next = isB ? model.setB(S, S.den2 * S.max) : model.setA(S, S.den * S.max);
    if (!next) return;
    e.preventDefault();
    set(next, () => (isB ? `B at ${L(S.pos2, S.den2)}` : `A at ${L(S.pos, S.den)}`));
  });

  function line(y, den, col, labelAll, name) {
    const g = [];
    g.push(h("svg:line", { x1: X0 - 10, y1: y, x2: X0 + XW + 10, y2: y, stroke: "var(--text)", "stroke-width": 3 }));
    const top = den * S.max;
    for (let k = 0; k <= top; k++) {
      const x = xOf(k / den), whole = k % den === 0;
      g.push(h("svg:line", { x1: x, y1: y - (whole ? 13 : 8), x2: x, y2: y + (whole ? 13 : 8), stroke: whole ? "var(--text)" : col, "stroke-width": whole ? 3 : 2 }));
      if (whole || labelAll) g.push(h("svg:text", { x, y: y + 32, "text-anchor": "middle", class: whole ? null : "m" }, L(k, den)));
    }
    if (name) g.push(h("svg:text", { x: 4, y: y + 6, style: `fill:${col}` }, name));
    return g;
  }
  function draw() {
    const d = model.snapshot(S);
    denSel.value = S.den; den2Sel.value = S.den2; maxSel.value = S.max; famSel.value = S.family; mixedBox.checked = S.mixed;
    rangeA.max = S.den * S.max; rangeA.value = S.pos; rangeB.max = S.den2 * S.max; rangeB.value = S.pos2;
    rangeA.setAttribute("aria-valuetext", `${L(S.pos, S.den)}, ${model.words(S.pos, S.den)}`);
    rangeB.setAttribute("aria-valuetext", `${L(S.pos2, S.den2)}, ${model.words(S.pos2, S.den2)}`);
    outA.textContent = L(S.pos, S.den); outB.textContent = L(S.pos2, S.den2);
    tgtOut.textContent = S.target ? `Put A on ${L(S.target.n, S.target.d)}  ·  score ${S.hits}/${S.tries}` : `Score ${S.hits}/${S.tries}. Press New target.`;

    svg.replaceChildren();
    const xa = xOf(d.value), xb = xOf(d.value2);
    // guide line from A down through every line: equivalent fractions sit on it
    svg.append(h("svg:line", { x1: xa, y1: YA - 30, x2: xa, y2: YF + GAP * 2 + 20, stroke: COL_A, "stroke-width": 2, "stroke-dasharray": "6 5", opacity: 0.8 }));
    const fam = model.FAMILIES[S.family];
    svg.append(...line(YA, S.den, COL_A, S.den * S.max <= 12, "A"), ...line(YB, S.den2, COL_B, S.den2 * S.max <= 12, "B"));
    fam.forEach((dd, i) => {
      const y = YF + i * GAP;
      svg.append(...line(y, dd, "var(--muted)", dd * S.max <= 8));
      svg.append(h("svg:text", { x: X0 + XW + 14, y: y + 5, class: "m" }, model.pieceName(dd).slice(0, 4)));
      const k = model.numeratorOn(S.pos, S.den, dd);
      if (k != null) svg.append(h("svg:circle", { cx: xOf(k / dd), cy: y, r: 9, fill: COL_EQ, stroke: "var(--panel)", "stroke-width": 2 }),
        h("svg:text", { x: xOf(k / dd) + 12, y: y - 12, style: `fill:${COL_EQ};font-size:15px` }, L(k, dd)));
    });
    if (S.target) { const xt = xOf(S.target.n / S.target.d); svg.append(h("svg:path", { d: `M${xt} ${YA + 14} l-9 16 h18z`, fill: COL_T })); }
    // markers
    svg.append(h("svg:circle", { cx: xb, cy: YB, r: 12, fill: COL_B, stroke: "var(--panel)", "stroke-width": 3 }),
      h("svg:text", { x: xb, y: YB - 20, "text-anchor": "middle", style: `fill:${COL_B}` }, L(S.pos2, S.den2)));
    svg.append(h("svg:circle", { cx: xa, cy: YA, r: 13, fill: COL_A, stroke: "var(--panel)", "stroke-width": 3 }),
      h("svg:text", { x: xa, y: YA - 22, "text-anchor": "middle", style: `fill:${COL_A}` }, L(S.pos, S.den)));

    const eq = d.equivalents.filter((f) => f !== `${S.pos}/${S.den}`);
    const cmpWord = d.cmp === "=" ? "equal to" : d.cmp === "<" ? "less than" : "greater than";
    svg.setAttribute("aria-label", `Line A from 0 to ${S.max} cut into ${S.den} ${model.pieceName(S.den)}; marker A at ${L(S.pos, S.den)} (${model.words(S.pos, S.den)}). ` +
      `Line B cut into ${S.den2} ${model.pieceName(S.den2)}; marker B at ${L(S.pos2, S.den2)}. A is ${cmpWord} B. ` +
      (S.target ? `Target ${L(S.target.n, S.target.d)}. ` : "") + (eq.length ? `A lines up with ${eq.join(", ")}.` : `A does not line up with a tick on the ${S.family} lines.`));
    const simp = d.simplest;
    read.replaceChildren(
      h("div", {}, h("b", {}, `A = ${L(S.pos, S.den)}`), ` (${model.words(S.pos, S.den)})`, S.pos && (simp.d !== S.den) ? `, simplest form ${model.label(simp.n, simp.d, S.mixed)}` : "", S.pos > S.den && S.pos % S.den ? `, improper ${S.pos}/${S.den} = mixed ${model.label(S.pos, S.den, true)}` : ""),
      h("div", {}, eq.length ? `Equivalent: ${L(S.pos, S.den)} = ${eq.join(" = ")} (green dots on the guide line).` : `On the ${S.family} lines no tick sits exactly under A.`),
      h("div", {}, `Compare: A ${d.cmp} B, because ${L(S.pos, S.den)} is ${d.cmp === "=" ? "at the same point as" : d.cmp === "<" ? "to the left of" : "to the right of"} ${L(S.pos2, S.den2)}.`),
    );
  }
  draw();
  return { destroy() { drag = null; root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
const tf = (n, d) => `\\frac{${n}}{${d}}`;
function quiz(r) {
  const out = [];
  {
    const d = r.pick([2, 3, 4, 5, 6, 8]), n = r.int(1, d - 1), s = model.simplify(n, d);
    out.push({ q: `The number line from 0 to 1 is cut into ${d} equal parts. What fraction is at point P?`,
      a: { kind: "frac", n: s.n, d: s.d, simplest: false }, visual: { type: "numberline", min: 0, max: 1, fractions: d, points: [{ x: n / d, label: "P" }] },
      hints: [`Count the equal parts between 0 and 1: there are $${d}$.`, `Count how many parts from 0 to P.`],
      steps: [`Each part is $${tf(1, d)}$.`, `P is $${n}$ parts from 0, so P $= ${tf(n, d)}$${s.d !== d ? ` $= ${tf(s.n, s.d)}$` : ""}.`], data: { n, d } });
  }
  {
    const [d1, d2] = r.pick([[2, 4], [2, 6], [2, 8], [3, 6], [3, 12], [4, 8], [4, 12], [5, 10], [6, 12]]), n1 = r.int(1, d1 - 1), k = (n1 * d2) / d1;
    out.push({ q: `Fill in the missing numerator: $${tf(n1, d1)} = ${tf("?", d2)}$`, a: { kind: "num", value: k },
      hints: [`On stacked number lines, $${tf(n1, d1)}$ and the answer sit at the same point.`, `Each ${model.pieceName(d1, false)} is split into $${d2 / d1}$ ${model.pieceName(d2)}.`],
      steps: [`$${d1} \\times ${d2 / d1} = ${d2}$, so multiply the numerator by $${d2 / d1}$ too.`, `$${n1} \\times ${d2 / d1} = ${k}$, so $${tf(n1, d1)} = ${tf(k, d2)}$.`], data: { n1, d1, d2 } });
  }
  {
    let d1 = r.pick([3, 4, 5, 6, 8]), d2 = r.pick([3, 4, 5, 6, 8, 10, 12]); if (d2 === d1) d2 = d1 === 12 ? 6 : 12;
    const n1 = r.int(1, d1 - 1), n2 = r.int(1, d2 - 1), c = model.compare(n1, d1, n2, d2);
    out.push({ q: `Compare using a number line: $${tf(n1, d1)}$ ___ $${tf(n2, d2)}$`, a: { kind: "compare", value: c }, keypad: "compare",
      hints: ["The fraction further to the right on a number line is greater.", `Rename both with the common denominator $${d1 * d2}$.`],
      steps: [`$${tf(n1, d1)} = ${tf(n1 * d2, d1 * d2)}$ and $${tf(n2, d2)} = ${tf(n2 * d1, d1 * d2)}$.`, `So $${tf(n1, d1)} ${c} ${tf(n2, d2)}$.`], data: { n1, d1, n2, d2 } });
  }
  {
    const d = r.pick([2, 3, 4, 5, 6, 8]), w = r.int(1, 2), rem = r.int(1, d - 1), n = w * d + rem, s = model.simplify(rem, d);
    out.push({ q: `Write $${tf(n, d)}$ as a mixed number.`, a: { kind: "frac", n: w * s.d + s.n, d: s.d, mixed: true },
      visual: { type: "numberline", min: 0, max: 3, fractions: d, points: [{ x: n / d }] },
      hints: [`$${d}$ ${model.pieceName(d)} make one whole.`, `How many wholes fit in $${n}$ ${model.pieceName(d)}, and how many pieces are left?`],
      steps: [`$${n} \\div ${d} = ${w}$ remainder $${rem}$.`, `$${tf(n, d)} = ${w}\\,${tf(rem, d)}$${s.d !== d ? ` $= ${w}\\,${tf(s.n, s.d)}$` : ""}`], data: { n, d } });
  }
  {
    const [n, d] = r.pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [2, 5]]), m = r.int(2, 4), right = `${n * m}/${d * m}`;
    const wrongs = [`${n + m}/${d + m}`, `${n * m}/${d}`, `${n}/${d * m}`, `${n + 1}/${d + 1}`, `${n * m}/${d * m + 1}`].filter((w) => { const [a, b] = w.split("/").map(Number); return a * d !== b * n; });
    out.push(mc(r, `Which fraction sits at the same point as $${tf(n, d)}$ on a number line?`, right, wrongs,
      ["Equivalent fractions name the same point.", "Multiply the top and bottom by the same number."],
      [`$${tf(n, d)} = ${tf(`${n} \\times ${m}`, `${d} \\times ${m}`)} = ${tf(n * m, d * m)}$`, `So the answer is ${right}.`], { n, d, m }));
  }
  return out;
}

export default {
  id: ID, title: "Fractions on a number line", area: "math", category: "fractions",
  grades: ["2", "3", "4", "5", "6"], icon: "📏",
  desc: "Cut number lines into 2 to 12 equal parts, place fractions and mixed numbers, see equivalent fractions line up on stacked lines and compare two fractions by position.",
  lesson: `# Fractions are numbers
A fraction is a point on the number line, just like a whole number. Cut the space from 0 to 1 into equal parts: the bottom number (the **denominator**) says how many parts, the top number (the **numerator**) says how many parts you have moved from 0. On a line cut into 4 parts, $\\frac{3}{4}$ is three hops of $\\frac{1}{4}$.

# Past 1
Make the line longer (0 to 2 or 0 to 3) and keep hopping. Five fourths is one whole and one more fourth: $\\frac{5}{4} = 1\\frac{1}{4}$. Tick **Show mixed numbers** to see the labels both ways.

# Equivalent fractions
The stacked lines below share the same 0 and 1. Follow the orange guide line down from marker A: wherever it hits a tick, that tick names the **same number**. So $\\frac{1}{2} = \\frac{2}{4} = \\frac{4}{8}$, because each half is cut into 2 fourths or 4 eighths.

# Comparing
Put marker B on a second line with a different denominator. The fraction further to the **right** is greater, even when its numbers look smaller: $\\frac{2}{3} > \\frac{5}{8}$. Use **Target practice** to test yourself.`,
  topics: ["fractions on a number line", "number line", "unit fractions", "equivalent fractions", "comparing fractions", "mixed numbers", "improper fractions", "partitioning", "numerator", "denominator"],
  mount,
  challenges: [
    { text: "Cut line A into **thirds** and put marker A on $\\frac{2}{3}$.", check: (s) => s.den === 3 && s.pos === 2, hint: "Choose 3 equal parts per whole, then move A two parts to the right." },
    { text: "Show that $\\frac{1}{2} = \\frac{4}{8}$: cut line A into eighths and put A at the same point as one half.", check: (s) => s.den === 8 && s.pos === 4, hint: "One half is the middle of 0 and 1. On an eighths line that is 4 parts from 0." },
    { text: "Make the line go to at least 2 and place the mixed number $1\\frac{3}{5}$ with marker A.", check: (s) => s.max >= 2 && s.den === 5 && s.pos === 8, hint: "Use fifths. One whole is 5 fifths, plus 3 more fifths: 8 fifths." },
    { text: "Make A and B **equal** using two different denominators (not at 0).", check: (s) => s.pos > 0 && s.den !== s.den2 && s.cmp === "=", hint: "Try A = 3/4 on fourths and B = 6/8 on eighths." },
    { text: "Show $\\frac{2}{3}$ on line A and $\\frac{5}{8}$ on line B. Which is further right?", check: (s) => s.den === 3 && s.pos === 2 && s.den2 === 8 && s.pos2 === 5, hint: "Set line A to thirds (A on 2/3) and line B to eighths (B on 5/8)." },
    { text: "Hit **3 targets** in Target practice.", check: (s) => s.hits >= 3, hint: "Press New target, move A to the red triangle, then press Check A." },
  ],
  quiz,
};
