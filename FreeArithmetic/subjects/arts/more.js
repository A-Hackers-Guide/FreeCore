// Art & music expansion (prefix "art."): extra procedural generators for every grade.
// Early years: beats, colour/shape spotting, sound patterns, rainbow order, word rhythms.
// Elementary/middle: stage grid, rhythm counting, bar lines, tempo maths, radial design, paint ratios.
// High school/college: key signatures, scale degrees, pentatonic and other scales, chord tones,
// compound intervals, transposing instruments, figured bass, harmonics, exposure stops, hue maths.
// All pitch work is done from letters + semitones so every spelling is theoretically correct.
import { L, cap, mc, orderQ, nCh, mod, ORDN, fmt, roundTo } from "./lib.js";

/* ============================================================== pitch helpers */
const LETS = "CDEFGAB";
const NATS = [0, 2, 4, 5, 7, 9, 11];
const AU = { "-2": "♭♭", "-1": "♭", 0: "", 1: "♯", 2: "♯♯" };
const AA = { "-2": "bb", "-1": "b", 0: "", 1: "#", 2: "##" };
const nt = (l, a = 0, o = 4) => ({ l, a, o });
const midiOf = (n) => 12 * (n.o + 1) + NATS[n.l] + n.a;
const stepOf = (n) => n.o * 7 + n.l;
const fromStep = (st, target) => { const o = Math.floor(st / 7), l = mod(st, 7); return { l, a: target - (12 * (o + 1) + NATS[l]), o }; };
const upIv = (n, num, semis) => fromStep(stepOf(n) + num - 1, midiOf(n) + semis);
const downIv = (n, num, semis) => fromStep(stepOf(n) - (num - 1), midiOf(n) - semis);
const dn = (n, oct = false) => LETS[n.l] + AU[n.a] + (oct ? n.o : "");
const nm = (n) => LETS[n.l] + AA[n.a] + n.o;
const pcOf = (n) => mod(NATS[n.l] + n.a, 12);
const BASE = [0, 2, 4, 5, 7, 9, 11];
const isPerf = (num) => [0, 3, 4].includes((num - 1) % 7);
const semisOf = (num, q) => { const c = (num - 1) % 7, b = BASE[c] + 12 * Math.floor((num - 1) / 7); return b + (isPerf(num) ? { P: 0, A: 1, d: -1 }[q] : { M: 0, m: -1, A: 1, d: -2 }[q]); };
const QN = { P: "perfect", M: "major", m: "minor", A: "augmented", d: "diminished" };
const numName = (num) => (num === 1 ? "unison" : num === 8 ? "octave" : ORDN(num));
const ivName = (num, q) => `${QN[q]} ${numName(num)}`;
// Circle of fifths position -> tonic (C = 0, G = 1, F = -1 ...)
const fromFifths = (f, o = 4) => { const idx = mod(f + 1, 7); return { l: LETS.indexOf("FCGDAEB"[idx]), a: Math.floor((f + 1) / 7), o }; };
const MAJ = [0, 2, 4, 5, 7, 9, 11], NMIN = [0, 2, 3, 5, 7, 8, 10];
const scaleOf = (tonic, pat) => pat.map((s, i) => upIv(tonic, i + 1, s));
const sigList = (k) => (k >= 0 ? "FCGDAEB".slice(0, k).split("").map((c) => c + "♯") : "BEADGCF".slice(0, -k).split("").map((c) => c + "♭"));
const sigText = (k) => (k === 0 ? "no sharps or flats" : k > 0 ? `${k} sharp${k > 1 ? "s" : ""}` : `${-k} flat${k < -1 ? "s" : ""}`);
const keyRange = (r, max, min = 0) => { const ks = []; for (let k = -max; k <= max; k++) if (Math.abs(k) >= min) ks.push(k); return r.pick(ks); };
const LETTER_LABELS = ["A", "B", "C", "D", "E", "F"];
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const isInt = (x) => Math.abs(x - Math.round(x)) < 1e-9;

const G = {};

/* ============================================================== EARLY YEARS */
const BEAT_ICONS = [["🥁", "drum beat", "drum beats"], ["👏", "clap", "claps"], ["🔔", "bell ring", "bell rings"], ["🦶", "stomp", "stomps"]];
G["art.countBeats"] = {
  lesson: "Music has a **beat**: a steady pulse, like a heartbeat or a clock going tick, tick, tick.\n\n" +
    "We can play the beat on a drum, clap it with our hands or stomp it with our feet. Each clap is **one** beat.\n\n" +
    "To count beats in a picture, touch each one and count out loud: one, two, three... The last number you say is how many beats there are.\n\n" +
    "Try it now: clap four times and count with each clap. [[say:en-US|one, two, three, four]]",
  gen(r, level, p = {}) {
    const max = p.max || 5;
    const hi = Math.min(max, L(level, [3, 4, 5, Math.max(5, max - 2), max]));
    const lo = Math.min(hi, L(level, [1, 2, 2, 3, 4]));
    const n = r.int(lo, hi);
    const [ic, one, many] = r.pick(BEAT_ICONS);
    const seq = Array(n).fill(ic);
    let other = null;
    if (level >= 4) {
      other = r.pick(BEAT_ICONS.filter((b) => b[0] !== ic));
      const extra = r.int(1, level === 4 ? 2 : 3);
      for (let i = 0; i < extra; i++) seq.splice(r.int(0, seq.length), 0, other[0]);
    }
    const q = other ? `${seq.join(" ")}\n\nCount only the **${many}** ${ic}. How many ${ic} are there?`
      : `${seq.join(" ")}\n\nEach ${ic} is one ${one}. How many ${many} are there?`;
    const counting = Array.from({ length: n }, (_, i) => i + 1).join(", ");
    return {
      q, a: { kind: "num", value: n },
      hints: ["Touch each picture and count out loud.", other ? `Skip every ${other[0]}: only count ${ic}.` : "Clap once for every picture as you count."],
      steps: [`Counting the ${ic}: ${counting}.`, `There ${n === 1 ? "is" : "are"} **${n}** ${n === 1 ? one : many}.`],
      data: { seq, target: ic },
    };
  },
};

const FAM = {
  red: ["#e53935", "#f44336", "#c62828"], orange: ["#fb8c00", "#ff9800", "#ef6c00"], yellow: ["#fdd835", "#ffeb3b", "#fbc02d"],
  green: ["#43a047", "#66bb6a", "#2e7d32"], blue: ["#1e88e5", "#42a5f5", "#1565c0"], purple: ["#8e24aa", "#ab47bc", "#6a1b9a"],
  pink: ["#f06292", "#f48fb1", "#ec407a"], brown: ["#795548", "#8d6e63", "#5d4037"], black: ["#212121"], white: ["#fafafa"], gray: ["#9e9e9e"],
};
const CLASH = { red: ["orange", "pink", "purple", "brown"], orange: ["red", "yellow", "brown"], yellow: ["orange", "green", "white"], green: ["yellow", "blue"], blue: ["green", "purple"],
  purple: ["blue", "pink", "red"], pink: ["red", "purple"], brown: ["orange", "red", "black"], black: ["brown", "gray"], white: ["gray", "yellow"], gray: ["black", "white"] };
G["art.oddColor"] = {
  lesson: "Artists look closely at **colours**. Sometimes things look the same at first, but one is different.\n\n" +
    "To find the odd one out, look at each colour in turn and say its name: red, red, blue, red. The one with a different name is the odd one out.\n\n" +
    "Colours can be lighter or darker and still belong to the same family: pale blue, sky blue and navy are all **blues**.\n\n" +
    "Look around your room: can you find three things that are all the same colour, and one that is not?",
  gen(r, level, p = {}) {
    const fams = p.set === "plus" ? Object.keys(FAM) : ["red", "orange", "yellow", "green", "blue", "purple"];
    const k = L(level, [3, 3, 4, 4, 5]);
    const main = r.pick(fams.filter((f) => level < 3 || FAM[f].length > 1 || p.set !== "plus"));
    const odd = r.pick(fams.filter((f) => f !== main && !CLASH[main].includes(f)));
    const pos = r.int(0, k - 1);
    const shades = level >= 3;
    const fs = [], hexes = [];
    for (let i = 0; i < k; i++) {
      const f = i === pos ? odd : main;
      fs.push(f);
      hexes.push(shades ? r.pick(FAM[f]) : FAM[f][0]);
    }
    const choices = LETTER_LABELS.slice(0, k);
    const q = level >= 5 ? `Which swatch is **not** a kind of ${main}?` : "Which colour is **different** from the others?";
    return {
      q, a: { kind: "choice", index: pos }, choices, keypad: "choice",
      visual: { type: "arts-swatch", colors: hexes, labels: choices },
      hints: ["Say the colour name of each swatch out loud.", `Most of the swatches are ${main}${shades ? " (some lighter, some darker)" : ""}.`],
      steps: [`Swatches ${choices.filter((_, i) => i !== pos).join(", ")} are all ${main}.`, `Swatch **${choices[pos]}** is ${odd}, so it is the odd one out.`],
      data: { fams: fs, hexes, main, odd },
    };
  },
};

const SOUND_UNITS = [["👏", "clap"], ["🦶", "stomp"], ["🥁", "drum"], ["🔔", "bell"], ["🎵", "sing"]];
const SHAPE_UNITS = [["red-circle", "red circle"], ["blue-square", "blue square"], ["yellow-star", "yellow star"], ["green-triangle", "green triangle"], ["purple-heart", "purple heart"], ["orange-hexagon", "orange hexagon"]];
const CORES = [["AB"], ["AB", "AAB", "ABB"], ["AAB", "ABB", "ABC"], ["ABC", "AABB", "ABAC"], ["AABC", "ABCC", "ABBC", "ABCD"], ["ABCD", "AABBC", "ABCBA"]];
G["art.soundPattern"] = {
  lesson: (p = {}) => (p.visual
    ? "Artists decorate borders of rugs, pots and buildings with **patterns**: a group of shapes or colours that repeats again and again.\n\n" +
      "The group that repeats is called the **unit** (or core). In red circle, blue square, red circle, blue square... the unit is *red circle, blue square*.\n\n" +
      "To find what comes next: find the unit, say it out loud a few times, and keep going.\n\n" +
      "Look for patterns on tiles, fabric and wrapping paper. Can you spot the unit that repeats?"
    : "A **pattern** is something that repeats. Music is full of patterns of sounds.\n\n" +
      "Clap, stomp, clap, stomp, clap, stomp... The part that repeats is *clap, stomp*. We can call it an **AB** pattern.\n\n" +
      "Some patterns are longer: clap, clap, stomp (AAB) or drum, bell, clap (ABC).\n\n" +
      "To find what comes next, say the pattern out loud and do the actions. Your body will remember what comes next!"),
  gen(r, level, p = {}) {
    const boost = p.boost || 0;
    const core = r.pick(CORES[Math.min(CORES.length - 1, level - 1 + boost)]);
    const nUnits = new Set(core).size;
    const pool = p.visual ? SHAPE_UNITS : SOUND_UNITS;
    const units = r.sample(pool, Math.min(pool.length, nUnits + 1));
    const map = {}; "ABCD".split("").forEach((c, i) => (map[c] = units[i]));
    const len = core.length;
    const shown = 2 * len + r.int(0, len - 1);
    const seq = Array.from({ length: shown }, (_, i) => map[core[i % len]]);
    const ans = map[core[shown % len]];
    const used = [...new Set(core.split(""))].map((c) => map[c]);
    const extra = units[nUnits];
    const opts = [...used];
    if (extra && opts.length < L(level, [3, 3, 4, 4, 5])) opts.push(extra);
    r.shuffle(opts);
    const choices = opts.map((u) => (p.visual ? u[1] : `${u[0]} ${u[1]}`));
    const unitTxt = core.split("").map((c) => (p.visual ? map[c][1] : map[c][1])).join(", ");
    return {
      q: p.visual ? "What comes next in this border pattern?" : `${seq.map((u) => u[0]).join(" ")} ❓\n\nWhat comes next in this sound pattern?`,
      a: { kind: "choice", index: opts.indexOf(ans) }, choices, keypad: "choice",
      visual: p.visual ? { type: "pattern", items: [...seq.map((u) => u[0]), "?"] } : undefined,
      hints: ["Find the group that repeats. Say it out loud.", `The repeating unit is: ${unitTxt}.`],
      steps: [`The unit **${unitTxt}** repeats (a ${core} pattern).`, `After ${shown} items we are at position ${(shown % len) + 1} of the unit, so next comes **${ans[1]}**.`],
      data: { core, units: units.map((u) => u[1]), shown, labels: choices, visual: !!p.visual },
    };
  },
};

const RAINBOW = ["red", "orange", "yellow", "green", "blue", "indigo", "violet"];
const RAINBOW_Y = ["red", "orange", "yellow", "green", "blue", "purple"];
const RB_HEX = { red: "#e53935", orange: "#fb8c00", yellow: "#fdd835", green: "#43a047", blue: "#1e88e5", indigo: "#3949ab", violet: "#8e24aa", purple: "#8e24aa" };
G["art.rainbow"] = {
  lesson: (p = {}) => "A **rainbow** shows its colours in the same order every time, from the outside of the arc to the inside. (In a double rainbow, the fainter second arc has the order reversed.)\n\n" +
    (p.young ? "The order is **red, orange, yellow, green, blue, purple**.\n\n" : "The order is **red, orange, yellow, green, blue, indigo, violet**. Some people remember it as the name *ROY G. BIV*.\n\n") +
    "Rainbows appear when sunlight shines through raindrops: each drop splits white light into its colours.\n\n" +
    "Next time you see a rainbow (or a rainbow made by a garden hose on a sunny day), check the order!",
  gen(r, level, p = {}) {
    const seq = p.young ? RAINBOW_Y : RAINBOW;
    const modes = p.young ? L(level, [["after"], ["after", "before"], ["after", "before"], ["before", "between"], ["between", "first"]]) : L(level, [["after"], ["after", "before"], ["before", "between"], ["between", "order"], ["order"]]);
    const mode = r.pick(modes);
    const n = p.young ? L(level, [2, 3, 3, 3, 4]) : nCh(level);
    const names = seq.map(cap);
    if (mode === "order") {
      const k = L(level, [3, 3, 3, 4, 4]);
      const idxs = r.sample(seq.map((_, i) => i), k);
      const out = orderQ(r, { q: "Put these rainbow colours in order, starting from the **outside** (red end) of the rainbow.", items: idxs, key: (i) => i, label: (i) => names[i],
        hints: ["The rainbow order starts red, orange, yellow...", `Remember ROY G. BIV.`], steps: [`Rainbow order: ${names.join(", ")}.`, `So: ${idxs.slice().sort((a, b) => a - b).map((i) => names[i]).join(", ")}.`], data: { seq, mode } });
      out.visual = { type: "arts-swatch", colors: out.data.opts.map((i) => RB_HEX[seq[i]]), labels: out.data.opts.map((i) => names[i]) };
      return out;
    }
    let i, q;
    if (mode === "after") { i = r.int(1, seq.length - 1); q = `In a rainbow, which colour comes right **after ${seq[i - 1]}**?`; }
    else if (mode === "before") { i = r.int(0, seq.length - 2); q = `In a rainbow, which colour comes right **before ${seq[i + 1]}**?`; }
    else if (mode === "between") { i = r.int(1, seq.length - 2); q = `In a rainbow, which colour is **between ${seq[i - 1]} and ${seq[i + 1]}**?`; }
    else { i = r.chance() ? 0 : seq.length - 1; q = `Which colour is on the **${i === 0 ? "outside" : "inside"}** edge of a rainbow?`; }
    return mc(r, { q, correct: i, wrongs: seq.map((_, j) => j).filter((j) => j !== i), n, label: (j) => names[j],
      hints: [`Say the rainbow order: ${names.slice(0, 3).join(", ")}...`, "Point to each colour as you say it."],
      steps: [`Rainbow order: ${names.join(", ")}.`, `The answer is **${names[i]}**.`],
      visual: mode === "first" ? undefined : (() => { const ref = mode === "after" ? [i - 1] : mode === "before" ? [i + 1] : [i - 1, i + 1]; return { type: "arts-swatch", colors: ref.map((j) => RB_HEX[seq[j]]), labels: ref.map((j) => names[j]) }; })(),
      data: { seq, mode, i } });
  },
};

const SHAPE_INFO = { circle: { sides: 0, label: "circle" }, square: { sides: 4, label: "square" }, triangle: { sides: 3, label: "triangle" }, rectangle: { sides: 4, label: "rectangle" },
  star: { sides: 0, label: "star" }, heart: { sides: 0, label: "heart" }, oval: { sides: 0, label: "oval" }, pentagon: { sides: 5, label: "pentagon" }, hexagon: { sides: 6, label: "hexagon" },
  octagon: { sides: 8, label: "octagon" }, rhombus: { sides: 4, label: "rhombus (diamond)" } };
const NOT_WITH = { square: ["rectangle", "rhombus"], circle: ["oval"] };
const SHAPE_COLORS = ["red", "blue", "green", "orange", "purple", "pink", "teal", "yellow"];
G["art.shapeName"] = {
  lesson: (p = {}) => "Artists build pictures out of **shapes**. Knowing their names helps us talk about art.\n\n" +
    "A **circle** is perfectly round. A **square** has 4 equal sides. A **triangle** has 3 sides. A **rectangle** has 4 sides, two long and two short. An **oval** is like a stretched circle, the shape of an egg.\n\n" +
    (p.set === "k" ? "Shapes with more sides: a **pentagon** has 5 sides, a **hexagon** has 6 (like a honeycomb cell) and an **octagon** has 8 (like a stop sign). A **rhombus**, or diamond, has 4 equal sides that lean.\n\n" : "") +
    "Look around: a clock is a circle, a door is a rectangle, a slice of pizza is like a triangle.",
  gen(r, level, p = {}) {
    const k = p.set === "k";
    let pool = ["circle", "square", "triangle"];
    if (level >= 2) pool.push("rectangle", "star");
    if (level >= 3) pool.push("heart", "oval");
    if (k) pool = level <= 2 ? ["circle", "square", "triangle", "rectangle", "oval", "pentagon"] : [...Object.keys(SHAPE_INFO)];
    const name = r.pick(pool);
    const color = r.pick(SHAPE_COLORS);
    const visual = { type: "shape", name, color };
    if (k && level >= 4 && SHAPE_INFO[name].sides >= 3 && r.chance(0.5)) {
      const s = SHAPE_INFO[name].sides;
      return { q: `How many **sides** does this ${SHAPE_INFO[name].label.split(" ")[0]} have?`, a: { kind: "num", value: s }, visual,
        hints: ["Put your finger on one corner and trace around the edge.", "Count each straight edge once."], steps: [`A ${SHAPE_INFO[name].label} has **${s}** sides.`], data: { name, mode: "sides" } };
    }
    const all = k ? Object.keys(SHAPE_INFO) : ["circle", "square", "triangle", "rectangle", "star", "heart", "oval"];
    const wr = all.filter((x) => x !== name && !(NOT_WITH[name] || []).includes(x));
    return mc(r, { q: "What is the name of this shape?", correct: name, wrongs: wr, n: k ? nCh(level) : L(level, [2, 3, 3, 4, 4]), label: (x) => SHAPE_INFO[x].label, visual,
      hints: ["Is it round, or does it have straight sides and corners?", SHAPE_INFO[name].sides ? `Count the sides: there are ${SHAPE_INFO[name].sides}.` : "It has no straight sides to count."],
      steps: [`This shape is ${/^[aeiou]/i.test(SHAPE_INFO[name].label) ? "an" : "a"} **${SHAPE_INFO[name].label}**.`], data: { name, mode: "name" } });
  },
};

