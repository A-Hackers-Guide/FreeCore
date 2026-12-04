// FreeArithmetic: early grades content module (Pre-K, Kindergarten, Grade 1, Grade 2).
// Generator prefix "e.", skill ids "pk-", "k-", "g1-", "g2-". Pure ES module, no DOM.
// See engine/contract.js for the module format, Problem object, answer kinds and visuals.
import { words } from "../engine/num.js";

/* =============================================================== helpers */

const m = (x) => `$${x}$`;
const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const L = (level, arr) => arr[Math.max(0, Math.min(arr.length - 1, (level | 0) - 1))];
const num = (value, unit) => (unit ? { kind: "num", value, unit } : { kind: "num", value });
const span = (level, max, fr = [0.4, 0.55, 0.7, 0.85, 1]) => Math.max(2, Math.round(max * L(level, fr)));
const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
const sum = (arr) => arr.reduce((s, x) => s + x, 0);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const countList = (n, from = 1) => (n - from <= 11 ? range(from, n).join(", ") : `${from}, ${from + 1}, ${from + 2}, …, ${n}`);

const ORD = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const NAMES = ["Mia", "Leo", "Ava", "Sam", "Zoe", "Ben", "Ivy", "Max", "Lila", "Omar", "Nia", "Theo", "Ruby", "Kai",
  "Ella", "Finn", "Rosa", "Jai", "Maya", "Eli", "Tess", "Ravi", "June", "Amir", "Pia", "Hugo"];
const OBJ = { apple: "apples", star: "stars", ball: "balls", heart: "hearts", fish: "fish", car: "cars", dot: "dots", square: "squares" };
const OBJ_KEYS = ["apple", "star", "ball", "heart", "fish", "car"];
const COLORS = ["red", "blue", "green", "yellow", "purple", "orange"];
const ROW_SHAPES = ["circle", "triangle", "square", "rectangle", "pentagon", "hexagon", "star", "heart", "oval", "rhombus"];
const THINGS = [["sticker", "stickers"], ["shell", "shells"], ["crayon", "crayons"], ["marble", "marbles"], ["book", "books"],
  ["block", "blocks"], ["cookie", "cookies"], ["leaf", "leaves"], ["rock", "rocks"], ["balloon", "balloons"],
  ["toy car", "toy cars"], ["grape", "grapes"], ["button", "buttons"], ["acorn", "acorns"]];
const plural = (n, sing, pl) => (n === 1 ? sing : pl);
const nt = (n, t) => `${n} ${n === 1 ? t[0] : t[1]}`;
const two = (r) => { const [a, b] = r.sample(NAMES, 2); return [a, b]; };

// Multiple choice. Values are raw (numbers, strings or small objects); label() turns one into markup.
function choice(r, correct, wrongs, n = 4) {
  const key = (v) => JSON.stringify(v);
  const seen = new Set([key(correct)]);
  const pool = [];
  for (const w of wrongs) { const k = key(w); if (!seen.has(k)) { seen.add(k); pool.push(w); } }
  const opts = [correct, ...r.shuffle(pool).slice(0, n - 1)];
  r.shuffle(opts);
  return { opts, index: opts.findIndex((o) => key(o) === key(correct)) };
}
function mc(r, { q, correct, wrongs, label = (v) => m(v), n = 4, hints, steps, data, ...extra }) {
  const { opts, index } = choice(r, correct, wrongs, n);
  return { q, a: { kind: "choice", index }, choices: opts.map(label), hints, steps, data: { ...data, opts }, keypad: "choice", ...extra };
}
const nearNums = (n, lo, hi, spread = 3) => {
  const out = [];
  for (let d = 1; d <= spread; d++) { if (n + d <= hi) out.push(n + d); if (n - d >= lo) out.push(n - d); }
  return out;
};
const objGroups = (n, shape, color) => {
  const g = [];
  let left = n;
  while (left > 10) { g.push(color ? { n: 10, shape, color } : { n: 10, shape }); left -= 10; }
  if (left > 0 || !g.length) g.push(color ? { n: left, shape, color } : { n: left, shape });
  return g;
};

// Column method write-up for addition / subtraction.
const PLACES = ["ones", "tens", "hundreds", "thousands"];
const PLACE1 = ["one", "ten", "hundred", "thousand"];
const digitsRev = (x) => String(x).split("").reverse().map(Number);
function columnSteps(a, b, op) {
  const da = digitsRev(a), db = digitsRev(b), n = Math.max(da.length, db.length), out = [];
  out.push(`Line up the numbers so ones are under ones and tens are under tens.`);
  if (op === "+") {
    let carry = 0;
    for (let i = 0; i < n; i++) {
      const x = da[i] || 0, y = db[i] || 0, s = x + y + carry;
      const expr = carry ? `${x} + ${y} + 1` : `${x} + ${y}`;
      out.push(`**${cap(PLACES[i])}:** $${expr} = ${s}$` +
        (s >= 10 ? `. Write ${s - 10} and carry 1 ${PLACE1[i + 1]} to the ${PLACES[i + 1]}.` : `. Write ${s}.`));
      carry = s >= 10 ? 1 : 0;
    }
    if (carry) out.push(`The carried 1 goes in the ${PLACES[n]} place.`);
    out.push(`So $${a} + ${b} = ${a + b}$.`);
  } else {
    let borrow = 0;
    for (let i = 0; i < n; i++) {
      const x0 = da[i] || 0, y = db[i] || 0, x = x0 - borrow;
      let line = `**${cap(PLACES[i])}:** `;
      if (borrow) line += x >= 0 ? `this place lent 1, so it has ${x}. ` : `this place had 0 and still has to lend 1. `;
      if (x < y) {
        line += `${x < 0 ? "Trade" : `${x} is less than ${y}, so trade`} 1 ${PLACE1[i + 1]} for 10 ${PLACES[i]}: $${x + 10} - ${y} = ${x + 10 - y}$.`;
        borrow = 1;
      } else {
        line += `$${x} - ${y} = ${x - y}$.`;
        borrow = 0;
      }
      out.push(line);
    }
    out.push(`So $${a} - ${b} = ${a - b}$.`);
  }
  return out;
}
const carriesAdd = (a, b) => { let c = 0, k = 0; const da = digitsRev(a), db = digitsRev(b); for (let i = 0; i < Math.max(da.length, db.length); i++) { const s = (da[i] || 0) + (db[i] || 0) + c; c = s >= 10 ? 1 : 0; k += c; } return k; };
const borrowsSub = (a, b) => { let c = 0, k = 0; const da = digitsRev(a), db = digitsRev(b); for (let i = 0; i < da.length; i++) { const x = da[i] - c, y = db[i] || 0; c = x < y ? 1 : 0; k += c; } return k; };

const G = {};

/* ====================================================== COUNTING & NUMBERS */

G["e.countObjects"] = {
  lesson: (p = {}) => ({
    tenframe: "A **ten-frame** is a box with 2 rows of 5 spaces. Counters go in from the left, filling the top row first.\n\nA full top row is always 5, and a full frame is always 10. So you can often *see* the number without counting each counter: 5 and 2 more is 7.\n\nIf you are not sure, count each counter once, then check by counting again.",
    dice: "Each face of a dice shows its dots in a fixed pattern. Five looks like a four with one dot in the middle; six is two rows of three.\n\nWhen you know the patterns, you can say the number at a glance. With two dice, say the number on one dice and **count on** the dots of the other.",
    fingers: "We each carry a counting tool: our fingers! One hand has **5** fingers and two hands have **10**.\n\nWhen a whole hand is up, think \"5\" straight away and count on the fingers of the other hand: 5... 6, 7, 8.",
  }[p.pic] || "To find **how many**, touch or point to each thing once and say one number for each one: 1, 2, 3...\n\nDo not skip any and do not count any twice. The **last number you say** tells how many there are.\n\nIt helps to count in order, left to right, top row then bottom row. For bigger groups, count a row of ten first and then count on."),
  gen(r, level, p = {}) {
    const max = p.max || 10, pic = p.pic || "objects";
    const hi = Math.min(max, span(level, max)), lo = Math.max(1, hi - Math.ceil(max / 2));
    const n = r.int(lo, hi);
    let visual, q, sing, pl;
    const hints = [];
    if (pic === "tenframe") {
      visual = { type: "tenframe", n }; sing = "counter"; pl = "counters";
      q = "How many counters are in the ten-frame?";
      hints.push("The top row has 5 spaces and fills up first.");
      hints.push(n >= 5 ? "The top row is full, so that is 5. Count on from 5 for the bottom row." : "Count the counters in the top row, one at a time.");
    } else if (pic === "dice") {
      visual = n <= 6 ? { type: "dice", values: [n] } : (() => { const d1 = r.int(n - 6, 6); return { type: "dice", values: [d1, n - d1] }; })();
      sing = "dot"; pl = "dots"; q = "How many dots do you see?";
      hints.push("Dice dots make patterns. Do you know this pattern?");
      hints.push(n > 6 ? `Say the number on the first dice, then count on the dots of the second dice.` : "Count each dot once.");
    } else if (pic === "fingers") {
      visual = { type: "fingers", n }; sing = "finger"; pl = "fingers"; q = "How many fingers are up?";
      hints.push("One whole hand has 5 fingers.");
      hints.push(n > 5 ? "One hand is all up: that is 5. Count on with the other hand." : "Count the fingers one by one.");
    } else {
      const shape = r.pick(OBJ_KEYS);
      visual = { type: "objects", groups: objGroups(n, shape) };
      sing = shape; pl = OBJ[shape]; q = `How many ${pl} are there?`;
      hints.push(`Point to each ${sing} as you count. Count each one only once.`);
      hints.push(n > 10 ? "Count one row of 10 first, then count on: 11, 12, ..." : `Say one number for each ${sing}: 1, 2, 3, ...`);
    }
    hints.push("The last number you say tells how many.");
    return {
      q, a: num(n), hints, visual, data: { n, pic },
      steps: [`Count: ${countList(n)}.`, `The last number is ${n}, so there ${n === 1 ? "is" : "are"} **${n}** ${plural(n, sing, pl)}.`],
    };
  },
};

G["e.numeralMatch"] = {
  lesson: (p = {}) => (p.max > 120
    ? "Big numbers are read in chunks. In **472** you say the hundreds first (\"four hundred\"), then the last two digits together (\"seventy-two\").\n\nA zero in the tens place is silent: **405** is \"four hundred five\". Numbers from 11 to 19 have their own names, so **613** is \"six hundred thirteen\".\n\nWords between 21 and 99 use a hyphen: twenty-one, fifty-eight."
    : "A number can be shown three ways: as a **numeral** (7), as a **word** (seven) and as a **group of things** (7 apples).\n\nAll three mean the same amount. Learning to match them is like learning three languages for one idea.\n\nTip: watch out for look-alike words. *Thirteen* (13) and *thirty* (30) sound close but are very different amounts."),
  gen(r, level, p = {}) {
    const max = p.max || 10, mode = p.mode || "word2num";
    let n;
    if (max > 120) {
      const h = r.int(1, 9);
      n = L(level, [() => r.int(21, 99), () => h * 100 + 10 * r.int(1, 9), () => h * 100 + r.int(21, 99), () => h * 100 + r.int(1, 9), () => h * 100 + r.int(11, 19)])();
    } else {
      const hi = Math.min(max, span(level, max)), lo = Math.max(max > 20 ? 21 : 1, hi - Math.ceil(max / 2));
      n = r.int(Math.min(lo, hi), hi);
      if (level === 5 && max <= 10 && mode !== "qty2num" && r.chance(0.15)) n = 0;
    }
    const swap = (x) => { const s = String(x); return s.length >= 2 ? Number(s.slice(0, -2) + s.slice(-1) + s.slice(-2, -1)) : x; };
    const wrongNums = [swap(n), n + 10, n - 10, n + 1, n - 1, n + 2, n - 2, n + 100, n - 100]
      .filter((x) => x >= 0 && x !== n && (max <= 20 ? x <= 20 : true));
    if (mode === "num2word") {
      return mc(r, {
        q: `Which word names the number ${m(n)}?`, correct: words(n), wrongs: r.shuffle(wrongNums.slice(0, 5)).map(words), label: (w) => w,
        hints: [n >= 100 ? "Read the hundreds digit first: it tells how many hundreds." : "Say the number out loud slowly.", n >= 100 ? "Then read the last two digits together as one number." : "Match the sound to each word."],
        steps: [`${m(n)} is read as **${words(n)}**.`], data: { n, mode },
      });
    }
    if (mode === "qty2num") {
      const shape = r.pick(OBJ_KEYS);
      return mc(r, {
        q: `Which number tells how many ${OBJ[shape]} there are?`, correct: n, wrongs: nearNums(n, 0, Math.max(max, n + 3), 3),
        visual: { type: "objects", groups: objGroups(n, shape) },
        hints: ["Count the pictures first, one at a time.", "Find the numeral that matches your count."],
        steps: [`Count: ${countList(n)}.`, `There are ${n}, so the answer is ${m(n)}.`], data: { n, mode },
      });
    }
    return mc(r, {
      q: `Which number is *${words(n)}*?`, correct: n, wrongs: wrongNums.slice(0, 6),
      hints: [n >= 20 ? "The first part of the word tells the tens: twenty = 2 tens, thirty = 3 tens..." : "Count up out loud until you say the word.", n >= 20 ? "The part after the hyphen tells the ones." : "Which numeral goes with that count?"],
      steps: [`*${cap(words(n))}* is written ${m(n)}.`], data: { n, mode },
    });
  },
};

G["e.countSeq"] = {
  lesson: (p = {}) => (p.dir === -1
    ? "**Counting back** means saying the numbers in reverse: 10, 9, 8, 7... Each number is **one less** than the one before.\n\nYou can count back from any number, not only from 10. Try a rocket launch: 5, 4, 3, 2, 1, blast off!\n\nWhen you reach a number ending in 0, the tens digit goes down next: 31, 30, **29**."
    : "**Counting on** means starting at any number and saying the next numbers in order. Each number is **one more** than the one before.\n\nYou don't have to start at 1. If you know where you are, just keep going: 6, 7, 8, 9...\n\nAfter a number ending in 9, the ones start again at 0 and the tens go up by one: 29, **30**; 99, **100**; 109, **110**."),
  gen(r, level, p = {}) {
    const dir = p.dir === -1 ? -1 : 1, max = p.max || 10;
    const len = L(level, [3, 3, 4, 4, 5]);
    const hi = Math.max(len + 2, span(level, max));
    let start;
    if (level >= 4 && max >= 20) {
      const t = 10 * r.int(1, Math.max(1, Math.floor((dir === 1 ? hi - 2 : hi - len) / 10))); // cross a ten
      const off = r.int(0, Math.min(len - 1, 2));
      start = dir === 1 ? t - len + off : t + len - off;
      if (dir === 1 && start < 0) start = 0;
    } else {
      const lo = Math.max(dir === 1 ? (max > 20 ? Math.round(hi / 3) : 1) : len, 0);
      start = dir === 1 ? r.int(Math.min(lo, hi - len), hi - len) : r.int(Math.min(Math.max(lo, len + 1), hi), hi);
    }
    if (dir === -1 && start - len < 0) start = len;
    const blank = level >= 4 ? r.int(1, len) : len;
    const seq = range(0, len).map((i) => start + dir * i);
    const ans = seq[blank];
    const shown = seq.map((v, i) => (i === blank ? "\\blank" : String(v))).join(", ");
    const word = dir === 1 ? "on" : "back";
    return {
      q: `Count ${word}. What number goes in the box?\n\n${m(shown)}`,
      a: num(ans), data: { start, dir, len, blank },
      hints: [`Each number is one ${dir === 1 ? "more" : "less"} than the number before it.`,
        `The number before the box is ${seq[blank - 1]}. What comes just ${dir === 1 ? "after" : "before"} it when you count?`],
      steps: [`Say the numbers in order: ${seq.join(", ")}.`, `The missing number is **${ans}**.`],
    };
  },
};

G["e.beforeAfter"] = {
  lesson: "The number **just after** a number is one more: just after 6 comes 7.\n\nThe number **just before** a number is one less: just before 6 comes 5.\n\nA number **between** two others sits in the middle when you count: 6 is between 5 and 7.\n\nIf you get stuck, count up from a smaller number you know and listen for the numbers around it.",
  gen(r, level, p = {}) {
    const max = p.max || 10;
    const kinds = p.kind && p.kind !== "mixed" ? [p.kind] : ["after", "before", "between"];
    const kind = r.pick(kinds);
    const hi = Math.max(4, span(level, max));
    let ref;
    if (level >= 4 && max >= 50) {
      const t = 10 * r.int(1, Math.floor((hi - 1) / 10));
      ref = kind === "after" ? t - 1 : kind === "before" ? t : t - 1 - r.int(0, 1);
    } else ref = kind === "before" ? r.int(1, hi) : r.int(Math.min(max > 20 ? Math.round(hi / 3) : 0, hi - 2), hi - (kind === "between" ? 2 : 1));
    let q, ans, hints;
    if (kind === "after") { ans = ref + 1; q = `What number comes just **after** ${m(ref)}?`; hints = ["\"Just after\" means one more.", `Count: ..., ${ref}, ___`]; }
    else if (kind === "before") { ans = ref - 1; q = `What number comes just **before** ${m(ref)}?`; hints = ["\"Just before\" means one less.", `Count up to ${ref}. Which number did you say right before it?`]; }
    else { ans = ref + 1; q = `What number is **between** ${m(ref)} and ${m(ref + 2)}?`; hints = ["Count from the smaller number to the bigger one.", `Count: ${ref}, ___, ${ref + 2}.`]; }
    return { q, a: num(ans), hints, data: { ref, kind }, steps: [kind === "before" ? `Count: ${ans}, ${ref}.` : `Count: ${ref}, ${ref + 1}${kind === "between" ? `, ${ref + 2}` : ""}.`, `The answer is **${ans}**.`] };
  },
};

G["e.compareGroups"] = {
  lesson: "To compare two groups, find out which has **more** and which has **fewer**.\n\nOne way: count each group and compare the numbers. The bigger number has more.\n\nAnother way: match the things in pairs, one from each group. The group with things left over has more. If nothing is left over, the groups have **the same** number.",
  gen(r, level, p = {}) {
    const ask = p.ask === "more" || p.ask === "fewer" ? p.ask : r.pick(["more", "fewer"]);
    const hi = L(level, [5, 6, 8, 10, 10]), dmin = L(level, [3, 2, 2, 1, 1]);
    const [s1, s2] = r.sample(OBJ_KEYS, 2);
    let a, b;
    if (level >= 4 && r.chance(0.2)) { a = b = r.int(2, hi); }
    else { a = r.int(1, hi - dmin); b = a + r.int(dmin, hi - a); if (r.chance(0.5)) [a, b] = [b, a]; }
    const correct = a === b ? "same" : (a > b) === (ask === "more") ? "A" : "B";
    const label = (v) => (v === "A" ? `The ${OBJ[s1]}` : v === "B" ? `The ${OBJ[s2]}` : "They have the same number");
    return mc(r, {
      q: `Which group has **${ask}**?`, correct, wrongs: ["A", "B", "same"].filter((x) => x !== correct), n: 3, label,
      visual: { type: "objects", groups: [{ n: a, shape: s1 }, { n: b, shape: s2 }] },
      hints: [`Count the ${OBJ[s1]}. Then count the ${OBJ[s2]}.`, `${ask === "more" ? "More" : "Fewer"} means the ${ask === "more" ? "bigger" : "smaller"} number. Or match them in pairs and see which has some left over.`],
      steps: [`There are ${a} ${OBJ[s1]} and ${b} ${OBJ[s2]}.`, a === b ? "The numbers are equal, so they have the same number." : `${Math.max(a, b)} is more than ${Math.min(a, b)}, so the answer is: **${label(correct).toLowerCase()}**.`],
      data: { a, b, s1, s2, ask },
    });
  },
};

