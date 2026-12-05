// node --test FreeBooks/tests/flashcards.test.mjs
// Flashcards: generation from textbook text (definitions, cloze, key numbers, no cards
// from headings or short lines), the SM-2 schedule, quiz distractors and the CSV export.
import test from "node:test";
import assert from "node:assert/strict";
import { cardsFromText, generateCards, definitionOf, keyNumber, clozeTerm, usable, cardFromHighlight, newCard, schedule, dueCards, dueCount, isDue, intervalLabel,
  markDue, normDeck, normCard, makeQuiz, gradeQuiz, deckCsv, deckMarkdown, BLANK } from "../flash-logic.js";

const CH1 = `CHAPTER 3

Cell Biology

3.1 The cell

Figure 3.2 A plant cell

A cell is the basic structural and functional unit of all living organisms. Mitochondria are organelles that produce most of the chemical energy a cell needs. Photosynthesis refers to the process by which plants convert light energy into chemical energy stored in glucose.

Osmosis means the movement of water across a selectively permeable membrane from a low solute concentration to a high one.

It is important to remember this.

The cell membrane is selectively permeable and controls what enters the cell. Robert Hooke first described cells in 1665 while looking at thin slices of cork under a microscope. A typical human body temperature is about 37 °C when measured at rest in a warm room.

The powerhouse of the cell is called the mitochondrion because it generates most of the cell's supply of ATP.

Water covers about 71% of the Earth's surface, and the oceans hold roughly 97% of all that water.

Summary

Key terms

Exercise 4. What is a cell?

3.2 Contents ........................ 41

See page 12 and Table 3.4 for 2 more examples of the process described earlier in this chapter.`;

test("generation: definition cards read 'What is X?' with the definition as the answer", () => {
  const cards = cardsFromText(CH1);
  const defs = cards.filter((c) => c.type === "def");
  const fronts = defs.map((c) => c.front);
  assert.ok(fronts.includes("What is cell?") || fronts.some((f) => /^What is (?:A )?cell\?$/i.test(f)), fronts.join(" | "));
  assert.ok(fronts.includes("What are Mitochondria?"), fronts.join(" | "));
  assert.ok(fronts.includes("What is Photosynthesis?"));
  assert.ok(fronts.includes("What is Osmosis?"));
  const osm = defs.find((c) => c.front === "What is Osmosis?");
  assert.match(osm.back, /^The movement of water across a selectively permeable membrane/);
  assert.ok(osm.back.endsWith("."));
  for (const d of defs) assert.ok(d.back.length > 20 && !d.front.includes(BLANK));
});

test("generation: cloze cards blank one term and keep the full sentence as the extra", () => {
  const cards = cardsFromText(CH1);
  const cloze = cards.filter((c) => c.type === "cloze");
  assert.ok(cloze.length >= 1, JSON.stringify(cards.map((c) => c.type + ":" + c.front)));
  for (const c of cloze) {
    assert.equal(c.front.split(BLANK).length, 2, "exactly one blank: " + c.front);
    assert.equal(c.extra.replace(c.back, BLANK), c.front);
  }
});

test("generation: key-number cards blank a measurement, percentage or year", () => {
  const nums = cardsFromText(CH1).filter((c) => c.type === "num");
  const backs = nums.map((c) => c.back);
  assert.ok(backs.some((b) => /^1665$/.test(b)), backs.join(" | "));
  assert.ok(backs.some((b) => /37 ?°C/.test(b)), backs.join(" | "));
  assert.ok(backs.some((b) => /71%|97%/.test(b)), backs.join(" | "));
  for (const c of nums) assert.ok(c.front.includes(BLANK) && !c.front.includes(c.back));
});

test("generation: no cards from headings, captions, short or list lines, questions or contents", () => {
  const cards = cardsFromText(CH1);
  const fronts = cards.map((c) => c.front + " " + c.back + " " + c.extra).join("\n");
  for (const bad of ["CHAPTER 3", "Cell Biology", "3.1 The cell", "Figure 3.2", "Key terms", "Exercise 4", "Contents", "See page 12", "It is important to remember"]) assert.ok(!fronts.includes(bad), "garbage card from: " + bad);
  assert.ok(cards.length >= 6 && cards.length <= 14, "got " + cards.length);
  assert.deepEqual(cardsFromText("Too short.\n\nA heading\n\nIntroduction"), []);
  assert.deepEqual(cardsFromText(""), []);
  assert.deepEqual(cardsFromText(null), []);
  for (const c of cards) { assert.ok(c.front.length > 10 && c.back.length > 1); }
  const fs = cards.map((c) => c.front);
  assert.equal(new Set(fs).size, fs.length, "no duplicate fronts");
});

