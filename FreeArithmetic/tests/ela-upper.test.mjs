// Tests for subjects/ela/upper.js (ELA grades 6-12 and college).
// Every answer is re-derived independently from p.data: bank lookups by key, grammar rules
// re-implemented here, rhyme schemes recomputed from line endings with a separate rhyme map,
// meters re-scanned from CAPS stress marks, and order answers rebuilt into the paragraph.
import { test } from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GENERATORS, SKILLS, VISUALS, BANKS } from "../subjects/ela/upper.js";
import { GRADES } from "../engine/contract.js";

const B = BANKS;
const SEEDS = 100;
const CATS = ["phonics", "sightwords", "spelling", "vocab", "grammar", "punctuation", "reading", "literature", "writing", "figurative", "research"];
const UP_GRADES = ["6", "7", "8", "9", "10", "11", "12", "college"];
const KINDS = ["choice", "multi", "order", "text"];
const cf = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const byKey = (arr, k) => { const x = arr.find((i) => i.key === k); assert.ok(x, `bank key ${k} missing`); return x; };
const scen = (s) => s.charAt(0) + s.slice(1).toLowerCase();

/* ------------------------------------------------ independent re-implementations */
const RHYME_SOUND = {};
for (const [snd, words] of Object.entries({
  ITE: "light flight white night sight", AY: "today gray bay away stay", OR: "shore door before roar floor", EE: "sea tree free me key",
  OWN: "town down brown crown clown", AIN: "rain lane train plain grain", OLD: "cold old gold untold rolled", ALL: "call wall fall hall ball",
  EEP: "sleep deep sheep steep keep", OHN: "stone alone known grown bone", ONG: "song long strong along gong", IRE: "fire wire spire pyre tire",
})) for (const w of words.split(" ")) RHYME_SOUND[w] = snd;
function schemeOf(lines) {
  const map = {}; let next = 0;
  return lines.map((l) => {
    const w = l.trim().split(/\s+/).pop().replace(/[^a-z]/gi, "").toLowerCase();
    const snd = RHYME_SOUND[w]; assert.ok(snd, `no rhyme sound for ${w}`);
    if (!(snd in map)) map[snd] = "ABCDEFGHIJKLMNOP"[next++];
    return map[snd];
  }).join("");
}
const FOOT_PAT = { iamb: "01", trochee: "10", anapest: "001", dactyl: "100", spondee: "11" };
const ADJ = { iamb: "iambic", trochee: "trochaic", anapest: "anapestic", dactyl: "dactylic", spondee: "spondaic" };
const CNT = ["", "monometer", "dimeter", "trimeter", "tetrameter", "pentameter", "hexameter"];
function scanLine(line) {
  const bits = line.split(/[\s-]+/).filter(Boolean).map((s) => (s === s.toUpperCase() ? "1" : "0")).join("");
  for (const f of ["iamb", "trochee", "anapest", "dactyl"]) {
    const pat = FOOT_PAT[f];
    if (bits.length % pat.length === 0 && pat.repeat(bits.length / pat.length) === bits) return { foot: f, n: bits.length / pat.length };
  }
  return null;
}
const STANZA_N = { 2: "couplet", 3: "tercet", 4: "quatrain", 5: "cinquain", 6: "sestet", 8: "octave" };

