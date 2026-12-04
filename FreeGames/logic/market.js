// Market Sails (trading voyage) — pure rules: ports, prices, trading, sailing and voyage events. No DOM.
// Buy goods where they're made, sail them to where they're wanted, sell, repeat until the season
// ends. Every unit you buy pushes that port's price up a little, every unit you sell pushes it down,
// and prices drift back towards normal day by day. The game state carries its own random number
// state (`r`), so a saved voyage resumes with exactly the same luck and a daily seed is fair.
export const GOODS = [
  { id: "grain", name: "Grain", base: 18 },
  { id: "cloth", name: "Cloth", base: 42 },
  { id: "spice", name: "Spice", base: 85 },
  { id: "iron", name: "Iron", base: 60 },
];
// Original harbour towns. f: price factor per good (below 1 = made here and cheap, above 1 = wanted here).
export const PORTS = [
  { id: "gull", name: "Gullhaven", x: 0.16, y: 0.24, f: [0.6, 1.25, 1.35, 1.05] },
  { id: "tam", name: "Tamberley", x: 0.52, y: 0.12, f: [1.2, 0.62, 1.2, 1.3] },
  { id: "red", name: "Redstone Quay", x: 0.86, y: 0.3, f: [1.35, 1.1, 0.95, 0.6] },
  { id: "moss", name: "Mossmouth", x: 0.3, y: 0.78, f: [1.05, 1.35, 0.62, 1.2] },
  { id: "cop", name: "Copperbay", x: 0.78, y: 0.82, f: [1.4, 0.95, 1.25, 0.8] },
];
export const DIFFS = [
  { days: 50, gold: 200, vol: 0.04, goal: 1500 },
  { days: 40, gold: 150, vol: 0.07, goal: 2000 },
  { days: 32, gold: 120, vol: 0.1, goal: 2000 },
];
export const IMPACT = 0.015, SPREAD = 0.04, HOLD0 = 20, HOLD_STEP = 10, MAX_UPGRADES = 3;
export const upgradeCost = (s) => 150 * (s.upgrades + 1);