G["e.compareNum"] = {
  lesson: (p = {}) => (p.mode === "symbol"
    ? "We compare numbers with three signs: **>** means *is greater than*, **<** means *is less than* and **=** means *is equal to*.\n\nThe wide, open side of > or < always faces the bigger number, and the point faces the smaller one: $9 > 4$ and $4 < 9$.\n\nFor numbers with more digits, compare the **biggest place first**. If those digits are equal, move one place to the right and compare again."
    : "A number that comes **later** when you count is **greater**. A number that comes **earlier** is **less**.\n\nOn a number line, greater numbers are further to the right.\n\nTo find the greatest of several numbers, compare two at a time and keep the bigger one."),
  gen(r, level, p = {}) {
    const max = p.max || 10, mode = p.mode || "symbol";
    const hi = Math.max(5, span(level, max, [0.3, 0.5, 0.7, 1, 1]));
    if (mode === "symbol") {
      let a, b;
      if (level >= 3 && r.chance(0.12)) { a = b = r.int(0, hi); }
      else {
        const [f1, f2] = L(level, [[0.3, 1], [0.15, 0.6], [0, 0.3], [0, 0.1], [0, 0.05]]);
        const d = r.int(Math.max(1, Math.round(hi * f1)), Math.max(1, Math.round(hi * f2)));
        a = r.int(0, hi - d); b = a + d;
        if (level >= 4 && max >= 100 && a >= 10 && r.chance(0.3)) { const s = String(b).split("").reverse().join(""); if (Number(s) !== b && s[0] !== "0") a = Number(s); }
        if (r.chance(0.5)) [a, b] = [b, a];
      }
      const sym = a > b ? ">" : a < b ? "<" : "=";
      const da = String(a), db = String(b);
      let why;
      if (a === b) why = "Both numbers are the same.";
      else if (da.length !== db.length) why = `${da.length > db.length ? a : b} has more digits, so it is greater.`;
      else { let i = 0; while (da[i] === db[i]) i++; const pl = PLACES[da.length - 1 - i]; why = `Compare the ${pl}: ${da[i]} ${da[i] > db[i] ? ">" : "<"} ${db[i]}.`; }
      return {
        q: `Compare. Choose ${m(">")}, ${m("<")} or ${m("=")}.\n\n${m(`${a} \\blank ${b}`)}`, a: { kind: "compare", value: sym }, keypad: "compare",
        hints: [a >= 10 || b >= 10 ? "Start with the biggest place (the left-most digit)." : "Which number comes later when you count?", "The open side of the sign faces the bigger number."],
        steps: [why, `So ${m(`${a} ${sym} ${b}`)}.`], data: { a, b, mode },
      };
    }
    const count = L(level, [2, 2, 3, 3, 4]);
    const ask = p.ask || r.pick(["greater", "less"]);
    const w = Math.min(hi, Math.max(count + 1, Math.round(hi * L(level, [1, 1, 0.5, 0.3, 0.2]))));
    const base = r.int(0, hi - w);
    const nums = r.sample(range(base, base + w), count);
    const correct = ask === "greater" ? Math.max(...nums) : Math.min(...nums);
    const word = count === 2 ? ask : ask === "greater" ? "greatest" : "least";
    return mc(r, {
      q: `Which number is the **${word}**?`, correct, wrongs: nums.filter((x) => x !== correct), n: count,
      hints: ["Think about where each number is when you count from 0.", ask === "greater" ? "The greater number is said later." : "The lesser number is said earlier."],
      steps: [`In counting order: ${nums.slice().sort((x, y) => x - y).join(", ")}.`, `The ${word} is **${correct}**.`], data: { nums, ask, mode },
    });
  },
};

G["e.orderNums"] = {
  lesson: "To put numbers **in order from least to greatest**, find the smallest number first, write it, then find the smallest of what is left, and so on.\n\nFor big numbers compare the hundreds first, then the tens, then the ones.\n\n**Greatest to least** is the same list read backwards.",
  gen(r, level, p = {}) {
    const max = p.max || 20, count = L(level, [3, 3, 4, 4, 5]);
    const hi = Math.max(count + 2, span(level, max));
    let nums;
    if (level >= 4 && max >= 100) {
      const ds = r.sample(range(1, 9), 3);
      const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((pm) => Number(pm.map((i) => ds[i]).join("")));
      nums = r.sample(perms, count);
      if (max < 1000) nums = nums.map((x) => Math.floor(x / 10));
      nums = [...new Set(nums)];
      while (nums.length < count) { const x = r.int(10, hi); if (!nums.includes(x)) nums.push(x); }
    } else nums = r.sample(range(Math.round(hi / 4), hi), count);
    const dir = level >= 3 && r.chance(0.35) ? "desc" : "asc";
    const sorted = nums.slice().sort((x, y) => (dir === "asc" ? x - y : y - x));
    return {
      q: `Put these numbers in order from **${dir === "asc" ? "least to greatest" : "greatest to least"}**.\n\n${m(nums.join(", \\quad "))}`,
      a: { kind: "list", items: sorted.map((v) => num(v)) }, prompt: "Order:",
      hints: [dir === "asc" ? "Find the smallest number first." : "Find the biggest number first.", "Compare the left-most digits first, then the next digits."],
      steps: [`${dir === "asc" ? "Smallest" : "Biggest"} first: ${sorted.join(", ")}.`, `Answer: **${sorted.join(", ")}**.`], data: { nums, dir },
    };
  },
};

G["e.ordinal"] = {
  lesson: "**Ordinal numbers** tell the position of something in a line: first, second, third, fourth, fifth...\n\nAlways check where the line starts. In this app we start at the **left**, the same way we read.\n\nTo find the fourth thing, point and count \"first, second, third, fourth\" and stop.",
  gen(r, level, p = {}) {
    const maxPos = p.maxPos || 5;
    const n = clamp(Math.round(maxPos * L(level, [0.5, 0.6, 0.75, 0.9, 1])), 3, 10);
    const names = r.sample(ROW_SHAPES, n);
    const items = names.map((name) => ({ name, color: r.pick(COLORS) }));
    const pos = r.int(1, n);
    const mode = level <= 2 ? "which" : r.pick(["which", "position"]);
    const visual = { type: "shapes", items };
    if (mode === "which") {
      return mc(r, {
        q: `Start at the **left**. Which shape is **${ORD[pos - 1]}**?`, correct: names[pos - 1], wrongs: names.filter((x, i) => i !== pos - 1), label: cap, visual,
        hints: ["Put your finger on the left-most shape. That one is first.", `Move right one shape at a time: first, second, third... stop at ${ORD[pos - 1]}.`],
        steps: [`Counting from the left: ${names.slice(0, pos).map((x, i) => `${ORD[i]} ${x}`).join(", ")}.`, `The ${ORD[pos - 1]} shape is the **${names[pos - 1]}**.`],
        data: { items: names, pos, mode },
      });
    }
    const target = names[pos - 1];
    return mc(r, {
      q: `Start at the **left**. In which place is the **${target}**?`, correct: ORD[pos - 1], wrongs: nearNums(pos, 1, n, 3).map((k) => ORD[k - 1]), label: cap, visual,
      hints: ["The left-most shape is first.", `Point and count positions until you reach the ${target}.`],
      steps: [`Counting from the left: ${names.slice(0, pos).map((x, i) => `${ORD[i]} ${x}`).join(", ")}.`, `The ${target} is **${ORD[pos - 1]}**.`],
      data: { items: names, pos, mode, target },
    });
  },
};

G["e.placeValue"] = {
  lesson: (p = {}) => ({
    teen: "The numbers 11 to 19 are made of **one ten and some more ones**.\n\n14 is 10 ones and 4 more ones. 19 is 10 ones and 9 more ones.\n\nThe 1 at the front of a teen number stands for the group of ten; the second digit tells the extra ones.",
    hundreds: "Three-digit numbers have **hundreds, tens and ones**. In 352 the 3 means 3 hundreds (300), the 5 means 5 tens (50) and the 2 means 2 ones.\n\nTen ones make a ten, ten tens make a hundred. So 300 is the same as 30 tens.\n\nThe **value** of a digit depends on its place: the 5 in 352 is worth 50, but the 5 in 520 is worth 500.",
  }[p.mode] || "Two-digit numbers are made of **tens** and **ones**. In 47 the 4 means 4 tens (40) and the 7 means 7 ones.\n\nBase-ten blocks show this: a long rod is one ten and a small cube is one one.\n\nIf you have 10 or more ones, bundle 10 of them into a new ten. So 3 tens and 12 ones is the same as 4 tens and 2 ones, which is 42."),
  gen(r, level, p = {}) {
    const mode = p.mode || "tensOnes";
    if (mode === "teen") {
      const o = r.int(L(level, [1, 1, 3, 5, 1]), L(level, [3, 5, 7, 9, 9]));
      const form = level >= 4 && r.chance(0.5) ? "split" : "make";
      const visual = { type: "objects", groups: [{ n: 10, shape: "dot" }, { n: o, shape: "dot", color: "orange" }] };
      if (form === "make") return {
        q: `10 ones and ${o} more ${plural(o, "one", "ones")} make what number?`, a: num(10 + o), visual, data: { o, form },
        hints: ["The first row is a full ten.", `Count on from 10: ${countList(10 + o, 11)}.`],
        steps: [`10 and ${o} more is ${10 + o}.`, `The answer is **${10 + o}**.`],
      };
      return {
        q: `${m(10 + o)} is 10 ones and how many more ones?`, a: num(o), data: { o, form }, visual: level === 4 ? visual : undefined,
        hints: ["A teen number has one group of ten.", `Look at the second digit of ${10 + o}.`],
        steps: [`${10 + o} = 10 + ${o}.`, `So it is 10 ones and **${o}** more ones.`],
      };
    }
    if (mode === "hundreds") {
      let h = r.int(1, 9), t = r.int(level === 1 ? 1 : 0, 9), o = r.int(level === 1 ? 1 : 0, 9);
      const ask = L(level, ["number", "number", "digit", "value", r.pick(["regroup", "tensIn", "value"])]);
      const n = 100 * h + 10 * t + o;
      if (ask === "number") {
        const pic = level === 1;
        return {
          q: pic ? "What number do the blocks show?" : `What number is ${h} hundreds, ${t} tens and ${o} ones?`, a: num(n),
          visual: pic ? { type: "base10", hundreds: h, tens: t, ones: o } : undefined, data: { h, t, o, ask },
          hints: [pic ? "A big flat is 100, a rod is 10, a small cube is 1." : "Write the hundreds digit, then the tens digit, then the ones digit.", `${h} hundreds = ${100 * h}, ${t} tens = ${10 * t}.`],
          steps: [`${100 * h} + ${10 * t} + ${o} = ${n}.`, `The number is **${n}**.`],
        };
      }
      if (ask === "digit") {
        const place = r.pick(["hundreds", "tens", "ones"]);
        const d = { hundreds: h, tens: t, ones: o }[place];
        return {
          q: `What digit is in the **${place}** place of ${m(n)}?`, a: num(d), data: { h, t, o, ask, place },
          hints: ["From the right, the places are ones, tens, hundreds.", `Find the ${place} place in ${n}.`],
          steps: [`${n}: hundreds ${h}, tens ${t}, ones ${o}.`, `The ${place} digit is **${d}**.`],
        };
      }
      if (ask === "value") {
        const [h2, t2, o2] = r.sample(range(1, 9), 3);
        const nn = 100 * h2 + 10 * t2 + o2, i = r.int(0, 2), digit = [h2, t2, o2][i], val = digit * 10 ** (2 - i);
        return {
          q: `What is the **value** of the digit ${m(digit)} in ${m(nn)}?`, a: num(val), data: { h: h2, t: t2, o: o2, ask, place: PLACES[2 - i] },
          hints: [`Which place is the ${digit} in?`, "A digit in the tens place is worth that many tens; in the hundreds place, that many hundreds."],
          steps: [`The ${digit} is in the ${PLACES[2 - i]} place.`, `Its value is ${digit} ${PLACES[2 - i]} = **${val}**.`],
        };
      }
      if (ask === "tensIn") {
        return {
          q: `How many tens make ${m(100 * h)}?`, a: num(10 * h), data: { h, t: 0, o: 0, ask },
          hints: ["One hundred is the same as 10 tens.", `So ${h} hundreds is ${h} groups of 10 tens.`],
          steps: [`${100 * h} = ${h} hundreds = ${h} × 10 tens.`, `That is **${10 * h}** tens.`],
        };
      }
      t = r.int(10, 19); h = r.int(1, 8);
      const total = 100 * h + 10 * t + o;
      return {
        q: `What number is ${h} hundreds, ${t} tens and ${o} ones?`, a: num(total), data: { h, t, o, ask: "regroup" },
        hints: [`${t} tens is more than 9 tens. Ten tens make 1 hundred.`, `${t} tens = 1 hundred and ${t - 10} tens.`],
        steps: [`${100 * h} + ${10 * t} + ${o}`, `= ${100 * h} + ${10 * t + o} = **${total}**.`],
      };
    }
    // tens & ones
    const ask = L(level, ["number", "number", "tens", r.pick(["tens", "ones"]), r.pick(["regroup", "ones", "tens"])]);
    const t = r.int(1, L(level, [5, 9, 9, 9, 8])), o = ask === "regroup" ? r.int(10, 19) : r.int(0, 9);
    const n = 10 * t + o;
    if (ask === "number" || ask === "regroup") {
      const pic = level === 1;
      return {
        q: pic ? "What number do the blocks show?" : `What number is ${t} tens and ${o} ones?`, a: num(n), data: { t, o, ask },
        visual: pic ? { type: "base10", hundreds: 0, tens: t, ones: o } : undefined,
        hints: [pic ? "Each rod is 10. Each small cube is 1." : `${t} tens is ${10 * t}.`, o >= 10 ? `${o} ones is 1 more ten and ${o - 10} ones.` : `Count on ${o} from ${10 * t}.`],
        steps: [`${10 * t} + ${o} = ${n}.`, `The number is **${n}**.`],
      };
    }
    return {
      q: `How many **${ask}** are in ${m(n)}?`, a: num(ask === "tens" ? t : o), data: { t, o, ask },
      hints: ["In a two-digit number the left digit is tens and the right digit is ones.", `${n} = ${10 * t} + ${o}.`],
      steps: [`${n} is ${t} tens and ${o} ones.`, `So there are **${ask === "tens" ? t : o}** ${ask}.`],
    };
  },
};

G["e.expanded"] = {
  lesson: "**Expanded form** splits a number into the value of each digit: $347 = 300 + 40 + 7$.\n\nEach part is a digit times its place: 3 hundreds, 4 tens, 7 ones.\n\nA zero digit adds nothing, so $405 = 400 + 5$. The parts can be added in any order and still make the same number.",
  gen(r, level, p = {}) {
    const digits = p.digits || 3;
    const ds = range(1, digits).map((_, i) => (i === 0 ? r.int(1, 9) : r.int(1, 9)));
    if (level >= 4 && digits === 3 && r.chance(0.6)) ds[r.int(1, 2)] = 0;
    const n = Number(ds.join(""));
    let parts = ds.map((d, i) => d * 10 ** (digits - 1 - i)).filter((v) => v > 0);
    if (level === 5) parts = r.shuffle(parts.slice());
    const form = level === 1 ? "sum" : level === 5 ? r.pick(["sum", "part"]) : "part";
    const missing = form === "part" ? (level === 2 ? 1 % parts.length : r.int(0, parts.length - 1)) : -1;
    const shown = parts.map((v, i) => (i === missing ? null : v));
    const tex = (arr) => arr.map((v) => (v === null ? "\\blank" : String(v))).join(" + ");
    const ans = form === "sum" ? sum(parts) : parts[missing];
    return {
      q: form === "sum" ? `What number is this?\n\n${m(`${tex(shown)} = \\blank`)}` : `Fill in the missing part.\n\n${m(`${n} = ${tex(shown)}`)}`,
      a: num(ans), data: { n, shown, form },
      hints: form === "sum" ? ["Each part gives one digit: hundreds, tens or ones.", "Write the digits in place order: hundreds, tens, ones. Use 0 for a missing place."]
        : [`Write the value of each digit of ${n}.`, `Which place value is not shown yet?`],
      steps: [`${n} = ${ds.map((d, i) => `${d} ${PLACES[digits - 1 - i]}`).join(", ")}.`, `In expanded form: ${m(parts.join(" + "))}.`, `The answer is **${ans}**.`],
    };
  },
};

G["e.skipCount"] = {
  lesson: (p = {}) => `**Skip counting** means counting by jumps of the same size instead of by ones. Counting by ${p.by || 2}s: ${range(1, 5).map((i) => i * (p.by || 2)).join(", ")}, ...\n\nEach number is ${p.by || 2} more than the one before it. Skip counting is a fast way to count things that come in groups, like pairs of socks (2s), fingers on hands (5s) or dimes (10s).\n\n${(p.by || 2) >= 10 ? `When counting by ${p.by}s, only the ${p.by === 10 ? "tens" : "hundreds"} digit changes until it rolls over.` : (p.by === 5 ? "Counting by 5s, the numbers always end in 5 or 0." : "Counting by 2s from 0, the numbers always end in 0, 2, 4, 6 or 8.")}`,
  gen(r, level, p = {}) {
    const by = p.by || 2, max = p.max || 100;
    const len = L(level, [3, 3, 4, 4, 4]);
    const hi = Math.max(by * (len + 2), span(level, max));
    let start;
    if (p.any && level >= 2) start = r.int(1, Math.max(1, hi - by * len));
    else start = level === 1 ? by * r.int(0, 1) : by * r.int(0, Math.max(0, Math.floor((hi - by * len) / by)));
    const blank = level >= 4 ? r.int(1, len) : len;
    const seq = range(0, len).map((i) => start + by * i);
    const ans = seq[blank];
    return {
      q: `Count by **${by}s**. What number goes in the box?\n\n${m(seq.map((v, i) => (i === blank ? "\\blank" : v)).join(", "))}`,
      a: num(ans), data: { start, by, len, blank },
      hints: [`Each jump adds ${by}.`, `The number before the box is ${seq[blank - 1]}. Add ${by}.`],
      steps: [`${seq[blank - 1]} + ${by} = ${ans}.`, `The missing number is **${ans}**.`],
    };
  },
};

G["e.numPattern"] = {
  lesson: "In a **number pattern** the numbers follow a rule, like \"add 3 each time\" or \"take away 2 each time\".\n\nTo find the rule, look at how much the numbers change from one to the next. If they go up, the rule adds; if they go down, it subtracts.\n\nOnce you know the rule, use it to find the next number or a missing one. Check the rule works for **every** step, not just the first.",
  gen(r, level, p = {}) {
    const step = r.pick(L(level, [[1, 2], [2, 3, 5], [3, 4, 5, 10], [4, 6, 7, 9], [6, 7, 8, 9, 11, 12, 15]]));
    const dir = level >= 3 && r.chance(0.4) ? -1 : 1;
    const len = 4;
    const start = dir === 1 ? r.int(1, 10 * level) : r.int(step * len, step * len + 10 * level);
    const seq = range(0, len).map((i) => start + dir * step * i);
    const mode = level >= 2 && r.chance(0.35) ? "rule" : "next";
    const rule = `${dir === 1 ? "add" : "subtract"} ${step}`;
    if (mode === "rule") {
      return mc(r, {
        q: `What is the rule for this pattern?\n\n${m(seq.slice(0, len).join(", "))}`, correct: rule,
        wrongs: [`add ${step + 1}`, `${dir === 1 ? "subtract" : "add"} ${step}`, step > 1 ? `${dir === 1 ? "add" : "subtract"} ${step - 1}` : `add ${step + 2}`, `${dir === 1 ? "add" : "subtract"} ${step * 2}`], label: cap,
        hints: ["Do the numbers go up or down?", `Find the difference: ${seq[0]} to ${seq[1]}.`],
        steps: [`${seq[0]} to ${seq[1]} is a change of ${dir === 1 ? "+" : "−"}${step}; every step is the same.`, `The rule is **${rule}**.`],
        data: { start, step, dir, len, mode, blank: -1 },
      });
    }
    const blank = level >= 4 && r.chance(0.5) ? r.int(1, len - 1) : len;
    const shown = seq.map((v, i) => (i === blank ? "\\blank" : v)).join(", ");
    return {
      q: `Find the missing number in the pattern.\n\n${m(shown)}`, a: num(seq[blank]), data: { start, step, dir, len, mode, blank },
      hints: ["Look at two numbers next to each other. How much do they change?", `The rule is ${rule}.`],
      steps: [`Rule: ${rule}.`, blank === 0 ? "" : `${seq[blank - 1]} ${dir === 1 ? "+" : "−"} ${step} = ${seq[blank]}.`, `The missing number is **${seq[blank]}**.`].filter(Boolean),
    };
  },
};

/* ================================================= GEOMETRY & POSITION */

