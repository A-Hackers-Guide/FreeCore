// FreeArithmetic simulation: Sentence diagrammer (ELA). Give every word in a sentence its job
// (subject, verb, object, modifier...), check it against an answer key, and watch a classic
// baseline-and-slant sentence diagram fill in. Complements grammar-lab (which builds sentences)
// by taking finished sentences apart. Pure at import time (no DOM) so node tests can import `model`.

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
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
// Roles, in keyboard order (keys 1-9, 0, -, =).
const ROLES = [
  { id: "S", name: "subject", key: "1", col: "#2563eb", tip: "Who or what is the sentence about? Ask: who or what did the action?" },
  { id: "V", name: "verb", key: "2", col: "#dc2626", tip: "What happens, or what links the subject to a describing word? Helping verbs (has, been, is) count as part of the verb." },
  { id: "DO", name: "direct object", key: "3", col: "#7c3aed", tip: "Say the subject and verb, then ask 'what?' or 'whom?'. The answer receives the action." },
  { id: "IO", name: "indirect object", key: "4", col: "#c026d3", tip: "It comes between the verb and the direct object and tells to whom or for whom something is done." },
  { id: "PN", name: "predicate noun", key: "5", col: "#0d9488", tip: "After a linking verb (is, was, became), a noun that renames the subject." },
  { id: "PA", name: "predicate adjective", key: "6", col: "#0891b2", tip: "After a linking verb (is, seems, smells, looked), an adjective that describes the subject." },
  { id: "ART", name: "article", key: "7", col: "#64748b", tip: "Only three words are articles: a, an and the." },
  { id: "ADJ", name: "adjective", key: "8", col: "#d97706", tip: "Describes a noun: which one, what kind, how many, or whose (my, her, our)." },
  { id: "ADV", name: "adverb", key: "9", col: "#16a34a", tip: "Describes a verb, an adjective or another adverb: how, when, where or how much." },
  { id: "P", name: "preposition", key: "0", col: "#db2777", tip: "Starts a phrase that shows where, when or how: in, on, under, at, of, about, during..." },
  { id: "OP", name: "object of preposition", key: "-", col: "#9333ea", tip: "The noun or pronoun that ends a prepositional phrase (in the **yard**)." },
  { id: "CJ", name: "conjunction", key: "=", col: "#475569", tip: "Joins words of the same kind: and, but, or." },
];
const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
const MODS = ["ART", "ADJ", "ADV", "P", "IO"]; // drawn hanging below their head word

// Original sentences. Notation: word/ROLE[/head], head = 0-based index of the word it belongs to.
// Possessives (my, her, our) and words like each are diagrammed as adjectives; helping verbs point
// to their main verb.
const RAW = [
  [1, "Birds/S sing/V"],
  [1, "The/ART/1 puppy/S barked/V"],
  [1, "Leo/S kicked/V the/ART/3 ball/DO/1"],
  [1, "The/ART/2 tiny/ADJ/2 frog/S jumped/V quickly/ADV/3"],
  [2, "My/ADJ/1 sister/S painted/V a/ART/5 bright/ADJ/5 mural/DO/2"],
  [2, "The/ART/1 owl/S hooted/V softly/ADV/2 at/P/2 midnight/OP/4"],
  [2, "Grandma/S is/V a/ART/3 pilot/PN/1"],
  [2, "The/ART/1 soup/S smells/V delicious/PA/2"],
  [3, "Ava/S gave/V her/ADJ/3 brother/IO/1 a/ART/5 sandwich/DO/1"],
  [3, "Cats/S and/CJ/0 dogs/S played/V in/P/3 the/ART/6 yard/OP/4"],
  [3, "The/ART/1 children/S laughed/V and/CJ/2 cheered/V"],
  [3, "We/S planted/V tomatoes/DO/1 and/CJ/2 beans/DO/1"],
  [3, "The/ART/2 old/ADJ/2 map/S was/V very/ADV/5 fragile/PA/3"],
  [4, "A/ART/2 curious/ADJ/2 fox/S crept/V slowly/ADV/3 under/P/3 the/ART/8 wooden/ADJ/8 fence/OP/5"],
  [4, "The/ART/1 coach/S handed/V each/ADJ/4 player/IO/2 a/ART/7 new/ADJ/7 jersey/DO/2"],
  [4, "My/ADJ/1 uncle/S has/V/4 been/V/4 building/V a/ART/6 canoe/DO/4"],
  [4, "The/ART/2 winter/ADJ/2 sky/S looked/V gray/PA/3 and/CJ/4 gloomy/PA/3"],
  [4, "Maria/S and/CJ/0 her/ADJ/3 cousin/S wrote/V a/ART/6 song/DO/4 about/P/6 the/ART/9 ocean/OP/7"],
  [5, "The/ART/2 tired/ADJ/2 hikers/S rested/V in/P/3 a/ART/7 small/ADJ/7 cave/OP/4 during/P/3 the/ART/10 storm/OP/8"],
  [5, "The/ART/1 baker/S sold/V fresh/ADJ/4 bread/DO/2 and/CJ/4 warm/ADJ/7 muffins/DO/2 to/P/2 her/ADJ/10 neighbors/OP/8"],
  [5, "Our/ADJ/1 teacher/S read/V us/IO/2 an/ART/6 exciting/ADJ/6 story/DO/2 after/P/2 lunch/OP/7"],
  [5, "The/ART/2 bright/ADJ/2 stars/S above/P/2 the/ART/5 valley/OP/3 shone/V brilliantly/ADV/6"],
  [5, "My/ADJ/1 friends/S and/CJ/1 I/S hiked/V and/CJ/4 swam/V at/P/6 the/ART/9 lake/OP/7"],
  [5, "The/ART/3 extremely/ADV/2 patient/ADJ/3 turtle/S finally/ADV/5 reached/V the/ART/7 end/DO/5 of/P/7 the/ART/11 long/ADJ/11 path/OP/8"],
  [5, "A/ART/2 gentle/ADJ/2 breeze/S carried/V the/ART/5 scent/DO/3 of/P/5 pine/OP/6 through/P/3 the/ART/11 open/ADJ/11 window/OP/8"],
];
function parseRaw(raw, idx, level) {
  const words = raw.split(" ").map((t) => { const [w, role, hd] = t.split("/"); return { w, role, head: hd == null ? null : Number(hd) }; });
  const text = words.map((x) => x.w).join(" ") + ".";
  return { id: "s" + (idx + 1), level, words, text };
}
const SENTENCES = RAW.map(([lv, raw], i) => parseRaw(raw, i, lv));

