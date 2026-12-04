import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../logic/spellbound.js";
import { CARDS, ENEMIES, ENCOUNTERS } from "../logic/spellbound-data.js";
import { mulberry32 } from "../lib/rng.js";

const fresh = (seed = 1) => L.newRun(seed);
function battleRun(enemies = ["mossling"], hand = []) {
  const run = fresh(5);
  L.enter(run, 0, 0);
  const b = run.battle;
  b.enemies = enemies.map((id) => ({ id, hp: 30, maxHp: 30, block: 0, str: 0, weak: 0, vuln: 0, poison: 0, step: 0, dead: false }));
  b.hand = hand.slice(); b.energy = 3; b.result = null;
  return run;
}

test("content: 40+ playable original cards, 10+ enemies, 2 bosses, all descriptions non-empty", () => {
  const playable = Object.keys(CARDS).filter((k) => CARDS[k].type !== "cur");
  assert.ok(playable.length >= 40, "cards: " + playable.length);
  const foes = Object.values(ENEMIES).filter((e) => !e.boss && !e.elite);
  assert.ok(foes.length >= 10);
  assert.equal(Object.values(ENEMIES).filter((e) => e.boss).length, 2);
  for (const k of playable) assert.ok(L.cardDesc(k).length > 5, k);
  for (const pool of [...ENCOUNTERS.easy, ...ENCOUNTERS.mid, ...ENCOUNTERS.elite]) for (const id of pool) assert.ok(ENEMIES[id], id);
  assert.equal(new Set(playable.map((k) => CARDS[k].name)).size, playable.length, "unique names");
});

test("map: ~12-18 nodes, every node reachable and every path reaches the boss", () => {
  for (let s = 0; s < 300; s++) {
    const m = L.genMap(mulberry32(s));
    const count = m.layers.reduce((a, r) => a + r.length, 0);
    assert.ok(count >= 12 && count <= 18);
    assert.ok(m.layers.flat().some((n) => n.t === "elite") && m.layers.flat().some((n) => n.t === "shop"));
    assert.ok(m.layers[L.LAYERS - 1].every((n) => n.t === "rest"));
    for (let i = 0; i < L.LAYERS - 1; i++) {
      m.layers[i].forEach((n) => { assert.ok(n.edges.length >= 1); for (const k of n.edges) assert.ok(k >= 0 && k < m.layers[i + 1].length); });
      m.layers[i + 1].forEach((_, k) => assert.ok(m.layers[i].some((n) => n.edges.includes(k)), "node has a parent"));
    }
  }
  // walking random choices always ends on the boss
  const run = fresh(9);
  const r = mulberry32(3);
  let ch = L.choices(run), steps = 0;
  while (ch[0][0] !== L.LAYERS) { run.pos = r.pick(ch); ch = L.choices(run); steps++; }
  assert.equal(steps, L.LAYERS);
});

test("damage math: strength, weak, exposed and block", () => {
  assert.equal(L.attackDamage(6, { str: 0 }, {}), 6);
  assert.equal(L.attackDamage(6, { str: 2 }, {}), 8);
  assert.equal(L.attackDamage(8, { weak: 1 }, {}), 6);
  assert.equal(L.attackDamage(8, {}, { vuln: 1 }), 12);
  assert.equal(L.attackDamage(2, { str: -5 }, {}), 0);
  const t = { hp: 20, block: 5 };
  assert.deepEqual(L.applyHit(t, 8), [3, 5]);
  assert.equal(t.hp, 17); assert.equal(t.block, 0);
});

test("deck: draw 5, discard on end turn, reshuffle discard when the draw pile runs out", () => {
  const run = fresh(2);
  L.enter(run, 0, 0);
  const b = run.battle;
  assert.equal(b.hand.length, 5);
  assert.equal(b.energy, 3);
  assert.equal(b.hand.length + b.draw.length, 10);
  b.enemies.forEach((e) => { e.hp = 999; e.maxHp = 999; });
  run.hp = 999;
  L.endTurn(run);
  assert.equal(b.hand.length, 5); assert.equal(b.draw.length, 0); assert.equal(b.discard.length, 5);
  L.endTurn(run);
  assert.equal(b.hand.length, 5);
  const total = b.hand.length + b.draw.length + b.discard.length;
  assert.ok(total >= 10); // + any Snags
});

test("card effects: attack, block, multi-hit, all-enemies, poison tick, powers, energy cost", () => {
  let run = battleRun(["mossling", "imp"], ["bolt", "ward", "flurry", "sweep"]);
  let b = run.battle; b.energy = 4;
  L.play(run, 0, 1);
  assert.equal(b.enemies[1].hp, 24); assert.equal(b.energy, 3);
  L.play(run, 0); assert.equal(b.p.block, 5);
  L.play(run, 0, 0); assert.equal(b.enemies[0].hp, 22);
  L.play(run, 0); assert.equal(b.enemies[0].hp, 15); assert.equal(b.enemies[1].hp, 17);
  assert.equal(b.energy, 0); assert.equal(b.discard.length, 4);
  // not enough energy
  b.hand = ["hammer"]; assert.equal(L.play(run, 0, 0), null);

  run = battleRun(["mossling"], ["dart", "giant", "hex", "moonwell", "slam", "bark"]);
  b = run.battle;
  L.play(run, 0, 0); assert.equal(b.enemies[0].poison, 6);
  L.play(run, 0); assert.equal(b.p.str, 2); assert.deepEqual(b.powers, ["giant"]);
  assert.equal(b.energy, 0);
  b.energy = 2; L.play(run, 0, 0); // Twin Hex: 8+2 dmg then exposed
  assert.equal(b.enemies[0].hp, 20); assert.equal(b.enemies[0].vuln, 2);
  L.play(run, 0); assert.equal(b.energy, 2); assert.deepEqual(b.exhaust, ["moonwell"]);
  L.play(run, 1); assert.equal(b.p.block, 8);
  L.play(run, 0, 0); // slam: (8 block + 2 str) * 1.5 exposed = 15
  assert.equal(b.enemies[0].hp, 5);
  b.enemies[0].step = 2; // Mossling defends: poison should tick first
  L.endTurn(run);
  assert.equal(b.enemies[0].hp, 0); assert.ok(b.enemies[0].dead);
  assert.equal(b.result, "won");
});