const SHAPE_INFO = {
  circle: { sides: 0, desc: "round, with no straight sides and no corners" },
  oval: { sides: 0, desc: "round like a stretched circle (an egg shape), with no corners" },
  triangle: { sides: 3, desc: "3 straight sides and 3 corners" },
  square: { sides: 4, desc: "4 equal sides and 4 square corners" },
  rectangle: { sides: 4, desc: "4 sides and 4 square corners, with two long sides and two short sides" },
  rhombus: { sides: 4, desc: "4 equal sides, leaning over like a diamond" },
  trapezoid: { sides: 4, desc: "4 sides, with just one pair of sides that run in the same direction" },
  parallelogram: { sides: 4, desc: "4 sides, with two pairs of matching sides that lean over" },
  kite: { sides: 4, desc: "4 sides: two short sides on top and two long sides below" },
  pentagon: { sides: 5, desc: "5 straight sides and 5 corners" },
  hexagon: { sides: 6, desc: "6 straight sides and 6 corners" },
  octagon: { sides: 8, desc: "8 straight sides and 8 corners, like a stop sign" },
  star: { sides: 10, desc: "5 pointy tips" },
  heart: { sides: 0, desc: "two round bumps on top and a point at the bottom" },
};
const CLUES = {
  triangle: "I have 3 straight sides and 3 corners.",
  square: "I have 4 sides that are all the same length and 4 square corners.",
  rectangle: "I have 4 square corners. Two of my sides are long and two are short.",
  rhombus: "I have 4 sides all the same length, but my corners are not square.",
  trapezoid: "I have 4 sides. Only one pair of my sides run in the same direction.",
  pentagon: "I have 5 straight sides and 5 corners.",
  hexagon: "I have 6 straight sides and 6 corners.",
  octagon: "I have 8 straight sides and 8 corners.",
  circle: "I am round. I have no straight sides and no corners.",
};
const SHAPE_POOLS = {
  pk: [["circle", "square", "triangle"], ["rectangle"], ["oval"], ["star"], ["heart"]],
  k: [["circle", "square", "triangle", "rectangle"], ["hexagon"], ["oval"], ["rhombus"], ["pentagon"]],
  g1: [["circle", "square", "triangle", "rectangle", "hexagon"], ["trapezoid"], ["octagon", "pentagon"], ["parallelogram", "rhombus"], ["kite"]],
  g2: [["triangle", "square", "circle"], ["rectangle", "pentagon"], ["hexagon"], ["rhombus", "octagon"], ["trapezoid"]],
};
const poolFor = (set, level) => SHAPE_POOLS[set].slice(0, level).flat();

G["e.shape2d"] = {
  lesson: (p = {}) => (p.mode === "clue"
    ? "Shapes are named by their **attributes**: how many sides and corners (vertices) they have, whether the sides are equal, and whether the corners are square.\n\nA triangle has 3 sides, a quadrilateral has 4, a pentagon 5, a hexagon 6 and an octagon 8.\n\nAmong the 4-sided shapes: a **square** has equal sides and square corners, a **rectangle** has square corners, and a **rhombus** has equal sides but slanted corners."
    : "Flat shapes have names. A **circle** is perfectly round. A **triangle** has 3 sides. A **square** has 4 equal sides; a **rectangle** has 4 sides with two long and two short.\n\nTo name a shape, count its straight sides and corners. Size, colour and which way it is turned do **not** change its name: a big blue triangle and a tiny red upside-down triangle are both triangles."),
  gen(r, level, p = {}) {
    const set = p.set || "k", mode = p.mode || "name";
    const pool = poolFor(set, level);
    const name = level > 1 && r.chance(0.5) ? r.pick(SHAPE_POOLS[set][level - 1]) : r.pick(pool);
    const extra = Object.keys(mode === "clue" ? CLUES : SHAPE_INFO);
    const wrongs = r.shuffle(pool.filter((x) => x !== name)).concat(r.shuffle(extra.filter((x) => x !== name)));
    if (mode === "clue") {
      return mc(r, {
        q: `What shape am I?\n\n*${CLUES[name]}*`, correct: name, wrongs: wrongs.filter((x) => CLUES[x]), label: cap,
        hints: ["Count the sides in the clue first.", SHAPE_INFO[name].sides === 4 ? "Several shapes have 4 sides. Look at the extra clues about the sides and corners." : "Which shape has exactly that many sides?"],
        steps: [`A ${name} has ${SHAPE_INFO[name].desc}.`, `I am a **${name}**.`], data: { name, mode },
      });
    }
    return mc(r, {
      q: "What is the name of this shape?", correct: name, wrongs, label: cap, visual: { type: "shape", name, color: r.pick(COLORS) },
      hints: ["Count the straight sides and the corners.", `This shape is ${SHAPE_INFO[name].desc}.`],
      steps: [`It is ${SHAPE_INFO[name].desc}.`, `It is a **${name}**.`], data: { name, mode },
    });
  },
};

G["e.shapeAttr"] = {
  lesson: "A **side** is a straight line on the edge of a flat shape. A **corner** (also called a vertex) is where two sides meet.\n\nTrace around the shape with your finger, counting each side as you go. Then go round again and count the corners.\n\nFor shapes made of straight sides, the number of corners always equals the number of sides. A circle has no straight sides and no corners.",
  gen(r, level, p = {}) {
    const attr = p.attr || "sides";
    const pool = [["triangle", "square"], ["rectangle"], ["pentagon", "rhombus"], ["hexagon", "trapezoid"], ["octagon", "parallelogram"]].slice(0, level).flat();
    const name = r.pick(pool.slice(-3));
    const n = SHAPE_INFO[name].sides;
    const pic = level <= 3 || r.chance(0.5);
    return {
      q: pic ? `How many **${attr}** does this ${name} have?` : `How many **${attr}** does a ${name} have?`, a: num(n),
      visual: pic ? { type: "shape", name, color: r.pick(COLORS) } : undefined, data: { name, attr },
      hints: [attr === "sides" ? "A side is a straight edge." : "A corner is where two sides meet.", `Put your finger on one ${attr === "sides" ? "side" : "corner"} and count around the shape until you get back to the start.`],
      steps: [`A ${name} has ${SHAPE_INFO[name].desc}.`, `It has **${n}** ${attr}.`],
    };
  },
};

const SOLID_INFO = {
  sphere: { label: "sphere", like: "a ball", faces: 0 },
  cube: { label: "cube", like: "a dice or a toy block", faces: 6, edges: 12, vertices: 8 },
  cylinder: { label: "cylinder", like: "a can of soup", faces: 2 },
  cone: { label: "cone", like: "an ice-cream cone or a party hat", faces: 1 },
  pyramid: { label: "pyramid", like: "a tent with a square floor", faces: 5, edges: 8, vertices: 5 },
  prism: { label: "rectangular prism", like: "a cereal box or a brick", faces: 6, edges: 12, vertices: 8 },
};
const FLATS = ["circle", "square", "triangle", "rectangle", "hexagon", "oval"];
G["e.shape3d"] = {
  lesson: (p = {}) => (p.mode === "faces"
    ? "Solid shapes have **faces** (the flat surfaces), **edges** (where two faces meet) and **vertices** (corners where edges meet).\n\nA cube has 6 square faces, 12 edges and 8 vertices. A square pyramid has 5 faces: a square base and 4 triangles.\n\nA cylinder has 2 flat faces (circles) and a cone has 1. Their curved surfaces are not counted as flat faces."
    : "**Flat** (2-D) shapes lie flat on paper: circle, square, triangle. **Solid** (3-D) shapes take up space; you can pick them up and hold them.\n\nSome solids: a **sphere** is like a ball, a **cube** like a dice, a **cylinder** like a can, a **cone** like a party hat, and a **rectangular prism** like a box.\n\nSolid shapes often have flat shapes on them: a cube's faces are squares, and a cylinder's ends are circles."),
  gen(r, level, p = {}) {
    const mode = p.mode || "name";
    if (mode === "faces") {
      const opts = L(level, [[["cube", "faces"], ["prism", "faces"]], [["cube", "faces"], ["pyramid", "faces"], ["prism", "faces"]],
        [["cylinder", "faces"], ["cone", "faces"], ["pyramid", "faces"]], [["cube", "edges"], ["prism", "edges"], ["pyramid", "edges"]],
        [["cube", "vertices"], ["pyramid", "vertices"], ["prism", "edges"], ["pyramid", "edges"]]]);
      const [name, attr] = r.pick(opts);
      const n = SOLID_INFO[name][attr];
      const word = attr === "faces" ? "flat faces" : attr;
      return {
        q: `How many **${word}** does a ${SOLID_INFO[name].label} have?`, a: num(n), visual: { type: "shape", name },
        data: { name, attr, mode },
        hints: [attr === "faces" ? "A flat face is a flat surface you could stand the shape on." : attr === "edges" ? "An edge is a line where two faces meet." : "A vertex is a corner point where edges meet.",
          `Think of ${SOLID_INFO[name].like}. Count the ${word} on the front, then the ones you cannot see at the back.`],
        steps: [`A ${SOLID_INFO[name].label} has ${n} ${word}.`, `Answer: **${n}**.`],
      };
    }
    if (mode === "flat") {
      const askSolid = r.chance(0.5);
      const solids = Object.keys(SOLID_INFO).slice(0, L(level, [2, 3, 4, 5, 6]));
      const pair = { circle: "sphere", square: "cube", rectangle: "prism", triangle: "pyramid" };
      const twin = { sphere: "circle", cube: "square", prism: "rectangle", pyramid: "triangle", cylinder: "circle", cone: "triangle" };
      let one, others;
      if (askSolid) {
        one = r.pick(solids);
        others = r.sample(FLATS.filter((f) => f !== twin[one]), 3);
        if (level >= 4) others[0] = twin[one];
      } else {
        one = r.pick(FLATS);
        others = r.sample(solids.length >= 3 ? solids : Object.keys(SOLID_INFO), 3);
        if (level >= 4) { const tw = Object.keys(twin).find((k) => twin[k] === one); if (tw && !others.includes(tw)) others[0] = tw; }
      }
      const lab = (x) => (SOLID_INFO[x] ? SOLID_INFO[x].label : x);
      const items = r.shuffle([one, ...others]).map((name) => ({ name }));
      return mc(r, {
        q: `Look at the shapes. Which one is **${askSolid ? "solid (3-D)" : "flat (2-D)"}**?`, correct: one, wrongs: others, label: (x) => cap(lab(x)),
        visual: { type: "shapes", items },
        hints: ["Could you pick it up and hold it like a toy? Then it is solid.", askSolid ? "Flat shapes like circles and squares lie flat on paper." : "Solids like balls, cans and boxes take up space."],
        steps: [`The ${lab(one)} is ${askSolid ? "solid" : "flat"}; the others are ${askSolid ? "flat" : "solid"}.`, `Answer: **${lab(one)}**.`],
        data: { one, others, askSolid, mode },
      });
    }
    const pool = ["sphere", "cube", "cylinder", "cone", "pyramid", "prism"].slice(0, level + 1);
    const name = r.pick(pool.slice(-2));
    return mc(r, {
      q: "What is the name of this solid shape?", correct: name, wrongs: Object.keys(SOLID_INFO).filter((x) => x !== name), label: (x) => cap(SOLID_INFO[x].label),
      visual: { type: "shape", name },
      hints: ["Think of a real object with this shape.", `It looks like ${SOLID_INFO[name].like}.`],
      steps: [`It looks like ${SOLID_INFO[name].like}.`, `It is a **${SOLID_INFO[name].label}**.`], data: { name, mode },
    });
  },
};

G["e.position"] = {
  lesson: "**Position words** tell where something is: left, right, between, above, below, top, bottom.\n\n**Left** and **right** are from your point of view as you look at the picture. \"Just to the left of\" means right next to it on the left side.\n\nSomething **between** two things has one on each side. **Above** means higher up; **below** means lower down.",
  gen(r, level, p = {}) {
    const vertical = p.vertical && r.chance(0.5);
    const n = L(level, [3, 4, 4, 5, 6]);
    const items = r.sample(ROW_SHAPES, n);
    const rels = vertical ? L(level, [["top", "bottom"], ["top", "bottom", "above", "below"], ["above", "below"], ["above", "below"], ["above", "below"]])
      : L(level, [["farLeft", "farRight"], ["farLeft", "farRight", "leftOf", "rightOf"], ["leftOf", "rightOf", "between"], ["leftOf", "rightOf", "between"], ["between", "leftOf", "rightOf"]]);
    const rel = r.pick(rels);
    let ref = 0, ans, q, hint;
    if (rel === "farLeft" || rel === "top") { ans = items[0]; q = rel === "top" ? "Which shape is at the **top**?" : "Which shape is at the **far left**?"; hint = rel === "top" ? "The top is the highest place." : "Left is the side you start reading from."; }
    else if (rel === "farRight" || rel === "bottom") { ans = items[n - 1]; q = rel === "bottom" ? "Which shape is at the **bottom**?" : "Which shape is at the **far right**?"; hint = rel === "bottom" ? "The bottom is the lowest place." : "Right is the side where reading ends."; }
    else if (rel === "leftOf" || rel === "above") { ref = r.int(1, n - 1); ans = items[ref - 1]; q = rel === "above" ? `Which shape is just **above** the ${items[ref]}?` : `Which shape is just **to the left of** the ${items[ref]}?`; hint = `Find the ${items[ref]} first. Then look one step ${rel === "above" ? "up" : "to the left"}.`; }
    else if (rel === "rightOf" || rel === "below") { ref = r.int(0, n - 2); ans = items[ref + 1]; q = rel === "below" ? `Which shape is just **below** the ${items[ref]}?` : `Which shape is just **to the right of** the ${items[ref]}?`; hint = `Find the ${items[ref]} first. Then look one step ${rel === "below" ? "down" : "to the right"}.`; }
    else { ref = r.int(1, n - 2); ans = items[ref]; q = `Which shape is **between** the ${items[ref - 1]} and the ${items[ref + 1]}?`; hint = `Find the ${items[ref - 1]} and the ${items[ref + 1]}. Look in the middle.`; }
    const visual = vertical ? { type: "table", head: ["Top to bottom"], rows: items.map((x) => [cap(x)]) } : { type: "shapes", items: items.map((name) => ({ name })) };
    return mc(r, {
      q, correct: ans, wrongs: items.filter((x) => x !== ans), label: cap, visual,
      hints: [hint, vertical ? "The list goes from the top down." : "The row goes from left to right."],
      steps: [`${vertical ? "From top to bottom" : "From left to right"}: ${items.join(", ")}.`, `The answer is the **${ans}**.`],
      data: { items, rel, ref, vertical: !!vertical },
    });
  },
};

const PAT_POOLS = [["AB"], ["AB", "AAB"], ["AB", "ABB", "AAB"], ["ABB", "AAB", "ABC"], ["ABC", "AABB"], ["AABB", "ABCD", "ABBC"], ["ABCD", "AABB", "ABBC", "AABC"]];
const PAT_SHAPES = ["circle", "square", "triangle", "star", "heart"];
G["e.pattern"] = {
  lesson: "A **pattern** is something that repeats again and again. The part that repeats is called the **core** or **unit**.\n\nIn red, blue, red, blue... the core is *red, blue* (an AB pattern). In circle, circle, square, circle, circle, square... the core is *circle, circle, square* (AAB).\n\nTo find what comes next, say the pattern out loud, find the core, and keep it going.",
  gen(r, level, p = {}) {
    const unit = r.pick(PAT_POOLS[Math.min(PAT_POOLS.length - 1, level - 1 + (p.off || 0))]);
    const letters = [...new Set(unit.split(""))];
    const shapes = r.sample(PAT_SHAPES, letters.length);
    const colors = r.sample(COLORS, letters.length);
    const sameShape = level <= 2 && r.chance(0.3);
    const tokens = {};
    letters.forEach((c, i) => { tokens[c] = `${colors[i]}-${sameShape ? shapes[0] : shapes[i]}`; });
    const len = unit.length * 2 + r.int(1, unit.length);
    const blank = (level === 5 || (p.off || 0) >= 2 && level >= 4) && r.chance(0.5) ? r.int(unit.length, len - 2) : len - 1;
    const seq = range(0, len - 1).map((i) => tokens[unit[i % unit.length]]);
    const ans = seq[blank];
    const extraTok = [];
    for (const c of COLORS) for (const s of PAT_SHAPES) { const t = `${c}-${s}`; if (!Object.values(tokens).includes(t)) extraTok.push(t); }
    const label = (t) => cap(t.replace("-", " "));
    return mc(r, {
      q: blank === len - 1 ? "What comes next in the pattern?" : "What is missing from the pattern?", correct: ans,
      wrongs: [...Object.values(tokens).filter((t) => t !== ans), ...r.sample(extraTok, 3)], label,
      visual: { type: "pattern", items: seq.map((t, i) => (i === blank ? "?" : t)) },
      hints: ["Say the pattern out loud from the start.", `The part that repeats is: ${unit.split("").map((c) => tokens[c].replace("-", " ")).join(", ")}.`],
      steps: [`The core is ${unit.split("").map((c) => tokens[c].replace("-", " ")).join(", ")} (an ${unit} pattern).`, `So the ${blank === len - 1 ? "next" : "missing"} one is **${ans.replace("-", " ")}**.`],
      data: { unit, tokens, len, blank },
    });
  },
};

G["e.oddOneOut"] = {
  lesson: "We can **sort** things by what they have in common, such as shape or colour.\n\nTo find the one that **does not belong**, look for what most of the things share. Are they all the same shape? All the same colour?\n\nThe odd one out is the thing that is different from all the others in that way.",
  gen(r, level, p = {}) {
    const n = L(level, [3, 4, 4, 5, 5]);
    const by = level <= 2 ? "shape" : r.pick(["shape", "color"]);
    const odd = r.int(0, n - 1);
    let items;
    const shapes6 = ["circle", "square", "triangle", "star", "heart", "rectangle", "oval", "hexagon"];
    if (by === "shape") {
      const [base, other] = r.sample(shapes6, 2);
      const cols = r.sample(COLORS, n);
      items = range(0, n - 1).map((i) => ({ name: i === odd ? other : base, color: cols[i] }));
    } else {
      const [base, other] = r.sample(COLORS, 2);
      const shs = r.sample(shapes6, n);
      items = range(0, n - 1).map((i) => ({ name: shs[i], color: i === odd ? other : base }));
    }
    const label = (it) => cap(`${it.color} ${it.name}`);
    return mc(r, {
      q: "Which one does **not** belong?", correct: items[odd], wrongs: items.filter((_, i) => i !== odd), label,
      visual: { type: "shapes", items },
      hints: ["What do most of the shapes have in common?", by === "shape" ? "Look at the shapes, not the colours." : "Look at the colours, not the shapes."],
      steps: [by === "shape" ? `All the others are ${items[(odd + 1) % n].name}s.` : `All the others are ${items[(odd + 1) % n].color}.`, `The ${items[odd].color} ${items[odd].name} is different, so it does not belong.`],
      data: { items, by },
    });
  },
};

G["e.sortCount"] = {
  lesson: "**Sorting** means putting things into groups that are alike, for example all the circles together, or all the blue things together.\n\nAfter sorting, count each group. Touch each item once so you do not count it twice.\n\nSorting helps us answer questions like \"How many are red?\" or \"Which kind is there the most of?\"",
  gen(r, level, p = {}) {
    const n = L(level, [4, 5, 7, 9, 12]) + (p.big ? 2 : 0);
    const kinds = r.sample(["circle", "square", "triangle", "star", "heart"], L(level, [2, 2, 3, 3, 3]));
    const cols = r.sample(COLORS, L(level, [2, 2, 2, 3, 3]));
    const items = range(1, n).map(() => ({ name: r.pick(kinds), color: r.pick(cols) }));
    const key = level >= 3 && r.chance(0.5) ? "color" : "name";
    const val = r.pick(items)[key];
    const ans = items.filter((it) => it[key] === val).length;
    const what = key === "name" ? `${val}s` : `shapes that are ${val}`;
    return {
      q: key === "name" ? `How many **${val}s** are there?` : `How many shapes are **${val}**?`, a: num(ans), visual: { type: "shapes", items },
      hints: [`Look only at the ${what}. Ignore the others.`, "Point to each one as you count it."],
      steps: [`Counting the ${what}: ${countList(ans)}.`, `There ${ans === 1 ? "is" : "are"} **${ans}**.`], data: { items, key, val },
    };
  },
};

/* ============================================================ OPERATIONS */

