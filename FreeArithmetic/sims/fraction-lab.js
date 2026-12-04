// FreeArithmetic simulation: Fraction lab (bars, circles, number line).
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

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

/* ---------- model (pure) ---------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const model = {
  gcd,
  simplify(n, d) { const g = gcd(n, d); return { n: n / g, d: d / g }; },
  value: (f) => f.n / f.d,
  equivalent: (a, b) => a.n * b.d === b.n * a.d,
  compare(a, b) { const x = a.n * b.d, y = b.n * a.d; return x < y ? "<" : x > y ? ">" : "="; },
  addLike(a, b) { if (a.d !== b.d) throw new Error("unlike denominators"); return { n: a.n + b.n, d: a.d }; },
  // all fractions equal to n/d with denominators up to maxD
  equivalents(n, d, maxD = 12) {
    const s = model.simplify(n, d), out = [];
    for (let k = 1; s.d * k <= maxD; k++) out.push({ n: s.n * k, d: s.d * k });
    return out;
  },
  // position (0..1 of the line width) of a fraction on a 0..max number line
  linePos: (f, max = 2) => f.n / f.d / max,
  initial: () => ({ a: { n: 1, d: 2 }, b: { n: 2, d: 3 }, view: "bars" }),
  initialState: () => model.describe(model.initial()),
  describe(s) {
    const eq = model.equivalent(s.a, s.b);
    return { ...s, equivalent: eq, cmp: model.compare(s.a, s.b), sum: s.a.d === s.b.d ? model.addLike(s.a, s.b) : null };
  },
};
const fmt = (f) => `${f.n}/${f.d}`;
const tex = (f) => `\\frac{${f.n}}{${f.d}}`;

/* ---------- view ---------- */
const ID = "fraction-lab";
const COL_A = "#f59e0b", COL_B = "#3b82f6", COL_S = "#10b981";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-tabs,.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-tabs button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
.sim-${ID}-card{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:8px;display:grid;gap:6px;justify-items:center}
.sim-${ID}-card b{font-size:1.05em}
.sim-${ID}-frac{display:inline-grid;text-align:center;font-weight:700;font-size:1.6em;line-height:1.1;min-width:2.2em}
.sim-${ID}-frac span:first-child{border-bottom:3px solid currentColor}
.sim-${ID}-step{display:flex;gap:4px;align-items:center}
.sim-${ID}-step button{min-width:40px;min-height:40px;font-size:1.1em;background:var(--panel);border:1px solid var(--line)}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;touch-action:manipulation}
.sim-${ID}-svg .pc{cursor:pointer}
.sim-${ID}-svg text{fill:var(--text);font:600 20px system-ui,sans-serif}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6;min-height:3em}
.sim-${ID}-read strong{color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.initial();
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };

  const tabs = h("div", { class: `sim-${ID}-tabs`, role: "group", "aria-label": "Model" });
  const views = [["bars", "Bars"], ["circles", "Circles"], ["line", "Number line"]];
  const tabBtns = views.map(([v, label]) => h("button", { class: "btn sm", type: "button", onclick: () => { s.view = v; changed(); } }, label));
  tabs.append(...tabBtns);

  const stepper = (which, part, label) => {
    const out = h("span", { "aria-live": "polite" });
    const dec = h("button", { class: "btn sm", type: "button", "aria-label": `${label} minus one`, onclick: () => bump(which, part, -1) }, "−");
    const inc = h("button", { class: "btn sm", type: "button", "aria-label": `${label} plus one`, onclick: () => bump(which, part, 1) }, "+");
    return { el: h("div", { class: `sim-${ID}-step` }, h("span", { class: "small muted" }, part === "n" ? "top" : "bottom"), dec, inc), out };
  };
  const card = (which, name, col) => {
    const fr = h("div", { class: `sim-${ID}-frac`, style: `color:${col}` }, h("span"), h("span"));
    const n = stepper(which, "n", `${name} numerator`), d = stepper(which, "d", `${name} denominator`);
    return { fr, el: h("div", { class: `sim-${ID}-card` }, h("b", {}, name), fr, n.el, d.el) };
  };
  const cardA = card("a", "Fraction A", COL_A), cardB = card("b", "Fraction B", COL_B);

  function bump(which, part, by) {
    const f = s[which];
    if (part === "d") { f.d = Math.max(1, Math.min(12, f.d + by)); f.n = Math.min(f.n, f.d * 2); }
    else f.n = Math.max(0, Math.min(f.d * 2, f.n + by));
    changed();
  }

  const svg = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 300", role: "img", "aria-label": "Fraction model" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const reset = h("button", { class: "btn sm", type: "button", onclick: () => { s = model.initial(); changed(); } }, "Reset");
  const simplifyBtn = h("button", { class: "btn sm", type: "button", onclick: () => { s.b = model.simplify(s.a.n || 0, s.a.d); if (!s.a.n) s.b = { n: 0, d: s.a.d }; changed(); } }, "B = A in simplest form");
  const doubleBtn = h("button", { class: "btn sm", type: "button", onclick: () => { if (s.a.d * 2 <= 12) { s.b = { n: s.a.n * 2, d: s.a.d * 2 }; changed(); } } }, "B = A split twice as fine");
  root.append(h("div", { class: `sim-${ID}-wrap` }, tabs, h("div", { class: `sim-${ID}-cards` }, cardA.el, cardB.el), svg,
    h("div", { class: `sim-${ID}-row` }, simplifyBtn, doubleBtn, reset), read));

  const pieceClick = (which, i) => () => { s[which].n = s[which].n === i + 1 ? i : i + 1; changed(); };

  function bar(f, y, col, which) {
    const g = h("svg:g", {});
    const W = 520, x0 = 40, wholes = Math.max(1, Math.ceil(f.n / f.d));
    const pw = W / f.d / wholes;
    for (let w = 0; w < wholes; w++) for (let i = 0; i < f.d; i++) {
      const idx = w * f.d + i, on = idx < f.n;
      g.append(h("svg:rect", { class: "pc", x: x0 + (w * f.d + i) * pw, y, width: pw, height: 50, fill: on ? col : "transparent",
        stroke: "currentColor", "stroke-width": 2, style: "color:var(--text)", onclick: pieceClick(which, idx) }));
    }
    g.append(h("svg:text", { x: 4, y: y + 32 }, which.toUpperCase()));
    return g;
  }
  function pie(f, cx, col, which) {
    const g = h("svg:g", {}), r = 90, cy = 140;
    const wholes = Math.max(1, Math.ceil(f.n / f.d));
    const shift = wholes > 1 ? 50 : 0;
    for (let w = 0; w < wholes; w++) {
      const ox = cx - shift + w * 2 * shift;
      for (let i = 0; i < f.d; i++) {
        const idx = w * f.d + i, on = idx < f.n;
        const a0 = -Math.PI / 2 + (i / f.d) * 2 * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / f.d) * 2 * Math.PI;
        const rr = wholes > 1 ? 60 : r;
        const p = f.d === 1 ? `M ${ox - rr} ${cy} a ${rr} ${rr} 0 1 0 ${2 * rr} 0 a ${rr} ${rr} 0 1 0 ${-2 * rr} 0`
          : `M ${ox} ${cy} L ${ox + rr * Math.cos(a0)} ${cy + rr * Math.sin(a0)} A ${rr} ${rr} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${ox + rr * Math.cos(a1)} ${cy + rr * Math.sin(a1)} Z`;
        g.append(h("svg:path", { class: "pc", d: p, fill: on ? col : "transparent", stroke: "currentColor", "stroke-width": 2, style: "color:var(--text)", onclick: pieceClick(which, idx) }));
      }
    }
    g.append(h("svg:text", { x: cx - 8, y: 270 }, which.toUpperCase() + " = " + fmt(f)));
    return g;
  }
  function line() {
    const g = h("svg:g", {}), x0 = 40, W = 520, y = 150, max = 2;
    g.append(h("svg:line", { x1: x0, y1: y, x2: x0 + W, y2: y, stroke: "currentColor", "stroke-width": 3, style: "color:var(--text)" }));
    const ticks = (d, col, up) => {
      for (let k = 0; k <= d * max; k++) {
        const x = x0 + (k / d / max) * W;
        g.append(h("svg:line", { x1: x, y1: y - (up ? 14 : 0), x2: x, y2: y + (up ? 0 : 14), stroke: col, "stroke-width": 2 }));
      }
    };
    ticks(s.a.d, COL_A, true); ticks(s.b.d, COL_B, false);
    for (let k = 0; k <= max; k++) g.append(h("svg:text", { x: x0 + (k / max) * W - 4, y: y + 40 }, String(k)));
    const dot = (f, col, dy, name) => {
      const x = x0 + model.linePos(f, max) * W;
      g.append(h("svg:circle", { cx: x, cy: y, r: 9, fill: col, stroke: "var(--panel)", "stroke-width": 2 }));
      g.append(h("svg:text", { x: x - 18, y: y + dy }, `${name} ${fmt(f)}`));
    };
    dot(s.a, COL_A, -26, "A"); dot(s.b, COL_B, 66, "B");
    // tap the line to move A to the nearest A-tick
    const hit = h("svg:rect", { x: x0, y: y - 30, width: W, height: 60, fill: "transparent", class: "pc" });
    hit.addEventListener("click", (e) => {
      const pt = svg.createSVGPoint ? svg.createSVGPoint() : null;
      if (!pt || !svg.getScreenCTM()) return;
      pt.x = e.clientX; pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      s.a.n = Math.max(0, Math.min(s.a.d * max, Math.round(((p.x - x0) / W) * max * s.a.d)));
      changed();
    });
    g.prepend(hit);
    return g;
  }

  function draw() {
    tabBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(views[i][0] === s.view)));
    for (const [c, f] of [[cardA, s.a], [cardB, s.b]]) { c.fr.children[0].textContent = f.n; c.fr.children[1].textContent = f.d; }
    svg.replaceChildren();
    if (s.view === "bars") {
      svg.append(bar(s.a, 30, COL_A, "a"), bar(s.b, 110, COL_B, "b"));
      if (s.a.d === s.b.d) {
        const sum = model.addLike(s.a, s.b), W = 520, x0 = 40, wholes = Math.max(1, Math.ceil(sum.n / sum.d)), pw = W / sum.d / wholes;
        for (let i = 0; i < sum.d * wholes; i++)
          svg.append(h("svg:rect", { x: x0 + i * pw, y: 200, width: pw, height: 50, fill: i < s.a.n ? COL_A : i < sum.n ? COL_B : "transparent", stroke: "currentColor", "stroke-width": 2, style: "color:var(--text)" }));
        svg.append(h("svg:text", { x: 4, y: 232 }, "A+B"), h("svg:text", { x: 40, y: 280 }, `A + B = ${fmt(sum)}`));
      } else svg.append(h("svg:text", { x: 40, y: 240 }, "Give A and B the same bottom number to see A + B."));
    } else if (s.view === "circles") svg.append(pie(s.a, 150, COL_A, "a"), pie(s.b, 450, COL_B, "b"));
    else svg.append(line());

    const d = model.describe(s);
    const sa = model.simplify(s.a.n, s.a.d);
    read.replaceChildren(
      h("div", {}, "A ", h("strong", {}, d.cmp), " B   (", fmt(s.a), " ", d.cmp, " ", fmt(s.b), ")"),
      h("div", {}, d.equivalent ? "A and B are equivalent: the same amount, cut into different pieces." : "A and B are not equivalent."),
      h("div", {}, `A in simplest form: ${s.a.n ? fmt(sa) : "0"}.  As a decimal: ${(s.a.n / s.a.d).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}`),
      d.sum ? h("div", {}, `Like denominators: ${fmt(s.a)} + ${fmt(s.b)} = ${fmt(d.sum)}${d.sum.n % d.sum.d === 0 ? " = " + d.sum.n / d.sum.d : ""}`) : "",
    );
  }
  draw();
  return {
    destroy() { root.replaceChildren(); },
    state: () => model.describe(JSON.parse(JSON.stringify(s))),
  };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  // 1 compare (unlike denominators)
  {
    let a, b;
    for (let i = 0; i < 20; i++) { a = { n: r.int(1, 7), d: r.int(2, 9) }; b = { n: r.int(1, 7), d: r.int(2, 9) }; if (a.n < a.d && b.n < b.d && a.d !== b.d) break; }
    if (!(a.n < a.d && b.n < b.d && a.d !== b.d)) { a = { n: 2, d: 3 }; b = { n: 3, d: 5 }; }
    const c = model.compare(a, b), L = a.d * b.d;
    out.push({ q: `Compare: $${tex(a)}$ ___ $${tex(b)}$`, a: { kind: "compare", value: c }, keypad: "compare",
      hints: ["Rename both fractions so they have the same bottom number.", `Try $${L}$ as the common denominator.`],
      steps: [`$${tex(a)} = \\frac{${a.n * b.d}}{${L}}$ and $${tex(b)} = \\frac{${b.n * a.d}}{${L}}$.`, `Compare the tops: $${a.n * b.d}$ ${c === "=" ? "=" : c} $${b.n * a.d}$, so $${tex(a)} ${c} ${tex(b)}$.`],
      data: { a, b } });
  }
  // 2 missing numerator for an equivalent fraction
  {
    const d = r.int(2, 6), n = r.int(1, d - 1), k = r.int(2, 4);
    out.push({ q: `Fill in the missing top number: $${tex({ n, d })} = \\frac{\\blank}{${d * k}}$`, a: { kind: "num", value: n * k },
      visual: { type: "fracbar", n, d, bars: [{ n: n * k, d: d * k }] },
      hints: [`How many times bigger is $${d * k}$ than $${d}$?`, `The bottom was multiplied by $${k}$, so multiply the top by $${k}$ too.`],
      steps: [`$${d} \\times ${k} = ${d * k}$`, `$${n} \\times ${k} = ${n * k}$`, `So $${tex({ n, d })} = \\frac{${n * k}}{${d * k}}$.`], data: { n, d, k } });
  }
  // 3 add like denominators
  {
    const d = r.pick([3, 4, 5, 6, 8, 10]), n1 = r.int(1, d - 1), n2 = r.int(1, d - 1), s = model.simplify(n1 + n2, d);
    out.push({ q: `Add: $${tex({ n: n1, d })} + ${tex({ n: n2, d })}$`, a: { kind: "frac", n: s.n, d: s.d, mixed: s.n > s.d },
      hints: ["The pieces are the same size, so just count them.", `Add the tops: $${n1} + ${n2}$. Keep the bottom $${d}$.`],
      steps: [`$${n1} + ${n2} = ${n1 + n2}$ pieces of size $\\frac{1}{${d}}$`, `$\\frac{${n1 + n2}}{${d}}${s.d !== d || s.n !== n1 + n2 ? ` = ${tex(s)}` : ""}$`], data: { n1, n2, d } });
  }
  // 4 which fraction is equivalent (multiple choice)
  {
    const d = r.int(2, 5), n = r.int(1, d - 1), k = r.int(2, 3), right = { n: n * k, d: d * k };
    const wrongs = [{ n: n + k, d: d + k }, { n: n * k, d: d + k }, { n: n + 1, d: d * k }, { n, d: d * k }].filter((w) => !model.equivalent(w, { n, d })).map(fmt);
    out.push(mc(r, `Which fraction is equal to $${tex({ n, d })}$?`, fmt(right), wrongs,
      ["Equivalent fractions multiply the top and bottom by the same number.", `Look for a fraction whose top and bottom are both $${k}$ times bigger.`],
      [`$\\frac{${n} \\times ${k}}{${d} \\times ${k}} = ${tex(right)}$`, `The answer is $${tex(right)}$.`], { n, d, k }));
  }
  return out;
}

