// FreeArithmetic simulation: Sentence builder (ELA). Tap word tiles to build a sentence; a small
// original grammar checks capital letter, end punctuation, subject + verb (+ object) and agreement.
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
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- model (pure) ---------- */
// Lexicon. pos: det, noun, proper, pron, verb, adj, adv, punct.
// num: "sg" | "pl"; pron case: "subj" | "obj"; verbs: form "s" (he walks), "base" (they walk), "past";
// trans: "t" needs an object, "i" never takes one, "b" both.
const LEX = {};
const add = (w, info) => { LEX[w] = info; };
["the", "my", "our", "your"].forEach((w) => add(w, { pos: "det", num: "any" }));
["a", "this", "every"].forEach((w) => add(w, { pos: "det", num: "sg" }));
add("an", { pos: "det", num: "sg", an: true });
["these", "two", "many"].forEach((w) => add(w, { pos: "det", num: "pl" }));
const NOUNS = [["dog", "dogs"], ["girl", "girls"], ["robot", "robots"], ["teacher", "teachers"], ["cat", "cats"], ["bird", "birds"],
  ["ball", "balls"], ["kite", "kites"], ["apple", "apples"], ["book", "books"], ["owl", "owls"], ["sandwich", "sandwiches"], ["child", "children"]];
for (const [sg, pl] of NOUNS) { add(sg, { pos: "noun", num: "sg" }); add(pl, { pos: "noun", num: "pl" }); }
["Maya", "Leo", "Grandpa"].forEach((w) => add(w, { pos: "proper", num: "sg" }));
add("I", { pos: "pron", case: "subj", num: "pl", person: 1 }); // "I" takes the base verb form like plurals
add("you", { pos: "pron", case: "both", num: "pl" });
["he", "she"].forEach((w) => add(w, { pos: "pron", case: "subj", num: "sg" }));
add("it", { pos: "pron", case: "both", num: "sg" });
["we", "they"].forEach((w) => add(w, { pos: "pron", case: "subj", num: "pl" }));
["me", "him", "her", "us", "them"].forEach((w) => add(w, { pos: "pron", case: "obj", num: "any" }));
const VERBS = [["kicks", "kick", "kicked", "t"], ["finds", "find", "found", "t"], ["chases", "chase", "chased", "t"], ["throws", "throw", "threw", "t"],
  ["eats", "eat", "ate", "b"], ["sings", "sing", "sang", "b"], ["sleeps", "sleep", "slept", "i"], ["runs", "run", "ran", "i"],
  ["laughs", "laugh", "laughed", "i"], ["jumps", "jump", "jumped", "i"]];
for (const [s, base, past, trans] of VERBS) {
  add(s, { pos: "verb", form: "s", trans, lemma: base });
  add(base, { pos: "verb", form: "base", trans, lemma: base });
  add(past, { pos: "verb", form: "past", trans, lemma: base });
}
["big", "tiny", "happy", "red", "noisy", "sleepy", "old", "orange"].forEach((w) => add(w, { pos: "adj" }));
["quickly", "loudly", "today", "softly"].forEach((w) => add(w, { pos: "adv" }));
[".", "?", "!"].forEach((w) => add(w, { pos: "punct" }));

const POS_NAME = { det: "determiner", noun: "noun", proper: "noun", pron: "pronoun", verb: "verb", adj: "adjective", adv: "adverb", punct: "punctuation" };
const isVowelStart = (w) => /^[aeiou]/i.test(w);
const lower = (w) => (w === "I" || (LEX[w] && LEX[w].pos === "proper") ? w : w.toLowerCase());

function info(tok) { return LEX[tok] || LEX[lower(tok)] || LEX[tok.toLowerCase()] || null; }