G["e.addPics"] = {
  lesson: "**Adding** means putting groups together to find how many there are **in all**.\n\nCount the first group, then keep counting with the second group. The last number is the total.\n\nWe write it with a plus sign: 3 and 2 more is $3 + 2 = 5$.",
  gen(r, level, p = {}) {
    const max = p.max || 5, hi = Math.min(max, span(level, max, [0.6, 0.7, 0.8, 1, 1]));
    const s = r.int(2, hi), a = r.int(1, s - 1), b = s - a;
    const shape = r.pick(OBJ_KEYS), pl = OBJ[shape];
    return {
      q: `${a} ${plural(a, shape, pl)} and ${b} more ${plural(b, shape, pl)}. How many ${pl} in all?\n\n${m(`${a} + ${b} = \\blank`)}`,
      a: num(s), visual: { type: "objects", groups: [{ n: a, shape, color: "red" }, { n: b, shape, color: "blue" }] }, data: { a, b },
      hints: [`Count the first group: ${a}.`, `Keep counting the second group: ${countList(s, a + 1)}.`],
      steps: [`Start at ${a} and count on ${b}: ${countList(s, a + 1)}.`, `${m(`${a} + ${b} = ${s}`)}. There are **${s}** in all.`],
    };
  },
};

G["e.subPics"] = {
  lesson: "**Taking away** (subtracting) means some things leave the group. We find how many are **left**.\n\nCross out the ones that go away, then count the ones still there.\n\nWe write it with a minus sign: 5 take away 2 is $5 - 2 = 3$.",
  gen(r, level, p = {}) {
    const max = p.max || 5, hi = Math.min(max, span(level, max, [0.6, 0.7, 0.8, 1, 1]));
    const a = r.int(2, hi), b = r.int(1, level >= 4 ? a : a - 1);
    const shape = r.pick(OBJ_KEYS), pl = OBJ[shape];
    const verb = { fish: "swim away", car: "drive away", ball: "roll away", apple: "get eaten", star: "fade away", heart: "are given away" }[shape];
    return {
      q: `There ${a === 1 ? "is" : "are"} ${a} ${plural(a, shape, pl)}. ${b} ${verb}. How many are left?\n\n${m(`${a} - ${b} = \\blank`)}`,
      a: num(a - b), visual: { type: "objects", groups: [{ n: a, shape }], cross: b }, data: { a, b },
      hints: [`The ${b} crossed-out ${plural(b, shape, pl)} are gone.`, "Count only the ones that are not crossed out."],
      steps: [`${a} take away ${b}.`, `${m(`${a} - ${b} = ${a - b}`)}. **${a - b}** ${a - b === 1 ? "is" : "are"} left.`],
    };
  },
};

function addHint(a, b) {
  const big = Math.max(a, b), small = Math.min(a, b);
  if (a === b) return `This is a double: ${a} + ${a}.`;
  if (Math.abs(a - b) === 1) return `Near double: ${small} + ${small} = ${2 * small}, and one more.`;
  if (big < 10 && a + b > 10) return `Make a ten: ${big} + ${10 - big} = 10, then add the ${small - (10 - big)} left over.`;
  return `Start at the bigger number, ${big}, and count on ${small}.`;
}
G["e.addFacts"] = {
  lesson: (p = {}) => `An **addition fact** like ${m("6 + 3 = 9")} is worth knowing by heart. Some strategies make facts quick:\n\n**Count on** from the bigger number: 6... 7, 8, 9. **Doubles** like 4 + 4 = 8 are easy to remember, and **near doubles** are one more: 4 + 5 = 9.${(p.max || 10) > 10 ? "\n\n**Make a ten**: for 8 + 5, move 2 from the 5 to the 8 to make 10, then 10 + 3 = 13." : ""}\n\nA **missing number** question like ${m("4 + \\blank = 7")} asks how many to add. Count up from 4 to 7, or subtract: 7 − 4 = 3.`,
  gen(r, level, p = {}) {
    const max = p.max || 10, form = p.form || "plain";
    let s, a;
    if (max >= 20 && level >= 4) {
      s = r.int(11, level === 4 ? 18 : 20);
      a = level === 4 ? r.int(s - 9, 9) : r.int(Math.max(1, s - 10), Math.min(10, s - 1));
    } else {
      const hi = Math.min(max, span(level, max, [0.5, 0.7, 0.85, 1, 1]));
      s = r.int(Math.max(2, Math.round(hi / 2)), hi);
      a = r.int(level === 1 && max <= 10 ? 1 : 0, s);
      if (level <= 2 && (a === 0 || a === s)) a = r.int(1, s - 1);
    }
    const b = s - a;
    let unknown = "c";
    if (form === "missing") unknown = level <= 2 ? "b" : r.pick(["a", "b"]);
    else if (form === "mixed") unknown = r.pick(level <= 2 ? ["c", "b"] : ["c", "a", "b"]);
    const flip = form !== "plain" && level >= 4 && r.chance(0.4);
    const A = unknown === "a" ? "\\blank" : a, B = unknown === "b" ? "\\blank" : b, C = unknown === "c" ? "\\blank" : s;
    const eq = flip ? `${C} = ${A} + ${B}` : `${A} + ${B} = ${C}`;
    const ans = { a, b, c: s }[unknown];
    const known = unknown === "a" ? b : a;
    const visual = level <= 2 && s <= 10 ? { type: "tenframe", n: unknown === "c" ? a : known, ...(unknown === "c" ? { n2: b } : {}) } : undefined;
    return {
      q: `${unknown === "c" ? "Add." : "Find the missing number."}\n\n${m(eq)}`, a: num(ans), visual, data: { a, b, unknown, flip },
      hints: unknown === "c" ? [addHint(a, b), `Check by counting on from ${Math.max(a, b)}.`]
        : [`Think: ${known} plus how many makes ${s}?`, `Count up from ${known} to ${s}, or work out ${s} − ${known}.`],
      steps: unknown === "c" ? [addHint(a, b), `${m(`${a} + ${b} = ${s}`)}`, `The answer is **${s}**.`]
        : [`${m(`${s} - ${known} = ${ans}`)}`, `Check: ${m(`${a} + ${b} = ${s}`)}`, `The missing number is **${ans}**.`],
    };
  },
};

G["e.subFacts"] = {
  lesson: (p = {}) => `A **subtraction fact** like ${m("9 - 3 = 6")} tells how many are left, or how far apart two numbers are.\n\n**Count back** for small numbers: 9... 8, 7, 6. **Think addition**: 9 − 3 asks \"3 plus what makes 9?\" Every subtraction has a matching addition.${(p.max || 10) > 10 ? "\n\n**Back through ten**: for 14 − 6, take 4 to get to 10, then take 2 more to get 8." : ""}\n\nCheck your answer by adding it back: if 9 − 3 = 6, then 6 + 3 should be 9.`,
  gen(r, level, p = {}) {
    const max = p.max || 10, form = p.form || "plain";
    let a, b;
    if (max >= 20 && level >= 4) {
      a = r.int(11, level === 4 ? 18 : 20);
      b = level === 4 ? r.int(a - 9, 9) : r.int(Math.max(1, a - 10), Math.min(10, a - 1));
    } else {
      const hi = Math.min(max, span(level, max, [0.5, 0.7, 0.85, 1, 1]));
      a = r.int(Math.max(2, Math.round(hi / 2)), hi);
      b = r.int(level <= 2 ? 1 : 0, level <= 2 ? a - 1 : a);
    }
    const c = a - b;
    let unknown = "c";
    if (form === "missing") unknown = "b";
    else if (form === "mixed") unknown = r.pick(level <= 2 ? ["c", "b"] : ["c", "a", "b"]);
    const A = unknown === "a" ? "\\blank" : a, B = unknown === "b" ? "\\blank" : b, C = unknown === "c" ? "\\blank" : c;
    const flip = form !== "plain" && level >= 4 && r.chance(0.4);
    const eq = flip ? `${C} = ${A} - ${B}` : `${A} - ${B} = ${C}`;
    const ans = { a, b, c }[unknown];
    const how = a > 10 && b > a - 10 && b < 10 ? `Go back through ten: ${a} − ${a - 10} = 10, then 10 − ${b - (a - 10)} = ${c}.` : b <= 3 ? `Count back ${b} from ${a}.` : `Think addition: ${b} + ? = ${a}.`;
    return {
      q: `${unknown === "c" ? "Subtract." : "Find the missing number."}\n\n${m(eq)}`, a: num(ans), data: { a, b, unknown, flip },
      visual: level <= 2 && a <= 10 && unknown === "c" ? { type: "objects", groups: [{ n: a, shape: "dot" }], cross: b } : undefined,
      hints: unknown === "c" ? [how, `Check: your answer + ${b} should make ${a}.`]
        : unknown === "b" ? [`How many do you take from ${a} to leave ${c}?`, `Work out ${a} − ${c}.`] : [`What number, take away ${b}, leaves ${c}?`, `Add back: ${c} + ${b}.`],
      steps: unknown === "c" ? [how, `${m(`${a} - ${b} = ${c}`)}`, `The answer is **${c}**.`]
        : [unknown === "b" ? `${m(`${a} - ${c} = ${b}`)}` : `${m(`${c} + ${b} = ${a}`)}`, `Check: ${m(`${a} - ${b} = ${c}`)}`, `The missing number is **${ans}**.`],
    };
  },
};

G["e.makeTen"] = {
  lesson: (p = {}) => (p.mode === "bridge"
    ? "**Making a ten** turns a hard fact into an easy one. Ten is a friendly number: 10 + 4 is simply 14.\n\nFor 8 + 5: 8 needs 2 more to make 10. Split 5 into 2 and 3. Then $8 + 2 = 10$ and $10 + 3 = 13$.\n\nThe same trick works for bigger numbers: for 47 + 5, use 3 of the 5 to reach 50, then add the 2 left: 52."
    : "Pairs of numbers that add up to 10 are **partners of ten**: 1 and 9, 2 and 8, 3 and 7, 4 and 6, 5 and 5.\n\nA ten-frame shows them well: the filled boxes and the empty boxes always make 10 together.\n\nKnowing these pairs by heart helps with lots of other maths, like finding how much more is needed to reach 20, 30 or 50."),
  gen(r, level, p = {}) {
    if (p.mode === "bridge") {
      const a1 = r.pick(L(level, [[9], [8, 9], [7, 8, 9], [6, 7, 8, 9], [6, 7, 8, 9]]));
      const a = level === 5 ? 10 * r.int(1, 7) + a1 : a1;
      const T = a - (a % 10) + 10;
      const b = r.int(T - a + 1, 9);
      const form = level <= 3 ? "rest" : "sum";
      const need = T - a, rest = b - need;
      return {
        q: form === "rest" ? `Make a ten to add.\n\n${m(`${a} + ${b} = ${T} + \\blank`)}` : `Use make a ten to add.\n\n${m(`${a} + ${b} = \\blank`)}`,
        a: num(form === "rest" ? rest : a + b), data: { a, b, form },
        visual: level <= 2 ? { type: "tenframe", n: a, n2: b } : undefined,
        hints: [`How many does ${a} need to make ${T}?`, `${a} + ${need} = ${T}. Split ${b} into ${need} and ${rest}.`],
        steps: [`${m(`${a} + ${need} = ${T}`)}`, `${b} − ${need} = ${rest} left over.`, form === "rest" ? `So ${m(`${a} + ${b} = ${T} + ${rest}`)}. The answer is **${rest}**.` : `${m(`${T} + ${rest} = ${a + b}`)}. The answer is **${a + b}**.`],
      };
    }
    const upto = p.upto || "10";
    let target = 10, a = r.int(1, 9);
    if (upto !== "10" && level === 4) { target = 20; a = r.int(11, 19); }
    if (upto !== "10" && level === 5) { const t = r.int(2, 9); target = 10 * t; a = target - r.int(1, 9); }
    const form = level <= 3 ? "partner" : r.pick(["partner", "flip"]);
    const ans = target - a;
    return {
      q: form === "partner" ? `What number makes ${target}?\n\n${m(`${a} + \\blank = ${target}`)}` : `What number makes ${target}?\n\n${m(`${target} = ${a} + \\blank`)}`,
      a: num(ans), data: { a, target, form },
      visual: level <= 2 ? { type: "tenframe", n: a } : undefined,
      hints: [level <= 2 ? "Count the empty boxes in the ten-frame." : `Count up from ${a} to ${target}.`, target === 10 ? `Partners of ten: 1 & 9, 2 & 8, 3 & 7, 4 & 6, 5 & 5.` : `${a % 10} needs ${10 - (a % 10)} to make the next ten.`],
      steps: [`${m(`${a} + ${ans} = ${target}`)}`, `The missing number is **${ans}**.`],
    };
  },
};

G["e.doubles"] = {
  lesson: (p = {}) => (p.near
    ? "A **near double** is two numbers next to each other, like 6 + 7.\n\nUse the double you know: 6 + 6 = 12. Since 7 is one more than 6, the answer is one more: 13.\n\nYou can also go down: 7 + 7 = 14, so 6 + 7 is one less, 13. Both ways work!"
    : "A **double** is a number added to itself: 3 + 3, 5 + 5, 8 + 8.\n\nDoubles are easy to picture: two hands of 5 fingers make 10; an egg box of two rows of 6 makes 12.\n\nAll doubles are **even** numbers. If you know a double, you also know half of it: 7 + 7 = 14, so half of 14 is 7."),
  gen(r, level, p = {}) {
    const hi = L(level, [3, 5, 6, 8, 10]);
    const n = r.int(Math.max(1, hi - 4), hi);
    if (p.near) {
      const down = level >= 3 && n >= 2 && r.chance(0.5);
      const other = down ? n - 1 : n + 1;
      const [a, b] = r.chance(0.5) ? [n, other] : [other, n];
      const small = Math.min(a, b);
      return {
        q: `Use a double to add.\n\n${m(`${a} + ${b} = \\blank`)}`, a: num(a + b), data: { a, b, form: "sum" },
        hints: [`Which double is close? Try ${small} + ${small}.`, `${small} + ${small} = ${2 * small}. The other number is one more, so add 1.`],
        steps: [`${m(`${small} + ${small} = ${2 * small}`)}`, `${m(`${a} + ${b} = ${2 * small} + 1 = ${a + b}`)}`, `The answer is **${a + b}**.`],
      };
    }
    const form = level === 5 && r.chance(0.4) ? "half" : "sum";
    if (form === "half") return {
      q: `The same number goes in both boxes.\n\n${m(`\\blank + \\blank = ${2 * n}`)}`, a: num(n), data: { a: n, b: n, form },
      hints: ["Which number, added to itself, makes this total?", `Think of the doubles you know near ${2 * n}.`],
      steps: [`${m(`${n} + ${n} = ${2 * n}`)}`, `The number is **${n}**.`],
    };
    return {
      q: `Add the double.\n\n${m(`${n} + ${n} = \\blank`)}`, a: num(2 * n), data: { a: n, b: n, form },
      visual: level <= 2 ? { type: "dice", values: [Math.min(n, 6), Math.min(n, 6)] } : undefined,
      hints: [`Picture two equal groups of ${n}.`, `Count on ${n} from ${n}.`],
      steps: [`${m(`${n} + ${n} = ${2 * n}`)}`, `The answer is **${2 * n}**.`],
    };
  },
};

G["e.bonds"] = {
  lesson: "A **number bond** shows a whole number and the two **parts** that make it. For 7, the parts could be 3 and 4, or 5 and 2, or 6 and 1.\n\nIf you know both parts, add them to find the whole. If you know the whole and one part, find the other part by counting up or subtracting.\n\nTry finding all the ways to break apart a number. How many ways can you make 5?",
  gen(r, level, p = {}) {
    const max = p.max || 10;
    const hi = Math.min(max, span(level, max, [0.5, 0.65, 0.8, 1, 1]));
    const w = r.int(Math.max(2, Math.round(hi / 2)), hi);
    const p1 = r.int(level >= 4 ? 0 : 1, level >= 4 ? w : w - 1), p2 = w - p1;
    const unknown = L(level, ["whole", r.pick(["whole", "part"]), "part", "part", "part"]);
    const tex = (x) => m(x);
    const visual = { type: "table", head: ["Part", "Part", "Whole"], rows: [[tex(p1), unknown === "part" ? "?" : tex(p2), unknown === "whole" ? "?" : tex(w)]] };
    const ans = unknown === "whole" ? w : p2;
    return {
      q: unknown === "whole" ? `The parts are ${m(p1)} and ${m(p2)}. What is the whole?` : `The whole is ${m(w)}. One part is ${m(p1)}. What is the other part?`,
      a: num(ans), visual, data: { w, p1, p2, unknown },
      hints: unknown === "whole" ? ["Put the two parts together.", `Count on ${p2} from ${p1}.`] : [`${p1} and what make ${w}?`, `Count up from ${p1} to ${w}, or work out ${w} − ${p1}.`],
      steps: [unknown === "whole" ? `${m(`${p1} + ${p2} = ${w}`)}` : `${m(`${w} - ${p1} = ${p2}`)}`, `The ${unknown} is **${ans}**.`],
    };
  },
};

G["e.factFamily"] = {
  lesson: "A **fact family** is a group of facts that use the same three numbers. For 3, 5 and 8:\n\n$3 + 5 = 8$, $5 + 3 = 8$, $8 - 5 = 3$, $8 - 3 = 5$.\n\nThe biggest number is the whole; the other two are its parts. If you know one fact in the family, you know all four!",
  gen(r, level, p = {}) {
    const max = p.max || 20;
    const hi = Math.min(max, span(level, max, [0.5, 0.6, 0.75, 0.9, 1]));
    const c = r.int(Math.max(3, Math.round(hi / 2)), hi);
    let a = r.int(1, c - 1); if (a * 2 === c && c > 3) a = a - 1; const b = c - a;
    const givenOpts = [`${a} + ${b} = ${c}`, `${b} + ${a} = ${c}`, `${c} - ${a} = ${b}`, `${c} - ${b} = ${a}`];
    const asks = { ba: [`${b} + ${a} = \\blank`, c], ca: [`${c} - ${a} = \\blank`, b], cb: [`${c} - ${b} = \\blank`, a] };
    if (level >= 4) { asks.c_a = [`${c} - \\blank = ${b}`, a]; asks.blank_b = [`\\blank - ${b} = ${a}`, c]; }
    const ask = r.pick(Object.keys(asks));
    const given = ask === "ba" ? givenOpts[r.pick([0, 2, 3])] : givenOpts[r.pick([0, 1])];
    const [eq, ans] = asks[ask];
    return {
      q: `You know that ${m(given)}.\n\nUse the same fact family to fill in the box:\n\n${m(eq)}`, a: num(ans), data: { a, b, c, ask },
      hints: [`The three numbers in this family are ${a}, ${b} and ${c}.`, `${c} is the whole; ${a} and ${b} are the parts.`],
      steps: [`Family: ${m(`${a} + ${b} = ${c}`)}, ${m(`${b} + ${a} = ${c}`)}, ${m(`${c} - ${a} = ${b}`)}, ${m(`${c} - ${b} = ${a}`)}.`, `The box is **${ans}**.`],
    };
  },
};

G["e.addThree"] = {
  lesson: "When you add three or more numbers, you can add them **in any order**. The total stays the same.\n\nLook for easy pairs first: two numbers that **make 10** (like 6 and 4), or a **double** (like 5 and 5). Add those, then add the rest.\n\nFor 7 + 5 + 3: 7 + 3 = 10, then 10 + 5 = 15.",
  gen(r, level, p = {}) {
    const count = p.count || 3, big = (p.max || 20) > 20;
    let nums;
    if (big) {
      const hi = L(level, [9, 30, 50, 70, 99]), lo = L(level, [1, 5, 10, 10, 10]);
      nums = range(1, count).map(() => r.int(lo, hi));
    } else {
      const T = r.int(L(level, [5, 8, 10, 12, 14]), L(level, [10, 12, 15, 18, 20]));
      const x = r.int(Math.max(1, T - 18), Math.min(9, T - 2));
      const y = r.int(Math.max(1, T - x - 9), Math.min(9, T - x - 1));
      nums = [x, y, T - x - y];
      if (level >= 3 && r.chance(0.5)) { const z = r.int(1, 9); nums = [z, r.int(1, 9), 10 - z]; }
      nums = r.shuffle(nums);
    }
    const tot = sum(nums);
    let pairHint = "Add the first two numbers, then add the next.";
    for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === 10) pairHint = `${nums[i]} + ${nums[j]} = 10. Add those first.`;
    }
    if (big) pairHint = "Add the tens of all the numbers, then add the ones, then put them together.";
    const run = []; let acc = nums[0];
    for (let i = 1; i < nums.length; i++) { run.push(`${acc} + ${nums[i]} = ${acc + nums[i]}`); acc += nums[i]; }
    return {
      q: `Add.\n\n${m(`${nums.join(" + ")} = \\blank`)}`, a: num(tot), data: { nums },
      hints: [big ? "Line the numbers up in columns: tens under tens, ones under ones." : "Look for two numbers that make 10, or a double.", pairHint],
      steps: [...run.map((x) => m(x)), `The total is **${tot}**.`],
    };
  },
};

