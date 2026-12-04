import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib/r6life.js";
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);

test("gift draw: everyone gives once and receives once, rules honoured", () => {
  const { people, dupes } = L.parsePeople("Ann, Bob\nCara\nDev\nEli, Fay\nann");
  assert.equal(people.length, 6); assert.deepEqual(dupes, ["ann"]);
  const ex = L.parseExclusions("Cara > Dev\nZed > Ann\n", people);
  assert.deepEqual(ex.pairs, [["Cara", "Dev"]]); assert.deepEqual(ex.unknown, ["Zed > Ann"]);
  for (let seed = 1; seed <= 50; seed++) {
    const d = L.drawGifts(people, { exclude: ex.pairs, rng: L.mulberry(seed) });
    assert.ok(d, "draw " + seed);
    assert.deepEqual(d.map((x) => x.giver).sort(), people.map((p) => p.name).sort());
    assert.deepEqual(d.map((x) => x.receiver).sort(), people.map((p) => p.name).sort());
    for (const { giver, receiver } of d) {
      assert.notEqual(giver, receiver);
      const g = people.find((p) => p.name === giver).group, r = people.find((p) => p.name === receiver).group;
      assert.notEqual(g, r, "same household");
      assert.ok(!(giver === "Cara" && receiver === "Dev"));
      // no two people simply swap gifts when a bigger circle is possible
      assert.ok(!d.some((x) => x.giver === receiver && x.receiver === giver));
    }
  }
});
test("gift draw: impossible and tiny groups return null", () => {
  assert.equal(L.drawGifts(L.parsePeople("A, B").people), null); // one household
  assert.equal(L.drawGifts(L.parsePeople("A").people), null);
  assert.equal(L.drawGifts([]), null);
  const two = L.drawGifts(L.parsePeople("A\nB").people, { rng: L.mulberry(3) });
  assert.deepEqual(two.map((x) => x.receiver), ["B", "A"]); // with two people a swap is the only option
  assert.equal(L.drawGifts(L.parsePeople("A\nB\nC").people, { exclude: [["A", "B"], ["A", "C"]] }), null);
  assert.deepEqual(L.parsePeople(null).people, []);
});

test("bingo: 75-ball card columns, uniqueness and free centre", () => {
  for (let s = 1; s <= 20; s++) {
    const card = L.bingoCard(L.mulberry(s));
    assert.equal(card.length, 5);
    assert.equal(card[2][2], null);
    const nums = card.flat().filter((x) => x !== null);
    assert.equal(new Set(nums).size, 24);
    card.forEach((row) => row.forEach((n, c) => { if (n !== null) assert.ok(n >= c * 15 + 1 && n <= c * 15 + 15); }));
  }
  assert.equal(L.bingoLetter(1), "B"); assert.equal(L.bingoLetter(45), "N"); assert.equal(L.bingoLetter(75), "O");
  const w = L.wordBingoCard("a b c d e f g h i".split(" "), 3, { rng: L.mulberry(1) });
  assert.equal(w.rows[1][1], null); assert.equal(new Set(w.rows.flat().filter(Boolean)).size, 8);
  assert.match(L.wordBingoCard(["a", "a", "b"], 3).error, /needs 8 different words; you have 2/);
  const nofree = L.wordBingoCard("abcdefghijklmnop".split(""), 4, { rng: L.mulberry(2) });
  assert.equal(nofree.rows.flat().filter(Boolean).length, 16);
  const caller = L.makeCaller(75, L.mulberry(9));
  assert.deepEqual([...caller.order].sort((a, b) => a - b), Array.from({ length: 75 }, (_, i) => i + 1));
});