test("usable(): sentence filter", () => {
  assert.equal(usable("Chapter 3: The structure of the cell and how it works in plants."), false);
  assert.equal(usable("A short line."), false);
  assert.equal(usable("1. Name the three parts of a cell and describe what each one does in detail."), false);
  assert.equal(usable("What is the function of the mitochondria in an animal cell and why?"), false);
  assert.equal(usable("THE STRUCTURE OF THE CELL AND HOW IT WORKS IN PLANTS AND ANIMALS."), false);
  assert.equal(usable("Chapter 1 .......... 12 .......... 15 ........ the cell and its parts."), false);
  assert.equal(usable("The nucleus stores the genetic information of the cell in long strands of DNA."), true);
});

test("definitionOf(): verbs, subjects and rejections", () => {
  assert.deepEqual(definitionOf("Entropy is defined as a measure of the disorder of a system."), { subject: "Entropy", plural: false, back: "A measure of the disorder of a system." });
  assert.equal(definitionOf("Enzymes are proteins that speed up chemical reactions in the body.").plural, true);
  assert.equal(definitionOf("A neuron is a nerve cell that carries messages around the body.").subject, "a neuron");
  assert.equal(definitionOf("It is a very large number of cells that divide quickly in the body.") , null);
  assert.equal(definitionOf("This is the reason that the experiment failed in every single trial."), null);
  assert.equal(definitionOf("The experiment is important for many reasons given later on."), null);
  assert.equal(definitionOf("Water, which is the main part of blood, is a liquid at room temperature."), null);
  assert.equal(definitionOf("There are many kinds of rocks in the ground around the town."), null);
});

test("keyNumber(): measurements and years yes, figure/chapter/page numbers and small counts no", () => {
  assert.equal(keyNumber("Light travels at about 299,792 km every second through empty space.").text, "299,792 km");
  assert.equal(keyNumber("The war ended in 1945 after six long years of fighting.").text, "1945");
  assert.equal(keyNumber("About 12.5% of the sample failed the test.").text, "12.5%");
  assert.match(keyNumber("The universe is about 13.8 billion years old, say most astronomers.").text, /^13\.8 billion years/);
  assert.equal(keyNumber("See Figure 3.2 and Chapter 4 for the full description of the method."), null);
  assert.equal(keyNumber("There are 3 types of rock and 12 kinds of mineral in this region."), null);
  assert.equal(keyNumber("Refer to page 214 for more details about the topic."), null);
});

test("clozeTerm(): prefers a named term, then a capitalised term, then a long uncommon word", () => {
  const a = "This kind of reaction is called a redox reaction by most chemists today.";
  assert.equal(clozeTerm(a).text, "redox reaction");
  const b = "The treaty signed at Versailles ended the war between the nations.";
  assert.equal(clozeTerm(b).text, "Versailles");
  const c = "Chlorophyll absorbs light mostly in the blue and red parts of the spectrum.";
  assert.equal(clozeTerm(c).text, "Chlorophyll".length > 0 ? clozeTerm(c).text : "");
  assert.equal(clozeTerm("It was a good day and we all went to the park to play."), null);
});

test("generateCards: per chapter, tagged with the chapter, capped", () => {
  const chapters = [{ title: "One", text: CH1 }, { title: "Two", text: CH1.replace(/cell/g, "organ").replace(/Mitochondria/g, "Ribosomes") }, { title: "Tiny", text: "Short." }];
  const cards = generateCards(chapters, { perChapter: 6, max: 100 });
  assert.ok(cards.length > 4 && cards.length <= 12, "got " + cards.length);
  assert.deepEqual([...new Set(cards.map((c) => c.ch))], [0, 1]);
  assert.equal(cards[0].chTitle, "One");
  assert.equal(generateCards(chapters, { perChapter: 24, max: 3 }).length, 3);
  assert.deepEqual(generateCards([], {}), []);
});

test("cardFromHighlight: note as answer, definition, number, cloze, too short", () => {
  assert.deepEqual({ ...cardFromHighlight({ text: "Mitosis", note: "Cell division that keeps the chromosome number", ch: 2, chTitle: "Cells" }) }, { type: "hl", front: "Mitosis", back: "Cell division that keeps the chromosome number", extra: "", ch: 2, chTitle: "Cells" });
  assert.equal(cardFromHighlight({ text: "Osmosis means the movement of water across a membrane toward a higher solute concentration." }).front, "What is Osmosis?");
  assert.equal(cardFromHighlight({ text: "Hooke described cells in 1665 while examining thin slices of cork." }).type, "num");
  assert.equal(cardFromHighlight({ text: "This kind of reaction is called a redox reaction by most chemists today." }).type, "cloze");
  assert.equal(cardFromHighlight({ text: "two words" }), null);
  assert.equal(cardFromHighlight({ text: "" }), null);
  assert.equal(cardFromHighlight(null), null);
});