function voice(v, ag, ob, vc, tense, agentless) {
  if (vc === "active") return tense === "future" ? `${cf(ag)} will ${v.b} ${ob}.` : `${cf(ag)} ${v.p} ${ob}.`;
  return `${cf(ob)} ${tense === "future" ? "will be" : "was"} ${v.pp}${agentless ? "" : " by " + ag}.`;
}
function runOnForm(tr, f) {
  const A = cf(tr.a);
  if (f === "semi") return `${A}; ${tr.b}.`;
  if (f === "conj") return `${A}, ${tr.conj} ${tr.b}.`;
  if (f === "sub") return `${cf(tr.sub)} ${tr.a}, ${tr.b}.`;
  if (f === "period") return `${A}. ${cf(tr.b)}.`;
  if (f === "advSemi") return `${A}; ${tr.adv}, ${tr.b}.`;
  throw new Error("not a correct form " + f);
}
function parallelOk(frame, N, acts) {
  if (frame === "sat") return `${N} spends Saturdays ${acts[0].g}, ${acts[1].g}, and ${acts[2].g}.`;
  if (frame === "plan") return `This year, ${N} plans to ${acts[0].i}, ${acts[1].i}, and ${acts[2].i}.`;
  if (frame === "known") return `${N} is known not only for ${acts[0].g} but also for ${acts[1].g}.`;
  return `${N} would rather ${acts[0].i} than ${acts[1].i}.`;
}
function commaOk(d) {
  switch (d.kind) {
    case "intro": return `${cf(d.intro)}, ${d.main}.`;
    case "nonres": return `${d.p}, ${d.rel}, ${d.pred}.`;
    case "coord": return `${d.N} described the ${d.a[0]}, ${d.a[1]} ${d.noun}.`;
    case "cumul": return `${d.N} described the ${d.a[0]} ${d.a[1]} ${d.noun}.`;
    case "series": return `${d.N} packed ${d.items[0]}, ${d.items[1]}, and ${d.items[2]}.`;
    default: { const tr = B.TRIPLES[d.tr]; return `${cf(tr.a)}, ${tr.conj} ${tr.b}.`; }
  }
}
function svaPlural(d) {
  switch (d.p) {
    case "prep": return B.SVA.heads.some((h) => h[1] === d.head);
    case "and": return true;
    case "nor": return B.SVA.people.some((pp) => pp[1] === d.near);
    case "indef": return B.SVA.indefP.includes(d.pron);
    case "everyone": return false;
    case "there": return d.count !== "a";
    case "number": return d.art === "A";
    case "singpl": return d.subj === "These scissors";
    case "amount": return false;
  }
  throw new Error("pattern " + d.p);
}
const MINOR = new Set(["art", "prep", "conj"]);
const titleOk = (words) => words.map(([w, t], i) => (i === 0 || i === words.length - 1 || !MINOR.has(t) ? cf(w) : w)).join(" ");
function citeOk(d) {
  const [first, last] = B.CIT.authors[d.ai], F = first[0] + ".";
  if (d.type === "intext") return d.style === "mla" ? `(${last} ${d.pg})` : `(${last}, ${d.year}, p. ${d.pg})`;
  if (d.type === "book") {
    const T = B.CIT.books[d.ti][0], pub = B.CIT.pubs[d.pi];
    return d.style === "mla" ? `${last}, ${first}. *${T}*. ${pub}, ${d.year}.` : `${last}, ${F} (${d.year}). *${scen(T)}*. ${pub}.`;
  }
  const T = B.CIT.articles[d.ti][0], J = B.CIT.journals[d.ji], p2 = d.p1 + d.len;
  return d.style === "mla"
    ? `${last}, ${first}. "${T}." *${J}*, vol. ${d.v}, no. ${d.n}, ${d.year}, pp. ${d.p1}-${p2}.`
    : `${last}, ${F} (${d.year}). ${scen(T)}. *${J}*, *${d.v}*(${d.n}), ${d.p1}–${p2}.`;
}
const allAp = B.AP_REG.concat(B.AP_IRR);
const wpBank = (set) => ({ latin: B.ROOTS.filter((x) => x.o === "L"), greek: B.ROOTS.filter((x) => x.o === "G"), roots: B.ROOTS, prefix: B.PREFIXES, suffix: B.SUFFIXES }[set]);
const contains = (it, w) => it.forms.some((f) => (it.pos === "end" ? w.toLowerCase().endsWith(f) : it.root.endsWith("-") ? w.toLowerCase().startsWith(f) : w.toLowerCase().includes(f)));

/* SOLVE[gen](p) returns the expected answer:
   choice -> the correct label; multi -> array of correct labels; order -> the correct sequence; text -> the accepted string. */