// Parse a noun phrase starting at i. role: "subj" | "obj". Returns { end, num, adj, err } or null.
function parseNP(t, i, role) {
  const w = t[i] && info(t[i]);
  if (!w) return null;
  if (w.pos === "pron") {
    if (role === "subj" && w.case === "obj") return { end: i + 1, num: "sg", err: `"${t[i]}" cannot be the subject (try he, she, they...)` };
    if (role === "obj" && w.case === "subj") return { end: i + 1, num: "sg", err: `"${t[i]}" cannot be the object (try him, her, them...)` };
    return { end: i + 1, num: w.num, pron: true, person: w.person };
  }
  if (w.pos === "proper") return { end: i + 1, num: "sg" };
  let j = i, det = null, adj = 0;
  if (w.pos === "det") { det = { w: t[i].toLowerCase(), ...w }; j++; }
  while (t[j] && info(t[j]) && info(t[j]).pos === "adj") { adj++; j++; }
  const n = t[j] && info(t[j]);
  if (!n || n.pos !== "noun") return det || adj ? { end: j, num: "sg", err: "A noun phrase needs a noun after its describing words." } : null;
  if (!det && n.num === "sg") return { end: j + 1, num: "sg", adj, err: `A single "${t[j]}" needs a word like "the" or "a" before it.` };
  if (det && det.num !== "any" && det.num !== n.num) return { end: j + 1, num: n.num, adj, err: `"${det.w}" does not match "${t[j]}" (one vs. many).` };
  if (det && (det.w === "a" || det.w === "an")) {
    const next = t[i + 1];
    if (det.w === "a" && isVowelStart(next)) return { end: j + 1, num: n.num, adj, err: `Use "an" before a vowel sound: "an ${next}".` };
    if (det.w === "an" && !isVowelStart(next)) return { end: j + 1, num: n.num, adj, err: `Use "a" before a consonant sound: "a ${next}".` };
  }
  return { end: j + 1, num: n.num, adj };
}

