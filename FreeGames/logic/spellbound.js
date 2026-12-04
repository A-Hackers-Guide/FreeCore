// Spellbound Deck — deck-building card battler rules. Pure: no DOM, importable from node.
// A run is one plain JSON object (serialisable); every function mutates it and returns events
// for the UI to animate. Randomness comes from run.rs (mulberry32 state) so a seed replays exactly.
import { mulberry32 } from "../lib/rng.js";
import { CARDS, STARTER, ENEMIES, ENCOUNTERS } from "./spellbound-data.js";

export { CARDS, ENEMIES, STARTER };
export const LAYERS = 6;          // map rows before the boss
export const START_HP = 72;
export const HAND = 5, ENERGY = 3, MAX_HAND = 10;
const ENEMY_FX = new Set(["dmg", "weak", "vuln", "poison", "wilt", "blockdmg", "poisonx"]);

/* ------------------------------------------------------------ helpers */
function withRng(run, fn) { const r = mulberry32(run.rs); const v = fn(r); run.rs = r.state(); return v; }
export const card = (id) => CARDS[id];
export const needsTarget = (id) => CARDS[id].fx.some((f) => Object.keys(f).some((k) => ENEMY_FX.has(k)));

export function cardDesc(id) {
  const c = CARDS[id], out = [];
  if (c.type === "cur") return "Unplayable. Clogs your hand.";
  for (const f of c.fx) {
    if (f.dmg != null) out.push(`Deal ${f.dmg} damage${f.x ? ` ${f.x} times` : ""}.`);
    if (f.all != null) out.push(`Deal ${f.all} damage to ALL enemies${f.x ? ` ${f.x} times` : ""}.`);
    if (f.blockdmg) out.push("Deal damage equal to your Block.");
    if (f.block != null) out.push(`Gain ${f.block} Block.`);
    if (f.dblock) out.push("Double your Block.");
    if (f.draw != null) out.push(`Draw ${f.draw} card${f.draw > 1 ? "s" : ""}.`);
    if (f.energy != null) out.push(`Gain ${f.energy} energy.`);
    if (f.weak != null) out.push(`Apply ${f.weak} Weak.`);
    if (f.vuln != null) out.push(`Apply ${f.vuln} Exposed.`);
    if (f.poison != null) out.push(`Apply ${f.poison} Venom.`);
    if (f.allWeak != null) out.push(`Apply ${f.allWeak} Weak to ALL.`);
    if (f.allVuln != null) out.push(`Apply ${f.allVuln} Exposed to ALL.`);
    if (f.allPoison != null) out.push(`Apply ${f.allPoison} Venom to ALL.`);
    if (f.poisonx != null) out.push(`Multiply a foe's Venom by ${f.poisonx}.`);
    if (f.wilt != null) out.push(`Foe loses ${f.wilt} Strength.`);
    if (f.str != null) out.push(`Gain ${f.str} Strength.`);
    if (f.dex != null) out.push(`Gain ${f.dex} Agility.`);
    if (f.heal != null) out.push(`Heal ${f.heal} HP.`);
    if (f.selfdmg != null) out.push(`Lose ${f.selfdmg} HP.`);
    if (f.thorns != null) out.push(`Gain ${f.thorns} Thorns.`);
    if (f.ward != null) out.push(`Each turn, gain ${f.ward} Block.`);
    if (f.flow != null) out.push(`Each turn, draw ${f.flow} more.`);
    if (f.regen != null) out.push(`Each turn, heal ${f.regen}.`);
    if (f.surge != null) out.push(`Each turn, +${f.surge} energy.`);
  }
  if (c.exhaust) out.push("Fades.");
  return out.join(" ");
}

// Attack maths: base + strength, Weak attacker ×0.75, Exposed defender ×1.5 (floored, never negative).
export function attackDamage(base, atk, def) {
  let d = Math.max(0, base + (atk.str || 0));
  if (atk.weak > 0) d = Math.floor(d * 0.75);
  if (def.vuln > 0) d = Math.floor(d * 1.5);
  return d;
}
// Applies damage through block; returns [hpLost, blocked].
export function applyHit(target, amount) {
  const blocked = Math.min(target.block || 0, amount);
  target.block -= blocked;
  const lost = amount - blocked;
  target.hp -= lost;
  return [lost, blocked];
}
export const intentOf = (e) => ENEMIES[e.id].moves[e.step % ENEMIES[e.id].moves.length];