const SOLVE = {
  "eu.wordParts"(p) {
    const d = p.data, bank = wpBank(d.set), it = byKey(bank, d.key);
    const group = bank.filter((x) => x.g === it.g);
    if (d.mode === "meaning") {
      p.choices.filter((c) => c !== it.meaning).forEach((c) => assert.ok(!group.some((x) => x.meaning === c), `wrong meaning ${c} from same group`));
      return it.meaning;
    }
    if (d.mode === "pos") return it.wpos;
    const goods = d.mode === "word" ? [d.word] : d.words;
    goods.forEach((w) => assert.ok(it.ex.includes(w) && contains(it, w), `${w} should contain ${it.root}`));
    p.choices.filter((c) => !goods.includes(c)).forEach((c) => assert.ok(!group.some((x) => contains(x, c)), `distractor ${c} contains a same-sense part`));
    return d.mode === "word" ? d.word : goods;
  },
  "eu.buildWord": (p) => byKey(B.WORDBUILD, p.data.key).w,
  "eu.vocabContext"(p) { const it = byKey(B.VOCAB, p.data.key); return p.data.mode === "fill" ? it.w : it.def; },
  "eu.connotation"(p) { const it = byKey(B.CONNO, p.data.key); return p.data.ask === "pair" ? `${it.pos} / ${it.neg}` : p.data.ask === "positive" ? it.pos : it.neg; },
  "eu.analogy": (p) => byKey(B.ANALOGIES, p.data.key).d,
  "eu.confused": (p) => byKey(B.CONFUSED, p.data.key).items[p.data.i][1],
  "eu.spelling": (p) => byKey(B.SPELL, p.data.key).w,
  "eu.partsOfSpeech"(p) {
    if (p.data.tricky !== undefined) { const it = byKey(B.POS_TRICKY, p.data.tricky); assert.ok(p.q.includes(`**${it.w}**`)); return it.tag; }
    const [w, tag] = p.data.tokens[p.data.ti]; assert.ok(p.q.includes(`**${w}**`)); assert.ok(B.POSW[tag].includes(w)); return tag;
  },
  "eu.verbals"(p) {
    const f = p.data.form;
    if (f === "gerund") assert.ok(B.GERUNDS.includes(p.data.key));
    if (f === "infinitive") assert.ok(B.INFINS.includes(p.data.key));
    if (f === "verb") assert.ok(/\b(is|was|has been) \*\*/.test(p.q));
    return { gerund: "gerund", participle: "participle", infinitive: "infinitive", verb: "not a verbal: it is part of the main verb", prep: "not a verbal: it begins a prepositional phrase" }[f];
  },
  "eu.clauses"(p) {
    const depStart = (l) => B.SUBORD.some((s) => l.startsWith(s + " ")) || /^(who|which|that|whose) /.test(l);
    if (p.a.kind === "choice") {
      const [type, a, b] = p.data.key.split("|");
      if (type === "dep") assert.ok(B.SUBORD.includes(a) && B.CORES.includes(b));
      if (type === "ind") assert.ok(B.CORES.includes(a));
      return { ind: "independent clause", dep: "dependent clause", phr: "phrase (not a clause)" }[type];
    }
    return p.choices.filter((c, i) => { const t = p.data.keys[i].split("|")[0]; return (t === "dep" || t === "rel") && depStart(c); });
  },
  "eu.sentenceTypes"(p) {
    const tr = B.TRIPLES[p.data.tr];
    const s = p.q.split("\n> ")[1];
    const dep = s.startsWith(cf(tr.sub) + " ") || s.includes(` ${tr.sub} ${tr.a}`);
    const comp = s.includes("; ") || s.includes(`, ${tr.conj} ${tr.b}`) || s.includes(`, and ${tr.c}`);
    return dep && comp ? "compound-complex" : dep ? "complex" : comp ? "compound" : "simple";
  },
  "eu.runOns"(p) {
    const tr = B.TRIPLES[p.data.tr];
    if (p.data.mode === "fix") return runOnForm(tr, p.data.good);
    const s = p.q.split("\n> ")[1], f = p.data.form;
    if (f === "fused") assert.equal(s, `${cf(tr.a)} ${tr.b}.`);
    if (f === "splice") assert.equal(s, `${cf(tr.a)}, ${tr.b}.`);
    if (f === "frag") assert.equal(s, `${cf(tr.sub)} ${tr.a}.`);
    if (f === "ok") assert.equal(s, runOnForm(tr, p.data.okForm));
    return { fused: "run-on (fused) sentence", splice: "comma splice", frag: "fragment", ok: "complete, correctly punctuated sentence" }[f];
  },
  "eu.voice"(p) {
    const d = p.data, v = B.VOICE_VERBS[d.v];
    if (d.mode === "id") { assert.ok(p.q.endsWith(voice(v, d.ag, d.ob, d.voice, d.tense, d.agentless))); return `${d.voice} voice`; }
    if (d.mode === "which") return voice(v, d.ag, d.ob, "passive", "past", false);
    return voice(v, d.ag, d.ob, d.mode === "toActive" ? "active" : "passive", d.tense, false);
  },
  "eu.pronouns": (p) => (p.data.vague !== undefined ? byKey(B.VAGUE, p.data.vague).a : byKey(B.PRONOUNS, p.data.key).a),
  "eu.sva": (p) => p.data.pair[svaPlural(p.data) ? 1 : 0],
  "eu.modifiers"(p) {
    const it = byKey(B.MODIFIERS, p.data.key);
    if (p.data.mode === "fix") return it.good;
    return p.data.showGood ? "no modifier error" : `${it.type} modifier`;
  },
  "eu.parallel": (p) => parallelOk(p.data.frame, p.data.N, p.data.acts.map((k) => B.ACTS[k])),
  "eu.commas": (p) => commaOk(p.data),
  "eu.marks"(p) {
    const it = byKey(B.MARKS, p.data.key);
    if (!it.s) return it.a;
    const hit = p.choices.filter((c) => c.includes(`( ${it.a} )`));
    assert.equal(hit.length, 1); return hit[0];
  },
  "eu.apostrophes"(p) {
    const d = p.data;
    if (d.mode === "joint") return d.joint ? `${d.a} and ${d.b}'s` : `${d.a}'s and ${d.b}'s`;
    const [s, pl] = allAp.find((x) => x[0] === d.noun);
    if (d.mode === "plain") return pl;
    if (d.num === "one") return s + "'s";
    return pl.endsWith("s") ? pl + "'" : pl + "'s";
  },
  "eu.titleCaps": (p) => titleOk(p.data.words),
  "eu.reading"(p) {
    const ps = B.PASSAGES.find((x) => x.id === p.data.pid); assert.ok(ps);
    const [type, , answer] = ps.qs[p.data.qi];
    assert.equal(type, p.data.type);
    if (type === "evidence") assert.ok(ps.text.join(" ").includes(answer), `evidence not verbatim in ${ps.id}: ${answer}`);
    return answer;
  },
  "eu.orderParagraph": (p) => byKey(B.PARAGRAPHS, p.data.key).s.slice(0, p.data.n),
  "eu.theme": (p) => byKey(B.THEMES, p.data.key).a,
  "eu.authors": (p) => byKey(B.WORKS, p.data.key).a,
  "eu.meter"(p) {
    const d = p.data;
    if (d.mode === "line") { const sc = scanLine(B.SCANNED[d.i]); assert.ok(sc); return `${ADJ[sc.foot]} ${CNT[sc.n]}`; }
    // re-scan the shown pattern rather than trusting data.foot
    const pat = p.q.split("\n> ")[1];
    if (pat) {
      const bits = pat.split(/[\s-]+/).filter(Boolean).map((x) => (x === "DUM" ? "1" : "0")).join("");
      assert.equal(bits, FOOT_PAT[d.foot].repeat(d.n));
    }
    if (d.mode === "foot") return d.foot;
    if (d.mode === "count") return CNT[d.n];
    return `${ADJ[d.foot]} ${CNT[d.n]}`;
  },
  "eu.rhymeScheme": (p) => schemeOf(p.data.lines),
  "eu.poetryForms"(p) {
    const d = p.data;
    if (d.mode === "count") return String(d.n);
    if (d.mode === "name") return STANZA_N[d.n];
    return byKey(B.FORMS, d.key).a;
  },
  "eu.cer": (p) => byKey(B.CER, p.data.key)[p.data.ask],
  "eu.thesis"(p) { const it = byKey(B.THESIS, p.data.key); return `${cf(it.claim)} because ${it.r1} and ${it.r2}.`; },
  "eu.transitions"(p) {
    const it = byKey(B.TRANS, p.data.key);
    const hit = p.choices.filter((c) => B.TRANS_WORDS[it.rel].includes(c));
    assert.equal(hit.length, 1, "exactly one transition of the right category");
    return hit[0];
  },
  "eu.style"(p) {
    if (p.data.mode === "concise") {
      const it = byKey(B.WORDY, p.data.key);
      return it.tpl.startsWith("{}") ? cf(it.con) + it.tpl.slice(2) : it.tpl.replace("{}", it.con);
    }
    return byKey(B.STYLE_ITEMS, p.data.key).a;
  },
  "eu.citation": (p) => citeOk(p.data),
  "eu.primarySecondary"(p) {
    if (p.data.mode === "one") return `${byKey(B.SOURCES, p.data.key).a} source`;
    return p.data.keys.map((k, i) => [byKey(B.SOURCES, k), p.choices[i]]).filter(([s]) => s.a === "primary").map((x) => x[1]);
  },
};
for (const k of Object.keys(B.LB)) SOLVE[`eu.label.${k}`] = (p) => { assert.equal(p.data.bank, k); return byKey(B.LB[k].items, p.data.key).a; };
for (const k of Object.keys(B.ITEMS)) SOLVE[`eu.items.${k}`] = (p) => byKey(B.ITEMS[k], p.data.key).a;