function features(sent) {
  const R = sent.words.map((w) => w.role);
  const count = (r) => R.filter((x) => x === r).length;
  const mainV = sent.words.filter((w) => w.role === "V" && w.head == null).length;
  return { prep: count("P") > 0, io: count("IO") > 0, pred: count("PN") + count("PA") > 0,
    compound: count("S") > 1 || mainV > 1 || count("DO") > 1 || count("PA") > 1 || count("PN") > 1, helper: sent.words.some((w) => w.role === "V" && w.head != null) };
}

// Consistency check of an answer key; returns a list of problems (empty = fine).
function validate(sent) {
  const W = sent.words, errs = [];
  const roleAt = (i) => (W[i] ? W[i].role : null);
  if (!W.some((w) => w.role === "S")) errs.push("no subject");
  if (!W.some((w) => w.role === "V" && w.head == null)) errs.push("no main verb");
  W.forEach((w, i) => {
    if (!ROLE[w.role]) { errs.push(`${w.w}: unknown role`); return; }
    if (w.head != null && (w.head < 0 || w.head >= W.length || w.head === i)) { errs.push(`${w.w}: bad head`); return; }
    const hr = w.head == null ? null : roleAt(w.head);
    const need = {
      S: () => w.head == null, ART: () => ["S", "DO", "IO", "OP", "PN"].includes(hr), ADJ: () => ["S", "DO", "IO", "OP", "PN"].includes(hr),
      ADV: () => ["V", "ADJ", "ADV", "PA"].includes(hr), P: () => ["S", "V", "DO", "IO", "OP", "PN", "PA"].includes(hr), OP: () => hr === "P",
      DO: () => hr === "V" && W[w.head].head == null, IO: () => hr === "V" && W[w.head].head == null, PN: () => hr === "V" && W[w.head].head == null,
      PA: () => hr === "V" && W[w.head].head == null, V: () => w.head == null || (hr === "V" && W[w.head].head == null), CJ: () => ["S", "V", "DO", "PN", "PA", "OP"].includes(hr),
    }[w.role];
    if (!need()) errs.push(`${w.w}: ${w.role} cannot belong to ${hr || "nothing"}`);
    if (w.role === "P" && W.filter((x) => x.head === i && x.role === "OP").length !== 1) errs.push(`${w.w}: preposition needs one object`);
  });
  for (const r of ["S", "DO", "PN", "PA"]) {
    const parts = W.map((w, i) => i).filter((i) => W[i].role === r);
    if (parts.length > 1 && !W.some((w) => w.role === "CJ" && parts.includes(w.head))) errs.push(`compound ${r} without conjunction`);
  }
  const mains = W.map((w, i) => i).filter((i) => W[i].role === "V" && W[i].head == null);
  if (mains.length > 1 && !W.some((w) => w.role === "CJ" && mains.includes(w.head))) errs.push("compound verb without conjunction");
  return errs;
}

