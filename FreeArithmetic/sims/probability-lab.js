// FreeArithmetic simulation: Probability lab (coins, dice, spinners, law of large numbers).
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

/* ---------- model (pure) ---------- */
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const COLORS = { red: "#ef4444", blue: "#3b82f6", green: "#10b981", yellow: "#eab308" };
export const model = {
  gcd,
  EXPERIMENTS: ["coin", "die", "dice2", "spinner"],
  // outcomes with exact probabilities as fractions {n, d}
  outcomes(exp, spinner = []) {
    if (exp === "coin") return [{ label: "Heads", n: 1, d: 2 }, { label: "Tails", n: 1, d: 2 }];
    if (exp === "die") return [1, 2, 3, 4, 5, 6].map((v) => ({ label: String(v), n: 1, d: 6 }));
    if (exp === "dice2") {
      const out = [];
      for (let s = 2; s <= 12; s++) out.push({ label: String(s), n: 6 - Math.abs(7 - s), d: 36 });
      return out;
    }
    const colours = [...new Set(spinner)];
    return colours.map((c) => ({ label: c, n: spinner.filter((x) => x === c).length, d: spinner.length }));
  },
  probs: (exp, spinner) => model.outcomes(exp, spinner).map((o) => o.n / o.d),
  // one trial: index into outcomes(); rnd() -> [0,1)
  trial(exp, rnd, spinner = []) {
    if (exp === "coin") return rnd() < 0.5 ? 0 : 1;
    if (exp === "die") return Math.floor(rnd() * 6);
    if (exp === "dice2") return Math.floor(rnd() * 6) + Math.floor(rnd() * 6); // sum-2
    const labels = model.outcomes(exp, spinner).map((o) => o.label);
    return labels.indexOf(spinner[Math.floor(rnd() * spinner.length)]);
  },
  run(exp, n, rnd, spinner = [], counts = null) {
    const c = counts ? counts.slice() : model.outcomes(exp, spinner).map(() => 0);
    for (let i = 0; i < n; i++) c[model.trial(exp, rnd, spinner)]++;
    return c;
  },
  freqs: (counts) => { const t = counts.reduce((a, b) => a + b, 0); return counts.map((c) => (t ? c / t : 0)); },
  maxDeviation(counts, probs) { const f = model.freqs(counts); return counts.reduce((a, b) => a + b, 0) ? Math.max(...f.map((x, i) => Math.abs(x - probs[i]))) : 1; },
  expected: (n, p) => n * p,
  simplify(n, d) { const g = gcd(n, d); return { n: n / g, d: d / g }; },
  initial: () => ({ exp: "coin", spinner: ["red", "blue", "green"], counts: [0, 0] }),
  describe(s) {
    const total = s.counts.reduce((a, b) => a + b, 0);
    return { exp: s.exp, spinner: s.spinner.slice(), counts: s.counts.slice(), total, maxDev: model.maxDeviation(s.counts, model.probs(s.exp, s.spinner)),
      redShare: s.spinner.filter((c) => c === "red").length / s.spinner.length };
  },
  initialState: () => model.describe(model.initial()),
};

