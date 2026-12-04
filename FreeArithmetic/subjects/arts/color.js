// Art & music: colour, design, proportion and film-maths generators (prefix "art.").
// Colour relationships are computed on a 12-step RYB artist's colour wheel:
//   0 red, 2 orange, 4 yellow, 6 green, 8 blue, 10 violet (even = primary/secondary), odd = tertiary.
import { L, cap, mc, orderQ, nCh, mod, fmt, roundTo } from "./lib.js";

export const WHEEL = ["red", "red-orange", "orange", "yellow-orange", "yellow", "yellow-green", "green", "blue-green", "blue", "blue-violet", "violet", "red-violet"];
export const WHEEL_HEX = ["#e53935", "#f4511e", "#fb8c00", "#ffb300", "#fdd835", "#9ccc65", "#43a047", "#00897b", "#1e88e5", "#5e35b1", "#8e24aa", "#c2185b"];
const young = (i) => (i === 10 ? "purple" : WHEEL[i]);
const wname = (i, lvl) => (lvl === "young" ? young(i) : i === 10 ? "violet (purple)" : WHEEL[i]);
const kind = (i) => (i % 4 === 0 ? "primary" : i % 2 === 0 ? "secondary" : "tertiary");
// Mix two wheel colours: the midpoint along the shorter arc.
export function mixIdx(i, j) {
  const d = mod(j - i, 12);
  return d <= 6 ? mod(i + d / 2, 12) : mod(j + (12 - d) / 2, 12);
}
const swatch = (colors, labels) => ({ type: "arts-swatch", colors, ...(labels ? { labels } : {}) });
const wheelVis = (highlight, extra = {}) => ({ type: "arts-wheel", highlight, ...extra });

const G = {};

/* ------------------------------------------------------------ colour names (Pre-K) */
const BASIC = [["red", "#e53935"], ["blue", "#1e88e5"], ["yellow", "#fdd835"], ["green", "#43a047"], ["orange", "#fb8c00"], ["purple", "#8e24aa"]];
const MORE = [["pink", "#f48fb1"], ["brown", "#8d6e63"], ["black", "#111111"], ["white", "#ffffff"], ["grey", "#9e9e9e"]];
const EXTRA = [["light blue", "#81d4fa"], ["dark green", "#1b5e20"], ["gold", "#d4a017"], ["turquoise", "#26c6da"], ["maroon", "#7b1f2a"]];
const OBJECTS = [
  ["🍌", "banana", "yellow"], ["🍓", "strawberry", "red"], ["🐸", "frog", "green"], ["🥕", "carrot", "orange"], ["🍇", "bunch of grapes", "purple"],
  ["🌽", "ear of corn", "yellow"], ["🍅", "tomato", "red"], ["🥦", "broccoli", "green"], ["🍊", "orange (the fruit)", "orange"], ["🍆", "aubergine (eggplant)", "purple"],
  ["🐷", "pig", "pink"], ["🐻", "bear", "brown"], ["🐧", "penguin's back", "black"], ["⛄", "snowman", "white"], ["🐘", "elephant", "grey"],
  ["🌳", "tree's leaves", "green"], ["☀️", "sun in a drawing", "yellow"], ["🍒", "cherries", "red"], ["🌊", "sea", "blue"], ["🫐", "blueberries", "blue"],
];
G["art.colorName"] = {
  lesson: "Colours are everywhere! The first colours to learn are **red, orange, yellow, green, blue and purple**, the colours of the rainbow.\n\n" +
    "We also see **pink, brown, black, white and grey** every day.\n\n" +
    "Look closely and say the colour's name out loud. A strawberry is red. A frog is green. The sky on a sunny day is blue.",
  gen(r, level, p = {}) {
    const pal = L(level, [BASIC.slice(0, 4), BASIC, BASIC.concat(MORE.slice(0, 2)), BASIC.concat(MORE), BASIC.concat(MORE, EXTRA)]);
    if (p.mode === "object") {
      const names = new Set(pal.map((c) => c[0]));
      const pool = OBJECTS.filter((o) => names.has(o[2]));
      const [emo, thing, col] = r.pick(pool.length >= 3 ? pool : OBJECTS.slice(0, 5));
      const allNames = [...new Set(BASIC.concat(MORE).map((c) => c[0]))];
      return mc(r, { q: `[[img:${emo}]] What colour is a **${thing}**, usually?`, correct: col, wrongs: allNames, n: L(level, [2, 3, 3, 4, 4]),
        hints: ["Picture it in your mind.", `Think of where you have seen a ${thing}.`], steps: [`A ${thing} is usually **${col}**.`], data: { thing, color: col, mode: "object" } });
    }
    const [name, hex] = r.pick(pal);
    return mc(r, { q: "What colour is this?", correct: name, wrongs: pal.map((c) => c[0]), n: L(level, [2, 3, 3, 4, 4]), visual: swatch([hex]),
      hints: ["Look at the colour carefully.", "Think of something you know that has this colour."], steps: [`This colour is **${name}**.`], data: { name, hex, mode: "name" } });
  },
};