const COUNT_SHAPES = ["circle", "square", "triangle", "star", "heart"];
const COUNT_COLORS = ["red", "blue", "yellow", "green"];
G["art.shapeCount"] = {
  lesson: (p = {}) => "Many artworks are made from repeated shapes. Artists like to count and sort the shapes they use.\n\n" +
    "To count carefully, go **row by row**, left to right, and touch each shape you count so you do not count it twice.\n\n" +
    (p.color ? "Sometimes you must count shapes that match **two** things, like *red* **and** *circle*. A blue circle does not count, and neither does a red square.\n\n" : "") +
    "Try it with a patterned shirt or a tiled floor: how many squares can you find?",
  gen(r, level, p = {}) {
    const total = L(level, [4, 6, 8, 10, 12]);
    const shapes = r.sample(COUNT_SHAPES, L(level, [2, 3, 3, 4, 5]));
    const target = { name: r.pick(shapes) };
    if (p.color) target.color = r.pick(COUNT_COLORS);
    const items = [];
    for (let i = 0; i < total; i++) items.push({ name: r.pick(shapes), color: p.color ? r.pick(COUNT_COLORS) : undefined });
    if (!items.some((it) => it.name === target.name && (!p.color || it.color === target.color))) items[r.int(0, total - 1)] = { name: target.name, color: target.color };
    if (!p.color) items.forEach((it) => delete it.color);
    const n = items.filter((it) => it.name === target.name && (!p.color || it.color === target.color)).length;
    const what = (p.color ? target.color + " " : "") + target.name + "s";
    return {
      q: `How many **${what}** are in the picture?`, a: { kind: "num", value: n },
      visual: { type: "shapes", items },
      hints: ["Go along the row from left to right.", p.color ? `Only count shapes that are ${target.color} AND ${target.name}s.` : `Touch each ${target.name} as you count it.`],
      steps: [`Counting only the ${what}: there ${n === 1 ? "is" : "are"} **${n}**.`],
      data: { items, target },
    };
  },
};

const LONGS = [["👏", "one quick clap", 1], ["🎈", "a balloon going pop", 1], ["🚪", "a door going bang", 1], ["🥁", "one tap on a drum", 1], ["🐶", "one short woof", 2], ["🐦", "a quick tweet", 2],
  ["🐄", "a cow's moo", 5], ["🐺", "a wolf's long howl", 8], ["🚂", "a train whistle going whoooooooo", 9], ["🔔", "a big bell ringing and slowly fading away", 9], ["🎻", "a violin holding one long note", 9], ["🚨", "a siren wailing on and on", 10]];
G["art.longShort"] = {
  lesson: "Sounds can be **long** or **short**. That is called their *duration*.\n\n" +
    "A clap is short: it is over in a moment. A train whistle that goes *whoooooooo* is long: it keeps sounding.\n\n" +
    "In music, long and short sounds together make **rhythm**.\n\n" +
    "Try it: make a short *pop* sound with your lips, then hum a long *mmmmmmmm*. Which one lasted longer?",
  gen(r, level) {
    const k = L(level, [2, 2, 2, 3, 3]), gap = L(level, [6, 5, 4, 4, 3]);
    const askLong = r.chance();
    let picked = null;
    for (let t = 0; t < 200 && !picked; t++) {
      const s = r.sample(LONGS, k);
      const vals = s.map((x) => x[2]).sort((a, b) => a - b);
      const ext = askLong ? vals[k - 1] : vals[0];
      const others = askLong ? vals.slice(0, k - 1) : vals.slice(1);
      if (others.every((v) => Math.abs(v - ext) >= gap)) picked = s;
    }
    if (!picked) picked = [LONGS[0], LONGS[LONGS.length - 1]];
    const best = picked.slice().sort((a, b) => (askLong ? b[2] - a[2] : a[2] - b[2]))[0];
    return mc(r, { q: `${picked.map((x) => x[0]).join(" ")}\n\nWhich sound is **${askLong ? "longer" : "shorter"}**?`, correct: best, wrongs: picked.filter((x) => x !== best), n: picked.length, label: (x) => `${x[0]} ${x[1]}`,
      hints: ["Make each sound yourself. Which one keeps going, and which one stops at once?", askLong ? "A long sound goes on and on." : "A short sound is over very quickly."],
      steps: [`${cap(best[1])} is the ${askLong ? "longest" : "shortest"} sound.`], data: { askLong, items: picked.map((x) => [x[1], x[2]]) } });
  },
};

const WORDS = {
  1: ["cat", "dog", "sun", "drum", "bell", "frog", "hat", "fish", "cake", "horn"],
  2: ["ap-ple", "pen-cil", "ta-ble", "pic-nic", "rob-in", "pup-py", "ti-ger", "mon-key", "pump-kin", "rain-bow", "gui-tar", "trum-pet", "pop-corn", "pan-da", "rock-et", "kit-ten"],
  3: ["but-ter-fly", "el-e-phant", "din-o-saur", "ba-na-na", "to-ma-to", "kan-ga-roo", "pi-a-no", "vi-o-lin", "lol-li-pop", "oc-to-pus", "xy-lo-phone", "tam-bou-rine", "an-i-mal"],
  4: ["al-li-ga-tor", "wa-ter-mel-on", "har-mon-i-ca", "cat-er-pil-lar", "hel-i-cop-ter", "ma-ca-ro-ni", "u-ku-le-le", "a-vo-ca-do"],
};
const plainW = (w) => w.replace(/-/g, "");
const sylN = (w) => w.split("-").length;
G["art.wordRhythm"] = {
  lesson: "Words have a rhythm too! Each word is made of beats called **syllables**.\n\n" +
    "Clap once for each part you hear: *cat* = 1 clap, *pen-cil* = 2 claps, *but-ter-fly* = 3 claps.\n\n" +
    "Musicians and poets use these word rhythms. Clapping the syllables of words is a great way to learn rhythms.\n\n" +
    "Try your own name: how many claps is it? [[say:en-US|wa-ter-mel-on]] has four!",
  gen(r, level) {
    const pickW = (c) => r.pick(WORDS[c]);
    if (level === 5) {
      const c = r.int(1, 4);
      const target = pickW(c);
      const correct = r.pick(WORDS[c].filter((w) => w !== target));
      const wr = [1, 2, 3, 4].filter((x) => x !== c).map((x) => pickW(x));
      return mc(r, { q: `Which word has the **same number of claps** as **${plainW(target)}**?`, correct, wrongs: wr, n: 4, label: plainW,
        hints: [`Clap ${plainW(target)} first: count the claps.`, "Now clap each answer and compare."],
        steps: [`${target} = ${plural(c, "clap")}.`, `${correct} = ${plural(c, "clap")} too, so the answer is **${plainW(correct)}**.`], data: { mode: "match", target, words: [target, correct], opts: undefined } });
    }
    if (level === 4) {
      const ws = [pickW(r.int(1, 3)), pickW(r.int(1, 3))];
      if (ws[0] === ws[1]) ws[1] = r.pick(WORDS[2].filter((w) => w !== ws[0]));
      const n = ws.reduce((s, w) => s + sylN(w), 0);
      return { q: `Clap the phrase **${ws.map(plainW).join(" ")}**. How many claps altogether?`, a: { kind: "num", value: n },
        hints: ["Clap the first word, then keep going with the second word.", `${plainW(ws[0])} has ${plural(sylN(ws[0]), "clap")}.`],
        steps: ws.map((w) => `${w} = ${plural(sylN(w), "clap")}`).concat([`Total: **${n}** claps.`]), data: { mode: "phrase", words: ws } };
    }
    const maxC = L(level, [2, 3, 4]);
    const w = pickW(r.int(level === 3 ? 2 : 1, maxC));
    const n = sylN(w);
    return { q: `Clap once for each part (syllable) of the word **${plainW(w)}**. How many claps?`, a: { kind: "num", value: n },
      hints: ["Say the word slowly and clap as you say it.", "Put your hand under your chin: your chin drops once for each syllable."],
      steps: [`${w}`, `That is **${n}** clap${n === 1 ? "" : "s"}.`], data: { mode: "word", words: [w] } };
  },
};

const SYL = { ta: { beats: 1, sounds: 1, vis: [{ v: "q" }], name: "ta" }, titi: { beats: 1, sounds: 2, vis: [{ v: "e" }, { v: "e" }], name: "ti-ti" },
  taa: { beats: 2, sounds: 1, vis: [{ v: "h" }], name: "ta-a" }, sh: { beats: 1, sounds: 0, vis: [{ v: "q", rest: true }], name: "sh" } };
G["art.syllableRhythm"] = {
  lesson: (p = {}) => "Many music classes use rhythm words to read rhythms.\n\n" +
    "**ta** is a quarter note: one sound that lasts one beat. **ti-ti** is two eighth notes: two quick sounds that share one beat.\n\n" +
    (p.set === "full" ? "**ta-a** is a half note: one sound held for two beats. **sh** is a quarter rest: one beat of silence (no clap!).\n\n" : "") +
    "**Beats** are the steady pulse. **Sounds** are the claps you actually make. ti-ti is 1 beat but 2 sounds" + (p.set === "full" ? "; ta-a is 2 beats but only 1 sound; sh is 1 beat and no sound." : ".") + "\n\nTry clapping: ta, ta, ti-ti, ta.",
  gen(r, level, p = {}) {
    const keys = p.set === "full" && level >= 2 ? ["ta", "titi", "taa", "sh"] : ["ta", "titi"];
    const len = L(level, [3, 4, 4, 5, 6]);
    const items = Array.from({ length: len }, () => r.pick(keys));
    if (!items.includes("titi") && len > 1) items[r.int(0, len - 1)] = "titi";
    const ask = p.set === "full" ? r.pick(["beats", "sounds"]) : level <= 2 ? "sounds" : r.pick(["beats", "sounds"]);
    const n = items.reduce((s, k) => s + SYL[k][ask], 0);
    return {
      q: `Say and clap this rhythm: **${items.map((k) => SYL[k].name).join("  ")}**.\n\nHow many **${ask}**${ask === "sounds" ? " (claps)" : ""} does it have?`,
      a: { kind: "num", value: n },
      visual: { type: "arts-rhythm", items: items.flatMap((k) => SYL[k].vis) },
      hints: [ask === "beats" ? "ta = 1 beat, ti-ti = 1 beat (two quick sounds share it)" + (keys.length > 2 ? ", ta-a = 2 beats, sh = 1 beat." : ".") : "ta = 1 clap, ti-ti = 2 claps" + (keys.length > 2 ? ", ta-a = 1 clap (held), sh = 0 claps." : "."), "Write the number under each word, then add."],
      steps: [items.map((k) => `${SYL[k].name} (${SYL[k][ask]})`).join(" + ") + ` = **${n}** ${ask}.`],
      data: { items, ask },
    };
  },
};

function hslHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const LD_HUES = [[0, "red"], [30, "orange"], [125, "green"], [210, "blue"], [275, "purple"], [330, "pink"]];
G["art.lightDark"] = {
  lesson: "**Value** means how light or dark a colour is.\n\n" +
    "Adding white to a colour makes it lighter. Adding black makes it darker. A pale sky blue and a deep navy are the same colour family with different values.\n\n" +
    "Artists use light values to show where light hits an object and dark values for shadows.\n\n" +
    "Squint your eyes at a picture: the light and dark parts stand out more clearly!",
  gen(r, level) {
    const [h, hue] = r.pick(LD_HUES);
    const k = L(level, [2, 3, 3, 4, 4]), gap = L(level, [40, 25, 15, 15, 10]);
    const pool = [15, 25, 35, 45, 55, 65, 75, 85];
    let ls = [];
    for (let t = 0; t < 100; t++) { ls = r.sample(pool, k); if (ls.every((a, i) => ls.every((b, j) => i === j || Math.abs(a - b) >= gap))) break; }
    const hexes = ls.map((l) => hslHex(h, 70, l));
    const labels = LETTER_LABELS.slice(0, k);
    if (level === 5) {
      const out = orderQ(r, { q: `Put these ${hue} swatches in order from **lightest to darkest**.`, items: labels.map((_, i) => i), key: (i) => -ls[i], label: (i) => labels[i],
        hints: ["The lightest one is closest to white.", "The darkest one is closest to black."], steps: [`From lightest to darkest: ${labels.map((_, i) => i).sort((a, b) => ls[b] - ls[a]).map((i) => labels[i]).join(", ")}.`], data: { hexes, ls, ask: "order" } });
      out.visual = { type: "arts-swatch", colors: hexes, labels };
      return out;
    }
    const ask = r.chance() ? "lightest" : "darkest";
    const idx = ls.indexOf(ask === "lightest" ? Math.max(...ls) : Math.min(...ls));
    return { q: `Which ${hue} swatch is the **${ask}**?`, a: { kind: "choice", index: idx }, choices: labels, keypad: "choice",
      visual: { type: "arts-swatch", colors: hexes, labels },
      hints: [ask === "lightest" ? "Which one has the most white mixed in?" : "Which one has the most black mixed in?", "Compare them two at a time."],
      steps: [`Swatch **${labels[idx]}** is the ${ask}.`], data: { hexes, ls, ask } };
  },
};

const TREB0 = 4 * 7 + 2; // E4 = bottom line of the treble staff
const natAt = (st) => { const o = Math.floor(st / 7), l = mod(st, 7); return { l, a: 0, o }; };
G["art.higherNote"] = {
  lesson: "On a music staff, **higher notes sit higher up** and lower notes sit lower down.\n\n" +
    "The staff has 5 lines and 4 spaces. A note can sit *on* a line or *in* a space. Each step up (line to space, or space to line) is one note higher.\n\n" +
    "Notes above or below the staff use little extra lines called *ledger lines*, but the rule stays the same: higher on the page = higher sound.\n\n" +
    "Sing a low *ooo*, then a high *eee*. Imagine drawing each one on the staff!",
  gen(r, level) {
    const k = level <= 2 ? 2 : 3;
    const range = L(level, [[0, 8], [0, 8], [0, 8], [-2, 10], [-3, 11]]), gap = L(level, [4, 3, 2, 1, 1]);
    let pos = [];
    for (let t = 0; t < 200; t++) { pos = Array.from({ length: k }, () => r.int(range[0], range[1])); if (pos.every((a, i) => pos.every((b, j) => i === j || Math.abs(a - b) >= gap))) break; }
    if (!pos.every((a, i) => pos.every((b, j) => i === j || a !== b))) pos = k === 2 ? [0, 6] : [0, 4, 8];
    const notes = pos.map((p) => natAt(TREB0 + p));
    const ask = k === 2 ? "higher" : level === 5 && r.chance() ? "lowest" : "highest";
    const idx = pos.indexOf(ask === "lowest" ? Math.min(...pos) : Math.max(...pos));
    const labels = LETTER_LABELS.slice(0, k);
    return { q: `Which note is **${ask}**?`, a: { kind: "choice", index: idx }, choices: labels.map((x) => `note ${x}`), keypad: "choice",
      visual: { type: "arts-staff", clef: "treble", notes: notes.map(nm), labels },
      hints: ["Look at how high each note head sits on the staff.", ask === "lowest" ? "The lowest note is closest to the bottom." : "The highest note is closest to the top."],
      steps: [`Note **${labels[idx]}** sits ${ask === "lowest" ? "lowest" : "highest"} on the staff, so it is the ${ask} sound.`], data: { notes: notes.map(nm), ask } };
  },
};

const CONTOUR = { up: "goes up", down: "goes down", same: "stays the same", updown: "goes up, then down", downup: "goes down, then up" };
const MOTION = { repeat: "repeat (same note)", step: "step (to the very next line or space)", skip: "skip (jumps over one note)", leap: "leap (jumps over two or more notes)" };
G["art.melodicMotion"] = {
  lesson: (p = {}) => (p.mode === "contour"
    ? "A melody is a line of notes, one after another. Its **shape** (contour) tells us whether it goes up, goes down or stays the same.\n\n" +
      "On the staff, notes that climb higher go **up**; notes that move lower go **down**; notes on the same line or space **stay the same**.\n\n" +
      "Some melodies go up and then come back down, like a hill.\n\nDraw the shape of a melody in the air with your finger while you sing it!"
    : "Melodies move in three ways:\n\n" +
      "**Repeat**: the next note is the same note. **Step**: it moves to the very next line or space (like walking up stairs one at a time). **Skip**: it jumps over one note (line to line, or space to space).\n\n" +
      "A bigger jump, over two or more notes, is a **leap**.\n\nMost singable tunes move mostly by steps, with a few skips and leaps for interest."),
  gen(r, level, p = {}) {
    if (p.mode === "contour") {
      const kinds = level >= 4 ? Object.keys(CONTOUR) : ["up", "down", "same"];
      const kind = r.pick(kinds);
      const k = L(level, [3, 3, 4, 4, 5]);
      const mv = () => r.int(1, level >= 3 ? 2 : 1);
      let steps;
      if (kind === "same") steps = Array(k - 1).fill(0);
      else if (kind === "up") steps = Array.from({ length: k - 1 }, mv);
      else if (kind === "down") steps = Array.from({ length: k - 1 }, () => -mv());
      else { const peak = r.int(1, k - 2); steps = Array.from({ length: k - 1 }, (_, i) => (i < peak ? 1 : -1) * mv() * (kind === "updown" ? 1 : -1)); }
      let cum = 0; const rel = [0, ...steps.map((s) => (cum += s))];
      const lo = Math.min(...rel), hi = Math.max(...rel);
      const start = r.int(-lo, Math.max(-lo, 8 - hi));
      const notes = rel.map((x) => natAt(TREB0 + start + x));
      return mc(r, { q: "What does this melody do?", correct: kind, wrongs: kinds.filter((x) => x !== kind), n: kinds.length, label: (x) => CONTOUR[x],
        visual: { type: "arts-staff", clef: "treble", notes: notes.map(nm) },
        hints: ["Follow the note heads from left to right with your finger.", "Is each note higher, lower or the same as the one before?"],
        steps: [`The notes ${kind === "same" ? "all sit in the same place" : "move " + steps.map((s) => (s > 0 ? "up" : "down")).join(", ")}.`, `So the melody **${CONTOUR[kind]}**.`], data: { notes: notes.map(nm), mode: "contour" } });
    }
    const kinds = level >= 3 ? ["repeat", "step", "skip", "leap"] : ["repeat", "step", "skip"];
    const kind = r.pick(kinds);
    const size = { repeat: 0, step: 1, skip: 2, leap: r.int(3, 5) }[kind] * (r.chance() ? 1 : -1);
    const clef = level >= 4 && r.chance() ? "bass" : "treble";
    const base = clef === "bass" ? 2 * 7 + 4 : TREB0;
    const a = r.int(Math.max(-1, -1 - size), Math.min(9, 9 - size));
    const notes = [natAt(base + a), natAt(base + a + size)];
    return mc(r, { q: "How does the melody move from the first note to the second?", correct: kind, wrongs: kinds.filter((x) => x !== kind), n: kinds.length, label: (x) => MOTION[x],
      visual: { type: "arts-staff", clef, notes: notes.map(nm) },
      hints: ["Count the lines and spaces from the first note to the second.", "Next line or space = step; jumping over exactly one = skip."],
      steps: [`The second note is ${Math.abs(size)} line/space step${Math.abs(size) === 1 ? "" : "s"} ${size > 0 ? "higher" : size < 0 ? "lower" : "away (the same note)"}.`, `That is a **${kind}**.`], data: { notes: notes.map(nm), clef, mode: "stepSkip" } });
  },
};

/* ============================================================== RHYTHM MATHS */
const U = { w: 16, h: 8, q: 4, e: 2, s: 1 };
const valU = (it) => U[it.v] * (it.dot ? 1.5 : 1);
const VNAME = { w: "whole", h: "half", q: "quarter", e: "eighth", s: "sixteenth" };
const itName = (it) => `${it.dot ? "dotted " : ""}${VNAME[it.v]} ${it.rest ? "rest" : "note"}`;
const VALSETS = {
  basic: [{ v: "w" }, { v: "h" }, { v: "q" }],
  eighths: [{ v: "h" }, { v: "q" }, { v: "e" }, { v: "h", dot: 1 }],
  dotted: [{ v: "h" }, { v: "q" }, { v: "e" }, { v: "q", dot: 1 }, { v: "h", dot: 1 }],
  sixteenths: [{ v: "q" }, { v: "e" }, { v: "s" }, { v: "e", dot: 1 }],
  compound: [{ v: "q", dot: 1 }, { v: "q" }, { v: "e" }, { v: "h", dot: 1 }],
};
const SIGSETS = { basic: [[4, 4], [3, 4], [2, 4]], eighths: [[4, 4], [3, 4], [2, 4]], dotted: [[4, 4], [3, 4]], sixteenths: [[4, 4], [2, 4]], compound: [[6, 8], [9, 8], [12, 8]] };
const capOf = (sig) => sig[0] * (16 / sig[1]);
function fillMeasure(r, cap, vals, restP = 0) {
  const out = [];
  let rem = cap;
  for (let t = 0; t < 64 && rem > 0; t++) {
    const ok = vals.filter((v) => valU(v) <= rem && (valU(v) % 1 === 0));
    const v = r.pick(ok.length ? ok : [{ v: "s" }]);
    out.push({ ...v, rest: r.chance(restP) ? true : undefined });
    rem -= valU(v);
  }
  return out.map((it) => { const o = { v: it.v }; if (it.dot) o.dot = 1; if (it.rest) o.rest = true; return o; });
}
const countLabel = (u) => { const b = Math.floor(u / 4) + 1, s = u % 4; return s === 0 ? `${b}` : `${b} ${["", "e", "&", "a"][s]}`; };

