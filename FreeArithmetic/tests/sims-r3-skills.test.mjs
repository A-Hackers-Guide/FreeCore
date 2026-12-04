// Tests for the round-3 skills labs in sims/ (rhythm-trainer, block-coder).
// Run from the app folder:  node --test "tests/sims-r3-skills.test.mjs"
// Part 1 checks every module's shape and quiz(r) output; part 2 checks each sim's pure `model`
// against values recomputed here (music duration arithmetic, a hand-written robot interpreter);
// part 3 checks challenges against model states. The upgraded budget-sim and typing-trainer are
// covered in tests/sims-other.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { makeRng } from "../engine/rng.js";
import { GRADES } from "../engine/contract.js";

const IDS = ["rhythm-trainer", "block-coder"];
const AREA = { "rhythm-trainer": ["arts", "rhythm"], "block-coder": ["cs", "coding"] };
const GRADE_IDS = new Set(GRADES.map((g) => g.id));
const KINDS = new Set(["num", "frac", "money", "expr", "eq", "set", "list", "tuple", "choice", "text", "compare", "ineq", "time", "complex", "matrix", "multi", "order"]);
const SEEDS = 60;

// Importing must not need a DOM.
assert.equal(typeof globalThis.document, "undefined");
const M = {};
for (const id of IDS) {
  const f = new URL(`../sims/${id}.js`, import.meta.url);
  if (existsSync(f)) M[id] = await import(f);
}
assert.equal(typeof globalThis.document, "undefined", "a sim touched the DOM at import time");

const close = (got, want, tol, msg = "") => assert.ok(Math.abs(got - want) <= tol, `${msg} got ${got}, expected ${want} ± ${tol}`);
const dollars = (s) => (s.replace(/\\\$/g, "").match(/\$/g) || []).length;
const texts = (p) => [p.q, ...(p.hints || []), ...(p.steps || []), ...(p.choices || [])];

test("both round-3 skills sims exist", () => {
  assert.deepEqual(IDS.filter((id) => !M[id]), []);
});

/* ====================================================================================
   Part 1: module shape and quizzes
   ==================================================================================== */