/* ------------------------------------------------------------ mixing paint */
G["art.mixing"] = {
  lesson: (p = {}) => (p.mode === "tertiary"
    ? "**Tertiary colours** are made by mixing a primary colour with the secondary colour next to it on the colour wheel.\n\nThere are six: red-orange, yellow-orange, yellow-green, blue-green, blue-violet and red-violet. The primary colour's name comes first.\n\nExample: yellow + green = yellow-green, a fresh spring-leaf colour."
    : "On the traditional artist's colour wheel used for paint (the **RYB** wheel), the three **primary colours** are **red, yellow and blue**. You cannot mix any of them from the other two.\n\n" +
      "(Light on a screen uses different primaries: red, green and blue. Printer inks use cyan, magenta and yellow.)\n\n" +
      "Mixing two primaries makes a **secondary colour**:\n**red + yellow = orange**\n**yellow + blue = green**\n**blue + red = purple (violet)**\n\n" +
      "On the colour wheel, each secondary colour sits halfway between the two primaries that make it."),
  gen(r, level, p = {}) {
    const mode = p.mode || "primary";
    const ylv = mode === "primary" || mode === "secondary" ? "young" : "full";
    const N = (i) => wname(i, ylv);
    let a, b;
    if (mode === "tertiary") { const prim = r.pick([0, 4, 8]); const sec = mod(prim + r.pick([2, -2]), 12); [a, b] = r.shuffle([prim, sec]); }
    else { [a, b] = r.sample([0, 4, 8], 2); }
    const res = mixIdx(a, b);
    const reverse = (mode === "secondary" && level >= 2 && r.chance(0.6)) || (mode !== "primary" && level >= 4 && r.chance(0.5)) || (mode === "primary" && level >= 4 && r.chance(0.4));
    const data = { a, b, res, mode };
    if (reverse) {
      const pairs = [];
      const cands = mode === "tertiary" ? [0, 2, 4, 6, 8, 10] : [0, 4, 8, 2, 6, 10];
      for (const x of cands) for (const y of cands) if (x < y && mixIdx(x, y) !== res && Math.abs(x - y) !== 6) pairs.push([x, y]);
      const lab = (pr) => `${N(pr[0])} + ${N(pr[1])}`;
      const sorted = [Math.min(a, b), Math.max(a, b)];
      return mc(r, { q: `Which two paint colours mix to make **${N(res)}**?`, correct: sorted, wrongs: pairs, n: nCh(level), label: lab, visual: swatch([WHEEL_HEX[res]]),
        hints: [mode === "tertiary" ? "A tertiary colour's name tells you the primary colour in it." : "Only the primary colours red, yellow and blue are needed for secondary colours.", "On the colour wheel, the mixed colour sits halfway between the two colours that make it."],
        steps: [`${cap(N(sorted[0]))} and ${N(sorted[1])} sit on either side of ${N(res)} on the colour wheel.`, `So **${lab(sorted)} = ${N(res)}**.`], data: { ...data, reverse: true } });
    }
    const pool = mode === "tertiary" ? [1, 3, 5, 7, 9, 11, 2, 6, 10] : [2, 6, 10, 0, 4, 8, 1, 7];
    return mc(r, { q: `${mode === "primary" ? "[[img:🎨]] " : ""}What colour do you get when you mix **${N(a)}** and **${N(b)}** paint?`, correct: res, wrongs: pool, n: nCh(level), label: N,
      visual: swatch([WHEEL_HEX[a], WHEEL_HEX[b]]),
      hints: [mode === "tertiary" ? "Mixing a primary with its neighbouring secondary gives a colour between them." : "Red + yellow, yellow + blue and blue + red each make a secondary colour.", "Find the colour halfway between them on the colour wheel."],
      steps: [`On the colour wheel, ${N(res)} sits between ${N(a)} and ${N(b)}.`, `So ${N(a)} + ${N(b)} = **${N(res)}**.`], data: { ...data, reverse: false } });
  },
};

/* ------------------------------------------------------------ colour wheel */
G["art.colorWheel"] = {
  lesson: (p = {}) => (p.mode === "warmcool"
    ? "Colours can feel **warm** or **cool**.\n\n**Warm colours** are reds, oranges and yellows: they remind us of fire and sunshine and seem to jump forward in a picture.\n\n**Cool colours** are greens, blues and violets: they remind us of water, grass and shadows and seem calm and far away.\n\nOn the colour wheel the warm colours fill one half and the cool colours fill the other."
    : "The **colour wheel** arranges colours in a circle in rainbow order: red, red-orange, orange, yellow-orange, yellow, yellow-green, green, blue-green, blue, blue-violet, violet, red-violet, and back to red.\n\n" +
      "On this traditional artist's (RYB) wheel, the **primary** colours (red, yellow, blue) are evenly spaced, a third of the way round from each other. **Secondary** colours (orange, green, violet) sit halfway between two primaries. **Tertiary** colours fill the gaps and have two-part names such as blue-green.\n\n" +
      "Every tertiary name starts with its primary colour: red-orange, not orange-red."),
  gen(r, level, p = {}) {
    const mode = p.mode || "classify";
    if (mode === "warmcool") {
      const pool = L(level, [[0, 2, 4, 6, 8, 10], [0, 2, 4, 6, 8, 10], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10], [1, 3, 7, 9, 2, 6]]);
      if (level >= 3 && r.chance(0.4)) {
        const warmAsk = r.chance();
        const warm = [0, 1, 2, 3, 4], cool = [6, 7, 8, 9, 10];
        const ans = r.pick(warmAsk ? warm.filter((x) => pool.includes(x)) : cool.filter((x) => pool.includes(x)));
        const wr = (warmAsk ? cool : warm).filter((x) => pool.includes(x));
        return mc(r, { q: `Which of these is a **${warmAsk ? "warm" : "cool"}** colour?`, correct: ans, wrongs: wr, n: nCh(level), label: (i) => wname(i, "young"),
          hints: ["Warm colours are fire and sun colours.", "Cool colours are water, sky and grass colours."], steps: [`${cap(wname(ans, "young"))} is ${warmAsk ? "warm" : "cool"}.`], data: { idx: ans, ask: warmAsk ? "warm" : "cool", mode } });
      }
      const i = r.pick(pool);
      const ans = i <= 4 ? "warm" : "cool";
      return mc(r, { q: `Is **${wname(i, "young")}** a warm colour or a cool colour?`, correct: ans, wrongs: ["warm", "cool"], n: 2, visual: swatch([WHEEL_HEX[i]]),
        hints: ["Think of fire and sunshine for warm, water and leaves for cool.", "Red, orange and yellow are warm; green, blue and violet are cool."], steps: [`${cap(wname(i, "young"))} is a **${ans}** colour.`], data: { idx: i, mode } });
    }
    if (mode === "name") {
      const pool = L(level, [[0, 4, 8], [0, 2, 4, 6, 8, 10], [0, 2, 4, 6, 8, 10, 1, 7], WHEEL.map((_, i) => i), WHEEL.map((_, i) => i)]);
      const i = r.pick(pool);
      return mc(r, { q: "What is the name of the highlighted colour on the colour wheel?", correct: i, wrongs: [mod(i + 1, 12), mod(i - 1, 12), mod(i + 2, 12), mod(i - 2, 12), mod(i + 6, 12)], n: nCh(level), label: (x) => wname(x), visual: wheelVis([i]),
        hints: ["Red is at the top; going clockwise the colours follow rainbow order.", "Tertiary colours sit between a primary and a secondary and have two-part names."],
        steps: [`Clockwise from red: ${WHEEL.slice(0, i + 1).join(", ")}.`, `The highlighted segment is **${wname(i)}**.`], data: { idx: i, mode } });
    }
    // classify
    const pool = p.set === "ps" ? L(level, [[0, 4, 8, 2, 6, 10], [0, 4, 8, 2, 6, 10], [0, 4, 8, 2, 6, 10], [0, 4, 8, 2, 6, 10, 1, 7], WHEEL.map((_, i) => i)]) : WHEEL.map((_, i) => i);
    if (p.set === "ps" && level <= 2) {
      const ans = r.pick([0, 4, 8]);
      return mc(r, { q: "On the artist's paint colour wheel, which one is a **primary colour**?", correct: ans, wrongs: [2, 6, 10, 1, 5], n: L(level, [3, 4]), label: (x) => wname(x, "young"),
        hints: ["There are three primary colours.", "For paint, the primary colours are red, yellow and blue."], steps: [`${cap(wname(ans, "young"))} is a primary colour.`], data: { idx: ans, mode, ask: "pick" } });
    }
    const i = r.pick(pool);
    const opts = ["primary", "secondary", "tertiary"];
    return mc(r, { q: `On the artist's (RYB) colour wheel, is **${wname(i, p.set === "ps" ? "young" : "full")}** a primary, secondary or tertiary colour?`, correct: kind(i), wrongs: opts, n: p.set === "ps" && level < 4 ? 2 : 3, label: (x) => x,
      visual: swatch([WHEEL_HEX[i]]),
      hints: ["On the RYB wheel, primary: red, yellow, blue. Secondary: orange, green, violet.", "Tertiary colours have two-part names like blue-green."], steps: [`${cap(wname(i))} is a **${kind(i)}** colour.`], data: { idx: i, mode } });
  },
};