G["art.barlines"] = {
  lesson: (p = {}) => "A **time signature** tells how many beats fit in each measure. The top number counts the beats; the bottom number names the note that gets one beat (4 = quarter note, 8 = eighth note).\n\n" +
    "**Bar lines** split the music into measures. Each measure must hold exactly the right total.\n\n" +
    (p.set === "compound" ? "In **6/8** each measure holds six eighth notes (two dotted-quarter beats); **9/8** holds nine eighths; **12/8** holds twelve. A dotted quarter = 3 eighths, a dotted half = 6 eighths.\n\n"
      : "In 4/4: whole = 4 beats, half = 2, quarter = 1, eighth = ½. A **dot** adds half the note's value (dotted half = 3, dotted quarter = 1½). Rests last just as long as the matching notes.\n\n") +
    "To place bar lines, add the note values from the left; draw a line each time the total reaches a full measure.",
  gen(r, level, p = {}) {
    const set = p.set || "basic";
    const sig = r.pick(SIGSETS[set]);
    const cap = capOf(sig);
    const m = L(level, [2, 2, 3, 3, 4]);
    const vals = VALSETS[set].concat(set === "dotted" && level === 5 ? [{ v: "s" }] : []);
    let items = [];
    for (let i = 0; i < m; i++) items = items.concat(fillMeasure(r, cap, vals.filter((v) => valU(v) <= cap), level >= 3 ? 0.2 : 0));
    const mode = level === 1 ? "count" : r.pick(["count", "first"]);
    let firstIdx = 0, acc = 0;
    while (acc < cap) acc += valU(items[firstIdx++]);
    const beatWord = sig[1] === 8 ? "eighth-note beats" : "beats";
    const beatsOf = (it) => valU(it) / (16 / sig[1]);
    const runs = []; acc = 0;
    items.forEach((it, i) => { acc += valU(it); if (acc % cap === 0) runs.push(i + 1); });
    const q = mode === "count" ? `This rhythm is in **${sig[0]}/${sig[1]}** time. How many complete measures does it fill?`
      : `This rhythm is in **${sig[0]}/${sig[1]}** time. The first bar line goes right after which note? (Count notes and rests from the left.)`;
    const ans = mode === "count" ? m : firstIdx;
    return {
      q, a: { kind: "num", value: ans },
      visual: { type: "arts-rhythm", items, time: sig },
      hints: [`In ${sig[0]}/${sig[1]} each measure holds ${sig[0]} ${beatWord}.`, `Write the value under each symbol: ${items.slice(0, 3).map((it) => fmt(beatsOf(it))).join(", ")}...`],
      steps: [`Values: ${items.map((it) => fmt(beatsOf(it))).join(" + ")} = ${fmt(items.reduce((s, it) => s + beatsOf(it), 0))} ${beatWord}.`,
        `A full measure is ${sig[0]}, so measures end after notes ${runs.join(", ")}.`, mode === "count" ? `That fills **${m}** measures.` : `The first bar line goes after note **${firstIdx}**.`],
      data: { sig, items, mode },
    };
  },
};

G["art.countRhythm"] = {
  lesson: (p = {}) => "Musicians **count** rhythms out loud. In 4/4 the beats are *1, 2, 3, 4*. The half-way point of each beat is **&** (say \"and\"): *1 & 2 & 3 & 4 &*.\n\n" +
    (p.set === "sixteenths" ? "For sixteenth notes we split each beat into four: *1 e & a, 2 e & a* ... (say \"one-ee-and-uh\").\n\n" : "An eighth note lasts half a beat, so two eighths are counted *1 &*. A dotted quarter lasts 1½ beats, so the note after it starts on an **&**.\n\n") +
    "To find where a note starts, add up the lengths of all the notes **before** it. Start counting from 1.\n\n" +
    "Example: quarter, quarter, eighth, eighth... The third note starts on beat 3 and the fourth on *3 &*.",
  gen(r, level, p = {}) {
    const set = p.set || "eighths";
    const sig = level >= 4 && set !== "sixteenths" && r.chance() ? [3, 4] : [4, 4];
    const cap = capOf(sig);
    const vals = set === "eighths" ? [{ v: "h" }, { v: "q" }, { v: "e" }] : set === "dotted" ? [{ v: "q", dot: 1 }, { v: "e" }, { v: "q" }, { v: "h" }] : VALSETS.sixteenths;
    let items = [];
    for (let t = 0; t < 30; t++) { items = fillMeasure(r, cap, vals, level >= 3 ? 0.15 : 0); if (items.length >= 4 && items.length <= 9) break; }
    if (items.length < 3) items = [{ v: "q" }, { v: "e" }, { v: "e" }, { v: "h" }].slice(0, 4);
    const k = r.int(2, items.length);
    let u = 0; for (let i = 0; i < k - 1; i++) u += valU(items[i]);
    const grid = set === "sixteenths" ? 1 : 2;
    const correct = countLabel(u);
    const wr = [];
    for (let x = 0; x < cap; x += grid) if (x !== u) wr.push(countLabel(x));
    const near = wr.filter((w) => Math.abs(parseFloat(w) - (Math.floor(u / 4) + 1)) <= 1);
    return mc(r, { q: `In this ${sig[0]}/${sig[1]} measure, on which count does **${ORDN(k)}** ${items[k - 1].rest ? "symbol (a rest)" : "note"} start? (Counting from the left.)`, correct, wrongs: near.length >= 3 ? near : wr, n: nCh(level),
      visual: { type: "arts-rhythm", items, time: sig },
      hints: ["Add up the beats of all the symbols before it.", set === "sixteenths" ? "Each beat is counted 1 e & a: a sixteenth moves you one syllable." : "An eighth note moves you half a beat (from a number to &)."],
      steps: [`Before it: ${items.slice(0, k - 1).map((it) => fmt(valU(it) / 4)).join(" + ")} = ${fmt(u / 4)} beat${u === 4 ? "" : "s"}.`, `So it starts ${fmt(u / 4)} beats after count 1: on **${correct}**.`],
      data: { sig, items, k, set } });
  },
};

G["art.danceCounts"] = {
  lesson: "Dancers usually count music in groups of **eight**: *5, 6, 7, 8, and 1, 2, 3...* One group is called an **eight-count**.\n\n" +
    "Choreographers plan dances in eight-counts: \"the jump happens in the third eight-count\".\n\n" +
    "To find the total number of counts, multiply the number of eight-counts by 8. To find how long it lasts, use the music's speed: at 120 beats per minute each count lasts half a second.\n\n" +
    "Listen to a song and try counting along in eights!",
  gen(r, level, p = {}) {
    const adv = !!p.adv;
    const modes = adv ? L(level, [["total"], ["total", "groups"], ["groups", "time"], ["time"], ["time", "groups"]]) : L(level, [["total"], ["total"], ["total", "groups"], ["groups"], ["total", "groups"]]);
    const mode = r.pick(modes);
    const n = r.int(adv ? 2 : level >= 4 ? 3 : 1, L(level, adv ? [4, 6, 8, 10, 12] : [3, 4, 5, 6, 8]));
    if (mode === "total") return { q: `A dance routine is **${plural(n, "eight-count")}** long. How many counts is that?`, a: { kind: "num", value: 8 * n },
      hints: ["Each eight-count has 8 counts.", `Count by eights ${n} time${n === 1 ? "" : "s"}.`], steps: [`${n} × 8 = **${8 * n}** counts.`], data: { mode, n } };
    if (mode === "groups") return { q: `A dance section lasts **${8 * n} counts**. How many eight-counts is that?`, a: { kind: "num", value: n },
      hints: ["How many groups of 8 make that many counts?", "Divide by 8."], steps: [`${8 * n} ÷ 8 = **${n}** eight-counts.`], data: { mode, n } };
    const bpm = r.pick([60, 80, 96, 120, 160]);
    const sec = (8 * n * 60) / bpm;
    return { q: `The music is at **${bpm} beats per minute** and each count is one beat. How many seconds do **${plural(n, "eight-count")}** take?`, a: { kind: "num", value: sec, unit: "s" }, unit: "s",
      hints: [`First find the total counts: ${n} × 8.`, `Each beat lasts 60 ÷ ${bpm} seconds.`], steps: [`${n} × 8 = ${8 * n} counts.`, `${8 * n} × 60 ÷ ${bpm} = **${sec}** seconds.`], data: { mode, n, bpm } };
  },
};

/* ============================================================== STAGE, DESIGN, PROPORTION */
const STAGE = [["upstage right", "upstage center", "upstage left"], ["center stage right", "center stage", "center stage left"], ["downstage right", "downstage center", "downstage left"]];
const MOVES = { D: [1, 0, "one area **downstage** (toward the audience)", "one area downstage"], U: [-1, 0, "one area **upstage** (away from the audience)", "one area upstage"],
  SL: [0, 1, "one area to **stage left** (the actor's own left)", "one area to stage left"], SR: [0, -1, "one area to **stage right** (the actor's own right)", "one area to stage right"],
  AL: [0, -1, "one area toward the **audience's left**", "one area toward the audience's left"], AR: [0, 1, "one area toward the **audience's right**", "one area toward the audience's right"] };
const stageVis = (rc) => ({ type: "table", caption: "Back wall (upstage) at the top; AUDIENCE at the bottom", head: [], rows: [0, 1, 2].map((i) => [0, 1, 2].map((j) => (rc && rc[0] === i && rc[1] === j ? "★" : "·"))).concat([["AUDIENCE", "AUDIENCE", "AUDIENCE"]]) });
G["art.stageGrid"] = {
  lesson: "Theatres split the stage into a grid of nine areas so directors can tell actors exactly where to go.\n\n" +
    "**Directions are given from the actor's point of view, facing the audience.** *Stage left* is the actor's left, which the audience sees on **their right**. *Stage right* is the actor's right.\n\n" +
    "**Downstage** is the front, nearest the audience. **Upstage** is the back (long ago stages sloped up toward the back). The middle row is **center stage**.\n\n" +
    "In this course the nine areas are: upstage right, upstage center, upstage left; center stage right, center stage, center stage left; downstage right, downstage center, downstage left. In a picture drawn from the audience's seats, stage right appears on the **left** side.",
  gen(r, level, p = {}) {
    const n = nCh(level);
    const name = ([i, j]) => STAGE[i][j];
    const mirror = ([i, j]) => [i, 2 - j], flipUD = ([i, j]) => [2 - i, j];
    const pickWr = (end) => {
      const all = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== end[0] || j !== end[1]) all.push([i, j]);
      const pri = level >= 3 ? [mirror(end), flipUD(end)].filter((x) => x[0] !== end[0] || x[1] !== end[1]) : [];
      return { pri, all };
    };
    if (p.mode !== "move") {
      const at = [r.int(0, 2), r.int(0, 2)];
      const { pri, all } = pickWr(at);
      const wr = pri.map(name);
      const rest = r.shuffle(all.map(name).filter((x) => !wr.includes(x)));
      const choices = [name(at), ...wr, ...rest].slice(0, n);
      r.shuffle(choices);
      return { q: "The ★ shows where an actor is standing. The picture is drawn from the audience's seats. What is this stage area called?", a: { kind: "choice", index: choices.indexOf(name(at)) }, choices, keypad: "choice", visual: stageVis(at),
        hints: ["Top row = upstage (back), bottom row = downstage (nearest the audience).", "Left and right are the ACTOR's: the actor faces the audience, so stage left is on the right side of this picture."],
        steps: [`Row: ${["upstage", "center", "downstage"][at[0]]}. Column: ${["the actor's right (stage right)", "center", "the actor's left (stage left)"][at[1]]}.`, `The area is **${name(at)}**.`],
        data: { mode: "name", at } };
    }
    const nMoves = L(level, [1, 1, 2, 3, 4]);
    const kinds = level >= 4 ? Object.keys(MOVES) : ["D", "U", "SL", "SR"];
    let pos = [r.int(0, 2), r.int(0, 2)];
    const start = pos.slice();
    const moves = [];
    for (let t = 0; t < 100 && moves.length < nMoves; t++) {
      const m = r.pick(kinds), [di, dj] = MOVES[m];
      const np = [pos[0] + di, pos[1] + dj];
      if (np[0] < 0 || np[0] > 2 || np[1] < 0 || np[1] > 2) continue;
      moves.push(m); pos = np;
    }
    const { pri, all } = pickWr(pos);
    const wr = pri.map(name);
    const rest = r.shuffle(all.map(name).filter((x) => !wr.includes(x)));
    const choices = r.shuffle([name(pos), ...wr, ...rest].slice(0, n));
    const phr = (m) => MOVES[m][level >= 3 ? 3 : 2];
    return { q: `An actor starts at **${name(start)}**. They move ${moves.map(phr).join(", then ")}. Where are they now?`, a: { kind: "choice", index: choices.indexOf(name(pos)) }, choices, keypad: "choice",
      visual: level <= 2 ? stageVis(start) : undefined,
      hints: ["Downstage = toward the audience; upstage = away. Stage left/right = the actor's own left/right.", level >= 4 ? "The audience's left is the actor's right (stage right)." : "Move one area at a time."],
      steps: moves.map((m) => `${MOVES[m][3]}`).map((s, i) => `${i + 1}. ${s}`).concat([`The actor ends at **${name(pos)}**.`]), data: { mode: "move", start, moves, end: pos } };
  },
};

const RADIAL_N = [[4, 6, 8, 12], [3, 4, 5, 6, 8, 10, 12], [3, 5, 6, 8, 9, 10, 12, 15, 18, 20], [5, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36], [8, 9, 10, 12, 15, 18, 20, 24, 30, 36, 40, 45, 60, 72]];
G["art.radial"] = {
  lesson: "In **radial symmetry** a design repeats around a centre point, like the petals of a daisy, a bicycle wheel or a cathedral's round rose window.\n\n" +
    "A full turn is **360°**. If a motif repeats *n* times evenly around the centre, each copy is turned $360 \\div n$ degrees from the last.\n\n" +
    "Example: a mandala with 8 identical sections has $360 \\div 8 = 45°$ between sections. Going the other way, if each copy is turned 30°, there are $360 \\div 30 = 12$ copies.\n\n" +
    "Designers use this to plan tiles, logos, plates and stained glass.",
  gen(r, level) {
    const n = r.pick(RADIAL_N[level - 1]);
    const ang = 360 / n;
    const mode = level === 1 ? "angle" : level === 5 ? r.pick(["angle", "count", "turn"]) : r.pick(["angle", "count"]);
    const poly = n <= 12 ? { type: "polygon", points: Array.from({ length: n }, (_, i) => [roundTo(Math.cos((2 * Math.PI * i) / n - Math.PI / 2) * 10, 3), roundTo(Math.sin((2 * Math.PI * i) / n - Math.PI / 2) * 10, 3)]) } : undefined;
    if (mode === "angle") return { q: `A rose-window design repeats the same motif **${n} times** evenly around its centre. How many degrees apart are the copies?`, a: { kind: "num", value: ang, unit: "°" }, unit: "°", visual: poly,
      hints: ["A full turn is 360°.", `Share 360° equally among ${n} copies.`], steps: [`360 ÷ ${n} = **${fmt(ang)}°**.`], data: { n, mode } };
    if (mode === "count") return { q: `In a radial design, each copy of the motif is turned **${fmt(ang)}°** from the one before, all the way around. How many copies are there?`, a: { kind: "num", value: n },
      hints: ["The copies together make one full turn of 360°.", `How many ${fmt(ang)}° turns fit in 360°?`], steps: [`360 ÷ ${fmt(ang)} = **${n}** copies.`], data: { n, mode } };
    const k = r.int(2, Math.min(n - 1, 7));
    return { q: `A plate pattern has **${n}** identical sections around its centre. How many degrees do you turn the plate to move **${k}** sections along?`, a: { kind: "num", value: k * ang, unit: "°" }, unit: "°",
      hints: [`One section = 360 ÷ ${n} degrees.`, `Multiply by ${k}.`], steps: [`360 ÷ ${n} = ${fmt(ang)}°.`, `${k} × ${fmt(ang)} = **${fmt(k * ang)}°**.`], data: { n, mode, k } };
  },
};

const MIXES = [["blue", "yellow", "green"], ["red", "yellow", "orange"], ["red", "blue", "purple"], ["white", "red", "pink"], ["yellow", "red", "orange"], ["white", "blue", "light blue"], ["blue", "red", "violet"]];
G["art.paintRatio"] = {
  lesson: "To mix the same colour again and again, painters use a **ratio**: \"2 parts blue to 3 parts yellow\" always gives the same green, whether you use spoons, cups or litres.\n\n" +
    "**Scaling up:** if 2 cups of blue go with 3 cups of yellow, then 4 cups of blue (double) go with 6 cups of yellow (double).\n\n" +
    "**Sharing a total:** with a ratio 2 : 3 there are 2 + 3 = 5 parts. For 20 cups of paint, each part is 20 ÷ 5 = 4 cups, so 8 cups blue and 12 cups yellow.\n\n" +
    "The same idea works for three colours, like a 1 : 2 : 5 mix of red, yellow and white.",
  gen(r, level, p = {}) {
    const tier = p.tier || 1;
    const unit = r.pick(["cups", "spoonfuls", "litres", "jars"]);
    const pickMode = () => {
      if (tier === 1) return level >= 4 ? r.pick(["scale", "total"]) : "scale";
      if (tier === 2) return level >= 5 ? r.pick(["total", "three"]) : level >= 2 ? r.pick(["scale", "total"]) : "scale";
      return r.pick(level <= 2 ? ["total", "three"] : ["three", "percent", "scaleMl"]);
    };
    const mode = pickMode();
    const [c1, c2, mix] = r.pick(MIXES);
    if (mode === "three") {
      const names = r.pick([["red", "yellow", "white"], ["blue", "green", "white"], ["red", "blue", "black"], ["yellow", "blue", "white"]]);
      const parts = [r.int(1, 4), r.int(1, 5), r.int(1, 6)];
      const m = r.int(2, L(level, [4, 5, 6, 8, 10]));
      const tot = (parts[0] + parts[1] + parts[2]) * m, ask = r.int(0, 2);
      return { q: `A mural colour uses ${names[0]}, ${names[1]} and ${names[2]} in the ratio **${parts.join(" : ")}**. The artist needs **${tot} ${unit}** of the mix. How many ${unit} of **${names[ask]}** are needed?`, a: { kind: "num", value: parts[ask] * m },
        hints: [`Total parts: ${parts.join(" + ")} = ${parts[0] + parts[1] + parts[2]}.`, `One part = ${tot} ÷ ${parts[0] + parts[1] + parts[2]}.`],
        steps: [`${tot} ÷ ${parts[0] + parts[1] + parts[2]} = ${m} ${unit} per part.`, `${names[ask]}: ${parts[ask]} × ${m} = **${parts[ask] * m}** ${unit}.`], data: { mode, parts, total: tot, ask } };
    }
    if (mode === "percent") {
      const sums = [[1, 1], [1, 3], [3, 1], [1, 4], [2, 3], [3, 2], [4, 1], [1, 9], [3, 7], [7, 3], [9, 11], [3, 17]];
      const [a, b] = r.pick(sums);
      const pct = (a * 100) / (a + b);
      return { q: `A paint colour is mixed from ${c1} and ${c2} in the ratio **${a} : ${b}**. What **percent** of the mix is ${c1}?`, a: { kind: "num", value: pct, unit: "%" }, unit: "%",
        hints: [`${c1} is ${a} out of ${a + b} parts.`, `Turn ${a}/${a + b} into a percent.`], steps: [`${a} ÷ ${a + b} = ${fmt(a / (a + b))}.`, `That is **${fmt(pct)}%**.`], data: { mode, parts: [a, b] } };
    }
    const a = r.int(1, L(level, [3, 4, 5, 6, 7]));
    let b = r.int(1, L(level, [4, 5, 6, 7, 9]));
    if (b === a) b = a + 1;
    if (mode === "scaleMl") {
      const m = r.pick([25, 50, 75, 125, 150, 250]);
      return { q: `A colour recipe is **${a} : ${b}** ${c1} to ${c2}. You have **${a * m} mL** of ${c1}. How many mL of ${c2} keep the colour the same?`, a: { kind: "num", value: b * m, unit: "mL" }, unit: "mL",
        hints: [`${a * m} mL is ${a} parts, so one part is ${a * m} ÷ ${a}.`, `Multiply one part by ${b}.`], steps: [`One part = ${a * m} ÷ ${a} = ${m} mL.`, `${c2}: ${b} × ${m} = **${b * m} mL**.`], data: { mode: "scale", parts: [a, b], given: a * m } };
    }
    const m = r.int(2, L(level, [3, 4, 6, 8, 10]));
    if (mode === "scale") {
      return { q: `To mix ${mix}, Kim uses **${a} ${unit} of ${c1}** for every **${b} ${unit} of ${c2}**. If Kim uses **${a * m} ${unit} of ${c1}**, how many ${unit} of ${c2} are needed?`, a: { kind: "num", value: b * m },
        hints: [`How many times bigger is ${a * m} than ${a}?`, `Make ${b} that many times bigger too.`], steps: [`${a * m} ÷ ${a} = ${m}, so the recipe is made ${m} times.`, `${b} × ${m} = **${b * m}** ${unit} of ${c2}.`], data: { mode, parts: [a, b], given: a * m } };
    }
    const tot = (a + b) * m, ask = r.int(0, 1);
    return { q: `A ${mix} is mixed from ${c1} and ${c2} in the ratio **${a} : ${b}**. To make **${tot} ${unit}** of ${mix}, how many ${unit} of **${ask ? c2 : c1}** are needed?`, a: { kind: "num", value: (ask ? b : a) * m },
      hints: [`There are ${a} + ${b} = ${a + b} parts.`, `One part = ${tot} ÷ ${a + b}.`], steps: [`${tot} ÷ ${a + b} = ${m} ${unit} per part.`, `${ask ? c2 : c1}: ${ask ? b : a} × ${m} = **${(ask ? b : a) * m}** ${unit}.`], data: { mode, parts: [a, b], total: tot, ask } };
  },
};