// Reed–Kellogg style layout as pure drawing primitives. show(i) decides whether word i is written
// (unrevealed words show "?"). Returns { els: [{t:"line"|"text", ...}], box: {x, y, w, h} }.
const CW = 8.4; // approximate character width at font-size 15
const tw = (n) => n * CW;
function layout(sent, show = () => true) {
  const W = sent.words, els = [];
  const idx = W.map((_, i) => i);
  const label = (i) => (show(i) ? W[i].w : "?");
  const kidsOf = (i) => idx.filter((j) => W[j].head === i && MODS.includes(W[j].role));
  const opOf = (p) => idx.find((j) => W[j].head === p && W[j].role === "OP");
  const unit = (i) => (W[i].role === "V" ? idx.filter((j) => j === i || (W[j].role === "V" && W[j].head === i)) : [i]);
  const unitLen = (i) => unit(i).map((j) => W[j].w).join(" ").length;
  const slant = (i) => { const L = Math.max(54, tw(W[i].w.length) + 18); return { dx: L * 0.5, dy: L * 0.866 }; };
  const line = (x1, y1, x2, y2, dash) => els.push({ t: "line", x1, y1, x2, y2, dash: !!dash });
  const text = (x, y, s, opt = {}) => els.push({ t: "text", x, y, s, ...opt });
  function kidW(k) {
    const r = W[k].role;
    if (r === "P") { const o = opOf(k); return slant(k).dx + (o != null ? lineW(o) : 40) + 10; }
    if (r === "IO") return 30 + lineW(k) + 10;
    const s = slant(k);
    return Math.max(34, s.dx + 14, s.dx * 0.55 + kidsOf(k).reduce((a, j) => a + tw(W[j].w.length) + 22, 0));
  }
  function kidD(k) {
    const r = W[k].role;
    if (r === "P") { const o = opOf(k); return slant(k).dy + (o != null ? depth(o) : 0); }
    if (r === "IO") return 52 + depth(k);
    return slant(k).dy + 4;
  }
  function depth(i) { return Math.max(0, ...kidsOf(i).map(kidD)); }
  function lineW(i) { return Math.max(tw(unitLen(i)) + 22, 14 + kidsOf(i).reduce((a, k) => a + kidW(k), 0)); }
  function drawWord(i, x, y, w) {
    line(x, y, x + w, y);
    const u = unit(i);
    text(x + 10, y - 6, u.map(label).join(" "), { word: i, hidden: !u.every(show) });
    let cx = x + 12;
    for (const k of kidsOf(i)) { drawKid(k, cx, y); cx += kidW(k); }
  }
  function drawKid(k, x, y) {
    const r = W[k].role;
    if (r === "IO") { line(x, y, x + 30, y + 52); drawWord(k, x + 30, y + 52, lineW(k)); return; }
    const s = slant(k);
    line(x, y, x + s.dx, y + s.dy);
    text(x, y, label(k), { rot: 60, word: k, hidden: !show(k) });
    if (r === "P") { const o = opOf(k); if (o != null) drawWord(o, x + s.dx, y + s.dy, lineW(o)); return; }
    let f = 0.55, px0 = 0;
    for (const j of kidsOf(k)) {
      const px = Math.max(x + s.dx * f, px0), py = y + s.dy * f, len = tw(W[j].w.length) + 16;
      line(px, py, px + len, py);
      text(px + 6, py - 4, label(j), { word: j, hidden: !show(j), small: true });
      px0 = px + len + 6; f = Math.min(0.95, f + 0.3);
    }
  }
  const conjFor = (parts) => idx.find((j) => W[j].role === "CJ" && parts.includes(W[j].head));
  function drawSlot(parts, x, y) {
    if (parts.length === 1) { const w = lineW(parts[0]); drawWord(parts[0], x, y, w); return w; }
    const cj = conjFor(parts), cjLen = cj != null ? W[cj].w.length : 0;
    const maxW = Math.max(...parts.map(lineW)) + tw(cjLen) + 16;
    let ys = [], yy = 0;
    for (const p of parts) { ys.push(yy); yy += Math.max(58, depth(p) + 34); }
    const off = y - ys[ys.length - 1] / 2;
    ys = ys.map((v) => v + off);
    const x1 = x + 18, x2 = x1 + maxW, x3 = x2 + 18;
    parts.forEach((p, k) => { line(x, y, x1, ys[k]); drawWord(p, x1, ys[k], maxW); line(x2, ys[k], x3, y); });
    if (cj != null) { const xd = x2 - 6; line(xd, ys[0], xd, ys[ys.length - 1], true); text(xd - 4, ys[ys.length - 1] - 6, label(cj), { anchor: "end", word: cj, hidden: !show(cj) }); }
    return x3 - x;
  }
  const subj = idx.filter((i) => W[i].role === "S");
  const verbs = idx.filter((i) => W[i].role === "V" && W[i].head == null);
  const comps = idx.filter((i) => ["DO", "PN", "PA"].includes(W[i].role));
  let x = 0;
  x += drawSlot(subj, x, 0);
  line(x, -24, x, 24);
  x += drawSlot(verbs, x, 0);
  if (comps.length) {
    if (W[comps[0]].role === "DO") line(x, -24, x, 0); else line(x - 11, -24, x, 0);
    x += drawSlot(comps, x, 0);
  }
  // bounding box (slanted text follows its slant line, which is already included)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (a, b) => { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
  for (const e of els) {
    if (e.t === "line") { grow(e.x1, e.y1); grow(e.x2, e.y2); }
    else if (!e.rot) { const L = tw(String(e.s).length); grow(e.anchor === "end" ? e.x - L : e.x, e.y - 15); grow(e.anchor === "end" ? e.x : e.x + L, e.y + 2); }
    else { const L = tw(String(e.s).length) + 10; grow(e.x + 12, e.y - 6); grow(e.x + L * 0.5 + 12, e.y + L * 0.866); }
  }
  const pad = 14;
  return { els, box: { x: Math.floor(x0 - pad), y: Math.floor(y0 - pad), w: Math.ceil(x1 - x0 + 2 * pad), h: Math.ceil(y1 - y0 + 2 * pad) } };
}