G["e.trueFalse"] = {
  lesson: "The **equal sign** = means *is the same amount as*. It does not mean \"the answer comes next\".\n\nSo $7 = 7$, $8 = 5 + 3$ and $4 + 2 = 3 + 3$ are all **true**: both sides have the same value.\n\nTo check a number sentence, work out each side separately and see if they match.",
  gen(r, level, p = {}) {
    const max = p.max || 20;
    const hi = Math.min(max, span(level, max, [0.5, 0.65, 0.8, 1, 1]));
    const rand = (total) => { const op = r.pick(["+", "-"]); if (op === "+") { const x = r.int(0, total); return [x, "+", total - x]; } const y = r.int(0, max - total); return [total + y, "-", y]; };
    const make = (truth) => {
      const t = r.int(2, hi);
      const style = L(level, ["right", "right", r.pick(["right", "left"]), r.pick(["left", "both"]), r.pick(["both", "both", "left"])]);
      let left = rand(t), right = [t];
      if (style === "left") { right = left; left = [t]; }
      if (style === "both") right = rand(t);
      if (!truth) {
        const d = r.pick([1, 2, -1, -2]);
        const side = right.length === 1 ? right : left.length === 1 ? left : right;
        if (side[0] + d >= 0) side[0] += d; else side[0] += Math.abs(d);
      }
      return { l: left, r: right };
    };
    const ev = (e) => (e.length === 1 ? e[0] : e[1] === "+" ? e[0] + e[2] : e[0] - e[2]);
    const label = (eq) => m(`${eq.l.join(" ")} = ${eq.r.join(" ")}`);
    const correct = make(true);
    const wrongs = [];
    for (let i = 0; i < 12 && wrongs.length < 3; i++) { const w = make(false); if (ev(w.l) !== ev(w.r) && label(w) !== label(correct)) wrongs.push(w); }
    return mc(r, {
      q: "Which number sentence is **true**?", correct, wrongs, label,
      hints: ["Work out the value of each side of the = sign.", "A sentence is true only when both sides have the same value."],
      steps: [`${label(correct)}: both sides equal ${ev(correct.l)}.`, `So ${label(correct)} is the true one.`], data: {},
    });
  },
};

const DIGITS_SPEC = {
  // [aLo, aHi, bLo, bHi, minCarries, maxCarries, maxResult]
  "2d1d+": [[10, 40, 1, 9, 0, 0, 99], [10, 70, 1, 9, 0, 0, 99], [20, 89, 1, 9, 0, 0, 99], [20, 89, 1, 9, 0, 1, 99], [20, 89, 2, 9, 1, 1, 99]],
  "2d2d+no": [[10, 40, 10, 40, 0, 0, 80], [10, 60, 10, 40, 0, 0, 90], [10, 80, 10, 60, 0, 0, 99], [20, 80, 15, 70, 0, 0, 99], [30, 89, 20, 69, 0, 0, 99]],
  "2d2d+yes": [[10, 40, 10, 40, 1, 1, 80], [10, 60, 10, 40, 1, 1, 90], [15, 70, 15, 60, 1, 1, 100], [20, 80, 15, 70, 1, 1, 100], [30, 89, 20, 69, 1, 1, 100]],
  "2d2d-no": [[20, 50, 10, 30, 0, 0, 99], [30, 70, 10, 50, 0, 0, 99], [40, 99, 10, 70, 0, 0, 99], [50, 99, 20, 80, 0, 0, 99], [60, 99, 30, 89, 0, 0, 99]],
  "2d2d-yes": [[20, 50, 10, 30, 1, 1, 99], [30, 70, 10, 50, 1, 1, 99], [40, 99, 10, 70, 1, 1, 99], [50, 99, 20, 80, 1, 1, 99], [60, 99, 30, 89, 1, 1, 99]],
  "3d+": [[100, 500, 10, 300, 0, 0, 999], [100, 600, 100, 300, 1, 1, 999], [150, 700, 100, 300, 1, 1, 999], [200, 700, 100, 300, 1, 2, 999], [200, 800, 100, 199, 2, 2, 999]],
  "3d-": [[300, 999, 10, 200, 0, 0, 999], [300, 999, 100, 300, 1, 1, 999], [400, 999, 100, 500, 1, 1, 999], [400, 999, 100, 600, 2, 2, 999], [400, 999, 100, 800, 2, 2, 999]],
};
G["e.multiDigit"] = {
  lesson: (p = {}) => (p.op === "-"
    ? "To subtract bigger numbers, line them up by place and **start with the ones**.\n\nIf the top digit is smaller than the bottom digit, **regroup**: trade 1 ten for 10 ones (or 1 hundred for 10 tens). The value of the number does not change, it is just written differently.\n\nAlways check by adding: your answer plus the number you took away should give the number you started with."
    : "To add bigger numbers, line them up by place: ones under ones, tens under tens, hundreds under hundreds.\n\n**Start with the ones.** If the ones add up to 10 or more, make a new ten and **carry** it to the tens column. Do the same with tens: 10 tens make a new hundred.\n\nYou can also add in your head by place: 34 + 25 is 30 + 20 = 50 and 4 + 5 = 9, so 59."),
  gen(r, level, p = {}) {
    const op = p.op || "+", kind = p.kind || "2d2d";
    const key = kind === "2d1d" ? "2d1d+" : kind === "3d" ? `3d${op}` : `2d2d${op}${p.regroup || "no"}`;
    const [aLo, aHi, bLo, bHi, cMin, cMax, maxRes] = L(level, DIGITS_SPEC[key]);
    const ok = (a, b) => {
      if (op === "+") { const c = carriesAdd(a, b); return a + b <= maxRes && c >= cMin && c <= cMax; }
      const c = borrowsSub(a, b); return b < a && c >= cMin && c <= cMax && (level < 5 || kind !== "3d" || String(a)[1] === "0" || r.chance(0.3));
    };
    let a = 0, b = 0, found = false;
    for (let i = 0; i < 400 && !found; i++) { a = r.int(aLo, aHi); b = r.int(bLo, Math.min(bHi, op === "-" ? a - 1 : bHi)); found = ok(a, b); }
    if (!found) {
      for (let x = aLo; x <= aHi && !found; x++) for (let y = bLo; y <= bHi && !found; y++) {
        if (op === "+" ? (x + y <= maxRes && carriesAdd(x, y) >= cMin && carriesAdd(x, y) <= cMax) : (y < x && borrowsSub(x, y) >= cMin && borrowsSub(x, y) <= cMax)) { a = x; b = y; found = true; }
      }
    }
    const res = op === "+" ? a + b : a - b;
    const visual = kind === "2d1d" && level <= 2 ? { type: "base10", hundreds: 0, tens: Math.floor(a / 10), ones: a % 10 } : undefined;
    const regroups = op === "+" ? carriesAdd(a, b) : borrowsSub(a, b);
    return {
      q: `${op === "+" ? "Add" : "Subtract"}.\n\n${m(`${a} ${op} ${b} = \\blank`)}`, a: num(res), visual, data: { a, b, op },
      hints: ["Line up the ones and the tens (and hundreds).", op === "+" ? `Start with the ones: ${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}.${(a % 10) + (b % 10) >= 10 ? " That is 10 or more, so carry a ten." : ""}`
        : `Start with the ones: ${a % 10} − ${b % 10}.${a % 10 < b % 10 ? " Not enough ones, so trade a ten for 10 ones." : ""}`,
        regroups ? `Watch for regrouping in ${regroups === 1 ? "one place" : "two places"}.` : "No regrouping needed this time: each place works on its own."],
      steps: [...columnSteps(a, b, op), `The answer is **${res}**.`],
    };
  },
};

G["e.tens"] = {
  lesson: (p = {}) => (p.mode === "multiples"
    ? "Adding and subtracting **tens** is like adding small numbers. 50 + 30 is 5 tens + 3 tens = 8 tens, which is 80.\n\nThe ones digit stays 0 the whole time. Only the tens digit changes.\n\nSo if you know $5 + 3 = 8$, you also know $50 + 30 = 80$ and $80 - 30 = 50$."
    : "**10 more** than a number: the tens digit goes up by 1 and the ones digit stays the same. 10 more than 47 is 57.\n\n**10 less**: the tens digit goes down by 1. 10 less than 47 is 37.\n\n**100 more or less** changes the hundreds digit in the same way: 100 more than 352 is 452. Watch out when a digit is 9 or 0: 10 more than 395 is 405."),
  gen(r, level, p = {}) {
    if (p.mode === "multiples") {
      const hiT = L(level, [5, 7, 9, 9, 10]);
      const op = level === 1 ? "+" : r.pick(["+", "-"]);
      let x = r.int(1, hiT - 1), y = r.int(1, hiT - x);
      if (op === "-") { x = r.int(2, hiT); y = r.int(1, x - 1); }
      const a = 10 * x, b = 10 * y, res = op === "+" ? a + b : a - b;
      const form = level === 5 && r.chance(0.5) ? "missing" : "plain";
      return {
        q: form === "plain" ? `${op === "+" ? "Add" : "Subtract"}.\n\n${m(`${a} ${op} ${b} = \\blank`)}` : `Find the missing number.\n\n${m(`${a} ${op} \\blank = ${res}`)}`,
        a: num(form === "plain" ? res : b), data: { a, b, op, form },
        hints: [`${a} is ${x} tens and ${b} is ${y} tens.`, `${x} ${op === "+" ? "+" : "−"} ${y} = ${op === "+" ? x + y : x - y}, so ${op === "+" ? x + y : x - y} tens.`],
        steps: [`${x} tens ${op === "+" ? "+" : "−"} ${y} tens = ${res / 10} tens.`, `${m(`${a} ${op} ${b} = ${res}`)}`, `The answer is **${form === "plain" ? res : b}**.`],
      };
    }
    const ds = p.ds || [10];
    const d = r.pick(ds), max = p.max || 100;
    const dir = level === 1 ? "more" : r.pick(["more", "less"]);
    let n;
    if (max <= 120) {
      n = r.int(L(level, [10, 10, 10, 20, 20]), L(level, [50, 80, 89, 99, 110]));
      if (level >= 4 && r.chance(0.4)) n = dir === "more" ? r.int(90, 99) : r.int(100, 110);
    } else {
      n = r.int(L(level, [100, 100, 100, 100, 100]), L(level, [499, 799, 899, 899, 899]));
      if (level >= 4 && r.chance(0.5)) { n = d === 10 ? 100 * r.int(1, 8) + (dir === "more" ? 90 + r.int(0, 9) : r.int(0, 9)) : n; }
    }
    if (dir === "less" && n < d) n += d;
    const ans = dir === "more" ? n + d : n - d;
    const place = d === 10 ? "tens" : "hundreds";
    return {
      q: `What is **${d} ${dir}** than ${m(n)}?`, a: num(ans), data: { n, d, dir },
      hints: [`${d} ${dir} changes the ${place} digit by 1.`, `The ones${d === 100 ? " and tens" : ""} stay the same unless the ${place} digit rolls past 9 or 0.`],
      steps: [`${m(`${n} ${dir === "more" ? "+" : "-"} ${d} = ${ans}`)}`, `The answer is **${ans}**.`],
    };
  },
};

G["e.evenOdd"] = {
  lesson: "An **even** number of things can be put into pairs with none left over. An **odd** number always has one left over.\n\nEven numbers end in 0, 2, 4, 6 or 8. Odd numbers end in 1, 3, 5, 7 or 9.\n\nEvery even number is a double: 12 = 6 + 6. An odd number cannot be split into two equal whole numbers.",
  gen(r, level, p = {}) {
    const max = p.max || 20;
    const n = r.int(L(level, [1, 2, 4, 6, 6]), Math.min(max, L(level, [10, 12, 20, 20, 30])));
    const mode = level >= 4 && n % 2 === 0 && r.chance(0.5) ? "half" : "parity";
    if (mode === "half") return {
      q: `${m(n)} is even, so it is a double. The same number goes in both boxes:\n\n${m(`\\blank + \\blank = ${n}`)}`, a: num(n / 2), data: { n, mode },
      hints: ["Split the number into two equal groups.", `Which number added to itself makes ${n}?`],
      steps: [`${m(`${n / 2} + ${n / 2} = ${n}`)}`, `The number is **${n / 2}**.`],
    };
    const ans = n % 2 === 0 ? "even" : "odd";
    return mc(r, {
      q: `Is ${m(n)} even or odd?`, correct: ans, wrongs: [ans === "even" ? "odd" : "even"], n: 2, label: cap,
      visual: level <= 2 ? { type: "objects", groups: [{ n, shape: "dot" }] } : undefined,
      hints: [level <= 2 ? "Try putting the dots into pairs." : "Look at the ones digit.", "Even numbers end in 0, 2, 4, 6 or 8."],
      steps: [n % 2 === 0 ? `${n} = ${n / 2} + ${n / 2}: pairs with none left over.` : `${n} = ${(n - 1) / 2} + ${(n + 1) / 2}: one is left over after pairing.`, `So ${n} is **${ans}**.`],
      data: { n, mode },
    });
  },
};

G["e.equalGroups"] = {
  lesson: "**Equal groups** have the same number in each group. 3 groups of 4 means 4 + 4 + 4 = 12.\n\nAn **array** puts things in rows and columns. Every row has the same number, so you can add row by row: 3 rows of 5 is 5 + 5 + 5 = 15.\n\nAdding the same number again and again is called **repeated addition**. Later you will learn a shortcut for it called multiplication.",
  gen(r, level, p = {}) {
    const mode = p.mode || "groups";
    const rows = r.int(L(level, [2, 2, 2, 3, 4]), L(level, [2, 3, 4, 5, 5]));
    const cols = r.int(L(level, [2, 2, 3, 3, 4]), L(level, [3, 4, 5, 5, 5]));
    const tot = rows * cols;
    const rep = range(1, rows).map(() => cols).join(" + ");
    if (mode === "array") {
      const shape = level >= 3 ? "square" : "dot";
      return {
        q: `How many ${shape === "dot" ? "dots" : "squares"} are in this array?${level >= 4 ? " Use repeated addition." : ""}`, a: num(tot), data: { rows, cols, mode },
        visual: { type: "array", rows, cols, shape },
        hints: [`There are ${rows} rows. Count how many are in one row.`, `Each row has ${cols}. Add ${cols} once for each row: ${rep}.`],
        steps: [`${rows} rows of ${cols}.`, `${m(`${rep} = ${tot}`)}`, `There are **${tot}**.`],
      };
    }
    const shape = r.pick(OBJ_KEYS), pl = OBJ[shape];
    const pic = level <= 3;
    return {
      q: `There are ${rows} groups. Each group has ${cols} ${pl}. How many ${pl} are there in all?${pic ? "" : `\n\n${m(`${rep} = \\blank`)}`}`, a: num(tot),
      visual: pic ? { type: "objects", groups: range(1, rows).map(() => ({ n: cols, shape })) } : undefined, data: { rows, cols, mode },
      hints: [`Each group has ${cols}. Add ${cols} for each group.`, `Skip count by ${cols}s: ${range(1, rows).map((i) => i * cols).slice(0, -1).join(", ")}, ...`],
      steps: [`${m(`${rep} = ${tot}`)}`, `There are **${tot}** ${pl} in all.`],
    };
  },
};

/* ======================================================== WORD PROBLEMS */

const WP = {
  addTo: (r, n1, n2, t, x, y) => r.pick([`${n1} has ${nt(x, t)}. ${n1} gets ${y} more. How many ${t[1]} does ${n1} have now?`,
    `There are ${nt(x, t)} in a box. ${n1} puts in ${y} more. How many ${t[1]} are in the box now?`]),
  takeFrom: (r, n1, n2, t, x, y) => r.pick([`${n1} had ${nt(x, t)}. ${n1} gave ${y} to ${n2}. How many ${t[1]} does ${n1} have left?`,
    `There were ${nt(x, t)} on the table. ${n1} took ${y} away. How many ${t[1]} are still on the table?`]),
  putTogether: (r, n1, n2, t, x, y) => r.pick([`${n1} has ${nt(x, t)} and ${n2} has ${nt(y, t)}. How many ${t[1]} do they have altogether?`,
    `A bag holds ${x} red ${t[1]} and ${y} blue ${t[1]}. How many ${t[1]} are in the bag?`]),
  takeApart: (r, n1, n2, t, x, y) => r.pick([`There are ${nt(x, t)}. ${y} of them are red and the rest are green. How many are green?`,
    `${n1} and ${n2} share ${nt(x, t)}. ${n1} takes ${y}. How many does ${n2} get?`]),
  compare: (r, n1, n2, t, x, y) => r.pick([`${n1} has ${nt(x, t)}. ${n2} has ${nt(y, t)}. How many more ${t[1]} does ${n1} have than ${n2}?`,
    `${n1} has ${nt(x, t)}. ${n2} has ${nt(y, t)}. How many fewer ${t[1]} does ${n2} have than ${n1}?`]),
  compareBigger: (r, n1, n2, t, x, y) => `${n1} has ${nt(x, t)}. ${n2} has ${y} more ${t[1]} than ${n1}. How many ${t[1]} does ${n2} have?`,
  compareSmaller: (r, n1, n2, t, x, y) => `${n1} has ${nt(x, t)}. ${n2} has ${y} fewer ${t[1]} than ${n1}. How many ${t[1]} does ${n2} have?`,
  changeUnknown: (r, n1, n2, t, x, y) => `${n1} had ${nt(x, t)}. Then ${n1} found some more. Now ${n1} has ${nt(y, t)}. How many ${t[1]} did ${n1} find?`,
  startUnknownSub: (r, n1, n2, t, x, y) => `${n1} had some ${t[1]}. ${n1} gave ${x} away and has ${y} left. How many ${t[1]} did ${n1} have at the start?`,
  startUnknownAdd: (r, n1, n2, t, x, y) => `${n1} had some ${t[1]}. ${n2} gave ${n1} ${x} more. Now ${n1} has ${y}. How many ${t[1]} did ${n1} have at the start?`,
};
const WP_SOLVE = {
  addTo: (x, y) => x + y, takeFrom: (x, y) => x - y, putTogether: (x, y) => x + y, takeApart: (x, y) => x - y,
  compare: (x, y) => x - y, compareBigger: (x, y) => x + y, compareSmaller: (x, y) => x - y,
  changeUnknown: (x, y) => y - x, startUnknownSub: (x, y) => x + y, startUnknownAdd: (x, y) => y - x,
};
const WP_ADD = new Set(["addTo", "putTogether", "compareBigger", "startUnknownSub"]);
G["e.wordProblem"] = {
  lesson: "A **word problem** tells a short story with numbers. Read it twice: once to picture the story, once to find the numbers.\n\nAsk yourself: are things being **put together** or **added on**? Then add. Are things **taken away**, **split up**, or are we finding **how many more**? Then subtract.\n\nDraw a quick picture or a number bond if it helps, write a number sentence, and check that your answer makes sense in the story.",
  gen(r, level, p = {}) {
    const max = p.max || 10;
    const kinds = p.kinds || ["addTo", "takeFrom", "putTogether"];
    const avail = kinds.slice(0, Math.max(1, Math.ceil(kinds.length * level / 5)));
    const kind = r.pick(avail);
    const hi = Math.max(4, span(level, max, [0.4, 0.55, 0.7, 0.85, 1]));
    let x, y;
    if (WP_ADD.has(kind)) { const s = r.int(Math.max(3, Math.round(hi / 2)), hi); x = r.int(1, s - 1); y = s - x; }
    else if (kind === "changeUnknown" || kind === "startUnknownAdd") { const big = r.int(Math.max(3, Math.round(hi / 2)), hi); const small = r.int(1, big - 1); [x, y] = kind === "changeUnknown" ? [small, big] : [big - small, big]; }
    else { x = r.int(Math.max(3, Math.round(hi / 2)), hi); y = r.int(1, x - 1); }
    const [n1, n2] = two(r);
    const t = r.pick(THINGS);
    const q = WP[kind](r, n1, n2, t, x, y);
    const ans = WP_SOLVE[kind](x, y);
    const isAdd = ["addTo", "putTogether", "compareBigger", "startUnknownSub"].includes(kind);
    const sentence = isAdd ? `${x} + ${y} = ${ans}` : kind === "changeUnknown" || kind === "startUnknownAdd" ? `${y} - ${x} = ${ans}` : `${x} - ${y} = ${ans}`;
    const tips = {
      addTo: "Something is added on, so the number gets bigger.", takeFrom: "Some are taken away, so the number gets smaller.",
      putTogether: "Two groups are put together.", takeApart: "The whole group is split into two parts. You know the whole and one part.",
      compare: "Compare the two amounts: find the difference.", compareBigger: `${n2} has more, so add the extra on.`,
      compareSmaller: `${n2} has fewer, so take the difference away.`, changeUnknown: "You know the start and the end. How big was the change?",
      startUnknownSub: "Work backwards: put back the ones that were given away.", startUnknownAdd: "Work backwards: take off the ones that were added.",
    };
    const visual = max <= 10 && level <= 2 && ["addTo", "putTogether"].includes(kind) ? { type: "objects", groups: [{ n: x, shape: "dot", color: "red" }, { n: y, shape: "dot", color: "blue" }] } : undefined;
    return {
      q, a: num(ans), visual, data: { kind, x, y },
      hints: [tips[kind], `Write a number sentence: ${isAdd ? "add" : "subtract"} the two numbers.`],
      steps: [tips[kind], m(sentence), `The answer is **${nt(ans, t)}**.`],
    };
  },
};