/* ------------------------------------------------------------ colour schemes */
const SCHEMES = {
  complement: { name: "complementary", offs: [0, 6], desc: "directly opposite each other (6 steps apart)" },
  analogous: { name: "analogous", offs: [-1, 0, 1], desc: "next to each other on the wheel" },
  triadic: { name: "triadic", offs: [0, 4, 8], desc: "evenly spaced, 4 steps apart, forming a triangle" },
  split: { name: "split-complementary", offs: [0, 5, 7], desc: "a colour plus the two neighbours of its complement" },
  tetradic: { name: "square (tetradic)", offs: [0, 3, 6, 9], desc: "four colours 3 steps apart, forming a square" },
};
G["art.harmony"] = {
  lesson: "Designers use the colour wheel to choose colours that work well together (**colour schemes**). Number the 12 colours of the wheel 0 to 11 to see the patterns.\n\n" +
    "**Complementary** colours are directly opposite, 6 steps apart (red and green, blue and orange). Side by side they make each other look brighter.\n\n" +
    "**Analogous** colours are neighbours, such as yellow, yellow-green and green. They look calm and natural.\n\n" +
    "**Triadic** colours are 4 steps apart, making a triangle (red, yellow, blue or orange, green, violet). They are bold and balanced.\n\n" +
    "**Split-complementary** uses a colour plus the two colours beside its complement (5 and 7 steps away). A **square** (tetradic) scheme uses four colours 3 steps apart.",
  gen(r, level, p = {}) {
    const mode = p.mode || "complement";
    const sch = SCHEMES[mode];
    const base = level <= 2 ? r.pick([0, 2, 4, 6, 8, 10]) : r.int(0, 11);
    const set = sch.offs.map((o) => mod(base + o, 12));
    const nm = (i) => wname(i);
    const data = { base, mode };
    if (level >= 4 && r.chance(0.5)) {
      // Which set forms the scheme?
      const lab = (s) => s.map(nm).join(", ");
      const fakes = [];
      for (let k = 0; k < 12; k++) {
        const b2 = r.int(0, 11);
        const offsets = r.pick([[0, 2], [0, 5], [0, 4], [0, 3, 6], [0, 2, 4], [0, 4, 7], [0, 1, 3], [0, 3, 8], [0, 2, 6, 8], [0, 3, 5, 9]]).slice(0, sch.offs.length);
        while (offsets.length < sch.offs.length) offsets.push(offsets[offsets.length - 1] + 1);
        const s = offsets.map((o) => mod(b2 + o, 12));
        if (!isScheme(s, sch.offs) && new Set(s).size === s.length) fakes.push(s);
      }
      return mc(r, { q: `Which set of colours is **${sch.name}**?`, correct: set, wrongs: fakes, n: nCh(level), label: lab, visual: wheelVis([]),
        hints: [`${cap(sch.name)} colours are ${sch.desc}.`, "Number the wheel 0 (red) to 11 (red-violet) and check the gaps."],
        steps: [`${lab(set)} are at positions ${set.join(", ")}: ${sch.desc}.`, `So **${lab(set)}** is ${sch.name}.`], data: { ...data, ask: "set", set } });
    }
    let q, ans, wr;
    if (mode === "complement") {
      ans = set[1]; q = `What is the **complement** of **${nm(base)}**?`;
      wr = [mod(base + 5, 12), mod(base + 7, 12), mod(base + 4, 12), mod(base + 8, 12), mod(base + 3, 12), mod(base + 1, 12)];
    } else if (mode === "analogous") {
      ans = r.pick([set[0], set[2]]); q = `Which colour is **analogous** to (right next to) **${nm(base)}**?`;
      wr = [mod(base + 6, 12), mod(base + 4, 12), mod(base + 8, 12), mod(base + 3, 12), mod(base + 9, 12)];
    } else if (mode === "triadic") {
      ans = set[2]; q = `**${cap(nm(base))}** and **${nm(set[1])}** are two colours of a triad. What is the third colour?`;
      wr = [mod(base + 6, 12), mod(base + 2, 12), mod(base + 10, 12), mod(base + 7, 12), mod(base + 9, 12)];
    } else if (mode === "split") {
      ans = r.pick([set[1], set[2]]); q = `A split-complementary scheme starts with **${nm(base)}**. Which colour belongs in it?`;
      wr = [mod(base + 6, 12), mod(base + 4, 12), mod(base + 8, 12), mod(base + 3, 12), mod(base + 1, 12), mod(base + 2, 12)];
    } else {
      ans = set[2]; q = `A square colour scheme uses **${nm(base)}**, **${nm(set[1])}** and **${nm(set[3])}**. What is the fourth colour?`;
      wr = [mod(base + 4, 12), mod(base + 8, 12), mod(base + 5, 12), mod(base + 7, 12), mod(base + 2, 12)];
    }
    return mc(r, { q, correct: ans, wrongs: wr, n: nCh(level), label: nm, visual: wheelVis([base]),
      hints: [`${cap(sch.name)} colours are ${sch.desc}.`, `Number the wheel from red = 0. ${cap(nm(base))} is at ${base}.`],
      steps: [`${cap(nm(base))} is at position ${base}. ${cap(sch.name)}: positions ${set.join(", ")} (mod 12).`, `Answer: **${nm(ans)}** (position ${ans}).`], data: { ...data, ans } });
  },
};
function isScheme(s, offs) {
  const t = s.slice().sort((a, b) => a - b);
  for (let b = 0; b < 12; b++) {
    const u = offs.map((o) => mod(b + o, 12)).sort((a, c) => a - c);
    if (u.every((x, i) => x === t[i])) return true;
  }
  return false;
}

