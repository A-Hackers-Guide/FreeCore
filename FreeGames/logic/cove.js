// Quiet Cove — pure fishing rules: species table, bite selection, tension simulation, scoring. No DOM.
// All species are invented for this game. Sizes in cm; depth 0 (near the dock) .. 1 (far, deep water).

export const TIMES = ["dawn", "day", "dusk", "night"];
export const RARITY = { common: { w: 60, pts: 40, stars: 1 }, uncommon: { w: 25, pts: 110, stars: 2 }, rare: { w: 8, pts: 280, stars: 3 }, legendary: { w: 2, pts: 750, stars: 4 } };
export const SESSION = 180;

const F = (id, name, min, max, rarity, times, depth, pull, c1, c2) => ({ id, name, min, max, rarity, times, depth, pull, c1, c2 });
export const FISH = [
  F("pebble", "Pebble Perch", 8, 18, "common", ["dawn", "day"], [0, 0.5], 0.25, "#b9a27a", "#6e5c3e"),
  F("reedfin", "Reedfin Dart", 6, 14, "common", ["day", "dusk"], [0, 0.45], 0.2, "#9fd18b", "#4f7d3f"),
  F("sliplet", "Silver Sliplet", 5, 12, "common", ["dawn", "day", "dusk", "night"], [0, 0.65], 0.15, "#e3edf5", "#8aa0b3"),
  F("mudwhistle", "Mudwhistle Carp", 25, 55, "common", ["dusk", "night"], [0.4, 1], 0.45, "#a38459", "#5a4428"),
  F("copperback", "Copperback Bream", 15, 30, "common", ["day"], [0.2, 0.75], 0.35, "#d98a4a", "#7d4520"),
  F("gudgeling", "Dusky Gudgeling", 10, 20, "common", ["dusk", "night"], [0.25, 0.8], 0.3, "#7d7a99", "#3f3c5c"),
  F("lantern", "Lantern Minnow", 4, 9, "common", ["night"], [0, 0.55], 0.12, "#fff1a8", "#c9a33a"),
  F("sunspeckle", "Sunspeckle Roach", 12, 24, "common", ["dawn", "day"], [0.1, 0.6], 0.3, "#f2cf63", "#a8781e"),
  F("tumbler", "Azure Tumbler", 18, 32, "uncommon", ["day"], [0.3, 0.85], 0.45, "#5aa9e6", "#1d4f8a"),
  F("thistle", "Thistle Pike", 40, 80, "uncommon", ["dawn", "dusk"], [0.5, 1], 0.6, "#8fae5a", "#3f5a22"),
  F("lampwick", "Lampwick Eel", 35, 70, "uncommon", ["night"], [0.45, 1], 0.55, "#5b6b4a", "#2a3322"),
  F("shiner", "Ripplefin Shiner", 15, 28, "uncommon", ["dawn"], [0.2, 0.7], 0.4, "#c8e6f0", "#5d8fa3"),
  F("emberscale", "Emberscale", 20, 40, "uncommon", ["dusk"], [0.3, 0.8], 0.45, "#ff7a45", "#a83218"),
  F("mosslip", "Mosslip Grazer", 30, 50, "uncommon", ["day", "dusk"], [0.6, 1], 0.5, "#6f9a6a", "#33502f"),
  F("frostbelly", "Frostbelly", 25, 45, "uncommon", ["dawn", "night"], [0.5, 1], 0.5, "#d6e8ff", "#6a86b0"),
  F("whisperfin", "Whisperfin Sprat", 8, 15, "uncommon", ["night", "dawn"], [0, 0.4], 0.3, "#c9b6ff", "#6a52b8"),
  F("spearjaw", "Velvet Spearjaw", 60, 110, "rare", ["day"], [0.6, 1], 0.75, "#4b4f7a", "#1e2142"),
  F("ghostfin", "Starlit Ghostfin", 30, 60, "rare", ["night"], [0.4, 1], 0.65, "#e8f4ff", "#9fb8d9"),
  F("glimmer", "Rosegold Glimmer", 20, 35, "rare", ["dawn"], [0.2, 0.75], 0.6, "#ffb3a7", "#c26a5a"),
  F("whiskerfish", "Thunderhead Whiskerfish", 70, 120, "rare", ["dusk", "night"], [0.7, 1], 0.8, "#6a6f78", "#2b2e33"),
  F("opal", "Opal Drifter", 25, 45, "rare", ["dusk"], [0.3, 0.9], 0.6, "#b8f0e0", "#5fb3a0"),
  F("moonwhisker", "Moonwhisker", 90, 150, "legendary", ["night"], [0.8, 1], 0.95, "#f4f1d0", "#8f8a5e"),
  F("cobblejaw", "Old Cobblejaw", 100, 160, "legendary", ["dawn"], [0.85, 1], 1, "#8a7a64", "#3b3226"),
  F("ribbon", "Aurora Ribbonfish", 60, 100, "legendary", ["dusk"], [0.55, 1], 0.9, "#9cf0d2", "#7a5cff"),
];
export const byId = Object.fromEntries(FISH.map((f) => [f.id, f]));