/* ---------- view ---------- */
const ID = "probability-lab";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-row button[aria-pressed="true"]{background:var(--accent);color:var(--accent-text,#fff)}
.sim-${ID}-stage{display:grid;grid-template-columns:minmax(110px,1fr) minmax(0,3fr);gap:10px;align-items:center}
@media(max-width:520px){.sim-${ID}-stage{grid-template-columns:1fr}}
.sim-${ID}-svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px;display:block}
.sim-${ID}-svg text{fill:var(--text);font:600 18px system-ui,sans-serif}
.sim-${ID}-svg .m{fill:var(--muted)}
.sim-${ID}-obj{width:100%;max-width:180px;justify-self:center}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read b{color:var(--accent)}
.sim-${ID}-label{font-weight:600;color:var(--muted);margin-right:4px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  const rnd = makeRng(randomSeed());
  let s = model.initial(), last = null, raf = 0, pending = 0;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const names = { coin: "Coin", die: "Die", dice2: "Two dice (sum)", spinner: "Spinner" };
  const expBtns = model.EXPERIMENTS.map((e) => h("button", { class: "btn sm", type: "button", onclick: () => { stop(); s.exp = e; s.counts = model.outcomes(e, s.spinner).map(() => 0); last = null; changed(); } }, names[e]));
  const runBtns = [1, 10, 100, 1000].map((n) => h("button", { class: "btn sm primary", type: "button", onclick: () => start(n) }, `Run ${n}`));
  const reset = h("button", { class: "btn sm", type: "button", onclick: () => { stop(); s.counts = s.counts.map(() => 0); last = null; changed(); } }, "Clear results");
  const spinRow = h("div", { class: `sim-${ID}-row` }, h("span", { class: `sim-${ID}-label` }, "Spinner sections:"),
    ...Object.keys(COLORS).map((c) => h("button", { class: "btn sm", type: "button", style: `border:2px solid ${COLORS[c]}`, onclick: () => editSpinner(c, 1) }, `+ ${c}`)),
    h("button", { class: "btn sm", type: "button", onclick: () => editSpinner(null, -1) }, "Remove last"));
  const obj = h("svg:svg", { class: `sim-${ID}-obj`, viewBox: "0 0 200 200", role: "img", "aria-label": "Last result" });
  const chart = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 600 330", role: "img", "aria-label": "Results bar chart" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  root.append(h("div", { class: `sim-${ID}-wrap` }, h("div", { class: `sim-${ID}-row`, role: "group", "aria-label": "Experiment" }, expBtns), spinRow,
    h("div", { class: `sim-${ID}-stage` }, obj, chart), h("div", { class: `sim-${ID}-row` }, runBtns, reset), read));

  function editSpinner(c, d) {
    stop();
    if (d > 0 && s.spinner.length < 12) s.spinner.push(c);
    if (d < 0 && s.spinner.length > 1) s.spinner.pop();
    s.exp = "spinner"; s.counts = model.outcomes("spinner", s.spinner).map(() => 0); last = null; changed();
  }
  function addTrials(n) {
    for (let i = 0; i < n; i++) { last = model.trial(s.exp, rnd, s.spinner); s.counts[last]++; }
  }
  // Big runs animate in chunks so the bars visibly settle (law of large numbers); reduced motion runs at once.
  function start(n) {
    stop();
    if (n <= 10 || ctx.reducedMotion) { addTrials(n); changed(); return; }
    pending = n;
    const chunk = Math.max(1, Math.ceil(n / (ctx.lowEnd ? 10 : 40)));
    const tick = () => {
      raf = 0;
      if (typeof document !== "undefined" && document.hidden) { raf = requestAnimationFrame(tick); return; }
      const k = Math.min(chunk, pending); addTrials(k); pending -= k; draw();
      if (pending > 0) raf = requestAnimationFrame(tick); else ctx.onChange && ctx.onChange();
    };
    raf = requestAnimationFrame(tick);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (pending) { addTrials(pending); pending = 0; } }

  function drawObj() {
    obj.replaceChildren();
    const outs = model.outcomes(s.exp, s.spinner);
    if (s.exp === "coin") {
      obj.append(h("svg:circle", { cx: 100, cy: 100, r: 80, fill: "#eab308", stroke: "#a16207", "stroke-width": 6 }),
        h("svg:text", { x: 100, y: 122, "text-anchor": "middle", style: "font-size:64px;fill:#422006" }, last == null ? "?" : last === 0 ? "H" : "T"));
    } else if (s.exp === "die" || s.exp === "dice2") {
      const faces = s.exp === "die" ? [last == null ? 0 : last + 1] : last == null ? [0, 0] : splitSum(last + 2);
      faces.forEach((v, i) => {
        const size = s.exp === "die" ? 150 : 86, x = s.exp === "die" ? 25 : 10 + i * 96, y = s.exp === "die" ? 25 : 57;
        obj.append(h("svg:rect", { x, y, width: size, height: size, rx: 16, fill: "#fff", stroke: "#334155", "stroke-width": 4 }));
        for (const [px, py] of PIPS[v] || []) obj.append(h("svg:circle", { cx: x + px * size, cy: y + py * size, r: size / 11, fill: "#0f172a" }));
        if (!v) obj.append(h("svg:text", { x: x + size / 2, y: y + size / 2 + 12, "text-anchor": "middle", style: "fill:#334155;font-size:36px" }, "?"));
      });
    } else {
      const n = s.spinner.length;
      s.spinner.forEach((c, i) => {
        const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2;
        const p = n === 1 ? "M 20 100 a 80 80 0 1 0 160 0 a 80 80 0 1 0 -160 0" : `M100 100 L${100 + 80 * Math.cos(a0)} ${100 + 80 * Math.sin(a0)} A80 80 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${100 + 80 * Math.cos(a1)} ${100 + 80 * Math.sin(a1)}Z`;
        obj.append(h("svg:path", { d: p, fill: COLORS[c], stroke: "#fff", "stroke-width": 2 }));
      });
      // arrow points at the middle of a random section of the last colour
      let ang = -Math.PI / 2;
      if (last != null) { const lab = outs[last].label, idx = s.spinner.indexOf(lab); ang = ((idx + 0.5) / n) * 2 * Math.PI - Math.PI / 2; }
      obj.append(h("svg:line", { x1: 100, y1: 100, x2: 100 + 70 * Math.cos(ang), y2: 100 + 70 * Math.sin(ang), stroke: "#0f172a", "stroke-width": 7, "stroke-linecap": "round" }),
        h("svg:circle", { cx: 100, cy: 100, r: 9, fill: "#0f172a" }));
    }
  }
  function splitSum(sum) { const a = Math.max(1, sum - 6) + Math.floor(rnd() * (Math.min(6, sum - 1) - Math.max(1, sum - 6) + 1)); return [a, sum - a]; }

  function draw() {
    expBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(model.EXPERIMENTS[i] === s.exp)));
    spinRow.style.display = s.exp === "spinner" ? "" : "none";
    drawObj();
    const outs = model.outcomes(s.exp, s.spinner), probs = outs.map((o) => o.n / o.d), f = model.freqs(s.counts);
    const total = s.counts.reduce((a, b) => a + b, 0);
    chart.replaceChildren();
    const x0 = 50, y0 = 280, Wc = 530, Hc = 250, top = Math.max(0.5, ...probs.map((p) => p * 1.3), ...f);
    for (const v of [0, 0.25, 0.5, 0.75, 1]) if (v <= top) {
      const y = y0 - (v / top) * Hc;
      chart.append(h("svg:line", { x1: x0, y1: y, x2: x0 + Wc, y2: y, stroke: "var(--line)", "stroke-width": 1 }), h("svg:text", { class: "m", x: 2, y: y + 6 }, v.toFixed(2).replace(/^0/, "")));
    }
    const bw = Wc / outs.length;
    outs.forEach((o, i) => {
      const x = x0 + i * bw, bh = (f[i] / top) * Hc, ty = y0 - (probs[i] / top) * Hc;
      const col = s.exp === "spinner" ? COLORS[o.label] : "#8b5cf6";
      chart.append(h("svg:rect", { x: x + bw * 0.15, y: y0 - bh, width: bw * 0.7, height: bh, fill: col, rx: 3 }));
      chart.append(h("svg:line", { x1: x + bw * 0.05, y1: ty, x2: x + bw * 0.95, y2: ty, stroke: "#f59e0b", "stroke-width": 4, "stroke-dasharray": "8 4" }));
      const lab = s.exp === "coin" ? o.label[0] : s.exp === "spinner" ? o.label[0].toUpperCase() : o.label;
      chart.append(h("svg:text", { x: x + bw / 2, y: y0 + 26, "text-anchor": "middle" }, lab));
    });
    chart.append(h("svg:line", { x1: x0, y1: y0, x2: x0 + Wc, y2: y0, stroke: "var(--text)", "stroke-width": 2 }));
    const d = model.describe(s);
    const rows = outs.map((o, i) => { const sp = model.simplify(o.n, o.d); return `${s.exp === "spinner" ? o.label : o.label}: ${s.counts[i]} (${(f[i] * 100).toFixed(1)}%) vs ${sp.n}/${sp.d} = ${(probs[i] * 100).toFixed(1)}%`; });
    read.replaceChildren(
      h("div", {}, h("b", {}, `${total} trials. `), "Bars = what happened. Dashed orange lines = theoretical probability."),
      h("div", { class: "small" }, rows.join(" · ")),
      h("div", {}, total ? `Biggest gap from theory: ${(d.maxDev * 100).toFixed(1)} percentage points. ${total < 100 ? "With few trials, gaps are usually big." : total >= 1000 ? "With many trials the bars settle close to the lines: the law of large numbers." : "Keep going and watch the gap shrink."}` : "Pick a Run button to start."),
    );
  }
  draw();
  return { destroy() { if (raf) cancelAnimationFrame(raf); raf = 0; pending = 0; root.replaceChildren(); }, state: () => { return model.describe(s); } };
}
const PIPS = { 1: [[0.5, 0.5]], 2: [[0.28, 0.28], [0.72, 0.72]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]], 4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], 6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]] };