/* ------------------------------------------------------------ tints, shades, tones */
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("").toUpperCase();
const mixRgb = (c, t, w) => c.map((x) => Math.round(x + (w - x) * t));
const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const TS = { tint: { add: "white", w: 255 }, shade: { add: "black", w: 0 }, tone: { add: "grey", w: 128 } };
G["art.tintShade"] = {
  lesson: "The **value** of a colour is how light or dark it is.\n\n" +
    "Adding **white** to a colour makes a lighter **tint** (red + white = pink). Adding **black** makes a darker **shade** (blue + black = navy). Adding **grey** makes a softer, duller **tone**.\n\n" +
    "A **value scale** is a row of steps from the lightest tint, through the pure colour, to the darkest shade. Artists use value to show light, shadow and depth.",
  gen(r, level, p = {}) {
    const mode = p.mode || "which";
    const base = r.pick(level <= 2 ? [0, 4, 8, 6, 2, 10] : WHEEL.map((_, i) => i));
    const bc = hexToRgb(WHEEL_HEX[base]);
    if (mode === "order") {
      const n = L(level, [3, 4, 4, 5, 5]);
      const gap = L(level, [0.3, 0.25, 0.2, 0.17, 0.15]);
      const ts = [];
      const cand = [-0.75, -0.6, -0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45, 0.6, 0.75];
      for (const t of r.shuffle(cand.slice())) { if (ts.length >= n) break; if (ts.every((u) => Math.abs(u - t) >= gap - 1e-9)) ts.push(t); }
      const cols = ts.map((t) => rgbToHex(t >= 0 ? mixRgb(bc, t, 255) : mixRgb(bc, -t, 0)));
      const labels = cols.map((_, i) => String.fromCharCode(65 + i));
      const items = cols.map((c, i) => ({ c, l: labels[i] }));
      const out = orderQ(r, { q: "Put these swatches in order from **lightest to darkest**.", items, key: (it) => -luminance(hexToRgb(it.c)), label: (it) => it.l,
        hints: ["Tints (with white added) are lighter than the pure colour; shades (with black) are darker.", "Squint at the swatches: the one closest to white comes first."],
        steps: ["Lightest to darkest: " + items.slice().sort((a, b) => luminance(hexToRgb(b.c)) - luminance(hexToRgb(a.c))).map((it) => it.l).join(", ") + "."], data: { base, mode } });
      out.visual = swatch(out.data.opts.map((it) => it.c), out.data.opts.map((it) => it.l));
      out.data.colors = out.data.opts.map((it) => it.c);
      return out;
    }
    const kinds = level <= 2 ? ["tint", "shade"] : ["tint", "shade", "tone"];
    const k = r.pick(kinds);
    const t = r.pick(L(level, [[0.6], [0.5, 0.6], [0.45, 0.55], [0.4, 0.5], [0.35, 0.45]]));
    const res = rgbToHex(mixRgb(bc, t, TS[k].w));
    const lab = (x) => `${TS[x].add} (a ${x})`;
    return mc(r, { q: `The right swatch was made by mixing something into the **${wname(base)}** on the left. What was added?`, correct: k, wrongs: ["tint", "shade", "tone"].filter((x) => level >= 3 || x !== "tone"), n: kinds.length, label: lab,
      visual: swatch([WHEEL_HEX[base], res], ["start", "result"]),
      hints: ["Is the result lighter, darker, or duller but about as light?", "White makes tints, black makes shades, grey makes tones."],
      steps: [k === "tint" ? "The result is lighter: white was added." : k === "shade" ? "The result is darker: black was added." : "The result is greyer and duller without getting much lighter or darker: grey was added.", `It is a **${k}**.`],
      data: { base, kind: k, t, result: res, mode } });
  },
};

