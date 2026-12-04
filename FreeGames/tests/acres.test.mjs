import test from "node:test";
import assert from "node:assert/strict";
import { newGame, act, tick, sell, buy, price, growRate, catchUp, seasonOf, fieldSize, helperStep, basketValue, CROPS, UPGRADES, GOAL, DAY_TICKS, SEASON_DAYS, AWAY_TICK_MS, AWAY_CAP_MS, START_COINS, DUSK_RATE } from "../logic/acres.js";

const fresh = (seed = 7) => { const st = newGame(seed); st.event = null; return st; };

test("crops and upgrades are well formed", () => {
  assert.ok(CROPS.length >= 6);
  for (const c of CROPS) { assert.ok(c.price > c.cost, c.name); assert.ok(c.days >= 1); assert.ok(c.s.length >= 1); }
  assert.ok(CROPS.some((c) => c.s.includes(3)), "a winter crop exists");
  for (const u of UPGRADES) assert.equal(u.costs.length, u.desc.length);
});

test("till → plant → water → grow → harvest → sell", () => {
  const st = fresh();
  assert.equal(act(st, 0).k, "till");
  assert.equal(act(st, 0, 0).k, "plant");
  assert.equal(st.coins, START_COINS - CROPS[0].cost);
  // unwatered crops don't grow
  for (let i = 0; i < 10; i++) tick(st);
  assert.equal(st.tiles[0].g, 0);
  assert.equal(act(st, 0).k, "water");
  assert.equal(act(st, 0).k, "growing");
  let ripeSeen = false;
  for (let i = 0; i < DAY_TICKS - 11 && !ripeSeen; i++) ripeSeen = tick(st).some((e) => e.k === "ripe");
  // sunroot needs a full day of watered growth; it's not ripe before the day ends
  assert.equal(ripeSeen, false);
  st.tiles[0].g = 1;
  assert.equal(act(st, 0).k, "harvest");
  assert.equal(st.basket[0], 1);
  assert.equal(st.tiles[0].t, 1, "non-regrowing crop leaves tilled soil");
  const before = st.coins, v = basketValue(st);
  assert.equal(sell(st), v);
  assert.equal(st.coins, before + v);
  assert.deepEqual(st.basket, {});
});

test("can't plant without coins", () => {
  const st = fresh(); st.coins = 3; act(st, 0);
  assert.equal(act(st, 0, 5).k, "poor");
  assert.equal(st.tiles[0].t, 1);
});

test("regrowing crops keep their plant after harvest", () => {
  const st = fresh(); st.coins = 999; act(st, 1); act(st, 1, 3);
  st.tiles[1].g = 1; act(st, 1);
  assert.equal(st.tiles[1].t, 2); assert.equal(st.tiles[1].g, CROPS[3].regrow);
});

test("season preference changes growth speed, compost speeds it up", () => {
  const st = fresh(); st.day = 1; // spring
  assert.equal(seasonOf(1), 0); assert.equal(seasonOf(SEASON_DAYS + 1), 1); assert.equal(seasonOf(SEASON_DAYS * 4 + 1), 0);
  const spring = growRate(st, 0), offSeason = growRate(st, 3);
  assert.ok(Math.abs(spring - 1 / DAY_TICKS) < 1e-12);
  assert.ok(offSeason < spring / CROPS[3].days * 1.01);
  st.up.fert = 2;
  assert.ok(Math.abs(growRate(st, 0) - 1.5 / DAY_TICKS) < 1e-12);
  st.day = SEASON_DAYS * 3 + 1; st.up.fert = 0; // winter
  assert.ok(growRate(st, 7) > growRate(st, 0) * 2);
});

test("prices: hot crop, boom, stand and dusk rate", () => {
  const st = fresh(); st.hot = 1;
  assert.equal(price(st, 0), CROPS[0].price);
  assert.equal(price(st, 1), Math.round(CROPS[1].price * 1.5));
  st.event = "boom"; assert.equal(price(st, 0), Math.round(CROPS[0].price * 1.5));
  st.event = null; st.up.stand = 2; assert.equal(price(st, 0), Math.round(CROPS[0].price * 1.3));
  assert.equal(price(st, 0, true), Math.round(CROPS[0].price * 1.3 * DUSK_RATE));
});

test("upgrades cost coins, cap out, and the field grows keeping crops", () => {
  const st = fresh(); st.coins = 100000;
  act(st, 0); act(st, 0, 1); act(st, 5);
  assert.ok(buy(st, "field"));
  assert.deepEqual([st.cols, st.rows], fieldSize(1));
  assert.equal(st.tiles.length, 20);
  assert.equal(st.tiles[0].t, 2); // (0,0) kept
  assert.equal(st.tiles[6].t, 1); // old (1,1) index 5 → new index 6
  assert.ok(buy(st, "field"));
  assert.equal(buy(st, "field"), false, "maxed");
  assert.equal(st.tiles.length, 30);
  const poor = fresh(); poor.coins = 10; assert.equal(buy(poor, "help"), false); assert.equal(poor.up.help, 0);
});

