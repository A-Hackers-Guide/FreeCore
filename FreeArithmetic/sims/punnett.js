// FreeArithmetic sim: Punnett squares (one or two genes, complete dominance). Pure model exported for tests.
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// Mendel's garden pea traits.
const TRAITS = [
  { gene: "R", name: "Seed shape", dom: "round", rec: "wrinkled" },
  { gene: "Y", name: "Seed colour", dom: "yellow", rec: "green" },
  { gene: "P", name: "Flower colour", dom: "purple", rec: "white" },
  { gene: "T", name: "Plant height", dom: "tall", rec: "short" },
];
const pairs = (g) => g.match(/../g) || [];
const normPair = (a, b) => (a === a.toUpperCase() ? a + b : b + a); // dominant letter first
// Each gene contributes one allele; with two genes there are 4 (possibly repeated) gametes.
function gametes(g) {
  let out = [""];
  for (const p of pairs(g)) out = out.flatMap((s) => [s + p[0], s + p[1]]);
  return out;
}
const combine = (a, b) => [...a].map((x, i) => normPair(x, b[i])).join("");
function cross(g1, g2) {
  const rows = gametes(g1), cols = gametes(g2);
  return { rows, cols, cells: rows.map((a) => cols.map((b) => combine(a, b))) };
}
function phenotype(g, traits) {
  return pairs(g).map((p, i) => (p[0] === p[0].toUpperCase() ? traits[i].dom : traits[i].rec)).join(", ");
}
const tally = (arr) => arr.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), {});
function genotypeCounts(g1, g2) { return tally(cross(g1, g2).cells.flat()); }
// Phenotype list in standard order (dominant forms first), with counts in the square.
function phenoOrder(traits) {
  let out = [[]];
  for (const t of traits) out = out.flatMap((s) => [[...s, t.dom], [...s, t.rec]]);
  return out.map((s) => s.join(", "));
}
function phenotypeCounts(g1, g2, traits) {
  const t = tally(cross(g1, g2).cells.flat().map((g) => phenotype(g, traits)));
  return phenoOrder(traits).filter((p) => t[p]).map((p) => [p, t[p]]);
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function ratio(counts) {
  const nums = counts.map((c) => c[1]);
  const g = nums.reduce(gcd, 0);
  return nums.map((n) => n / g).join(":");
}
// Random offspring: each parent passes one random allele of each gene.
function simulate(g1, g2, n, r, traits) {
  const out = {};
  const a = pairs(g1), b = pairs(g2);
  for (let i = 0; i < n; i++) {
    const kid = a.map((p, k) => normPair(p[r.int(0, 1)], b[k][r.int(0, 1)])).join("");
    const ph = phenotype(kid, traits);
    out[ph] = (out[ph] || 0) + 1;
  }
  return out;
}
export const model = { TRAITS, gametes, cross, phenotype, genotypeCounts, phenotypeCounts, phenoOrder, ratio, simulate, combine };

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
.${P}-btn:focus-visible,.${P} [tabindex]:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.35em;font-weight:700}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} select{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;max-width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "punnett", P = "sim-punnett";
const PCOL = ["#22c55e", "#3b82f6", "#f59e0b", "#ec4899"];
const PEA = { yellow: "#facc15", green: "#4ade80", purple: "#a855f7", white: "#f8fafc" };
function icon(ph, traits) {
  const parts = ph.split(", ");
  const get = (gene) => { const i = traits.findIndex((t) => t.gene === gene); return i >= 0 ? parts[i] : null; };
  const shape = get("R"), colour = get("Y"), flower = get("P"), height = get("T");
  let s = "";
  if (shape || colour) {
    const fill = PEA[colour || "yellow"];
    s += shape === "wrinkled"
      ? `<path d="M12 3 q4 2 7 1 q2 4 1 7 q3 3 0 7 q-3 1 -5 4 q-4 -1 -7 1 q-2 -4 -5 -5 q1 -4 -2 -7 q3 -2 3 -6 q4 1 8 -2z" fill="${fill}" stroke="#3f3f46" stroke-width="1.2"/>`
      : `<circle cx="12" cy="12" r="9" fill="${fill}" stroke="#3f3f46" stroke-width="1.2"/>`;
  }
  if (flower) s += `<g transform="translate(${s ? 26 : 12} 12)">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="3.6" ry="6" transform="rotate(${a}) translate(0 -5)" fill="${PEA[flower]}" stroke="#3f3f46" stroke-width=".8"/>`).join("")}<circle r="2.4" fill="#facc15"/></g>`;
  if (height) { const x = s ? (flower ? 40 : 26) : 12, top = height === "tall" ? 1 : 12; s += `<line x1="${x}" y1="23" x2="${x}" y2="${top}" stroke="#16a34a" stroke-width="2.5"/><ellipse cx="${x + 3}" cy="${top + 4}" rx="3.5" ry="2" fill="#16a34a"/>`; }
  const w = s.includes("translate(40") || s.includes('x1="40"') ? 48 : s.includes("translate(26") || s.includes('x1="26"') ? 36 : 24;
  return `<svg viewBox="0 0 ${w} 24" width="${w}" height="24" aria-hidden="true" style="display:inline-block;width:${w}px;vertical-align:middle">${s}</svg>`;
}
const CSS = baseCSS(P) + `
.${P}-sq{border-collapse:separate;border-spacing:3px;margin:8px auto;font-variant-numeric:tabular-nums}
.${P}-sq th{font-weight:700;padding:4px 6px;color:var(--accent);font-size:1.05em}
.${P}-sq td{border-radius:8px;padding:4px;text-align:center;min-width:52px;border:2px solid transparent;font-weight:700;line-height:1.1}
.${P}-sq td small{display:block;font-weight:400;font-size:.7em;color:var(--muted)}
.${P}-sq[data-n="16"] td{min-width:44px;font-size:.88em}
.${P}-gene{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center}
.${P}-res{display:grid;grid-template-columns:auto 1fr auto;gap:6px 8px;align-items:center;font-variant-numeric:tabular-nums}
.${P}-bar{position:relative;height:18px;background:var(--line);border-radius:9px;overflow:hidden}
.${P}-bar span{position:absolute;left:0;top:0;bottom:0;border-radius:9px}
.${P}-bar i{position:absolute;top:-2px;bottom:-2px;width:3px;background:var(--text)}
.${P}-ratio{font-size:1.6em;font-weight:800}
.${P}-scroll{overflow-x:auto;padding:4px 8px}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x5bd1e995) >>> 0);
  const S = { genes: ["R"], p1: { R: "RR", Y: "Yy", P: "Pp", T: "Tt" }, p2: { R: "Rr", Y: "Yy", P: "Pp", T: "Tt" }, sim: {}, simTotal: 0, simMax: 0 };
  const traits = () => S.genes.map((g) => TRAITS.find((t) => t.gene === g));
  const geno = (p) => S.genes.map((g) => p[g]).join("");
  const sqWrap = h(`div.${P}-scroll`);
  const ratioEl = h(`div.${P}-ratio`, { "aria-live": "polite" }), resEl = h(`div.${P}-res`);
  const pickers = h(`div.${P}-card`);
  const modeBtns = [1, 2].map((k) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.genes = k === 1 ? [S.genes[0]] : [S.genes[0], TRAITS.find((t) => t.gene !== S.genes[0]).gene]; clearSim(); build(); changed(); } }, k === 1 ? "One gene" : "Two genes"));
  const simBtns = [10, 100].map((k) => h(`button.${P}-btn`, { type: "button", onclick: () => { const o = simulate(geno(S.p1), geno(S.p2), k, rng, traits()); for (const [a, b] of Object.entries(o)) S.sim[a] = (S.sim[a] || 0) + b; S.simTotal += k; render(); changed(); } }, `Grow ${k}`));
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, h("div", { style: "padding:10px 12px 0" }, h(`div.${P}-label`, {}, "Punnett square: parent 1's gametes down the side, parent 2's across the top"), ratioEl), sqWrap),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, {}, ...modeBtns),
      pickers,
      h(`div.${P}-card`, {}, h(`div.${P}-label`, { style: "margin-bottom:6px" }, "Offspring: bar = share grown, black line = share predicted by the square"), resEl,
        h(`div.${P}-row`, { style: "margin-top:8px" }, ...simBtns, h(`button.${P}-btn`, { type: "button", onclick: () => { clearSim(); render(); changed(); } }, "Clear plants")))));
  root.append(wrap);
  function clearSim() { S.sim = {}; S.simTotal = 0; }
  function build() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(S.genes.length === i + 1)));
    pickers.innerHTML = "";
    S.genes.forEach((g, gi) => {
      const sel = h("select", { "aria-label": `Trait ${gi + 1}`, onchange: () => { const ng = sel.value; if (S.genes.includes(ng) && ng !== g) return build(); S.genes[gi] = ng; clearSim(); build(); changed(); } },
        ...TRAITS.filter((t) => t.gene === g || !S.genes.includes(t.gene)).map((t) => h("option", { value: t.gene }, `${t.name}: ${t.gene} ${t.dom} / ${t.gene.toLowerCase()} ${t.rec}`)));
      sel.value = g;
      pickers.append(h("div", { style: gi ? "margin-top:10px" : "" }, sel));
      const grid = h(`div.${P}-gene`, { style: "margin-top:6px" });
      for (const who of ["p1", "p2"]) {
        const opts = [g + g, g + g.toLowerCase(), g.toLowerCase() + g.toLowerCase()];
        grid.append(h(`span.${P}-label`, {}, who === "p1" ? "Parent 1" : "Parent 2"),
          h(`div.${P}-row`, { role: "group", "aria-label": `${who === "p1" ? "Parent 1" : "Parent 2"} genotype for ${TRAITS.find((t) => t.gene === g).name}` },
            ...opts.map((o) => h(`button.${P}-btn`, { type: "button", "aria-pressed": String(S[who][g] === o), onclick: () => { S[who][g] = o; clearSim(); build(); changed(); } }, o))));
      }
      pickers.append(grid);
    });
    render();
  }
  function render() {
    const tr = traits(), g1 = geno(S.p1), g2 = geno(S.p2), X = cross(g1, g2), pc = phenotypeCounts(g1, g2, tr), order = phenoOrder(tr);
    const colOf = (ph) => PCOL[order.indexOf(ph)];
    const n = X.rows.length * X.cols.length;
    let t = `<table class="${P}-sq" data-n="${n}"><caption class="${P}-label">${g1} × ${g2}</caption><tr><th></th>${X.cols.map((c) => `<th scope="col">${c}</th>`).join("")}</tr>`;
    X.rows.forEach((rw, i) => {
      t += `<tr><th scope="row">${rw}</th>${X.cells[i].map((g) => { const ph = phenotype(g, tr); return `<td style="background:color-mix(in srgb, ${colOf(ph)} 28%, transparent);border-color:${colOf(ph)}" title="${ph}">${icon(ph, tr)}<br>${g}<small>${ph}</small></td>`; }).join("")}</tr>`;
    });
    sqWrap.innerHTML = t + "</table>";
    ratioEl.textContent = pc.length === 1 ? `All ${pc[0][0]}` : `${ratio(pc)}  (${pc.map((c) => c[0]).join(" : ")})`;
    const all = order.filter((p) => pc.some((c) => c[0] === p) || S.sim[p]);
    resEl.innerHTML = all.map((p) => {
      const exp = (pc.find((c) => c[0] === p) || [p, 0])[1] / n, got = S.simTotal ? (S.sim[p] || 0) / S.simTotal : 0;
      return `<span>${icon(p, tr)}</span><span><span style="font-size:.85em">${p}</span><span class="${P}-bar"><span style="width:${got * 100}%;background:${colOf(p)}"></span><i style="left:calc(${exp * 100}% - 1px)"></i></span></span><span style="text-align:right">${S.sim[p] || 0}<br><small class="${P}-label">${Math.round(exp * 100)}%</small></span>`;
    }).join("") + `<span></span><span class="${P}-label">Plants grown: ${S.simTotal}</span><span></span>`;
  }
  build();
  return {
    destroy() { wrap.remove(); },
    state() {
      const tr = traits(), g1 = geno(S.p1), g2 = geno(S.p2), pc = phenotypeCounts(g1, g2, tr);
      const recP = (g) => pairs(g).some((p) => p === p.toLowerCase());
      return { genes: S.genes.slice(), p1: g1, p2: g2, ratio: ratio(pc), phenotypes: pc.map((c) => c[0]), allDominant: pc.length === 1 && pc[0][0] === phenotype(tr.map((t) => t.gene + t.gene).join(""), tr),
        parentShowsRecessive: recP(g1) || recP(g2), simulated: S.simTotal };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const fr = (n, d) => { const g = gcd(n, d); return { kind: "frac", n: n / g, d: d / g }; };
function quiz(r) {
  const makers = [
    () => {
      const t = r.pick(TRAITS), A = t.gene, a = A.toLowerCase();
      const [g1, g2] = r.pick([[A + a, A + a], [A + a, a + a], [a + a, A + a]]);
      const rec = phenotypeCounts(g1, g2, [t]).find((c) => c[0] === t.rec)[1];
      return { q: `In pea plants, ${t.dom} (${A}) is dominant over ${t.rec} (${a}). For the cross ${g1} × ${g2}, what fraction of the offspring are expected to be **${t.rec}**?`, a: fr(rec, 4),
        hints: ["Draw a 2 × 2 Punnett square.", `Only ${a}${a} plants show the recessive trait.`],
        steps: [`Gametes: ${gametes(g1).join(", ")} and ${gametes(g2).join(", ")}.`, `Boxes: ${cross(g1, g2).cells.flat().join(", ")}.`, `${rec} of 4 are ${a}${a}, so ${fr(rec, 4).n}/${fr(rec, 4).d}.`], data: { g1, g2, gene: A } };
    },
    () => {
      const t = r.pick(TRAITS), A = t.gene, a = A.toLowerCase();
      const [g1, g2] = r.pick([[A + a, A + a], [A + A, A + a], [A + a, a + a]]);
      const het = cross(g1, g2).cells.flat().filter((g) => g === A + a).length;
      return { q: `What fraction of the offspring of ${g1} × ${g2} will be **heterozygous** (${A}${a})?`, a: fr(het, 4),
        hints: ["Heterozygous means one dominant and one recessive allele.", "Fill in the four boxes and count the mixed ones."],
        steps: [`Boxes: ${cross(g1, g2).cells.flat().join(", ")}.`, `${het} of 4 are ${A}${a}: ${fr(het, 4).n}/${fr(het, 4).d}.`], data: { g1, g2 } };
    },
    () => {
      const [t1, t2] = [TRAITS[0], TRAITS[1]];
      const [g1, g2] = r.pick([["RrYy", "RrYy"], ["RrYy", "rryy"], ["RRYy", "rrYy"], ["RrYY", "Rryy"]]);
      const pc = phenotypeCounts(g1, g2, [t1, t2]);
      const [ph, cnt] = r.pick(pc);
      return { q: `Seed shape: round (R) is dominant over wrinkled (r). Seed colour: yellow (Y) is dominant over green (y). In the 16-box Punnett square for ${g1} × ${g2}, how many boxes are **${ph}**?`, a: { kind: "num", value: cnt },
        hints: ["Each parent makes 4 kinds of gamete (one allele of each gene).", "A plant shows the dominant form if it has at least one capital letter for that gene."],
        steps: [`Gametes: ${gametes(g1).join(", ")} × ${gametes(g2).join(", ")}.`, `Phenotype counts: ${pc.map((c) => `${c[0]} ${c[1]}`).join("; ")}.`, `${ph}: ${cnt} of 16.`], data: { g1, g2, ph } };
    },
    () => {
      const t = r.pick(TRAITS), A = t.gene, a = A.toLowerCase();
      const [g1, g2] = r.pick([[A + a, A + a], [A + a, a + a], [A + A, a + a], [A + A, A + a]]);
      const pc = phenotypeCounts(g1, g2, [t]);
      const correct = pc.length === 1 ? `all ${pc[0][0]}` : `${ratio(pc)} ${t.dom} : ${t.rec}`;
      return mc(r, { q: `What phenotype ratio is expected from the cross ${g1} × ${g2} (${A} = ${t.dom}, ${a} = ${t.rec})?`, correct,
        wrongs: [`3:1 ${t.dom} : ${t.rec}`, `1:1 ${t.dom} : ${t.rec}`, `all ${t.dom}`, `all ${t.rec}`, `1:3 ${t.dom} : ${t.rec}`, `1:2:1 ${t.dom} : ${t.rec}`],
        hints: ["Make the 2 × 2 square.", "Any box with a capital letter shows the dominant trait."],
        steps: [`Boxes: ${cross(g1, g2).cells.flat().join(", ")}.`, `Ratio: ${correct}.`], data: { g1, g2 } });
    },
    () => {
      const t = r.pick(TRAITS), A = t.gene, a = A.toLowerCase(), N = r.pick([200, 400, 800, 1000]);
      return { q: `Two ${A}${a} pea plants are crossed and produce ${N} seeds' worth of offspring. About how many would you **expect** to be ${t.rec}?`, a: { kind: "num", value: N / 4 },
        hints: ["A cross of two heterozygotes gives a 3:1 ratio.", `The recessive share is 1/4.`], steps: [`Expected ${t.rec}: ${N} × 1/4 = ${N / 4}.`, "Real counts vary a little by chance."], data: { N } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Punnett squares", area: "science", category: "life",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "🌱",
  desc: "Pick parent genotypes for one or two pea-plant genes, see the Punnett square and grow offspring.",
  lesson: `Genes come in versions called **alleles**. A pea plant carries two alleles of each gene, one from each parent. A capital letter marks the **dominant** allele, a small letter the **recessive** one.

The **genotype** is the pair of letters (RR, Rr or rr); the **phenotype** is what you see. A dominant allele hides a recessive one, so RR and Rr seeds are both round, and only rr seeds are wrinkled.

Each parent passes on just one allele of each gene, chosen at random. A **Punnett square** lists one parent's possible gametes along the side and the other's along the top; each box is an equally likely offspring. Two Rr parents give 1 RR : 2 Rr : 1 rr, a **3:1** phenotype ratio. With two genes on different chromosomes, the alleles sort independently, and two RrYy parents give **9:3:3:1**.

The square predicts probabilities. Grow real plants and the counts wobble by chance, getting closer to the prediction as the numbers grow.`,
  mount,
  challenges: [
    { text: "Set up a one-gene cross that gives a **3:1** phenotype ratio.", check: (s) => s.genes.length === 1 && s.ratio === "3:1", hint: "Both parents need to be heterozygous." },
    { text: "Set up a one-gene cross that gives a **1:1** ratio.", check: (s) => s.genes.length === 1 && s.ratio === "1:1", hint: "Cross a heterozygote with a homozygous recessive plant (a test cross)." },
    { text: "Get **all offspring dominant** even though one parent shows the recessive trait.", check: (s) => s.genes.length === 1 && s.allDominant && s.parentShowsRecessive, hint: "Pair a homozygous dominant parent with a homozygous recessive one." },
    { text: "Get a **9:3:3:1** ratio with two genes.", check: (s) => s.genes.length === 2 && s.ratio === "9:3:3:1", hint: "Make both parents heterozygous for both genes." },
    { text: "Grow at least **200** offspring and compare with the prediction.", check: (s) => s.simulated >= 200, hint: "Press Grow 100 twice." },
  ],
  quiz,
};
