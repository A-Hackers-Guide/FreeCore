// Regression tests for the round-4 quality fixes (AI strength hooks, solvable deals, auto-finish,
// away-day scoring, peg bullseye, Loopline generation speed, Rink resting puck, worker entry points).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mulberry32 } from "../lib/rng.js";
import * as P from "../logic/pyramid.js";
import * as S from "../logic/spider.js";
import * as A from "../logic/acres.js";
import * as PL from "../logic/pegleap.js";
import * as L from "../logic/loopline.js";
import * as R from "../logic/rink.js";
import * as G from "../logic/go.js";
import * as H from "../logic/hexbridge.js";
import * as D from "../logic/dockhand.js";

test("pyramid: 1-pass deals are built winnable and the plan really wins", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = P.newDeal(mulberry32(seed), 1);
    assert.ok(s && s.solvable, "seed " + seed);
    assert.equal(s.pyr.length, 28);
    const all = [...s.pyr, ...s.stock].map((c) => c.r * 4 + c.s).sort((a, b) => a - b);
    assert.deepEqual(all, Array.from({ length: 52 }, (_, i) => i + 4), "a full 52-card deck");
    const t = P.cloneState(s);
    for (const mv of s.plan) assert.ok(P.applyMove(t, mv), "plan move legal");
    assert.ok(P.isWon(t), "plan clears the pyramid");
  }
  // "Any deal" still works
  assert.ok(P.newDeal(mulberry32(5), 1, { solvable: false }).pyr.length === 28);
});

test("spider: auto-finish lifts every run once everything is face up", () => {
  const run = (from, to) => { const out = []; for (let r = from; r >= to; r--) out.push({ s: 0, r, up: true, id: 0 }); return out; };
  const s = { tab: [], stock: [], done: [], runs: [], suits: 1, moves: 0, deals: 0 };
  for (let c = 0; c < 8; c++) s.tab.push(run(13, 2));
  s.tab.push(run(1, 1).concat(run(1, 1), run(1, 1), run(1, 1)));
  s.tab.push(run(1, 1).concat(run(1, 1), run(1, 1), run(1, 1)));
  assert.equal(S.canAutoFinish(s), true);
  const plan = S.autoFinish(s);
  assert.ok(plan && plan.length === 8);
  const t = S.cloneState(s);
  for (const m of plan) S.move(t, m.from, m.idx, m.to);
  assert.ok(S.isWon(t));
  // face-down card or stock left → not offered
  const u = S.cloneState(s); u.tab[0][0].up = false;
  assert.equal(S.canAutoFinish(u), false);
});

test("acres: days spent away don't count against the score", () => {
  const st = A.newGame(3);
  const before = A.playDays(st);
  const r = A.catchUp(st, A.AWAY_CAP_MS);
  assert.ok(r.days >= 1, "the farm ran while away");
  assert.equal(st.awayDays, r.days);
  assert.equal(A.playDays(st), before);
  assert.ok(A.playDays({ day: 1, awayDays: 5 }) >= 1);
});

test("pegleap: every board has a bullseye hole a stored solution actually reaches", () => {
  for (const b of PL.BOARDS) {
    const B = PL.parse(b);
    assert.ok(B.bull >= 0 && B.bull < B.holes.length, b.id);
    if (!B.solution) continue;
    let pegs = B.start.slice();
    for (const m of PL.expand(B, B.solution)) { assert.ok(m && PL.isLegal(B, pegs, m), b.id + " legal"); pegs = PL.apply(pegs, m); }
    assert.equal(PL.pegCount(pegs), 1, b.id + " one peg");
    assert.equal(pegs[B.bull], 1, b.id + " ends in the bullseye");
  }
});

test("loopline: 10×10 puzzles are unique and generate quickly", () => {
  const rng = mulberry32(42);
  rng.shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const t0 = Date.now();
  for (let k = 0; k < 3; k++) {
    const p = L.generate(rng, 10);
    const r = L.solve(10, Int8Array.from(p.clues), { limit: 1, maxNodes: 200000, avoid: Uint8Array.from(p.sol) });
    assert.equal(r.count, 0, "no second solution");
    assert.equal(r.aborted, false);
    assert.ok(L.checkLoop(10, Int8Array.from(p.clues), Uint8Array.from(p.sol)).ok);
  }
  assert.ok(Date.now() - t0 < 6000, "three 10×10 puzzles in a few seconds");
});

test("rink: the computer plays a puck resting in its own half", () => {
  const { RW, RL, PR } = R;
  let total = 0, stuck = 0;
  for (let x = PR + 30; x <= RW - PR - 30; x += 40) for (let y = PR + 40; y < RL / 2; y += 40) {
    total++;
    const p = R.makePuck(x, y, 0, 0), m = R.makeMallet(1);
    let hit = false, goal = null;
    for (let t = 0; t < 5 * 360; t++) {
      const dt = 1 / 360, g = R.aiTarget(p, m, 1, 1, 0, RW / 2);
      R.steer(m, g.x, g.y, 900 * (g.strike ? 1.15 : 1), dt); R.clampMallet(m, 1);
      const r = R.stepPuck(p, dt, 0.12);
      if (R.collide(p, m) > 0.001) hit = true;
      if (r.goal != null) { goal = r.goal; break; }
      if (hit && p.y > RL / 2) break;
    }
    if ((p.y < RL / 2 && Math.hypot(p.x - x, p.y - y) < 30) || goal === 0) stuck++; // never played, or an own goal
  }
  assert.ok(stuck / total < 0.05, `stuck ${stuck}/${total}`);
});

test("go: priors favour capturing, the worker entry point returns a legal move", () => {
  const n = 9, b = new G.Board(n);
  // white stone at E5 in atari: black to capture at the last liberty
  const at = (x, y) => G.toPt(n, x, y);
  for (const [c, x, y] of [[1, 4, 3], [2, 4, 4], [1, 3, 4], [1, 5, 4], [2, 0, 0]]) { b.toMove = c; b.play(at(x, y)); }
  b.toMove = G.BLACK;
  const cap = at(4, 5), quiet = at(8, 8);
  assert.ok(G.prior(b, cap, G.BLACK) > G.prior(b, quiet, G.BLACK), "capture prior > quiet edge move");
  const mv = G.workerApi.aiMove(9, 0, [], 7, 0, { ms: 60 });
  assert.ok(typeof mv === "number" && mv !== G.PASS);
  assert.ok(G.thinkTime(19, 2) > G.thinkTime(19, 1) && G.thinkTime(13, 1) > G.thinkTime(13, 0));
});

test("hexbridge: Hard thinks longer, bridge table, worker entry point", () => {
  assert.ok(H.thinkTime(2) >= 4 * H.thinkTime(1));
  const br = H.bridges(7);
  assert.ok(br && typeof br === "object");
  const m = H.workerApi.bestMove(Array.from(H.newBoard(7)), 7, 1, 1, 3, { ms: 40 });
  assert.ok(Number.isInteger(m) && m >= 0 && m < 49);
});

test("dockhand: the solver honours a time budget", () => {
  const lv = D.parse([
    "#########",
    "#.  $   #",
    "#  $ $  #",
    "# $@ $ .#",
    "#. $ $  #",
    "#.  .  .#",
    "#  . .  #",
    "#########",
  ]);
  const t0 = Date.now();
  D.workerApi.solve(lv, { maxNodes: 5e6, timeMs: 150 });
  assert.ok(Date.now() - t0 < 1500, "stopped near its time budget");
});
