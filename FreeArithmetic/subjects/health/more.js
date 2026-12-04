// Health & PE expansion: 8 more skills per grade (prek..college).
// Procedural generators (each problem carries `data` for independent recomputation in tests/health-more.test.mjs),
// plus bank/classify/order generators over the new banks and a glossary vocabulary skill per grade.
import { L, num, mc, fmt, NAMES, bankGen, classifyGen, orderGen } from "./util.js";
import { vocabGen } from "../../engine/vocab.js";
import { MBANKS } from "./more_banks.js";
import { MSETS, MORDERS } from "./more_sets.js";
import { GLOSSARY } from "./glossary.js";

export { MBANKS, MSETS, MORDERS, GLOSSARY };

const G = {};
G["hl.mc2"] = bankGen(MBANKS);
G["hl.classify2"] = classifyGen(MSETS);
G["hl.order2"] = orderGen(MORDERS);
G["hl.vocab"] = vocabGen(GLOSSARY);

/* ------------------------------------------------------------ helpers */
const sumA = (a) => a.reduce((s, x) => s + x, 0);
const rd = (x, dp = 0) => { const k = 10 ** dp; return Math.round(x * k + (x >= 0 ? 1e-9 : -1e-9)) / k; };
// true when x is (almost) exactly halfway at dp decimals: such values are avoided so rounding is unambiguous.
const nearHalf = (x, dp = 0) => { const k = Math.abs(x) * 10 ** dp; return Math.abs(k - Math.floor(k) - 0.5) < 1e-6; };
const comma = (x, dp) => { const s = fmt(x, dp); const [i, d] = s.split("."); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d ? "." + d : ""); };
const nm = (r) => r.pick(NAMES);
const two = (r) => r.sample(NAMES, 2);
const plural = (n, w, ws = w + "s") => `${n} ${n === 1 ? w : ws}`;
const NP = (q, value, hints, steps, data, opt = {}) => {
  const a = num(value, opt.tol ? { tol: opt.tol } : {});
  const p = { q, a, hints, steps, data };
  if (opt.unit) p.unit = opt.unit;
  if (opt.visual) p.visual = opt.visual;
  return p;
};
// Try a generator a few times until it avoids rounding ties; the last attempt is returned regardless.
const retry = (f, ok) => { let v; for (let i = 0; i < 30; i++) { v = f(); if (ok(v)) return v; } return v; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const clock12 = (mins) => { const m = ((mins % 1440) + 1440) % 1440; const h24 = Math.floor(m / 60); return { h: ((h24 + 11) % 12) + 1, m: m % 60, pm: h24 >= 12 }; };
const clockTxt = (mins) => { const c = clock12(mins); return `${c.h}:${String(c.m).padStart(2, "0")} ${c.pm ? "p.m." : "a.m."}`; };

/* ============================================================ hl.count (Pre-K counting, K adding) */
const COUNT_CTX = [
  { shape: "apple", one: "apple", many: "apples", where: "on the snack plate", eat: "ate" },
  { shape: "ball", one: "ball", many: "balls", where: "in the PE basket", eat: "took out" },
  { shape: "heart", one: "heart", many: "hearts", where: "on the kindness chart", eat: "gave away" },
  { shape: "fish", one: "fish", many: "fish", where: "in the pond", eat: "saw swim away" },
];
G["hl.count"] = {
  lesson: (p = {}) => p.mode === "add"
    ? "Counting helps us keep track of healthy things: pieces of fruit, jumps, minutes of play.\n\nTo **add**, count the first group, then keep counting the second group. To **take away**, count how many there are, then count back the ones that are gone.\n\nReal-world example: you have 3 strawberries and a friend gives you 2 more. Count on from 3: four, five. Now you have 5."
    : "We count things one at a time, touching each one and saying a number.\n\nThe **last number** you say tells **how many** there are.\n\nReal-world example: count the apples on your snack plate: one, two, three. There are 3 apples!",
  gen(r, level, p = {}) {
    const c = r.pick(COUNT_CTX);
    const who = nm(r);
    const word = (n) => (n === 1 ? c.one : c.many);
    if (p.mode !== "add") {
      if (level <= 4) {
        const n = r.int(...L(level, [[1, 3], [2, 5], [4, 7], [6, 10]]));
        return NP(`How many ${c.many} are ${c.where}?`, n,
          ["Touch each one and say a number.", "The last number you say is how many."],
          [`Count them one by one: ${Array.from({ length: n }, (_, i) => i + 1).join(", ")}.`, `**Answer:** ${n}`],
          { mode: "count", parts: [n], take: 0 }, { visual: { type: "objects", groups: [{ n, shape: c.shape }] } });
      }
      const n = r.int(5, 10), k = r.int(1, 3);
      return NP(`There were ${n} ${c.many} ${c.where}. ${who} ${c.eat} ${plural(k, c.one, c.many)}. How many are left?`, n - k,
        ["Count all of them first.", `Then count back ${k}.`],
        [`Start with ${n}. Take away ${k}.`, `${n} − ${k} = ${n - k}`, `**Answer:** ${n - k}`],
        { mode: "count", parts: [n], take: k }, { visual: { type: "objects", groups: [{ n, shape: c.shape }], cross: k } });
    }
    if (level <= 3) {
      const max = L(level, [5, 7, 10]);
      const a = r.int(1, max - 1), b = r.int(1, max - a);
      return NP(`${who} has ${plural(a, c.one, c.many)}. ${who} gets ${b} more. How many ${c.many} now?`, a + b,
        [`Start at ${a} and count on ${b} more.`, `${a} + ${b} = ?`],
        [`${a} and ${b} more make ${a + b}.`, `**Answer:** ${a + b}`],
        { mode: "add", parts: [a, b], take: 0 }, { visual: { type: "objects", groups: [{ n: a, shape: c.shape }, { n: b, shape: c.shape, color: "#16a34a" }] } });
    }
    if (level === 4) {
      const n = r.int(4, 10), k = r.int(1, n - 1);
      return NP(`There are ${n} ${c.many} ${c.where}. ${who} ${c.eat} ${k}. How many ${word(n - k)} are left?`, n - k,
        ["Count them all, then take some away.", `Count back ${k} from ${n}.`],
        [`${n} − ${k} = ${n - k}`, `**Answer:** ${n - k}`],
        { mode: "add", parts: [n], take: k }, { visual: { type: "objects", groups: [{ n, shape: c.shape }], cross: k } });
    }
    const a = r.int(1, 4), b = r.int(1, 3), d = r.int(1, Math.max(1, 10 - a - b));
    return NP(`${who} counts ${a} ${word(a)}, then ${b} more, then ${d} more. How many altogether?`, a + b + d,
      ["Add the first two groups.", "Then add the last group."],
      [`${a} + ${b} = ${a + b}`, `${a + b} + ${d} = ${a + b + d}`, `**Answer:** ${a + b + d}`],
      { mode: "add", parts: [a, b, d], take: 0 }, { visual: { type: "objects", groups: [{ n: a, shape: c.shape }, { n: b, shape: c.shape, color: "#16a34a" }, { n: d, shape: c.shape, color: "#2563eb" }] } });
  },
};

/* ============================================================ hl.minutes (K brushing, grade 1 active play) */
G["hl.minutes"] = {
  lesson: (p = {}) => p.mode === "play"
    ? "Kids need about **60 minutes** of active play every day. It can be split into pieces: 20 minutes at recess, 15 minutes biking, 25 minutes playing tag.\n\nTo find the **total**, add the pieces. To find **how many more** minutes you need, subtract what you have done from 60.\n\nReal-world example: Jo played for 35 minutes. 60 − 35 = 25 more minutes to go."
    : "Brush your teeth **2 times a day**: in the morning and before bed. Each time, brush for about **2 minutes**.\n\nYou can add the minutes to find a total, or count by 2s to find how many times you brushed in a few days.\n\nReal-world example: in 3 days you brush 2, 4, 6 times.",
  gen(r, level, p = {}) {
    const who = nm(r);
    if (p.mode === "play") {
      const ACT = ["playing tag", "riding a bike", "jumping rope", "dancing", "swimming", "playing soccer", "climbing at the park", "skipping"];
      if (level <= 2) {
        const [x, y] = r.sample(ACT, 2);
        const a = level === 1 ? 10 * r.int(1, 3) : r.int(5, 30), b = level === 1 ? 10 * r.int(1, 3) : r.int(5, 30);
        return NP(`${who} spent ${a} minutes ${x} and ${b} minutes ${y}. How many active minutes is that in all?`, a + b,
          ["Add the two times.", `${a} + ${b} = ?`], [`${a} + ${b} = ${a + b}`, `**Answer:** ${a + b} minutes`],
          { mode: "play", parts: [a, b], take: 0 }, { unit: "minutes" });
      }
      if (level === 3) {
        const had = 5 * r.int(2, 11);
        return NP(`Kids need about 60 active minutes a day. ${who} has been active for ${had} minutes. How many more minutes does ${who} need?`, 60 - had,
          ["Subtract what has been done from 60.", `60 − ${had} = ?`], [`60 − ${had} = ${60 - had}`, `**Answer:** ${60 - had} minutes`],
          { mode: "play", parts: [60], take: had }, { unit: "minutes" });
      }
      if (level === 4) {
        const acts = r.sample(ACT, 3), ts = acts.map(() => r.int(5, 25));
        return NP(`${who}'s day: ${acts.map((x, i) => `${ts[i]} minutes ${x}`).join(", ")}. How many active minutes altogether?`, sumA(ts),
          ["Add the first two times, then add the third.", `${ts[0]} + ${ts[1]} = ${ts[0] + ts[1]}`],
          [`${ts[0]} + ${ts[1]} + ${ts[2]} = ${sumA(ts)}`, `**Answer:** ${sumA(ts)} minutes`],
          { mode: "play", parts: ts, take: 0 }, { unit: "minutes" });
      }
      const a = r.int(5, 25), b = r.int(5, 60 - a - 5);
      return NP(`${who} played outside for ${a} minutes before school and ${b} minutes after school. How many more minutes are needed to reach 60?`, 60 - a - b,
        ["First add the two times.", `Then subtract the total from 60.`],
        [`${a} + ${b} = ${a + b}`, `60 − ${a + b} = ${60 - a - b}`, `**Answer:** ${60 - a - b} minutes`],
        { mode: "play", parts: [60], take: a + b, a, b }, { unit: "minutes" });
    }
    // brushing (K)
    if (level <= 2) {
      const mx = level === 1 ? 2 : 3;
      const a = r.int(1, mx), b = r.int(1, mx);
      return NP(`${who} brushed for ${plural(a, "minute")} in the morning and ${plural(b, "minute")} at night. How many minutes is that?`, a + b,
        ["Add the morning and night minutes.", `${a} + ${b} = ?`], [`${a} + ${b} = ${a + b}`, `**Answer:** ${a + b}`],
        { mode: "brush", parts: [a, b], take: 0 }, { unit: "minutes" });
    }
    if (level <= 4) {
      const d = level === 3 ? r.int(2, 3) : r.int(3, 5);
      const parts = Array(d).fill(2);
      return NP(`${who} brushes 2 times every day. How many times does ${who} brush in ${d} days?`, 2 * d,
        ["Count by 2s, once for each day.", `2, 4, ... say ${d} numbers.`],
        [`Counting by 2s: ${parts.map((_, i) => 2 * (i + 1)).join(", ")}.`, `**Answer:** ${2 * d} times`],
        { mode: "brush", parts, take: 0 }, { visual: { type: "objects", groups: parts.map(() => ({ n: 2, shape: "star" })) } });
    }
    const [x, y] = two(r);
    const a = r.int(3, 5), b = r.int(1, a - 1);
    return NP(`${x} brushed for ${a} minutes. ${y} brushed for ${plural(b, "minute")}. How many more minutes did ${x} brush?`, a - b,
      ["Find the difference: take the smaller number from the bigger one.", `${a} − ${b} = ?`],
      [`${a} − ${b} = ${a - b}`, `**Answer:** ${a - b}`], { mode: "brush", parts: [a], take: b }, { unit: "minutes" });
  },
};

/* ============================================================ hl.reps (grade 1 add, grade 2 sets, grade 3 multiply) */
const EXER = ["jumping jacks", "hops", "squats", "sit-ups", "push-ups", "skips", "star jumps", "lunges"];
G["hl.reps"] = {
  lesson: (p = {}) => ({
    add: "In PE we often count **repetitions** (reps): how many times we do a move.\n\nAdd the reps to find the total. To find how many more are needed to reach a goal, subtract what you did from the goal.\n\nReal-world example: Ava did 8 hops, then 6 more. 8 + 6 = 14 hops.",
    sets: "A **set** is a group of repetitions done in a row. \"3 sets of 5 squats\" means 5 squats, rest, 5 squats, rest, 5 squats.\n\nAdd the same number again and again (repeated addition) to find the total: 5 + 5 + 5 = 15.\n\nReal-world example: 2 sets of 10 jumping jacks is 10 + 10 = 20 jumping jacks.",
    mult: "Total reps = **sets × reps per set**.\n\nYou can compare two workouts by finding each total and subtracting. If you know the total and the number of sets, divide to find reps per set.\n\nReal-world example: 4 sets of 8 push-ups is 4 × 8 = 32 push-ups.",
  })[p.mode] || "Count repetitions to track exercise.",
  gen(r, level, p = {}) {
    const who = nm(r);
    const ex = r.pick(EXER);
    if (p.mode === "add") {
      if (level === 1 || level === 2) {
        const max = level === 1 ? 10 : 20;
        const a = r.int(2, max - 2), b = r.int(1, max - a); // a >= 2: never "did 1 skips"
        return NP(`${who} did ${a} ${ex}, rested, then did ${b} more. How many ${ex} in all?`, a + b,
          ["Add the two numbers.", `Start at ${a} and count on ${b}.`], [`${a} + ${b} = ${a + b}`, `**Answer:** ${a + b}`],
          { kind: "sum", parts: [a, b], take: 0 });
      }
      if (level === 3) {
        const goal = 20, had = r.int(5, 18);
        return NP(`The class goal is ${goal} ${ex}. ${who} has done ${had}. How many more are needed?`, goal - had,
          ["Subtract what is done from the goal.", `${goal} − ${had} = ?`], [`${goal} − ${had} = ${goal - had}`, `**Answer:** ${goal - had}`],
          { kind: "sum", parts: [goal], take: had });
      }
      if (level === 4) {
        const xs = [r.int(3, 10), r.int(3, 10), r.int(3, 10)];
        return NP(`${who} did ${xs[0]} ${ex} on Monday, ${xs[1]} on Tuesday and ${xs[2]} on Wednesday. How many altogether?`, sumA(xs),
          ["Add two days first.", "Then add the third day."], [`${xs[0]} + ${xs[1]} = ${xs[0] + xs[1]}`, `${xs[0] + xs[1]} + ${xs[2]} = ${sumA(xs)}`, `**Answer:** ${sumA(xs)}`],
          { kind: "sum", parts: xs, take: 0 });
      }
      const goal = 5 * r.int(6, 10), a = r.int(5, 15), b = r.int(5, 15);
      return NP(`${who} wants to do ${goal} ${ex}. ${who} did ${a} before lunch and ${b} after lunch. How many more to reach the goal?`, goal - a - b,
        ["Add what was done first.", "Subtract that total from the goal."], [`${a} + ${b} = ${a + b}`, `${goal} − ${a + b} = ${goal - a - b}`, `**Answer:** ${goal - a - b}`],
        { kind: "sum", parts: [goal], take: a + b });
    }
    if (p.mode === "sets") {
      let sets;
      if (level === 1) sets = [[2, r.int(2, 5)]];
      else if (level === 2) sets = [[3, r.int(2, 5)]];
      else if (level === 3) sets = [[r.int(2, 4), r.pick([5, 10])]];
      else if (level === 4) sets = [[r.int(3, 5), r.int(3, 10)]];
      else sets = [[r.int(2, 3), r.int(2, 5)], [r.int(2, 3), r.int(2, 5)]];
      const tot = sumA(sets.map(([s, k]) => s * k));
      if (sets.length === 1) {
        const [s, k] = sets[0];
        return NP(`${who} does ${s} sets of ${k} ${ex}. How many ${ex} is that in total?`, tot,
          [`Write ${k} down ${s} times and add.`, `${Array(s).fill(k).join(" + ")} = ?`],
          [`${Array(s).fill(k).join(" + ")} = ${tot}`, `**Answer:** ${tot}`], { kind: "sets", sets }, { visual: { type: "array", rows: s, cols: k } });
      }
      const [e1, e2] = r.sample(EXER, 2);
      const t1 = sets[0][0] * sets[0][1], t2 = sets[1][0] * sets[1][1];
      return NP(`PE circuit: ${sets[0][0]} sets of ${sets[0][1]} ${e1}, then ${sets[1][0]} sets of ${sets[1][1]} ${e2}. How many moves in total?`, tot,
        ["Find each exercise's total with repeated addition.", "Then add the two totals."],
        [`${e1}: ${Array(sets[0][0]).fill(sets[0][1]).join(" + ")} = ${t1}`, `${e2}: ${Array(sets[1][0]).fill(sets[1][1]).join(" + ")} = ${t2}`, `${t1} + ${t2} = ${tot}`, `**Answer:** ${tot}`],
        { kind: "sets", sets });
    }
    // mult (grade 3)
    if (level <= 2) {
      const s = level === 1 ? r.int(2, 5) : r.int(3, 6), k = level === 1 ? r.int(2, 5) : r.int(6, 10);
      return NP(`${who} does ${s} sets of ${k} ${ex}. How many ${ex} altogether?`, s * k,
        ["Total = sets × reps per set.", `${s} × ${k} = ?`], [`${s} × ${k} = ${s * k}`, `**Answer:** ${s * k}`], { kind: "sets", sets: [[s, k]] });
    }
    if (level === 3) {
      const [x, y] = two(r);
      let A, B;
      do { A = [r.int(2, 6), r.int(4, 10)]; B = [r.int(2, 6), r.int(4, 10)]; } while (A[0] * A[1] === B[0] * B[1]);
      if (A[0] * A[1] < B[0] * B[1]) [A, B] = [B, A];
      const d = A[0] * A[1] - B[0] * B[1];
      return NP(`${x} did ${A[0]} sets of ${A[1]} ${ex}. ${y} did ${B[0]} sets of ${B[1]}. How many more ${ex} did ${x} do?`, d,
        ["Find each total first.", "Then subtract the smaller total from the larger."],
        [`${x}: ${A[0]} × ${A[1]} = ${A[0] * A[1]}`, `${y}: ${B[0]} × ${B[1]} = ${B[0] * B[1]}`, `${A[0] * A[1]} − ${B[0] * B[1]} = ${d}`, `**Answer:** ${d}`],
        { kind: "diff", a: A, b: B });
    }
    if (level === 4) {
      const [e1, e2] = r.sample(EXER, 2);
      const sets = [[r.int(3, 5), r.int(6, 12)], [r.int(2, 4), r.int(8, 15)]];
      const t1 = sets[0][0] * sets[0][1], t2 = sets[1][0] * sets[1][1];
      return NP(`Workout: ${sets[0][0]} sets of ${sets[0][1]} ${e1} and ${sets[1][0]} sets of ${sets[1][1]} ${e2}. How many moves in total?`, t1 + t2,
        ["Multiply for each exercise.", "Add the two products."], [`${sets[0][0]} × ${sets[0][1]} = ${t1}`, `${sets[1][0]} × ${sets[1][1]} = ${t2}`, `${t1} + ${t2} = ${t1 + t2}`, `**Answer:** ${t1 + t2}`],
        { kind: "sets", sets });
    }
    const s = r.int(2, 6), k = r.int(3, 10), total = s * k;
    return NP(`${who} did ${total} ${ex} split evenly into ${s} sets. How many ${ex} were in each set?`, k,
      ["Divide the total by the number of sets.", `${total} ÷ ${s} = ?`], [`${total} ÷ ${s} = ${k}`, `Check: ${s} × ${k} = ${total}`, `**Answer:** ${k}`],
      { kind: "div", total, s });
  },
};

/* ============================================================ hl.steps (grade 2 step goals, grade 5 distance) */
G["hl.steps"] = {
  lesson: (p = {}) => p.mode === "dist"
    ? "A **stride** (step length) is the distance covered by one step. Distance = **steps × stride length**.\n\nRemember 100 cm = 1 m and 1,000 m = 1 km. To find your stride, walk 10 steps, measure the distance, and divide by 10.\n\nReal-world example: 2,000 steps with a 70 cm stride is 2,000 × 70 = 140,000 cm = 1,400 m = 1.4 km."
    : "A **pedometer** or step counter counts your steps. Walking more steps each day is an easy way to stay active.\n\nAdd the steps from different walks to find a total. Subtract to find how many more steps you need to reach a goal, or how many more one day had than another.\n\nReal-world example: 400 steps to school and 350 steps home is 750 steps.",
  gen(r, level, p = {}) {
    const who = nm(r);
    if (p.mode === "dist") {
      if (level <= 2) {
        const stride = level === 1 ? 50 : 2 * r.int(30, 40), steps = level === 1 ? 100 * r.int(1, 9) : 500 * r.int(2, 6);
        const m = (steps * stride) / 100;
        return NP(`${who}'s stride is ${stride} cm. How many **metres** does ${who} walk in ${comma(steps)} steps?`, m,
          ["Multiply steps × stride to get centimetres.", "Divide by 100 to change cm into m."],
          [`${comma(steps)} × ${stride} cm = ${comma(steps * stride)} cm`, `${comma(steps * stride)} ÷ 100 = ${comma(m)} m`, `**Answer:** ${comma(m)} m`],
          { kind: "m", steps, stride }, { unit: "m" });
      }
      if (level === 3) {
        const k = r.int(2, 9), steps = 1000 * k, stride = r.int(55, 85);
        const km = (steps * stride) / 100000;
        return NP(`${who} walked ${comma(steps)} steps with a stride of ${stride} cm. How many **kilometres** is that?`, km,
          ["Find the distance in cm, then change to m, then to km.", "100 cm = 1 m and 1,000 m = 1 km."],
          [`${comma(steps)} × ${stride} = ${comma(steps * stride)} cm`, `= ${comma(steps * stride / 100)} m`, `= ${fmt(km)} km`, `**Answer:** ${fmt(km)} km`],
          { kind: "km", steps, stride }, { unit: "km", tol: 1e-6 });
      }
      if (level === 4) {
        const stride = r.pick([50, 60, 75, 80]), j = r.int(5, 30), dist = j * stride, steps = 100 * j;
        return NP(`${who}'s stride is ${stride} cm. How many steps does it take to walk ${comma(dist)} m?`, steps,
          ["Change the distance to centimetres.", "Divide by the stride length."],
          [`${comma(dist)} m = ${comma(dist * 100)} cm`, `${comma(dist * 100)} ÷ ${stride} = ${comma(steps)}`, `**Answer:** ${comma(steps)} steps`],
          { kind: "steps", dist, stride }, { unit: "steps" });
      }
      const n = r.pick([10, 20]), stride = r.pick([50, 60, 75, 80]), X = (stride * n) / 100, j = r.int(5, 20), D = j * stride, steps = 100 * j;
      return NP(`${who} walks ${n} normal steps and covers ${fmt(X)} m. At that stride, how many steps would ${who} take to walk ${comma(D)} m?`, steps,
        [`First find the stride: ${fmt(X)} m ÷ ${n} steps.`, "Then divide the new distance by the stride."],
        [`Stride = ${fmt(X)} ÷ ${n} = ${fmt(stride / 100)} m (${stride} cm)`, `${comma(D)} ÷ ${fmt(stride / 100)} = ${comma(steps)}`, `**Answer:** ${comma(steps)} steps`],
        { kind: "s2s", n, X, D }, { unit: "steps" });
    }
    // grade 2 goals
    if (level <= 2) {
      const a = level === 1 ? 100 * r.int(1, 5) : r.int(100, 499);
      const b2 = level === 1 ? 100 * r.int(1, 10 - a / 100) : r.int(100, 499);
      return NP(`${who} walked ${a} steps to the park and ${b2} steps back home. How many steps in all?`, a + b2,
        ["Add the two walks.", "Add hundreds, then tens, then ones."], [`${a} + ${b2} = ${a + b2}`, `**Answer:** ${a + b2} steps`],
        { kind: "sum", parts: [a, b2], take: 0 }, { unit: "steps" });
    }
    if (level === 3) {
      const had = 10 * r.int(12, 88);
      return NP(`${who}'s goal is 1,000 steps before lunch. ${who} has walked ${had} steps. How many more steps are needed?`, 1000 - had,
        ["Subtract from 1,000.", `1,000 − ${had} = ?`], [`1,000 − ${had} = ${1000 - had}`, `**Answer:** ${1000 - had} steps`],
        { kind: "sum", parts: [1000], take: had }, { unit: "steps" });
    }
    if (level === 4) {
      const xs = [r.int(100, 300), r.int(100, 300), r.int(100, 300)];
      return NP(`${who} took ${xs[0]} steps at recess, ${xs[1]} in PE and ${xs[2]} walking the dog. How many steps altogether?`, sumA(xs),
        ["Add two numbers first.", "Then add the third."], [`${xs[0]} + ${xs[1]} = ${xs[0] + xs[1]}`, `${xs[0] + xs[1]} + ${xs[2]} = ${sumA(xs)}`, `**Answer:** ${sumA(xs)} steps`],
        { kind: "sum", parts: xs, take: 0 }, { unit: "steps" });
    }
    let a = r.int(200, 900), b = r.int(200, 900);
    if (a === b) b = a - 37;
    const big = Math.max(a, b), small = Math.min(a, b);
    const bigDay = big === a ? "Saturday" : "Sunday";
    return NP(`${who} walked ${a} steps on Saturday and ${b} steps on Sunday. How many more steps were walked on ${bigDay}?`, big - small,
      ["Subtract the smaller number from the bigger number.", `${big} − ${small} = ?`], [`${big} − ${small} = ${big - small}`, `**Answer:** ${big - small} steps`],
      { kind: "sum", parts: [big], take: small, a, b }, { unit: "steps" });
  },
};

/* ============================================================ hl.track (grade 3 laps and lengths) */
G["hl.track"] = {
  lesson: "Running tracks and pools are measured so we can count distance.\n\nA standard outdoor running track is **400 m** around. Many school pools are **25 m** long. Distance = **laps × lap length**; number of laps = **distance ÷ lap length**.\n\nThe distance around a rectangular field is its **perimeter**: length + width + length + width.\n\nReal-world example: 3 laps of a 400 m track is 3 × 400 = 1,200 m.",
  gen(r, level) {
    const who = nm(r);
    if (level <= 2) {
      const lap = level === 1 ? 100 : r.pick([200, 400]), n = r.int(2, 5);
      const place = lap === 100 ? "the playground loop (100 m)" : lap === 200 ? "a 200 m indoor track" : "a 400 m track";
      return NP(`${who} ran ${n} laps of ${place}. How many metres is that?`, lap * n,
        ["Multiply the number of laps by the length of one lap.", `${n} × ${lap} = ?`], [`${n} × ${lap} = ${comma(lap * n)}`, `**Answer:** ${comma(lap * n)} m`],
        { kind: "dist", lap, n }, { unit: "m" });
    }
    if (level === 3) {
      const lap = r.pick([200, 400]), k = r.int(2, 6), total = lap * k;
      return NP(`How many laps of a ${lap} m track make a ${comma(total)} m run?`, k,
        ["Divide the total distance by one lap.", `${comma(total)} ÷ ${lap} = ?`], [`${comma(total)} ÷ ${lap} = ${k}`, `**Answer:** ${k} laps`],
        { kind: "laps", lap, total }, { unit: "laps" });
    }
    if (level === 4) {
      const lap = r.pick([25, 50]), k = lap === 25 ? r.pick([2, 4, 6, 8, 12, 16]) : r.pick([2, 3, 4, 6, 8]), total = lap * k;
      return NP(`A pool is ${lap} m long. How many lengths does ${who} swim to cover ${total} m?`, k,
        ["Divide the distance by the pool length.", `${total} ÷ ${lap} = ?`], [`${total} ÷ ${lap} = ${k}`, `**Answer:** ${k} lengths`],
        { kind: "laps", lap, total }, { unit: "lengths" });
    }
    const l = 10 * r.int(4, 10), w = 10 * r.int(2, 6), n = r.int(2, 4), per = 2 * (l + w);
    return NP(`The school field is a rectangle ${l} m long and ${w} m wide. ${who} jogs around it ${n} times. How far is that?`, per * n,
      ["Find the perimeter: length + width + length + width.", "Multiply the perimeter by the number of laps."],
      [`Perimeter = ${l} + ${w} + ${l} + ${w} = ${per} m`, `${per} × ${n} = ${comma(per * n)} m`, `**Answer:** ${comma(per * n)} m`],
      { kind: "rect", l, w, n }, { unit: "m", visual: { type: "rect", w: l, h: w, labels: true, unit: "m" } });
  },
};

/* ============================================================ hl.sugar (grade 4: grams to teaspoons) */
const DRINKS = ["can of soda", "bottle of sports drink", "carton of chocolate milk", "glass of lemonade", "bottle of iced tea", "juice box of fruit punch"];
G["hl.sugar"] = {
  lesson: "Nutrition labels list sugar in **grams (g)**. A handy picture: about **4 g of sugar ≈ 1 teaspoon**.\n\nTo change grams into teaspoons, **divide by 4**. To change teaspoons into grams, multiply by 4.\n\nMany sweet drinks are high in **added sugar**, so picturing the teaspoons helps you choose.\n\nReal-world example: a drink with 32 g of sugar has about 32 ÷ 4 = 8 teaspoons of sugar.",
  gen(r, level) {
    const who = nm(r), d = r.pick(DRINKS);
    const tip = "Use: about 4 g of sugar = 1 teaspoon.";
    if (level <= 2) {
      const t = level === 1 ? r.int(1, 5) : r.int(3, 12), g = 4 * t;
      return NP(`A ${d} has ${g} g of sugar. About how many teaspoons of sugar is that? (4 g ≈ 1 teaspoon)`, t,
        [tip, `${g} ÷ 4 = ?`], [`${g} ÷ 4 = ${t}`, `**Answer:** about ${t} teaspoons`], { kind: "tsp", g }, { unit: "teaspoons" });
    }
    if (level === 3) {
      const k = r.int(1, 4), sv = r.int(2, 3), g = 4 * k;
      return NP(`A bottle holds ${sv} servings. Each serving has ${g} g of sugar. If ${who} drinks the whole bottle, about how many teaspoons of sugar is that? (4 g ≈ 1 teaspoon)`, k * sv,
        ["Find the total grams first.", "Then divide by 4."], [`${sv} × ${g} = ${sv * g} g`, `${sv * g} ÷ 4 = ${k * sv}`, `**Answer:** about ${k * sv} teaspoons`],
        { kind: "serv", g, servings: sv }, { unit: "teaspoons" });
    }
    if (level === 4) {
      const [d1, d2] = r.sample(DRINKS, 2);
      const a = r.int(5, 12), b = r.int(0, a - 2);
      return NP(`A ${d1} has ${4 * a} g of sugar. A ${d2} has ${4 * b} g. About how many more teaspoons of sugar are in the ${d1}? (4 g ≈ 1 teaspoon)`, a - b,
        ["Change each amount to teaspoons, or subtract the grams first.", "Divide the difference by 4."],
        [`${4 * a} − ${4 * b} = ${4 * (a - b)} g`, `${4 * (a - b)} ÷ 4 = ${a - b}`, `**Answer:** about ${a - b} teaspoons`],
        { kind: "cmp", g: 4 * a, g2: 4 * b }, { unit: "teaspoons" });
    }
    const k = r.int(2, 10), days = r.int(5, 7);
    return NP(`${who} drinks one ${d} with ${4 * k} g of sugar every day for ${days} days. About how many teaspoons of sugar is that in total? (4 g ≈ 1 teaspoon)`, k * days,
      ["Find the teaspoons in one drink.", "Multiply by the number of days."], [`${4 * k} ÷ 4 = ${k} teaspoons a day`, `${k} × ${days} = ${k * days}`, `**Answer:** about ${k * days} teaspoons`],
      { kind: "days", g: 4 * k, days }, { unit: "teaspoons" });
  },
};

/* ============================================================ hl.react (grade 4: reaction-time averages) */
// Make a list of n integers in [lo, hi] whose sum is divisible by n.
function evenList(r, n, lo, hi) {
  const xs = Array.from({ length: n }, () => r.int(lo, hi));
  while (sumA(xs) % n !== 0) { const i = r.int(0, n - 1); xs[i] = xs[i] < hi ? xs[i] + 1 : lo; }
  return xs;
}
G["hl.react"] = {
  lesson: "**Reaction time** is how quickly you respond to something, like a starting whistle.\n\nIn the **ruler-drop test**, a partner drops a ruler and you catch it; the **smaller** the distance it falls, the faster you reacted. Computers can measure reaction time in **milliseconds (ms)**: 1,000 ms = 1 second.\n\nOne try can be lucky or unlucky, so we take the **average** (mean): add all the tries, then divide by how many there are. The **range** (biggest minus smallest) shows how much the tries varied.\n\nReal-world example: tries of 18, 14 and 16 cm average (18 + 14 + 16) ÷ 3 = 16 cm.",
  gen(r, level) {
    const who = nm(r);
    if (level <= 2) {
      const n = level === 1 ? 2 : 3, xs = evenList(r, n, 8, 26);
      return NP(`In the ruler-drop test, ${who} caught the ruler at ${xs.join(" cm, ")} cm. What is the average distance?`, sumA(xs) / n,
        ["Add all the distances.", `Divide the total by ${n}.`], [`${xs.join(" + ")} = ${sumA(xs)}`, `${sumA(xs)} ÷ ${n} = ${sumA(xs) / n}`, `**Answer:** ${sumA(xs) / n} cm`],
        { kind: "avg", trials: xs }, { unit: "cm" });
    }
    if (level === 3) {
      const xs = evenList(r, 4, 190, 360);
      return NP(`${who}'s reaction times on a computer test were ${xs.join(" ms, ")} ms. What is the mean reaction time?`, sumA(xs) / 4,
        ["Add the four times.", "Divide by 4."], [`${xs.join(" + ")} = ${comma(sumA(xs))}`, `${comma(sumA(xs))} ÷ 4 = ${sumA(xs) / 4}`, `**Answer:** ${sumA(xs) / 4} ms`],
        { kind: "avg", trials: xs }, { unit: "ms" });
    }
    if (level === 4) {
      const xs = Array.from({ length: 5 }, () => r.int(180, 380));
      const hi = Math.max(...xs), lo = Math.min(...xs);
      return NP(`${who}'s five reaction times were ${xs.join(", ")} ms. What is the **range** (slowest minus fastest)?`, hi - lo,
        ["Find the biggest and smallest times.", "Subtract the smallest from the biggest."], [`Slowest ${hi} ms, fastest ${lo} ms`, `${hi} − ${lo} = ${hi - lo}`, `**Answer:** ${hi - lo} ms`],
        { kind: "range", trials: xs }, { unit: "ms" });
    }
    let before, after;
    do { before = evenList(r, 3, 15, 26); after = evenList(r, 3, 9, 20); } while (sumA(after) >= sumA(before));
    const mb = sumA(before) / 3, ma = sumA(after) / 3;
    return NP(`Before practising, ${who}'s ruler-drop catches were ${before.join(", ")} cm. After a week of practice they were ${after.join(", ")} cm. By how many cm did the average improve?`, mb - ma,
      ["Find the average before and the average after.", "Subtract: before − after (smaller is faster)."],
      [`Before: ${sumA(before)} ÷ 3 = ${mb} cm`, `After: ${sumA(after)} ÷ 3 = ${ma} cm`, `${mb} − ${ma} = ${mb - ma}`, `**Answer:** ${mb - ma} cm`],
      { kind: "diff", trials: before, trials2: after }, { unit: "cm" });
  },
};

/* ============================================================ hl.hydrate (grade 5: millilitres) */
G["hl.hydrate"] = {
  lesson: "Water helps your body control temperature, move nutrients and keep your brain working. Drinks are measured in **millilitres (mL)**: 1,000 mL = 1 litre.\n\nA typical glass might hold **250 mL** and a reusable bottle **500 mL**. Add amounts to find a total, subtract from a goal to find what's left, and use **part ÷ goal × 100** for a percent.\n\nReal-world example: 3 glasses of 250 mL is 750 mL, which is 50% of a 1,500 mL goal.",
  gen(r, level) {
    const who = nm(r);
    if (level === 1) {
      const n = r.int(2, 8);
      return NP(`${who} drank ${n} glasses of water. Each glass holds 250 mL. How many mL is that?`, 250 * n,
        ["Multiply the glasses by 250.", `${n} × 250 = ?`], [`${n} × 250 = ${comma(250 * n)}`, `**Answer:** ${comma(250 * n)} mL`], { kind: "glass", n }, { unit: "mL" });
    }
    if (level === 2) {
      const b = r.int(1, 3), g = r.int(1, 4);
      const t = 500 * b + 250 * g;
      return NP(`${who} drank ${plural(b, "500 mL bottle")} and ${plural(g, "250 mL glass", "250 mL glasses")} of water. How many mL in total?`, t,
        ["Find the bottles' total and the glasses' total.", "Add them."], [`${b} × 500 = ${500 * b}`, `${g} × 250 = ${250 * g}`, `${500 * b} + ${250 * g} = ${comma(t)}`, `**Answer:** ${comma(t)} mL`],
        { kind: "mix", b, g }, { unit: "mL" });
    }
    if (level === 3) {
      const goal = r.pick([1500, 1600, 1800, 2000]), parts = [50 * r.int(4, 10), 50 * r.int(2, 8), 50 * r.int(2, 6)];
      const drank = sumA(parts);
      return NP(`${who}'s water goal today is ${comma(goal)} mL. So far: ${parts.join(" mL, ")} mL. How many more mL to reach the goal?`, goal - drank,
        ["Add what has been drunk.", "Subtract the total from the goal."], [`${parts.join(" + ")} = ${comma(drank)}`, `${comma(goal)} − ${comma(drank)} = ${comma(goal - drank)}`, `**Answer:** ${comma(goal - drank)} mL`],
        { kind: "left", goal, parts }, { unit: "mL" });
    }
    if (level === 4) {
      const goal = r.pick([1500, 1800, 2000, 2400]), pct = r.pick([25, 40, 50, 60, 75, 80, 90]), drank = (goal / 100) * pct;
      return NP(`${who} has drunk ${comma(drank)} mL of a ${comma(goal)} mL goal. What percent of the goal is that?`, pct,
        ["Percent = part ÷ goal × 100.", `${comma(drank)} ÷ ${comma(goal)} = ?`], [`${comma(drank)} ÷ ${comma(goal)} = ${fmt(pct / 100)}`, `${fmt(pct / 100)} × 100 = ${pct}%`, `**Answer:** ${pct}%`],
        { kind: "pct", goal, drank }, { unit: "%" });
    }
    const T = r.pick([60, 90]), m = r.pick(T === 60 ? [10, 15, 20, 30] : [10, 15, 30]), v = 50 * r.int(2, 5);
    return NP(`During a ${T}-minute game, the coach's plan is for each player to drink ${v} mL every ${m} minutes. How many mL is that for the whole game?`, (T / m) * v,
      [`How many ${m}-minute blocks fit into ${T} minutes?`, `Multiply that by ${v} mL.`], [`${T} ÷ ${m} = ${T / m} drinks`, `${T / m} × ${v} = ${comma((T / m) * v)}`, `**Answer:** ${comma((T / m) * v)} mL`],
      { kind: "plan", T, m, v }, { unit: "mL" });
  },
};

/* ============================================================ hl.pace (grade 6: speed and pace) */
G["hl.pace"] = {
  lesson: "Runners and cyclists describe effort with **speed** and **pace**.\n\n**Speed** = distance ÷ time (km/h, or m/s). **Pace** = time ÷ distance (minutes per km). They are flipped versions of each other: a pace of 6 min/km means 60 ÷ 6 = 10 km in an hour, a speed of 10 km/h.\n\nTime = distance × pace.\n\nReal-world example: a 5 km run at 7 min/km takes 5 × 7 = 35 minutes.",
  gen(r, level) {
    const who = nm(r);
    if (level === 1) {
      const s = r.int(4, 15), t = r.int(1, 3), d = s * t;
      return NP(`${who} cycled ${d} km in ${plural(t, "hour")}. What was ${who}'s average speed in km/h?`, s,
        ["Speed = distance ÷ time.", `${d} ÷ ${t} = ?`], [`${d} ÷ ${t} = ${s}`, `**Answer:** ${s} km/h`], { kind: "speed", d, t }, { unit: "km/h" });
    }
    if (level === 2) {
      const pc = r.int(4, 10), d = r.int(2, 10), t = pc * d;
      return NP(`${who} ran ${d} km in ${t} minutes. What was the average pace in minutes per km?`, pc,
        ["Pace = time ÷ distance.", `${t} ÷ ${d} = ?`], [`${t} ÷ ${d} = ${pc}`, `**Answer:** ${pc} min/km`], { kind: "pace", d, t }, { unit: "min/km" });
    }
    if (level === 3) {
      const pc = r.int(5, 12), d = r.int(3, 12);
      return NP(`${who} runs at a steady pace of ${pc} minutes per km. How many minutes will a ${d} km run take?`, pc * d,
        ["Time = distance × pace.", `${d} × ${pc} = ?`], [`${d} × ${pc} = ${pc * d}`, `**Answer:** ${pc * d} minutes`], { kind: "time", d, p: pc }, { unit: "minutes" });
    }
    if (level === 4) {
      const v = r.int(4, 7), t = r.int(10, 30), d = v * t; // realistic school sprint: <= 210 m, <= 7 m/s
      return NP(`In a sprint test, ${who} ran ${d} m in ${t} seconds. What was the average speed in metres per second?`, v,
        ["Speed = distance ÷ time.", `${d} ÷ ${t} = ?`], [`${d} ÷ ${t} = ${v}`, `**Answer:** ${v} m/s`], { kind: "speed", d, t }, { unit: "m/s" });
    }
    const pc = r.pick([4, 5, 6, 7.5, 8, 10, 12, 15]);
    return NP(`${who}'s running pace is ${fmt(pc)} minutes per km. What speed is that in km/h?`, 60 / pc,
      ["An hour is 60 minutes.", `How many km in 60 minutes at ${fmt(pc)} min per km? 60 ÷ ${fmt(pc)}`], [`60 ÷ ${fmt(pc)} = ${fmt(60 / pc)}`, `**Answer:** ${fmt(60 / pc)} km/h`],
      { kind: "convert", p: pc }, { unit: "km/h", tol: 1e-6 });
  },
};

/* ============================================================ hl.fit (grade 6: fitness test improvement) */
G["hl.fit"] = {
  lesson: "Fitness tests help you track **your own progress** over time.\n\n**Improvement** = new score − old score (for reps), or old time − new time (for runs, where a lower time is better). **Percent improvement** = improvement ÷ old score × 100. The **mean** of a group of scores is the total divided by how many scores there are.\n\nReal-world example: push-ups went from 20 to 25. That is 5 more, and 5 ÷ 20 × 100 = 25% improvement.",
  gen(r, level) {
    const who = nm(r);
    if (level === 1) {
      const a = r.int(5, 20), b = a + r.int(2, 12);
      return NP(`In September ${who} did ${a} push-ups. In December ${who} did ${b}. By how many push-ups did ${who} improve?`, b - a,
        ["Subtract the old score from the new score.", `${b} − ${a} = ?`], [`${b} − ${a} = ${b - a}`, `**Answer:** ${b - a} push-ups`], { kind: "diff", a, b }, { unit: "push-ups" });
    }
    if (level === 2) {
      const t1 = r.int(480, 720), t2 = t1 - r.int(10, 90);
      return NP(`${who}'s mile time dropped from ${mmss(t1)} to ${mmss(t2)}. By how many **seconds** did ${who} improve?`, t1 - t2,
        ["Change both times into seconds (minutes × 60 + seconds).", "Subtract new from old."],
        [`${mmss(t1)} = ${t1} s, ${mmss(t2)} = ${t2} s`, `${t1} − ${t2} = ${t1 - t2}`, `**Answer:** ${t1 - t2} seconds`], { kind: "time", t1, t2 }, { unit: "seconds" });
    }
    if (level === 3) {
      const a = r.pick([10, 20, 25, 40, 50]);
      const pct = r.pick([10, 20, 25, 40, 50, 60, 80, 100].filter((x) => (a * x) % 100 === 0));
      const b = a + (a * pct) / 100;
      return NP(`${who}'s curl-ups went from ${a} to ${b}. What is the percent improvement?`, pct,
        ["Find the increase first.", "Percent = increase ÷ starting score × 100."], [`Increase: ${b} − ${a} = ${b - a}`, `${b - a} ÷ ${a} × 100 = ${pct}%`, `**Answer:** ${pct}%`],
        { kind: "pct", a, b }, { unit: "%" });
    }
    if (level === 4) {
      const xs = evenList(r, 5, 12, 45);
      return NP(`Five students scored ${xs.join(", ")} on the curl-up test. What is the mean score?`, sumA(xs) / 5,
        ["Add the five scores.", "Divide by 5."], [`${xs.join(" + ")} = ${sumA(xs)}`, `${sumA(xs)} ÷ 5 = ${sumA(xs) / 5}`, `**Answer:** ${sumA(xs) / 5}`],
        { kind: "avg", xs });
    }
    const [t1, t2] = retry(() => { const a = r.int(420, 780); return [a, a - r.int(15, 100)]; }, ([a, b]) => !nearHalf(((a - b) / a) * 100));
    const pct = rd(((t1 - t2) / t1) * 100);
    return NP(`${who}'s mile time improved from ${mmss(t1)} to ${mmss(t2)}. By what percent did the time drop? Round to the nearest whole percent.`, pct,
      ["Change both times to seconds and find the drop.", "Percent = drop ÷ old time × 100."],
      [`${t1} s − ${t2} s = ${t1 - t2} s`, `${t1 - t2} ÷ ${t1} × 100 ≈ ${fmt(((t1 - t2) / t1) * 100, 2)}`, `**Answer:** ${pct}%`],
      { kind: "pctdown", t1, t2 }, { unit: "%", tol: 1e-6 });
  },
};

/* ============================================================ hl.foodtemp (grade 7: danger zone and the 2-hour rule) */
const ZONE = { cold: "Cold enough: safe in the fridge", danger: "In the danger zone: germs grow fast", hot: "Hot enough: safe to keep warm" };
const TFOODS = ["chicken soup", "potato salad", "cooked rice", "a tray of lasagna", "milk", "chili", "tuna sandwiches", "scrambled eggs"];
G["hl.foodtemp"] = {
  lesson: "Germs in food multiply fastest between **40°F and 140°F** (about **4°C to 60°C**): the **danger zone**.\n\nKeep cold food **at or below 40°F (4°C)** and hot food **at or above 140°F (60°C)**. Perishable food shouldn't sit out at room temperature for more than **2 hours**, or more than **1 hour** if the air is hotter than **90°F (32°C)**, like at a summer picnic.\n\nReal-world example: potato salad has been on the picnic table for 45 minutes on a 95°F day. It has only 15 minutes left before it should go back in the cooler or be thrown away.",
  gen(r, level) {
    if (level <= 3) {
      const zone = r.pick(["cold", "danger", "hot"]);
      const unit = level === 2 ? "C" : level === 1 ? "F" : r.pick(["F", "C"]);
      const temp = unit === "F" ? (zone === "cold" ? r.pick([0, 33, 34, 35, 36, 37, 38]) : zone === "danger" ? 5 * r.int(9, 26) : 5 * r.int(29, 36))
        : (zone === "cold" ? r.pick([-18, 0, 1, 2, 3]) : zone === "danger" ? r.int(8, 55) : r.int(63, 80));
      const food = r.pick(TFOODS);
      const q = level === 3 ? `A food thermometer in ${food} reads **${temp}°${unit}**. Which describes the food?` : `A food is at **${temp}°${unit}**. Which describes it?`;
      const opts = r.shuffle(["cold", "danger", "hot"]);
      return {
        q, a: { kind: "choice", index: opts.indexOf(zone) }, choices: opts.map((z) => ZONE[z]), keypad: "choice",
        hints: [unit === "F" ? "Danger zone: 40°F to 140°F." : "Danger zone: about 4°C to 60°C.", "Is the temperature below, inside, or above that range?"],
        steps: [unit === "F" ? `${temp}°F is ${zone === "cold" ? "at or below 40°F" : zone === "hot" ? "at or above 140°F" : "between 40°F and 140°F"}.` : `${temp}°C is ${zone === "cold" ? "at or below 4°C" : zone === "hot" ? "at or above 60°C" : "between 4°C and 60°C"}.`, `**Answer:** ${ZONE[zone]}`],
        data: { kind: "zone", temp, unit, opts },
      };
    }
    const food = r.pick(TFOODS);
    if (level === 4) {
      const out = 5 * r.int(3, 21);
      return NP(`${food[0].toUpperCase() + food.slice(1)} has been sitting out at room temperature (about 70°F) for ${out} minutes. Using the 2-hour rule, how many more minutes can it stay out before it must be refrigerated or thrown away?`, 120 - out,
        ["2 hours = 120 minutes.", `120 − ${out} = ?`], [`2 hours = 120 minutes`, `120 − ${out} = ${120 - out}`, `**Answer:** ${120 - out} minutes`],
        { kind: "time", out, air: 70 }, { unit: "minutes" });
    }
    const hot = r.chance(0.5), air = hot ? r.int(92, 100) : r.int(70, 85), limit = hot ? 60 : 120, out = 5 * r.int(2, limit / 5 - 1);
    return NP(`At a picnic, the air temperature is ${air}°F. ${food[0].toUpperCase() + food.slice(1)} has been out for ${out} minutes. How many more minutes can it safely stay out?`, limit - out,
      ["Check the air temperature: is it above 90°F?", "Above 90°F the limit is 1 hour (60 minutes); otherwise it is 2 hours (120 minutes)."],
      [`${air}°F is ${hot ? "above" : "not above"} 90°F, so the limit is ${limit} minutes.`, `${limit} − ${out} = ${limit - out}`, `**Answer:** ${limit - out} minutes`],
      { kind: "time", out, air }, { unit: "minutes" });
  },
};

/* ============================================================ hl.stats (grade 7 basic, grade 10 advanced) */
G["hl.stats"] = {
  lesson: (p = {}) => p.mode === "adv"
    ? "Advanced sports statistics combine several counts into one rate.\n\n**Batting average** = hits ÷ at-bats. **On-base percentage** = (hits + walks + hit-by-pitch) ÷ (at-bats + walks + hit-by-pitch + sacrifice flies). **Slugging percentage** = total bases ÷ at-bats, where total bases = singles + 2 × doubles + 3 × triples + 4 × home runs. In basketball, **effective field goal %** = (field goals made + 0.5 × three-pointers made) ÷ field goals attempted × 100, which gives extra credit for threes. In hockey, **goals-against average** = goals allowed × 60 ÷ minutes played.\n\nBaseball rates are written to 3 decimal places (like .312).\n\nReal-world example: 45 hits in 150 at-bats gives a batting average of 45 ÷ 150 = .300."
    : "Coaches and fans use simple statistics to describe performance.\n\n**Points per game** = total points ÷ games. **Shooting percentage** = shots made ÷ shots attempted × 100. **Win percentage** = wins ÷ games × 100. The **average** of several games = total ÷ number of games.\n\nTo find what you need in one more game to reach a target average: (target × total games) − points so far.\n\nReal-world example: 14 free throws made out of 20 attempts is 14 ÷ 20 × 100 = 70%.",
  gen(r, level, p = {}) {
    const who = nm(r);
    if (p.mode === "adv") {
      if (level === 1) {
        const [H, AB] = retry(() => { const ab = r.int(40, 200); return [r.int(Math.round(ab * 0.15), Math.round(ab * 0.38)), ab]; }, ([h, ab]) => !nearHalf(h / ab, 3));
        const v = rd(H / AB, 3);
        return NP(`${who} has ${H} hits in ${AB} at-bats. What is the batting average? Give 3 decimal places.`, v,
          ["Batting average = hits ÷ at-bats.", "Round to 3 decimal places."], [`${H} ÷ ${AB} = ${fmt(H / AB, 5)}`, `**Answer:** ${fixedStr(v, 3)}`],
          { kind: "ba", H, AB }, { tol: 0.0006 });
      }
      if (level === 2) {
        const [H, BB, HBP, AB, SF] = retry(() => { const ab = r.int(60, 200); return [r.int(Math.round(ab * 0.18), Math.round(ab * 0.35)), r.int(5, 40), r.int(0, 6), ab, r.int(0, 5)]; },
          ([h, bb, hbp, ab, sf]) => !nearHalf((h + bb + hbp) / (ab + bb + hbp + sf), 3));
        const v = rd((H + BB + HBP) / (AB + BB + HBP + SF), 3);
        return NP(`${who}: ${H} hits, ${BB} walks, ${HBP} hit-by-pitch, ${AB} at-bats, ${SF} sacrifice flies. On-base percentage = (H + BB + HBP) ÷ (AB + BB + HBP + SF). Give 3 decimal places.`, v,
          ["Add the top: hits + walks + hit-by-pitch.", "Add the bottom: at-bats + walks + hit-by-pitch + sacrifice flies."],
          [`Top: ${H} + ${BB} + ${HBP} = ${H + BB + HBP}`, `Bottom: ${AB} + ${BB} + ${HBP} + ${SF} = ${AB + BB + HBP + SF}`, `${H + BB + HBP} ÷ ${AB + BB + HBP + SF} ≈ ${fixedStr(v, 3)}`, `**Answer:** ${fixedStr(v, 3)}`],
          { kind: "obp", H, BB, HBP, AB, SF }, { tol: 0.0006 });
      }
      if (level === 3) {
        const [FGM, TPM, FGA] = retry(() => { const fga = r.int(30, 120); const fgm = r.int(Math.round(fga * 0.3), Math.round(fga * 0.6)); return [fgm, r.int(0, Math.round(fgm * 0.5)), fga]; },
          ([m, t, a]) => !nearHalf(((m + 0.5 * t) / a) * 100, 1));
        const v = rd(((FGM + 0.5 * TPM) / FGA) * 100, 1);
        return NP(`${who} made ${FGM} field goals (including ${TPM} three-pointers) on ${FGA} attempts. Effective FG% = (FGM + 0.5 × 3PM) ÷ FGA × 100. Give 1 decimal place.`, v,
          ["Add half the three-pointers to the field goals made.", "Divide by attempts and multiply by 100."],
          [`${FGM} + 0.5 × ${TPM} = ${fmt(FGM + 0.5 * TPM)}`, `${fmt(FGM + 0.5 * TPM)} ÷ ${FGA} × 100 ≈ ${fmt(v, 1)}`, `**Answer:** ${fmt(v, 1)}%`],
          { kind: "efg", FGM, TPM, FGA }, { tol: 0.06, unit: "%" });
      }
      if (level === 4) {
        const [s, d, t, hr, AB] = retry(() => [r.int(15, 60), r.int(3, 20), r.int(0, 4), r.int(0, 15), r.int(150, 400)], ([s, d, t, hr, ab]) => !nearHalf((s + 2 * d + 3 * t + 4 * hr) / ab, 3));
        const TB = s + 2 * d + 3 * t + 4 * hr, v = rd(TB / AB, 3);
        return NP(`${who} had ${s} singles, ${d} doubles, ${t} triples and ${hr} home runs in ${AB} at-bats. Slugging = total bases ÷ at-bats. Give 3 decimal places.`, v,
          ["Total bases = singles + 2 × doubles + 3 × triples + 4 × home runs.", "Divide by at-bats."],
          [`TB = ${s} + 2(${d}) + 3(${t}) + 4(${hr}) = ${TB}`, `${TB} ÷ ${AB} ≈ ${fixedStr(v, 3)}`, `**Answer:** ${fixedStr(v, 3)}`],
          { kind: "slg", s, d, t, hr, AB }, { tol: 0.0006 });
      }
      const [GA, min] = retry(() => [r.int(10, 60), r.int(600, 2400)], ([ga, mn]) => !nearHalf((ga * 60) / mn, 2));
      const v = rd((GA * 60) / min, 2);
      return NP(`A hockey goalie allowed ${GA} goals in ${comma(min)} minutes. Goals-against average = goals × 60 ÷ minutes. Give 2 decimal places.`, v,
        ["Multiply goals by 60 (one full game).", "Divide by minutes played."], [`${GA} × 60 = ${GA * 60}`, `${GA * 60} ÷ ${comma(min)} ≈ ${fixedStr(v, 2)}`, `**Answer:** ${fixedStr(v, 2)}`],
        { kind: "gaa", GA, min }, { tol: 0.006 });
    }
    if (level === 1) {
      const n = r.int(2, 8), ppg = r.int(5, 25), tot = n * ppg;
      return NP(`${who} scored ${tot} points in ${n} basketball games. How many points per game is that?`, ppg,
        ["Points per game = total points ÷ games.", `${tot} ÷ ${n} = ?`], [`${tot} ÷ ${n} = ${ppg}`, `**Answer:** ${ppg} points per game`], { kind: "ppg", tot, n });
    }
    if (level === 2) {
      const att = r.pick([10, 20, 25, 50]), made = r.int(Math.round(att * 0.3), att);
      const v = (made / att) * 100;
      return NP(`${who} made ${made} of ${att} free throws. What is the free-throw percentage?`, v,
        ["Percentage = made ÷ attempted × 100.", `${made} ÷ ${att} = ?`], [`${made} ÷ ${att} = ${fmt(made / att)}`, `× 100 = ${fmt(v)}%`, `**Answer:** ${fmt(v)}%`],
        { kind: "pct", made, att }, { unit: "%", tol: 1e-6 });
    }
    if (level === 3) {
      const [w, g] = retry(() => { const gg = r.pick([12, 14, 15, 16, 18, 22, 24, 30]); return [r.int(2, gg - 1), gg]; }, ([w, g]) => !nearHalf((w / g) * 100));
      const v = rd((w / g) * 100);
      return NP(`A team won ${w} of its ${g} games. What is its win percentage, to the nearest whole percent?`, v,
        ["Win % = wins ÷ games × 100.", "Round to the nearest whole number."], [`${w} ÷ ${g} × 100 ≈ ${fmt((w / g) * 100, 2)}`, `**Answer:** ${v}%`],
        { kind: "win", w, g }, { unit: "%", tol: 1e-6 });
    }
    if (level === 4) {
      const xs = evenList(r, 5, 4, 30);
      return NP(`${who} scored ${xs.join(", ")} points in five games. What is the average points per game?`, sumA(xs) / 5,
        ["Add all five games.", "Divide by 5."], [`${xs.join(" + ")} = ${sumA(xs)}`, `${sumA(xs)} ÷ 5 = ${sumA(xs) / 5}`, `**Answer:** ${sumA(xs) / 5}`], { kind: "avg", xs });
    }
    const n = r.int(3, 4), xs = Array.from({ length: n }, () => r.int(8, 25));
    let need = r.int(10, 30);
    while ((sumA(xs) + need) % (n + 1) !== 0) need++;
    const A = (sumA(xs) + need) / (n + 1);
    return NP(`${who} scored ${xs.join(", ")} points in the first ${n} games. What must ${who} score in the next game to average exactly ${A} points over all ${n + 1} games?`, need,
      [`To average ${A} over ${n + 1} games, the total must be ${A} × ${n + 1}.`, "Subtract the points already scored."],
      [`Needed total: ${A} × ${n + 1} = ${A * (n + 1)}`, `So far: ${xs.join(" + ")} = ${sumA(xs)}`, `${A * (n + 1)} − ${sumA(xs)} = ${need}`, `**Answer:** ${need} points`],
      { kind: "need", xs, A });
  },
};
function fixedStr(v, dp) { return v.toFixed(dp).replace(/^0\./, "."); }

/* ============================================================ hl.met (grade 8 basic, grade 9 solve) */
const METS = [["slow walking", 3], ["brisk walking", 4], ["dancing", 5], ["doubles tennis", 6], ["casual soccer", 7], ["moderate cycling", 8], ["running at about 10 km/h", 10], ["fast jump rope", 12]];
G["hl.met"] = {
  lesson: (p = {}) => "A **MET** (metabolic equivalent) compares an activity's energy use with sitting at rest. Resting is about 1 MET; brisk walking is about 4 METs, so it uses about four times the energy.\n\nA common estimate: **calories burned ≈ MET × body mass (kg) × time (hours)**. Remember 30 minutes = 0.5 h, 15 minutes = 0.25 h, 45 minutes = 0.75 h.\n\n" +
    (p.mode === "solve" ? "You can rearrange the formula to find a missing value: time = calories ÷ (MET × mass), MET = calories ÷ (mass × time), mass = calories ÷ (MET × time).\n\n" : "") +
    "Real-world example: a 50 kg student dancing (5 METs) for 1 hour burns about 5 × 50 × 1 = 250 kcal. These are estimates; real values vary from person to person.",
  gen(r, level, p = {}) {
    const who = nm(r);
    const fm = "Use: kcal ≈ MET × mass (kg) × time (h).";
    if (p.mode === "solve") {
      const [act, M] = r.pick(METS), kg = 4 * r.int(10, 20);
      if (level === 1) {
        const h = r.int(1, 3), kcal = M * kg * h;
        return NP(`${who} (${kg} kg) wants to burn about ${comma(kcal)} kcal by ${act} (${M} METs). How many hours is that? ${fm}`, h,
          ["Time = kcal ÷ (MET × mass).", `${M} × ${kg} = ${M * kg} kcal per hour`], [`${comma(kcal)} ÷ ${M * kg} = ${h}`, `**Answer:** ${h} hours`], { kind: "h", kcal, M, kg }, { unit: "hours" });
      }
      if (level === 2) {
        const h = r.pick([0.25, 0.5, 0.75, 1.5]), kcal = M * kg * h;
        return NP(`How many **minutes** of ${act} (${M} METs) would a ${kg} kg person need to burn about ${comma(kcal)} kcal? ${fm}`, h * 60,
          ["Find the hours first: kcal ÷ (MET × mass).", "Multiply hours by 60."], [`${comma(kcal)} ÷ (${M} × ${kg}) = ${fmt(h)} h`, `${fmt(h)} × 60 = ${h * 60}`, `**Answer:** ${h * 60} minutes`],
          { kind: "min", kcal, M, kg }, { unit: "minutes" });
      }
      if (level === 3) {
        const h = r.pick([0.5, 1, 1.5, 2]), kcal = M * kg * h;
        return NP(`A ${kg} kg athlete burned about ${comma(kcal)} kcal in ${fmt(h * 60)} minutes of an activity. What is the activity's MET value? ${fm}`, M,
          ["MET = kcal ÷ (mass × hours).", `${fmt(h * 60)} minutes = ${fmt(h)} h`], [`${kg} × ${fmt(h)} = ${fmt(kg * h)}`, `${comma(kcal)} ÷ ${fmt(kg * h)} = ${M}`, `**Answer:** ${M} METs`],
          { kind: "met", kcal, kg, h }, { unit: "METs" });
      }
      if (level === 4) {
        const h = r.pick([0.5, 1, 1.5]), kcal = M * kg * h;
        return NP(`Someone burned about ${comma(kcal)} kcal doing ${act} (${M} METs) for ${fmt(h * 60)} minutes. What is their body mass in kg? ${fm}`, kg,
          ["Mass = kcal ÷ (MET × hours).", `${fmt(h * 60)} minutes = ${fmt(h)} h`], [`${M} × ${fmt(h)} = ${fmt(M * h)}`, `${comma(kcal)} ÷ ${fmt(M * h)} = ${kg}`, `**Answer:** ${kg} kg`],
          { kind: "kg", kcal, M, h }, { unit: "kg" });
      }
      const [[a1, m1], [a2, m2]] = r.sample(METS, 2);
      const kg2 = r.int(45, 85), [t1, t2] = retry(() => [5 * r.int(2, 12), 5 * r.int(2, 12)], ([x, y]) => !nearHalf(((m1 * x + m2 * y) * kg2) / 60));
      const v = rd(((m1 * t1 + m2 * t2) * kg2) / 60);
      return NP(`${who} (${kg2} kg) did ${t1} minutes of ${a1} (${m1} METs) and then ${t2} minutes of ${a2} (${m2} METs). About how many kcal in total? Round to the nearest whole number. ${fm}`, v,
        ["Work out each part separately, changing minutes to hours (÷ 60).", "Add the two parts."],
        [`${m1} × ${kg2} × ${t1}/60 ≈ ${fmt((m1 * kg2 * t1) / 60, 1)}`, `${m2} × ${kg2} × ${t2}/60 ≈ ${fmt((m2 * kg2 * t2) / 60, 1)}`, `Total ≈ ${v}`, `**Answer:** about ${v} kcal`],
        { kind: "combo", kg: kg2, parts: [[m1, t1], [m2, t2]] }, { unit: "kcal", tol: 1e-6 });
    }
    const [act, M] = r.pick(METS);
    if (level === 1) {
      const kg = 5 * r.int(6, 16);
      return NP(`About how many kcal does a ${kg} kg person burn in 1 hour of ${act} (${M} METs)? ${fm}`, M * kg,
        [fm, `${M} × ${kg} × 1 = ?`], [`${M} × ${kg} × 1 = ${M * kg}`, `**Answer:** about ${M * kg} kcal`], { kind: "kcal", M, kg, h: 1 }, { unit: "kcal" });
    }
    if (level === 2) {
      const kg = 2 * r.int(15, 40);
      return NP(`About how many kcal does a ${kg} kg person burn in 30 minutes of ${act} (${M} METs)? ${fm}`, M * kg * 0.5,
        ["30 minutes = 0.5 hours.", `${M} × ${kg} × 0.5 = ?`], [`${M} × ${kg} = ${M * kg}`, `${M * kg} × 0.5 = ${M * kg * 0.5}`, `**Answer:** about ${M * kg * 0.5} kcal`], { kind: "kcal", M, kg, h: 0.5 }, { unit: "kcal" });
    }
    if (level === 3) {
      const kg = 4 * r.int(10, 22), h = r.pick([0.25, 0.75, 1.5]);
      return NP(`About how many kcal does a ${kg} kg person burn in ${fmt(h * 60)} minutes of ${act} (${M} METs)? ${fm}`, M * kg * h,
        [`${fmt(h * 60)} minutes = ${fmt(h)} hours.`, "Multiply MET × mass × hours."], [`${M} × ${kg} × ${fmt(h)} = ${fmt(M * kg * h)}`, `**Answer:** about ${fmt(M * kg * h)} kcal`], { kind: "kcal", M, kg, h }, { unit: "kcal" });
    }
    if (level === 4) {
      const [[a1, m1], [a2, m2]] = r.sample(METS, 2).sort((x, y) => y[1] - x[1]);
      const kg = 2 * r.int(20, 40), h = r.pick([0.5, 1]);
      return NP(`A ${kg} kg person exercises for ${fmt(h * 60)} minutes. About how many more kcal would ${a1} (${m1} METs) burn than ${a2} (${m2} METs)? ${fm}`, (m1 - m2) * kg * h,
        ["Find each calorie estimate, or multiply the MET difference by mass × hours.", `MET difference: ${m1} − ${m2} = ${m1 - m2}`],
        [`(${m1} − ${m2}) × ${kg} × ${fmt(h)} = ${fmt((m1 - m2) * kg * h)}`, `**Answer:** about ${fmt((m1 - m2) * kg * h)} kcal`], { kind: "diff", m1, m2, kg, h }, { unit: "kcal" });
    }
    const kg = r.int(40, 90), v = rd((M * kg * 20) / 60);
    return NP(`About how many kcal does a ${kg} kg person burn in 20 minutes of ${act} (${M} METs)? Round to the nearest whole number. ${fm}`, v,
      ["20 minutes = 20/60 = 1/3 of an hour.", `${M} × ${kg} ÷ 3 = ?`], [`${M} × ${kg} = ${M * kg}`, `${M * kg} ÷ 3 ≈ ${fmt((M * kg) / 3, 2)}`, `**Answer:** about ${v} kcal`],
      { kind: "kcal", M, kg, h: 20 / 60 }, { unit: "kcal", tol: 1e-6 });
  },
};

/* ============================================================ hl.bedtime (grade 8: plan a bedtime) */
G["hl.bedtime"] = {
  lesson: "To plan a bedtime, **count back** from your wake-up time.\n\nStart with the time you must wake up, subtract the hours of sleep you need (teens need about 8 to 10), then subtract the time it usually takes to fall asleep and any wind-down routine like reading.\n\nCounting back past midnight moves you into the evening (p.m.).\n\nReal-world example: wake at 6:30 a.m. and need 9 hours: 6:30 a.m. − 9 hours = 9:30 p.m. If it takes 15 minutes to fall asleep, get into bed by 9:15 p.m.",
  gen(r, level) {
    const who = nm(r);
    const wake = 60 * r.int(5, 7) + (level === 1 ? 0 : level === 2 ? r.pick([15, 30, 45]) : 5 * r.int(0, 11));
    const need = 60 * (level <= 2 ? r.int(8, 10) : r.pick([8, 8.5, 9, 9.5, 10]));
    const fall = level >= 4 ? 5 * r.int(2, 6) : 0;
    const read = level === 5 ? 5 * r.int(2, 6) : 0;
    const bed = wake - need - fall - read, c = clock12(bed);
    const needTxt = need % 60 ? `${fmt(need / 60)} hours` : `${need / 60} hours`;
    const extra = (fall ? ` It usually takes ${who} ${fall} minutes to fall asleep.` : "") + (read ? ` ${who} also likes to read in bed for ${read} minutes before lights out.` : "");
    const ask = read ? "What time should " + who + " get into bed to start reading?" : fall ? "What time should " + who + " get into bed?" : "What time should " + who + " fall asleep?";
    const stepsArr = [`Wake-up time: ${clockTxt(wake)}`, `Count back ${needTxt} of sleep: ${clockTxt(wake - need)}`];
    if (fall) stepsArr.push(`Count back ${fall} more minutes to fall asleep: ${clockTxt(wake - need - fall)}`);
    if (read) stepsArr.push(`Count back ${read} minutes of reading: ${clockTxt(bed)}`);
    stepsArr.push(`**Answer:** ${c.h}:${String(c.m).padStart(2, "0")} p.m.`);
    return {
      q: `${who} must wake up at ${clockTxt(wake)} and needs ${needTxt} of sleep.${extra} ${ask}`,
      a: { kind: "time", h: c.h, m: c.m }, prompt: "Time (p.m.):", keypad: "time",
      hints: ["Count back the hours of sleep from the wake-up time.", fall || read ? "Then count back the extra minutes." : "Going back past 12:00 a.m. lands in the evening."],
      steps: stepsArr,
      data: { wake, need, fall, read },
    };
  },
};

/* ============================================================ hl.per100 (grade 9: compare per 100 g) */
const PRODUCTS = ["Crunchy Oat Cereal", "Honey Granola", "Tomato Soup", "Wheat Crackers", "Fruit Yogurt", "Trail Mix", "Corn Flakes", "Veggie Chips"];
G["hl.per100"] = {
  lesson: "Serving sizes differ between products, so comparing \"per serving\" can mislead. A fairer comparison is **per 100 g**.\n\n**Amount per 100 g = amount per serving ÷ serving size (g) × 100.**\n\nReal-world example: cereal A has 9 g of sugar in a 30 g serving (30 g per 100 g). Cereal B has 10 g in a 50 g serving (20 g per 100 g). B has more sugar per serving but **less** per 100 g.",
  gen(r, level) {
    const nut = r.pick([["sugar", "g"], ["sodium", "mg"]]);
    const [nutName, u] = nut;
    const mk = () => {
      const serv = r.pick(level === 1 ? [20, 25, 50] : [30, 35, 40, 45, 50, 55, 60, 75]);
      const amt = u === "g" ? r.int(2, 20) : 10 * r.int(5, 45);
      return [serv, amt];
    };
    const per = ([serv, amt]) => (amt / serv) * 100;
    if (level === 1 || level === 4) {
      const name = r.pick(PRODUCTS);
      const [serv, amt] = level === 1 ? mk() : retry(mk, (x) => !nearHalf(per(x), 1));
      const v = level === 1 ? per([serv, amt]) : rd(per([serv, amt]), 1);
      return NP(`${name} has ${amt} ${u} of ${nutName} in a ${serv} g serving. How much ${nutName} is that per 100 g?${level === 4 ? " Give 1 decimal place." : ""}`, v,
        ["Per 100 g = amount ÷ serving size × 100.", `${amt} ÷ ${serv} × 100 = ?`], [`${amt} ÷ ${serv} = ${fmt(amt / serv, 4)}`, `× 100 = ${fmt(v, 1)}`, `**Answer:** ${fmt(v, 1)} ${u}`],
        { kind: "per", items: [[name, amt, serv]] }, { unit: u, tol: level === 1 ? 1e-6 : 0.06 });
    }
    if (level === 2 || level === 3) {
      const n = level === 2 ? 2 : 3, names = r.sample(PRODUCTS, n);
      const items = retry(() => names.map((nmx) => [nmx, ...mk().reverse()]), (its) => {
        const ps = its.map(([, a, s]) => (a / s) * 100).sort((x, y) => x - y);
        return ps.every((x, i) => i === 0 || x - ps[i - 1] >= 2);
      });
      const ask = level === 2 ? "less" : "most";
      const ps = items.map(([, a, s]) => (a / s) * 100);
      const best = ask === "less" ? ps.indexOf(Math.min(...ps)) : ps.indexOf(Math.max(...ps));
      return {
        q: `Which product has the **${ask === "less" ? "least" : "most"} ${nutName} per 100 g**?`,
        visual: { type: "table", head: ["Product", "Serving size", `${nutName} per serving`], rows: items.map(([x, a, s]) => [x, `${s} g`, `${a} ${u}`]) },
        a: { kind: "choice", index: best }, choices: items.map(([x]) => x), keypad: "choice",
        hints: ["Per 100 g = amount ÷ serving size × 100.", "Work it out for every product, then compare."],
        steps: [...items.map(([x, a, s]) => `${x}: ${a} ÷ ${s} × 100 ≈ ${fmt((a / s) * 100, 1)} ${u}`), `**Answer:** ${items[best][0]}`],
        data: { kind: "choose", items, ask },
      };
    }
    const [n1, n2] = r.sample(PRODUCTS, 2);
    const [i1, i2] = retry(() => [[n1, ...mk().reverse()], [n2, ...mk().reverse()]], ([[, a1, s1], [, a2, s2]]) => !nearHalf(Math.abs((a1 / s1) * 100 - (a2 / s2) * 100), 1) && Math.abs(a1 / s1 - a2 / s2) > 0.01);
    const p1 = (i1[1] / i1[2]) * 100, p2 = (i2[1] / i2[2]) * 100, v = rd(Math.abs(p1 - p2), 1);
    return NP(`${n1}: ${i1[1]} ${u} ${nutName} per ${i1[2]} g serving. ${n2}: ${i2[1]} ${u} per ${i2[2]} g serving. How much more ${nutName} per 100 g does the higher one have? Give 1 decimal place.`, v,
      ["Find each per-100 g amount.", "Subtract the smaller from the larger."], [`${n1}: ${fmt(p1, 2)} ${u}`, `${n2}: ${fmt(p2, 2)} ${u}`, `Difference ≈ ${fmt(v, 1)}`, `**Answer:** ${fmt(v, 1)} ${u}`],
      { kind: "diff", items: [i1, i2] }, { unit: u, tol: 0.06 });
  },
};

/* ============================================================ hl.rm (grade 10: one-repetition maximum, Epley) */
const LIFTS = ["bench press", "back squat", "leg press", "deadlift", "shoulder press"];
G["hl.rm"] = {
  lesson: "Your **one-repetition maximum (1RM)** is the heaviest weight you can lift once with good form. Testing it directly can be risky, so coaches often **estimate** it from a lighter set.\n\nThe **Epley formula**: **1RM ≈ weight × (1 + reps ÷ 30)**.\n\nTraining loads are then set as a **percentage of 1RM**, for example 70% for sets of 10 to 12. To find what weight gives a target 1RM: weight = 1RM ÷ (1 + reps ÷ 30).\n\nReal-world example: 60 kg lifted 10 times gives 1RM ≈ 60 × (1 + 10/30) = 80 kg. These estimates are less accurate for very high rep counts.",
  gen(r, level) {
    const who = nm(r), lift = r.pick(LIFTS);
    const fm = "Use the Epley formula: 1RM ≈ weight × (1 + reps ÷ 30).";
    const orm = (w, reps) => w * (1 + reps / 30);
    if (level <= 2) {
      const [w, reps] = retry(() => level === 1 ? [10 * r.int(3, 12), r.pick([3, 6, 10, 15])] : [5 * r.int(4, 30), r.int(2, 12)], ([w, k]) => !nearHalf(orm(w, k)));
      const v = rd(orm(w, reps));
      return NP(`${who} lifted ${w} kg for ${reps} reps on the ${lift}. Estimate the 1RM to the nearest kg. ${fm}`, v,
        [fm, `1 + ${reps}/30 = ${fmt(1 + reps / 30, 4)}`], [`${w} × (1 + ${reps}/30) ≈ ${fmt(orm(w, reps), 2)}`, `**Answer:** about ${v} kg`], { kind: "orm", w, reps }, { unit: "kg", tol: 1e-6 });
    }
    if (level === 3) {
      const [R, pct] = retry(() => [5 * r.int(10, 30), r.pick([60, 65, 70, 75, 80, 85])], ([R, p]) => !nearHalf((R * p) / 100));
      const v = rd((R * pct) / 100);
      return NP(`${who}'s ${lift} 1RM is ${R} kg. The plan calls for sets at ${pct}% of 1RM. What weight is that, to the nearest kg?`, v,
        ["Change the percent to a decimal.", `${R} × ${fmt(pct / 100)} = ?`], [`${R} × ${fmt(pct / 100)} = ${fmt((R * pct) / 100)}`, `**Answer:** about ${v} kg`], { kind: "load", orm: R, pct }, { unit: "kg", tol: 1e-6 });
    }
    if (level === 4) {
      const [w, reps, pct] = retry(() => [5 * r.int(6, 24), r.int(3, 10), r.pick([60, 70, 75, 80])], ([w, k, p]) => !nearHalf((orm(w, k) * p) / 100));
      const v = rd((orm(w, reps) * pct) / 100);
      return NP(`${who} did ${reps} reps with ${w} kg on the ${lift}. Estimate the 1RM, then find ${pct}% of it. Round the final answer to the nearest kg. ${fm}`, v,
        ["First estimate the 1RM with the formula.", `Then multiply by ${fmt(pct / 100)}.`], [`1RM ≈ ${w} × (1 + ${reps}/30) ≈ ${fmt(orm(w, reps), 2)} kg`, `${fmt(pct / 100)} × ${fmt(orm(w, reps), 2)} ≈ ${fmt((orm(w, reps) * pct) / 100, 2)}`, `**Answer:** about ${v} kg`],
        { kind: "orm-load", w, reps, pct }, { unit: "kg", tol: 1e-6 });
    }
    const [R, reps] = retry(() => [5 * r.int(12, 36), r.int(3, 12)], ([R, k]) => !nearHalf(R / (1 + k / 30)));
    const v = rd(R / (1 + reps / 30));
    return NP(`${who} wants to test an estimated ${lift} 1RM of ${R} kg using a set of ${reps} reps. What weight should ${who} use, to the nearest kg? ${fm}`, v,
      ["Rearrange: weight = 1RM ÷ (1 + reps ÷ 30).", `1 + ${reps}/30 = ${fmt(1 + reps / 30, 4)}`], [`${R} ÷ ${fmt(1 + reps / 30, 4)} ≈ ${fmt(R / (1 + reps / 30), 2)}`, `**Answer:** about ${v} kg`],
      { kind: "reverse", orm: R, reps }, { unit: "kg", tol: 1e-6 });
  },
};

/* ============================================================ hl.macro (grade 11: calories to grams) */
const KCAL = { carbs: 4, protein: 4, fat: 9 };
G["hl.macro"] = {
  lesson: "Each gram of a macronutrient provides energy: **carbohydrate 4 kcal/g**, **protein 4 kcal/g**, **fat 9 kcal/g**.\n\nTo turn a calorie target into grams: **grams = total kcal × percent ÷ 100 ÷ kcal per gram**.\n\nProtein needs are also given per kilogram of body mass (for example 0.8 g/kg for many adults, often more for athletes): grams = g/kg × body mass.\n\nReal-world example: 2,000 kcal with 50% from carbohydrate is 1,000 kcal ÷ 4 = 250 g of carbohydrate.",
  gen(r, level) {
    const who = nm(r);
    const one = (mac, pctList) => {
      const [cal, pct] = retry(() => [100 * r.int(16, 32), r.pick(pctList)], ([c, p]) => !nearHalf((c * p) / 100 / KCAL[mac]));
      const v = rd((cal * pct) / 100 / KCAL[mac]);
      const word = mac === "carbs" ? "carbohydrate" : mac;
      return NP(`${who}'s eating plan has ${comma(cal)} kcal a day with ${pct}% from ${word}. How many grams of ${word} is that? Round to the nearest gram.`, v,
        [`Find the kcal from ${word} first: ${comma(cal)} × ${pct}%.`, `Divide by ${KCAL[mac]} kcal per gram.`],
        [`${comma(cal)} × ${fmt(pct / 100)} = ${comma((cal * pct) / 100)} kcal`, `${comma((cal * pct) / 100)} ÷ ${KCAL[mac]} ≈ ${fmt((cal * pct) / 100 / KCAL[mac], 2)}`, `**Answer:** about ${v} g`],
        { kind: "g", cal, pct, mac }, { unit: "g", tol: 1e-6 });
    };
    if (level === 1) return one("carbs", [45, 50, 55, 60, 65]);
    if (level === 2) return one("protein", [10, 15, 20, 25, 30]);
    if (level === 3) return one("fat", [20, 25, 30, 35]);
    if (level === 4) {
      const split = r.pick([[50, 20, 30], [55, 15, 30], [45, 25, 30], [60, 15, 25], [50, 25, 25], [40, 30, 30]]);
      const mac = r.pick(["carbs", "protein", "fat"]), pct = split[["carbs", "protein", "fat"].indexOf(mac)];
      const cal = retry(() => 100 * r.int(16, 32), (c) => !nearHalf((c * pct) / 100 / KCAL[mac]));
      const v = rd((cal * pct) / 100 / KCAL[mac]);
      const word = mac === "carbs" ? "carbohydrate" : mac;
      return NP(`A ${comma(cal)} kcal plan is split ${split[0]}% carbohydrate, ${split[1]}% protein and ${split[2]}% fat. How many grams of **${word}** does it contain? Round to the nearest gram.`, v,
        [`Use the ${word} percentage: ${pct}%.`, `Remember ${word} has ${KCAL[mac]} kcal per gram.`],
        [`${comma(cal)} × ${fmt(pct / 100)} = ${comma((cal * pct) / 100)} kcal`, `÷ ${KCAL[mac]} ≈ ${fmt((cal * pct) / 100 / KCAL[mac], 2)}`, `**Answer:** about ${v} g`],
        { kind: "g", cal, pct, mac, split }, { unit: "g", tol: 1e-6 });
    }
    const gpk = r.pick([0.8, 1.2, 1.4, 1.6, 2]), kg = r.int(45, 90), v = rd(gpk * kg, 1);
    return NP(`A coach suggests ${fmt(gpk)} g of protein per kg of body mass for an athlete who weighs ${kg} kg. How many grams of protein a day is that?`, v,
      ["Multiply g/kg by body mass.", `${fmt(gpk)} × ${kg} = ?`], [`${fmt(gpk)} × ${kg} = ${fmt(v, 1)}`, `**Answer:** ${fmt(v, 1)} g`], { kind: "perkg", gpk, kg }, { unit: "g", tol: 0.06 });
  },
};

/* ============================================================ hl.vo2 (grade 11 METs, college kcal) */
G["hl.vo2"] = {
  lesson: (p = {}) => "**Oxygen uptake (VO2)** measures how much oxygen the body uses. It can be **relative** (mL per kg of body mass per minute, mL/kg/min) or **absolute** (litres per minute, L/min).\n\n**1 MET = 3.5 mL/kg/min**, so METs = relative VO2 ÷ 3.5. Absolute VO2 (L/min) = relative VO2 × body mass ÷ 1,000.\n\n" +
    (p.mode === "kcal" ? "Each litre of oxygen used releases roughly **5 kcal** of energy, so **kcal per minute ≈ absolute VO2 (L/min) × 5**.\n\n" : "") +
    "Real-world example: running at 10 METs means about 10 × 3.5 = 35 mL/kg/min. For a 60 kg runner that's 35 × 60 ÷ 1,000 = 2.1 L/min.",
  gen(r, level, p = {}) {
    const who = nm(r);
    if (p.mode === "kcal") {
      const fm = "Use about 5 kcal per litre of oxygen.";
      if (level === 1) {
        const abs = r.int(10, 35) / 10;
        return NP(`A cyclist's oxygen uptake is ${fmt(abs)} L/min. About how many kcal per minute is that? ${fm}`, abs * 5,
          [fm, `${fmt(abs)} × 5 = ?`], [`${fmt(abs)} × 5 = ${fmt(abs * 5)}`, `**Answer:** about ${fmt(abs * 5)} kcal/min`], { kind: "kpm", abs }, { unit: "kcal/min", tol: 1e-6 });
      }
      if (level === 2) {
        const [abs, min] = retry(() => [r.int(10, 35) / 10, 5 * r.int(2, 12)], ([a, m]) => !nearHalf(a * 5 * m));
        const v = rd(abs * 5 * min);
        return NP(`${who} exercises for ${min} minutes at an oxygen uptake of ${fmt(abs)} L/min. About how many kcal is that? Round to the nearest whole number. ${fm}`, v,
          ["kcal/min = L/min × 5.", "Multiply by the minutes."], [`${fmt(abs)} × 5 = ${fmt(abs * 5)} kcal/min`, `× ${min} = ${fmt(abs * 5 * min)}`, `**Answer:** about ${v} kcal`], { kind: "tot", abs, min }, { unit: "kcal", tol: 1e-6 });
      }
      if (level === 3) {
        const [rel, kg, min] = retry(() => [r.int(20, 50), r.int(45, 90), 5 * r.int(2, 9)], ([a, b, c]) => !nearHalf((a * b / 1000) * 5 * c));
        const v = rd((rel * kg / 1000) * 5 * min);
        return NP(`A ${kg} kg runner works at ${rel} mL/kg/min for ${min} minutes. About how many kcal does that use? Round to the nearest whole number. ${fm}`, v,
          ["Convert to absolute VO2: mL/kg/min × kg ÷ 1,000 = L/min.", "Then × 5 kcal/L × minutes."], [`${rel} × ${kg} ÷ 1,000 = ${fmt(rel * kg / 1000, 3)} L/min`, `× 5 × ${min} ≈ ${fmt((rel * kg / 1000) * 5 * min, 2)}`, `**Answer:** about ${v} kcal`],
          { kind: "rel", rel, kg, min }, { unit: "kcal", tol: 1e-6 });
      }
      if (level === 4) {
        const [M, kg, min] = retry(() => [r.int(3, 12), r.int(45, 90), 5 * r.int(2, 12)], ([m, k, t]) => !nearHalf((m * 3.5 * k / 1000) * 5 * t));
        const v = rd((M * 3.5 * kg / 1000) * 5 * min);
        return NP(`A ${kg} kg person does a ${M}-MET activity for ${min} minutes. Using 1 MET = 3.5 mL/kg/min, about how many kcal is that? Round to the nearest whole number. ${fm}`, v,
          [`Relative VO2 = ${M} × 3.5 mL/kg/min.`, "Convert to L/min, then × 5 × minutes."], [`${M} × 3.5 = ${fmt(M * 3.5)} mL/kg/min`, `× ${kg} ÷ 1,000 = ${fmt(M * 3.5 * kg / 1000, 4)} L/min`, `× 5 × ${min} ≈ ${fmt((M * 3.5 * kg / 1000) * 5 * min, 2)}`, `**Answer:** about ${v} kcal`],
          { kind: "met", M, kg, min }, { unit: "kcal", tol: 1e-6 });
      }
      const [abs, kcal] = retry(() => [r.int(15, 35) / 10, 50 * r.int(2, 10)], ([a, k]) => !nearHalf(k / (a * 5)));
      const v = rd(kcal / (abs * 5));
      return NP(`At an oxygen uptake of ${fmt(abs)} L/min, how many minutes does it take to use about ${kcal} kcal? Round to the nearest minute. ${fm}`, v,
        ["kcal per minute = L/min × 5.", "Minutes = target kcal ÷ kcal per minute."], [`${fmt(abs)} × 5 = ${fmt(abs * 5)} kcal/min`, `${kcal} ÷ ${fmt(abs * 5)} ≈ ${fmt(kcal / (abs * 5), 2)}`, `**Answer:** about ${v} minutes`],
        { kind: "mins", abs, kcal }, { unit: "minutes", tol: 1e-6 });
    }
    if (level === 1) {
      const M = r.int(2, 15);
      return NP(`An activity is rated at ${M} METs. What is its relative oxygen uptake in mL/kg/min? (1 MET = 3.5 mL/kg/min)`, M * 3.5,
        ["Multiply METs by 3.5.", `${M} × 3.5 = ?`], [`${M} × 3.5 = ${fmt(M * 3.5)}`, `**Answer:** ${fmt(M * 3.5)} mL/kg/min`], { kind: "vo2", M }, { unit: "mL/kg/min", tol: 1e-6 });
    }
    if (level === 2) {
      const M = r.int(2, 16), v = M * 3.5;
      return NP(`A treadmill test measures ${fmt(v)} mL/kg/min. How many METs is that? (1 MET = 3.5 mL/kg/min)`, M,
        ["Divide by 3.5.", `${fmt(v)} ÷ 3.5 = ?`], [`${fmt(v)} ÷ 3.5 = ${M}`, `**Answer:** ${M} METs`], { kind: "mets", vo2: v }, { unit: "METs", tol: 1e-6 });
    }
    if (level === 3) {
      const [rel, kg] = retry(() => [r.int(20, 60), r.int(45, 90)], ([a, b]) => !nearHalf(a * b / 1000, 2));
      const v = rd(rel * kg / 1000, 2);
      return NP(`A ${kg} kg athlete's VO2 is ${rel} mL/kg/min. What is the absolute VO2 in L/min? Give 2 decimal places.`, v,
        ["Multiply by body mass to get mL/min.", "Divide by 1,000 to get L/min."], [`${rel} × ${kg} = ${comma(rel * kg)} mL/min`, `÷ 1,000 = ${fmt(rel * kg / 1000, 3)}`, `**Answer:** ${fixedStr(v, 2).replace(/^\./, "0.")} L/min`],
        { kind: "abs", rel, kg }, { unit: "L/min", tol: 0.006 });
    }
    if (level === 4) {
      const [abs, kg] = retry(() => [r.int(15, 40) / 10, r.int(50, 90)], ([a, b]) => !nearHalf(a * 1000 / b, 1));
      const v = rd(abs * 1000 / kg, 1);
      return NP(`A rower has an absolute VO2 max of ${fmt(abs)} L/min and a body mass of ${kg} kg. What is the relative VO2 max in mL/kg/min? Give 1 decimal place.`, v,
        ["Change L/min to mL/min (× 1,000).", "Divide by body mass."], [`${fmt(abs)} × 1,000 = ${comma(abs * 1000)} mL/min`, `÷ ${kg} ≈ ${fmt(abs * 1000 / kg, 2)}`, `**Answer:** ${fmt(v, 1)} mL/kg/min`],
        { kind: "rel", abs, kg }, { unit: "mL/kg/min", tol: 0.06 });
    }
    const [M, kg] = retry(() => [r.int(3, 14), r.int(45, 90)], ([m, k]) => !nearHalf(m * 3.5 * k / 1000, 2));
    const v = rd(M * 3.5 * kg / 1000, 2);
    return NP(`A ${kg} kg person exercises at ${M} METs. What is the absolute oxygen uptake in L/min? Give 2 decimal places. (1 MET = 3.5 mL/kg/min)`, v,
      [`Relative VO2 = ${M} × 3.5.`, "Then × body mass ÷ 1,000."], [`${M} × 3.5 = ${fmt(M * 3.5)} mL/kg/min`, `× ${kg} ÷ 1,000 ≈ ${fmt(M * 3.5 * kg / 1000, 4)}`, `**Answer:** ${fixedStr(v, 2).replace(/^\./, "0.")} L/min`],
      { kind: "metabs", M, kg }, { unit: "L/min", tol: 0.006 });
  },
};

/* ============================================================ hl.epi2 (grade 12 outbreaks, college screening & NNT) */
const OFOODS = ["chicken salad", "potato salad", "fruit punch", "egg sandwiches", "rice", "cream pie", "green salad", "tuna rolls"];
const pct1 = (x) => fmt(x, 1);
G["hl.epi2"] = {
  lesson: (p = {}) => ({
    outbreak: "When people get sick after a shared meal, investigators calculate **attack rates**.\n\n**Attack rate** = number ill ÷ number exposed × 100. Comparing the attack rate among people who **ate** a food with those who **didn't** helps find the cause: the guilty food has a much higher rate among eaters. The **relative risk** = attack rate (ate) ÷ attack rate (didn't eat).\n\nThe **case fatality rate** = deaths ÷ cases × 100.\n\nReal-world example: 30 of 60 people who ate potato salad got sick (50%) but only 4 of 40 who didn't (10%). Relative risk = 50 ÷ 10 = 5.",
    screen: "Screening tests are judged with a 2 × 2 table of **true positives (TP)**, **false positives (FP)**, **false negatives (FN)** and **true negatives (TN)**.\n\n**Sensitivity** = TP ÷ (TP + FN): how many people with the disease test positive. **Specificity** = TN ÷ (TN + FP): how many without it test negative. **Positive predictive value (PPV)** = TP ÷ (TP + FP): chance a positive result is real. **Negative predictive value (NPV)** = TN ÷ (TN + FN).\n\nPPV depends strongly on **prevalence**: when a disease is rare, even a good test gives many false positives.\n\nReal-world example: with 1% prevalence, 90% sensitivity and 95% specificity, only about 15% of positives are true.",
    nnt: "Trials compare the **control event rate (CER)** with the **experimental event rate (EER)**.\n\n**Absolute risk reduction (ARR)** = CER − EER. **Relative risk reduction (RRR)** = ARR ÷ CER. **Number needed to treat (NNT)** = 1 ÷ ARR, rounded **up** to a whole person. For harms, the **number needed to harm (NNH)** = 1 ÷ (increase in adverse-event rate), also rounded up.\n\nReal-world example: events fall from 10% to 6%. ARR = 4 percentage points = 0.04, so NNT = 1 ÷ 0.04 = 25.",
  })[p.mode] || "Epidemiology measures.",
  gen(r, level, p = {}) {
    if (p.mode === "screen") {
      if (level <= 4) {
        const ask = ["sens", "spec", "ppv", "npv"][level - 1];
        const val = (t) => ({ sens: t.TP / (t.TP + t.FN), spec: t.TN / (t.TN + t.FP), ppv: t.TP / (t.TP + t.FP), npv: t.TN / (t.TN + t.FN) })[ask] * 100;
        const t = retry(() => ({ TP: r.int(40, 190), FN: r.int(3, 40), FP: r.int(10, 120), TN: r.int(300, 1800) }), (t) => !nearHalf(val(t), 1));
        const v = rd(val(t), 1);
        const NAME = { sens: "sensitivity", spec: "specificity", ppv: "positive predictive value", npv: "negative predictive value" }[ask];
        const F = { sens: "TP ÷ (TP + FN)", spec: "TN ÷ (TN + FP)", ppv: "TP ÷ (TP + FP)", npv: "TN ÷ (TN + FN)" }[ask];
        const [a, b] = { sens: [t.TP, t.TP + t.FN], spec: [t.TN, t.TN + t.FP], ppv: [t.TP, t.TP + t.FP], npv: [t.TN, t.TN + t.FN] }[ask];
        return NP(`Use the table to find the test's **${NAME}** as a percent. Give 1 decimal place.`, v,
          [`${NAME[0].toUpperCase() + NAME.slice(1)} = ${F}.`, "Read the cells carefully: rows are test results, columns are true disease status."],
          [`${F} = ${comma(a)} ÷ ${comma(b)}`, `≈ ${pct1(v)}%`, `**Answer:** ${pct1(v)}%`],
          { kind: ask, ...t }, { unit: "%", tol: 0.06, visual: { type: "table", head: ["", "Disease", "No disease"], rows: [["Test +", `TP = ${t.TP}`, `FP = ${t.FP}`], ["Test −", `FN = ${t.FN}`, `TN = ${t.TN}`]] } });
      }
      const [prev, sens, spec] = retry(() => [r.pick([1, 2, 5, 10, 20]), r.int(80, 99), r.int(80, 99)], ([pv, se, sp]) => {
        const TP = pv * se, FP = (100 - pv) * (100 - sp); return !nearHalf((TP / (TP + FP)) * 100, 1);
      });
      const TP = prev * sens, FN = 100 * prev - TP, TN = (100 - prev) * spec, FP = 100 * (100 - prev) - TN;
      const v = rd((TP / (TP + FP)) * 100, 1);
      return NP(`A disease has a prevalence of ${prev}%. A screening test has ${sens}% sensitivity and ${spec}% specificity. In a population of 10,000, what is the positive predictive value as a percent? Give 1 decimal place.`, v,
        ["Build the table: people with the disease = 10,000 × prevalence.", "TP = diseased × sensitivity; FP = healthy × (1 − specificity); PPV = TP ÷ (TP + FP)."],
        [`Diseased: ${comma(100 * prev)}; healthy: ${comma(10000 - 100 * prev)}`, `TP = ${comma(TP)}, FN = ${comma(FN)}, TN = ${comma(TN)}, FP = ${comma(FP)}`, `PPV = ${comma(TP)} ÷ ${comma(TP + FP)} ≈ ${pct1(v)}%`, `**Answer:** ${pct1(v)}%`],
        { kind: "ppvprev", prev, sens, spec }, { unit: "%", tol: 0.06 });
    }
    if (p.mode === "nnt") {
      if (level === 1) {
        const n = r.pick([100, 200]), c = r.int(10, 40), t = r.int(2, c - 2);
        const ARR = ((c - t) / n) * 100;
        return NP(`In a trial, ${c} of ${n} people in the control group and ${t} of ${n} in the treatment group had a heart attack. What is the absolute risk reduction in **percentage points**?`, ARR,
          ["Find each event rate as a percent.", "ARR = control rate − treatment rate."], [`CER = ${c}/${n} = ${fmt((c / n) * 100)}%`, `EER = ${t}/${n} = ${fmt((t / n) * 100)}%`, `ARR = ${fmt(ARR)} percentage points`, `**Answer:** ${fmt(ARR)}`],
          { kind: "arr", c, t, n }, { unit: "percentage points", tol: 1e-6 });
      }
      if (level === 2) {
        const arr = r.pick([2, 4, 5, 10, 20, 25]), cer = arr + r.int(2, 20);
        return NP(`A treatment lowers an event rate from ${cer}% to ${cer - arr}%. What is the number needed to treat (NNT)?`, 100 / arr,
          ["ARR = CER − EER (as a decimal).", "NNT = 1 ÷ ARR."], [`ARR = ${cer}% − ${cer - arr}% = ${arr}% = ${fmt(arr / 100)}`, `NNT = 1 ÷ ${fmt(arr / 100)} = ${100 / arr}`, `**Answer:** ${100 / arr}`],
          { kind: "nnt-pct", cer, eer: cer - arr }, { tol: 1e-6 });
      }
      if (level === 3) {
        const [cer, eer] = retry(() => { const c = r.int(8, 40); return [c, r.int(2, c - 2)]; }, ([c, e]) => !nearHalf(((c - e) / c) * 100, 1));
        const v = rd(((cer - eer) / cer) * 100, 1);
        return NP(`An event rate falls from ${cer}% (control) to ${eer}% (treatment). What is the relative risk reduction, as a percent? Give 1 decimal place.`, v,
          ["ARR = CER − EER.", "RRR = ARR ÷ CER × 100."], [`ARR = ${cer} − ${eer} = ${cer - eer} points`, `RRR = ${cer - eer} ÷ ${cer} × 100 ≈ ${pct1(v)}%`, `**Answer:** ${pct1(v)}%`],
          { kind: "rrr", cer, eer }, { unit: "%", tol: 0.06 });
      }
      const harm = level === 5;
      // hiN/hi = group with the higher rate (control for NNT, treated for NNH); loN/lo = the other group.
      const hiN = r.int(150, 500), loN = r.int(150, 500);
      const hiE = r.int(Math.round(hiN * 0.08), Math.round(hiN * 0.3));
      const loE = r.int(1, Math.max(1, Math.floor((hiE / hiN) * loN * 0.75)));
      const hi = hiE / hiN, lo = loE / loN, d2 = hi - lo;
      const v = Math.ceil(1 / d2 - 1e-9);
      const q = harm
        ? `Side effects: ${hiE} of ${hiN} treated patients vs ${loE} of ${loN} control patients. What is the number needed to harm (NNH)? Round up to a whole number.`
        : `Events: ${hiE} of ${hiN} control patients vs ${loE} of ${loN} treated patients. What is the number needed to treat (NNT)? Round up to a whole number.`;
      return NP(q, v,
        [harm ? "Find each side-effect rate as a decimal; the increase is treated − control." : "Find each event rate as a decimal; ARR = control − treated.", harm ? "NNH = 1 ÷ increase, rounded up." : "NNT = 1 ÷ ARR, rounded up."],
        [harm ? `Treated rate = ${hiE}/${hiN} ≈ ${fmt(hi, 4)}; control rate = ${loE}/${loN} ≈ ${fmt(lo, 4)}` : `Control rate = ${hiE}/${hiN} ≈ ${fmt(hi, 4)}; treated rate = ${loE}/${loN} ≈ ${fmt(lo, 4)}`,
          `Difference ≈ ${fmt(d2, 4)}`, `1 ÷ ${fmt(d2, 4)} ≈ ${fmt(1 / d2, 2)}, rounded up = ${v}`, `**Answer:** ${v}`],
        { kind: harm ? "nnh" : "nnt", hiE, hiN, loE, loN });
    }
    // outbreak (grade 12)
    if (level === 1) {
      const [exp, ill] = retry(() => { const e = r.pick([20, 25, 40, 50, 80, 100, 200]); return [e, r.int(Math.ceil(e * 0.1), Math.floor(e * 0.8))]; }, ([e, i]) => !nearHalf((i / e) * 100, 1));
      const v = rd((ill / exp) * 100, 1);
      return NP(`At a school picnic, ${exp} people ate the ${r.pick(OFOODS)} and ${ill} of them became ill. What is the attack rate as a percent? Give 1 decimal place if needed.`, v,
        ["Attack rate = ill ÷ exposed × 100.", `${ill} ÷ ${exp} × 100 = ?`], [`${ill} ÷ ${exp} × 100 = ${pct1(v)}`, `**Answer:** ${pct1(v)}%`], { kind: "ar", ill, exp }, { unit: "%", tol: 0.06 });
    }
    if (level === 2) {
      const [cases, deaths] = retry(() => { const c = r.int(40, 900); return [c, r.int(1, Math.floor(c * 0.2))]; }, ([c, d]) => !nearHalf((d / c) * 100, 1));
      const v = rd((deaths / cases) * 100, 1);
      return NP(`In an outbreak there were ${comma(cases)} cases and ${deaths} deaths. What is the case fatality rate as a percent? Give 1 decimal place.`, v,
        ["CFR = deaths ÷ cases × 100.", `${deaths} ÷ ${comma(cases)} × 100 = ?`], [`${deaths} ÷ ${comma(cases)} × 100 ≈ ${pct1(v)}`, `**Answer:** ${pct1(v)}%`], { kind: "cfr", cases, deaths }, { unit: "%", tol: 0.06 });
    }
    const mk = () => { const n1 = r.int(30, 90), n2 = r.int(20, 80); return [r.int(Math.ceil(n1 * 0.3), Math.floor(n1 * 0.8)), n1, r.int(1, Math.floor(n2 * 0.2)), n2]; };
    if (level === 3) {
      const food = r.pick(OFOODS);
      const [a, n1, b, n2] = retry(mk, ([a, n1, b, n2]) => !nearHalf((a / n1 - b / n2) * 100, 1) && a / n1 > b / n2);
      const v = rd((a / n1 - b / n2) * 100, 1);
      return NP(`Of the people who ate the ${food}, ${a} of ${n1} got sick. Of those who didn't eat it, ${b} of ${n2} got sick. How many percentage points higher was the attack rate among eaters? Give 1 decimal place.`, v,
        ["Find both attack rates as percents.", "Subtract: ate − didn't eat."], [`Ate: ${a}/${n1} × 100 ≈ ${fmt((a / n1) * 100, 2)}%`, `Didn't eat: ${b}/${n2} × 100 ≈ ${fmt((b / n2) * 100, 2)}%`, `Difference ≈ ${pct1(v)}`, `**Answer:** ${pct1(v)} percentage points`],
        { kind: "ardiff", a, n1, b, n2 }, { unit: "percentage points", tol: 0.06 });
    }
    if (level === 4) {
      const foods = r.sample(OFOODS, 3);
      const rows = retry(() => foods.map(() => { const n = r.int(30, 90); return [r.int(Math.ceil(n * 0.05), Math.floor(n * 0.75)), n]; }), (rs) => {
        const ar = rs.map(([i, n]) => i / n).sort((x, y) => y - x); return ar[0] - ar[1] >= 0.05;
      });
      const ars = rows.map(([i, n]) => i / n), best = ars.indexOf(Math.max(...ars));
      return {
        q: "Investigators recorded who got sick among people who ate each food. Which food has the **highest attack rate** among people who ate it?",
        visual: { type: "table", head: ["Food", "Ate it", "Became ill"], rows: rows.map(([i, n], k) => [foods[k], String(n), String(i)]) },
        a: { kind: "choice", index: best }, choices: foods, keypad: "choice",
        hints: ["Attack rate = ill ÷ ate × 100 for each food.", "Compare rates, not raw counts."],
        steps: [...rows.map(([i, n], k) => `${foods[k]}: ${i}/${n} ≈ ${fmt((i / n) * 100, 1)}%`), `**Answer:** ${foods[best]}`],
        data: { kind: "arbest", foods, rows },
      };
    }
    const food = r.pick(OFOODS);
    const [a, n1, b, n2] = retry(mk, ([a, n1, b, n2]) => !nearHalf((a / n1) / (b / n2), 2) && a / n1 > b / n2);
    const v = rd((a / n1) / (b / n2), 2);
    return NP(`${a} of ${n1} people who ate the ${food} got sick, compared with ${b} of ${n2} who didn't eat it. What is the relative risk? Give 2 decimal places.`, v,
      ["Relative risk = attack rate (ate) ÷ attack rate (didn't eat).", "You can use the decimals directly."], [`Ate: ${a}/${n1} ≈ ${fmt(a / n1, 4)}`, `Didn't eat: ${b}/${n2} ≈ ${fmt(b / n2, 4)}`, `RR ≈ ${fmt(v, 2)}`, `**Answer:** ${fmt(v, 2)}`],
      { kind: "rr", a, n1, b, n2 }, { tol: 0.006 });
  },
};

/* ============================================================ hl.bmr (grade 12: Mifflin-St Jeor + activity) */
const AF = [["mostly sitting", 1.2], ["lightly active", 1.375], ["moderately active", 1.55], ["very active", 1.725]];
G["hl.bmr"] = {
  lesson: "**Basal metabolic rate (BMR)** is the energy your body uses at rest. One widely used estimate is the **Mifflin–St Jeor equation**:\n\n**BMR = 10 × mass (kg) + 6.25 × height (cm) − 5 × age (years) + s**, where s = +5 for males and −161 for females.\n\n**Total daily energy expenditure (TDEE)** ≈ BMR × an **activity factor**, such as 1.2 (mostly sitting), 1.375 (lightly active), 1.55 (moderately active) or 1.725 (very active).\n\nReal-world example: a 17-year-old male, 70 kg and 176 cm: 700 + 1,100 − 85 + 5 = 1,720 kcal. Moderately active: 1,720 × 1.55 = 2,666 kcal. These are estimates, not exact needs.",
  gen(r, level) {
    const bmr = (sex, W, H, A) => 10 * W + 6.25 * H - 5 * A + (sex === "male" ? 5 : -161);
    const person = (sex) => ({ sex, W: r.int(48, 90), H: 4 * r.int(39, 48), A: r.int(16, 40) });
    const fm = "Use BMR = 10 × kg + 6.25 × cm − 5 × age + s (s = +5 male, −161 female).";
    if (level <= 2) {
      const P = person(level === 1 ? "male" : "female"), v = bmr(P.sex, P.W, P.H, P.A);
      return NP(`Estimate the BMR of a ${P.A}-year-old ${P.sex} who is ${P.W} kg and ${P.H} cm tall. ${fm}`, v,
        ["Work out each term separately.", `For a ${P.sex}, s = ${P.sex === "male" ? "+5" : "−161"}.`],
        [`10 × ${P.W} = ${10 * P.W}`, `6.25 × ${P.H} = ${fmt(6.25 * P.H)}`, `5 × ${P.A} = ${5 * P.A}`, `${10 * P.W} + ${fmt(6.25 * P.H)} − ${5 * P.A} ${P.sex === "male" ? "+ 5" : "− 161"} = ${comma(v)}`, `**Answer:** ${comma(v)} kcal/day`],
        { kind: "bmr", ...P }, { unit: "kcal/day" });
    }
    if (level === 3) {
      const [B, [lab, f]] = retry(() => [r.int(1300, 2000), r.pick(AF)], ([b, [, f]]) => !nearHalf(b * f));
      const v = rd(B * f);
      return NP(`A person's BMR is ${comma(B)} kcal/day and they are ${lab} (activity factor ${f}). Estimate their TDEE to the nearest kcal.`, v,
        ["TDEE = BMR × activity factor.", `${comma(B)} × ${f} = ?`], [`${comma(B)} × ${f} = ${fmt(B * f, 3)}`, `**Answer:** about ${comma(v)} kcal/day`], { kind: "tdee", B, f }, { unit: "kcal/day", tol: 1e-6 });
    }
    if (level === 4) {
      const [P, [lab, f]] = retry(() => [person(r.pick(["male", "female"])), r.pick(AF)], ([P, [, f]]) => !nearHalf(bmr(P.sex, P.W, P.H, P.A) * f));
      const B = bmr(P.sex, P.W, P.H, P.A), v = rd(B * f);
      return NP(`A ${P.A}-year-old ${P.sex}, ${P.W} kg and ${P.H} cm, is ${lab} (factor ${f}). Estimate the TDEE to the nearest kcal. ${fm}`, v,
        ["First find the BMR.", "Then multiply by the activity factor."], [`BMR = ${10 * P.W} + ${fmt(6.25 * P.H)} − ${5 * P.A} ${P.sex === "male" ? "+ 5" : "− 161"} = ${comma(B)}`, `${comma(B)} × ${f} ≈ ${fmt(B * f, 3)}`, `**Answer:** about ${comma(v)} kcal/day`],
        { kind: "full", ...P, f }, { unit: "kcal/day", tol: 1e-6 });
    }
    const [B, i, j] = retry(() => { const [x, y] = r.sample([0, 1, 2, 3], 2).sort(); return [r.int(1300, 2000), x, y]; }, ([b, x, y]) => !nearHalf(b * (AF[y][1] - AF[x][1])));
    const v = rd(B * (AF[j][1] - AF[i][1]));
    return NP(`A person with a BMR of ${comma(B)} kcal/day goes from ${AF[i][0]} (factor ${AF[i][1]}) to ${AF[j][0]} (factor ${AF[j][1]}). About how many more kcal per day do they use? Round to the nearest kcal.`, v,
      ["Find the difference between the factors.", "Multiply it by the BMR."], [`${AF[j][1]} − ${AF[i][1]} = ${fmt(AF[j][1] - AF[i][1], 3)}`, `${comma(B)} × ${fmt(AF[j][1] - AF[i][1], 3)} ≈ ${fmt(B * (AF[j][1] - AF[i][1]), 3)}`, `**Answer:** about ${comma(v)} kcal/day`],
      { kind: "diff", B, f1: AF[i][1], f2: AF[j][1] }, { unit: "kcal/day", tol: 1e-6 });
  },
};

/* ============================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, gen, params, ...extra });
const B = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "hl.mc2", { bank }, extra);
const C = (id, name, grade, category, topic, set, extra) => S(id, name, grade, category, topic, "hl.classify2", { set }, extra);
const O = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "hl.order2", { bank }, extra);
const V = (id, grade, from, to) => S(id, "Health & PE vocabulary", grade, "choices", "Vocabulary", "hl.vocab", { from, to }, { keywords: ["vocabulary", "words", "glossary"] });

export const SKILLS = [
  /* ---- Pre-K ---- */
  V("hl-pk-vocab", "prek", "prek", "prek"),
  S("hl-pk-count-food", "Count the healthy things", "prek", "nutrition", "Counting", "hl.count", { mode: "count" }, { keywords: ["count", "apples"] }),
  B("hl-pk-body-parts", "What does this body part do?", "prek", "body", "Body & senses", "body_parts_young", { keywords: ["eyes", "ears", "hands"] }),
  B("hl-pk-sleep", "Bedtime and sleep", "prek", "body", "Sleep", "sleep_young", { keywords: ["bedtime", "pyjamas"] }),
  B("hl-pk-helpers", "Community health helpers", "prek", "safety", "Community helpers", "helpers_young", { keywords: ["doctor", "dentist", "firefighter"] }),
  C("hl-pk-weather-wear", "Dress for the weather", "prek", "body", "Everyday health", "weather_wear", { keywords: ["clothes", "weather"] }),
  C("hl-pk-safe-play", "OK to play with, or grown-ups only?", "prek", "safety", "Everyday safety", "safe_play", { keywords: ["safe", "dangerous"] }),
  O("hl-pk-routines", "Steps for everyday routines", "prek", "body", "Hygiene routines", "routines_young", { keywords: ["brush teeth", "routine"] }),

  /* ---- Kindergarten ---- */
  V("hl-k-vocab", "k", "prek", "k"),
  S("hl-k-add-healthy", "Add and take away: healthy snacks and play", "k", "nutrition", "Counting", "hl.count", { mode: "add" }, { keywords: ["add", "take away"] }),
  S("hl-k-brushing-minutes", "Brushing time: count by 2s", "k", "body", "Dental care", "hl.minutes", { mode: "brush" }, { keywords: ["brush", "minutes"] }),
  B("hl-k-sun-safety", "Sun safety", "k", "safety", "Sun safety", "sun_safety", { keywords: ["sunscreen", "hat", "shade"] }),
  B("hl-k-allergies", "Helping friends with allergies", "k", "body", "Allergies", "allergies_young", { keywords: ["allergy", "peanuts"] }),
  B("hl-k-sports-balls", "Which sport is it?", "k", "sports", "Sports & equipment", "sports_balls", { keywords: ["soccer", "basketball", "baseball"] }),
  C("hl-k-germ-habits", "Stop germs or spread germs?", "k", "body", "Germs & handwashing", "germ_spread", { keywords: ["germs", "sneeze"] }),
  C("hl-k-habits", "Healthy habits", "k", "choices", "Healthy habits", "habits_k", { keywords: ["habits", "healthy"] }),

  /* ---- Grade 1 ---- */
  V("hl-1-vocab", "1", "k", "1"),
  S("hl-1-reps", "Add up the exercise reps", "1", "fitness", "Active play", "hl.reps", { mode: "add" }, { keywords: ["jumping jacks", "add"] }),
  S("hl-1-active-play", "Active play minutes", "1", "fitness", "Physical activity", "hl.minutes", { mode: "play" }, { keywords: ["60 minutes", "play"] }),
  B("hl-1-organs", "Organs and their jobs", "1", "body", "Body systems", "organs_young", { keywords: ["heart", "lungs", "brain"] }),
  B("hl-1-bike", "Bike safety", "1", "safety", "Bike safety", "bike_safety", { keywords: ["helmet", "brakes"] }),
  B("hl-1-friendship", "Being a good friend", "1", "mind", "Friendship", "friendship", { keywords: ["friends", "turns", "sorry"] }),
  C("hl-1-food-sources", "Food from plants or animals", "1", "nutrition", "Where food comes from", "food_sources", { keywords: ["plants", "animals", "farm"] }),
  O("hl-1-hygiene-steps", "Hygiene steps in order", "1", "body", "Hygiene routines", "hygiene_steps", { keywords: ["bandage", "shower"] }),

  /* ---- Grade 2 ---- */
  V("hl-2-vocab", "2", "1", "2"),
  S("hl-2-step-goals", "Step counts and goals", "2", "fitness", "Physical activity", "hl.steps", { mode: "goal" }, { keywords: ["steps", "pedometer"] }),
  S("hl-2-sets", "Sets and reps (repeated addition)", "2", "fitness", "Exercise", "hl.reps", { mode: "sets" }, { keywords: ["sets", "reps"] }),
  B("hl-2-senses", "How the senses work", "2", "body", "Body & senses", "senses_2", { keywords: ["pupil", "taste buds"] }),
  B("hl-2-dental", "Teeth: plaque, cavities and fluoride", "2", "body", "Dental care", "dental_2", { keywords: ["plaque", "floss", "fluoride"] }),
  B("hl-2-bones-muscles", "Bones, joints and muscles", "2", "body", "Body systems", "bones_muscles", { keywords: ["skeleton", "joints"] }),
  C("hl-2-sports-gear", "Sports equipment", "2", "sports", "Sports & equipment", "sports_gear", { keywords: ["equipment", "gear"] }),
  C("hl-2-plant-parts", "Vegetables: which plant part?", "2", "nutrition", "Fruits & vegetables", "plant_parts", { keywords: ["roots", "leaves", "stems"] }),

  /* ---- Grade 3 ---- */
  V("hl-3-vocab", "3", "2", "3"),
  S("hl-3-sets-multiply", "Sets × reps", "3", "fitness", "Exercise", "hl.reps", { mode: "mult" }, { keywords: ["multiply", "sets"] }),
  S("hl-3-laps", "Laps, lengths and distance", "3", "sports", "Track & swimming", "hl.track", {}, { keywords: ["laps", "track", "pool"] }),
  B("hl-3-swim-strokes", "Swimming strokes", "3", "sports", "Swimming", "swim_strokes", { keywords: ["freestyle", "backstroke", "butterfly"] }),
  B("hl-3-sleep-science", "Why we need sleep", "3", "body", "Sleep", "sleep_3", { keywords: ["sleep", "bedtime"] }),
  B("hl-3-immune", "The immune system and vaccines", "3", "body", "Disease prevention", "immune_3", { keywords: ["white blood cells", "vaccines"] }),
  B("hl-3-empathy", "Empathy and listening", "3", "mind", "Empathy", "empathy_3", { keywords: ["empathy", "feelings"] }),
  C("hl-3-contagious", "Contagious or not?", "3", "body", "Disease prevention", "contagious", { keywords: ["contagious", "germs"] }),

  /* ---- Grade 4 ---- */
  V("hl-4-vocab", "4", "3", "4"),
  S("hl-4-sugar-tsp", "Sugar: grams to teaspoons", "4", "nutrition", "Nutrition labels", "hl.sugar", {}, { keywords: ["sugar", "teaspoons", "label"] }),
  S("hl-4-reaction", "Reaction-time averages", "4", "fitness", "Fitness testing", "hl.react", {}, { keywords: ["reaction time", "average"] }),
  B("hl-4-soccer", "Soccer rules", "4", "sports", "Sports rules", "soccer", { keywords: ["throw-in", "corner kick", "goalkeeper"] }),
  B("hl-4-fire-plan", "Home fire escape plans", "4", "safety", "Fire safety", "fire_home", { keywords: ["smoke alarm", "escape plan"] }),
  C("hl-4-organ-systems", "Organs and body systems", "4", "body", "Body systems", "organ_systems", { keywords: ["circulatory", "respiratory", "digestive"] }),
  C("hl-4-drinks", "Drinks with added sugar", "4", "nutrition", "Healthy drinks", "drinks", { keywords: ["soda", "water", "added sugar"] }),
  O("hl-4-rescue-helmet", "Water rescue and helmet fitting steps", "4", "safety", "Water & bike safety", "rescue_steps", { keywords: ["reach throw don't go", "helmet"] }),

  /* ---- Grade 5 ---- */
  V("hl-5-vocab", "5", "4", "5"),
  S("hl-5-stride", "Steps, stride and distance", "5", "fitness", "Physical activity", "hl.steps", { mode: "dist" }, { keywords: ["stride", "km"] }),
  S("hl-5-hydration", "Hydration in millilitres", "5", "nutrition", "Hydration", "hl.hydrate", {}, { keywords: ["water", "mL", "percent"] }),
  B("hl-5-basketball", "Basketball rules", "5", "sports", "Sports rules", "basketball", { keywords: ["travelling", "double dribble"] }),
  B("hl-5-peer-pressure", "Peer pressure and refusal skills", "5", "choices", "Refusal skills", "peer_pressure", { keywords: ["peer pressure", "say no"] }),
  B("hl-5-disease-prevention", "Germs, antibiotics and vaccines", "5", "body", "Disease prevention", "disease_prev", { keywords: ["bacteria", "viruses", "antibiotics"] }),
  C("hl-5-macros", "Carbohydrate, protein or fat?", "5", "nutrition", "Nutrients", "macros", { keywords: ["macronutrients"] }),
  O("hl-5-body-paths", "Pathways of food and air", "5", "body", "Body systems", "body_paths", { keywords: ["digestion", "breathing"] }),

  /* ---- Grade 6 ---- */
  V("hl-6-vocab", "6", "5", "6"),
  S("hl-6-pace", "Speed and pace", "6", "fitness", "Running & cycling", "hl.pace", {}, { keywords: ["pace", "km/h"] }),
  S("hl-6-fitness-progress", "Fitness test improvement", "6", "fitness", "Fitness testing", "hl.fit", {}, { keywords: ["improvement", "percent"] }),
  B("hl-6-volleyball", "Volleyball rules", "6", "sports", "Sports rules", "volleyball", { keywords: ["rally scoring", "rotation"] }),
  B("hl-6-food-safety", "Food safety: clean, separate, cook, chill", "6", "safety", "Food safety", "food_safety", { keywords: ["cross-contamination", "danger zone"] }),
  B("hl-6-puberty", "Puberty and hormones", "6", "body", "Growth & development", "puberty", { keywords: ["puberty", "hormones"] }),
  C("hl-6-fitness-tests", "What does each fitness test measure?", "6", "fitness", "Fitness components", "fitness_tests", { keywords: ["PACER", "sit-and-reach"] }),
  O("hl-6-conflict", "Conflict-resolution steps", "6", "mind", "Conflict resolution", "conflict", { keywords: ["conflict", "apology"] }),

  /* ---- Grade 7 ---- */
  V("hl-7-vocab", "7", "6", "7"),
  S("hl-7-food-temp", "The danger zone and the 2-hour rule", "7", "safety", "Food safety", "hl.foodtemp", {}, { keywords: ["temperature", "danger zone"] }),
  S("hl-7-sports-stats", "Points per game and percentages", "7", "sports", "Sports statistics", "hl.stats", { mode: "basic" }, { keywords: ["average", "percentage"] }),
  B("hl-7-baseball", "Baseball and softball rules", "7", "sports", "Sports rules", "baseball", { keywords: ["strikes", "innings"] }),
  B("hl-7-stress-body", "Stress and the body", "7", "mind", "Stress", "stress_body", { keywords: ["adrenaline", "fight-or-flight"] }),
  B("hl-7-online-safety", "Online safety and cyberbullying", "7", "choices", "Digital wellness", "online_safety", { keywords: ["phishing", "privacy"] }),
  C("hl-7-stretch-types", "Dynamic or static stretch?", "7", "fitness", "Warm-up & cool-down", "stretch_types", { keywords: ["stretching"] }),
  O("hl-7-refusal", "Refusal skill steps", "7", "choices", "Refusal skills", "refusal", { keywords: ["refusal", "say no"] }),

  /* ---- Grade 8 ---- */
  V("hl-8-vocab", "8", "7", "8"),
  S("hl-8-mets", "Calories burned with METs", "8", "fitness", "Energy balance", "hl.met", { mode: "basic" }, { keywords: ["MET", "calories"] }),
  S("hl-8-bedtime", "Plan a bedtime", "8", "body", "Sleep", "hl.bedtime", {}, { keywords: ["bedtime", "sleep"] }),
  B("hl-8-track-field", "Track and field events", "8", "sports", "Track & field", "track_field", { keywords: ["relay", "javelin", "decathlon"] }),
  B("hl-8-media", "Media literacy and advertising", "8", "choices", "Consumer health", "media_lit", { keywords: ["advertising", "bandwagon"] }),
  B("hl-8-injury-prevention", "Sports injury prevention and concussions", "8", "safety", "Injury prevention", "injury_prev", { keywords: ["concussion", "overuse"] }),
  C("hl-8-micronutrients", "Vitamin or mineral?", "8", "nutrition", "Nutrients", "micronutrients", { keywords: ["vitamins", "minerals"] }),
  O("hl-8-circulation", "Blood flow through the heart", "8", "body", "Body systems", "circulation", { keywords: ["heart", "atrium", "ventricle"] }),

  /* ---- Grade 9 ---- */
  V("hl-9-vocab", "9", "8", "9"),
  S("hl-9-met-solve", "Solving MET problems", "9", "fitness", "Energy balance", "hl.met", { mode: "solve" }, { keywords: ["MET", "rearrange"] }),
  S("hl-9-per100", "Compare foods per 100 g", "9", "nutrition", "Nutrition labels", "hl.per100", {}, { keywords: ["per 100 g", "sodium", "sugar"] }),
  B("hl-9-cardio-resp", "Heart and lung physiology", "9", "body", "Body systems", "cardio_resp", { keywords: ["alveoli", "cardiac output"] }),
  B("hl-9-teen-sleep", "Teen sleep science", "9", "body", "Sleep", "sleep_teen", { keywords: ["circadian rhythm", "melatonin"] }),
  B("hl-9-consumer", "Consumer health and quackery", "9", "choices", "Consumer health", "consumer_health", { keywords: ["quackery", "generic"] }),
  C("hl-9-fitt", "Sort it by FITT", "9", "fitness", "Training", "fitt", { keywords: ["FITT", "frequency", "intensity"] }),
  O("hl-9-fitness-plan", "Building a fitness plan", "9", "fitness", "Goal setting", "fitness_plan", { keywords: ["plan", "SMART"] }),

  /* ---- Grade 10 ---- */
  V("hl-10-vocab", "10", "9", "10"),
  S("hl-10-advanced-stats", "Advanced sports statistics", "10", "sports", "Sports statistics", "hl.stats", { mode: "adv" }, { keywords: ["on-base percentage", "slugging"] }),
  S("hl-10-one-rep-max", "Estimating one-rep max", "10", "fitness", "Strength training", "hl.rm", {}, { keywords: ["1RM", "Epley"] }),
  B("hl-10-endo-nervous", "Nervous and endocrine systems", "10", "body", "Body systems", "endo_nervous", { keywords: ["neuron", "insulin"] }),
  B("hl-10-env-first-aid", "Heat, cold and allergic emergencies", "10", "safety", "First aid", "env_first_aid", { keywords: ["heat stroke", "anaphylaxis"] }),
  B("hl-10-careers", "Health careers", "10", "choices", "Health careers", "careers", { keywords: ["careers", "physical therapist"] }),
  C("hl-10-drug-classes", "Stimulants, depressants and hallucinogens", "10", "choices", "Substance awareness", "drug_classes", { keywords: ["stimulant", "depressant"] }),
  O("hl-10-nerve-paths", "Nerve signal pathways", "10", "body", "Body systems", "nerve_paths", { keywords: ["reflex arc"] }),

  /* ---- Grade 11 ---- */
  V("hl-11-vocab", "11", "10", "11"),
  S("hl-11-macro-grams", "Calories to macronutrient grams", "11", "nutrition", "Nutrition planning", "hl.macro", {}, { keywords: ["grams", "kcal"] }),
  S("hl-11-vo2-mets", "Oxygen uptake and METs", "11", "fitness", "Exercise science", "hl.vo2", { mode: "met" }, { keywords: ["VO2", "METs"] }),
  B("hl-11-env-health", "Environmental health", "11", "safety", "Environmental health", "env_health", { keywords: ["carbon monoxide", "radon"] }),
  B("hl-11-nutrition-adv", "Fats, fibre and proteins", "11", "nutrition", "Nutrition science", "nutrition_adv", { keywords: ["omega-3", "fibre"] }),
  B("hl-11-strategy", "Team sports tactics", "11", "sports", "Strategy", "sports_strategy", { keywords: ["zone defence", "pick and roll"] }),
  C("hl-11-disease-types", "Infectious, chronic or genetic?", "11", "choices", "Community health", "disease_types", { keywords: ["infectious", "chronic"] }),
  O("hl-11-stages", "Stages of change and healing", "11", "mind", "Behaviour change", "stages", { keywords: ["stages of change"] }),

  /* ---- Grade 12 ---- */
  V("hl-12-vocab", "12", "11", "12"),
  S("hl-12-outbreak", "Outbreak attack rates", "12", "choices", "Epidemiology", "hl.epi2", { mode: "outbreak" }, { keywords: ["attack rate", "outbreak"] }),
  S("hl-12-bmr-tdee", "BMR and daily energy needs", "12", "nutrition", "Energy balance", "hl.bmr", {}, { keywords: ["BMR", "TDEE"] }),
  B("hl-12-sports-nutrition", "Sports nutrition", "12", "nutrition", "Sports nutrition", "sports_nutrition", { keywords: ["glycogen", "electrolytes"] }),
  B("hl-12-global-health", "Global health", "12", "choices", "Global health", "global_health", { keywords: ["WHO", "malaria"] }),
  C("hl-12-injury-type", "Acute or overuse injury?", "12", "safety", "Injury prevention", "injury_type", { keywords: ["acute", "overuse"] }),
  C("hl-12-comm-styles", "Passive, aggressive or assertive?", "12", "mind", "Communication", "comm_styles", { keywords: ["assertive", "communication"] }),
  O("hl-12-survival-chain", "Chain of survival and AED steps", "12", "safety", "First aid", "survival_chain", { keywords: ["CPR", "AED"] }),

  /* ---- College ---- */
  V("hl-c-vocab", "college", "12", "college"),
  S("hl-c-screening", "Sensitivity, specificity and predictive value", "college", "choices", "Epidemiology", "hl.epi2", { mode: "screen" }, { keywords: ["sensitivity", "PPV"] }),
  S("hl-c-nnt", "ARR, RRR and number needed to treat", "college", "choices", "Epidemiology", "hl.epi2", { mode: "nnt" }, { keywords: ["NNT", "risk reduction"] }),
  S("hl-c-vo2-kcal", "Energy from oxygen uptake", "college", "fitness", "Exercise physiology", "hl.vo2", { mode: "kcal" }, { keywords: ["VO2", "kcal"] }),
  B("hl-c-behaviour-models", "Health behaviour models", "college", "mind", "Health behaviour", "models", { keywords: ["Health Belief Model", "self-efficacy"] }),
  B("hl-c-anatomy", "Anatomy and physiology basics", "college", "body", "Anatomy & physiology", "anatomy", { keywords: ["homeostasis", "sarcomere"] }),
  B("hl-c-nutrition-sci", "Nutrition science", "college", "nutrition", "Nutrition science", "nutrition_sci", { keywords: ["deficiency", "metabolism"] }),
  C("hl-c-study-designs", "Epidemiological study designs", "college", "choices", "Epidemiology", "study_designs", { keywords: ["cohort", "case-control", "RCT"] }),
];

export const GENERATORS = G;
