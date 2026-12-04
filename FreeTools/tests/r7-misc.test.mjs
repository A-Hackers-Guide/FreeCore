// Round 7 audit: known-answer and edge-case tests for feels-like, bitrate, print size,
// weighted average, JSON path, speed reader, password check, speed / distance / time,
// gift draw, bingo, dice, word search, Markdown print, resume and mail merge.
import test from "node:test";
import assert from "node:assert/strict";
import * as Q from "../lib/q5.js";
import * as L from "../lib/r6life.js";
import * as D from "../lib/r6docs.js";
import { parseCSV } from "../lib/text.js";

const near = (a, b, eps = 1e-9, msg = "") => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≈ ${b} (±${eps})`);
const fast = (ms, fn) => { const t = performance.now(); const r = fn(); const dt = performance.now() - t; assert.ok(dt < ms, `took ${Math.round(dt)} ms (limit ${ms})`); return r; };

/* ------------------------------------------------------------ feels like */
test("feels like: NWS heat index, wind chill and dew point known answers", () => {
  near(Q.heatIndexF(90, 70), 106, 0.5, "heat index 90°F 70%");
  near(Q.heatIndexF(96, 55), 112, 0.6, "heat index 96°F 55%");
  // Below 80 °F the simple NWS formula is used as is (it was averaged with T a second time before).
  near(Q.heatIndexF(82, 0), 79.9, 1e-9, "simple formula");
  near(Q.heatIndexF(80, 40), 79.58, 1e-9, "simple formula");
  near(Q.windChillF(0, 15), -19, 0.5, "wind chill 0°F 15 mph");
  near(Q.windChillF(-10, 20), -35, 0.5, "wind chill −10°F 20 mph");
  near(Q.dewPointC(25, 60), 16.7, 0.05, "dew point 25°C 60%");
  near(Q.dewPointC(30, 50), 18.4, 0.1, "dew point 30°C 50%");
  const f = Q.feelsLike({ tempC: Q.fToC(90), rh: 70, windKmh: 0 });
  assert.equal(f.kind, "heat index"); near(f.feelsF, 106, 0.5); assert.equal(f.risk, "Danger");
  const c = Q.feelsLike({ tempC: Q.fToC(0), rh: 50, windKmh: 15 * 1.609344 });
  assert.equal(c.kind, "wind chill"); near(c.feelsF, -19, 0.5); assert.equal(c.risk, "Frostbite in about 30 minutes");
  // Extremes stay finite; RH 0 has no dew point (and no comfort text) rather than NaN text.
  for (const [t, rh, w] of [[60, 100, 0], [-90, 0, 400], [45, 0, 0], [1e300, 50, 0]]) {
    const r = Q.feelsLike({ tempC: t, rh, windKmh: w });
    assert.ok(r && typeof r.kind === "string");
    if (Math.abs(t) < 1e6) assert.ok(Number.isFinite(r.feelsC));
  }
  assert.equal(Q.feelsLike({ tempC: 45, rh: 0 }).comfort, "");
});

/* ------------------------------------------------------- bitrate / print */
test("bitrate: 5000 kbps for 60 s is 37.5 MB and the inverses agree", () => {
  assert.equal(Q.mediaSize(5000, 60), 37.5e6);
  assert.equal(Q.mediaSize(128, 3600), 57.6e6);
  near(Q.videoBitrateFor(37.5e6, 60, 0, 0), 5000);
  near(Q.videoBitrateFor(37.5e6, 60, 128, 0), 4872);
  near(Q.durationFor(37.5e6, 5000), 60);
  assert.ok(Number.isNaN(Q.mediaSize(-1, 60)) && Number.isNaN(Q.durationFor(1e6, 0)) && Number.isNaN(Q.videoBitrateFor(0, 60)));
  assert.equal(Q.mediaSize(1e300, 1e300), Infinity); // the UI shows "—" for non-finite sizes
});
test("print size: 3000 × 2000 px at 300 dpi is 10 × 6.67 in", () => {
  const p = Q.printSize(3000, 2000, 300);
  near(p.wIn, 10); near(p.hIn, 20 / 3); near(p.wCm, 25.4); near(p.hCm, 16.933, 1e-3); near(p.mp, 6);
  assert.equal(p.quality, "Excellent (photo quality)");
  assert.equal(Q.printQuality(150), "Fair: fine for posters seen from a step back");
  assert.deepEqual(Q.pixelsFor(4, 6, 300), { w: 1200, h: 1800, mp: 2.16 });
  // A tiny print never asks for 0 pixels.
  assert.deepEqual(Q.pixelsFor(0.001, 0.001, 1), { w: 1, h: 1, mp: 1e-6 });
  assert.equal(Q.printSize(NaN, 10, 300), null); assert.equal(Q.printSize(10, 10, 0), null);
});

/* ------------------------------------------------------ weighted average */
test("weighted average: known answers, zero / negative weights, huge values", () => {
  near(Q.weightedMean([80, 90, 70], [20, 30, 50]).mean, 78);
  near(Q.weightedMean([3.7, 3.0, 4.0], [3, 4, 2]).mean, (3.7 * 3 + 12 + 8) / 9);
  const z = Q.weightedMean([100, 50, 60], [0, 1, 1]);
  assert.equal(z.mean, 55); assert.equal(z.count, 2, "a zero weight is not a value used");
  assert.equal(Q.weightedMean([100, 50], [-5, 1]).mean, 50);
  assert.equal(Q.weightedMean([1, 2], [-1, 0]), null);
  assert.equal(Q.weightedMean([], []), null);
  // 1e308 × 10 overflows a plain sum: the mean must still be 1e308, not Infinity.
  const big = Q.weightedMean([1e308, 1e308], [10, 10]);
  assert.ok(Number.isFinite(big.mean)); near(big.mean / 1e308, 1, 1e-12);
  near(Q.weightedMean([1e308, -1e308], [1, 1]).mean, 0, 1e292);
  assert.deepEqual(Q.parseWeightedLines("1e+3 x 2\n+5, 1\n2.5e-1 @ 50%\n1.2.3 x 4"), [[1000, 2], [5, 1], [0.25, 50]]);
  near(Q.percentError(9.5, 10), 5); near(Q.percentChange(50, 75), 50); near(Q.percentDifference(10, 20), 200 / 3);
});

/* ------------------------------------------------------------- JSON path */
const BOOKS = { store: { book: [
  { category: "reference", author: "Nigel Rees", title: "Sayings of the Century", price: 8.95 },
  { category: "fiction", author: "Evelyn Waugh", title: "Sword of Honour", price: 12.99 },
  { category: "fiction", author: "Herman Melville", title: "Moby Dick", isbn: "0-553-21311-3", price: 8.99 },
  { category: "fiction", author: "J. R. R. Tolkien", title: "The Lord of the Rings", isbn: "0-395-19395-8", price: 22.99 }],
  bicycle: { color: "red", price: 19.95 } } };
const jv = (p, d = BOOKS) => Q.jsonPath(d, p).map((x) => x.value);
test("JSON path: the classic bookstore examples", () => {
  const authors = ["Nigel Rees", "Evelyn Waugh", "Herman Melville", "J. R. R. Tolkien"];
  assert.deepEqual(jv("$.store.book[*].author"), authors);
  assert.deepEqual(jv("$..author"), authors);
  assert.equal(jv("$.store.*").length, 2);
  assert.deepEqual(jv("$.store..price"), [8.95, 12.99, 8.99, 22.99, 19.95]);
  assert.deepEqual(jv("$..book[2].title"), ["Moby Dick"]);
  assert.deepEqual(jv("$..book[-1:].title"), ["The Lord of the Rings"]);
  assert.deepEqual(jv("$..book[0,1].title"), ["Sayings of the Century", "Sword of Honour"]);
  assert.deepEqual(jv("$..book[:2].title"), ["Sayings of the Century", "Sword of Honour"]);
  assert.deepEqual(jv("$..book[?(@.isbn)].title"), ["Moby Dick", "The Lord of the Rings"]);
  assert.deepEqual(jv("$.store.book[?(@.price<10)].title"), ["Sayings of the Century", "Moby Dick"]);
  assert.deepEqual(jv("$..book[?(@.price <= 12.99 && @.category == 'fiction')].title"), ["Sword of Honour", "Moby Dick"]);
  // $..* is every member and element below the root: 1 store + 1 book array + 1 bicycle + 4 books + 18 book fields + 2 bicycle fields.
  assert.equal(jv("$..*").length, 27);
  assert.equal(Q.jsonPath(BOOKS, "$..book[3].isbn")[0].path, "$.store.book[3].isbn");
});
test("JSON path: slices follow the standard rules, including negative steps", () => {
  const a = [0, 1, 2, 3, 4, 5];
  assert.deepEqual(jv("$[::-1]", a), [5, 4, 3, 2, 1, 0]);
  assert.deepEqual(jv("$[::-2]", a), [5, 3, 1]);
  assert.deepEqual(jv("$[4:1:-1]", a), [4, 3, 2]);
  assert.deepEqual(jv("$[1:-10:-1]", a), [1, 0]); // the end clamps to "before the first item"
  assert.deepEqual(jv("$[-10::-1]", a), []); // the start clamps to "before the first item"
  assert.deepEqual(jv("$[10:2:-1]", a), [5, 4, 3]);
  assert.deepEqual(jv("$[-2:]", a), [4, 5]);
  assert.deepEqual(jv("$[-10:2]", a), [0, 1]);
  assert.deepEqual(jv("$[1:5:2]", a), [1, 3]);
  assert.deepEqual(jv("$[::0]", a), []); // step 0 selects nothing (it used to act like step 1)
  assert.deepEqual(jv("$[10:]", a), []);
  assert.deepEqual(jv("$[2:2]", a), []);
});
test("JSON path: filters compare like with like and quoted && / || are text", () => {
  const d = [{ a: "9" }, { a: 5 }, { a: "x && y" }, { a: "p || q" }, { b: 1 }, { a: null }];
  assert.deepEqual(jv("$[?(@.a < 10)]", d), [{ a: 5 }]); // "9" < 10 is not a number comparison
  assert.deepEqual(jv("$[?(@.a == 'x && y')]", d), [{ a: "x && y" }]);
  assert.deepEqual(jv("$[?(@.a == 'p || q')]", d), [{ a: "p || q" }]);
  assert.deepEqual(jv("$[?(@.a == null)]", d), [{ a: null }]);
  assert.deepEqual(jv("$[?(@.constructor)]", d), []); // inherited properties don't "exist"
  assert.deepEqual(jv("$[?(@.length)]", [[1, 2], "ab", { length: 3 }]), [{ length: 3 }]);
  assert.deepEqual(jv("$[?(@.a =~ /^X/i)]", d), [{ a: "x && y" }]);
  assert.deepEqual(jv("$[?(!@.a)]", d), [{ b: 1 }]);
});
test("JSON path: huge inputs give a readable error, never a stack overflow", () => {
  const huge = Array.from({ length: 300000 }, (_, i) => i);
  assert.throws(() => Q.jsonPath(huge, "$[*]"), /Too many matches/);
  assert.equal(fast(3000, () => Q.jsonPath(huge.slice(0, 100000), "$[*]")).length, 100000);
  assert.equal(Q.jsonPath(huge, "$[-1]")[0].value, 299999);
  let deep = {}; const root = deep; for (let i = 0; i < 5000; i++) { deep.x = {}; deep = deep.x; }
  assert.ok(Q.jsonPath(root, "$..x").length > 0);
  for (const bad of ["$[", "$[?(@.a < )]", "$[?(@.a === 1)]", "$.a b", "$[1:2:3:4]", "$[?(@.a =~ /(/)]"]) assert.throws(() => Q.jsonPath(BOOKS, bad), Error);
  assert.deepEqual(Q.jsonPath(null, "$.a"), []);
  assert.deepEqual(Q.jsonPath(undefined, "$"), [{ path: "$", value: undefined }]);
});

/* ---------------------------------------------- speed reader / passwords */
test("speed reader: 1 MB of text is quick and every number is finite", () => {
  const text = "Lorem ipsum dolor sit amet, consectetur. ".repeat(25000);
  const toks = fast(3000, () => Q.rsvpTokens(text));
  assert.equal(toks.length, 150000);
  const ms = Q.readingTimeMs(toks, 300);
  assert.ok(Number.isFinite(ms) && ms > 0);
  assert.ok(!/NaN|undefined|Infinity/.test(Q.fmtHMS(ms / 1000)));
  assert.equal(Q.readingTimeMs([], 300), 0);
  assert.deepEqual(Q.splitAtOrp("—"), ["", "—", ""]);
  assert.deepEqual(Q.splitAtOrp(""), ["", "", ""]);
});
test("password check: very long passwords read as 'forever', not '—'", () => {
  const r = Q.passwordStrength("x7#Kq9!mZ2@vL5$w".repeat(80));
  assert.equal(r.guesses, Infinity); assert.equal(r.score, 4);
  assert.equal(Q.crackTime(r.guesses, 1e10), "millions of years or more");
  assert.equal(Q.crackTime(r.guesses, 100 / 3600), "millions of years or more");
  assert.equal(Q.crackTime(Infinity, 0), "—");
  assert.equal(Q.crackTime(-Infinity, 1), "—");
  assert.equal(Q.crackTime(2 * 86400 * 10, 10), "about 1 day");
  assert.ok(fast(2000, () => Q.passwordStrength("ab1!".repeat(250))).bits > 0);
  assert.equal(Q.passwordStrength("letmein").common, true);
});

/* ------------------------------------------------ speed, distance, time */
test("speed / distance / time: run-together durations and huge values", () => {
  assert.equal(Q.parseHMS("1h20m"), 4800);
  assert.equal(Q.parseHMS("2m30s"), 150);
  assert.equal(Q.parseHMS("1d 2h"), 93600);
  assert.equal(Q.parseHMS("1 hour 5 minutes"), 3900);
  assert.equal(Q.parseHMS("45s"), 45);
  assert.ok(Number.isNaN(Q.parseHMS("10ms")) && Number.isNaN(Q.parseHMS("1h apples")) && Number.isNaN(Q.parseHMS("1e300")));
  assert.equal(Q.solveSDT({ distance: 100, speed: 50 }).time, 7200);
  near(Q.solveSDT({ distance: 42.195, time: 2 * 3600 + 35 * 60 }).speed, 16.334, 1e-3);
  near(Q.solveSDT({ speed: 60, sUnit: "mph", time: 1800, dUnit: "mi" }).distance, 30, 1e-9);
  assert.equal(Q.fmtHMS(90061), "1d 01:01:01");
  for (const s of [1e300, 1e20, 86400 * 1e6, Number.MAX_VALUE]) assert.doesNotMatch(Q.fmtHMS(s), /e\+|NaN|Infinity|undefined/);
  assert.equal(Q.fmtHMS(Infinity), "—");
});

/* ------------------------------------------------------------- gift draw */
const isValidDraw = (people, d, exclude = []) => {
  assert.ok(d, "a draw");
  const g = new Map(people.map((p) => [p.name, p.group]));
  assert.deepEqual(d.map((x) => x.giver).sort(), people.map((p) => p.name).sort());
  assert.deepEqual(d.map((x) => x.receiver).sort(), people.map((p) => p.name).sort());
  for (const { giver, receiver } of d) {
    assert.notEqual(giver, receiver, "nobody draws themselves");
    assert.notEqual(g.get(giver), g.get(receiver), "nobody draws their household");
    assert.ok(!exclude.some(([a, b]) => a === giver && b === receiver), "rules honoured");
  }
};
test("gift draw: 1000 people, households and rules, quickly", () => {
  const many = L.parsePeople(Array.from({ length: 1000 }, (_, i) => (i % 4 === 0 ? `P${i}, P${i}b` : `P${i}`)).join("\n")).people;
  const d = fast(4000, () => L.drawGifts(many, { rng: L.mulberry(5) }));
  isValidDraw(many, d);
  assert.ok(!d.some((x) => d.find((y) => y.giver === x.receiver).receiver === x.giver), "no pairs swap gifts");
  const { people } = L.parsePeople("Ann, Ben\nCara\nDev, Eli\nFay\nGus\nHal, Ivy, Jo");
  const ex = [["Cara", "Gus"], ["Gus", "Cara"], ["Fay", "Ann"]];
  for (let s = 1; s <= 40; s++) isValidDraw(people, L.drawGifts(people, { exclude: ex, rng: L.mulberry(s) }), ex);
  // Two households of two: a 4-person circle is possible, so nobody swaps.
  const four = L.parsePeople("A, B\nC, D").people;
  for (let s = 1; s <= 20; s++) { const r = L.drawGifts(four, { rng: L.mulberry(s) }); isValidDraw(four, r); assert.ok(!r.some((x) => r.find((y) => y.giver === x.receiver).receiver === x.giver)); }
  // Different seeds give different draws.
  const p8 = L.parsePeople("a\nb\nc\nd\ne\nf\ng\nh").people;
  assert.ok(new Set(Array.from({ length: 20 }, (_, s) => JSON.stringify(L.drawGifts(p8, { rng: L.mulberry(s + 1) })))).size > 5);
});
test("gift draw: impossible rules are reported at once, with a reason", () => {
  const six = L.parsePeople("A\nB\nC\nD\nE\nF").people;
  const nobodyToA = six.filter((p) => p.name !== "A").map((p) => [p.name, "A"]);
  assert.equal(fast(500, () => L.drawGifts(six, { exclude: nobodyToA })), null);
  assert.match(L.drawProblem(six, nobodyToA), /Nobody can give to A/);
  const aToNobody = six.filter((p) => p.name !== "A").map((p) => ["A", p.name]);
  assert.match(L.drawProblem(six, aToNobody), /^A can't give to anyone/);
  // A household of more than half the people can never work.
  const big = L.parsePeople(Array.from({ length: 300 }, (_, i) => `Q${i}`).join("\n") + "\n" + Array.from({ length: 301 }, (_, i) => `R${i}`).join(", ")).people;
  assert.equal(fast(3000, () => L.drawGifts(big)), null);
  assert.match(L.drawProblem(big), /301 of the 601 people/);
  // Hall's condition failing without any single blocked person: A, B and C may only give to D.
  const abc = L.parsePeople("A\nB\nC\nD\nE").people;
  const only = [];
  for (const g of ["A", "B", "C"]) for (const r of ["A", "B", "C", "E"]) if (g !== r) only.push([g, r]);
  assert.equal(L.drawGifts(abc, { exclude: only }), null);
  assert.match(L.drawProblem(abc, only), /No draw works/);
  assert.equal(L.drawProblem(six), null);
  const tooMany = L.parsePeople(Array.from({ length: L.MAX_DRAW + 1 }, (_, i) => `N${i}`).join("\n")).people;
  assert.equal(L.drawGifts(tooMany), null);
  assert.match(L.drawProblem(tooMany), /up to 2,000 people/);
});
test("gift draw: rules with names containing x, arrows and extra spaces", () => {
  const { people } = L.parsePeople("Alex\nMax\nRex Lee\nXena\nAnn");
  const r = L.parseExclusions("Alex > Max\nMax -> Xena\nRex   Lee x Ann\nXena → Alex\nAnn != Rex Lee\nnobody > Ann", people);
  assert.deepEqual(r.pairs, [["Alex", "Max"], ["Max", "Xena"], ["Rex Lee", "Ann"], ["Xena", "Alex"], ["Ann", "Rex Lee"]]);
  assert.deepEqual(r.unknown, ["nobody > Ann"]);
  assert.deepEqual(L.parsePeople("").people, []);
  assert.equal(L.parsePeople("x".repeat(1e6)).people[0].name.length, 60);
});

/* ----------------------------------------------------------------- bingo */
test("bingo: caller covers 1-75 once; word cards never repeat a word", () => {
  for (let s = 1; s <= 10; s++) {
    const c = L.makeCaller(75, L.mulberry(s));
    assert.equal(new Set(c.order).size, 75); assert.ok(c.order.every((n) => n >= 1 && n <= 75 && L.bingoLetter(n)));
    const w = L.wordBingoCard(Array.from({ length: 30 }, (_, i) => "w" + i), 5, { rng: L.mulberry(s) });
    const flat = w.rows.flat(); assert.equal(flat.filter((x) => x === null).length, 1); assert.equal(new Set(flat.filter(Boolean)).size, 24);
  }
  assert.ok(L.wordBingoCard([], 3).error);
  assert.equal(L.bingoLetter(0), ""); assert.equal(L.bingoLetter(76), "");
});

/* ------------------------------------------------------------------ dice */
test("dice: exact distributions and means", () => {
  const two = L.diceStats(L.parseDice("2d6"));
  assert.equal(two.dist.length, 11);
  for (const [s, p] of two.dist) near(p, (6 - Math.abs(s - 7)) / 36, 1e-12, "2d6 P(" + s + ")");
  near(L.chanceAtLeast(two.dist, 7), 21 / 36, 1e-12);
  const kh = L.diceStats(L.parseDice("4d6kh3"));
  near(kh.mean, 15869 / 1296, 1e-9); assert.equal(kh.min, 3); assert.equal(kh.max, 18); assert.equal(kh.meanExact, true);
  near(L.diceStats(L.parseDice("4d6dl1")).mean, 15869 / 1296, 1e-9);
  near(L.diceStats(L.parseDice("4d6kl3")).mean, 21 - 15869 / 1296, 1e-9);
  const s3 = L.diceStats(L.parseDice("3d6+2"));
  assert.equal(s3.min, 5); assert.equal(s3.max, 20); near(s3.mean, 12.5, 1e-9);
  const pct = L.diceStats(L.parseDice("d%"));
  assert.equal(pct.min, 1); assert.equal(pct.max, 100); assert.equal(pct.dist.length, 100); near(pct.dist[0][1], 0.01, 1e-12);
  const f = L.diceStats(L.parseDice("4dF"));
  assert.equal(f.min, -4); assert.equal(f.max, 4); near(f.dist.find(([s]) => s === 0)[1], 19 / 81, 1e-12); near(f.mean, 0, 1e-12);
  const adv = L.diceStats(L.parseDice("2d20kh1"));
  near(adv.mean, 13.825, 1e-9);
  near(L.diceStats(L.parseDice("2d20kl1")).mean, 7.175, 1e-9);
});
test("dice: keep-highest mean without enumerating (8d6kh3 checked by brute force)", () => {
  let sum = 0, n = 0;
  const v = new Array(8).fill(1);
  for (;;) {
    const top = [...v].sort((a, b) => b - a); sum += top[0] + top[1] + top[2]; n++;
    let k = 0; while (k < 8 && ++v[k] === 7) { v[k] = 1; k++; }
    if (k === 8) break;
  }
  const s = L.diceStats(L.parseDice("8d6kh3"));
  assert.equal(s.dist, null); assert.equal(s.meanExact, true);
  near(s.mean, sum / n, 1e-9);
  near(L.diceStats(L.parseDice("8d6kl3")).mean, 21 - sum / n, 1e-9);
});
test("dice: exploding dice are bounded in practice and their range is open-ended", () => {
  const e = L.diceStats(L.parseDice("d6!"));
  assert.equal(e.min, 1); assert.equal(e.max, Infinity); near(e.mean, 4.2, 1e-12);
  const neg = L.diceStats(L.parseDice("10-d6!"));
  assert.equal(neg.min, -Infinity); assert.equal(neg.max, 9); near(neg.mean, 5.8, 1e-12);
  // A random source that always rolls the top face can't loop forever.
  const r = fast(2000, () => L.rollDice(L.parseDice("1000d2!"), () => 0.9999999));
  assert.ok(Number.isFinite(r.total)); assert.equal(r.total, 1000 * 2 * 101);
  const k = L.diceStats(L.parseDice("4d6!kh3"));
  assert.equal(k.meanExact, false); assert.ok(k.mean > 12.24 && k.mean < 16);
});
test("dice: big rolls never freeze; bad input gives readable errors", () => {
  for (const src of ["1000d20", "200d100", "1000d6", "1000d6kh3", "1000d6kh999+1000d6kh999+1000d6kh999+1000d6kh999+1000d6kh999", "1000d1000000kh500", "1000d6!kh10", "7d6kh3", "20d20kl5"]) {
    const s = fast(2500, () => L.diceStats(L.parseDice(src)));
    assert.ok(Number.isFinite(s.mean) && Number.isFinite(s.min), src);
    assert.ok(s.mean >= s.min && s.mean <= s.max, src);
  }
  near(L.diceStats(L.parseDice("1000d6kh3")).mean, 18, 1e-6);
  near(L.diceStats(L.parseDice("1000d20")).mean, 10500, 1e-6);
  const r = L.rollDice(L.parseDice("1000d6+1000d6+1000d6+1000d6+1000d6+1000d6+1000d6+1000d6+1000d6+1000d6"), L.mulberry(1));
  assert.ok(r.total >= 10000 && r.total <= 60000);
  for (const bad of ["10000d6", "d0", "d1", "3d6kh0", "4d6kh5", "4dF!", "2d6++3", "abc", "", "d" + "9".repeat(400)]) assert.throws(() => L.parseDice(bad), Error, bad);
});

/* ----------------------------------------------------------- word search */
test("word search: every claimed word reads back; nothing is silently dropped", () => {
  const words = ["planet", "comet", "orbit", "galaxy", "nebula", "rocket", "moon", "star", "meteor", "crater", "Ünïcödé", "a", "", "42"];
  for (let s = 1; s <= 25; s++) {
    const ws = L.wordSearch(words, { size: 8 + (s % 10), diagonal: s % 2 === 0, backwards: s % 3 === 0, rng: L.mulberry(s) });
    for (const p of ws.placed) assert.equal(L.readWord(ws.grid, p), p.word);
    for (const p of ws.placed) assert.equal(L.readWord(ws.solution, p), p.word);
    for (const row of ws.grid) { assert.equal(row.length, ws.size); for (const ch of row) assert.match(ch, /^[A-Z]$/); }
    assert.equal(ws.placed.length + ws.skipped.length, 11, "every usable word is placed or listed as skipped");
  }
  const many = Array.from({ length: 80 }, (_, i) => "W" + String.fromCharCode(65 + (i % 26)) + String.fromCharCode(65 + Math.floor(i / 26)));
  const ws = L.wordSearch(many, { size: 30, rng: L.mulberry(2) });
  assert.equal(ws.placed.length + ws.skipped.length, 80);
  assert.ok(ws.skipped.length >= 20);
  const huge = fast(3000, () => L.wordSearch(["long".repeat(60), "cat", "dog"], { size: 200, rng: L.mulberry(1) }));
  assert.equal(huge.size, 30); assert.equal(huge.grid.length, 30); assert.ok(huge.skipped.includes("LONG".repeat(60)));
  assert.equal(L.wordSearch(null).placed.length, 0);
  assert.equal(L.wordSearch(["ab"], { size: -5 }).size, 5);
});

/* ------------------------------------------------------- Markdown / resume */
test("Markdown print: title text, default margin, huge and hostile input", () => {
  const html = D.markdownPrintHTML("# Q&A <now>\n\ntext");
  assert.match(html, /<title>Q&amp;A &lt;now&gt;<\/title>/);
  assert.match(D.markdownPrintHTML("x", { margin: NaN }), /margin: 18mm/);
  assert.match(D.markdownPrintHTML("x", { margin: "" }), /margin: 18mm/);
  assert.match(D.markdownPrintHTML("x", { margin: 0 }), /margin: 0mm/);
  const deep = D.markdownPrintHTML(">".repeat(200000) + " hi");
  assert.match(deep, /<\/html>$/);
  const big = fast(4000, () => D.markdownPrintHTML("## Part\n\nSome *text* with `code` and [a link](https://example.com).\n\n".repeat(15000)));
  assert.ok(big.length > 1e6); assert.match(big, /id="part-15000"/);
  assert.doesNotMatch(D.markdownPrintHTML("<img src=x onerror=alert(1)>"), /<img src=x/);
  for (const v of [undefined, null, 0, {}, []]) assert.match(D.markdownPrintHTML(v), /<\/html>$/);
});
test("resume: odd saved data never throws", () => {
  const html = D.resumeHTML({ name: "Pat", experience: [null, { title: "Cook" }, 5], education: "not a list", extra: [null, { title: "Hobbies", body: "Cycling" }] });
  assert.match(html, /<strong>Cook<\/strong>/); assert.match(html, /<h2>Hobbies<\/h2>/);
  assert.doesNotMatch(html, /undefined|NaN|null/);
  for (const l of Object.keys(D.RESUME_LAYOUTS)) assert.doesNotMatch(D.resumeHTML({}, l), /undefined|NaN/);
  assert.match(D.resumeHTML("text"), /Your Name/);
});

/* ------------------------------------------------------------ mail merge */
test("mail merge: quoted CSV, duplicate and odd headers, missing fields", () => {
  const rows = parseCSV('﻿First  Name,city,note\n"Smith, John",Oslo,"He said ""hi""\nthen left"\nAnn,,\n');
  const [head, ...body] = rows;
  const r = D.mergeRows("Dear {{first name}} of {{City|nowhere}}: {{note}}{{missing}}", head, body);
  assert.deepEqual(r.outputs, ['Dear Smith, John of Oslo: He said "hi"\nthen left', "Dear Ann of nowhere: "]);
  assert.deepEqual(r.missingFields, ["missing"]);
  assert.equal(r.blanks, 3); // Ann's note, and {{missing}} twice
  const dup = D.mergeRows("{{name}} / {{Name|?}}", ["name", "Name", "x"], [["", "Bob", "1"], ["Al", "Zed", "2"], ["", "", "3"]]);
  assert.deepEqual(dup.outputs, ["Bob / Bob", "Al / Al", " / ?"]);
  assert.deepEqual(dup.duplicateHeaders, ["Name"]);
  // Values that look like placeholders are not expanded again; "$&" is literal text.
  assert.deepEqual(D.mergeRows("{{a}}", ["a", "b"], [["{{b}} $& $1", "no"]]).outputs, ["{{b}} $& $1"]);
  assert.deepEqual(D.templateFields("{{ }} {{a|b}} {{  a  }} {{c d}}"), ["a", "c d"]);
  assert.deepEqual(D.mergeRows("{{a}}", null, null).outputs, []);
  assert.deepEqual(D.mergeRows("{{a}}", ["a"], [null, ["x"], "bad"]).outputs, ["x"]);
  const csv = "id,name\n" + Array.from({ length: 40000 }, (_, i) => `${i},"Person, ${i}"`).join("\n");
  const big = fast(4000, () => { const [h, ...b] = parseCSV(csv); return D.mergeRows("Hi {{name}} #{{id}}", h, b); });
  assert.equal(big.outputs.length, 5000); assert.ok(big.truncated); assert.equal(big.outputs[4999], "Hi Person, 4999 #4999");
});
