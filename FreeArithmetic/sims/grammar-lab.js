// FreeArithmetic simulation: Grammar sentence lab (build sentences from part-of-speech tiles; a small
// hand-written grammar checks them, names the sentence type and marks subject/predicate). Pure at import time.
import { makeRng } from "../engine/rng.js";

/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 3)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;user-select:none}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select,${p}inp{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%;box-sizing:border-box}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

const SVGNS = "http://www.w3.org/2000/svg";
// h("div", attrs, ...kids); tag "svg:path" makes an SVG element.
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") { if (svg) e.setAttribute("class", v); else e.className = v; }
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  const K = {
    P, h, nextId,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}
/* ---- end sim kit ---- */

/* =========================== grammar-lab: lexicon =========================== */
// A small hand-written lexicon. pos: det, noun, proper, pron, verb, be, adj, adv, prep, cc, sc, punct.
const LEX = {};
const add = (w, info) => { LEX[w] = info; };
for (const [w, num] of [["the", "any"], ["a", "sg"], ["my", "any"], ["our", "any"], ["his", "any"], ["some", "pl"]]) add(w, { pos: "det", num });
const NOUNS = [["dog", "dogs"], ["cat", "cats"], ["girl", "girls"], ["boy", "boys"], ["teacher", "teachers"], ["bird", "birds"], ["friend", "friends"],
  ["ball", "balls"], ["book", "books"], ["park", "parks"], ["river", "rivers"], ["song", "songs"], ["storm", "storms"], ["tree", "trees"]];
for (const [sg, pl] of NOUNS) { add(sg, { pos: "noun", num: "sg" }); add(pl, { pos: "noun", num: "pl" }); }
for (const n of ["Maya", "Leo"]) add(n, { pos: "proper", num: "sg" });
// person: 1sg, 2, 3sg, pl. case: subj, obj or both.
for (const [w, person, cs] of [["I", "1sg", "subj"], ["you", "2", "both"], ["he", "3sg", "subj"], ["she", "3sg", "subj"], ["it", "3sg", "both"], ["we", "pl", "subj"], ["they", "pl", "subj"],
  ["me", "1sg", "obj"], ["him", "3sg", "obj"], ["her", "3sg", "obj"], ["us", "pl", "obj"], ["them", "pl", "obj"]]) add(w, { pos: "pron", person, cs });
// [base, -s form, past, transitivity]: t = needs an object, i = never takes one, o = optional.
const VERBS = [["run", "runs", "ran", "i"], ["jump", "jumps", "jumped", "i"], ["laugh", "laughs", "laughed", "i"], ["sleep", "sleeps", "slept", "i"],
  ["sing", "sings", "sang", "o"], ["eat", "eats", "ate", "o"], ["play", "plays", "played", "o"], ["watch", "watches", "watched", "o"],
  ["find", "finds", "found", "t"], ["kick", "kicks", "kicked", "t"], ["carry", "carries", "carried", "t"], ["like", "likes", "liked", "t"], ["see", "sees", "saw", "t"]];
for (const [b, s, p, trans] of VERBS) { add(b, { pos: "verb", form: "base", trans, lemma: b }); add(s, { pos: "verb", form: "s", trans, lemma: b }); add(p, { pos: "verb", form: "past", trans, lemma: b }); }
// forms of "be": which persons each fits, and tense
for (const [w, persons, tense] of [["am", ["1sg"], "present"], ["is", ["3sg"], "present"], ["are", ["2", "pl"], "present"], ["was", ["1sg", "3sg"], "past"], ["were", ["2", "pl"], "past"]]) add(w, { pos: "be", persons, tense });
for (const w of ["happy", "tired", "loud", "small", "brave", "old", "green", "sleepy"]) add(w, { pos: "adj" });
for (const [w, time] of [["quickly"], ["loudly"], ["happily"], ["slowly"], ["often"], ["always"], ["today", "now"], ["yesterday", "past"]]) add(w, { pos: "adv", time: time || null });
for (const w of ["in", "on", "under", "near", "with", "behind", "across"]) add(w, { pos: "prep" });
for (const w of ["and", "but", "or", "so", "yet"]) add(w, { pos: "cc" });
for (const w of ["because", "when", "although", "while", "if"]) add(w, { pos: "sc" });
for (const w of [",", ".", "!", "?"]) add(w, { pos: "punct" });

const POS_NAME = { det: "determiner", noun: "noun", proper: "proper noun", pron: "pronoun", verb: "verb", be: "verb (be)", adj: "adjective", adv: "adverb", prep: "preposition", cc: "coordinating conjunction", sc: "subordinating conjunction", punct: "punctuation" };
const info = (w) => LEX[w] || LEX[String(w).toLowerCase()] || null;
const posOf = (w) => (info(w) ? info(w).pos : null);
const SUBJ_FOR = { "1sg": "I", "3sg": "he, she or it", pl: "we or they" };
const OBJ_FOR = { I: "me", he: "him", she: "her", we: "us", they: "them" };

