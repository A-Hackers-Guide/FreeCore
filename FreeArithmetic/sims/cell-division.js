// FreeArithmetic sim: Cell division (mitosis and meiosis step-through with drawn chromosomes).
// Pure model exported for tests; DOM only inside mount().
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// Counting convention: "chromosomes" = centromeres; "chromatids" = DNA molecules
// (a replicated chromosome has 2 sister chromatids, an unreplicated one counts as 1).
const MITOSIS = [
  { key: "g1", name: "Interphase (G1)", what: "The cell grows. Each chromosome is a single, uncoiled DNA molecule." },
  { key: "g2", name: "Interphase (after S phase)", what: "Every chromosome has been copied: it is now two identical sister chromatids joined at the centromere." },
  { key: "prophase", name: "Prophase", what: "Chromosomes coil up and become visible; the nuclear envelope breaks down and spindle fibres form." },
  { key: "metaphase", name: "Metaphase", what: "Chromosomes line up single file across the middle of the cell." },
  { key: "anaphase", name: "Anaphase", what: "Sister chromatids split apart and are pulled to opposite poles. Each one is now its own chromosome." },
  { key: "telophase", name: "Telophase & cytokinesis", what: "New nuclei form and the cell pinches in two. Both daughter cells match the parent cell." },
];
const MEIOSIS = [
  { key: "g1", name: "Interphase (G1)", what: "The cell grows. Each chromosome is a single DNA molecule; there are matching pairs (one from each parent)." },
  { key: "g2", name: "Interphase (after S phase)", what: "Every chromosome has been copied into two sister chromatids." },
  { key: "prophase1", name: "Prophase I", what: "Matching (homologous) chromosomes pair up side by side. Crossing over can swap pieces between them." },
  { key: "metaphase1", name: "Metaphase I", what: "Homologous pairs line up across the middle. Which side each parent's chromosome faces is random." },
  { key: "anaphase1", name: "Anaphase I", what: "Homologous chromosomes separate. Sister chromatids stay together." },
  { key: "telophase1", name: "Telophase I & cytokinesis", what: "Two cells form. Each has one chromosome from every pair (haploid, n), still made of two chromatids." },
  { key: "prophase2", name: "Prophase II", what: "No copying happens before this second division. Chromosomes condense again in both cells." },
  { key: "metaphase2", name: "Metaphase II", what: "In each cell the chromosomes line up single file." },
  { key: "anaphase2", name: "Anaphase II", what: "Sister chromatids finally separate and move to opposite poles." },
  { key: "telophase2", name: "Telophase II & cytokinesis", what: "Four haploid cells, each with n single chromosomes and a unique mix of genes." },
];
const stageList = (mode) => (mode === "meiosis" ? MEIOSIS : MITOSIS);
// Counts per cell at each stage. Every cell at a given stage is identical in number.
function countsAt(mode, n2, key) {
  const n = n2 / 2;
  const T = {
    mitosis: { g1: [1, n2, n2, "2n"], g2: [1, n2, 2 * n2, "2n"], prophase: [1, n2, 2 * n2, "2n"], metaphase: [1, n2, 2 * n2, "2n"],
      anaphase: [1, 2 * n2, 2 * n2, "2n at each pole"], telophase: [2, n2, n2, "2n"] },
    meiosis: { g1: [1, n2, n2, "2n"], g2: [1, n2, 2 * n2, "2n"], prophase1: [1, n2, 2 * n2, "2n"], metaphase1: [1, n2, 2 * n2, "2n"],
      anaphase1: [1, n2, 2 * n2, "n at each pole"], telophase1: [2, n, n2, "n"], prophase2: [2, n, n2, "n"], metaphase2: [2, n, n2, "n"],
      anaphase2: [2, n2, n2, "n at each pole"], telophase2: [4, n, n, "n"] },
  }[mode][key];
  if (!T) return null;
  return { cells: T[0], chromosomes: T[1], chromatids: T[2], ploidy: T[3], totalChromatids: T[0] * T[2] };
}
function stages(mode, n2) { return stageList(mode).map((s) => ({ ...s, ...countsAt(mode, n2, s.key) })); }
const tetrads = (n2) => n2 / 2; // homologous pairs visible in prophase I
const gameteCombos = (n) => 2 ** n; // independent assortment, no crossing over
function homologsTogether(mode, key) { return mode === "meiosis" && ["prophase1", "metaphase1"].includes(key); }
export const model = { MITOSIS, MEIOSIS, stageList, countsAt, stages, tetrads, gameteCombos, homologsTogether };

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
@media (min-width:820px){.${P}{grid-template-columns:minmax(0,1.35fr) minmax(270px,1fr)}}
.${P}-stage{background:var(--panel-2,var(--panel));border:1px solid var(--line);border-radius:14px;position:relative;overflow:hidden;min-width:0}
.${P}-panel{display:flex;flex-direction:column;gap:10px;min-width:0}
.${P}-card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px;min-width:0}
.${P}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.${P}-btn{font:inherit;min-height:40px;min-width:40px;padding:6px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);cursor:pointer;touch-action:manipulation}
.${P}-btn:hover{border-color:var(--accent)}
.${P}-btn:focus-visible,.${P} input:focus-visible,.${P} select:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.25em;font-weight:700}
.${P}-read{display:grid;grid-template-columns:auto 1fr;gap:3px 10px;margin:0;font-variant-numeric:tabular-nums}
.${P}-read dt{color:var(--muted)}.${P}-read dd{margin:0;font-weight:600;min-width:0;overflow-wrap:anywhere}
.${P} svg,.${P} canvas{display:block;width:100%}
.${P} input[type=range]{width:100%;accent-color:var(--accent);min-height:32px}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "cell-division", P = "sim-cell-division";
const PAR = ["#e11d48", "#2563eb"]; // maternal, paternal
const CSS = baseCSS(P) + `
.${P}-svg{aspect-ratio:2/1;max-height:60vh}
.${P}-steps{display:flex;gap:4px;flex-wrap:wrap;padding:8px 10px 10px}
.${P}-dot{flex:1 1 18px;height:8px;border-radius:4px;background:var(--line);border:0;padding:0;min-width:14px;cursor:pointer}
.${P}-dot[aria-current="step"]{background:var(--accent)}
.${P}-title{padding:10px 12px 0;font-weight:700;font-size:1.1em}
.${P}-what{padding:2px 12px 0;color:var(--muted);min-height:2.6em}
.${P}-key{display:flex;gap:12px;flex-wrap:wrap;font-size:.85em;color:var(--muted)}
.${P}-key i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-2px;margin-right:4px}
`;