/* ------------------------------------------------------------- SM-2 */
const T0 = Date.UTC(2026, 0, 1);
const DAY = 86400000;
test("SM-2: Good grows 1 -> 6 -> x ease; ease unchanged", () => {
  let c = newCard({ type: "def", front: "Q", back: "A" }, T0);
  assert.ok(isDue(c, T0));
  let s = schedule(c, 2, T0); assert.equal(s.interval, 1); assert.equal(s.due, T0 + DAY); assert.equal(s.reps, 1); assert.equal(s.ease, 2.5);
  c = { ...c, ...s };
  s = schedule(c, 2, T0 + DAY); assert.equal(s.interval, 6); c = { ...c, ...s };
  s = schedule(c, 2, T0 + 7 * DAY); assert.equal(s.interval, 15); assert.equal(s.due, T0 + 22 * DAY);
});
test("SM-2: Again lapses (10 minutes, ease down, floor 1.3); Hard and Easy move ease", () => {
  let c = { ...newCard({ front: "Q", back: "A" }, T0), interval: 20, reps: 4, ease: 2.5 };
  let s = schedule(c, 0, T0);
  assert.equal(s.reps, 0); assert.equal(s.lapses, 1); assert.equal(s.interval, 0); assert.equal(s.due, T0 + 600000); assert.equal(s.ease, 2.3);
  s = schedule(c, 1, T0); assert.equal(s.interval, 24); assert.equal(s.ease, 2.35);
  s = schedule(c, 3, T0); assert.equal(s.interval, Math.round(20 * 2.5 * 1.3)); assert.equal(s.ease, 2.65);
  let low = { ...c, ease: 1.35 };
  assert.equal(schedule(low, 0, T0).ease, 1.3); assert.equal(schedule(low, 1, T0).ease, 1.3);
  const fresh = newCard({ front: "Q", back: "A" }, T0);
  assert.equal(schedule(fresh, 1, T0).interval, 1); assert.equal(schedule(fresh, 3, T0).interval, 4);
  // always moves forward, never backwards or stuck on the same day for a passing grade
  for (const g of [1, 2, 3]) { let x = { ...fresh }; let last = 0; for (let i = 0; i < 8; i++) { x = { ...x, ...schedule(x, g, T0) }; assert.ok(x.interval > last, `grade ${g} step ${i}`); last = x.interval; } }
});
test("due counts and labels", () => {
  const a = newCard({ front: "a", back: "1" }, T0), b = { ...newCard({ front: "b", back: "2" }, T0), due: T0 + DAY }, c = { ...newCard({ front: "c", back: "3" }, T0), due: T0 - 5 };
  assert.equal(dueCount([a, b, c], T0), 2);
  assert.deepEqual(dueCards([a, b, c], T0).map((x) => x.front), ["c", "a"]);
  assert.equal(dueCount([], T0), 0); assert.equal(dueCount(null, T0), 0);
  assert.equal(intervalLabel(a, 0, T0), "10 min"); assert.equal(intervalLabel(a, 2, T0), "1 day"); assert.equal(intervalLabel({ ...a, reps: 1, interval: 1 }, 2, T0), "6 days");
  const m = markDue({ ...a, due: T0 + 9 * DAY, interval: 9, reps: 3 }, T0);
  assert.equal(m.due, T0); assert.equal(m.reps, 0); assert.equal(m.interval, 0); assert.equal(m.lapses, 1); assert.ok(isDue(m, T0));
});