G["art.tempoMath"] = {
  lesson: (p = {}) => {
    let s = "**Tempo** is measured in **beats per minute (BPM)**. At 60 BPM there is one beat every second; at 120 BPM there are two beats every second.\n\n" +
      "Useful facts: seconds per beat = $60 \\div \\text{BPM}$; beats in a time = $\\text{BPM} \\times \\text{seconds} \\div 60$.\n\n" +
      "A song's length: measures × beats per measure = total beats; total beats × seconds per beat = length.";
    if ((p.modes || []).includes("ms")) s += "\n\nSound engineers set echo (delay) effects in **milliseconds**: a quarter note lasts $60000 \\div \\text{BPM}$ ms. An eighth is half of that, a dotted eighth is ¾ of it, a sixteenth is ¼, and an eighth-note **triplet** is ⅓.";
    return s + "\n\nExample: at 120 BPM a beat lasts 0.5 s, so 32 measures of 4/4 (128 beats) last 64 seconds.";
  },
  gen(r, level, p = {}) {
    const modes = p.modes || ["beats"];
    const mode = r.pick(modes);
    if (mode === "beats") {
      const bpm = r.pick(L(level, [[60], [60, 120], [60, 90, 120], [80, 90, 100, 120, 150], [72, 84, 96, 108, 132]]));
      const secs = [10, 15, 20, 30, 40, 45, 60, 90].filter((s) => (bpm * s) % 60 === 0 && (level >= 3 || s <= 30));
      const sec = r.pick(secs.length ? secs : [60]);
      const ans = (bpm * sec) / 60;
      return { q: `A song has a tempo of **${bpm} BPM**. How many beats are played in **${sec} seconds**?`, a: { kind: "num", value: ans },
        hints: [`${bpm} beats per minute = ${fmt(bpm / 60)} beat${bpm === 60 ? "" : "s"} per second.`, `Multiply by ${sec}.`], steps: [`${bpm} × ${sec} ÷ 60 = **${ans}** beats.`], data: { mode, bpm, sec } };
    }
    if (mode === "secPerBeat") {
      const table = L(level, [[30, 60, 120], [30, 60, 120, 240], [40, 75, 80, 100, 150], [48, 50, 75, 80, 125, 200], [48, 75, 125, 150, 240, 300]]);
      const bpm = r.pick(table), spb = 60 / bpm;
      if (level >= 4 && r.chance(0.4)) return { q: `Each beat of a piece lasts **${fmt(spb)} seconds**. What is the tempo in BPM?`, a: { kind: "num", value: bpm, unit: "BPM" }, unit: "BPM",
        hints: ["BPM = beats in 60 seconds.", `Divide 60 by ${fmt(spb)}.`], steps: [`60 ÷ ${fmt(spb)} = **${bpm} BPM**.`], data: { mode, bpm, rev: true } };
      return { q: `How many seconds does one beat last at **${bpm} BPM**?`, a: { kind: "num", value: spb, unit: "s" }, unit: "s",
        hints: ["There are 60 seconds in a minute.", `Share 60 seconds among ${bpm} beats.`], steps: [`60 ÷ ${bpm} = **${fmt(spb)} s** per beat.`], data: { mode, bpm } };
    }
    if (mode === "length") {
      const top = r.pick(L(level, [[4], [4, 2], [4, 3, 2], [4, 3, 2], [4, 3, 2]]));
      const bpm = r.pick(L(level, [[60, 120], [60, 120], [60, 80, 90, 120], [80, 90, 100, 120, 150], [72, 96, 100, 144, 150]]));
      const ms = []; for (let m = 4; m <= 96; m += 2) if (isInt((m * top * 60) / bpm) && (level >= 3 || m <= 32)) ms.push(m);
      const M = r.pick(ms);
      const sec = (M * top * 60) / bpm;
      if (level === 5 && r.chance(0.5)) return { q: `A piece in **${top}/4** at **${bpm} BPM** lasts **${fmt(sec)} seconds**. How many measures long is it?`, a: { kind: "num", value: M },
        hints: [`Beats in ${fmt(sec)} s: ${bpm} × ${fmt(sec)} ÷ 60.`, `Then divide by ${top} beats per measure.`], steps: [`${bpm} × ${fmt(sec)} ÷ 60 = ${M * top} beats.`, `${M * top} ÷ ${top} = **${M}** measures.`], data: { mode, top, bpm, sec, rev: true } };
      return { q: `A song is **${M} measures** long in **${top}/4** time at **${bpm} BPM**. How many seconds long is it?`, a: { kind: "num", value: sec, unit: "s" }, unit: "s",
        hints: [`Total beats = ${M} × ${top}.`, `Each beat lasts 60 ÷ ${bpm} s.`], steps: [`${M} × ${top} = ${M * top} beats.`, `${M * top} × 60 ÷ ${bpm} = **${fmt(sec)} s**.`], data: { mode, top, bpm, M } };
    }
    if (mode === "bpm") {
      const bpm = r.pick(L(level, [[60, 120], [60, 90, 120], [72, 84, 96, 108], [66, 78, 102, 126, 138], [76, 92, 104, 116, 132, 144]]));
      const secs = [10, 15, 20, 30].filter((s) => (bpm * s) % 60 === 0);
      const sec = r.pick(secs.length ? secs : [60]);
      const N = (bpm * sec) / 60;
      return { q: `A drummer plays exactly **${N} steady beats** in **${sec} seconds**. What is the tempo in BPM?`, a: { kind: "num", value: bpm, unit: "BPM" }, unit: "BPM",
        hints: [`How many ${sec}-second blocks fit in a minute?`, `Multiply ${N} by 60 ÷ ${sec}.`], steps: [`60 ÷ ${sec} = ${60 / sec}.`, `${N} × ${60 / sec} = **${bpm} BPM**.`], data: { mode, N, sec } };
    }
    // ms (delay times)
    const NOTEF = { quarter: [1, 1, "quarter note"], eighth: [1, 2, "eighth note"], dottedEighth: [3, 4, "dotted eighth note"], sixteenth: [1, 4, "sixteenth note"], half: [2, 1, "half note"], triplet: [1, 3, "eighth-note triplet"] };
    const kinds = L(level, [["quarter"], ["quarter", "eighth", "half"], ["eighth", "dottedEighth", "sixteenth"], ["dottedEighth", "sixteenth", "triplet"], ["dottedEighth", "triplet", "sixteenth", "half"]]).filter((k) => k !== "triplet" || p.triplets);
    const combos = [];
    for (const k of kinds) for (const bpm of [60, 75, 80, 96, 100, 120, 125, 150, 160, 200, 240]) { const v = (60000 * NOTEF[k][0]) / (bpm * NOTEF[k][1]); if (isInt(v)) combos.push([k, bpm]); }
    const [k, bpm] = r.pick(combos);
    const v = (60000 * NOTEF[k][0]) / (bpm * NOTEF[k][1]);
    return { q: `A producer sets a delay effect to one **${NOTEF[k][2]}** at **${bpm} BPM**. How many milliseconds is that?`, a: { kind: "num", value: v, unit: "ms" }, unit: "ms",
      hints: [`A quarter note lasts 60000 ÷ ${bpm} ms.`, `A ${NOTEF[k][2]} is ${NOTEF[k][0]}/${NOTEF[k][1]} of a quarter note.`], steps: [`Quarter = 60000 ÷ ${bpm} = ${fmt(60000 / bpm)} ms.`, `× ${NOTEF[k][0]}/${NOTEF[k][1]} = **${fmt(v)} ms**.`], data: { mode, kind: k, bpm } };
  },
};

/* ============================================================== THEORY */
G["art.enharmonic"] = {
  lesson: "**Enharmonic** notes sound the same and use the same piano key, but have different names.\n\n" +
    "Every black key has two names: the key between C and D is **C♯** (C raised) or **D♭** (D lowered).\n\n" +
    "White keys can have extra names too: E and F are only a half step apart, so **E♯ = F** and **F♭ = E**. Likewise **B♯ = C** and **C♭ = B**.\n\n" +
    "A double sharp (𝄪, written here as ♯♯) raises a note two half steps: F♯♯ is the same key as G. Composers choose the name that fits the key and the chord.",
  gen(r, level) {
    const maxGiven = level === 5 ? 2 : 1;
    const altsOf = (g) => { const out = []; for (let l = 0; l < 7; l++) for (let a = -1; a <= 1; a++) if (l !== g.l && mod(NATS[l] + a, 12) === pcOf(g)) out.push(nt(l, a)); return out; };
    let g;
    for (let t = 0; t < 200; t++) {
      const l = r.int(0, 6), a = r.int(-maxGiven, maxGiven);
      if (level <= 2 && (Math.abs(a) !== 1 || [2, 6].includes(l) && a === 1 || [0, 3].includes(l) && a === -1)) continue;
      if (level === 5 && Math.abs(a) < 2 && r.chance(0.6)) continue;
      if (!altsOf(nt(l, a)).length) continue;
      g = nt(l, a); break;
    }
    if (!g) g = nt(0, 1);
    const pc = pcOf(g);
    const alts = altsOf(g);
    alts.sort((x, y) => Math.abs(x.a) - Math.abs(y.a));
    const ans = alts[0];
    const wr = [];
    for (let l = 0; l < 7; l++) for (let a = -1; a <= 1; a++) { const n = nt(l, a); if (mod(NATS[l] + a, 12) !== pc && Math.abs(mod(NATS[l] + a, 12) - pc) <= 2) wr.push(n); }
    wr.push(nt(g.l, g.a > 0 ? 0 : g.a < 0 ? 0 : 1));
    return mc(r, { q: `Which note is **enharmonic** to **${dn(g)}** (same piano key, different letter name)?`, correct: ans, wrongs: wr.filter((x) => pcOf(x) !== pc), n: nCh(level), label: (x) => dn(x),
      visual: level <= 3 ? { type: "arts-keyboard", start: "C4", octaves: 1, marks: [{ midi: 60 + pc, label: "?" }] } : undefined,
      hints: [`${dn(g)} is ${g.a === 0 ? "a white key" : g.a > 0 ? `${Math.abs(g.a)} half step${Math.abs(g.a) > 1 ? "s" : ""} above ${LETS[g.l]}` : `${Math.abs(g.a)} half step${Math.abs(g.a) > 1 ? "s" : ""} below ${LETS[g.l]}`}.`, "Find that key on the keyboard, then name it using a neighbouring letter."],
      steps: [`${dn(g)} and ${dn(ans)} are the same key on the piano.`, `Answer: **${dn(ans)}**.`], data: { given: nm(g), ans: nm(ans) } });
  },
};

G["art.gridMethod"] = {
  lesson: "The **grid method** helps artists copy and enlarge a picture accurately. Draw a grid of squares over the small picture and a grid with the **same number** of bigger squares on the canvas. Then copy one square at a time.\n\n" +
    "Because every small square becomes one big square, every length grows by the same **scale factor**: big square size ÷ small square size.\n\n" +
    "Example: 2 cm squares copied onto 6 cm squares give a scale factor of 3. A line 4 cm long (2 squares) becomes 12 cm long (still 2 squares).\n\n" +
    "Murals on walls are often planned this way from a small sketch.",
  gen(r, level) {
    const s = r.pick(L(level, [[1, 2], [1, 2], [2, 3, 4], [2, 3, 4, 5], [2, 3, 4, 5, 6]]));
    const f = r.int(2, L(level, [3, 4, 5, 6, 8]));
    const S = s * f;
    const mode = L(level, [["squares"], ["squares", "cm"], ["cm", "factor"], ["cm", "canvas"], ["canvas", "reverse", "cm"]]);
    const m = r.pick(mode);
    if (m === "squares") {
      const k = r.int(2, 6);
      return { q: `On a sketch, a line is **${k} grid squares** long. On the canvas grid each square is **${S} cm** wide. How long is the line on the canvas?`, a: { kind: "num", value: k * S, unit: "cm" }, unit: "cm",
        visual: { type: "grid", rows: 1, cols: k + 2, shaded: Array.from({ length: k }, (_, i) => [0, i + 1]) },
        hints: ["The line covers the same number of squares on both grids.", `Multiply ${k} by ${S}.`], steps: [`${k} × ${S} = **${k * S} cm**.`], data: { mode: m, k, S } };
    }
    if (m === "factor") return { q: `A sketch uses a grid of **${s} cm** squares. It is copied onto a canvas with **${S} cm** squares. What is the scale factor?`, a: { kind: "num", value: f },
      hints: ["Scale factor = new size ÷ original size.", `${S} ÷ ${s}.`], steps: [`${S} ÷ ${s} = **${f}**.`], data: { mode: m, s, S } };
    if (m === "canvas") {
      const cols = r.int(4, 10);
      return { q: `A photo is covered by a grid **${cols} squares wide**. The artist's canvas is **${cols * S} cm** wide and gets the same number of squares across. How wide is each canvas square?`, a: { kind: "num", value: S, unit: "cm" }, unit: "cm",
        hints: ["Same number of squares across.", `${cols * S} ÷ ${cols}.`], steps: [`${cols * S} ÷ ${cols} = **${S} cm**.`], data: { mode: m, cols, W: cols * S } };
    }
    const k = r.int(2, 7);
    if (m === "reverse") return { q: `A mural is copied from a sketch: sketch squares are **${s} cm**, mural squares are **${S} cm**. A line on the mural is **${k * S} cm** long. How long was it on the sketch?`, a: { kind: "num", value: k * s, unit: "cm" }, unit: "cm",
      hints: [`Scale factor = ${S} ÷ ${s} = ${f}.`, `Divide the mural length by ${f}.`], steps: [`${k * S} ÷ ${f} = **${k * s} cm**.`], data: { mode: m, s, S, L: k * S } };
    return { q: `A sketch has a grid of **${s} cm** squares and is enlarged onto **${S} cm** squares. A line on the sketch is **${k * s} cm** long. How long is it after enlarging?`, a: { kind: "num", value: k * S, unit: "cm" }, unit: "cm",
      hints: [`How many sketch squares long is the line? ${k * s} ÷ ${s}.`, `Each one becomes ${S} cm.`], steps: [`${k * s} ÷ ${s} = ${k} squares.`, `${k} × ${S} = **${k * S} cm**.`], data: { mode: "cm", s, S, len: k * s } };
  },
};

const DEG = ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading tone"];
const DEG_MIN = ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "subtonic"];
const SOLF = ["do", "re", "mi", "fa", "sol", "la", "ti"];
G["art.scaleDegree"] = {
  lesson: (p = {}) => (p.mode === "solfege"
    ? "**Solfège** gives each note of a major scale a singable syllable: **do, re, mi, fa, sol, la, ti**, then do again.\n\n" +
      "In *movable do*, **do** is always the key note (tonic). In C major do = C, re = D, mi = E... In G major do = G, re = A, mi = B, fa = C, sol = D, la = E, ti = F♯.\n\n" +
      "To find a syllable, count up the scale from do. To go the other way, count down to do.\n\n[[say:en-US|do, re, mi, fa, sol, la, ti, do]]"
    : "Each note of a scale has a **scale degree** number and a name:\n\n" +
      "1 **tonic**, 2 **supertonic**, 3 **mediant**, 4 **subdominant**, 5 **dominant**, 6 **submediant**, 7 **leading tone** (a half step below the tonic in major).\n\n" +
      (p.minor ? "In the **natural minor** scale the 7th note is a whole step below the tonic, so it is called the **subtonic** instead. (Raising it a half step, as in harmonic minor, turns it back into a leading tone.)\n\n" : "") +
      "Example in D major (D E F♯ G A B C♯): the dominant is A and the leading tone is C♯.\n\nThe tonic and dominant are the two most important degrees: melodies often end on the tonic, and the dominant chord pulls back toward it."),
  gen(r, level, p = {}) {
    const minor = !!p.minor;
    const k = keyRange(r, L(level, [1, 2, 3, 5, 7]));
    const tonic = fromFifths(minor ? k + 3 : k);
    const sc = scaleOf(tonic, minor ? NMIN : MAJ);
    const deg = r.int(level <= 1 ? 1 : 0, 6);
    const key = `${dn(tonic)} ${minor ? "minor" : "major"}`;
    const names = minor ? DEG_MIN : DEG;
    const n = nCh(level);
    const scTxt = sc.map((x) => dn(x)).join(" ");
    const noteWr = sc.filter((_, i) => i !== deg).concat(level >= 3 ? [nt(sc[deg].l, sc[deg].a + (sc[deg].a >= 1 ? -1 : 1)), nt(sc[deg].l, sc[deg].a - 1)].filter((x) => Math.abs(x.a) <= 2) : []);
    if (p.mode === "solfege") {
      const dir = level === 5 ? r.pick(["note", "syll", "key"]) : level >= 3 ? r.pick(["note", "syll"]) : "note";
      if (dir === "key") {
        const wr = [];
        for (let d = 1; d < 7; d++) wr.push(fromFifths(k + [0, 2, 4, -1, 1, 3, 5][d]));
        return mc(r, { q: `In movable-do solfège, **${dn(sc[deg])}** is **${SOLF[deg]}**. Which note is **do**?`, correct: tonic, wrongs: [...wr, ...sc.slice(1)].filter((x) => pcOf(x) !== pcOf(tonic)), n, label: (x) => dn(x),
          hints: [`Count down the major scale from ${SOLF[deg]} to do.`, `${SOLF[deg]} is the ${ORDN(deg + 1)} note of the scale.`], steps: [`${SOLF[deg]} is degree ${deg + 1}. Counting down ${deg} step${deg === 1 ? "" : "s"} through the major scale gives **${dn(tonic)}**.`, `Scale: ${scTxt}.`], data: { tonic: nm(tonic), minor, deg, mode: "solfege", dir } });
      }
      if (dir === "syll") return mc(r, { q: `In **${key}**, which solfège syllable is **${dn(sc[deg])}**?`, correct: SOLF[deg], wrongs: SOLF.filter((_, i) => i !== deg), n,
        hints: [`Do = ${dn(tonic)}.`, `Count up the scale: ${scTxt}.`], steps: [`${key}: ${sc.map((x, i) => `${SOLF[i]} = ${dn(x)}`).join(", ")}.`, `${dn(sc[deg])} is **${SOLF[deg]}**.`], data: { tonic: nm(tonic), minor, deg, mode: "solfege", dir } });
      return mc(r, { q: `In **${key}**, which note is **${SOLF[deg]}**?`, correct: sc[deg], wrongs: noteWr, n, label: (x) => dn(x),
        hints: [`Do = ${dn(tonic)}.`, `Count up: do, re, mi, fa, sol, la, ti.`], steps: [`${key}: ${sc.map((x, i) => `${SOLF[i]} = ${dn(x)}`).join(", ")}.`, `${SOLF[deg]} is **${dn(sc[deg])}**.`], data: { tonic: nm(tonic), minor, deg, mode: "solfege", dir } });
    }
    const dir = level >= 3 && r.chance() ? "degree" : "note";
    if (dir === "degree") return mc(r, { q: `In **${key}**, what is the scale-degree name of **${dn(sc[deg])}**?`, correct: names[deg], wrongs: names.filter((_, i) => i !== deg), n,
      hints: [`The ${key} scale is ${scTxt}.`, `${dn(sc[deg])} is note number ${deg + 1}.`], steps: [`${dn(sc[deg])} is degree ${deg + 1} of ${key}.`, `Degree ${deg + 1} is the **${names[deg]}**.`], data: { tonic: nm(tonic), minor, deg, mode: "name", dir } });
    return mc(r, { q: `In **${key}**, which note is the **${names[deg]}**?`, correct: sc[deg], wrongs: noteWr, n, label: (x) => dn(x),
      hints: [`The ${names[deg]} is scale degree ${deg + 1}.`, `Write out the scale: it has ${sigText(k)}.`], steps: [`${key}: ${scTxt}.`, `Degree ${deg + 1} (${names[deg]}) is **${dn(sc[deg])}**.`], data: { tonic: nm(tonic), minor, deg, mode: "name", dir } });
  },
};