export const model = {
  LEX, POS_NAME,
  posOf(tok) { const w = info(tok); return w ? w.pos : null; },
  posName(tok) { const p = model.posOf(tok); return p ? POS_NAME[p] : "unknown"; },
  tokenize: (s) => s.trim().split(/\s+|(?=[.?!])/).filter(Boolean),
  // Full check of a token list. Returns { ok, capital, endMark, grammar, pattern, issues, subjNum, adjectives }.
  check(tokens) {
    const t = tokens.slice(), issues = [];
    const res = { ok: false, capital: false, endMark: false, grammar: false, pattern: null, issues, subjNum: null, adjectives: 0, end: null };
    if (!t.length) { issues.push("Add some words."); return res; }
    res.capital = /^[A-Z]/.test(t[0]);
    if (!res.capital) issues.push("Start with a capital letter.");
    const last = t[t.length - 1];
    res.endMark = [".", "?", "!"].includes(last);
    if (res.endMark) res.end = last;
    else issues.push("End with a full stop, question mark or exclamation mark.");
    const words = res.endMark ? t.slice(0, -1) : t;
    if (words.some((w) => info(w) && info(w).pos === "punct")) issues.push("Punctuation marks go only at the end.");
    for (let k = 1; k < words.length; k++) {
      const w = words[k];
      if (/^[A-Z]/.test(w) && w !== "I" && !(LEX[w] && LEX[w].pos === "proper")) issues.push(`"${w}" should not have a capital letter here.`);
      if (/^[a-z]/.test(w) && LEX[w[0].toUpperCase() + w.slice(1)] && LEX[w[0].toUpperCase() + w.slice(1)].pos === "proper") issues.push(`Names like "${w}" always start with a capital.`);
    }
    if (words.includes("i")) issues.push('The word "I" is always a capital.');
    // grammar: Subject NP, (adv), verb, (object NP), (adv)*
    let gram = words.length > 0 && !words.some((w) => !info(w) && w !== "i");
    if (words.some((w) => !info(w))) issues.push("Use only the word tiles.");
    let i = 0;
    const subj = gram ? parseNP(words.map((w, k) => (k === 0 && w !== "I" && !(LEX[w] && LEX[w].pos === "proper") ? w.toLowerCase() : w)), 0, "subj") : null;
    const W = words.map((w, k) => (k === 0 && w !== "I" && !(LEX[w] && LEX[w].pos === "proper") ? w.toLowerCase() : w));
    if (gram && !subj) { gram = false; issues.push("Start with a subject: who or what the sentence is about."); }
    if (subj) {
      res.adjectives += subj.adj || 0;
      if (subj.err) { gram = false; issues.push(subj.err); }
      res.subjNum = subj.num; i = subj.end;
      while (W[i] && info(W[i]).pos === "adv") i++;
      const v = W[i] && info(W[i]);
      if (!v || v.pos !== "verb") { gram = false; issues.push("Add a verb: what the subject does."); }
      else {
        if (v.form === "s" && subj.num !== "sg") { gram = false; issues.push(`"${W[i]}" goes with one person or thing; with "${W.slice(0, subj.end).join(" ")}" use "${v.lemma}".`); }
        if (v.form === "base" && subj.num === "sg") { gram = false; issues.push(`With "${W.slice(0, subj.end).join(" ")}" the verb needs an -s form, not "${W[i]}".`); }
        i++;
        let obj = null;
        if (W[i] && info(W[i]).pos !== "adv") {
          obj = parseNP(W, i, "obj");
          if (!obj) { gram = false; issues.push(`"${W[i]}" does not fit after the verb.`); }
          else {
            res.adjectives += obj.adj || 0;
            if (obj.err) { gram = false; issues.push(obj.err); }
            if (v.trans === "i") { gram = false; issues.push(`"${W[i - 1]}" does not take an object (you cannot "${v.lemma}" something).`); }
            i = obj.end;
          }
        } else if (v.trans === "t") { gram = false; issues.push(`"${W[i - 1]}" needs an object: say what is being ${v.lemma === "throw" ? "thrown" : "acted on"}.`); }
        while (W[i] && info(W[i]) && info(W[i]).pos === "adv") i++;
        if (gram && i < W.length) { gram = false; issues.push(`"${W[i]}" is left over at the end.`); }
        if (gram) res.pattern = obj ? "subject + verb + object" : "subject + verb";
      }
    }
    res.grammar = gram;
    res.ok = res.capital && res.endMark && gram && issues.length === 0;
    return res;
  },
  checkString(s) { return model.check(model.tokenize(s)); },
  isCorrect(s) { return model.checkString(s).ok; },
  // Word bank shown as tiles (all lower case; the learner capitalises).
  BANK: ["the", "a", "an", "my", "these", "two", "dog", "dogs", "girl", "children", "owl", "apple", "ball", "kite", "Maya", "I", "he", "they", "her", "them",
    "kicks", "kick", "chased", "eats", "eat", "sleeps", "sleep", "laughed", "finds", "big", "happy", "tiny", "red", "quickly", "today", ".", "?", "!"],
  // Build a random correct sentence (as a token list).
  randomSentence(r, wantObj = r.chance(0.5)) {
    const np = (role) => {
      if (role === "subj" && r.chance(0.25)) return [r.pick(["he", "she", "they", "we", "Maya", "Leo"])];
      const pl = r.chance(0.4), [sg, plw] = r.pick(NOUNS);
      const adj = r.chance(0.5) ? [r.pick(["big", "tiny", "happy", "noisy", "sleepy", "old"])] : [];
      const det = pl ? r.pick(["the", "my", "these", "two"]) : r.pick(["the", "my", "this"]);
      return [det, ...adj, pl ? plw : sg];
    };
    const s = np("subj");
    const sn = info(s[s.length - 1]).num;
    const pool = VERBS.filter((v) => (wantObj ? v[3] !== "i" : v[3] !== "t"));
    const v = r.pick(pool), form = r.pick(["agree", "past"]);
    const verb = form === "past" ? v[2] : sn === "sg" ? v[0] : v[1];
    const out = [...s, verb];
    if (wantObj) out.push(...np("obj"));
    if (r.chance(0.3)) out.push(r.pick(["today", "quickly"]));
    out[0] = out[0] === "I" || info(out[0]).pos === "proper" ? out[0] : out[0][0].toUpperCase() + out[0].slice(1);
    out.push(r.pick([".", ".", "!"]));
    return out;
  },
  join(tokens) { return tokens.join(" ").replace(/ ([.?!])/g, "$1"); },
  initialState() { return model.describe({ words: [], colour: true }); },
  describe(s) {
    const c = model.check(s.words);
    return { words: s.words.slice(), colour: !!s.colour, text: model.join(s.words), ok: c.ok, capital: c.capital, endMark: c.endMark, end: c.end,
      grammar: c.grammar, pattern: c.pattern, issues: c.issues.slice(), subjNum: c.subjNum, adjectives: c.adjectives };
  },
};