/* ------------------------------------------------------------ map */
export function genMap(rng) {
  const layers = [];
  for (let i = 0; i < LAYERS; i++) {
    const w = 2 + (rng() < 0.5 ? 1 : 0);
    const row = [];
    for (let j = 0; j < w; j++) row.push({ t: "fight", edges: [] });
    layers.push(row);
  }
  for (let i = 1; i < LAYERS - 1; i++) for (const n of layers[i]) {
    const opts = [["fight", 40], ["shop", 14], ["treasure", 12]];
    if (i >= 2) opts.push(["elite", 18], ["rest", 14]);
    let tot = opts.reduce((a, o) => a + o[1], 0), r = rng() * tot;
    for (const [t, w] of opts) { if ((r -= w) < 0) { n.t = t; break; } }
  }
  for (const n of layers[LAYERS - 1]) n.t = "rest";
  const mids = [];
  for (let i = 2; i < LAYERS - 1; i++) layers[i].forEach((n, j) => mids.push([i, j]));
  const has = (t) => layers.some((row) => row.some((n) => n.t === t));
  if (!has("elite")) { const [i, j] = rng.pick(mids); layers[i][j].t = "elite"; }
  if (!has("shop")) { const free = mids.filter(([i, j]) => layers[i][j].t !== "elite"); const [i, j] = rng.pick(free); layers[i][j].t = "shop"; }
  // edges: project each node onto the next row, sometimes add a neighbour, then make sure every node has a parent
  for (let i = 0; i < LAYERS - 1; i++) {
    const a = layers[i], b = layers[i + 1];
    const proj = (j) => Math.round((j * (b.length - 1)) / Math.max(1, a.length - 1));
    a.forEach((n, j) => {
      const k = proj(j);
      n.edges.push(k);
      if (rng() < 0.45) { const k2 = k + (rng() < 0.5 ? -1 : 1); if (k2 >= 0 && k2 < b.length && !n.edges.includes(k2)) n.edges.push(k2); }
    });
    b.forEach((_, k) => {
      if (a.some((n) => n.edges.includes(k))) return;
      let best = 0, bd = 1e9;
      a.forEach((n, j) => { const d = Math.abs(j / Math.max(1, a.length - 1) - k / Math.max(1, b.length - 1)); if (d < bd) { bd = d; best = j; } });
      a[best].edges.push(k);
    });
    for (const n of a) n.edges.sort((x, y) => x - y);
  }
  return { layers };
}
// Nodes the player may enter next: [layer, index]; layer === LAYERS is the boss.
export function choices(run) {
  if (!run.pos) return run.map.layers[0].map((_, j) => [0, j]);
  const [l, j] = run.pos;
  if (l >= LAYERS - 1) return [[LAYERS, 0]];
  return run.map.layers[l][j].edges.map((k) => [l + 1, k]);
}

/* ------------------------------------------------------------ run */
export function newRun(seed) {
  const run = { v: 1, rs: seed >>> 0, hp: START_HP, maxHp: START_HP, gold: 60, deck: STARTER.slice(), pos: null, floor: 0, phase: "map",
    battle: null, reward: null, shop: null, after: null, stats: { kills: 0, elites: 0, maxPlayed: 0 }, won: false };
  withRng(run, (r) => { run.map = genMap(r); run.boss = r.pick(ENCOUNTERS.boss); });
  return run;
}
export function score(run) {
  return run.floor * 25 + run.stats.elites * 20 + run.stats.kills * 3 + (run.won ? 200 + Math.max(0, run.hp) : 0);
}