/* =========================== grammar-lab: parser =========================== */
// Recursive-descent parse of a token list against the grammar:
//   Sentence := Clause | Clause "," CC Clause | Clause SC Clause | Clause "," SC Clause | SC Clause "," Clause   then . or !
//   Clause   := NP(subject) VP          VP := adv* Verb [NP(object)] (adv | PP)*   or   adv* be (adj | NP | PP) (adv | PP)*
//   NP       := pronoun | name | det adj* noun | adj* plural-noun          PP := prep NP(object)
function parse(tokens) {
  const T = tokens.map((w) => (w === "I" || (LEX[w] && LEX[w].pos === "proper") ? w : String(w).toLowerCase()));
  const issues = [];
  const res = { ok: false, type: null, clauses: [], issues, endMark: null, adj: 0, adv: 0, pp: 0, cc: null, sc: null, tokens: T.slice() };
  if (!T.length) { issues.push("Add some word tiles."); return res; }
  for (const w of T) if (!info(w)) { issues.push(`"${w}" is not one of the tiles.`); return res; }
  const last = T[T.length - 1];
  let n = T.length;
  if ([".", "!", "?"].includes(last)) { res.endMark = last; n--; }
  else issues.push("End the sentence with a full stop (.) or exclamation mark (!).");
  if (res.endMark === "?") issues.push("This is a statement, not a question: end it with . or !");
  let i = 0;
  const at = (k = 0) => (i + k < n ? T[i + k] : null);
  const P = (k = 0) => (at(k) ? posOf(at(k)) : null);
  const stop = () => i >= n || at() === "," || P() === "cc" || P() === "sc";

  function np(role) {
    const start = i, w = at(), p = P();
    if (!w) return null;
    if (p === "pron") {
      const L = info(w);
      if (role === "subj" && L.cs === "obj") { issues.push(`Use a subject pronoun (${SUBJ_FOR[L.person] || "I"}) instead of "${w}" before the verb.`); }
      if (role === "obj" && L.cs === "subj") { issues.push(`After a verb or preposition use "${OBJ_FOR[w] || "me"}" instead of "${w}".`); }
      i++; return { start, end: i, person: L.person, adj: 0 };
    }
    if (p === "proper") { i++; return { start, end: i, person: "3sg", adj: 0 }; }
    let det = null, adj = 0;
    if (p === "det") { det = info(w); i++; }
    while (P() === "adj") { adj++; i++; }
    if (P() !== "noun") {
      if (det || adj) issues.push(`Add a noun after "${T.slice(start, i).join(" ")}".`);
      i = start; return det || adj ? { start, end: start, bad: true } : null;
    }
    const noun = info(at()), nw = at(); i++;
    if (!det && noun.num === "sg") issues.push(`Put a word like "the" or "a" before "${nw}".`);
    if (det && det.num === "sg" && noun.num === "pl") issues.push(`"${T[start]}" goes with one thing: use "${nw}" with "the" or "some".`);
    if (det && det.num === "pl" && noun.num === "sg") issues.push(`"${T[start]}" goes with more than one: try a plural noun.`);
    return { start, end: i, person: noun.num === "pl" ? "pl" : "3sg", adj };
  }
  function tail(cl) { // (adv | PP)*
    while (!stop()) {
      if (P() === "adv") { cl.adv++; if (info(at()).time) cl.time.push(info(at()).time); i++; continue; }
      if (P() === "prep") {
        const pw = at(); i++;
        const o = np("obj");
        if (!o || o.bad) { if (!o) issues.push(`Finish the prepositional phrase: "${pw}" needs a noun or pronoun after it.`); return; }
        cl.pp++; cl.adj += o.adj; continue;
      }
      issues.push(`"${at()}" does not fit here.`); i++; return;
    }
  }
  function clause() {
    const start = i;
    const cl = { start, subjEnd: start, end: start, person: null, tense: null, adv: 0, pp: 0, adj: 0, time: [], verb: null };
    if (P() === "adv") { /* sentence-opening adverb such as "Yesterday" */ while (P() === "adv") { cl.adv++; if (info(at()).time) cl.time.push(info(at()).time); i++; } }
    const s = np("subj");
    if (!s || s.bad) { if (!s) issues.push("Start each clause with a subject: who or what it is about."); cl.end = i; return cl; }
    cl.subjStart = s.start; cl.subjEnd = s.end; cl.person = s.person; cl.adj += s.adj;
    while (P() === "adv") { cl.adv++; if (info(at()).time) cl.time.push(info(at()).time); i++; }
    const v = at(), V = info(v);
    if (!V || (V.pos !== "verb" && V.pos !== "be")) { issues.push(`Add a verb after "${T.slice(s.start, s.end).join(" ")}": what does it do or what is it?`); cl.end = i; return cl; }
    i++; cl.verb = v;
    const subjText = T.slice(s.start, s.end).join(" ");
    if (V.pos === "be") {
      cl.tense = V.tense;
      if (!V.persons.includes(s.person)) issues.push(`"${subjText}" needs ${s.person === "1sg" ? (V.tense === "past" ? '"was"' : '"am"') : s.person === "3sg" ? (V.tense === "past" ? '"was"' : '"is"') : (V.tense === "past" ? '"were"' : '"are"')}, not "${v}".`);
      while (P() === "adv") { cl.adv++; if (info(at()).time) cl.time.push(info(at()).time); i++; }
      if (P() === "adj") { while (P() === "adj") { cl.adj++; i++; } }
      else if (P() === "prep") { /* handled by tail */ }
      else { const o = np("obj"); if (!o) issues.push(`Say what ${subjText} ${v}: add an adjective, a noun or a prepositional phrase.`); else if (!o.bad) cl.adj += o.adj; }
    } else {
      cl.tense = V.form === "past" ? "past" : "present";
      if (V.form === "s" && s.person !== "3sg") issues.push(`"${v}" goes with he, she, it or one thing; with "${subjText}" use "${V.lemma}".`);
      if (V.form === "base" && s.person === "3sg") issues.push(`With "${subjText}" add -s to the verb: "${LEX[V.lemma] && VERBS.find((x) => x[0] === V.lemma)[1]}".`);
      while (P() === "adv") { cl.adv++; if (info(at()).time) cl.time.push(info(at()).time); i++; }
      const startsNP = ["det", "noun", "proper", "pron"].includes(P()) || (P() === "adj");
      if (startsNP) {
        if (V.trans === "i") { issues.push(`"${v}" does not take an object: you cannot "${V.lemma}" something here.`); np("obj"); }
        else { const o = np("obj"); if (o && !o.bad) cl.adj += o.adj; }
      } else if (V.trans === "t") issues.push(`"${v}" needs an object: say who or what.`);
    }
    tail(cl);
    if (cl.tense === "present" && cl.time.includes("past")) issues.push('"Yesterday" needs a past-tense verb.');
    cl.end = i;
    return cl;
  }
  const lead = P() === "sc" ? at() : null;
  if (lead) { i++; res.sc = lead; }
  const c1 = clause();
  res.clauses.push(c1);
  if (lead) {
    c1.sub = true;
    if (at() === ",") i++;
    else if (i < n) issues.push(`Put a comma after the "${lead}" part, before the main clause.`);
    if (i >= n) issues.push(`A "${lead}" clause cannot stand alone: add a main clause after a comma.`);
    else { const c2 = clause(); res.clauses.push(c2); res.type = "complex"; }
  } else if (i < n) {
    let comma = false;
    if (at() === ",") { comma = true; i++; }
    if (P() === "cc") {
      res.cc = at(); i++;
      if (!comma) issues.push(`Put a comma before "${res.cc}" when it joins two complete sentences.`);
      const c2 = clause(); res.clauses.push(c2); res.type = "compound";
    } else if (P() === "sc") {
      res.sc = at(); i++;
      const c2 = clause(); c2.sub = true; res.clauses.push(c2); res.type = "complex";
    } else if (comma && i < n) {
      issues.push("Two sentences joined by only a comma make a comma splice: add and, but, or, so or yet after the comma.");
      const c2 = clause(); res.clauses.push(c2);
    } else if (comma) issues.push("Remove the comma at the end.");
  } else res.type = "simple";
  if (res.type === null && !issues.length) res.type = "simple";
  if (i < n) issues.push(`"${T.slice(i, n).join(" ")}" is left over: a sentence here can join at most two clauses.`);
  if (T.slice(0, n).filter((w) => w === ",").length > 1) issues.push("Use at most one comma here.");
  for (const c of res.clauses) { res.adj += c.adj; res.adv += c.adv; res.pp += c.pp; }
  res.ok = issues.length === 0 && !!res.type;
  if (!res.ok) res.type = res.type && issues.length === 0 ? res.type : null;
  return res;
}