// Time of day for clock t (s) on a day of `dayLen` seconds, starting at dawn.
export function timeOfDay(t, dayLen = SESSION) {
  const ph = ((t / dayLen) % 1 + 1) % 1;
  return { phase: ph, name: TIMES[Math.min(3, Math.floor(ph * 4))] };
}

// Which fish could bite here and now, with weights (deeper casts favour rarer fish).
export function candidates(tod, depth) {
  const out = [];
  for (const f of FISH) {
    if (!f.times.includes(tod)) continue;
    if (depth < f.depth[0] - 0.08 || depth > f.depth[1] + 0.08) continue;
    const rank = ["common", "uncommon", "rare", "legendary"].indexOf(f.rarity);
    out.push({ fish: f, w: RARITY[f.rarity].w * (1 + depth * rank * 0.6) });
  }
  return out;
}
export function pickBite(rng, tod, depth) {
  const c = candidates(tod, depth);
  if (!c.length) return { fish: byId.sliplet, size: sizeFor(byId.sliplet, rng) };
  let r = rng() * c.reduce((s, x) => s + x.w, 0);
  for (const x of c) { r -= x.w; if (r <= 0) return { fish: x.fish, size: sizeFor(x.fish, rng) }; }
  const f = c[c.length - 1].fish;
  return { fish: f, size: sizeFor(f, rng) };
}
export const sizeFor = (f, rng) => Math.round((f.min + (f.max - f.min) * Math.pow(rng(), 1.6)) * 10) / 10;

// Seconds until a bite after the bobber lands.
export const waitTime = (rng, depth) => 1.6 + rng() * 3.4 + depth * 1.2;

// Reeling fight state. dist: 1 = far end of the line, 0 = landed.
export function newFight(fish, depth, rng) {
  return { fish, tension: 0.15, dist: 0.55 + depth * 0.4, phase: rng() * 6, surge: 0, surgeT: 1.5 + rng() * 2, slack: 0 };
}
// One simulation step. reeling: player holds the button. Returns "fight" | "caught" | "snap" | "escaped".
export function tensionStep(st, reeling, dt, rng) {
  const f = st.fish.pull;
  st.phase += dt * (1.5 + f * 2);
  st.surgeT -= dt;
  if (st.surge > 0) st.surge -= dt;
  else if (st.surgeT <= 0) { st.surge = 0.5 + rng() * 0.8 * (0.5 + f); st.surgeT = 2 + rng() * 2.5; }
  const pull = f * (0.6 + 0.3 * Math.sin(st.phase)) * (st.surge > 0 ? 1.9 : 1);
  if (reeling) {
    st.dist -= (0.15 - 0.05 * f) * dt * (st.surge > 0 ? 0.35 : 1);
    st.tension += (0.2 + pull * 0.8) * dt;
    st.slack = 0;
  } else {
    st.tension -= 0.6 * dt;
    st.dist += pull * 0.03 * dt;
    if (st.tension < 0.06) st.slack += dt; else st.slack = 0;
  }
  st.tension = Math.max(0, st.tension);
  if (st.tension >= 1) return "snap";
  if (st.dist <= 0) return "caught";
  if (st.dist >= 1.05 || st.slack > 3) return "escaped";
  return "fight";
}

export function scoreFish(fish, size) {
  const k = (size - fish.min) / Math.max(1, fish.max - fish.min);
  return Math.round(RARITY[fish.rarity].pts * (0.7 + 0.8 * Math.max(0, Math.min(1, k))));
}

// Add a catch to the collection log { [id]: { n, best } }. Returns true if the species is new.
export function logCatch(log, fish, size) {
  const e = log[fish.id];
  if (!e) { log[fish.id] = { n: 1, best: size }; return true; }
  e.n++; if (size > e.best) e.best = size;
  return false;
}