// Words describing the diagram so far (for the SVG aria-label).
function describe(sent, revealed) {
  const W = sent.words, parts = [];
  W.forEach((w, i) => {
    if (!revealed[i]) return;
    const nm = ROLE[w.role].name;
    if (w.head != null && revealed[w.head]) parts.push(`${w.w}: ${nm} belonging to ${W[w.head].w}`);
    else parts.push(`${w.w}: ${nm}`);
  });
  const hidden = revealed.filter((x) => !x).length;
  return `Sentence diagram for: ${sent.text} ` + (parts.length ? parts.join("; ") + "." : "No words placed yet.") + (hidden ? ` ${hidden} word${hidden > 1 ? "s" : ""} still hidden.` : " Complete.");
}

function hintFor(sent, i, chosen) {
  const w = sent.words[i], k = ROLE[w.role];
  if (!chosen) return `"${w.w}" needs a role.`;
  if (chosen === w.role) return `"${w.w}" is correct: ${k.name}.`;
  const c = ROLE[chosen];
  if (["ART", "ADJ"].includes(chosen) && ["ART", "ADJ"].includes(w.role)) return `"${w.w}": close! ${k.tip}`;
  if (["DO", "IO", "PN", "OP"].includes(chosen) && ["DO", "IO", "PN", "OP", "S"].includes(w.role)) return `"${w.w}" is a noun or pronoun, but not the ${c.name}. ${k.tip}`;
  return `"${w.w}" is not the ${c.name}. Hint: ${k.tip}`;
}

export const model = {
  ROLES, ROLE, SENTENCES, validate, layout, describe, features, hintFor,
  sentenceById: (id) => SENTENCES.find((s) => s.id === id),
  initialState: () => ({ si: 0, roles: Array(SENTENCES[0].words.length).fill(null), checked: false, results: [], revealed: Array(SENTENCES[0].words.length).fill(false), shown: false, solved: [], checks: 0 }),
  setSentence(S, si) {
    const n = SENTENCES[si].words.length;
    return { ...S, si, roles: Array(n).fill(null), checked: false, results: [], revealed: Array(n).fill(false), shown: false };
  },
  setRole(S, i, role) { const roles = S.roles.slice(); roles[i] = role; return { ...S, roles, checked: false }; },
  clearRoles(S) { return { ...S, roles: S.roles.map(() => null), checked: false, results: [] }; },
  check(S) {
    const sent = SENTENCES[S.si];
    const results = sent.words.map((w, i) => S.roles[i] === w.role);
    const revealed = S.revealed.map((v, i) => v || results[i]);
    const all = results.every(Boolean);
    const solved = all && !S.shown && !S.solved.includes(sent.id) ? [...S.solved, sent.id] : S.solved.slice();
    return { ...S, results, revealed, checked: true, solved, checks: S.checks + 1 };
  },
  reveal(S) { const sent = SENTENCES[S.si]; return { ...S, shown: true, roles: sent.words.map((w) => w.role), revealed: sent.words.map(() => true), checked: true, results: sent.words.map(() => true) }; },
  snapshot(S) {
    const sent = SENTENCES[S.si];
    const feats = { prep: 0, io: 0, pred: 0, compound: 0, helper: 0 };
    for (const id of S.solved) { const f = features(model.sentenceById(id)); for (const k in feats) if (f[k]) feats[k]++; }
    const correct = S.checked ? S.results.filter(Boolean).length : 0;
    return { sentence: sent.id, level: sent.level, text: sent.text, roles: S.roles.slice(), labeled: S.roles.filter(Boolean).length, total: sent.words.length,
      checked: !!S.checked, correct, allCorrect: S.checked && correct === sent.words.length, shown: !!S.shown,
      solved: S.solved.slice(), solvedCount: S.solved.length, solvedMaxLevel: Math.max(0, ...S.solved.map((id) => model.sentenceById(id).level)), feats, checks: S.checks };
  },
};

