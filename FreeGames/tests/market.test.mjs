import test from "node:test";
import assert from "node:assert/strict";
import { GOODS, PORTS, DIFFS, newGame, buy, sell, maxBuy, buyPrice, sellPrice, room, upgrade, upgradeCost, wait, sail, sailDays, worth, finish, bestRun, validState, avgPaid, canSailAnywhere, HOLD0 } from "../logic/market.js";

test("new voyage: start gold, empty hold, prices near normal, deterministic", () => {
  const s = newGame(42, 1);
  assert.equal(s.gold, DIFFS[1].gold);
  assert.equal(room(s), HOLD0);
  assert.ok(validState(s));
  assert.deepEqual(newGame(42, 1), s);
  for (let p = 0; p < PORTS.length; p++) for (let k = 0; k < GOODS.length; k++) assert.ok(buyPrice(s, k, p) > sellPrice(s, k, p), "a spread between buying and selling");
});

test("trading moves prices: buying pushes up, selling pushes down", () => {
  const s = newGame(7, 1), k = 0;
  const mid0 = s.mid[s.port][k], gold0 = s.gold;
  const paid = buy(s, k, 3);
  assert.ok(paid > 0 && s.gold === gold0 - paid);
  assert.equal(s.cargo[k], 3);
  const mid1 = s.mid[s.port][k];
  assert.ok(mid1 > mid0);
  const got = sell(s, k, 3);
  assert.ok(got < paid, "selling straight back loses money");
  assert.ok(s.mid[s.port][k] < mid1);
  assert.equal(s.cargo[k], 0);
  assert.equal(buy(s, k, 999), 0, "can't buy more than you can afford or carry");
  assert.ok(maxBuy(s, k) <= room(s));
});

test("hold upgrades cost more each time and stop at three", () => {
  const s = newGame(1, 0); s.gold = 10000;
  const c1 = upgradeCost(s);
  assert.ok(upgrade(s)); assert.ok(upgradeCost(s) > c1);
  assert.ok(upgrade(s)); assert.ok(upgrade(s));
  assert.equal(upgrade(s), false);
  assert.equal(s.hold, HOLD0 + 30);
});

test("sailing takes days, prices drift back towards normal, the season ends", () => {
  const s = newGame(3, 1);
  const to = (s.port + 1) % PORTS.length, d = sailDays(s.port, to), day0 = s.day;
  const r = sail(s, to);
  assert.ok(r.ok);
  assert.equal(s.port, to);
  assert.ok(s.day - day0 >= Math.max(1, d - 1) && s.day - day0 <= d + 1, "winds may shorten or lengthen a voyage by a day");
  assert.equal(sail(s, s.port).ok, false, "already here");
  while (wait(s)) {}
  assert.equal(s.day, s.days);
  assert.equal(canSailAnywhere(s), false);
  assert.ok(validState(s));
});

test("same seed, same choices, same voyage (saves resume with the same luck)", () => {
  const run = () => { const s = newGame(99, 2); for (let i = 0; i < 6; i++) { const b = bestRun(s); if (!b) { wait(s); continue; } buy(s, b.k, b.n); sail(s, b.to); for (let k = 0; k < 4; k++) if (s.cargo[k]) sell(s, k, s.cargo[k]); } return s; };
  const a = run(), copy = JSON.parse(JSON.stringify(a));
  assert.deepEqual(a, run());
  assert.deepEqual(sail(copy, (copy.port + 2) % 5), sail(a, (a.port + 2) % 5), "a restored state behaves the same");
});

test("a simple trader grows its gold on every difficulty", () => {
  for (const diff of [0, 1, 2]) {
    let total = 0;
    for (let g = 1; g <= 20; g++) {
      const s = newGame(g * 7919, diff);
      for (let guard = 0; guard < 200 && !s.over; guard++) {
        for (let k = 0; k < 4; k++) if (s.cargo[k] && sellPrice(s, k) >= avgPaid(s, k)) sell(s, k, s.cargo[k]);
        const b = bestRun(s);
        if (b) { while (maxBuy(s, b.k) && sellPrice(s, b.k, b.to) - buyPrice(s, b.k) > 3) buy(s, b.k, 1); sail(s, b.to); }
        else if (!wait(s)) break;
      }
      total += finish(s);
      assert.ok(s.over);
    }
    assert.ok(total / 20 > DIFFS[diff].gold * 4, `diff ${diff}: average ${total / 20}`);
  }
});

test("worth counts cargo at this port's prices; validation rejects nonsense", () => {
  const s = newGame(5, 1);
  buy(s, 0, 2);
  assert.ok(worth(s) > s.gold && worth(s) < s.gold + 2 * buyPrice(s, 0));
  assert.equal(validState({ ...s, cargo: [99, 0, 0, 0] }), false);
  assert.equal(validState({ ...s, port: 9 }), false);
});