test("day ends: leftovers auto-sold, new day rolls, sprinklers water rows", () => {
  const st = fresh(); st.coins = 10000 - 1 - 0; st.coins = 2000; st.up.sprk = 1;
  st.basket = { 0: 2 };
  st.tick = DAY_TICKS - 1;
  const ev = tick(st);
  const dusk = ev.find((e) => e.k === "dusk"); assert.ok(dusk);
  assert.equal(dusk.sold, 2 * price(st, 0, true));
  assert.ok(ev.find((e) => e.k === "dawn"));
  assert.equal(st.day, 2); assert.equal(st.tick, 0);
  for (let i = 0; i < st.cols * 2; i++) assert.equal(st.tiles[i].w, true);
  if (st.event !== "rain") assert.equal(st.tiles[st.cols * 2].w, false);
});

test("crows eat growing crops unless there's a scarecrow", () => {
  let found = 0;
  for (let seed = 1; seed < 400 && found < 2; seed++) {
    for (const crow of [0, 1]) {
      const st = newGame(seed); st.coins = 9999; st.up.crow = crow;
      for (let i = 0; i < st.tiles.length; i++) { act(st, i); act(st, i, 0); }
      st.tick = DAY_TICKS - 1;
      const dawn = tick(st).find((e) => e.k === "dawn");
      if (crow === 0 && dawn.event === "crows") { assert.equal(dawn.eaten.length, 2); assert.equal(st.tiles.filter((t) => t.t === 2).length, st.tiles.length - 2); found++; }
      if (crow === 1) { assert.equal(dawn.eaten.length, 0); assert.notEqual(dawn.event, "crows"); }
    }
  }
  assert.ok(found >= 1, "some seed produced crows");
});

test("helpers harvest, replant and water", () => {
  const st = fresh(); st.coins = 500; st.up.help = 3;
  act(st, 0); act(st, 0, 1); st.tiles[0].g = 1;
  act(st, 1); act(st, 1, 0);
  const h = helperStep(st);
  assert.equal(h.what, "harvest"); assert.equal(st.basket[1], 1);
  assert.equal(st.tiles[0].t, 2); assert.equal(st.tiles[0].g, 0); assert.equal(st.coins, 500 - 15 - 8 - 15);
  const w = helperStep(st);
  assert.equal(w.what, "water");
});

test("reaching the goal marks the win day", () => {
  const st = fresh(); st.coins = GOAL - 10; st.basket = { 5: 1 }; st.day = 9;
  sell(st);
  assert.equal(st.won, true); assert.equal(st.wonDay, 9);
});

test("offline catch-up is capped at 8 hours and runs the farm", () => {
  const st = fresh(); st.coins = 5000; st.up.help = 3; st.up.sprk = 3;
  for (let i = 0; i < st.tiles.length; i++) { act(st, i); act(st, i, 0); }
  const r = catchUp(st, 24 * 3600 * 1000);
  assert.equal(r.capped, true);
  assert.equal(r.ms, AWAY_CAP_MS);
  assert.equal(r.ticks, AWAY_CAP_MS / AWAY_TICK_MS);
  assert.equal(r.days, Math.floor(r.ticks / DAY_TICKS));
  assert.ok(r.harvested > 0, "helpers harvested while away");
  assert.ok(r.coins > 0, "earned while away");
  const st2 = fresh(); const r2 = catchUp(st2, 30 * 60000);
  assert.equal(r2.capped, false); assert.equal(r2.ticks, 30); assert.equal(st2.tick, 30);
  const st3 = fresh(); assert.equal(catchUp(st3, -5000).ticks, 0);
});

test("deterministic for a seed and serializable", () => {
  const a = newGame(42), b = newGame(42);
  for (let i = 0; i < DAY_TICKS * 5; i++) { tick(a); tick(b); }
  assert.deepEqual(a, b);
  const c = JSON.parse(JSON.stringify(a));
  tick(a); tick(c);
  assert.deepEqual(a, c);
});

test("a simple strategy reaches the goal", () => {
  const st = newGame(3);
  const plan = (s) => { const sea = s.day ? Math.floor((s.day - 1) / SEASON_DAYS) % 4 : 0; return [[5, 1, 0], [5, 4, 3], [5, 6, 4], [7]][sea]; };
  for (let t = 0; t < DAY_TICKS * 120 && !st.won; t++) {
    for (const id of ["sprk", "help", "field", "fert", "crow", "stand"]) if (st.coins > 800) buy(st, id);
    for (let i = 0; i < st.tiles.length; i++) {
      const tile = st.tiles[i];
      if (tile.t === 1) { const choice = plan(st).find((c) => st.coins >= CROPS[c].cost + 20); if (choice != null) act(st, i, choice); }
      else act(st, i, 0);
    }
    if (t % 12 === 0) sell(st);
    tick(st);
  }
  assert.ok(st.won, "won by day " + st.day + " with " + st.coins);
  assert.ok(st.wonDay > 5 && st.wonDay < 80, "win day " + st.wonDay);
});
