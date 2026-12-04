// Pure-logic tests for games/*.js (no DOM). Run: node --test tests/games.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { makeRng } from "../engine/rng.js";
import { GAMES } from "../games/index.js";
import { scoreFor, applyAnswer, newStats, numericValue, loseLife } from "../games/common.js";
import { RACE, newCar, raceBoost, raceStall, raceStep, paceTime } from "../games/race.js";
import { reachable, solve, makePuzzle, evalExpr, applyOp, LEVELS } from "../games/target.js";
import { lineRange, indexToPct, pctToIndex, indexValue, tickLabel, showLabel } from "../games/numberline.js";
import { buildDeck, pickPairs, isMatch, pairsForLevel, memoryScore } from "../games/memory.js";
import { towerWave, pickTarget, advanceCreatures, TOWER } from "../games/tower.js";
import { caught, columns, fallTime, moveBasket, CATCH } from "../games/catch.js";
import { riseTime, duelPop, bubbleWinner } from "../games/bubble.js";
import { duelStart, duelBuzz, duelAnswer, duelTimeout, duelNext, duelWinner, DUEL, botAccuracy } from "../games/quiz.js";
import { newClimb, climb, lavaStep, LAVA } from "../games/lava.js";

test("game modules follow the game API", () => {
  assert.ok(GAMES.length >= 8);
  const ids = new Set();
  for (const g of GAMES) {
    assert.ok(g.id && !ids.has(g.id), "unique id " + g.id); ids.add(g.id);
    for (const k of ["name", "icon", "desc", "howTo", "art"]) assert.equal(typeof g[k], "string", g.id + "." + k);
    assert.ok(g.art.startsWith("<svg"), g.id + " art is svg");
    assert.ok(["choice", "typed", "both"].includes(g.input), g.id + " input");
    assert.ok(Array.isArray(g.players) && g.players.every((p) => p === 1 || p === 2));
    assert.equal(typeof g.mount, "function");
  }
  for (const id of ["race", "bubble", "quiz"]) assert.ok(GAMES.find((g) => g.id === id).players.includes(2), id + " has 2-player mode");
});

test("scoring and lives rules", () => {
  assert.equal(scoreFor(1, 1), 10);
  assert.equal(scoreFor(3, 1), 14);
  assert.equal(scoreFor(50, 1), 20, "streak bonus caps");
  assert.ok(scoreFor(1, 5) > scoreFor(1, 1), "higher level scores more");
  let s = newStats(3);
  s = applyAnswer(s, true, 1);
  s = applyAnswer(s, true, 1);
  assert.deepEqual([s.correct, s.streak, s.score, s.lives], [2, 2, 22, 3]);
  s = applyAnswer(s, false, 1);
  assert.deepEqual([s.wrong, s.streak, s.lives, s.best], [1, 0, 2, 2]);
  s = applyAnswer(s, false, 1, { loseLife: false });
  assert.equal(s.lives, 2);
  s = applyAnswer(applyAnswer(s, false), false);
  assert.equal(s.lives, 0, "lives never go below zero");
  s = applyAnswer(s, false);
  assert.equal(s.lives, 0);
  assert.equal(newStats().lives, null);
  assert.equal(applyAnswer(newStats(), false).lives, null, "no-lives games stay null");
  assert.equal(loseLife(newStats(1)).lives, 0);
});

test("numericValue reads numeric answer kinds", () => {
  assert.equal(numericValue({ kind: "num", value: 12 }), 12);
  assert.equal(numericValue({ kind: "frac", n: 3, d: 4 }), 0.75);
  assert.equal(numericValue({ kind: "money", value: 1.25 }), 1.25);
  assert.equal(numericValue({ kind: "choice", index: 1 }), null);
  assert.equal(numericValue({ kind: "text", accept: ["even"] }), null);
  assert.equal(numericValue(null), null);
});