const TWO_STEP = {
  "++": (n, t, x, y, z) => `${n} picked ${nt(x, t)} in the morning, ${y} at lunch and ${z} after school. How many ${t[1]} did ${n} pick in all?`,
  "+-": (n, t, x, y, z) => `${n} had ${nt(x, t)}. A friend gave ${n} ${y} more. Then ${n} lost ${z}. How many ${t[1]} does ${n} have now?`,
  "--": (n, t, x, y, z) => `A jar had ${nt(x, t)}. ${n} took out ${y}, and later took out ${z} more. How many ${t[1]} are left in the jar?`,
  "-+": (n, t, x, y, z) => `${n} had ${nt(x, t)} and gave ${y} to a friend. Then ${n} bought ${z} more. How many ${t[1]} does ${n} have now?`,
};
G["e.twoStep"] = {
  lesson: "A **two-step problem** needs two number sentences. Solve the first step, then use that answer in the second step.\n\nRead the story in order and follow what happens: first something changes, then something else changes.\n\nIt helps to write each step on its own line. At the end, ask: does my answer make sense?",
  gen(r, level, p = {}) {
    const max = p.max || 100;
    const ops = r.pick(L(level, [["++"], ["++", "+-"], ["+-", "--", "-+"], ["++", "+-", "--", "-+"], ["+-", "--", "-+"]]));
    const hi = Math.max(10, span(level, max, [0.2, 0.35, 0.5, 0.75, 1]));
    let x, y, z;
    for (let i = 0; i < 50; i++) {
      x = r.int(Math.round(hi / 3), hi); y = r.int(2, Math.max(2, Math.round(hi / 2))); z = r.int(2, Math.max(2, Math.round(hi / 2)));
      const s1 = ops[0] === "+" ? x + y : x - y;
      const s2 = ops[1] === "+" ? s1 + z : s1 - z;
      if (s1 >= 0 && s2 >= 0 && s1 <= max + 50 && s2 <= max) break;
      if (i === 49) { x = 20; y = 5; z = 3; }
    }
    const s1 = ops[0] === "+" ? x + y : x - y, ans = ops[1] === "+" ? s1 + z : s1 - z;
    const n = r.pick(NAMES), t = r.pick(THINGS);
    const o = (c) => (c === "+" ? "+" : "-");
    return {
      q: TWO_STEP[ops](n, t, x, y, z), a: num(ans), data: { x, y, z, ops },
      hints: [`Step 1: ${ops[0] === "+" ? "add" : "subtract"} the first two numbers: ${x} ${o(ops[0])} ${y}.`, `Step 2: take that answer and ${ops[1] === "+" ? "add" : "subtract"} ${z}.`],
      steps: [`Step 1: ${m(`${x} ${o(ops[0])} ${y} = ${s1}`)}`, `Step 2: ${m(`${s1} ${o(ops[1])} ${z} = ${ans}`)}`, `The answer is **${nt(ans, t)}**.`],
    };
  },
};

/* =========================================================== MEASUREMENT */

const COIN_CENTS = { penny: 1, nickel: 5, dime: 10, quarter: 25, half: 50, dollar: 100, five: 500, ten: 1000, twenty: 2000 };
const COIN_NAME = { penny: ["penny", "pennies"], nickel: ["nickel", "nickels"], dime: ["dime", "dimes"], quarter: ["quarter", "quarters"], dollar: ["one-dollar bill", "one-dollar bills"], five: ["five-dollar bill", "five-dollar bills"], ten: ["ten-dollar bill", "ten-dollar bills"], twenty: ["twenty-dollar bill", "twenty-dollar bills"] };
const centsText = (c) => (c >= 100 ? `\\$${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}` : `${c}¢`);

G["e.coins"] = {
  lesson: "US coins each have a name and a value:\n\n**Penny**: 1 cent (1¢). **Nickel**: 5 cents. **Dime**: 10 cents. **Quarter**: 25 cents.\n\nSize does not tell value! A dime is smaller than a penny but worth 10 times as much. Look at the colour, the size and the edge: pennies are copper-coloured, and dimes and quarters have ridged edges.",
  gen(r, level, p = {}) {
    const mode = p.mode || "name";
    const pool = ["penny", "nickel", "dime", "quarter"].slice(0, clamp(level + 1, 2, 4));
    const coin = r.pick(pool.slice(-2));
    if (mode === "name") {
      return mc(r, {
        q: "What is the name of this coin?", correct: coin, wrongs: ["penny", "nickel", "dime", "quarter"].filter((x) => x !== coin), label: cap,
        visual: { type: "coins", coins: [coin] },
        hints: ["Look at its colour and size.", { penny: "It is copper-coloured.", nickel: "It is silver, bigger than a penny, with a smooth edge.", dime: "It is the smallest silver coin.", quarter: "It is the biggest of these silver coins." }[coin]],
        steps: [`This coin is a **${coin}**.`, `It is worth ${COIN_CENTS[coin]}¢.`], data: { coin, mode },
      });
    }
    const asPennies = level >= 4 && r.chance(0.5);
    return {
      q: asPennies ? `How many pennies are worth the same as one ${coin}?` : `How many cents is one **${coin}** worth?`, a: num(COIN_CENTS[coin], "¢"), unit: asPennies ? "pennies" : "¢",
      visual: level <= 3 ? { type: "coins", coins: [coin] } : undefined, data: { coin, mode },
      hints: ["Penny 1¢, nickel 5¢, dime 10¢, quarter 25¢.", asPennies ? "A penny is 1¢, so count how many cents the coin is worth." : `Is this coin a penny, nickel, dime or quarter?`],
      steps: [`A ${coin} is worth ${COIN_CENTS[coin]}¢.`, `The answer is **${COIN_CENTS[coin]}**.`],
    };
  },
};

G["e.countCoins"] = {
  lesson: (p = {}) => (p.set === "bills"
    ? "Bills and coins together: count the **bills** first (dollars), then the **coins** (cents).\n\nWrite money with a dollar sign and a dot: 3 dollars and 45 cents is \\$3.45. The two digits after the dot are the cents.\n\n100 cents make 1 dollar, so 4 quarters are worth \\$1.00."
    : "To count coins, start with the coin worth the **most** and **count on** with the others.\n\nFor a quarter, two dimes and three pennies: 25... 35, 45... 46, 47, 48. That is 48¢.\n\nSkip count by the coin's value: by 10s for dimes, by 5s for nickels, by 1s for pennies."),
  gen(r, level, p = {}) {
    const set = p.set || "pnd";
    const pick = (types, maxEach) => { const out = []; for (const t of types) { const k = r.int(t === types[types.length - 1] ? 1 : 1, maxEach[t] || 3); for (let i = 0; i < k; i++) out.push(t); } return out; };
    let coins;
    for (let tries = 0; tries < 30; tries++) {
      if (set === "bills") {
        const types = L(level, [["dollar", "dime"], ["dollar", "quarter"], ["five", "dollar", "quarter", "penny"], ["ten", "five", "dollar", "quarter", "dime"], ["twenty", "ten", "five", "dollar", "quarter", "dime", "nickel", "penny"]]);
        const sub = level === 5 ? r.sample(types, 4) : types;
        coins = pick(sub, { dollar: 4, dime: 4, quarter: 3, penny: 4, five: 1, ten: 1, twenty: 1, nickel: 2 });
      } else if (set === "pndq") {
        const types = L(level, [["dime", "penny"], ["dime", "nickel", "penny"], ["quarter", "nickel", "penny"], ["quarter", "dime", "nickel"], ["quarter", "dime", "nickel", "penny"]]);
        coins = pick(types, { quarter: level >= 4 ? 2 : 1, dime: 3, nickel: 3, penny: 4 });
      } else {
        const types = L(level, [["penny"], ["nickel", "penny"], ["dime", "penny"], ["dime", "nickel", "penny"], ["dime", "nickel", "penny"]]);
        coins = pick(types, { dime: level >= 5 ? 5 : 3, nickel: level >= 5 ? 3 : 2, penny: L(level, [6, 4, 5, 4, 5]) });
      }
      const tot = sum(coins.map((c) => COIN_CENTS[c]));
      if (set === "bills" || tot <= 99) break;
      coins = coins.filter((c, i) => i % 2 === 0 || c === "penny");
      if (sum(coins.map((c) => COIN_CENTS[c])) <= 99) break;
    }
    if (set !== "bills" && sum(coins.map((c) => COIN_CENTS[c])) > 99) coins = ["dime", "nickel", "penny"];
    coins.sort((x, y) => COIN_CENTS[y] - COIN_CENTS[x]);
    if (level >= 4) r.shuffle(coins);
    const sorted = coins.slice().sort((x, y) => COIN_CENTS[y] - COIN_CENTS[x]);
    const tot = sum(coins.map((c) => COIN_CENTS[c]));
    const running = []; let acc = 0;
    for (const c of sorted) { acc += COIN_CENTS[c]; running.push(set === "bills" ? centsText(acc) : `${acc}¢`); }
    const bills = set === "bills";
    return {
      q: bills ? "How much money is shown? Write it in dollars and cents." : "How many cents are shown?", visual: { type: "coins", coins },
      a: bills ? { kind: "money", value: tot / 100 } : num(tot, "¢"), unit: bills ? undefined : "¢", keypad: bills ? "money" : undefined,
      data: { coins },
      hints: [level >= 4 ? "Sort the money first: biggest value first." : "Start with the coin or bill worth the most.", "Count on with each one: add its value to your running total."],
      steps: [`Count on: ${running.join(", ")}.`, `The total is **${centsText(tot)}**.`],
    };
  },
};

const coinSetText = (s) => {
  const parts = [];
  for (const k of ["quarter", "dime", "nickel", "penny"]) if (s[k]) parts.push(`${s[k]} ${COIN_NAME[k][s[k] === 1 ? 0 : 1]}`);
  return parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];
};
const COIN_KEYS = ["quarter", "dime", "nickel", "penny"];
const normSet = (s) => { const o = {}; for (const k of COIN_KEYS) if (s[k]) o[k] = s[k]; return o; };
const coinSetVal = (s) => 25 * (s.quarter || 0) + 10 * (s.dime || 0) + 5 * (s.nickel || 0) + (s.penny || 0);
G["e.makeAmount"] = {
  lesson: "There are many ways to **make the same amount** of money. 25¢ can be one quarter, or two dimes and a nickel, or five nickels, or 25 pennies!\n\nTo check a group of coins, count it up from the biggest coin and see if you land exactly on the amount.\n\nUsing bigger coins means carrying fewer coins.",
  gen(r, level, p = {}) {
    const types = L(level, [["dime", "penny"], ["dime", "nickel", "penny"], ["quarter", "dime", "penny"], ["quarter", "dime", "nickel", "penny"], ["quarter", "dime", "nickel", "penny"]]);
    const set = {};
    for (const t of types) set[t] = r.int(t === "quarter" ? 1 : 0, t === "quarter" ? (level >= 5 ? 3 : 1) : t === "penny" ? 4 : 3);
    if (coinSetVal(set) === 0) set.dime = 1;
    const target = coinSetVal(set);
    const wrongs = [];
    const keys = ["quarter", "dime", "nickel", "penny"];
    for (let i = 0; i < 40 && wrongs.length < 6; i++) {
      const w = { ...set };
      const k = r.pick(types);
      const k2 = r.pick(keys);
      if (r.chance(0.5)) w[k] = Math.max(0, (w[k] || 0) + r.pick([1, -1, 2]));
      else if ((w[k] || 0) > 0 && k2 !== k) { w[k]--; w[k2] = (w[k2] || 0) + 1; }
      if (coinSetVal(w) !== target && coinSetVal(w) > 0) wrongs.push(normSet(w));
    }
    const setN = normSet(set);
    return mc(r, {
      q: `Which group of coins makes exactly **${target}¢**?`, correct: setN, wrongs, label: coinSetText,
      hints: ["Count each group, starting with the biggest coin.", "Quarter 25¢, dime 10¢, nickel 5¢, penny 1¢."],
      steps: [`${coinSetText(set)}: ${keys.filter((k) => set[k]).map((k) => `${set[k]} × ${COIN_CENTS[k]}¢`).join(" + ")} = ${target}¢.`, `So the answer is **${coinSetText(set)}**.`],
      data: { target },
    });
  },
};

const timeText = (h, m) => `${h}:${String(m).padStart(2, "0")}`;
const nextH = (h) => (h % 12) + 1;
function timePhrase(h, m) {
  if (m === 0) return `${h} o'clock`;
  if (m === 30) return `half past ${h}`;
  if (m === 15) return `quarter past ${h}`;
  if (m === 45) return `quarter to ${nextH(h)}`;
  return m < 30 ? `${m} minutes past ${h}` : `${60 - m} minutes to ${nextH(h)}`;
}
G["e.time"] = {
  lesson: (p = {}) => ((p.res || 60) <= 15
    ? "The **long hand** shows minutes. Each number on the clock face stands for 5 minutes: the 1 is 5 minutes, the 2 is 10, the 3 is 15, and so on up to 12, which is 0 (the start of the hour).\n\nSo skip count by 5s from the 12 to where the long hand points.\n\nSpecial names: 15 minutes past is **quarter past**, 30 minutes past is **half past**, and 45 minutes past is **quarter to** the next hour.\n\nThe **short hand** shows the hour. It moves slowly between numbers, so read the number it has just passed."
    : "A clock has two hands. The **short hand** points to the **hour**. The **long hand** points to the **minutes**.\n\nWhen the long hand points straight up at 12, it is exactly **o'clock**: the short hand at 3 means 3:00.\n\nWhen the long hand points straight down at 6, it is **half past** the hour (30 minutes). The short hand is then halfway between two numbers; read the smaller one (but 12 comes before 1)."),
  gen(r, level, p = {}) {
    const res = p.res || 60, mode = p.mode || "read";
    const h = r.int(1, 12);
    let mins;
    if (res === 60) mins = [0];
    else if (res === 30) mins = L(level, [[0], [0, 30], [0, 30, 30], [30], [30]]);
    else if (res === 15) mins = L(level, [[0, 30], [15], [45], [15, 30, 45], [15, 45]]);
    else mins = L(level, [[0, 30], [15, 45], [10, 20, 40, 50], range(1, 11).map((k) => 5 * k), [5, 25, 35, 55, 40, 50]]);
    const mm = r.pick(mins);
    if (mode === "words") {
      const phrase = timePhrase(h, mm);
      return {
        q: `Write the time **${phrase}** in numbers.`, a: { kind: "time", h, m: mm }, keypad: "time", prompt: "Time:",
        visual: level <= 2 ? { type: "clock", h, m: mm } : undefined, data: { h, m: mm, mode },
        hints: [mm === 45 ? "\"Quarter to\" means 15 minutes before the next hour." : mm === 0 ? "\"O'clock\" means 0 minutes." : `"${phrase.split(" ").slice(0, -1).join(" ")}" tells the minutes.`, "Write hours, a colon, then two digits for minutes."],
        steps: [`${cap(phrase)} is ${mm} minutes after ${h}.`, `So it is **${timeText(h, mm)}**.`],
      };
    }
    return {
      q: "What time does the clock show?", a: { kind: "time", h, m: mm }, keypad: "time", prompt: "Time:",
      visual: { type: "clock", h, m: mm, showMinutes: res === 5 && level <= 3 }, data: { h, m: mm, mode },
      hints: [`The short hand shows the hour. It is at${mm ? " (or just past)" : ""} the ${h}.`,
        mm === 0 ? "The long hand points to 12, so it is o'clock." : `The long hand points to the ${mm / 5}. Count by 5s from the 12: ${range(1, mm / 5).map((k) => 5 * k).join(", ")}.`],
      steps: [`Hour: ${h}. Minutes: ${mm}.`, `The time is **${timeText(h, mm)}**${mm === 0 || mm === 30 || mm === 15 || mm === 45 ? ` (${timePhrase(h, mm)})` : ""}.`],
    };
  },
};

const LEN_ITEMS = ["ribbon", "pencil", "snake", "worm", "train", "rope", "scarf", "stick", "straw", "crayon"];
G["e.lengthCompare"] = {
  lesson: "**Length** tells how long something is. To compare lengths, line the things up at the **same starting point**.\n\nThe one that reaches further is **longer**; the one that stops first is **shorter**.\n\nWith three or more things, the **longest** reaches furthest of all and the **shortest** is the smallest one.",
  gen(r, level, p = {}) {
    const n = p.n === 2 ? 2 : clamp(L(level, [2, 3, 3, 4, 4]), p.min || 2, 4);
    const gap = L(level, [4, 3, 2, 1, 1]);
    const vals = []; let v = r.int(1, 3);
    for (let i = 0; i < n; i++) { vals.push(v); v += r.int(gap, gap + 2); }
    const values = r.shuffle(vals), labels = r.sample(LEN_ITEMS, n);
    const askLong = p.ask ? p.ask === "long" : r.chance(0.5);
    const word = n === 2 ? (askLong ? "longer" : "shorter") : askLong ? "longest" : "shortest";
    const target = askLong ? Math.max(...values) : Math.min(...values);
    const ans = labels[values.indexOf(target)];
    return mc(r, {
      q: `Which one is **${word}**?`, correct: ans, wrongs: labels.filter((x) => x !== ans), label: (x) => `The ${x}`, n,
      visual: { type: "bars", labels: labels.map(cap), values, horizontal: true },
      hints: ["All the bars start at the same line on the left.", askLong ? "Find the bar that reaches furthest to the right." : "Find the bar that stops first."],
      steps: [`The ${ans} ${askLong ? "reaches the furthest" : "stops first"}.`, `The ${word} is the **${ans}**.`], data: { labels, values, ask: askLong ? "long" : "short" },
    });
  },
};

const RULER_ITEMS = ["crayon", "pencil", "key", "leaf", "feather", "paper clip", "eraser", "spoon", "toy car", "ribbon"];
G["e.ruler"] = {
  lesson: (p = {}) => `To measure with a ruler, put one end of the object exactly at the **0** mark.\n\nThen look at the other end of the object and read the number it lines up with. That number is the length in ${p.unit === "in" ? "**inches** (in)" : "**centimeters** (cm)"}.\n\n${p.nearest ? "If the end is between two marks, choose the mark it is **closest** to. That gives the length to the nearest unit." : "Be careful not to start counting at 1: the first unit runs from 0 to 1."}`,
  gen(r, level, p = {}) {
    const unit = p.unit || "cm";
    const len = L(level, unit === "cm" ? [6, 8, 10, 12, 15] : [4, 5, 6, 8, 12]);
    let obj = r.int(Math.max(1, Math.ceil(len / 3)), len - (p.nearest && level >= 3 ? 1 : 0));
    if (p.nearest && level >= 3) obj = obj + r.pick([0.2, 0.3, 0.7, 0.8]);
    const ans = Math.round(obj);
    const item = r.pick(RULER_ITEMS);
    return {
      q: `How long is the ${item}${p.nearest && level >= 3 ? `, to the nearest ${unit === "cm" ? "centimeter" : "inch"}` : ""}?`, a: num(ans, unit), unit,
      visual: { type: "ruler", length: len, unit, object: obj }, data: { len, obj, unit },
      hints: ["The left end of the object is at 0.", obj === ans ? "Find the number under the right end of the object." : "The right end is between two marks. Which mark is it closer to?"],
      steps: [obj === ans ? `The right end lines up with ${ans}.` : `The right end is about ${obj}, which is closer to ${ans}.`, `The ${item} is **${ans} ${unit}** long.`],
    };
  },
};