/* ---------- quiz ---------- */
const tf = (f) => `\\frac{${f.n}}{${f.d}}`;
function quiz(r) {
  const out = [];
  {
    const events = [["an even number", [2, 4, 6]], ["a number greater than 4", [5, 6]], ["a 3", [3]], ["a number less than 3", [1, 2]], ["an odd number", [1, 3, 5]], ["a multiple of 3", [3, 6]]];
    const [name, set] = r.pick(events), f = model.simplify(set.length, 6);
    out.push({ q: `You roll a fair six-sided die. What is the probability of rolling ${name}?`, a: { kind: "frac", n: f.n, d: f.d }, visual: { type: "dice", values: [set[0]] },
      hints: ["Probability = favourable outcomes ÷ all possible outcomes.", `The favourable outcomes are ${set.join(", ")}.`],
      steps: [`There are $${set.length}$ favourable outcomes out of $6$.`, `$\\frac{${set.length}}{6}${f.d !== 6 ? " = " + tf(f) : ""}$`], data: { set } });
  }
  {
    const sum = r.int(2, 12), ways = 6 - Math.abs(7 - sum), f = model.simplify(ways, 36);
    const pairs = []; for (let a = 1; a <= 6; a++) { const b = sum - a; if (b >= 1 && b <= 6) pairs.push(`(${a},${b})`); }
    out.push({ q: `Two fair dice are rolled and added. What is the probability that the sum is $${sum}$?`, a: { kind: "frac", n: f.n, d: f.d },
      hints: ["There are $6 \\times 6 = 36$ equally likely pairs.", `List the pairs that add to $${sum}$.`],
      steps: [`Pairs: ${pairs.join(" ")}, that is $${ways}$ ways.`, `$\\frac{${ways}}{36}${f.d !== 36 ? " = " + tf(f) : ""}$`], data: { sum } });
  }
  {
    const exp = r.pick(["coin", "die"]);
    const nn = exp === "coin" ? r.pick([20, 50, 100, 200, 500, 1000]) : r.pick([30, 60, 120, 300, 600, 1200]);
    const v2 = Math.round(model.expected(nn, exp === "coin" ? 0.5 : 1 / 6));
    out.push({ q: exp === "coin" ? `A fair coin is flipped $${nn}$ times. About how many heads would you expect?` : `A fair die is rolled $${nn}$ times. About how many times would you expect to roll a 6?`,
      a: { kind: "num", value: v2 }, hints: ["Expected count = number of trials × probability.", `The probability is $${exp === "coin" ? "\\frac{1}{2}" : "\\frac{1}{6}"}$.`],
      steps: [`$${nn} \\times ${exp === "coin" ? "\\frac{1}{2}" : "\\frac{1}{6}"} = ${v2}$`], data: { n: nn, exp } });
  }
  {
    const cols = ["red", "blue", "green", "yellow"], k = r.int(3, 8), sp = [];
    for (let i = 0; i < k; i++) sp.push(r.pick(cols.slice(0, 3)));
    const c = sp[0], cnt = sp.filter((x) => x === c).length, f = model.simplify(cnt, k);
    out.push({ q: `A spinner has $${k}$ equal sections (shown). What is the probability of landing on ${c}?`, a: { kind: "frac", n: f.n, d: f.d }, visual: { type: "spinner", sections: sp },
      hints: ["Count the sections of that colour.", `There are $${k}$ equal sections in all.`],
      steps: [`${c}: $${cnt}$ sections out of $${k}$.`, `$\\frac{${cnt}}{${k}}${f.d !== k ? " = " + tf(f) : ""}$`], data: { sections: sp, colour: c } });
  }
  {
    const right = "The results get closer to the theoretical probability";
    out.push(mc(r, "You keep running more and more trials of a fair experiment. What usually happens to the results?", right,
      ["Every outcome comes up exactly the same number of times", "The results move further from the theoretical probability", "The less likely outcomes stop happening"],
      ["Think about the bars after 10 trials compared with 1000 trials.", "This idea is called the law of large numbers."],
      ["Small runs can be lopsided by chance.", "With many trials the relative frequencies settle near the theoretical probability (but are rarely exactly equal)."], { idea: "law of large numbers" }));
  }
  return out;
}