test("enemy intents: attack through block, debuffs, curses, thorns, strength", () => {
  const run = battleRun(["witch"], []);
  const b = run.battle;
  b.enemies[0].hp = 100;
  assert.deepEqual(L.intentOf(b.enemies[0]), { weak: 2, vuln: 2 });
  L.endTurn(run);
  assert.equal(b.p.weak, 2); assert.equal(b.p.vuln, 2);
  assert.deepEqual(L.intentOf(b.enemies[0]), { atk: 11 });
  b.hand = ["bark"]; b.energy = 3; L.play(run, 0);
  b.p.thorns = 3;
  const hp = run.hp;
  L.endTurn(run); // 11 * 1.5 = 16 - 8 block = 8 lost (vuln decremented to 1 at end of our turn, still active)
  assert.equal(run.hp, hp - 8);
  assert.equal(b.enemies[0].hp, 97);
  L.endTurn(run); // atk 6 + curse 2
  assert.equal([...b.discard, ...b.hand, ...b.draw].filter((c) => c === "snag").length, 2);
  // Snags can't be played
  b.hand = ["snag"]; assert.equal(L.canPlay(run, 0), false);
  const run2 = battleRun(["imp"], []); run2.battle.enemies[0].step = 1;
  L.endTurn(run2); assert.equal(run2.battle.enemies[0].str, 2);
});

test("victory → reward → map; elites give max HP; boss win ends the run", () => {
  const run = battleRun(["mossling"], ["hammer"]);
  run.battle.enemies[0].hp = 5;
  L.play(run, 0, 0);
  assert.equal(run.battle.result, "won");
  const gold = run.gold;
  L.claimVictory(run);
  assert.equal(run.phase, "reward"); assert.equal(run.reward.cards.length, 3);
  assert.ok(run.gold > gold);
  const n = run.deck.length;
  L.takeReward(run, 1);
  assert.equal(run.deck.length, n + 1); assert.equal(run.phase, "map"); assert.equal(run.floor, 1);
  run.battle = { kind: "boss", result: "won", enemies: [] };
  run.phase = "battle";
  L.claimVictory(run);
  assert.equal(run.phase, "won"); assert.ok(L.score(run) > 200);
});

test("rest, prune and shop", () => {
  const run = fresh(4);
  run.phase = "rest"; run.pos = [5, 0]; run.hp = 30;
  assert.equal(L.restHeal(run), Math.round(72 * 0.3)); assert.equal(run.phase, "map");
  run.phase = "rest"; L.restPrune(run); assert.equal(run.phase, "prune");
  L.prune(run, -1); assert.equal(run.phase, "rest"); // cancel
  L.restPrune(run); L.prune(run, 0); assert.equal(run.deck.length, 9); assert.equal(run.phase, "map");
  run.phase = "map"; run.pos = null;
  run.map.layers[0][0].t = "shop";
  L.enter(run, 0, 0);
  assert.equal(run.phase, "shop"); assert.equal(run.shop.items.length, 4);
  run.gold = 500;
  const it = run.shop.items[0];
  assert.ok(L.shopBuy(run, 0)); assert.equal(run.gold, 500 - it.price); assert.ok(!L.shopBuy(run, 0));
  assert.ok(L.shopRemove(run)); L.prune(run, 0); assert.equal(run.phase, "shop"); assert.ok(run.shop.removed);
  run.hp = 10; assert.ok(L.shopHeal(run)); assert.equal(run.hp, 25);
  L.leaveShop(run); assert.equal(run.phase, "map");
});

test("runs are deterministic per seed, serialisable, and winnable by a simple bot", () => {
  const go = (seed) => { const run = L.newRun(seed); let g = 0; while (!["won", "lost"].includes(run.phase) && g++ < 4000) { L.autoStep(run); JSON.parse(JSON.stringify(run)); } return run; };
  const a = go(77), b = go(77);
  assert.deepEqual(a, b);
  // resuming from a JSON copy mid-run continues identically
  const r1 = L.newRun(31); for (let i = 0; i < 25; i++) L.autoStep(r1);
  const r2 = JSON.parse(JSON.stringify(r1));
  for (let i = 0; i < 40; i++) { L.autoStep(r1); L.autoStep(r2); }
  assert.deepEqual(r1, r2);
  let wins = 0;
  for (let s = 1; s <= 60; s++) { const r = go(s * 101); if (r.phase === "won") wins++; assert.ok(["won", "lost"].includes(r.phase)); }
  assert.ok(wins >= 3, "bot wins " + wins);
});

test("a battle won by end-of-turn venom ends without starting a new turn", () => {
  const run = battleRun(["mossling"], ["ward"]);
  const b = run.battle;
  b.enemies[0].hp = 3; b.enemies[0].poison = 5;
  const turn = b.turn;
  const ev = L.endTurn(run);
  assert.equal(b.result, "won");
  assert.equal(b.turn, turn);
  assert.ok(!ev.some((e) => e.k === "turn"));
  assert.ok(ev.some((e) => e.k === "won"));
});