for (const id of IDS) {
  if (!M[id]) continue;
  const sim = M[id].default;
  test(`${id}: module shape`, () => {
    assert.ok(sim && typeof sim === "object", "default export");
    assert.equal(sim.id, id);
    for (const k of ["title", "icon", "desc", "lesson"]) assert.ok(typeof sim[k] === "string" && sim[k].trim().length > 0, k);
    assert.ok(sim.lesson.length > 300, "lesson should explain the idea");
    assert.equal(dollars(sim.lesson) % 2, 0, "balanced $ in lesson");
    assert.ok(!/ixl/i.test(sim.lesson + sim.desc + sim.title), "no IXL names");
    assert.equal(sim.area, AREA[id][0]);
    assert.equal(sim.category, AREA[id][1]);
    assert.ok(Array.isArray(sim.grades) && sim.grades.length > 0, "grades");
    for (const g of sim.grades) assert.ok(GRADE_IDS.has(g), "grade id " + g);
    assert.equal(new Set(sim.grades).size, sim.grades.length, "no duplicate grades");
    assert.ok(Array.isArray(sim.topics) && sim.topics.length >= 3, "topics array");
    for (const t of sim.topics) assert.ok(typeof t === "string" && t.trim() && t === t.toLowerCase(), "topic lowercase: " + t);
    assert.equal(new Set(sim.topics).size, sim.topics.length, "no duplicate topics");
    assert.equal(typeof sim.mount, "function");
    assert.equal(typeof sim.quiz, "function");
    assert.ok(Array.isArray(sim.challenges) && sim.challenges.length >= 3 && sim.challenges.length <= 6, "3-6 challenges");
    for (const c of sim.challenges) {
      assert.ok(typeof c.text === "string" && c.text.trim(), "challenge text");
      assert.ok(typeof c.hint === "string" && c.hint.trim(), "challenge hint");
      assert.equal(typeof c.check, "function");
      assert.equal(dollars(c.text) % 2, 0); assert.equal(dollars(c.hint) % 2, 0);
    }
    const model = M[id].model;
    assert.ok(model && typeof model === "object", "exports model");
    assert.equal(typeof model.initialState, "function");
    assert.equal(typeof model.snapshot, "function");
  });

  test(`${id}: quiz(r) gives 3-5 valid problems for ${SEEDS} seeds`, () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const ps = sim.quiz(makeRng(seed * 7919 + id.length));
      assert.ok(Array.isArray(ps) && ps.length >= 3 && ps.length <= 5, `${id} seed ${seed}: count ${ps && ps.length}`);
      assert.deepEqual(JSON.stringify(sim.quiz(makeRng(seed * 7919 + id.length))), JSON.stringify(ps), "deterministic for a seed");
      for (const p of ps) {
        const where = `${id} seed ${seed}: ${String(p.q).slice(0, 60)}`;
        assert.ok(typeof p.q === "string" && p.q.trim(), where + " q");
        assert.ok(Array.isArray(p.hints) && p.hints.length >= 1, where + " hints");
        assert.ok(Array.isArray(p.steps) && p.steps.length >= 1, where + " steps");
        for (const t of [...p.hints, ...p.steps]) assert.ok(typeof t === "string" && t.trim(), where + " empty hint/step");
        assert.ok(p.data && typeof p.data === "object", where + " data");
        assert.ok(p.a && KINDS.has(p.a.kind), where + " answer kind " + (p.a && p.a.kind));
        for (const t of texts(p)) {
          assert.ok(!/NaN|undefined|Infinity|\[object|null/.test(t), where + " bad text: " + t);
          assert.equal(dollars(t) % 2, 0, where + " unbalanced $: " + t);
        }
        if (p.a.kind === "num") {
          assert.ok(Number.isFinite(p.a.value), where + " finite value");
          if (p.a.tol != null) assert.ok(p.a.tol >= 0 && p.a.tol <= Math.max(0.5, Math.abs(p.a.value) * 0.1), where + " sane tol");
        }
        if (p.a.kind === "choice") {
          assert.ok(Array.isArray(p.choices) && p.choices.length >= 2 && p.choices.length <= 6, where + " 2-6 choices");
          assert.ok(Number.isInteger(p.a.index) && p.a.index >= 0 && p.a.index < p.choices.length, where + " index");
          assert.equal(new Set(p.choices).size, p.choices.length, where + " duplicate choices (correct must appear exactly once)");
        }
      }
    }
  });

  test(`${id}: no challenge is already met on the initial state`, () => {
    const s = M[id].model.snapshot(M[id].model.initialState());
    for (const [i, c] of sim.challenges.entries()) assert.equal(!!c.check(JSON.parse(JSON.stringify(s))), false, `challenge ${i + 1} true at start`);
    assert.ok(!/NaN/.test(JSON.stringify(s)), "initial snapshot has no NaN");
  });
}

/* ====================================================================================
   Part 2a: rhythm-trainer — note-value arithmetic
   ==================================================================================== */