/* ---------- view ---------- */
const ID = "sentence-builder";
const POS_COL = { det: "#8b5cf6", noun: "#3b82f6", proper: "#3b82f6", pron: "#06b6d4", verb: "#ef4444", adj: "#f59e0b", adv: "#10b981", punct: "#64748b" };
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-strip{min-height:64px;background:var(--panel);border:2px dashed var(--line);border-radius:12px;padding:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-strip:empty::before{content:"Tap word tiles below to build a sentence.";color:var(--muted)}
.sim-${ID}-tile{min-height:44px;min-width:44px;padding:4px 12px;border-radius:10px;border:2px solid var(--line);background:var(--panel);color:var(--text);font:600 1.05em system-ui,sans-serif;cursor:pointer;touch-action:none}
.sim-${ID}-tile.c{border-bottom-width:6px}
.sim-${ID}-tile[aria-pressed="true"]{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-tile.drag{opacity:.5}
.sim-${ID}-bank{background:var(--panel-2);border-radius:12px;padding:10px;display:flex;flex-wrap:wrap;gap:6px}
.sim-${ID}-key{display:flex;flex-wrap:wrap;gap:10px;font-size:.9em;color:var(--muted)}
.sim-${ID}-key span::before{content:"";display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;background:var(--c);vertical-align:-1px}
.sim-${ID}-read{background:var(--panel-2);border-radius:12px;padding:10px;line-height:1.6}
.sim-${ID}-read .good{color:#16a34a;font-weight:700}
.sim-${ID}-read .bad{color:#dc2626;font-weight:700}
.sim-${ID}-read ul{margin:4px 0 0 18px;padding:0}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = { words: [], colour: true }, sel = -1;
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); };
  const strip = h("div", { class: `sim-${ID}-strip`, role: "list", "aria-label": "Your sentence" });
  const bank = h("div", { class: `sim-${ID}-bank`, role: "group", "aria-label": "Word tiles" });
  const read = h("div", { class: `sim-${ID}-read`, "aria-live": "polite" });
  const btn = (label, fn, aria) => h("button", { class: "btn sm", type: "button", onclick: fn, "aria-label": aria || label }, label);
  const move = (by) => { if (sel < 0) return; const j = sel + by; if (j < 0 || j >= s.words.length) return; [s.words[sel], s.words[j]] = [s.words[j], s.words[sel]]; sel = j; changed(); };
  const ctrl = h("div", { class: `sim-${ID}-row` },
    btn("◀ Move left", () => move(-1)), btn("Move right ▶", () => move(1)),
    btn("Aa Capital", () => { if (sel < 0) return; const w = s.words[sel]; s.words[sel] = /^[A-Z]/.test(w) && w !== "I" ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1); changed(); }, "Toggle capital letter on the selected word"),
    btn("✕ Remove", () => { if (sel < 0) return; s.words.splice(sel, 1); sel = Math.min(sel, s.words.length - 1); changed(); }),
    btn("Clear", () => { s.words = []; sel = -1; changed(); }),
    btn("Colour parts of speech", () => { s.colour = !s.colour; changed(); }),
    btn("Read aloud", () => { if (ctx.say && s.words.length) ctx.say(model.join(s.words), "en-US"); }),
    btn("Example", () => { s.words = ["The", "happy", "dog", "chased", "a", "red", "ball", "!"]; sel = -1; changed(); }, "Load an example sentence"));
  const key = h("div", { class: `sim-${ID}-key` }, ...["noun", "pron", "verb", "adj", "adv", "det"].map((p) => h("span", { style: `--c:${POS_COL[p]}` }, POS_NAME[p])));
  root.append(h("div", { class: `sim-${ID}-wrap` }, strip, ctrl, bank, key, read));

  // drag to reorder (pointer); buttons above are the alternative
  let drag = null;
  const onMove = (e) => {
    if (!drag) return;
    const tiles = [...strip.children];
    const over = tiles.findIndex((t) => { const b = t.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; });
    if (over >= 0 && over !== drag.i) { const [w] = s.words.splice(drag.i, 1); s.words.splice(over, 0, w); drag.i = over; sel = over; drag.moved = true; draw(); }
  };
  const onUp = () => { if (drag && drag.moved) ctx.onChange && ctx.onChange(); drag = null; draw(); };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);

  const tile = (w, attrs) => {
    const p = model.posOf(w);
    return h("button", { type: "button", class: `sim-${ID}-tile${s.colour ? " c" : ""}`, style: s.colour && p ? `border-color:${POS_COL[p]};color:${POS_COL[p]}` : "",
      title: p ? POS_NAME[p] : "", ...attrs }, w);
  };
  function draw() {
    strip.replaceChildren(...s.words.map((w, i) => {
      const t = tile(w, { role: "listitem", "aria-pressed": String(i === sel), "aria-label": `${w}, ${model.posName(w)}, position ${i + 1}`, onclick: () => { sel = sel === i ? -1 : i; draw(); } });
      t.addEventListener("pointerdown", (e) => { if (e.button === 0) drag = { i, moved: false }; });
      if (drag && drag.i === i) t.classList.add("drag");
      return t;
    }));
    bank.replaceChildren(...model.BANK.map((w) => tile(w, { "aria-label": `Add ${w}`, onclick: () => { if (s.words.length < 14) { s.words.splice(sel >= 0 ? sel + 1 : s.words.length, 0, w); if (sel >= 0) sel++; changed(); } } })));
    const st = model.describe(s);
    read.replaceChildren(
      h("div", {}, st.words.length ? `"${st.text}"` : ""),
      h("div", {}, h("span", { class: st.ok ? "good" : "bad" }, st.ok ? "✔ A complete, correct sentence!" : st.words.length ? "Not quite yet." : ""), st.pattern ? `  Pattern: ${st.pattern}.` : ""),
      h("div", {}, `Capital letter: ${st.capital ? "✔" : "✘"}   End mark: ${st.endMark ? "✔" : "✘"}   Subject + verb: ${st.grammar ? "✔" : "✘"}`),
      st.issues.length && st.words.length ? h("ul", {}, ...st.issues.slice(0, 4).map((x) => h("li", {}, x))) : "",
    );
  }
  draw();
  return {
    destroy() { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); root.replaceChildren(); },
    state: () => model.describe(s),
  };
}