// Small seeded generator kept inside the state.
export function rand(s) {
  s.r = (s.r + 0x6D2B79F5) | 0;
  let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function sailDays(a, b) {
  if (a === b) return 0;
  const A = PORTS[a], B = PORTS[b];
  return Math.max(1, Math.round(Math.hypot(A.x - B.x, A.y - B.y) * 6));
}

export function newGame(seed, diff = 1) {
  const D = DIFFS[diff] ?? DIFFS[1];
  const s = { r: seed | 0, diff, day: 1, days: D.days, gold: D.gold, hold: HOLD0, upgrades: 0, cargo: GOODS.map(() => 0), paid: GOODS.map(() => 0), port: 0, mid: [], over: false, log: [] };
  s.port = Math.floor(rand(s) * PORTS.length);
  s.mid = PORTS.map((p) => GOODS.map((g, k) => round2(g.base * p.f[k] * (0.9 + rand(s) * 0.2))));
  return s;
}
const round2 = (v) => Math.round(v * 100) / 100;
export const normal = (p, k) => GOODS[k].base * PORTS[p].f[k];
export const buyPrice = (s, k, p = s.port) => Math.max(1, Math.ceil(s.mid[p][k] * (1 + SPREAD)));
export const sellPrice = (s, k, p = s.port) => Math.max(1, Math.floor(s.mid[p][k] * (1 - SPREAD)));
export const used = (s) => s.cargo.reduce((a, b) => a + b, 0);
export const room = (s) => s.hold - used(s);
// Most units affordable right now (each one costs a little more than the last).
export function maxBuy(s, k) {
  let n = 0, gold = s.gold, mid = s.mid[s.port][k];
  while (n < room(s)) { const c = Math.max(1, Math.ceil(mid * (1 + SPREAD))); if (c > gold) break; gold -= c; mid *= 1 + IMPACT; n++; }
  return n;
}
// → total paid / earned, or 0 if impossible.
export function buy(s, k, qty = 1) {
  if (s.over || qty < 1 || qty > maxBuy(s, k)) return 0;
  let total = 0;
  for (let i = 0; i < qty; i++) { const c = buyPrice(s, k); total += c; s.gold -= c; s.mid[s.port][k] = round2(s.mid[s.port][k] * (1 + IMPACT)); }
  s.paid[k] += total; s.cargo[k] += qty;
  return total;
}
export function sell(s, k, qty = 1) {
  if (s.over || qty < 1 || qty > s.cargo[k]) return 0;
  let total = 0;
  for (let i = 0; i < qty; i++) { const c = sellPrice(s, k); total += c; s.gold += c; s.mid[s.port][k] = round2(s.mid[s.port][k] * (1 - IMPACT)); }
  s.paid[k] = s.cargo[k] - qty ? Math.round((s.paid[k] * (s.cargo[k] - qty)) / s.cargo[k]) : 0;
  s.cargo[k] -= qty;
  return total;
}
export const avgPaid = (s, k) => (s.cargo[k] ? Math.round(s.paid[k] / s.cargo[k]) : 0);
export function upgrade(s) {
  if (s.over || s.upgrades >= MAX_UPGRADES || s.gold < upgradeCost(s)) return false;
  s.gold -= upgradeCost(s); s.upgrades++; s.hold += HOLD_STEP;
  return true;
}
// One day of markets everywhere: prices drift back towards normal, with day-to-day wobble.
function tick(s) {
  const D = DIFFS[s.diff] ?? DIFFS[1];
  for (let p = 0; p < PORTS.length; p++) for (let k = 0; k < GOODS.length; k++) {
    const n = normal(p, k), m = s.mid[p][k];
    s.mid[p][k] = round2(Math.max(n * 0.35, Math.min(n * 2.4, m + (n - m) * 0.18 + (rand(s) - 0.5) * 2 * D.vol * n)));
  }
  s.day++;
}
// Wait in port for a day.
export function wait(s) { if (s.over || s.day >= s.days) return false; tick(s); return true; }
// Sail to port `to`. → { ok, days, events: [{ kind, text }] }
export function sail(s, to) {
  if (s.over || to === s.port || to < 0 || to >= PORTS.length) return { ok: false };
  let days = sailDays(s.port, to);
  if (s.day + days > s.days) return { ok: false, tooFar: true };
  const events = [];
  const roll = rand(s);
  if (roll < 0.14 && days > 1) { days--; events.push({ kind: "wind", text: "Fair winds: you arrive a day early." }); }
  else if (roll < 0.26 && s.day + days + 1 <= s.days) { days++; events.push({ kind: "calm", text: "Becalmed: the voyage takes a day longer." }); }
  else if (roll < 0.36 && used(s) > 0) {
    const ks = GOODS.map((_, k) => k).filter((k) => s.cargo[k] > 0), k = ks[Math.floor(rand(s) * ks.length)];
    const lost = Math.max(1, Math.round(s.cargo[k] * 0.2));
    s.paid[k] = Math.round((s.paid[k] * (s.cargo[k] - lost)) / s.cargo[k]); s.cargo[k] -= lost;
    events.push({ kind: "squall", text: `A squall washes ${lost} ${GOODS[k].name.toLowerCase()} overboard.` });
  } else if (roll < 0.44 && room(s) > 0) {
    const k = Math.floor(rand(s) * GOODS.length), got = Math.min(room(s), 1 + Math.floor(rand(s) * 3));
    s.cargo[k] += got;
    events.push({ kind: "crate", text: `You fish a floating crate out of the sea: ${got} ${GOODS[k].name.toLowerCase()}.` });
  }
  for (let d = 0; d < days; d++) tick(s);
  s.port = to;
  // harbour news: one market somewhere jumps or slumps
  if (rand(s) < 0.4) {
    const p = Math.floor(rand(s) * PORTS.length), k = Math.floor(rand(s) * GOODS.length), up = rand(s) < 0.55;
    s.mid[p][k] = round2(s.mid[p][k] * (up ? 1.5 : 0.6));
    events.push({ kind: "news", text: `Harbour news: ${GOODS[k].name.toLowerCase()} is ${up ? "scarce and dear" : "plentiful and cheap"} in ${PORTS[p].name}.`, port: p, good: k, up });
  }
  s.log.push({ day: s.day, to, events: events.map((e) => e.kind) });
  if (s.log.length > 60) s.log.shift();
  return { ok: true, days, events };
}
// Cargo is valued at what this port would pay for it.
export const cargoValue = (s) => s.cargo.reduce((a, q, k) => { let v = 0, mid = s.mid[s.port][k]; for (let i = 0; i < q; i++) { v += Math.max(1, Math.floor(mid * (1 - SPREAD))); mid *= 1 - IMPACT; } return a + v; }, 0);
export const worth = (s) => s.gold + cargoValue(s);
export function finish(s) { if (s.over) return worth(s); for (let k = 0; k < GOODS.length; k++) if (s.cargo[k]) sell(s, k, s.cargo[k]); s.over = true; return s.gold; }
export const canSailAnywhere = (s) => PORTS.some((_, p) => p !== s.port && s.day + sailDays(s.port, p) <= s.days);

// A simple trader (used for hints and tests): the best buy-here, sell-there run per day of sailing.
export function bestRun(s) {
  let best = null;
  for (let to = 0; to < PORTS.length; to++) {
    if (to === s.port) continue;
    const days = sailDays(s.port, to);
    if (s.day + days > s.days) continue;
    for (let k = 0; k < GOODS.length; k++) {
      const n = maxBuy(s, k) || 0;
      if (!n) continue;
      const gain = sellPrice(s, k, to) - buyPrice(s, k);
      const perDay = (gain * n * 0.8) / days;
      if (gain > 0 && (!best || perDay > best.perDay)) best = { k, to, n, gain, days, perDay };
    }
  }
  return best;
}
export function validState(s) {
  return !!s && Number.isInteger(s.day) && Number.isInteger(s.days) && s.day >= 1 && s.day <= s.days && Number.isFinite(s.gold) && s.gold >= 0 &&
    Array.isArray(s.cargo) && s.cargo.length === GOODS.length && s.cargo.every((q) => Number.isInteger(q) && q >= 0) && s.cargo.reduce((a, b) => a + b, 0) <= s.hold &&
    Array.isArray(s.mid) && s.mid.length === PORTS.length && s.mid.every((row) => Array.isArray(row) && row.length === GOODS.length && row.every((v) => Number.isFinite(v) && v > 0)) &&
    Number.isInteger(s.port) && s.port >= 0 && s.port < PORTS.length;
}