const EST_ITEMS = [["a paper clip", 3, "cm"], ["a new crayon", 9, "cm"], ["a pencil", 18, "cm"], ["a sheet of paper (long side)", 28, "cm"],
  ["a classroom door (height)", 2, "m"], ["a school bus", 12, "m"], ["a swimming pool", 25, "m"], ["a toothbrush", 7, "in"],
  ["a grown-up's shoe", 11, "in"], ["a baseball bat", 3, "ft"], ["a bed", 6, "ft"], ["a car", 15, "ft"], ["a spoon", 6, "in"], ["a dinner table", 2, "m"]];
const UNIT_WORD = { cm: "centimeters", m: "meters", in: "inches", ft: "feet" };
G["e.estimate"] = {
  lesson: "To **estimate** a length, compare it with lengths you already know.\n\nUseful benchmarks: your finger is about **1 cm** wide; a big step is about **1 m**; the top part of your thumb is about **1 inch**; a grown-up's foot is about **1 foot** long.\n\nAn estimate does not have to be exact, but it should be sensible. A pencil cannot be 18 meters long!",
  gen(r, level, p = {}) {
    const [item, v, unit] = r.pick(EST_ITEMS);
    const mults = L(level, [[10, 30, 50, 100], [10, 20, 0.1, 50], [5, 10, 0.2, 20], [4, 5, 0.25, 10], [3, 4, 1 / 3, 5]]);
    const wrongs = mults.map((k) => Math.round(v * k)).filter((x) => x > 0 && (x >= v * 2.5 || x <= v / 2.5));
    if (wrongs.length < 2) wrongs.push(v * 10, v * 20);
    return mc(r, {
      q: `About how long is ${item}?`, correct: v, wrongs, label: (x) => `about ${x} ${unit}`,
      hints: [`Think of a benchmark: ${{ cm: "a finger is about 1 cm wide", m: "a big step is about 1 m", in: "the top of your thumb is about 1 inch", ft: "a grown-up's foot is about 1 foot" }[unit]}.`, "Picture the object next to that benchmark. Which choice is sensible?"],
      steps: [`${cap(item)} is about ${v} ${UNIT_WORD[unit]} long.`, `The best estimate is **${v} ${unit}**.`], data: { item, ans: v, unit },
    });
  },
};

const LEN_PAIRS = [["ribbon", "string"], ["red pencil", "blue pencil"], ["garden hose", "jump rope"], ["toy train", "toy truck"], ["snake", "lizard"], ["scarf", "belt"]];
G["e.lengthDiff"] = {
  lesson: "Length problems use the same adding and subtracting you already know, with **units** like cm, m, inches or feet.\n\n**How much longer** or **how much shorter** means find the difference: subtract.\n\n**Joined end to end** or **in all** means put the lengths together: add. Always write the unit in your answer.",
  gen(r, level, p = {}) {
    const unit = r.pick(level <= 2 ? ["cm", "in"] : ["cm", "in", "m", "ft"]);
    const hi = L(level, [20, 35, 50, 75, 100]);
    const kind = r.pick(L(level, [["longer"], ["longer", "total"], ["longer", "total", "cut"], ["longer", "total", "cut"], ["longer", "total", "cut"]]));
    let a = r.int(Math.round(hi / 2), hi), b = r.int(2, a - 1);
    if (kind === "total") { const s = r.int(Math.round(hi / 2), hi); a = r.int(1, s - 1); b = s - a; }
    const [A, B] = r.pick(LEN_PAIRS);
    const nm = r.pick(NAMES);
    let q, ans, sentence;
    if (kind === "longer") { q = `The ${A} is ${a} ${unit} long. The ${B} is ${b} ${unit} long. How much longer is the ${A} than the ${B}?`; ans = a - b; sentence = `${a} - ${b} = ${ans}`; }
    else if (kind === "total") { q = `${nm} lays a ${A} that is ${a} ${unit} long end to end with a ${B} that is ${b} ${unit} long. How long are they together?`; ans = a + b; sentence = `${a} + ${b} = ${ans}`; }
    else { q = `${nm} had a ${A} ${a} ${unit} long and cut some off. Now it is ${b} ${unit} long. How much did ${nm} cut off?`; ans = a - b; sentence = `${a} - ${b} = ${ans}`; }
    return {
      q, a: num(ans, unit), unit, data: { kind, a, b, unit },
      hints: [kind === "total" ? "Putting lengths end to end means adding them." : "This asks for the difference between two lengths.", `Write a number sentence with ${a} and ${b}.`],
      steps: [m(sentence), `The answer is **${ans} ${unit}**.`],
    };
  },
};

/* ================================================================= DATA */

const GRAPH_SETS = [
  { title: "Favourite fruit", labels: ["apple", "banana", "grape", "pear"], noun: "children chose" },
  { title: "Pets in our class", labels: ["dog", "cat", "fish", "bird"], noun: "children have a" },
  { title: "Weather this month", labels: ["sunny", "rainy", "cloudy", "windy"], noun: "days were" },
  { title: "Favourite colour", labels: ["red", "blue", "green", "yellow"], noun: "children chose" },
];
G["e.graph"] = {
  lesson: (p = {}) => ({
    tally: "A **tally** records a count with marks. Each mark is one. The fifth mark crosses the other four, making a bundle of **5**.\n\nTo read a tally, count the bundles by 5s and then count on the single marks: 5, 10, 11, 12.\n\nTallies are quick to make while you are counting things one by one.",
    pictograph: "A **pictograph** uses little pictures to show amounts. Always read the **key** first: it tells how many each picture stands for.\n\nIf one picture means 1, just count the pictures. If one picture means 2, count by 2s.\n\nCompare rows to see which is most or least, and subtract to find how many more.",
  }[p.type] || "A **bar graph** shows amounts as bars. Read along the top of a bar to the number scale to find its value.\n\nThe tallest (or longest) bar is the **most**; the shortest is the **least**.\n\nTo find **how many more**, subtract the smaller value from the bigger one. To find a **total**, add the values together."),
  gen(r, level, p = {}) {
    const type = p.type || "bars";
    if (type === "tally") {
      const n = r.int(L(level, [1, 3, 5, 8, 10]), L(level, [5, 9, 14, 20, 30]));
      const add = level >= 4 && r.chance(0.5) ? r.int(2, 6) : 0;
      const ans = n + add;
      return {
        q: add ? `The tally shows how many birds Theo saw. Then Theo saw ${add} more. How many birds did he see in all?` : "What number does the tally show?",
        a: num(ans), visual: { type: "tally", n }, data: { type, n, add },
        hints: ["Each bundle with a line across it is 5.", `Count the bundles by 5s, then count on the single marks.${add ? ` Then add ${add}.` : ""}`],
        steps: [`The tally shows ${n}${n >= 5 ? ` (${Math.floor(n / 5)} bundle${n >= 10 ? "s" : ""} of 5 and ${n % 5} more)` : ""}.`, add ? `${m(`${n} + ${add} = ${ans}`)}` : "", `The answer is **${ans}**.`].filter(Boolean),
      };
    }
    const g = r.pick(GRAPH_SETS);
    const k = L(level, [3, 3, 4, 4, 4]);
    const labels = g.labels.slice(0, k);
    const key = type === "pictograph" && p.key2 && level >= 3 ? 2 : 1;
    const hiV = L(level, [5, 7, 9, 10, 10]) * (type === "bars" ? L(level, [1, 1, 1, 1.5, 2]) : 1);
    const values = r.sample(range(1, Math.round(hiV)), k).map((v) => v * key);
    const mode = r.pick(L(level, [["count"], ["count", "most", "least"], ["more", "fewer", "most"], ["more", "total2", "fewer"], ["totalAll", "more", "fewer", "total2"]]));
    const [i, j] = r.sample(range(0, k - 1), 2);
    const big = values[i] >= values[j] ? i : j, small = big === i ? j : i;
    const visual = type === "pictograph" ? { type: "pictograph", labels: labels.map(cap), values, key, icon: "star" } : { type: "bars", labels: labels.map(cap), values, title: g.title };
    const keyHint = type === "pictograph" ? (key === 1 ? "Each star stands for 1." : "Each star stands for 2, so count by 2s.") : "Read across from the top of each bar to the numbers.";
    const vt = (x) => `${cap(labels[x])}: ${values[x]}`;
    if (mode === "most" || mode === "least") {
      const target = mode === "most" ? Math.max(...values) : Math.min(...values);
      const ans = labels[values.indexOf(target)];
      return mc(r, {
        q: `${g.title}. Which has the **${mode}**?`, correct: ans, wrongs: labels.filter((x) => x !== ans), label: cap, visual,
        hints: [keyHint, mode === "most" ? "Look for the biggest amount." : "Look for the smallest amount."],
        steps: [labels.map((_, x) => vt(x)).join(", ") + ".", `${cap(ans)} has the ${mode}: **${ans}**.`], data: { type, labels, values, key, mode },
      });
    }
    let q, ans, step;
    if (mode === "count") { q = `${g.title}. How many for **${labels[i]}**?`; ans = values[i]; step = `${vt(i)}.`; }
    else if (mode === "more") { q = `${g.title}. How many more for **${labels[big]}** than for **${labels[small]}**?`; ans = values[big] - values[small]; step = m(`${values[big]} - ${values[small]} = ${ans}`); }
    else if (mode === "fewer") { q = `${g.title}. How many fewer for **${labels[small]}** than for **${labels[big]}**?`; ans = values[big] - values[small]; step = m(`${values[big]} - ${values[small]} = ${ans}`); }
    else if (mode === "total2") { q = `${g.title}. How many for **${labels[i]}** and **${labels[j]}** together?`; ans = values[i] + values[j]; step = m(`${values[i]} + ${values[j]} = ${ans}`); }
    else { q = `${g.title}. What is the total for all of them?`; ans = sum(values); step = m(`${values.join(" + ")} = ${ans}`); }
    return {
      q, a: num(ans), visual, data: { type, labels, values, key, mode, i: mode === "count" || mode === "total2" ? i : big, j: mode === "count" ? i : mode === "total2" ? j : small },
      hints: [keyHint, mode === "count" ? `Find the ${labels[i]} row.` : mode.startsWith("total") ? "Find each amount, then add." : "Find both amounts, then subtract the smaller from the bigger."],
      steps: [mode === "count" ? step : labels.map((_, x) => vt(x)).join(", ") + ".", ...(mode === "count" ? [] : [step]), `The answer is **${ans}**.`],
    };
  },
};

/* ============================================================= FRACTIONS */

const NUMW = ["zero", "one", "two", "three", "four"];
const DENW = { 2: ["half", "halves"], 3: ["third", "thirds"], 4: ["fourth", "fourths"] };
const fracWords = (n, d) => `${NUMW[n]} ${DENW[d][n === 1 ? 0 : 1]}`;
const FRAC_LEVELS = [[[1, 2]], [[1, 2], [1, 4]], [[1, 4], [1, 3], [1, 2]], [[1, 3], [2, 3], [3, 4], [2, 4]], [[2, 3], [3, 4], [2, 4], [4, 4], [3, 3], [2, 2]]];
G["e.fractions"] = {
  lesson: "When a shape is cut into **equal parts**, each part has a special name. Two equal parts are **halves**, three equal parts are **thirds**, and four equal parts are **fourths** (also called quarters).\n\nThe parts must be the **same size**. A shape cut into two unequal pieces is not cut into halves.\n\nIf 3 of 4 equal parts are shaded, we say **three fourths** are shaded. All the parts together make **one whole**: two halves, three thirds or four fourths.",
  gen(r, level, p = {}) {
    const ds = p.ds || [2, 4], mode = p.mode || "name";
    if (mode === "parts") {
      const sorted = ds.slice().sort();
      const d = level >= 4 ? r.pick(sorted.slice(-2)) : sorted[Math.min(sorted.length - 1, Math.floor((level - 1) * sorted.length / 3))];
      const ask = level >= 4 && r.chance(0.5) ? "whole" : "cut";
      if (ask === "whole") return {
        q: `How many **${DENW[d][1]}** make one whole?`, a: num(d), data: { d, mode, ask },
        hints: [`${cap(DENW[d][1])} means the whole is cut into equal parts of that kind.`, `Picture a shape cut into ${DENW[d][1]}. Count the parts.`],
        steps: [`${cap(NUMW[d])} ${DENW[d][1]} make one whole.`, `The answer is **${d}**.`],
      };
      return {
        q: "Into how many equal parts is this shape cut?", a: num(d), data: { d, mode, ask },
        visual: r.chance(0.5) ? { type: "fraccircle", n: 0, d } : { type: "fracbar", n: 0, d },
        hints: ["Count the pieces.", "Each piece is the same size."],
        steps: [`There are ${d} equal parts: the shape is cut into ${DENW[d][1]}.`, `The answer is **${d}**.`],
      };
    }
    let cand = [];
    for (let lv = level; lv >= 1 && !cand.length; lv--) cand = FRAC_LEVELS[lv - 1].filter(([, d]) => ds.includes(d));
    const [n, d] = r.pick(cand);
    const all = [];
    for (const dd of ds) for (let nn = 1; nn <= dd; nn++) if (nn * d !== n * dd) all.push([nn, dd]);
    const label = (f) => (p.tex ? `${fracWords(f[0], f[1])} ($\\frac{${f[0]}}{${f[1]}}$)` : fracWords(f[0], f[1]));
    return mc(r, {
      q: "What part of the shape is shaded?", correct: [n, d], wrongs: r.shuffle(all), label,
      visual: r.chance(0.5) ? { type: "fraccircle", n, d } : { type: "fracbar", n, d },
      hints: [`How many equal parts is the whole cut into? That gives the name: ${DENW[d][1]}.`, "Now count how many parts are shaded."],
      steps: [`The whole has ${d} equal parts, so each part is one ${DENW[d][0]}.`, `${n} ${n === 1 ? "part is" : "parts are"} shaded: **${fracWords(n, d)}**.`], data: { n, d, mode },
    });
  },
};

/* =========================================================== NUMBER LINE */

G["e.numberLine"] = {
  lesson: "A **number line** shows numbers in order, evenly spaced. Numbers get bigger as you move to the **right**.\n\nNot every tick has a label. To find an unlabelled tick, start at a labelled number and count the jumps: work out how much each jump is worth first.\n\nYou can also **add** on a number line by jumping right, and **subtract** by jumping left.",
  gen(r, level, p = {}) {
    const max = p.max || 20;
    const cfg = max <= 20
      ? L(level, [[0, 10, 1, 5], [0, 10, 1, 2], [0, 20, 1, 5], [0, 20, 1, 10], [10, 20, 1, 5]])
      : L(level, [[0, 20, 1, 5], [0, 50, 5, 10], [0, 100, 10, 50], [0, 100, 5, 20], [r.int(1, 7) * 10, 0, 1, 10]]);
    let [min, mx, step, labelEvery] = cfg;
    if (mx === 0) mx = min + 20;
    const jump = p.jumps && level >= 2 && r.chance(0.5);
    if (jump) {
      const a = min + step * r.int(0, Math.floor((mx - min) / step / 2));
      const b = step * r.int(1, Math.floor((mx - a) / step));
      const back = level >= 4 && r.chance(0.5);
      const from = back ? a + b : a, to = back ? a : a + b;
      return {
        q: `Start at ${m(from)} and jump ${back ? "back" : "forward"} ${m(b)}. Where do you land?`, a: num(to),
        visual: { type: "numberline", min, max: mx, step, labelEvery, points: [{ x: from, label: String(from) }], jumps: [{ from, to, label: (back ? "−" : "+") + b }] },
        data: { min, max: mx, step, labelEvery, from, b, back },
        hints: [`Each tick is worth ${step}.`, `${back ? "Jumping back means subtract" : "Jumping forward means add"}: ${from} ${back ? "−" : "+"} ${b}.`],
        steps: [m(`${from} ${back ? "-" : "+"} ${b} = ${to}`), `You land on **${to}**.`],
      };
    }
    const ks = range(0, Math.round((mx - min) / step)).filter((k) => (k * step) % labelEvery !== 0);
    const x = min + step * r.pick(ks);
    const prev = x - ((x - min) % labelEvery);
    return {
      q: "What number does the dot show?", a: num(x),
      visual: { type: "numberline", min, max: mx, step, labelEvery, points: [{ x }] },
      data: { min, max: mx, step, labelEvery, x },
      hints: [`Each small jump between ticks is worth ${step}.`, `Start at ${prev} and count the ticks to the dot${step > 1 ? ` by ${step}s` : ""}.`],
      steps: [`From ${prev}, count ${(x - prev) / step} tick${(x - prev) / step === 1 ? "" : "s"} of ${step}: ${range(1, (x - prev) / step).map((k) => prev + k * step).join(", ")}.`, `The dot is at **${x}**.`],
    };
  },
};

// Drop keys whose value is undefined so problems serialise cleanly.
for (const g of Object.values(G)) {
  const raw = g.gen;
  g.gen = (r, level, params) => {
    const p = raw(r, level, params || {});
    for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
    return p;
  };
}
export const GENERATORS = G;

/* ================================================================ SKILLS */

const S = (id, name, grade, subject, topic, gen, params, extra = {}) => ({ id, name, grade, subject, topic, gen, params, ...extra });
const WP_BASIC = ["addTo", "takeFrom", "putTogether"];
const WP_G1 = ["addTo", "takeFrom", "putTogether", "takeApart", "changeUnknown", "compare"];
const WP_G2 = ["addTo", "takeFrom", "putTogether", "takeApart", "compare", "compareBigger", "compareSmaller", "changeUnknown", "startUnknownAdd", "startUnknownSub"];