const PENTA = { major: { deg: [0, 1, 2, 4, 5], parent: MAJ, minor: false, missing: [3, 6] }, minor: { deg: [0, 2, 3, 4, 6], parent: NMIN, minor: true, missing: [1, 5] } };
G["art.pentatonic"] = {
  lesson: (p = {}) => "A **pentatonic** scale has five notes (*penta* = five). It is used in folk songs all over the world, in blues and rock solos, and in much East Asian music.\n\n" +
    (p.type === "minor"
      ? "The **minor pentatonic** takes the natural minor scale and leaves out degrees 2 and 6: it keeps **1, ♭3, 4, 5, ♭7**. A minor pentatonic: **A C D E G**. E minor pentatonic: E G A B D.\n\n"
      : "The **major pentatonic** takes the major scale and leaves out degrees 4 and 7: it keeps **1, 2, 3, 5, 6**. C major pentatonic: **C D E G A**. G major pentatonic: G A B D E.\n\n") +
    "Because it has no half steps, almost any combination of its notes sounds pleasant together. The black keys of a piano (F♯ G♯ A♯ C♯ D♯) form a pentatonic scale on their own!",
  gen(r, level, p = {}) {
    const type = p.type || "major", P = PENTA[type];
    const k = keyRange(r, L(level, [1, 2, 3, 4, 5]));
    const tonic = fromFifths(P.minor ? k + 3 : k);
    const parent = scaleOf(tonic, P.parent);
    const sc = P.deg.map((d) => parent[d]);
    const key = `${dn(tonic)} ${type} pentatonic`;
    const n = nCh(level);
    const modes = L(level, [["missing"], ["missing", "notIn"], ["notIn", "spell"], ["spell", "notIn", "missing"], ["spell", "notIn"]]);
    const mode = r.pick(modes);
    const txt = (arr) => arr.map((x) => dn(x)).join(" ");
    if (mode === "missing") {
      const i = r.int(1, 4);
      const shown = sc.map((x, j) => (j === i ? "___" : dn(x))).join(" ");
      const wr = P.missing.map((d) => parent[d]).concat([nt(sc[i].l, sc[i].a + 1), nt(sc[i].l, sc[i].a - 1), parent[(P.deg[i] + 1) % 7]].filter((x) => Math.abs(x.a) <= 2));
      return mc(r, { q: `Fill in the missing note of the **${key}** scale: ${shown}`, correct: sc[i], wrongs: wr, n, label: (x) => dn(x),
        hints: [`It uses degrees ${type === "major" ? "1, 2, 3, 5, 6 of the major" : "1, 3, 4, 5, 7 of the natural minor"} scale.`, `The full ${type === "major" ? "major" : "natural minor"} scale is ${txt(parent)}.`],
        steps: [`${key}: ${txt(sc)}.`, `The missing note is **${dn(sc[i])}**.`], data: { tonic: nm(tonic), type, mode, i } });
    }
    if (mode === "notIn") {
      const ins = r.sample(sc, 3);
      const outs = P.missing.map((d) => parent[d]);
      if (level >= 4) { const m = r.pick(sc.slice(1)); outs.push(nt(m.l, m.a + (r.chance() ? 1 : -1))); }
      const out = r.pick(outs.filter((x) => Math.abs(x.a) <= 2));
      const opts = r.shuffle([...ins, out]);
      return { q: `Which note is **not** in the **${key}** scale?`, a: { kind: "choice", index: opts.indexOf(out) }, choices: opts.map((x) => dn(x)), keypad: "choice",
        hints: [`Spell the ${type === "major" ? "major" : "natural minor"} scale on ${dn(tonic)}, then drop degrees ${type === "major" ? "4 and 7" : "2 and 6"}.`],
        steps: [`${key}: ${txt(sc)}.`, `**${dn(out)}** is not one of them.`], data: { tonic: nm(tonic), type, mode, opts: opts.map(nm), out: nm(out) } };
    }
    const wrongs = [];
    const P2 = PENTA[type === "major" ? "minor" : "major"];
    wrongs.push(P2.deg.map((d) => scaleOf(tonic, P2.parent)[d]));
    wrongs.push([0, 1, 2, 3, 4].map((d) => parent[d]));
    const j = r.int(1, 4); wrongs.push(sc.map((x, i) => (i === j ? nt(x.l, x.a + (x.a >= 1 ? -1 : 1)) : x)));
    wrongs.push(type === "major" ? [0, 2, 3, 4, 6].map((d) => parent[d]) : [0, 1, 2, 4, 5].map((d) => parent[d]));
    return mc(r, { q: `Which is the correct spelling of the **${key}** scale?`, correct: sc, wrongs, n: Math.min(n, 4), label: txt,
      hints: [`Start from the ${type === "major" ? "major" : "natural minor"} scale on ${dn(tonic)}: ${type === "major" ? "keep 1, 2, 3, 5, 6" : "keep 1, ♭3, 4, 5, ♭7"}.`],
      steps: [`${dn(tonic)} ${type === "major" ? "major" : "natural minor"}: ${txt(parent)}.`, `Keep degrees ${type === "major" ? "1 2 3 5 6" : "1 3 4 5 7"}: **${txt(sc)}**.`], data: { tonic: nm(tonic), type, mode } });
  },
};

const PRINT_GROUPS = [[[2, 3], [4, 6], [8, 12], [12, 18], [20, 30], [16, 24]], [[4, 5], [8, 10], [16, 20]], [[5, 7], [10, 14]], [[3, 5], [6, 10]], [[11, 14]], [[1, 1], [8, 8], [12, 12]]];
const RATIOS = [[3, 2], [4, 3], [16, 9], [1, 1], [5, 4], [2, 1]];
G["art.aspect"] = {
  lesson: (p = {}) => "The **aspect ratio** of a picture is width : height. Two pictures have the same shape only if their ratios simplify to the same thing.\n\n" +
    "A 4 × 6 inch photo has ratio 2 : 3. Enlarged to 8 × 12 it keeps that shape (both sides doubled), but printing it at 8 × 10 would crop part of it, because 8 : 10 = 4 : 5.\n\n" +
    ((p.modes || []).includes("dpi") ? "Digital prints need enough **pixels per inch (ppi)**. For a sharp print, 300 ppi is common: an 8 × 10 inch print needs 8 × 300 = 2400 by 10 × 300 = 3000 pixels.\n\n" : "") +
    "To simplify a ratio, divide both numbers by their greatest common factor: 1920 : 1080 → 16 : 9.",
  gen(r, level, p = {}) {
    const mode = r.pick(p.modes || ["scale", "same"]);
    if (mode === "scale") {
      const g = r.pick(PRINT_GROUPS.slice(0, 4));
      const [a, b] = r.pick(g);
      const fs = L(level, [[2, 3], [2, 3, 4], [1.5, 2, 2.5, 3], [1.5, 2.5, 3.5, 4], [1.25, 1.5, 2.5, 3.5]]).filter((f) => isInt(a * f * 4) && isInt(b * f * 4));
      const f = r.pick(fs);
      const askLong = r.chance();
      const given = askLong ? a * f : b * f, ans = askLong ? b * f : a * f;
      return { q: `A **${a} × ${b}** inch picture is enlarged without changing its shape. The ${askLong ? "short" : "long"} side becomes **${fmt(given)} inches**. How long is the ${askLong ? "long" : "short"} side?`, a: { kind: "num", value: ans, unit: "in" }, unit: "in",
        hints: ["Both sides are multiplied by the same scale factor.", `Scale factor = ${fmt(given)} ÷ ${askLong ? a : b}.`], steps: [`${fmt(given)} ÷ ${askLong ? a : b} = ${fmt(f)}.`, `${askLong ? b : a} × ${fmt(f)} = **${fmt(ans)} in**.`], data: { mode, a, b, f, askLong } };
    }
    if (mode === "same") {
      const multi = PRINT_GROUPS.filter((g) => g.length >= 2);
      const g = r.pick(multi);
      const [t, c] = r.sample(g, 2);
      const wr = PRINT_GROUPS.filter((x) => x !== g).flat();
      return mc(r, { q: `Which print size has exactly the **same shape** (aspect ratio) as a **${t[0]} × ${t[1]}** print?`, correct: c, wrongs: wr, n: nCh(level), label: (x) => `${x[0]} × ${x[1]}`,
        hints: [`Simplify ${t[0]} : ${t[1]}.`, "Simplify each option and compare."], steps: [`${t[0]} : ${t[1]} simplifies to ${t[0] / gcd(t[0], t[1])} : ${t[1] / gcd(t[0], t[1])}.`, `${c[0]} : ${c[1]} simplifies to the same, so **${c[0]} × ${c[1]}**.`], data: { mode, t } });
    }
    if (mode === "dpi") {
      const ppi = r.pick(L(level, [[100, 300], [150, 300], [150, 200, 300], [240, 300, 360], [180, 240, 300, 360]]));
      const inch = r.pick([4, 5, 6, 7, 8, 10, 12, 16]);
      if (r.chance()) return { q: `How many pixels are needed along the **${inch}-inch** side of a print at **${ppi} pixels per inch**?`, a: { kind: "num", value: inch * ppi, unit: "px" }, unit: "px",
        hints: ["Pixels = inches × pixels per inch."], steps: [`${inch} × ${ppi} = **${inch * ppi} px**.`], data: { mode, ppi, inch, ask: "px" } };
      return { q: `An image is **${inch * ppi} pixels** wide. Printed at **${ppi} pixels per inch**, how many inches wide is the print?`, a: { kind: "num", value: inch, unit: "in" }, unit: "in",
        hints: ["Inches = pixels ÷ pixels per inch."], steps: [`${inch * ppi} ÷ ${ppi} = **${inch} in**.`], data: { mode, ppi, px: inch * ppi, ask: "in" } };
    }
    const [rw, rh] = r.pick(RATIOS);
    const kmax = Math.floor(8000 / rw);
    const kk = r.int(L(level, [10, 50, 100, 200, 300]), Math.min(kmax, L(level, [200, 600, 1200, 2000, 2600])));
    const w = rw * kk, h = rh * kk;
    return mc(r, { q: `A digital image is **${w} × ${h}** pixels. What is its aspect ratio in simplest form?`, correct: [rw, rh], wrongs: RATIOS.filter((x) => x[0] !== rw || x[1] !== rh), n: nCh(level), label: (x) => `${x[0]} : ${x[1]}`,
      hints: ["Find the greatest common factor of the two numbers.", "Divide both by it."], steps: [`GCF(${w}, ${h}) = ${gcd(w, h)}.`, `${w} ÷ ${gcd(w, h)} = ${rw}, ${h} ÷ ${gcd(w, h)} = ${rh}: **${rw} : ${rh}**.`], data: { mode: "ratio", w, h } });
  },
};

G["art.keyAcc"] = {
  lesson: (p = {}) => {
    const m = p.mode || "list";
    let s = "A **key signature** lists the sharps or flats used in a key. They always appear in a fixed order:\n\n**Sharps:** F♯ C♯ G♯ D♯ A♯ E♯ B♯ (\"Father Charles Goes Down And Ends Battle\").\n**Flats:** B♭ E♭ A♭ D♭ G♭ C♭ F♭ (the same order backwards).\n\n" +
      "A key with 3 sharps uses the first three: F♯, C♯, G♯. A key with 2 flats uses B♭ and E♭.\n\n";
    if (m === "list") s += "Major keys: G 1♯, D 2♯, A 3♯, E 4♯, B 5♯, F♯ 6♯, C♯ 7♯; F 1♭, B♭ 2♭, E♭ 3♭, A♭ 4♭, D♭ 5♭, G♭ 6♭, C♭ 7♭.";
    else if (m === "listMinor" || m === "minorName") s += "Every minor key shares its signature with the major key a minor 3rd higher (its **relative major**): A minor has no sharps or flats like C major; E minor has 1♯ like G major; D minor has 1♭ like F major; C minor has 3♭ like E♭ major.\n\nShortcut: the minor tonic is the 6th note of the relative major scale.";
    else if (m === "inKey") s += "To know how a letter is played in a key, check the signature: in E major (F♯ C♯ G♯ D♯) every D is played as D♯ unless a natural sign says otherwise.";
    else s += "In **harmonic minor** the 7th note is raised a half step to create a **leading tone** a half step below the tonic. In A harmonic minor that is G♯; in C harmonic minor it is B natural (raised from B♭). The raised note is written as an accidental; it is not part of the key signature.";
    return s;
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "list";
    const n = nCh(level);
    const maxK = L(level, [2, 3, 4, 6, 7]);
    if (mode === "list" || mode === "listMinor") {
      const minor = mode === "listMinor";
      const k = keyRange(r, maxK, 1);
      const tonic = fromFifths(minor ? k + 3 : k);
      const key = `${dn(tonic)} ${minor ? "minor" : "major"}`;
      const correct = sigList(k).join(", ");
      const wr = [];
      for (const d of [-2, -1, 1, 2]) if (Math.abs(k + d) <= 7 && Math.sign(k + d) === Math.sign(k)) wr.push(sigList(k + d).join(", "));
      wr.push(sigList(-k).join(", "));
      if (Math.abs(k) >= 2 && Math.abs(k) < 7) { const l = sigList(k); wr.push(l.slice(0, -1).concat([k > 0 ? "FCGDAEB"[Math.abs(k)] + "♯" : "BEADGCF"[Math.abs(k)] + "♭"]).join(", ")); }
      return mc(r, { q: `Which ${k > 0 ? "sharps" : "flats"} are in the key signature of **${key}**?`, correct, wrongs: wr.filter((x) => x && x !== correct), n: Math.min(n, 5),
        hints: [minor ? `Find the relative major: a minor 3rd above ${dn(tonic)}.` : "Use the circle of fifths to find how many sharps or flats.", `${key} has ${sigText(k)}.`],
        steps: [`${key} has ${sigText(k)}.`, `Take the first ${Math.abs(k)} from the order ${k > 0 ? "F C G D A E B" : "B E A D G C F"}: **${correct}**.`], data: { mode, k, tonic: nm(tonic), minor } });
    }
    if (mode === "minorName") {
      const k = keyRange(r, maxK);
      const tonic = fromFifths(k + 3);
      const wr = [];
      for (let d = -3; d <= 3; d++) if (d && Math.abs(k + d) <= 7) wr.push(fromFifths(k + d + 3));
      wr.push(fromFifths(k));
      return mc(r, { q: `Which **minor** key has **${sigText(k)}**?`, correct: tonic, wrongs: wr, n, label: (x) => `${dn(x)} minor`,
        visual: { type: "arts-staff", clef: "treble", notes: [], keySig: k },
        hints: [`First find the major key with ${sigText(k)}.`, "The relative minor starts on the 6th note of that major scale (a minor 3rd down)."],
        steps: [`The major key with ${sigText(k)} is ${dn(fromFifths(k))} major.`, `Its relative minor is **${dn(tonic)} minor**.`], data: { mode, k } });
    }
    if (mode === "inKey") {
      const minor = level >= 4 && r.chance(0.4);
      const k = keyRange(r, maxK, 1);
      const tonic = fromFifths(minor ? k + 3 : k);
      const sc = scaleOf(tonic, minor ? NMIN : MAJ);
      const affected = sc.filter((x) => x.a !== 0);
      const target = level >= 3 && r.chance(0.3) ? r.pick(sc.filter((x) => x.a === 0).length ? sc.filter((x) => x.a === 0) : sc) : r.pick(affected.length ? affected : sc);
      const opts = [-1, 0, 1].map((a) => nt(target.l, a));
      if (Math.abs(target.a) > 1) opts.push(target);
      const key = `${dn(tonic)} ${minor ? "minor" : "major"}`;
      return mc(r, { q: `In **${key}**, how is every **${LETS[target.l]}** played (unless an accidental changes it)?`, correct: target, wrongs: opts.filter((x) => x.a !== target.a), n: 3, label: (x) => dn(x),
        hints: [`${key} has ${sigText(k)}.`, k > 0 ? "List the sharps in order: F C G D A E B." : "List the flats in order: B E A D G C F."],
        steps: [`Key signature: ${sigList(k).join(", ")}.`, `So ${LETS[target.l]} is played as **${dn(target)}**.`], data: { mode, k, minor, letter: target.l } });
    }
    // leading tone in harmonic minor
    const k = keyRange(r, Math.min(6, maxK));
    const tonic = fromFifths(k + 3);
    const sc = scaleOf(tonic, NMIN);
    const lt = nt(sc[6].l, sc[6].a + 1);
    const wr = [sc[6], nt(sc[6].l, sc[6].a + 2), sc[5], tonic, fromStep(stepOf(sc[6]) + 1, midiOf(lt)), sc[4]].filter((x) => Math.abs(x.a) <= 2);
    return mc(r, { q: `What is the **leading tone** of **${dn(tonic)} harmonic minor**?`, correct: lt, wrongs: wr.filter((x) => !(x.l === lt.l && x.a === lt.a)), n, label: (x) => dn(x),
      hints: [`The natural minor scale on ${dn(tonic)}: ${sc.map((x) => dn(x)).join(" ")}.`, "Raise the 7th note by a half step, keeping its letter."],
      steps: [`7th of ${dn(tonic)} natural minor: ${dn(sc[6])}.`, `Raised a half step: **${dn(lt)}**, a half step below ${dn(tonic)}.`], data: { mode: "leading", k } });
  },
};