if (M["rhythm-trainer"]) {
  const R = M["rhythm-trainer"].model, sim = M["rhythm-trainer"].default;
  // Independent table: note lengths as fractions of a whole note.
  const WHOLE_FRAC = { w: 1, h: 1 / 2, q: 1 / 4, e: 1 / 8, s: 1 / 16 };
  // beats = (fraction of a whole) × (bottom number), times 1.5 when dotted.
  const beatsIndep = (n, sig) => WHOLE_FRAC[n.v] * Number(sig.split("/")[1]) * (n.dot ? 1.5 : 1);

  test("rhythm-trainer: textbook note values in 4/4, 3/4, 2/4 and 6/8", () => {
    const N = (v, dot = false, rest = false) => ({ v, dot, rest });
    // 4/4: whole 4, half 2, quarter 1, eighth 1/2, sixteenth 1/4; dotted half 3, dotted quarter 1.5, dotted eighth 0.75
    assert.equal(R.beatsOf(N("w"), "4/4"), 4); assert.equal(R.beatsOf(N("h"), "4/4"), 2); assert.equal(R.beatsOf(N("q"), "4/4"), 1);
    assert.equal(R.beatsOf(N("e"), "4/4"), 0.5); assert.equal(R.beatsOf(N("s"), "4/4"), 0.25);
    assert.equal(R.beatsOf(N("h", true), "4/4"), 3); assert.equal(R.beatsOf(N("q", true), "4/4"), 1.5); assert.equal(R.beatsOf(N("e", true), "4/4"), 0.75);
    assert.equal(R.beatsOf(N("q", false, true), "3/4"), 1, "a rest lasts as long as the note");
    // 6/8 counts eighth-note beats: quarter = 2, dotted quarter = 3, dotted half = 6 (a full measure)
    assert.equal(R.beatsOf(N("e"), "6/8"), 1); assert.equal(R.beatsOf(N("q"), "6/8"), 2); assert.equal(R.beatsOf(N("q", true), "6/8"), 3);
    assert.equal(R.beatsOf(N("h", true), "6/8"), 6); assert.equal(R.beatsOf(N("s"), "6/8"), 0.5);
    assert.ok(R.SIGS["6/8"].compound, "6/8 flagged as compound");
    // measures: beats per measure = top number; capacity in quarter notes = top × 4 / bottom
    assert.deepEqual(R.SIG_KEYS.map((k) => R.measureBeats(k)), [2, 3, 4, 6]);
    assert.deepEqual(R.SIG_KEYS.map((k) => R.measureQuarters(k)), [2, 3, 4, 3]);
    for (const sig of R.SIG_KEYS) for (const v of R.VALUE_KEYS) for (const dot of [false, true]) {
      if (dot && !R.canDot(v)) continue;
      close(R.beatsOf(N(v, dot), sig), beatsIndep(N(v, dot), sig), 1e-12, `${sig} ${v}${dot ? "." : ""}`);
    }
    assert.equal(R.canDot("s"), false);
  });

  test("rhythm-trainer: measure fitting, onsets with rests and ties, counting syllables", () => {
    const n = (v, o = {}) => ({ v, dot: false, rest: false, tie: false, ...o });
    const m = [n("h", { dot: true }), n("q")];
    assert.equal(R.status(m, "4/4"), "exact"); assert.equal(R.status(m, "3/4"), "over"); assert.equal(R.status([n("h")], "3/4"), "under");
    assert.equal(R.status([n("q", { dot: true }), n("q", { dot: true })], "6/8"), "exact", "two dotted quarters fill 6/8");
    assert.ok(R.canAdd([n("h")], n("q"), "3/4")); assert.ok(!R.canAdd([n("h")], n("h"), "3/4"));
    assert.equal(R.remainingBeats([n("q"), n("e")], "4/4"), 2.5);
    // onsets at 60 BPM in 4/4: quarter=1000 ms. q, e-rest, e, h tied to... -> attacks at 0, 1500
    const r1 = [n("q"), n("e", { rest: true }), n("e", { tie: true }), n("h")];
    assert.deepEqual(R.onsets(r1, "4/4", 60).map((o) => o.ms), [0, 1500], "rest and tied note are not struck");
    assert.equal(R.soundingQuarters(r1, 2), 2.5, "tie joins an eighth and a half note");
    // 6/8 at 120 eighth-note beats per minute: eighth = 500 ms
    const r2 = [n("q", { dot: true }), n("e"), n("e"), n("e")];
    assert.deepEqual(R.onsets(r2, "6/8", 120).map((o) => o.ms), [0, 1500, 2000, 2500]);
    assert.equal(R.measureMs("6/8", 120), 3000); assert.equal(R.measureMs("3/4", 90), 2000);
    // counting
    assert.equal(R.countGrid("4/4").join(" "), "1 e & a 2 e & a 3 e & a 4 e & a");
    assert.equal(R.countGrid("6/8").join(" "), "1 & 2 & 3 & 4 & 5 & 6 &");
    assert.deepEqual(R.countLine([n("q"), n("e"), n("e"), n("s"), n("s"), n("e"), n("q")], "4/4"), ["1", "2", "&", "3", "e", "&", "4"]);
    assert.deepEqual(R.countLine([n("q", { dot: true }), n("e", { rest: true }), n("q")], "6/8"), ["1", "(4)", "5"]);
    assert.deepEqual(R.countLine([n("e", { dot: true }), n("s"), n("q"), n("h")], "4/4"), ["1", "a", "2", "3"]);
  });

  test("rhythm-trainer: tap grading matches onsets within the window", () => {
    const exp = [0, 500, 1000, 1500];
    let g = R.grade(exp, [10, 480, 1090, 1500], 100);
    assert.equal(g.hits, 4); assert.equal(g.score, 100); close(g.meanAbs, (10 + 20 + 90 + 0) / 4, 1e-9);
    g = R.grade(exp, [10, 480, 1150, 1500], 100);
    assert.equal(g.hits, 3); assert.equal(g.misses, 1); assert.equal(g.extras, 1); assert.equal(g.score, Math.round(100 * 3 / 5));
    g = R.grade(exp, [], 100); assert.equal(g.score, 0); assert.equal(g.meanAbs, null);
    g = R.grade(exp, [0, 5, 500, 1000, 1500], 100); assert.equal(g.hits, 4); assert.equal(g.extras, 1, "a double tap is an extra");
    g = R.grade([0, 250], [120], 200); assert.equal(g.hits, 1, "one tap cannot hit two onsets");
    assert.equal(g.offsets[0], 120); assert.equal(g.offsets[1], null);
  });

  test("rhythm-trainer: random measures always fill the time signature exactly", () => {
    for (const sig of R.SIG_KEYS) for (let level = 1; level <= 3; level++) for (let seed = 1; seed <= 150; seed++) {
      const m = R.randomMeasure(makeRng(seed * 31 + level), sig, level);
      const sumIndep = m.reduce((s, x) => s + beatsIndep(x, sig), 0);
      close(sumIndep, Number(sig.split("/")[0]), 1e-9, `${sig} L${level} seed ${seed}`);
      assert.equal(R.status(m, sig), "exact");
      assert.ok(m.every((x) => R.VALUE_KEYS.includes(x.v) && !(x.dot && !R.canDot(x.v))));
      if (level === 1) assert.ok(m.every((x) => !x.rest && !x.tie), "level 1 has no rests or ties");
      assert.ok(m.filter((_, i) => R.isAttack(m, i)).length >= 1);
      // counts exist for every note
      assert.ok(R.countLine(m, sig).every((c) => typeof c === "string" && c.length));
      assert.deepEqual(R.randomMeasure(makeRng(seed * 31 + level), sig, level), m, "deterministic");
    }
  });

  test("rhythm-trainer: quiz answers recomputed", () => {
    for (let seed = 1; seed <= 100; seed++) {
      const [p1, p2, p3, p4, p5] = sim.quiz(makeRng(seed));
      assert.equal(p1.a.value, beatsIndep(p1.data, "4/4"));
      assert.equal(p2.a.value, beatsIndep(p2.data, "6/8"));
      const top = Number(p3.data.sig[0]);
      const have = p3.data.given.reduce((s, x) => s + beatsIndep({ v: x.v, dot: !!x.dot }, p3.data.sig), 0);
      const pick = p3.choices[p3.a.index];
      const dotted = pick.startsWith("dotted "), v = { whole: "w", half: "h", quarter: "q", eighth: "e", sixteenth: "s" }[pick.replace("dotted ", "").split(" ")[0]];
      close(have + beatsIndep({ v, dot: dotted }, p3.data.sig), top, 1e-9, "missing note completes the measure");
      // position of note k in sixteenths
      const pos = p4.data.notes.slice(0, p4.data.index).reduce((s, x) => s + beatsIndep(x, "4/4") * 4, 0);
      const beat = Math.floor(pos / 4) + 1, sub = pos % 4;
      assert.equal(p4.choices[p4.a.index], sub === 0 ? `beat ${beat}` : `the "${["", "e", "&", "a"][sub]}" of beat ${beat}`);
      close(p5.a.value, p5.data.notes.reduce((s, x) => s + beatsIndep(x, p5.data.sig), 0), 1e-9);
    }
  });

  test("rhythm-trainer: every challenge is reachable by some state", () => {
    const s = R.initialState();
    const solved = { ...s, bestScore: 85, bestBySig: { "6/8": 75 }, builds: [{ sig: "4/4", dotted: true }, { sig: "3/4" }, { sig: "6/8" }], countBest: 5 };
    for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(R.snapshot(solved)), true, `challenge ${i + 1}`);
    assert.equal(sim.challenges[1].check(R.snapshot({ ...s, builds: [{ sig: "4/4", dotted: false }] })), false);
    assert.equal(sim.challenges[2].check(R.snapshot({ ...s, builds: [{ sig: "3/4" }] })), false);
  });
}

