// FreeArithmetic sim: Natural selection (fur colour in field mice). Pure model exported for tests; DOM only inside mount().
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// One gene: D (dark fur, dominant) and d (light fur, recessive). Owls catch mice that stand out.
const SURV = { hidden: 0.85, seen: 0.4, none: 0.8 };
const isDark = (g) => g.includes("D");
const camouflaged = (g, env) => (env === "lava" ? isDark(g) : !isDark(g));
function survival(g, env, owls) { return owls ? (camouflaged(g, env) ? SURV.hidden : SURV.seen) : SURV.none; }
const norm = (a, b) => (a === "D" ? a + b : b + a);
function alleleFreq(pop) {
  if (!pop.length) return 0;
  let D = 0;
  for (const g of pop) D += (g[0] === "D") + (g[1] === "D");
  return D / (2 * pop.length);
}
const counts = (pop) => pop.reduce((m, g) => ((m[g] = (m[g] || 0) + 1), m), { DD: 0, Dd: 0, dd: 0 });
// Survivors breed at random until the population is back to N. Returns { survivors, next }.
function nextGeneration(pop, { env = "sand", owls = true, N = 40, mu = 0 } = {}, r) {
  const survivors = pop.filter((g) => r() < survival(g, env, owls));
  if (survivors.length < 2) return { survivors, next: [] };
  const allele = (g) => { let a = g[r.int(0, 1)]; if (mu && r() < mu) a = a === "D" ? "d" : "D"; return a; };
  const next = [];
  for (let i = 0; i < N; i++) {
    const m = survivors[r.int(0, survivors.length - 1)];
    let f = survivors[r.int(0, survivors.length - 1)];
    for (let k = 0; k < 4 && f === m && survivors.length > 1; k++) f = survivors[r.int(0, survivors.length - 1)];
    next.push(norm(allele(m), allele(f)));
  }
  return { survivors, next };
}
// Deterministic expectation (large population, random mating): p' = p·w_dark / mean fitness.
function expectedNext(p, wDark, wLight) {
  const q = 1 - p, wbar = wDark * (p * p + 2 * p * q) + wLight * q * q;
  return wbar > 0 ? (p * wDark) / wbar : p;
}
const hwq = (recessiveShare) => Math.sqrt(recessiveShare);
function makePop(N, nDd, nDD = 0) {
  const pop = [];
  for (let i = 0; i < N; i++) pop.push(i < nDD ? "DD" : i < nDD + nDd ? "Dd" : "dd");
  return pop;
}
export const model = { SURV, isDark, camouflaged, survival, alleleFreq, counts, nextGeneration, expectedNext, hwq, makePop };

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
const baseCSS = (P) => `
.${P}{display:grid;gap:12px;grid-template-columns:minmax(0,1fr);color:var(--text);max-width:100%}
@media (min-width:820px){.${P}{grid-template-columns:minmax(0,1.3fr) minmax(270px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}
function fitCanvas(cv, onSize) {
  const ro = new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d));
    const g = cv.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); onSize(r.width, r.height);
  });
  ro.observe(cv);
  return ro;
}

/* ------------------------------------------------------------------- view */
const ID = "natural-selection", P = "sim-natural-selection";
const BG = { sand: ["#e9d5a1", "#d6bc7c"], lava: ["#44403c", "#292524"] };
const FUR = { dark: "#3b2f2a", light: "#f5efe6" };
const CSS = baseCSS(P) + `
.${P}-stage{align-self:start}
.${P}-field{height:min(46vh,340px);min-height:220px}
.${P}-graph{height:140px}
.${P}-msg{position:absolute;left:8px;top:8px;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:4px 8px;font-size:.85em}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x2545f491) >>> 0);
  const N = ctx.lowEnd ? 24 : 40;
  const still = !!ctx.reducedMotion;
  const fresh = () => ({ pop: makePop(N, 4), gen: 0, env: "sand", owls: true, hist: [], owlGens: 0, freeGens: 0, peakP: 0, auto: 0, busy: false, extinct: false });
  let S = fresh();
  S.hist.push(alleleFreq(S.pop));
  let mice = [];
  const placeMice = () => { mice = S.pop.map((g) => ({ g, x: rng(), y: rng(), vx: (rng() - 0.5) * 0.08, vy: (rng() - 0.5) * 0.08, fade: 1, dir: rng() < 0.5 ? -1 : 1 })); };
  placeMice();
  const field = h(`canvas.${P}-field`, { role: "img" });
  const graphCv = h(`canvas.${P}-graph`, { role: "img" });
  const msg = h(`div.${P}-msg`, { "aria-live": "polite" });
  const envBtns = [["sand", "Pale sand"], ["lava", "Dark lava rock"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.env = k; render(); changed(); } }, l));
  const owlBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "true", onclick: () => { S.owls = !S.owls; render(); changed(); } }, "🦉 Owls hunting");
  const nextBtn = h(`button.${P}-btn`, { type: "button", onclick: () => nextGen() }, "Next generation");
  const autoBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.auto = S.auto ? 0 : 10; if (S.auto && !S.busy) nextGen(); render(); } }, "Run 10");
  const mutBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { const i = S.pop.indexOf("dd"); if (i >= 0) { S.pop[i] = "Dd"; mice[i] && (mice[i].g = "Dd"); S.hist[S.hist.length - 1] = alleleFreq(S.pop); render(); changed(); } } }, "Add a dark mutation");
  const dl = h(`dl.${P}-read`);
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, field, msg),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, ...envBtns), h(`div.${P}-row`, {}, owlBtn, mutBtn),
      h(`div.${P}-row`, {}, nextBtn, autoBtn, h(`button.${P}-btn`, { type: "button", onclick: () => { S = fresh(); S.hist.push(alleleFreq(S.pop)); placeMice(); render(); changed(); } }, "Reset")),
      h(`div.${P}-card`, {}, dl),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Allele frequency by generation: dark D (brown line) and light d (dashed)"), graphCv)));
  root.append(wrap);
  let FW = 300, FH = 240, GW = 300, GH = 140;
  const ro1 = fitCanvas(field, (w, hh) => { FW = w; FH = hh; drawField(); });
  const ro2 = fitCanvas(graphCv, (w, hh) => { GW = w; GH = hh; drawGraph(); });
  const css = (n, fb) => getComputedStyle(wrap).getPropertyValue(n).trim() || fb;
  function drawMouse(g, x, y, dark, dir, alpha) {
    g.save(); g.globalAlpha = alpha; g.translate(x, y); g.scale(dir, 1);
    g.fillStyle = dark ? FUR.dark : FUR.light; g.strokeStyle = dark ? "#1c1917" : "#a8a29e"; g.lineWidth = 1;
    g.beginPath(); g.ellipse(0, 0, 11, 7, 0, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.arc(9, -6, 3.5, 0, 6.283); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-11, 1); g.quadraticCurveTo(-20, 6, -24, -2); g.stroke();
    g.fillStyle = "#111"; g.beginPath(); g.arc(12, -1, 1.3, 0, 6.283); g.fill();
    g.restore();
  }
  function drawField() {
    const g = field.getContext("2d"), [c1, c2] = BG[S.env];
    g.fillStyle = c1; g.fillRect(0, 0, FW, FH);
    const rr = makeRng(S.env === "sand" ? 7 : 11);
    g.fillStyle = c2;
    for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(rr() * FW, rr() * FH, 2 + rr() * 9, 0, 6.283); g.fill(); }
    for (const m of mice) drawMouse(g, 14 + m.x * (FW - 28), 12 + m.y * (FH - 24), isDark(m.g), m.dir, m.fade);
    if (S.owls) { g.font = "22px system-ui,sans-serif"; g.fillText("🦉", FW - 32, 28); }
  }
  function drawGraph() {
    const g = graphCv.getContext("2d");
    g.clearRect(0, 0, GW, GH);
    const L = 30, B = GH - 16, T = 6, R = GW - 6;
    g.strokeStyle = css("--line", "#ccc"); g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, T); g.lineTo(L, B); g.lineTo(R, B); g.stroke();
    g.fillStyle = css("--muted", "#888"); g.font = "10px system-ui,sans-serif";
    g.fillText("1.0", 4, T + 8); g.fillText("0.5", 4, (T + B) / 2 + 3); g.fillText("0", 14, B); g.fillText("generation →", R - 70, GH - 3);
    g.setLineDash([2, 4]); g.beginPath(); g.moveTo(L, (T + B) / 2); g.lineTo(R, (T + B) / 2); g.stroke(); g.setLineDash([]);
    const n = Math.max(10, S.hist.length - 1);
    const X = (i) => L + ((R - L) * i) / n, Y = (p) => B - (B - T) * p;
    const line = (f, col, dash) => { g.strokeStyle = col; g.lineWidth = 2.5; g.setLineDash(dash); g.beginPath(); S.hist.forEach((p, i) => (i ? g.lineTo(X(i), Y(f(p))) : g.moveTo(X(i), Y(f(p))))); g.stroke(); g.setLineDash([]); };
    line((p) => p, "#92400e", []);
    line((p) => 1 - p, css("--muted", "#888"), [5, 4]);
  }
  function render() {
    envBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["sand", "lava"][i] === S.env)));
    owlBtn.setAttribute("aria-pressed", String(S.owls));
    autoBtn.textContent = S.auto ? "Stop" : "Run 10";
    nextBtn.disabled = S.busy || S.extinct; autoBtn.disabled = S.extinct; mutBtn.disabled = S.busy || !S.pop.includes("dd");
    const c = counts(S.pop), p = alleleFreq(S.pop), dark = c.DD + c.Dd;
    dl.innerHTML = `<dt>Generation</dt><dd>${S.gen}</dd><dt>Mice</dt><dd>${S.pop.length} (${dark} dark, ${c.dd} light)</dd><dt>Genotypes</dt><dd>DD ${c.DD} · Dd ${c.Dd} · dd ${c.dd}</dd>` +
      `<dt>Allele D (dark)</dt><dd>${p.toFixed(2)}</dd><dt>Allele d (light)</dt><dd>${(1 - p).toFixed(2)}</dd>`;
    msg.textContent = S.extinct ? "The population died out. Press Reset." : `${S.env === "sand" ? "Pale sand" : "Dark lava rock"} · ${S.owls ? "owls hunting: mice that stand out are caught more often" : "no owls: survival is just luck"}`;
    field.setAttribute("aria-label", `Field of ${S.pop.length} mice on ${S.env}: ${dark} dark and ${c.dd} light`);
    graphCv.setAttribute("aria-label", `Dark allele frequency over ${S.gen} generations, now ${p.toFixed(2)}`);
    drawField(); drawGraph();
  }
  // animation: mice wander; during selection the caught ones fade out
  let raf = 0, last = 0, phase = null, phaseT = 0, pending = null, timer = 0;
  function tick(t) {
    const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
    for (const m of mice) {
      m.x += m.vx * dt; m.y += m.vy * dt;
      if (m.x < 0 || m.x > 1) { m.vx *= -1; m.x = Math.max(0, Math.min(1, m.x)); m.dir = Math.sign(m.vx) || 1; }
      if (m.y < 0 || m.y > 1) { m.vy *= -1; m.y = Math.max(0, Math.min(1, m.y)); }
      if (m.caught) m.fade = Math.max(0, m.fade - dt * 1.5);
    }
    if (phase === "select") { phaseT += dt; if (phaseT > 0.9) finishGen(); }
    drawField();
    raf = requestAnimationFrame(tick);
  }
  const start = () => { if (!raf && !still && !document.hidden) { last = 0; raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const onVis = () => { if (document.hidden) stop(); else { start(); if (phase === "select" && still) finishGen(); } };
  document.addEventListener("visibilitychange", onVis);
  function nextGen() {
    if (S.busy || S.extinct) return;
    const res = nextGeneration(S.pop, { env: S.env, owls: S.owls, N }, rng);
    pending = res;
    const alive = new Set();
    // mark caught mice for the fade animation (match survivors by genotype counts)
    const left = counts(res.survivors);
    for (const m of mice) { if (left[m.g] > 0) { left[m.g]--; alive.add(m); } else m.caught = true; }
    S.busy = true;
    if (still || document.hidden || !raf) finishGen(); else { phase = "select"; phaseT = 0; render(); }
  }
  function finishGen() {
    phase = null;
    const res = pending; pending = null;
    if (!res) return;
    S.gen++; if (S.owls) S.owlGens++; else S.freeGens++;
    if (!res.next.length) { S.extinct = true; S.pop = []; } else S.pop = res.next;
    S.hist.push(alleleFreq(S.pop));
    S.peakP = Math.max(S.peakP, alleleFreq(S.pop));
    placeMice();
    S.busy = false;
    if (S.auto) { S.auto--; if (S.auto && !S.extinct) timer = setTimeout(() => nextGen(), still ? 350 : 250); else S.auto = 0; }
    render(); changed();
  }
  render(); start();
  return {
    destroy() { stop(); clearTimeout(timer); S.auto = 0; ro1.disconnect(); ro2.disconnect(); document.removeEventListener("visibilitychange", onVis); wrap.remove(); },
    state() {
      const c = counts(S.pop), n = S.pop.length || 1;
      return { gen: S.gen, p: alleleFreq(S.pop), env: S.env, owls: S.owls, owlGens: S.owlGens, freeGens: S.freeGens, peakP: S.peakP, darkShare: (c.DD + c.Dd) / n, lightShare: c.dd / n, extinct: S.extinct };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const r2 = (x) => Math.round(x * 100) / 100;
function quiz(r) {
  const makers = [
    () => {
      const q = r.pick([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]), share = Math.round(q * q * 100);
      return { q: `In a large, randomly mating population, ${share}% of mice have light fur (genotype dd, recessive). Assuming Hardy–Weinberg proportions, what is the frequency of the d allele?`, a: { kind: "num", value: q, tol: 0.005 },
        hints: ["Under Hardy–Weinberg, the share of dd individuals is $q^2$.", `So $q = \\sqrt{${share / 100}}$.`], steps: [`$q^2 = ${share / 100}$`, `$q = \\sqrt{${share / 100}} = ${q}$.`], data: { share } };
    },
    () => {
      const DD = r.int(2, 30), Dd = r.int(2, 40), dd = r.int(2, 30), n = DD + Dd + dd, p = r2((2 * DD + Dd) / (2 * n));
      return { q: `A sample has ${DD} DD, ${Dd} Dd and ${dd} dd mice. What is the frequency of allele **D**? (2 decimal places)`, a: { kind: "num", value: p, tol: 0.006 },
        hints: ["Each mouse carries two alleles, so there are 2 × (number of mice) alleles in total.", "DD mice carry two D alleles; Dd mice carry one."],
        steps: [`D alleles: 2 × ${DD} + ${Dd} = ${2 * DD + Dd}.`, `Total alleles: 2 × ${n} = ${2 * n}.`, `p = ${2 * DD + Dd} ÷ ${2 * n} ≈ ${p}.`], data: { DD, Dd, dd } };
    },
    () => {
      const env = r.pick(["sand", "lava"]);
      const fav = env === "sand" ? "Light fur, because it is harder for owls to see on pale sand" : "Dark fur, because it is harder for owls to see on dark rock";
      return mc(r, { q: `Owls hunt field mice living on ${env === "sand" ? "pale sand" : "dark lava rock"}. Which fur colour will become more common over many generations?`, correct: fav,
        wrongs: ["Light fur, because it is harder for owls to see on pale sand", "Dark fur, because it is harder for owls to see on dark rock", "Neither: the mice choose their colour to match", "Both stay exactly the same"],
        hints: ["Which mice are more likely to survive long enough to breed?", "Survivors pass on their alleles."], steps: [`${fav}. Those mice survive and reproduce more, so their allele becomes more common.`], data: { env } });
    },
    () => mc(r, { q: "Which statement about natural selection is correct?", correct: "Individuals with helpful inherited traits tend to survive and reproduce more, so those traits become more common",
      wrongs: ["Animals change their genes during their lifetime because they need to", "Mutations appear because the environment requests them", "Every individual in a population is identical", "Selection always produces a perfect organism"],
      hints: ["Variation already exists before the environment changes.", "Populations evolve; individuals do not change their genes."], steps: ["Selection works on existing variation: the better-suited survive and breed more, changing allele frequencies over generations."], data: {} }),
    () => {
      const p = r.pick([0.2, 0.3, 0.5, 0.7]), fav = r.pick(["dark", "light"]);
      const p2 = expectedNext(p, fav === "dark" ? 0.85 : 0.4, fav === "dark" ? 0.4 : 0.85);
      const correct = p2 > p ? "It increases" : "It decreases";
      return mc(r, { q: `The dark allele D has frequency ${p}. Owls now catch ${fav === "dark" ? "light" : "dark"} mice more often than ${fav === "dark" ? "dark" : "light"} ones. What happens to the frequency of D in the next generation?`,
        correct, wrongs: ["It increases", "It decreases", "It stays exactly the same"], n: 3,
        hints: ["Mice that are caught less leave more offspring.", "Their alleles make up a bigger share of the next generation."], steps: [`Expected new frequency ≈ ${r2(p2)}, so ${correct.toLowerCase()}.`], data: { p, fav } });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Natural selection", area: "science", category: "life",
  grades: ["6", "7", "8", "9", "10", "11", "12", "college"], icon: "🐁",
  desc: "Change the habitat and switch hunting owls on or off, then watch fur-colour alleles rise and fall over generations.",
  lesson: `Natural selection needs three things: **variation** (here, dark and light fur), **inheritance** (fur colour is controlled by a gene passed from parents to young) and **unequal survival** (owls spot mice that stand out against the ground).

Dark fur comes from a dominant allele, D; light fur needs two recessive alleles, dd. On pale sand, dark mice are easy to see, so they are caught more often, leave fewer young, and the D allele becomes rarer. Move to dark lava rock and the advantage flips.

No mouse changes colour during its life. What changes is the **allele frequency** in the population, generation by generation: that is **evolution**. With no owls, survival is pure luck, and frequencies just wander a little by chance (genetic drift), more so in small populations.

Notice that a rare recessive allele can hide in Dd carriers for a long time, because selection only "sees" the phenotype.`,
  mount,
  challenges: [
    { text: "Run **10 generations** with owls hunting.", check: (s) => s.owlGens >= 10, hint: "Keep owls on and press Run 10." },
    { text: "Move the mice to **lava rock** and raise the dark allele D above **0.8**.", check: (s) => s.env === "lava" && s.p > 0.8, hint: "Switch to dark lava rock, keep the owls on and run many generations. If no dark mice are left, add a dark mutation." },
    { text: "After D has passed 0.8, switch back to **sand** and make light mice the **majority** again.", check: (s) => s.peakP > 0.8 && s.env === "sand" && s.lightShare > 0.5, hint: "This takes longer: light fur is recessive, so dd mice appear only when two carriers breed." },
    { text: "Switch the owls **off** and run 5 generations. Do the frequencies still change?", check: (s) => s.freeGens >= 5, hint: "Without selection, changes are small random wobbles (genetic drift)." },
  ],
  quiz,
};