test("racing progress math", () => {
  const c = newCar();
  assert.equal(raceStep(c, 1), false);
  assert.ok(Math.abs(c.pos - RACE.cruise) < 1e-9, "cruise speed alone");
  // a boost adds about boost/decay track lengths
  const a = newCar(); raceBoost(a, 1);
  for (let i = 0; i < 600; i++) raceStep(a, 0.05);
  const gain = a.pos - RACE.cruise * 30;
  assert.ok(Math.abs(gain - RACE.boost / RACE.decay) < 0.01, "boost distance " + gain);
  // a steady answerer (one right answer every 3 s) finishes in a sensible number of answers
  const sim = (every) => { const k = newCar(); let n = 0, t = 0, streak = 0; while (k.pos < 1 && t < 600) { if (t % every < 0.05) { raceBoost(k, ++streak); n++; } raceStep(k, 0.05); t = +(t + 0.05).toFixed(2); } return { n, t }; };
  const r = sim(3);
  assert.ok(r.n >= 6 && r.n <= 14, "answers to finish: " + r.n);
  assert.ok(r.t < paceTime(1), "steady player beats the level-1 pace car");
  // stall stops the car, then it recovers
  const s = newCar(); raceBoost(s); raceStall(s);
  const p0 = s.pos; raceStep(s, RACE.stall / 2);
  assert.equal(s.pos, p0, "stalled car doesn't move");
  raceStep(s, RACE.stall); raceStep(s, 1);
  assert.ok(s.pos > p0, "car moves again after the stall");
  // speed is capped and progress never exceeds 1
  const f = newCar(); for (let i = 0; i < 50; i++) raceBoost(f, 9);
  assert.ok(f.v <= RACE.max);
  for (let i = 0; i < 4000; i++) raceStep(f, 0.05);
  assert.equal(f.pos, 1);
  assert.ok(paceTime(5) < paceTime(1));
});

test("target solver finds known solutions and rejects impossible ones", () => {
  const all = ["+", "-", "*", "/"];
  const e = solve([4, 7, 8, 8], 24, all);
  assert.ok(e, "4 7 8 8 → 24");
  assert.equal(evalExpr(e), 24);
  assert.equal(solve([1, 1, 1, 1], 24, all), null, "1 1 1 1 can't make 24");
  assert.equal(solve([1, 2, 3, 4], 10, ["+"]).replace(/[()]/g, "").split("+").map(Number).reduce((a, b) => a + b), 10);
  assert.equal(applyOp(3, "-", 5), null, "no negatives");
  assert.equal(applyOp(7, "/", 2), null, "exact division only");
  assert.equal(applyOp(8, "/", 0), null);
  assert.equal(applyOp(8, "/", 2), 4);
  // every reachable expression evaluates to its value and uses each number once
  for (const [v, ex] of reachable([3, 5, 6, 2], all)) {
    assert.equal(evalExpr(ex), v, ex);
    assert.deepEqual(ex.match(/\d+/g).map(Number).sort(), [2, 3, 5, 6]);
  }
});

test("every generated target puzzle is solvable within its level's rules", () => {
  for (let level = 1; level <= 5; level++) {
    const L = LEVELS[level];
    for (let seed = 1; seed <= 60; seed++) {
      const p = makePuzzle(makeRng(seed * 31 + level), level);
      assert.equal(p.nums.length, 4);
      for (const n of p.nums) assert.ok(n >= L.lo && n <= L.hi, `number ${n} in range at level ${level}`);
      assert.ok(p.target >= L.tmin && p.target <= L.tmax, `target ${p.target} in range at level ${level}`);
      assert.ok(p.solution, `solution exists for ${p.nums} → ${p.target}`);
      assert.equal(evalExpr(p.solution), p.target, p.solution);
      assert.deepEqual(p.solution.match(/\d+/g).map(Number).sort((a, b) => a - b), p.nums.slice().sort((a, b) => a - b), "uses all four numbers once");
      const used = new Set((p.solution.match(/[+−×÷]/g) || []).map((c) => ({ "+": "+", "−": "-", "×": "*", "÷": "/" })[c]));
      for (const o of used) assert.ok(L.ops.includes(o), `op ${o} allowed at level ${level}`);
      // independent re-check with a fresh solver call
      assert.ok(solve(p.nums, p.target, L.ops));
    }
  }
  // levels change the ranges
  const avg = (lv) => { let s = 0; for (let i = 0; i < 30; i++) s += makePuzzle(makeRng(1000 + i), lv).target; return s / 30; };
  assert.ok(avg(5) > avg(1) * 2);
});