/* ====================================================================================
   Part 2b: block-coder — interpreter vs an independent reference interpreter
   ==================================================================================== */
if (M["block-coder"]) {
  const B = M["block-coder"].model, sim = M["block-coder"].default;
  const MV = { op: "move" }, TL = { op: "left" }, TR = { op: "right" }, PK = { op: "pick" };
  const rep = (n, ...body) => ({ op: "repeat", n, body });
  const iff = (cond, th, el = []) => ({ op: "if", cond, then: th, else: el });
  const whl = (cond, ...body) => ({ op: "while", cond, body });

  // Reference: plain recursive interpreter written separately; returns final position, gems and outcome.
  function refRun(L, prog, cap = 1000) {
    const H = L.map.length, W = L.map[0].length;
    let x = 0, y = 0, d = L.dir, gx = -1, gy = -1; const gems = new Set();
    L.map.forEach((row, yy) => [...row].forEach((c, xx) => { if ("SB".includes(c)) { x = xx; y = yy; } if ("GB".includes(c)) { gx = xx; gy = yy; } if (c === "*") gems.add(`${xx},${yy}`); }));
    const wall = (a, b) => a < 0 || b < 0 || a >= W || b >= H || L.map[b][a] === "#";
    const step = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const open = (dd) => !wall(x + step[dd][0], y + step[dd][1]);
    let out = null, n = 0;
    const win = () => gems.size === 0 && (gx < 0 || (x === gx && y === gy));
    const cond = (c) => ({ pathAhead: open(d), pathLeft: open((d + 3) % 4), pathRight: open((d + 1) % 4), gemHere: gems.has(`${x},${y}`), notGoal: !(x === gx && y === gy) })[c];
    const go = (list) => {
      for (const b of list) {
        if (out) return;
        if (++n > cap) { out = "limit"; return; }
        switch (b.op) {
          case "move": if (!open(d)) { out = "crash"; return; } x += step[d][0]; y += step[d][1]; if (win()) out = "win"; break;
          case "left": d = (d + 3) % 4; break;
          case "right": d = (d + 1) % 4; break;
          case "pick": if (!gems.delete(`${x},${y}`)) { out = "nogem"; return; } if (win()) out = "win"; break;
          case "repeat": for (let k = 0; k < b.n && !out; k++) { if (k > 0 && ++n > cap) { out = "limit"; return; } go(b.body); } break;
          case "while": { let first = true; while (!out) { if (!first && ++n > cap) { out = "limit"; return; } first = false; if (!cond(b.cond)) break; go(b.body); } break; }
          case "if": go(cond(b.cond) ? b.then : b.else); break;
        }
      }
    };
    go(prog);
    return { result: out || (win() ? "win" : "stopped"), x, y, dir: d, gemsLeft: gems.size };
  }

  test("block-coder: every level is solvable, its solution wins, and its block count sets 3 stars", () => {
    assert.ok(B.LEVELS.length >= 12, "at least 12 levels");
    const stages = B.LEVELS.map((L) => L.stage);
    assert.ok(stages.indexOf("Loops") > stages.lastIndexOf("Sequencing") && stages.indexOf("Conditionals") > stages.lastIndexOf("Loops") && stages.indexOf("Nested loops") > stages.lastIndexOf("Conditionals"), "sequencing → loops → conditionals → nested loops");
    B.LEVELS.forEach((L, i) => {
      const path = B.bfs(i);
      assert.ok(path && path.length, `level ${i} has a shortest action list`);
      const flat = path.map((op) => ({ op }));
      assert.equal(B.run(i, flat).result, "win", `level ${i} BFS replay`);
      assert.equal(refRun(L, flat).result, "win");
      const res = B.run(i, L.solution);
      assert.equal(res.result, "win", `level ${i} bundled solution`);
      assert.deepEqual({ result: res.result, x: res.final.x, y: res.final.y, dir: res.final.dir, gemsLeft: res.gemsLeft }, refRun(L, L.solution), `level ${i} matches the reference`);
      assert.equal(B.stars(i, B.countBlocks(L.solution)), 3);
      assert.ok(B.countBlocks(L.solution) <= path.length, `level ${i}: the 3-star program is no longer than the plain action list`);
      for (const op of JSON.stringify(L.solution).match(/"op":"(\w+)"/g).map((m) => m.slice(6, -1))) assert.ok(L.blocks.includes(op), `level ${i} palette has ${op}`);
    });
  });

  test("block-coder: interpreter outcomes, gems, conditions and the instruction cap", () => {
    const hall = { map: ["S...G"], dir: 1, blocks: [] };
    assert.equal(B.run(hall, [rep(4, MV)]).result, "win");
    assert.equal(B.run(hall, [rep(3, MV)]).result, "stopped");
    assert.equal(B.run(hall, [rep(9, MV)]).result, "win", "stops as soon as it wins");
    assert.equal(B.run(hall, [TL, MV]).result, "crash");
    const gem = { map: ["S*G"], dir: 1, blocks: [] };
    assert.equal(B.run(gem, [MV, MV]).result, "stopped", "standing on the flag is not enough while gems remain");
    assert.equal(B.run(gem, [PK]).result, "nogem");
    assert.equal(B.run(gem, [MV, PK, MV]).result, "win");
    // infinite loops end at the cap, whatever the shape
    const open = { map: ["...", ".S.", "..."], dir: 0, blocks: [] };
    for (const p of [[whl("pathAhead", TL)], [whl("notGoal", TL)], [rep(20, rep(20, rep(20, TL)))]]) {
      const r = B.run(open, p, 500);
      assert.equal(r.result, "limit"); assert.ok(r.steps <= 501);
      assert.equal(refRun(open, p, 500).result, "limit");
    }
    // nested repeat counts: a × b moves
    const field = { map: ["S" + ".".repeat(30) + "G"], dir: 1, blocks: [] };
    for (const [a, b] of [[2, 3], [4, 5], [3, 3]]) assert.equal(B.run(field, [rep(a, rep(b, MV))]).moves, a * b);
    // if / else picks the right branch
    assert.equal(B.run({ map: ["S#", ".."], dir: 1, blocks: [] }, [iff("pathAhead", [MV], [TR])]).final.dir, 2);
    assert.equal(B.run({ map: ["S."], dir: 1, blocks: [] }, [iff("pathAhead", [MV], [TR])]).final.x, 1);
    assert.equal(B.turnLeft(0), 3); assert.equal(B.turnRight(3), 0);
    // trace: first state is the start, every state stays on open squares
    for (let i = 0; i < B.LEVELS.length; i++) {
      const L = B.LEVELS[i], r = B.run(i, L.solution);
      assert.equal(r.states[0].ev, "start");
      for (const st of r.states) assert.notEqual(L.map[st.y][st.x], "#");
    }
  });

  test("block-coder: random programs agree with the reference interpreter", () => {
    const r = makeRng(99);
    const ops = () => r.pick([MV, MV, TL, TR, PK]);
    const randProg = (depth) => Array.from({ length: r.int(1, 4) }, () => {
      const k = depth > 0 ? r.int(0, 8) : 0;
      if (k === 6) return rep(r.int(1, 4), ...randProg(depth - 1));
      if (k === 7) return iff(r.pick(B.IF_CONDS), randProg(depth - 1), randProg(depth - 1));
      if (k === 8) return whl(r.pick(B.WHILE_CONDS), ...randProg(depth - 1));
      return ops();
    });
    for (let t = 0; t < 600; t++) {
      const i = r.int(0, B.LEVELS.length - 1), p = randProg(2);
      const got = B.run(i, p, 300), want = refRun(B.LEVELS[i], p, 300);
      assert.deepEqual({ result: got.result, x: got.final.x, y: got.final.y, dir: got.final.dir, gemsLeft: got.gemsLeft }, want, `level ${i}: ${B.toText(p)}`);
    }
  });

  test("block-coder: pure editing helpers and block counting", () => {
    let p = [];
    p = B.insert(p, [], 0, B.makeBlock("repeat"));
    p = B.insert(p, [0, "body"], 0, MV);
    p = B.insert(p, [0, "body"], 1, TR);
    p = B.insert(p, [], 1, B.makeBlock("if"));
    p = B.insert(p, [1, "else"], 0, TL);
    assert.equal(B.countBlocks(p), 5);
    assert.equal(B.toText(p), "repeat 3 { move forward; turn right }; if path ahead {  } else { turn left }");
    const q = B.move(p, [0, "body"], 0, 1);
    assert.deepEqual(q[0].body.map((n) => n.op), ["right", "move"]);
    assert.deepEqual(p[0].body.map((n) => n.op), ["move", "right"], "original unchanged");
    assert.deepEqual(B.move(p, [0, "body"], 1, 1), p, "cannot move past the end");
    const rmv = B.remove(p, [], 0);
    assert.equal(rmv.length, 1); assert.equal(B.countBlocks(rmv), 2);
    assert.equal(B.update(p, [], 0, { n: 7 })[0].n, 7);
    assert.equal(B.listAt(p, [5, "body"]), null);
    assert.equal(B.pathStr([1, "then"], 2), "1.then.2");
    assert.equal(B.stars(3, 2), 3); assert.equal(B.stars(3, 4), 2); assert.equal(B.stars(3, 5), 1); assert.equal(B.stars(3, 2, "crash"), 0);
    // trace paths point at real blocks
    const res = B.run(6, B.LEVELS[6].solution);
    for (const st of res.states.slice(1)) {
      const parts = st.path.split(".");
      let list = B.LEVELS[6].solution, node = null;
      for (let k = 0; k < parts.length; k += 2) { node = list[Number(parts[k])]; if (k + 1 < parts.length) list = node[parts[k + 1]]; }
      assert.ok(node, "path " + st.path);
    }
  });

  test("block-coder: quiz answers recomputed", () => {
    const DIRS = ["north", "east", "south", "west"];
    for (let seed = 1; seed <= 100; seed++) {
      const [p1, p2, p3, p4, p5] = sim.quiz(makeRng(seed));
      assert.equal(p1.a.value, p1.data.a * p1.data.b + p1.data.extra);
      const net = p2.data.turns.reduce((s, t) => s + (t === "right" ? 1 : -1), 0);
      assert.equal(p2.choices[p2.a.index], DIRS[(((p2.data.start + net) % 4) + 4) % 4]);
      assert.equal(p3.a.value, p3.data.len);
      const want = p4.data.cond === "pathAhead" ? (p4.data.truth ? "move forward" : "turn right") : (p4.data.truth ? "pick up the gem" : "move forward");
      assert.equal(p4.choices[p4.a.index], want);
      assert.match(p5.choices[p5.a.index], /forever/);
    }
  });

  test("block-coder: every challenge is reachable by some state", () => {
    const s = B.initialState();
    const solved = { ...s, solved: [0, 11], stars: { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3, 10: 3 } };
    for (const [i, c] of sim.challenges.entries()) assert.equal(c.check(B.snapshot(solved)), true, `challenge ${i + 1}`);
    assert.equal(sim.challenges[1].check(B.snapshot({ ...s, stars: { 3: 2 } })), false, "2 stars is not enough");
    assert.equal(sim.challenges[5].check(B.snapshot({ ...s, stars: { 0: 3, 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2 } })), false);
  });
}