export default {
  id: ID, title: "Fraction lab", area: "math", category: "fractions",
  grades: ["2", "3", "4", "5", "6"], icon: "🍕",
  desc: "Build fractions with bars, circles and a number line, then compare, find equivalents and add like denominators.",
  lesson: `# Pieces of a whole
A **fraction** names part of a whole. The **bottom number** (denominator) says how many equal pieces the whole is cut into. The **top number** (numerator) says how many of those pieces you have.

Use the + and − buttons, or tap pieces, to build Fraction A and Fraction B. Switch between **bars**, **circles** and the **number line** to see the same amount three ways.

# Same amount, different cuts
Cut every piece of $\\frac{1}{2}$ in two and you get $\\frac{2}{4}$: more pieces, each half as big, so the amount does not change. Fractions like these are **equivalent**. Multiply (or divide) the top and bottom by the same number to find one.

# Comparing and adding
When the bottoms match, the pieces are the same size, so the fraction with more pieces is bigger, and adding just means counting pieces: $\\frac{2}{5} + \\frac{1}{5} = \\frac{3}{5}$. When the bottoms differ, rename the fractions first.`,
  mount,
  challenges: [
    { text: "Make Fraction A show **three quarters** ($\\frac{3}{4}$).", check: (s) => s.a.n === 3 && s.a.d === 4, hint: "Set the bottom of A to 4, then the top to 3." },
    { text: "Make B **equivalent** to A but with a **different** bottom number.", check: (s) => s.a.n > 0 && s.equivalent && s.a.d !== s.b.d, hint: "Try doubling both the top and bottom of A for B (the \"split twice as fine\" button does this)." },
    { text: "Give A and B the **same top number** and make A the **bigger** fraction.", check: (s) => s.a.n === s.b.n && s.a.n > 0 && s.cmp === ">", hint: "With the same number of pieces, bigger pieces win. Bigger pieces come from a smaller bottom number." },
    { text: "Use like denominators so that **A + B makes exactly one whole**.", check: (s) => s.a.d === s.b.d && s.a.d > 1 && s.a.n > 0 && s.b.n > 0 && s.a.n + s.b.n === s.a.d, hint: "Pick a bottom number like 5 for both. Then the tops must add up to 5." },
    { text: "On the **number line**, place A at $\\frac{2}{3}$ (any equivalent fraction counts).", check: (s) => s.view === "line" && s.a.n * 3 === 2 * s.a.d, hint: "Switch to the number line view and set A's bottom to 3 (or 6), then move the dot." },
  ],
  quiz,
};