test("number line position mapping", () => {
  const r = makeRng(7);
  for (let level = 1; level <= 5; level++) for (let i = 0; i < 200; i++) {
    const v = r.int(-60, 400);
    const rg = lineRange({ kind: "num", value: v }, r, level);
    assert.ok(rg.minI < rg.vi && rg.vi < rg.maxI, "answer strictly inside the line");
    assert.equal(indexValue(rg.vi, rg), v);
    assert.equal(pctToIndex(indexToPct(rg.vi, rg), rg), rg.vi, "round trip");
    assert.equal(indexToPct(rg.minI, rg), 0);
    assert.equal(indexToPct(rg.maxI, rg), 1);
    assert.ok(showLabel(rg.minI, rg) && showLabel(rg.maxI, rg), "ends labelled");
  }
  const rg = lineRange({ kind: "num", value: 5 }, makeRng(1), 1);
  assert.equal(pctToIndex(-1, rg), rg.minI, "clamped low");
  assert.equal(pctToIndex(2, rg), rg.maxI, "clamped high");
  // fractions sit on 1/d ticks
  const fr = lineRange({ kind: "frac", n: 3, d: 4 }, makeRng(2), 1);
  assert.equal(fr.den, 4);
  assert.equal(indexValue(fr.vi, fr), 0.75);
  assert.equal(tickLabel(fr.vi, fr), "$\\frac{3}{4}$");
  assert.equal(tickLabel(8, fr), "2");
  assert.equal(tickLabel(-2, fr), "$-\\frac{1}{2}$");
  // decimals
  const dc = lineRange({ kind: "num", value: 2.7 }, makeRng(3), 2);
  assert.equal(indexValue(dc.vi, dc), 2.7);
  assert.equal(tickLabel(dc.vi, dc), "2.7");
  // unsuitable answers fall back to choices
  assert.equal(lineRange({ kind: "choice", index: 0 }, makeRng(1), 1), null);
  assert.equal(lineRange({ kind: "num", value: 1.2345 }, makeRng(1), 1), null);
  assert.equal(lineRange({ kind: "frac", n: 1, d: 17 }, makeRng(1), 1), null);
});

test("memory deck builds correct pairs", () => {
  const r = makeRng(5);
  let n = 0;
  const gen = () => { const a = r.int(2, 9), b = r.int(2, 9); n++; return { q: `$${a} \\times ${b}$`, qText: `${a} × ${b}`, answerText: String(a * b) }; };
  for (let level = 1; level <= 5; level++) {
    const pairs = pairsForLevel(level);
    const items = pickPairs(gen, pairs, 400);
    assert.equal(items.length, pairs);
    assert.equal(new Set(items.map((i) => i.answerText)).size, pairs, "answers unique");
    const deck = buildDeck(items, r.shuffle);
    assert.equal(deck.length, pairs * 2);
    for (let p = 0; p < pairs; p++) {
      const cards = deck.filter((c) => c.pair === p);
      assert.equal(cards.length, 2);
      assert.deepEqual(cards.map((c) => c.side).sort(), ["a", "q"]);
      assert.equal(cards.find((c) => c.side === "q").markup, items[p].q);
      assert.equal(cards.find((c) => c.side === "a").markup, items[p].answerText);
      assert.ok(isMatch(cards[0], cards[1]));
    }
    // no card matches anything except its partner
    for (const a of deck) assert.equal(deck.filter((b) => isMatch(a, b)).length, 1);
    assert.equal(new Set(deck.map((c) => c.id)).size, deck.length);
  }
  // duplicates are skipped
  const same = () => ({ q: "1+1", answerText: "2" });
  assert.equal(pickPairs(same, 4).length, 1);
  assert.ok(memoryScore(6, 0, 20) > memoryScore(6, 10, 20));
});