const GOALS = [
  { id: "simple", name: "Simple sentence", text: "Build a complete **simple sentence**: one subject and one predicate.", check: (p) => p.ok && p.type === "simple" },
  { id: "compound", name: "Compound sentence", text: "Join two complete sentences with a **comma + and, but, or, so or yet**.", check: (p) => p.ok && p.type === "compound" },
  { id: "complex", name: "Complex sentence", text: "Use **because, when, although, while or if** to add a dependent clause.", check: (p) => p.ok && p.type === "complex" },
  { id: "adjective", name: "Add an adjective", text: "Build a sentence with at least one **adjective** (a describing word).", check: (p) => p.ok && p.adj >= 1 },
  { id: "adverb", name: "Add an adverb", text: "Build a sentence with an **adverb** (how, when or how often).", check: (p) => p.ok && p.adv >= 1 },
  { id: "prep", name: "Add a prepositional phrase", text: "Add a **prepositional phrase** such as *under the tree* or *with my friend*.", check: (p) => p.ok && p.pp >= 1 },
  { id: "agree-sg", name: "Agreement: singular", text: "Use a **singular** subject (he, she, it, one thing) with a **present-tense** verb.", check: (p) => p.ok && p.clauses.some((c) => c.person === "3sg" && c.tense === "present") },
  { id: "agree-pl", name: "Agreement: plural", text: "Use a **plural** subject (we, they, more than one) with a **present-tense** verb.", check: (p) => p.ok && p.clauses.some((c) => c.person === "pl" && c.tense === "present") },
  { id: "past", name: "Past tense", text: "Build a sentence where **every verb is in the past tense**.", check: (p) => p.ok && p.clauses.every((c) => c.tense === "past") },
];