export const SKILLS = [
  /* ---------- Pre-K ---------- */
  S("pk-count-5", "Count up to 5 objects", "prek", "counting", "Counting objects", "e.countObjects", { max: 5, pic: "objects" }, { keywords: ["how many", "count"] }),
  S("pk-count-10", "Count up to 10 objects", "prek", "counting", "Counting objects", "e.countObjects", { max: 10, pic: "objects" }, { keywords: ["how many", "count"] }),
  S("pk-tenframe-5", "Ten-frames to 5", "prek", "counting", "Seeing numbers", "e.countObjects", { max: 5, pic: "tenframe" }, { keywords: ["ten frame", "subitize"] }),
  S("pk-dice", "Dice dot patterns", "prek", "counting", "Seeing numbers", "e.countObjects", { max: 6, pic: "dice" }, { keywords: ["subitize", "dots"] }),
  S("pk-fingers", "Count fingers", "prek", "counting", "Seeing numbers", "e.countObjects", { max: 10, pic: "fingers" }, { keywords: ["hands"] }),
  S("pk-numeral-qty", "Match a group to its number (to 5)", "prek", "counting", "Number recognition", "e.numeralMatch", { mode: "qty2num", max: 5 }, { keywords: ["numerals"] }),
  S("pk-numeral-word", "Number words to 10", "prek", "counting", "Number recognition", "e.numeralMatch", { mode: "word2num", max: 10 }, { keywords: ["words", "read numbers"] }),
  S("pk-count-on-10", "What comes next? (to 10)", "prek", "counting", "Counting sequence", "e.countSeq", { dir: 1, max: 10 }, { keywords: ["count on", "next number"] }),
  S("pk-after-10", "Number just after (to 10)", "prek", "number", "Before, after, between", "e.beforeAfter", { max: 10, kind: "after" }),
  S("pk-more", "Which group has more?", "prek", "counting", "Comparing groups", "e.compareGroups", { ask: "more" }, { keywords: ["more", "compare"] }),
  S("pk-fewer", "Which group has fewer?", "prek", "counting", "Comparing groups", "e.compareGroups", { ask: "fewer" }, { keywords: ["fewer", "less", "compare"] }),
  S("pk-ordinal-5", "First, second, third...", "prek", "counting", "Ordinal numbers", "e.ordinal", { maxPos: 5 }, { keywords: ["position", "first"] }),
  S("pk-shapes", "Name basic shapes", "prek", "geometry", "2-D shapes", "e.shape2d", { set: "pk" }, { keywords: ["circle", "square", "triangle"] }),
  S("pk-position", "Left, right and between", "prek", "geometry", "Position words", "e.position", {}, { keywords: ["left", "right", "between"] }),
  S("pk-pattern-ab", "Simple patterns", "prek", "algebra", "Patterns", "e.pattern", { off: 0 }, { keywords: ["AB pattern", "what comes next"] }),
  S("pk-odd-one-out", "Which one does not belong?", "prek", "data", "Sorting", "e.oddOneOut", {}, { keywords: ["sort", "same", "different"] }),
  S("pk-sort-count", "Sort and count", "prek", "data", "Sorting", "e.sortCount", {}, { keywords: ["sort", "classify"] }),
  S("pk-add-pics-5", "Put together (to 5)", "prek", "operations", "Adding with pictures", "e.addPics", { max: 5 }, { keywords: ["add", "plus", "in all"] }),
  S("pk-take-away-5", "Take away (to 5)", "prek", "operations", "Taking away", "e.subPics", { max: 5 }, { keywords: ["subtract", "minus", "left"] }),
  S("pk-long-short", "Longer or shorter?", "prek", "measurement", "Comparing length", "e.lengthCompare", { n: 2 }, { keywords: ["long", "short"] }),
  S("pk-coins", "Name the coin", "prek", "measurement", "Money", "e.coins", { mode: "name" }, { keywords: ["penny", "nickel", "dime", "quarter"] }),

  /* ---------- Kindergarten ---------- */
  S("k-count-20", "Count up to 20 objects", "k", "counting", "Counting objects", "e.countObjects", { max: 20, pic: "objects" }, { std: "K.CC.B.5" }),
  S("k-tenframe", "Ten-frames to 10", "k", "counting", "Seeing numbers", "e.countObjects", { max: 10, pic: "tenframe" }, { std: "K.CC.B.5" }),
  S("k-qty-num-20", "Match a group to its number (to 20)", "k", "counting", "Number recognition", "e.numeralMatch", { mode: "qty2num", max: 20 }, { std: "K.CC.B.4" }),
  S("k-num-word-20", "Number words to 20", "k", "counting", "Number recognition", "e.numeralMatch", { mode: "num2word", max: 20 }, { std: "K.CC.A.3" }),
  S("k-count-on-100", "Count on to 100", "k", "counting", "Counting sequence", "e.countSeq", { dir: 1, max: 100 }, { std: "K.CC.A.2" }),
  S("k-count-back-10", "Count back from 10", "k", "counting", "Counting sequence", "e.countSeq", { dir: -1, max: 10 }, { std: "K.CC.A.2", keywords: ["countdown"] }),
  S("k-before-after-20", "Before, after and between (to 20)", "k", "number", "Before, after, between", "e.beforeAfter", { max: 20, kind: "mixed" }, { std: "K.CC.A.2" }),
  S("k-compare-groups", "More, fewer or the same", "k", "counting", "Comparing groups", "e.compareGroups", { ask: "mixed" }, { std: "K.CC.C.6" }),
  S("k-compare-10", "Which number is greater? (to 10)", "k", "number", "Comparing numbers", "e.compareNum", { max: 10, mode: "words" }, { std: "K.CC.C.7" }),
  S("k-ordinal-10", "Ordinal numbers to tenth", "k", "counting", "Ordinal numbers", "e.ordinal", { maxPos: 10 }),
  S("k-teen", "Teen numbers: ten and some more", "k", "number", "Place value", "e.placeValue", { mode: "teen" }, { std: "K.NBT.A.1" }),
  S("k-count-tens", "Count by 10s to 100", "k", "counting", "Skip counting", "e.skipCount", { by: 10, max: 100 }, { std: "K.CC.A.1", fact: true }),
  S("k-shapes-2d", "Name flat shapes", "k", "geometry", "2-D shapes", "e.shape2d", { set: "k" }, { std: "K.G.A.2" }),
  S("k-shapes-3d", "Name solid shapes", "k", "geometry", "3-D shapes", "e.shape3d", { mode: "name" }, { std: "K.G.A.2" }),
  S("k-flat-solid", "Flat or solid?", "k", "geometry", "3-D shapes", "e.shape3d", { mode: "flat" }, { std: "K.G.A.3" }),
  S("k-sides", "Count the sides of a shape", "k", "geometry", "Shape attributes", "e.shapeAttr", { attr: "sides" }, { std: "K.G.B.4" }),
  S("k-position", "Position words", "k", "geometry", "Position words", "e.position", { vertical: true }, { std: "K.G.A.1", keywords: ["above", "below", "beside"] }),
  S("k-patterns", "Repeating patterns", "k", "algebra", "Patterns", "e.pattern", { off: 2 }),
  S("k-add-pics-10", "Add with pictures (to 10)", "k", "operations", "Adding with pictures", "e.addPics", { max: 10 }, { std: "K.OA.A.1" }),
  S("k-sub-pics-10", "Take away with pictures (to 10)", "k", "operations", "Taking away", "e.subPics", { max: 10 }, { std: "K.OA.A.1" }),
  S("k-add-5", "Addition facts to 5", "k", "operations", "Addition facts", "e.addFacts", { max: 5, form: "plain" }, { std: "K.OA.A.5", fact: true }),
  S("k-sub-5", "Subtraction facts to 5", "k", "operations", "Subtraction facts", "e.subFacts", { max: 5, form: "plain" }, { std: "K.OA.A.5", fact: true }),
  S("k-bonds-10", "Number bonds to 10", "k", "operations", "Number bonds", "e.bonds", { max: 10 }, { std: "K.OA.A.3" }),
  S("k-make-10", "Partners of ten", "k", "operations", "Make 10", "e.makeTen", { mode: "partner", upto: "10" }, { std: "K.OA.A.4", fact: true }),
  S("k-word-10", "Story problems (to 10)", "k", "operations", "Word problems", "e.wordProblem", { max: 10, kinds: WP_BASIC }, { std: "K.OA.A.2" }),
  S("k-compare-length", "Compare lengths", "k", "measurement", "Comparing length", "e.lengthCompare", {}, { std: "K.MD.A.2" }),
  S("k-sort-count", "Sort, count and compare", "k", "data", "Sorting", "e.sortCount", { big: true }, { std: "K.MD.B.3" }),

  /* ---------- Grade 1 ---------- */
  S("g1-count-120", "Count on to 120", "1", "counting", "Counting sequence", "e.countSeq", { dir: 1, max: 120 }, { std: "1.NBT.A.1" }),
  S("g1-count-back-120", "Count back within 120", "1", "counting", "Counting sequence", "e.countSeq", { dir: -1, max: 120 }, { std: "1.NBT.A.1" }),
  S("g1-read-numbers", "Read number words to 120", "1", "number", "Number recognition", "e.numeralMatch", { mode: "word2num", max: 120 }, { std: "1.NBT.A.1" }),
  S("g1-before-after-120", "Before, after and between (to 120)", "1", "number", "Before, after, between", "e.beforeAfter", { max: 120, kind: "mixed" }, { std: "1.NBT.A.1" }),
  S("g1-tens-ones", "Tens and ones", "1", "number", "Place value", "e.placeValue", { mode: "tensOnes" }, { std: "1.NBT.B.2" }),
  S("g1-compare-100", "Compare two-digit numbers", "1", "number", "Comparing numbers", "e.compareNum", { max: 100, mode: "symbol" }, { std: "1.NBT.B.3", keywords: ["greater than", "less than"] }),
  S("g1-ten-more-less", "10 more, 10 less", "1", "number", "Mental maths with tens", "e.tens", { mode: "moreLess", ds: [10], max: 100 }, { std: "1.NBT.C.5" }),
  S("g1-tens-add-sub", "Add and subtract tens", "1", "operations", "Mental maths with tens", "e.tens", { mode: "multiples" }, { std: "1.NBT.C.6" }),
  S("g1-add-10", "Addition facts to 10", "1", "operations", "Addition facts", "e.addFacts", { max: 10, form: "plain" }, { std: "1.OA.C.6", fact: true }),
  S("g1-sub-10", "Subtraction facts to 10", "1", "operations", "Subtraction facts", "e.subFacts", { max: 10, form: "plain" }, { std: "1.OA.C.6", fact: true }),
  S("g1-add-20", "Addition facts to 20", "1", "operations", "Addition facts", "e.addFacts", { max: 20, form: "plain" }, { std: "1.OA.C.6", fact: true }),
  S("g1-sub-20", "Subtraction facts to 20", "1", "operations", "Subtraction facts", "e.subFacts", { max: 20, form: "plain" }, { std: "1.OA.C.6", fact: true }),
  S("g1-missing-addend", "Missing addend", "1", "operations", "Unknown numbers", "e.addFacts", { max: 20, form: "missing" }, { std: "1.OA.D.8" }),
  S("g1-missing-sub", "Missing number in subtraction", "1", "operations", "Unknown numbers", "e.subFacts", { max: 20, form: "missing" }, { std: "1.OA.B.4" }),
  S("g1-doubles", "Doubles", "1", "operations", "Addition strategies", "e.doubles", { near: false }, { std: "1.OA.C.6", fact: true }),
  S("g1-near-doubles", "Near doubles", "1", "operations", "Addition strategies", "e.doubles", { near: true }, { std: "1.OA.C.6", fact: true }),
  S("g1-make-10-add", "Make a ten to add", "1", "operations", "Addition strategies", "e.makeTen", { mode: "bridge" }, { std: "1.OA.C.6", fact: true }),
  S("g1-make-next-ten", "How many to the next ten?", "1", "operations", "Make 10", "e.makeTen", { mode: "partner", upto: "any" }, { std: "1.OA.C.6", fact: true }),
  S("g1-fact-families", "Fact families", "1", "operations", "Unknown numbers", "e.factFamily", { max: 20 }, { std: "1.OA.B.4" }),
  S("g1-bonds-20", "Number bonds to 20", "1", "operations", "Number bonds", "e.bonds", { max: 20 }, { std: "1.OA.C.6" }),
  S("g1-add-three", "Add three numbers", "1", "operations", "Addition strategies", "e.addThree", { max: 20, count: 3 }, { std: "1.OA.A.2" }),
  S("g1-true-false", "True number sentences", "1", "operations", "Meaning of =", "e.trueFalse", { max: 20 }, { std: "1.OA.D.7", keywords: ["equal sign"] }),
  S("g1-add-2d-1d", "Add a one-digit number to a two-digit number", "1", "operations", "Adding within 100", "e.multiDigit", { kind: "2d1d", op: "+" }, { std: "1.NBT.C.4" }),
  S("g1-word-problems", "Word problems within 20", "1", "operations", "Word problems", "e.wordProblem", { max: 20, kinds: WP_G1 }, { std: "1.OA.A.1" }),
  S("g1-word-compare", "Compare word problems", "1", "operations", "Word problems", "e.wordProblem", { max: 20, kinds: ["compare", "compareBigger", "compareSmaller"] }, { std: "1.OA.A.1", keywords: ["how many more"] }),
  S("g1-time-half", "Time to the hour and half hour", "1", "measurement", "Telling time", "e.time", { res: 30 }, { std: "1.MD.B.3" }),
  S("g1-order-length", "Order by length", "1", "measurement", "Comparing length", "e.lengthCompare", { min: 3 }, { std: "1.MD.A.1" }),
  S("g1-measure-cm", "Measure with a ruler (cm)", "1", "measurement", "Measuring length", "e.ruler", { unit: "cm" }, { std: "1.MD.A.2" }),
  S("g1-coin-values", "Coin values", "1", "measurement", "Money", "e.coins", { mode: "value" }),
  S("g1-count-coins", "Count pennies, nickels and dimes", "1", "measurement", "Money", "e.countCoins", { set: "pnd" }),
  S("g1-pictograph", "Read a picture graph", "1", "data", "Graphs", "e.graph", { type: "pictograph" }, { std: "1.MD.C.4" }),
  S("g1-tally", "Read tally marks", "1", "data", "Graphs", "e.graph", { type: "tally" }, { std: "1.MD.C.4" }),
  S("g1-shapes", "Name more flat shapes", "1", "geometry", "2-D shapes", "e.shape2d", { set: "g1" }, { std: "1.G.A.1" }),
  S("g1-corners", "Count corners", "1", "geometry", "Shape attributes", "e.shapeAttr", { attr: "corners" }, { std: "1.G.A.1", keywords: ["vertices"] }),
  S("g1-halves-fourths", "Halves and fourths", "1", "fractions", "Equal shares", "e.fractions", { ds: [2, 4], mode: "name" }, { std: "1.G.A.3", keywords: ["half", "quarter"] }),
  S("g1-equal-parts", "Equal parts", "1", "fractions", "Equal shares", "e.fractions", { ds: [2, 4], mode: "parts" }, { std: "1.G.A.3" }),
  S("g1-skip-2", "Count by 2s", "1", "counting", "Skip counting", "e.skipCount", { by: 2, max: 50 }, { fact: true }),
  S("g1-skip-5", "Count by 5s", "1", "counting", "Skip counting", "e.skipCount", { by: 5, max: 100 }, { fact: true }),
  S("g1-number-line", "Read a number line", "1", "number", "Number line", "e.numberLine", { max: 20 }),

  /* ---------- Grade 2 ---------- */
  S("g2-hundreds", "Hundreds, tens and ones", "2", "number", "Place value", "e.placeValue", { mode: "hundreds" }, { std: "2.NBT.A.1" }),
  S("g2-expanded", "Expanded form", "2", "number", "Place value", "e.expanded", { digits: 3 }, { std: "2.NBT.A.3" }),
  S("g2-number-names", "Number names to 1000", "2", "number", "Number recognition", "e.numeralMatch", { mode: "num2word", max: 1000 }, { std: "2.NBT.A.3" }),
  S("g2-compare-1000", "Compare three-digit numbers", "2", "number", "Comparing numbers", "e.compareNum", { max: 1000, mode: "symbol" }, { std: "2.NBT.A.4" }),
  S("g2-order-1000", "Order three-digit numbers", "2", "number", "Comparing numbers", "e.orderNums", { max: 1000 }, { std: "2.NBT.A.4" }),
  S("g2-skip-5", "Count by 5s to 1000", "2", "counting", "Skip counting", "e.skipCount", { by: 5, max: 1000 }, { std: "2.NBT.A.2", fact: true }),
  S("g2-skip-10", "Count by 10s from any number", "2", "counting", "Skip counting", "e.skipCount", { by: 10, max: 1000, any: true }, { std: "2.NBT.A.2", fact: true }),
  S("g2-skip-100", "Count by 100s", "2", "counting", "Skip counting", "e.skipCount", { by: 100, max: 1000 }, { std: "2.NBT.A.2", fact: true }),
  S("g2-10-100-more-less", "10 or 100 more or less", "2", "number", "Mental maths with tens", "e.tens", { mode: "moreLess", ds: [10, 100], max: 1000 }, { std: "2.NBT.B.8" }),
  S("g2-add-20-all", "Addition within 20: all forms", "2", "operations", "Addition facts", "e.addFacts", { max: 20, form: "mixed" }, { std: "2.OA.B.2" }),
  S("g2-sub-20-all", "Subtraction within 20: all forms", "2", "operations", "Subtraction facts", "e.subFacts", { max: 20, form: "mixed" }, { std: "2.OA.B.2" }),
  S("g2-add-2d", "Add two-digit numbers (no regrouping)", "2", "operations", "Adding within 100", "e.multiDigit", { kind: "2d2d", op: "+", regroup: "no" }, { std: "2.NBT.B.5" }),
  S("g2-add-2d-regroup", "Add two-digit numbers with regrouping", "2", "operations", "Adding within 100", "e.multiDigit", { kind: "2d2d", op: "+", regroup: "yes" }, { std: "2.NBT.B.5", keywords: ["carry"] }),
  S("g2-sub-2d", "Subtract two-digit numbers (no regrouping)", "2", "operations", "Subtracting within 100", "e.multiDigit", { kind: "2d2d", op: "-", regroup: "no" }, { std: "2.NBT.B.5" }),
  S("g2-sub-2d-regroup", "Subtract two-digit numbers with regrouping", "2", "operations", "Subtracting within 100", "e.multiDigit", { kind: "2d2d", op: "-", regroup: "yes" }, { std: "2.NBT.B.5", keywords: ["borrow"] }),
  S("g2-add-3d", "Add three-digit numbers", "2", "operations", "Adding within 1000", "e.multiDigit", { kind: "3d", op: "+" }, { std: "2.NBT.B.7" }),
  S("g2-sub-3d", "Subtract three-digit numbers", "2", "operations", "Subtracting within 1000", "e.multiDigit", { kind: "3d", op: "-" }, { std: "2.NBT.B.7" }),
  S("g2-add-four", "Add up to four numbers", "2", "operations", "Adding within 100", "e.addThree", { max: 100, count: 4 }, { std: "2.NBT.B.6" }),
  S("g2-even-odd", "Even and odd", "2", "operations", "Even and odd", "e.evenOdd", { max: 30 }, { std: "2.OA.C.3" }),
  S("g2-equal-groups", "Equal groups", "2", "operations", "Equal groups and arrays", "e.equalGroups", { mode: "groups" }, { std: "2.OA.C.4", keywords: ["repeated addition"] }),
  S("g2-arrays", "Arrays", "2", "operations", "Equal groups and arrays", "e.equalGroups", { mode: "array" }, { std: "2.OA.C.4", keywords: ["rows", "columns"] }),
  S("g2-word-problems", "Word problems within 100", "2", "operations", "Word problems", "e.wordProblem", { max: 100, kinds: WP_G2 }, { std: "2.OA.A.1" }),
  S("g2-two-step", "Two-step word problems", "2", "operations", "Word problems", "e.twoStep", { max: 100 }, { std: "2.OA.A.1" }),
  S("g2-time-5", "Time to 5 minutes", "2", "measurement", "Telling time", "e.time", { res: 5 }, { std: "2.MD.C.7" }),
  S("g2-time-words", "Quarter past, half past, quarter to", "2", "measurement", "Telling time", "e.time", { res: 15, mode: "words" }, { std: "2.MD.C.7" }),
  S("g2-time-quarter", "Time to the quarter hour", "2", "measurement", "Telling time", "e.time", { res: 15 }, { std: "2.MD.C.7" }),
  S("g2-count-coins", "Count coins with quarters", "2", "measurement", "Money", "e.countCoins", { set: "pndq" }, { std: "2.MD.C.8" }),
  S("g2-dollars", "Count bills and coins", "2", "measurement", "Money", "e.countCoins", { set: "bills" }, { std: "2.MD.C.8" }),
  S("g2-make-amount", "Make an amount with coins", "2", "measurement", "Money", "e.makeAmount", {}, { std: "2.MD.C.8" }),
  S("g2-measure-cm", "Measure to the nearest centimeter", "2", "measurement", "Measuring length", "e.ruler", { unit: "cm", nearest: true }, { std: "2.MD.A.1" }),
  S("g2-measure-in", "Measure to the nearest inch", "2", "measurement", "Measuring length", "e.ruler", { unit: "in", nearest: true }, { std: "2.MD.A.1" }),
  S("g2-estimate-length", "Estimate lengths", "2", "measurement", "Measuring length", "e.estimate", {}, { std: "2.MD.A.3" }),
  S("g2-length-problems", "Length word problems", "2", "measurement", "Measuring length", "e.lengthDiff", {}, { std: "2.MD.B.5" }),
  S("g2-bar-graph", "Read a bar graph", "2", "data", "Graphs", "e.graph", { type: "bars" }, { std: "2.MD.D.10" }),
  S("g2-pictograph", "Picture graphs with a key", "2", "data", "Graphs", "e.graph", { type: "pictograph", key2: true }, { std: "2.MD.D.10" }),
  S("g2-fractions", "Halves, thirds and fourths", "2", "fractions", "Equal shares", "e.fractions", { ds: [2, 3, 4], mode: "name", tex: true }, { std: "2.G.A.3" }),
  S("g2-equal-parts", "Equal parts of a whole", "2", "fractions", "Equal shares", "e.fractions", { ds: [2, 3, 4], mode: "parts" }, { std: "2.G.A.3" }),
  S("g2-shape-clues", "Shapes by their attributes", "2", "geometry", "2-D shapes", "e.shape2d", { set: "g2", mode: "clue" }, { std: "2.G.A.1" }),
  S("g2-solid-parts", "Faces, edges and vertices", "2", "geometry", "3-D shapes", "e.shape3d", { mode: "faces" }, { std: "2.G.A.1" }),
  S("g2-number-line", "Number lines within 100", "2", "number", "Number line", "e.numberLine", { max: 100, jumps: true }, { std: "2.MD.B.6" }),
  S("g2-num-patterns", "Number patterns", "2", "algebra", "Patterns", "e.numPattern", {}, { keywords: ["rule"] }),
];