test("tower defense waves, targeting and leaks", () => {
  for (let lv = 1; lv <= 5; lv++) for (let w = 1; w <= TOWER.waves; w++) {
    const d = towerWave(w, lv);
    assert.ok(d.count > 0 && d.speed > 0 && d.gap >= 1.8);
    if (w > 1) assert.ok(d.count > towerWave(w - 1, lv).count && d.speed > towerWave(w - 1, lv).speed);
  }
  assert.ok(towerWave(1, 5).speed > towerWave(1, 1).speed);
  const cs = [{ x: 0.8 }, { x: 0.4 }, { x: 0.3, dead: true }, { x: 0.6 }];
  assert.equal(pickTarget(cs), cs[1]);
  assert.equal(pickTarget([]), null);
  const walk = [{ x: TOWER.wall + 0.01, speed: 0.1 }, { x: 0.9, speed: 0.1 }];
  assert.equal(advanceCreatures(walk, 0.2), 1);
  assert.ok(walk[0].dead && walk[0].leaked && !walk[1].dead);
  assert.equal(advanceCreatures(walk, 0.2), 0, "a leaked creature only counts once");
});

test("catcher geometry and pacing", () => {
  assert.ok(caught(0.5, 0.24, 0.6));
  assert.ok(!caught(0.5, 0.24, 0.7));
  assert.deepEqual(columns(4), [0.125, 0.375, 0.625, 0.875]);
  assert.ok(fallTime(5, 10) < fallTime(1, 0));
  assert.ok(fallTime(1, 0, true) > fallTime(1, 0), "reduced motion is slower");
  assert.equal(moveBasket(0.5, -1, 10), CATCH.basketW / 2, "basket stays on screen");
  assert.equal(moveBasket(0.5, 1, 10), 1 - CATCH.basketW / 2);
});

test("bubble pop rules", () => {
  assert.ok(riseTime(5) < riseTime(1));
  assert.ok(riseTime(1, true) > riseTime(1));
  assert.equal(duelPop(0, false, 0, 1), 0, "score never negative");
  assert.equal(duelPop(20, false, 0, 1), 15);
  assert.equal(duelPop(0, true, 1, 1), 10);
  assert.equal(bubbleWinner([3, 3]), null);
  assert.equal(bubbleWinner([5, 3]), 0);
  assert.equal(bubbleWinner([1, 3]), 1);
});

test("quiz duel buzz / steal rules", () => {
  let s = duelStart();
  s = duelBuzz(s, 0);
  assert.deepEqual([s.phase, s.turn], ["answer", 0]);
  assert.equal(duelBuzz(s, 1), s, "can't buzz while someone answers");
  s = duelAnswer(s, false);
  assert.deepEqual([s.phase, s.turn], ["steal", 1], "wrong answer → steal");
  s = duelAnswer(s, true);
  assert.deepEqual([s.phase, s.scores], ["reveal", [0, 1]]);
  s = duelNext(s);
  assert.deepEqual([s.phase, s.q, s.tried], ["open", 2, [false, false]]);
  s = duelAnswer(duelAnswer(duelBuzz(s, 1), false), false);
  assert.deepEqual([s.phase, s.turn, s.scores], ["reveal", null, [0, 1]], "both wrong → nobody scores");
  assert.equal(duelTimeout(duelNext(s)).phase, "reveal", "nobody buzzed");
  assert.equal(duelTimeout(duelBuzz(duelNext(s), 0)).phase, "steal", "timeout = wrong answer");
  let w = duelStart();
  for (let i = 0; i < DUEL.toWin; i++) { w = duelAnswer(duelBuzz(w, 1), true); if (i < DUEL.toWin - 1) { assert.equal(duelWinner(w), undefined); w = duelNext(w); } }
  assert.equal(duelWinner(w), 1);
  const tie = { ...duelStart(), q: DUEL.maxQ, phase: "reveal", scores: [2, 2] };
  assert.equal(duelWinner(tie), null);
  assert.ok(botAccuracy(5) > botAccuracy(1) && botAccuracy(5) < 1);
});

test("lava climb rules", () => {
  const st = newClimb();
  assert.equal(lavaStep(st, 1, 1), null);
  for (let i = 0; i < LAVA.rungs; i++) climb(st);
  assert.equal(st.climber, LAVA.rungs);
  climb(st); assert.equal(st.climber, LAVA.rungs, "can't climb past the top");
  assert.equal(lavaStep(st, 0.1, 1), "won");
  const slow = newClimb();
  let r = null, t = 0;
  while (!r && t < 200) { r = lavaStep(slow, 0.1, 3); t += 0.1; }
  assert.equal(r, "lost");
  assert.ok(t > 10, "some breathing room before the lava arrives");
});