/* ------------------------------------------------------------ RGB & hex (digital colour) */
const HEXD = "0123456789ABCDEF";
G["art.rgb"] = {
  lesson: (p = {}) => {
    if (p.mode === "additive") return "Screens make colour with **light**, not paint. Light mixing is **additive**: the primaries are **red, green and blue (RGB)**. Red + green light = **yellow**, green + blue = **cyan**, blue + red = **magenta**, and all three = **white**.\n\n" +
      "Printers mix **ink**, which is **subtractive**: each ink absorbs some light. The printing primaries are **cyan, magenta and yellow (CMY)**. Cyan + magenta = **blue**, magenta + yellow = **red**, cyan + yellow = **green**, all three ≈ **black** (printers add K, real black ink).";
    if (p.mode === "hue") return "**HSL** describes a colour by **hue** (its angle on a 360° colour circle: red 0°, yellow 60°, green 120°, cyan 180°, blue 240°, magenta 300°), **saturation** and **lightness**.\n\n" +
      "To find the hue from RGB (each 0-255): let max and min be the largest and smallest channels and d = max − min.\nIf red is max: hue = 60 × ((G − B)/d) (add 360 if negative).\nIf green is max: hue = 60 × ((B − R)/d + 2).\nIf blue is max: hue = 60 × ((R − G)/d + 4).\n\nExample: (255, 128, 0): red is max, d = 255, hue = 60 × 128/255 ≈ 30° — an orange.";
    if (p.mode === "gray") return "To turn a colour into grey, a simple method takes the **average** of its red, green and blue values. A better method weighs the channels by how bright they look to our eyes: **0.299 R + 0.587 G + 0.114 B**. Green looks brightest and blue darkest.\n\nExample: (200, 100, 50) has average (200 + 100 + 50) ÷ 3 ≈ 117.";
    return "Digital colours are stored as three numbers: **red, green and blue**, each from **0 to 255**. (0, 0, 0) is black, (255, 255, 255) is white, (255, 0, 0) is pure red.\n\n" +
      "Web designers write them as **hex codes**: # followed by two hexadecimal digits per channel. Hex digits go 0-9 then A=10, B=11, C=12, D=13, E=14, F=15. A pair means 16 × first + second.\n\n" +
      "Example: #FF8000 → FF = 15×16 + 15 = 255 red, 80 = 8×16 + 0 = 128 green, 00 = 0 blue: an orange.\n\n" +
      "To go the other way, divide by 16: 200 = 12 × 16 + 8 → C8. The **inverse** (negative) of a colour subtracts each channel from 255.";
  },
  gen(r, level, p = {}) {
    const mode = p.mode || "hex2rgb";
    if (mode === "additive") {
      const light = level <= 2 || r.chance(0.5);
      const prim = light ? ["red", "green", "blue"] : ["cyan", "magenta", "yellow"];
      const res = light ? { "red+green": "yellow", "green+blue": "cyan", "blue+red": "magenta", "red+blue": "magenta", "all": "white" } : { "cyan+magenta": "blue", "magenta+yellow": "red", "cyan+yellow": "green", "all": "black" };
      const three = level >= 3 && r.chance(0.3);
      const pair = three ? prim : r.sample(prim, 2);
      const key = three ? "all" : res[pair.join("+")] ? pair.join("+") : [pair[1], pair[0]].join("+");
      const ans = res[key] || res[[pair[1], pair[0]].join("+")];
      return mc(r, { q: `When you mix **${pair.join(" + ")}** ${light ? "**light** (as on a screen)" : "**ink** (as in a printer)"}, what colour do you get?`, correct: ans,
        wrongs: ["yellow", "cyan", "magenta", "white", "black", "blue", "red", "green", "brown"], n: nCh(level),
        hints: [light ? "Light mixing is additive: colours get brighter as you add more light." : "Ink mixing is subtractive: each ink takes away (absorbs) some light.", light ? "All three light primaries together give white." : "All three ink primaries together give (nearly) black."],
        steps: [`${pair.join(" + ")} ${light ? "light" : "ink"} = **${ans}**.`], data: { pair, light, mode } });
    }
    const vals = L(level, [[0, 255], [0, 128, 255], [0, 64, 128, 192, 255, 32, 160], null, null]);
    const ch = () => (vals ? r.pick(vals) : r.int(0, 255));
    const c = [ch(), ch(), ch()];
    const hex = rgbToHex(c);
    const pairTxt = (v) => `${HEXD[v >> 4]}${HEXD[v & 15]} = ${v >> 4} × 16 + ${v & 15} = ${v}`;
    if (mode === "hex2rgb") {
      const i = r.int(0, 2), nmC = ["red", "green", "blue"][i];
      return { q: `What is the **${nmC}** value (0-255) of the colour **${hex}**?`, a: { kind: "num", value: c[i] }, visual: swatch([hex], [hex]),
        hints: [`The ${nmC} channel is hex digits ${2 * i + 1} and ${2 * i + 2}: ${hex.slice(1 + 2 * i, 3 + 2 * i)}.`, "Value = 16 × first digit + second digit (A=10 ... F=15)."],
        steps: [`${hex} splits into ${hex.slice(1, 3)} ${hex.slice(3, 5)} ${hex.slice(5, 7)}.`, `${nmC}: ${pairTxt(c[i])}.`, `Answer: **${c[i]}**.`], data: { rgb: c, i, mode } };
    }
    if (mode === "rgb2hex" || mode === "invert") {
      const inv = mode === "invert";
      const out = inv ? c.map((x) => 255 - x) : c;
      const h = rgbToHex(out);
      return { q: inv ? `What is the hex code of the **inverse** (negative) of **${hex}**?` : `Write the colour **rgb(${c.join(", ")})** as a hex code.`,
        a: { kind: "text", accept: [h, h.slice(1), h.toLowerCase(), h.slice(1).toLowerCase()], spell: true, display: h }, keypad: "text",
        visual: swatch([hex], [inv ? "original" : `rgb(${c.join(", ")})`]),
        hints: inv ? ["Subtract each channel from 255.", "Then convert each result to two hex digits."] : ["Convert each channel to two hex digits.", "Divide by 16: the quotient is the first digit and the remainder the second (10-15 become A-F)."],
        steps: (inv ? [`${hex} = rgb(${c.join(", ")}).`, `255 minus each: rgb(${out.join(", ")}).`] : []).concat(out.map((v, j) => `${["Red", "Green", "Blue"][j]}: ${v} = ${v >> 4} × 16 + ${v & 15} → ${HEXD[v >> 4]}${HEXD[v & 15]}`), [`Answer: **${h}**.`]),
        data: { rgb: c, mode } };
    }
    if (mode === "gray") {
      const weighted = level >= 4;
      const g = weighted ? roundTo(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], 0) : roundTo((c[0] + c[1] + c[2]) / 3, 0);
      const cc = level <= 2 ? c.map((x) => x) : c;
      return { q: weighted ? `Convert rgb(${cc.join(", ")}) to grey using **0.299 R + 0.587 G + 0.114 B**. Round to the nearest whole number.` : `Convert rgb(${cc.join(", ")}) to grey by **averaging** the three channels. Round to the nearest whole number.`,
        a: { kind: "num", value: g, tol: 0.51 }, visual: swatch([hex]),
        hints: weighted ? ["Multiply each channel by its weight.", "Add the three products."] : ["Add the three numbers.", "Divide by 3 and round."],
        steps: [weighted ? `0.299 × ${c[0]} + 0.587 × ${c[1]} + 0.114 × ${c[2]} = ${fmt(roundTo(0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2], 3))}` : `(${c.join(" + ")}) ÷ 3 = ${fmt(roundTo((c[0] + c[1] + c[2]) / 3, 3))}`, `Rounded: **${g}**.`],
        data: { rgb: c, weighted, mode } };
    }
    // hue
    let cc;
    for (let t = 0; t < 50; t++) { cc = [r.int(0, 255), r.int(0, 255), r.int(0, 255)]; if (Math.max(...cc) - Math.min(...cc) >= 60) break; }
    if (level <= 2) cc = r.pick([[255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255], [255, 128, 0], [128, 0, 255]]);
    const hue = hueOf(cc);
    return { q: `What is the **hue** (in degrees, 0-360) of rgb(${cc.join(", ")})? Round to the nearest degree.`, a: { kind: "num", value: roundTo(hue, 0) % 360, tol: 1, unit: "°" }, unit: "°", visual: swatch([rgbToHex(cc)]),
      hints: ["Find max, min and d = max − min.", "Use the formula for whichever channel is the max."],
      steps: [`max = ${Math.max(...cc)}, min = ${Math.min(...cc)}, d = ${Math.max(...cc) - Math.min(...cc)}.`, `Hue ≈ **${roundTo(hue, 0) % 360}°**.`], data: { rgb: cc, mode } };
  },
};
function hueOf([R, G2, B]) {
  const mx = Math.max(R, G2, B), mn = Math.min(R, G2, B), d = mx - mn;
  if (d === 0) return 0;
  let h;
  if (mx === R) h = 60 * (((G2 - B) / d) % 6);
  else if (mx === G2) h = 60 * ((B - R) / d + 2);
  else h = 60 * ((R - G2) / d + 4);
  return h < 0 ? h + 360 : h;
}