/* ------------------------------------------------ checks */
// Capitalisation questions legitimately offer labels that differ only in case.
const s0 = (p) => Array.isArray(p.data.words);
function checkShape(p, tag) {
  assert.equal(typeof p.q, "string", tag);
  assert.ok(p.q.length > 5, tag);
  const blob = JSON.stringify({ q: p.q, choices: p.choices, hints: p.hints, steps: p.steps, a: p.a });
  assert.ok(!/NaN|undefined|\[object/.test(blob), `${tag}: bad text`);
  assert.ok(!blob.includes("$"), `${tag}: contains $`);
  assert.ok(KINDS.includes(p.a.kind), `${tag}: kind ${p.a.kind}`);
  assert.ok(Array.isArray(p.hints) && p.hints.length >= 2 && p.hints.length <= 3, `${tag}: hints`);
  assert.ok(p.hints.every((h) => typeof h === "string" && h.length > 3), `${tag}: hint text`);
  assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, `${tag}: steps`);
  assert.ok(p.data && typeof p.data === "object", `${tag}: data`);
  if (p.a.kind !== "text") {
    assert.ok(Array.isArray(p.choices) && p.choices.length >= 2, `${tag}: choices`);
    const low = p.choices.map((c) => (s0(p) ? String(c).trim() : String(c).toLowerCase().trim()));
    assert.equal(new Set(low).size, low.length, `${tag}: duplicate labels ${p.choices.join(" | ")}`);
  }
  if (p.a.kind === "choice") assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, `${tag}: index`);
  if (p.a.kind === "multi") {
    const ix = p.a.indices;
    assert.ok(ix.length >= 1 && ix.length < p.choices.length, `${tag}: multi count`);
    assert.equal(new Set(ix).size, ix.length);
    ix.forEach((i) => assert.ok(Number.isInteger(i) && i >= 0 && i < p.choices.length, `${tag}: multi index`));
  }
  if (p.a.kind === "order") {
    const o = p.a.order;
    assert.equal(o.length, p.choices.length, `${tag}: order length`);
    assert.deepEqual([...o].sort((x, y) => x - y), o.map((_, i) => i), `${tag}: order permutation`);
    assert.ok(o.some((v, i) => v !== i), `${tag}: already in order`);
  }
  if (p.a.kind === "text") assert.ok(Array.isArray(p.a.accept) && p.a.accept.length >= 1 && p.a.accept.every((s) => typeof s === "string" && s.length));
}
function checkAnswer(p, exp, tag) {
  if (p.a.kind === "choice") {
    assert.equal(p.choices.filter((c) => c === exp).length, 1, `${tag}: correct choice "${exp}" must appear exactly once`);
    assert.equal(p.choices[p.a.index], exp, `${tag}: expected "${exp}", got "${p.choices[p.a.index]}"`);
  } else if (p.a.kind === "multi") {
    const got = p.a.indices.map((i) => p.choices[i]).sort();
    assert.deepEqual(got, [...exp].sort(), `${tag}: multi`);
  } else if (p.a.kind === "order") {
    assert.deepEqual(p.a.order.map((i) => p.choices[i]), exp, `${tag}: order rebuilds the paragraph`);
  } else {
    assert.ok(p.a.accept.includes(exp), `${tag}: text expected ${exp}, accept ${p.a.accept}`);
  }
}