const TRI = { major: [[3, "M"], [5, "P"]], minor: [[3, "m"], [5, "P"]], diminished: [[3, "m"], [5, "d"]], augmented: [[3, "M"], [5, "A"]] };
const SEV = { "dominant 7th": [[3, "M"], [5, "P"], [7, "m"]], "major 7th": [[3, "M"], [5, "P"], [7, "M"]], "minor 7th": [[3, "m"], [5, "P"], [7, "m"]], "half-diminished 7th": [[3, "m"], [5, "d"], [7, "m"]], "diminished 7th": [[3, "m"], [5, "d"], [7, "d"]] };
const chordNotes = (root, spec) => [root, ...spec.map(([num, q]) => upIv(root, num, semisOf(num, q)))];
const ROOTS_NAT = [0, 1, 2, 3, 4, 5, 6].map((l) => nt(l));
const ROOTS_ACC = [nt(6, -1), nt(2, -1), nt(5, -1), nt(1, -1), nt(3, 1), nt(0, 1), nt(4, -1), nt(1, 1), nt(4, 1), nt(5, 1)];
G["art.chordTones"] = {
  lesson: (p = {}) => "A **triad** is three notes stacked in 3rds: the **root**, the **3rd** and the **5th**. Letters always skip one: C–E–G, D–F–A, B–D–F.\n\n" +
    "The quality decides the exact sharps and flats: **major** = major 3rd + perfect 5th (C E G); **minor** = minor 3rd + perfect 5th (C E♭ G); **diminished** = minor 3rd + diminished 5th (C E♭ G♭); **augmented** = major 3rd + augmented 5th (C E G♯).\n\n" +
    (p.sevenths ? "A **seventh chord** adds a 7th on top: dominant 7th = major triad + minor 7th (G B D F); major 7th = major triad + major 7th (C E G B); minor 7th = minor triad + minor 7th (D F A C); half-diminished = diminished triad + minor 7th (B D F A); diminished 7th = diminished triad + diminished 7th (B D F A♭).\n\n" : "") +
    "Spelling matters: the 3rd of E major is **G♯**, never A♭, because a 3rd must use the letter two steps above the root.",
  gen(r, level, p = {}) {
    const sev = !!p.sevenths;
    const maxAcc = level >= 5 ? 2 : 1;
    let root, qual, spec, tone, notes;
    for (let t = 0; t < 200; t++) {
      root = r.pick(level <= 2 ? ROOTS_NAT : ROOTS_NAT.concat(ROOTS_ACC));
      if (sev) {
        const qs = L(level, [["dominant 7th"], ["dominant 7th", "major 7th"], ["dominant 7th", "major 7th", "minor 7th"], Object.keys(SEV), Object.keys(SEV)]);
        qual = r.pick(qs); spec = SEV[qual];
        tone = level <= 2 ? 7 : r.pick([3, 5, 7, 7]);
      } else {
        const qs = L(level, [["major"], ["major", "minor"], ["major", "minor"], Object.keys(TRI), Object.keys(TRI)]);
        qual = r.pick(qs); spec = TRI[qual];
        tone = r.pick([3, 5]);
      }
      notes = chordNotes(root, spec);
      if (notes.every((x) => Math.abs(x.a) <= maxAcc)) break;
    }
    const idx = [1, 3, 5, 7].indexOf(tone);
    const ans = notes[idx];
    const wr = [nt(ans.l, ans.a + 1), nt(ans.l, ans.a - 1), ...notes.filter((_, i) => i !== idx)];
    if (level >= 3) { const enh = fromStep(stepOf(ans) + 1, midiOf(ans)); wr.push(enh, fromStep(stepOf(ans) - 1, midiOf(ans))); }
    wr.push(fromStep(stepOf(ans) + 1, midiOf(ans) + 1));
    const name = `${dn(root)} ${qual}${sev ? "" : " triad"}`;
    return mc(r, { q: `What is the **${ORDN(tone)}** of the **${name}**?`, correct: ans, wrongs: wr.filter((x) => Math.abs(x.a) <= 2 && !(x.l === ans.l && x.a === ans.a)), n: nCh(level), label: (x) => dn(x),
      hints: [`Count up letters from ${LETS[root.l]}: the ${ORDN(tone)} uses the letter ${LETS[(root.l + tone - 1) % 7]}.`, `A ${qual} ${sev ? "chord" : "triad"} has a ${spec.map(([nn, q]) => ivName(nn, q)).join(", ")} above the root.`],
      steps: [`${name}: ${notes.map((x) => dn(x)).join(" – ")}.`, `The ${ORDN(tone)} is **${dn(ans)}** (a ${ivName(spec[idx - 1][0], spec[idx - 1][1])} above ${dn(root)}).`], data: { root: nm(root), qual, tone, sev } });
  },
};

const SERIES = { 2: [8, "P", 12, "an octave"], 3: [12, "P", 19, "an octave and a perfect 5th"], 4: [15, "P", 24, "two octaves"], 5: [17, "M", 28, "two octaves and a major 3rd"], 6: [19, "P", 31, "two octaves and a perfect 5th"], 8: [22, "P", 36, "three octaves"] };
G["art.harmonics"] = {
  lesson: (p = {}) => {
    const m = p.modes || ["harmonic"];
    let s = "A musical note is really a mix of frequencies. The lowest is the **fundamental**; above it are **harmonics** at whole-number multiples: 2×, 3×, 4×... the fundamental. The mix of harmonics gives each instrument its **timbre** (tone colour).\n\n" +
      "If the fundamental is 110 Hz, the harmonics are 220, 330, 440, 550 Hz...";
    if (m.includes("series")) s += "\n\nAbove a fundamental, harmonic 2 is an octave higher, harmonic 3 an octave and a perfect 5th, 4 two octaves, 5 two octaves and a major 3rd (slightly flat compared with the piano), 6 two octaves and a 5th, 8 three octaves. Above C2 that gives C3, G3, C4, E4, G4 and C5.";
    if (m.includes("wavelength")) s += "\n\nSound travels at about **343 m/s** in room-temperature air. Wavelength = speed ÷ frequency, so A4 (440 Hz) has a wavelength of 343 ÷ 440 ≈ 0.78 m.";
    if (m.includes("beats")) s += "\n\nWhen two notes are slightly out of tune, you hear a wobble called **beats**. The beat rate equals the difference of the frequencies: 440 Hz and 443 Hz give 3 beats per second. Tuners listen for the beats to slow down and vanish.";
    return s;
  },
  gen(r, level, p = {}) {
    const mode = r.pick(p.modes || ["harmonic"]);
    if (mode === "harmonic" || mode === "which") {
      const f = r.pick(L(level, [[100, 200], [50, 100, 110, 200], [55, 65, 110, 220], [55, 73, 98, 130, 147], [41, 61, 87, 123, 196]]));
      const h = r.int(2, L(level, [4, 5, 8, 10, 12]));
      if (mode === "which") return { q: `A string's fundamental is **${f} Hz**. Which harmonic number has a frequency of **${f * h} Hz**?`, a: { kind: "num", value: h },
        hints: ["Harmonic number = harmonic frequency ÷ fundamental."], steps: [`${f * h} ÷ ${f} = **${h}**.`], data: { mode, f, F: f * h } };
      return { q: `A note has a fundamental of **${f} Hz**. What is the frequency of its **${ORDN(h)} harmonic**?`, a: { kind: "num", value: f * h, unit: "Hz" }, unit: "Hz",
        hints: ["The nth harmonic is n times the fundamental.", "The 1st harmonic is the fundamental itself."], steps: [`${h} × ${f} = **${f * h} Hz**.`], data: { mode, f, h } };
    }
    if (mode === "wavelength") {
      const f = r.pick(L(level, [[343, 686, 171.5], [110, 220, 440, 880], [131, 262, 523, 98], [82, 196, 330, 659, 1047], [55, 147, 247, 392, 1319]]));
      if (level >= 4 && r.chance(0.4)) {
        const lam = roundTo(343 / f, 2);
        const ans = roundTo(343 / lam, 0);
        return { q: `A sound wave in air has a wavelength of **${fmt(lam)} m**. Using 343 m/s for the speed of sound, what is its frequency, to the nearest hertz?`, a: { kind: "num", value: ans, unit: "Hz", tol: 1e-9 }, unit: "Hz",
          hints: ["frequency = speed ÷ wavelength."], steps: [`343 ÷ ${fmt(lam)} ≈ ${fmt(roundTo(343 / lam, 2))}.`, `To the nearest hertz: **${ans} Hz**.`], data: { mode, lam, rev: true } };
      }
      const ans = roundTo(343 / f, 2);
      return { q: `What is the wavelength of a **${fmt(f)} Hz** note in air? Use 343 m/s and round to the nearest hundredth of a metre.`, a: { kind: "num", value: ans, unit: "m", tol: 1e-9 }, unit: "m",
        hints: ["wavelength = speed ÷ frequency.", `343 ÷ ${fmt(f)}.`], steps: [`343 ÷ ${fmt(f)} ≈ ${fmt(roundTo(343 / f, 4))}.`, `Rounded: **${fmt(ans)} m**.`], data: { mode, f } };
    }
    if (mode === "beats") {
      const f1 = r.pick(L(level, [[440], [440, 220], [440, 330, 262], [196, 294, 392, 494], [110, 147, 659, 523]]));
      const d = r.int(1, L(level, [3, 5, 6, 8, 9])) * (level >= 3 && r.chance(0.4) ? 0.5 : 1);
      const s = r.chance() ? 1 : -1;
      if (level >= 4 && r.chance(0.4)) return { q: `A tuning fork plays **${f1} Hz**. A string sounded with it gives **${fmt(d)} beats per second**, and the string is known to be **${s > 0 ? "sharp (too high)" : "flat (too low)"}**. What is the string's frequency?`, a: { kind: "num", value: f1 + s * d, unit: "Hz" }, unit: "Hz",
        hints: ["Beat rate = difference between the two frequencies.", s > 0 ? "Sharp means higher: add." : "Flat means lower: subtract."], steps: [`${f1} ${s > 0 ? "+" : "−"} ${fmt(d)} = **${fmt(f1 + s * d)} Hz**.`], data: { mode, f1, d, s, rev: true } };
      return { q: `Two instruments play **${f1} Hz** and **${fmt(f1 + s * d)} Hz** at the same time. How many beats per second are heard?`, a: { kind: "num", value: d },
        hints: ["Beat rate = the difference of the two frequencies."], steps: [`|${f1} − ${fmt(f1 + s * d)}| = **${fmt(d)}** beats per second.`], data: { mode, f1, f2: f1 + s * d } };
    }
    // series: name the note of harmonic h
    const hs = L(level, [[2, 4], [2, 3, 4], [3, 4, 5, 6], [3, 5, 6, 8], [3, 5, 6, 8]]);
    const h = r.pick(hs);
    const fund = r.pick(level <= 3 ? [nt(0, 0, 2), nt(3, 0, 2), nt(4, 0, 2), nt(1, 0, 2), nt(5, 0, 1)] : [nt(0, 0, 2), nt(3, 0, 2), nt(4, 0, 2), nt(6, -1, 1), nt(2, -1, 2), nt(1, 0, 2), nt(5, 0, 1), nt(2, 0, 2)]);
    const [num, q] = SERIES[h];
    const ans = upIv(fund, num, semisOf(num, q));
    const wr = Object.keys(SERIES).filter((x) => +x !== h).map((x) => upIv(fund, SERIES[x][0], semisOf(SERIES[x][0], SERIES[x][1])));
    wr.push({ ...ans, o: ans.o + 1 }, { ...ans, o: ans.o - 1 }, upIv(fund, num + 1, semisOf(num + 1, isPerf(num + 1) ? "P" : "M")));
    return mc(r, { q: `The fundamental of a low brass note is **${dn(fund, true)}**. Which note is (approximately) its **${ORDN(h)} harmonic**?`, correct: ans, wrongs: wr.filter((x) => Math.abs(x.a) <= 2 && nm(x) !== nm(ans)), n: nCh(level), label: (x) => dn(x, true),
      hints: ["Harmonics: 2 = octave, 3 = octave + 5th, 4 = two octaves, 5 = two octaves + major 3rd, 6 = two octaves + 5th, 8 = three octaves."],
      steps: [`Harmonic ${h} is ${SERIES[h][3]} above the fundamental.`, `Above ${dn(fund, true)} that is **${dn(ans, true)}**.`], data: { mode: "series", fund: nm(fund), h } });
  },
};

G["art.sightSize"] = {
  lesson: "Why do faraway things look small? Light from an object travels in straight lines to your eye, forming similar triangles.\n\n" +
    "If you hold a clear sheet (the **picture plane**) at distance *d* from your eye, an object of height *H* at distance *D* appears on the sheet with height $h = H \\times \\dfrac{d}{D}$.\n\n" +
    "So an object **twice as far away looks half as tall**. Renaissance artists used this idea (and devices like a framed glass or grid) to draw convincing perspective.\n\n" +
    "Example: a 2 m door 10 m away, with the sheet 0.5 m from your eye, appears $2 \\times 0.5 \\div 10 = 0.1$ m = 10 cm tall.",
  gen(r, level, p = {}) {
    const mode = r.pick(p.modes || ["size"]);
    if (level === 1 && mode !== "distance") {
      const k = r.int(2, 6);
      return { q: `A lamppost is moved **${k} times** farther from the artist. Compared with before, how tall does it look? (Give a fraction of the original height.)`, a: { kind: "frac", n: 1, d: k },
        hints: ["Apparent height is inversely proportional to distance.", `${k} times as far → 1/${k} as tall.`], steps: [`Distance × ${k} means apparent height ÷ ${k}: **1/${k}** of the original.`], data: { mode: "ratio", k } };
    }
    const combos = [];
    for (const H of [1.5, 1.8, 2, 3, 4, 5, 6, 8, 10, 12, 20, 30]) for (const D of [4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 100]) for (const d of [0.5, 0.6, 0.75, 1])
      if (D > H / 2 && isInt((H * d * 1000) / D)) combos.push([H, D, d]);
    const [H, D, d] = r.pick(combos.filter((c) => (level <= 2 ? c[2] === 0.5 || c[2] === 1 : true)));
    const hcm = (H * d * 100) / D;
    if (mode === "distance") return { q: `Holding a sketchbook **${fmt(d)} m** from her eye, an artist sees a **${fmt(H)} m** tall statue appear **${fmt(hcm)} cm** tall on the page. How far away is the statue, in metres?`, a: { kind: "num", value: D, unit: "m" }, unit: "m",
      hints: ["Use h = H × d ÷ D, so D = H × d ÷ h.", `Convert ${fmt(hcm)} cm to ${fmt(hcm / 100)} m first.`], steps: [`D = ${fmt(H)} × ${fmt(d)} ÷ ${fmt(hcm / 100)} = **${D} m**.`], data: { mode, H, d, h: hcm } };
    return { q: `A **${fmt(H)} m** tall tree stands **${D} m** away. An artist holds a clear sheet **${fmt(d)} m** from their eye. How tall does the tree appear on the sheet, in centimetres?`, a: { kind: "num", value: hcm, unit: "cm" }, unit: "cm",
      hints: ["h = H × d ÷ D (all in metres).", "Then convert metres to centimetres (× 100)."], steps: [`h = ${fmt(H)} × ${fmt(d)} ÷ ${D} = ${fmt(hcm / 100)} m.`, `= **${fmt(hcm)} cm**.`], data: { mode: "size", H, D, d } };
  },
};

const FSTOPS = ["1.4", "2", "2.8", "4", "5.6", "8", "11", "16", "22"];
const SHUT = ["1", "1/2", "1/4", "1/8", "1/15", "1/30", "1/60", "1/125", "1/250", "1/500", "1/1000", "1/2000"];
const ISOS = [100, 200, 400, 800, 1600, 3200, 6400];
const sh = (s) => `${s} s`;
G["art.exposure"] = {
  lesson: (p = {}) => "A photo's brightness (its **exposure**) depends on three settings, the **exposure triangle**:\n\n" +
    "**Aperture** (f-number): the size of the lens opening. The standard full stops are f/1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22. Each step to a *bigger* f-number **halves** the light.\n" +
    "**Shutter speed**: how long the sensor is exposed: 1/30, 1/60, 1/125, 1/250 s... Each step faster halves the light.\n" +
    "**ISO**: sensor sensitivity: 100, 200, 400, 800... Each doubling is one stop brighter.\n\n" +
    "One **stop** = a doubling or halving of light. *n* stops = a factor of $2^n$.\n\n" +
    "To keep the same exposure, if you gain a stop in one setting you must lose a stop in another: 1/125 s at f/8 = 1/250 s at f/5.6 = 1/60 s at f/11.",
  gen(r, level, p = {}) {
    const mode = r.pick(p.modes || ["stops"]);
    if (mode === "stops" || mode === "light") {
      const kind = r.pick(level <= 2 ? ["f", "iso"] : ["f", "t", "iso"]);
      const list = kind === "f" ? FSTOPS : kind === "t" ? SHUT : ISOS;
      const d = r.int(1, L(level, [2, 3, 3, 4, 5]));
      const i = r.int(0, list.length - 1 - d);
      const [a, b] = r.chance() ? [i, i + d] : [i + d, i];
      const lab = (x) => (kind === "f" ? `f/${list[x]}` : kind === "t" ? sh(list[x]) : `ISO ${list[x]}`);
      const more = kind === "iso" ? b > a : b < a;
      if (mode === "light") return { q: `Changing from **${lab(a)}** to **${lab(b)}** (nothing else changes) makes the photo receive or record how many times ${more ? "more" : "less"} light?`, a: { kind: "num", value: 2 ** d },
        hints: [`Count the full stops between them: ${d}.`, "Each stop is a factor of 2."], steps: [`${d} stop${d > 1 ? "s" : ""} = 2^${d} = **${2 ** d}** times ${more ? "more" : "less"}.`], data: { mode, kind, a, b } };
      return { q: `How many full **stops** are there between **${lab(a)}** and **${lab(b)}**?`, a: { kind: "num", value: d },
        hints: [kind === "f" ? "Full f-stops: 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22." : kind === "t" ? "Shutter speeds: 1, 1/2, 1/4, 1/8, 1/15, 1/30, 1/60, 1/125, 1/250, 1/500..." : "ISO: 100, 200, 400, 800, 1600, 3200, 6400.", "Count the steps from one to the other."],
        steps: [`Counting along the scale gives **${d}** stop${d > 1 ? "s" : ""}.`], data: { mode, kind, a, b } };
    }
    // equivalent exposure: aperture change (and ISO change) -> new shutter speed
    const dmax = L(level, [1, 2, 2, 3, 3]);
    for (let t = 0; t < 200; t++) {
      const fi = r.int(1, FSTOPS.length - 2), ti = r.int(3, SHUT.length - 4);
      const df = r.int(-dmax, dmax), di = mode === "iso" ? r.int(-2, 2) : 0;
      if (!df && !di) continue;
      const ii = r.int(0, ISOS.length - 1);
      if (fi + df < 0 || fi + df >= FSTOPS.length || ii + di < 0 || ii + di >= ISOS.length) continue;
      // light change: wider aperture (smaller index) +1 stop each; higher ISO +1 stop each -> shutter must be faster by that many
      const gain = -df + di;
      const tj = ti + gain;
      if (tj < 0 || tj >= SHUT.length || gain === 0) continue;
      const wr = [ti - gain, ti, tj + 1, tj - 1, tj + 2].filter((x) => x >= 0 && x < SHUT.length && x !== tj);
      return mc(r, { q: `A correct exposure is **${sh(SHUT[ti])} at f/${FSTOPS[fi]}${mode === "iso" ? `, ISO ${ISOS[ii]}` : ""}**. The photographer changes to **f/${FSTOPS[fi + df]}**${di ? ` and **ISO ${ISOS[ii + di]}**` : ""}. Which shutter speed keeps the same exposure?`, correct: tj, wrongs: wr, n: nCh(level), label: (x) => sh(SHUT[x]),
        hints: [`f/${FSTOPS[fi]} → f/${FSTOPS[fi + df]} is ${Math.abs(df)} stop${Math.abs(df) === 1 ? "" : "s"} ${df < 0 ? "more" : "less"} light.` + (di ? ` ISO ${ISOS[ii]} → ${ISOS[ii + di]} is ${Math.abs(di)} stop${Math.abs(di) === 1 ? "" : "s"} ${di > 0 ? "brighter" : "darker"}.` : ""), "Balance it by moving the shutter speed the same number of stops the other way."],
        steps: [`Net change from aperture${di ? " and ISO" : ""}: ${gain > 0 ? "+" : ""}${gain} stop${Math.abs(gain) === 1 ? "" : "s"} of light.`, `So the shutter must be ${Math.abs(gain)} stop${Math.abs(gain) === 1 ? "" : "s"} ${gain > 0 ? "faster" : "slower"}: **${sh(SHUT[tj])}**.`],
        data: { mode, fi, ti, df, di, ii } });
    }
    return { q: `How many full **stops** are there between **f/4** and **f/8**?`, a: { kind: "num", value: 2 }, hints: ["Full f-stops: 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22."], steps: ["f/4 → f/5.6 → f/8: **2** stops."], data: { mode: "stops", kind: "f", a: 3, b: 5 } };
  },
};