/* ---------- quiz ---------- */
function breakSentence(r, toks, kind) {
  const t = toks.slice();
  if (kind === "lower") t[0] = t[0] === "I" ? "i" : t[0].toLowerCase();
  else if (kind === "nopunct") t.pop();
  else if (kind === "agree") {
    const vi = t.findIndex((w) => model.posOf(w) === "verb");
    const v = info(t[vi]);
    const forms = VERBS.find((x) => x[1] === v.lemma);
    t[vi] = v.form === "s" ? forms[1] : v.form === "base" ? forms[0] : (model.check(t.slice(0, vi).concat([forms[0]])).subjNum === "sg" ? forms[1] : forms[0]);
  } else if (kind === "noverb") t.splice(t.findIndex((w) => model.posOf(w) === "verb"), 1);
  return t;
}
function quiz(r) {
  const out = [];
  // 1 which sentence is correct
  {
    const good = model.randomSentence(r);
    const wrongs = ["lower", "nopunct", "agree", "noverb"].map((k) => model.join(breakSentence(r, good, k))).filter((x) => !model.isCorrect(x));
    out.push(mc(r, "Which sentence is written correctly?", model.join(good), wrongs,
      ["Check each one for a capital letter at the start and a mark at the end.", "Then check that the verb matches the subject (one dog **runs**, two dogs **run**)."],
      [`"${model.join(good)}" has a capital, an end mark, a subject and a verb that agrees with it.`], { good }));
  }
  // 2 part of speech of a word
  {
    const toks = model.randomSentence(r, true).slice(0, -1);
    const cand = toks.map((w, i) => [w, i]).filter(([w]) => ["noun", "verb", "adj", "pron", "proper"].includes(model.posOf(w)));
    const [w, i] = r.pick(cand);
    const ans = model.posName(w);
    out.push(mc(r, `In the sentence "${model.join(toks)}.", what part of speech is **${w}**?`, ans, ["noun", "verb", "adjective", "adverb", "pronoun"].filter((x) => x !== ans),
      ["A noun names a person, place or thing; a verb is an action; an adjective describes a noun.", `Ask what job "${w}" does in the sentence.`],
      [`"${w}" is a ${ans}.`], { tokens: toks, index: i }));
  }
  // 3 choose the verb form that agrees
  {
    const pl = r.chance(0.5), [sg, plw] = r.pick(NOUNS), v = r.pick(VERBS.filter((x) => x[3] !== "t"));
    const subj = ["The", pl ? plw : sg];
    const ans = pl ? v[1] : v[0];
    out.push(mc(r, `Choose the verb that fits: "${subj.join(" ")} ___ loudly."`, ans, [pl ? v[0] : v[1]],
      ["Is the subject one thing or more than one?", pl ? "More than one: use the verb without -s." : "Just one: add -s to the verb."],
      [`"${subj.join(" ")} ${ans} loudly." — ${pl ? "plural subject, plain verb" : "singular subject, verb ends in -s"}.`], { subj, verb: v, plural: pl }));
  }
  // 4 pattern
  {
    const withObj = r.chance(0.5), toks = model.randomSentence(r, withObj);
    const pat = model.check(toks).pattern;
    out.push(mc(r, `What is the pattern of "${model.join(toks)}"?`, pat, ["subject + verb", "subject + verb + object", "verb + object"].filter((x) => x !== pat),
      ["Find the verb first.", "Is there a noun or pronoun after the verb that receives the action?"],
      [`The pattern is ${pat}.`], { tokens: toks }));
  }
  return out;
}