/* =========================== grammar-lab: generator (for examples and the quiz) =========================== */
// Sensible objects and places for generated sentences (the parser itself accepts any grammatical choice).
const OBJ_NOUNS = { sing: ["song", "songs"], play: ["song", "ball"], watch: ["bird", "birds", "storm", "river"], find: ["book", "ball", "friend", "dog"],
  kick: ["ball", "balls"], carry: ["book", "books", "ball"], like: ["song", "songs", "book", "books", "dog", "cat"], see: ["bird", "birds", "storm", "tree", "river", "friend"] };
const PLACES = [["in", "park"], ["across", "park"], ["near", "river"], ["across", "river"], ["under", "tree"], ["near", "tree"], ["behind", "tree"]];
function genNP(r, role, wantPerson, opts = {}) {
  const k = r.int(0, 3);
  if (role === "subj" && k === 0) {
    const pool = ["I", "you", "he", "she", "we", "they"].filter((w) => !wantPerson || LEX[w].person === wantPerson);
    if (pool.length) return [r.pick(pool)];
  }
  if (role === "obj" && k === 0 && opts.lemma && ["see", "like", "find", "watch"].includes(opts.lemma)) return [r.pick(["me", "him", "her", "us", "them"])];
  if (role === "subj" && k === 1 && wantPerson !== "pl") return [r.pick(["Maya", "Leo"])];
  const pl = wantPerson ? wantPerson === "pl" : r.chance(0.4);
  let sg, plw;
  if (role === "obj" && opts.lemma && OBJ_NOUNS[opts.lemma]) { const w = r.pick(OBJ_NOUNS[opts.lemma]); [sg, plw] = NOUNS.find((x) => x.includes(w)); }
  else [sg, plw] = r.pick(NOUNS.slice(0, 7));
  const adj = !opts.noAdj && r.chance(0.4) ? [r.pick(role === "obj" ? ["small", "old", "green", "loud"] : ["happy", "tired", "small", "brave", "old", "sleepy"])] : [];
  const det = pl ? r.pick(["the", "my", "our", "some"]) : r.pick(["the", "a", "my", "our"]);
  return [det, ...adj, pl ? plw : sg];
}
function personOf(np) { const w = np[np.length - 1]; const L = info(w); return L.pos === "pron" ? L.person : L.pos === "proper" ? "3sg" : L.num === "pl" ? "pl" : "3sg"; }
function genClause(r, opts = {}) {
  const useBe = r.chance(0.2) && !opts.noBe;
  const s = genNP(r, "subj", opts.person, { noAdj: useBe });
  const person = personOf(s);
  const past = opts.tense ? opts.tense === "past" : r.chance(0.5);
  const out = [...s];
  if (useBe) {
    const be = past ? (["1sg", "3sg"].includes(person) ? "was" : "were") : person === "1sg" ? "am" : person === "3sg" ? "is" : "are";
    out.push(be, r.pick(["happy", "tired", "loud", "brave", "sleepy"]));
    if (opts.adv || r.chance(0.25)) out.push(past ? "yesterday" : "today");
  } else {
    const v = r.pick(opts.intrans ? VERBS.filter((x) => x[3] !== "t") : VERBS);
    out.push(past ? v[2] : person === "3sg" ? v[1] : v[0]);
    if (v[3] === "t" || (v[3] === "o" && OBJ_NOUNS[v[0]] && r.chance(0.5))) out.push(...genNP(r, "obj", null, { lemma: v[0] }));
    if (opts.adv || r.chance(0.25)) out.push(r.pick(past ? ["quickly", "slowly", "happily", "yesterday"] : ["quickly", "slowly", "happily", "often", "today"]));
  }
  if (opts.pp || r.chance(0.25)) { const [pr, n] = r.pick(PLACES); out.push(pr, "the", n); }
  return out;
}
function generate(r, type = "simple", opts = {}) {
  let t;
  opts = { ...opts, tense: opts.tense || (r.chance(0.5) ? "past" : "present") }; // keep both clauses in one tense
  if (type === "compound") t = [...genClause(r, opts), ",", r.pick(["and", "but", "so", "yet", "or"]), ...genClause(r, opts)];
  else if (type === "complex") {
    const sc = r.pick(["because", "when", "although", "while", "if"]);
    t = r.chance(0.5) ? [sc, ...genClause(r, opts), ",", ...genClause(r, opts)] : [...genClause(r, opts), sc, ...genClause(r, opts)];
  } else t = genClause(r, opts);
  return [...t, r.chance(0.8) ? "." : "!"];
}
function exampleFor(r, goalId) {
  const o = { simple: ["simple", {}], compound: ["compound", {}], complex: ["complex", {}], adjective: ["simple", {}], adverb: ["simple", { adv: true }], prep: ["simple", { pp: true }],
    "agree-sg": ["simple", { person: "3sg", tense: "present" }], "agree-pl": ["simple", { person: "pl", tense: "present" }], past: [r.pick(["simple", "compound"]), { tense: "past" }] }[goalId] || ["simple", {}];
  const g = GOALS.find((x) => x.id === goalId) || GOALS[0];
  for (let k = 0; k < 60; k++) { const t = generate(r, o[0], o[1]); if (g.check(parse(t))) return t; }
  return ["the", "happy", "dog", "runs", "quickly", "in", "the", "park", "."];
}
// A fragment (not a complete sentence) of a given kind.
function fragment(r, kind) {
  if (kind === "np") return [...genNP(r, "subj", "3sg").filter((w) => !["he", "she", "I", "you", "we", "they"].includes(w)), "near", "the", "river", "."];
  if (kind === "sub") return [r.pick(["because", "when", "although", "while", "if"]), ...genClause(r), "."];
  if (kind === "vp") { const v = r.pick(VERBS.filter((x) => x[3] !== "t")); return [v[2], r.pick(["quickly", "slowly"]), "across", "the", "park", "."]; }
  return [...genClause(r), ",", ...genClause(r), "."]; // comma splice
}
function display(tokens) {
  const parts = [];
  tokens.forEach((w, k) => {
    let s = w;
    if (k === 0 && s !== "I" && !(LEX[s] && LEX[s].pos === "proper")) s = s.charAt(0).toUpperCase() + s.slice(1);
    if ([",", ".", "!", "?"].includes(w) && parts.length) parts[parts.length - 1] += w; else parts.push(s);
  });
  return parts.join(" ");
}