const run = (s, l, seed) => GENERATORS[s.gen].gen(makeRng(seed), l, s.params || {});

test("module exports", () => {
  assert.equal(typeof GENERATORS, "object");
  assert.equal(typeof VISUALS, "object");
  assert.ok(Array.isArray(SKILLS) && SKILLS.length >= 110, `skills: ${SKILLS.length}`);
  for (const [k, g] of Object.entries(GENERATORS)) {
    assert.ok(k.startsWith("eu."), k);
    assert.equal(typeof g.gen, "function", k);
    const les = typeof g.lesson === "function" ? g.lesson({}) : g.lesson;
    assert.ok(typeof les === "string" && les.length > 80, `${k}: lesson`);
    assert.ok(SOLVE[k], `${k}: no solver in test`);
  }
});

test("skill metadata", () => {
  const ids = new Set();
  for (const s of SKILLS) {
    assert.ok(/^eu-(\d+|c)-/.test(s.id), s.id);
    assert.ok(!ids.has(s.id), `duplicate id ${s.id}`); ids.add(s.id);
    assert.ok(GRADES.some((g) => (g.id || g) === s.grade) || UP_GRADES.includes(s.grade), `${s.id}: grade ${s.grade}`);
    assert.ok(UP_GRADES.includes(s.grade), `${s.id}: grade out of range`);
    assert.ok(CATS.includes(s.category), `${s.id}: category ${s.category}`);
    assert.ok(GENERATORS[s.gen], `${s.id}: gen ${s.gen}`);
    assert.ok(typeof s.name === "string" && s.name.length > 3 && typeof s.topic === "string");
    if (s.std) assert.equal(typeof s.std, "string");
  }
  for (const g of UP_GRADES) assert.ok(SKILLS.filter((s) => s.grade === g).length >= 10, `grade ${g} has too few skills`);
});