/* ------------------------------------------------------------ proportion */
export const PHI = (1 + Math.sqrt(5)) / 2;
G["art.proportion"] = {
  lesson: (p = {}) => ({
    golden: "The **golden ratio** φ (phi) ≈ **1.618** is a proportion that some artists, architects and designers use on purpose, and that some people find especially pleasing (claims that it is hidden in every famous artwork are exaggerated).\n\n" +
      "A **golden rectangle** has long side ÷ short side = φ. To find the long side, multiply the short side by 1.618; to find the short side, divide the long side by 1.618.\n\n" +
      "A line is split in the golden ratio when whole ÷ larger part = larger part ÷ smaller part = φ. So larger part = whole ÷ φ.\n\nExample: a 10 cm short side needs a long side of 10 × 1.618 ≈ 16.2 cm.",
    thirds: "The **rule of thirds** divides a picture into a 3 × 3 grid with two vertical and two horizontal lines. Placing the main subject on a line, or where two lines cross, often makes a livelier picture than putting it dead centre.\n\n" +
      "The vertical lines are at one-third and two-thirds of the width; the horizontal lines at one-third and two-thirds of the height.\n\nExample: on a 1200-pixel-wide photo the vertical lines are at 400 and 800 pixels.",
    face: "Artists use simple guides to draw a face in proportion (real faces vary!):\n\n" +
      "The **eyes** sit about **halfway** down the head, not near the top. The bottom of the **nose** is about halfway between the eyes and the chin. The **mouth** is about one-third of the way from the nose to the chin. The head is about **five eye-widths** wide.\n\n" +
      "Example: on a head 24 cm tall, the eye line is 12 cm from the top and the nose ends about 18 cm from the top.",
    scale: "A **scale drawing** or **grid enlargement** keeps every part in proportion. Multiply every length by the same **scale factor**.\n\n" +
      "Artists copy a picture square by square onto a bigger grid. If 1 cm squares are copied onto 3 cm squares, everything becomes 3 times longer.\n\nExample: a 4 cm tall flower on the small grid becomes 12 cm tall on the big grid.",
  }[p.mode || "golden"]),
  gen(r, level, p = {}) {
    const mode = p.mode || "golden";
    if (mode === "golden") {
      const kindQ = r.pick(L(level, [["long"], ["long", "short"], ["long", "short"], ["long", "short", "part"], ["short", "part", "check"]]));
      if (kindQ === "check") {
        const s = r.int(5, 40); const good = r.chance();
        const l = good ? roundTo(s * PHI, 1) : roundTo(s * r.pick([1.3, 1.45, 1.8, 2]), 1);
        const ratio = roundTo(l / s, 3);
        return mc(r, { q: `A rectangle is ${fmt(l)} cm by ${s} cm. Is it (approximately) a golden rectangle?`, correct: good ? "yes" : "no", wrongs: ["yes", "no"], n: 2,
          hints: ["Divide the long side by the short side.", "Compare with φ ≈ 1.618."], steps: [`${fmt(l)} ÷ ${s} ≈ ${fmt(ratio)}.`, good ? "That is about 1.618: **yes**." : `That is not close to 1.618: **no**.`], data: { l, s, mode, ask: "check" } });
      }
      const x = level <= 2 ? r.pick([10, 20, 5, 30, 50, 100]) : r.int(6, 90);
      let ans, q, steps;
      if (kindQ === "long") { ans = roundTo(x * PHI, 1); q = `A golden rectangle has a short side of **${x} cm**. How long is the long side? Round to 1 decimal place.`; steps = [`Long = short × φ = ${x} × 1.618 ≈ **${fmt(ans)} cm**.`]; }
      else if (kindQ === "short") { ans = roundTo(x / PHI, 1); q = `A golden rectangle has a long side of **${x} cm**. How long is the short side? Round to 1 decimal place.`; steps = [`Short = long ÷ φ = ${x} ÷ 1.618 ≈ **${fmt(ans)} cm**.`]; }
      else { ans = roundTo(x / PHI, 1); q = `A ${x} cm line is split in the golden ratio. How long is the **larger** part? Round to 1 decimal place.`; steps = [`Larger part = whole ÷ φ = ${x} ÷ 1.618 ≈ **${fmt(ans)} cm**.`, `(The smaller part is about ${fmt(roundTo(x - x / PHI, 1))} cm.)`]; }
      return { q, a: { kind: "num", value: ans, tol: 0.15, unit: "cm" }, unit: "cm", hints: ["φ ≈ 1.618.", kindQ === "long" ? "Multiply by φ to get the longer length." : "Divide by φ to get the shorter length."], steps, data: { x, kind: kindQ, mode } };
    }
    if (mode === "thirds") {
      const w = 3 * r.int(L(level, [2, 10, 30, 100, 200]), L(level, [10, 40, 200, 600, 1300]));
      const h = 3 * r.int(L(level, [2, 10, 30, 100, 150]), L(level, [10, 40, 150, 450, 1000]));
      const ask = r.pick(level <= 2 ? ["v1", "v2"] : ["v1", "v2", "h1", "h2"]);
      const unit = level <= 2 ? "cm" : "px";
      const val = { v1: w / 3, v2: (2 * w) / 3, h1: h / 3, h2: (2 * h) / 3 }[ask];
      const desc = { v1: "first (left) vertical line", v2: "second (right) vertical line", h1: "top horizontal line", h2: "bottom horizontal line" }[ask];
      return { q: `A picture is **${w} ${unit} wide** and **${h} ${unit} tall**. Using the rule of thirds, how far from the ${ask[0] === "v" ? "left edge" : "top edge"} is the **${desc}**?`, a: { kind: "num", value: val, unit }, unit,
        hints: ["The rule-of-thirds lines split the picture into three equal parts.", ask.endsWith("2") ? "The second line is at two-thirds." : "The first line is at one-third."],
        steps: [`${ask[0] === "v" ? "Width" : "Height"} ÷ 3 = ${ask[0] === "v" ? w : h} ÷ 3 = ${(ask[0] === "v" ? w : h) / 3}.`, ask.endsWith("2") ? `Two-thirds = 2 × ${(ask[0] === "v" ? w : h) / 3} = **${val} ${unit}**.` : `So the line is **${val} ${unit}** from the edge.`], data: { w, h, ask, mode } };
    }
    if (mode === "face") {
      const H = level <= 2 ? 4 * r.int(3, 12) : 12 * r.int(L(level, [1, 2, 2, 2, 3]), L(level, [2, 3, 4, 5, 6]));
      const ask = r.pick(L(level, [["eyes"], ["eyes", "nose"], ["eyes", "nose", "eyeW"], ["nose", "mouth", "eyeW"], ["mouth", "nose", "eyeW"]]));
      if (ask === "eyeW") {
        const W = 5 * r.int(2, 6);
        return { q: `A drawn head is **${W} cm** wide. Using the guide that a head is about five eye-widths across, how wide should each eye be?`, a: { kind: "num", value: W / 5, unit: "cm" }, unit: "cm",
          hints: ["The head is about 5 eye-widths wide.", "Divide the width by 5."], steps: [`${W} ÷ 5 = **${W / 5} cm**.`], data: { W, ask, mode } };
      }
      const eyes = H / 2, nose = H / 2 + H / 4, mouth = nose + H / 12;
      const val = { eyes, nose, mouth }[ask];
      const what = { eyes: "the eye line", nose: "the bottom of the nose", mouth: "the mouth" }[ask];
      const steps = [`Eyes: halfway down = ${H} ÷ 2 = ${eyes} cm from the top.`];
      if (ask !== "eyes") steps.push(`Nose: halfway from the eyes (${eyes}) to the chin (${H}) = ${eyes} + ${H / 4} = ${nose} cm.`);
      if (ask === "mouth") steps.push(`Mouth: one-third of the way from nose (${nose}) to chin (${H}): ${nose} + ${H / 4} ÷ 3 = ${mouth} cm.`);
      steps.push(`Answer: **${val} cm** from the top.`);
      return { q: `You are drawing a head **${H} cm** tall (top of head to chin). Using the standard face guides, how far from the top should **${what}** be?`, a: { kind: "num", value: val, unit: "cm" }, unit: "cm",
        hints: ["The eyes are halfway down the head.", ask === "eyes" ? "Halve the height." : "The nose is halfway between the eyes and chin; the mouth is a third of the way from nose to chin."], steps, data: { H, ask, mode } };
    }
    // scale
    const k = r.pick(L(level, [[2, 3], [2, 3, 4], [2.5, 3, 4, 5], [1.5, 2.5, 4, 0.5], [1.5, 2.5, 0.25, 0.75, 3.5]]));
    const len = r.int(2, L(level, [6, 10, 15, 20, 30]));
    const res = roundTo(len * k, 4);
    const small = level >= 4 && r.chance(0.4);
    if (small) {
      return { q: `A drawing was enlarged by a scale factor of **${k}**. A tree on the enlargement is **${fmt(res)} cm** tall. How tall was it on the original?`, a: { kind: "num", value: len, unit: "cm" }, unit: "cm",
        hints: ["Enlarging multiplies lengths by the scale factor.", "To go back, divide by the scale factor."], steps: [`${fmt(res)} ÷ ${k} = **${len} cm**.`], data: { k, len, small, mode } };
    }
    return { q: `You copy a picture onto a grid whose squares are **${k} times** as big. A ${len} cm line in the original becomes how long?`, a: { kind: "num", value: res, unit: "cm" }, unit: "cm",
      hints: ["Every length is multiplied by the same scale factor.", `Multiply ${len} by ${k}.`], steps: [`${len} × ${k} = **${fmt(res)} cm**.`], data: { k, len, small, mode } };
  },
};