export function enter(run, l, j) {
  if (run.phase !== "map") return false;
  if (!choices(run).some(([a, b]) => a === l && b === j)) return false;
  run.pos = [l, j];
  const t = l === LAYERS ? "boss" : run.map.layers[l][j].t;
  if (t === "fight") withRng(run, (r) => startBattle(run, "fight", r.pick(l < 2 ? ENCOUNTERS.easy : ENCOUNTERS.mid), l));
  else if (t === "elite") withRng(run, (r) => startBattle(run, "elite", r.pick(ENCOUNTERS.elite), l));
  else if (t === "boss") startBattle(run, "boss", [run.boss], l);
  else if (t === "rest") run.phase = "rest";
  else if (t === "shop") openShop(run);
  else if (t === "treasure") { run.phase = "reward"; run.reward = withRng(run, (r) => ({ kind: "treasure", gold: 45 + r.int(30), cards: rollCards(r, 3, true), hp: 0 })); run.gold += run.reward.gold; }
  return true;
}
function nodeDone(run) {
  run.floor = Math.max(run.floor, run.pos[0] + 1);
  run.phase = "map"; run.reward = null; run.shop = null; run.battle = null;
}

function rollCards(r, n, rich) {
  const pool = Object.keys(CARDS).filter((k) => CARDS[k].rar >= 1 && CARDS[k].rar <= 3);
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 200) {
    const x = r() * 100;
    const rar = rich ? (x < 30 ? 1 : x < 78 ? 2 : 3) : (x < 58 ? 1 : x < 91 ? 2 : 3);
    const k = r.pick(pool.filter((p) => CARDS[p].rar === rar));
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

/* ------------------------------------------------------------ battle */
function startBattle(run, kind, ids, layer) {
  withRng(run, (r) => {
    const scale = 1 + 0.05 * layer;
    const enemies = ids.map((id) => {
      const d = ENEMIES[id];
      const hp = Math.round((d.hp[0] + r.int(d.hp[1] - d.hp[0] + 1)) * (d.boss ? 1 : scale));
      return { id, hp, maxHp: hp, block: 0, str: 0, weak: 0, vuln: 0, poison: 0, step: d.boss || d.elite ? 0 : r.int(d.moves.length), dead: false };
    });
    run.battle = { kind, enemies, draw: r.shuffle(run.deck.slice()), hand: [], discard: [], exhaust: [], powers: [], energy: 0, turn: 0, played: 0,
      p: { block: 0, str: 0, dex: 0, weak: 0, vuln: 0, thorns: 0, ward: 0, flow: 0, regen: 0, surge: 0 }, result: null };
  });
  run.phase = "battle";
  startTurn(run, []);
}
function drawCards(run, n, ev) {
  const b = run.battle;
  for (let i = 0; i < n; i++) {
    if (b.hand.length >= MAX_HAND) break;
    if (!b.draw.length) {
      if (!b.discard.length) break;
      b.draw = withRng(run, (r) => r.shuffle(b.discard.slice()));
      b.discard = [];
      ev.push({ k: "shuffle" });
    }
    b.hand.push(b.draw.pop());
  }
}
function startTurn(run, ev) {
  const b = run.battle, p = b.p;
  b.turn++; b.played = 0;
  p.block = 0;
  if (p.ward) { p.block += p.ward; ev.push({ k: "pblock", n: p.ward }); }
  if (p.regen) { const h = Math.min(p.regen, run.maxHp - run.hp); run.hp += h; if (h) ev.push({ k: "heal", n: h }); }
  b.energy = ENERGY + p.surge;
  drawCards(run, HAND + p.flow, ev);
  ev.push({ k: "turn" });
}
const alive = (b) => b.enemies.filter((e) => !e.dead);
function checkDeaths(run, ev) {
  const b = run.battle;
  b.enemies.forEach((e, i) => { if (!e.dead && e.hp <= 0) { e.dead = true; e.hp = 0; run.stats.kills++; ev.push({ k: "die", e: i }); } });
  if (run.hp <= 0) { run.hp = 0; b.result = "lost"; run.phase = "lost"; ev.push({ k: "lost" }); return; }
  if (!alive(b).length) { b.result = "won"; ev.push({ k: "won" }); }
}

export function canPlay(run, hi) {
  const b = run.battle;
  if (!b || b.result || run.phase !== "battle") return false;
  const id = b.hand[hi];
  if (!id) return false;
  const c = CARDS[id];
  return c.cost >= 0 && c.cost <= b.energy;
}

export function play(run, hi, ti = -1) {
  const ev = [];
  if (!canPlay(run, hi)) return null;
  const b = run.battle, p = b.p, id = b.hand[hi], c = CARDS[id];
  let tgt = b.enemies[ti];
  if (needsTarget(id) && (!tgt || tgt.dead)) { tgt = alive(b)[0]; ti = b.enemies.indexOf(tgt); }
  b.energy -= c.cost;
  b.hand.splice(hi, 1);
  b.played++;
  run.stats.maxPlayed = Math.max(run.stats.maxPlayed, b.played);
  ev.push({ k: "play", id, e: ti });
  const hitE = (e, i, base) => {
    if (e.dead) return;
    const [lost, blocked] = applyHit(e, attackDamage(base, p, e));
    ev.push({ k: "hit", e: i, n: lost, blocked });
  };
  for (const f of c.fx) {
    const reps = f.x || 1;
    if (f.dmg != null) for (let r = 0; r < reps; r++) hitE(tgt, ti, f.dmg);
    if (f.all != null) for (let r = 0; r < reps; r++) b.enemies.forEach((e, i) => hitE(e, i, f.all));
    if (f.blockdmg) hitE(tgt, ti, p.block);
    if (f.block != null) { const n = Math.max(0, f.block + p.dex); p.block += n; ev.push({ k: "pblock", n }); }
    if (f.dblock) { ev.push({ k: "pblock", n: p.block }); p.block *= 2; }
    if (f.draw != null) drawCards(run, f.draw, ev);
    if (f.energy != null) b.energy += f.energy;
    if (f.weak != null && tgt) { tgt.weak += f.weak; ev.push({ k: "status", e: ti, s: "weak" }); }
    if (f.vuln != null && tgt) { tgt.vuln += f.vuln; ev.push({ k: "status", e: ti, s: "vuln" }); }
    if (f.poison != null && tgt) { tgt.poison += f.poison; ev.push({ k: "status", e: ti, s: "poison" }); }
    if (f.poisonx != null && tgt) { tgt.poison *= f.poisonx; ev.push({ k: "status", e: ti, s: "poison" }); }
    if (f.wilt != null && tgt) { tgt.str -= f.wilt; ev.push({ k: "status", e: ti, s: "wilt" }); }
    for (const [key, s] of [["allWeak", "weak"], ["allVuln", "vuln"], ["allPoison", "poison"]]) if (f[key] != null) b.enemies.forEach((e, i) => { if (!e.dead) { e[s] += f[key]; ev.push({ k: "status", e: i, s }); } });
    for (const key of ["str", "dex", "thorns", "ward", "flow", "regen", "surge"]) if (f[key] != null) { p[key] += f[key]; ev.push({ k: "buff", s: key }); }
    if (f.heal != null) { const h = Math.min(f.heal, run.maxHp - run.hp); run.hp += h; ev.push({ k: "heal", n: h }); }
    if (f.selfdmg != null) { run.hp -= f.selfdmg; ev.push({ k: "phit", n: f.selfdmg, blocked: 0 }); }
  }
  if (c.type === "pow") b.powers.push(id);
  else if (c.exhaust) b.exhaust.push(id);
  else b.discard.push(id);
  checkDeaths(run, ev);
  return ev;
}

export function endTurn(run) {
  const b = run.battle, p = b.p, ev = [];
  if (!b || b.result || run.phase !== "battle") return null;
  b.discard.push(...b.hand); b.hand = [];
  if (p.weak) p.weak--;
  if (p.vuln) p.vuln--;
  for (let i = 0; i < b.enemies.length; i++) {
    const e = b.enemies[i];
    if (e.dead) continue;
    e.block = 0;
    if (e.poison > 0) { e.hp -= e.poison; ev.push({ k: "poison", e: i, n: e.poison }); e.poison--; checkDeaths(run, ev); if (e.dead) continue; }
    const m = intentOf(e);
    ev.push({ k: "act", e: i });
    if (m.def) { e.block += m.def; ev.push({ k: "eblock", e: i, n: m.def }); }
    if (m.buff) { e.str += m.buff; ev.push({ k: "ebuff", e: i }); }
    if (m.atk != null) for (let r = 0; r < (m.x || 1); r++) {
      const [lost, blocked] = applyHit({ get block() { return p.block; }, set block(v) { p.block = v; }, get hp() { return run.hp; }, set hp(v) { run.hp = v; } }, attackDamage(m.atk, e, p));
      ev.push({ k: "phit", n: lost, blocked, e: i });
      if (p.thorns) { e.hp -= p.thorns; ev.push({ k: "hit", e: i, n: p.thorns, blocked: 0, thorns: true }); }
      if (run.hp <= 0 || e.hp <= 0) break;
    }
    if (m.weak) { p.weak += m.weak; ev.push({ k: "pstatus", s: "weak" }); }
    if (m.vuln) { p.vuln += m.vuln; ev.push({ k: "pstatus", s: "vuln" }); }
    if (m.curse) { for (let c = 0; c < m.curse; c++) b.discard.push("snag"); ev.push({ k: "curse", n: m.curse, e: i }); }
    if (e.weak) e.weak--;
    if (e.vuln) e.vuln--;
    e.step++;
    checkDeaths(run, ev);
    if (b.result) return ev;
  }
  if (b.result) return ev;
  startTurn(run, ev);
  return ev;
}

// After the victory animation: gold, card choice (and max HP for elites). Boss → run won.
export function claimVictory(run) {
  const b = run.battle;
  if (!b || b.result !== "won") return false;
  if (b.kind === "boss") { run.won = true; run.floor = LAYERS + 1; run.phase = "won"; run.battle = null; return true; }
  if (b.kind === "elite") run.stats.elites++;
  run.reward = withRng(run, (r) => ({ kind: b.kind, gold: b.kind === "elite" ? 35 + r.int(16) : 14 + r.int(12), cards: rollCards(r, 3, b.kind === "elite"), hp: b.kind === "elite" ? 6 : 0 }));
  run.gold += run.reward.gold;
  run.maxHp += run.reward.hp; run.hp += run.reward.hp;
  run.battle = null;
  run.phase = "reward";
  return true;
}
export function takeReward(run, i) {
  if (run.phase !== "reward") return false;
  if (i >= 0 && run.reward.cards[i]) run.deck.push(run.reward.cards[i]);
  nodeDone(run);
  return true;
}

/* ------------------------------------------------------------ rest / shop / prune */
export function restHeal(run) {
  if (run.phase !== "rest") return 0;
  const h = Math.min(Math.round(run.maxHp * 0.3), run.maxHp - run.hp);
  run.hp += h; nodeDone(run);
  return h;
}
export function restPrune(run) { if (run.phase !== "rest") return false; run.phase = "prune"; run.after = "map"; return true; }
export function prune(run, di) {
  if (run.phase !== "prune") return false;
  if (di >= 0 && run.deck[di] && run.deck.length > 5) {
    run.deck.splice(di, 1);
    if (run.after === "shop") { run.gold -= run.shop.removeCost; run.shop.removed = true; }
  }
  if (run.after === "shop") run.phase = "shop";
  else if (di >= 0) nodeDone(run);
  else run.phase = "rest"; // cancelled: back to the campfire
  return true;
}
function openShop(run) {
  run.shop = withRng(run, (r) => ({
    items: rollCards(r, 4, false).map((id) => ({ id, price: [0, 45, 70, 110][CARDS[id].rar] + r.int(11), sold: false })),
    removeCost: 60, removed: false, healCost: 35, healed: false,
  }));
  run.phase = "shop";
}
export function shopBuy(run, i) {
  const s = run.shop, it = s && s.items[i];
  if (run.phase !== "shop" || !it || it.sold || run.gold < it.price) return false;
  run.gold -= it.price; it.sold = true; run.deck.push(it.id);
  return true;
}
export function shopRemove(run) {
  const s = run.shop;
  if (run.phase !== "shop" || s.removed || run.gold < s.removeCost || run.deck.length <= 5) return false;
  run.phase = "prune"; run.after = "shop";
  return true;
}
export function shopHeal(run) {
  const s = run.shop;
  if (run.phase !== "shop" || s.healed || run.gold < s.healCost || run.hp >= run.maxHp) return false;
  run.gold -= s.healCost; s.healed = true; run.hp = Math.min(run.maxHp, run.hp + 15);
  return true;
}
export function leaveShop(run) { if (run.phase !== "shop") return false; nodeDone(run); return true; }

/* ------------------------------------------------------------ simple bot (tests + demo) */
function incoming(run) {
  const b = run.battle;
  return alive(b).reduce((a, e) => { const m = intentOf(e); return a + (m.atk != null ? attackDamage(m.atk, e, b.p) * (m.x || 1) : 0); }, 0);
}
function cardValue(run, id, need) {
  const b = run.battle, p = b.p, c = CARDS[id], foes = alive(b);
  const low = foes.reduce((m, e) => (e.hp < m.hp ? e : m), foes[0]);
  let v = 0;
  for (const f of c.fx) {
    const reps = f.x || 1;
    if (f.dmg != null) v += Math.min(low.hp + low.block, attackDamage(f.dmg, p, low) * reps);
    if (f.all != null) v += foes.reduce((a, e) => a + Math.min(e.hp, attackDamage(f.all, p, e) * reps), 0);
    if (f.blockdmg) v += p.block;
    if (f.block != null) v += Math.min(need, f.block + p.dex) * 1.3 + 0.5;
    if (f.dblock) v += Math.min(need, p.block) * 1.3;
    if (f.draw) v += 3 * f.draw;
    if (f.energy) v += 5 * f.energy;
    if (f.weak || f.vuln || f.allWeak || f.allVuln) v += 4;
    if (f.poison || f.allPoison) v += (f.poison || f.allPoison * foes.length) * 1.5;
    if (f.poisonx) v += low.poison * 1.5;
    if (f.wilt) v += 5;
    for (const k of ["str", "dex", "thorns", "ward", "flow", "regen", "surge"]) if (f[k]) v += b.turn < 4 ? 14 : 4;
    if (f.heal) v += Math.min(f.heal, run.maxHp - run.hp);
    if (f.selfdmg) v -= run.hp < 20 ? 50 : f.selfdmg;
  }
  return v / (c.cost + 0.6);
}
export function autoTurn(run) {
  const b = run.battle;
  for (let guard = 0; guard < 30 && !b.result; guard++) {
    const need = Math.max(0, incoming(run) - b.p.block);
    let best = -1, bv = 0.5;
    b.hand.forEach((id, i) => { if (canPlay(run, i)) { const v = cardValue(run, id, need); if (v > bv) { bv = v; best = i; } } });
    if (best < 0) break;
    const foes = alive(b), low = foes.reduce((m, e) => (e.hp < m.hp ? e : m), foes[0]);
    play(run, best, b.enemies.indexOf(low));
  }
  if (!b.result) endTurn(run);
}
// Advance a run by one decision with the bot (used by tests and the harness).
export function autoStep(run) {
  switch (run.phase) {
    case "map": {
      const ch = choices(run);
      const t = (c) => (c[0] === LAYERS ? "boss" : run.map.layers[c[0]][c[1]].t);
      const pref = run.hp < run.maxHp * 0.5 ? ["rest", "shop", "treasure", "fight", "elite", "boss"] : ["treasure", "fight", "shop", "elite", "rest", "boss"];
      ch.sort((a, b) => pref.indexOf(t(a)) - pref.indexOf(t(b)));
      return enter(run, ch[0][0], ch[0][1]);
    }
    case "battle": if (run.battle.result === "won") return claimVictory(run); autoTurn(run); return true;
    case "reward": return takeReward(run, 0);
    case "rest": return run.hp < run.maxHp * 0.75 ? restHeal(run) : restPrune(run);
    case "prune": { const i = run.deck.indexOf("snag") >= 0 ? run.deck.indexOf("snag") : run.deck.indexOf("bolt"); return prune(run, i); }
    case "shop": { const i = run.shop.items.findIndex((it) => !it.sold && it.price <= run.gold); if (i >= 0) return shopBuy(run, i); return leaveShop(run); }
    default: return false;
  }
}
