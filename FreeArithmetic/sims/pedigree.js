// FreeArithmetic sim: Genetics pedigrees (autosomal dominant, autosomal recessive, X-linked recessive).
// Pure model exported for tests; DOM only inside mount().
import { makeRng } from "../engine/rng.js";

/* ------------------------------------------------------------------ model */
// A genotype is stored as k = number of disease alleles (0..2; males have 0..1 for X-linked genes).
// A pedigree is an array of people { sex: "M"|"F", father, mother (indices or null), gen, affected };
// parents always come before their children in the array.
const MODES = ["AD", "AR", "XR"];
const MODE_NAME = { AD: "Autosomal dominant", AR: "Autosomal recessive", XR: "X-linked recessive" };
const genosFor = (mode, sex) => (mode === "XR" && sex === "M" ? [0, 1] : [0, 1, 2]);
function affectedOf(mode, sex, k) {
  if (mode === "AD") return k >= 1;
  if (mode === "AR") return k === 2;
  return sex === "M" ? k === 1 : k === 2;
}
const gam = (k) => (k === 0 ? [0] : k === 2 ? [1] : [0, 1]); // alleles an autosomal parent can pass on
function childOK(mode, sex, ck, fk, mk) {
  if (mode === "XR") return sex === "M" ? gam(mk).includes(ck) : gam(mk).some((b) => fk + b === ck);
  return gam(fk).some((a) => gam(mk).some((b) => a + b === ck));
}
function genoLabel(mode, sex, k) {
  if (mode === "XR") return sex === "M" ? (k ? "XᵃY" : "XᴬY") : ["XᴬXᴬ", "XᴬXᵃ", "XᵃXᵃ"][k];
  return mode === "AD" ? ["aa", "Aa", "AA"][k] : ["AA", "Aa", "aa"][k];
}
// Backtracking search for one genotype assignment that fits the phenotypes (fixed = { index: k }).
function search(ped, mode, fixed = {}) {
  const n = ped.length, g = new Array(n);
  const opts = ped.map((p, i) => (i in fixed ? [fixed[i]] : genosFor(mode, p.sex)).filter((k) => genosFor(mode, p.sex).includes(k) && affectedOf(mode, p.sex, k) === !!p.affected));
  const rec = (i) => {
    if (i === n) return true;
    const p = ped[i];
    for (const k of opts[i]) {
      if (p.father != null && !childOK(mode, p.sex, k, g[p.father], g[p.mother])) continue;
      g[i] = k;
      if (rec(i + 1)) return true;
    }
    return false;
  };
  return rec(0) ? g.slice() : null;
}
const isConsistent = (ped, mode) => !!search(ped, mode);
const consistentModes = (ped) => MODES.filter((m) => isConsistent(ped, m));
// For each person, every genotype that appears in at least one consistent assignment.
function possibleGenotypes(ped, mode) {
  return ped.map((p, i) => genosFor(mode, p.sex).filter((k) => !!search(ped, mode, { [i]: k })));
}
function checkAssignment(ped, mode, ks) {
  return ped.every((p, i) => {
    const k = ks[i];
    if (!genosFor(mode, p.sex).includes(k) || affectedOf(mode, p.sex, k) !== !!p.affected) return false;
    return p.father == null || childOK(mode, p.sex, k, ks[p.father], ks[p.mother]);
  });
}
// Probability that a child is affected. sex = "M", "F" or null (sex not known: average of both).
function probAffected(mode, fk, mk, sex = null) {
  if (mode === "XR") {
    const son = mk / 2, daughter = fk * (mk / 2);
    return sex === "M" ? son : sex === "F" ? daughter : (son + daughter) / 2;
  }
  const pf = fk / 2, pm = mk / 2;
  return mode === "AD" ? 1 - (1 - pf) * (1 - pm) : pf * pm;
}
// A reason a pattern is ruled out (the classic tell-tale families), or "" if none of those is present.
function ruleOutReason(ped, mode) {
  for (const c of ped) {
    if (c.father == null) continue;
    const f = ped[c.father], m = ped[c.mother];
    if (mode === "AD" && !f.affected && !m.affected && c.affected) return "Two unaffected parents have an affected child, so the allele cannot be dominant.";
    if (mode === "AR" && f.affected && m.affected && !c.affected) return "Two affected parents (both aa) have an unaffected child, which is impossible for a recessive trait.";
    if (mode === "XR" && m.affected && c.sex === "M" && !c.affected) return "An affected mother has an unaffected son. Her son must receive one of her affected X chromosomes.";
    if (mode === "XR" && c.sex === "F" && c.affected && !f.affected) return "An affected daughter has an unaffected father. She needs an affected X from both parents.";
  }
  return "";
}
function oneFamily(mode, r) {
  const ped = [];
  const add = (p) => { ped.push(p); return ped.length - 1; };
  const kid = (fa, mo, gen) => {
    const sex = r.chance() ? "M" : "F", fk = ped[fa].k, mk = ped[mo].k;
    const pick = (k) => r.pick(gam(k));
    const k = mode === "XR" ? (sex === "M" ? pick(mk) : fk + pick(mk)) : pick(fk) + pick(mk);
    return add({ sex, father: fa, mother: mo, gen, k });
  };
  let fk = 0, mk = 0;
  if (mode === "AD") { if (r.chance()) fk = 1; else mk = 1; }
  else if (mode === "AR") [fk, mk] = r.weighted([[3, [1, 1]], [1, [2, 1]], [1, [1, 2]]]);
  else { fk = r.chance(0.25) ? 1 : 0; mk = 1; }
  const F = add({ sex: "M", father: null, mother: null, gen: 1, k: fk }), M = add({ sex: "F", father: null, mother: null, gen: 1, k: mk });
  const nII = r.int(3, 4), kidsII = [];
  for (let i = 0; i < nII; i++) kidsII.push(kid(F, M, 2));
  const married = r.sample(kidsII, 2);
  const couples = [];
  for (const c of kidsII) {
    if (!married.includes(c)) continue;
    const ssex = ped[c].sex === "M" ? "F" : "M";
    let sk = 0;
    if (mode === "AR") sk = r.chance(0.5) ? 1 : 0;
    if (mode === "XR" && ssex === "F") sk = r.chance(0.25) ? 1 : 0;
    const s = add({ sex: ssex, father: null, mother: null, gen: 2, k: sk, spouseOf: c });
    ped[c].spouse = s;
    couples.push(ped[c].sex === "M" ? [c, s] : [s, c]);
  }
  for (const [fa, mo] of couples) { const n = r.int(2, 3); for (let i = 0; i < n; i++) kid(fa, mo, 3); }
  for (const p of ped) { p.affected = affectedOf(mode, p.sex, p.k); p.carrier = !p.affected && p.k === 1 && !(mode === "XR" && p.sex === "M"); }
  return ped;
}
// Generate a family consistent with `mode`, preferring ones that rule out the other patterns.
function generate(mode, r) {
  let best = null, bestScore = -1;
  for (let t = 0; t < 40; t++) {
    const ped = oneFamily(mode, r), aff = ped.filter((p) => p.affected).length;
    if (aff < 2 || aff > ped.length - 2) continue;
    const score = 4 - consistentModes(ped).length + (ped.some((p) => p.gen === 3 && p.affected) ? 0.5 : 0);
    if (score > bestScore) { best = ped; bestScore = score; }
    if (score >= 3.5) break;
  }
  return best || oneFamily(mode, r);
}
export const model = { MODES, MODE_NAME, genosFor, affectedOf, childOK, genoLabel, search, isConsistent, consistentModes, possibleGenotypes, checkAssignment, probAffected, ruleOutReason, generate };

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
.${P}-btn:focus-visible,.${P} input:focus-visible,.${P} [tabindex]:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.${P}-btn[aria-pressed="true"]{background:var(--accent);color:#fff;border-color:var(--accent)}
.${P}-btn:disabled{opacity:.45;cursor:default}
.${P}-label{font-size:.85em;color:var(--muted)}
.${P}-big{font-size:1.25em;font-weight:700}
.${P} svg,.${P} canvas{display:block;width:100%}
`;
function mc(r, { q, correct, wrongs, n = 4, hints, steps, data = {} }) {
  const seen = new Set([correct]), pool = [];
  for (const w of wrongs) if (!seen.has(w)) { seen.add(w); pool.push(w); }
  const opts = r.shuffle([correct, ...r.shuffle(pool).slice(0, n - 1)]);
  return { q, a: { kind: "choice", index: opts.indexOf(correct) }, choices: opts, hints, steps, data: { ...data, correct } };
}

/* ------------------------------------------------------------------- view */
const ID = "pedigree", P = "sim-pedigree";
const CSS = baseCSS(P) + `
.${P}-scroll{overflow-x:auto;padding:8px}
.${P}-svg{min-width:320px}
.${P}-svg .p{cursor:pointer}
.${P}-people{display:flex;flex-wrap:wrap;gap:4px}
.${P}-people .${P}-btn{min-width:76px;font-size:.88em;padding:4px 8px}
.${P}-people .ok{border-color:#16a34a;box-shadow:inset 0 0 0 1px #16a34a}
.${P}-people .bad{border-color:#dc2626;box-shadow:inset 0 0 0 1px #dc2626}
.${P}-msg{margin-top:6px;min-height:1.3em}
.${P}-legend{font-size:.82em;color:var(--muted);padding:0 12px 10px}
`;
const ROMAN = ["", "I", "II", "III"];
function layout(ped) {
  const SL = 64, pos = new Array(ped.length);
  const kidsOf = (a, b) => ped.map((p, i) => i).filter((i) => (ped[i].father === a && ped[i].mother === b) || (ped[i].father === b && ped[i].mother === a));
  const gen2 = ped.map((p, i) => i).filter((i) => ped[i].gen === 2 && ped[i].father != null);
  let cur = 0;
  for (const c of gen2) {
    const s = ped[c].spouse;
    if (s == null) { pos[c] = [cur + 0.5, 2]; cur += 1; continue; }
    const kids = kidsOf(c, s), w = Math.max(2, kids.length) + 0.4, mid = cur + w / 2;
    pos[c] = [mid - 0.5, 2]; pos[s] = [mid + 0.5, 2];
    kids.forEach((k, j) => (pos[k] = [mid - (kids.length - 1) / 2 + j, 3]));
    cur += w;
  }
  const mid = gen2.reduce((a, c) => a + pos[c][0], 0) / gen2.length;
  pos[0] = [mid - 0.5, 1]; pos[1] = [mid + 0.5, 1];
  const width = Math.max(cur, 2);
  const px = pos.map(([x, g]) => [20 + x * SL, 30 + (g - 1) * 110]);
  // labels: generation numeral + position from left
  const labels = new Array(ped.length);
  for (let g = 1; g <= 3; g++) ped.map((p, i) => i).filter((i) => pos[i] && pos[i][1] === g).sort((a, b) => pos[a][0] - pos[b][0]).forEach((i, j) => (labels[i] = `${ROMAN[g]}-${j + 1}`));
  return { px, labels, W: 40 + width * SL, H: 300, kidsOf };
}
function pedSVG(ped, L, { carriers, marks = {}, guess = null, mode = null }) {
  const R = 15;
  let s = "";
  const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--text)" stroke-width="2"/>`;
  const couples = [[0, 1], ...ped.map((p, i) => (p.spouseOf != null ? [p.spouseOf, i] : null)).filter(Boolean)];
  for (const [a, b] of couples) {
    const [xa, ya] = L.px[a], [xb] = L.px[b], kids = L.kidsOf(a, b);
    s += line(Math.min(xa, xb) + R, ya, Math.max(xa, xb) - R, ya);
    if (!kids.length) continue;
    const mx = (xa + xb) / 2, sy = ya + 55, xs = kids.map((k) => L.px[k][0]);
    s += line(mx, ya, mx, sy) + line(Math.min(mx, ...xs), sy, Math.max(mx, ...xs), sy);
    for (const k of kids) s += line(L.px[k][0], sy, L.px[k][0], L.px[k][1] - R);
  }
  ped.forEach((p, i) => {
    const [x, y] = L.px[i], fill = p.affected ? "var(--text)" : "var(--panel)";
    const shape = p.sex === "M" ? `<rect x="${x - R}" y="${y - R}" width="${2 * R}" height="${2 * R}" fill="${fill}" stroke="var(--text)" stroke-width="2"/>` : `<circle cx="${x}" cy="${y}" r="${R}" fill="${fill}" stroke="var(--text)" stroke-width="2"/>`;
    const dot = carriers && p.carrier ? `<circle cx="${x}" cy="${y}" r="5" fill="var(--text)"/>` : "";
    const ring = marks[i] ? `<circle cx="${x}" cy="${y}" r="${R + 6}" fill="none" stroke="${marks[i] === "ok" ? "#16a34a" : "#dc2626"}" stroke-width="2.5"/>` : "";
    const g = guess && guess[i] != null ? `<text x="${x}" y="${y + R + 30}" text-anchor="middle" font-size="12" fill="var(--accent)" font-weight="700">${genoLabel(mode, p.sex, guess[i])}</text>` : "";
    s += `<g class="p" data-i="${i}">${ring}${shape}${dot}<text x="${x}" y="${y + R + 15}" text-anchor="middle" font-size="11" fill="var(--muted)">${L.labels[i]}</text>${g}</g>`;
  });
  return `<svg class="${P}-svg" viewBox="0 0 ${L.W} ${L.H + 40}" style="max-width:${L.W * 1.6}px;margin:auto" aria-hidden="true">${s}</svg>`;
}

function mount(root, ctx = {}) {
  injectCSS(ID, CSS);
  const changed = () => ctx.onChange && ctx.onChange();
  const rng = makeRng((Date.now() ^ 0x165667b1) >>> 0);
  const S = { mode: "AR", mystery: false, ped: null, carriers: true, generated: new Set(), fits: { AD: null, AR: null, XR: null }, solvedThis: false, mysterySolved: 0, genoMode: "AR", guess: [], marks: {}, genoSolved: false, rf: 1, rm: 1, riskMode: "XR", riskFound: false };
  const scroll = h(`div.${P}-scroll`, { role: "img" });
  const legend = h(`div.${P}-legend`, {}, "■ male · ● female · filled = affected · dot = carrier (when shown) · tap a person to cycle a genotype guess");
  const modeBtns = MODES.map((m) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.mode = m; S.mystery = false; newFamily(); } }, MODE_NAME[m]));
  const mysteryBtn = h(`button.${P}-btn`, { type: "button", onclick: () => { S.mode = rng.pick(MODES); S.mystery = true; newFamily(); } }, "🕵️ Mystery family");
  const newBtn = h(`button.${P}-btn`, { type: "button", onclick: () => newFamily() }, "New family");
  const carBtn = h(`button.${P}-btn`, { type: "button", "aria-pressed": "true", onclick: () => { S.carriers = !S.carriers; render(); } }, "Show carriers");
  const fitBtns = MODES.map((m) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.fits[m] = S.fits[m] === true ? false : true; S.fitMsg = ""; render(); } }));
  const fitMsg = h(`div.${P}-msg`, { "aria-live": "polite" });
  const checkFits = h(`button.${P}-btn`, { type: "button", onclick: () => {
    const truth = consistentModes(S.ped), mine = MODES.filter((m) => S.fits[m] === true);
    const ok = truth.length === mine.length && truth.every((m) => mine.includes(m));
    if (ok && S.mystery && !S.solvedThis) { S.solvedThis = true; S.mysterySolved++; }
    S.fitMsg = ok ? `✓ Correct! Fits: ${truth.map((m) => MODE_NAME[m]).join(", ")}.${S.mystery ? ` (It was generated as ${MODE_NAME[S.mode].toLowerCase()}.)` : ""}`
      : "Not quite. " + MODES.map((m) => (truth.includes(m) ? `${MODE_NAME[m]} can fit.` : `${MODE_NAME[m]}: ${ruleOutReason(S.ped, m) || "no set of genotypes works for everyone."}`)).filter((x, i) => (S.fits[MODES[i]] === true) !== truth.includes(MODES[i])).join(" ");
    render(); changed();
  } }, "Check");
  const genoModeBtns = MODES.map((m) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.genoMode = m; S.guess = []; S.marks = {}; render(); } }, m));
  const people = h(`div.${P}-people`);
  const genoMsg = h(`div.${P}-msg`, { "aria-live": "polite" });
  const checkGeno = h(`button.${P}-btn`, { type: "button", onclick: () => {
    const poss = possibleGenotypes(S.ped, S.genoMode), all = S.ped.every((p, i) => S.guess[i] != null);
    S.marks = {};
    S.ped.forEach((p, i) => { if (S.guess[i] != null) S.marks[i] = poss[i].includes(S.guess[i]) ? "ok" : "bad"; });
    const whole = all && checkAssignment(S.ped, S.genoMode, S.guess);
    if (whole) S.genoSolved = true;
    const bad = Object.values(S.marks).filter((v) => v === "bad").length;
    genoMsg.textContent = !isConsistent(S.ped, S.genoMode) ? `${MODE_NAME[S.genoMode]} cannot explain this family at all.` : whole ? "✓ Every genotype works together. Family solved!" : bad ? `${bad} guess${bad > 1 ? "es are" : " is"} impossible (red).` : all ? "Each guess is possible alone, but they don't all fit together. Check parents against children." : "So far so good. Give everyone a genotype.";
    render(); changed();
  } }, "Check genotypes");
  const riskModeBtns = MODES.map((m) => h(`button.${P}-btn`, { type: "button", "aria-pressed": "false", onclick: () => { S.riskMode = m; S.rf = Math.min(S.rf, 1); renderRisk(); } }, m));
  const riskRow = h("div");
  const riskOut = h("div", { "aria-live": "polite", class: `${P}-msg` });
  const wrap = h(`div.${P}`, {},
    h(`div.${P}-stage`, {}, scroll, legend),
    h(`div.${P}-panel`, {},
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Make a family that follows a pattern"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...modeBtns), h(`div.${P}-row`, { style: "margin-top:6px" }, mysteryBtn, newBtn, carBtn)),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Which patterns could explain this family? Tap to mark each one."), h(`div.${P}-row`, { style: "margin-top:6px" }, ...fitBtns, checkFits), fitMsg),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Genotypes: pick a pattern, then tap people to cycle their genotype"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...genoModeBtns), h("div", { style: "margin-top:6px" }, people), h(`div.${P}-row`, { style: "margin-top:6px" }, checkGeno), genoMsg),
      h(`div.${P}-card`, {}, h(`div.${P}-label`, {}, "Risk calculator: chance of an affected child"), h(`div.${P}-row`, { style: "margin-top:6px" }, ...riskModeBtns), riskRow, riskOut)));
  root.append(wrap);
  scroll.addEventListener("click", (e) => { const g = e.target.closest && e.target.closest("g.p"); if (g) cycle(Number(g.dataset.i)); });
  function cycle(i) {
    if (!S.ped[i]) return;
    const opts = genosFor(S.genoMode, S.ped[i].sex), cur = S.guess[i];
    S.guess[i] = cur == null ? opts[0] : opts.indexOf(cur) === opts.length - 1 ? null : opts[opts.indexOf(cur) + 1];
    delete S.marks[i];
    render(); changed();
  }
  function newFamily() {
    S.ped = generate(S.mode, rng);
    if (!S.mystery) S.generated.add(S.mode);
    S.fits = { AD: null, AR: null, XR: null }; S.fitMsg = ""; S.solvedThis = false; S.guess = []; S.marks = {}; genoMsg.textContent = "";
    render(); changed();
  }
  function renderRisk() {
    const m = S.riskMode, xr = m === "XR";
    const pick = (who, sex) => h(`div.${P}-row`, { style: "margin-top:6px", role: "group", "aria-label": who === "rf" ? "Father's genotype" : "Mother's genotype" }, h(`span.${P}-label`, { style: "min-width:4.5em" }, who === "rf" ? "Father" : "Mother"),
      ...genosFor(m, sex).map((k) => h(`button.${P}-btn`, { type: "button", "aria-pressed": String(S[who] === k), onclick: () => { S[who] = k; renderRisk(); changed(); } }, genoLabel(m, sex, k))));
    if (!genosFor(m, "M").includes(S.rf)) S.rf = 1;
    riskModeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(MODES[i] === m)));
    riskRow.replaceChildren(pick("rf", "M"), pick("rm", "F"));
    const pct = (x) => `${Math.round(x * 1000) / 10}%`;
    const son = probAffected(m, S.rf, S.rm, "M"), dau = probAffected(m, S.rf, S.rm, "F"), any = probAffected(m, S.rf, S.rm);
    if (xr && son === 0.5 && dau === 0) S.riskFound = true;
    riskOut.textContent = xr ? `Son: ${pct(son)} · Daughter: ${pct(dau)} · Any child: ${pct(any)}` : `Any child (son or daughter): ${pct(any)}`;
  }
  function render() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(!S.mystery && MODES[i] === S.mode)));
    carBtn.setAttribute("aria-pressed", String(S.carriers && !S.mystery)); carBtn.disabled = S.mystery;
    const L = layout(S.ped);
    scroll.innerHTML = pedSVG(S.ped, L, { carriers: S.carriers && !S.mystery, marks: S.marks, guess: S.guess, mode: S.genoMode });
    const aff = S.ped.filter((p) => p.affected).map((p, i) => L.labels[S.ped.indexOf(p)]);
    scroll.setAttribute("aria-label", `${S.mystery ? "Mystery" : MODE_NAME[S.mode]} family of ${S.ped.length} people over 3 generations. Affected: ${aff.join(", ")}.`);
    fitBtns.forEach((b, i) => { const v = S.fits[MODES[i]]; b.textContent = `${v === true ? "✓" : v === false ? "✗" : "?"} ${MODES[i]}`; b.setAttribute("aria-pressed", String(v === true)); b.setAttribute("aria-label", `${MODE_NAME[MODES[i]]}: ${v === true ? "fits" : v === false ? "does not fit" : "not decided"}`); });
    fitMsg.textContent = S.fitMsg || "";
    genoModeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(MODES[i] === S.genoMode)));
    const order = S.ped.map((p, i) => i).sort((a, b) => (L.labels[a] < L.labels[b] ? -1 : 1));
    people.replaceChildren(...order.map((i) => {
      const p = S.ped[i], g = S.guess[i];
      return h(`button.${P}-btn${S.marks[i] ? "." + S.marks[i] : ""}`, { type: "button", onclick: () => cycle(i), "aria-label": `${L.labels[i]}, ${p.sex === "M" ? "male" : "female"}, ${p.affected ? "affected" : "unaffected"}: ${g == null ? "no guess" : genoLabel(S.genoMode, p.sex, g)}` },
        `${L.labels[i]} ${p.sex === "M" ? "♂" : "♀"}${p.affected ? "●" : ""} ${g == null ? "?" : genoLabel(S.genoMode, p.sex, g)}`);
    }));
  }
  newFamily(); renderRisk();
  return {
    destroy() { wrap.remove(); },
    state() {
      return { mode: S.mode, mystery: S.mystery, generated: [...S.generated], mysterySolved: S.mysterySolved, genoSolved: S.genoSolved, genoMode: S.genoMode,
        people: S.ped.length, consistent: consistentModes(S.ped), riskFound: S.riskFound };
    },
  };
}