/* ------------------------------------------------------------ symmetry */
const SYM_SHAPES = [["square", 4], ["rectangle", 2], ["pentagon", 5], ["hexagon", 6], ["octagon", 8], ["heart", 1], ["rhombus", 2], ["kite", 1], ["parallelogram", 0], ["star", 5]];
const SYM_LETTERS = { A: 1, B: 1, C: 1, D: 1, E: 1, H: 2, I: 2, M: 1, T: 1, U: 1, V: 1, W: 1, X: 2, Y: 1, F: 0, G: 0, J: 0, L: 0, N: 0, P: 0, R: 0, S: 0, Z: 0 };
G["art.symmetry"] = {
  lesson: "A design has **line symmetry** (mirror symmetry) when a line can split it into two halves that are mirror images. Fold a drawing along that line and the halves match exactly.\n\n" +
    "Some designs have more than one line: a square has 4 lines of symmetry, a rectangle 2, a regular hexagon 6. Shapes like a parallelogram have none.\n\n" +
    "Artists use symmetry for balance and calm (butterflies, faces, cathedral windows) and break it on purpose for energy. **Radial symmetry** repeats around a centre, like a flower or a mandala.\n\n" +
    "Capital letters can be tested too: A has one vertical line, E one horizontal line, H has two, and F has none.",
  gen(r, level, p = {}) {
    const useLetter = level >= 3 && r.chance(level >= 4 ? 0.6 : 0.4);
    if (useLetter) {
      const letters = Object.keys(SYM_LETTERS);
      const ch = r.pick(letters);
      const n = SYM_LETTERS[ch];
      return mc(r, { q: `How many lines of symmetry does the capital letter **${ch}** have (in a plain block style)?`, correct: n, wrongs: [0, 1, 2, 3, 4], n: L(level, [3, 3, 3, 4, 4]),
        hints: ["Imagine folding the letter. Try a vertical fold and a horizontal fold.", "Diagonal folds almost never work for letters."],
        steps: [n === 0 ? `No fold makes the halves of ${ch} match.` : `${ch} folds onto itself along ${n === 2 ? "both a vertical and a horizontal line" : "one line"}.`, `Answer: **${n}**.`], data: { letter: ch, n, mode: "letter" } });
    }
    const pool = level >= 4 ? SYM_SHAPES.slice(3) : SYM_SHAPES.slice(0, L(level, [3, 6, 8]));
    const [shape, n] = r.pick(pool);
    return { q: `How many lines of symmetry does this ${shape === "pentagon" || shape === "hexagon" || shape === "octagon" ? `regular ${shape}` : shape} have?`, a: { kind: "num", value: n }, visual: { type: "shape", name: shape },
      hints: ["A line of symmetry folds the shape into two matching halves.", n >= 5 ? "For a regular polygon, lines go through each corner or the middle of each side: one line per side." : "Try vertical, horizontal and diagonal folds."],
      steps: [shape === "star" ? "A five-pointed star has a line through each point: 5." : n >= 5 ? `A regular polygon with ${n} sides has ${n} lines of symmetry.` : n === 0 ? "No fold makes the halves match." : `${n} fold${n > 1 ? "s" : ""} work${n > 1 ? "" : "s"}.`, `Answer: **${n}**.`], data: { shape, n, mode: "shape" } };
  },
};