test("dice notation: parsing and errors", () => {
  const t = L.parseDice("2d6 + 3");
  assert.equal(t.length, 2); assert.equal(t[0].n, 2); assert.equal(t[0].sides, 6); assert.equal(t[1].k, 3);
  assert.equal(L.parseDice("d%")[0].sides, 100);
  assert.deepEqual(L.parseDice("4d6kh3")[0].keep, { hi: true, n: 3 });
  assert.deepEqual(L.parseDice("4d6dl1")[0].keep, { hi: true, n: 3 });
  assert.deepEqual(L.parseDice("2d20kl1")[0].keep, { hi: false, n: 1 });
  assert.equal(L.parseDice("1d20-2")[1].sign, -1);
  assert.throws(() => L.parseDice(""), /2d6/);
  assert.throws(() => L.parseDice("2d"), /Can't read/);
  assert.throws(() => L.parseDice("2d6 x"), /Can't read/);
  assert.throws(() => L.parseDice("2000d6"), /1 and 1000/);
  assert.throws(() => L.parseDice("1d1"), /2 to/);
  assert.throws(() => L.parseDice("2d6kh5"), /keep or drop/);
  assert.throws(() => L.parseDice("x".repeat(500)), /too long/);
});
test("dice notation: rolls stay in range; stats are exact", () => {
  const r = L.mulberry(7);
  for (let i = 0; i < 500; i++) {
    const a = L.rollDice(L.parseDice("3d6+2"), r).total; assert.ok(a >= 5 && a <= 20);
    const b = L.rollDice(L.parseDice("4dF"), r).total; assert.ok(b >= -4 && b <= 4);
    const k = L.rollDice(L.parseDice("4d6kh3"), r); assert.ok(k.total >= 3 && k.total <= 18); assert.equal(k.parts[0].rolls.filter((x) => x.kept).length, 3);
  }
  const s = L.diceStats(L.parseDice("2d6"));
  assert.equal(s.min, 2); assert.equal(s.max, 12); near(s.mean, 7);
  near(s.dist.find(([v]) => v === 7)[1], 6 / 36);
  near(L.chanceAtLeast(s.dist, 10), 6 / 36);
  const k = L.diceStats(L.parseDice("4d6kh3"));
  assert.equal(k.min, 3); assert.equal(k.max, 18); near(k.mean, 15869 / 1296, 1e-9); // 12.2446…
  const f = L.diceStats(L.parseDice("3dF"));
  assert.equal(f.min, -3); assert.equal(f.max, 3); near(f.mean, 0);
  const e = L.diceStats(L.parseDice("1d6!"));
  assert.equal(e.max, Infinity); near(e.mean, 4.2); assert.equal(e.dist, null);
  const big = L.diceStats(L.parseDice("1000d1000000"));
  near(big.mean, 1000 * 500000.5, 1e-3); assert.equal(big.dist, null);
  const neg = L.diceStats(L.parseDice("10-1d4"));
  assert.equal(neg.min, 6); assert.equal(neg.max, 9); near(neg.mean, 7.5);
});

test("cash counter: exact totals in minor units", () => {
  const t = L.cashTotal("USD", { "n:2000": 3, "c:10": 1, "c:5": 4, "c:1": "2" });
  assert.equal(t.total, 6032); assert.equal(t.pieces, 10);
  assert.equal(L.fmtMinor(t.total, "USD"), "$60.32");
  // 0.10 + 0.20 must be exactly 0.30
  assert.equal(L.cashTotal("EUR", { "c:10": 1, "c:20": 1 }).total, 30);
  assert.equal(L.cashTotal("JPY", { "n:10000": 2, "c:1": 3 }).total, 20003);
  assert.equal(L.fmtMinor(20003, "JPY"), "¥20,003");
  assert.equal(L.cashTotal("USD", { "c:25": -4, "c:10": "abc", "c:5": NaN, "c:1": 1.9 }).total, 1);
  assert.equal(L.cashTotal("USD", { "n:10000": 1e12 }).total, 1e7 * 10000);
  assert.equal(L.cashTotal("XXX", {}), null);
  assert.equal(L.toMinor("1,234.5", "USD"), 123450);
  assert.equal(L.toMinor("$20", "USD"), 2000);
  assert.equal(L.toMinor("-3.07", "EUR"), -307);
  assert.ok(Number.isNaN(L.toMinor("1.234", "USD")));
  assert.ok(Number.isNaN(L.toMinor("", "USD")));
  assert.equal(L.fmtMinor(-150, "GBP"), "−£1.50");
  assert.equal(L.denomLabel(25, "USD"), "25¢");
  assert.equal(L.denomLabel(2000, "USD"), "$20");
});

test("word search: every placed word reads back from the grid", () => {
  const words = ["apple", "banana", "cherry", "date", "élan", "fig", "x", "grapefruitjuice"];
  const ws = L.wordSearch(words, { size: 10, diagonal: true, backwards: true, rng: L.mulberry(4) });
  assert.equal(ws.grid.length, 10);
  for (const row of ws.grid) for (const ch of row) assert.match(ch, /^[A-Z]$/);
  for (const p of ws.placed) assert.equal(L.readWord(ws.grid, p), p.word);
  assert.ok(ws.placed.some((p) => p.word === "ELAN"));
  assert.ok(ws.skipped.includes("GRAPEFRUITJUICE"));
  assert.ok(!ws.placed.some((p) => p.word === "X"));
  const straight = L.wordSearch(["cat", "dog"], { size: 6, diagonal: false, backwards: false, rng: L.mulberry(1) });
  for (const p of straight.placed) assert.ok(["E", "S"].includes(p.dir));
  assert.equal(L.wordSearch([], { size: 999 }).size, 30);
  assert.equal(L.wordSearch(["a"], { size: "x" }).size, 12);
});
