// Spellbound Deck — card, enemy and encounter data (all original). Pure data, no DOM.
// Card fx are applied in order. Keys:
//   dmg n (x hits) single enemy · all n (x hits) every enemy · block n · draw n · energy n
//   weak / vuln / poison n on the target · allWeak / allVuln / allPoison on every enemy
//   wilt n: target loses n strength · str / dex n: you gain (permanent this battle)
//   heal n · selfdmg n · blockdmg: deal damage equal to your block · dblock: double your block
//   poisonx n: multiply target's poison · thorns / ward / flow / regen / surge: lasting powers
// rar: 0 starter, 1 common, 2 uncommon, 3 rare.

export const CARDS = {
  bolt:     { name: "Spark Bolt",     cost: 1, type: "atk", rar: 0, icon: "bolt",    fx: [{ dmg: 6 }] },
  ward:     { name: "Ward",           cost: 1, type: "skl", rar: 0, icon: "shield",  fx: [{ block: 5 }] },
  hex:      { name: "Twin Hex",       cost: 2, type: "atk", rar: 0, icon: "eye",     fx: [{ dmg: 8 }, { vuln: 2 }] },
  sweep:    { name: "Arc Sweep",      cost: 1, type: "atk", rar: 1, icon: "wave",    fx: [{ all: 7 }] },
  hammer:   { name: "Star Hammer",    cost: 2, type: "atk", rar: 1, icon: "hammer",  fx: [{ dmg: 14 }] },
  flurry:   { name: "Pixie Flurry",   cost: 1, type: "atk", rar: 1, icon: "wing",    fx: [{ dmg: 2, x: 4 }] },
  briar:    { name: "Briar Lash",     cost: 1, type: "atk", rar: 1, icon: "thorn",   fx: [{ dmg: 5 }, { poison: 3 }] },
  quill:    { name: "Quickquill",     cost: 0, type: "atk", rar: 1, icon: "feather", fx: [{ dmg: 3 }, { draw: 1 }] },
  slam:     { name: "Bulwark Slam",   cost: 1, type: "atk", rar: 2, icon: "fist",    fx: [{ blockdmg: 1 }] },
  leech:    { name: "Leech Light",    cost: 2, type: "atk", rar: 2, icon: "heart",   fx: [{ dmg: 9 }, { heal: 3 }] },
  comet:    { name: "Comet Fall",     cost: 3, type: "atk", rar: 3, icon: "star",    fx: [{ all: 16 }] },
  dart:     { name: "Nightshade Dart",cost: 1, type: "atk", rar: 1, icon: "drop",    fx: [{ poison: 6 }] },
  kindle:   { name: "Kindle Burst",   cost: 0, type: "atk", rar: 2, icon: "flame",   fx: [{ dmg: 9 }, { selfdmg: 3 }] },
  rift:     { name: "Rift Tear",      cost: 2, type: "atk", rar: 2, icon: "swirl",   fx: [{ dmg: 10 }, { vuln: 2 }] },
  mirror:   { name: "Mirror Edge",    cost: 1, type: "atk", rar: 1, icon: "crystal", fx: [{ dmg: 5, x: 2 }] },
  frost:    { name: "Frostbite",      cost: 1, type: "atk", rar: 1, icon: "snow",    fx: [{ dmg: 5 }, { weak: 2 }] },
  ember:    { name: "Ember Volley",   cost: 2, type: "atk", rar: 2, icon: "flame",   fx: [{ all: 5, x: 2 }] },
  mountain: { name: "Mountain's Due", cost: 3, type: "atk", rar: 3, icon: "hammer",  fx: [{ dmg: 26 }] },
  hail:     { name: "Hailstorm",      cost: 2, type: "atk", rar: 2, icon: "snow",    fx: [{ dmg: 3, x: 5 }] },
  lance:    { name: "Sun Lance",      cost: 2, type: "atk", rar: 2, icon: "sun",     fx: [{ dmg: 12 }, { draw: 1 }] },
  shatter:  { name: "Shatter Rune",   cost: 1, type: "atk", rar: 2, icon: "crystal", fx: [{ all: 4 }, { allVuln: 1 }] },
  barrier:  { name: "Glass Barrier",  cost: 2, type: "skl", rar: 1, icon: "shield",  fx: [{ block: 12 }] },
  mist:     { name: "Mist Step",      cost: 1, type: "skl", rar: 1, icon: "wave",    fx: [{ block: 4 }, { draw: 1 }] },
  moonwell: { name: "Moonwell",       cost: 0, type: "skl", rar: 2, icon: "moon",    fx: [{ energy: 2 }], exhaust: true },
  scry:     { name: "Leaf Scry",      cost: 1, type: "skl", rar: 1, icon: "leaf",    fx: [{ draw: 2 }] },
  bark:     { name: "Iron Bark",      cost: 1, type: "skl", rar: 1, icon: "leaf",    fx: [{ block: 8 }] },
  dazzle:   { name: "Dazzle",         cost: 0, type: "skl", rar: 1, icon: "sun",     fx: [{ weak: 2 }] },
  wilt:     { name: "Wilt",           cost: 1, type: "skl", rar: 2, icon: "skull",   fx: [{ wilt: 3 }], exhaust: true },
  spores:   { name: "Spore Cloud",    cost: 2, type: "skl", rar: 2, icon: "drop",    fx: [{ allPoison: 5 }] },
  brew:     { name: "Bitter Brew",    cost: 1, type: "skl", rar: 3, icon: "drop",    fx: [{ poisonx: 2 }], exhaust: true },
  dew:      { name: "Dewdrop",        cost: 1, type: "skl", rar: 1, icon: "heart",   fx: [{ heal: 6 }], exhaust: true },
  aegis:    { name: "Aegis Glyph",    cost: 2, type: "skl", rar: 2, icon: "eye",     fx: [{ block: 8 }, { allWeak: 1 }] },
  quick:    { name: "Quicksilver",    cost: 0, type: "skl", rar: 2, icon: "bolt",    fx: [{ energy: 1 }, { draw: 2 }], exhaust: true },
  roots:    { name: "Rootbound",      cost: 1, type: "skl", rar: 3, icon: "leaf",    fx: [{ dblock: 1 }], exhaust: true },
  bramble:  { name: "Bramble Wall",   cost: 2, type: "skl", rar: 2, icon: "thorn",   fx: [{ block: 9 }, { thorns: 2 }] },
  warcry:   { name: "War Cry",        cost: 0, type: "skl", rar: 1, icon: "fist",    fx: [{ str: 1 }, { draw: 1 }], exhaust: true },
  giant:    { name: "Giant's Blood",  cost: 2, type: "pow", rar: 2, icon: "fist",    fx: [{ str: 2 }] },
  feather:  { name: "Feather Step",   cost: 1, type: "pow", rar: 2, icon: "feather", fx: [{ dex: 2 }] },
  runes:    { name: "Rune Circle",    cost: 2, type: "pow", rar: 2, icon: "swirl",   fx: [{ ward: 4 }] },
  tidal:    { name: "Tidal Mind",     cost: 1, type: "pow", rar: 3, icon: "wave",    fx: [{ flow: 1 }] },
  verdant:  { name: "Verdant Pulse",  cost: 2, type: "pow", rar: 2, icon: "heart",   fx: [{ regen: 2 }] },
  thornmail:{ name: "Thornmail",      cost: 1, type: "pow", rar: 1, icon: "thorn",   fx: [{ thorns: 3 }] },
  surge:    { name: "Overflow",       cost: 3, type: "pow", rar: 3, icon: "moon",    fx: [{ surge: 1 }] },
  hymn:     { name: "Battle Hymn",    cost: 1, type: "pow", rar: 2, icon: "star",    fx: [{ str: 1 }, { dex: 1 }] },
  snag:     { name: "Snag",           cost: -1, type: "cur", rar: 9, icon: "skull",  fx: [] },
};