/* ------------------------------------------------------------ film maths */
G["art.film"] = {
  lesson: "A film is a fast series of still pictures called **frames**. Cinema traditionally shows **24 frames per second (fps)**; video often uses 25, 30 or 60 fps. Frames = fps × seconds.\n\n" +
    "Hand-drawn animators sometimes draw a new picture only every second frame (\"on twos\"), so 24 fps needs 12 drawings per second.\n\n" +
    "The **aspect ratio** is width : height of the picture. Widescreen HD is **16:9**, so a 1080-pixel-tall frame is 1080 ÷ 9 × 16 = 1920 pixels wide. Older TV was 4:3; many cinema films use about 2.39:1.",
  gen(r, level, p = {}) {
    const mode = p.mode || r.pick(level <= 2 ? ["frames"] : ["frames", "aspect", "seconds"]);
    if (mode === "frames") {
      const fps = r.pick(L(level, [[24], [24, 30], [24, 25, 30], [24, 30, 60], [24, 25, 30, 60]]));
      const sec = level >= 4 ? r.int(2, 30) * 6 : r.int(2, L(level, [5, 10, 20, 60, 120]));
      const twos = level >= 3 && fps === 24 && r.chance(0.4);
      const ans = twos ? (fps * sec) / 2 : fps * sec;
      return { q: twos ? `An animator draws "on twos" (one drawing for every 2 frames) for a **${sec}-second** shot at 24 fps. How many drawings are needed?` : `How many frames are in a **${sec}-second** shot filmed at **${fps} fps**?`, a: { kind: "num", value: ans },
        hints: ["Frames = frames per second × seconds.", twos ? "Then halve it, because each drawing is used for 2 frames." : `Multiply ${fps} by ${sec}.`], steps: [`${fps} × ${sec} = ${fps * sec} frames.`].concat(twos ? [`On twos: ${fps * sec} ÷ 2 = **${ans}** drawings.`] : [`Answer: **${ans}**.`]), data: { fps, sec, twos, mode } };
    }
    if (mode === "seconds") {
      const fps = r.pick([24, 25, 30]), sec = r.int(2, 40);
      return { q: `A clip has **${fps * sec} frames** at **${fps} fps**. How many seconds long is it?`, a: { kind: "num", value: sec, unit: "s" }, unit: "s",
        hints: ["Seconds = frames ÷ fps."], steps: [`${fps * sec} ÷ ${fps} = **${sec} s**.`], data: { fps, frames: fps * sec, mode } };
    }
    const [rw, rh] = r.pick(L(level, [[[16, 9]], [[16, 9], [4, 3]], [[16, 9], [4, 3]], [[16, 9], [4, 3], [21, 9]], [[16, 9], [4, 3], [21, 9], [3, 2]]]));
    const k = r.int(L(level, [10, 20, 30, 40, 40]), L(level, [60, 80, 120, 160, 240]));
    const askW = r.chance();
    const w = rw * k, h = rh * k;
    return { q: askW ? `A ${rw}:${rh} frame is **${h} pixels** tall. How wide is it?` : `A ${rw}:${rh} frame is **${w} pixels** wide. How tall is it?`, a: { kind: "num", value: askW ? w : h, unit: "px" }, unit: "px",
      hints: [`${rw}:${rh} means width ÷ ${rw} = height ÷ ${rh}.`, askW ? `Divide the height by ${rh}, then multiply by ${rw}.` : `Divide the width by ${rw}, then multiply by ${rh}.`],
      steps: [askW ? `${h} ÷ ${rh} = ${k}; ${k} × ${rw} = **${w} px**.` : `${w} ÷ ${rw} = ${k}; ${k} × ${rh} = **${h} px**.`], data: { rw, rh, w, h, askW, mode: "aspect" } };
  },
};

export const GENERATORS = G;
export const COLOR = { WHEEL, WHEEL_HEX, mixIdx, hexToRgb, rgbToHex, luminance, PHI };