/* ------------------------------------------------------------------- quiz */
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const toFrac = (x) => { const n = Math.round(x * 16), g = gcd(n, 16); return { kind: "frac", n: n / g, d: 16 / g }; };
function quiz(r) {
  const makers = [
    () => {
      const c = r.pick([
        { mode: "AR", fk: 1, mk: 1, sex: null, words: "two unaffected carriers (Aa × Aa)" },
        { mode: "AR", fk: 2, mk: 1, sex: null, words: "an affected father (aa) and a carrier mother (Aa)" },
        { mode: "AD", fk: 1, mk: 0, sex: null, words: "an affected heterozygous father (Aa) and an unaffected mother (aa)" },
        { mode: "AD", fk: 1, mk: 1, sex: null, words: "two affected heterozygous parents (Aa × Aa)" },
        { mode: "XR", fk: 0, mk: 1, sex: "M", words: "a carrier mother (XᴬXᵃ) and an unaffected father (XᴬY)" },
        { mode: "XR", fk: 1, mk: 1, sex: "F", words: "a carrier mother (XᴬXᵃ) and an affected father (XᵃY)" },
        { mode: "XR", fk: 0, mk: 2, sex: "M", words: "an affected mother (XᵃXᵃ) and an unaffected father (XᴬY)" },
      ]);
      const p = probAffected(c.mode, c.fk, c.mk, c.sex), a = toFrac(p);
      const who = c.sex === "M" ? "a son" : c.sex === "F" ? "a daughter" : "a child";
      return { q: `For a trait that is **${MODE_NAME[c.mode].toLowerCase()}**, what is the probability that ${who} of ${c.words} is affected?`, a,
        hints: [c.mode === "XR" ? "Sons get their only X from their mother; daughters get one X from each parent." : "Each parent passes on one of their two alleles, each with chance 1/2.", "Draw a Punnett square and count the affected boxes."],
        steps: [`Probability = ${a.n}/${a.d}.`], data: c };
    },
    () => mc(r, { q: "Two **unaffected** parents have an **affected** child. Which inheritance pattern does this rule out (assuming no new mutation)?", correct: MODE_NAME.AD,
      wrongs: [MODE_NAME.AR, MODE_NAME.XR, "None of them"], hints: ["A dominant allele always shows when it is present.", "If neither parent shows the trait, neither carries a dominant disease allele."], steps: ["A child with a dominant trait must have an affected parent, so autosomal dominant is ruled out."], data: {} }),
    () => mc(r, { q: "A trait shows up mostly in males, skips generations, and affected boys usually have unaffected mothers. Which pattern fits best?", correct: MODE_NAME.XR,
      wrongs: [MODE_NAME.AD, MODE_NAME.AR, "Every pattern equally"], hints: ["Males have only one X chromosome.", "Mothers can be carriers without showing the trait."], steps: ["Carrier mothers pass the X with the recessive allele to half their sons: X-linked recessive."], data: {} }),
    () => ({ q: "Two carriers of an autosomal recessive trait (Aa × Aa) have a child who is **unaffected**. What is the probability that this child is a carrier?", a: { kind: "frac", n: 2, d: 3 },
      hints: ["The Punnett square has AA, Aa, Aa, aa.", "We already know the child is not aa, so only 3 boxes remain."], steps: ["Unaffected boxes: AA, Aa, Aa.", "Carriers: 2 of those 3, so 2/3."], data: { fk: 1, mk: 1 } }),
    () => {
      const mode = r.pick(["AD", "AR"]), k = r.int(0, 2);
      const lbl = genoLabel(mode, "F", k), aff = affectedOf(mode, "F", k);
      return mc(r, { q: `For an **${MODE_NAME[mode].toLowerCase()}** trait (${mode === "AD" ? "A = disease allele" : "a = disease allele"}), is a person with genotype **${lbl}** affected?`, correct: aff ? "Yes, affected" : "No, unaffected", wrongs: ["Yes, affected", "No, unaffected"], n: 2,
        hints: [mode === "AD" ? "One dominant allele is enough to show the trait." : "A recessive trait needs two copies of the allele."], steps: [`${lbl}: ${aff ? "affected" : "unaffected"}.`], data: { mode, k } });
    },
  ];
  return r.sample(makers, 4).map((f) => f());
}