/* ---------- view ---------- */
const ID = "sentence-diagram";
const CSS = `
.sim-${ID}-wrap{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;color:var(--text);min-width:0}
.sim-${ID}-wrap > *{min-width:0}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row label{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sim-${ID}-sel{min-height:40px;max-width:100%;min-width:0;flex:1 1 12em;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;padding:0 8px;font:inherit}
.sim-${ID}-btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;min-height:42px;cursor:pointer}
.sim-${ID}-btn:hover{border-color:var(--accent)}
.sim-${ID}-btn.primary{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-words{display:flex;flex-wrap:wrap;gap:6px;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px}
.sim-${ID}-word{appearance:none;display:flex;flex-direction:column;align-items:center;gap:2px;min-width:56px;min-height:58px;padding:6px 10px;border-radius:10px;border:2px solid var(--line);border-bottom:6px solid var(--c,var(--line));background:var(--panel);color:var(--text);font:600 1.05em system-ui,sans-serif;cursor:pointer}
.sim-${ID}-word small{font-weight:600;font-size:.68em;color:var(--muted)}
.sim-${ID}-word[aria-pressed=true]{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-word.ok{border-color:#16a34a}.sim-${ID}-word.no{border-color:#dc2626;border-style:dashed}
.sim-${ID}-roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}
.sim-${ID}-role{appearance:none;display:flex;gap:6px;align-items:center;text-align:left;min-height:44px;padding:6px 10px;border-radius:10px;border:1px solid var(--line);border-left:6px solid var(--c);background:var(--panel);color:var(--text);font:inherit;cursor:pointer}
.sim-${ID}-role kbd{font:700 .8em ui-monospace,monospace;border:1px solid var(--line);border-radius:4px;padding:0 4px;color:var(--muted)}
.sim-${ID}-svg{width:100%;height:auto;max-height:420px;background:var(--panel-2);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-svg text{font-family:system-ui,sans-serif;font-size:15px;fill:var(--text)}
.sim-${ID}-svg text.hid{fill:var(--muted)}
.sim-${ID}-svg text.sm{font-size:13px}
.sim-${ID}-fb{margin:0;padding-left:20px;line-height:1.5}
.sim-${ID}-fb .ok{color:#16a34a}.sim-${ID}-fb .no{color:#dc2626}
.sim-${ID}-msg{min-height:1.4em;font-weight:600;color:var(--accent)}
.sim-${ID}-note{font-size:.88em;color:var(--muted);margin:0}
.sim-${ID}-vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
:root[data-form="tv"] .sim-${ID}-btn,:root[data-form="tv"] .sim-${ID}-role{min-height:54px}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let S = model.initialState();
  let sel = 0;
  const changed = (msg) => { render(); if (msg) announce(msg); try { ctx.onChange && ctx.onChange(); } catch (e) { /* host */ } };
  const live = h("div", { class: `sim-${ID}-vh`, "aria-live": "polite", role: "status" });
  const announce = (t) => { live.textContent = ""; live.textContent = t; };

  const pick = h("select", { class: `sim-${ID}-sel`, id: `sim-${ID}-pick`, onchange: (e) => { S = model.setSentence(S, +e.target.value); sel = 0; changed("New sentence: " + SENTENCES[S.si].text); } },
    ...SENTENCES.map((s, i) => h("option", { value: i }, `${i + 1}. ${s.text} (level ${s.level})`)));
  const nextB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { const si = (S.si + 1) % SENTENCES.length; S = model.setSentence(S, si); pick.value = si; sel = 0; changed("New sentence: " + SENTENCES[si].text); } }, "Next sentence ▶");
  const top = h("div", { class: `sim-${ID}-row` }, h("label", { for: `sim-${ID}-pick` }, "Sentence"), pick, nextB);

  const words = h("div", { class: `sim-${ID}-words`, role: "group", "aria-label": "Words of the sentence. Choose a word, then a role." });
  const assign = (role) => {
    const sent = SENTENCES[S.si];
    S = model.setRole(S, sel, role);
    const w = sent.words[sel].w;
    const next = S.roles.findIndex((r, i) => i > sel && !r);
    if (next >= 0) sel = next;
    changed(`${w}: ${ROLE[role].name}`);
    focusWord();
  };
  const focusWord = () => { const b = words.querySelector(`[data-i="${sel}"]`); if (b) b.focus(); };
  words.addEventListener("keydown", (e) => {
    const n = SENTENCES[S.si].words.length;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); sel = (sel + (e.key === "ArrowRight" ? 1 : n - 1)) % n; render(); focusWord(); return; }
    const r = ROLES.find((x) => x.key === e.key);
    if (r && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); assign(r.id); }
  });
  const roleBox = h("div", { class: `sim-${ID}-roles`, role: "group", "aria-label": "Roles" },
    ...ROLES.map((r) => h("button", { type: "button", class: `sim-${ID}-role`, style: `--c:${r.col}`, "aria-label": `${r.name} (key ${r.key})`, onclick: () => assign(r.id) }, h("kbd", {}, r.key), r.name)));

  const checkB = h("button", { type: "button", class: `sim-${ID}-btn primary`, onclick: () => {
    S = model.check(S);
    const st = model.snapshot(S);
    changed(st.allCorrect ? "Every word is right. The diagram is complete!" : `${st.correct} of ${st.total} words are right. Look at the feedback list.`);
  } }, "✔ Check");
  const clearB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.clearRoles(S); sel = 0; changed("Roles cleared."); } }, "Clear roles");
  const showB = h("button", { type: "button", class: `sim-${ID}-btn`, onclick: () => { S = model.reveal(S); changed("Answer shown. This sentence will not count as solved; try another one."); } }, "Show answer");
  const btns = h("div", { class: `sim-${ID}-row` }, checkB, clearB, showB);

  const msg = h("div", { class: `sim-${ID}-msg` });
  const fb = h("ul", { class: `sim-${ID}-fb` });
  const svg = h("svg:svg", { class: `sim-${ID}-svg`, role: "img", viewBox: "0 0 300 120" });
  const solvedOut = h("p", { class: `sim-${ID}-note` });

  root.append(h("div", { class: `sim-${ID}-wrap` }, top,
    h("p", { class: `sim-${ID}-note` }, "Tap a word, then tap its role. Keyboard: Tab to the words, arrow keys to move, number keys 1–9, 0, - and = to give a role."),
    words, roleBox, btns, msg, svg, fb, solvedOut, live));

  function drawSvg() {
    const sent = SENTENCES[S.si];
    const { els, box } = model.layout(sent, (i) => S.revealed[i]);
    svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.w} ${box.h}`);
    svg.setAttribute("aria-label", model.describe(sent, S.revealed));
    svg.replaceChildren(...els.map((e) => {
      if (e.t === "line") return h("svg:line", { x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2, stroke: "currentColor", "stroke-width": 2, "stroke-dasharray": e.dash ? "5 4" : null, "stroke-linecap": "round" });
      const cls = (e.hidden ? "hid" : "") + (e.small ? " sm" : "");
      if (e.rot) return h("svg:text", { transform: `translate(${e.x} ${e.y}) rotate(${e.rot})`, x: 8, y: -5, class: cls || null }, e.s);
      return h("svg:text", { x: e.x, y: e.y, "text-anchor": e.anchor || null, class: cls || null }, e.s);
    }));
  }
  function render() {
    const sent = SENTENCES[S.si];
    words.replaceChildren(...sent.words.map((w, i) => {
      const r = S.roles[i] ? ROLE[S.roles[i]] : null;
      const res = S.checked ? (S.results[i] ? " ok" : " no") : "";
      return h("button", { type: "button", class: `sim-${ID}-word${res}`, "data-i": i, style: r ? `--c:${r.col}` : null, "aria-pressed": String(i === sel), tabindex: i === sel ? 0 : -1,
        "aria-label": `Word ${i + 1}: ${w.w}. Role: ${r ? r.name : "none yet"}${S.checked ? (S.results[i] ? ", correct" : ", not right yet") : ""}`,
        onclick: () => { sel = i; render(); focusWord(); } }, w.w, h("small", {}, r ? r.name : "—"));
    }));
    const st = model.snapshot(S);
    msg.textContent = S.shown ? "Answer shown." : st.allCorrect ? "Perfect! Every word has the right job." : S.checked ? `${st.correct} of ${st.total} right so far.` : `${st.labeled} of ${st.total} words have a role.`;
    fb.replaceChildren(...(S.checked && !S.shown ? sent.words.map((w, i) => h("li", { class: S.results[i] ? "ok" : "no" }, (S.results[i] ? "✓ " : "✗ ") + model.hintFor(sent, i, S.roles[i]))) : []));
    solvedOut.textContent = `Solved sentences: ${st.solvedCount} of ${SENTENCES.length}.`;
    drawSvg();
  }
  render();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(S) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  const W = (s) => s.words;
  // 1. the role of one word
  {
    const s = r.pick(SENTENCES.slice(2)), i = r.int(0, s.words.length - 1), w = s.words[i];
    const right = ROLE[w.role].name;
    const pool = r.shuffle(ROLES.filter((x) => x.id !== w.role).map((x) => x.name));
    out.push(mc(r, `In the sentence "${s.text}", what job does the word **${w.w}** do?`, right, pool,
      ["Find the verb first, then ask who or what does it.", ROLE[w.role].tip],
      [`"${w.w}" is the ${right}${w.head != null ? ` (it belongs to "${s.words[w.head].w}")` : ""}.`], { sentence: s.id, word: i }));
  }
  // 2. the direct object
  {
    const pool = SENTENCES.filter((s) => W(s).filter((w) => w.role === "DO").length === 1);
    const s = r.pick(pool), i = W(s).findIndex((w) => w.role === "DO");
    const wrong = r.shuffle(W(s).filter((w, j) => j !== i && ["S", "V", "IO", "OP", "ADJ"].includes(w.role)).map((w) => w.w));
    const verb = W(s).find((w) => w.role === "V" && w.head == null).w, subj = W(s).find((w) => w.role === "S").w;
    out.push(mc(r, `What is the **direct object** in "${s.text}"?`, W(s)[i].w, wrong,
      ["Say the subject and the verb, then ask \"what?\" or \"whom?\".", `${subj} ${verb} what?`],
      [`${subj} ${verb} ${W(s)[i].w}, so "${W(s)[i].w}" is the direct object.`], { sentence: s.id, word: i }));
  }
  // 3. the simple subject
  {
    const pool = SENTENCES.filter((s) => W(s).filter((w) => w.role === "S").length === 1 && W(s).length >= 4);
    const s = r.pick(pool), i = W(s).findIndex((w) => w.role === "S");
    const wrong = r.shuffle(W(s).filter((w, j) => j !== i && w.role !== "ART").map((w) => w.w));
    out.push(mc(r, `Which word is the **simple subject** of "${s.text}"?`, W(s)[i].w, wrong,
      ["Find the verb, then ask who or what is doing it (or being described).", "The simple subject is one noun or pronoun, without its describing words."],
      [`The simple subject is "${W(s)[i].w}". It goes on the left of the baseline, before the line that crosses it.`], { sentence: s.id, word: i }));
  }
  // 4. indirect object or predicate word
  {
    const kind = r.pick(["IO", "PN", "PA"]);
    const pool = SENTENCES.filter((s) => W(s).filter((w) => w.role === kind).length === 1);
    const s = r.pick(pool), i = W(s).findIndex((w) => w.role === kind);
    const wrong = r.shuffle(W(s).filter((w, j) => j !== i && w.role !== "ART").map((w) => w.w));
    out.push(mc(r, `Which word is the **${ROLE[kind].name}** in "${s.text}"?`, W(s)[i].w, wrong, [ROLE[kind].tip],
      [`"${W(s)[i].w}" is the ${ROLE[kind].name}.`], { sentence: s.id, word: i, role: kind }));
  }
  // 5. diagram conventions
  {
    const facts = [
      ["On a sentence diagram, which mark separates the subject from the verb?", "a vertical line that crosses the baseline", ["a short vertical line that stops at the baseline", "a line slanted back toward the subject", "a dashed line"], "The subject–verb divider is the only line that cuts all the way through the baseline."],
      ["On a sentence diagram, what goes before a direct object?", "a short vertical line that stops at the baseline", ["a vertical line that crosses the baseline", "a line slanted back toward the subject", "a slanted line under the verb"], "A direct object sits on the baseline after a short upright line that does not cross it."],
      ["On a sentence diagram, what goes before a predicate noun or predicate adjective?", "a line slanted back toward the subject", ["a vertical line that crosses the baseline", "a short vertical line that stops at the baseline", "a dashed line"], "The slanted line points back at the subject, because the word renames or describes it."],
      ["Where do adjectives and articles go on a sentence diagram?", "on slanted lines under the noun they describe", ["on the baseline after the verb", "above the baseline", "on a dashed line"], "Modifiers hang on slanted lines below the word they modify."],
      ["How is a compound subject (like *cats and dogs*) drawn?", "on two lines that fork, joined by a dashed line with the conjunction", ["both words squeezed on one line", "one subject above the baseline and one below the verb", "on slanted lines under the verb"], "Each part gets its own line; the dashed line shows the conjunction joining them."],
    ];
    const [q, a, w, why] = r.pick(facts);
    out.push(mc(r, q, a, w, ["Picture the baseline: subject | verb | complement.", "Modifiers hang below; the dividers on the baseline show what kind of word follows."], [why], { fact: q }));
  }
  return out;
}

