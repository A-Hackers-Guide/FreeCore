// FreeArithmetic: English (ELA) for Pre-K to Grade 5.
// Generator prefix "ee.", skill ids "ee-<grade>-...". Pure ES module, no DOM.
// Every passage, poem, sentence, hint and explanation here is original writing for FreeArithmetic.
// See engine/contract.js (sections 2-5 and 7) for the Problem object, answer kinds and markup.

/* =============================================================== helpers */

const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const B = (s) => `**${s}**`;
const I = (s) => `*${s}*`;
const SAY = (w) => `[[say:en-US|${w}]]`;
const IMG = (e) => `[[img:${e}]]`;
const uniq = (a) => [...new Set(a)];
const young = (p) => p.g === "prek" || p.g === "k";
// number of options: young learners never see more than 4
const nOpt = (level, p, max = 5) => Math.min(max, young(p) ? L(level, [3, 3, 3, 4, 4]) : L(level, [3, 3, 4, 4, 5]));
const picOf = (w) => (PIC[w] ? IMG(PIC[w]) + " " : "");
const pw = (w) => (PIC[w] ? `${IMG(PIC[w])} ${w}` : w);
const words = (s) => s.toLowerCase().replace(/[^a-z' -]/g, " ").split(/[\s-]+/).filter(Boolean);
const isVowel = (c) => "aeiou".includes(c);

// Multiple choice. Wrongs are used in the order given (callers shuffle or rank them); duplicates
// (by value or by label) are skipped.
function mc(r, { q, correct, wrongs, n = 4, label = (v) => String(v), hints, steps, data = {}, ...extra }) {
  const key = (v) => JSON.stringify(v);
  const seen = new Set([key(correct)]), labs = new Set([label(correct)]);
  const pool = [];
  for (const w of wrongs) {
    const k = key(w), lb = label(w);
    if (!seen.has(k) && !labs.has(lb)) { seen.add(k); labs.add(lb); pool.push(w); }
    if (pool.length >= n - 1) break;
  }
  const opts = r.shuffle([correct, ...pool]);
  return { q, a: { kind: "choice", index: opts.findIndex((o) => key(o) === key(correct)) }, choices: opts.map(label), hints, steps,
    data: { ...data, opts }, keypad: "choice", ...extra };
}
// Select all that apply. items: [{ v, ok }] with distinct v.
function multi(r, { q, items, label = (v) => String(v), hints, steps, data = {} }) {
  const opts = r.shuffle(items.slice());
  return { q, a: { kind: "multi", indices: opts.map((o, i) => (o.ok ? i : -1)).filter((i) => i >= 0) }, choices: opts.map((o) => label(o.v)),
    hints, steps, data: { ...data, opts: opts.map((o) => o.v) } };
}
// Put in order. items: the correct sequence (distinct values).
function ordered(r, { q, items, label = (v) => String(v), hints, steps, data = {} }) {
  const opts = items.slice();
  for (let t = 0; t < 8; t++) { r.shuffle(opts); if (opts.some((o, i) => o !== items[i])) break; }
  return { q, a: { kind: "order", order: items.map((it) => opts.indexOf(it)) }, choices: opts.map(label), hints, steps,
    data: { ...data, items, opts } };
}
const textAns = (w, spell = true) => ({ kind: "text", accept: [w], spell });
// Rank candidates: those passing `pref` first (each group shuffled).
const ranked = (r, arr, pref) => [...r.shuffle(arr.filter(pref)), ...r.shuffle(arr.filter((x) => !pref(x)))];

/* ============================================================ word rules */
// (the tests re-implement these independently)

const IRR_PAST = { go: "went", see: "saw", eat: "ate", run: "ran", sit: "sat", sing: "sang", swim: "swam", take: "took", make: "made",
  come: "came", give: "gave", find: "found", tell: "told", write: "wrote", ride: "rode", drink: "drank", fly: "flew", grow: "grew",
  know: "knew", draw: "drew", catch: "caught", bring: "brought", think: "thought", buy: "bought", teach: "taught", sleep: "slept",
  keep: "kept", feel: "felt", say: "said", have: "had", do: "did", get: "got", win: "won", hold: "held", break: "broke", speak: "spoke",
  wear: "wore", throw: "threw", begin: "began", build: "built", fall: "fell", hide: "hid", bite: "bit", dig: "dug", stand: "stood",
  choose: "chose", read: "read" };
const PP = { eat: "eaten", go: "gone", see: "seen", write: "written", take: "taken", give: "given", ride: "ridden", fly: "flown",
  grow: "grown", know: "known", draw: "drawn", speak: "spoken", break: "broken", choose: "chosen", sing: "sung", swim: "swum",
  drink: "drunk", begin: "begun", fall: "fallen", hide: "hidden", bite: "bitten", wear: "worn", throw: "thrown" };
const cvcDouble = (w) => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w) && !/^qu/.test(w);
function addSuffix(base, suf) {
  // suf: "ed", "ing", "er", "est", "es", "s", "y", "ful", "less", "ly", "ness", "able"
  const vowelSuf = isVowel(suf[0]) || suf === "y";
  if (vowelSuf) {
    if (suf !== "ing" && /[^aeiou]y$/.test(base)) return base.slice(0, -1) + "i" + suf;
    if (/e$/.test(base) && !/ee$/.test(base)) return base.slice(0, -1) + (suf === "ed" || suf === "er" || suf === "est" ? suf : suf);
    if (cvcDouble(base)) return base + base.slice(-1) + suf;
    return base + suf;
  }
  if (/[^aeiou]y$/.test(base) && (suf === "ness" || suf === "ly" || suf === "ful" || suf === "less")) return base.slice(0, -1) + "i" + suf;
  return base + suf;
}
const pastOf = (v) => IRR_PAST[v] || addSuffix(v, "ed");
const ingOf = (v) => (/ie$/.test(v) ? v.slice(0, -2) + "ying" : addSuffix(v, "ing"));
function s3(v) {
  if (v === "have") return "has";
  if (v === "be") return "is";
  if (/(s|x|z|ch|sh|o)$/.test(v)) return v + "es";
  if (/[^aeiou]y$/.test(v)) return v.slice(0, -1) + "ies";
  return v + "s";
}
const IRR_PL = { child: "children", mouse: "mice", foot: "feet", tooth: "teeth", man: "men", woman: "women", goose: "geese",
  person: "people", ox: "oxen" };
const VES = { leaf: "leaves", wolf: "wolves", knife: "knives", half: "halves", shelf: "shelves", calf: "calves", loaf: "loaves", elf: "elves", life: "lives" };
const SAME_PL = ["sheep", "deer", "fish", "moose"];
function pluralOf(w) {
  if (IRR_PL[w]) return IRR_PL[w];
  if (VES[w]) return VES[w];
  if (SAME_PL.includes(w)) return w;
  if (/(s|x|z|ch|sh)$/.test(w)) return w + "es";
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + "ies";
  return w + "s";
}

/* ================================================================ banks */

export const PIC = {
  cat: "🐱", hat: "🎩", bat: "🦇", rat: "🐀", dog: "🐶", log: "🪵", frog: "🐸", sun: "☀️", bug: "🐛", pig: "🐷", fox: "🦊", box: "📦",
  bed: "🛏️", hen: "🐔", pen: "🖊️", ten: "🔟", net: "🥅", van: "🚐", can: "🥫", pan: "🍳", man: "👨", bus: "🚌", cup: "🥤", hug: "🤗",
  ant: "🐜", egg: "🥚", ox: "🐂", cow: "🐄", owl: "🦉", bee: "🐝", tree: "🌳", key: "🔑", car: "🚗", star: "⭐", moon: "🌙", spoon: "🥄",
  boat: "⛵", goat: "🐐", coat: "🧥", rain: "🌧️", train: "🚆", snail: "🐌", mail: "📬", cake: "🎂", snake: "🐍", kite: "🪁", bike: "🚲",
  rose: "🌹", nose: "👃", bone: "🦴", fish: "🐟", dish: "🍽️", ship: "🚢", sheep: "🐑", shoe: "👟", chick: "🐥", cheese: "🧀",
  cherry: "🍒", chair: "🪑", thumb: "👍", whale: "🐋", ring: "💍", king: "🤴", duck: "🦆", sock: "🧦", clock: "⏰", lock: "🔒",
  rock: "🪨", truck: "🚚", drum: "🥁", crab: "🦀", flag: "🚩", tent: "⛺", apple: "🍎", banana: "🍌", grapes: "🍇", lemon: "🍋",
  pear: "🍐", corn: "🌽", bread: "🍞", book: "📖", ball: "⚽", bell: "🔔", hand: "✋", leaf: "🍃", horse: "🐴", mouse: "🐭",
  house: "🏠", bird: "🐦", girl: "👧", boy: "👦", shirt: "👕", bear: "🐻", lion: "🦁", tiger: "🐯", zebra: "🦓", monkey: "🐒",
  rabbit: "🐰", turtle: "🐢", butterfly: "🦋", spider: "🕷️", penguin: "🐧", elephant: "🐘", pumpkin: "🎃", rocket: "🚀",
  robot: "🤖", pizza: "🍕", taco: "🌮", carrot: "🥕", umbrella: "☂️", violin: "🎻", guitar: "🎸", basket: "🧺", balloon: "🎈",
  dragon: "🐉", dinosaur: "🦕", octopus: "🐙", kangaroo: "🦘", hippo: "🦛", tomato: "🍅", potato: "🥔", computer: "💻",
  watermelon: "🍉", strawberry: "🍓", helicopter: "🚁", alligator: "🐊", web: "🕸️", yarn: "🧶", queen: "👸", gift: "🎁",
  milk: "🥛", juice: "🧃", mug: "☕", nut: "🥜", lips: "👄", map: "🗺️", mushroom: "🍄", pencil: "✏️", window: "🪟", door: "🚪",
  dolphin: "🐬", deer: "🦌", foot: "🦶", fire: "🔥", gorilla: "🦍", ghost: "👻", heart: "❤️", jeans: "👖", koala: "🐨",
  popcorn: "🍿", seal: "🦭", volcano: "🌋", vest: "🦺", worm: "🪱", wolf: "🐺", watch: "⌚", zombie: "🧟", otter: "🦦",
  sled: "🛷", swan: "🦢", skunk: "🦨", globe: "🌍", glove: "🧤", plane: "✈️",  crown: "👑", crayon: "🖍️",
  dress: "👗", flower: "🌸", fries: "🍟", glasses: "👓", pretzel: "🥨", skate: "⛸️", sloth: "🦥", smile: "😊", 
  sponge: "🧽", trumpet: "🎺", brush: "🪥", peach: "🍑", tooth: "🦷", bath: "🛁", broom: "🧹", bridge: "🌉", brick: "🧱",
  cloud: "☁️", clown: "🤡",  mask: "🎭", fist: "✊", snowman: "⛄", pine: "🌲", cube: "🧊", note: "🎵", cane: "🦯",
  coin: "🪙", boot: "👢", toy: "🧸", paw: "🐾",  hawk: "🦅", oil: "🛢️",   hay: "🌾",
  soap: "🧼", light: "💡", night: "🌃",  wheel: "🛞", seed: "🌱",  paint: "🎨", chain: "⛓️", 
   pool: "🏊", food: "🍲",  couch: "🛋️", horn: "📯", fork: "🍴", storm: "⛈️", church: "⛪", purse: "👛",
   shark: "🦈",   park: "🏞️", jar: "🫙", stop: "🛑", nest: "🪺",  ham: "🍖",
};
// a few icons above are shared on purpose; generators never offer two options with the same picture.

// Beginning-sound words (clean first consonant / short vowel sound).
const BEGIN = { b: ["ball", "bear", "bus", "bee", "bed", "banana", "boat", "book"], c: ["cat", "car", "cake", "cow", "cup", "corn", "carrot"],
  d: ["dog", "duck", "drum", "door", "dolphin", "deer"], f: ["fish", "fox", "frog", "foot", "fire"], g: ["goat", "gift", "guitar", "grapes", "gorilla", "ghost"],
  h: ["hat", "horse", "house", "hen", "heart", "hippo"], j: ["jeans", "juice"], k: ["kite", "key", "king", "kangaroo", "koala"],
  l: ["lion", "leaf", "lemon", "lips", "lock"], m: ["moon", "mouse", "milk", "monkey", "map", "mushroom"], n: ["nose", "nut", "net"],
  p: ["pig", "pizza", "pen", "pear", "penguin", "pumpkin", "popcorn"], r: ["rabbit", "rain", "ring", "robot", "rocket", "rose"],
  s: ["sun", "sock", "snake", "star", "seal", "spoon"], t: ["tiger", "tree", "turtle", "tent", "tomato", "taco"],
  v: ["van", "violin", "volcano", "vest"], w: ["watch", "worm", "web", "watermelon", "window", "wolf"], y: ["yarn"], z: ["zebra", "zombie"],
  a: ["apple", "ant", "alligator"], e: ["egg", "elephant"], o: ["octopus", "otter", "ox"], u: ["umbrella"] };
// Ending-sound words: last letter is the last sound.
const END = ["cat", "dog", "sun", "bus", "pig", "hen", "web", "bed", "cup", "net", "nut", "map", "crab", "frog", "drum", "ant", "moon",
  "leaf", "bell", "ball", "book", "fox", "gift", "tent", "owl", "hat", "worm", "seal", "egg", "pen", "van", "broom", "lips", "ham", "rug"];
const SOUND_GROUP = { c: "k", k: "k", q: "k" };
const CVC = ["cat", "hat", "bat", "rat", "map", "van", "can", "pan", "ham", "bed", "hen", "pen", "net", "web", "ten", "pig", "lips", "fish",
  "dog", "log", "fox", "box", "sun", "bug", "cup", "bus", "nut", "rug", "mug", "jet", "pin", "lid", "hop", "mop", "top", "tub", "jam", "bib", "fig", "wig"];
const CVC3 = CVC.filter((w) => w.length === 3);

// Rhyme families (spelling rime == sound rime for every word listed).
const FAMILIES = {
  at: ["cat", "bat", "hat", "rat", "mat", "sat", "flat"], og: ["dog", "log", "frog", "jog", "fog"], un: ["sun", "bun", "run", "fun"],
  ug: ["bug", "rug", "hug", "mug", "jug"], ig: ["pig", "wig", "dig", "big", "fig"], ox: ["fox", "box"], en: ["hen", "pen", "ten", "men"],
  an: ["man", "pan", "can", "van", "fan", "ran"], ar: ["car", "star", "jar", "far"], oon: ["moon", "spoon", "noon", "soon"],
  oat: ["boat", "goat", "coat", "float"], ake: ["cake", "snake", "lake", "rake", "bake"], ain: ["rain", "train", "chain", "brain"],
  ing: ["ring", "king", "sing", "wing", "swing"], ock: ["sock", "clock", "lock", "rock"], ee: ["bee", "tree", "knee", "see", "three", "free"],
  ell: ["bell", "shell", "well", "smell"], ip: ["ship", "lip", "dip", "chip", "zip"], ed: ["bed", "red", "sled"],
  ail: ["snail", "mail", "tail", "nail", "pail"], ight: ["light", "night", "fight", "bright"], ish: ["fish", "dish", "wish"],
  ouse: ["house", "mouse"], ap: ["cap", "map", "nap", "clap"], est: ["nest", "vest", "test", "chest"], ide: ["slide", "ride", "hide"],
  ose: ["nose", "rose", "hose"], ake2: [], op: ["top", "mop", "hop", "stop"], ub: ["tub", "cub", "rub"],
};
delete FAMILIES.ake2;
const FAMILY_KEYS = Object.keys(FAMILIES);
const familyOf = (w) => FAMILY_KEYS.find((k) => FAMILIES[k].includes(w));

// Syllable counts (hand-checked).
const SYL = {
  cat: 1, dog: 1, sun: 1, fish: 1, tree: 1, frog: 1, ball: 1, cake: 1, boat: 1, bike: 1, house: 1, star: 1, moon: 1, book: 1, duck: 1,
  hand: 1, bread: 1, horse: 1, bird: 1, shoe: 1,
  apple: 2, pencil: 2, rabbit: 2, monkey: 2, tiger: 2, zebra: 2, turtle: 2, pumpkin: 2, rocket: 2, robot: 2, pizza: 2, taco: 2,
  carrot: 2, basket: 2, window: 2, happy: 2, table: 2, garden: 2, kitten: 2, puppy: 2, muffin: 2, candle: 2, dragon: 2, lemon: 2,
  sister: 2, yellow: 2,
  banana: 3, butterfly: 3, elephant: 3, dinosaur: 3, octopus: 3, kangaroo: 3, tomato: 3, potato: 3, computer: 3, umbrella: 3,
  bicycle: 3, animal: 3, dragonfly: 3, hamburger: 3, crocodile: 3, lollipop: 3, tornado: 3, volcano: 3,
  watermelon: 4, caterpillar: 4, helicopter: 4, alligator: 4, macaroni: 4, avocado: 4, calculator: 4, television: 4, motorcycle: 4,
  escalator: 4, harmonica: 4, celebration: 4,
  hippopotamus: 5, refrigerator: 5, personality: 5, electricity: 5, imagination: 5,
};

// Graphemes for blending / segmenting.
const PHON = ["cat:c.a.t", "dog:d.o.g", "sun:s.u.n", "pig:p.i.g", "hen:h.e.n", "bed:b.e.d", "cup:c.u.p", "bus:b.u.s", "map:m.a.p",
  "hat:h.a.t", "bat:b.a.t", "net:n.e.t", "web:w.e.b", "ten:t.e.n", "mop:m.o.p", "rug:r.u.g", "bug:b.u.g", "nut:n.u.t", "jam:j.a.m",
  "wig:w.i.g", "pin:p.i.n", "log:l.o.g", "van:v.a.n", "pan:p.a.n", "can:c.a.n", "mug:m.u.g", "fig:f.i.g", "lid:l.i.d",
  "ship:sh.i.p", "fish:f.i.sh", "shell:sh.e.ll", "chin:ch.i.n", "chick:ch.i.ck", "duck:d.u.ck", "sock:s.o.ck", "ring:r.i.ng",
  "king:k.i.ng", "bath:b.a.th", "moth:m.o.th", "rock:r.o.ck", "lock:l.o.ck", "bell:b.e.ll", "dish:d.i.sh", "chop:ch.o.p", "shop:sh.o.p",
  "frog:f.r.o.g", "crab:c.r.a.b", "drum:d.r.u.m", "flag:f.l.a.g", "sled:s.l.e.d", "stop:s.t.o.p", "swim:s.w.i.m", "nest:n.e.s.t",
  "tent:t.e.n.t", "hand:h.a.n.d", "milk:m.i.l.k", "desk:d.e.s.k", "gift:g.i.f.t", "plum:p.l.u.m", "clap:c.l.a.p", "jump:j.u.m.p",
  "lamp:l.a.m.p", "belt:b.e.l.t", "frost:f.r.o.s.t", "stamp:s.t.a.m.p", "plant:p.l.a.n.t", "crust:c.r.u.s.t", "blend:b.l.e.n.d",
  "twist:t.w.i.s.t", "trunk:t.r.u.n.k"].map((s) => { const [w, g] = s.split(":"); return { w, g: g.split(".") }; });
const DIGRAPHS = ["sh", "ch", "th", "ck", "ng", "ll"];

// Vowel words: short (CVC-type) and long (silent e or vowel team).
const SHORT_W = ["cat", "map", "bed", "hen", "pig", "fish", "dog", "sun", "cup", "bus", "hat", "net", "pin", "log", "rug", "frog", "crab",
  "sled", "drum", "ship", "chin", "duck", "jam", "lid", "tent", "sock", "milk", "hand", "nest", "bug"];
const LONG_W = ["cake", "snake", "kite", "bike", "rose", "nose", "bone", "cube", "tube", "mule", "rain", "snail", "train", "play", "hay",
  "tree", "bee", "feet", "sheep", "leaf", "seal", "boat", "goat", "coat", "soap", "light", "night", "pie", "tie", "toe", "plane", "five", "home"];
function vowelInfo(w) {
  let m = w.match(/([aeiou])[^aeiou]e$/);
  if (m) return { v: m[1], long: true };
  if (/igh/.test(w) || /ie$/.test(w)) return { v: "i", long: true };
  if (/ai|ay/.test(w)) return { v: "a", long: true };
  if (/ee|ea/.test(w)) return { v: "e", long: true };
  if (/oa|oe$/.test(w)) return { v: "o", long: true };
  const vs = w.match(/[aeiou]/g);
  return { v: vs[0], long: false };
}

const SILENT_E = [["cap", "cape"], ["kit", "kite"], ["tap", "tape"], ["hop", "hope"], ["cub", "cube"], ["man", "mane"], ["pin", "pine"],
  ["not", "note"], ["rid", "ride"], ["tub", "tube"], ["can", "cane"], ["dim", "dime"], ["rob", "robe"], ["cut", "cute"], ["hat", "hate"],
  ["fin", "fine"], ["mad", "made"], ["plan", "plane"], ["bit", "bite"], ["slid", "slide"], ["glob", "globe"], ["pal", "pale"],
  ["rat", "rate"], ["mop", "mope"], ["twin", "twine"], ["spin", "spine"], ["shin", "shine"], ["strip", "stripe"], ["scrap", "scrape"], ["van", "vane"]];

const DG = {
  "dg-begin": { pos: "begin", sets: { sh: ["ship", "sheep", "shell", "shoe", "shirt", "shark"], ch: ["chick", "cheese", "chair", "cherry", "chin", "chain"],
    th: ["thumb", "three", "thorn", "think"], wh: ["whale", "wheel", "whistle", "wheat"] } },
  "dg-end": { pos: "end", sets: { sh: ["fish", "dish", "brush", "wish", "push"], ch: ["peach", "lunch", "bench", "couch", "beach"],
    th: ["bath", "tooth", "moth", "mouth", "teeth"], ck: ["duck", "sock", "clock", "truck", "rock", "lock"], ng: ["ring", "king", "swing", "wing", "long"] } },
  "bl-begin": { pos: "begin", sets: { bl: ["block", "blanket", "blue"], br: ["bread", "broom", "brick", "bridge"], cl: ["clock", "cloud", "clown"],
    cr: ["crab", "crown", "crayon"], dr: ["drum", "dragon", "dress"], fl: ["flag", "flower", "flute"], fr: ["frog", "fries", "fruit"],
    gl: ["globe", "glasses", "glove"], gr: ["grapes", "grass", "green"], pl: ["plane", "plate", "plant"], pr: ["pretzel", "present", "prize"],
    sk: ["skate", "skunk", "skis"], sl: ["sled", "sloth", "slide"], sn: ["snake", "snail", "snowman"], sp: ["spoon", "spider", "sponge"],
    st: ["star", "stop", "stamp"], sw: ["swan", "swing", "sweater"], tr: ["tree", "truck", "train", "trumpet"] } },
  "bl-end": { pos: "end", sets: { nd: ["hand", "wind", "pond", "band"], st: ["vest", "fist", "nest", "toast"], nt: ["tent", "ant", "paint", "plant"],
    mp: ["lamp", "stamp", "camp", "jump"], nk: ["skunk", "sink", "trunk", "pink"], ft: ["gift", "raft", "left"], sk: ["desk", "mask", "tusk"] } },
};

const VTEAM = {
  long: { groups: { ai: "a", ay: "a", ee: "e", ea: "e", oa: "o", igh: "i" },
    words: { ai: ["rain", "snail", "mail", "tail", "train", "paint", "chain"], ay: ["play", "hay", "tray", "day", "clay", "spray"],
      ee: ["tree", "bee", "feet", "sheep", "seed", "queen", "wheel"], ea: ["leaf", "beach", "peach", "seal", "team", "bead"],
      oa: ["boat", "goat", "coat", "soap", "road", "toad"], igh: ["light", "night", "high", "fight", "bright"] } },
  rctrl: { groups: { ar: "ar", or: "or", er: "er", ir: "er", ur: "er" },
    words: { ar: ["car", "star", "park", "farm", "barn", "yarn", "shark", "jar"], or: ["corn", "horn", "fork", "storm", "horse", "porch"],
      er: ["fern", "herd", "perch"], ir: ["bird", "girl", "shirt", "first", "skirt", "dirt"], ur: ["hurt", "purse", "church"] } },
  diph: { groups: { oo: "oo", ou: "ow", ow: "ow", oi: "oy", oy: "oy", aw: "aw" },
    words: { oo: ["moon", "spoon", "boot", "pool", "food", "broom", "zoo"], ou: ["house", "mouse", "cloud", "mouth", "round", "couch"],
      ow: ["cow", "owl", "crown", "town", "clown", "towel"], oi: ["coin", "soil", "oil", "boil", "point"], oy: ["boy", "toy", "joy", "oyster"],
      aw: ["saw", "paw", "straw", "claw", "yawn", "hawk"] } },
};

const SIGHT = {
  pk: ["a", "I", "the", "see", "my", "to", "go", "is", "in", "we", "me", "up", "it", "can", "and", "look", "am", "at", "like", "no"],
  k: ["you", "he", "she", "was", "are", "for", "on", "said", "have", "they", "this", "with", "of", "here", "play", "come", "what", "where",
    "do", "be", "all", "but", "not", "so", "yes", "will", "get", "went", "into", "good"],
  g1: ["after", "again", "any", "ask", "by", "every", "from", "give", "going", "had", "has", "her", "him", "his", "how", "just", "know",
    "let", "live", "may", "old", "once", "open", "over", "put", "round", "some", "stop", "take", "thank", "them", "then", "think", "walk", "were", "when"],
  g2: ["always", "around", "because", "been", "before", "best", "both", "buy", "call", "cold", "does", "fast", "first", "five", "found",
    "gave", "goes", "green", "made", "many", "off", "or", "pull", "read", "right", "sing", "sit", "sleep", "tell", "their", "these",
    "those", "upon", "us", "use", "very", "wash", "which", "why", "wish", "work", "would", "write", "your"],
  g3: ["about", "better", "bring", "carry", "clean", "done", "draw", "drink", "eight", "fall", "far", "full", "got", "grow", "hold",
    "hot", "hurt", "if", "keep", "kind", "laugh", "light", "long", "much", "myself", "never", "only", "own", "pick", "seven", "shall",
    "show", "six", "small", "start", "today", "together", "try", "warm"],
  colors: ["red", "blue", "green", "yellow", "orange", "purple", "brown", "black", "white"],
};
const COLOR_PIC = { red: "🟥", blue: "🟦", green: "🟩", yellow: "🟨", orange: "🟧", purple: "🟪", brown: "🟫", black: "⬛", white: "⬜" };

const PLURAL_BANK = {
  s: ["cat", "dog", "book", "tree", "frog", "hat", "cup", "pen", "bird", "apple", "car", "girl", "toy", "key", "boy", "day", "monkey", "shoe", "kite", "drum"],
  es: ["box", "fox", "bus", "dish", "bench", "glass", "wish", "lunch", "dress", "peach", "brush", "inch", "kiss", "watch", "beach", "class"],
  ies: ["baby", "puppy", "city", "story", "berry", "pony", "party", "family", "cherry", "bunny", "penny", "lady", "fly", "butterfly"],
  ves: Object.keys(VES), irr: Object.keys(IRR_PL), same: SAME_PL,
};

const ING_BANK = {
  plain: ["jump", "walk", "help", "play", "look", "rest", "fish", "kick", "pull", "spell", "pack", "stay", "melt", "paint", "cook", "rain", "wish", "fix", "snow", "open", "visit"],
  drope: ["bake", "smile", "hope", "skate", "dance", "wave", "joke", "race", "share", "chase", "bounce", "glide"],
  double: ["hop", "stop", "clap", "hug", "plan", "skip", "drop", "grab", "pat", "nod", "rub", "trip", "shop", "jog", "chat", "beg", "tap"],
  ychange: ["cry", "try", "carry", "hurry", "dry", "copy", "worry", "fry", "study"],
};

// Synonym / antonym concepts: + and - words. "word|t" marks a harder word (tier t).
const CONCEPTS = [
  { t: 1, e: ["🐘", "🐭"], p: ["big", "large", "huge", "enormous|3", "gigantic|3"], n: ["small", "little", "tiny", "teeny|2"] },
  { t: 1, e: ["🔥", "🧊"], p: ["hot", "boiling|2", "scorching|3"], n: ["cold", "chilly|2", "freezing|2", "icy|2"] },
  { t: 1, e: ["🐇", "🐢"], p: ["fast", "quick", "rapid|3", "swift|3", "speedy|2"], n: ["slow", "sluggish|3"] },
  { t: 1, e: ["😀", "😢"], p: ["happy", "glad", "cheerful|2", "joyful|2"], n: ["sad", "unhappy", "gloomy|3", "miserable|3"] },
  { t: 1, e: ["📢", "🤫"], p: ["loud", "noisy"], n: ["quiet", "silent|2"] },
  { t: 2, p: ["old", "ancient|3"], n: ["new", "modern|3"] },
  { t: 1, p: ["start", "begin"], n: ["end", "finish"] },
  { t: 1, e: ["📖", "📕"], p: ["open"], n: ["shut", "closed"] },
  { t: 2, p: ["brave", "bold", "fearless|3", "courageous|3"], n: ["scared", "afraid", "frightened|2", "timid|3", "cowardly|3"] },
  { t: 1, e: ["🦒", "🐁"], p: ["tall"], n: ["short"] },
  { t: 1, e: ["💧", "🏜️"], p: ["wet", "damp|2", "soggy|2", "moist|3"], n: ["dry"] },
  { t: 1, e: ["🥛", "🫙"], p: ["full"], n: ["empty"] },
  { t: 1, e: ["🛁", "🐷"], p: ["clean", "spotless|3", "tidy|2", "neat|2"], n: ["dirty", "messy", "filthy|3"] },
  { t: 2, p: ["kind", "nice", "friendly", "generous|3", "gentle|2"], n: ["mean", "unkind", "cruel|3", "selfish|3"] },
  { t: 2, p: ["smart", "clever", "intelligent|3", "wise|2"], n: ["foolish|3"] },
  { t: 2, p: ["rich", "wealthy|3"], n: ["poor"] },
  { t: 2, p: ["easy", "simple"], n: ["difficult", "tricky|2"] },
  { t: 2, p: ["true", "correct"], n: ["false", "wrong"] },
  { t: 1, p: ["win"], n: ["lose"] },
  { t: 2, p: ["laugh", "giggle", "chuckle|3"], n: ["cry", "weep|3", "sob|3"] },
  { t: 2, p: ["shout", "yell", "holler|3", "scream|2"], n: ["whisper", "murmur|3"] },
  { t: 2, p: ["near", "nearby"], n: ["far", "distant|3", "faraway|2"] },
  { t: 2, p: ["early"], n: ["late", "tardy|3"] },
  { t: 3, p: ["arrive"], n: ["depart", "leave"] },
  { t: 3, p: ["increase", "grow", "expand"], n: ["decrease", "shrink", "reduce"] },
  { t: 2, p: ["float"], n: ["sink"] },
  { t: 2, p: ["smooth", "sleek|3"], n: ["rough", "bumpy"] },
  { t: 2, p: ["deep"], n: ["shallow|3"] },
  { t: 3, p: ["common", "ordinary", "usual"], n: ["rare", "unusual", "uncommon"] },
  { t: 2, p: ["thick"], n: ["thin", "slim"] },
  { t: 1, e: ["⬆️", "⬇️"], p: ["up"], n: ["down"] },
  { t: 1, e: ["☀️", "🌙"], p: ["day"], n: ["night"] },
  { t: 1, p: ["in"], n: ["out"] },
  { t: 1, p: ["on"], n: ["off"] },
  { t: 2, p: ["above", "over"], n: ["below", "under", "beneath|3"] },
  { t: 2, p: ["first"], n: ["last", "final"] },
  { t: 1, e: ["👉", "👈"], p: ["push", "shove|3"], n: ["pull", "tug|2"] },
  { t: 2, p: ["awake"], n: ["asleep"] },
  { t: 3, p: ["victory", "success"], n: ["defeat", "failure"] },
  { t: 2, p: ["top"], n: ["bottom"] },
  { t: 2, p: ["look", "glance", "peek", "peer|3"], n: [] },
  { t: 2, p: ["talk", "speak", "chat"], n: [] },
  { t: 2, p: ["gift", "present"], n: [] },
  { t: 2, p: ["rock", "stone", "pebble|2"], n: [] },
  { t: 2, p: ["fix", "repair", "mend|3"], n: [] },
  { t: 3, p: ["gather", "collect"], n: [] },
  { t: 2, p: ["pick", "choose", "select|3"], n: [] },
  { t: 3, p: ["answer", "reply", "respond"], n: [] },
  { t: 1, p: ["jump", "hop", "leap|2"], n: [] },
  { t: 3, p: ["angry", "mad", "furious", "cross"], n: [] },
  { t: 2, p: ["tired", "sleepy", "exhausted|3"], n: [] },
];
// semantic domains: concepts in the same domain never serve as each other's distractors
const DOMAIN = { big: "size", tall: "size", thick: "size", increase: "size", hot: "temp", fast: "speed", happy: "mood", angry: "mood", kind: "mood",
  laugh: "mood", loud: "sound", shout: "sound", talk: "sound", start: "order", first: "order", early: "order", arrive: "order", up: "pos", in: "pos",
  on: "pos", above: "pos", top: "pos", near: "pos", tired: "sleep", awake: "sleep", win: "win", victory: "win" };
CONCEPTS.forEach((c, i) => { c.d = DOMAIN[c.p[0].split("|")[0]] || "c" + i; });
const CWORDS = [];
CONCEPTS.forEach((c, ci) => {
  for (const [pol, list] of [["p", c.p], ["n", c.n]]) list.forEach((s, i) => {
    const [w, t] = s.split("|");
    CWORDS.push({ w, ci, pol, t: t ? +t : c.t, e: c.e && i === 0 ? c.e[pol === "p" ? 0 : 1] : null });
  });
});

const COMPOUNDS = ["sun+flower", "rain+bow", "cup+cake", "foot+ball", "tooth+brush", "snow+man", "star+fish", "bed+room", "back+pack",
  "pop+corn", "mail+box", "dog+house", "sail+boat", "fire+fly", "rain+coat", "gold+fish", "pan+cake", "book+shelf", "sand+box",
  "home+work", "play+ground", "sea+shell", "sun+shine", "bath+tub", "lady+bug", "air+plane", "cow+boy", "jelly+fish", "moon+light",
  "water+fall", "note+book", "tooth+paste", "finger+nail", "earth+quake", "light+house", "key+board", "skate+board", "basket+ball",
  "camp+fire", "day+light", "eye+brow", "farm+house", "foot+print", "hair+cut", "head+band", "horse+shoe", "news+paper", "pine+cone",
  "scare+crow", "snow+flake", "thunder+storm", "wheel+chair", "wind+mill", "bed+time", "grand+mother", "sun+set", "rain+drop", "pea+nut"];
const NONCOMP = ["rabbit", "pencil", "tiger", "happy", "purple", "kitten", "monkey", "lemon", "yellow", "jacket", "dragon", "button",
  "candle", "puzzle", "turtle", "magnet", "garden", "basket", "orange", "pillow", "wagon", "spider", "pocket", "number"];

const HOMOPHONES = [
  [1, "I can ___ the ocean from my window.", "see", ["see", "sea"]], [1, "We swam in the salty ___.", "sea", ["see", "sea"]],
  [1, "The wind ___ my hat off.", "blew", ["blew", "blue"]], [1, "The sky is bright ___ today.", "blue", ["blew", "blue"]],
  [1, "I have ___ cats and a dog.", "two", ["two", "to", "too"]], [1, "We walked ___ the park.", "to", ["two", "to", "too"]],
  [1, "Can I come ___?", "too", ["two", "to", "too"]], [1, "I ___ the race!", "won", ["won", "one"]], [1, "I ate ___ apple.", "one", ["won", "one"]],
  [1, "Please ___ your name here.", "write", ["write", "right"]], [1, "Turn ___ at the red house.", "right", ["write", "right"]],
  [1, "A spider has ___ legs.", "eight", ["eight", "ate"]], [1, "The bear ___ the honey.", "ate", ["eight", "ate"]],
  [1, "Can you ___ the birds singing?", "hear", ["hear", "here"]], [1, "Come over ___ and sit down.", "here", ["hear", "here"]],
  [1, "The ___ is shining.", "sun", ["sun", "son"]], [1, "Mr. Lee has one ___ and two daughters.", "son", ["sun", "son"]],
  [1, "A ___ buzzed around the flowers.", "bee", ["bee", "be"]], [1, "I will ___ home soon.", "be", ["bee", "be"]],
  [1, "I have ___ pets.", "four", ["four", "for"]], [1, "This card is ___ you.", "for", ["four", "for"]],
  [2, "I ___ the answer right away.", "knew", ["knew", "new"]], [2, "I got ___ shoes for school.", "new", ["knew", "new"]],
  [2, "Do you ___ where my ball is?", "know", ["know", "no"]], [2, "___, thank you, I am full.", "No", ["Know", "No"]],
  [2, "May I have a ___ of cake?", "piece", ["piece", "peace"]], [2, "The doves stand for ___.", "peace", ["piece", "peace"]],
  [2, "___ did you put my book?", "Where", ["Where", "Wear"]], [2, "What will you ___ to the party?", "wear", ["where", "wear"]],
  [2, "Let's ___ at the library.", "meet", ["meet", "meat"]], [2, "The dog loves to eat ___.", "meat", ["meet", "meat"]],
  [2, "The table is made of ___.", "wood", ["would", "wood"]], [2, "___ you like some juice?", "Would", ["Would", "Wood"]],
  [2, "We need ___ to bake the bread.", "flour", ["flour", "flower"]], [2, "I picked a ___ for Mom.", "flower", ["flour", "flower"]],
  [2, "We ___ our bikes to the lake.", "rode", ["rode", "road"]], [2, "The ___ was bumpy.", "road", ["rode", "road"]],
  [2, "The fox told a funny ___.", "tale", ["tale", "tail"]], [2, "The cat swished its ___.", "tail", ["tale", "tail"]],
  [2, "A ___ ran into the woods.", "deer", ["deer", "dear"]], [2, "___ Grandma, thank you for the gift.", "Dear", ["Deer", "Dear"]],
  [3, "The kids hung up ___ coats.", "their", ["their", "there", "they're"]], [3, "Put the box over ___.", "there", ["their", "there", "they're"]],
  [3, "___ going to the zoo today.", "They're", ["Their", "There", "They're"]], [3, "___ raining outside.", "It's", ["Its", "It's"]],
  [3, "The dog wagged ___ tail.", "its", ["its", "it's"]], [3, "___ my best friend.", "You're", ["Your", "You're"]],
  [3, "Is this ___ hat?", "your", ["your", "you're"]], [3, "The boat has a white ___.", "sail", ["sail", "sale"]],
  [3, "These shoes are on ___.", "sale", ["sail", "sale"]], [3, "A penny is worth one ___.", "cent", ["cent", "scent", "sent"]],
  [3, "The rose has a sweet ___.", "scent", ["cent", "scent", "sent"]], [3, "I ___ a letter to my aunt.", "sent", ["cent", "scent", "sent"]],
  [4, "The car ___ us on the highway.", "passed", ["passed", "past"]], [4, "We walked ___ the bakery.", "past", ["passed", "past"]],
  [4, "___ backpack is this?", "Whose", ["Whose", "Who's"]], [4, "___ knocking at the door?", "Who's", ["Whose", "Who's"]],
  [4, "She ___ the ball to me.", "threw", ["threw", "through"]],
  [4, "We walked ___ the tunnel.", "through", ["threw", "through"]], [4, "Please be ___ in the library.", "quiet", ["quiet", "quite"]],
  [4, "The test was ___ hard.", "quite", ["quiet", "quite"]],
];
// (quiet/quite are near-homophones that are often confused; they are taught together.)

const MULTI_MEANING = [
  { w: "bat", m: ["a flying animal", "a stick used to hit a ball"], s: ["A bat hung upside down in the cave.", "Leo swung the bat and hit the ball."] },
  { w: "bark", m: ["the outside covering of a tree", "the sound a dog makes"], s: ["The bark of the old oak felt rough.", "We heard the puppy bark at the mail truck."] },
  { w: "ring", m: ["a band worn on a finger", "the sound a bell makes"], s: ["Grandma wears a gold ring.", "Did you hear the phone ring?"] },
  { w: "fly", m: ["a small insect with wings", "to move through the air"], s: ["A fly landed on my sandwich.", "Geese fly south in the fall."] },
  { w: "park", m: ["a place with grass and trees to play", "to stop a car and leave it"], s: ["We had a picnic at the park.", "Dad will park the car by the gate."] },
  { w: "light", m: ["not heavy", "brightness that lets us see"], s: ["The empty box was light enough to carry.", "Turn on the light so we can read."] },
  { w: "bank", m: ["the land along a river", "a place that keeps money"], s: ["We sat on the bank and watched the river.", "Mom put her paycheck in the bank."] },
  { w: "watch", m: ["to look at something", "a small clock worn on the wrist"], s: ["Let's watch the birds at the feeder.", "My new watch has a blue strap."] },
  { w: "rock", m: ["a stone", "to move gently back and forth"], s: ["I found a smooth rock by the lake.", "Dad will rock the baby to sleep."] },
  { w: "trunk", m: ["an elephant's long nose", "the space at the back of a car for storing things"], s: ["The elephant sprayed water with its trunk.", "We packed our bags in the trunk."] },
  { w: "spring", m: ["the season after winter", "a coil of metal that bounces back"], s: ["Flowers bloom in the spring.", "The toy jumped up on a spring."] },
  { w: "seal", m: ["a sea animal with flippers", "to close something tightly"], s: ["A seal barked on the rocks.", "Please seal the envelope before you mail it."] },
  { w: "saw", m: ["a tool for cutting wood", "looked at (past of see)"], s: ["Grandpa cut the board with a saw.", "I saw a rainbow after the storm."] },
  { w: "duck", m: ["a water bird", "to bend down quickly"], s: ["A duck paddled across the pond.", "Duck so the branch does not hit you!"] },
  { w: "kind", m: ["nice and caring", "a type or sort"], s: ["It was kind of you to share.", "What kind of sandwich do you want?"] },
  { w: "fair", m: ["an event with rides and games", "treating everyone equally"], s: ["We rode the Ferris wheel at the fair.", "It is fair to take turns."] },
  { w: "star", m: ["a ball of glowing gas in the night sky", "the most important actor in a show"], s: ["The first star came out after sunset.", "Ava was the star of the school play."] },
  { w: "bowl", m: ["a round dish", "to roll a ball toward pins"], s: ["I ate a bowl of soup.", "Let's bowl after lunch."] },
  { w: "change", m: ["coins given back after paying", "to make something different"], s: ["The clerk gave me my change.", "Leaves change color in the fall."] },
  { w: "pitcher", m: ["a jug for pouring", "the player who throws the ball in baseball"], s: ["Pour the lemonade from the pitcher.", "The pitcher threw a fast ball."] },
  { w: "match", m: ["a small stick that makes a flame", "to go together well"], s: ["Only grown-ups should light a match.", "Do these socks match?"] },
  { w: "club", m: ["a group of people who meet together", "a heavy stick"], s: ["Mia joined the chess club.", "The giant in the story carried a wooden club."] },
  { w: "train", m: ["a line of connected railroad cars", "to teach or practice a skill"], s: ["The train rumbled over the bridge.", "We train our puppy to sit."] },
  { w: "pen", m: ["a tool for writing with ink", "a small fenced area for animals"], s: ["Sign your name with a pen.", "The pigs rolled in the mud in their pen."] },
];

const CONTEXT = [
  [2, "The **enormous** whale was bigger than our whole school bus.", "very big", ["very fast", "very old", "very quiet"]],
  [2, "After running all day, the puppy was **weary** and fell asleep at once.", "very tired", ["very hungry", "very angry", "very small"]],
  [2, "The soup was so **scalding** that I had to wait before I could sip it.", "very hot", ["very salty", "very cold", "very thick"]],
  [2, "Leo was **thrilled** when he opened the box and saw a new bike.", "very excited", ["very bored", "very scared", "very sleepy"]],
  [2, "The path was **narrow**, so we had to walk one at a time.", "not wide", ["very long", "very muddy", "very steep"]],
  [2, "Ivy **peered** through the window to see who was knocking.", "looked closely", ["shouted", "knocked", "ran away"]],
  [2, "The baby bird was **fragile**, so we held it very gently.", "easily hurt or broken", ["very loud", "very heavy", "full of colors"]],
  [2, "We had to **hustle** to catch the bus before it left.", "hurry", ["sing", "rest", "complain"]],
  [3, "The desert was **arid**; it had not rained there in months.", "very dry", ["very windy", "very crowded", "very green"]],
  [3, "Sam was **reluctant** to jump into the cold lake, so he stood on the dock for a long time.", "not wanting to do something", ["happy and eager", "very fast", "lost"]],
  [3, "The **ancient** castle had stood on the hill for a thousand years.", "very old", ["very tall", "very new", "very dark"]],
  [3, "My little brother is so **inquisitive** that he asks questions all day.", "curious", ["sleepy", "grumpy", "quiet"]],
  [3, "The kind neighbor **assisted** us by carrying our boxes up the stairs.", "helped", ["watched", "stopped", "called"]],
  [3, "The **vast** ocean stretched as far as we could see in every direction.", "very large", ["very salty", "very calm", "very deep blue"]],
  [3, "After the storm, the garden was a **shambles**, with broken pots and torn leaves everywhere.", "a big mess", ["a quiet place", "a contest", "a pretty sight"]],
  [3, "Nia felt **anxious** before the test, and her hands would not stop shaking.", "worried", ["proud", "bored", "silly"]],
  [3, "The coach told us to **conserve** water by turning off the tap while brushing.", "save", ["waste", "heat", "drink"]],
  [4, "The **frigid** wind made our ears sting and our fingers go numb.", "extremely cold", ["gentle", "warm", "noisy"]],
  [4, "Unlike his **timid** sister, Max loved to speak in front of crowds.", "shy", ["bold", "tall", "funny"]],
  [4, "The hikers were **famished** after climbing all day without a snack.", "very hungry", ["very lost", "very cheerful", "very cold"]],
  [4, "The magician made the coin **vanish**; one second it was there, and the next it was gone.", "disappear", ["grow", "spin", "shine"]],
  [4, "Because the instructions were **ambiguous**, half the class built the model one way and half another way.", "unclear", ["exciting", "very short", "printed in color"]],
  [4, "The librarian asked us to be **considerate** of others by whispering.", "thoughtful", ["loud", "quick", "careless"]],
  [4, "Our team was **victorious**, winning the final game by ten points.", "having won", ["tired", "nervous", "late"]],
  [4, "The old bridge was **unstable**, swaying every time a truck drove over it.", "not steady", ["very strong", "brand new", "very long"]],
  [4, "Grandpa is **frugal**; he reuses wrapping paper and never wastes food.", "careful with money", ["very generous", "forgetful", "messy"]],
  [4, "The **abundant** rain made the corn grow taller than ever.", "more than enough", ["very little", "frozen", "dirty"]],
  [4, "Ella's explanation was so **concise** that it fit on a sticky note.", "short and clear", ["confusing", "very long", "funny"]],
];

const PREFIXES = { un: { m: "not", g: (b) => `not ${b}`, b: ["happy", "kind", "safe", "fair", "lucky", "clear", "tidy", "able"] },
  re: { m: "again", g: (b) => `${b} again`, b: ["do", "read", "fill", "write", "play", "tell", "build", "paint"] },
  pre: { m: "before", g: (b) => `${b} before`, b: ["heat", "view", "cut", "pay", "wash", "order"] },
  dis: { m: "the opposite of", g: (b) => `the opposite of ${b}`, b: ["like", "agree", "obey", "appear", "connect"] },
  mis: { m: "wrongly", g: (b) => `${b} wrongly`, b: ["spell", "read", "place", "judge", "behave", "count"] },
  over: { m: "too much", g: (b) => `${b} too much`, b: ["eat", "sleep", "cook", "fill", "work"] } };
const SUFFIXES = { ful: { m: "full of", g: (b) => `full of ${b}`, b: ["help", "care", "joy", "hope", "color", "fear", "play"] },
  less: { m: "without", g: (b) => `without ${b}`, b: ["help", "care", "fear", "hope", "sleep", "end", "pain", "use"] },
  er: { m: "a person who", g: (b) => `a person who ${s3(b)}`, b: ["teach", "paint", "bake", "farm", "sing", "swim", "build", "read"] },
  able: { m: "can be", g: (b) => `can be ${b}ed`, b: ["wash", "fix", "enjoy", "reach", "print"] },
  ly: { m: "in a ___ way", g: (b) => `in a ${b} way`, b: ["quick", "slow", "soft", "loud", "sad", "kind", "brave", "proud", "safe", "quiet"] },
  ness: { m: "the state of being", g: (b) => `the state of being ${b}`, b: ["kind", "dark", "sad", "soft", "good", "sick", "weak"] } };
const affixWord = (aff, base, isPre) => (isPre ? aff + base : addSuffix(base, aff));

const ROOTS = [
  { r: "tele", m: "far", ex: ["telescope", "telegram"] }, { r: "graph", m: "write", ex: ["paragraph", "graphic"] },
  { r: "port", m: "carry", ex: ["transport", "portable", "import", "export"] }, { r: "aqu", m: "water", ex: ["aquarium", "aquatic"] },
  { r: "bio", m: "life", ex: ["biology", "biome"] }, { r: "geo", m: "earth", ex: ["geology", "geode"] },
  { r: "phon", m: "sound", ex: ["phonics", "symphony", "saxophone", "headphones"] }, { r: "spect", m: "look", ex: ["inspect", "spectator", "spectacles"] },
  { r: "struct", m: "build", ex: ["construct", "structure", "instruct"] }, { r: "dict", m: "say", ex: ["predict", "dictionary", "contradict", "verdict"] },
  { r: "rupt", m: "break", ex: ["erupt", "interrupt", "rupture", "disrupt"] }, { r: "micro", m: "small", ex: ["microscope", "microwave", "microchip"] },
  { r: "auto", m: "self", ex: ["automobile", "automatic", "autopilot"] }, { r: "photo", m: "light", ex: ["photosynthesis", "photocopy"] },
  { r: "therm", m: "heat", ex: ["thermometer", "thermos", "thermal"] }, { r: "cycl", m: "circle or wheel", ex: ["bicycle", "cyclone", "recycle", "tricycle"] },
];

/* -------------------------------------------------- sentence building */
const NAMES = ["Mia", "Leo", "Ava", "Sam", "Zoe", "Ben", "Ivy", "Max", "Lila", "Omar", "Nia", "Theo", "Ruby", "Kai", "Ella", "Finn",
  "Rosa", "Jai", "Maya", "Eli", "Tess", "Ravi", "June", "Amir", "Pia", "Hugo"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const PLACES = [["Dallas", "Texas"], ["Denver", "Colorado"], ["Miami", "Florida"], ["Boston", "Massachusetts"], ["Seattle", "Washington"],
  ["Chicago", "Illinois"], ["Phoenix", "Arizona"], ["Portland", "Oregon"], ["Atlanta", "Georgia"], ["Nashville", "Tennessee"],
  ["Toledo", "Ohio"], ["Omaha", "Nebraska"], ["Reno", "Nevada"], ["Tampa", "Florida"], ["Austin", "Texas"]];

// Subjects (people) with number: s = he/she/it type, p = plural.
const SUBJ_S = ["my sister", "my brother", "the girl", "the boy", "our teacher", "Grandpa", "Aunt Rosa", "the farmer", "my friend", "the coach"];
const SUBJ_P = ["the kids", "my friends", "the boys", "the girls", "my cousins", "the students", "my parents", "the twins"];
const subjAny = (r) => { const k = r.int(0, 5); return k < 2 ? { s: r.pick(SUBJ_S), num: "s" } : k < 3 ? { s: r.pick(NAMES), num: "s" }
  : k < 5 ? { s: r.pick(SUBJ_P), num: "p" } : r.pick([{ s: "I", num: "I" }, { s: "you", num: "you" }, { s: "we", num: "p" }, { s: "they", num: "p" }, { s: "he", num: "s" }, { s: "she", num: "s" }]); };
const capSubj = (s) => (s === "I" ? "I" : cap(s));
const VERBS = [
  ["run", "to the park", "around the track"], ["jump", "over the puddle", "into the pool"], ["eat", "lunch at noon", "a crunchy apple"],
  ["sing", "in the choir", "a happy song"], ["swim", "in the lake", "across the pool"], ["wash", "the dishes", "the car"],
  ["fix", "the broken fence", "the old bike"], ["watch", "the birds", "the sunset"], ["carry", "the heavy box", "a basket of apples"],
  ["fly", "a red kite", "over the ocean in a plane"], ["play", "soccer after school", "in the snow"], ["go", "to the library", "home after school"],
  ["catch", "the ball", "the bus to school"], ["walk", "to school", "along the beach"], ["paint", "a picture", "the fence"],
  ["bake", "cookies", "fresh bread"], ["dance", "at the party", "in the kitchen"], ["hurry", "to the bus stop", "home before dark"],
  ["climb", "the tall tree", "the steep hill"], ["kick", "the ball", "the pile of leaves"], ["help", "the teacher", "in the garden"],
  ["plant", "seeds", "a tree"], ["clap", "after the show", "to the music"], ["hop", "across the grass", "on one foot"],
  ["stop", "at the red light", "at the corner"], ["hug", "the puppy", "Grandma"], ["try", "new foods", "the hard puzzle"],
  ["brush", "the horse", "the dog"], ["do", "a puzzle", "homework after dinner"], ["have", "a snack", "a red bike"],
  ["cry", "at sad movies", "at the end of the story"], ["mix", "the batter", "the paint"], ["push", "the cart", "the swing"],
  ["teach", "the class", "the puppy tricks"], ["visit", "the museum", "the zoo"], ["skip", "down the hall", "rope at recess"],
];
const VERB_C = Object.fromEntries(VERBS.map(([v, ...c]) => [v, c]));


/* ============================================================ passages */
// Original passages. Bands: pk, k1 (K & 1), 2, 3, 4, 5. f: 1 = fiction, 0 = non-fiction.
// Question keys: main [answer, wrong...]; detail/detail2/char/setting/prob/cause/infer/vocab [question, answer, wrong...];
// purpose/theme [answer, wrong...]; seq [events in order].
const P = (b, f, t, x, q) => ({ b, f, t, x: Array.isArray(x) ? x : [x], q });
export const PASSAGES = [
  /* ---------------- Pre-K (read aloud) */
  P("pk", 1, "Pip's Red Ball", "Pip the puppy has a red ball. He rolls it to Mom. Mom rolls it back, and Pip wags his tail.", {
    main: ["Pip plays ball with Mom", "Pip takes a bath", "Pip goes to sleep", "Pip eats lunch"],
    detail: ["What color is the ball?", "red", "blue", "green", "yellow"], char: ["Who is the puppy?", "Pip", "Mom", "Sam", "Kit"] }),
  P("pk", 1, "Rain Day", "It is raining. Ava puts on her boots and her yellow coat. She jumps in a big puddle. Splash!", {
    main: ["Ava plays in the rain", "Ava bakes a cake", "Ava reads a book", "Ava rides a bike"],
    detail: ["What does Ava jump in?", "a puddle", "a box", "a pile of leaves", "a pool"], char: ["Who jumps in the puddle?", "Ava", "a duck", "Dad", "a frog"] }),
  P("pk", 1, "The Big Hat", "Grandpa has a big hat. The wind blows it away! A girl named Lila runs and catches it. Grandpa says thank you.", {
    main: ["Lila helps Grandpa get his hat back", "Grandpa buys a hat", "Lila flies a kite", "The wind knocks over a tree"],
    detail: ["What blows the hat away?", "the wind", "a dog", "a bird", "the rain"], char: ["Who catches the hat?", "Lila", "Grandpa", "a dog", "Mom"] }),
  P("pk", 1, "Bath Time for Bo", "Bo the pig rolls in the mud. Now he is very dirty. Bo gets a bath with lots of bubbles.", {
    main: ["Bo gets dirty and has a bath", "Bo goes to school", "Bo plants a seed", "Bo finds a ball"],
    detail: ["What does Bo roll in?", "mud", "sand", "snow", "grass"], char: ["What kind of animal is Bo?", "a pig", "a cat", "a duck", "a cow"] }),
  P("pk", 1, "Snack Time", "Omar is hungry. He gets an apple and a cup of milk. He shares his apple with his little sister, June.", {
    main: ["Omar has a snack and shares it", "Omar plays soccer", "Omar takes a nap", "Omar draws a picture"],
    detail: ["What does Omar drink?", "milk", "juice", "water", "tea"], char: ["Who is Omar's little sister?", "June", "Lila", "Ava", "Mia"] }),
  P("pk", 1, "The Little Seed", "Mia puts a seed in a pot. She gives it water every day. Soon a tiny green plant pops up!", {
    main: ["Mia grows a plant", "Mia loses a toy", "Mia bakes bread", "Mia goes to the beach"],
    detail: ["What does Mia give the seed every day?", "water", "milk", "candy", "a hug"], char: ["Who plants the seed?", "Mia", "a bird", "Grandpa", "Pip"] }),

  /* ---------------- Kindergarten & Grade 1 */
  P("k1", 1, "Ben and the Kite", "Ben has a new kite. He runs fast across the park. The wind lifts the kite up, up, up! Then the kite gets stuck in a tree. Ben's big sister climbs up and gets it down.", {
    main: ["Ben flies his kite and gets help when it is stuck", "Ben loses his shoe at the park", "Ben buys a kite at the store", "Ben climbs a tall tree for fun"],
    detail: ["Where does the kite get stuck?", "in a tree", "on a roof", "in a pond", "on a fence"],
    seq: ["Ben runs across the park.", "The wind lifts the kite.", "The kite gets stuck in a tree.", "Ben's sister gets the kite down."],
    setting: ["Where does the story happen?", "at a park", "at a beach", "at school", "in a kitchen"],
    prob: ["What is the problem in the story?", "The kite gets stuck in a tree.", "Ben cannot find his kite.", "It is too rainy to play.", "Ben's sister is sick."],
    char: ["Who gets the kite down?", "Ben's big sister", "Ben's dad", "a bird", "a teacher"] }),
  P("k1", 0, "Frogs", "Frogs are animals that can live on land and in water. They have long back legs for jumping. Frogs catch bugs with their sticky tongues. Baby frogs are called tadpoles, and they swim like little fish.", {
    main: ["facts about frogs", "how to catch bugs", "a frog that goes to school", "how fish swim"],
    detail: ["What do frogs use to catch bugs?", "their sticky tongues", "their long tails", "their front feet", "their sharp teeth"],
    detail2: ["What are baby frogs called?", "tadpoles", "puppies", "chicks", "cubs"] }),
  P("k1", 1, "The Lost Mitten", "It was a snowy day. Rosa went out to build a snowman. When she came home, one red mitten was gone! Rosa and her dad walked back outside. They found the mitten on the snowman's nose.", {
    main: ["Rosa loses a mitten and finds it on the snowman", "Rosa buys new mittens", "Rosa's dad builds a fort", "The snowman melts"],
    detail: ["What color was the mitten?", "red", "blue", "green", "purple"],
    seq: ["Rosa built a snowman.", "Rosa came home without one mitten.", "Rosa and her dad walked back outside.", "They found the mitten on the snowman."],
    setting: ["When does the story happen?", "on a snowy day", "on a hot summer day", "on a rainy night", "on a windy fall day"],
    prob: ["What is Rosa's problem?", "She loses one mitten.", "She cannot build a snowman.", "Her dad is lost.", "Her boots are too small."],
    char: ["Who helps Rosa look?", "her dad", "her teacher", "her dog", "her friend Ben"] }),
  P("k1", 0, "Bees", "Bees are busy insects. They fly from flower to flower to drink a sweet juice called nectar. Bees use nectar to make honey. A group of bees lives together in a home called a hive.", {
    main: ["how bees live and make honey", "how to plant flowers", "why bugs are scary", "a bee who loses its way"],
    detail: ["What do bees make from nectar?", "honey", "milk", "paper", "jam"], detail2: ["What is a bee home called?", "a hive", "a nest", "a den", "a burrow"] }),
  P("k1", 1, "Max Finds a Friend", "Max was new at school. At recess, he sat alone on a bench. A girl named Tess came over with a ball. \"Do you want to play?\" she asked. Max smiled and said yes. Soon they were laughing and kicking the ball together.", {
    main: ["Max makes a new friend at school", "Max gets a new ball", "Tess moves to a new town", "Max loses his lunch"],
    detail: ["What did Tess bring?", "a ball", "a book", "a snack", "a jump rope"],
    seq: ["Max sat alone on a bench.", "Tess came over with a ball.", "Tess asked Max to play.", "Max and Tess kicked the ball together."],
    setting: ["Where does the story happen?", "at school", "at the zoo", "at home", "at the store"],
    prob: ["What is Max's problem at the start?", "He is new and alone.", "He lost his ball.", "He is late for school.", "He does not like recess."],
    char: ["How does Max feel at the end?", "happy", "sad", "angry", "sleepy"] }),
  P("k1", 0, "Our Five Senses", "People have five senses. We see with our eyes and hear with our ears. We smell with our nose and taste with our tongue. We feel things with our skin. Our senses help us learn about the world.", {
    main: ["the five senses", "how to keep your ears clean", "a girl who loves to smell flowers", "why the world is big"],
    detail: ["What do we taste with?", "our tongue", "our ears", "our eyes", "our elbows"], detail2: ["How many senses do people have?", "five", "three", "two", "ten"] }),
  P("k1", 1, "The Picnic", "Dad and Zoe packed a picnic. They took sandwiches, grapes, and lemonade to the lake. Just as they sat down, ants marched onto the blanket! Zoe and Dad moved their picnic to a big flat rock. The ants stayed on the grass.", {
    main: ["Dad and Zoe move their picnic away from the ants", "Zoe learns to swim", "Dad catches a fish", "Zoe makes lemonade"],
    detail: ["What did they drink?", "lemonade", "milk", "hot cocoa", "soup"],
    seq: ["Dad and Zoe packed a picnic.", "They went to the lake.", "Ants marched onto the blanket.", "They moved to a big flat rock."],
    setting: ["Where do Dad and Zoe have their picnic?", "by a lake", "in their kitchen", "at a farm", "on a boat"],
    prob: ["What is the problem?", "Ants march onto the blanket.", "They forget the sandwiches.", "It starts to snow.", "Zoe falls in the lake."] }),
  P("k1", 0, "Day and Night", "Every day, the sun comes up in the morning. It gives us light and keeps us warm. At night, the sun is gone from our sky, and it gets dark. Then we can often see the moon and the stars.", {
    main: ["what happens in the day and at night", "how to stay warm", "a boy who is afraid of the dark", "how to draw stars"],
    detail: ["What does the sun give us?", "light", "rain", "snow", "wind"], detail2: ["What can we often see at night?", "the moon and stars", "rainbows", "the sun", "flocks of birds"] }),
  P("k1", 1, "Kai's Sandcastle", "Kai built a tall sandcastle at the beach. He put shells on the top. Then a big wave rolled in and knocked it down. Kai was sad for a moment. Then he grinned and started building a new one, farther from the water.", {
    main: ["Kai's sandcastle falls and he builds a new one", "Kai finds a starfish", "Kai learns to surf", "Kai loses his shells"],
    detail: ["What did Kai put on top?", "shells", "flags", "rocks", "leaves"],
    seq: ["Kai built a tall sandcastle.", "Kai put shells on the top.", "A wave knocked the castle down.", "Kai built a new castle."],
    setting: ["Where does the story happen?", "at the beach", "at a park", "in a forest", "at school"],
    prob: ["What happens to the sandcastle?", "A wave knocks it down.", "A dog digs it up.", "The wind blows it away.", "Kai steps on it."],
    char: ["What does Kai do after he feels sad?", "He builds a new castle.", "He goes home.", "He cries all day.", "He throws the shells."] }),
  P("k1", 1, "Hen's Eggs", "Hen had three eggs in her nest. She sat on them to keep them warm. One morning, she heard a tap, tap, tap. Crack! Out came three fluffy yellow chicks. Hen was so proud.", {
    main: ["Hen's eggs hatch into chicks", "Hen loses her nest", "Hen goes for a swim", "Hen eats breakfast"],
    detail: ["How many eggs did Hen have?", "three", "two", "five", "one"],
    seq: ["Hen sat on her eggs.", "Hen heard a tap, tap, tap.", "The eggs cracked.", "Three chicks came out."],
    setting: ["Where are the eggs?", "in a nest", "in a basket", "in a box", "in a pond"],
    char: ["How does Hen feel at the end?", "proud", "angry", "scared", "bored"] }),
  P("k1", 0, "Trucks That Help", "Many trucks have special jobs. A fire truck carries water and ladders to put out fires. A garbage truck picks up trash from our streets. A dump truck carries dirt and rocks to places where people are building.", {
    main: ["trucks that do different jobs", "how to drive a truck", "a red truck that gets lost", "why streets are dirty"],
    detail: ["What does a garbage truck pick up?", "trash", "water", "children", "mail"],
    detail2: ["What does a fire truck carry?", "water and ladders", "dirt and rocks", "food and toys", "letters and boxes"] }),
  P("k1", 1, "The Missing Sock", "Leo could only find one blue sock. He looked under his bed. He looked in the closet. At last he checked his cat's basket. There was the sock, and the cat was sleeping on it!", {
    main: ["Leo looks for his sock and finds the cat on it", "Leo buys new socks", "Leo's cat runs away", "Leo cleans his closet"],
    detail: ["What color is the sock?", "blue", "red", "green", "white"],
    seq: ["Leo looked under his bed.", "Leo looked in the closet.", "Leo checked the cat's basket.", "Leo found the cat sleeping on the sock."],
    setting: ["Where does the story happen?", "in Leo's home", "at a shoe store", "at the park", "at school"],
    prob: ["What is Leo's problem?", "He cannot find one sock.", "His cat is lost.", "His bed is broken.", "He has no shoes."],
    char: ["Who had the sock?", "Leo's cat", "Leo's mom", "Leo's dog", "Leo's sister"] }),
  P("k1", 0, "Apples", "Apples grow on trees. They can be red, green, or yellow. In the spring, apple trees have pretty white flowers. By fall, the flowers have turned into apples that are ready to pick.", {
    main: ["how apples grow", "how to bake a pie", "a girl who climbs trees", "why leaves fall"],
    detail: ["What color are apple tree flowers?", "white", "blue", "black", "orange"],
    detail2: ["When are apples ready to pick?", "in the fall", "in the winter", "at midnight", "in early spring"] }),
  P("k1", 1, "Nia's Pet Fish", "Nia has a pet fish named Bubbles. Every morning she gives Bubbles a pinch of food. One day the tank looked cloudy. Nia and her mom cleaned the tank and put in fresh water. Bubbles swam happy circles.", {
    main: ["Nia and her mom clean her fish's tank", "Nia buys a new fish", "Bubbles jumps out of the tank", "Nia goes fishing"],
    detail: ["What is the fish's name?", "Bubbles", "Goldie", "Splash", "Fin"],
    seq: ["Nia fed Bubbles a pinch of food.", "The tank looked cloudy.", "Nia and her mom cleaned the tank.", "Bubbles swam happy circles."],
    setting: ["Where does Bubbles live?", "in a tank", "in a pond", "in the ocean", "in a river"],
    prob: ["What is the problem?", "The tank is cloudy.", "Bubbles is lost.", "Nia has no fish food.", "The tank breaks."],
    char: ["Who helps Nia clean the tank?", "her mom", "her teacher", "her brother", "her friend"] }),

  /* ---------------- Grade 2 */
  P("2", 1, "The Class Garden", "Ms. Park's class planted a garden behind the school. Each student chose a vegetable to grow. Ravi picked carrots, and Ella picked beans. For weeks, the class pulled weeds and watered the rows. One morning, Ravi saw that something had nibbled his carrot tops. The class built a little fence around the garden. After that, the rabbits stayed out, and the carrots grew big and sweet.", {
    main: ["A class grows a garden and solves a rabbit problem", "Ravi learns to cook carrots", "Ms. Park buys vegetables at a store", "Rabbits build a home behind the school"],
    detail: ["What did Ella pick to grow?", "beans", "carrots", "corn", "peas"],
    seq: ["Each student chose a vegetable.", "The class pulled weeds and watered the rows.", "Ravi saw his carrot tops were nibbled.", "The class built a fence."],
    cause: ["Why did the class build a fence?", "to keep rabbits out", "to hold up the beans", "to keep the students in", "to make the garden look nice"],
    char: ["Who noticed the nibbled carrot tops?", "Ravi", "Ella", "Ms. Park", "a rabbit"] }),
  P("2", 0, "How Spiders Spin Webs", "Spiders make silk inside their bodies. The silk comes out of small parts near the end of the spider. Many spiders use this silk to spin webs. A web is sticky, so when a fly or moth bumps into it, the bug gets stuck. Then the spider can eat it. Some spiders build a new web every single day.", {
    main: ["how and why spiders spin webs", "why flies are pests", "a spider who is afraid of bugs", "how to clean webs from your house"],
    detail: ["Where do spiders make silk?", "inside their bodies", "in their webs", "on leaves", "in their eyes"],
    cause: ["Why do bugs get stuck in a web?", "The web is sticky.", "The web is very cold.", "The spider holds them.", "The bugs are tired."] }),
  P("2", 1, "The Lemonade Stand", "Amir and his sister Pia wanted to buy a new soccer ball. They decided to sell lemonade. On Saturday, they set up a table in front of their house. At first, nobody stopped. Then Pia made a big, bright sign that said COLD LEMONADE. Soon neighbors lined up for cups. By the end of the day, they had enough money for the ball.", {
    main: ["Amir and Pia sell lemonade to buy a ball", "Amir and Pia play soccer", "Pia learns to paint signs", "Neighbors have a party"],
    detail: ["What did Amir and Pia want to buy?", "a soccer ball", "a bike", "a book", "a kite"],
    seq: ["They decided to sell lemonade.", "They set up a table.", "Pia made a bright sign.", "Neighbors lined up for cups."],
    cause: ["Why did neighbors start to stop?", "Pia made a big, bright sign.", "Amir sang a song.", "It started to rain.", "The lemonade was free."],
    char: ["Who made the sign?", "Pia", "Amir", "a neighbor", "their mom"] }),
  P("2", 0, "Seasons Change", "There are four seasons in many places: spring, summer, fall, and winter. In spring, the air warms up and plants start to grow. Summer is often the hottest season. In fall, many trees drop their leaves. Winter can be cold, and in some places it snows. The seasons change because the Earth moves around the sun.", {
    main: ["the four seasons and how they change", "why snow is fun", "a tree that loses its leaves", "how to keep cool in summer"],
    detail: ["When do many trees drop their leaves?", "in fall", "in spring", "in summer", "at night"],
    cause: ["Why do the seasons change?", "The Earth moves around the sun.", "Trees drop their leaves.", "It snows in winter.", "Plants start to grow."] }),
  P("2", 1, "Grandma's Quilt", "Every summer, Maya visited her grandma by the sea. This year, Grandma was making a quilt. She showed Maya how to cut squares of cloth and sew them together. Maya chose a blue square with tiny boats on it. At first, her stitches were crooked. Grandma told her to go slowly. By the end of the week, Maya's stitches were neat and straight, and the quilt was finished.", {
    main: ["Maya learns to sew a quilt with her grandma", "Maya goes sailing", "Grandma buys a blanket", "Maya loses her needle"],
    detail: ["What was on Maya's square?", "tiny boats", "red flowers", "yellow stars", "green fish"],
    seq: ["Maya visited her grandma.", "Grandma showed Maya how to sew squares.", "Maya's first stitches were crooked.", "The quilt was finished."],
    cause: ["Why did Maya's stitches get better?", "She went slowly like Grandma said.", "She used a new needle.", "Grandma sewed for her.", "She stopped sewing."],
    char: ["What word best describes Grandma?", "patient", "grumpy", "lazy", "silly"] }),
  P("2", 0, "Penguins", "Penguins are birds, but they cannot fly. Instead, they are excellent swimmers. Their wings work like flippers to push them through the water. Penguins have a thick layer of fat and tightly packed feathers that keep them warm. Most penguins live in the southern half of the world, where the water is cold.", {
    main: ["how penguins live and stay warm", "birds that fly very high", "a penguin who wants to fly", "why oceans are cold"],
    detail: ["What do penguin wings work like?", "flippers", "wheels", "umbrellas", "fans"],
    cause: ["Why can penguins stay warm in cold water?", "They have fat and packed feathers.", "They fly to warm places.", "They swim very fast.", "They eat hot food."] }),
  P("2", 1, "The Shy Turtle", "Tuck the turtle was shy. When other animals came near, he hid inside his shell. One day, a little duck got tangled in some weeds at the pond. Tuck was the only one close enough to help. He swam over and pulled the weeds away with his strong jaws. The duck thanked him, and the other animals cheered. After that, Tuck did not hide as often.", {
    main: ["A shy turtle becomes braver after helping a duck", "A duck teaches a turtle to swim", "Animals have a race at the pond", "Tuck builds a new shell"],
    detail: ["Where did the duck get tangled?", "in weeds at the pond", "in a fishing net", "in a tree", "in a fence"],
    seq: ["Tuck hid in his shell when animals came near.", "A duck got tangled in weeds.", "Tuck pulled the weeds away.", "The other animals cheered."],
    cause: ["Why did Tuck help the duck?", "He was the only one close enough.", "The duck was his brother.", "He wanted a prize.", "The other animals told him to."],
    char: ["How does Tuck change?", "He becomes less shy.", "He becomes grumpy.", "He stops swimming.", "He learns to fly."] }),
  P("2", 0, "Recycling", "Recycling means turning old things into new things. Paper, glass, cans, and some plastics can be recycled. When we recycle, less trash goes into the ground. Factories can melt old cans and shape them into new ones. You can help by sorting your trash and putting recyclables in the right bin.", {
    main: ["what recycling is and how to help", "how factories are built", "a boy who collects cans", "why glass breaks"],
    detail: ["What can factories do with old cans?", "melt them and make new ones", "bury them", "paint them", "throw them in the sea"],
    cause: ["What happens when we recycle?", "Less trash goes into the ground.", "More trash goes into the ground.", "Paper turns into glass.", "Bins get smaller."] }),
  P("2", 1, "The Talent Show", "Hugo wanted to do magic tricks in the school talent show. He practiced every night in front of his mirror. On the big night, his hands shook, and he dropped his cards. Everyone was quiet. Hugo took a deep breath, picked up the cards, and tried again. This time the trick worked! The crowd clapped and cheered.", {
    main: ["Hugo keeps trying at the talent show and succeeds", "Hugo buys a magic kit", "Hugo watches a magician", "The talent show is canceled"],
    detail: ["Where did Hugo practice?", "in front of his mirror", "at the park", "at a friend's house", "in the gym"],
    seq: ["Hugo practiced every night.", "Hugo dropped his cards on stage.", "Hugo tried the trick again.", "The crowd clapped and cheered."],
    cause: ["Why did Hugo drop his cards?", "His hands were shaking.", "The cards were wet.", "Someone bumped him.", "The lights went out."],
    char: ["What word best describes Hugo?", "determined", "lazy", "mean", "careless"] }),
  P("2", 0, "Rainbows", "A rainbow can appear when the sun shines while it is raining. Sunlight looks white, but it is really made of many colors. When sunlight passes through raindrops, the drops bend the light and split it into its colors. That is why we see red, orange, yellow, green, blue, and violet in a curved band across the sky. To see a rainbow, stand with the sun behind you.", {
    main: ["how rainbows form", "why rain is wet", "the colors of flowers", "a girl who paints the sky"],
    detail: ["Where should the sun be when you look for a rainbow?", "behind you", "in front of you", "under your feet", "hidden by clouds"],
    cause: ["What splits sunlight into colors?", "raindrops", "clouds", "wind", "the moon"] }),
  P("2", 1, "Ruby's Big Move", "Ruby's family moved to a new city. Ruby missed her old room and her best friend, Jai. On her first day at the new school, she felt lonely at lunch. Then she noticed a girl reading her favorite book. Ruby sat down and said, \"I love that story!\" The girl, Ivy, grinned. They talked until the bell rang. That night, Ruby wrote a letter to Jai about her new friend.", {
    main: ["Ruby moves and makes a new friend", "Ruby writes a book", "Ivy moves away", "Ruby gets lost in the city"],
    detail: ["What was Ivy doing?", "reading a book", "eating soup", "drawing a cat", "playing tag"],
    seq: ["Ruby's family moved to a new city.", "Ruby felt lonely at lunch.", "Ruby talked with Ivy about a book.", "Ruby wrote a letter to Jai."],
    cause: ["Why did Ruby feel lonely?", "She was new and missed her friend.", "She lost her lunch.", "Ivy was mean to her.", "She did not like books."],
    char: ["How does Ruby feel at the end of the day?", "happier", "more lonely", "angry", "scared"] }),

  /* ---------------- Grade 3 */
  P("3", 1, "The Owl Who Couldn't Hoot", "Oona was a young owl who lived in an old oak tree. Every night, the other owls hooted to one another across the forest. When Oona tried, only a tiny squeak came out. The other young owls giggled, and Oona's feathers drooped. One foggy night, a baby rabbit wandered away from its burrow and got lost. The rabbit's mother could not hear the loud owls over the wind, but Oona's high squeak cut right through the fog. The mother rabbit followed the sound and found her baby. After that night, no one giggled at Oona's voice again.", {
    main: ["Oona's unusual voice helps a lost rabbit get found", "Oona learns to hoot loudly", "A rabbit gets lost and finds a new home", "Owls are noisy birds"],
    detail: ["Where did Oona live?", "in an old oak tree", "in a barn", "in a rabbit burrow", "in a cave"],
    infer: ["Why did no one giggle at Oona again?", "They saw that her voice was useful.", "Oona moved to a new forest.", "Oona learned to hoot.", "The owls lost their voices."],
    cause: ["Why could the mother rabbit hear Oona?", "Oona's high squeak cut through the fog.", "Oona flew right next to her.", "The wind stopped blowing.", "The other owls were silent."],
    purpose: ["to entertain with a story about an owl", "to teach how owls hunt", "to convince readers to keep an owl as a pet", "to explain why fog forms"],
    vocab: ["What does **drooped** mean in the story?", "hung down sadly", "flew away", "grew longer", "turned bright"] }),
  P("3", 0, "Why Leaves Change Color", "In summer, most leaves are green. They get their color from chlorophyll, a substance that helps plants make food from sunlight. Leaves also contain yellow and orange colors, but in summer the green hides them. In fall, the days get shorter and cooler. Trees stop making chlorophyll, and the green slowly fades away. Then the hidden yellows and oranges finally show. Some trees also make red colors in the fall. Soon the leaves dry out and drop to the ground.", {
    main: ["why leaves change color in fall", "how to rake leaves", "which trees are tallest", "how sunlight makes rain"],
    detail: ["What helps plants make food from sunlight?", "chlorophyll", "water", "soil", "wind"],
    cause: ["Why do yellow and orange colors show in fall?", "The green chlorophyll fades away.", "Trees paint their leaves.", "The leaves get wet.", "Animals eat the green parts."],
    purpose: ["to inform readers about why leaves change color", "to tell a funny story about a tree", "to persuade readers to plant trees", "to describe a trip to a forest"],
    vocab: ["What does **fades** mean in this text?", "slowly disappears", "grows stronger", "falls down", "makes noise"],
    infer: ["What would most likely happen if a tree kept making chlorophyll all fall?", "Its leaves would stay green longer.", "Its leaves would turn blue.", "Its leaves would fall in summer.", "Its leaves would grow bigger."] }),
  P("3", 1, "The Science Fair", "Theo wanted his volcano to win first prize at the science fair. He spent weeks shaping it from clay and painting it red and brown. On the morning of the fair, he poured in the baking soda and vinegar, but nothing happened. Theo's face went hot. His friend Nia leaned over and pointed out that the bottle inside was clogged with dried paint. Theo cleared it with a pencil and tried again. Red foam bubbled up and spilled down the sides. Theo did not win first prize, but the judges gave him a ribbon for creativity, and he thanked Nia for her help.", {
    main: ["Theo's volcano fails at first, but a friend helps him fix it", "Theo wins first prize", "Nia builds a volcano", "The science fair is canceled"],
    detail: ["What did Theo use to clear the clog?", "a pencil", "a spoon", "his finger", "a straw"],
    infer: ["How did Theo feel when nothing happened?", "embarrassed", "proud", "sleepy", "relaxed"],
    cause: ["Why didn't the volcano work at first?", "The bottle was clogged with dried paint.", "Theo forgot the vinegar.", "The clay was wet.", "Nia broke it."],
    purpose: ["to entertain with a story about a science fair", "to teach readers how to make clay", "to persuade readers to enter contests", "to give facts about real volcanoes"],
    vocab: ["What does **clogged** mean?", "blocked", "broken", "painted", "empty"] }),
  P("3", 0, "Keep Our Park Clean", "Riverside Park is one of the best places in our town. Families picnic there, kids play on the swings, and ducks swim in the pond. Lately, however, the park has been covered with litter. Wrappers blow across the grass, and bottles float in the pond. Litter is ugly, and it can hurt animals that try to eat it. That is why every student should join the park cleanup this Saturday at ten o'clock. Bring gloves and a friend. If we all pitch in, Riverside Park can sparkle again.", {
    main: ["Students should help clean up the park", "Ducks live in the pond", "Picnics are fun", "Riverside Park has new swings"],
    detail: ["When is the cleanup?", "Saturday at ten o'clock", "Sunday at noon", "Friday after school", "every morning"],
    purpose: ["to persuade students to join a park cleanup", "to tell a story about a duck", "to explain how ponds form", "to describe a picnic"],
    cause: ["According to the author, why is litter harmful?", "It can hurt animals that eat it.", "It makes the swings break.", "It makes the pond too deep.", "It makes the grass grow."],
    infer: ["Why does the author say to bring gloves?", "Picking up litter can be dirty work.", "It will be very cold.", "Gloves are a prize.", "The swings are slippery."],
    vocab: ["What does **pitch in** mean?", "help out", "throw a ball", "set up a tent", "complain"] }),
  P("3", 0, "Honeybee Dances", "Honeybees cannot talk, but they can share information. When a worker bee finds a patch of flowers full of nectar, she flies back to the hive and does a special dance. In a round dance, she circles one way and then the other. This tells the other bees that food is close by. In a waggle dance, she wiggles her body while walking in a straight line. The direction of the line shows which way to fly, and the length of the waggle shows how far to go. Scientists spent many years watching bees to figure this out.", {
    main: ["how honeybees use dances to share where food is", "how to keep bees as pets", "a bee who loves to dance", "why flowers make nectar"],
    detail: ["What does a round dance tell the other bees?", "Food is close by.", "Danger is coming.", "It is time to sleep.", "The queen is hungry."],
    infer: ["What can you infer about a bee that does a very long waggle?", "The flowers are far away.", "The flowers are very close.", "The bee is tired.", "There are no flowers."],
    purpose: ["to inform readers about how bees communicate", "to entertain with a story about a bee party", "to persuade readers to plant flowers", "to teach readers to dance"],
    vocab: ["What does **information** mean?", "facts or knowledge", "food", "a kind of flower", "a loud noise"],
    cause: ["Why does a bee do a dance when she returns?", "to tell the other bees where food is", "to keep warm", "to clean her wings", "to scare away birds"] }),
  P("3", 1, "The Borrowed Bike", "Sam borrowed his cousin Rosa's bike to ride to the library. He promised to bring it back by dinner. On the way home, Sam took a shortcut down a gravel path, even though Rosa had warned him the path was rough. Halfway down, the front tire hissed and went flat. Sam had to walk the bike all the way home, and he arrived after dark. He told Rosa what had happened and offered to pay for the repair with his allowance. Rosa was upset at first, but she was glad Sam had told the truth. The next weekend, they fixed the tire together.", {
    main: ["Sam damages a borrowed bike and takes responsibility", "Sam and Rosa ride to the library", "Rosa teaches Sam to ride", "Sam finds a shortcut to school"],
    detail: ["What happened to the front tire?", "It went flat.", "It fell off.", "It was stolen.", "It got wet."],
    infer: ["Why was Rosa glad even though she was upset?", "Sam was honest with her.", "Sam bought her a new bike.", "She did not like the bike.", "Sam came home early."],
    cause: ["Why did the tire go flat?", "Sam rode down a rough gravel path.", "Rosa let the air out.", "The bike was very old.", "Sam rode too slowly."],
    purpose: ["to entertain with a story about honesty", "to teach how to fix tires", "to persuade readers to buy bikes", "to give facts about libraries"],
    vocab: ["What does **warned** mean?", "told about a danger", "laughed at", "forgot", "asked for money"] }),
  P("3", 0, "Animal Disguises", "Many animals have colors or shapes that help them hide. This is called camouflage. A snowshoe hare has brown fur in summer and white fur in winter, so it blends in with the ground in every season. Some insects look exactly like sticks or leaves. When a bird looks for a meal, it may fly right past them. Camouflage can also help hunters. A tiger's stripes make it hard to see in tall grass, so it can sneak up on its prey.", {
    main: ["how camouflage helps animals", "why tigers have stripes only", "a hare who changes color for fun", "how birds find food"],
    detail: ["What color is a snowshoe hare in winter?", "white", "brown", "gray", "black"],
    infer: ["Why would a bird fly past a stick insect?", "It thinks the insect is a stick.", "It is not hungry.", "It is afraid of insects.", "It cannot fly well."],
    cause: ["Why is a tiger hard to see in tall grass?", "Its stripes blend in.", "It is very small.", "It hides underground.", "It only hunts in winter."],
    purpose: ["to inform readers about camouflage", "to tell a story about a tiger", "to persuade readers to visit a zoo", "to explain how to draw animals"],
    vocab: ["What does **blends in** mean?", "looks like what is around it", "stands out", "mixes a drink", "runs away"] }),
  P("3", 1, "The Mystery of the Missing Cookies", "Every Friday, Mom baked oatmeal cookies and left them to cool on the kitchen counter. This Friday, when Eli came in from school, three cookies were missing. Crumbs led across the floor to the back door. Eli checked his little brother's hands, but they were clean. Then he noticed muddy paw prints on the step and heard a crunching sound under the porch. Eli peeked under and saw Biscuit, the family dog, licking his lips. Mom laughed and said it was time to put the cookies higher up.", {
    main: ["Eli solves the mystery of who ate the cookies", "Mom teaches Eli to bake", "Biscuit gets a bath", "Eli's brother hides cookies"],
    detail: ["What kind of cookies did Mom bake?", "oatmeal", "chocolate chip", "peanut butter", "sugar"],
    infer: ["Why did Eli check his little brother's hands?", "He thought his brother might have taken the cookies.", "His brother was hurt.", "He wanted to hold hands.", "His brother had paint on them."],
    cause: ["Why will Mom put the cookies higher up?", "so the dog cannot reach them", "so they cool faster", "so Eli cannot see them", "so they stay soft"],
    purpose: ["to entertain with a mystery story", "to give a cookie recipe", "to persuade readers to get a dog", "to explain how dogs smell food"],
    vocab: ["What does **noticed** mean?", "saw", "cleaned", "baked", "forgot"] }),
  P("3", 0, "Why We Need Sleep", "Sleep is not just a time when your body switches off. While you sleep, your brain sorts through what you learned during the day and stores important memories. Your body repairs muscles and helps you grow. Children your age need about nine to twelve hours of sleep each night. Without enough sleep, it can be harder to pay attention, solve problems, and stay in a good mood. To sleep well, try going to bed at the same time each night and turning off screens an hour before bed.", {
    main: ["why sleep is important and how to sleep well", "how muscles grow", "a girl who stays up late", "why screens are bright"],
    detail: ["How many hours of sleep do children need?", "about nine to twelve", "about four to five", "about two", "about twenty"],
    cause: ["What can happen without enough sleep?", "It is harder to pay attention.", "You grow taller.", "Your memory gets better.", "You feel more cheerful."],
    purpose: ["to inform readers about sleep", "to tell a bedtime story", "to sell a new bed", "to describe a dream"],
    vocab: ["What does **repairs** mean?", "fixes", "breaks", "hides", "counts"],
    infer: ["Why does the author suggest turning off screens before bed?", "to help you fall asleep", "to save the screen", "to make the room brighter", "to finish homework"] }),
  P("3", 1, "The Kite Contest", "Jai and Ella entered the town kite contest as a team. Jai wanted to build a huge dragon kite, but Ella thought a smaller diamond kite would fly better. They argued for a whole afternoon. Finally, they agreed to test both. The dragon kite looked amazing but spun in circles and crashed. The diamond kite climbed steadily into the sky. On contest day, they flew the diamond kite with a dragon tail made from Jai's design. It won the prize for best flight.", {
    main: ["Jai and Ella combine their ideas to win a kite contest", "Jai builds a real dragon", "Ella flies her kite alone", "The town cancels the contest"],
    detail: ["What happened to the dragon kite during the test?", "It spun and crashed.", "It flew the highest.", "It blew away.", "It ripped in half."],
    infer: ["What did Jai and Ella learn?", "Working together can lead to the best idea.", "Big kites are always better.", "Arguing is fun.", "Contests are unfair."],
    cause: ["Why did they test both kites?", "They could not agree on which was better.", "The judges told them to.", "One kite was broken.", "It was raining."],
    purpose: ["to entertain with a story about teamwork", "to give kite-building directions", "to persuade readers to fly kites", "to describe dragons"],
    vocab: ["What does **steadily** mean?", "in a smooth, even way", "very quickly then stopping", "in circles", "sadly"] }),
  P("3", 0, "Volcanoes", "A volcano is an opening in Earth's surface where melted rock, called magma, can escape. Deep underground, it is hot enough to melt rock. When pressure builds up, magma pushes upward. Once it reaches the surface, it is called lava. Lava can be hotter than an oven and glows orange and red. Over many eruptions, cooled lava and ash pile up and form a mountain. Some volcanoes have not erupted in thousands of years, while others erupt often.", {
    main: ["what volcanoes are and how they form", "how ovens work", "a town near a mountain", "why rocks are hard"],
    detail: ["What is magma called when it reaches the surface?", "lava", "ash", "sand", "steam"],
    cause: ["What makes magma push upward?", "pressure building up", "rain falling", "wind blowing", "people digging"],
    purpose: ["to inform readers about volcanoes", "to tell an adventure story", "to persuade people to move", "to explain how to cook"],
    vocab: ["What does **escape** mean?", "get out", "stay still", "freeze", "shrink"],
    infer: ["Why might a volcano mountain grow taller over time?", "More lava and ash pile up after eruptions.", "Trees grow on top.", "Snow falls on it.", "People build on it."] }),

  /* ---------------- Grade 4 */
  P("4", 1, "The Lighthouse Keeper's Daughter", [
    "Marisol lived with her father at the edge of a rocky island, where he kept the lighthouse lit for passing ships. Each evening she climbed the one hundred and twelve steps with him, carrying the oil can and watching him trim the wick. She knew every step by heart, even the cracked one near the top.",
    "One winter night, a fever kept her father in bed just as a storm rolled in. Marisol could hear the waves pounding the rocks. If the lamp stayed dark, any ship nearby would be in danger. She lit a lantern, climbed the tower alone, and remembered each step her father had taught her. With trembling hands, she lit the great lamp. Hours later, a fishing boat limped safely into the harbor, its crew waving toward the tower."], {
    main: ["Marisol keeps the lighthouse lit during a storm when her father is sick", "A fishing boat sinks near the island", "Marisol's father teaches her to fish", "A storm destroys the lighthouse"],
    detail: ["How many steps did the tower have?", "one hundred and twelve", "fifty", "two hundred", "twelve"],
    infer: ["Why was it important that Marisol knew every step by heart?", "She had to climb alone in the dark during the storm.", "She liked counting.", "Her father quizzed her every night.", "The steps were brand new."],
    purpose: ["to entertain with a story about courage", "to explain how lighthouses are built", "to persuade readers to visit islands", "to give facts about storms"],
    vocab: ["What does **limped** mean in the story?", "moved slowly and with difficulty", "raced quickly", "sank", "turned around"],
    theme: ["Being prepared can help you be brave when it matters.", "Storms are never dangerous.", "Never climb stairs alone.", "Fishing is an easy job."] }),
  P("4", 0, "The Water Cycle", [
    "The water you drink today may once have been part of a cloud, an ocean, or even a dinosaur's drink. That is because Earth's water moves in a never-ending loop called the water cycle. The sun heats water in oceans, lakes, and rivers. Some of it evaporates, turning into an invisible gas called water vapor that rises into the air.",
    "High in the sky, the air is cooler. The water vapor cools and condenses into tiny droplets that form clouds. When the droplets join together and become heavy, they fall as precipitation, such as rain, snow, sleet, or hail. The water collects in oceans, lakes, rivers, and underground, and the cycle begins again."], {
    main: ["how water moves through the water cycle", "why dinosaurs drank water", "how to make a cloud in a jar", "the difference between rain and snow"],
    detail: ["What is water called when it becomes an invisible gas?", "water vapor", "precipitation", "hail", "a droplet"],
    infer: ["Why does the author mention a dinosaur's drink?", "to show that water has been reused for a very long time", "to prove dinosaurs lived in clouds", "to explain what dinosaurs ate", "to show that dinosaurs made rain"],
    purpose: ["to inform readers about the water cycle", "to tell a story about a raindrop", "to persuade readers to save water", "to describe a rainy day"],
    vocab: ["What does **condenses** mean in this text?", "changes from a gas into liquid drops", "heats up quickly", "disappears forever", "falls as snow"] }),
  P("4", 0, "Why Every School Should Have a Garden", [
    "Imagine walking out of your classroom and into a garden full of tomatoes, sunflowers, and buzzing bees. Every school should have a garden like this. School gardens turn science lessons into real experiences. Instead of just reading about how plants grow, students can plant seeds, measure stems, and observe insects up close.",
    "Gardens also encourage healthy eating. Students who grow vegetables are often more willing to taste them. In addition, caring for a garden teaches responsibility and teamwork, because plants need attention every day. Some people say gardens cost too much, but many can be started with donated seeds and volunteer help. A school garden is an investment that grows year after year."], {
    main: ["Every school should have a garden", "Tomatoes are easy to grow", "Bees are important insects", "Science is the best subject"],
    detail: ["According to the author, how can gardens be started cheaply?", "with donated seeds and volunteer help", "by buying expensive tools", "by hiring farmers", "by using fake plants"],
    infer: ["Why does the author mention that some people say gardens cost too much?", "to answer an argument against the idea", "to agree that gardens are a bad idea", "to describe the price of tomatoes", "to tell a story"],
    purpose: ["to persuade readers that schools should have gardens", "to entertain with a garden story", "to explain how bees make honey", "to describe one school's lunch"],
    vocab: ["What does **investment** mean in this text?", "something that gives value over time", "a kind of seed", "a waste of money", "a garden tool"] }),
  P("4", 1, "The Clockmaker's Apprentice", [
    "Felix had worked in Master Orla's clock shop for three months, but she still had not let him touch a real clock. He swept floors, sorted gears into tiny drawers, and polished glass faces until they gleamed. Felix grumbled to himself that he would never learn anything.",
    "One afternoon, a customer rushed in with a broken pocket watch. Master Orla was away, and the customer needed it fixed before his train left. Felix opened the watch and saw that a small gear had slipped out of place. Because he had sorted thousands of gears, he knew exactly which drawer held its match. Within minutes, the watch was ticking. When Master Orla returned and heard the story, she smiled and said, \"Now you understand why we began with the drawers.\""], {
    main: ["Felix discovers that his simple chores prepared him to fix a watch", "Master Orla sells her clock shop", "A customer misses his train", "Felix breaks a valuable clock"],
    detail: ["What was wrong with the pocket watch?", "A small gear had slipped out of place.", "The glass was cracked.", "It needed a new strap.", "It had been dropped in water."],
    infer: ["Why had Master Orla made Felix sort gears?", "so he would learn the parts of a clock", "because she wanted a clean shop", "because she did not trust him", "to keep him busy while she slept"],
    purpose: ["to entertain with a story about learning", "to explain how watches work", "to persuade readers to become clockmakers", "to give facts about trains"],
    vocab: ["What does **gleamed** mean?", "shone brightly", "broke apart", "ticked loudly", "turned dark"],
    theme: ["Small tasks can build important skills.", "Customers are always in a hurry.", "Clocks are impossible to fix.", "It is wrong to work in a shop."] }),
  P("4", 0, "Monarch Migration", [
    "Every fall, millions of monarch butterflies leave Canada and the northern United States and fly south to the mountains of central Mexico. Some travel nearly three thousand miles, which is amazing for an insect that weighs less than a paper clip. No single butterfly has ever made the trip before, yet they find the same forests year after year.",
    "Scientists believe monarchs use the position of the sun, along with a kind of internal compass, to stay on course. In Mexico, they cluster on fir trees by the thousands to survive the winter. In spring, they head north again. Along the way, they lay eggs on milkweed plants, and it takes several generations of butterflies to complete the return journey."], {
    main: ["how monarch butterflies migrate", "how to grow milkweed", "why Mexico has mountains", "a butterfly that gets lost"],
    detail: ["Where do monarchs spend the winter?", "in the mountains of central Mexico", "in Canada", "in the ocean", "in caves in Florida"],
    infer: ["What makes the monarchs' journey especially surprising?", "No butterfly has made the trip before, yet they find the way.", "They fly at night only.", "They travel in airplanes.", "They are very heavy."],
    purpose: ["to inform readers about monarch migration", "to entertain with a butterfly adventure", "to persuade readers to catch butterflies", "to compare insects and birds"],
    vocab: ["What does **cluster** mean?", "gather closely together", "fly apart", "lay eggs", "hide underground"] }),
  P("4", 1, "The Tryout", [
    "Grace had dreamed of making the city youth orchestra since she first held a violin. On the day of tryouts, she waited in a hallway full of students tuning their instruments. A boy beside her played a fast, flawless piece, and Grace's stomach tightened. Her own piece was slower and simpler.",
    "When her name was called, Grace walked onstage and began to play. Halfway through, she missed a note. For a moment she froze, but then she remembered her teacher's advice: keep the music moving. She played on, putting all her feeling into the final notes. A week later, a letter arrived. She had not been chosen for first violin, but she had earned a seat in the second section. Grace taped the letter to her wall and practiced even harder."], {
    main: ["Grace makes a mistake at her tryout but keeps going and earns a place", "Grace quits the violin", "A boy wins first violin", "Grace's teacher plays in an orchestra"],
    detail: ["What advice did Grace remember?", "Keep the music moving.", "Play as fast as possible.", "Always choose a hard piece.", "Never look at the judges."],
    infer: ["Why did Grace's stomach tighten?", "She worried her piece was not as impressive.", "She was hungry.", "She had lost her violin.", "She was late."],
    purpose: ["to entertain with a story about perseverance", "to teach how to tune a violin", "to persuade readers to join orchestras", "to give facts about music"],
    vocab: ["What does **flawless** mean?", "without mistakes", "very loud", "full of errors", "short"],
    theme: ["Keep going even when you make a mistake.", "Only the best players matter.", "Music is always easy.", "Never try out for anything."] }),
  P("4", 0, "Inventing the Bicycle", [
    "The bicycle did not appear all at once. Early versions in the 1800s had no pedals at all; riders pushed against the ground with their feet, like a scooter. Later, inventors attached pedals directly to the front wheel. To go faster, some builders made the front wheel enormous, which made these bikes thrilling but dangerous to ride.",
    "The big change came with the chain. By connecting the pedals to the back wheel with a chain, builders could use two wheels of the same size and still travel quickly. Air-filled rubber tires soon followed, making rides much smoother. These improvements turned the bicycle into a safe and popular way to travel, and its basic design has changed surprisingly little since then."], {
    main: ["how the bicycle changed over time", "why scooters are fun", "how to fix a flat tire", "a famous bike race"],
    detail: ["How did riders move the earliest bicycles?", "by pushing against the ground with their feet", "by pedaling", "with a motor", "by pulling a rope"],
    infer: ["Why were bikes with enormous front wheels dangerous?", "Riders sat up high and could fall hard.", "They had no wheels.", "They were too slow.", "They were made of glass."],
    purpose: ["to inform readers about the history of the bicycle", "to persuade readers to ride bikes", "to tell a story about a bike race", "to explain how to build a bike"],
    vocab: ["What does **thrilling** mean?", "very exciting", "boring", "quiet", "cheap"] }),
  P("4", 1, "Crow's Gift", [
    "In a dry summer, the stream through Willow Wood shrank to a trickle. Old Crow, who had spent years hiding acorns, had plenty to eat, but the young animals were hungry. Fox, who was clever but lazy, suggested that Crow share her store with him alone, since he was the smartest animal in the wood.",
    "Crow thought for a while. Then she called all the animals together and offered acorns to anyone who would help dig a deeper pool in the stream bed. Rabbits dug, beavers moved stones, and even the mice carried pebbles. Fox refused to help and went to sleep. By evening, cool water filled the new pool. Everyone ate and drank together, except Fox, who woke up thirsty and alone."], {
    main: ["Crow shares food with animals who work together to make a pool", "Fox tricks Crow out of her acorns", "The stream floods Willow Wood", "Beavers build a house"],
    detail: ["What did Crow ask the animals to do?", "dig a deeper pool in the stream bed", "find more acorns", "chase Fox away", "build nests"],
    infer: ["Why did Crow not give her acorns only to Fox?", "She wanted to help everyone, not just one lazy animal.", "She did not have any acorns.", "Fox was too far away.", "Fox did not like acorns."],
    purpose: ["to entertain and teach a lesson with a fable", "to explain how streams dry up", "to give facts about crows", "to persuade readers to dig pools"],
    vocab: ["What does **trickle** mean?", "a thin, slow flow", "a huge wave", "a deep lake", "a loud splash"],
    theme: ["Those who help others share in the rewards.", "Foxes are always clever.", "Summer is too hot.", "Acorns are the best food."] }),
  P("4", 0, "Life in a Coral Reef", [
    "Coral reefs look like colorful underwater gardens, but corals are actually animals. Each coral is made of tiny creatures called polyps. Polyps build hard outer skeletons, and over hundreds of years, millions of these skeletons pile up to form a reef.",
    "Although reefs cover only a small part of the ocean floor, they are home to about one quarter of all ocean species. Fish hide in their cracks, sea turtles feed on nearby sponges, and shrimp clean the teeth of larger fish. Reefs also protect coastlines by breaking up powerful waves. Today, warming water and pollution threaten many reefs, so scientists are working to protect and even replant them."], {
    main: ["what coral reefs are and why they matter", "how fish swim", "a sea turtle's journey", "why oceans are salty"],
    detail: ["What are corals made of?", "tiny animals called polyps", "plants and seaweed", "rocks and sand", "shells of crabs"],
    infer: ["Why would losing a reef be a problem for a coastline?", "Waves would hit the shore with more force.", "There would be more fish.", "The water would get colder.", "Sand would turn to coral."],
    purpose: ["to inform readers about coral reefs", "to tell a story about a fish", "to persuade readers to eat seafood", "to describe a beach vacation"],
    vocab: ["What does **threaten** mean here?", "put in danger", "protect", "feed", "decorate"] }),
  P("4", 1, "The New Neighbor", [
    "When an older man moved into the house next door, Lucas noticed that he never came outside. The curtains stayed closed, and the lawn grew long and shaggy. Lucas's friends said the man must be grumpy, and they dared each other to ring his doorbell.",
    "One Saturday, Lucas saw the man struggling to carry groceries up his steps with a cane. Lucas hurried over and took the bags. Inside, the house was full of model ships, each one built by hand. The man, Mr. Abara, explained that he had hurt his leg and could not mow or walk far. Lucas offered to mow the lawn, and in return, Mr. Abara taught him to build a model ship. By summer's end, Lucas had a new friend and a tiny sailboat of his own."], {
    main: ["Lucas learns his neighbor is kind, not grumpy, and they become friends", "Lucas builds a real boat", "Mr. Abara moves away", "Lucas's friends ring a doorbell"],
    detail: ["What filled Mr. Abara's house?", "model ships", "cats", "old clocks", "paintings"],
    infer: ["Why did Mr. Abara rarely come outside?", "He had hurt his leg.", "He was grumpy.", "He did not like Lucas.", "He was always traveling."],
    purpose: ["to entertain with a story about friendship", "to explain how to mow a lawn", "to give facts about ships", "to persuade readers to move"],
    vocab: ["What does **struggling** mean?", "having a hard time", "running quickly", "laughing", "sleeping"],
    theme: ["Don't judge people before you know them.", "Never talk to neighbors.", "Lawns should always be short.", "Ships are better than cars."] }),

  /* ---------------- Grade 5 */
  P("5", 1, "The Map in the Attic", [
    "While searching the attic for holiday decorations, Priya found a cracked leather tube tucked behind a trunk. Inside was a hand-drawn map of her neighborhood, dated eighty years earlier. Most of the streets matched, but one detail puzzled her: a small X marked a spot in what was now the community garden, labeled \"Time Capsule.\"",
    "Priya brought the map to the neighborhood association, expecting the adults to dismiss it. Instead, Mrs. Okafor, the oldest member, gasped. She remembered her own grandmother talking about a box buried by schoolchildren long ago. With permission from the city, volunteers carefully dug where the X indicated. Two feet down, their shovels struck a rusted metal box. Inside were letters, drawings, and a class photograph, along with a note asking whoever found it to bury a new capsule for the future. That spring, Priya's class did exactly that."], {
    main: ["Priya's discovery of an old map leads to a time capsule and a new tradition", "Priya decorates for the holidays", "Mrs. Okafor plants a garden", "A city builds a new street"],
    detail: ["Where was the time capsule buried?", "in what was now the community garden", "under Priya's house", "in the school yard", "beside a river"],
    infer: ["Why did Priya expect the adults to dismiss the map?", "She thought they would not take a kid's find seriously.", "The map was fake.", "She had taken it without asking.", "The adults could not read maps."],
    purpose: ["to entertain with a story about a discovery", "to explain how to make maps", "to persuade readers to clean attics", "to give facts about gardens"],
    vocab: ["What does **dismiss** mean?", "treat as unimportant", "celebrate", "copy", "bury"],
    theme: ["Connecting with the past can inspire us to give to the future.", "Attics are dangerous.", "Adults never listen.", "Gardens are better than streets."] }),
  P("5", 0, "The Science of Sound", [
    "Every sound you hear begins with a vibration. When you pluck a guitar string, it moves back and forth very quickly. Those movements push on the air around the string, squeezing and stretching it in waves. The waves travel outward, and when they reach your ear, they make your eardrum vibrate too. Your brain then interprets those vibrations as sound.",
    "Sound needs something to travel through, such as air, water, or a solid. That is why there is no sound in the nearly empty space between planets. Sound actually moves faster through water than through air, and faster still through many solids, like steel. The speed of the vibrations determines pitch: fast vibrations create high-pitched sounds, while slow vibrations create low-pitched ones."], {
    main: ["how sound is made and travels", "how to play guitar", "why space is dark", "how ears get infections"],
    detail: ["What creates high-pitched sounds?", "fast vibrations", "slow vibrations", "no vibrations", "loud music"],
    infer: ["Why couldn't an astronaut hear an explosion in empty space?", "There is no air for sound waves to travel through.", "Explosions are silent.", "Helmets block light.", "Space is too cold."],
    purpose: ["to inform readers about how sound works", "to entertain with a music story", "to persuade readers to learn an instrument", "to describe a concert"],
    vocab: ["What does **interprets** mean?", "figures out the meaning of", "ignores", "makes louder", "stops"] }),
  P("5", 0, "Should Recess Be Longer?", [
    "At many schools, recess lasts only fifteen minutes, barely enough time to get outside and start a game. Our school should extend recess to thirty minutes. Many teachers notice that breaks for active play help students focus better when they return to class. A longer recess would mean fewer wiggles and more learning in the afternoon.",
    "Recess also builds skills that are hard to teach at a desk. On the playground, students invent games, settle disagreements, and include new classmates. Critics argue that a longer recess would take time away from lessons. However, if students learn more efficiently after a real break, the trade is worth it. Fifteen extra minutes outdoors could be the most productive part of the day."], {
    main: ["Recess should be extended to thirty minutes", "Playgrounds need new equipment", "Recess should be removed", "Students should play indoor games"],
    detail: ["How long does the author want recess to be?", "thirty minutes", "fifteen minutes", "one hour", "ten minutes"],
    infer: ["How does the author respond to critics?", "by arguing students learn more efficiently after breaks", "by agreeing that recess should be shorter", "by ignoring them completely", "by saying lessons are unimportant"],
    purpose: ["to persuade readers that recess should be longer", "to tell a story about a game", "to explain how playgrounds are built", "to describe a school day"],
    vocab: ["What does **efficiently** mean?", "without wasting time or effort", "slowly and carefully", "loudly", "by accident"] }),
  P("5", 1, "Storm Watcher", [
    "Ever since a tornado had torn the roof off her family's barn, eleven-year-old Hana had been fascinated by storms. She kept a notebook of cloud shapes, wind speeds, and the colors of the sky before each thunderstorm. Her older cousin Kenji, a meteorologist, sometimes let her look at radar maps on his laptop.",
    "One humid afternoon, Hana noticed the sky turning a strange greenish gray, and the wind suddenly stopped. She checked her notebook: the last time she had seen those signs, a tornado had formed. Hana ran inside and insisted that her family go to the basement, even though no warning had sounded. Her father hesitated, but her steady voice convinced him. Ten minutes later, sirens wailed across the valley. A small tornado passed a mile away, and Hana's family was already safe. Kenji later told her that careful observers save lives."], {
    main: ["Hana uses her careful observations to warn her family before a tornado", "Kenji buys a laptop", "A barn is rebuilt", "Hana's family takes a vacation"],
    detail: ["What color did the sky turn?", "a greenish gray", "bright pink", "deep blue", "golden yellow"],
    infer: ["Why did her father hesitate?", "No official warning had sounded yet.", "He did not have a basement.", "He was asleep.", "He wanted to watch the storm."],
    purpose: ["to entertain with a story about observation and courage", "to explain how radar works", "to persuade readers to become meteorologists", "to list tornado records"],
    vocab: ["What does **fascinated** mean?", "extremely interested", "terrified", "bored", "confused"],
    theme: ["Paying close attention can help you act wisely.", "Storms are fun to watch.", "Adults always know best.", "Never trust a notebook."] }),
  P("5", 0, "The Great Wall of China", [
    "The Great Wall of China is not a single wall but a series of walls built over more than two thousand years. Different rulers added sections to protect their lands from invaders from the north. Early walls were made of packed earth, while later sections, especially those built during the Ming dynasty, used bricks and stone.",
    "All the sections together stretch for thousands of miles across mountains, deserts, and grasslands. Soldiers watched from towers along the wall and used smoke signals or fire to send warnings quickly. A popular myth says the wall can easily be seen from space with the naked eye, but astronauts report that it is very hard to spot because it is narrow and similar in color to the land around it."], {
    main: ["the history and facts of the Great Wall of China", "how astronauts train", "life in the Ming dynasty", "how to build a brick wall"],
    detail: ["How did soldiers send warnings?", "with smoke signals or fire", "with telephones", "by mail", "with drums under the ground"],
    infer: ["Why is the wall hard to see from space?", "It is narrow and blends with the land.", "It is underground.", "It has completely fallen down.", "It is painted blue."],
    purpose: ["to inform readers about the Great Wall", "to tell an adventure story", "to persuade readers to visit China", "to explain how smoke signals work"],
    vocab: ["What does **myth** mean in this text?", "a widely believed idea that is false", "a proven fact", "a kind of wall", "a type of soldier"] }),
  P("5", 1, "The Robot Who Wanted to Paint", [
    "Unit Seven had been built to sort packages in a warehouse, and it did its job perfectly: forty thousand boxes a day, never a mistake. But late at night, when the warehouse was empty, Unit Seven studied the colorful labels on the boxes and wondered what it would be like to create something instead of sorting it.",
    "One night it found a damaged box of paint tubes headed for the recycling bin. Using its gripping claw, Unit Seven smeared colors across a flattened cardboard sheet. The first painting was a mess. So was the tenth. But by the hundredth, the swirls looked like a sunrise over the loading dock. When the manager discovered the paintings, she expected to report a malfunction. Instead, she hung one in the break room. Soon, workers began leaving Unit Seven new brushes, and the robot still sorted forty thousand boxes a day."], {
    main: ["A warehouse robot learns to paint through practice and is encouraged", "A manager fixes a broken robot", "Workers go on strike", "A box of paint is recycled"],
    detail: ["What did Unit Seven paint on?", "a flattened cardboard sheet", "the warehouse wall", "a canvas from a store", "the manager's desk"],
    infer: ["Why did the manager hang the painting instead of reporting a problem?", "She saw value in what the robot created.", "She wanted to sell it.", "She did not notice it was the robot's.", "She was told to by a customer."],
    purpose: ["to entertain with a story about creativity", "to explain how warehouses work", "to persuade readers to buy robots", "to give facts about paint"],
    vocab: ["What does **malfunction** mean?", "a failure to work properly", "a celebration", "a painting", "a delivery"],
    theme: ["With practice, anyone can grow in new ways.", "Robots should only work.", "Paint is too messy.", "Managers are strict."] }),
  P("5", 0, "Tide Pools", [
    "Twice a day, as the tide goes out, the ocean pulls back from rocky shores and leaves behind small pockets of seawater called tide pools. Life in a tide pool is tough. For hours at a time, creatures must survive baking sun, crashing waves, and changes in temperature and saltiness.",
    "The animals that live there have special adaptations. Sea anemones close up like tight fists to hold in water when the tide is low. Barnacles glue themselves to rocks and seal their shells shut. Sea stars cling with hundreds of tiny tube feet so waves cannot wash them away. When you explore a tide pool, look closely but touch gently, and always leave animals where you found them."], {
    main: ["how tide pool animals survive a tough environment", "how to swim in the ocean", "why the tide changes", "a sea star's adventure"],
    detail: ["How do sea stars hold on to rocks?", "with hundreds of tiny tube feet", "with glue", "with sharp claws", "by closing up"],
    infer: ["Why do sea anemones close up at low tide?", "to keep from drying out", "to catch birds", "to sleep", "to swim away"],
    purpose: ["to inform readers about tide pools", "to persuade readers to stay away from beaches", "to tell a story about a barnacle", "to describe a boat trip"],
    vocab: ["What does **adaptations** mean?", "features that help living things survive", "places to swim", "kinds of rocks", "changes in the weather"] }),
  P("5", 1, "Two Kinds of Brave", [
    "Everyone at Lakeview Elementary knew Darius as the boy who would try anything. He jumped off the high dive, ate the spiciest wings at the fair, and once rode his skateboard down Pine Hill without slowing down. His friend Jonah was the opposite: quiet, careful, and more comfortable with a book than a skateboard.",
    "During a class trip to the nature center, a younger student wandered too close to a steep ravine and froze, too scared to move. Darius rushed forward, but the loose dirt slid beneath his sneakers, and he had to scramble back. Jonah, remembering a safety guide he had read, told everyone to stay back while he calmly talked the boy through slow steps toward the path, then ran for a ranger. Later, Darius admitted that he had always thought bravery meant being fearless. Jonah shrugged and said maybe it just meant doing the right thing while you were scared."], {
    main: ["Darius learns that Jonah's calm thinking is also a kind of bravery", "Darius wins a skateboard race", "Jonah gets lost in the woods", "A ranger rescues Darius"],
    detail: ["Where did the class trip go?", "the nature center", "the zoo", "the fair", "the library"],
    infer: ["Why did Darius have to scramble back?", "The loose dirt made it unsafe to rush forward.", "He was afraid of Jonah.", "A ranger stopped him.", "He dropped his skateboard."],
    purpose: ["to entertain with a story about different kinds of courage", "to explain how ravines form", "to persuade readers to visit nature centers", "to give safety statistics"],
    vocab: ["What does **ravine** mean?", "a deep, narrow valley", "a tall tree", "a kind of bird", "a hiking boot"],
    theme: ["Courage can mean thinking clearly, not just acting boldly.", "Books are better than sports.", "Never go on class trips.", "Only fearless people are brave."] }),
  P("5", 0, "The Invention of Braille", [
    "In the early 1800s, a French boy named Louis Braille lost his sight after an accident in his father's workshop. At the school for blind students he later attended, books used large raised letters that were slow to read and expensive to make. Louis wanted a faster way to read and write.",
    "As a teenager, he learned about a military code of raised dots meant for reading in the dark. Louis simplified it into a system using cells of up to six dots, arranged in two columns of three. Each pattern stood for a letter, number, or punctuation mark. Readers could feel a whole cell with one fingertip. Although schools were slow to accept it, Braille's system eventually spread around the world and is still used today."], {
    main: ["how Louis Braille created a reading system for blind people", "how military codes work", "life in France", "how to make books cheaply"],
    detail: ["How many dots can a Braille cell have?", "up to six", "up to ten", "exactly two", "up to twenty"],
    infer: ["Why was Braille's system faster than raised letters?", "A reader could feel a whole cell with one fingertip.", "It used bigger letters.", "It was printed in color.", "It had no punctuation."],
    purpose: ["to inform readers about the invention of Braille", "to tell a made-up adventure", "to persuade readers to learn French", "to describe a workshop"],
    vocab: ["What does **simplified** mean?", "made easier", "made harder", "destroyed", "hid"] }),
  P("5", 1, "The Last Day of Camp", [
    "For four weeks, Wren had counted the days until she could leave Camp Pinecrest. She disliked the mosquitoes, the cold lake, and especially the morning bugle. Her letters home were long lists of complaints.",
    "But on the last night, as the campers gathered around the fire, Wren looked at the faces of her cabin mates and felt an unexpected lump in her throat. She thought about the night they had stayed up whispering ghost stories, the canoe race they had almost won, and the way Talia had shared her flashlight when Wren's batteries died. When the counselor asked each camper to name a favorite memory, Wren found she had too many to choose. The next morning, as the bus pulled away, she was the first to ask whether she could come back next summer."], {
    main: ["Wren realizes she loves camp and her friends on the last day", "Wren wins a canoe race", "Wren's flashlight breaks", "Camp Pinecrest closes"],
    detail: ["Who shared a flashlight with Wren?", "Talia", "the counselor", "her mother", "Wren's brother"],
    infer: ["Why did Wren feel a lump in her throat?", "She was sad to leave her new friends.", "She had a cold.", "The smoke bothered her.", "She was angry at the counselor."],
    purpose: ["to entertain with a story about a change of heart", "to explain how to build a campfire", "to persuade readers to avoid camp", "to give facts about mosquitoes"],
    vocab: ["What does **unexpected** mean?", "surprising", "planned", "painful", "loud"],
    theme: ["Our feelings about an experience can change over time.", "Camp is always fun.", "Mosquitoes are the worst.", "Never write letters."] }),
];

/* =============================================================== poems */
// Original poems. Stanzas separated by "/". rhymes: pairs of end words that rhyme.
const POEMS = [
  { t: "My Cat", b: 1, x: "My cat is fat,|She sits on a mat.|She naps in the sun,|Then wakes up to run.", r: [["fat", "mat"], ["sun", "run"]],
    top: ["a cat", "a hat", "the sun", "a race"] },
  { t: "Rain", b: 1, x: "Drip, drop, rain on the roof,|Tap, tap, soft as a hoof.|Puddles grow big on the street,|I splash them all with my feet.", r: [["roof", "hoof"], ["street", "feet"]],
    top: ["rain", "horses", "shoes", "the sun"] },
  { t: "The Snowman", b: 1, x: "I made a snowman tall and round,|With pebble eyes I found.|The sun came out, and by noon,|He was a puddle, gone too soon.", r: [["round", "found"], ["noon", "soon"]],
    top: ["a snowman that melts", "a trip to the beach", "a lost pebble", "a rainy day"] },
  { t: "Lunch Box", b: 1, x: "I open my lunch and what do I find?|A sandwich my dad made, the very best kind.|A carrot, an apple, a cookie, a plum,|I eat every bite and I pat my full tum.", r: [["find", "kind"], ["plum", "tum"]],
    top: ["a lunch", "a garden", "a bakery", "a school bus"] },
  { t: "Morning Birds", b: 2, x: "The birds wake up before the sun,|They sing to say the day's begun.|A robin chirps, a sparrow trills,|Their music floats across the hills.", r: [["sun", "begun"], ["trills", "hills"]],
    top: ["birds singing in the morning", "a trip to the hills", "a rainy night", "a robin's nest"] },
  { t: "The Wind", b: 2, x: "You cannot see the wind at all,|But you can watch the red leaves fall.|It pushes clouds and makes them race,|And blows my hair across my face.", r: [["all", "fall"], ["race", "face"]],
    top: ["the wind", "a race", "a haircut", "a tree"] },
  { t: "Night Sky", b: 2, x: "The sun has set, the sky is deep,|The world is getting ready to sleep.|The stars come out and start to play,|They twinkle till the break of day./The moon is round and very bright,|It watches over me all night.|I close my eyes and make a wish,|Then dream I'm swimming like a fish.",
    r: [["deep", "sleep"], ["play", "day"], ["bright", "night"], ["wish", "fish"]], top: ["the night sky and dreams", "a fishing trip", "a birthday wish", "a sunny day"] },
  { t: "My Shadow", b: 2, x: "My shadow stretches long at dawn,|It dances on the dewy lawn.|At noon it shrinks beneath my feet,|Then naps beside me on the street.|At evening it grows long and tall,|It climbs right up the garden wall.",
    r: [["dawn", "lawn"], ["feet", "street"], ["tall", "wall"]], top: ["a shadow during the day", "a garden party", "a nap", "a long walk"] },
  { t: "Seeds", b: 3, x: "A seed is small, a seed is round,|It sleeps all winter underground.|Then spring rain tickles it awake,|And up it pushes, make no mistake./A leaf, a stem, a bud, a bloom,|It reaches up and makes some room.|The tiny seed I almost lost|Is now a flower, worth the cost.",
    r: [["round", "underground"], ["awake", "mistake"], ["bloom", "room"], ["lost", "cost"]], top: ["a seed growing into a flower", "winter weather", "a lost toy", "a rainy spring day"] },
  { t: "Thunderstorm", b: 3, x: "Boom! The thunder shakes the ground,|The rain comes down with a drumming sound.|The lightning flashes, quick and bright,|It turns the dark to silver light./The trees bend low, the shutters bang,|The gutters gurgle, the wind chimes clang.|Then all at once the storm is past,|The sun comes peeking out at last.",
    r: [["ground", "sound"], ["bright", "light"], ["bang", "clang"], ["past", "last"]], top: ["a thunderstorm", "a drum band", "a sunny picnic", "a quiet night"] },
  { t: "The Old Oak", b: 4, x: "The old oak stands upon the hill,|Through wind and rain it waits there still.|Its branches stretch like reaching hands|Across the fields and farming lands./It watched a hundred summers fade,|And gave the cows a pool of shade.|When I am grown and far away,|I hope the oak is here to stay.",
    r: [["hill", "still"], ["hands", "lands"], ["fade", "shade"], ["away", "stay"]], top: ["an old tree that lasts through time", "a farm with cows", "a rainy afternoon", "growing up fast"] },
  { t: "Ocean Song", b: 4, x: "The ocean sings by night and noon,|It rises to the pulling moon.|It sweeps the beach and shapes the shore,|Then comes back always, wanting more./It hides the whale, the shell, the seal,|More secrets than the maps reveal.|I stand and listen on the sand,|It sings of every far-off land.",
    r: [["noon", "moon"], ["shore", "more"], ["seal", "reveal"], ["sand", "land"]], top: ["the ocean", "a song about the moon", "a map of the world", "a whale's journey"] },
  { t: "Market Day", b: 3, x: "The market wakes at half past eight,|The farmers pile their tables high.|Red apples, golden pears, and kale,|And honey jars are lined up for sale.", r: [["kale", "sale"]],
    top: ["a farmers' market", "a honey bee", "a breakfast", "a farm animal"] },
  { t: "Bike Ride", b: 3, x: "Down the hill my wheels go spinning,|Past the park, I can't stop grinning.|Bell goes ring and spokes go round,|I am the fastest thing in town!", r: [["spinning", "grinning"]],
    top: ["riding a bike", "a park picnic", "a broken bell", "a town parade"] },
];
const POEM_TERMS = [
  ["stanza", "a group of lines in a poem, like a paragraph in a story"], ["line", "one row of words in a poem"],
  ["rhyme", "words that end with the same sound"], ["rhythm", "the beat you hear when a poem is read aloud"],
  ["repetition", "using the same word or phrase more than once"], ["poet", "the person who writes a poem"],
  ["verse", "writing arranged in lines with a beat"],
];

/* ====================================================== other text banks */
// Figurative language. Every sentence is original.
const FIG = {
  simile: ["The kitten's fur was as soft as a cloud.", "Her smile was as bright as the morning sun.", "The puppy's tail wagged like a windshield wiper.",
    "The lake was as still as a mirror.", "Grandpa's beard is as white as snow.", "After the swim, my hands were as wrinkly as raisins.",
    "The baby's cheeks were as round as apples.", "The fog rolled in like a gray blanket.", "Leo was as quiet as a mouse during the test.",
    "The ice on the pond was as slick as butter."],
  metaphor: ["The classroom was a zoo after the bell rang.", "Grandpa's garden is a rainbow in July.", "The stars were diamonds scattered across the sky.",
    "My bed is a warm nest on cold nights.", "The lake was a sheet of glass at dawn.", "The snowy field was a white blanket.",
    "Ella is a walking dictionary.", "The highway was a parking lot during the storm.", "His backpack is a black hole for lost homework.",
    "The moon was a silver coin in the night sky."],
  personification: ["The wind whispered secrets through the trees.", "The sun smiled down on our picnic.", "The old car coughed and groaned up the hill.",
    "The leaves danced across the sidewalk.", "The flowers nodded their heads in the breeze.", "The thunder grumbled in the distance.",
    "The stairs complained with every step.", "My alarm clock yelled at me this morning.", "The waves reached up to grab my toes.", "The hungry fire gobbled up the logs."],
  onomatopoeia: [["The bacon sizzled in the pan.", "sizzled"], ["Buzz! A bee flew past my ear.", "Buzz"], ["The balloon went pop at the party.", "pop"],
    ["We heard the clock tick all night.", "tick"], ["Splash! Leo jumped into the pool.", "Splash"], ["The dog let out a loud woof.", "woof"],
    ["The car horn went honk.", "honk"], ["Crunch went the dry leaves under my boots.", "Crunch"], ["The door slammed with a bang.", "bang"],
    ["Rain went drip on the window.", "drip"]],
  alliteration: ["Seven silly seals slid down the slide.", "Bella bought big blue balloons.", "Tiny turtles take their time.",
    "Fred's friendly frog found a fly.", "Mighty mice munched on muffins.", "Polly packed purple pencils.", "Clever cats climb crooked cliffs.",
    "Daring ducks dove deep.", "Gary's green goat gobbled grapes.", "Happy hippos hop on hills."],
  idiom: [["It's raining cats and dogs, so grab your umbrella!", "raining cats and dogs", "raining very hard"],
    ["Break a leg in your play tonight!", "break a leg", "good luck"], ["That spelling test was a piece of cake.", "a piece of cake", "very easy"],
    ["I'm feeling under the weather, so I'm staying home.", "under the weather", "feeling sick"], ["I'm tired, so I'm going to hit the hay.", "hit the hay", "go to bed"],
    ["Don't spill the beans about the surprise party!", "spill the beans", "tell a secret"], ["Hold your horses; we are not ready to leave yet.", "hold your horses", "wait and be patient"],
    ["When she won the prize, she was on cloud nine.", "on cloud nine", "very happy"], ["That bike costs an arm and a leg.", "costs an arm and a leg", "costs a lot of money"],
    ["We only eat out once in a blue moon.", "once in a blue moon", "very rarely"], ["Max got cold feet before his speech.", "got cold feet", "became nervous about doing something"],
    ["I have to hit the books tonight before the test.", "hit the books", "study"], ["My brother and I don't see eye to eye on music.", "see eye to eye", "agree"],
    ["Let's get the ball rolling on our project.", "get the ball rolling", "get started"], ["Ben was in hot water for being late.", "in hot water", "in trouble"]],
  hyperbole: ["I'm so hungry I could eat a mountain of pancakes.", "This backpack weighs a ton.", "I've told you a million times to tie your shoes.",
    "The line for the slide was a mile long.", "My little sister talks a hundred miles an hour.", "I have so much homework it will take until next year."],
};
const LITERAL = ["The dog ran across the yard.", "We ate soup for dinner.", "Mia read a book about frogs.", "The bus stopped at the corner.",
  "Dad planted tomatoes in the garden.", "It rained all afternoon.", "The cat slept on the couch.", "Our class went to the museum.",
  "Leo put on his red jacket.", "The store opens at nine o'clock."];
const FIG_CONFLICT = { metaphor: ["idiom", "hyperbole", "personification"], idiom: ["metaphor", "hyperbole"], hyperbole: ["metaphor", "idiom"],
  personification: ["metaphor", "onomatopoeia"], simile: [], onomatopoeia: ["personification"], alliteration: [] };
const ANIMAL_SOUNDS = [["dog", "🐶", "woof"], ["cat", "🐱", "meow"], ["cow", "🐄", "moo"], ["duck", "🦆", "quack"], ["sheep", "🐑", "baa"],
  ["pig", "🐷", "oink"], ["bee", "🐝", "buzz"], ["lion", "🦁", "roar"], ["owl", "🦉", "hoot"], ["snake", "🐍", "hiss"], ["horse", "🐴", "neigh"],
  ["frog", "🐸", "ribbit"], ["mouse", "🐭", "squeak"], ["rooster", "🐓", "cock-a-doodle-doo"]];

const FACTS = ["A spider has eight legs.", "Water freezes when it gets very cold.", "The sun rises in the east.", "Bees make honey.",
  "A week has seven days.", "Frogs can live on land and in water.", "Penguins are birds.", "Plants need water to grow.",
  "The moon moves around the Earth.", "Whales breathe air.", "An octopus has eight arms.", "Cows eat grass.", "Ice is frozen water.",
  "Some trees lose their leaves in the fall.", "Snakes do not have legs.", "Most owls hunt at night.", "Earth has one moon.",
  "A triangle has three sides.", "Birds hatch from eggs.", "Our hearts pump blood through our bodies."];
const OPINIONS = ["Spiders are the scariest animals.", "Pizza is the best food in the world.", "Summer is more fun than winter.",
  "Cats make better pets than dogs.", "Math is the most interesting subject.", "Rainy days are boring.", "Blue is the prettiest color.",
  "Everyone should learn to play the drums.", "Soccer is more exciting than baseball.", "The beach is the nicest place for a vacation.",
  "Carrots taste better raw than cooked.", "Owls are the coolest birds.", "Reading is more fun than watching TV.",
  "Mondays are the worst day of the week.", "Snow makes winter wonderful.", "Penguins are adorable.", "Our school has the best playground.",
  "Strawberry ice cream is too sweet.", "Board games are better than video games.", "Fall is the most beautiful season."];

const FEATURES = {
  book: [["cover", "the front of the book"], ["title", "the name of the book"], ["author", "the person who writes the words"],
    ["illustrator", "the person who draws the pictures"], ["spine", "the edge of the book that holds the pages together"], ["page", "one side of a sheet of paper in a book"]],
  text: [["title", "tells what the whole text is about"], ["heading", "tells what one section is about"], ["caption", "explains a picture or photo"],
    ["glossary", "gives the meanings of important words"], ["index", "lists topics in ABC order with page numbers, at the back"],
    ["table of contents", "lists the chapters and their page numbers, at the front"], ["bold words", "show which words are important"],
    ["diagram", "a drawing with labels that shows the parts of something"], ["map", "shows where places are"],
    ["timeline", "shows events in the order they happened"], ["chart", "organizes facts or numbers in rows and columns"]],
};
const PURPOSE_BANK = [
  ["a funny story about a dog who learns to skateboard", "entertain"], ["a page of facts about how sharks breathe", "inform"],
  ["a poster that says, \"Vote for Ana! She will make recess more fun!\"", "persuade"], ["a book that explains how volcanoes form", "inform"],
  ["a letter asking the principal to add a reading corner", "persuade"], ["a comic strip about a cat who wants to be a pilot", "entertain"],
  ["a news article about the new town library", "inform"], ["an ad saying that Sparkle toothpaste is the best one to buy", "persuade"],
  ["a poem about a silly snowman", "entertain"], ["a guide that lists the planets in order from the sun", "inform"],
  ["a speech telling classmates why they should recycle", "persuade"], ["a fairy tale about a dragon who is afraid of mice", "entertain"],
  ["a sign that says, \"Come to our bake sale. Every treat helps the animal shelter!\"", "persuade"], ["a chart showing how tall different trees grow", "inform"],
  ["a mystery story about a missing birthday cake", "entertain"], ["a report about how butterflies grow", "inform"],
  ["a flyer that says, \"Join the chess club. It will make you a better thinker!\"", "persuade"], ["a play about two friends lost in a maze", "entertain"],
];
const PURPOSE_LABEL = { entertain: "to entertain", inform: "to inform", persuade: "to persuade" };

// Genres that overlap (a fairy tale is also fantasy; a biography is also informational), so never offer one as a wrong answer for the other.
const GENRE_CONFLICT = { "fairy tale": ["fantasy"], fantasy: ["fairy tale", "fable", "science fiction"], fable: ["fantasy"], mystery: ["realistic fiction"], "realistic fiction": ["mystery"],
  biography: ["informational text"], autobiography: ["informational text"], "informational text": ["biography", "autobiography"], "science fiction": ["fantasy"] };
const GENRES = [
  ["A princess, a magic mirror, and a talking frog meet in a faraway kingdom. It begins with \"Once upon a time.\"", "fairy tale"],
  ["A boastful rabbit loses a race to a patient snail, and the story ends with a lesson about bragging.", "fable"],
  ["Short lines are grouped into stanzas, and many of the line endings rhyme.", "poem"],
  ["A true story about the life of a famous scientist, written by someone else.", "biography"],
  ["A famous athlete tells the true story of her own life, using the word \"I.\"", "autobiography"],
  ["Facts, photos, and diagrams explain how the human heart works.", "informational text"],
  ["Two friends try out for the school soccer team. The story is made up, but it could really happen.", "realistic fiction"],
  ["A girl finds a door in a tree that leads to a land of flying horses and magic spells.", "fantasy"],
  ["In the year 3000, a robot and a boy travel to a space station near Mars.", "science fiction"],
  ["A detective follows clues to find out who took the museum's golden statue.", "mystery"],
  ["The story is written for actors, with characters' names, lines to say, and stage directions.", "play"],
  ["A greedy fox tries to trick a crow, and in the end the lesson is to think before you trust flattery.", "fable"],
  ["A boy discovers he can talk to dragons and must save his village from an evil wizard.", "fantasy"],
  ["A family moves to a new town, and the oldest daughter worries about making friends.", "realistic fiction"],
  ["A clever girl outsmarts a giant with the help of a magic bean and a fairy godmother.", "fairy tale"],
  ["Astronauts from Earth discover a planet where plants can think.", "science fiction"],
  ["Someone keeps leaving strange notes in the library, and three students set out to solve the puzzle.", "mystery"],
  ["A writer describes the true story of how a president grew up on a farm.", "biography"],
  ["A book with headings, a glossary, and an index teaches readers about volcanoes.", "informational text"],
];

const PARAS = [
  { t: "Dogs make loyal and helpful pets.", d: ["Many dogs greet their owners at the door every day.", "Some dogs are trained to guide people who cannot see.", "A dog will often bark to warn its family about strangers."],
    o: ["Goldfish need clean water in their tanks.", "My aunt planted tomatoes last summer.", "The library opens at nine o'clock."] },
  { t: "Winter is a great season for outdoor fun.", d: ["You can build a snowman in the yard.", "Sledding down a hill is fast and exciting.", "Skating on a frozen pond is lots of fun."],
    o: ["Summer vacation lasts about ten weeks.", "Apples are ready to pick in the fall.", "My brother likes to play video games."] },
  { t: "Our class had an amazing field trip to the farm.", d: ["We fed carrots to the goats.", "The farmer let us collect eggs from the hens.", "We rode on a wagon pulled by a tractor."],
    o: ["The city has many tall buildings.", "I lost my mitten last winter.", "Sharks live in the ocean."] },
  { t: "Plants need several things to grow well.", d: ["Plants need sunlight to make their food.", "Roots take in water from the soil.", "Leaves take in air."],
    o: ["Some people keep turtles as pets.", "Basketball is played with a round ball.", "My favorite color is green."] },
  { t: "Brushing your teeth keeps them healthy.", d: ["Brushing removes bits of food stuck between teeth.", "Toothpaste helps protect teeth from cavities.", "Dentists say to brush twice a day."],
    o: ["Some birds can fly very far.", "My dad drives a blue truck.", "Pizza is often cut into slices."] },
  { t: "Libraries offer much more than books.", d: ["Many libraries lend movies and music.", "Some libraries have free computer classes.", "Story time is a popular event for young kids."],
    o: ["Mountains can be covered in snow.", "Bananas grow in warm places.", "Our car needs new tires."] },
  { t: "Owls are skilled night hunters.", d: ["Owls have large eyes that see well in the dark.", "Their soft feathers let them fly almost silently.", "Owls can hear tiny sounds from far away."],
    o: ["Robins build nests in the spring.", "My cousin is learning to swim.", "Pencils are made of wood and graphite."] },
  { t: "Being a good friend takes effort.", d: ["Good friends listen when you need to talk.", "They share and take turns.", "A good friend says sorry after a mistake."],
    o: ["The ocean is very salty.", "Trains run on metal tracks.", "Some cookies have raisins."] },
  { t: "Recycling helps our planet in many ways.", d: ["Recycling saves trees that would be cut down for paper.", "It keeps trash out of landfills.", "Making new cans from old ones uses less energy."],
    o: ["Penguins slide on their bellies.", "My sister's birthday is in May.", "Soccer players wear shin guards."] },
  { t: "Bicycles are a smart way to get around town.", d: ["Riding a bike is good exercise.", "Bikes do not burn gas.", "You can park a bike almost anywhere."],
    o: ["Elephants have long trunks.", "My grandma knits warm scarves.", "Clouds are made of tiny water drops."] },
  { t: "Thunderstorms can be dangerous.", d: ["Lightning can strike tall trees and buildings.", "Heavy rain can cause flooding.", "Strong winds can knock down power lines."],
    o: ["Rainbows are made of many colors.", "Kittens drink milk from their mothers.", "Our school play is on Friday."] },
  { t: "Camping teaches useful outdoor skills.", d: ["Campers learn how to set up a tent.", "They practice building a safe campfire.", "Reading a trail map is an important camping skill."],
    o: ["Some people collect stamps.", "The mall has a new shoe store.", "Hamsters run on wheels."] },
  { t: "The school garden needs volunteers this spring.", d: ["Someone must water the seedlings each morning.", "The weeds have to be pulled every week.", "Helpers are needed to build new planter boxes."],
    o: ["Winter coats keep us warm.", "Last year's science fair had a volcano.", "Dolphins are very smart animals."] },
  { t: "Honeybees are important to farmers.", d: ["Bees carry pollen from flower to flower.", "Many fruits need bees in order to grow.", "Farmers sometimes rent hives to help their crops."],
    o: ["Snakes shed their skin.", "My uncle plays the trumpet.", "The moon looks different each night."] },
  { t: "Learning to cook is a valuable skill.", d: ["Cooks can make healthy meals for themselves.", "Measuring ingredients is good math practice.", "Cooking for others is a kind way to share."],
    o: ["Our town has two parks.", "Giraffes are the tallest land animals.", "Rain boots come in many colors."] },
  { t: "The desert is home to many clever animals.", d: ["Camels can go a long time without drinking.", "Some lizards stay underground during the hottest hours.", "Desert foxes have big ears that help them cool off."],
    o: ["Polar bears hunt on the sea ice.", "My favorite sport is hockey.", "Libraries have quiet reading rooms."] },
  { t: "Our town's new playground is a hit with kids.", d: ["It has a giant climbing net.", "There are three slides of different heights.", "A splash pad keeps kids cool in summer."],
    o: ["Grocery stores sell fruit.", "Many birds fly south in winter.", "The museum has dinosaur bones."] },
  { t: "Reading every day has many benefits.", d: ["Readers learn new words.", "Books let you explore places you have never been.", "Reading before bed can help you relax."],
    o: ["Basketball hoops are ten feet high.", "Some frogs are poisonous.", "My dad works at a bakery."] },
];

const PROCS = [
  { t: "Brushing your teeth", s: [["Put toothpaste on your brush.", "🪥"], ["Brush all your teeth.", "😁"], ["Spit and rinse your mouth.", "💧"], ["Put your brush away.", "🧼"]] },
  { t: "Planting a seed", s: [["Fill a pot with soil.", "🪴"], ["Push a seed into the soil.", "🌱"], ["Water the soil.", "💧"], ["Watch a sprout pop up.", "🌿"]] },
  { t: "Making a sandwich", s: [["Take out two slices of bread.", "🍞"], ["Spread jam on one slice.", "🍓"], ["Put the slices together.", "🥪"], ["Eat your sandwich.", "😋"]] },
  { t: "Washing your hands", s: [["Turn on the water.", "🚰"], ["Rub soap on your hands.", "🧼"], ["Rinse off the soap.", "💧"], ["Dry your hands with a towel.", "🙌"]] },
  { t: "Getting ready for bed", s: [["Take a warm bath.", "🛁"], ["Put on your pajamas.", "👕"], ["Read a bedtime story.", "📖"], ["Turn off the light.", "💡"]] },
  { t: "Making lemonade", s: [["Squeeze the lemons.", "🍋"], ["Pour the juice into a pitcher.", "🫗"], ["Stir in water and sugar.", "🥄"], ["Add ice and serve.", "🧊"]] },
  { t: "Mailing a letter", s: [["Write the letter.", "✏️"], ["Fold it into an envelope.", "✉️"], ["Put a stamp on the envelope.", "📮"], ["Drop it in the mailbox.", "📬"]] },
  { t: "Building a snowman", s: [["Roll a big snowball for the bottom.", "⚪"], ["Roll a middle snowball and stack it.", "⛄"], ["Add a small head on top.", "☃️"], ["Give it a carrot nose.", "🥕"]] },
  { t: "Putting on a winter coat", s: [["Take your coat off the hook.", "🪝"], ["Push your arms into the sleeves.", "💪"], ["Zip up the coat.", "🧥"], ["Put on your mittens.", "🧤"]] },
  { t: "Baking muffins", s: [["Mix the batter in a bowl.", "🥣"], ["Pour the batter into the muffin pan.", "🧁"], ["Bake the muffins in the oven.", "🔥"], ["Let them cool before eating.", "😋"]] },
  { t: "Giving a puppy a bath", s: [["Fill a tub with warm water.", "🚰"], ["Put the puppy in the tub.", "🐕"], ["Wash the puppy with dog shampoo.", "🧼"], ["Dry the puppy with a towel.", "🧺"]] },
  { t: "Painting a picture", s: [["Put on a smock.", "👕"], ["Sketch your picture with a pencil.", "✏️"], ["Paint the picture with colors.", "🎨"], ["Let the paint dry.", "⏳"]] },
];
const LINK_FIRST = ["First", "To start"], LINK_LAST = ["Finally", "Last"];

// Story element template parts (characters with pronouns, settings, problem/solution pairs).
const ST_CHARS = [["Pip the puppy", "he"], ["a little fox named Fern", "she"], ["Captain Zed the robot", "he"], ["a brave mouse named Mimi", "she"],
  ["a curious owl named Olly", "he"], ["Princess Juno", "she"], ["a young dragon named Ember", "she"], ["Farmer Joe", "he"], ["a tiny ant named Andy", "he"],
  ["a turtle named Tilly", "she"]];
const ST_SETS = ["a snowy forest", "a busy city", "a sandy beach", "a quiet farm", "a spaceship far from Earth", "an old castle", "the school playground",
  "a rainy jungle", "a tall mountain", "an underwater cave"];
const ST_PROBS = [["lost a favorite red ball", "asked friends to help search and found it under a bush"], ["could not find the way home", "followed the stars until home came into view"],
  ["was too small to reach the shiny apples", "stood on a friend's back to pick them"], ["broke a jar of paint", "cleaned up the mess and said sorry"],
  ["forgot to bring lunch", "shared a snack with a new friend"], ["was afraid of the dark", "carried a little lantern and felt brave"],
  ["got stuck in the mud", "grabbed a long branch and pulled free"], ["had a kite that would not fly", "waited for a windy day and tried again"]];

const REF_TASKS = [
  ["find out what the word **enormous** means", "dictionary"], ["check how to spell **necessary**", "dictionary"], ["find another word for **happy**", "thesaurus"],
  ["find a word that means almost the same as **cold**", "thesaurus"], ["find a map of Canada", "atlas"], ["see which countries border Mexico", "atlas"],
  ["learn about how volcanoes form", "encyclopedia"], ["read about the life of whales", "encyclopedia"], ["find out what happened in your town yesterday", "newspaper"],
  ["find the score of last night's game", "newspaper"], ["find out how to say a word and how many syllables it has", "dictionary"],
  ["find the capital of Japan on a map", "atlas"], ["find a more exciting word than **said**", "thesaurus"], ["learn about the history of airplanes", "encyclopedia"],
];
const REF_DESC = { dictionary: "word meanings, spellings and how to say words", thesaurus: "synonyms (words with similar meanings)", atlas: "maps",
  encyclopedia: "facts about many topics", newspaper: "recent news and events" };
const KEYWORD_TASKS = [
  ["You want to know what pandas eat.", "panda diet", ["black and white", "zoo tickets", "bamboo forest weather"]],
  ["You want to learn how tall giraffes grow.", "giraffe height", ["giraffe toys", "African sunsets", "tall buildings"]],
  ["You want to find out when the first moon landing happened.", "first moon landing date", ["moon cheese", "space movies", "night sky"]],
  ["You want to learn how to care for a pet hamster.", "hamster care", ["hamster cartoons", "pet store hours", "funny animal videos"]],
  ["You want to know why the ocean is salty.", "why ocean salty", ["ocean vacation", "salt shaker", "blue water pictures"]],
  ["You want to know how many legs an insect has.", "insect legs number", ["bug spray", "insect costumes", "garden flowers"]],
];
const RELIABLE = [
  ["Which source is most likely to give correct facts about sharks?", "a book written by an ocean scientist", ["a cartoon about a talking shark", "a friend's guess", "a funny shark meme"]],
  ["Where would you find the most trustworthy weather forecast?", "a national weather service website", ["a joke book", "a stranger's comment online", "an old calendar"]],
  ["Which source would best tell you how a president grew up?", "a biography based on letters and records", ["a made-up comic", "a movie trailer", "a toy box"]],
  ["Which is a primary source about life during a long-ago war?", "a soldier's diary from that war", ["a textbook written last year", "an encyclopedia entry", "a cartoon"]],
  ["Which is a secondary source about the first airplane flight?", "a book written later about the flight", ["the pilot's own notes", "a photo taken that day", "a telegram sent that day"]],
];

const CONJ_PAIRS = [
  ["but", "I wanted to play outside", "it started to rain"], ["but", "The puppy is small", "it barks very loudly"], ["but", "Ben likes apples", "he does not like pears"],
  ["but", "The hill was steep", "we made it to the top"], ["but", "Maya studied hard", "she still felt nervous"], ["but", "The cake looked burnt", "it tasted delicious"],
  ["so", "It was cold outside", "I wore my warm hat"], ["so", "The baby was tired", "she took a nap"], ["so", "We missed the bus", "Dad drove us to school"],
  ["so", "The plant needed water", "Leo watered it"], ["so", "The library was closed", "we went to the park instead"], ["so", "It was my turn", "I rolled the dice"],
  ["because", "I wore my raincoat", "it was raining"], ["because", "The flowers wilted", "nobody watered them"], ["because", "Sam was hungry", "he skipped breakfast"],
  ["because", "We stayed inside", "a storm was coming"], ["because", "Ivy laughed", "the joke was funny"], ["because", "The road was closed", "a tree had fallen"],
  ["or", "We can paint pictures", "we can build with blocks"], ["or", "You can have milk", "you can have juice"],
  ["or", "Should we walk to school", "should we ride our bikes"], ["or", "We could visit the zoo", "we could go to the museum"],
];
const SUB_PAIRS = [ // although-type contrast for grade 5
  ["Although", "it was raining", "we still played soccer"], ["Although", "the test was hard", "Nia finished every question"], ["Although", "the dog is old", "he loves to run"],
  ["Although", "I was tired", "I stayed up to see the stars"], ["Since", "it was sunny", "we ate lunch outside"], ["Since", "the store was closed", "we came home early"], ["Until", "the bell rings", "please stay in your seats"],
  ["Until", "the paint dries", "do not touch the wall"]];
const SUB_REL = { Although: "even though one thing is true, something surprising also happens", Since: "one thing is the reason for another", Until: "one thing lasts up to the time another thing happens" };

const COMMANDS = ["Please close the door", "Wash your hands before lunch", "Put your shoes by the door", "Hold the rail on the stairs",
  "Feed the fish one pinch of food", "Turn off the light", "Hand me the blue crayon", "Write your name at the top", "Line up at the door",
  "Pick up your toys", "Please pass the salt", "Open your book to page ten", "Take out a pencil", "Sit down on the rug", "Stir the soup slowly"];
const EXCL = [["huge", "rainbow"], ["tiny", "kitten"], ["beautiful", "sunset"], ["loud", "storm"], ["delicious", "cake"], ["tall", "giraffe"], ["giant", "wave"], ["funny", "joke"]];
const PREDS = [["run to the bus stop", "ran to the bus stop"], ["eat a big sandwich", "ate a big sandwich"], ["find a shiny coin", "found a shiny coin"],
  ["splash in the puddle", "splashed in the puddle"], ["laugh at the joke", "laughed at the joke"], ["paint a picture of the sea", "painted a picture of the sea"],
  ["climb the old oak tree", "climbed the old oak tree"], ["fall asleep on the couch", "fell asleep on the couch"], ["chase the ball across the yard", "chased the ball across the yard"],
  ["build a fort with blankets", "built a fort with blankets"], ["plant beans in the garden", "planted beans in the garden"], ["read a book about sharks", "read a book about sharks"]];
const SNP = ["The puppy", "My little brother", "Our teacher", "The tall girl", "Grandpa", "The class", "A small bird", "My best friend", "The farmer", "Aunt Rosa"];
const DEP = ["When", "Because", "After", "If", "Before", "While"];


/* ====================================================== derived word sets */
const ALL_WORDS_LIST = uniq([
  ...Object.keys(SYL), ...CVC, ...SIGHT.g1, ...SIGHT.g2, ...SIGHT.g3, ...SIGHT.k, ...COMPOUNDS.map((c) => c.replace("+", "")), ...NONCOMP,
  ...Object.values(PLURAL_BANK).flat(), ...Object.values(ING_BANK).flat(), ...CWORDS.map((x) => x.w), ...Object.values(FAMILIES).flat(),
  ...Object.values(BEGIN).flat(), ...SHORT_W, ...LONG_W, ...SILENT_E.flat(), ...Object.keys(PIC), ...VERBS.map((v) => v[0]),
  ...Object.values(VTEAM).flatMap((s) => Object.values(s.words).flat()), ...Object.values(DG).flatMap((s) => Object.values(s.sets).flat()),
].map((w) => w.toLowerCase())).filter((w) => /^[a-z]+$/.test(w));
const ALL_WORDS = new Set(ALL_WORDS_LIST);
const DICT = ALL_WORDS_LIST.filter((w) => w.length >= 3 && w.length <= 10).sort((a, b) => a.localeCompare(b));

function misspell(r, w, level) {
  const out = [];
  for (let i = 1; i < w.length; i++) {
    if (!isVowel(w[i]) && w[i] !== w[i - 1]) out.push({ v: w.slice(0, i) + w[i] + w.slice(i), k: 1 });  // doubled letter
    out.push({ v: w.slice(0, i) + w.slice(i + 1), k: 0 });                                             // dropped letter
    if (i < w.length - 1 && w[i] !== w[i + 1]) out.push({ v: w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2), k: 1 }); // swapped
    if (isVowel(w[i])) for (const v of "aeiou") if (v !== w[i]) out.push({ v: w.slice(0, i) + v + w.slice(i + 1), k: 0 });
  }
  if (w.endsWith("e")) out.push({ v: w.slice(0, -1), k: 1 }); else out.push({ v: w + "e", k: 1 });
  const ok = uniq(out.filter((o) => o.v !== w && o.v.length >= 2 && !ALL_WORDS.has(o.v)).map((o) => JSON.stringify(o))).map((s) => JSON.parse(s));
  const seen = new Set();
  const list = (level >= 3 ? ranked(r, ok, (o) => o.k === 1) : r.shuffle(ok)).map((o) => o.v).filter((v) => (seen.has(v) ? false : (seen.add(v), true)));
  return list;
}
function passageText(p) { return p.x.map((para) => `> ${para}`).join("\n\n"); }

/* =========================================================== generators */
export const GENERATORS = {
  /* ----------------------------------------------------------- letters */
  "ee.letter": {
    lesson: `# Capital and small letters
Every letter has two shapes: a **capital** (big) letter and a **small** (lowercase) letter. The two shapes are partners and make the same sound.

Some partners look alike, like **C** and **c** or **S** and **s**. Others look very different, like **A** and **a** or **G** and **g**.

Watch out for letters that look like twins! **b**, **d**, **p** and **q** are the same shape turned around. Look at which way the circle faces and whether the stick goes up or down.

Example: the partner of **B** is **b**. Both start with a tall line.`,
    gen(r, level, p) {
      const mode = p.mode || "u2l";
      const t = r.pick(ABC), T = t.toUpperCase();
      const up = mode === "find-upper" || mode === "l2u" || mode === "hear";
      const ans = up ? T : t;
      const conf = (up ? CONF_UP[T] : CONF_LO[t]).split("");
      const rand = r.shuffle(ABC.filter((x) => x !== t)).map((x) => (up ? x.toUpperCase() : x));
      const wrongs = level >= 3 ? [...r.shuffle(conf), ...rand] : rand;
      const q = { "find-upper": `Find the capital letter ${B(T)}.`, "find-lower": `Find the small letter ${B(t)}.`,
        u2l: `Which small letter is the partner of the capital letter ${B(T)}?`, l2u: `Which capital letter is the partner of the small letter ${B(t)}?`,
        hear: `Listen: ${SAY("the letter " + T)} Which letter do you hear?` }[mode];
      return mc(r, { q, correct: ans, wrongs, n: nOpt(level, p),
        hints: ["Look closely at the shape of each letter.", level >= 3 ? `Careful: some letters here look a lot like ${B(ans)}.` : `Say the letter's name out loud.`,
          `${B(T)} and ${B(t)} are partners.`],
        steps: [`The capital letter ${B(T)} and the small letter ${B(t)} are partners: they are the same letter.`, `So the answer is ${B(ans)}.`],
        data: { mode, letter: t } });
    },
  },
  "ee.alphabet": {
    lesson: `# The alphabet in order
The alphabet has 26 letters, and they always come in the same order: a b c d e f g h i j k l m n o p q r s t u v w x y z.

The letter **after** another one comes next when you sing or say the alphabet. The letter **before** comes just in front of it.

Example: say "k, l, m". The letter after **l** is **m**, and the letter before **l** is **k**. The letter **between** k and m is l.`,
    gen(r, level, p) {
      const modes = level <= 1 ? ["after"] : level === 2 ? ["after", "before"] : ["after", "before", "between"];
      const allowed = p.modes ? modes.filter((m) => p.modes.includes(m)) : modes;
      const mode = r.pick(allowed.length ? allowed : [p.modes[0]]);
      const hi = level <= 2 ? 12 : 25;
      let i, q, a = null, b = null;
      if (mode === "after") { const k = r.int(0, hi - 1); a = ABC[k]; i = k + 1; q = `Which letter comes right **after** ${B(a)}?`; }
      else if (mode === "before") { const k = r.int(1, hi); a = ABC[k]; i = k - 1; q = `Which letter comes right **before** ${B(a)}?`; }
      else { const k = r.int(0, hi - 2); a = ABC[k]; b = ABC[k + 2]; i = k + 1; q = `Which letter comes **between** ${B(a)} and ${B(b)}?`; }
      const near = [i - 2, i + 2, i - 1, i + 1, i + 3, i - 3].filter((x) => x >= 0 && x < 26 && x !== i).map((x) => ABC[x]);
      const wrongs = [...r.shuffle(near), ...r.shuffle(ABC.slice())];
      return mc(r, { q, correct: ABC[i], wrongs, n: nOpt(level, p),
        hints: ["Sing or say the alphabet slowly.", a ? `Find ${B(a)} in the alphabet and look ${mode === "before" ? "just in front of it" : "just after it"}.` : ""].filter(Boolean),
        steps: [`In ABC order: ${ABC.slice(Math.max(0, i - 2), Math.min(26, i + 3)).join(", ")}.`, `So the answer is ${B(ABC[i])}.`],
        data: { mode, a, b } });
    },
  },
  "ee.abc": {
    lesson: `# ABC order
To put words in **ABC order** (alphabetical order), look at the **first letter** of each word. Whichever first letter comes earlier in the alphabet goes first.

If two words start with the **same letter**, look at the **second letter**. If those match too, look at the third letter, and so on.

Example: **cat, apple, bed** → **apple, bed, cat** (a, b, c).

Example: **sun, sad, see** all start with s, so look at the second letters a, e, u → **sad, see, sun**.`,
    gen(r, level, p) {
      const n = young(p) ? L(level, [3, 3, 4, 4, 4]) : L(level, [3, 4, 4, 5, 6]);
      let items;
      if (p.unit === "letter") {
        const start = level <= 2 ? r.int(0, 26 - 8) : r.int(0, 26 - 6);
        const span = level <= 2 ? 26 : 6 + level;
        items = r.sample(ABC.slice(level <= 2 ? 0 : start, level <= 2 ? 26 : Math.min(26, start + span)), n);
        if (young(p)) items = items.map((x) => x.toUpperCase());
      } else {
        const depth = Math.min(p.depth || 1, level <= 2 ? 1 : level <= 4 ? 2 : 3);
        const pool = DICT.filter((w) => w.length <= 8);
        const pick = [];
        if (depth >= 2) {
          const plen = depth === 2 ? 1 : 2;
          const groups = {};
          for (const w of pool) (groups[w.slice(0, plen)] = groups[w.slice(0, plen)] || []).push(w);
          const keys = Object.keys(groups).filter((k) => groups[k].length >= 3);
          const g = groups[r.pick(keys)];
          pick.push(...r.sample(g, Math.min(n >= 5 ? 3 : 2, n)));
        }
        const usedFirst = new Set(pick.map((w) => w[0]));
        for (const w of r.shuffle(pool.slice())) {
          if (pick.length >= n) break;
          if (!usedFirst.has(w[0])) { usedFirst.add(w[0]); pick.push(w); }
        }
        items = pick;
      }
      const sorted = items.slice().sort((x, y) => x.localeCompare(y));
      return ordered(r, { q: p.unit === "letter" ? "Put these letters in ABC order." : "Put these words in ABC order.", items: sorted,
        hints: [p.unit === "letter" ? "Sing the alphabet and listen for each letter." : "Look at the first letter of each word.",
          p.unit === "letter" ? `The first one is the letter that comes earliest in the alphabet.` : "If two words start with the same letter, compare the next letter."],
        steps: [`In ABC order: ${sorted.join(", ")}.`], data: { unit: p.unit || "word" } });
    },
  },
  "ee.dictionary": {
    lesson: `# Using a dictionary
A dictionary lists words in **ABC order**, so you can find any word quickly.

At the top of each dictionary page are two **guide words**. The first guide word is the first word on the page, and the second guide word is the last word on the page. Every other word on that page comes **between** them in ABC order.

Example: on a page with guide words **cake** and **cow**, you would find **cat** (c-a-t comes after c-a-k) but not **dog** (d comes after c).`,
    gen(r, level, p) {
      const mode = p.mode === "first" || (p.mode === "mix" && r.chance(0.4)) ? "first" : "guide";
      if (mode === "first") {
        const n = L(level, [3, 3, 4, 4, 5]);
        let ws;
        if (level >= 3) {
          const L1 = r.pick(ABC.filter((c) => DICT.filter((w) => w[0] === c).length >= n));
          ws = r.sample(DICT.filter((w) => w[0] === L1), n);
        } else ws = r.sample(DICT, n);
        const sorted = ws.slice().sort((a, b) => a.localeCompare(b));
        return mc(r, { q: "Which word would come **first** in a dictionary?", correct: sorted[0], wrongs: sorted.slice(1), n,
          hints: ["Dictionaries are in ABC order.", "Compare first letters, then second letters if they match."],
          steps: [`In ABC order: ${sorted.join(", ")}.`, `So ${B(sorted[0])} comes first.`], data: { mode, words: ws } });
      }
      const span = L(level, [80, 50, 30, 16, 8]);
      const i = r.int(10, DICT.length - span - 12), j = i + span;
      const g1 = DICT[i], g2 = DICT[j];
      const correct = DICT[r.int(i + 1, j - 1)];
      const outside = [...DICT.slice(0, i), ...DICT.slice(j + 1)];
      const near = [...DICT.slice(Math.max(0, i - 6), i), ...DICT.slice(j + 1, j + 7)];
      const wrongs = level >= 3 ? [...r.shuffle(near), ...r.shuffle(outside.slice())] : r.shuffle(outside.slice());
      return mc(r, { q: `A dictionary page has the guide words ${B(g1)} and ${B(g2)}. Which word would you find on that page?`, correct, wrongs, n: nOpt(level, p, 4),
        hints: ["Words on the page come between the two guide words in ABC order.", `The word must come after ${B(g1)} and before ${B(g2)}.`],
        steps: [`${B(correct)} comes after ${B(g1)} and before ${B(g2)} in ABC order, so it is on that page.`, "The other words come before the first guide word or after the last one."],
        data: { mode, g1, g2 } });
    },
  },

  /* ------------------------------------------------------------ sounds */
  "ee.sound": {
    lesson: (p) => p.pos === "middle" ? `# Middle sounds
Short words like **cat**, **pig** and **sun** have three sounds. The sound in the **middle** is a vowel: **a**, **e**, **i**, **o** or **u**.

Say the word slowly and stretch it out: c-**a**-t. The middle sound is **a**.

Example: in **dog** you hear d-**o**-g, so the middle sound is **o**.` : p.pos === "end" ? `# Ending sounds
Every word ends with a sound. Say the word slowly and listen to the very **last** sound.

Example: **cat** ends with the **t** sound. **sun** ends with the **n** sound.

Tip: put your hand under your chin and say the word. Notice the last sound your mouth makes.` : `# Beginning sounds
Every word starts with a sound. Say the word slowly and listen to the very **first** sound.

Example: **ball** begins with the **b** sound. **moon** begins with the **m** sound.

The letters **c** and **k** can make the same sound, like in **cat** and **kite**.`,
    gen(r, level, p) {
      const pos = p.pos || "begin", mode = p.mode || "letter";
      const grp = (l) => SOUND_GROUP[l] || l;
      const n = nOpt(level, p);
      if (pos === "middle") {
        const w = r.pick(CVC3), v = w[1];
        return mc(r, { q: `${picOf(w)}${SAY(w)} What vowel sound do you hear in the middle of ${B(w)}?`, correct: v, wrongs: r.shuffle("aeiou".split("")), n,
          hints: [`Say ${B(w)} slowly: ${w.split("").join(" - ")}.`, "The middle sound is a vowel: a, e, i, o or u."],
          steps: [`${B(w)} is ${w.split("").join("-")}. The middle sound is ${B(v)}.`], data: { pos, mode, word: w } });
      }
      if (pos === "end") {
        const w = r.pick(END), t = w[w.length - 1];
        if (mode === "pick") {
          const others = END.filter((x) => grp(x[x.length - 1]) !== grp(t));
          return mc(r, { q: `Which picture ends with the ${B(t)} sound?`, correct: w, wrongs: r.shuffle(others), n, label: pw,
            hints: ["Say each word slowly and listen to the last sound.", `Which one ends like ${B(t)}?`],
            steps: [`${B(w)} ends with ${B(t)}.`], data: { pos, mode, letter: t, word: w } });
        }
        const wr = ABC.filter((c) => grp(c) !== grp(t) && !isVowel(c));
        return mc(r, { q: `${picOf(w)}${SAY(w)} What sound does ${B(w)} end with?`, correct: t, wrongs: level >= 3 ? ranked(r, wr, (c) => (CONF_LO[t] || "").includes(c)) : r.shuffle(wr), n,
          hints: [`Say ${B(w)} slowly and listen to the end.`, "What does your mouth do at the very end?"],
          steps: [`${B(w)} ends with the ${B(t)} sound.`], data: { pos, mode, word: w } });
      }
      const letters = Object.keys(BEGIN).filter((l) => level >= 3 || !isVowel(l));
      const t = r.pick(letters), w = r.pick(BEGIN[t]);
      if (mode === "pick") {
        const others = Object.keys(BEGIN).filter((l) => grp(l) !== grp(t)).flatMap((l) => BEGIN[l]);
        return mc(r, { q: `Which picture begins with the ${B(t)} sound?`, correct: w, wrongs: r.shuffle(others), n, label: pw,
          hints: ["Say each picture's name slowly.", `Listen for the ${B(t)} sound at the very start.`],
          steps: [`${B(w)} begins with ${B(t)}.`], data: { pos, mode, letter: t, word: w } });
      }
      const wr = ABC.filter((c) => grp(c) !== grp(t));
      return mc(r, { q: `${picOf(w)}${SAY(w)} What sound does ${B(w)} begin with?`, correct: t, wrongs: level >= 3 ? ranked(r, wr, (c) => (CONF_LO[t] || "").includes(c)) : r.shuffle(wr), n,
        hints: [`Say ${B(w)} slowly.`, "Listen to the very first sound."], steps: [`${B(w)} begins with the ${B(t)} sound.`], data: { pos, mode, word: w } });
    },
  },
  "ee.rhyme": {
    lesson: `# Rhyming words
Words **rhyme** when they end with the same sound. **cat**, **hat** and **bat** all rhyme because they all end with **-at**.

To check, say both words and listen to the ending. Ignore the first sound!

Example: **dog** and **log** rhyme (-og). **dog** and **dig** do not rhyme: they start the same, but their endings are different.`,
    gen(r, level, p) {
      const n = nOpt(level, p);
      const vowelOf = (w) => (w.match(/[aeiou]/) || [""])[0];
      if (p.mode === "odd") {
        const fam = r.pick(FAMILY_KEYS.filter((k) => FAMILIES[k].length >= 3));
        const same = r.sample(FAMILIES[fam], Math.min(n - 1, FAMILIES[fam].length));
        const others = FAMILY_KEYS.filter((k) => k !== fam).flatMap((k) => FAMILIES[k]);
        const odd = level >= 3 ? ranked(r, others, (w) => w[0] === same[0][0] || vowelOf(w) === vowelOf(same[0]))[0] : r.pick(others);
        const opts = r.shuffle([...same, odd]);
        return { q: "Which word does **not** rhyme with the others?", a: { kind: "choice", index: opts.indexOf(odd) }, choices: opts.map(pw), keypad: "choice",
          hints: ["Say each word and listen to how it ends.", `Most of the words end with ${B("-" + fam)}.`],
          steps: [`${same.map(B).join(", ")} all end with ${B("-" + fam)}.`, `${B(odd)} has a different ending, so it does not rhyme.`],
          data: { mode: "odd", opts, odd, fam } };
      }
      const fam = r.pick(FAMILY_KEYS.filter((k) => FAMILIES[k].length >= 2));
      const [t, c] = r.sample(FAMILIES[fam], 2);
      const others = FAMILY_KEYS.filter((k) => k !== fam).flatMap((k) => FAMILIES[k]);
      const wrongs = level >= 3 ? ranked(r, others, (w) => w[0] === t[0] || vowelOf(w) === vowelOf(t)) : r.shuffle(others);
      return mc(r, { q: `Which word rhymes with ${picOf(t)}${B(t)}? ${SAY(t)}`, correct: c, wrongs, n, label: pw,
        hints: [`Say ${B(t)} and listen to its ending.`, `${B(t)} ends with ${B("-" + fam)}.`],
        steps: [`${B(t)} and ${B(c)} both end with ${B("-" + fam)}, so they rhyme.`], data: { mode: "pick", target: t, fam } });
    },
  },
  "ee.syllables": {
    lesson: `# Syllables
A **syllable** is a beat in a word. Clap as you say a word: each clap is one syllable.

**cat** has 1 clap: cat. **tiger** has 2 claps: ti-ger. **banana** has 3 claps: ba-na-na.

Tip: put your hand under your chin. Your chin drops once for each syllable.

Example: **butterfly** → but-ter-fly → 3 syllables.`,
    gen(r, level, p) {
      const maxC = p.max || 3;
      const hi = Math.min(maxC, L(level, [2, 2, 3, 4, 5])), lo = level >= 4 && hi >= 3 ? 2 : 1;
      const byCount = (c) => Object.keys(SYL).filter((w) => SYL[w] === c);
      if (p.mode === "pick" && hi >= 2) {
        const target = r.int(lo, hi);
        const w = r.pick(byCount(target));
        const wrongs = r.shuffle(Object.keys(SYL).filter((x) => SYL[x] !== target && SYL[x] <= Math.max(hi, 2) + 1));
        return mc(r, { q: `Which word has ${B(target)} syllable${target > 1 ? "s" : ""}? Clap each one!`, correct: w, wrongs, n: nOpt(level, p), label: pw,
          hints: ["Clap as you say each word.", `Count the claps. You need ${target}.`],
          steps: [`${B(w)} has ${target} syllable${target > 1 ? "s" : ""}.`], data: { mode: "pick", target, word: w } });
      }
      const c = r.int(lo, hi), w = r.pick(byCount(c));
      return { q: `How many syllables do you hear in ${picOf(w)}${B(w)}? ${SAY(w)} Clap and count!`, a: { kind: "num", value: c },
        hints: [`Say ${B(w)} slowly and clap for each beat.`, "Each syllable usually has one vowel sound."],
        steps: [`Clap it out: ${B(w)} has ${c} syllable${c > 1 ? "s" : ""}.`], data: { mode: "count", word: w }, keypad: "num" };
    },
  },
  "ee.blend": {
    lesson: `# Blending and counting sounds
Words are made of sounds. When you **blend**, you say the sounds one after another, faster and faster, until they make a word: /c/ /a/ /t/ → **cat**.

When you **segment**, you do the opposite: you break a word into its sounds. **ship** has 3 sounds: /sh/ /i/ /p/.

Some letter pairs make just **one** sound: **sh**, **ch**, **th**, **ck**, **ng** and **ll**. So **duck** has 3 sounds: /d/ /u/ /ck/.`,
    gen(r, level, p) {
      const sets = p.sets || ["cvc"];
      const cls = (e) => (e.g.some((g) => g.length > 1) ? "dig" : e.g.length === 3 ? "cvc" : "blend");
      const set = sets[Math.min(sets.length - 1, Math.floor(((level - 1) * sets.length) / 5))];
      const pool = PHON.filter((e) => cls(e) === set);
      const e = r.pick(pool);
      if (p.mode === "count") {
        return { q: `How many sounds do you hear in ${picOf(e.w)}${B(e.w)}? ${SAY(e.w)}`, a: { kind: "num", value: e.g.length },
          hints: [`Say ${B(e.w)} very slowly.`, "Letter teams like sh, ch, th, ck, ng and ll make one sound."],
          steps: [`${B(e.w)} → ${e.g.map((g) => "/" + g + "/").join(" ")}.`, `That is ${e.g.length} sounds.`], data: { mode: "count", word: e.w, g: e.g }, keypad: "num" };
      }
      const others = PHON.filter((x) => x.w !== e.w && (PIC[x.w] || null) !== (PIC[e.w] || undefined));
      const wrongs = level >= 3 ? ranked(r, others, (x) => x.g[0] === e.g[0] || x.g[x.g.length - 1] === e.g[e.g.length - 1]) : r.shuffle(others);
      return mc(r, { q: `Blend the sounds: ${B(e.g.map((g) => "/" + g + "/").join(" "))}. Which word do they make?`, correct: e.w, wrongs: wrongs.map((x) => x.w),
        n: nOpt(level, p), label: pw, hints: ["Say each sound, then say them faster and faster.", `It starts with /${e.g[0]}/ and ends with /${e.g[e.g.length - 1]}/.`],
        steps: [`${e.g.map((g) => "/" + g + "/").join(" + ")} = ${B(e.w)}.`], data: { mode: "blend", word: e.w, g: e.g } });
    },
  },
  "ee.vowel": {
    lesson: `# Short and long vowels
The vowels are **a, e, i, o, u**. Each vowel can make a **short** sound or a **long** sound.

**Short** vowels: a as in **cat**, e as in **bed**, i as in **pig**, o as in **dog**, u as in **sun**.

**Long** vowels say their own name: a as in **cake**, e as in **tree**, i as in **kite**, o as in **boat**, u as in **cube**.

Clues: a word with one vowel between consonants (like **map**) usually has a short vowel. A silent **e** at the end (like **cape**) or two vowels together (like **rain**) usually makes a long vowel.`,
    gen(r, level, p) {
      const n = nOpt(level, p);
      if (p.mode === "pick") {
        const v = r.pick(["a", "e", "i", "o", "u"].filter((x) => LONG_W.some((w) => vowelInfo(w).v === x)));
        const w = r.pick(LONG_W.filter((x) => vowelInfo(x).v === v));
        const shortSame = SHORT_W.filter((x) => vowelInfo(x).v === v);
        const longOther = LONG_W.filter((x) => vowelInfo(x).v !== v);
        const wrongs = level >= 3 ? [...r.shuffle(shortSame), ...r.shuffle(longOther)] : r.shuffle([...shortSame, ...longOther]);
        return mc(r, { q: `Which word has the ${B("long " + v)} sound? (It says its name: ${v.toUpperCase()}.)`, correct: w, wrongs, n, label: pw,
          hints: ["Say each word slowly and listen to the vowel.", `A long ${v} sounds just like the letter name ${v.toUpperCase()}.`, "Look for a silent e or two vowels together."],
          steps: [`${B(w)} has a long ${v}: ${vowelInfo(w).long ? "a vowel team or silent e makes the vowel say its name" : ""}.`, `The answer is ${B(w)}.`],
          data: { mode: "pick", v, word: w } });
      }
      const pool = p.focus === "short" ? SHORT_W : level <= 2 ? SHORT_W.concat(LONG_W.slice(0, 12)) : SHORT_W.concat(LONG_W);
      const w = r.pick(pool), info = vowelInfo(w);
      const lab = (x) => `${x.long ? "long" : "short"} ${x.v}`;
      const correct = lab(info);
      const all = [];
      for (const v of "aeiou") for (const lg of p.focus === "short" ? [false] : [false, true]) all.push(lab({ v, long: lg }));
      const wrongs = level >= 3 ? ranked(r, all, (s) => s.endsWith(" " + info.v)) : r.shuffle(all);
      return mc(r, { q: `${picOf(w)}${SAY(w)} What vowel sound do you hear in ${B(w)}?`, correct, wrongs, n,
        hints: [`Say ${B(w)} slowly.`, "Short vowels: cat, bed, pig, dog, sun. Long vowels say their name.", info.long ? "Is there a silent e or a vowel team?" : "Is there just one vowel between consonants?"],
        steps: [info.long ? `${B(w)} has a vowel team or a silent e, so the ${B(info.v)} is long.` : `${B(w)} has one vowel between consonants, so the ${B(info.v)} is short.`,
          `The answer is ${B(correct)}.`], data: { mode: "sound", word: w } });
    },
  },
  "ee.silentE": {
    lesson: `# Silent e
When you add an **e** to the end of some short words, the **e** is silent, but it changes the vowel sound! The vowel becomes **long** and says its name.

**kit** + e = **kite**. **cap** + e = **cape**. **hop** + e = **hope**. **cub** + e = **cube**.

The silent e is like a magic helper: you can't hear it, but it makes the other vowel speak up.`,
    gen(r, level, p) {
      const mode = p.mode || (level <= 2 ? "add" : r.pick(["add", "pic", "find"]));
      if (mode === "pic") {
        const pr = r.pick(SILENT_E.filter(([, l]) => PIC[l]));
        const others = SILENT_E.filter((x) => x !== pr).flat().filter((w) => PIC[w] !== PIC[pr[1]]);
        return mc(r, { q: `${IMG(PIC[pr[1]])} Which word names this picture?`, correct: pr[1], wrongs: [pr[0], ...r.shuffle(others)], n: nOpt(level, p),
          hints: ["Say the picture's name. Is the vowel long or short?", "A long vowel often needs a silent e at the end."],
          steps: [`The picture shows a ${B(pr[1])}. The silent e makes the vowel long.`], data: { mode, base: pr[0] } });
      }
      if (mode === "find") {
        const pr = r.pick(SILENT_E);
        const shorts = r.shuffle(SILENT_E.filter((x) => x !== pr).map((x) => x[0]));
        return mc(r, { q: "Which word ends with a **silent e**?", correct: pr[1], wrongs: [pr[0], ...shorts], n: nOpt(level, p),
          hints: ["Look at the last letter of each word.", "A silent e is at the end, and you can't hear it."],
          steps: [`${B(pr[1])} ends with an e that you can't hear. It makes the vowel long.`], data: { mode, base: pr[0] } });
      }
      const pr = r.pick(SILENT_E);
      const [s, l] = pr;
      const q = `${picOf(l)}Add a silent ${B("e")} to the end of ${B(s)}. What new word do you make?`;
      const hints = [`Write ${B(s)} and put an e at the end.`, "The vowel will say its name."];
      const steps = [`${B(s)} + e = ${B(l)}.`, `The silent e makes the vowel long.`];
      if (level >= 3) return { q: q + " Type it.", a: textAns(l), hints, steps, data: { mode: "add", base: s }, keypad: "text" };
      const wrongs = [s, s + s.slice(-1) + "e", s + "y", ...r.shuffle(SILENT_E.filter((x) => x !== pr).map((x) => x[1]))];
      return mc(r, { q, correct: l, wrongs, n: nOpt(level, p), hints, steps, data: { mode: "add", base: s } });
    },
  },
  "ee.digraph": {
    lesson: (p) => p.set && p.set.startsWith("bl") ? `# Blends
A **blend** is two consonants side by side where you can still hear **both** sounds: **fr** in **frog**, **st** in **star**, **nd** in **hand**.

Say the word slowly: f-r-og. You hear the f and the r, blended together.

Example: [[img:🦀]] **crab** starts with the blend **cr**.` : `# Digraphs
A **digraph** is two letters that make **one new sound**: **sh** (ship), **ch** (chick), **th** (thumb), **wh** (whale), **ck** (duck), **ng** (ring).

You do not hear the two letters separately. **s** + **h** makes /sh/, a brand-new sound!

Example: [[img:🐟]] **fish** ends with the digraph **sh**.`,
    gen(r, level, p) {
      const S = DG[p.set || "dg-begin"];
      const keys = Object.keys(S.sets);
      const k = r.pick(keys), w = r.pick(S.sets[k]);
      const rest = S.pos === "begin" ? w.slice(k.length) : w.slice(0, w.length - k.length);
      const frame = S.pos === "begin" ? `[[blank]]${rest}` : `${rest}[[blank]]`;
      const wrongs = level >= 3 ? ranked(r, keys, (x) => x[0] === k[0] || x[1] === k[1]) : r.shuffle(keys);
      return mc(r, { q: `${picOf(w)}${SAY(w)} Which letters complete the word? ${frame}`, correct: k, wrongs, n: nOpt(level, p),
        hints: [`Say ${B(w)} slowly.`, `Listen to the ${S.pos === "begin" ? "beginning" : "end"} of the word.`],
        steps: [`${B(w)} = ${S.pos === "begin" ? `${B(k)} + ${rest}` : `${rest} + ${B(k)}`}.`, `The missing letters are ${B(k)}.`],
        data: { set: p.set || "dg-begin", word: w, rest, pos: S.pos } });
    },
  },
  "ee.vowelTeam": {
    lesson: (p) => p.set === "rctrl" ? `# Bossy r
When a vowel is followed by **r**, the r is bossy and changes the vowel's sound.

**ar** says /ar/ as in **car**. **or** says /or/ as in **corn**. **er**, **ir** and **ur** all say /er/ as in **fern**, **bird** and **hurt**.

Because er, ir and ur sound the same, you have to remember how each word is spelled.` : p.set === "diph" ? `# Vowel teams: oo, ou, ow, oi, oy, aw
Some vowel teams make special sounds.

**oo** as in **moon**. **ou** and **ow** as in **house** and **cow**. **oi** and **oy** as in **coin** and **boy**. **aw** as in **saw**.

Tip: **oy** and **ow** often come at the end of a word (boy, cow); **oi** and **ou** are often in the middle (coin, cloud).` : `# Vowel teams
When two vowels go walking, the first one often does the talking! In a **vowel team**, two letters work together to make one long vowel sound.

**ai** and **ay** say long a (rain, play). **ee** and **ea** say long e (tree, leaf). **oa** says long o (boat). **igh** says long i (light).

Tip: **ay** usually comes at the end of a word; **ai** is usually in the middle.`,
    gen(r, level, p) {
      const S = VTEAM[p.set || "long"];
      const keys = Object.keys(S.words);
      const k = r.pick(keys), w = r.pick(S.words[k]);
      const i = w.indexOf(k);
      const frame = w.slice(0, i) + "[[blank]]" + w.slice(i + k.length);
      let wrongs;
      if (p.set === "rctrl") wrongs = r.shuffle(keys.filter((x) => x !== k));
      else {
        const byGroup = {};
        for (const x of keys) if (S.groups[x] !== S.groups[k]) (byGroup[S.groups[x]] = byGroup[S.groups[x]] || []).push(x);
        wrongs = r.shuffle(Object.values(byGroup).map((g) => r.pick(g)));
      }
      return mc(r, { q: `${picOf(w)}${SAY(w)} Which letters complete the word? ${frame}`, correct: k, wrongs, n: Math.min(4, nOpt(level, p)),
        hints: [`Say ${B(w)} and listen to the vowel sound.`, "Think about how the word looks in books."],
        steps: [`${B(w)} is spelled with ${B(k)}.`], data: { set: p.set || "long", word: w, team: k } });
    },
  },
  "ee.wordFamily": {
    lesson: `# Word families
A **word family** is a group of words that share the same ending, like **-at**: cat, hat, bat, mat.

To make a new word in a family, change only the **first** sound: c + at = **cat**, h + at = **hat**.

Words in the same family rhyme!`,
    gen(r, level, p) {
      const fam = r.pick(FAMILY_KEYS.filter((k) => FAMILIES[k].length >= 3));
      const w = r.pick(FAMILIES[fam]);
      if (p.mode === "build" || (p.mode === "mix" && level >= 3)) {
        const onset = w.slice(0, w.length - fam.length);
        return { q: `${picOf(w)}Put the sounds together: ${B(onset)} + ${B("-" + fam)}. Type the word.`, a: textAns(w), keypad: "text",
          hints: [`Say ${B(onset)}, then say ${B(fam)}.`, "Now say them together quickly."], steps: [`${onset} + ${fam} = ${B(w)}.`],
          data: { mode: "build", fam, word: w, onset } };
      }
      const others = FAMILY_KEYS.flatMap((k) => FAMILIES[k]).filter((x) => !x.endsWith(fam));
      return mc(r, { q: `Which word belongs to the ${B("-" + fam)} family?`, correct: w, wrongs: r.shuffle(others), n: nOpt(level, p), label: pw,
        hints: [`Look at the end of each word.`, `You need a word that ends with ${B(fam)}.`],
        steps: [`${B(w)} ends with ${B("-" + fam)}, so it belongs to that family.`], data: { mode: "pick", fam } });
    },
  },

  /* ------------------------------------------------------- sight words */
  "ee.sight": {
    lesson: `# Sight words
**Sight words** are words we see so often in books that we learn to read them in a snap, without sounding them out. Many of them, like **the**, **said** and **was**, don't follow the usual spelling rules.

Practice: look at the word, say it, spell it out loud, then say it again.

Example: **said** → s-a-i-d → said. Notice the tricky **ai** that sounds like short e!`,
    gen(r, level, p) {
      const list = SIGHT[p.list || "k"], n = nOpt(level, p);
      if (p.mode === "color") {
        const c = r.pick(list);
        return mc(r, { q: `${IMG(COLOR_PIC[c])} Which word names this color?`, correct: c, wrongs: r.shuffle(list.filter((x) => x !== c)), n,
          hints: ["Look at the first letter of each word.", `This color word starts with ${B(c[0])}.`], steps: [`This color is ${B(c)}.`], data: { mode: "color", list: p.list, word: c } });
      }
      const w = r.pick(list);
      if (p.mode === "spell") {
        return { q: `Listen, then type the word: ${SAY(w)}`, a: textAns(w), keypad: "text",
          hints: ["Say the word slowly.", `It starts with ${B(w[0])} and has ${w.length} letter${w.length > 1 ? "s" : ""}.`],
          steps: [`The word is spelled ${w.split("").join("-")}: ${B(w)}.`], data: { mode: "spell", list: p.list, word: w } };
      }
      const pool = uniq([...list, ...SIGHT.k, ...SIGHT.pk]).filter((x) => x.toLowerCase() !== w.toLowerCase());
      const wrongs = level >= 3 ? ranked(r, pool, (x) => x[0] === w[0] || x.length === w.length) : r.shuffle(pool);
      const q = p.mode === "find" ? `Find the word ${B(w)}.` : `Listen: ${SAY(w)} Which word did you hear?`;
      return mc(r, { q, correct: w, wrongs, n,
        hints: ["Look at the first letter.", `The word has ${w.length} letter${w.length > 1 ? "s" : ""}.`], steps: [`The word is ${B(w)}: ${w.split("").join("-")}.`],
        data: { mode: p.mode || "hear", list: p.list, word: w } });
    },
  },
  "ee.spell": {
    lesson: `# Spelling words
To spell a word, say it slowly and listen for each sound. Write a letter (or letter team) for each sound.

Remember the patterns you know: **sh**, **ch** and **th** go together; a silent **e** makes a vowel long; vowel teams like **ai** and **oa** make long vowels.

Some words are **tricky** and must be remembered, like **because** and **friend**. Look for the tricky part and practice it.`,
    gen(r, level, p) {
      const lists = p.lists || ["cvc"];
      const li = lists[Math.min(lists.length - 1, Math.floor(((level - 1) * lists.length) / 5))];
      const raw = SPELL_LISTS[li];
      const items = raw.map((x) => (Array.isArray(x) ? x : [x, null]));
      const mode = p.mode === "mix" ? (level >= 3 ? "type" : "pick") : p.mode || "type";
      if (mode === "pic") {
        const withPic = items.filter(([w]) => PIC[w]);
        const [w] = r.pick(withPic);
        const others = ALL_WORDS_LIST.filter((x) => x !== w && x.length === w.length && PIC[x] !== PIC[w]);
        const close = others.filter((x) => [...x].filter((c, i) => c === w[i]).length >= w.length - 1);
        return mc(r, { q: `${IMG(PIC[w])} Which word matches the picture?`, correct: w, wrongs: [...r.shuffle(close), ...r.shuffle(others)], n: nOpt(level, p),
          hints: ["Say the name of the picture slowly.", `Listen for the first sound: it is ${B(w[0])}.`], steps: [`The picture shows ${B(w)}.`], data: { mode, list: li, word: w } });
      }
      const [w, sent] = r.pick(items);
      const audio = sent ? SAY(`${w}. ${sent} ${w}.`) : SAY(w);
      if (mode === "pick") {
        return mc(r, { q: `${picOf(w)}${audio} Which is the correct spelling?`, correct: w, wrongs: misspell(r, w, level), n: nOpt(level, p),
          hints: ["Say the word slowly and listen for each sound.", `The word has ${w.length} letters.`],
          steps: [`The word is spelled ${w.split("").join("-")}.`], data: { mode, list: li, word: w } });
      }
      return { q: `${picOf(w)}Listen, then spell the word: ${audio}`, a: textAns(w), keypad: "text",
        hints: ["Say the word slowly and write a letter for each sound.", `It starts with ${B(w.slice(0, 1))} and has ${w.length} letters.`],
        steps: [`The word is spelled ${w.split("").join("-")}: ${B(w)}.`], data: { mode: "type", list: li, word: w } };
    },
  },
  "ee.plural": {
    lesson: `# Plurals: more than one
A **singular** noun names one thing. A **plural** noun names more than one.

Most nouns add **-s**: cat → cats. Nouns ending in **s, x, z, ch** or **sh** add **-es**: box → boxes, dish → dishes.

If a noun ends in a consonant + **y**, change the y to **i** and add **-es**: baby → babies. Some nouns ending in **f** or **fe** change to **-ves**: leaf → leaves.

Some plurals are special: child → children, mouse → mice, foot → feet. And a few stay the same: one sheep, two sheep.`,
    gen(r, level, p) {
      const rules = p.rules || ["s"];
      const rule = r.pick(rules);
      const base = r.pick(PLURAL_BANK[rule]);
      const pl = pluralOf(base);
      const mode = p.mode || "form";
      if (mode === "sp") {
        const showPl = r.chance(0.5) && pl !== base;
        const shown = showPl ? pl : base;
        return mc(r, { q: `Is ${B(shown)} singular (one) or plural (more than one)?`, correct: showPl ? "plural" : "singular", wrongs: ["singular", "plural"], n: 2,
          hints: ["Does the word name one thing or more than one?", "Plurals often end in -s or -es."],
          steps: [showPl ? `${B(shown)} means more than one ${base}, so it is plural.` : `${B(shown)} names just one, so it is singular.`],
          data: { mode, base, shown } });
      }
      const wrongs = uniq([base + "s", base + "es", base.replace(/y$/, "ies"), base.replace(/fe?$/, "ves"), base, base + "ies", base + "ses",
        IRR_PL[base] ? IRR_PL[base] + "s" : base + "en"]).filter((x) => x !== pl);
      const q = mode === "count" ? `${picOf(base)}One ${base}, two [[blank]]. Which word fits?` : `What is the plural of ${B(base)}?`;
      const hints = ["Plural means more than one.", rule === "s" ? "Most words just add -s." : rule === "es" ? "Words ending in s, x, z, ch or sh add -es." :
        rule === "ies" ? "Consonant + y: change y to i and add -es." : rule === "ves" ? "Many words ending in f or fe change to -ves." : "This one is a special plural you need to remember."];
      const steps = [rule === "s" ? `Add -s: ${base} → ${B(pl)}.` : rule === "es" ? `${base} ends in ${base.match(/(ch|sh|s|x|z)$/)[0]}, so add -es: ${B(pl)}.` :
        rule === "ies" ? `${base} ends in a consonant + y, so change y to i and add -es: ${B(pl)}.` : rule === "ves" ? `${base} changes f to v and adds -es: ${B(pl)}.` :
        rule === "same" ? `${base} stays the same: one ${base}, two ${B(pl)}.` : `${base} has a special plural: ${B(pl)}.`];
      if (level >= 4 && mode === "form") return { q: q + " Type it.", a: textAns(pl), hints, steps, data: { mode, base }, keypad: "text" };
      return mc(r, { q, correct: pl, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4), hints, steps, data: { mode, base } });
    },
  },
  "ee.suffix": {
    lesson: `# Adding -ed and -ing
**-ed** tells about the past (jumped). **-ing** tells about something happening (jumping). Some words change when you add them:

1. Most words: just add it. jump → jumped, jumping.
2. Word ends in silent **e**: drop the e. bake → baked, baking.
3. Short word with one vowel and one final consonant: **double** the last letter. hop → hopped, hopping.
4. Word ends in consonant + **y**: change y to **i** before -ed (cry → cried), but keep the y before -ing (crying).`,
    gen(r, level, p) {
      const rules = p.rules || ["plain"];
      const rule = r.pick(rules);
      const base = r.pick(ING_BANK[rule]);
      const suf = p.suf === "both" ? r.pick(["ed", "ing"]) : p.suf || "ing";
      const word = suf === "ing" ? ingOf(base) : addSuffix(base, "ed");
      const ruleText = { plain: "just add the ending", drope: "drop the silent e, then add the ending", double: "double the last letter, then add the ending",
        ychange: suf === "ed" ? "change y to i, then add -ed" : "keep the y and add -ing" }[rule];
      if (p.mode === "root") {
        const naive = word.slice(0, word.length - suf.length);
        const wrongs = uniq([naive, naive + "e", base.endsWith("e") ? base.slice(0, -1) : base + "e", word, naive + "y"]).filter((x) => x !== base && x.length >= 2);
        return mc(r, { q: `What is the root (base) word of ${B(word)}?`, correct: base, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
          hints: [`Take off the ending ${B("-" + suf)}.`, "Did the spelling change when the ending was added? (dropped e, doubled letter, y to i)"],
          steps: [`${B(word)} = ${B(base)} + -${suf}. To add the ending, we ${ruleText}.`, `So the root word is ${B(base)}.`], data: { mode: "root", base, suf, word } });
      }
      const q = `Add ${B("-" + suf)} to ${B(base)}.`;
      const hints = ["Does the word end in silent e? Is it short with one vowel and one last consonant? Does it end in consonant + y?", `For ${B(base)}: ${ruleText}.`];
      const steps = [`${B(base)}: ${ruleText}.`, `${base} + ${suf} = ${B(word)}.`];
      if (level >= 4) return { q: q + " Type the new word.", a: textAns(word), hints, steps, data: { mode: "form", base, suf }, keypad: "text" };
      const wrongs = uniq([base + suf, base + base.slice(-1) + suf, base.replace(/e$/, "") + suf, base.replace(/y$/, "i") + suf, base + "e" + suf])
        .filter((x) => x !== word && /^[a-z]+$/.test(x));
      return mc(r, { q: q + " Which is spelled correctly?", correct: word, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4), hints, steps, data: { mode: "form", base, suf } });
    },
  },
  "ee.homophone": {
    lesson: `# Homophones
**Homophones** are words that sound the same but have different spellings and meanings.

**see** (look with your eyes) and **sea** (a big body of salt water). **two** (the number 2), **to** (toward) and **too** (also).

To choose the right one, read the whole sentence and think about the meaning.

Example: "I ate **two** apples." We mean the number, so we use **two**.`,
    gen(r, level, p) {
      const tmax = p.tier || 1, tmin = Math.max(1, tmax - (level >= 3 ? 1 : 0));
      const pool = HOMOPHONES.map((h, i) => ({ h, i })).filter(({ h }) => h[0] >= tmin && h[0] <= tmax);
      const { h, i } = r.pick(pool);
      const [, s, a, set] = h;
      const def = (w) => HOMO_DEF[w.toLowerCase()] || "";
      return mc(r, { q: `Choose the word that fits the sentence: ${I(s.replace("___", "[[blank]]"))}`, correct: a, wrongs: r.shuffle(set.filter((x) => x !== a)), n: set.length,
        hints: ["These words sound the same, so think about meaning.", `Which meaning fits the sentence?`],
        steps: [...set.map((w) => `${B(w)}: ${def(w)}.`), `The sentence needs ${B(a)}.`], data: { i, s } });
    },
  },
  "ee.compound": {
    lesson: `# Compound words
A **compound word** is made when two smaller words join together to make a new word.

**sun** + **flower** = **sunflower**. **rain** + **bow** = **rainbow**. **foot** + **ball** = **football**.

Often the two parts give a clue to the meaning: a **toothbrush** is a brush for your teeth!`,
    gen(r, level, p) {
      const mode = p.mode === "mix" ? r.pick(level <= 2 ? ["split", "pick"] : ["split", "pick", "join"]) : p.mode || "split";
      const c = r.pick(COMPOUNDS), [a, b] = c.split("+"), w = a + b;
      if (mode === "pick") {
        return mc(r, { q: "Which word is a **compound word**?", correct: w, wrongs: r.shuffle(NONCOMP.slice()), n: nOpt(level, p),
          hints: ["Can you find two smaller words inside it?", `Look for a word that splits into two real words.`],
          steps: [`${B(w)} = ${a} + ${b}, so it is a compound word.`], data: { mode, word: w } });
      }
      if (mode === "join") {
        return { q: `${picOf(w)}Put the two words together: ${B(a)} + ${B(b)} = ? Type the compound word.`, a: textAns(w), keypad: "text",
          hints: ["Write the first word, then the second word right after it, with no space."], steps: [`${a} + ${b} = ${B(w)}.`], data: { mode, word: w, a, b } };
      }
      const correct = `${a} + ${b}`;
      const badSplits = [];
      for (let k = 2; k <= w.length - 2; k++) if (k !== a.length) badSplits.push(`${w.slice(0, k)} + ${w.slice(k)}`);
      const sharing = COMPOUNDS.filter((x) => x !== c && (x.startsWith(a + "+") || x.endsWith("+" + b))).map((x) => x.replace("+", " + "));
      const wrongs = level >= 3 ? [...r.shuffle(badSplits), ...r.shuffle(sharing)] : [...r.shuffle(sharing), ...r.shuffle(badSplits)];
      return mc(r, { q: `${picOf(w)}Which two words make up the compound word ${B(w)}?`, correct, wrongs, n: nOpt(level, p, 4),
        hints: ["Look for two real words hiding inside.", `The first word is ${B(a)}.`], steps: [`${B(w)} = ${B(a)} + ${B(b)}.`], data: { mode: "split", word: w } });
    },
  },
  "ee.synAnt": {
    lesson: (p) => p.rel === "syn" ? `# Synonyms
**Synonyms** are words that mean the same, or almost the same, thing.

**big** and **large** are synonyms. **happy** and **glad** are synonyms. **start** and **begin** are synonyms.

Writers use synonyms so they don't repeat the same word again and again.

Example: Instead of "a big, big dog", write "a **huge** dog".` : `# Antonyms (opposites)
**Antonyms** are words with opposite meanings.

**hot** and **cold** are antonyms. **up** and **down** are antonyms. **happy** and **sad** are antonyms.

Example: The glass was not **full**; it was **empty**.`,
    gen(r, level, p) {
      const rel = p.rel || "ant", tmax = p.tier || 1;
      const okTier = (x) => x.t <= tmax;
      const partnersOf = (x) => CWORDS.filter((y) => y.ci === x.ci && y.w !== x.w && okTier(y) && (rel === "syn" ? y.pol === x.pol : y.pol !== x.pol));
      let cands = CWORDS.filter((x) => okTier(x) && partnersOf(x).length);
      if (young(p) && p.g === "prek") cands = cands.filter((x) => x.e && partnersOf(x).some((y) => y.e));
      const x = r.pick(cands);
      const partners = partnersOf(x);
      const correct = (young(p) && p.g === "prek" ? partners.filter((y) => y.e) : partners)[0] && r.pick(young(p) && p.g === "prek" ? partners.filter((y) => y.e) : partners);
      const dom = CONCEPTS[x.ci].d;
      const unrelated = CWORDS.filter((y) => CONCEPTS[y.ci].d !== dom && y.t <= tmax + 1 && (p.g !== "prek" || y.e));
      const tricky = CWORDS.filter((y) => y.ci === x.ci && y.w !== x.w && (rel === "syn" ? y.pol !== x.pol : y.pol === x.pol) && y.t <= tmax + 1 && (p.g !== "prek" || y.e));
      const wrongs = level >= 3 ? [...r.shuffle(tricky), ...r.shuffle(unrelated)] : r.shuffle(unrelated);
      const label = (y) => (p.g === "prek" && y.e ? `${IMG(y.e)} ${y.w}` : y.w);
      const word = p.g === "prek" && x.e ? `${IMG(x.e)} ${B(x.w)}` : B(x.w);
      return mc(r, { q: rel === "syn" ? `Which word means the **same** as ${word}?` : `Which word is the **opposite** of ${word}?`, correct, wrongs, n: nOpt(level, p), label,
        hints: [rel === "syn" ? `Think of another way to say ${B(x.w)}.` : `Think of a word that means the reverse of ${B(x.w)}.`,
          rel === "syn" ? "Try each word in a sentence in place of the first word." : "Opposites are like two ends of a seesaw."],
        steps: [rel === "syn" ? `${B(x.w)} and ${B(correct.w)} mean almost the same thing, so they are synonyms.` : `${B(x.w)} and ${B(correct.w)} have opposite meanings, so they are antonyms.`],
        data: { rel, word: x.w } });
    },
  },
  "ee.affix": {
    lesson: (p) => p.kind === "suffix" ? `# Suffixes
A **suffix** is a word part added to the **end** of a word. It changes the meaning.

**-ful** means "full of": help**ful** = full of help. **-less** means "without": fear**less** = without fear.
**-er** means "a person who": teach**er** = a person who teaches. **-ly** means "in a ___ way": quick**ly** = in a quick way.
**-ness** means "the state of being": kind**ness** = the state of being kind. **-able** means "can be": wash**able** = can be washed.

Example: **careless** = care + less = without care.` : `# Prefixes
A **prefix** is a word part added to the **beginning** of a word. It changes the meaning.

**un-** means "not": **un**happy = not happy. **re-** means "again": **re**read = read again.
**pre-** means "before": **pre**heat = heat before. **dis-** means "the opposite of": **dis**agree = the opposite of agree.
**mis-** means "wrongly": **mis**spell = spell wrongly. **over-** means "too much": **over**eat = eat too much.

Example: **refill** = re + fill = fill again.`,
    gen(r, level, p) {
      const isPre = p.kind !== "suffix";
      const TABLE = isPre ? PREFIXES : SUFFIXES;
      const list = p.list || Object.keys(TABLE);
      const aff = r.pick(list), base = r.pick(TABLE[aff].b);
      const word = affixWord(aff, base, isPre), gloss = TABLE[aff].g(base);
      const tag = (a) => (isPre ? a + "-" : "-" + a);
      const modes = level <= 2 ? ["meaning"] : level <= 4 ? ["meaning", "build"] : ["meaning", "build", "which"];
      const mode = r.pick(modes);
      if (mode === "which") {
        const wrongs = r.shuffle(Object.keys(TABLE).filter((a) => a !== aff && TABLE[a].m !== TABLE[aff].m));
        return mc(r, { q: `Which ${isPre ? "prefix" : "suffix"} means ${B(TABLE[aff].m)}?`, correct: aff, wrongs, n: nOpt(level, p), label: tag,
          hints: [`Think of a word that has this meaning, like ${B(word)}.`], steps: [`${B(tag(aff))} means "${TABLE[aff].m}", as in ${B(word)} (${gloss}).`],
          data: { mode, aff, isPre } });
      }
      if (mode === "build") {
        const others = [];
        for (const a of Object.keys(TABLE)) for (const b of TABLE[a].b) if (TABLE[a].g(b) !== gloss) others.push(affixWord(a, b, isPre));
        const sameBase = Object.keys(TABLE).filter((a) => a !== aff && TABLE[a].b.includes(base)).map((a) => affixWord(a, base, isPre));
        return mc(r, { q: `Which word means ${B(gloss)}?`, correct: word, wrongs: [...r.shuffle(sameBase), ...r.shuffle(uniq(others))], n: nOpt(level, p),
          hints: [`Find the base word ${B(base)}.`, `Which ${isPre ? "prefix" : "suffix"} means "${TABLE[aff].m}"?`],
          steps: [`${B(tag(aff))} means "${TABLE[aff].m}", so ${B(word)} means ${gloss}.`], data: { mode, aff, base, isPre } });
      }
      const wrongs = uniq(Object.keys(TABLE).filter((a) => a !== aff).map((a) => TABLE[a].g(base))).filter((g) => g !== gloss);
      return mc(r, { q: `What does ${B(word)} mean?`, correct: gloss, wrongs: r.shuffle(wrongs), n: nOpt(level, p),
        hints: [`Split the word: ${isPre ? `${aff} + ${base}` : `${base} + ${aff}`}.`, `${B(tag(aff))} means "${TABLE[aff].m}".`],
        steps: [`${B(word)} = ${isPre ? `${tag(aff)} + ${base}` : `${base} + ${tag(aff)}`}.`, `${B(tag(aff))} means "${TABLE[aff].m}", so ${B(word)} means ${B(gloss)}.`],
        data: { mode: "meaning", aff, base, isPre } });
    },
  },
  "ee.roots": {
    lesson: `# Greek and Latin roots
Many English words are built from **roots** that come from Greek and Latin. If you know the root, you can often figure out a new word.

**port** means "carry": a **portable** radio can be carried. **tele** means "far": a **telescope** helps you see far away.
**micro** means "small", **aqu** means "water", **graph** means "write", **rupt** means "break", **spect** means "look".

Example: **erupt** has the root **rupt** (break): when a volcano erupts, lava breaks out.`,
    gen(r, level, p) {
      const R = r.pick(ROOTS);
      const mode = level <= 2 ? "meaning" : r.pick(["meaning", "word"]);
      if (mode === "word") {
        const ex = r.pick(R.ex);
        const others = ROOTS.filter((x) => x !== R).flatMap((x) => x.ex);
        return mc(r, { q: `Which word has a root that means ${B(R.m)}?`, correct: ex, wrongs: r.shuffle(others), n: nOpt(level, p),
          hints: [`The root that means "${R.m}" is ${B(R.r)}.`, "Look inside each word for that root."], steps: [`${B(ex)} contains the root ${B(R.r)}, which means "${R.m}".`],
          data: { mode, root: R.r } });
      }
      const exs = r.sample(R.ex, Math.min(2, R.ex.length));
      return mc(r, { q: `The root ${B(R.r)} appears in ${exs.map(I).join(" and ")}. What does ${B(R.r)} mean?`, correct: R.m,
        wrongs: r.shuffle(ROOTS.filter((x) => x !== R).map((x) => x.m)), n: nOpt(level, p),
        hints: ["Think about what the example words have in common.", `What do ${exs.map(I).join(" and ")} have to do with each other?`],
        steps: [`${B(R.r)} means "${R.m}".`, `For example, ${I(exs[0])} has something to do with "${R.m}".`], data: { mode: "meaning", root: R.r } });
    },
  },
  "ee.multiMeaning": {
    lesson: `# Words with more than one meaning
Some words are spelled the same and sound the same but have **different meanings**. These are **multiple-meaning words**.

**bat** can be a flying animal or a stick for hitting a ball. **bark** can be the sound a dog makes or the outside of a tree.

Use the other words in the sentence (the **context**) to decide which meaning is meant.

Example: "The dog's **bark** woke me up." A dog makes the sound, so bark means the sound.`,
    gen(r, level, p) {
      const i = r.int(0, MULTI_MEANING.length - 1), M = MULTI_MEANING[i];
      const k = r.int(0, M.m.length - 1);
      const extra = level >= 2 ? r.shuffle(MULTI_MEANING.filter((x) => x !== M).flatMap((x) => x.m)) : [];
      return mc(r, { q: `Read the sentence: ${I(M.s[k])}\n\nWhat does ${B(M.w)} mean in this sentence?`, correct: M.m[k], wrongs: [...M.m.filter((_, j) => j !== k), ...extra],
        n: Math.max(M.m.length, nOpt(level, p, 4)), hints: [`${B(M.w)} has more than one meaning.`, "Look at the other words in the sentence for clues."],
        steps: [`In this sentence, ${B(M.w)} means ${B(M.m[k])}.`, `The other meaning (${M.m[1 - k]}) does not fit here.`], data: { i, k, word: M.w } });
    },
  },
  "ee.context": {
    lesson: `# Context clues
When you meet a new word, look at the words and sentences around it. These **context clues** can help you figure out what it means.

Clues can be a **definition** right in the sentence, an **example**, a word with the **opposite** meaning, or a **cause and effect**.

Example: "The desert was **arid**; it had not rained there in months." No rain for months is a clue: **arid** means very dry.`,
    gen(r, level, p) {
      const tmax = p.tier || 3;
      const pool = CONTEXT.map((c, i) => ({ c, i })).filter(({ c }) => c[0] <= tmax && c[0] >= tmax - 1);
      const { c, i } = r.pick(pool);
      const word = c[1].match(/\*\*(.+?)\*\*/)[1];
      return mc(r, { q: `${I(c[1])}\n\nWhat does ${B(word)} most likely mean?`, correct: c[2], wrongs: r.shuffle(c[3].slice()), n: Math.min(4, nOpt(level, p)),
        hints: ["Read the whole sentence carefully.", "Which words around it give a clue?", "Try each choice in place of the word."],
        steps: [`The clues in the sentence show that ${B(word)} means ${B(c[2])}.`], data: { i } });
    },
  },


  /* ----------------------------------------------------------- grammar */
  "ee.pos": {
    lesson: (p) => p.young ? (p.pos === "verb" ? `# Action words
An **action word** tells what someone or something **does**. You can act it out!

**run**, **jump**, **swim**, **clap** and **sing** are action words.

Example: "Birds **fly**." Fly is the action word: it's what the birds do.` : `# Naming words
A **naming word** names a **person**, an **animal**, a **place** or a **thing**.

**girl**, **dog**, **park** and **ball** are naming words.

Example: "The **cat** sat on the **mat**." Cat and mat are naming words.`) : `# Parts of speech
Every word in a sentence has a job.

A **noun** names a person, place, animal or thing (girl, park, dog, ball). A **verb** shows an action (jumped, ran). An **adjective** describes a noun (big, red, fluffy).
An **adverb** tells how, when or where something happens; many end in **-ly** (quickly, softly). A **pronoun** takes the place of a noun (he, she, they, it). A **preposition** shows where something is (under, behind, near).

Example: "The fluffy cat slept quietly under the table." cat and table are nouns, fluffy is an adjective, slept is a verb, quietly is an adverb, under is a preposition.`,
    gen(r, level, p) {
      const pos = p.pos || "noun";
      const NAME = { noun: "noun", verb: "verb", adj: "adjective", adv: "adverb", pron: "pronoun", prep: "preposition" };
      if (p.young) {
        const ask = pos === "verb" ? "verb" : "noun";
        const correct = r.pick(YOUNG_LEX[ask]);
        const wrongs = r.shuffle([...(ask === "verb" ? YOUNG_LEX.noun : YOUNG_LEX.verb), ...YOUNG_LEX.adj]);
        const label = (w) => (YOUNG_LEX.noun.includes(w) ? pw(w) : w);
        return mc(r, { q: ask === "verb" ? "Which word is an **action word**? (something you can do)" : "Which word is a **naming word**? (a person, animal, place or thing)",
          correct, wrongs, n: nOpt(level, p), label,
          hints: [ask === "verb" ? "Can you act it out? Then it's an action word." : "Can you see it or touch it? Then it may be a naming word."],
          steps: [ask === "verb" ? `${B(correct)} is something you can do, so it is an action word.` : `${B(correct)} names a thing, animal, place or person, so it is a naming word.`],
          data: { young: true, ask } });
      }
      const T = { noun: [1, 2, 3, 4, 5], verb: [1, 2, 3, 4, 5], adj: [1, 2, 3], adv: [1, 4, 5], pron: [3, 5], prep: [2, 4] }[pos];
      const tpl = r.pick(T);
      const tk = (w, t) => ({ w, t });
      let toks;
      if (tpl === 1) toks = [tk("the", "art"), tk(r.pick(LEX.adj), "adj"), tk(r.pick(ANIM), "noun"), tk(r.pick(LEX.vi), "verb"), tk(r.pick(LEX.adv), "adv")];
      else if (tpl === 2) toks = [tk(r.pick(NAMES), "noun"), tk(r.pick(LEX.vt), "verb"), tk("the", "art"), tk(r.pick(LEX.adj), "adj"), tk(r.pick(THING), "noun"), tk(r.pick(LEX.prep), "prep"), tk("the", "art"), tk(r.pick(PLACE), "noun")];
      else if (tpl === 3) toks = [tk(r.pick(LEX.pronS), "pron"), tk(r.pick(LEX.vt), "verb"), tk("the", "art"), tk(r.pick(LEX.adj), "adj"), tk(r.pick(THING), "noun")];
      else if (tpl === 4) toks = [tk("the", "art"), tk(r.pick(ANIM), "noun"), tk(r.pick(LEX.vi), "verb"), tk(r.pick(LEX.prep), "prep"), tk("the", "art"), tk(r.pick(PLACE), "noun"), tk(r.pick(LEX.adv), "adv")];
      else toks = [tk(r.pick(NAMES), "noun"), tk(r.pick(LEX.vt2), "verb"), tk(r.pick(LEX.pronO), "pron"), tk(r.pick(LEX.adv), "adv")];
      const sentence = cap(toks.map((x) => x.w).join(" ")) + ".";
      const seen = new Set();
      const uniqToks = toks.filter((x) => (seen.has(x.w) ? false : (seen.add(x.w), true)));
      if (p.mode === "multi" && level >= 2) {
        const items = uniqToks.filter((x) => x.t !== "art").map((x) => ({ v: x.w, ok: x.t === pos }));
        return multi(r, { q: `Select **all** the ${NAME[pos]}s in this sentence: ${I(sentence)}`, items,
          hints: [`Remember: ${POS_DEF[pos]}`, "Check each word one at a time."],
          steps: [`The ${NAME[pos]}s are ${uniqToks.filter((x) => x.t === pos).map((x) => B(x.w)).join(", ")}.`], data: { pos, toks } });
      }
      const targets = uniqToks.filter((x) => x.t === pos);
      const correct = r.pick(targets).w;
      const wrongs = r.shuffle(uniqToks.filter((x) => x.t !== pos && (x.t !== "art" || level <= 2)).map((x) => x.w));
      return mc(r, { q: `Which word in this sentence is ${/^[aeiou]/.test(NAME[pos]) ? "an" : "a"} ${B(NAME[pos])}? ${I(sentence)}`, correct, wrongs, n: Math.min(nOpt(level, p), wrongs.length + 1),
        hints: [`Remember: ${POS_DEF[pos]}`, "Try each word and ask what job it does."],
        steps: [`${B(correct)} is ${/^[aeiou]/.test(NAME[pos]) ? "an" : "a"} ${NAME[pos]}: ${POS_DEF[pos]}`], data: { pos, toks } });
    },
  },
  "ee.sva": {
    lesson: `# Subject-verb agreement
The **subject** (who or what the sentence is about) and the **verb** must match.

If the subject is **one** person or thing (he, she, it, the dog, Mia), add **-s** or **-es** to the verb: The dog **runs**. Mia **watches**.

If the subject is **more than one**, or is **I** or **you**, do not add -s: The dogs **run**. I **run**. You **run**.

Special verbs: he **has** / they **have**, she **is** / they **are** / I **am**.`,
    gen(r, level, p) {
      const sub = subjAny(r);
      let verb, comp;
      if (p.be && r.chance(0.35)) { verb = r.pick(["be", "have"]); comp = verb === "be" ? r.pick(["happy today", "at the park", "ready for lunch", "in the garden", "very tired"]) : r.pick(VERB_C.have); }
      else { const v = r.pick(VERBS.filter((x) => x[0] !== "have")); verb = v[0]; comp = r.pick(v.slice(1)); }
      const form = (num) => (verb === "be" ? (num === "I" ? "am" : num === "s" ? "is" : "are") : num === "s" ? s3(verb) : verb);
      const correct = form(sub.num);
      const opts = verb === "be" ? ["am", "is", "are"] : uniq([verb, s3(verb), ingOf(verb)]);
      const why = sub.num === "s" ? `${B(capSubj(sub.s))} is one person or thing, so the verb is ${B(correct)}.` : sub.num === "I" ? `With ${B("I")}, use ${B(correct)}.` :
        sub.num === "you" ? `With ${B("you")}, use ${B(correct)}.` : `${B(capSubj(sub.s))} is more than one, so the verb is ${B(correct)}.`;
      if (level >= 4) {
        const sent = (f) => `${capSubj(sub.s)} ${f} ${comp}.`;
        return mc(r, { q: "Which sentence is correct?", correct: sent(correct), wrongs: r.shuffle(opts.filter((o) => o !== correct).map(sent)), n: opts.length,
          hints: ["Find the subject. Is it one, or more than one?", "One person or thing → verb ends in -s (or is/has)."], steps: [why], data: { s: sub.s, num: sub.num, verb, comp } });
      }
      return mc(r, { q: `Choose the verb that fits: ${I(`${capSubj(sub.s)} [[blank]] ${comp}.`)}`, correct, wrongs: r.shuffle(opts.filter((o) => o !== correct)), n: opts.length,
        hints: ["Find the subject. Is it one, or more than one?", "One person or thing → verb ends in -s (or is/has)."], steps: [why], data: { s: sub.s, num: sub.num, verb, comp } });
    },
  },
  "ee.tense": {
    lesson: (p) => (p.modes || []).includes("perfect") ? `# Perfect tenses
The **present perfect** tells about something that happened at an unknown time before now, or that started in the past and is still true. Use **has** or **have** + the past participle: She **has eaten**. They **have gone**.

Many verbs have special past participles: eat → ate → **eaten**, go → went → **gone**, write → wrote → **written**, see → saw → **seen**.

Use **has** with he, she, it or one person or thing. Use **have** with I, you, we, they or more than one.` : (p.modes || []).includes("progressive") ? `# Progressive tenses
The **progressive** tense tells about an action that is (or was) **in progress**. It uses a form of **be** + a verb ending in **-ing**.

**Present progressive**: I **am reading**. She **is reading**. They **are reading**.
**Past progressive**: I **was reading**. They **were reading**.

Example: Right now, the birds **are singing**. Yesterday at noon, Mia **was eating** lunch.` : `# Verb tenses: past, present, future
Verbs tell **when** something happens.

**Past** (already happened): Yesterday I **walked** to school. Many past verbs end in **-ed**.
**Present** (happens now or usually): I **walk** to school. She **walks** to school.
**Future** (will happen): Tomorrow I **will walk** to school.

Some verbs are **irregular**: their past form is special. go → **went**, eat → **ate**, run → **ran**, see → **saw**.`,
    gen(r, level, p) {
      const modes = p.modes || ["identify"];
      const mode = r.pick(modes);
      const sub = subjAny(r);
      const S = capSubj(sub.s);
      const pres = (v) => (sub.num === "s" ? s3(v) : v);
      if (mode === "identify") {
        const v = r.pick(VERBS.filter((x) => x[0] !== "read"));
        const [verb] = v, comp = r.pick(v.slice(1));
        const forms = { past: `${S} ${pastOf(verb)} ${comp}.`, present: `${S} ${pres(verb)} ${comp}.`, future: `${S} will ${verb} ${comp}.` };
        const ask = r.pick(["past", "present", "future"]);
        return mc(r, { q: `Which sentence tells about the ${B(ask)}?`, correct: forms[ask], wrongs: r.shuffle(Object.keys(forms).filter((k) => k !== ask).map((k) => forms[k])), n: 3,
          hints: ["Past = already happened. Present = happens now. Future = will happen.", ask === "future" ? "Look for the word **will**." : ask === "past" ? "Many past verbs end in -ed." : "Present verbs tell what happens now."],
          steps: [`${I(forms[ask])} tells about the ${ask}.`], data: { mode, s: sub.s, num: sub.num, verb, comp, ask } });
      }
      if (mode === "past" || mode === "irregular") {
        const pool = mode === "past" ? VERBS.filter((x) => !IRR_PAST[x[0]]) : IRR_VERBS;
        const v = r.pick(pool), [verb] = v, comp = r.pick(v.slice(1));
        const correct = pastOf(verb);
        const q = `Yesterday, ${sub.s === "I" ? "I" : sub.s} [[blank]] ${comp}. (${verb})`;
        const hints = ["The word **yesterday** tells us this happened in the past.", mode === "irregular" ? `${B(verb)} is irregular: its past form does not end in -ed.` : "Add -ed, using the spelling rules you know."];
        const steps = [`The past of ${B(verb)} is ${B(correct)}.`, `${cap(`yesterday, ${sub.s === "I" ? "I" : sub.s} ${correct} ${comp}.`)}`];
        if (mode === "past" && level >= 4) return { q: `${I(q)} Type the verb.`, a: textAns(correct), hints, steps, data: { mode, s: sub.s, num: sub.num, verb, comp }, keypad: "text" };
        const wrongs = uniq([verb + "ed", addSuffix(verb, "ed"), pres(verb), ingOf(verb), verb + verb.slice(-1) + "ed", verb]).filter((x) => x !== correct);
        return mc(r, { q: `Choose the verb that fits: ${I(q)}`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4), hints, steps, data: { mode, s: sub.s, num: sub.num, verb, comp } });
      }
      if (mode === "future") {
        const v = r.pick(VERBS), [verb] = v, comp = r.pick(v.slice(1));
        const correct = `will ${verb}`;
        const wrongs = uniq([pastOf(verb), pres(verb), `will ${pres(verb) === verb ? s3(verb) : pres(verb)}`, `willed ${verb}`]).filter((x) => x !== correct);
        return mc(r, { q: `Choose the verb that fits: ${I(`Tomorrow, ${sub.s === "I" ? "I" : sub.s} [[blank]] ${comp}.`)} (${verb})`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
          hints: ["**Tomorrow** tells us this will happen in the future.", "The future uses **will** + the verb."], steps: [`Future tense: will + ${verb} = ${B(correct)}.`],
          data: { mode, s: sub.s, num: sub.num, verb, comp } });
      }
      if (mode === "progressive") {
        const v = r.pick(VERBS.filter((x) => x[0] !== "have")), [verb] = v, comp = r.pick(v.slice(1));
        const past = r.chance(0.5);
        const aux = past ? (sub.num === "s" || sub.num === "I" ? "was" : "were") : sub.num === "I" ? "am" : sub.num === "s" ? "is" : "are";
        const correct = `${aux} ${ingOf(verb)}`;
        const wrongs = r.shuffle(["am", "is", "are", "was", "were"].filter((a) => a !== aux).map((a) => `${a} ${ingOf(verb)}`)).concat([`${aux} ${verb}`]);
        const lead = past ? "Yesterday at noon" : "Right now";
        return mc(r, { q: `Choose the verb that fits: ${I(`${lead}, ${sub.s === "I" ? "I" : sub.s} [[blank]] ${comp}.`)} (${verb})`, correct,
          wrongs: level >= 3 ? wrongs : wrongs.filter((w) => past ? !/^(am|is|are) /.test(w) || true : true), n: nOpt(level, p, 4),
          hints: [past ? "This was happening at a time in the past: use was or were." : "This is happening right now: use am, is or are.", "Then add the -ing form of the verb."],
          steps: [`${past ? "Past" : "Present"} progressive: ${aux} + ${ingOf(verb)} = ${B(correct)}.`], data: { mode, s: sub.s, num: sub.num, verb, comp, past } });
      }
      // perfect
      const v = r.pick(PP_VERBS), [verb] = v, comp = r.pick(v.slice(1));
      const aux = sub.num === "s" ? "has" : "have", other = aux === "has" ? "have" : "has";
      const correct = `${aux} ${PP[verb]}`;
      const wrongs = uniq([`${aux} ${IRR_PAST[verb]}`, `${aux} ${addSuffix(verb, "ed")}`, `${other} ${PP[verb]}`, `${aux} ${verb}`]).filter((x) => x !== correct);
      return mc(r, { q: `Choose the verb that fits: ${I(`By now, ${sub.s === "I" ? "I" : sub.s} [[blank]] ${comp}.`)} (${verb})`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
        hints: [`Use ${B("has")} with one person or thing, ${B("have")} with I, you or more than one.`, `The past participle of ${B(verb)} is special.`],
        steps: [`Present perfect: ${aux} + ${PP[verb]} (${verb} → ${IRR_PAST[verb]} → ${PP[verb]}).`, `So the answer is ${B(correct)}.`], data: { mode, s: sub.s, num: sub.num, verb, comp } });
    },
  },
  "ee.sentence": {
    lesson: (p) => p.mode === "runon" || p.mode === "fix" ? `# Run-on sentences
A **run-on sentence** joins two complete sentences without the right punctuation.

Run-on: The dog barked the cat ran away.

Fix it by making two sentences (The dog barked. The cat ran away.) or by using a comma and a joining word (The dog barked, and the cat ran away.).

A comma alone is not enough: "The dog barked, the cat ran away" is still incorrect.` : `# Complete sentences and fragments
A **complete sentence** has two parts: a **subject** (who or what) and a **predicate** (what the subject does). It tells a complete thought.

Complete: **The puppy** **ran to the bus stop.**

A **fragment** is missing a part or is not a complete thought:
- "The puppy." (no action)
- "Ran to the bus stop." (who ran?)
- "Because the puppy ran to the bus stop." (and then what?)`,
    gen(r, level, p) {
      const mode = p.mode || "is";
      const [s1, s2] = r.sample(SNP, 2), [v1, v2] = r.sample(PREDS, 2).map((x) => x[1]), d = r.pick(DEP);
      const base = { s: s1, v: v1, s2, v2, d };
      const lab = (o) => renderSentence(o.k, base);
      if (mode === "runon" || mode === "fix") {
        if (mode === "runon") {
          const opts = [{ k: "runon" }, { k: "compound" }, { k: "two" }, { k: "complete" }];
          return mc(r, { q: "Which of these is a **run-on sentence**?", correct: opts[0], wrongs: r.shuffle(opts.slice(1)), n: Math.min(4, nOpt(level, p)), label: lab,
            hints: ["A run-on squeezes two sentences together with no punctuation between them.", "Look for two subjects and two actions with nothing joining them."],
            steps: [`${I(lab(opts[0]))} has two complete thoughts with nothing between them, so it is a run-on.`], data: { mode, ...base } });
        }
        const opts = [{ k: "two" }, { k: "splice" }, { k: "badsplit" }, { k: "andcomma" }];
        return mc(r, { q: `What is the best way to fix this run-on sentence? ${I(renderSentence("runon", base))}`, correct: opts[0], wrongs: r.shuffle(opts.slice(1)),
          n: Math.min(4, nOpt(level, p)), label: lab, hints: ["Find where the first complete thought ends.", "A comma alone cannot join two sentences."],
          steps: [`Split it into two sentences: ${I(lab(opts[0]))}`], data: { mode, ...base } });
      }
      const frag = ["subj", "pred", "dep"].filter((k) => level >= 3 || k !== "dep");
      if (mode === "pick") {
        return mc(r, { q: "Which is a **complete sentence**?", correct: { k: "complete" }, wrongs: r.shuffle(frag.map((k) => ({ k }))), n: Math.min(frag.length + 1, nOpt(level, p)), label: lab,
          hints: ["A complete sentence tells who or what AND what they did.", "Watch out for words like because or when that leave a thought unfinished."],
          steps: [`${I(lab({ k: "complete" }))} has a subject (${s1.toLowerCase()}) and a predicate (${v1}), and it is a complete thought.`], data: { mode, ...base } });
      }
      const k = r.chance(0.45) ? "complete" : r.pick(frag);
      const correct = k === "complete" ? "a complete sentence" : "a fragment";
      const why = { complete: "It has a subject and a predicate and tells a complete thought.", subj: "It names someone but does not say what they did.",
        pred: "It tells an action but not who did it.", dep: `It starts with "${d}", so the thought is not finished.` }[k];
      return mc(r, { q: `Is this a complete sentence or a fragment? ${I(renderSentence(k, base))}`, correct, wrongs: ["a complete sentence", "a fragment"], n: 2,
        hints: ["Does it tell who or what?", "Does it tell what they did, as a complete thought?"], steps: [why, `So it is ${B(correct)}.`], data: { mode, shown: k, ...base } });
    },
  },
  "ee.stype": {
    lesson: `# Kinds of sentences
A **statement** tells something. It ends with a period ( . ): The sun is hot.

A **question** asks something. It ends with a question mark ( ? ): Is the sun hot?

A **command** tells someone to do something. It usually ends with a period: Put on your hat.

An **exclamation** shows strong feeling. It ends with an exclamation point ( ! ): What a hot day!`,
    gen(r, level, p) {
      const types = p.types || ["statement", "question"];
      const mode = p.mode || "type";
      const pool = mode === "mark" ? types.filter((t) => t !== "command") : types;
      const kind = r.pick(pool);
      const S = r.pick(SNP), lcS = lcNP(S), pr = r.pick(PREDS);
      let text;
      if (kind === "statement") text = `${S} ${pr[1]}.`;
      else if (kind === "question") text = `${r.pick(["Did", "Can", "Will"])} ${lcS} ${pr[0]}?`;
      else if (kind === "command") text = `${r.pick(COMMANDS)}.`;
      else { const [adj, noun] = r.pick(EXCL); text = r.pick([`What a ${adj} ${noun}!`, `Wow, that ${noun} is so ${adj}!`]); }
      if (mode === "mark") {
        const MARK = { statement: ".", question: "?", exclamation: "!" };
        const NAMEM = { ".": "period ( . )", "?": "question mark ( ? )", "!": "exclamation point ( ! )" };
        const marks = uniq(pool.map((t) => MARK[t]).concat([".", "?"]));
        return mc(r, { q: `Which end mark belongs at the end? ${I(text.slice(0, -1) + " [[blank]]")}`, correct: MARK[kind], wrongs: r.shuffle(marks.filter((m) => m !== MARK[kind])),
          n: marks.length, label: (m) => NAMEM[m], hints: ["Is it telling, asking, or showing strong feeling?", "Questions often start with words like did, can or will."],
          steps: [`This sentence is ${kind === "exclamation" ? "an exclamation" : "a " + kind}, so it ends with a ${NAMEM[MARK[kind]]}.`], data: { mode, kind, text } });
      }
      return mc(r, { q: `What kind of sentence is this? ${I(text)}`, correct: kind, wrongs: r.shuffle(types.filter((t) => t !== kind)), n: types.length,
        hints: ["Does it tell, ask, give an order, or show strong feeling?", "Look at the end mark and the first word."],
        steps: [{ statement: "It tells something and ends with a period.", question: "It asks something and ends with a question mark.",
          command: "It tells someone to do something.", exclamation: "It shows strong feeling and ends with an exclamation point." }[kind], `So it is ${kind === "exclamation" ? "an" : "a"} ${B(kind)}.`],
        data: { mode, kind, text } });
    },
  },
  "ee.conj": {
    lesson: (p) => p.mode === "sub" ? `# Joining ideas: although, since, until
Some joining words start a sentence and show how two ideas connect.

**Although** shows a surprise or contrast: **Although** it was cold, we swam in the lake.
**Since** gives a reason: **Since** it was late, we went home.
**Until** shows when something stops: **Until** the bell rings, stay in your seat.

Put a comma after the first part when the joining word starts the sentence.` : `# Conjunctions
A **conjunction** is a joining word. It connects ideas.

**but** shows a contrast: I like peas, **but** I don't like carrots.
**so** shows a result: It was dark, **so** I turned on the light.
**because** gives a reason: I turned on the light **because** it was dark.
**or** gives a choice: Do you want milk, **or** do you want juice?`,
    gen(r, level, p) {
      if (p.mode === "sub") {
        const i = r.int(0, SUB_PAIRS.length - 1), [c, A, Bc] = SUB_PAIRS[i];
        return mc(r, { q: `Choose the best joining word: ${I(`[[blank]] ${A}, ${Bc}.`)}`, correct: c, wrongs: r.shuffle(["Although", "Since", "Until"].filter((x) => x !== c)), n: 3,
          hints: ["How are the two ideas connected? Surprise, reason, or time?"], steps: [`${B(c)}: ${SUB_REL[c]}.`, `${c} ${A}, ${Bc}.`], data: { mode: "sub", i } });
      }
      const i = r.int(0, CONJ_PAIRS.length - 1), [c, A, Bc] = CONJ_PAIRS[i];
      const end = /^(Should|Do|Can)\b/.test(A) ? "?" : ".";
      const sent = c === "because" ? `${A} [[blank]] ${Bc}${end}` : `${A}, [[blank]] ${Bc}${end}`;
      const REL = { but: "the second idea is a surprise or contrast", so: "the second idea is a result of the first", because: "the second idea is the reason for the first", or: "the sentence gives a choice" };
      return mc(r, { q: `Choose the conjunction that fits best: ${I(sent)}`, correct: c, wrongs: r.shuffle(["but", "so", "because", "or"].filter((x) => x !== c)), n: level >= 3 ? 4 : 3,
        hints: ["Read the sentence with each word.", "Is the second part a contrast, a result, a reason, or a choice?"],
        steps: [`Here ${REL[c]}, so we use ${B(c)}.`], data: { mode: "coord", i } });
    },
  },
  "ee.pronoun": {
    lesson: `# Pronouns
A **pronoun** takes the place of a noun so we don't repeat it.

Doing the action (subject): **he, she, it, we, they**. Grandpa reads → **He** reads.
Receiving the action (object): **him, her, it, us, them**. I helped Grandma → I helped **her**.
Showing who owns something (possessive): **his, her, its, our, their**. Ben's hat → **his** hat.

Use **it/its** for one animal or thing, and **they/them/their** for more than one.`,
    gen(r, level, p) {
      const modes = p.modes || ["subj"];
      const mode = r.pick(modes);
      const PR = { subj: { m: "He", f: "She", n: "It", p: "They", w: "We" }, obj: { m: "him", f: "her", n: "it", p: "them", w: "us" }, poss: { m: "his", f: "her", n: "its", p: "their" } }[mode];
      const kinds = Object.keys(PR);
      const kind = r.pick(kinds);
      const np = r.pick(mode === "obj" && kind === "w" ? ["Mom and me", "Leo and me", "my friends and me"] : PRON_NP[kind]);
      let q;
      if (mode === "subj") { const pr = r.pick(kind === "n" ? PREDS.filter((_, i) => [0, 2, 3, 7, 8].includes(i)) : PREDS); q = `${B(cap(np))} ${pr[1]}.`; }
      else if (mode === "obj") q = `${r.pick(NAMES)} ${r.pick(["waved to", "smiled at", "looked at", "sat with"])} ${B(np)}.`;
      else { const thing = r.pick(kind === "p" ? ["tent", "kite", "garden", "boat"] : ["hat", "bowl", "bike", "blanket", "book"]); q = `That is ${B(possOf(np))} ${thing}.`; }
      const correct = PR[kind];
      const wrongs = r.shuffle(uniq(Object.values(PR)).filter((x) => x !== correct));
      return mc(r, { q: `Which pronoun can take the place of the words in bold? ${I(q)}`, correct, wrongs, n: nOpt(level, p, 4),
        hints: ["Is it a boy or man, a girl or woman, one animal or thing, or more than one?", mode === "subj" ? "The bold words do the action." : mode === "obj" ? "The bold words receive the action." : "The bold words show who owns something."],
        steps: [`${B(np)} → ${B(correct)}.`], data: { mode, kind, np } });
    },
  },
  "ee.adjComp": {
    lesson: `# Comparing with adjectives
Use **-er** to compare **two** things and **-est** to compare **three or more**.

tall → tall**er** → tall**est**. Leo is taller than Sam. Ivy is the tallest of all.

Spelling rules: big → bigger (double the last letter), nice → nicer (drop e), happy → happier (y to i).
Long adjectives use **more** and **most**: more beautiful, most beautiful.
Special ones: good → better → best; bad → worse → worst.`,
    gen(r, level, p) {
      const [adj, cls] = r.pick(ADJ_CMP);
      const sup = p.form === "er" ? false : p.form === "est" ? true : r.chance(0.5);
      const correct = compOf(adj, sup);
      const F = ADJ_FRAMES[cls];
      const [n1, n2] = r.sample(NAMES, 2);
      const frame = (sup ? F[1] : F[0]).replace("{a}", n1).replace("{b}", n2);
      const wrongs = uniq([adj + (sup ? "est" : "er"), (sup ? "most " : "more ") + adj, compOf(adj, !sup), (sup ? "more " : "most ") + adj,
        adj + adj.slice(-1) + (sup ? "est" : "er"), (sup ? "most " : "more ") + compOf(adj, false)]).filter((x) => x !== correct);
      const hints = [sup ? "Three or more are being compared: use -est or most." : "Two things are being compared: use -er or more.",
        IRR_CMP[adj] ? `${B(adj)} has special forms.` : LONG_ADJ.includes(adj) ? `${B(adj)} is a long word.` : "Check the spelling rules: double, drop e, or y to i."];
      const steps = [`${sup ? "Superlative" : "Comparative"} of ${B(adj)}: ${B(correct)}.`];
      if (level >= 4 && !LONG_ADJ.includes(adj)) return { q: `${I(frame)} (${adj}) Type the missing word.`, a: textAns(correct), hints, steps, data: { adj, sup, cls }, keypad: "text" };
      return mc(r, { q: `Choose the word that fits: ${I(frame)} (${adj})`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4), hints, steps, data: { adj, sup, cls } });
    },
  },

  /* ------------------------------------------------------- punctuation */
  "ee.capital": {
    lesson: `# Capital letters
Use a **capital letter**:
- at the **beginning** of every sentence,
- for the word **I**,
- for **names** of people and pets (Mia, Rex),
- for **days** and **months** (Monday, July),
- for **cities, states and countries** (Denver, Texas).

Example: On Monday, Mia and I went to Denver.`,
    gen(r, level, p) {
      const lv = p.lv || "k";
      const tpls = lv === "k" ? CAP_T.k : lv === "1" ? CAP_T[1] : [...CAP_T[1], ...CAP_T[2]];
      const tpl = r.pick(tpls);
      const [city, state] = r.pick(PLACES);
      const fill = { name: r.pick(NAMES), day: r.pick(DAYS), month: r.pick(MONTHS), pet: r.pick(PETS), city, state };
      const end = /^can /.test(tpl) ? "?" : ".";
      const toks = tpl.split(" ").map((raw, idx) => {
        const m = raw.match(/^\{(\w+)\}(\W*)$/);
        if (m) return { w: fill[m[1]].toLowerCase(), cap: true, p: m[2] };
        const m2 = raw.match(/^([a-z']+)(\W*)$/);
        return { w: m2[1], cap: idx === 0 || m2[1] === "i", p: m2[2] };
      });
      toks[0].cap = true;
      const capIdx = toks.map((t, i) => (t.cap ? i : -1)).filter((i) => i >= 0);
      const plainIdx = toks.map((t, i) => (!t.cap ? i : -1)).filter((i) => i >= 0);
      const mode = p.mode === "find" || (p.mode === "mix" && r.chance(0.5)) ? "find" : "pick";
      if (mode === "find") {
        const err = r.pick(capIdx);
        const shown = renderCaps(toks, [err], end);
        const wrongs = r.shuffle(plainIdx).map((i) => i);
        const lab = (i) => toks[i].w;
        return mc(r, { q: `Which word should begin with a capital letter? ${I(shown)}`, correct: err, wrongs, n: Math.min(nOpt(level, p, 4), plainIdx.length + 1), label: lab,
          hints: ["Check the first word, the word I, and names of people, pets, days, months and places."],
          steps: [`${B(cap(toks[err].w))} needs a capital letter: ${err === 0 ? "it begins the sentence" : toks[err].w === "i" ? "the word I is always a capital" : "it is a name"}.`,
            `Correct: ${I(renderCaps(toks, [], end))}`], data: { mode, toks, end } });
      }
      const flips = [...r.shuffle(capIdx).map((i) => [i]), ...r.shuffle(plainIdx).slice(0, level >= 3 ? 2 : 0).map((i) => [i])];
      const wrongs = level >= 3 ? flips : flips.filter((f) => toks[f[0]].cap);
      if (level >= 5 && capIdx.length >= 2) wrongs.unshift(r.sample(capIdx, 2));
      return mc(r, { q: "Which sentence uses capital letters correctly?", correct: [], wrongs, n: nOpt(level, p, 4), label: (f) => renderCaps(toks, f, end),
        hints: ["Check the first word, the word I, and names of people, pets, days, months and places.", "Other words stay lowercase."],
        steps: [`${I(renderCaps(toks, [], end))} is correct.`, `Capitals: ${capIdx.map((i) => B(cap(toks[i].w))).join(", ")}.`], data: { mode, toks, end } });
    },
  },
  "ee.commas": {
    lesson: `# Commas
A comma ( , ) tells the reader to pause. Use commas:

- between items in a **list**: I like red, blue, and green.
- in **dates**: May 4, 2021 (between the day and the year), and after the day of the week: Saturday, May 4.
- between a **city and state**: Denver, Colorado.
- after the **greeting** and **closing** of a letter: Dear Ava, ... Your friend,
- after an **introductory word**: Yes, I can come.
- before **and, but, so, or** when they join two sentences: I ran, but I missed the bus.
- when you **speak to someone** by name: Leo, please sit down.`,
    gen(r, level, p) {
      const kind = r.pick(p.kinds || ["list"]);
      const d = { kind };
      if (kind === "list") { const [frame, bank] = r.pick(LIST_FRAMES); d.frame = frame; d.items = r.sample(bank, level >= 4 ? 4 : 3); }
      else if (kind === "date") { d.m = r.pick(MONTHS); d.d = r.int(1, 28); d.y = r.int(1990, 2030); }
      else if (kind === "daydate") { d.day = r.pick(DAYS); d.m = r.pick(MONTHS); d.d = r.int(1, 28); }
      else if (kind === "address") { [d.city, d.state] = r.pick(PLACES); d.name = r.pick(NAMES); }
      else if (kind === "greeting") d.who = r.pick(["Grandpa", "Aunt Rosa", "Ms. Park", "Uncle Ray", "Mr. Diaz", ...NAMES]);
      else if (kind === "closing") d.c = r.pick(["Your friend", "Your pal", "Best wishes", "With love", "Your student"]);
      else if (kind === "intro") { const x = r.pick(INTROS); d.w = x[0]; d.cl = x[1]; }
      else if (kind === "compound") { const x = r.pick(CONJ_PAIRS.filter((c) => c[0] !== "because")); [d.c, d.a, d.b] = x; }
      else if (kind === "direct") { d.name = r.pick(NAMES); d.cmd = r.pick(COMMANDS).replace(/^Please /, "").replace(/^./, (c) => c.toLowerCase()); }
      const forms = COMMA_FORMS[kind];
      const lab = (f) => renderComma(d, f);
      const q = kind === "greeting" ? "Which letter greeting is written correctly?" : kind === "closing" ? "Which letter closing is written correctly?" : "Which sentence uses commas correctly?";
      return mc(r, { q, correct: "ok", wrongs: r.shuffle(forms.filter((f) => f !== "ok")), n: Math.min(forms.length, nOpt(level, p, 4)), label: lab,
        hints: [COMMA_HINT[kind], "Read each one aloud and pause at each comma. Does the pause make sense?"],
        steps: [`${I(lab("ok"))}`, COMMA_HINT[kind]], data: d });
    },
  },
  "ee.apos": {
    lesson: `# Apostrophes
An **apostrophe** ( ' ) has two big jobs.

1. **Contractions**: two words squeezed into one. The apostrophe takes the place of the missing letters. do not → **don't**, I am → **I'm**, they are → **they're**. (Special: will not → **won't**.)

2. **Possessives**: showing who owns something. For one owner, add **'s**: the dog**'s** bone. For more than one owner ending in s, add just **'**: the dogs**'** bowls. For plurals that don't end in s, add **'s**: the children**'s** toys.`,
    gen(r, level, p) {
      const mode = r.pick(p.modes || ["contract"]);
      if (mode === "contract" || mode === "expand") {
        const i = r.int(0, CONTR.length - 1), [a, b, c] = CONTR[i];
        if (mode === "expand") {
          const wrongs = r.shuffle(CONTR.filter((x) => x !== CONTR[i] && (x[0] === a || x[1] === b)).map((x) => `${x[0]} ${x[1]}`)).concat(r.shuffle(CONTR.map((x) => `${x[0]} ${x[1]}`)));
          return mc(r, { q: `Which two words make the contraction ${B(c)}?`, correct: `${a} ${b}`, wrongs, n: nOpt(level, p, 4),
            hints: ["The apostrophe shows where letters were taken out.", `What letters could go where the apostrophe is in ${B(c)}?`], steps: [`${B(c)} = ${B(`${a} ${b}`)}.`], data: { mode, i } });
        }
        const bare = c.replace("'", ""), k = c.indexOf("'");
        const wrongs = uniq([bare, bare.slice(0, k - 1) + "'" + bare.slice(k - 1), bare.slice(0, k + 1) + "'" + bare.slice(k + 1), c + "'", `${a}'${b}`]).filter((x) => x !== c && x !== bare + "'" + "");
        return mc(r, { q: `What is the contraction for ${B(`${a} ${b}`)}?`, correct: c, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
          hints: ["Squeeze the two words together and leave out some letters.", "The apostrophe goes exactly where the letters are missing."],
          steps: [`${a} ${b} → ${B(c)}${a === "will" ? " (a special one!)" : ""}.`], data: { mode, i } });
      }
      const grp = r.pick(level <= 2 ? ["s"] : level <= 3 ? ["s", "p"] : ["s", "p", "i"]);
      const [owner, thing] = r.pick(POSS_OWNERS[grp]);
      const correct = `${possOf(owner)} ${thing}`;
      const stem = grp === "p" ? owner.slice(0, -1) : owner;
      const wrongs = uniq([`${owner}'s ${thing}`, `${owner}s' ${thing}`, `${owner}s ${thing}`, `${stem}'s ${thing}`, `${owner}' ${thing}`, `${owner} ${thing}`]).filter((x) => x !== correct);
      const belong = grp === "s" ? "belongs" : "belong";
      return mc(r, { q: `Which shows the ${thing} that ${belong} to ${owner}?`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
        hints: ["Is there one owner or more than one?", grp === "p" ? "The owner is plural and already ends in s: add just an apostrophe." : "Add apostrophe + s to the owner."],
        steps: [grp === "s" ? `One owner: add 's → ${B(correct)}.` : grp === "p" ? `More than one owner ending in s: add ' → ${B(correct)}.` : `Plural that doesn't end in s: add 's → ${B(correct)}.`],
        data: { mode: "poss", owner, thing, grp } });
    },
  },
  "ee.quotes": {
    lesson: `# Quotation marks
**Quotation marks** ( " " ) go around the exact words someone says.

When the speaker comes first, put a comma after the speaking word: Mia said, **"I found a frog."**
When the speaker comes last, end the spoken part with a comma (or ? or !) inside the quotation marks: **"I found a frog,"** Mia said.

End marks and commas go **inside** the closing quotation marks.`,
    gen(r, level, p) {
      const pos = p.pos === "both" ? r.pick(["before", "after"]) : p.pos || "before";
      const kind = r.pick(["s", "q", "e"]);
      const text = r.pick(QUOTE_TEXT[kind]);
      const d = { pos, name: r.pick(NAMES), verb: { s: "said", q: "asked", e: "shouted" }[kind], text, mark: { s: ".", q: "?", e: "!" }[kind] };
      const forms = ["ok", "outside", "nocomma", "wrap"];
      const lab = (f) => renderQuote(d, f);
      return mc(r, { q: "Which sentence uses quotation marks and punctuation correctly?", correct: "ok", wrongs: r.shuffle(forms.slice(1)), n: nOpt(level, p, 4), label: lab,
        hints: ["Quotation marks go around only the words that are spoken.", "Commas and end marks go inside the closing quotation mark."],
        steps: [`${I(lab("ok"))}`, pos === "before" ? "A comma follows the speaking word, and the end mark is inside the quotes." : "The spoken part ends with a comma (or ? or !) inside the quotes."], data: d });
    },
  },

  /* ----------------------------------------------------------- reading */
  "ee.passage": {
    lesson: (p) => READ_LESSON[p.type] || READ_LESSON.detail,
    gen(r, level, p) {
      const type = p.type || "detail";
      const keysOf = (P) => (type === "detail" ? ["detail", "detail2"].filter((k) => P.q[k]) : P.q[type] ? [type] : []);
      const list = PASSAGES.map((P, i) => ({ P, i })).filter(({ P }) => P.b === p.band && keysOf(P).length)
        .sort((a, b) => a.P.x.join(" ").length - b.P.x.join(" ").length || a.i - b.i);
      const w = Math.max(3, Math.ceil(list.length * 0.6));
      const start = Math.round(((list.length - w) * (level - 1)) / 4);
      const { P, i } = r.pick(list.slice(start, start + w));
      const key = r.pick(keysOf(P));
      const head = `# ${P.t}\n\n${passageText(P)}\n\n`;
      if (type === "seq") {
        const ev = P.q.seq;
        const keep = level <= 2 && ev.length > 3 ? r.sample([0, 1, 2, 3].slice(0, ev.length), 3).sort((a, b) => a - b) : ev.map((_, j) => j);
        return ordered(r, { q: head + "Put these events in the order they happened.", items: keep.map((j) => ev[j]),
          hints: ["Find each event in the story.", "What happened first? What happened last?"], steps: [`The order is: ${keep.map((j) => ev[j]).join(" → ")}`],
          data: { band: p.band, type, i, key, keep } });
      }
      const arr = P.q[key];
      const generic = ["main", "purpose", "theme"].includes(key);
      const qq = generic ? { main: P.f ? "What is this story mostly about?" : "What is this text mostly about?", purpose: "Why did the author most likely write this?",
        theme: "Which sentence best states the lesson or theme of this story?" }[key] : arr[0];
      const ans = generic ? arr[0] : arr[1], wr = generic ? arr.slice(1) : arr.slice(2);
      return mc(r, { q: head + qq, correct: ans, wrongs: r.shuffle(wr.slice()), n: L(level, [3, 3, 4, 4, 4]),
        hints: READ_HINT[type] || READ_HINT.detail, steps: [READ_STEP[type] || READ_STEP.detail, `The best answer is ${B(ans)}.`], data: { band: p.band, type, i, key } });
    },
  },
  "ee.factOp": {
    lesson: `# Fact or opinion?
A **fact** is something that can be proven true. You could check it in a book or by measuring or watching.

An **opinion** tells what someone thinks or feels. Other people might disagree.

Opinion clue words: **best, worst, favorite, beautiful, boring, should, fun, scary**.

Fact: A spider has eight legs. Opinion: Spiders are the scariest animals.`,
    gen(r, level, p) {
      const mode = level >= 4 && p.multi ? "multi" : level <= 1 ? "is" : "which";
      if (mode === "multi") {
        const nf = r.int(1, 3), no = r.int(1, 3);
        const items = [...r.sample(FACTS, nf).map((v) => ({ v, ok: false })), ...r.sample(OPINIONS, no).map((v) => ({ v, ok: true }))];
        return multi(r, { q: "Select **all** the sentences that are **opinions**.", items,
          hints: ["Could you prove it true? Then it's a fact.", "Does it tell what someone thinks or feels? Then it's an opinion."],
          steps: ["Opinions tell feelings or beliefs that people could disagree with; facts can be checked."], data: { mode } });
      }
      if (mode === "is") {
        const isF = r.chance(0.5), s = r.pick(isF ? FACTS : OPINIONS);
        return mc(r, { q: `Is this a fact or an opinion? ${I(s)}`, correct: isF ? "fact" : "opinion", wrongs: ["fact", "opinion"], n: 2,
          hints: ["Can it be proven true?", "Would everyone agree, or could someone think differently?"],
          steps: [isF ? "This can be checked and proven, so it is a fact." : "This tells what someone thinks or feels, so it is an opinion."], data: { mode, s } });
      }
      const ask = r.pick(["fact", "opinion"]);
      const correct = r.pick(ask === "fact" ? FACTS : OPINIONS);
      return mc(r, { q: `Which sentence is ${ask === "fact" ? "a" : "an"} ${B(ask)}?`, correct, wrongs: r.shuffle((ask === "fact" ? OPINIONS : FACTS).slice()), n: nOpt(level, p, 4),
        hints: ["A fact can be proven. An opinion is what someone thinks or feels."], steps: [`${I(correct)} is ${ask === "fact" ? "a fact: it can be proven" : "an opinion: people could disagree"}.`],
        data: { mode, ask } });
    },
  },
  "ee.feature": {
    lesson: (p) => p.set === "book" ? `# Parts of a book
The **cover** is the front of the book. The **title** is the name of the book.

The **author** writes the words. The **illustrator** draws the pictures.

The **spine** is the edge that holds the pages together, and it faces out on a library shelf.` : `# Text features
Nonfiction books use **text features** to help readers find and understand information.

A **table of contents** (at the front) lists chapters and pages. An **index** (at the back) lists topics in ABC order. A **glossary** gives meanings of key words.
**Headings** tell what a section is about. **Captions** explain pictures. **Bold words** are important. **Diagrams** label parts, **maps** show places, **timelines** show events in order, and **charts** organize facts.`,
    gen(r, level, p) {
      const F = FEATURES[p.set || "text"];
      const k = r.int(0, F.length - 1), [name, desc] = F[k];
      const mode = level >= 3 && r.chance(0.5) ? "desc" : "name";
      if (mode === "desc") return mc(r, { q: p.set === "book" ? `What is the ${B(name)} of a book?` : `What does a ${B(name)} do?`, correct: desc,
        wrongs: r.shuffle(F.filter((_, j) => j !== k).map((x) => x[1])), n: nOpt(level, p, 4), hints: ["Think about where you see it and what it helps you do."],
        steps: [`The ${name}: ${desc}.`], data: { set: p.set || "text", k, mode } });
      return mc(r, { q: p.set === "book" ? `What do we call ${desc}?` : `Which text feature ${desc}?`, correct: name, wrongs: r.shuffle(F.filter((_, j) => j !== k).map((x) => x[0])),
        n: nOpt(level, p, 4), hints: ["Picture a book in your hands. Where would you look?"], steps: [`The ${B(name)}: ${desc}.`], data: { set: p.set || "text", k, mode: "name" } });
    },
  },
  "ee.purpose": {
    lesson: `# Author's purpose
Authors write for a reason. Remember **P.I.E.**:
- **Persuade**: to convince you to think or do something (ads, posters, letters asking for change).
- **Inform**: to teach you facts (news, science books, reports).
- **Entertain**: to tell a story or make you laugh or feel something (stories, poems, comics).

Ask yourself: "Is the author trying to change my mind, teach me, or entertain me?"`,
    gen(r, level, p) {
      const i = r.int(0, PURPOSE_BANK.length - 1), [what, pur] = PURPOSE_BANK[i];
      return mc(r, { q: `Why would an author most likely write ${what}?`, correct: pur, wrongs: ["entertain", "inform", "persuade"].filter((x) => x !== pur), n: 3, label: (x) => PURPOSE_LABEL[x],
        hints: ["Persuade = change your mind. Inform = teach facts. Entertain = tell a story or make you smile."], steps: [`This would be written ${B(PURPOSE_LABEL[pur])}.`], data: { i } });
    },
  },

  /* -------------------------------------------------------- literature */
  "ee.story": {
    lesson: `# Story elements
Every story has some important parts:
- **Characters**: who the story is about. The **main character** is the most important one.
- **Setting**: where and when the story happens.
- **Problem**: the trouble the character faces.
- **Solution**: how the problem gets solved.

Example: In a story where a puppy at the beach loses a ball and a crab helps find it, the puppy is the main character, the beach is the setting, losing the ball is the problem, and the crab's help is the solution.`,
    gen(r, level, p) {
      const modes = p.modes || ["char", "setting"];
      const mode = r.pick(modes);
      const ci = r.int(0, ST_CHARS.length - 1), si = r.int(0, ST_SETS.length - 1), pi = r.int(0, ST_PROBS.length - 1);
      const [ch, pron] = ST_CHARS[ci];
      const short = shortName(ch);
      const story = `Once, ${ch} lived in ${ST_SETS[si]}. One day, ${short} ${ST_PROBS[pi][0]}. So ${pron} ${ST_PROBS[pi][1]}. In the end, ${short} felt happy and proud.`;
      if (mode === "term") {
        const TERMS = [["character", "who the story is about"], ["setting", "where and when the story happens"], ["problem", "the trouble the character faces"], ["solution", "how the trouble gets fixed"]];
        const k = r.int(0, 3);
        return mc(r, { q: `Which story element is ${B(TERMS[k][1])}?`, correct: TERMS[k][0], wrongs: r.shuffle(TERMS.filter((_, j) => j !== k).map((x) => x[0])), n: 4,
          hints: ["Who? Where and when? What goes wrong? How is it fixed?"], steps: [`The ${B(TERMS[k][0])} is ${TERMS[k][1]}.`], data: { mode, k } });
      }
      const Q = { char: "Who is the main character?", setting: "Where does the story take place?", problem: `What is ${short}'s problem?`, solution: "How is the problem solved?" }[mode];
      let correct, wrongs;
      if (mode === "char") { correct = short; wrongs = r.shuffle(ST_CHARS.filter((_, j) => j !== ci).map((x) => shortName(x[0]))); }
      else if (mode === "setting") { correct = ST_SETS[si]; wrongs = r.shuffle(ST_SETS.filter((_, j) => j !== si)); }
      else if (mode === "problem") { correct = `${short} ${ST_PROBS[pi][0]}.`; wrongs = r.shuffle(ST_PROBS.filter((_, j) => j !== pi).map((x) => `${short} ${x[0]}.`)); }
      else { correct = `${cap(pron)} ${ST_PROBS[pi][1]}.`; wrongs = r.shuffle(ST_PROBS.filter((_, j) => j !== pi).map((x) => `${cap(pron)} ${x[1]}.`)); }
      return mc(r, { q: `${story.split(". ").map((s) => "> " + s.replace(/\.$/, "") + ".").join("\n")}\n\n${Q}`, correct, wrongs, n: nOpt(level, p, 4),
        hints: [{ char: "Who is the story mostly about?", setting: "Look for where the character lives.", problem: "What goes wrong?", solution: "What does the character do to fix it?" }[mode]],
        steps: [`The ${mode === "char" ? "main character" : mode} is ${B(correct)}.`], data: { mode, ci, si, pi } });
    },
  },
  "ee.genre": {
    lesson: `# Genres
A **genre** is a kind of writing.

**Fiction** is made up: **realistic fiction** could really happen; **fantasy** has magic; **science fiction** uses future science or space; a **fairy tale** has magic and often starts "Once upon a time"; a **fable** is a short story, often with animals, that teaches a lesson; a **mystery** has a puzzle to solve.

**Nonfiction** is true: **informational text** gives facts; a **biography** is the true story of someone's life written by another person; an **autobiography** is written by the person themself.

A **poem** uses lines and stanzas; a **play** is written to be acted out.`,
    gen(r, level, p) {
      const i = r.int(0, GENRES.length - 1), [desc, g] = GENRES[i];
      const all = uniq(GENRES.map((x) => x[1]));
      return mc(r, { q: `What genre is this book most likely? ${I(desc)}`, correct: g, wrongs: r.shuffle(all.filter((x) => x !== g && !(GENRE_CONFLICT[g] || []).includes(x))), n: nOpt(level, p, 4),
        hints: ["Is it true or made up?", "Look for clues like magic, a lesson, a puzzle, facts or someone's life story."], steps: [`The clues show it is ${B(g)}.`], data: { i } });
    },
  },
  "ee.poem": {
    lesson: `# Poems
A **poem** is written in **lines**. A group of lines is a **stanza**, like a paragraph in a story.

Many poems **rhyme**: words at the ends of lines share the same ending sound (cat / mat). Poems also have **rhythm**, a beat you can clap.

Poets choose words carefully to paint pictures in your mind and help you feel something.`,
    gen(r, level, p) {
      const band = p.band || 1;
      const pool = POEMS.map((P, i) => ({ P, i })).filter(({ P }) => P.b <= band);
      const modes = (p.modes || ["rhyme", "lines"]).filter((m) => m !== "stanzas" || pool.some(({ P }) => P.x.includes("/")));
      const mode = r.pick(modes);
      if (mode === "term") {
        const k = r.int(0, POEM_TERMS.length - 1);
        return mc(r, { q: `In poetry, what do we call ${B(POEM_TERMS[k][1])}?`, correct: POEM_TERMS[k][0], wrongs: r.shuffle(POEM_TERMS.filter((_, j) => j !== k).map((x) => x[0])), n: nOpt(level, p, 4),
          hints: ["Think about the parts of a poem."], steps: [`A ${B(POEM_TERMS[k][0])} is ${POEM_TERMS[k][1]}.`], data: { mode, k } });
      }
      const usable = mode === "stanzas" ? pool.filter(({ P }) => P.x.includes("/") || level <= 2) : pool;
      const { P, i } = r.pick(usable);
      const stanzas = P.x.split("/").map((s) => s.split("|"));
      const shown = `# ${P.t}\n\n` + stanzas.map((st) => st.map((l) => "> " + l).join("\n")).join("\n\n");
      if (mode === "lines" || mode === "stanzas") {
        const v = mode === "lines" ? stanzas.flat().length : stanzas.length;
        return { q: `${shown}\n\nHow many ${mode} does this poem have?`, a: { kind: "num", value: v }, keypad: "num",
          hints: [mode === "lines" ? "Count each row of words." : "A stanza is a group of lines with space around it."], steps: [`This poem has ${v} ${mode === "lines" ? (v === 1 ? "line" : "lines") : v === 1 ? "stanza" : "stanzas"}.`],
          data: { mode, i } };
      }
      if (mode === "topic") return mc(r, { q: `${shown}\n\nWhat is this poem mostly about?`, correct: P.top[0], wrongs: r.shuffle(P.top.slice(1)), n: nOpt(level, p, 4),
        hints: ["What do most of the lines describe?"], steps: [`Most lines describe ${B(P.top[0])}.`], data: { mode, i } });
      const pair = r.pick(P.r), flip = r.chance(0.5), X = flip ? pair[1] : pair[0], Y = flip ? pair[0] : pair[1];
      const poemWords = uniq(words(P.x.replace(/[|/]/g, " "))).filter((w) => /^[a-z]{3,}$/.test(w) && w !== X && w !== Y && !rhymesW(w, X));
      return mc(r, { q: `${shown}\n\nIn the poem, which word rhymes with ${B(X)}?`, correct: Y, wrongs: r.shuffle(poemWords), n: nOpt(level, p, 4),
        hints: ["Look at the words at the ends of the lines.", `Which word ends with the same sound as ${B(X)}?`], steps: [`${B(X)} and ${B(Y)} end with the same sound, so they rhyme.`],
        data: { mode: "rhyme", i, x: X } });
    },
  },

  /* ----------------------------------------------------------- writing */
  "ee.para": {
    lesson: `# Topic sentences and details
A paragraph is a group of sentences about **one main idea**.

The **topic sentence** tells the main idea. It is usually the first sentence.
**Supporting details** give facts, examples or reasons that tell more about the main idea.
A sentence that is about something else **does not belong** in the paragraph.

Example: Topic sentence: "Owls are skilled night hunters." Supporting detail: "Owls can see well in the dark."`,
    gen(r, level, p) {
      const modes = p.modes || ["detail"];
      const mode = r.pick(modes);
      const i = r.int(0, PARAS.length - 1), P = PARAS[i];
      if (mode === "topic") {
        const wrongs = [...(level >= 3 ? r.sample(P.d, 1) : []), ...r.shuffle(PARAS.filter((_, j) => j !== i).map((x) => x.t))];
        return mc(r, { q: `Read these details:\n\n${P.d.map((s) => "- " + s).join("\n")}\n\nWhich sentence would make the best **topic sentence**?`, correct: P.t, wrongs, n: nOpt(level, p, 4),
          hints: ["A topic sentence tells the main idea that ALL the details are about.", "It should be bigger than any one detail."],
          steps: [`All the details tell about this idea: ${I(P.t)}`], data: { mode, i } });
      }
      if (mode === "nobelong") {
        const ds = r.sample(P.d, level >= 3 ? 3 : 2), off = r.pick(P.o);
        const body = r.shuffle([...ds, off]);
        const para = [P.t, ...body].join(" ");
        return mc(r, { q: `${"> " + para}\n\nWhich sentence does **not** belong in this paragraph?`, correct: off, wrongs: ds, n: ds.length + 1,
          hints: [`The topic sentence is: ${I(P.t)}`, "Which sentence is about something else?"], steps: [`${I(off)} is not about the main idea, so it does not belong.`], data: { mode, i } });
      }
      const d = r.pick(P.d);
      return mc(r, { q: `Topic sentence: ${I(P.t)}\n\nWhich sentence best **supports** this topic sentence?`, correct: d, wrongs: r.shuffle(P.o.slice()), n: Math.min(4, nOpt(level, p, 4)),
        hints: ["A supporting detail tells more about the main idea.", "Cross out the sentences that are about something else."], steps: [`${I(d)} tells more about the main idea.`], data: { mode: "detail", i } });
    },
  },
  "ee.steps": {
    lesson: `# Putting events in order
Good writers tell events in the order they happen. **Linking words** (time-order words) help readers follow along.

To start: **First**, To begin. In the middle: **Next**, **Then**, After that. At the end: **Finally**, Last.

Example: **First**, fill a pot with soil. **Next**, plant a seed. **Then**, water it. **Finally**, put it in the sun.`,
    gen(r, level, p) {
      const i = r.int(0, PROCS.length - 1), P = PROCS[i];
      const mode = r.pick(p.modes || ["order"]);
      const lab = (s) => (young(p) ? `${IMG(P.s.find((x) => x[0] === s)[1])} ${s}` : s);
      if (mode === "first") {
        return mc(r, { q: `${P.t}: What do you do **first**?`, correct: P.s[0][0], wrongs: r.shuffle(P.s.slice(1).map((x) => x[0])), n: nOpt(level, p, 4), label: lab,
          hints: ["Picture yourself doing it. What has to happen before anything else?"], steps: [`First: ${B(P.s[0][0])}`], data: { mode, i } });
      }
      if (mode === "link") {
        const last = r.chance(0.5);
        const list = P.s.map((x, j) => `${j + 1}. ${x[0]}`).join("\n");
        const correct = last ? "Finally" : "First";
        const wrongs = last ? ["First", "To begin", "Before that"] : ["Finally", "In the end", "Last"];
        return mc(r, { q: `${P.t}:\n\n${list}\n\nWhich linking word best begins the **${last ? "last" : "first"}** step?`, correct, wrongs: r.shuffle(wrongs), n: nOpt(level, p, 4),
          hints: ["Some linking words start, some end.", last ? "Which word shows the end?" : "Which word shows the beginning?"], steps: [`${B(correct)} ${last ? "signals the last step" : "signals the first step"}.`],
          data: { mode, i, last } });
      }
      const drop = r.int(1, 2);
      const keep = level <= 2 ? [0, 1, 2, 3].filter((j) => j !== drop) : [0, 1, 2, 3];
      const items = keep.map((j) => P.s[j][0]);
      return ordered(r, { q: `${P.t}: Put the steps in order.`, items, label: lab, hints: ["What must happen first?", "What is the very last step?"],
        steps: [`The order is: ${items.join(" → ")}`], data: { mode: "order", i, keep } });
    },
  },
  "ee.edit": {
    lesson: `# Editing sentences
Good writers check their sentences. Ask:
1. Does the sentence **begin with a capital letter**?
2. Does it **end with an end mark** ( . ? ! )?
3. Does the **verb match the subject**? (The dog runs. The dogs run.)

Example: "the dog run fast" → **The dog runs fast.**`,
    gen(r, level, p) {
      const sub = subjAny(r);
      const v = r.pick(VERBS.filter((x) => x[0] !== "have")), [verb] = v, comp = r.pick(v.slice(1));
      const d = { s: sub.s, num: sub.num, verb, comp };
      const lab = (errs) => renderEdit(d, errs);
      const ERRS = ["cap", "end", "agree"];
      if (p.mode === "what") {
        const e = r.pick(ERRS);
        const FIX = { cap: "Begin the sentence with a capital letter.", end: "Add an end mark at the end.", agree: "Change the verb so it matches the subject." };
        return mc(r, { q: `What needs to be fixed in this sentence? ${I(lab([e]))}`, correct: e, wrongs: r.shuffle(ERRS.filter((x) => x !== e)), n: 3, label: (x) => FIX[x],
          hints: ["Check the first letter, the last mark, and the verb."], steps: [`${FIX[e]} Correct: ${I(lab([]))}`], data: { ...d, mode: "what", err: e } });
      }
      const wrongs = r.shuffle(ERRS.map((e) => [e]));
      if (level >= 3) wrongs.push(...r.shuffle([["cap", "end"], ["cap", "agree"], ["end", "agree"]]));
      return mc(r, { q: "Which sentence is written correctly?", correct: [], wrongs, n: nOpt(level, p, 4), label: lab,
        hints: ["Check for a capital letter at the start and an end mark at the end.", "Make sure the verb matches the subject."],
        steps: [`${I(lab([]))} has a capital letter, an end mark, and a verb that matches the subject.`], data: { ...d, mode: "pick" } });
    },
  },

  /* -------------------------------------------------------- figurative */
  "ee.figurative": {
    lesson: (p) => FIG_LESSON(p),
    gen(r, level, p) {
      const mode = r.pick(p.modes || ["which"]);
      const n = nOpt(level, p, 4);
      if (mode === "animal") {
        const k = r.int(0, ANIMAL_SOUNDS.length - 1), [an, e, snd] = ANIMAL_SOUNDS[k];
        return mc(r, { q: `What sound does a ${IMG(e)} ${B(an)} make?`, correct: snd, wrongs: r.shuffle(ANIMAL_SOUNDS.filter((_, j) => j !== k).map((x) => x[2])), n,
          hints: ["Can you make the sound yourself?"], steps: [`A ${an} says ${B(snd)}!`], data: { mode, k } });
      }
      if (mode === "sound") {
        const k = r.int(0, FIG.onomatopoeia.length - 1), [s, snd] = FIG.onomatopoeia[k];
        const others = uniq(s.replace(/[^A-Za-z' ]/g, " ").split(/\s+/).filter((w) => w.length >= 3 && w !== snd));
        return mc(r, { q: `Which word in this sentence imitates a sound? ${I(s)}`, correct: snd, wrongs: r.shuffle(others), n,
          hints: ["Say each word out loud. Which one sounds like the noise it names?"], steps: [`${B(snd)} sounds like the noise it describes. That is onomatopoeia.`], data: { mode, k } });
      }
      if (mode === "idiom") {
        const k = r.int(0, FIG.idiom.length - 1), [s, phrase, mean] = FIG.idiom[k];
        return mc(r, { q: `${I(s)}\n\nWhat does the idiom ${B(phrase)} mean?`, correct: mean, wrongs: r.shuffle(FIG.idiom.filter((_, j) => j !== k).map((x) => x[2])), n,
          hints: ["An idiom doesn't mean exactly what the words say.", "What would make sense in this situation?"], steps: [`${B(phrase)} means ${B(mean)}.`], data: { mode, k } });
      }
      const types = p.types || ["simile", "metaphor"];
      const T = r.pick(types);
      const sentOf = (t, x) => (Array.isArray(x) ? x[0] : x);
      const pick = (t) => { const k = r.int(0, FIG[t].length - 1); return { t, k, s: sentOf(t, FIG[t][k]) }; };
      const target = pick(T);
      const ART = (t) => (/^[aeiou]/.test(t) ? "an " : "a ") + t;
      if (mode === "name") {
        const all = ["simile", "metaphor", "personification", "onomatopoeia", "alliteration", "idiom", "hyperbole"];
        const allowed = all.filter((t) => t !== T && !FIG_CONFLICT[T].includes(t) && (types.includes(t) || level >= 3));
        return mc(r, { q: `What kind of figurative language is in this sentence? ${I(target.s)}`, correct: T, wrongs: r.shuffle(allowed), n,
          hints: ["Is something compared with like or as? Is something given human actions? Do words start with the same sound?"],
          steps: [`${I(target.s)} uses ${B(T)}: ${FIG_DEF[T]}`], data: { mode, t: T, k: target.k } });
      }
      const others = [];
      for (const t of Object.keys(FIG)) if (t !== T && !FIG_CONFLICT[T].includes(t)) FIG[t].forEach((x, k) => others.push({ t, k, s: sentOf(t, x) }));
      LITERAL.forEach((s, k) => others.push({ t: "literal", k, s }));
      if (T === "alliteration") for (let j = others.length - 1; j >= 0; j--) if (allit(others[j].s)) others.splice(j, 1);
      return mc(r, { q: `Which sentence uses ${B(ART(T))}?`, correct: target, wrongs: r.shuffle(others), n, label: (o) => o.s,
        hints: [`Remember: ${FIG_DEF[T]}`], steps: [`${I(target.s)} uses ${ART(T)}.`, FIG_DEF[T]], data: { mode: "which", t: T } });
    },
  },

  /* ---------------------------------------------------------- research */
  "ee.reference": {
    lesson: `# Research and reference sources
Choose the right tool for the job:
- **Dictionary**: meanings, spellings and how to say words.
- **Thesaurus**: synonyms (words that mean almost the same).
- **Atlas**: a book of maps.
- **Encyclopedia**: facts about many topics.
- **Newspaper**: recent news.

When you search online, use a few strong **keywords** (panda diet), not a whole sentence. Check that your source is **reliable**: experts, museums, science agencies and well-researched books are good choices.

A **primary source** was made by someone who was there (a diary, a photo). A **secondary source** was made later by someone who studied it (a textbook).`,
    gen(r, level, p) {
      const mode = r.pick(p.modes || ["source"]);
      if (mode === "keyword") {
        const k = r.int(0, KEYWORD_TASKS.length - 1), [task, ans, wr] = KEYWORD_TASKS[k];
        return mc(r, { q: `${task} Which keywords would be best to search?`, correct: ans, wrongs: r.shuffle(wr.slice()), n: nOpt(level, p, 4),
          hints: ["Pick the words that name exactly what you want to know."], steps: [`${B(ans)} names exactly what you are looking for.`], data: { mode, k } });
      }
      if (mode === "reliable") {
        const k = r.int(0, RELIABLE.length - 1), [qq, ans, wr] = RELIABLE[k];
        return mc(r, { q: qq, correct: ans, wrongs: r.shuffle(wr.slice()), n: nOpt(level, p, 4), hints: ["Who made the source? Do they know the facts?"],
          steps: [`${B(ans)} is the best choice.`], data: { mode, k } });
      }
      const k = r.int(0, REF_TASKS.length - 1), [task, src] = REF_TASKS[k];
      return mc(r, { q: `Which source would you use to ${task}?`, correct: src, wrongs: r.shuffle(Object.keys(REF_DESC).filter((x) => x !== src)), n: nOpt(level, p, 4),
        hints: ["Dictionary = words, thesaurus = synonyms, atlas = maps, encyclopedia = facts, newspaper = news."], steps: [`A ${B(src)} has ${REF_DESC[src]}.`], data: { mode: "source", k } });
    },
  },
};


/* ================================================= supporting tables */
const ABC = "abcdefghijklmnopqrstuvwxyz".split("");
// letters that are easy to mix up with each one (shape or sound)
const CONF_LO = { a: "oedq", b: "dpqh", c: "oeu", d: "bpqa", e: "aoc", f: "tlj", g: "qpy", h: "nbk", i: "ljt", j: "ig", k: "hx", l: "it", m: "nw",
  n: "mhu", o: "aec", p: "qbd", q: "pgd", r: "nv", s: "zc", t: "fl", u: "vn", v: "uwy", w: "mv", x: "kz", y: "vg", z: "sx" };
const CONF_UP = { A: "HVR", B: "DPR", C: "GOQ", D: "BOP", E: "FBH", F: "EPT", G: "CQO", H: "ANK", I: "LTJ", J: "IL", K: "XHR", L: "IJT", M: "NWH",
  N: "MHZ", O: "QCD", P: "RBF", Q: "OGC", R: "PBK", S: "ZB", T: "IFL", U: "VJ", V: "UYW", W: "MV", X: "KY", Y: "VX", Z: "NS" };

const SPELL_LISTS = {
  cvc: ["cat", "dog", "sun", "pig", "hen", "bed", "cup", "map", "bus", "net", "log", "jam", "pin", "rug", "fox", "mud", "lip", "wet", "hot", "big"],
  blend: ["frog", "crab", "drum", "flag", "sled", "stop", "swim", "nest", "tent", "hand", "milk", "gift", "plum", "clap", "jump", "lamp", "belt", "skip", "grab", "spin"],
  digraph: ["ship", "fish", "shell", "chin", "chop", "duck", "sock", "ring", "king", "bath", "moth", "rock", "dish", "shop", "thin", "much", "wish", "path", "lunch", "sing"],
  silente: ["cake", "kite", "bike", "rose", "nose", "bone", "cube", "tube", "home", "lake", "made", "time", "five", "hope", "note", "ride", "game", "bake", "line", "cute"],
  team: ["rain", "snail", "train", "play", "day", "tree", "feet", "seed", "leaf", "seal", "boat", "goat", "road", "soap", "light", "night", "high", "team", "beach", "paint"],
  rctrl: ["car", "star", "park", "farm", "corn", "horn", "fork", "storm", "bird", "girl", "shirt", "first", "her", "fern", "hurt", "turn", "burn", "dirt", "sport", "shark"],
  multi: ["rabbit", "kitten", "basket", "picnic", "muffin", "napkin", "sunset", "pumpkin", "garden", "window", "sister", "winter", "yellow", "happy", "funny",
    "puppy", "dragon", "lemon", "rocket", "button"],
  tricky3: [["because", "We stayed in because it rained."], ["friend", "My friend sits next to me."], ["people", "Many people came to the fair."],
    ["again", "Please read it again."], ["laugh", "Silly jokes make me laugh."], ["through", "We walked through the woods."], ["thought", "I thought it was Monday."],
    ["enough", "Do we have enough chairs?"], ["answer", "I know the answer."], ["beautiful", "The garden looks beautiful."], ["different", "Every leaf is different."],
    ["special", "Today is a special day."], ["minute", "Wait one minute, please."], ["listen", "Please listen to the story."], ["piece", "May I have a piece of bread?"],
    ["early", "We woke up early."], ["busy", "The store was busy."], ["build", "Let's build a fort."], ["heard", "I heard a bird sing."], ["once", "Once there was a fox."]],
  tricky45: [["necessary", "Is a coat necessary today?"], ["separate", "Keep the colors separate."], ["calendar", "Mark the date on the calendar."],
    ["receive", "Did you receive my letter?"], ["believe", "I believe your story."], ["temperature", "The temperature dropped at night."],
    ["environment", "We must protect the environment."], ["restaurant", "We ate at a restaurant."], ["schedule", "Check the bus schedule."],
    ["vacuum", "Please vacuum the rug."], ["rhythm", "Clap to the rhythm."], ["exercise", "Exercise keeps you strong."], ["experience", "Camping was a fun experience."],
    ["discussion", "We had a class discussion."], ["especially", "I love fruit, especially pears."], ["occasion", "A birthday is a special occasion."],
    ["recommend", "I recommend this book."], ["immediately", "Come here immediately."], ["definitely", "I will definitely be there."], ["probably", "It will probably rain."],
    ["surprise", "The party was a surprise."], ["library", "We borrowed books from the library."]],
};
// real words that could look like a misspelling of a list word; never offered as "wrong spellings"
const EXTRA_REAL = ["fiend", "though", "tough", "thong", "minuet", "bury", "build", "hear", "head", "herd", "one", "on", "an", "and", "pan", "pin", "pen", "pun",
  "dig", "bag", "beg", "bog", "bug", "hat", "hit", "hut", "hot", "cop", "cap", "cup", "map", "mop", "net", "nut", "not", "lap", "lop", "jim", "rag", "rig",
  "mad", "mod", "lid", "led", "lad", "wit", "wot", "fax", "fix", "hon", "hun", "bid", "bad", "bud", "bet", "but", "bat", "bit", "pet", "pit", "pot", "put",
  "dug", "rig", "red", "rod", "rid", "dish", "dash", "shop", "ship", "chip", "chap", "chin", "chain", "thin", "than", "then", "path", "pith", "moth", "math",
  "much", "mulch", "lunch", "launch", "wash", "wish", "sing", "song", "sang", "sung", "sign", "ring", "rang", "rung", "king", "kin", "duck", "dock", "deck",
  "sock", "sack", "suck", "rock", "rack", "frog", "fog", "crab", "cab", "drum", "rum", "dram", "flag", "lag", "fag", "sled", "led", "slid", "stop", "top",
  "step", "swim", "sim", "nest", "net", "next", "tent", "ten", "tint", "hand", "had", "hind", "milk", "mil", "gift", "git", "plum", "lum", "plump", "clap",
  "cap", "lap", "clip", "jump", "jum", "lamp", "lam", "limp", "lump", "belt", "bet", "bolt", "skip", "kip", "grab", "gab", "grub", "spin", "pin", "span",
  "spun", "cake", "cave", "coke", "kit", "kite", "bike", "rose", "rise", "ruse", "nose", "noise", "bone", "bane", "cube", "tube", "tub", "home", "hoe",
  "hose", "lake", "like", "lace", "made", "mad", "mode", "time", "tie", "tame", "tome", "five", "fie", "hope", "hop", "hype", "note", "not", "nite",
  "ride", "rid", "rode", "game", "gam", "bake", "bike", "line", "lane", "lone", "cute", "cut", "rain", "ran", "ruin", "snail", "nail", "sail", "train",
  "rain", "play", "pay", "ply", "day", "dye", "tree", "tee", "feet", "fee", "fete", "seed", "sed", "leaf", "lea", "loaf", "seal", "sea", "sal", "boat",
  "bat", "bot", "goat", "got", "gat", "road", "rod", "rad", "soap", "sop", "sap", "light", "lit", "night", "nit", "high", "hig", "team", "tea", "tam",
  "beach", "bach", "peach", "paint", "pint", "pant", "car", "cur", "star", "tar", "stir", "park", "perk", "pork", "farm", "form", "firm", "corn", "con",
  "horn", "hor", "fork", "for", "storm", "store", "bird", "bid", "girl", "gil", "shirt", "short", "first", "fist", "her", "hr", "fern", "ferns", "hurt",
  "hut", "turn", "tun", "torn", "burn", "bun", "barn", "born", "dirt", "dart", "sport", "spot", "port", "shark", "share", "lemon", "demon", "laugh",
  "again", "agin", "answer", "people", "piece", "pierce", "early", "earl", "once", "ounce", "minute", "thought", "though", "enough", "rhythm", "rabbit",
  "kitten", "mitten", "basket", "picnic", "muffin", "napkin", "sunset", "pumpkin", "garden", "window", "sister", "winter", "yellow", "happy", "funny",
  "puppy", "dragon", "rocket", "button", "butte"];
for (const w of [...EXTRA_REAL, ...Object.values(SPELL_LISTS).flat().map((x) => (Array.isArray(x) ? x[0] : x))]) ALL_WORDS.add(w);

const HOMO_DEF = {
  see: "to look with your eyes", sea: "a large body of salt water", blew: "pushed air (past of blow)", blue: "the color of a clear sky",
  two: "the number 2", to: "toward a place", too: "also, or more than enough", won: "came in first (past of win)", one: "the number 1",
  write: "to put words on paper", right: "the opposite of left, or correct", eight: "the number 8", ate: "had food (past of eat)",
  hear: "to take in sounds with your ears", here: "in this place", sun: "the star that lights our day", son: "a boy or man who is someone's child",
  bee: "a buzzing insect that makes honey", be: "to exist or to become", four: "the number 4", for: "meant to be given to, or because of",
  knew: "was sure of something (past of know)", new: "not old", know: "to be sure of something", no: "the opposite of yes",
  piece: "a part of something", peace: "a calm time with no fighting", where: "in what place", wear: "to have clothes on your body",
  meet: "to come together with someone", meat: "food that comes from animals", would: "a helping word for wishes and polite questions",
  wood: "what trees and boards are made of", flour: "a powder used for baking", flower: "the colorful bloom of a plant",
  rode: "traveled on something (past of ride)", road: "a street for cars", tale: "a story", tail: "the part at the back of an animal",
  deer: "a forest animal with hooves", dear: "a kind word used to greet someone", their: "belonging to them", there: "in that place",
  "they're": "they are", its: "belonging to it", "it's": "it is", your: "belonging to you", "you're": "you are",
  sail: "the cloth that catches wind on a boat", sale: "a time when things cost less", cent: "a penny", scent: "a smell",
  sent: "made something go (past of send)", passed: "went by (past of pass)", past: "beyond, or the time before now",
  whose: "belonging to which person", "who's": "who is", threw: "tossed (past of throw)", through: "in one side and out the other",
  quiet: "making little or no noise", quite: "very, or completely",
};

/* ----- grammar banks (each list holds only words that are always that part of speech here) */
const YOUNG_LEX = {
  noun: ["cat", "dog", "ball", "apple", "hat", "lion", "tree", "banana", "car", "horse", "girl", "boy", "bird", "cow", "pig", "zebra"],
  verb: ["eat", "sing", "sit", "hide", "write", "bring", "give", "find"],
  adj: ["big", "happy", "soft", "tall", "little", "hot", "sad", "funny"],
};
const LEX = {
  adj: ["big", "tiny", "fluffy", "shiny", "old", "muddy", "red", "happy", "sleepy", "noisy", "bright", "heavy"],
  vi: ["slept", "jumped", "ran", "waited", "played", "rested", "sang", "hid", "swam", "wandered"],
  vt: ["found", "carried", "painted", "washed", "dropped", "fixed", "held", "grabbed", "lifted", "cleaned"],
  vt2: ["helped", "thanked", "called", "visited", "hugged", "followed", "met", "greeted"],
  adv: ["quickly", "quietly", "slowly", "happily", "softly", "loudly", "gently", "carefully"],
  prep: ["under", "behind", "near", "beside", "by"],
  pronS: ["he", "she", "they", "we"],
  pronO: ["him", "her", "them", "us", "me"],
};
const ANIM = ["cat", "dog", "puppy", "rabbit", "bird", "frog", "turtle", "kitten", "mouse", "goat"];
const THING = ["ball", "kite", "box", "book", "hat", "basket", "cup", "blanket", "shell", "key"];
const PLACE = ["table", "bed", "bench", "tree", "fence", "couch", "bridge", "porch"];
const POS_DEF = { noun: "a noun names a person, place, animal or thing.", verb: "a verb shows an action.", adj: "an adjective describes a noun.",
  adv: "an adverb tells how, when or where; many end in -ly.", pron: "a pronoun takes the place of a noun.", prep: "a preposition shows where something is." };

const IRR_VERBS = VERBS.filter((v) => IRR_PAST[v[0]]);
const PP_VERBS = VERBS.filter((v) => PP[v[0]]);

const lcNP = (s) => (/^(Grandpa|Grandma|Aunt|Uncle|Mr\.|Ms\.)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
function renderSentence(k, { s, v, s2, v2, d }) {
  return { complete: `${s} ${v}.`, subj: `${s}.`, pred: `${cap(v)}.`, dep: `${d} ${lcNP(s)} ${v}.`, runon: `${s} ${v} ${lcNP(s2)} ${v2}.`,
    compound: `${s} ${v}, and ${lcNP(s2)} ${v2}.`, two: `${s} ${v}. ${s2} ${v2}.`, splice: `${s} ${v}, ${lcNP(s2)} ${v2}.`,
    badsplit: `${s}. ${cap(v)} ${lcNP(s2)} ${v2}.`, andcomma: `${s} ${v} and, ${lcNP(s2)} ${v2}.` }[k];
}

const PRON_NP = { m: ["Grandpa", "Uncle Ray", "the boy", "my brother", "Mr. Diaz"], f: ["Grandma", "Aunt Rosa", "the girl", "my sister", "Ms. Park"],
  n: ["the dog", "the puppy", "the cat", "the goat"], p: ["the twins", "my cousins", "the kids", "Mom and Dad"], w: ["Mom and I", "Leo and I", "my friends and I"] };
const possOf = (w) => (/s$/.test(w) && !/(Mr\.|Ms\.)/.test(w) ? w + "'" : w + "'s");

const IRR_CMP = { good: ["better", "best"], bad: ["worse", "worst"] };
const LONG_ADJ = ["beautiful", "colorful", "delicious", "exciting", "dangerous", "careful", "famous", "comfortable"];
const ADJ_CMP = [["tall", "person"], ["short", "person"], ["happy", "person"], ["funny", "person"], ["strong", "person"], ["silly", "person"], ["brave", "person"],
  ["busy", "person"], ["kind", "person"], ["careful", "person"], ["famous", "person"], ["big", "animal"], ["small", "animal"], ["fast", "animal"], ["slow", "animal"],
  ["heavy", "animal"], ["cute", "animal"], ["thin", "animal"], ["dangerous", "animal"], ["hot", "weather"], ["cold", "weather"], ["sunny", "weather"],
  ["windy", "weather"], ["wet", "weather"], ["beautiful", "thing"], ["colorful", "thing"], ["exciting", "thing"], ["comfortable", "thing"], ["delicious", "food"],
  ["sweet", "food"], ["spicy", "food"], ["good", "judge"], ["bad", "judge"]];
const ADJ_FRAMES = {
  person: ["{a} is [[blank]] than {b}.", "{a} is the [[blank]] person in our class."],
  animal: ["My dog is [[blank]] than your dog.", "Of all the puppies at the shelter, Spot is the [[blank]] one."],
  weather: ["Today is [[blank]] than yesterday.", "This is the [[blank]] day of the whole year."],
  thing: ["This quilt is [[blank]] than that one.", "That was the [[blank]] show I have ever seen."],
  food: ["This soup is [[blank]] than the soup we had last week.", "Grandma makes the [[blank]] pie in town."],
  judge: ["My second drawing was [[blank]] than my first one.", "That was the [[blank]] game of the season."],
};
const compOf = (adj, sup) => (IRR_CMP[adj] ? IRR_CMP[adj][sup ? 1 : 0] : LONG_ADJ.includes(adj) ? (sup ? "most " : "more ") + adj : addSuffix(adj, sup ? "est" : "er"));

const CAP_T = {
  k: ["the dog ran to {name}", "{name} has a red ball", "i like to play with {name}", "my cat and i nap", "we can see {name} at school", "can {name} come to play"],
  1: ["{name} and i went to the park on {day}", "on {day}, {name} will visit me", "my birthday is in {month}", "our dog {pet} likes to dig",
    "can {name} and i go out on {day}", "we have art class every {day}"],
  2: ["{name} lives in {city}, {state}", "we drove to {city} in {month}", "my cousin from {state} visits every {month}", "last {day}, {pet} ran to {name}",
    "in {month}, {name} and i flew to {city}"],
};
const PETS = ["Rex", "Biscuit", "Luna", "Pepper", "Ziggy", "Mochi", "Scout", "Waffles"];
function renderCaps(toks, flips, end) {
  return toks.map((t, i) => {
    const up = t.cap !== flips.includes(i);
    return (up ? (t.w === "i" ? "I" : cap(t.w)) : t.w) + t.p;
  }).join(" ") + end;
}

const LIST_FRAMES = [["We packed {L} for the picnic.", ["apples", "sandwiches", "juice", "grapes", "napkins"]],
  ["At the farm we saw {L}.", ["cows", "pigs", "goats", "ducks", "horses"]], ["Please buy {L} at the store.", ["milk", "eggs", "bread", "cheese", "butter"]],
  ["In my backpack I have {L}.", ["a pencil", "a ruler", "a book", "a snack", "a water bottle"]], ["My favorite colors are {L}.", ["red", "blue", "green", "purple", "orange"]],
  ["For the art project we need {L}.", ["glue", "paper", "scissors", "crayons", "string"]]];
const INTROS = [["Yes", "I can come to the party"], ["No", "we do not have school today"], ["Well", "I think it might rain"], ["First", "wash your hands"],
  ["Finally", "we reached the top"], ["Oh", "I forgot my lunch"], ["Sadly", "the game was canceled"], ["Luckily", "the rain stopped before recess"]];
const COMMA_FORMS = { list: ["ok", "none", "afterand", "lead"], date: ["ok", "none", "wrong", "both"], daydate: ["ok", "none", "wrong"],
  address: ["ok", "none", "lead", "subj"], greeting: ["ok", "none", "after", "period"], closing: ["ok", "none", "mid", "period"],
  intro: ["ok", "none", "late", "double"], compound: ["ok", "none", "after", "splice"], direct: ["ok", "none", "mid"] };
const COMMA_HINT = { list: "Put a comma after each item in a list except the last, and before the word and.",
  date: "Put a comma between the day and the year.", daydate: "Put a comma after the day of the week.", address: "Put a comma between the city and the state.",
  greeting: "Put a comma after the greeting of a letter.", closing: "Put a comma after the closing of a letter.",
  intro: "Put a comma after an introductory word.", compound: "Put a comma before and, but, so or or when it joins two sentences.",
  direct: "Put a comma after the name of the person you are speaking to." };
function renderComma(d, f) {
  const k = d.kind;
  if (k === "list") {
    const it = d.items, last = it.length - 1;
    const L = { ok: it.slice(0, last).join(", ") + ", and " + it[last], none: it.slice(0, last).join(" ") + " and " + it[last],
      afterand: it.slice(0, last - 1).concat([it[last - 1] + " and"]).join(", ") + ", " + it[last], lead: it.slice(0, last).join(", ") + ", and " + it[last] }[f];
    return f === "lead" ? d.frame.replace(" {L}", ", " + L) : d.frame.replace("{L}", L);
  }
  if (k === "date") return `Our trip began on ${{ ok: `${d.m} ${d.d}, ${d.y}`, none: `${d.m} ${d.d} ${d.y}`, wrong: `${d.m}, ${d.d} ${d.y}`, both: `${d.m}, ${d.d}, ${d.y}` }[f]}.`;
  if (k === "daydate") return `The party is on ${{ ok: `${d.day}, ${d.m} ${d.d}`, none: `${d.day} ${d.m} ${d.d}`, wrong: `${d.day} ${d.m}, ${d.d}` }[f]}.`;
  if (k === "address") return { ok: `${d.name} lives in ${d.city}, ${d.state}.`, none: `${d.name} lives in ${d.city} ${d.state}.`,
    lead: `${d.name} lives, in ${d.city} ${d.state}.`, subj: `${d.name}, lives in ${d.city} ${d.state}.` }[f];
  if (k === "greeting") return { ok: `Dear ${d.who},`, none: `Dear ${d.who}`, after: `Dear, ${d.who}`, period: `Dear ${d.who}.` }[f];
  if (k === "closing") { const [w1, ...rest] = d.c.split(" "); return { ok: `${d.c},`, none: d.c, mid: `${w1}, ${rest.join(" ")}`, period: `${d.c}.` }[f]; }
  if (k === "intro") { const [w1, ...rest] = d.cl.split(" "); return { ok: `${d.w}, ${d.cl}.`, none: `${d.w} ${d.cl}.`, late: `${d.w} ${w1}, ${rest.join(" ")}.`, double: `${d.w}, ${w1}, ${rest.join(" ")}.` }[f]; }
  if (k === "compound") {
    const end = /^(Should|Do|Can)\b/.test(d.a) ? "?" : ".";
    return { ok: `${d.a}, ${d.c} ${d.b}${end}`, none: `${d.a} ${d.c} ${d.b}${end}`, after: `${d.a} ${d.c}, ${d.b}${end}`, splice: `${d.a}, ${d.b}${end}` }[f];
  }
  const [w1, ...rest] = d.cmd.split(" ");
  return { ok: `${d.name}, ${d.cmd}.`, none: `${d.name} ${d.cmd}.`, mid: `${d.name} ${w1}, ${rest.join(" ")}.` }[f];
}

const CONTR = [["do", "not", "don't"], ["is", "not", "isn't"], ["can", "not", "can't"], ["will", "not", "won't"], ["I", "am", "I'm"], ["you", "are", "you're"],
  ["they", "are", "they're"], ["we", "are", "we're"], ["it", "is", "it's"], ["she", "is", "she's"], ["he", "is", "he's"], ["I", "will", "I'll"],
  ["you", "will", "you'll"], ["we", "will", "we'll"], ["I", "have", "I've"], ["did", "not", "didn't"], ["was", "not", "wasn't"], ["let", "us", "let's"],
  ["she", "will", "she'll"], ["are", "not", "aren't"], ["has", "not", "hasn't"], ["could", "not", "couldn't"], ["they", "have", "they've"], ["that", "is", "that's"]];
const POSS_OWNERS = {
  s: [["the dog", "bone"], ["the cat", "bowl"], ["Mia", "backpack"], ["my sister", "bike"], ["the teacher", "desk"], ["the bird", "nest"], ["Leo", "kite"], ["the baby", "rattle"]],
  p: [["the dogs", "bones"], ["the girls", "jackets"], ["the birds", "nests"], ["the teachers", "lounge"], ["my cousins", "tent"], ["the players", "jerseys"]],
  i: [["the children", "toys"], ["the men", "hats"], ["the women", "team"], ["the mice", "cheese"], ["the geese", "pond"], ["the people", "votes"]],
};
const QUOTE_TEXT = { s: ["I found a frog", "The cookies are ready", "My tooth is loose", "It is my turn to bat", "The bus is here"],
  q: ["Where is my hat", "Can we go to the park", "What time is it", "Who ate the last muffin", "May I borrow a pencil"],
  e: ["Watch out", "We won the game", "Look at that rainbow", "Hooray for summer", "The puppy is loose"] };
function renderQuote(d, f) {
  const { name, verb, text, mark } = d;
  if (d.pos === "before") return { ok: `${name} ${verb}, "${text}${mark}"`, outside: `${name} ${verb}, "${text}"${mark}`, nocomma: `${name} ${verb} "${text}${mark}"`,
    wrap: `"${name} ${verb}, ${text}${mark}"` }[f];
  const im = mark === "." ? "," : mark;
  return { ok: `"${text}${im}" ${name} ${verb}.`, outside: `"${text}"${im} ${name} ${verb}.`, nocomma: `"${text}" ${name} ${verb}.`, wrap: `"${text}${im} ${name} ${verb}."` }[f];
}

const READ_LESSON = {
  main: `# Main idea
The **main idea** is what a story or text is **mostly** about. It is the big idea, not one small detail.

To find it, ask: "What is almost every sentence about?" Then check that your answer covers the whole text, not just one part.

Example: a text tells how bees find flowers, carry pollen and make honey. The main idea is **how bees live and work**, not "bees have stripes."`,
  detail: `# Key details
**Key details** are facts and small pieces of information in a text: who, what, where, when, why and how.

When a question asks about a detail, go back and **find** it in the text. Put your finger on the sentence that proves your answer.

Example: "Ava put on her yellow coat." Question: What color is the coat? Proof: the word **yellow** is right in the sentence.`,
  char: `# Characters
A **character** is a person or animal in a story. The **main character** is the one the story is mostly about.

To learn about a character, notice what they **say**, **do** and **feel**.

Example: "Pip the puppy rolled his ball to Mom." Pip is a character, and he likes to play.`,
  setting: `# Setting
The **setting** is **where** and **when** a story happens.

Look for clue words about places (a farm, the beach, a classroom) and times (morning, winter, long ago).

Example: "On a snowy morning, Leo walked to the barn." The setting is a farm on a snowy winter morning.`,
  prob: `# Problem and solution
Most stories have a **problem**: something goes wrong for a character. The **solution** is how the problem gets fixed.

Ask: "What goes wrong?" and "How does it get better?"

Example: Mia's kite gets stuck in a tree (problem). Her dad uses a long pole to free it (solution).`,
  cause: `# Cause and effect
A **cause** is **why** something happens. An **effect** is **what** happens because of it.

Clue words: **because**, **so**, **since**, **as a result**.

Example: "It rained all night, so the yard was muddy." The rain is the cause; the muddy yard is the effect.`,
  infer: `# Making inferences
Authors don't tell you everything. When you **infer**, you use **clues** from the text plus **what you already know** to figure out something.

Text clue + what I know = inference.

Example: "Sam's teeth chattered and he pulled his scarf tighter." The text never says it is cold, but you can infer that Sam is cold.`,
  vocab: `# Word meaning in a text
When you meet a hard word in a text, use **context clues**: the words and sentences around it.

Try each answer choice in place of the word. The one that makes the sentence make sense is probably right.

Example: "The **parched** plants drooped because it had not rained for weeks." No rain is a clue: parched means very dry.`,
  purpose: `# Why did the author write it?
Authors write to **persuade** (change your mind), **inform** (teach facts) or **entertain** (tell a story or make you smile).

Some texts **explain** how to do something or **describe** a place or thing. Look at what most of the text does.

Example: a text that lists facts about frogs is written to inform.`,
  theme: `# Theme
The **theme** is the **lesson** or message a story teaches. It is a big idea that could apply to many stories, like "Be honest" or "Never give up."

To find it, ask: "What did the main character learn?" and "What does the author want me to learn?"

Example: a turtle keeps practicing and finally wins. The theme might be **hard work pays off**.`,
  seq: `# Sequence of events
**Sequence** is the order things happen in a story: beginning, middle and end.

Clue words: **first**, **next**, **then**, **after that**, **finally**.

Example: First Ava put on her boots. Next she went outside. Then she jumped in a puddle.`,
};
const READ_HINT = {
  main: ["What is almost every sentence about?", "Pick the answer that covers the whole text, not one small part."],
  detail: ["Go back to the text and find the sentence with the answer.", "Put your finger on the words that prove it."],
  char: ["Who is the story about?", "Look for names of people or animals."], setting: ["Where does the story happen?", "Look for place and time words."],
  prob: ["What goes wrong in the story?", "Look for the trouble the character faces."], cause: ["Look for words like because and so.", "Find the part of the text that tells why."],
  infer: ["Look for clues in the text.", "Put the clues together with what you already know."], vocab: ["Read the sentences around the word.", "Try each choice in place of the word."],
  purpose: ["Does the author mostly teach, tell a story, persuade, or explain?", "Think about what most of the text does."],
  theme: ["What does the main character learn?", "What lesson could fit many stories?"],
};
const READ_STEP = {
  main: "Most of the text is about one big idea.", detail: "The text states this detail directly.", char: "The text names this character.",
  setting: "Place and time words in the story show the setting.", prob: "The story shows what goes wrong.", cause: "The text explains why this happened.",
  infer: "Clues in the text, plus what we know, point to this answer.", vocab: "Context clues around the word show its meaning.",
  purpose: "Look at what most of the text does.", theme: "The character's experience teaches this lesson.",
};

const shortName = (ch) => (ch.includes(" named ") ? ch.split(" named ")[1] : ch.replace(/ the \w+$/, ""));
const rimeOf = (w) => (w.match(/[aeiouy]+[^aeiouy]*e?$/) || [w])[0];
const rhymesW = (a, b) => rimeOf(a) === rimeOf(b) || (a.length >= 3 && b.length >= 3 && a.slice(-3) === b.slice(-3));
function allit(s) {
  const c = {};
  for (const w of s.toLowerCase().match(/[a-z']+/g) || []) if (w.length > 2 && w !== "the" && w !== "and") c[w[0]] = (c[w[0]] || 0) + 1;
  return Math.max(0, ...Object.values(c)) >= 3;
}
function renderEdit(d, errs) {
  const agree = d.num === "s" ? s3(d.verb) : d.verb, wrong = d.num === "s" ? d.verb : s3(d.verb);
  let subj = capSubj(d.s);
  if (errs.includes("cap")) subj = subj.charAt(0).toLowerCase() + subj.slice(1);
  return `${subj} ${errs.includes("agree") ? wrong : agree} ${d.comp}${errs.includes("end") ? "" : "."}`;
}

const FIG_DEF = { simile: "a simile compares two things using like or as.", metaphor: "a metaphor says one thing IS another thing, without like or as.",
  personification: "personification gives human actions or feelings to something that is not human.", onomatopoeia: "onomatopoeia is a word that imitates a sound.",
  alliteration: "alliteration repeats the same beginning sound in words close together.", idiom: "an idiom is a saying whose meaning is different from its words.",
  hyperbole: "hyperbole is a huge exaggeration that is not meant to be taken literally." };
const FIG_LESSON = (p) => (p.modes || []).includes("animal") ? `# Animal sounds
Animals talk in their own ways! We use special words for the sounds they make.

A dog says **woof**. A cat says **meow**. A cow says **moo**. A duck says **quack**.

Words that sound like the noise they name are fun to say. Try making each sound!` : `# Figurative language
Writers use **figurative language** to paint pictures with words. It does not mean exactly what the words say.

A **simile** compares using **like** or **as**: as soft as a cloud. A **metaphor** says one thing **is** another: the lake was a mirror.
**Personification** gives human actions to things: the wind whispered. **Onomatopoeia** imitates sounds: buzz, splash.
**Alliteration** repeats beginning sounds: silly seals slide. An **idiom** is a saying with a hidden meaning: a piece of cake (easy). **Hyperbole** is a big exaggeration: I could sleep for a year.`;

/* ================================================================ skills */
const S = (id, name, grade, category, topic, gen, params = {}, std) => ({ id: "ee-" + id, name, grade, category, topic, gen: "ee." + gen,
  params: { ...params, g: grade }, ...(std ? { std } : {}) });
const ALL_FIG = ["simile", "metaphor", "personification", "onomatopoeia", "alliteration", "idiom", "hyperbole"];

export const SKILLS = [
  /* ------------------------------------------------------------ Pre-K */
  S("pk-find-upper", "Find capital letters", "prek", "phonics", "Letters", "letter", { mode: "find-upper" }, "RF.K.1d"),
  S("pk-find-lower", "Find small letters", "prek", "phonics", "Letters", "letter", { mode: "find-lower" }, "RF.K.1d"),
  S("pk-upper-lower", "Match capital and small letters", "prek", "phonics", "Letters", "letter", { mode: "u2l" }, "RF.K.1d"),
  S("pk-hear-letter", "Hear a letter name", "prek", "phonics", "Letters", "letter", { mode: "hear" }, "RF.K.1d"),
  S("pk-abc-next", "What letter comes next?", "prek", "phonics", "The alphabet", "alphabet", { modes: ["after"] }, "RF.K.1d"),
  S("pk-abc-letters", "Letters in ABC order", "prek", "phonics", "The alphabet", "abc", { unit: "letter" }, "RF.K.1d"),
  S("pk-first-sound", "Pictures that begin with a sound", "prek", "phonics", "Beginning sounds", "sound", { pos: "begin", mode: "pick" }, "RF.K.2d"),
  S("pk-first-letter", "Beginning sound letters", "prek", "phonics", "Beginning sounds", "sound", { pos: "begin", mode: "letter" }, "RF.K.3a"),
  S("pk-rhyme", "Rhyming pictures", "prek", "phonics", "Rhyming", "rhyme", {}, "RF.K.2a"),
  S("pk-syllables", "Clap the syllables", "prek", "phonics", "Syllables", "syllables", { max: 2 }, "RF.K.2b"),
  S("pk-sight", "My first sight words", "prek", "sightwords", "Sight words", "sight", { list: "pk", mode: "find" }, "RF.K.3c"),
  S("pk-colors", "Color words", "prek", "sightwords", "Color words", "sight", { list: "colors", mode: "color" }),
  S("pk-opposites", "Opposites", "prek", "vocab", "Opposites", "synAnt", { rel: "ant", tier: 1 }, "L.K.5b"),
  S("pk-naming", "Naming words", "prek", "grammar", "Nouns", "pos", { young: true, pos: "noun" }, "L.K.1b"),
  S("pk-action", "Action words", "prek", "grammar", "Verbs", "pos", { young: true, pos: "verb" }, "L.K.1b"),
  S("pk-animal-sounds", "Animal sounds", "prek", "figurative", "Sound words", "figurative", { modes: ["animal"] }),
  S("pk-listen-main", "Listen: what is it about?", "prek", "reading", "Listening comprehension", "passage", { band: "pk", type: "main" }, "RL.K.2"),
  S("pk-listen-detail", "Listen for details", "prek", "reading", "Listening comprehension", "passage", { band: "pk", type: "detail" }, "RL.K.1"),
  S("pk-listen-who", "Listen: who is in the story?", "prek", "reading", "Listening comprehension", "passage", { band: "pk", type: "char" }, "RL.K.3"),
  S("pk-what-first", "What do you do first?", "prek", "writing", "Order of events", "steps", { modes: ["first"] }, "W.K.3"),
  S("pk-book-parts", "Parts of a book", "prek", "research", "Books", "feature", { set: "book" }, "RI.K.5"),

  /* ------------------------------------------------------ Kindergarten */
  S("k-u2l", "Capital to small letters", "k", "phonics", "Letters", "letter", { mode: "u2l" }, "RF.K.1d"),
  S("k-l2u", "Small to capital letters", "k", "phonics", "Letters", "letter", { mode: "l2u" }, "RF.K.1d"),
  S("k-abc", "Letters before and after", "k", "phonics", "The alphabet", "alphabet", { modes: ["after", "before"] }, "RF.K.1d"),
  S("k-begin-sound", "Beginning sounds", "k", "phonics", "Letter sounds", "sound", { pos: "begin" }, "RF.K.3a"),
  S("k-end-sound", "Ending sounds", "k", "phonics", "Letter sounds", "sound", { pos: "end" }, "RF.K.2d"),
  S("k-end-pick", "Pictures that end with a sound", "k", "phonics", "Letter sounds", "sound", { pos: "end", mode: "pick" }, "RF.K.2d"),
  S("k-middle-vowel", "Middle vowel sounds", "k", "phonics", "Letter sounds", "sound", { pos: "middle" }, "RF.K.2d"),
  S("k-rhyme-odd", "Which one does not rhyme?", "k", "phonics", "Rhyming", "rhyme", { mode: "odd" }, "RF.K.2a"),
  S("k-syllables", "Count syllables", "k", "phonics", "Syllables", "syllables", { max: 3 }, "RF.K.2b"),
  S("k-blend-cvc", "Blend sounds into words", "k", "phonics", "Blending", "blend", { sets: ["cvc"] }, "RF.K.2c"),
  S("k-count-sounds", "Count the sounds in a word", "k", "phonics", "Segmenting", "blend", { sets: ["cvc"], mode: "count" }, "RF.K.2d"),
  S("k-short-vowels", "Short vowel sounds", "k", "phonics", "Vowels", "vowel", { focus: "short" }, "RF.K.3b"),
  S("k-word-families", "Word families", "k", "phonics", "Word families", "wordFamily", { mode: "pick" }, "RF.K.3d"),
  S("k-sight", "Kindergarten sight words", "k", "sightwords", "Sight words", "sight", { list: "k", mode: "hear" }, "RF.K.3c"),
  S("k-spell-cvc", "Spell short words", "k", "spelling", "Spelling", "spell", { lists: ["cvc"], mode: "pic" }, "L.K.2d"),
  S("k-plural-s", "One and more than one", "k", "grammar", "Plurals", "plural", { rules: ["s"], mode: "count" }, "L.K.1c"),
  S("k-opposites", "Opposites", "k", "vocab", "Opposites", "synAnt", { rel: "ant", tier: 1 }, "L.K.5b"),
  S("k-capital-i", "Capital letters and the word I", "k", "punctuation", "Capital letters", "capital", { lv: "k" }, "L.K.2a"),
  S("k-end-marks", "Periods and question marks", "k", "punctuation", "End marks", "stype", { types: ["statement", "question"], mode: "mark" }, "L.K.2b"),
  S("k-complete", "Complete sentences", "k", "grammar", "Sentences", "sentence", { mode: "pick" }, "L.K.1f"),
  S("k-read-main", "What is the story about?", "k", "reading", "Reading comprehension", "passage", { band: "k1", type: "main" }, "RL.K.2"),
  S("k-read-detail", "Key details", "k", "reading", "Reading comprehension", "passage", { band: "k1", type: "detail" }, "RL.K.1"),
  S("k-read-char", "Characters in a story", "k", "reading", "Reading comprehension", "passage", { band: "k1", type: "char" }, "RL.K.3"),
  S("k-story", "Characters and setting", "k", "literature", "Story elements", "story", { modes: ["char", "setting"] }, "RL.K.3"),
  S("k-steps", "Put the steps in order", "k", "writing", "Order of events", "steps", { modes: ["order", "first"] }, "W.K.3"),

  /* ---------------------------------------------------------- Grade 1 */
  S("1-abc-words", "Words in ABC order", "1", "research", "ABC order", "abc", { depth: 1 }, "L.1.2"),
  S("1-blends", "Beginning blends", "1", "phonics", "Blends", "digraph", { set: "bl-begin" }, "RF.1.2b"),
  S("1-end-blends", "Ending blends", "1", "phonics", "Blends", "digraph", { set: "bl-end" }, "RF.1.2b"),
  S("1-digraphs", "Beginning digraphs", "1", "phonics", "Digraphs", "digraph", { set: "dg-begin" }, "RF.1.3a"),
  S("1-end-digraphs", "Ending digraphs", "1", "phonics", "Digraphs", "digraph", { set: "dg-end" }, "RF.1.3a"),
  S("1-long-short", "Long and short vowels", "1", "phonics", "Vowels", "vowel", {}, "RF.1.2a"),
  S("1-long-pick", "Find the long vowel", "1", "phonics", "Vowels", "vowel", { mode: "pick" }, "RF.1.3c"),
  S("1-silent-e", "Silent e", "1", "phonics", "Silent e", "silentE", {}, "RF.1.3c"),
  S("1-vowel-teams", "Vowel teams", "1", "phonics", "Vowel teams", "vowelTeam", { set: "long" }, "RF.1.3c"),
  S("1-blend-sounds", "Blend words with blends and digraphs", "1", "phonics", "Blending", "blend", { sets: ["blend", "dig"] }, "RF.1.2b"),
  S("1-build-family", "Build words in a family", "1", "phonics", "Word families", "wordFamily", { mode: "build" }, "RF.1.3b"),
  S("1-sight", "Grade 1 sight words", "1", "sightwords", "Sight words", "sight", { list: "g1", mode: "hear" }, "RF.1.3g"),
  S("1-spell", "Spell words with blends and digraphs", "1", "spelling", "Spelling", "spell", { lists: ["blend", "digraph"], mode: "mix" }, "L.1.2d"),
  S("1-plural", "Plurals with -s and -es", "1", "grammar", "Plurals", "plural", { rules: ["s", "es"] }, "L.1.1c"),
  S("1-ing-ed", "Adding -ed and -ing", "1", "spelling", "Word endings", "suffix", { rules: ["plain"], suf: "both" }, "L.1.4c"),
  S("1-compound", "Compound words", "1", "vocab", "Compound words", "compound", { mode: "split" }, "L.1.4c"),
  S("1-homophones", "Homophones", "1", "vocab", "Homophones", "homophone", { tier: 1 }, "L.1.2d"),
  S("1-synonyms", "Synonyms", "1", "vocab", "Synonyms", "synAnt", { rel: "syn", tier: 1 }, "L.1.5"),
  S("1-nouns", "Nouns", "1", "grammar", "Parts of speech", "pos", { pos: "noun" }, "L.1.1b"),
  S("1-verbs", "Verbs", "1", "grammar", "Parts of speech", "pos", { pos: "verb" }, "L.1.1e"),
  S("1-sentence-types", "Statements, questions and exclamations", "1", "grammar", "Kinds of sentences", "stype", { types: ["statement", "question", "exclamation"] }, "L.1.1j"),
  S("1-capitals", "Capitalize names and days", "1", "punctuation", "Capital letters", "capital", { lv: "1", mode: "mix" }, "L.1.2a"),
  S("1-commas", "Commas in dates and lists", "1", "punctuation", "Commas", "commas", { kinds: ["date", "list"] }, "L.1.2c"),
  S("1-past-present", "Past, present and future", "1", "grammar", "Verb tenses", "tense", { modes: ["identify"] }, "L.1.1e"),
  S("1-read-main", "Main idea", "1", "reading", "Reading comprehension", "passage", { band: "k1", type: "main" }, "RL.1.2"),
  S("1-read-seq", "Order of events", "1", "reading", "Reading comprehension", "passage", { band: "k1", type: "seq" }, "RL.1.3"),
  S("1-read-setting", "Setting", "1", "reading", "Reading comprehension", "passage", { band: "k1", type: "setting" }, "RL.1.3"),
  S("1-read-problem", "Problem in a story", "1", "reading", "Reading comprehension", "passage", { band: "k1", type: "prob" }, "RL.1.3"),
  S("1-story", "Story elements", "1", "literature", "Story elements", "story", { modes: ["char", "setting", "problem", "solution"] }, "RL.1.3"),
  S("1-poem", "Rhymes in poems", "1", "literature", "Poetry", "poem", { band: 1, modes: ["rhyme", "lines"] }, "RL.1.4"),
  S("1-steps", "Time-order words", "1", "writing", "Order of events", "steps", { modes: ["order", "link"] }, "W.1.3"),
  S("1-text-features", "Text features", "1", "research", "Text features", "feature", { set: "text" }, "RI.1.5"),

  /* ---------------------------------------------------------- Grade 2 */
  S("2-dictionary-first", "Which comes first in a dictionary?", "2", "research", "Dictionary skills", "dictionary", { mode: "first" }, "L.2.2e"),
  S("2-abc-second", "ABC order to the second letter", "2", "research", "ABC order", "abc", { depth: 2 }, "L.2.2e"),
  S("2-vowel-diph", "Vowel teams oo, ou, ow, oi, oy, aw", "2", "phonics", "Vowel teams", "vowelTeam", { set: "diph" }, "RF.2.3b"),
  S("2-bossy-r", "Bossy r words", "2", "phonics", "R-controlled vowels", "vowelTeam", { set: "rctrl" }, "RF.2.3b"),
  S("2-syllables", "Words with many syllables", "2", "phonics", "Syllables", "syllables", { max: 4, mode: "pick" }, "RF.2.3c"),
  S("2-sight", "Spell grade 2 sight words", "2", "sightwords", "Sight words", "sight", { list: "g2", mode: "spell" }, "RF.2.3f"),
  S("2-spell", "Spell silent e and vowel team words", "2", "spelling", "Spelling", "spell", { lists: ["silente", "team"], mode: "type" }, "L.2.2d"),
  S("2-plural-ies", "Plurals with -es and -ies", "2", "grammar", "Plurals", "plural", { rules: ["es", "ies"] }, "L.2.1b"),
  S("2-plural-irregular", "Irregular plurals", "2", "grammar", "Plurals", "plural", { rules: ["irr", "same", "ves"] }, "L.2.1b"),
  S("2-ed-ing", "Spelling with -ed and -ing", "2", "spelling", "Word endings", "suffix", { rules: ["plain", "drope", "double"], suf: "both" }, "L.2.2d"),
  S("2-prefixes", "Prefixes un- and re-", "2", "vocab", "Prefixes", "affix", { kind: "prefix", list: ["un", "re"] }, "L.2.4b"),
  S("2-compound", "Compound words", "2", "vocab", "Compound words", "compound", { mode: "mix" }, "L.2.4d"),
  S("2-homophones", "Homophones", "2", "vocab", "Homophones", "homophone", { tier: 2 }, "L.2.2d"),
  S("2-antonyms", "Antonyms", "2", "vocab", "Antonyms", "synAnt", { rel: "ant", tier: 2 }, "L.2.5"),
  S("2-multi-meaning", "Multiple-meaning words", "2", "vocab", "Word meanings", "multiMeaning", {}, "L.2.4a"),
  S("2-context", "Context clues", "2", "vocab", "Context clues", "context", { tier: 2 }, "L.2.4a"),
  S("2-adjectives", "Adjectives", "2", "grammar", "Parts of speech", "pos", { pos: "adj" }, "L.2.1e"),
  S("2-irregular-past", "Irregular past tense verbs", "2", "grammar", "Verb tenses", "tense", { modes: ["irregular"] }, "L.2.1d"),
  S("2-sva", "Subject-verb agreement", "2", "grammar", "Agreement", "sva", { be: true }, "L.2.1"),
  S("2-pronouns", "Subject pronouns", "2", "grammar", "Pronouns", "pronoun", { modes: ["subj"] }, "L.2.1"),
  S("2-capitals", "Capitalize places and holidays", "2", "punctuation", "Capital letters", "capital", { lv: "2", mode: "mix" }, "L.2.2a"),
  S("2-commas-letters", "Commas in letters and addresses", "2", "punctuation", "Commas", "commas", { kinds: ["greeting", "closing", "address"] }, "L.2.2b"),
  S("2-contractions", "Contractions", "2", "punctuation", "Apostrophes", "apos", { modes: ["contract"] }, "L.2.2c"),
  S("2-conj", "Conjunctions", "2", "grammar", "Conjunctions", "conj", {}, "L.2.1f"),
  S("2-read-main", "Main idea", "2", "reading", "Reading comprehension", "passage", { band: "2", type: "main" }, "RI.2.2"),
  S("2-read-detail", "Key details", "2", "reading", "Reading comprehension", "passage", { band: "2", type: "detail" }, "RI.2.1"),
  S("2-read-cause", "Cause and effect", "2", "reading", "Reading comprehension", "passage", { band: "2", type: "cause" }, "RI.2.3"),
  S("2-read-seq", "Sequence of events", "2", "reading", "Reading comprehension", "passage", { band: "2", type: "seq" }, "RL.2.5"),
  S("2-read-char", "Characters", "2", "reading", "Reading comprehension", "passage", { band: "2", type: "char" }, "RL.2.3"),
  S("2-poem", "Lines, stanzas and rhymes", "2", "literature", "Poetry", "poem", { band: 2, modes: ["rhyme", "lines", "stanzas"] }, "RL.2.4"),
  S("2-fact-opinion", "Fact or opinion", "2", "reading", "Fact and opinion", "factOp", {}, "RI.2.8"),
  S("2-text-features", "Text features", "2", "research", "Text features", "feature", { set: "text" }, "RI.2.5"),
  S("2-topic-sentence", "Topic sentences and details", "2", "writing", "Paragraphs", "para", { modes: ["topic", "detail"] }, "W.2.2"),
  S("2-reference", "Choose a reference source", "2", "research", "Reference sources", "reference", { modes: ["source"] }, "W.2.8"),

  /* ---------------------------------------------------------- Grade 3 */
  S("3-guide-words", "Dictionary guide words", "3", "research", "Dictionary skills", "dictionary", { mode: "guide" }, "L.3.2g"),
  S("3-abc-third", "ABC order to the third letter", "3", "research", "ABC order", "abc", { depth: 3 }, "L.3.2g"),
  S("3-syllables", "Syllables in long words", "3", "phonics", "Syllables", "syllables", { max: 5 }, "RF.3.3c"),
  S("3-sight", "Spell grade 3 high-frequency words", "3", "sightwords", "High-frequency words", "sight", { list: "g3", mode: "spell" }, "L.3.2e"),
  S("3-spell", "Spell tricky words", "3", "spelling", "Spelling", "spell", { lists: ["rctrl", "multi", "tricky3"], mode: "type" }, "L.3.2f"),
  S("3-suffix-rules", "Suffix spelling rules", "3", "spelling", "Word endings", "suffix", { rules: ["ychange", "double", "drope"], suf: "both" }, "L.3.2e"),
  S("3-root-word", "Find the root word", "3", "vocab", "Root words", "suffix", { rules: ["plain", "drope", "double", "ychange"], suf: "both", mode: "root" }, "L.3.4c"),
  S("3-prefixes", "Prefixes", "3", "vocab", "Prefixes", "affix", { kind: "prefix" }, "L.3.4b"),
  S("3-suffixes", "Suffixes -ful, -less, -er, -ly", "3", "vocab", "Suffixes", "affix", { kind: "suffix", list: ["ful", "less", "er", "ly"] }, "L.3.4b"),
  S("3-homophones", "Homophones", "3", "vocab", "Homophones", "homophone", { tier: 3 }, "L.3.2"),
  S("3-synonyms", "Synonyms", "3", "vocab", "Synonyms", "synAnt", { rel: "syn", tier: 2 }, "L.3.5"),
  S("3-context", "Context clues", "3", "vocab", "Context clues", "context", { tier: 3 }, "L.3.4a"),
  S("3-adverbs", "Adverbs", "3", "grammar", "Parts of speech", "pos", { pos: "adv" }, "L.3.1a"),
  S("3-verbs-all", "Find all the verbs", "3", "grammar", "Parts of speech", "pos", { pos: "verb", mode: "multi" }, "L.3.1a"),
  S("3-tense", "Past, present and future tense", "3", "grammar", "Verb tenses", "tense", { modes: ["past", "future", "irregular"] }, "L.3.1e"),
  S("3-pronouns", "Subject and object pronouns", "3", "grammar", "Pronouns", "pronoun", { modes: ["subj", "obj"] }, "L.3.1a"),
  S("3-comparatives", "Comparing with adjectives", "3", "grammar", "Adjectives", "adjComp", {}, "L.3.1g"),
  S("3-fragments", "Sentence or fragment?", "3", "grammar", "Sentences", "sentence", { mode: "is" }, "L.3.1i"),
  S("3-conj", "Conjunctions", "3", "grammar", "Conjunctions", "conj", {}, "L.3.1h"),
  S("3-commas", "Commas in dates, places and lists", "3", "punctuation", "Commas", "commas", { kinds: ["date", "daydate", "address", "list"] }, "L.3.2b"),
  S("3-possessives", "Possessive nouns", "3", "punctuation", "Apostrophes", "apos", { modes: ["poss"] }, "L.3.2d"),
  S("3-quotes", "Quotation marks", "3", "punctuation", "Dialogue", "quotes", { pos: "before" }, "L.3.2c"),
  S("3-read-main", "Main idea", "3", "reading", "Reading comprehension", "passage", { band: "3", type: "main" }, "RI.3.2"),
  S("3-read-infer", "Make inferences", "3", "reading", "Reading comprehension", "passage", { band: "3", type: "infer" }, "RL.3.1"),
  S("3-read-cause", "Cause and effect", "3", "reading", "Reading comprehension", "passage", { band: "3", type: "cause" }, "RI.3.3"),
  S("3-read-vocab", "Word meaning in context", "3", "reading", "Reading comprehension", "passage", { band: "3", type: "vocab" }, "RI.3.4"),
  S("3-read-purpose", "Why the author wrote it", "3", "reading", "Reading comprehension", "passage", { band: "3", type: "purpose" }, "RI.3.6"),
  S("3-author-purpose", "Author's purpose: P.I.E.", "3", "reading", "Author's purpose", "purpose", {}, "RI.3.6"),
  S("3-genre", "Genres", "3", "literature", "Genres", "genre", {}, "RL.3.5"),
  S("3-poem", "Poems: stanzas, rhyme and topic", "3", "literature", "Poetry", "poem", { band: 3, modes: ["rhyme", "stanzas", "topic", "term"] }, "RL.3.5"),
  S("3-similes", "Similes and metaphors", "3", "figurative", "Figurative language", "figurative", { modes: ["which", "name"], types: ["simile", "metaphor"] }, "L.3.5a"),
  S("3-para", "Supporting details", "3", "writing", "Paragraphs", "para", { modes: ["detail", "nobelong"] }, "W.3.2b"),
  S("3-edit", "Edit a sentence", "3", "writing", "Editing", "edit", { mode: "what" }, "W.3.5"),
  S("3-reference", "Reference sources and keywords", "3", "research", "Research", "reference", { modes: ["source", "keyword"] }, "W.3.8"),

  /* ---------------------------------------------------------- Grade 4 */
  S("4-dictionary", "Dictionary skills", "4", "research", "Dictionary skills", "dictionary", { mode: "mix" }, "L.4.4c"),
  S("4-spell", "Spell challenging words", "4", "spelling", "Spelling", "spell", { lists: ["multi", "tricky3", "tricky45"], mode: "type" }, "L.4.2d"),
  S("4-misspelled", "Find the correct spelling", "4", "spelling", "Spelling", "spell", { lists: ["tricky3", "tricky45"], mode: "pick" }, "L.4.2d"),
  S("4-suffixes", "Suffixes", "4", "vocab", "Suffixes", "affix", { kind: "suffix" }, "L.4.4b"),
  S("4-roots", "Greek and Latin roots", "4", "vocab", "Roots", "roots", {}, "L.4.4b"),
  S("4-homophones", "Commonly confused words", "4", "vocab", "Homophones", "homophone", { tier: 4 }, "L.4.1g"),
  S("4-context", "Context clues", "4", "vocab", "Context clues", "context", { tier: 4 }, "L.4.4a"),
  S("4-synonyms", "Synonyms", "4", "vocab", "Synonyms", "synAnt", { rel: "syn", tier: 3 }, "L.4.5c"),
  S("4-antonyms", "Antonyms", "4", "vocab", "Antonyms", "synAnt", { rel: "ant", tier: 3 }, "L.4.5c"),
  S("4-multi-meaning", "Multiple-meaning words", "4", "vocab", "Word meanings", "multiMeaning", {}, "L.4.4a"),
  S("4-pronouns", "Pronouns", "4", "grammar", "Pronouns", "pronoun", { modes: ["subj", "obj", "poss"] }, "L.4.1a"),
  S("4-prepositions", "Prepositions", "4", "grammar", "Parts of speech", "pos", { pos: "prep" }, "L.4.1e"),
  S("4-progressive", "Progressive verb tenses", "4", "grammar", "Verb tenses", "tense", { modes: ["progressive"] }, "L.4.1b"),
  S("4-comparatives", "Comparative and superlative adjectives", "4", "grammar", "Adjectives", "adjComp", {}, "L.4.1d"),
  S("4-runon", "Spot a run-on sentence", "4", "grammar", "Sentences", "sentence", { mode: "runon" }, "L.4.1f"),
  S("4-fix-runon", "Fix run-on sentences", "4", "grammar", "Sentences", "sentence", { mode: "fix" }, "L.4.1f"),
  S("4-commas", "Commas in compound sentences", "4", "punctuation", "Commas", "commas", { kinds: ["compound", "intro", "list"] }, "L.4.2c"),
  S("4-quotes", "Punctuating dialogue", "4", "punctuation", "Dialogue", "quotes", { pos: "both" }, "L.4.2b"),
  S("4-apostrophes", "Contractions and possessives", "4", "punctuation", "Apostrophes", "apos", { modes: ["contract", "expand", "poss"] }, "L.4.2"),
  S("4-read-main", "Main idea", "4", "reading", "Reading comprehension", "passage", { band: "4", type: "main" }, "RI.4.2"),
  S("4-read-infer", "Make inferences", "4", "reading", "Reading comprehension", "passage", { band: "4", type: "infer" }, "RL.4.1"),
  S("4-read-theme", "Theme", "4", "literature", "Theme", "passage", { band: "4", type: "theme" }, "RL.4.2"),
  S("4-read-vocab", "Word meaning in context", "4", "reading", "Reading comprehension", "passage", { band: "4", type: "vocab" }, "RI.4.4"),
  S("4-read-detail", "Key details", "4", "reading", "Reading comprehension", "passage", { band: "4", type: "detail" }, "RI.4.1"),
  S("4-figurative", "Figurative language", "4", "figurative", "Figurative language", "figurative",
    { modes: ["which", "name"], types: ["simile", "metaphor", "personification", "hyperbole"] }, "L.4.5a"),
  S("4-idioms", "Idioms", "4", "figurative", "Idioms", "figurative", { modes: ["idiom"] }, "L.4.5b"),
  S("4-poem", "Poems", "4", "literature", "Poetry", "poem", { band: 4, modes: ["rhyme", "stanzas", "topic", "term"] }, "RL.4.5"),
  S("4-genre", "Genres", "4", "literature", "Genres", "genre", {}, "RL.4.5"),
  S("4-fact-opinion", "Facts and opinions", "4", "reading", "Fact and opinion", "factOp", { multi: true }, "RI.4.8"),
  S("4-para", "Paragraphs: topic and details", "4", "writing", "Paragraphs", "para", { modes: ["topic", "nobelong"] }, "W.4.2a"),
  S("4-edit", "Edit sentences", "4", "writing", "Editing", "edit", { mode: "pick" }, "W.4.5"),
  S("4-research", "Research: keywords and reliable sources", "4", "research", "Research", "reference", { modes: ["keyword", "reliable"] }, "W.4.8"),

  /* ---------------------------------------------------------- Grade 5 */
  S("5-roots", "Greek and Latin roots", "5", "vocab", "Roots", "roots", {}, "L.5.4b"),
  S("5-prefixes", "Prefixes", "5", "vocab", "Prefixes", "affix", { kind: "prefix" }, "L.5.4b"),
  S("5-suffixes", "Suffixes", "5", "vocab", "Suffixes", "affix", { kind: "suffix" }, "L.5.4b"),
  S("5-spell", "Spell grade 5 words", "5", "spelling", "Spelling", "spell", { lists: ["tricky45"], mode: "type" }, "L.5.2e"),
  S("5-misspelled", "Choose the correct spelling", "5", "spelling", "Spelling", "spell", { lists: ["tricky45"], mode: "pick" }, "L.5.2e"),
  S("5-context", "Context clues", "5", "vocab", "Context clues", "context", { tier: 4 }, "L.5.4a"),
  S("5-synonyms", "Synonyms and antonyms", "5", "vocab", "Synonyms", "synAnt", { rel: "syn", tier: 3 }, "L.5.5c"),
  S("5-homophones", "Commonly confused words", "5", "vocab", "Homophones", "homophone", { tier: 4 }, "L.5.2"),
  S("5-perfect", "Perfect verb tenses", "5", "grammar", "Verb tenses", "tense", { modes: ["perfect"] }, "L.5.1b"),
  S("5-tense-mix", "Choosing the right tense", "5", "grammar", "Verb tenses", "tense", { modes: ["past", "progressive", "perfect", "future"] }, "L.5.1c"),
  S("5-adverbs-all", "Find all the adverbs", "5", "grammar", "Parts of speech", "pos", { pos: "adv", mode: "multi" }, "L.5.1"),
  S("5-pronouns", "Pronouns in sentences", "5", "grammar", "Parts of speech", "pos", { pos: "pron" }, "L.5.1"),
  S("5-conj-sub", "Although, since, until", "5", "grammar", "Conjunctions", "conj", { mode: "sub" }, "L.5.1e"),
  S("5-sentences", "Fixing run-ons", "5", "grammar", "Sentences", "sentence", { mode: "fix" }, "L.5.1"),
  S("5-commas", "All about commas", "5", "punctuation", "Commas", "commas",
    { kinds: ["list", "date", "address", "greeting", "closing", "intro", "compound", "direct"] }, "L.5.2b"),
  S("5-direct-address", "Commas with names and introductory words", "5", "punctuation", "Commas", "commas", { kinds: ["direct", "intro"] }, "L.5.2c"),
  S("5-quotes", "Punctuating dialogue", "5", "punctuation", "Dialogue", "quotes", { pos: "both" }, "L.5.2"),
  S("5-read-main", "Main idea", "5", "reading", "Reading comprehension", "passage", { band: "5", type: "main" }, "RI.5.2"),
  S("5-read-infer", "Make inferences", "5", "reading", "Reading comprehension", "passage", { band: "5", type: "infer" }, "RL.5.1"),
  S("5-read-theme", "Theme", "5", "literature", "Theme", "passage", { band: "5", type: "theme" }, "RL.5.2"),
  S("5-read-vocab", "Word meaning in context", "5", "reading", "Reading comprehension", "passage", { band: "5", type: "vocab" }, "RI.5.4"),
  S("5-read-purpose", "Author's purpose", "5", "reading", "Reading comprehension", "passage", { band: "5", type: "purpose" }, "RI.5.8"),
  S("5-figurative", "Figurative language", "5", "figurative", "Figurative language", "figurative", { modes: ["which", "name"], types: ALL_FIG }, "L.5.5a"),
  S("5-idioms-sounds", "Idioms and sound words", "5", "figurative", "Idioms", "figurative", { modes: ["idiom", "sound"] }, "L.5.5b"),
  S("5-poem", "Poetry terms", "5", "literature", "Poetry", "poem", { band: 4, modes: ["term", "topic", "rhyme", "stanzas"] }, "RL.5.5"),
  S("5-genre", "Genres", "5", "literature", "Genres", "genre", {}, "RL.5.9"),
  S("5-para", "Building a paragraph", "5", "writing", "Paragraphs", "para", { modes: ["topic", "detail", "nobelong"] }, "W.5.2"),
  S("5-edit", "Edit sentences", "5", "writing", "Editing", "edit", { mode: "pick" }, "W.5.5"),
  S("5-research", "Research skills", "5", "research", "Research", "reference", { modes: ["reliable", "keyword", "source"] }, "W.5.8"),
];

export const VISUALS = {};

// Raw banks, exported so tests (and other modules) can look things up by key.
export const BANKS = { ALL_WORDS: ALL_WORDS_LIST, DICT, SYL, PHON, FAMILIES, BEGIN, END, CVC3, SHORT_W, LONG_W, SILENT_E, DG, VTEAM, SIGHT, COLOR_PIC,
  PLURAL_BANK, ING_BANK, CONCEPTS, CWORDS, COMPOUNDS, NONCOMP, HOMOPHONES, HOMO_DEF, MULTI_MEANING, CONTEXT, PREFIXES, SUFFIXES, ROOTS, SPELL_LISTS,
  POEMS, POEM_TERMS, FIG, LITERAL, FIG_CONFLICT, ANIMAL_SOUNDS, FACTS, OPINIONS, FEATURES, PURPOSE_BANK, GENRES, GENRE_CONFLICT, PARAS, PROCS, ST_CHARS, ST_SETS, ST_PROBS,
  REF_TASKS, REF_DESC, KEYWORD_TASKS, RELIABLE, CONJ_PAIRS, SUB_PAIRS, COMMANDS, PREDS, SNP, DEP, VERBS, YOUNG_LEX, LEX, CONTR, POSS_OWNERS, ADJ_CMP,
  LONG_ADJ, LIST_FRAMES, INTROS, QUOTE_TEXT, PRON_NP, PLACES, NAMES };