export default {
  id: ID, title: "Pedigree detective", area: "science", category: "life",
  grades: ["8", "9", "10", "11", "12", "college"], icon: "👪",
  topics: ["pedigree", "genetics", "inheritance", "heredity", "dominant", "recessive", "sex-linked", "x-linked", "carriers", "genotype"],
  desc: "Read three-generation family trees, decide which inheritance patterns fit, and work out everyone's genotype.",
  lesson: `A **pedigree** is a family tree for one trait. Squares are males, circles are females, a horizontal line joins parents, and their children hang below. A filled shape means the person shows the trait (**affected**); a dot marks a **carrier** who has one copy of a recessive allele but no symptoms.

Press a pattern to make a family that follows it, or try a **Mystery family**. Then decide which patterns could explain it and check.

# Clues to look for
- **Autosomal dominant:** every affected person has an affected parent. Two unaffected parents never have an affected child.
- **Autosomal recessive:** the trait can skip generations; two unaffected carriers can have an affected child (a 1 in 4 chance each time). Two affected parents have only affected children.
- **X-linked recessive:** mostly males are affected, because they have one X chromosome. An affected mother has only affected sons, and an affected daughter must have an affected father.

Some families fit more than one pattern: the evidence just isn't strong enough to tell. A pattern is ruled out only if **no** set of genotypes works for the whole family. Test this in the genotype panel: give everyone a genotype and check whether parents and children agree. The risk calculator shows the chance of an affected child for any pair of parents.`,
  mount,
  challenges: [
    { text: "Make a family for **each** of the three patterns.", check: (s) => ["AD", "AR", "XR"].every((m) => s.generated.includes(m)), hint: "Press each pattern button once." },
    { text: "Solve a **mystery family**: mark exactly the patterns that could fit.", check: (s) => s.mysterySolved >= 1, hint: "Look for the tell-tale clues in the lesson, then mark ✓ or ✗ for each pattern." },
    { text: "Give **everyone** a genotype that works for the whole family.", check: (s) => s.genoSolved, hint: "Start with affected people, whose genotypes are usually certain, then work out their parents and children." },
    { text: "Solve **3** mystery families.", check: (s) => s.mysterySolved >= 3, hint: "Press Mystery family for a new one each time." },
    { text: "In the risk calculator, find parents whose **sons** have a 50% risk but whose **daughters** have none.", check: (s) => s.riskFound, hint: "Use the X-linked pattern with a carrier mother." },
  ],
  quiz,
};