export default {
  id: ID, title: "Sentence diagrammer", area: "ela", category: "grammar",
  grades: ["4", "5", "6", "7", "8", "9"], icon: "🌳",
  desc: "Give every word of a sentence its job, check it against the key, and watch a baseline-and-slant sentence diagram draw itself.",
  topics: ["sentence diagramming", "diagramming sentences", "subject and predicate", "direct objects", "indirect objects", "predicate nouns", "predicate adjectives", "linking verbs", "helping verbs", "prepositional phrases", "object of the preposition", "adjectives and adverbs", "articles", "compound subjects", "compound predicates", "parts of a sentence"],
  lesson: `# Taking a sentence apart
Every word in a sentence has a **job**. The **subject** is who or what the sentence is about, and the **verb** tells what happens (or links the subject to a describing word). Helping verbs such as *has* and *been* are part of the verb.

A **direct object** receives the action: *Leo kicked* what? *the ball*. An **indirect object** tells to whom or for whom: *Ava gave her brother a sandwich*. After a **linking verb** (is, was, seems, smells, looked), a **predicate noun** renames the subject (*Grandma is a pilot*) and a **predicate adjective** describes it (*The soup smells delicious*).

**Articles** (a, an, the) and **adjectives** describe nouns; words like *my* and *her* that show whose are diagrammed like adjectives. **Adverbs** describe verbs, adjectives or other adverbs. A **preposition** starts a phrase and its **object** ends it: *at* **midnight**. **Conjunctions** (and, but, or) join words of the same kind.

# Reading a diagram
The main line is the **baseline**: subject | verb | complement. A line crossing the baseline splits subject from verb. A short upright line comes before a direct object; a line leaning back toward the subject comes before a predicate noun or adjective. Describing words hang on **slanted lines** below the word they describe; a prepositional phrase hangs on a slant with its object on a short flat line. Compound parts fork onto separate lines joined by a dashed line holding the conjunction.

# What to try
Pick a sentence, tap a word, then tap its role (or use the number keys). Press **Check**: every correct word appears in the diagram, and wrong ones get a hint. The sentences grow harder from level 1 to level 5.`,
  mount,
  challenges: [
    { text: "Diagram one sentence with **every word correct**.", check: (s) => s.solvedCount >= 1, hint: "Start with a level 1 sentence such as *The puppy barked.* Find the verb first, then the subject." },
    { text: "Solve a sentence with a **prepositional phrase**.", check: (s) => s.feats.prep >= 1, hint: "Try *The owl hooted softly at midnight.* The preposition starts the phrase and its object ends it." },
    { text: "Solve a sentence with an **indirect object**.", check: (s) => s.feats.io >= 1, hint: "In *Ava gave her brother a sandwich*, ask: gave a sandwich to whom?" },
    { text: "Solve a sentence with a **predicate noun or predicate adjective**.", check: (s) => s.feats.pred >= 1, hint: "Look for a linking verb: *Grandma is a pilot.* *The soup smells delicious.*" },
    { text: "Solve a sentence with a **compound** part joined by a conjunction.", check: (s) => s.feats.compound >= 1, hint: "*Cats and dogs played in the yard.* has two subjects; mark *and* as the conjunction." },
    { text: "Solve **5 different sentences**, including one at level 4 or 5.", check: (s) => s.solvedCount >= 5 && s.solvedMaxLevel >= 4, hint: "Use Next sentence to move on. Level 4 and 5 sentences have more modifiers to place." },
  ],
  quiz,
};