export const STARTER = ["bolt", "bolt", "bolt", "bolt", "bolt", "ward", "ward", "ward", "ward", "hex"];

// Enemy moves combine: atk n (x hits), def n, buff n (strength), weak n / vuln n (on you), curse n (Snags into your discard).
// look: body shape + colours for the canvas painter.
export const ENEMIES = {
  mossling: { name: "Mossling",       hp: [12, 15], moves: [{ atk: 6 }, { atk: 5 }, { def: 6 }], look: { body: "blob", c: "#5f9e3a", eyes: 2 } },
  imp:      { name: "Cinder Imp",     hp: [14, 17], moves: [{ atk: 3, x: 2 }, { buff: 2 }, { atk: 4, x: 2 }], look: { body: "tall", c: "#e0612b", eyes: 2, horns: 1 } },
  toad:     { name: "Bog Toad",       hp: [18, 22], moves: [{ atk: 5, weak: 2 }, { atk: 9 }, { def: 7 }], look: { body: "wide", c: "#6b8f45", eyes: 2 } },
  beetle:   { name: "Shard Beetle",   hp: [20, 24], moves: [{ def: 9 }, { atk: 11 }], look: { body: "wide", c: "#3f6bb0", eyes: 2, spikes: 1 } },
  wisp:     { name: "Pale Wisp",      hp: [10, 13], moves: [{ vuln: 2 }, { atk: 7 }, { atk: 7 }], look: { body: "orb", c: "#9fd6e8", eyes: 2, glow: 1 } },
  knight:   { name: "Bramble Knight", hp: [30, 34], moves: [{ atk: 10 }, { atk: 5, def: 8 }, { buff: 2, def: 5 }], look: { body: "tall", c: "#4e6b3a", eyes: 1, spikes: 1 } },
  moth:     { name: "Hex Moth",       hp: [16, 19], moves: [{ atk: 4, curse: 1 }, { atk: 6 }, { atk: 3, x: 2 }], look: { body: "orb", c: "#8a5cc0", eyes: 2, wings: 1 } },
  slug:     { name: "Gloom Slug",     hp: [22, 26], moves: [{ atk: 5, def: 5 }, { atk: 8 }], look: { body: "wide", c: "#5a5470", eyes: 2, horns: 1 } },
  golem:    { name: "Rust Golem",     hp: [38, 42], moves: [{ def: 12 }, { atk: 15 }, { atk: 6 }], look: { body: "block", c: "#a0603a", eyes: 1 } },
  sprite:   { name: "Nettle Sprite",  hp: [12, 15], moves: [{ atk: 2, x: 3 }, { def: 5, buff: 1 }], look: { body: "orb", c: "#7cc94a", eyes: 2, wings: 1 } },
  warden:   { name: "Ashen Warden",   hp: [58, 62], elite: true, moves: [{ atk: 12 }, { buff: 3, def: 10 }, { atk: 6, x: 2 }, { atk: 16 }], look: { body: "block", c: "#6d6a66", eyes: 2, horns: 1, crown: 0 } },
  witch:    { name: "Lantern Witch",  hp: [48, 52], elite: true, moves: [{ weak: 2, vuln: 2 }, { atk: 11 }, { atk: 6, curse: 2 }, { atk: 8, x: 2 }], look: { body: "tall", c: "#c08a2a", eyes: 2, glow: 1, horns: 1 } },
  king:     { name: "The Hollow King",hp: [135, 135], boss: true, moves: [{ atk: 8, x: 2 }, { def: 15, buff: 2 }, { atk: 10, curse: 2 }, { atk: 24 }, { weak: 2, vuln: 2 }], look: { body: "tall", c: "#3b3355", eyes: 2, crown: 1, glow: 1 } },
  leviathan:{ name: "Mire Leviathan", hp: [150, 150], boss: true, moves: [{ atk: 14 }, { atk: 8, def: 12 }, { atk: 4, x: 5 }, { buff: 3, def: 8 }, { atk: 10, vuln: 2 }], look: { body: "wide", c: "#2e7d74", eyes: 3, spikes: 1, horns: 1 } },
};

export const ENCOUNTERS = {
  easy: [["mossling"], ["imp"], ["wisp", "sprite"], ["toad"], ["mossling", "wisp"], ["sprite", "sprite"]],
  mid: [["beetle", "sprite"], ["knight"], ["moth", "imp"], ["slug", "wisp"], ["golem"], ["toad", "moth"], ["mossling", "mossling", "sprite"], ["knight", "wisp"]],
  elite: [["warden"], ["witch"]],
  boss: ["king", "leviathan"],
};

export const NODE_INFO = {
  fight: { name: "Battle", icon: "sword" },
  elite: { name: "Elite", icon: "skull" },
  rest: { name: "Campfire", icon: "flame" },
  shop: { name: "Peddler", icon: "coin" },
  treasure: { name: "Treasure", icon: "chest" },
  boss: { name: "Boss", icon: "crown" },
};
