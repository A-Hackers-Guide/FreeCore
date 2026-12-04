// FreeArithmetic sim: DNA replication, transcription, translation and point mutations.
// Pure model exported for tests; DOM only inside mount().
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// Standard genetic code. Index = 16*first + 4*second + third, bases in the order U, C, A, G.
const ORDER = "UCAG";
const CODE_STR = "FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG";
const AA3 = { F: "Phe", L: "Leu", S: "Ser", Y: "Tyr", C: "Cys", W: "Trp", P: "Pro", H: "His", Q: "Gln", R: "Arg", I: "Ile", M: "Met", T: "Thr", N: "Asn", K: "Lys", V: "Val", A: "Ala", D: "Asp", E: "Glu", G: "Gly", "*": "Stop" };
const AA_NAME = { Phe: "phenylalanine", Leu: "leucine", Ser: "serine", Tyr: "tyrosine", Cys: "cysteine", Trp: "tryptophan", Pro: "proline", His: "histidine", Gln: "glutamine", Arg: "arginine", Ile: "isoleucine", Met: "methionine", Thr: "threonine", Asn: "asparagine", Lys: "lysine", Val: "valine", Ala: "alanine", Asp: "aspartic acid", Glu: "glutamic acid", Gly: "glycine", Stop: "stop" };
const CODON_TABLE = {};
for (let i = 0; i < 64; i++) CODON_TABLE[ORDER[i >> 4] + ORDER[(i >> 2) & 3] + ORDER[i & 3]] = AA3[CODE_STR[i]];
const codonToAA = (c) => CODON_TABLE[String(c).toUpperCase().replace(/T/g, "U")] || null;
const isStop = (c) => codonToAA(c) === "Stop";
const DNA_PAIR = { A: "T", T: "A", C: "G", G: "C" };
const RNA_FROM_TEMPLATE = { A: "U", T: "A", C: "G", G: "C" };
const cleanDNA = (s) => String(s || "").toUpperCase().replace(/[^ACGT]/g, "");
// Base-by-base partner strand (the new strand runs antiparallel: template 3'→5', new 5'→3').
const complement = (dna) => [...cleanDNA(dna)].map((b) => DNA_PAIR[b]).join("");
// mRNA is built against the template strand: A→U, T→A, C→G, G→C.
const transcribe = (template) => [...cleanDNA(template)].map((b) => RNA_FROM_TEMPLATE[b]).join("");
const templateFromMRNA = (mrna) => [...String(mrna).toUpperCase()].map((b) => ({ U: "A", A: "T", G: "C", C: "G" })[b] || "").join("");
// Translate from the first AUG until a stop codon (or the end of the message).
function translate(mrna) {
  const m = String(mrna).toUpperCase();
  const start = m.indexOf("AUG");
  if (start < 0) return { start: -1, codons: [], aas: [], stopped: false, end: -1 };
  const codons = [], aas = [];
  let stopped = false, i = start;
  for (; i + 3 <= m.length; i += 3) {
    const c = m.slice(i, i + 3), aa = codonToAA(c);
    codons.push(c);
    if (aa === "Stop") { stopped = true; i += 3; break; }
    aas.push(aa);
  }
  return { start, codons, aas, stopped, end: start + codons.length * 3 };
}
function applyMutation(template, { type, pos, base }) {
  const t = cleanDNA(template);
  if (type === "sub") return t.slice(0, pos) + base + t.slice(pos + 1);
  if (type === "ins") return t.slice(0, pos) + base + t.slice(pos);
  if (type === "del") return t.slice(0, pos) + t.slice(pos + 1);
  return t;
}
// kind: silent | missense | nonsense | frameshift | noncoding
function classifyMutation(template, mut) {
  const t = cleanDNA(template), nt = applyMutation(t, mut);
  const before = translate(transcribe(t)), after = translate(transcribe(nt));
  const res = (kind, note = "") => ({ kind, note, template: nt, before: before.aas, after: after.aas });
  if (before.start < 0) return res("noncoding", "There is no start codon, so no protein is made.");
  const { start, end } = before, pos = mut.pos;
  if (mut.type === "sub") {
    if (pos < start || pos >= end) return res("noncoding", "The change is outside the coding part of the gene.");
    const ci = Math.floor((pos - start) / 3), off = start + ci * 3;
    const oldC = transcribe(t.slice(off, off + 3)), newC = transcribe(nt.slice(off, off + 3));
    const a = codonToAA(oldC), b = codonToAA(newC);
    if (a === b) return res("silent", `${oldC} → ${newC} still codes for ${a}.`);
    if (b === "Stop") return res("nonsense", `${oldC} (${a}) → ${newC} (stop): the protein is cut short.`);
    return res("missense", a === "Stop" ? `${oldC} (stop) → ${newC} (${b}): the stop signal is lost.` : ci === 0 ? `${oldC} → ${newC}: the start codon is lost.` : `${oldC} (${a}) → ${newC} (${b}): one amino acid changes.`);
  }
  // single-base insertion/deletion inside the coding region shifts every later codon
  if (mut.type === "ins" ? pos > start && pos < end : pos >= start && pos < end) return res("frameshift", "Every codon after the change is read in a new frame.");
  return res("noncoding", "The change is outside the coding part of the gene.");
}
// A random gene: a short untranslated lead (no A, so no early AUG), AUG, some codons, a stop.
function randomGene(r, nCodons = 6) {
  const lead = Array.from({ length: r.int(0, 3) }, () => r.pick(["C", "G", "U"])).join("");
  const sense = Object.keys(CODON_TABLE).filter((c) => !isStop(c));
  let m = lead + "AUG";
  for (let i = 0; i < nCodons; i++) m += r.pick(sense);
  m += r.pick(["UAA", "UAG", "UGA"]);
  return templateFromMRNA(m);
}
export const model = { CODON_TABLE, AA_NAME, codonToAA, isStop, complement, transcribe, templateFromMRNA, translate, applyMutation, classifyMutation, randomGene, cleanDNA };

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
.${P} input[type=range]{width:100%;accent-color:var(--accent);min-height:32px}
.${P} input[type=text]{font:inherit;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--text);padding:4px 8px;width:100%;box-sizing:border-box;letter-spacing:.08em;font-family:ui-monospace,monospace}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "dna", P = "sim-dna";
const BASE_COL = { A: "#16a34a", T: "#dc2626", U: "#f97316", C: "#2563eb", G: "#ca8a04" };
const CSS = baseCSS(P) + `
.${P}-strands{display:flex;flex-wrap:wrap;gap:10px 6px;padding:12px;font-family:ui-monospace,monospace}
.${P}-grp{display:grid;grid-auto-rows:26px;gap:3px;padding:4px;border-radius:8px;border:1px dashed transparent}
.${P}-grp.cod{border-color:var(--line)}
.${P}-grp.mut{border-color:var(--accent);border-style:solid}
.${P}-trip{display:flex;gap:2px}
.${P}-b{width:22px;height:26px;border-radius:5px;display:grid;place-items:center;font-weight:700;color:#fff;font-size:.95em}
.${P}-b.e{background:transparent;border:1px dashed var(--line);color:var(--muted)}
.${P}-aa{font:600 .8em system-ui,sans-serif;display:grid;place-items:center;border-radius:6px;background:color-mix(in srgb,var(--accent) 20%,transparent)}
.${P}-aa.stop{background:color-mix(in srgb,#dc2626 30%,transparent)}
.${P}-legend{display:grid;grid-template-columns:auto;grid-auto-rows:26px;gap:3px;padding:4px 0;font:.75em system-ui,sans-serif;color:var(--muted)}
.${P}-legend span{display:flex;align-items:center}
.${P}-msg{padding:0 12px 12px;min-height:1.5em}
.${P}-kind{font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--accent)}
`;

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x27d4eb2f) >>> 0);
  const S = { template: randomGene(rng, 5), built: "", hand: false, mistakes: 0, auto: false, transcribed: false, translated: false, kinds: new Set(), last: null, history: [], mutType: "sub", mutBase: "A", mutPos: 4 };
  const strands = h(`div.${P}-strands`, { "aria-label": "DNA, mRNA and protein" });
  const msg = h(`div.${P}-msg`, { "aria-live": "polite" });
  const tIn = h("input", { type: "text", maxlength: "45", "aria-label": "Template DNA strand (A, T, C, G)", spellcheck: "false", autocomplete: "off" });
  tIn.addEventListener("input", () => { const v = cleanDNA(tIn.value).slice(0, 45); if (v !== tIn.value) tIn.value = v; setTemplate(v, true); });
  const randBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { setTemplate(randomGene(rng, rng.int(4, 8))); changed(); } }, "🎲 Random gene");
  const baseBtns = ["A", "T", "C", "G"].map((b) => h(`button.${P}-btn`, { type: "button", style: `color:${BASE_COL[b]};font-weight:800`, "aria-label": `Add base ${b} to the new strand`, onclick: () => addBase(b) }, b));
  const fillBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.built = complement(S.template); S.auto = true; render(); changed(); } }, "Fill the rest");
  const txBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.transcribed = true; render(); changed(); } }, "Transcribe → mRNA");
  const tlBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.transcribed = true; S.translated = true; render(); changed(); } }, "Translate → protein");
  const typeBtns = [["sub", "Substitute"], ["ins", "Insert"], ["del", "Delete"]].map(([k, l]) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.mutType = k; render(); } }, l));
  const mBaseBtns = ["A", "T", "C", "G"].map((b) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", style: "font-weight:800", onclick: () => { S.mutBase = b; render(); } }, b));
  const posIn = h("input", { type: "range", min: "1", max: "10", value: "4", "aria-label": "Position of the mutation" });
  const posOut = h(`span.${P}-label`);
  posIn.addEventListener("input", () => { S.mutPos = Number(posIn.value) - 1; render(); });
  const applyBtn = h(`button.${P}-btn`, { type: "button", onclick: mutate }, "Apply mutation");
  const undoBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { if (S.history.length) { S.template = S.history.pop(); S.last = null; render(); changed(); } } }, "Undo");
  const result = h("div", { "aria-live": "polite" });
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, strands, msg),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h("label", { class: `${P}-label` }, "Template strand, read 3′ → 5′ (type A, T, C, G)", tIn), h(`div.${P}-row`, { style: "margin-top:6px" }, randBtn)),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "1 · Replication: build the new strand base by base"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...baseBtns, fillBtn)),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "2 · Gene expression"), h(`div.${P}-row`, { style: "margin-top:6px" }, txBtn, tlBtn)),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "3 · Point mutation tool"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...typeBtns),
        h(`div.${P}-row`, { style: "margin-top:6px" }, ...mBaseBtns), h("div", { style: "margin-top:6px" }, posOut, posIn), h(`div.${P}-row`, {}, applyBtn, undoBtn), result)));
  root.append(wrap);
  function setTemplate(t, fromInput) {
    S.template = cleanDNA(t); S.built = ""; S.hand = false; S.auto = false; S.mistakes = 0; S.last = null; S.history = [];
    if (!fromInput) tIn.value = S.template;
    render(); changed();
  }
  function addBase(b) {
    const want = complement(S.template)[S.built.length];
    if (!want) return;
    if (b === want) {
      S.built += b; msg.textContent = S.built.length === S.template.length ? "New strand complete: two identical DNA molecules!" : "";
      if (S.built.length === S.template.length && !S.auto) S.hand = true;
    } else { S.mistakes++; msg.textContent = `${S.template[S.built.length]} pairs with ${want}, not ${b}. (A–T and C–G)`; }
    render(true); changed();
  }
  function mutate() {
    const len = S.template.length;
    if (!len) return;
    const pos = Math.min(S.mutPos, S.mutType === "ins" ? len : len - 1);
    if (S.mutType === "sub" && S.template[pos] === S.mutBase) { result.textContent = "That base is already there; pick a different one."; return; }
    if (S.mutType === "del" && len <= 3) return;
    const res = classifyMutation(S.template, { type: S.mutType, pos, base: S.mutBase });
    S.history.push(S.template); S.template = res.template; S.last = { ...res, pos }; S.kinds.add(res.kind);
    S.built = ""; S.hand = S.hand; S.auto = false; S.transcribed = true; S.translated = true;
    tIn.value = S.template; render(); changed();
  }
  function render(keepMsg) {
    const t = S.template, mrna = transcribe(t), tr = translate(mrna), comp = complement(t);
    if (!keepMsg) msg.textContent = t.length ? (tr.start < 0 && S.translated ? "No AUG start codon in this mRNA, so no protein is made." : "") : "Type a template strand or press Random gene.";
    // groups: lead (before start), codons, trailing
    const cuts = [];
    if (tr.start < 0) { for (let i = 0; i < t.length; i += 3) cuts.push([i, Math.min(t.length, i + 3), false]); }
    else {
      if (tr.start > 0) cuts.push([0, tr.start, false]);
      for (let i = tr.start; i < t.length; i += 3) cuts.push([i, Math.min(t.length, i + 3), i < tr.end && i + 3 <= t.length]);
    }
    const tile = (b, extra = "") => b ? `<span class="${P}-b" style="background:${BASE_COL[b]}"${extra}>${b}</span>` : `<span class="${P}-b e">·</span>`;
    let html = `<div class="${P}-legend" aria-hidden="true"><span>template 3′</span><span>new DNA 5′</span><span>mRNA 5′</span><span>protein</span></div>`;
    for (const [a, b, isCod] of cuts) {
      const seg = (s) => Array.from({ length: b - a }, (_, k) => s[a + k]);
      const mut = S.last && S.last.pos >= a && S.last.pos < b;
      const aa = isCod && S.translated ? codonToAA(mrna.slice(a, b)) : "";
      html += `<div class="${P}-grp${isCod ? " cod" : ""}${mut ? " mut" : ""}">` +
        `<div class="${P}-trip">${seg(t).map((x) => tile(x)).join("")}</div>` +
        `<div class="${P}-trip">${seg(S.built).map((x) => tile(x)).join("")}</div>` +
        `<div class="${P}-trip">${seg(S.transcribed ? mrna : "").map((x) => tile(x)).join("")}</div>` +
        `<div class="${P}-aa${aa === "Stop" ? " stop" : ""}" title="${aa ? AA_NAME[aa] : ""}">${aa || ""}</div></div>`;
    }
    strands.innerHTML = html;
    strands.setAttribute("aria-label", `Template ${t}. New strand ${S.built || "not built"}. ${S.transcribed ? "mRNA " + mrna + "." : ""} ${S.translated ? "Protein " + (tr.aas.join("-") || "none") + "." : ""}`);
    baseBtns.forEach((b) => (b.disabled = S.built.length >= t.length));
    fillBtn.disabled = S.built.length >= t.length;
    typeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(["sub", "ins", "del"][i] === S.mutType)));
    mBaseBtns.forEach((b, i) => { b.setAttribute("aria-pressed", String("ATCG"[i] === S.mutBase)); b.disabled = S.mutType === "del"; });
    posIn.max = String(Math.max(1, t.length + (S.mutType === "ins" ? 1 : 0)));
    if (S.mutPos > Number(posIn.max) - 1) S.mutPos = Number(posIn.max) - 1;
    posIn.value = String(S.mutPos + 1);
    posOut.textContent = `Position ${S.mutPos + 1} of ${t.length}${S.mutType === "ins" ? " (insert before this base)" : t[S.mutPos] ? ` (base ${t[S.mutPos]})` : ""}`;
    applyBtn.disabled = !t.length;
    undoBtn.disabled = !S.history.length;
    result.innerHTML = S.last ? `<div style="margin-top:8px"><span class="${P}-kind">${S.last.kind}</span> <span>${S.last.note}</span></div><div class="${P}-label" style="margin-top:4px">Before: ${S.last.before.join("-") || "none"}<br>After: ${S.last.after.join("-") || "none"}</div>` : "";
  }
  tIn.value = S.template;
  render();
  return {
    destroy() { wrap.remove(); },
    state() {
      const tr = translate(transcribe(S.template));
      return { template: S.template, mrna: transcribe(S.template), protein: tr.aas.slice(), stopped: tr.stopped, built: S.built.length, builtByHand: S.hand,
        transcribed: S.transcribed, translated: S.translated, kinds: [...S.kinds], last: S.last ? S.last.kind : null, mistakes: S.mistakes };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
function quiz(r) {
  const randDNA = (n) => Array.from({ length: n }, () => r.pick(["A", "T", "C", "G"])).join("");
  const makers = [
    () => {
      const s = randDNA(r.int(6, 9)), c = complement(s);
      return { q: `One DNA strand reads **${s}**. Write the base sequence of the complementary strand, base by base.`, a: { kind: "text", accept: [c], spell: true },
        hints: ["A always pairs with T.", "C always pairs with G."], steps: [`Pair each base: ${[...s].map((b) => `${b}→${DNA_PAIR[b]}`).join(", ")}.`, `Complementary strand: ${c}.`], data: { s }, prompt: "strand:" };
    },
    () => {
      const s = randDNA(r.int(6, 9)), m = transcribe(s);
      return { q: `A template DNA strand reads **${s}**. What mRNA sequence is transcribed from it?`, a: { kind: "text", accept: [m], spell: true },
        hints: ["RNA uses U (uracil) instead of T.", "Template A pairs with U in the mRNA; T pairs with A; C with G; G with C."], steps: [`${[...s].map((b) => `${b}→${RNA_FROM_TEMPLATE[b]}`).join(", ")}.`, `mRNA: ${m}.`], data: { s }, prompt: "mRNA:" };
    },
    () => {
      const codons = Object.keys(CODON_TABLE), c = r.pick(codons), aa = codonToAA(c);
      const names = [...new Set(Object.values(CODON_TABLE))];
      const label = (x) => (x === "Stop" ? "Stop (end of protein)" : `${x} (${AA_NAME[x]})`);
      return mc(r, { q: `Using the standard genetic code, which amino acid does the mRNA codon **${c}** code for?`, correct: label(aa), wrongs: r.shuffle(names.filter((x) => x !== aa)).map(label),
        hints: ["Find the first base, then the second, then the third in the codon table.", "UAA, UAG and UGA are stop codons; AUG is the start codon (Met)."], steps: [`${c} → ${label(aa)}.`], data: { codon: c } });
    },
    () => {
      // classify a substitution inside a short gene
      for (let tries = 0; tries < 50; tries++) {
        const t = randomGene(r, 4), tr = translate(transcribe(t));
        const ci = r.int(1, tr.codons.length - 2), pos = tr.start + ci * 3 + r.int(0, 2);
        const base = r.pick(["A", "T", "C", "G"].filter((b) => b !== t[pos]));
        const res = classifyMutation(t, { type: "sub", pos, base });
        if (!["silent", "missense", "nonsense"].includes(res.kind)) continue;
        const oldC = tr.codons[ci], off = tr.start + ci * 3, newC = transcribe(res.template.slice(off, off + 3));
        return mc(r, { q: `A point mutation changes an mRNA codon from **${oldC}** (${codonToAA(oldC)}) to **${newC}**. What kind of mutation is this?`, correct: res.kind,
          wrongs: ["silent", "missense", "nonsense", "frameshift"], hints: ["Look up the new codon in the codon table.", "Silent: same amino acid. Missense: a different amino acid. Nonsense: a stop codon."],
          steps: [`${newC} codes for ${codonToAA(newC)}.`, `So the mutation is ${res.kind}.`], data: { oldC, newC } });
      }
      return mc(r, { q: "A single base is **deleted** from the middle of a gene. What kind of mutation is this?", correct: "frameshift", wrongs: ["silent", "missense", "nonsense"],
        hints: ["Codons are read three bases at a time.", "Removing one base changes how every later base is grouped."], steps: ["Every later codon is read in a new frame: a frameshift."], data: {} });
    },
    () => {
      const n = r.int(5, 40);
      return { q: `An mRNA coding region contains ${n} codons, starting with AUG and ending with one stop codon. How many amino acids are in the protein?`, a: { kind: "num", value: n - 1 },
        hints: ["Every codon except the stop codon adds one amino acid.", "The start codon AUG does code for an amino acid (Met)."], steps: [`${n} codons − 1 stop codon = ${n - 1} amino acids.`], data: { n } };
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "DNA to protein", area: "science", category: "life",
  grades: ["7", "8", "9", "10", "11", "12", "college"], icon: "🧬",
  topics: ["dna", "rna", "replication", "transcription", "translation", "genetic code", "codons", "protein synthesis", "mutations", "genetics"],
  desc: "Copy a DNA strand, transcribe it to mRNA, translate the codons into a protein, then add mutations and see what changes.",
  lesson: `Type a **template strand** or roll a random gene, then work down the panel.

# 1 · Replication
DNA is two strands held together by base pairs: **A pairs with T** and **C pairs with G**. To copy DNA, the strands separate and each one is used as a pattern for a new partner strand. Build the new strand one base at a time. The strands run in opposite directions (3′ → 5′ against 5′ → 3′).

# 2 · Transcription and translation
To use a gene, the cell copies the template strand into **messenger RNA**. RNA has **U (uracil)** where DNA has T, so a template A becomes U in the mRNA. A ribosome then reads the mRNA three bases at a time. Each three-letter **codon** stands for one amino acid. Reading starts at the first **AUG** (methionine) and ends at a stop codon: UAA, UAG or UGA. The table has 64 codons but only 20 amino acids, so most amino acids have several codons.

# 3 · Mutations
A **substitution** swaps one base. It can be **silent** (same amino acid), **missense** (a different amino acid) or **nonsense** (a new stop codon that cuts the protein short). An **insertion** or **deletion** of a single base inside the gene causes a **frameshift**: every codon after it is grouped differently.`,
  mount,
  challenges: [
    { text: "Build the whole new DNA strand **by hand**, base by base.", check: (s) => s.builtByHand, hint: "Press A, T, C or G for each base: A pairs with T, C pairs with G. Don't use Fill the rest." },
    { text: "Transcribe and translate the gene into a protein.", check: (s) => s.translated && s.protein.length > 0, hint: "Press Translate. If nothing appears, make sure the mRNA contains AUG (template TAC)." },
    { text: "Make a **silent** mutation.", check: (s) => s.kinds.includes("silent"), hint: "Change the third base of a codon: many amino acids have several codons that differ only in the last letter." },
    { text: "Make a **nonsense** mutation that cuts the protein short.", check: (s) => s.kinds.includes("nonsense"), hint: "Change one base so a codon becomes UAA, UAG or UGA (template ATT, ATC or ACT)." },
    { text: "Cause a **frameshift**.", check: (s) => s.kinds.includes("frameshift"), hint: "Insert or delete one base somewhere after the start codon." },
  ],
  quiz,
};