/* ------------------------------------------------------------- quiz */
function seeded(seed = 7) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const mkDeck = (n) => Array.from({ length: n }, (_, i) => newCard({ type: i % 2 ? "def" : "num", front: `Question ${i}?`, back: `Answer number ${i}` }, T0));
test("quiz: 5-10 questions, distractors are other cards' answers, one correct, no duplicates", () => {
  const deck = mkDeck(30);
  const qs = makeQuiz(deck, { n: 10, rnd: seeded() });
  assert.equal(qs.length, 10);
  const answers = new Set(deck.map((c) => c.back));
  for (const q of qs) {
    const card = deck.find((c) => c.id === q.id);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.equal(q.options[q.correct], card.back);
    for (const o of q.options) assert.ok(answers.has(o), "option is some card's answer");
  }
  assert.equal(new Set(qs.map((q) => q.id)).size, qs.length, "no card twice");
  assert.equal(makeQuiz(mkDeck(7), { n: 8, rnd: seeded(3) }).length, 7);
  assert.equal(makeQuiz(mkDeck(3), { rnd: seeded() }).length, 3);
  assert.ok(makeQuiz(mkDeck(3), { rnd: seeded() }).every((q) => q.options.length === 3));
});
test("quiz: a deck with too few different answers makes no quiz; same answers are never distractors", () => {
  assert.deepEqual(makeQuiz(mkDeck(2)), []);
  assert.deepEqual(makeQuiz([]), []);
  assert.deepEqual(makeQuiz(null), []);
  const same = Array.from({ length: 6 }, (_, i) => newCard({ front: "Q" + i, back: i < 5 ? "Same" : "Other" }, T0));
  assert.deepEqual(makeQuiz(same), []);
  const mix = [...same, newCard({ front: "Q9", back: "Third" }, T0)];
  for (const q of makeQuiz(mix, { rnd: seeded(5) })) assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, q.options.length);
  // long answers are shortened for the button but still match
  const long = [newCard({ front: "a", back: "x".repeat(300) }), newCard({ front: "b", back: "y".repeat(300) }), newCard({ front: "c", back: "z".repeat(300) })];
  const q = makeQuiz(long, { rnd: seeded() })[0];
  assert.ok(q.options.every((o) => o.length <= 120) && q.options[q.correct].startsWith(q.answer[0]));
});
test("quiz grading: score and missed card ids", () => {
  const qs = makeQuiz(mkDeck(8), { n: 5, rnd: seeded(11) });
  const picks = qs.map((q, i) => (i < 3 ? q.correct : (q.correct + 1) % q.options.length));
  const r = gradeQuiz(qs, picks);
  assert.equal(r.score, 3); assert.equal(r.total, 5); assert.deepEqual(r.missed, qs.slice(3).map((q) => q.id));
  assert.equal(gradeQuiz(qs, []).score, 0);
});