export default {
  id: ID, title: "Sentence builder", area: "ela", category: "grammar",
  grades: ["1", "2", "3", "4", "5"], icon: "🧱",
  desc: "Tap word tiles to build sentences and get instant feedback on capitals, end marks, subject + verb and agreement.",
  lesson: `# What makes a sentence?
A complete sentence has a **subject** (who or what it is about) and a **verb** (what the subject does). It starts with a **capital letter** and ends with a **full stop (.)**, **question mark (?)** or **exclamation mark (!)**.

# Building blocks
Tap tiles to add them; tap a word in your sentence to select it, then move it, capitalise it or remove it. You can also drag words to reorder them. Turn on colours to see each word's job: nouns name things, verbs show action, adjectives describe nouns, adverbs tell how or when.

# Patterns and agreement
**Subject + verb:** *The owl sleeps.*  **Subject + verb + object:** *Maya kicks the ball.* Some verbs (like *kicks*) need an object; others (like *sleeps*) never take one. The verb must agree with the subject: one dog **runs**, two dogs **run**. Use **an** before a vowel sound: *an apple*.`,
  mount,
  challenges: [
    { text: "Build a correct **subject + verb** sentence (no object).", check: (s) => s.ok && s.pattern === "subject + verb", hint: "Try a subject like *The owl* and a verb like *sleeps*, then a full stop." },
    { text: "Build a correct **subject + verb + object** sentence.", check: (s) => s.ok && s.pattern === "subject + verb + object", hint: "Use a verb that acts on something, like *kicks*, then add *the ball*." },
    { text: "Use an **adjective** in a correct sentence.", check: (s) => s.ok && s.adjectives > 0, hint: "Put a describing word like *happy* or *tiny* between *the* and the noun." },
    { text: "Write a correct sentence with a **plural subject** (more than one).", check: (s) => s.ok && s.subjNum === "pl" && !s.words.includes("I") && !s.words.map((w) => w.toLowerCase()).includes("you"), hint: "Try *The children* or *Two dogs*, and use the verb without -s." },
    { text: "Write a correct sentence that ends with an **exclamation mark**.", check: (s) => s.ok && s.end === "!", hint: "Finish any correct sentence with the ! tile." },
  ],
  quiz,
};