export const model = {
  LEX, POS_NAME, GOALS, VERBS, NOUNS, posOf, posName: (w) => POS_NAME[posOf(w)] || "unknown", parse, generate, fragment, exampleFor, display,
  tokenize: (s) => String(s).trim().split(/\s+|(?=[.,!?])/).filter(Boolean),
  parseString: (s) => parse(model.tokenize(s)),
  goalMet: (goalId, tokens) => { const g = GOALS.find((x) => x.id === goalId); return !!g && g.check(parse(tokens)); },
  // Every tile in the bank, grouped by part of speech (lower case except I and names).
  BANK: {
    det: ["the", "a", "my", "our", "some"], noun: ["dog", "dogs", "girl", "girls", "teacher", "birds", "friend", "ball", "book", "park", "river", "tree", "storm"],
    proper: ["Maya", "Leo"], pron: ["I", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them"],
    verb: ["run", "runs", "ran", "laugh", "laughs", "laughed", "sing", "sings", "sang", "play", "plays", "played", "kick", "kicks", "kicked", "find", "finds", "found", "carry", "carried", "see", "saw"],
    be: ["am", "is", "are", "was", "were"], adj: ["happy", "tired", "loud", "small", "brave", "old", "green", "sleepy"],
    adv: ["quickly", "loudly", "happily", "slowly", "often", "always", "today", "yesterday"], prep: ["in", "on", "under", "near", "with", "behind", "across"],
    cc: ["and", "but", "or", "so", "yet"], sc: ["because", "when", "although", "while", "if"], punct: [",", ".", "!", "?"],
  },
  initialState: () => ({ goal: "simple", words: [], checked: false, met: [], rich: false, checks: 0, example: false }),
  snapshot(S) {
    const p = parse(S.words);
    return { goal: S.goal, words: S.words.slice(), text: display(S.words), checked: !!S.checked, ok: p.ok, type: p.ok ? p.type : null,
      adj: p.adj, adv: p.adv, pp: p.pp, tenses: p.clauses.map((c) => c.tense), issues: p.issues.slice(),
      goalNow: S.words.length > 0 && model.goalMet(S.goal, S.words), met: S.met.slice(), metCount: S.met.length, rich: !!S.rich, checks: S.checks, example: !!S.example };
  },
  // Press "Check": credit the selected goal (not for a shown example). Pure.
  check(S) {
    const p = parse(S.words);
    const g = GOALS.find((x) => x.id === S.goal);
    const met = S.met.slice();
    if (!S.example && g && g.check(p) && !met.includes(g.id)) met.push(g.id);
    const rich = S.rich || (!S.example && p.ok && p.adj >= 1 && p.adv >= 1 && p.pp >= 1);
    return { ...S, checked: true, met, rich, checks: S.checks + 1 };
  },
};

/* =========================== grammar-lab: sim =========================== */
const ID = "grammar-lab";
const POS_COL = { det: "#8b5cf6", noun: "#2563eb", proper: "#2563eb", pron: "#0891b2", verb: "#dc2626", be: "#dc2626", adj: "#d97706", adv: "#16a34a", prep: "#db2777", cc: "#64748b", sc: "#7c3aed", punct: "#94a3b8" };
const POS_ORDER = ["det", "adj", "noun", "proper", "pron", "verb", "be", "adv", "prep", "cc", "sc", "punct"];

export default {
  id: ID,
  title: "Grammar sentence lab",
  area: "ela",
  category: "grammar",
  grades: ["2", "3", "4", "5", "6", "7", "8"],
  icon: "🧩",
  desc: "Build sentences from colour-coded word tiles to meet goals: simple, compound and complex sentences, phrases, agreement and past tense.",
  topics: ["sentence types", "simple sentences", "compound sentences", "complex sentences", "coordinating conjunctions", "subordinating conjunctions", "subject and predicate", "subject-verb agreement", "parts of speech", "prepositional phrases", "adjectives and adverbs", "past tense", "comma splice", "sentence fragments"],
  lesson: `# Building sentences
A complete sentence needs a **subject** (who or what it is about) and a **predicate** (what the subject does or is, starting with the verb). *The brave girl* | *kicked the ball across the park.*

A **simple sentence** has one subject–predicate pair, called a clause. A **compound sentence** joins two complete sentences with a comma and a **coordinating conjunction**: and, but, or, so, yet (*The storm was loud, but the dog slept.*). Joining them with only a comma is a **comma splice**. A **complex sentence** adds a **dependent clause** that starts with a **subordinating conjunction** such as because, when, although, while or if. That clause cannot stand alone; if it comes first, put a comma after it (*When the bell rang, we ran.*).

The verb must **agree** with the subject: *she runs*, *they run*, *I am*, *the birds are*. Past-tense verbs (*ran*, *was*) work with any subject.

# What to try
Choose a **goal**, then tap tiles to build a sentence (tiles are coloured by part of speech). Tap a tile in your sentence to select it, then move or remove it. Press **Check**: the lab tests your words against its grammar rules, says whether it is a complete sentence and which type, and marks the subject (S) and predicate (P) of each clause. Many different sentences can meet the same goal.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-strip{min-height:60px;background:var(--panel-2);border:2px dashed var(--line);border-radius:12px;padding:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-tile{min-height:42px;min-width:40px;padding:4px 10px;border-radius:10px;border:2px solid var(--line);border-bottom:6px solid var(--c);background:var(--panel);color:var(--text);font:600 1em system-ui,sans-serif;cursor:pointer}
.sim-${ID}-tile[aria-pressed=true]{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-bank{display:flex;flex-direction:column;gap:6px}
.sim-${ID}-grp{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.sim-${ID}-grp > span{font-size:.75em;color:var(--muted);min-width:90px}
.sim-${ID}-grp .sim-${ID}-tile{min-height:36px;padding:2px 8px;font-size:.92em}
.sim-${ID}-parse{display:flex;flex-wrap:wrap;gap:2px 6px;align-items:flex-end;line-height:1.2}
.sim-${ID}-w{display:flex;flex-direction:column;align-items:center;font-weight:600}
.sim-${ID}-w i{font-style:normal;font-size:.7em;color:var(--muted);border-top:3px solid transparent;width:100%;text-align:center;padding-top:2px}
.sim-${ID}-w.s i{border-color:#2563eb}.sim-${ID}-w.p i{border-color:#dc2626}
.sim-${ID}-good{color:#16a34a;font-weight:700}.sim-${ID}-bad{color:#dc2626;font-weight:700}
.sim-${ID}-iss{margin:4px 0 0 18px;padding:0}
.sim-${ID}-goal{font-size:1.02em}
`;
    const K = makeKit(ID, root, ctx, extra);
    let S = model.initialState();
    let sel = -1;
    const rng = makeRng((Math.random() * 4294967296) >>> 0);
    const edit = (fn) => { fn(); S = { ...S, checked: false, example: false }; render(); K.changed(); };

    const goalSel = K.select({ label: "Goal", options: GOALS.map((g) => [g.id, g.name]), value: S.goal, onChange: (v) => { S = { ...S, goal: v, checked: false }; render(); } });
    const goalText = h("div", { class: K.P + "goal", "aria-live": "polite" });
    const strip = h("div", { class: K.P + "strip", role: "group", "aria-label": "Your sentence. Tap a tile to select it." });
    const tileBtn = (w, onClick, extraAttrs = {}) => h("button", Object.assign({ type: "button", class: K.P + "tile", style: `--c:${POS_COL[posOf(w)]}`, "aria-label": `${w}, ${POS_NAME[posOf(w)]}`, onclick: onClick }, extraAttrs), w);
    const bank = h("div", { class: K.P + "bank", role: "group", "aria-label": "Word tiles by part of speech" },
      POS_ORDER.filter((p) => model.BANK[p]).map((p) => h("div", { class: K.P + "grp" }, h("span", { text: POS_NAME[p] }),
        model.BANK[p].map((w) => tileBtn(w, () => edit(() => { const at = sel >= 0 ? sel + 1 : S.words.length; const ws = S.words.slice(); ws.splice(at, 0, w); S = { ...S, words: ws }; if (sel >= 0) sel = at; }))))));
    const leftB = K.button("◀ Move", () => { if (sel > 0) edit(() => { const ws = S.words.slice(); [ws[sel - 1], ws[sel]] = [ws[sel], ws[sel - 1]]; S = { ...S, words: ws }; sel--; }); });
    const rightB = K.button("Move ▶", () => { if (sel >= 0 && sel < S.words.length - 1) edit(() => { const ws = S.words.slice(); [ws[sel + 1], ws[sel]] = [ws[sel], ws[sel + 1]]; S = { ...S, words: ws }; sel++; }); });
    const delB = K.button("Remove", () => { if (sel >= 0) edit(() => { const ws = S.words.slice(); ws.splice(sel, 1); S = { ...S, words: ws }; sel = Math.min(sel, ws.length - 1); }); });
    const undoB = K.button("Undo last", () => { if (S.words.length) edit(() => { S = { ...S, words: S.words.slice(0, -1) }; sel = -1; }); });
    const clearB = K.button("Clear", () => edit(() => { S = { ...S, words: [] }; sel = -1; }));
    const checkB = K.button("Check", () => { S = model.check(S); render(); K.changed(); }, { "aria-pressed": "false" });
    const exB = K.button("Show an example", () => { S = { ...S, words: exampleFor(rng, S.goal), checked: false, example: true }; sel = -1; render(); K.changed(); });
    const result = h("div", { "aria-live": "polite" });
    const out = K.readouts([["met", "Goals met"], ["checks", "Checks"], ["type", "Sentence type"]]);
    const metList = h("div", { class: K.P + "note" });

    function render() {
      const g = GOALS.find((x) => x.id === S.goal);
      goalText.textContent = "Goal: " + g.text.replace(/\*+/g, "");
      strip.replaceChildren(...S.words.map((w, k) => tileBtn(k === 0 ? display([w]) : w, () => { sel = sel === k ? -1 : k; render(); }, { "aria-pressed": String(k === sel) })));
      [leftB, rightB, delB].forEach((b) => { b.disabled = sel < 0; });
      const st = model.snapshot(S);
      out.set("met", `${st.metCount} of ${GOALS.length}`);
      out.set("checks", String(st.checks));
      out.set("type", st.checked ? (st.type || "not a sentence") : "—");
      metList.textContent = st.met.length ? "Met: " + st.met.map((id) => GOALS.find((x) => x.id === id).name).join(", ") + (st.rich ? " · adjective + adverb + phrase ✓" : "") : "No goals met yet.";
      const kids = [];
      if (!S.words.length) kids.push(h("p", { class: K.P + "note", text: "Tap tiles to start. A tile goes after the selected tile, or at the end." }));
      else if (!S.checked) kids.push(h("p", { class: K.P + "note", text: S.example ? "Here is one sentence that meets the goal. Change it, or press Check to see its parts (examples do not earn goals)." : "Press Check when you are ready." }));
      else {
        const p = parse(S.words);
        const lab = new Array(p.tokens.length).fill("");
        for (const c of p.clauses) {
          if (c.subjStart != null) for (let k = c.subjStart; k < c.subjEnd; k++) lab[k] = "s";
          if (c.subjStart != null) for (let k = c.subjEnd; k < c.end; k++) lab[k] = "p";
        }
        if (p.ok) {
          kids.push(h("div", null, h("span", { class: K.P + "good", text: `✓ Complete sentence: ${p.type}.` }), " ",
            p.type === "compound" ? `Two independent clauses joined by ", ${p.cc}".` : p.type === "complex" ? `"${p.sc}" starts the dependent clause.` : "One subject and one predicate."));
          kids.push(h("div", null, g.check(p) ? h("span", { class: K.P + "good", text: S.example ? "This example meets the goal." : "Goal met!" }) : h("span", { class: K.P + "bad", text: "Complete, but it does not meet this goal yet." })));
        } else {
          kids.push(h("div", null, h("span", { class: K.P + "bad", text: "✗ Not a complete, correct sentence yet." })));
          kids.push(h("ul", { class: K.P + "iss" }, p.issues.slice(0, 4).map((t) => h("li", { text: t }))));
        }
        kids.push(h("div", { class: K.P + "parse", "aria-label": "Subject and predicate labels" }, p.tokens.map((w, k) => h("span", { class: `${K.P}w ${lab[k]}` }, h("span", { text: k === 0 ? display([w]) : w }), h("i", { text: lab[k] === "s" ? "S" : lab[k] === "p" ? "P" : " " })))));
        kids.push(h("p", { class: K.P + "note", text: "S = subject (blue), P = predicate (red), one pair per clause." }));
      }
      result.replaceChildren(...kids);
    }

    K.layout(
      [goalText, strip, h("div", { class: K.P + "btns" }, leftB, rightB, delB, undoB, clearB, checkB, exB), result, bank],
      [K.heading("Goal"), goalSel.el, out.el, metList,
        h("p", { class: K.P + "note", text: "Colours: purple determiner, orange adjective, blue noun, teal pronoun, red verb, green adverb, pink preposition, grey and violet conjunctions." })]
    );
    render();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Build and check a **compound sentence**: two complete sentences joined by a comma and and, but, or, so or yet.", check: (s) => s.met.includes("compound"), hint: "Choose the Compound goal. Example shape: *The dog ran, and the girls laughed.*" },
    { text: "Build and check a **complex sentence** with because, when, although, while or if.", check: (s) => s.met.includes("complex"), hint: "Example shape: *When the storm was loud, the birds sang.* If the because/when part comes first, add a comma after it." },
    { text: "Check one correct sentence that has an **adjective**, an **adverb** and a **prepositional phrase**.", check: (s) => s.rich === true, hint: "Try: *The tired dog slept quietly under the tree.* (use the tiles you have)." },
    { text: "Meet the **past tense** goal.", check: (s) => s.met.includes("past"), hint: "Use past forms such as ran, laughed, found, was or were in every clause." },
    { text: "Meet **both agreement goals**: a singular subject and a plural subject with present-tense verbs.", check: (s) => s.met.includes("agree-sg") && s.met.includes("agree-pl"), hint: "*She runs.* and *They run.* The -s goes on the verb when the subject is one person or thing." },
    { text: "Meet **6 different goals**.", check: (s) => s.metCount >= 6, hint: "Switch goals with the menu. The same tiles can make many different correct sentences." },
  ],

  quiz(r) {
    const out = [];
    const uniq = (list) => { const seen = new Set(); return list.filter((x) => (seen.has(x) ? false : (seen.add(x), true))); };
    // 1. identify the compound / complex sentence
    const want = r.pick(["compound", "complex", "simple"]);
    const sents = { simple: display(generate(r, "simple")), compound: display(generate(r, "compound")), complex: display(generate(r, "complex")), frag: display(fragment(r, "sub")) };
    out.push(choiceP(r, { q: `Which of these is a **${want}** sentence?`, correct: sents[want], wrong: uniq(Object.entries(sents).filter(([k]) => k !== want).map(([, v]) => v)),
      hints: ["Compound: two complete sentences joined by a comma + and, but, or, so or yet.", "Complex: one clause starts with because, when, although, while or if."],
      steps: [`"${sents[want]}" is ${want === "simple" ? "one subject and one predicate" : want === "compound" ? "two independent clauses joined by a coordinating conjunction" : "a main clause plus a dependent clause"}, so it is a ${want} sentence.`], data: { want, sentence: sents[want] } }));
    // 2. complete sentence vs fragments
    const good = display(generate(r, r.pick(["simple", "compound"])));
    const frs = uniq([display(fragment(r, "np")), display(fragment(r, "sub")), display(fragment(r, "vp")), display(fragment(r, "splice"))]).filter((x) => x !== good);
    out.push(choiceP(r, { q: "Which group of words is a **complete and correct sentence**?", correct: good, wrong: r.shuffle(frs),
      hints: ["A sentence needs a subject and a verb and must make sense on its own.", "A clause starting with because or when cannot stand alone; two sentences need more than a comma between them."],
      steps: [`"${good}" has a subject and a predicate and is joined correctly.`], data: { good } }));
    // 3. subject-verb agreement
    const useBe = r.chance(0.35);
    const np = genNP(r, "subj"), person = personOf(np);
    let q3, ans, wrong;
    if (useBe) {
      ans = person === "1sg" ? "am" : person === "3sg" ? "is" : "are"; wrong = ["am", "is", "are"].filter((x) => x !== ans);
      q3 = `Choose the verb that agrees: ${display([...np, "[[blank]]", r.pick(["happy", "tired", "brave"]), "today", "."])}`;
    } else {
      const v = r.pick(VERBS.filter((x) => x[3] !== "t"));
      ans = person === "3sg" ? v[1] : v[0]; wrong = [person === "3sg" ? v[0] : v[1]];
      q3 = `Choose the present-tense verb that agrees: ${display([...np, "[[blank]]", r.pick(["often", "today"]), "."])}`;
    }
    out.push(choiceP(r, { q: q3, correct: ans, wrong, hints: ["Is the subject one person or thing (he, she, it, the dog), or more than one (they, the dogs)?", "With I use am; with he, she, it or one thing use is or add -s; with you, we, they or plurals use are or no -s."],
      steps: [`The subject "${np.join(" ")}" is ${person === "3sg" ? "singular (third person)" : person === "pl" ? "plural" : person === "1sg" ? "I" : "you"}, so the verb is "${ans}".`], data: { np: np.join(" "), person, ans } }));
    // 4. complete subject
    const t4 = generate(r, "simple");
    const p4 = parse(t4), c = p4.clauses[0];
    const subj = display(t4.slice(c.subjStart, c.subjEnd)), pred = t4.slice(c.subjEnd, c.end).join(" ");
    const verbOnly = c.verb;
    const sw = uniq([pred, verbOnly, display(t4.slice(c.subjStart, Math.min(c.end, c.subjEnd + 1)))]).filter((x) => x && x !== subj);
    out.push(choiceP(r, { q: `What is the **complete subject** of: "${display(t4)}"`, correct: subj, wrong: sw,
      hints: ["Ask: who or what is the sentence about?", "The complete subject includes words like the and describing words that go with the noun."],
      steps: [`Subject: "${subj}". Predicate: "${pred}".`], data: { subj, pred } }));
    // 5. name the conjunction type
    const t5 = generate(r, "complex"), p5 = parse(t5);
    const others = uniq(t5.filter((w) => ["noun", "verb", "det", "adj", "pron", "proper", "be"].includes(posOf(w)) && w !== p5.sc));
    out.push(choiceP(r, { q: `Which word is the **subordinating conjunction** in: "${display(t5)}"`, correct: p5.sc, wrong: r.sample(others, 3),
      hints: ["It starts the clause that cannot stand alone.", "Common ones: because, when, although, while, if."], steps: [`"${p5.sc}" begins the dependent clause.`], data: { sc: p5.sc } }));
    return out;
  },
};