export default {
  id: ID, title: "Probability lab", area: "math", category: "data",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"], icon: "🎲",
  desc: "Flip coins, roll dice and spin spinners thousands of times to compare results with theoretical probability.",
  lesson: `# Chance as a number
The **theoretical probability** of an outcome is favourable outcomes ÷ all equally likely outcomes. A fair coin lands heads with probability $\\frac{1}{2}$; a fair die shows 5 with probability $\\frac{1}{6}$.

# Experiments
Choose a coin, a die, two dice or your own spinner, then press **Run 1, 10, 100 or 1000**. The bars show what actually happened (the **relative frequency**); the dashed orange lines show the theory.

# The law of large numbers
With only a few trials the bars jump around a lot, so a coin might show heads 7 times out of 10. As the number of trials grows the bars creep toward the dashed lines. Chance does not "even out" on purpose; the early luck just becomes a tiny part of a huge total.

# Two dice
Adding two dice makes 7 the most likely sum: six pairs make 7, but only one pair makes 2 or 12.`,
  mount,
  challenges: [
    { text: "Flip the coin at least **100** times.", check: (s) => s.exp === "coin" && s.total >= 100, hint: "Choose Coin and press Run 100." },
    { text: "Roll **two dice** at least **1000** times. Which sum wins?", check: (s) => s.exp === "dice2" && s.total >= 1000, hint: "Choose Two dice (sum) and press Run 1000." },
    { text: "Build a spinner where **red** has a probability of exactly $\\frac{1}{2}$.", check: (s) => s.exp === "spinner" && s.redShare === 0.5, hint: "Half of the sections must be red, for example 2 red and 2 other colours." },
    { text: "Run at least 1000 trials of any experiment so every bar is within **3 percentage points** of the theory.", check: (s) => s.total >= 1000 && s.maxDev <= 0.03, hint: "More trials make the gaps smaller. Keep pressing Run 1000." },
  ],
  quiz,
};