// Chromatid = { pair, base, tip }; a chromosome is an array of 1 or 2 chromatids.
const LENS = [38, 29, 21];
function chromSVG(x, y, chrom, s, faded) {
  const len = LENS[chrom[0].pair] * s, w = 6 * s, gap = 1.2 * s, tipLen = len * 0.36;
  const k = chrom.length, total = k * w + (k - 1) * gap;
  let out = `<g opacity="${faded ? 0.55 : 1}">`;
  chrom.forEach((c, i) => {
    const cx = x - total / 2 + i * (w + gap);
    out += `<rect x="${cx}" y="${y - len / 2}" width="${w}" height="${len}" rx="${w / 2}" fill="${PAR[c.base]}"/>`;
    if (c.tip !== c.base) out += `<rect x="${cx}" y="${y - len / 2}" width="${w}" height="${tipLen}" rx="${w / 2}" fill="${PAR[c.tip]}"/>`;
  });
  out += `<rect x="${x - total / 2 - 1}" y="${y - 1.6 * s}" width="${total + 2}" height="${3.2 * s}" rx="1.5" fill="var(--text)" opacity=".75"/></g>`;
  return out;
}
const chromWidth = (chrom, s) => chrom.length * 6 * s + (chrom.length - 1) * 1.2 * s;
// Lay chromosomes out in a grid centred on (cx, cy) inside width w.
function gridOf(chroms, cx, cy, w, s, faded) {
  if (!chroms.length) return "";
  const cellW = Math.max(...chroms.map((c) => chromWidth(c, s))) + 10 * s, cols = Math.max(1, Math.min(chroms.length, Math.floor(w / cellW)));
  const rows = Math.ceil(chroms.length / cols), rowH = 44 * s;
  let out = "";
  chroms.forEach((c, i) => {
    const r = Math.floor(i / cols), col = i % cols, inRow = Math.min(cols, chroms.length - r * cols);
    out += chromSVG(cx + (col - (inRow - 1) / 2) * cellW, cy + (r - (rows - 1) / 2) * rowH, c, s, faded);
  });
  return out;
}
// Stack chromosomes on a vertical "equator" line at x.
function plateOf(chroms, x, cy, s, spacing) {
  const n = chroms.length;
  return chroms.map((c, i) => chromSVG(x, cy + (i - (n - 1) / 2) * spacing, c, s * 0.8)).join("");
}
function cellShape(cx, cy, rx, ry, nucleus, extra = "") {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="color-mix(in srgb, var(--accent) 10%, transparent)" stroke="var(--accent)" stroke-width="2.5"/>` +
    (nucleus ? `<ellipse cx="${cx}" cy="${cy}" rx="${rx * 0.62}" ry="${ry * 0.62}" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="${nucleus === "dash" ? "5 5" : "0"}"/>` : "") + extra;
}
const spindle = (x1, x2, cy, ry) => [-0.6, -0.3, 0, 0.3, 0.6].map((f) => `<path d="M${x1} ${cy} Q${(x1 + x2) / 2} ${cy + f * ry * 1.6} ${x2} ${cy}" fill="none" stroke="var(--muted)" stroke-width="1" opacity=".5"/>`).join("");

function buildScene(mode, n2, cross, orient, key) {
  const n = n2 / 2, pairs = [...Array(n).keys()];
  const single = (pair, par) => [[{ pair, base: par, tip: par }]];
  const doubled = (pair, par) => {
    const c = [{ pair, base: par, tip: par }, { pair, base: par, tip: par }];
    if (mode === "meiosis" && cross && !["g1", "g2"].includes(key)) {
      if (par === 0) c[1].tip = 1; else c[0].tip = 0; // the two inner (non-sister) chromatids swap tips
    }
    return c;
  };
  const W = 600, H = 300, cy = 150;
  let svg = "";
  const allSingle = pairs.flatMap((p) => [single(p, 0)[0], single(p, 1)[0]]);
  const allDoubled = pairs.flatMap((p) => [doubled(p, 0), doubled(p, 1)]);
  if (key === "g1") return cellShape(300, cy, 170, 125, "solid") + gridOf(allSingle, 300, cy, 190, 1, true);
  if (key === "g2") return cellShape(300, cy, 170, 125, "solid") + gridOf(allDoubled, 300, cy, 190, 1, true);
  if (mode === "mitosis") {
    if (key === "prophase") return cellShape(300, cy, 170, 125, "dash") + gridOf(allDoubled, 300, cy, 220, 1.1);
    if (key === "metaphase") return cellShape(300, cy, 170, 125, false, spindle(150, 450, cy, 110)) + plateOf(allDoubled, 300, cy, 1, Math.min(42, 230 / allDoubled.length));
    if (key === "anaphase") {
      const L = allDoubled.map((c) => [c[0]]), R = allDoubled.map((c) => [c[1]]);
      return cellShape(300, cy, 240, 110, false, spindle(80, 520, cy, 100)) + plateOf(L, 150, cy, 1, Math.min(36, 200 / L.length)) + plateOf(R, 450, cy, 1, Math.min(36, 200 / R.length));
    }
    const L = allDoubled.map((c) => [c[0]]), R = allDoubled.map((c) => [c[1]]);
    return cellShape(160, cy, 135, 115, "solid") + cellShape(440, cy, 135, 115, "solid") + gridOf(L, 160, cy, 150, 0.95) + gridOf(R, 440, cy, 150, 0.95);
  }
  // meiosis
  const side = (p, which) => (orient[p] ? 1 - which : which); // which parent faces the left pole for pair p
  if (key === "prophase1") {
    const items = pairs.map((p) => [...doubled(p, 0), ...doubled(p, 1)]); // a tetrad drawn as 4 chromatids
    return cellShape(300, cy, 170, 125, "dash") + gridOf(items, 300, cy, 220, 1.1);
  }
  if (key === "metaphase1") {
    svg = cellShape(300, cy, 170, 125, false, spindle(150, 450, cy, 110));
    const sp = Math.min(48, 230 / n);
    pairs.forEach((p, i) => {
      const y = cy + (i - (n - 1) / 2) * sp;
      svg += chromSVG(286, y, doubled(p, side(p, 0)), 0.9) + chromSVG(314, y, doubled(p, side(p, 1)), 0.9);
    });
    return svg;
  }
  const left = pairs.map((p) => doubled(p, side(p, 0))), right = pairs.map((p) => doubled(p, side(p, 1)));
  if (key === "anaphase1") return cellShape(300, cy, 240, 110, false, spindle(80, 520, cy, 100)) + plateOf(left, 160, cy, 1, Math.min(48, 220 / n)) + plateOf(right, 440, cy, 1, Math.min(48, 220 / n));
  if (key === "telophase1") return cellShape(160, cy, 135, 115, "solid") + cellShape(440, cy, 135, 115, "solid") + gridOf(left, 160, cy, 150, 1) + gridOf(right, 440, cy, 150, 1);
  if (key === "prophase2") return cellShape(160, cy, 135, 115, "dash") + cellShape(440, cy, 135, 115, "dash") + gridOf(left, 160, cy, 150, 1) + gridOf(right, 440, cy, 150, 1);
  if (key === "metaphase2") return [[left, 150], [right, 450]].map(([g, x]) => cellShape(x, cy, 130, 115, false, spindle(x - 110, x + 110, cy, 100)) + plateOf(g, x, cy, 1, Math.min(46, 210 / n))).join("");
  if (key === "anaphase2") return [[left, 150], [right, 450]].map(([g, x]) => cellShape(x, cy, 140, 95, false, spindle(x - 125, x + 125, cy, 85)) + plateOf(g.map((c) => [c[0]]), x - 70, cy, 1, Math.min(40, 170 / n)) + plateOf(g.map((c) => [c[1]]), x + 70, cy, 1, Math.min(40, 170 / n))).join("");
  // telophase2: four cells
  const four = [left.map((c) => [c[0]]), left.map((c) => [c[1]]), right.map((c) => [c[0]]), right.map((c) => [c[1]])];
  return four.map((g, i) => { const x = 78 + i * 148; return cellShape(x, cy, 68, 92, "solid") + gridOf(g, x, cy, 80, 0.85); }).join("");
}

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x1b873593) >>> 0);
  const S = { mode: "mitosis", n2: 4, i: 0, cross: false, orient: [0, 0, 0], seen: new Set(), crossEnd: false, predOK: 0 };
  const svgHost = h("div", { role: "img", "aria-label": "Cell division diagram" });
  const title = h(`div.${P}-title`, { "aria-live": "polite" }), what = h(`div.${P}-what`);
  const steps = h(`div.${P}-steps`, { role: "group", "aria-label": "Jump to a stage" });
  const modeBtns = [["mitosis", "Mitosis"], ["meiosis", "Meiosis"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.mode = k; S.i = 0; render(); changed(); } }, l));
  const nBtns = [4, 6].map((k) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.n2 = k; render(); changed(); } }, `2n = ${k}`));
  const prevBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { if (S.i > 0) { S.i--; render(); changed(); } } }, "◀ Back");
  const nextBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { if (S.i < stageList(S.mode).length - 1) { S.i++; render(); changed(); } } }, "Next stage ▶");
  const crossBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.cross = !S.cross; render(); changed(); } }, "Crossing over");
  const shuffleBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.orient = S.orient.map(() => rng.int(0, 1)); render(); changed(); } }, "Shuffle line-up");
  const dl = h(`dl.${P}-read`);
  // prediction box: how many chromosomes per cell at the next stage?
  const predIn = h("input", { type: "number", min: "0", max: "30", inputmode: "numeric", "aria-label": "Predicted chromosomes per cell at the next stage", style: "width:5em;font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px" });
  const predOut = h("span", { "aria-live": "polite" });
  const predBtn = h(`button.${P}-btn`, { type: "button", onclick: () => {
    const L = stageList(S.mode); if (S.i >= L.length - 1) { predOut.textContent = "This is the last stage."; return; }
    const want = countsAt(S.mode, S.n2, L[S.i + 1].key).chromosomes, got = Number(predIn.value);
    if (predIn.value !== "" && got === want) { S.predOK++; predOut.textContent = "✓ Right! Press Next stage to see it."; } else predOut.textContent = "Not quite. Look at what happens to the chromatids next.";
    changed();
  } }, "Check");
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, title, what, svgHost, steps),
    h(`div.${P}-panel`, {},
      h(`div.${P}-row`, { role: "group", "aria-label": "Type of division" }, ...modeBtns),
      h(`div.${P}-row`, { role: "group", "aria-label": "Chromosome number" }, ...nBtns),
      h(`div.${P}-row`, {}, prevBtn, nextBtn),
      h(`div.${P}-row`, {}, crossBtn, shuffleBtn),
      h(`div.${P}-card`, {}, dl),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Predict: chromosomes in each cell at the next stage?"), h(`div.${P}-row`, { style: "margin-top:6px" }, predIn, predBtn), predOut),
      h(`div.${P}-key`, {}, h("span", {}, h("i", { style: `background:${PAR[0]}` }), "from mother"), h("span", {}, h("i", { style: `background:${PAR[1]}` }), "from father"), h("span", {}, "black bar = centromere"))));
  root.append(wrap);
  function render() {
    const L = stageList(S.mode), st = L[S.i], c = countsAt(S.mode, S.n2, st.key);
    S.seen.add(S.mode + ":" + st.key + ":" + S.n2);
    if (S.mode === "meiosis" && S.cross && st.key === "telophase2") S.crossEnd = true;
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["mitosis", "meiosis"][i] === S.mode)));
    nBtns.forEach((b, i) => b.setAttribute("aria-pressed", String([4, 6][i] === S.n2)));
    crossBtn.setAttribute("aria-pressed", String(S.cross)); crossBtn.disabled = S.mode !== "meiosis"; shuffleBtn.disabled = S.mode !== "meiosis";
    prevBtn.disabled = S.i === 0; nextBtn.disabled = S.i === L.length - 1;
    title.textContent = `${S.mode === "meiosis" ? "Meiosis" : "Mitosis"} · ${st.name}`;
    what.textContent = st.what + (S.mode === "meiosis" && S.cross && st.key === "prophase1" ? " Crossing over is ON: look for swapped coloured tips." : "");
    svgHost.innerHTML = `<svg class="${P}-svg" viewBox="0 0 600 300" aria-hidden="true">${buildScene(S.mode, S.n2, S.cross, S.orient, st.key)}</svg>`;
    svgHost.setAttribute("aria-label", `${st.name}: ${c.cells} cell${c.cells > 1 ? "s" : ""}, ${c.chromosomes} chromosomes and ${c.chromatids} chromatids in each`);
    steps.replaceChildren(...L.map((s, i) => h(`button.${P}-dot`, { type: "button", title: s.name, "aria-label": s.name, "aria-current": i === S.i ? "step" : null, onclick: () => { S.i = i; render(); changed(); } })));
    dl.innerHTML = `<dt>Cells</dt><dd>${c.cells}</dd><dt>Chromosomes per cell</dt><dd>${c.chromosomes}</dd><dt>Chromatids (DNA molecules) per cell</dt><dd>${c.chromatids}</dd><dt>Ploidy</dt><dd>${c.ploidy}</dd>` +
      (homologsTogether(S.mode, st.key) ? `<dt>Homologous pairs (tetrads)</dt><dd>${tetrads(S.n2)}</dd>` : "");
    predOut.textContent = "";
  }
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const L = stageList(S.mode), st = L[S.i], c = countsAt(S.mode, S.n2, st.key);
      return { mode: S.mode, n2: S.n2, stage: st.key, index: S.i, cross: S.cross, cells: c.cells, chromosomes: c.chromosomes, chromatids: c.chromatids,
        seen: [...S.seen], crossEnd: S.crossEnd, predictions: S.predOK };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
function quiz(r) {
  const makers = [
    () => {
      const n2 = r.pick([4, 6, 8, 12, 14, 16, 20, 24, 46]);
      return { q: `A body cell has $2n = ${n2}$ chromosomes. After **meiosis**, how many chromosomes are in each of the new cells?`, a: { kind: "num", value: n2 / 2 },
        hints: ["Meiosis makes sex cells (gametes).", "Gametes are haploid: they keep one chromosome from each pair."], steps: [`Haploid number $n = ${n2} \\div 2 = ${n2 / 2}$.`, `Each of the 4 cells has ${n2 / 2} chromosomes.`], data: { n2, mode: "meiosis" } };
    },
    () => {
      const n2 = r.pick([4, 6, 8, 10, 12, 46]), st = r.pick(["metaphase", "anaphase", "telophase"]);
      const c = countsAt("mitosis", n2, st), name = MITOSIS.find((s) => s.key === st).name.toLowerCase();
      return { q: `A cell with $2n = ${n2}$ is dividing by **mitosis**. How many **chromatids** (DNA molecules) are in the cell${st === "telophase" ? " (each daughter cell)" : ""} during ${name}?`, a: { kind: "num", value: c.chromatids },
        hints: ["DNA is copied in S phase, before mitosis starts, so each chromosome becomes 2 chromatids.", st === "anaphase" ? "In anaphase the chromatids separate but are still inside one cell." : st === "telophase" ? "Each daughter cell gets one chromatid of every chromosome." : "In metaphase the chromosomes are still doubled."],
        steps: [`After S phase: ${n2} chromosomes × 2 = ${2 * n2} chromatids.`, st === "telophase" ? `They split between 2 cells: ${n2} in each.` : `During ${name}: ${c.chromatids} chromatids.`], data: { n2, stage: st } };
    },
    () => {
      const n2 = r.pick([4, 6, 8, 10, 20, 46]), c = countsAt("meiosis", n2, "telophase1");
      return { q: `A cell with $2n = ${n2}$ has just finished **meiosis I**. How many chromatids are in each of the two cells?`, a: { kind: "num", value: c.chromatids },
        hints: ["Meiosis I separates homologous chromosomes, not sister chromatids.", `Each cell gets ${n2 / 2} chromosomes, each still made of 2 chromatids.`], steps: [`${n2 / 2} chromosomes × 2 chromatids = ${c.chromatids}.`], data: { n2 } };
    },
    () => mc(r, { q: "During which stage does **crossing over** between homologous chromosomes happen?", correct: "Prophase I of meiosis",
      wrongs: ["Anaphase of mitosis", "Metaphase II of meiosis", "Telophase I of meiosis", "Interphase (S phase)", "Anaphase II of meiosis"],
      hints: ["Crossing over needs the homologous chromosomes to be paired up.", "Pairing (synapsis) happens at the very start of meiosis I."], steps: ["Homologues pair and swap segments in **prophase I** of meiosis."], data: {} }),
    () => {
      const pick = r.int(0, 2);
      const Q = [["Which statement is true of **mitosis**?", "It makes two cells that are genetically identical to the parent cell"],
        ["Which statement is true of **meiosis**?", "It makes four haploid cells that are genetically different from each other"],
        ["What separates in **anaphase I** of meiosis?", "Homologous chromosomes"]][pick];
      const wrongs = pick === 2 ? ["Sister chromatids", "The two daughter nuclei", "The cell membrane only", "Homologous chromosomes"]
        : ["It makes two cells that are genetically identical to the parent cell", "It makes four haploid cells that are genetically different from each other", "It doubles the chromosome number in each new cell", "It happens only in bacteria"];
      return mc(r, { q: Q[0], correct: Q[1], wrongs, hints: ["Mitosis: growth and repair. Meiosis: making gametes.", "Meiosis has two divisions; mitosis has one."], steps: [`${Q[1]}.`], data: { pick } });
    },
    () => {
      const n = r.int(2, 5);
      return { q: `An organism has $n = ${n}$ chromosome pairs. Ignoring crossing over, how many different combinations of chromosomes can its gametes have, just from the random line-up in metaphase I?`, a: { kind: "num", value: gameteCombos(n) },
        hints: ["Each pair can face either way, independently of the others.", `That is 2 choices, ${n} times.`], steps: [`$2^{${n}} = ${gameteCombos(n)}$`], data: { n } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Cell division", area: "science", category: "life",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "🧫",
  topics: ["mitosis", "meiosis", "cell division", "chromosomes", "cell cycle", "gametes", "crossing over", "genetics", "reproduction"],
  desc: "Step through mitosis and meiosis with drawn chromosomes and watch the chromosome and chromatid counts change.",
  lesson: `Choose **Mitosis** or **Meiosis**, pick how many chromosomes the cell starts with (2n = 4 or 6), then press **Next stage**. Red chromosomes came from the mother, blue from the father; matching lengths are a homologous pair.

# Copy first, then divide
In interphase the cell copies every DNA molecule. Each chromosome becomes two identical **sister chromatids** held at the **centromere**. Counting rule used here: count centromeres to get chromosomes; count DNA molecules to get chromatids.

# Mitosis: one division, identical cells
Chromosomes line up single file, the sisters are pulled apart, and two daughter cells form, each with the full 2n set. This is how bodies grow and repair.

# Meiosis: two divisions, half the chromosomes
In **meiosis I** homologous chromosomes pair up and then separate, so each cell becomes haploid (n) while each chromosome still has two chromatids. Switch on **Crossing over** to see pieces swapped between partners, and press **Shuffle line-up** to see how random orientation mixes the parents' chromosomes. **Meiosis II** splits the sister chromatids, giving four haploid cells, each with n single chromosomes. Use the prediction box to test yourself before each step.`,
  mount,
  challenges: [
    { text: "Step through **mitosis** to the end: two identical daughter cells.", check: (s) => s.mode === "mitosis" && s.stage === "telophase", hint: "Choose Mitosis and press Next stage until telophase." },
    { text: "With **2n = 6**, reach the end of **meiosis I**. How many chromosomes does each cell have now?", check: (s) => s.mode === "meiosis" && s.n2 === 6 && s.stage === "telophase1", hint: "Pick 2n = 6 and Meiosis, then step to Telophase I." },
    { text: "Turn on **crossing over** and finish meiosis II to get four unique cells.", check: (s) => s.crossEnd, hint: "Crossing over can only be switched on in meiosis. Step to Telophase II." },
    { text: "Find the stage of mitosis where one cell briefly holds **twice** the usual number of chromosomes.", check: (s) => s.mode === "mitosis" && s.stage === "anaphase", hint: "When sister chromatids separate, each counts as its own chromosome." },
    { text: "Correctly predict the chromosome count of the next stage **3 times**.", check: (s) => s.predictions >= 3, hint: "Chromosome number only changes when centromeres split (anaphase, anaphase II) or when cells divide." },
  ],
  quiz,
};