const HUE_NAMES = { 0: "red", 60: "yellow", 120: "green", 180: "cyan", 240: "blue", 300: "magenta" };
G["art.hueMath"] = {
  lesson: "Screens and design apps describe colour with **HSL**: hue, saturation, lightness. **Hue** is an angle around a colour wheel from 0° to 360°.\n\n" +
    "On this light-based wheel: **red 0°, yellow 60°, green 120°, cyan 180°, blue 240°, magenta 300°**, then back to red at 360°. (Note: this RGB wheel differs from the painter's red-yellow-blue wheel, where blue's complement is orange. Here blue's complement is yellow.)\n\n" +
    "Colour schemes become simple angle maths (always wrap past 360° by subtracting 360):\n\n" +
    "**Complementary**: h + 180°. **Triadic**: h + 120° and h + 240°. **Analogous**: h − 30° and h + 30°. **Split-complementary**: h + 150° and h + 210°. **Square (tetradic)**: h + 90°, h + 180°, h + 270°.",
  gen(r, level, p = {}) {
    const modes = p.adv ? L(level, [["split", "triad"], ["split", "square"], ["split", "square", "analog"], ["square", "split", "triad"], ["split", "square", "triad", "analog"]])
      : L(level, [["name", "comp"], ["comp", "name"], ["comp", "triad"], ["triad", "analog", "comp"], ["triad", "analog", "comp"]]);
    const mode = r.pick(modes);
    const step = L(level, [60, 30, 10, 10, 5]);
    const h = r.int(0, 360 / step - 1) * step;
    if (mode === "name") {
      const hh = r.pick(Object.keys(HUE_NAMES).map(Number));
      return mc(r, { q: `In HSL colour, which colour has a hue of **${hh}°** (full saturation, 50% lightness)?`, correct: HUE_NAMES[hh], wrongs: Object.values(HUE_NAMES), n: nCh(level),
        hints: ["Red 0°, yellow 60°, green 120°, cyan 180°, blue 240°, magenta 300°."], steps: [`${hh}° is **${HUE_NAMES[hh]}**.`], visual: { type: "arts-swatch", colors: [hslHex(hh, 100, 50)], labels: [`${hh}°`] }, data: { mode, h: hh } });
    }
    const w = (x) => mod(x, 360);
    let q, ans, st;
    if (mode === "comp") { ans = w(h + 180); q = `What hue is the **complement** of **${h}°**?`; st = `${h} + 180 = ${h + 180}${h + 180 >= 360 ? `; − 360 = ${ans}` : ""}`; }
    else if (mode === "triad") { const k = r.chance(); const known = w(h + (k ? 120 : 240)); ans = w(h + (k ? 240 : 120)); q = `A triadic scheme uses **${h}°** and **${known}°**. What is the third hue?`; st = `Triads are 120° apart: ${h}, ${w(h + 120)}, ${w(h + 240)}`; }
    else if (mode === "analog") { const k = r.chance(); ans = w(h + (k ? 30 : -30)); q = `An analogous scheme is centred on **${h}°** with neighbours 30° away. One neighbour is **${w(h + (k ? -30 : 30))}°**. What is the other?`; st = `${h} ${k ? "+" : "−"} 30 = ${ans}`; }
    else if (mode === "split") { const k = r.chance(); ans = w(h + (k ? 210 : 150)); q = `A split-complementary scheme starts from **${h}°**. One partner is **${w(h + (k ? 150 : 210))}°**. What is the other partner?`; st = `Partners are h + 150 and h + 210: ${w(h + 150)} and ${w(h + 210)}`; }
    else { const all = [90, 180, 270]; const miss = r.pick(all); ans = w(h + miss); q = `A square (tetradic) scheme uses four hues 90° apart. Three of them are **${[0, ...all.filter((x) => x !== miss)].map((x) => w(h + x) + "°").join(", ")}**. What is the fourth?`; st = `The four hues are ${[0, 90, 180, 270].map((x) => w(h + x)).join(", ")}`; }
    return { q: q + " (Give an angle from 0° to 359°.)", a: { kind: "num", value: ans, unit: "°" }, unit: "°",
      hints: ["Work in degrees around a 360° circle.", "If the total is 360 or more, subtract 360; if it is negative, add 360."], steps: [`${st}.`, `Answer: **${ans}°**.`], data: { mode, h } };
  },
};

const CMP = [[9, ["M", "m"]], [10, ["M", "m"]], [11, ["P"]], [12, ["P"]], [13, ["M", "m"]], [14, ["M", "m"]]];
G["art.compoundInterval"] = {
  lesson: "A **compound interval** is larger than an octave. It is an octave plus a simple interval: subtract 7 from the number to find the simple interval, and the **quality stays the same**.\n\n" +
    "9th = octave + 2nd; 10th = octave + 3rd; 11th = octave + 4th; 12th = octave + 5th; 13th = octave + 6th.\n\n" +
    "So a major 10th is an octave plus a major 3rd (C4 up to E5), and a perfect 12th is an octave plus a perfect 5th (C4 up to G5).\n\n" +
    "In half steps: add 12 to the simple interval (major 3rd = 4, so major 10th = 16). Jazz chord names like C9, C11 and C13 use these extended intervals.",
  gen(r, level, p = {}) {
    const modes = p.build ? L(level, [["build"], ["build", "semis"], ["build", "semis"], ["build"], ["build", "semis"]]) : L(level, [["simple"], ["simple", "name"], ["simple", "name", "semis"], ["name", "semis"], ["simple", "name", "semis"]]);
    const mode = r.pick(modes);
    const [num, qs] = r.pick(CMP);
    const qual = level >= 5 && r.chance(0.3) ? (qs[0] === "P" ? r.pick(["A", "d"]) : r.pick(["A", "d"])) : r.pick(qs);
    const simple = num - 7;
    const n = nCh(level);
    if (mode === "simple") {
      const wr = [];
      for (const s of [2, 3, 4, 5, 6, 7]) for (const qq of isPerf(s) ? ["P", "A", "d"] : ["M", "m"]) wr.push([s, qq]);
      return mc(r, { q: `A **${ivName(num, qual)}** is an octave plus which simple interval?`, correct: [simple, qual], wrongs: wr.filter((x) => x[0] !== simple || x[1] !== qual).filter((x) => level >= 3 || x[0] !== simple), n, label: (x) => ivName(x[0], x[1]),
        hints: ["Subtract 7 from the interval number.", "The quality does not change."], steps: [`${num} − 7 = ${simple}.`, `So it is an octave plus a **${ivName(simple, qual)}**.`], data: { mode, num, qual } });
    }
    if (mode === "name") {
      const wr = [];
      for (const [nn, qq] of CMP) for (const x of qq) wr.push([nn, x]);
      wr.push([num + 1, qual === "P" ? "M" : qual], [num - 1, qual === "P" ? "M" : qual]);
      return mc(r, { q: `What is the name of an interval equal to **an octave plus a ${ivName(simple, qual)}**?`, correct: [num, qual], wrongs: wr.filter((x) => (x[0] !== num || x[1] !== qual) && !(isPerf(x[0]) && ["M", "m"].includes(x[1])) && !(!isPerf(x[0]) && x[1] === "P")), n, label: (x) => ivName(x[0], x[1]),
        hints: ["Add 7 to the simple interval number (not 8!).", "Keep the same quality."], steps: [`${simple} + 7 = ${num}.`, `It is a **${ivName(num, qual)}**.`], data: { mode, num, qual } });
    }
    if (mode === "semis") return { q: `How many half steps are in a **${ivName(num, qual)}**?`, a: { kind: "num", value: semisOf(num, qual) },
      hints: [`It is an octave (12 half steps) plus a ${ivName(simple, qual)}.`, `A ${ivName(simple, qual)} has ${semisOf(simple, qual)} half steps.`], steps: [`12 + ${semisOf(simple, qual)} = **${semisOf(num, qual)}** half steps.`], data: { mode, num, qual } };
    let root, ans;
    for (let t = 0; t < 100; t++) {
      root = r.pick(level <= 2 ? ROOTS_NAT.map((x) => ({ ...x, o: 3 })) : ROOTS_NAT.concat(ROOTS_ACC).map((x) => ({ ...x, o: 3 })));
      ans = upIv(root, num, semisOf(num, qual));
      if (Math.abs(ans.a) <= (level >= 5 ? 2 : 1)) break;
    }
    const wr = [{ ...ans, o: ans.o - 1 }, upIv(root, num, semisOf(num, qual) + (qs[0] === "P" ? 1 : qual === "M" ? -1 : 1)), upIv(root, num - 1, semisOf(num - 1, isPerf(num - 1) ? "P" : "M")), upIv(root, num + 1, semisOf(num + 1, isPerf(num + 1) ? "P" : "M")), { ...upIv(root, num, semisOf(num, qual) + 1), o: ans.o - 1 }];
    return mc(r, { q: `What note is a **${ivName(num, qual)}** above **${dn(root, true)}**?`, correct: ans, wrongs: wr.filter((x) => Math.abs(x.a) <= 2 && nm(x) !== nm(ans)), n, label: (x) => dn(x, true),
      hints: [`Go up an octave to ${dn({ ...root, o: root.o + 1 }, true)}, then up a ${ivName(simple, qual)}.`, `Count ${num} letter names including ${LETS[root.l]}.`], steps: [`${dn(root, true)} + octave = ${dn({ ...root, o: root.o + 1 }, true)}.`, `A ${ivName(simple, qual)} above that is **${dn(ans, true)}**.`], data: { mode: "build", num, qual, root: nm(root) } });
  },
};

const TRANS = { "B♭ clarinet": [2, "M", "a major 2nd"], "B♭ trumpet": [2, "M", "a major 2nd"], "B♭ tenor saxophone": [9, "M", "a major 9th"], "E♭ alto saxophone": [6, "M", "a major 6th"], "F French horn": [5, "P", "a perfect 5th"], "E♭ baritone saxophone": [13, "M", "a major 13th (an octave plus a major 6th)"] };
G["art.transposeInstr"] = {
  lesson: "Some instruments are **transposing instruments**: the note they read is not the note that sounds. Their name tells you what sounds when they read a written C.\n\n" +
    "**B♭ clarinet and B♭ trumpet**: written C sounds B♭, a **major 2nd lower**. **B♭ tenor sax**: a major 9th lower (an octave + major 2nd). **E♭ alto sax**: a **major 6th lower** (written C sounds E♭). **F horn**: a **perfect 5th lower** (written C sounds F). **E♭ baritone sax**: an octave + major 6th lower.\n\n" +
    "**Written → concert:** move *down* by the interval. **Concert → written:** move *up* by the interval. Keys move the same way: a band piece in concert B♭ major is written in C major for B♭ clarinet.\n\n" +
    "Always keep correct letter names: written E for B♭ trumpet sounds D (a major 2nd lower), and concert E♭ for alto sax is written C.",
  gen(r, level, p = {}) {
    const insts = p.all ? Object.keys(TRANS) : L(level, [["B♭ clarinet", "B♭ trumpet"], ["B♭ clarinet", "B♭ trumpet", "F French horn"], ["B♭ clarinet", "F French horn", "E♭ alto saxophone"], ["B♭ trumpet", "F French horn", "E♭ alto saxophone", "B♭ tenor saxophone"], Object.keys(TRANS).slice(0, 5)]);
    const inst = r.pick(insts);
    const [num, q, txt] = TRANS[inst];
    const modes = p.keys ? L(level, [["key"], ["key", "written"], ["key", "written"], ["key", "concert", "written"], ["key"]]) : L(level, [["concert"], ["concert"], ["concert", "written"], ["concert", "written"], ["concert", "written", "key"]]);
    const mode = r.pick(modes);
    const semis = semisOf(num, q);
    const n = nCh(level);
    if (mode === "key") {
      const shift = { 2: 2, 9: 2, 6: 3, 5: 1, 13: 3 }[num];
      let k = 0;
      for (let t = 0; t < 50; t++) { k = keyRange(r, L(level, [3, 4, 5, 5, 5])); if (Math.abs(k + shift) <= 6) break; }
      const concert = fromFifths(k), written = fromFifths(k + shift);
      const wr = [fromFifths(k - shift), concert, fromFifths(k + shift + 1), fromFifths(k + shift - 1), fromFifths(k + 2), fromFifths(k + 3), fromFifths(k + 1)];
      return mc(r, { q: `A band piece is in **concert ${dn(concert)} major**. In which major key is the **${inst}** part written?`, correct: written, wrongs: wr.filter((x) => pcOf(x) !== pcOf(written)), n, label: (x) => `${dn(x)} major`,
        hints: [`The ${inst} sounds ${txt} lower than written.`, `So its written key is ${txt.replace(/^an? /, "a ")} ABOVE the concert key.`], steps: [`${txt} above ${dn(concert)} is ${dn(written)}.`, `The part is written in **${dn(written)} major**.`], data: { mode, inst, k } });
    }
    const maxA = level <= 2 ? 0 : 1;
    let src, ans;
    for (let t = 0; t < 100; t++) {
      src = nt(r.int(0, 6), r.int(-maxA, maxA), 4);
      ans = mode === "concert" ? downIv(src, num, semis) : upIv(src, num, semis);
      if (Math.abs(ans.a) <= 1) break;
    }
    const other = mode === "concert" ? upIv(src, num, semis) : downIv(src, num, semis);
    const wr = [other, src, nt(ans.l, ans.a + 1), nt(ans.l, ans.a - 1), fromStep(stepOf(ans) + 1, midiOf(ans)), downIv(src, 2, 2), downIv(src, 5, 7), downIv(src, 6, 9)];
    const q2 = mode === "concert" ? `A **${inst}** player reads a written **${dn(src)}**. Which concert pitch sounds?` : `To make the concert pitch **${dn(src)}** sound, which note must the **${inst}** player read?`;
    return mc(r, { q: q2, correct: ans, wrongs: wr.filter((x) => Math.abs(x.a) <= 2 && pcOf(x) !== pcOf(ans)), n, label: (x) => dn(x),
      hints: [`The ${inst} sounds ${txt} lower than written.`, mode === "concert" ? "Written → concert: go DOWN by that interval." : "Concert → written: go UP by that interval."],
      steps: [`${txt} ${mode === "concert" ? "below" : "above"} ${dn(src)} is **${dn(ans)}**.`], data: { mode, inst, src: nm(src) } });
  },
};

const FIG3 = ["5/3 (root position)", "6", "6/4"], FIG7 = ["7", "6/5", "4/3", "4/2"];
const INV = ["root position", "first inversion", "second inversion", "third inversion"];
G["art.figured"] = {
  lesson: (p = {}) => "**Figured bass** numbers show which inversion a chord is in, by listing intervals above the bass note.\n\n" +
    "**Triads:** root position = **5/3** (usually left blank); first inversion (3rd in the bass) = **6** (short for 6/3); second inversion (5th in the bass) = **6/4**.\n\n" +
    (p.sevenths !== false ? "**Seventh chords:** root position = **7**; first inversion = **6/5**; second inversion = **4/3**; third inversion (7th in the bass) = **4/2** (sometimes just 2).\n\n" : "") +
    "Example: C E G with E in the bass (E G C) is C major in first inversion: **6**. G B D F with B in the bass is G7 in first inversion: **6/5**.\n\n" +
    "To identify: stack the notes in 3rds to find the root, then see which chord member is lowest.",
  gen(r, level, p = {}) {
    const sev = p.sevenths === true ? true : p.sevenths === "mix" ? r.chance() : false;
    const figs = sev ? FIG7 : FIG3;
    const modes = p.bass ? L(level, [["symbol"], ["symbol", "bass"], ["bass", "identify"], ["bass", "identify"], ["identify", "bass"]]) : L(level, [["symbol"], ["symbol", "meaning"], ["identify", "symbol"], ["identify", "meaning"], ["identify"]]);
    const mode = r.pick(modes);
    const inv = r.int(0, figs.length - 1);
    const n = Math.min(nCh(level), figs.length + (sev ? 0 : 1));
    if (mode === "symbol") {
      const wr = sev ? FIG7.filter((_, i) => i !== inv).concat(["6", "6/4"]) : FIG3.filter((_, i) => i !== inv).concat(["6/5", "4/3"]);
      return mc(r, { q: `Which figured-bass symbol shows a **${sev ? "seventh chord" : "triad"} in ${INV[inv]}**?`, correct: figs[inv], wrongs: wr, n,
        hints: [sev ? "Seventh chords: 7, 6/5, 4/3, 4/2." : "Triads: 5/3, 6, 6/4.", "The numbers are intervals above the bass note."], steps: [`${cap(INV[inv])} of a ${sev ? "seventh chord" : "triad"} is **${figs[inv]}**.`], data: { mode, sev, inv } });
    }
    if (mode === "meaning") {
      const all = [...FIG3.map((f, i) => [f, `a triad in ${INV[i]}`]), ...FIG7.map((f, i) => [f, `a seventh chord in ${INV[i]}`])];
      const c = all.find((x) => x[0] === figs[inv]);
      return mc(r, { q: `What does the figure **${figs[inv]}** under a bass note tell you?`, correct: c[1], wrongs: all.filter((x) => x !== c).map((x) => x[1]), n,
        hints: ["6 alone and 6/4 are triad figures; 7, 6/5, 4/3 and 4/2 belong to seventh chords."], steps: [`${figs[inv]} means **${c[1]}**.`], data: { mode, sev, inv } });
    }
    let root, qual, notes;
    for (let t = 0; t < 100; t++) {
      root = r.pick(level <= 3 ? ROOTS_NAT : ROOTS_NAT.concat(ROOTS_ACC));
      qual = sev ? r.pick(level <= 3 ? ["dominant 7th"] : Object.keys(SEV)) : r.pick(level <= 3 ? ["major", "minor"] : Object.keys(TRI));
      notes = chordNotes({ ...root, o: 3 }, sev ? SEV[qual] : TRI[qual]);
      if (notes.every((x) => Math.abs(x.a) <= 1)) break;
    }
    const name = `${dn(root)} ${qual}${sev ? "" : ""}`;
    if (mode === "bass") {
      const bassN = notes[inv];
      return mc(r, { q: `A **${name}** chord is written with the figure **${figs[inv]}**. Which note is in the bass?`, correct: bassN, wrongs: notes.filter((_, i) => i !== inv).concat([nt(bassN.l, bassN.a + 1, bassN.o)]), n: Math.min(n, notes.length + 1), label: (x) => dn(x),
        hints: [`${figs[inv]} means ${INV[inv]}.`, `Chord tones: ${notes.map((x) => dn(x)).join(" – ")}.`], steps: [`${cap(INV[inv])}: the ${["root", "3rd", "5th", "7th"][inv]} is in the bass.`, `That is **${dn(bassN)}**.`], data: { mode, sev, inv, root: nm(root), qual } });
    }
    const voiced = notes.slice(inv).concat(notes.slice(0, inv).map((x) => ({ ...x, o: x.o + 1 })));
    const wr = sev ? FIG7.filter((_, i) => i !== inv).concat(["6", "6/4"]) : FIG3.filter((_, i) => i !== inv).concat(["6/5", "4/3"]);
    return mc(r, { q: `The notes of this chord, from the bass up, are **${voiced.map((x) => dn(x)).join(" – ")}**. Which figured-bass symbol describes it?`, correct: figs[inv], wrongs: wr, n,
      visual: { type: "arts-staff", clef: "bass", notes: [voiced.map(nm)] },
      hints: ["Rearrange the notes into stacked 3rds to find the root.", "Then ask: is the root, 3rd, 5th or 7th in the bass?"],
      steps: [`In 3rds: ${notes.map((x) => dn(x)).join(" – ")} = ${name}.`, `The bass ${dn(voiced[0])} is the ${["root", "3rd", "5th", "7th"][inv]}: ${INV[inv]}, figure **${figs[inv]}**.`], data: { mode: "identify", sev, inv, notes: voiced.map(nm) } });
  },
};

const SCALE_TYPES = { "major": [2, 2, 1, 2, 2, 2, 1], "natural minor": [2, 1, 2, 2, 1, 2, 2], "harmonic minor": [2, 1, 2, 2, 1, 3, 1], "melodic minor (ascending)": [2, 1, 2, 2, 2, 2, 1],
  "major pentatonic": [2, 2, 3, 2, 3], "minor pentatonic": [3, 2, 2, 3, 2], "whole-tone": [2, 2, 2, 2, 2, 2] };