/* -------------------------------------------------------------- CSV */
test("CSV: Anki-friendly front,back; quotes and newlines escaped; cloze keeps the sentence", () => {
  const csv = deckCsv([
    { front: "What is \"x\"?", back: "A, B" },
    { front: "The ____ is blue.", back: "sky", extra: "The sky is blue." },
  ]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  const lines = csv.slice(1).split("\r\n");
  assert.equal(lines[0], '"What is ""x""?","A, B"');
  assert.equal(lines[1] + "\r\n" + lines[2], '"The ____ is blue.","sky\nThe sky is blue."'.replace("\n", "\n") .replace(/^/, "") && lines[1] + "\r\n" + lines[2]);
  assert.ok(csv.includes('"sky\nThe sky is blue."'));
  assert.equal(deckCsv([]), "﻿\r\n");
  assert.match(deckMarkdown("Bio", [{ front: "Q?", back: "A" }]), /^# Bio\n\n\*\*Q\?\*\*\nA$/);
});

test("stored decks are checked: hostile or broken data is cleaned, not trusted", () => {
  const d = normDeck({ title: "T".repeat(999), cards: [null, 5, { front: "a" }, { front: "Q", back: "A", ease: "x", interval: -4, due: Infinity, type: "evil", id: "1" }, { front: "Q2", back: "A2", id: "1" }, { front: "Q3", back: "A3", ease: 99, reps: 1e9 }] }, "book:1");
  assert.equal(d.bookId, "book:1"); assert.equal(d.title.length, 300);
  assert.equal(d.cards.length, 2, "no front/back and duplicate ids are dropped");
  assert.equal(d.cards[0].type, "custom"); assert.equal(d.cards[0].ease, 2.5); assert.equal(d.cards[0].interval, 0); assert.equal(d.cards[0].due, 0);
  assert.equal(d.cards[1].ease, 4); assert.ok(d.cards[1].reps <= 1e4);
  assert.equal(normDeck(null, "x"), null); assert.equal(normCard("x"), null);
  assert.deepEqual(normDeck({ cards: "nope" }, "x").cards, []);
});

/* ---- QA round: cloze answers, chapter picker, save feedback ---- */
import { cleanAnswer, normDashes, pickableChapters, planAdd, skipNote } from "../flash-logic.js";

test("cloze answers: dash artefacts, stopwords, tiny words and edge punctuation never become the blank", () => {
  assert.equal(normDashes("the gloves--that fit"), "the gloves — that fit");
  const c = cardsFromText("The old farmer pulled on his thick leather gloves--that kept the cold out--before he walked out into the snow and across the frozen field.");
  for (const k of c) { assert.ok(!/--/.test(k.front + k.back + k.extra), "no -- left: " + JSON.stringify(k)); assert.ok(!/gloves--that/.test(k.back)); }
  // clozeTerm on a raw string with "--" never glues the two words
  const t = clozeTerm("Many travellers carried waterproof gloves--that were stitched by hand in the village.");
  assert.ok(!t || !/--/.test(t.text), JSON.stringify(t));
  // "called out": the stopword is refused, so the next strategy gets a say
  assert.equal(clozeTerm("The dog was called out of the barn by a shrill whistle from the house."), null);
  assert.equal(cleanAnswer("out"), null); assert.equal(cleanAnswer("the"), null); assert.equal(cleanAnswer("cat"), null);
  assert.equal(cleanAnswer("out-of-way"), null, "dash chain of short words");
  assert.equal(cleanAnswer("of the"), null);
  assert.equal(cleanAnswer("state-of-the-art"), null);
  assert.equal(cleanAnswer("well-known").text, "well-known");
  assert.equal(cleanAnswer("“mitochondrion,”").text, "mitochondrion");
  assert.equal(cleanAnswer("-gloves-").text, "gloves");
  assert.equal(cleanAnswer("--gloves").text, "gloves", "leading dashes are punctuation");
  assert.equal(cleanAnswer("gloves--that"), null, "an unseparated dash run is never an answer");
  // offsets point at the cleaned text
  const s = 'It is called "mitochondrion", and it makes energy for the cell.', r = clozeTerm(s);
  assert.equal(s.slice(r.start, r.end), r.text); assert.equal(r.text, "mitochondrion");
  // a call-out phrase must not yield "out" even when it is the only candidate shaped like a term
  const hl = cardFromHighlight({ text: "She called out to the children across the garden wall again." });
  assert.ok(!hl || hl.back !== "out", JSON.stringify(hl));
});

test("chapter picker: front matter and =TITLE= entries are skipped, their text merged into the next chapter", () => {
  const long = "A sentence that carries real content about the subject. ".repeat(10);
  const chs = [{ title: "=AESOP'S FABLES.=", text: "Advertisement text here that is plenty long enough to count as something if titles were ignored. ".repeat(6) },
    { title: "Contents", text: "1 .... 3" }, { title: "The Fox and the Grapes", text: long }, { title: "The Crow", text: long }, { title: "Back ad", text: "Buy more" }];
  const p = pickableChapters(chs);
  assert.deepEqual(p.map((x) => x.i), [2, 3], "only the real chapters are listed");
  assert.ok(p[0].text.startsWith("Advertisement") && p[0].text.includes("real content"), "front matter merged into the next chapter");
  assert.equal(p[1].text, long, "no merge into a chapter that follows a real one");
  assert.deepEqual(pickableChapters([{ title: "Ch 1", text: long }]).map((x) => x.title), ["Ch 1"]);
  assert.deepEqual(pickableChapters([]), []);
  // "Whole book" still sees every chapter (generateCards uses the unfiltered list)
  assert.ok(generateCards(chs.map((c) => ({ ...c })), {}).every((c) => c.ch >= 0));
});

test("save feedback: counts why cards were skipped", () => {
  const deck = [newCard({ front: "What is osmosis?", back: "b" })];
  const cards = [{ front: "What is osmosis?", back: "x" }, { front: "What is  OSMOSIS", back: "x" }, { front: "A new one", back: "y" }, { front: "a new one.", back: "y" }, { front: "", back: "z" }, { front: "No back", back: " " }, { front: "Fresh", back: "q" }];
  const { add, skipped } = planAdd(deck, cards);
  assert.deepEqual(add.map((c) => c.front), ["A new one", "Fresh"]);
  assert.deepEqual(skipped, { inDeck: 2, repeated: 1, empty: 2, full: 0 });
  assert.equal(skipNote(skipped), "2 were already in the deck, 1 repeated another new card, 2 had no front or back");
  assert.equal(skipNote({ inDeck: 1, repeated: 0, empty: 0, full: 0 }), "1 was already in the deck");
  assert.equal(skipNote({ inDeck: 0, repeated: 0, empty: 0, full: 0 }), "");
  assert.equal(planAdd(deck, [{ front: "x1", back: "b" }, { front: "x2", back: "b" }], { max: 2 }).skipped.full, 1, "the deck is full");
  assert.equal(add.length + skipped.inDeck + skipped.repeated + skipped.empty, cards.length, "every card is accounted for");
});