test("passage bank", () => {
  assert.ok(B.PASSAGES.length >= 50, `passages: ${B.PASSAGES.length}`);
  assert.equal(new Set(B.PASSAGES.map((p) => p.title)).size, B.PASSAGES.length, "unique titles");
  assert.equal(new Set(B.PASSAGES.map((p) => p.id)).size, B.PASSAGES.length, "unique ids");
  for (const ps of B.PASSAGES) {
    assert.ok(ps.qs.length >= 2, ps.id);
    for (const [type, q, ans, wrongs] of ps.qs) {
      assert.ok(type && q && ans && wrongs.length === 3, `${ps.id}: question shape`);
      assert.ok(!wrongs.includes(ans), `${ps.id}: answer among wrongs`);
      if (type === "evidence") assert.ok(ps.text.join(" ").includes(ans), `${ps.id}: evidence must be verbatim: ${ans}`);
    }
  }
  for (const pg of B.PARAGRAPHS) assert.ok(pg.s.length >= 5);
});

test("rhyme bank matches the independent rhyme map", () => {
  for (const [fam, lines] of Object.entries(B.RHYMES)) {
    const sch = schemeOf(lines);
    assert.equal(sch, "A".repeat(lines.length), `family ${fam} lines must all rhyme`);
  }
  const keys = Object.keys(B.RHYMES);
  const firsts = keys.map((k) => schemeOf([B.RHYMES[k][0], B.RHYMES[keys[0]][0]]));
  assert.equal(firsts.filter((s) => s === "AA").length, 1, "families must not rhyme with each other");
});

test("every skill: answers re-derived, shape valid, 5 levels x 100 seeds", () => {
  for (const s of SKILLS) {
    for (let l = 1; l <= 5; l++) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const tag = `${s.id} L${l} seed${seed}`;
        const p = run(s, l, seed * 104729 + l * 31);
        checkShape(p, tag);
        checkAnswer(p, SOLVE[s.gen](p), tag);
      }
    }
  }
});

test("determinism", () => {
  for (const s of SKILLS) for (const l of [1, 3, 5]) {
    const a = JSON.stringify(run(s, l, 4242)), b = JSON.stringify(run(s, l, 4242));
    assert.equal(a, b, `${s.id} L${l}`);
  }
});

test("variety: at least 3 distinct problems per skill per level", () => {
  for (const s of SKILLS) for (let l = 1; l <= 5; l++) {
    const seen = new Set();
    for (let seed = 1; seed <= 60 && seen.size < 3; seed++) { const p = run(s, l, seed * 7 + 1); seen.add(p.q + "|" + (p.choices || []).join("|")); }
    assert.ok(seen.size >= 3, `${s.id} L${l}: only ${seen.size} distinct`);
  }
});

test("levels change the problems", () => {
  for (const s of SKILLS) {
    const sig = (l) => { const set = new Set(); for (let seed = 1; seed <= 40; seed++) { const p = run(s, l, seed); set.add(p.a.kind + (p.choices ? p.choices.length : 0) + p.q.slice(0, 60)); } return [...set].sort().join("\n"); };
    assert.notEqual(sig(1), sig(5), `${s.id}: level 1 and 5 identical`);
  }
});

test("engine/check.js accepts the stored answers (if present)", async () => {
  let mod;
  try { mod = await import("../engine/check.js"); } catch { return; }
  const { check, answerToInput } = mod;
  if (typeof check !== "function" || typeof answerToInput !== "function") return;
  for (const s of SKILLS) for (const l of [1, 5]) {
    const p = run(s, l, 99);
    assert.ok(check(answerToInput(p.a), p.a).ok, `${s.id} L${l}`);
  }
});