function spellType(tonic, type) {
  const pat = SCALE_TYPES[type];
  if (pat.length === 7 || pat.length === 6) {
    // 7-note (and the 6-note whole-tone scale) use consecutive letters
    const out = [tonic]; let semis = 0;
    for (let i = 0; i < pat.length - 1; i++) { semis += pat[i]; out.push(upIv(tonic, i + 2, semis)); }
    return out;
  }
  const parent = scaleOf(tonic, type === "major pentatonic" ? MAJ : NMIN);
  return (type === "major pentatonic" ? [0, 1, 2, 4, 5] : [0, 2, 3, 4, 6]).map((d) => parent[d]);
}
G["art.scaleId"] = {
  lesson: (p = {}) => "Scales are identified by their pattern of whole steps (W = 2 half steps) and half steps (H = 1):\n\n" +
    "**Major**: W W H W W W H. **Natural minor**: W H W W H W W. **Harmonic minor**: W H W W H (W+H) H: note the 3-half-step gap between 6 and 7. **Melodic minor (ascending)**: W H W W W W H: like major but with a minor 3rd.\n\n" +
    "**Major pentatonic** (1 2 3 5 6) and **minor pentatonic** (1 ♭3 4 5 ♭7) have five notes and no half steps." +
    (p.all ? " **Whole-tone**: six notes, every step a whole step (C D E F♯ G♯ A♯)." : "") +
    "\n\nQuick checks: Is the 3rd major (4 half steps) or minor (3)? Is the 6th raised? Is there a half step between 7 and 8?",
  gen(r, level, p = {}) {
    const types = Object.keys(SCALE_TYPES).filter((t) => t !== "whole-tone" || p.all);
    const pool = L(level, [types.slice(0, 2), types.slice(0, 3), types.slice(0, 4), types.slice(0, 6), types]);
    const type = r.pick(pool);
    let tonic, notes;
    for (let t = 0; t < 100; t++) {
      const k = keyRange(r, L(level, [2, 3, 4, 5, 5]));
      tonic = fromFifths(type.includes("minor") ? k + 3 : k);
      notes = spellType(tonic, type);
      if (notes.every((x) => Math.abs(x.a) <= 1)) break;
    }
    const all = notes.concat([{ ...tonic, o: tonic.o + 1 }]);
    return mc(r, { q: `What kind of scale is this? **${all.map((x) => dn(x)).join(" ")}**`, correct: type, wrongs: types.filter((t) => t !== type), n: nCh(level),
      visual: { type: "arts-staff", clef: "treble", notes: all.map(nm) },
      hints: ["Count the notes first: 5 notes (pentatonic), 6 (whole-tone) or 7?", "Then measure each step in half steps and compare with the patterns."],
      steps: [`Steps in half steps: ${all.slice(1).map((x, i) => midiOf(x) - midiOf(all[i])).join(", ")}.`, `That is the pattern of the **${type}** scale on ${dn(tonic)}.`], data: { notes: all.map(nm), type } });
  },
};

export const GENERATORS = G;

/* ============================================================== SKILLS */
const GS = { prek: "PK", k: "K", 9: "HSI", 10: "HSI", 11: "HSII", 12: "HSIII" };
const S = (id, name, grade, category, topic, gen, params = {}, code, extra = {}) => {
  const s = { id, name, grade, category, topic, gen, params, ...extra };
  if (code && grade !== "college") s.std = code + "." + (GS[grade] || grade);
  return s;
};
const V = (grade, from, to) => S(`art-${grade === "prek" ? "pk" : grade === "college" ? "c" : grade}-vocab`, "Art & music vocabulary", grade, "visual", "Vocabulary", "art.vocab", { from, to }, "VA:Re7.2", { keywords: ["vocabulary", "glossary", "words"] });
const F = (id, name, grade, category, topic, bank, code, extra = {}) => S(id, name, grade, category, topic, "art.facts", { bank, ...extra }, code);

export const SKILLS = [
  /* ---------- Pre-K ---------- */
  S("art-pk-count-beats", "Count the beats", "prek", "rhythm", "Steady beat", "art.countBeats", { max: 5 }, "MU:Pr4.2"),
  S("art-pk-odd-color", "Which colour is different?", "prek", "color", "Colour names", "art.oddColor", {}, "VA:Re7.1"),
  S("art-pk-sound-pattern", "Sound patterns", "prek", "rhythm", "Patterns", "art.soundPattern", {}, "MU:Cr1.1"),
  S("art-pk-rainbow", "Rainbow colours", "prek", "color", "Colour names", "art.rainbow", { young: true }, "VA:Re7.1"),
  S("art-pk-shape-name", "Name the shape", "prek", "visual", "Shapes", "art.shapeName", {}, "VA:Cr2.1"),
  F("art-pk-body-music", "Music with my body", "prek", "instruments", "Body percussion", "bodyMusic", "MU:Pr4.2"),
  F("art-pk-feelings", "Faces and feelings", "prek", "drama", "Acting", "feelings", "TH:Re7.1"),
  V("prek", "prek", "k"),

  /* ---------- Kindergarten ---------- */
  S("art-k-count-beats", "Count the beats to 10", "k", "rhythm", "Steady beat", "art.countBeats", { max: 10 }, "MU:Pr4.2"),
  S("art-k-odd-color", "Colour odd one out", "k", "color", "Colour names", "art.oddColor", { set: "plus" }, "VA:Re7.1"),
  S("art-k-sound-pattern", "Longer sound patterns", "k", "rhythm", "Patterns", "art.soundPattern", { boost: 1 }, "MU:Cr1.1"),
  S("art-k-rainbow", "Rainbow order", "k", "color", "Colour wheel", "art.rainbow", {}, "VA:Re7.1"),
  S("art-k-shapes", "Shapes and sides", "k", "visual", "Shapes", "art.shapeName", { set: "k" }, "VA:Cr2.1"),
  S("art-k-long-short", "Long and short sounds", "k", "rhythm", "Duration", "art.longShort", {}, "MU:Re7.2"),
  F("art-k-artist-jobs", "Who makes the art?", "k", "visual", "Artists", "artistJobs", "VA:Cn11.1"),
  V("k", "prek", "k"),

  /* ---------- Grade 1 ---------- */
  S("art-1-word-rhythm", "Clap the syllables", "1", "rhythm", "Word rhythms", "art.wordRhythm", {}, "MU:Pr4.2"),
  S("art-1-ta-titi", "Ta and ti-ti", "1", "rhythm", "Rhythm syllables", "art.syllableRhythm", { set: "basic" }, "MU:Pr4.2"),
  S("art-1-light-dark", "Light and dark colours", "1", "color", "Value", "art.lightDark", {}, "VA:Cr1.2"),
  S("art-1-higher-note", "Which note is higher?", "1", "reading", "Pitch", "art.higherNote", {}, "MU:Pr4.2"),
  S("art-1-shape-count", "Count the shapes", "1", "visual", "Shapes", "art.shapeCount", {}, "VA:Re7.1"),
  S("art-1-border-pattern", "Patterns in art", "1", "visual", "Patterns", "art.soundPattern", { visual: true, boost: 2 }, "VA:Cr1.1"),
  F("art-1-music-moods", "Music and moods", "1", "history", "Listening", "musicMoods", "MU:Re8.1"),
  V("1", "k", "1"),

  /* ---------- Grade 2 ---------- */
  S("art-2-ta-titi-rest", "Ta, ti-ti, ta-a and rests", "2", "rhythm", "Rhythm syllables", "art.syllableRhythm", { set: "full" }, "MU:Pr4.2"),
  S("art-2-contour", "Melody up, down or same", "2", "reading", "Melody", "art.melodicMotion", { mode: "contour" }, "MU:Pr4.2"),
  S("art-2-shape-color-count", "Count by shape and colour", "2", "visual", "Shapes", "art.shapeCount", { color: true }, "VA:Re7.1"),
  S("art-2-eight-counts", "Dance eight-counts", "2", "drama", "Dance", "art.danceCounts", {}, "DA:Cr2.1"),
  S("art-2-measures", "How many measures?", "2", "rhythm", "Measures", "art.barlines", { set: "basic" }, "MU:Pr4.2"),
  F("art-2-world-instruments", "Instruments around the world", "2", "instruments", "World instruments", "worldInstruments", "MU:Cn11.0", { maxLv: 1 }),
  F("art-2-materials", "Art materials and tools", "2", "visual", "Media and techniques", "materials", "VA:Cr2.2"),
  V("2", "1", "2"),

  /* ---------- Grade 3 ---------- */
  S("art-3-stage-areas", "Stage areas", "3", "drama", "Theatre", "art.stageGrid", { mode: "name" }, "TH:Pr5.1"),
  S("art-3-count-eighths", "Counting 1 & 2 &", "3", "rhythm", "Counting rhythms", "art.countRhythm", { set: "eighths" }, "MU:Pr4.2"),
  S("art-3-barlines", "Bar lines with eighth notes", "3", "rhythm", "Measures", "art.barlines", { set: "eighths" }, "MU:Pr4.2"),
  S("art-3-step-skip", "Steps, skips and leaps", "3", "reading", "Melody", "art.melodicMotion", { mode: "stepSkip" }, "MU:Pr4.2"),
  S("art-3-dance-timing", "Eight-counts and timing", "3", "drama", "Dance", "art.danceCounts", { adv: true }, "DA:Cr2.1"),
  S("art-3-paint-ratio", "Paint mixing recipes", "3", "color", "Mixing colours", "art.paintRatio", { tier: 1 }, "VA:Cr1.2"),
  F("art-3-symbols", "Music symbols", "3", "reading", "Musical symbols", "musicSymbols", "MU:Pr4.2"),
  V("3", "2", "3"),

  /* ---------- Grade 4 ---------- */
  S("art-4-stage-moves", "Moving on stage", "4", "drama", "Theatre", "art.stageGrid", { mode: "move" }, "TH:Pr5.1"),
  S("art-4-radial", "Radial symmetry and angles", "4", "visual", "Symmetry", "art.radial", {}, "VA:Cr2.1"),
  S("art-4-count-sixteenths", "Counting 1 e & a", "4", "rhythm", "Counting rhythms", "art.countRhythm", { set: "sixteenths" }, "MU:Pr4.2"),
  S("art-4-bpm-beats", "Beats per minute", "4", "rhythm", "Tempo", "art.tempoMath", { modes: ["beats"] }, "MU:Pr4.2"),
  S("art-4-paint-share", "Sharing paint by ratio", "4", "color", "Mixing colours", "art.paintRatio", { tier: 2 }, "VA:Cr1.2"),
  F("art-4-dance-elements", "Elements of dance", "4", "drama", "Dance", "danceElements", "DA:Cr1.1"),
  F("art-4-world-instruments", "World instruments", "4", "instruments", "World instruments", "worldInstruments", "MU:Cn11.0"),
  V("4", "3", "4"),

  /* ---------- Grade 5 ---------- */
  S("art-5-enharmonic", "Enharmonic notes", "5", "reading", "Piano keyboard", "art.enharmonic", {}, "MU:Pr4.2"),
  S("art-5-seconds-per-beat", "Seconds per beat", "5", "rhythm", "Tempo", "art.tempoMath", { modes: ["secPerBeat"] }, "MU:Pr4.2"),
  S("art-5-bass-octave", "Bass clef notes and octaves", "5", "reading", "Bass clef", "art.staffNote", { clef: "bass", mode: "octave" }, "MU:Pr4.2"),
  S("art-5-grid-method", "Copying with a grid", "5", "visual", "Proportion", "art.gridMethod", {}, "VA:Cr2.1"),
  S("art-5-solfege", "Solfège: do re mi", "5", "theory", "Scales", "art.scaleDegree", { mode: "solfege" }, "MU:Pr4.2"),
  S("art-5-dotted-measures", "Bar lines with dotted notes", "5", "rhythm", "Measures", "art.barlines", { set: "dotted" }, "MU:Pr4.2"),
  F("art-5-architecture", "Architecture basics", "5", "visual", "Architecture", "architecture", "VA:Cn11.1", { maxLv: 2 }),
  V("5", "4", "5"),

  /* ---------- Grade 6 ---------- */
  S("art-6-degree-names", "Scale degree names", "6", "theory", "Scales", "art.scaleDegree", { mode: "name" }, "MU:Pr4.2"),
  S("art-6-major-pentatonic", "Major pentatonic scales", "6", "theory", "Scales", "art.pentatonic", { type: "major" }, "MU:Cr1.1"),
  S("art-6-bass-ledger", "Bass clef ledger lines", "6", "reading", "Bass clef", "art.staffNote", { clef: "bass", mode: "ledger" }, "MU:Pr4.2"),
  S("art-6-song-length", "How long is the song?", "6", "rhythm", "Tempo", "art.tempoMath", { modes: ["length"] }, "MU:Pr4.2"),
  S("art-6-print-sizes", "Print sizes and enlargements", "6", "visual", "Proportion", "art.aspect", { modes: ["scale", "same"] }, "MA:Cr2.1"),
  F("art-6-photography", "Photography basics", "6", "visual", "Photography", "photography", "MA:Cr2.1", { maxLv: 2 }),
  F("art-6-theatre-roles", "Who's who in the theatre", "6", "drama", "Theatre", "theatreRoles", "TH:Cr1.1"),
  V("6", "5", "6"),

  /* ---------- Grade 7 ---------- */
  S("art-7-keysig-list", "Sharps and flats in major keys", "7", "theory", "Key signatures", "art.keyAcc", { mode: "list" }, "MU:Pr4.2"),
  S("art-7-compound-measures", "Measures in 6/8, 9/8 and 12/8", "7", "rhythm", "Metre", "art.barlines", { set: "compound" }, "MU:Pr4.2"),
  S("art-7-minor-pentatonic", "Minor pentatonic scales", "7", "theory", "Scales", "art.pentatonic", { type: "minor" }, "MU:Cr1.1"),
  S("art-7-ppi", "Pixels and print size", "7", "visual", "Digital art", "art.aspect", { modes: ["dpi"] }, "MA:Cr2.1"),
  F("art-7-artist-nations", "Where were the artists from?", "7", "visual", "Art history", "artistNation", "VA:Cn11.1"),
  F("art-7-jazz", "Jazz greats", "7", "history", "Music history", "jazz", "MU:Cn11.0"),
  F("art-7-classify", "Classifying instruments by sound source", "7", "instruments", "Instrument families", "hornbostel", "MU:Re7.2", { maxLv: 2 }),
  V("7", "6", "7"),

  /* ---------- Grade 8 ---------- */
  S("art-8-minor-keys", "Name the minor key", "8", "theory", "Key signatures", "art.keyAcc", { mode: "minorName" }, "MU:Pr4.2"),
  S("art-8-in-key", "Notes in a key", "8", "theory", "Key signatures", "art.keyAcc", { mode: "inKey" }, "MU:Pr4.2"),
  S("art-8-chord-tones", "Find the 3rd and 5th", "8", "theory", "Chords", "art.chordTones", {}, "MU:Pr4.2"),
  S("art-8-find-bpm", "Find the tempo", "8", "rhythm", "Tempo", "art.tempoMath", { modes: ["bpm", "secPerBeat"] }, "MU:Pr4.2"),
  S("art-8-paint-percent", "Three-colour mixes and percents", "8", "color", "Mixing colours", "art.paintRatio", { tier: 3 }, "VA:Cr1.2"),
  F("art-8-architecture", "Architectural styles", "8", "visual", "Architecture", "architecture", "VA:Cn11.1", { minLv: 2 }),
  F("art-8-print-sculpt", "Printmaking and sculpture processes", "8", "visual", "Media and techniques", "printSculpt", "VA:Cr2.1"),
  V("8", "7", "8"),

  /* ---------- Grade 9 ---------- */
  S("art-9-harmonics", "Harmonics and overtones", "9", "theory", "Sound and pitch", "art.harmonics", { modes: ["harmonic", "which"] }, "MU:Cn11.0"),
  S("art-9-sight-size", "Perspective size maths", "9", "visual", "Perspective", "art.sightSize", { modes: ["size"] }, "VA:Cr2.1"),
  S("art-9-all-triads", "Chord tones of all triads", "9", "theory", "Chords", "art.chordTones", {}, "MU:Pr4.2", { }),
  S("art-9-stops", "Exposure stops", "9", "visual", "Photography", "art.exposure", { modes: ["stops", "light"] }, "MA:Cr2.1"),
  S("art-9-minor-keysig", "Sharps and flats in minor keys", "9", "theory", "Key signatures", "art.keyAcc", { mode: "listMinor" }, "MU:Pr4.2"),
  F("art-9-landmarks", "Famous buildings and architects", "9", "visual", "Architecture", "landmarks", "VA:Cn11.1"),
  F("art-9-photo-adv", "Camera settings and light", "9", "visual", "Photography", "photography", "MA:Cr2.1", { minLv: 2 }),
  V("9", "8", "9"),

  /* ---------- Grade 10 ---------- */
  S("art-10-hue-math", "Hue angles and colour schemes", "10", "color", "Digital colour", "art.hueMath", {}, "MA:Cr2.1"),
  S("art-10-compound", "Compound intervals", "10", "theory", "Intervals", "art.compoundInterval", {}, "MU:Pr4.2"),
  S("art-10-equiv-exposure", "Equivalent exposures", "10", "visual", "Photography", "art.exposure", { modes: ["equiv"] }, "MA:Cr2.1"),
  S("art-10-wavelength", "Wavelength of a note", "10", "reading", "Sound and pitch", "art.harmonics", { modes: ["wavelength"] }, "MU:Cn11.0"),
  S("art-10-seventh-tones", "Spell seventh-chord tones", "10", "theory", "Chords", "art.chordTones", { sevenths: true }, "MU:Pr4.2"),
  S("art-10-minor-degrees", "Scale degrees in minor keys", "10", "theory", "Scales", "art.scaleDegree", { mode: "name", minor: true }, "MU:Pr4.2"),
  S("art-10-aspect", "Simplify aspect ratios", "10", "drama", "Film", "art.aspect", { modes: ["ratio"] }, "MA:Pr5.1"),
  V("10", "9", "10"),

  /* ---------- Grade 11 ---------- */
  S("art-11-transposing", "Transposing instruments", "11", "instruments", "Transposition", "art.transposeInstr", {}, "MU:Pr4.2"),
  S("art-11-figured", "Figured bass for triads", "11", "theory", "Harmony", "art.figured", { sevenths: false }, "MU:Pr4.2"),
  S("art-11-beats", "Beats and tuning", "11", "reading", "Sound and pitch", "art.harmonics", { modes: ["beats"] }, "MU:Cn11.0"),
  S("art-11-iso", "Aperture, shutter and ISO", "11", "visual", "Photography", "art.exposure", { modes: ["iso", "equiv"] }, "MA:Cr2.1"),
  S("art-11-leading-tone", "Leading tones in harmonic minor", "11", "theory", "Scales", "art.keyAcc", { mode: "leading" }, "MU:Pr4.2"),
  S("art-11-hue-schemes", "Split and square schemes in degrees", "11", "color", "Digital colour", "art.hueMath", { adv: true }, "MA:Cr2.1"),
  F("art-11-organology", "Idiophones, chordophones and more", "11", "instruments", "Instrument families", "hornbostel", "MU:Re7.2", { minLv: 2 }),
  V("11", "10", "11"),

  /* ---------- Grade 12 ---------- */
  S("art-12-transposed-keys", "Transposed key signatures", "12", "instruments", "Transposition", "art.transposeInstr", { keys: true }, "MU:Pr4.2"),
  S("art-12-figured-sevenths", "Figured bass for seventh chords", "12", "theory", "Harmony", "art.figured", { sevenths: true }, "MU:Pr4.2"),
  S("art-12-build-compound", "Build compound intervals", "12", "theory", "Intervals", "art.compoundInterval", { build: true }, "MU:Pr4.2"),
  S("art-12-sight-distance", "Perspective distance maths", "12", "visual", "Perspective", "art.sightSize", { modes: ["size", "distance"] }, "VA:Cr2.1"),
  S("art-12-scale-id", "Identify the scale type", "12", "theory", "Scales", "art.scaleId", {}, "MU:Re7.2"),
  S("art-12-delay", "Delay times in milliseconds", "12", "rhythm", "Tempo", "art.tempoMath", { modes: ["ms"] }, "MA:Cr2.1"),
  S("art-12-series", "The harmonic series", "12", "theory", "Sound and pitch", "art.harmonics", { modes: ["series"] }, "MU:Cn11.0"),
  V("12", "11", "12"),

  /* ---------- College ---------- */
  S("art-c-transposing", "Transposing instruments (full)", "college", "instruments", "Transposition", "art.transposeInstr", { all: true }),
  S("art-c-figured", "Figured bass analysis", "college", "theory", "Harmony", "art.figured", { sevenths: "mix", bass: true }),
  S("art-c-scale-id", "Scale identification incl. whole-tone", "college", "theory", "Scales", "art.scaleId", { all: true }),
  S("art-c-acoustics", "Harmonics, beats and wavelength", "college", "reading", "Acoustics", "art.harmonics", { modes: ["series", "beats", "wavelength"] }),
  S("art-c-exposure", "Exposure calculations", "college", "visual", "Photography", "art.exposure", { modes: ["iso", "light"] }),
  S("art-c-delay", "Delay times with triplets", "college", "rhythm", "Tempo", "art.tempoMath", { modes: ["ms"], triplets: true }),
  S("art-c-extended", "Extended-chord intervals", "college", "theory", "Intervals", "art.compoundInterval", { build: true }),
  V("college", "12", "college"),
];
