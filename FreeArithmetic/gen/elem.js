// FreeArithmetic content module: grades 3, 4 and 5 ("elem").
// Generator prefix "el.", skill ids "g3-", "g4-", "g5-". Pure: no DOM.
// Conventions used throughout this file:
//   - "divide with remainder" answers are { kind: "list", items: [quotient, remainder] }
//     with prompt "quotient, remainder" and display "q R r".
//   - classify / name questions are multiple choice; ordering questions are "list".
//   - every problem carries `data` with the raw numbers so tests can recompute the answer.
import {
  gcd, lcm, divisors, isPrime, frac, fAdd, fSub, fMul, fDiv, fCmp, fTex, fMixedTex,
  texFrac, fmt, roundTo, commas, words, money,
} from "../engine/num.js";

/* ------------------------------------------------------------------ helpers */

const m = (s) => `$${s}$`;
const T = "\\times";
const DV = "\\div";
const BL = "\\blank";
const L = (level, arr) => arr[Math.min(arr.length, Math.max(1, level | 0)) - 1];
const NAMES = ["Ava", "Ben", "Chloe", "Dev", "Elena", "Farid", "Grace", "Hiro", "Isla", "Jamal", "Kira", "Leo",
  "Mina", "Nate", "Olu", "Priya", "Quinn", "Rosa", "Sami", "Tess", "Umar", "Vera", "Wes", "Xin", "Yara", "Zane",
  "Amara", "Bodhi", "Carmen", "Diego", "Esme", "Felix", "Gia", "Ines", "Joon", "Lena", "Malik", "Noor"];
const who = (r) => r.pick(NAMES);
const pair = (r) => r.sample(NAMES, 2);
const num = (value, extra) => ({ kind: "num", value, ...extra });
const fa = (f, extra) => { const g = frac(f); return { kind: "frac", n: g.n, d: g.d, ...extra }; };
const cmpSym = (a, b) => (a < b ? "<" : a > b ? ">" : "=");
const C = (n) => commas(n); // 12345 -> "12,345"
const dollars = (cents) => money(cents / 100).replace("$", "\\$"); // text-safe money
const ft = (n, d) => texFrac(n, d);
const mixT = (w, n, d) => (n === 0 ? `${w}` : w === 0 ? texFrac(n, d) : `${w}${texFrac(n, d)}`);

// Multiple choice: correct + distinct distractors (max `k` options total), shuffled.
function mc(r, correct, wrongs, k = 4) {
  const opts = [correct];
  for (const w of wrongs) {
    if (opts.length >= k) break;
    if (w != null && w !== "" && !opts.includes(w)) opts.push(w);
  }
  r.shuffle(opts);
  return { choices: opts, a: { kind: "choice", index: opts.indexOf(correct) } };
}

// Random integer with exactly `d` digits (leading digit within [lo, hi]).
function digitsNum(r, d, lo = 1, hi = 9) {
  let n = r.int(lo, hi);
  for (let i = 1; i < d; i++) n = n * 10 + r.int(0, 9);
  return n;
}
const digitsOf = (n) => String(n).split("").map(Number);

const PLACES = ["ones", "tens", "hundreds", "thousands", "ten-thousands", "hundred-thousands", "millions"];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Column addition narrative.
function columnAddSteps(nums) {
  const len = Math.max(...nums.map((n) => String(n).length));
  const out = [`Line the numbers up by place value: ${m(nums.map(C).join(" + "))}.`];
  let carry = 0;
  for (let i = 0; i < len; i++) {
    const ds = nums.map((n) => Math.floor(n / 10 ** i) % 10);
    const s = ds.reduce((a, b) => a + b, 0) + carry;
    const parts = ds.join(" + ") + (carry ? ` + ${carry}` : "");
    const nc = Math.floor(s / 10);
    out.push(`${cap(PLACES[i])}: ${m(`${parts} = ${s}`)}` +
      (nc && i < len - 1 ? `. Write ${s % 10} and carry ${nc} to the ${PLACES[i + 1]}.` : nc ? `. Write ${s}.` : "."));
    carry = i < len - 1 ? nc : 0;
  }
  return out;
}
// Column subtraction narrative (standard borrowing).
function columnSubSteps(a, b) {
  const len = String(a).length;
  const out = [`Line the numbers up by place value: ${m(`${C(a)} - ${C(b)}`)}.`];
  let borrow = 0;
  for (let i = 0; i < len; i++) {
    const da = Math.floor(a / 10 ** i) % 10, db = Math.floor(b / 10 ** i) % 10;
    const top = da - borrow;
    const name = cap(PLACES[i]);
    const lent = borrow ? `after lending 1 the top digit is ${top}; ` : "";
    if (top < db) {
      out.push(`${name}: ${lent}${top} is less than ${db}, so regroup 1 from the next place: ${m(`${top + 10} - ${db} = ${top + 10 - db}`)}.`);
      borrow = 1;
    } else {
      if (i < len - 1 || db || borrow) out.push(`${name}: ${lent}${m(`${top} - ${db} = ${top - db}`)}.`);
      borrow = 0;
    }
  }
  return out;
}

/* ============================================================ OPERATIONS */

const FACT_TIPS = {
  0: "Any number of groups of zero (or zero groups of anything) is zero.",
  1: "One group of a number is just that number.",
  2: "Multiplying by 2 is doubling: add the number to itself.",
  3: "Times 3 = double the number, then add one more group of it.",
  4: "Times 4 = double, then double again.",
  5: "Fives always end in 0 or 5. They are half of the tens fact: 5 × 8 is half of 80.",
  6: "Times 6 = times 5, plus one more group. 6 × 7 = 35 + 7.",
  7: "Times 7 = times 5 plus times 2. 7 × 8 = 40 + 16.",
  8: "Times 8 = double three times. 8 × 6: 12, 24, 48.",
  9: "Times 9 = times 10 minus one group. 9 × 7 = 70 − 7. The digits of the answer add to 9.",
  10: "Times 10: the digits shift one place left and a 0 fills the ones place.",
  11: "Times 11 = times 10 plus one more group. 11 × 8 = 80 + 8.",
  12: "Times 12 = times 10 plus times 2. 12 × 7 = 70 + 14.",
};

function skipCount(f, n) {
  if (n <= 0 || f <= 0) return "";
  const seq = [];
  for (let i = 1; i <= n; i++) seq.push(f * i);
  return `Count by ${f}s, ${n} times: ${seq.join(", ")}.`;
}

const G1 = {
  "el.multFact": {
    lesson: (p) => {
      const f = p && p.factors && p.factors.length === 1 ? p.factors[0] : null;
      const tip = f != null ? FACT_TIPS[f] : "Learn the facts you find easy first (0, 1, 2, 5, 10), then build the harder ones from them.";
      return [
        "Multiplication counts equal groups quickly. $4 \\times 6$ means 4 groups of 6, which is $6 + 6 + 6 + 6 = 24$.",
        "Order does not matter: $4 \\times 6$ and $6 \\times 4$ are both 24. So every fact you know is really two facts.",
        `**Strategy:** ${tip}`,
        "A missing-factor question like $6 \\times \\blank = 42$ asks: how many sixes make 42? Skip-count by 6 until you reach 42.",
      ].join("\n\n");
    },
    gen(r, level, p = {}) {
      const fs = p.factors || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      const f = r.pick(fs);
      const [lo, hi] = L(level, [[0, 5], [0, 10], [1, 12], [2, 12], [4, 12]]);
      const o = r.int(lo, hi);
      const swap = level >= 2 && r.chance();
      const missing = level >= 4 && f !== 0 && r.chance(level === 4 ? 0.4 : 0.6);
      const prod = f * o;
      const A = swap ? o : f, B = swap ? f : o;
      let q, ans;
      if (!missing) { q = m(`${A} ${T} ${B} = ${BL}`); ans = prod; }
      else { q = swap ? m(`${BL} ${T} ${f} = ${prod}`) : m(`${f} ${T} ${BL} = ${prod}`); ans = o; }
      const hints = missing
        ? [`Ask yourself: how many groups of ${f} make ${prod}?`, skipCount(f, o) || `Any number times ${f} that gives 0 must be 0.`]
        : [FACT_TIPS[f], skipCount(f, Math.min(o, 12)) || "Zero groups make zero."];
      const steps = missing
        ? [`We need ${m(`${f} ${T} ? = ${prod}`)}.`, skipCount(f, o) || `${m(`${f} ${T} 0 = 0`)}.`, `So the missing factor is **${o}**.`]
        : [FACT_TIPS[f], `${m(`${A} ${T} ${B} = ${prod}`)}.`];
      return {
        q: (missing ? "Find the missing factor.\n\n" : "") + q,
        a: num(ans), hints: hints.filter(Boolean), steps,
        visual: level <= 2 && f > 0 && o > 0 && f <= 10 && o <= 10 ? { type: "array", rows: A, cols: B } : undefined,
        data: { f, o, swap, missing, prod },
      };
    },
  },

  "el.divFact": {
    lesson: [
      "Division splits a total into equal groups. $24 \\div 6$ asks: if 24 is shared into groups of 6 (or into 6 equal groups), how many is that?",
      "Every division fact hides a multiplication fact. To find $56 \\div 8$, think $8 \\times \\blank = 56$. Since $8 \\times 7 = 56$, the answer is 7.",
      "Facts come in families: $7 \\times 8 = 56$, $8 \\times 7 = 56$, $56 \\div 8 = 7$ and $56 \\div 7 = 8$.",
      "Dividing by 1 leaves a number unchanged, and any number divided by itself is 1. You can never divide by 0.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const ds = p.divisors || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      const d = r.pick(ds);
      const [lo, hi] = L(level, [[1, 5], [1, 10], [1, 12], [2, 12], [4, 12]]);
      const qq = r.int(lo, hi);
      const D = d * qq;
      const form = level >= 4 && r.chance(level === 4 ? 0.4 : 0.6) ? r.pick(["dividend", "divisor"]) : "quotient";
      let q, ans;
      if (form === "quotient") { q = m(`${D} ${DV} ${d} = ${BL}`); ans = qq; }
      else if (form === "dividend") { q = m(`${BL} ${DV} ${d} = ${qq}`); ans = D; }
      else { q = m(`${D} ${DV} ${BL} = ${qq}`); ans = d; }
      const hints = form === "quotient"
        ? [`Turn it into multiplication: ${m(`${d} ${T} ${BL} = ${D}`)}.`, skipCount(d, qq) || `${D} shared into groups of ${d}.`]
        : form === "dividend"
          ? ["The number being divided is the total.", `Total = groups × group size: ${m(`${qq} ${T} ${d}`)}.`]
          : [`What number goes into ${D} exactly ${qq} times?`, `Think ${m(`${qq} ${T} ${BL} = ${D}`)}.`];
      const steps = form === "quotient"
        ? [`${m(`${d} ${T} ${qq} = ${D}`)}, so ${m(`${D} ${DV} ${d} = ${qq}`)}.`]
        : form === "dividend"
          ? [`${m(`${qq} ${T} ${d} = ${D}`)}.`, `So ${m(`${D} ${DV} ${d} = ${qq}`)} and the missing number is **${D}**.`]
          : [`${m(`${qq} ${T} ${d} = ${D}`)}.`, `So ${m(`${D} ${DV} ${d} = ${qq}`)} and the missing divisor is **${d}**.`];
      return {
        q: (form === "quotient" ? "" : "Find the missing number.\n\n") + q,
        a: num(ans), hints, steps, data: { dividend: D, divisor: d, quotient: qq, form },
      };
    },
  },

  "el.properties": {
    lesson: [
      "**Commutative property:** you can swap the order of the factors. $3 \\times 8 = 8 \\times 3$.",
      "**Associative property:** with three factors, you may group any two first. $(2 \\times 5) \\times 7 = 2 \\times (5 \\times 7)$. Pick the grouping that is easiest, like making a 10.",
      "**Distributive property:** split a factor into a sum and multiply each part. $6 \\times 14 = 6 \\times 10 + 6 \\times 4 = 60 + 24 = 84$.",
      "**Identity property:** a number times 1 is itself. **Zero property:** a number times 0 is 0.",
    ].join("\n\n"),
    gen(r, level) {
      const names = ["Commutative", "Associative", "Distributive", "Identity", "Zero"];
      const type = L(level, [
        () => r.pick(["comm", "ident", "zero"]),
        () => r.pick(["comm", "assoc"]),
        () => r.pick(["assoc", "dist"]),
        () => "name",
        () => r.pick(["dist", "name"]),
      ])();
      const big = level >= 4;
      if (type === "name") {
        const kinds = ["comm", "assoc", "dist", "ident", "zero"];
        const kind = r.pick(kinds);
        const a = r.int(2, 9), b = r.int(2, 9), c = r.int(2, 9), n = r.int(10, 60);
        const ex = {
          comm: `${a} ${T} ${b + 3} = ${b + 3} ${T} ${a}`,
          assoc: `(${a} ${T} ${b}) ${T} ${c} = ${a} ${T} (${b} ${T} ${c})`,
          dist: `${a} ${T} (${b} + ${c}) = ${a} ${T} ${b} + ${a} ${T} ${c}`,
          ident: `${n} ${T} 1 = ${n}`,
          zero: `${n} ${T} 0 = 0`,
        }[kind];
        const idx = kinds.indexOf(kind);
        const ch = mc(r, names[idx], r.shuffle(names.filter((x, i) => i !== idx)), 4);
        return {
          q: `Which property of multiplication does this show?\n\n${m(ex)}`,
          ...ch,
          hints: ["Did the order change, the grouping change, or was a factor split into a sum?", "Swapped order: commutative. Moved brackets: associative. Split into parts: distributive. Times 1: identity. Times 0: zero."],
          steps: [`${m(ex)}`, `This is the **${names[idx]} property**.`],
          data: { type: "name", kind },
        };
      }
      if (type === "comm") {
        const a = r.int(2, big ? 25 : 12), b = r.int(2, 12);
        return {
          q: `Fill in the blank.\n\n${m(`${a} ${T} ${b} = ${b} ${T} ${BL}`)}`, a: num(a),
          hints: ["Swapping the order of factors does not change the product.", `The same two factors must appear on both sides: ${a} and ${b}.`],
          steps: [`By the commutative property, ${m(`${a} ${T} ${b} = ${b} ${T} ${a}`)}.`, `The blank is **${a}**.`],
          data: { type, a, b },
        };
      }
      if (type === "ident" || type === "zero") {
        const n = r.int(2, 99);
        const zero = type === "zero";
        return {
          q: `Fill in the blank.\n\n${zero ? m(`${n} ${T} 0 = ${BL}`) : m(`${BL} ${T} 1 = ${n}`)}`,
          a: num(zero ? 0 : n),
          hints: [zero ? "What do you get from any number of groups of nothing?" : "One group of a number is the number itself."],
          steps: [zero ? `${m(`${n} ${T} 0 = 0`)} (zero property).` : `${m(`${n} ${T} 1 = ${n}`)} (identity property).`, `The blank is **${zero ? 0 : n}**.`],
          data: { type, n },
        };
      }
      if (type === "assoc") {
        const a = r.int(2, 9), b = r.int(2, big ? 12 : 9), c = r.int(2, 9);
        return {
          q: `Fill in the blank.\n\n${m(`(${a} ${T} ${b}) ${T} ${c} = ${a} ${T} (${BL} ${T} ${c})`)}`, a: num(b),
          hints: ["Changing the grouping does not change the product.", "The same three factors must appear in the same order on both sides."],
          steps: [`Both sides multiply ${a}, ${b} and ${c}: ${m(`${a * b * c}`)}.`, `The blank is **${b}**.`],
          data: { type, a, b, c },
        };
      }
      // distributive: a x (b + c) written as a x N = a x b + a x [c]
      const a = r.int(3, 9);
      const b = big ? r.pick([10, 20, 30, 40]) : 10;
      const c = r.int(1, 9);
      const N = b + c;
      return {
        q: `Use the distributive property to fill in the blank.\n\n${m(`${a} ${T} ${N} = ${a} ${T} ${b} + ${a} ${T} ${BL}`)}`,
        a: num(c),
        hints: [`Split ${N} into ${b} and another number.`, `${m(`${N} = ${b} + ${BL}`)}`],
        steps: [`${m(`${N} = ${b} + ${c}`)}.`, `${m(`${a} ${T} ${N} = ${a} ${T} ${b} + ${a} ${T} ${c} = ${a * b} + ${a * c} = ${a * N}`)}.`, `The blank is **${c}**.`],
        data: { type: "dist", a, b, c },
      };
    },
  },

  "el.multDivWord": {
    lesson: [
      "Word problems about equal groups use multiplication or division. First decide what you know: the **number of groups**, the **size of each group**, or the **total**.",
      "Know groups and size? **Multiply** to find the total. Know the total and one of the others? **Divide** to find the missing one.",
      "Example: 32 crayons go into boxes of 8. The total (32) and group size (8) are known, so divide: $32 \\div 8 = 4$ boxes.",
    ].join("\n\n"),
    gen(r, level) {
      const [lo, hi] = L(level, [[2, 5], [2, 9], [2, 10], [3, 12], [6, 12]]);
      const g = r.int(lo, hi), s = r.int(Math.max(2, lo), hi), total = g * s;
      const ask = L(level, [() => "total", () => r.pick(["total", "size"]), () => r.pick(["total", "size", "groups"]), () => r.pick(["size", "groups"]), () => r.pick(["total", "size", "groups"])])();
      const n = who(r);
      const ctx = r.pick([
        { g: "bags", s: "marbles", tot: (g, s) => `${n} fills ${g} bags with ${s} marbles in each bag. How many marbles is that altogether?`, sz: (t, g) => `${n} shares ${t} marbles equally among ${g} bags. How many marbles go in each bag?`, gr: (t, s) => `${n} puts ${t} marbles into bags, ${s} marbles per bag. How many bags does ${n} fill?` },
        { g: "rows", s: "plants", tot: (g, s) => `A garden has ${g} rows of bean plants with ${s} plants in every row. How many bean plants are there?`, sz: (t, g) => `${t} bean plants are planted in ${g} equal rows. How many plants are in each row?`, gr: (t, s) => `${t} bean plants are planted in rows of ${s}. How many rows are there?` },
        { g: "tables", s: "chairs", tot: (g, s) => `The school hall has ${g} tables. Each table has ${s} chairs. How many chairs are there?`, sz: (t, g) => `${t} chairs are set out evenly around ${g} tables. How many chairs are at each table?`, gr: (t, s) => `${t} chairs are set out with ${s} chairs at each table. How many tables are used?` },
        { g: "days", s: "pages", tot: (g, s) => `${n} reads ${s} pages every day for ${g} days. How many pages does ${n} read?`, sz: (t, g) => `${n} read a ${t}-page book in ${g} days, the same number of pages each day. How many pages per day?`, gr: (t, s) => `${n} reads ${s} pages a day. How many days will a ${t}-page book take?` },
        { g: "teams", s: "players", tot: (g, s) => `A tournament has ${g} teams with ${s} players on each team. How many players are there?`, sz: (t, g) => `${t} players are split into ${g} teams of equal size. How many players are on each team?`, gr: (t, s) => `${t} players are put into teams of ${s}. How many teams are there?` },
        { g: "packs", s: "stickers", tot: (g, s) => `${n} buys ${g} packs of stickers. Each pack holds ${s} stickers. How many stickers does ${n} have?`, sz: (t, g) => `${t} stickers come in ${g} identical packs. How many stickers are in one pack?`, gr: (t, s) => `${n} has ${t} stickers and puts ${s} on each page of an album. How many pages are filled?` },
      ]);
      let q, ans, steps, hints;
      if (ask === "total") {
        q = ctx.tot(g, s); ans = total;
        hints = [`You know the number of ${ctx.g} and how many ${ctx.s} are in each. Multiply.`, m(`${g} ${T} ${s} = ${BL}`)];
        steps = [`${g} groups of ${s}: ${m(`${g} ${T} ${s} = ${total}`)}.`, `Answer: **${total}** ${ctx.s}.`];
      } else if (ask === "size") {
        q = ctx.sz(total, g); ans = s;
        hints = [`You know the total and the number of ${ctx.g}. Divide to find each share.`, m(`${total} ${DV} ${g} = ${BL}`)];
        steps = [`${m(`${total} ${DV} ${g} = ${s}`)} because ${m(`${g} ${T} ${s} = ${total}`)}.`, `Answer: **${s}** ${ctx.s}.`];
      } else {
        q = ctx.gr(total, s); ans = g;
        hints = [`You know the total and the size of each group. Divide to find how many groups.`, m(`${total} ${DV} ${s} = ${BL}`)];
        steps = [`${m(`${total} ${DV} ${s} = ${g}`)} because ${m(`${s} ${T} ${g} = ${total}`)}.`, `Answer: **${g}** ${ctx.g}.`];
      }
      return {
        q, a: num(ans), hints, steps,
        visual: level <= 2 && ask === "total" && g <= 10 && s <= 10 ? { type: "array", rows: g, cols: s } : undefined,
        data: { groups: g, size: s, total, ask },
      };
    },
  },

  "el.unknownNum": {
    lesson: [
      "An equation is balanced: both sides have the same value. A box or blank stands for an unknown number.",
      "To find an unknown factor, use division: in $7 \\times \\blank = 63$, the blank is $63 \\div 7 = 9$.",
      "To find an unknown total in a division, use multiplication: in $\\blank \\div 4 = 6$, the blank is $4 \\times 6 = 24$.",
      "Always check by putting your number back into the equation.",
    ].join("\n\n"),
    gen(r, level) {
      const [lo, hi] = L(level, [[2, 5], [2, 9], [2, 10], [2, 12], [3, 12]]);
      const a = r.int(lo, hi), x = r.int(lo, hi);
      let form = L(level, [() => r.pick(["m1", "m2"]), () => r.pick(["m1", "m2", "d1"]), () => r.pick(["m2", "d1", "d2"]), () => r.pick(["d1", "d2", "m1"]), () => r.pick(["eq", "d2", "eq"])])();
      let q, steps, data;
      const p = a * x;
      if (form === "eq") {
        const fs = divisors(p).filter((f) => f > 1 && f < p && f !== a && f !== x);
        if (!fs.length) form = "m1";
        else {
          const b = r.pick(fs), c = p / b;
          q = m(`${a} ${T} ${BL} = ${b} ${T} ${c}`);
          steps = [`The right side is ${m(`${b} ${T} ${c} = ${p}`)}.`, `So ${m(`${a} ${T} ${BL} = ${p}`)}, and ${m(`${p} ${DV} ${a} = ${x}`)}.`];
          data = { form, a, b, c };
        }
      }
      if (form === "m1") { q = m(`${a} ${T} ${BL} = ${p}`); steps = [`${m(`${p} ${DV} ${a} = ${x}`)}.`]; data = { form, a, c: p }; }
      else if (form === "m2") { q = m(`${BL} ${T} ${a} = ${p}`); steps = [`${m(`${p} ${DV} ${a} = ${x}`)}.`]; data = { form, a, c: p }; }
      else if (form === "d1") { q = m(`${p} ${DV} ${BL} = ${a}`); steps = [`What times ${a} is ${p}? ${m(`${p} ${DV} ${a} = ${x}`)}.`]; data = { form, a, c: p }; }
      else if (form === "d2") { q = m(`${BL} ${DV} ${a} = ${x}`); steps = [`The unknown is the total: ${m(`${a} ${T} ${x} = ${p}`)}.`]; data = { form, a, c: x }; }
      const ans = form === "d2" ? p : x;
      steps.push(`Check it, then write **${ans}**.`);
      return {
        q: "What number makes the equation true?\n\n" + q, a: num(ans),
        hints: [form === "d2" ? "The blank is the number being divided. Use multiplication." : "Use the related fact: multiplication and division undo each other.", "Put your answer back in to check that both sides match."],
        steps, data,
      };
    },
  },

  "el.multTens": {
    lesson: [
      "To multiply a one-digit number by a multiple of 10, use a basic fact and think in tens.",
      "$4 \\times 70$ means 4 groups of 7 tens. $4 \\times 7 = 28$, so it is 28 tens, which is **280**.",
      "Shortcut: multiply the non-zero digits, then write the zeros.",
    ].join("\n\n"),
    gen(r, level) {
      const [alo, ahi, tlo, thi] = L(level, [[2, 5, 1, 3], [2, 9, 1, 5], [3, 9, 2, 9], [4, 9, 4, 9], [6, 9, 6, 9]]);
      const a = r.int(alo, ahi), t = r.int(tlo, thi) * 10, hund = level >= 5 && r.chance(0.4);
      const b = hund ? t * 10 : t;
      const swap = r.chance();
      const z = hund ? 2 : 1;
      const unitW = hund ? "hundreds" : "tens";
      const core = b / 10 ** z;
      return {
        q: m(`${swap ? C(b) : a} ${T} ${swap ? a : C(b)} = ${BL}`), a: num(a * b),
        hints: [`${C(b)} is ${core} ${unitW}.`, `Work out ${m(`${a} ${T} ${core}`)} first.`],
        steps: [`${m(`${a} ${T} ${core} = ${a * core}`)}.`, `So ${a} × ${core} ${unitW} is ${a * core} ${unitW} = **${C(a * b)}**.`],
        data: { a, b },
      };
    },
  },

  "el.addSub": {
    lesson: (p) => [
      p && p.op === "sub"
        ? "To subtract, line the numbers up by place value and start at the ones. If the top digit is too small, **regroup**: take 1 from the next place, which is worth 10 in this place."
        : "To add, line the numbers up by place value and start at the ones. If a column adds to 10 or more, write the ones digit and **carry** the extra ten to the next place.",
      p && p.op === "sub"
        ? "Zeros in the top number need extra care: you may have to regroup across several places, e.g. $700 - 368$: 7 hundreds become 6 hundreds, 9 tens and 10 ones."
        : "Adding three numbers works the same way; a column can now carry 2 instead of 1.",
      p && p.op === "sub" ? "Check by adding: the answer plus the number you took away should give the starting number." : "Check with an estimate: round each number and add. Your answer should be close.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const big = (p.max || 1000) > 1000;
      const op = p.op || "add";
      const dig = big ? L(level, [4, 4, 5, 6, 6]) : L(level, [2, 3, 3, 3, 3]);
      const easy = level === 1 || (!big && level === 2 && r.chance(0.3));
      if (op === "add") {
        const three = level === 5 && r.chance(0.5);
        let nums;
        if (easy) {
          // no carrying
          let a = 0, b = 0;
          for (let i = 0; i < dig; i++) { const da = r.int(i === dig - 1 ? 1 : 0, 8); const db = r.int(i === dig - 1 ? 1 : 0, 9 - da); a += da * 10 ** i; b += db * 10 ** i; }
          nums = [a, b];
        } else {
          const capN = big ? 999999 : 999;
          for (let t = 0; t < 50; t++) {
            nums = three ? [digitsNum(r, dig - 1), digitsNum(r, dig - 1), digitsNum(r, dig - 1)] : [digitsNum(r, dig), digitsNum(r, dig - (r.chance(0.3) ? 1 : 0))];
            if (nums.reduce((s, x) => s + x, 0) <= capN) break;
            nums = nums.map((x) => Math.floor(x / 2));
            if (nums.reduce((s, x) => s + x, 0) <= capN) break;
          }
        }
        const s = nums.reduce((a, b) => a + b, 0);
        return {
          q: m(`${nums.map(C).join(" + ")} = ${BL}`), a: num(s),
          hints: ["Line up the digits by place value and start with the ones.", "Carry whenever a column reaches 10 or more."],
          steps: [...columnAddSteps(nums), `Sum: **${C(s)}**.`],
          data: { op, nums },
        };
      }
      let a, b;
      if (easy) {
        a = 0; b = 0;
        for (let i = 0; i < dig; i++) { const da = r.int(i === dig - 1 ? 2 : 0, 9); const db = r.int(0, i === dig - 1 ? da - 1 : da); a += da * 10 ** i; b += db * 10 ** i; }
      } else if (level === 5) {
        // regroup across zeros
        a = r.int(1, 9) * 10 ** (dig - 1) + (r.chance() ? 0 : r.int(1, 9) * 10 ** Math.max(0, dig - 3));
        b = r.int(10 ** (dig - 2), a - 1);
      } else {
        a = digitsNum(r, dig, 2); b = r.int(10 ** (dig - 2), a - 1);
      }
      if (b <= 0) b = 1;
      return {
        q: m(`${C(a)} - ${C(b)} = ${BL}`), a: num(a - b),
        hints: ["Line up the digits and start with the ones.", "When the top digit is smaller, regroup 1 from the next place to the left."],
        steps: [...columnSubSteps(a, b), `Difference: **${C(a - b)}**. Check: ${m(`${C(a - b)} + ${C(b)} = ${C(a)}`)}.`],
        data: { op, nums: [a, b] },
      };
    },
  },

  "el.round": {
    lesson: (p) => p && p.dec
      ? [
        "To round a decimal, find the place you are rounding to and look at the digit just to its right.",
        "If that digit is 5 or more, round up (add 1 to the rounding digit). If it is 4 or less, keep the rounding digit. Drop every digit after the rounding place.",
        "Example: 6.847 to the nearest tenth. The tenths digit is 8 and the next digit is 4, so it rounds to **6.8**. To the nearest hundredth it is **6.85**.",
      ].join("\n\n")
      : [
        "Rounding finds a nearby 'friendly' number. To round to the nearest ten, ask which multiple of 10 the number is closer to.",
        "Rule: look at the digit just right of the rounding place. 5 or more: round up. 4 or less: round down. Every digit after the rounding place becomes 0.",
        "Example: 3,462 to the nearest hundred. The hundreds digit is 4 and the next digit is 6, so round up to **3,500**.",
        "A number exactly halfway, like 250 to the nearest hundred, rounds up to 300.",
      ].join("\n\n"),
    gen(r, level, p = {}) {
      if (p.dec) {
        const whole = L(level, [[0, 9], [0, 20], [1, 99], [10, 99], [10, 999]]);
        const w = r.int(whole[0], whole[1]);
        const thou = w * 1000 + r.int(1, 999);
        const dp = L(level, [() => r.pick([0, 1]), () => r.pick([0, 1]), () => r.pick([0, 1, 2]), () => r.pick([1, 2]), () => r.pick([0, 1, 2])])();
        const k = 10 ** (3 - dp);
        const res = Number(fmt(((Math.floor(thou / k) + (thou % k >= k / 2 ? 1 : 0)) * k) / 1000));
        const xs = (thou / 1000).toFixed(3);
        const pname = ["whole number", "tenth", "hundredth"][dp];
        const pl = ["ones", "tenths", "hundredths"][dp];
        return {
          q: `Round ${m(xs)} to the nearest ${pname}.`, a: num(res, { tol: 1e-9 }),
          hints: [`Find the ${pl} digit, then look at the digit to its right.`, "5 or more rounds up; 4 or less keeps the digit."],
          steps: [`The digit after the ${pl} place is ${xs.replace(".", "")[String(w).length + dp]}.`, `${m(xs)} rounded to the nearest ${pname} is **${fmt(res)}**.`],
          data: { thou, dp },
        };
      }
      const places = p.places || [10, 100];
      const dig = L(level, p.digits || [2, 3, 3, 4, 4]);
      const ok = places.filter((pl) => pl < 10 ** dig);
      const top2 = ok.slice(-2);
      const place = level >= 3 ? r.pick(top2) : ok[Math.min(ok.length - 1, level - 1)];
      let n = digitsNum(r, dig);
      if (level >= 4 && r.chance(0.4)) { // halfway / digit-5 case
        n = Math.floor(n / place) * place + place / 2 + (r.chance() ? 0 : r.int(0, Math.max(0, place / 2 - 1)));
      }
      const res = Math.round(n / place) * place;
      const lo = Math.floor(n / place) * place, hi = lo + place;
      const pname = { 10: "ten", 100: "hundred", 1000: "thousand", 10000: "ten thousand", 100000: "hundred thousand", 1000000: "million" }[place];
      const up = n >= lo + place / 2;
      return {
        q: `Round ${m(C(n))} to the nearest ${pname}.`, a: num(res),
        hints: [`${C(n)} is between ${C(lo)} and ${C(hi)}.`, `Look at the digit to the right of the ${pname}s place: 5 or more rounds up.`],
        steps: [`${C(n)} lies between ${C(lo)} and ${C(hi)}; the halfway point is ${C(lo + place / 2)}.`, `${C(n)} is ${up ? "at or past" : "below"} halfway, so it rounds ${up ? "up" : "down"} to **${C(res)}**.`],
        visual: level <= 2 && place <= 100 ? { type: "numberline", min: lo, max: hi, step: place / 10, labelEvery: 5, points: [{ x: n, label: C(n) }] } : undefined,
        data: { n, place },
      };
    },
  },

  "el.estimate": {
    lesson: [
      "An estimate is a quick, close answer. Round each number to a friendly place, then calculate with the rounded numbers.",
      "Example: $382 + 517$. Rounded to the nearest hundred: $400 + 500 = 900$. The exact sum, 899, is close, so it makes sense.",
      "Estimates help you check answers: if your exact answer is far from the estimate, look for a mistake.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const ops = p.ops || ["add", "sub"];
      const op = r.pick(ops);
      const pn = { 10: "ten", 100: "hundred", 1000: "thousand" };
      if (op === "mul") {
        const a = L(level, [() => r.int(12, 49), () => r.int(21, 98), () => r.int(101, 499), () => r.int(201, 999), () => r.int(1001, 4999)])();
        const b = r.int(3, 9);
        const place = a >= 1000 ? 1000 : a >= 100 ? 100 : 10;
        const ra = Math.round(a / place) * place;
        return {
          q: `Estimate ${m(`${C(a)} ${T} ${b}`)} by first rounding ${C(a)} to the nearest ${pn[place]}.`,
          a: num(ra * b),
          hints: [`${C(a)} rounds to ${C(ra)}.`, `Now multiply ${m(`${C(ra)} ${T} ${b}`)}.`],
          steps: [`${C(a)} rounds to ${C(ra)}.`, `${m(`${C(ra)} ${T} ${b} = ${C(ra * b)}`)}.`, `Estimate: **${C(ra * b)}** (exact: ${C(a * b)}).`],
          data: { op, nums: [a, b], place },
        };
      }
      const dig = L(level, [2, 3, 3, 4, 4]);
      const place = L(level, [() => 10, () => 100, () => r.pick([10, 100]), () => 100, () => r.pick([100, 1000])])();
      let a = digitsNum(r, dig), b = digitsNum(r, dig - (r.chance(0.3) ? 1 : 0));
      if (op === "sub" && b > a) [a, b] = [b, a];
      if (op === "sub" && Math.round(a / place) <= Math.round(b / place)) a += place * 2;
      const ra = Math.round(a / place) * place, rb = Math.round(b / place) * place;
      const est = op === "add" ? ra + rb : ra - rb;
      const sym = op === "add" ? "+" : "-";
      return {
        q: `Estimate by rounding each number to the nearest ${pn[place]}, then ${op === "add" ? "adding" : "subtracting"}.\n\n${m(`${C(a)} ${sym} ${C(b)}`)}`,
        a: num(est),
        hints: [`Round each number to the nearest ${pn[place]} first.`, `${C(a)} → ${C(ra)} and ${C(b)} → ${C(rb)}.`],
        steps: [`${C(a)} rounds to ${C(ra)}; ${C(b)} rounds to ${C(rb)}.`, `${m(`${C(ra)} ${sym} ${C(rb)} = ${C(est)}`)}.`, `Estimate: **${C(est)}** (exact: ${C(op === "add" ? a + b : a - b)}).`],
        data: { op, nums: [a, b], place },
      };
    },
  },

  "el.multiStep": {
    lesson: [
      "Multi-step problems need more than one operation. Read the whole problem, then ask: what do I need to find first?",
      "Write each step as its own small equation. Use a letter or box for the unknown if it helps.",
      "Finish by checking that your answer makes sense: is it a reasonable size, and does it answer the actual question?",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 3;
      const s = g + level; // size control 4..10
      const t = r.pick(["buyLeft", "groupsPlus", "shareAfter", "twoGroups", "saveWeeks", "boxesLeft"]);
      const [n, n2] = pair(r);
      let q, ans, steps, data;
      const R = (lo, hi) => r.int(lo, hi);
      const k = s <= 5 ? 1 : s <= 7 ? 2 : 5;
      if (t === "buyLeft") {
        const qty = R(2, s <= 5 ? 5 : 9), price = R(2, s <= 5 ? 9 : 12 * k), start = qty * price + R(1, 20 * k);
        q = `${n} has ${start} tokens at the fair. Each ride costs ${price} tokens. ${n} goes on ${qty} rides. How many tokens are left?`;
        ans = start - qty * price;
        steps = [`Tokens spent: ${m(`${qty} ${T} ${price} = ${qty * price}`)}.`, `Tokens left: ${m(`${start} - ${qty * price} = ${ans}`)}.`, `Answer: **${ans}** tokens.`];
        data = { t, start, qty, price };
      } else if (t === "groupsPlus") {
        const gr = R(2, s <= 5 ? 6 : 9), each = R(3, s <= 5 ? 9 : 12 * k), extra = R(2, 15 * k);
        q = `A library puts ${each} books on each of ${gr} shelves and has ${extra} more books on a cart. How many books is that in total?`;
        ans = gr * each + extra;
        steps = [`Books on shelves: ${m(`${gr} ${T} ${each} = ${gr * each}`)}.`, `Add the cart: ${m(`${gr * each} + ${extra} = ${ans}`)}.`, `Answer: **${ans}** books.`];
        data = { t, gr, each, extra };
      } else if (t === "shareAfter") {
        const people = R(2, s <= 5 ? 5 : 9), each = R(2, s <= 5 ? 8 : 12 * k), eaten = R(2, 12 * k);
        const total = people * each + eaten;
        q = `${n} baked ${total} cookies and ate ${eaten} of them. The rest were shared equally among ${people} friends. How many cookies did each friend get?`;
        ans = each;
        steps = [`Cookies left: ${m(`${total} - ${eaten} = ${total - eaten}`)}.`, `Each friend: ${m(`${total - eaten} ${DV} ${people} = ${each}`)}.`, `Answer: **${each}** cookies.`];
        data = { t, total, eaten, people };
      } else if (t === "twoGroups") {
        const a1 = R(2, 9), b1 = R(2, s <= 5 ? 9 : 10 * k), a2 = R(2, 9), b2 = R(2, s <= 5 ? 9 : 10 * k);
        q = `${n} bought ${a1} packs of ${b1} pencils and ${n2} bought ${a2} packs of ${b2} pencils. How many pencils did they buy altogether?`;
        ans = a1 * b1 + a2 * b2;
        steps = [`${n}: ${m(`${a1} ${T} ${b1} = ${a1 * b1}`)}.`, `${n2}: ${m(`${a2} ${T} ${b2} = ${a2 * b2}`)}.`, `Together: ${m(`${a1 * b1} + ${a2 * b2} = ${ans}`)}. Answer: **${ans}**.`];
        data = { t, a1, b1, a2, b2 };
      } else if (t === "saveWeeks") {
        const per = R(2, s <= 5 ? 9 : 15 * k), have = R(0, 10 * k), weeks = R(2, s <= 5 ? 6 : 12);
        const goal = have + per * weeks;
        q = `${n} wants to save ${goal} stars on a reward chart and already has ${have}. ${n} earns ${per} stars each week. How many weeks will it take to reach the goal?`;
        ans = weeks;
        steps = [`Stars still needed: ${m(`${goal} - ${have} = ${goal - have}`)}.`, `Weeks: ${m(`${goal - have} ${DV} ${per} = ${weeks}`)}.`, `Answer: **${weeks}** weeks.`];
        data = { t, goal, have, per };
      } else {
        const boxes = R(2, s <= 5 ? 6 : 9), per = R(4, s <= 5 ? 10 : 12 * k), sold = R(1, boxes * per - 1);
        q = `A shop receives ${boxes} boxes with ${per} apples in each box. It sells ${sold} apples. How many apples are left?`;
        ans = boxes * per - sold;
        steps = [`Apples received: ${m(`${boxes} ${T} ${per} = ${boxes * per}`)}.`, `Left: ${m(`${boxes * per} - ${sold} = ${ans}`)}.`, `Answer: **${ans}** apples.`];
        data = { t, boxes, per, sold };
      }
      return {
        q, a: num(ans),
        hints: ["Find the quantity you need first, then use it in a second step.", steps[0]],
        steps, data,
      };
    },
  },

  "el.ioTable": {
    lesson: [
      "An input/output table follows a **rule**. Each input goes through the same rule to give its output.",
      "To find the rule, compare each input with its output. Does the output go up by the same amount (add)? Is it a number of times bigger (multiply)? Check the rule on **every** row.",
      "Some rules have two steps, like 'multiply by 3, then add 1'. To go backwards from an output to an input, undo the steps in reverse order.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 3;
      let mul = 1, add = 0, div = 1;
      const kind = g === 3
        ? L(level, ["add", "sub", "mul", "div", "mulBack"])
        : g === 4
          ? L(level, ["mul", "mulAdd", "div", "mulAddBack", "mulSub"])
          : L(level, ["mulAdd", "mulSub", "mulAddBack", "div", "mulSubBack"]);
      const base = kind.replace("Back", "");
      if (base === "add") add = r.int(2, 9 + g);
      else if (base === "sub") add = -r.int(2, 9);
      else if (base === "mul") mul = r.int(2, g === 3 ? 6 : 9);
      else if (base === "div") div = r.int(2, g === 3 ? 6 : 9);
      else if (base === "mulAdd") { mul = r.int(2, g === 5 ? 9 : 5); add = r.int(1, 9); }
      else if (base === "mulSub") { mul = r.int(2, g === 5 ? 12 : 6); add = -r.int(1, mul - 1); }
      const back = kind.endsWith("Back");
      const xs = new Set();
      const xmax = base === "sub" ? 12 + level * 3 : 6 + g * 2 + level * 3;
      const xmin = base === "sub" ? Math.abs(add) + 1 : 1;
      for (let t = 0; t < 500 && xs.size < 5; t++) xs.add(div > 1 ? r.int(1, 6 + level * 2) * div : r.int(xmin, xmax));
      const xsArr = [...xs].sort((a, b) => a - b);
      const f = (x) => (x * mul) / div + add;
      const rows = xsArr.map((x) => [x, f(x)]);
      const ask = r.int(2, rows.length - 1);
      const ans = back ? rows[ask][0] : rows[ask][1];
      const shown = rows.map((rw, i) => (i === ask ? (back ? ["?", rw[1]] : [rw[0], "?"]) : rw));
      const ruleTxt = div > 1 ? `divide by ${div}` : mul > 1 ? `multiply by ${mul}${add > 0 ? `, then add ${add}` : add < 0 ? `, then subtract ${-add}` : ""}` : add > 0 ? `add ${add}` : `subtract ${-add}`;
      return {
        q: `The table follows a rule. What number goes in place of the **?**`,
        a: num(ans),
        visual: { type: "table", head: ["Input", "Output"], rows: shown },
        hints: ["Compare each input with its output. What changes the same way every time?", `The rule is: ${ruleTxt}.`],
        steps: [`Rule: ${ruleTxt}. Check: ${rows.filter((_, i) => i !== ask).slice(0, 2).map(([x, y]) => `${x} → ${y}`).join(", ")}.`,
          back ? `Work backwards from ${rows[ask][1]}: undo the rule to get **${ans}**.` : `Apply the rule to ${rows[ask][0]}: **${ans}**.`],
        data: { mul, div, add, rows, ask, back },
      };
    },
  },

  "el.sequence": {
    lesson: [
      "A number pattern grows by a rule. Find how each term is made from the one before it.",
      "If the difference between neighbouring terms is always the same, the rule is 'add' (or 'subtract') that number. If each term is the same number of times bigger, the rule is 'multiply'.",
      "Patterns can have surprising features: in 'start at 5, add 10', every term ends in 5. Look for these to check your work.",
    ].join("\n\n"),
    gen(r, level) {
      const type = L(level, [() => "add", () => "add", () => "sub", () => "mul", () => r.pick(["mul", "addGrow"])])();
      const terms = [];
      let rule;
      if (type === "add") { const s = r.int(1, 20 * level), d = r.int(2, level <= 1 ? 9 : 25); for (let i = 0; i < 6; i++) terms.push(s + d * i); rule = `add ${d}`; }
      else if (type === "sub") { const d = r.int(3, 25), s = d * 6 + r.int(1, 50); for (let i = 0; i < 6; i++) terms.push(s - d * i); rule = `subtract ${d}`; }
      else if (type === "mul") { const k = r.int(2, 3), s = r.int(1, 5) + (level === 5 ? 5 : 0); for (let i = 0; i < 6; i++) terms.push(s * k ** i); rule = `multiply by ${k}`; }
      else { const s = r.int(10, 30), d0 = r.int(2, 5); let v = s; for (let i = 0; i < 6; i++) { terms.push(v); v += d0 + i; } rule = `add ${d0}, then ${d0 + 1}, then ${d0 + 2}, … (one more each time)`; }
      const shown = terms.slice(0, 5);
      return {
        q: `What is the next number in the pattern?\n\n${m(shown.map(C).join(",\\ ") + ",\\ " + BL)}`,
        a: num(terms[5]),
        hints: ["Look at how you get from one number to the next.", `The rule is: ${rule}.`],
        steps: [`Rule: ${rule}.`, `Next term after ${C(terms[4])}: **${C(terms[5])}**.`],
        data: { type, terms },
      };
    },
  },
};

/* ====================================================== NUMBER & OPERATIONS 4-5 */

const PLACE_NAMES = { 6: "millions", 5: "hundred-thousands", 4: "ten-thousands", 3: "thousands", 2: "hundreds", 1: "tens", 0: "ones", "-1": "tenths", "-2": "hundredths", "-3": "thousandths" };
const pv = (e) => (e >= 0 ? C(10 ** e) : fmt(10 ** e));

// Build a number as [[digit, exponent], ...] from highest place down.
function makeDigits(r, hiE, loE, zeroChance = 0) {
  const out = [];
  for (let e = hiE; e >= loE; e--) {
    let d = r.int(e === hiE ? 1 : 0, 9);
    if (e !== hiE && r.chance(zeroChance)) d = 0;
    out.push([d, e]);
  }
  return out;
}
const scaled = (terms) => terms.reduce((s, [d, e]) => s + d * 10 ** (e + 3), 0); // value x 1000 (integer)
const decStr = (terms) => {
  const v = scaled(terms);
  const minE = Math.min(...terms.map((t) => t[1]));
  return minE >= 0 ? C(v / 1000) : (v / 1000).toFixed(-minE).replace(/^(\d+)/, (w) => C(Number(w)));
};

function decWords(w, fracInt, k) {
  const unit = ["", "tenth", "hundredth", "thousandth"][k] + (fracInt === 1 ? "" : "s");
  if (!fracInt) return words(w);
  return (w ? words(w) + " and " : "") + words(fracInt) + " " + unit;
}

function longDivSteps(N, d) {
  const ds = String(N);
  const out = [];
  let cur = 0, qs = "";
  for (let i = 0; i < ds.length; i++) {
    cur = cur * 10 + Number(ds[i]);
    const qd = Math.floor(cur / d);
    if (qs === "" && qd === 0 && i < ds.length - 1) continue;
    const verb = qs === "" ? `Divide ${cur} by ${d}` : `Bring down the ${ds[i]} to make ${cur}`;
    out.push(`${verb}: ${d} goes into ${cur} **${qd}** time${qd === 1 ? "" : "s"}. ${m(`${qd} ${T} ${d} = ${qd * d}`)}, ${m(`${cur} - ${qd * d} = ${cur - qd * d}`)}.`);
    qs += qd;
    cur -= qd * d;
  }
  return out;
}

// --- tiny expression parser for order of operations (supports + - * / ( ) [ ])
function parseExpr(src) {
  const toks = src.match(/\d+|[-+*/()[\]]/g);
  let i = 0;
  const peek = () => toks[i];
  function prim() {
    const t = toks[i++];
    if (t === "(" || t === "[") { const e = add(); i++; return { ...e, br: t }; }
    return { v: Number(t) };
  }
  function mul() { let l = prim(); while (peek() === "*" || peek() === "/") { const op = toks[i++]; l = { op, l, r: prim() }; } return l; }
  function add() { let l = mul(); while (peek() === "+" || peek() === "-") { const op = toks[i++]; l = { op, l, r: mul() }; } return l; }
  return add();
}
const isLeaf = (n) => n.op === undefined;
function evalTree(n) { // integer-only, non-negative intermediate values; null if invalid
  if (isLeaf(n)) return n.v;
  const a = evalTree(n.l), b = evalTree(n.r);
  if (a === null || b === null) return null;
  if (n.op === "+") return a + b;
  if (n.op === "-") return a - b >= 0 ? a - b : null;
  if (n.op === "*") return a * b;
  return b !== 0 && a % b === 0 ? a / b : null;
}
function treeTex(n) {
  if (isLeaf(n)) return String(n.v);
  const s = `${treeTex(n.l)} ${{ "+": "+", "-": "-", "*": T, "/": DV }[n.op]} ${treeTex(n.r)}`;
  return n.br === "(" ? `(${s})` : n.br === "[" ? `[${s}]` : s;
}
// One evaluation step: innermost brackets first, then x/÷ left to right, then +/− left to right.
function reduceOnce(root) {
  const ready = [];
  (function walk(n, inBr) {
    if (isLeaf(n)) return;
    const br = inBr + (n.br ? 1 : 0);
    if (isLeaf(n.l) && isLeaf(n.r)) ready.push({ n, br });
    walk(n.l, br); walk(n.r, br);
  })(root, 0);
  const mulRank = (n) => (n.op === "*" || n.op === "/" ? 0 : 1);
  ready.sort((x, y) => (y.br - x.br) || (mulRank(x.n) - mulRank(y.n)));
  const node = ready[0].n;
  node.v = evalTree(node);
  delete node.op; delete node.l; delete node.r; delete node.br;
}

const OPS_TPL = {
  false: [
    ["a + b * c", "a * b - c", "a - b * c"],
    ["a * b + c * d", "a + b * c - d", "a / b + c"],
    ["a + b * c - d", "a * b - c / d", "a / b + c * d"],
    ["a / b + c * d", "a * b - c * d", "a + b * c / d"],
    ["a * b - c / d + e", "a + b * c - d * e", "a / b * c + d - e"],
  ],
  true: [
    ["(a + b) * c", "a * (b - c)", "(a - b) * c"],
    ["(a + b) * c - d", "a * (b + c)", "(a + b) / c"],
    ["(a + b) * (c - d)", "a + (b + c) / d", "(a - b) * c + d"],
    ["a * [b + (c - d)]", "[(a + b) * c] - d", "(a + b) * c / d"],
    ["[a * (b + c) - d] / e", "a + [(b - c) * d]", "[(a + b) * (c - d)] + e"],
  ],
};

const G2 = {
  "el.placeValue": {
    lesson: (p) => [
      p && p.dec
        ? "Each place is ten times the place to its right. To the right of the ones come **tenths** ($\\frac{1}{10}$), **hundredths** ($\\frac{1}{100}$) and **thousandths** ($\\frac{1}{1000}$)."
        : "Our number system groups digits in threes: ones, thousands, millions. Inside each group the places are ones, tens, hundreds.",
      "The **value** of a digit is the digit times its place. In 4,708,352 the 7 is in the hundred-thousands place, so its value is 700,000.",
      p && p.dec ? "In 3.582 the 8 is in the hundredths place, so it is worth $0.08$." : "A digit in one place is worth ten times as much as the same digit one place to its right.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const hiE = p.dec ? L(level, [0, 1, 1, 2, 2]) : L(level, [3, 4, 5, 6, 6]);
      const loE = p.dec ? L(level, [-1, -2, -3, -3, -3]) : 0;
      let terms, e;
      for (let t = 0; t < 80; t++) {
        terms = makeDigits(r, hiE, loE, 0.1);
        e = r.int(loE, hiE);
        const dd = terms.find((x) => x[1] === e)[0];
        if (dd !== 0 && terms.filter((x) => x[0] === dd).length === 1) break;
      }
      let d = terms.find((x) => x[1] === e)[0];
      if (d === 0 || terms.filter((x) => x[0] === d).length !== 1) { // fallback: force a unique digit
        const used = new Set(terms.map((x) => x[0]));
        d = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((x) => !used.has(x)) || 9;
        terms.find((x) => x[1] === e)[0] = d;
      }
      const s = decStr(terms);
      const askDigit = level >= 4 && r.chance(0.4);
      const val = Number(fmt(d * 10 ** e));
      if (askDigit) {
        return {
          q: `Which digit is in the **${PLACE_NAMES[e]}** place in ${m(s)}?`, a: num(d),
          hints: ["Name the places starting from the ones place.", p.dec ? "Places to the right of the decimal point: tenths, hundredths, thousandths." : "Ones, tens, hundreds, thousands, ten-thousands, …"],
          steps: [`In ${m(s)} the ${PLACE_NAMES[e]} digit is **${d}**.`],
          data: { s, e, ask: "digit" },
        };
      }
      const vs = e >= 0 ? C(val) : fmt(val);
      return {
        q: `What is the value of the digit **${d}** in ${m(s)}?`, a: num(val),
        hints: [`Which place is the ${d} in?`, `The ${d} is in the ${PLACE_NAMES[e]} place, worth ${pv(e)} each.`],
        steps: [`The ${d} is in the ${PLACE_NAMES[e]} place.`, `Value: ${m(`${d} ${T} ${pv(e)} = ${vs}`)}. Answer: **${vs}**.`],
        data: { s, e, ask: "value" },
      };
    },
  },

  "el.expandedForm": {
    lesson: (p) => [
      "A number can be written in three forms. **Standard form**: " + (p && p.dec ? "$52.407$" : "52,407") + ".",
      p && p.dec
        ? "**Expanded form** shows each digit times its place value: $5 \\times 10 + 2 \\times 1 + 4 \\times \\frac{1}{10} + 7 \\times \\frac{1}{1000}$. Places holding 0 can be left out."
        : "**Expanded form** shows the value of each digit as a sum: 50,000 + 2,000 + 400 + 7. Places holding 0 are left out.",
      p && p.dec
        ? "**Word form**: fifty-two and four hundred seven thousandths. The word 'and' marks the decimal point."
        : "**Word form**: fifty-two thousand four hundred seven.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const dec = !!p.dec;
      const hiE = dec ? L(level, [1, 1, 2, 2, 2]) : L(level, [3, 4, 5, 5, 6]);
      const loE = dec ? L(level, [-1, -2, -2, -3, -3]) : 0;
      const terms = makeDigits(r, hiE, loE, L(level, [0, 0.15, 0.25, 0.3, 0.35]));
      if (dec && terms[terms.length - 1][0] === 0) terms[terms.length - 1][0] = r.int(1, 9);
      const mode = L(level, [() => "exp", () => "exp", () => "word", () => "choice", () => r.pick(["word", "choice"])])();
      const v = scaled(terms) / 1000;
      const expTex = (ts) => ts.filter((t) => t[0] !== 0).map(([d, e]) => (dec
        ? `${d} ${T} ${e >= 0 ? C(10 ** e) : `\\frac{1}{${C(10 ** -e)}}`}`
        : C(d * 10 ** e))).join(" + ");
      const s = decStr(terms);
      const minE = Math.min(...terms.map((t) => t[1]));
      const wordForm = dec
        ? decWords(Math.floor(v + 1e-9), Math.round((scaled(terms) % 1000) / 10 ** (3 + minE)), -minE)
        : words(v);
      if (mode === "exp" || mode === "word") {
        return {
          q: mode === "exp" ? `Write in standard form.\n\n${m(expTex(terms))}` : `Write the number in standard form (digits).\n\n*${wordForm}*`,
          a: num(v),
          hints: [mode === "exp" ? "Each part tells you one digit and its place." : "Write the part before 'and' (or before each group name) first.", "Put a 0 in any place that is not mentioned."],
          steps: [`Digits by place: ${terms.map(([d, e]) => `${PLACE_NAMES[e]} ${d}`).join(", ")}.`, `Standard form: **${s}**.`],
          data: { terms, mode },
        };
      }
      // choice: standard -> expanded. Distractors shift places or swap digits.
      const nzIdx = terms.map((t, i) => (t[0] ? i : -1)).filter((i) => i >= 0);
      const cands = [];
      cands.push(terms.map(([d, e], i) => (i === 0 ? [d, e - 1] : [d, e])));
      cands.push(terms.map(([d, e]) => [d, e + 1]));
      if (nzIdx.length > 1) { const j = nzIdx[1]; cands.push(terms.map(([d, e], i) => (i === 0 ? [terms[j][0], e] : i === j ? [terms[0][0], e] : [d, e]))); }
      const last = nzIdx[nzIdx.length - 1];
      cands.push(terms.map(([d, e], i) => (i === last ? [d, e === loE && dec && e > -3 ? e - 1 : e + 1] : [d, e])));
      cands.push(terms.map(([d, e], i) => (i === last ? [d, e === hiE ? e - 1 : e + 1 === hiE ? e - 1 : e + 1] : [d, e])));
      const target = expTex(terms);
      const wrong = cands.filter((ts) => scaled(ts) !== scaled(terms) && ts.every(([, e]) => e >= -3)).map(expTex).filter((x) => x !== target);
      const ch = mc(r, m(target), wrong.map(m), 4);
      return {
        q: `Which shows ${m(s)} in expanded form?`, ...ch,
        hints: ["Read each digit and name its place.", `The first digit ${terms[0][0]} is in the ${PLACE_NAMES[terms[0][1]]} place.`],
        steps: terms.filter((t) => t[0]).map(([d, e]) => `${d} in the ${PLACE_NAMES[e]} place.`).concat([`Expanded form: ${m(target)}.`]),
        data: { terms, mode },
      };
    },
  },

  "el.compare": {
    lesson: (p) => [
      "To compare two numbers, line them up by place value and compare digits from the **left**. The first place where they differ decides.",
      p && p.dec
        ? "For decimals, a longer number is not automatically bigger: $0.5 > 0.47$ because 5 tenths beat 4 tenths. Writing zeros on the end (0.50 vs 0.47) can help."
        : "A whole number with more digits is always greater. With the same number of digits, compare the highest place first.",
      "Use $>$ (greater than), $<$ (less than) or $=$. The open side faces the bigger number.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      let as, bs, a, b;
      if (p.dec) {
        const maxDp = p.dp || 3;
        const dpA = Math.min(maxDp, L(level, [1, 2, 2, 3, 3]));
        const dpB = Math.max(1, dpA - (level >= 3 ? r.int(0, 1) : 0));
        const w = r.int(0, level <= 2 ? 9 : 99);
        const ia = w * 10 ** dpA + r.int(0, 10 ** dpA - 1);
        let ib;
        if (r.chance(0.15)) ib = Math.floor(ia / 10 ** (dpA - dpB)); // same leading digits
        else ib = Math.max(0, r.chance(0.7) ? w : w + r.pick([-1, 1])) * 10 ** dpB + r.int(0, 10 ** dpB - 1);
        a = ia / 10 ** dpA; b = ib / 10 ** dpB;
        as = a.toFixed(dpA); bs = b.toFixed(dpB);
        if (level >= 2 && r.chance(0.1)) { bs = a.toFixed(dpA) + "0"; b = a; }
      } else {
        const dig = L(level, [4, 5, 6, 7, 7]);
        a = digitsNum(r, dig);
        if (r.chance(0.08)) b = a;
        else if (level >= 3) { // differ in one place only
          const e = r.int(0, dig - 2); const d = Math.floor(a / 10 ** e) % 10; let nd = r.int(0, 9); if (nd === d) nd = (d + 1) % 10;
          b = a + (nd - d) * 10 ** e;
        } else b = digitsNum(r, dig - (r.chance(0.2) ? 1 : 0));
        as = C(a); bs = C(b);
      }
      const sym = cmpSym(a, b);
      return {
        q: `Compare. Write >, < or =.\n\n${m(`${as} \\quad ${BL} \\quad ${bs}`)}`,
        a: { kind: "compare", value: sym }, keypad: "compare",
        hints: ["Line the numbers up by place value.", "Compare digits from the left; the first different digit decides."],
        steps: [a === b ? `Every place matches, so the numbers are equal.` : `Compare place by place from the left. The first different digit is larger in ${m(a > b ? as : bs)}.`, `${m(`${as} ${sym} ${bs}`)}.`],
        data: { as, bs },
      };
    },
  },

  "el.order": {
    lesson: (p) => [
      p && p.kind === "frac"
        ? "To order fractions, rewrite them with a **common denominator** (or compare each to benchmarks like $\\frac{1}{2}$ and 1). Then the bigger numerator means the bigger fraction."
        : "To order decimals, line them up by the decimal point and add zeros so they all have the same number of places. Then compare like whole numbers.",
      p && p.kind === "frac" ? "Example: $\\frac{2}{3}, \\frac{3}{4}, \\frac{5}{8}$ become $\\frac{16}{24}, \\frac{18}{24}, \\frac{15}{24}$, so the order is $\\frac{5}{8}, \\frac{2}{3}, \\frac{3}{4}$." : "Example: 0.6, 0.58, 0.605 become 0.600, 0.580, 0.605, so the order is 0.58, 0.6, 0.605.",
      "Type your answer as a list separated by commas.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const k = L(level, [3, 3, 4, 4, 5]);
      const desc = level >= 4 && r.chance(0.4);
      const dirTxt = desc ? "greatest to least" : "least to greatest";
      if (p.kind === "frac") {
        const dens = L(level, [[2, 4, 8], [2, 3, 4, 6], [3, 4, 5, 6, 8], [4, 5, 6, 8, 10, 12], [3, 5, 6, 7, 8, 9, 10, 12]]);
        const items = [];
        for (let t = 0; t < 400 && items.length < k; t++) {
          const d = r.pick(dens), n = r.int(1, level >= 5 ? d + 2 : d - 1);
          if (gcd(n, d) !== 1) continue;
          const f = frac(n, d);
          if (items.some(([a, b]) => fCmp(frac(a, b), f) === 0)) continue;
          items.push([n, d]);
        }
        const sorted = items.slice().sort((x, y) => fCmp(frac(x[0], x[1]), frac(y[0], y[1])) * (desc ? -1 : 1));
        const LD = items.reduce((l, x) => lcm(l, x[1]), 1);
        const conv = items.map(([n, d]) => m(`${ft(n, d)} = ${ft(n * LD / d, LD)}`)).join(", ");
        return {
          q: `Order from **${dirTxt}**:\n\n${m(items.map(([n, d]) => ft(n, d)).join(",\\quad "))}`,
          a: { kind: "list", items: sorted.map(([n, d]) => ({ kind: "frac", n, d, simplest: false })), display: sorted.map(([n, d]) => m(ft(n, d))).join(", ") },
          hints: [`Use a common denominator, such as ${LD}.`, conv],
          steps: [`Rewrite with denominator ${LD}: ${conv}.`, `Order (${dirTxt}): ${sorted.map(([n, d]) => m(ft(n, d))).join(", ")}.`],
          data: { kind: "frac", items, desc },
        };
      }
      const dp = L(level, [1, 2, 2, 3, 3]);
      const w = r.int(0, level <= 2 ? 5 : 20);
      const vals = [];
      for (let t = 0; t < 400 && vals.length < k; t++) {
        const d = r.int(1, dp);
        const v = (w + (level >= 3 && r.chance(0.3) ? 1 : 0)) * 10 ** d + r.int(1, 10 ** d - 1);
        const s = (v / 10 ** d).toFixed(d);
        if (vals.some((x) => Number(x) === Number(s))) continue;
        vals.push(s);
      }
      const sorted = vals.slice().sort((x, y) => (Number(x) - Number(y)) * (desc ? -1 : 1));
      const padded = vals.map((s) => Number(s).toFixed(dp)).join(", ");
      return {
        q: `Order from **${dirTxt}**:\n\n${m(vals.join(",\\quad "))}`,
        a: { kind: "list", items: sorted.map((s) => num(Number(s))), display: sorted.join(", ") },
        hints: ["Line up the decimal points and write zeros so every number has the same number of decimal places.", `With ${dp} decimal places: ${padded}.`],
        steps: [`Same number of places: ${padded}.`, `Order (${dirTxt}): ${sorted.join(", ")}.`],
        data: { kind: "dec", items: vals, desc },
      };
    },
  },

  "el.multiDigit": {
    lesson: [
      "To multiply bigger numbers, break them apart by place value and multiply each part. These pieces are called **partial products**.",
      "$347 \\times 6 = 300 \\times 6 + 40 \\times 6 + 7 \\times 6 = 1800 + 240 + 42 = 2082$.",
      "For two two-digit numbers, an area model helps: $23 \\times 15$ splits into $20 \\times 10$, $20 \\times 5$, $3 \\times 10$ and $3 \\times 5$, which add to 345.",
      "The standard algorithm is a compact way to write the same partial products, carrying as you go.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const ad = Array.isArray(p.a) ? r.pick(p.a) : p.a || 2;
      const bd = p.b || 1;
      const [lo, hi] = L(level, [[1, 3], [1, 5], [2, 7], [3, 9], [5, 9]]);
      const clampD = (x) => (level <= 2 ? Number(String(x).split("").map((c, i) => (i ? String(Math.min(Number(c), hi)) : c)).join("")) : x);
      const x = clampD(digitsNum(r, ad, lo, hi));
      const y = bd === 1 ? r.int(Math.max(2, lo + 1), Math.min(9, hi + 2)) : clampD(digitsNum(r, bd, lo, hi));
      const prod = x * y;
      let steps;
      if (bd === 1) {
        const parts = digitsOf(x).map((d, i, arr) => d * 10 ** (arr.length - 1 - i)).filter((v) => v);
        steps = [`Break ${C(x)} apart: ${m(parts.map(C).join(" + "))}.`,
          `Multiply each part by ${y}: ${parts.map((v) => m(`${C(v)} ${T} ${y} = ${C(v * y)}`)).join(", ")}.`,
          `Add the partial products: ${m(parts.map((v) => C(v * y)).join(" + ") + ` = ${C(prod)}`)}. Answer: **${C(prod)}**.`];
      } else {
        const yp = digitsOf(y).map((d, i, arr) => d * 10 ** (arr.length - 1 - i)).filter((v) => v).reverse();
        steps = [`Split ${y} into ${yp.slice().reverse().map(C).join(" + ")}.`,
          ...yp.map((v) => `${m(`${C(x)} ${T} ${C(v)} = ${C(x * v)}`)}.`),
          `Add the partial products: ${m(yp.map((v) => C(x * v)).join(" + ") + ` = ${C(prod)}`)}. Answer: **${C(prod)}**.`];
      }
      return {
        q: m(`${C(x)} ${T} ${C(y)} = ${BL}`), a: num(prod),
        hints: [bd === 1 ? `Break ${C(x)} into its place-value parts and multiply each by ${y}.` : `Multiply ${C(x)} by the ones digit of ${y}, then by the tens.`, steps[1]],
        steps,
        visual: x < 1000 && y < 100 && level <= 3 ? { type: "areamodel", a: x, b: y } : undefined,
        data: { x, y },
      };
    },
  },

  "el.longDiv": {
    lesson: (p) => [
      "Long division repeats four moves: **divide, multiply, subtract, bring down**.",
      "Work from the left. Ask how many times the divisor fits into the digits so far, write that digit in the quotient, multiply, subtract, then bring down the next digit.",
      p && p.rem
        ? "When no digits are left, whatever remains is the **remainder**. It must be smaller than the divisor. Write the answer like $47 \\text{ R } 3$; check with quotient × divisor + remainder = dividend."
        : "If a step gives 0 (the divisor does not fit), write 0 in the quotient and keep going. Check by multiplying: quotient × divisor should give back the dividend.",
      p && p.ds === 2 ? "With a two-digit divisor, estimate each quotient digit by rounding: to divide 314 by 42, think 'about 300 ÷ 40', so try 7." : "",
    ].filter(Boolean).join("\n\n"),
    gen(r, level, p = {}) {
      const rem = !!p.rem;
      const dd = L(level, p.dd || [2, 3, 3, 4, 4]);
      let d;
      if (p.ds === 2) d = level === 1 ? r.int(2, 9) * 10 : r.int(level <= 3 ? 11 : 12, level <= 3 ? 49 : 99);
      else d = r.int(L(level, [2, 2, 3, 4, 6]), L(level, [5, 9, 9, 9, 9]));
      let q = 2, R = 0, N = 2 * d;
      for (let t = 0; t < 100; t++) {
        R = rem ? r.int(1, d - 1) : 0;
        const qlo = Math.ceil((10 ** (dd - 1) - R) / d), qhi = Math.floor((10 ** dd - 1 - R) / d);
        if (qhi < Math.max(qlo, 2)) { d = Math.max(2, Math.floor(d / 2)); continue; }
        q = r.int(Math.max(qlo, 2), qhi);
        N = q * d + R;
        if (level === 5 && !/0/.test(String(q)) && t < 60) continue;
        break;
      }
      const steps = [...longDivSteps(N, d)];
      if (rem) steps.push(`Nothing left to bring down, so the remainder is ${R}. Check: ${m(`${C(q)} ${T} ${d} + ${R} = ${C(N)}`)}.`, `Answer: **${C(q)} R ${R}**.`);
      else steps.push(`Check: ${m(`${C(q)} ${T} ${d} = ${C(N)}`)}. Answer: **${C(q)}**.`);
      const out = {
        q: rem ? `Divide. Give the quotient and the remainder.\n\n${m(`${C(N)} ${DV} ${d}`)}` : m(`${C(N)} ${DV} ${d} = ${BL}`),
        a: rem ? { kind: "list", items: [num(q), num(R)], display: `${C(q)} R ${R}` } : num(q),
        hints: [`How many times does ${d} go into the first digit (or first two digits) of ${C(N)}?`, steps[0]],
        steps, data: { dividend: N, divisor: d, rem },
      };
      if (rem) out.prompt = "quotient, remainder";
      return out;
    },
  },

  "el.interpretRem": {
    lesson: [
      "In a word problem, a remainder must be **interpreted**: what does the leftover mean in the story?",
      "**Round up** when everyone or everything must be included: 30 people, cars hold 4: $30 \\div 4 = 7 \\text{ R } 2$, so you need 8 cars.",
      "**Drop the remainder** when only complete groups count: 30 eggs, cartons of 4: only 7 full cartons.",
      "**The remainder is the answer** when the question asks what is left over: 2 eggs are left.",
    ].join("\n\n"),
    gen(r, level) {
      const [slo, shi, qlo, qhi] = L(level, [[3, 5, 2, 6], [3, 9, 3, 9], [4, 9, 5, 15], [6, 12, 8, 25], [8, 25, 10, 40]]);
      const size = r.int(slo, shi), q = r.int(qlo, qhi), R = r.int(1, size - 1), total = size * q + R;
      const ask = r.pick(["up", "down", "rem"]);
      const n = who(r);
      const ctx = r.pick([
        { up: `${total} students are going on a trip. Each minibus holds ${size} students. How many minibuses are needed so everyone can go?`, down: `${n} has ${total} photos. Each album page holds exactly ${size} photos. How many pages can ${n} fill completely?`, rem: `${total} pencils are packed into boxes of ${size}. How many pencils are left over after filling as many boxes as possible?` },
        { up: `A ferry can carry ${size} cars on each trip. How many trips are needed to carry ${total} cars?`, down: `A baker has ${total} muffins and packs them in boxes of ${size}. How many full boxes can be made?`, rem: `${total} marbles are shared equally among ${size} children, each getting as many as possible. How many marbles are left over?` },
        { up: `Each shelf holds ${size} books. What is the fewest number of shelves needed for ${total} books?`, down: `Ribbon pieces must be ${size} cm long. How many pieces can be cut from ${total} cm of ribbon?`, rem: `${n} cuts ${size}-cm pieces from a ${total} cm ribbon. How many centimetres are left over?` },
      ]);
      const ans = ask === "up" ? q + 1 : ask === "down" ? q : R;
      const why = ask === "up" ? `The ${R} left over still need a place, so round up to **${q + 1}**.` : ask === "down" ? `Only complete groups count, so the answer is **${q}**.` : `The question asks for the leftover, so the answer is **${R}**.`;
      return {
        q: ctx[ask], a: num(ans),
        hints: [`Divide: ${m(`${total} ${DV} ${size}`)}.`, `${m(`${total} ${DV} ${size} = ${q} \\text{ R } ${R}`)}. What does the remainder mean here?`],
        steps: [`${m(`${total} ${DV} ${size} = ${q} \\text{ R } ${R}`)} because ${m(`${q} ${T} ${size} + ${R} = ${total}`)}.`, why],
        data: { total, size, ask },
      };
    },
  },

  "el.multCompare": {
    lesson: [
      "'Times as many' compares two amounts by multiplying. If Ana has 3 shells and Ben has 4 times as many, Ben has $4 \\times 3 = 12$.",
      "This is different from 'more than': 4 **more** than 3 is 7, but 4 **times** as many as 3 is 12.",
      "Working backwards uses division: 35 is 5 times as many as what? $35 \\div 5 = 7$.",
    ].join("\n\n"),
    gen(r, level) {
      const [lo, hi, klo, khi] = L(level, [[2, 6, 2, 4], [2, 9, 2, 6], [3, 12, 3, 9], [6, 25, 3, 9], [12, 60, 4, 12]]);
      const small = r.int(lo, hi), k = r.int(klo, khi), big = small * k;
      const ask = level === 1 ? "big" : r.pick(["big", "small", "k"]);
      const [n1, n2] = pair(r);
      const thing = r.pick(["shells", "stamps", "points", "cards", "beads", "miles"]);
      const q = ask === "big" ? `${n1} has ${small} ${thing}. ${n2} has ${k} times as many ${thing} as ${n1}. How many ${thing} does ${n2} have?`
        : ask === "small" ? `${n2} has ${big} ${thing}, which is ${k} times as many as ${n1} has. How many ${thing} does ${n1} have?`
          : `${n2} has ${big} ${thing} and ${n1} has ${small}. ${n2} has how many times as many ${thing} as ${n1}?`;
      const ans = ask === "big" ? big : ask === "small" ? small : k;
      const eq = ask === "big" ? `${k} ${T} ${small} = ${big}` : ask === "small" ? `${big} ${DV} ${k} = ${small}` : `${big} ${DV} ${small} = ${k}`;
      return {
        q, a: num(ans),
        hints: ["'Times as many' means multiply; to undo it, divide.", ask === "big" ? `Multiply ${small} by ${k}.` : ask === "small" ? `Divide ${big} by ${k}.` : `Divide ${big} by ${small}.`],
        steps: [`${m(eq)}.`, `Answer: **${ans}**.`],
        data: { small, k, ask },
      };
    },
  },

  "el.factors": {
    lesson: [
      "A **factor** of a number divides it exactly, with no remainder. Factors come in pairs that multiply to the number: $24 = 1 \\times 24 = 2 \\times 12 = 3 \\times 8 = 4 \\times 6$.",
      "To list all factors, test 1, 2, 3, … in order. Stop when the pairs start repeating.",
      "A **multiple** of a number is that number times any whole number: multiples of 6 are 6, 12, 18, 24, … If 6 is a factor of 42, then 42 is a multiple of 6.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      if (p.mode === "multiple") {
        const k = r.int(L(level, [2, 3, 3, 6, 7]), L(level, [5, 6, 9, 9, 12]));
        const maxM = L(level, [10, 10, 12, 12, 15]);
        const good = k * r.int(2, maxM);
        const wrongs = [];
        for (let t = 0; t < 80 && wrongs.length < 3; t++) {
          const w = k * r.int(2, maxM) + r.pick([-1, 1]) * r.int(1, Math.max(1, Math.min(k - 1, 4)));
          if (w > 1 && w % k !== 0 && !wrongs.includes(w)) wrongs.push(w);
        }
        const ch = mc(r, m(String(good)), wrongs.map((w) => m(String(w))), 4);
        return {
          q: `Which number is a multiple of ${k}?`, ...ch,
          hints: [`A multiple of ${k} can be divided by ${k} with no remainder.`, `Skip-count by ${k}s, or try dividing each choice by ${k}.`],
          steps: [`${m(`${k} ${T} ${good / k} = ${good}`)}, so ${good} is a multiple of ${k}.`, `The others leave a remainder when divided by ${k}.`],
          data: { mode: "multiple", k, options: ch.choices.map((c) => Number(c.replace(/\$/g, ""))) },
        };
      }
      const n = r.int(...L(level, [[6, 20], [12, 36], [20, 60], [36, 100], [48, 100]]));
      const ds = divisors(n);
      const pairs = ds.filter((x) => x * x <= n).map((x) => `${x} ${T} ${n / x}`);
      return {
        q: `List **all** the factors of ${n}. Separate them with commas.`,
        a: { kind: "set", items: ds.map((x) => num(x)), display: ds.join(", ") },
        hints: ["Start with 1 and the number itself, then try 2, 3, 4, …", `Factor pairs start: ${m(pairs.slice(0, 2).join(",\\ "))}`],
        steps: [`Factor pairs: ${m(pairs.join(",\\ "))}.`, `Factors of ${n}: **${ds.join(", ")}**.`],
        data: { mode: "list", n },
      };
    },
  },

  "el.primeComposite": {
    lesson: [
      "A **prime** number has exactly two factors: 1 and itself (2, 3, 5, 7, 11, 13, …).",
      "A **composite** number has more than two factors: $15 = 3 \\times 5$, so 15 is composite.",
      "1 is **neither** prime nor composite: it has only one factor. 2 is the only even prime.",
      "To test a number, try dividing by 2, 3, 5, 7, … If none works up to about its square root, it is prime.",
    ].join("\n\n"),
    gen(r, level) {
      const hi = L(level, [20, 40, 60, 100, 100]);
      if (level >= 4) {
        const wantPrime = level === 5 || r.chance(0.5);
        const pool = [];
        for (let i = 2; i <= hi; i++) pool.push(i);
        const primes = pool.filter(isPrime), comps = pool.filter((x) => !isPrime(x) && (level < 5 || x % 2 === 1));
        const target = r.pick(wantPrime ? primes.filter((x) => x > 10) : comps);
        const others = r.sample(wantPrime ? comps : primes, 3);
        const ch = mc(r, m(String(target)), others.map((x) => m(String(x))), 4);
        const vals = ch.choices.map((c) => Number(c.replace(/\$/g, "")));
        return {
          q: `Which number is **${wantPrime ? "prime" : "composite"}**?`, ...ch,
          hints: ["Check each number for small factors: 2, 3, 5, 7.", wantPrime ? "Only one choice has no factors other than 1 and itself." : "Only one choice can be split into two smaller whole-number factors."],
          steps: [...vals.map((v) => { const f = divisors(v).find((x) => x > 1 && x < v); return f ? `${m(`${v} = ${f} ${T} ${v / f}`)} (composite).` : `${v} is prime.`; }), `Answer: ${m(String(target))}.`],
          data: { mode: wantPrime ? "whichPrime" : "whichComposite", options: vals },
        };
      }
      const n = r.chance(0.06) ? 1 : r.int(2, hi);
      const cls = n === 1 ? "Neither" : isPrime(n) ? "Prime" : "Composite";
      const f = divisors(n).find((x) => x > 1 && x < n);
      const ch = mc(r, cls, ["Prime", "Composite", "Neither"], 3);
      return {
        q: `Is ${n} prime, composite, or neither?`, ...ch,
        hints: ["Count the factors. Two factors: prime. More than two: composite.", n === 1 ? "How many factors does 1 have?" : f ? `Try dividing by ${f}.` : `Try 2, 3, 5 and 7.`],
        steps: [n === 1 ? "1 has only one factor." : f ? `${m(`${n} = ${f} ${T} ${n / f}`)}, so ${n} has more than two factors.` : `${n} has no factors other than 1 and ${n}.`, `${n} is **${cls.toLowerCase()}**.`],
        data: { mode: "classify", n },
      };
    },
  },

  "el.orderOps": {
    lesson: (p) => [
      "When an expression has more than one operation, everyone uses the same order so the answer is the same:",
      p && p.brackets
        ? "1. Work inside **brackets** first: ( ) and [ ]. With brackets inside brackets, start with the innermost.\n2. Then **multiply and divide** from left to right.\n3. Then **add and subtract** from left to right."
        : "1. **Multiply and divide** from left to right.\n2. Then **add and subtract** from left to right.",
      "Example: $3 + 4 \\times 5 = 3 + 20 = 23$, not $7 \\times 5$." + (p && p.brackets ? " But $(3 + 4) \\times 5 = 7 \\times 5 = 35$." : ""),
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const tpls = OPS_TPL[!!p.brackets][Math.min(5, Math.max(1, level)) - 1];
      const hi = L(level, [9, 9, 12, 12, 15]);
      let src, tree, val = null;
      for (let t = 0; t < 400; t++) {
        const tpl = r.pick(tpls);
        src = tpl.replace(/[a-e]/g, () => String(r.int(2, hi * (r.chance(0.25) ? 3 : 1))));
        tree = parseExpr(src);
        val = evalTree(tree);
        if (val !== null && val <= 400) break;
        val = null;
      }
      if (val === null) { src = p.brackets ? "(2 + 3) * 4" : "2 + 3 * 4"; tree = parseExpr(src); val = evalTree(tree); }
      const lines = [m(treeTex(tree))];
      const work = parseExpr(src);
      for (let i = 0; i < 12 && !isLeaf(work); i++) { reduceOnce(work); lines.push(m(`= ${treeTex(work)}`)); }
      return {
        q: `Evaluate.\n\n${m(treeTex(tree))}`, a: num(val),
        hints: [p.brackets ? "Start inside the brackets." : "Do multiplication and division before addition and subtraction.", `First step: ${lines[1]}`],
        steps: [...lines.slice(0, -1), `${lines[lines.length - 1]}. Answer: **${val}**.`],
        data: { expr: src },
      };
    },
  },

  "el.numExpr": {
    lesson: [
      "A numerical expression uses numbers and operation symbols to stand for a calculation, like $(8 + 4) \\times 3$.",
      "Words become symbols: 'the sum of 8 and 4' is $8 + 4$; 'the difference of 9 and 2' is $9 - 2$; 'the product' means multiply; 'the quotient' means divide.",
      "Brackets show what to do first. 'Add 8 and 4, then multiply by 3' is $(8 + 4) \\times 3 = 36$, while $8 + 4 \\times 3 = 20$.",
      "You can compare without calculating: $5 \\times (17 + 26)$ is 5 times as large as $17 + 26$.",
    ].join("\n\n"),
    gen(r, level) {
      const hi = L(level, [9, 12, 15, 20, 25]);
      const a = r.int(2, hi), b = r.int(2, hi), c = r.int(2, 9), d = r.int(2, 9);
      const lo = Math.min(a, b), hiN = Math.max(a, b) + (a === b ? 1 : 0), c2 = Math.min(c, a * b - 1);
      const TPL = [
        { w: `Add ${a} and ${b}, then multiply by ${c}.`, tex: `(${a} + ${b}) ${T} ${c}`, js: `(${a}+${b})*${c}`, bad: [`${a} + ${b} ${T} ${c}`, `${a} ${T} ${c} + ${b}`, `(${a} ${T} ${b}) + ${c}`] },
        { w: `Multiply ${a} by ${b}, then subtract ${c2}.`, tex: `${a} ${T} ${b} - ${c2}`, js: `${a}*${b}-${c2}`, bad: [`${a} ${T} (${b} - ${c2})`, `${c2} + ${a} ${T} ${b}`, `(${a} + ${b}) - ${c2}`] },
        { w: `Subtract ${lo} from ${hiN}, then multiply by ${c}.`, tex: `(${hiN} - ${lo}) ${T} ${c}`, js: `(${hiN}-${lo})*${c}`, bad: [`${hiN} - ${lo} ${T} ${c}`, `(${lo} - ${hiN}) ${T} ${c}`, `${c} ${T} ${hiN} - ${lo}`] },
        { w: `${c} times the sum of ${a} and ${b}.`, tex: `${c} ${T} (${a} + ${b})`, js: `${c}*(${a}+${b})`, bad: [`${c} ${T} ${a} + ${b}`, `${c} + ${a} ${T} ${b}`, `(${c} + ${a}) ${T} ${b}`] },
        { w: `Divide ${a * c} by ${c}, then add ${b}.`, tex: `${a * c} ${DV} ${c} + ${b}`, js: `${a * c}/${c}+${b}`, bad: [`${a * c} ${DV} (${c} + ${b})`, `${c} ${DV} ${a * c} + ${b}`, `${a * c} + ${b} ${DV} ${c}`] },
      ];
      const TPL3 = { w: `Multiply the difference of ${hiN} and ${lo} by ${c}, then add ${d}.`, tex: `(${hiN} - ${lo}) ${T} ${c} + ${d}`, js: `(${hiN}-${lo})*${c}+${d}` };
      const mode = L(level, [() => "eval", () => "eval", () => "choose", () => r.pick(["times", "choose"]), () => r.pick(["eval3", "times", "choose"])])();
      const tp = TPL[r.int(0, TPL.length - 1)];
      if (mode === "choose") {
        const ch = mc(r, m(tp.tex), tp.bad.map(m), 4);
        return {
          q: `Which expression matches the words?\n\n*${tp.w}*`, ...ch,
          hints: ["What must happen first? Put that part in brackets if needed.", "'Then' tells you the order of the steps."],
          steps: [`The words describe ${m(tp.tex)}.`, `Its value is ${evalTree(parseExpr(tp.js))}.`],
          data: { mode, js: tp.js },
        };
      }
      if (mode === "times") {
        const b3 = b * 3, s = a + b3, k = r.int(2, 12);
        return {
          q: `Without calculating, how many times as large as ${m(`${a} + ${b3}`)} is ${m(`${k} ${T} (${a} + ${b3})`)}?`,
          a: num(k),
          hints: [`The second expression multiplies the whole of ${m(`${a} + ${b3}`)} by a number.`, "Which number is it multiplied by?"],
          steps: [`${m(`${k} ${T} (${a} + ${b3})`)} is ${k} groups of ${m(`(${a} + ${b3})`)}, which is ${k} × ${s}.`, `So it is **${k}** times as large.`],
          data: { mode, k, s },
        };
      }
      const use = mode === "eval3" ? TPL3 : tp;
      const val = evalTree(parseExpr(use.js));
      return {
        q: `Write an expression for the words and evaluate it.\n\n*${use.w}*`, a: num(val),
        hints: ["Turn each phrase into symbols, using brackets for the part done first.", `The expression is ${m(use.tex)}.`],
        steps: [`Expression: ${m(use.tex)}.`, `Value: **${val}**.`],
        data: { mode, js: use.js },
      };
    },
  },
};

/* ================================================================ FRACTIONS */

const fv = (n, d) => frac(n, d);
const ftexMixed = (f) => fMixedTex(frac(f));
// Answer for a fraction result: simplest form value; mixed display when > 1.
function fracAns(f, simplest = true) {
  const g = frac(f);
  const extra = { simplest };
  if (Math.abs(g.n) > g.d && g.d !== 1) { extra.mixed = true; }
  if (g.d === 1) return num(g.n);
  return { kind: "frac", n: g.n, d: g.d, ...extra };
}
function simplifySteps(n, d) {
  const g = gcd(n, d);
  const out = [];
  if (g > 1) out.push(`Simplify: divide the numerator and denominator by ${g}: ${m(`${ft(n, d)} = ${fTex(frac(n, d))}`)}.`);
  const f = frac(n, d);
  if (f.d !== 1 && Math.abs(f.n) > f.d) out.push(`As a mixed number: ${m(`${fTex(f)} = ${fMixedTex(f)}`)}.`);
  return out;
}
const fracSide = (n, d, bn, bd) => (d === 1 && !bd ? (bn ? BL : String(n)) : `\\frac{${bn ? BL : n}}{${bd ? BL : d}}`);

// Decimal helpers on scaled integers: {i, k} means i / 10^k.
const dStr = (i, k) => {
  const neg = i < 0; i = Math.abs(i);
  const s = String(i).padStart(k + 1, "0");
  const out = k ? s.slice(0, s.length - k) + "." + s.slice(s.length - k) : s;
  return (neg ? "-" : "") + out;
};
const dVal = (i, k) => Number(dStr(i, k));
const trimDec = (s) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

const G3 = {
  "el.fracIdentify": {
    lesson: [
      "A fraction names equal parts of a whole. The **denominator** (bottom) tells how many equal parts the whole is cut into. The **numerator** (top) tells how many of those parts we are talking about.",
      "A **unit fraction** has numerator 1, like $\\frac{1}{4}$: one of four equal parts.",
      "$\\frac{3}{4}$ means three parts that are each $\\frac{1}{4}$, so $\\frac{3}{4} = \\frac{1}{4} + \\frac{1}{4} + \\frac{1}{4}$.",
      "The parts must be **equal** in size for the fraction to make sense.",
    ].join("\n\n"),
    gen(r, level) {
      const d = r.int(...L(level, [[2, 4], [2, 8], [2, 6], [3, 8], [4, 12]]));
      const n = level <= 2 ? 1 : r.int(level === 5 ? 2 : 1, d - 1);
      const mode = level >= 4 && r.chance(0.4) ? "units" : "name";
      const vis = r.chance() || d > 8 ? { type: "fracbar", n, d } : { type: "fraccircle", n, d };
      if (mode === "units") {
        return {
          q: `How many copies of ${m(ft(1, d))} make ${m(ft(n, d))}?`, a: num(n), visual: vis,
          hints: [`${m(ft(n, d))} is built from parts that are each ${m(ft(1, d))}.`, "The numerator counts those parts."],
          steps: [`${m(`${ft(n, d)} = ${Array(n).fill(ft(1, d)).join(" + ")}`)}.`, `That is **${n}** copies.`],
          data: { n, d, mode },
        };
      }
      return {
        q: `What fraction of the shape is shaded?`, a: { kind: "frac", n, d, simplest: false }, visual: vis,
        hints: ["Count the equal parts in the whole: that is the denominator.", "Count the shaded parts: that is the numerator."],
        steps: [`The whole has ${d} equal parts and ${n} ${n === 1 ? "is" : "are"} shaded.`, `Shaded fraction: ${m(ft(n, d))}.`],
        data: { n, d, mode },
      };
    },
  },

  "el.fracNumberLine": {
    lesson: [
      "On a number line, the space from 0 to 1 is the whole. Split it into equal parts to show fractions.",
      "If the space from 0 to 1 is cut into 4 equal parts, each jump is $\\frac{1}{4}$. Three jumps from 0 land on $\\frac{3}{4}$.",
      "Past 1 the counting continues: $\\frac{5}{4}$ is five quarter-jumps from 0, the same point as $1\\frac{1}{4}$.",
    ].join("\n\n"),
    gen(r, level) {
      const d = r.int(...L(level, [[2, 4], [2, 6], [3, 8], [2, 6], [3, 8]]));
      const max = L(level, [1, 1, 1, 2, 3]);
      let n = r.int(1, d * max - 1);
      if (n % d === 0) n = n + 1 < d * max ? n + 1 : n - 1;
      return {
        q: `What fraction is at point **A** on the number line?`,
        a: { kind: "frac", n, d, simplest: false, ...(n > d ? { mixed: true } : {}) },
        visual: { type: "numberline", min: 0, max, step: 1 / d, labelEvery: d, points: [{ x: n / d, label: "A" }] },
        hints: [`Count the equal spaces between 0 and 1. There are ${d}, so each is ${m(ft(1, d))}.`, `Count the jumps from 0 to A.`],
        steps: [`Each space is ${m(ft(1, d))}.`, `A is ${n} spaces from 0, so A is at ${m(ft(n, d))}${n > d ? ` ${m(`= ${mixT(Math.floor(n / d), n % d, d)}`)}` : ""}.`],
        data: { n, d, max },
      };
    },
  },

  "el.fracEquiv": {
    lesson: [
      "**Equivalent fractions** name the same amount with different numbers: $\\frac{1}{2} = \\frac{2}{4} = \\frac{4}{8}$.",
      "Multiply (or divide) the numerator **and** the denominator by the same number and you get an equivalent fraction. Cutting every piece into 3 smaller pieces triples both numbers but keeps the amount.",
      "Whole numbers are fractions too: $3 = \\frac{3}{1} = \\frac{12}{4}$, and $\\frac{6}{6} = 1$.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 3;
      let ln, ld, rn, rd, blank;
      if (g === 3 && level >= 4) {
        const d = r.pick([2, 3, 4, 6, 8]), w = r.int(1, level === 5 ? 6 : 4);
        if (r.chance()) { ln = w; ld = 1; rn = w * d; rd = d; blank = "rn"; }
        else { ln = w * d; ld = d; rn = w; rd = 1; blank = "rn"; }
      } else {
        let d, k;
        if (g === 3) { [d, k] = r.pick([[2, 2], [2, 3], [2, 4], [3, 2], [4, 2]]); }
        else { d = r.int(2, L(level, [6, 8, 10, 12, 12])); k = r.int(2, L(level, [3, 5, 6, 8, 10])); }
        let n = r.int(1, d - 1);
        while (gcd(n, d) !== 1) n--;
        if (n < 1) n = 1;
        const mode = g === 3 ? L(level, ["upN", "upD", "downN"]) : L(level, ["upN", "upD", "downN", "downD", r.pick(["upN", "upD", "downN", "downD"])]);
        if (mode.startsWith("up")) { ln = n; ld = d; rn = n * k; rd = d * k; }
        else { ln = n * k; ld = d * k; rn = n; rd = d; }
        blank = mode.endsWith("N") ? "rn" : "rd";
      }
      const ans = { rn, rd }[blank];
      const k = rd >= ld ? rd / ld : ld / rd;
      const up = rd >= ld;
      return {
        q: `Fill in the missing number to make the fractions equivalent.\n\n${m(`${fracSide(ln, ld)} = ${fracSide(rn, rd, blank === "rn", blank === "rd")}`)}`,
        a: num(ans),
        visual: g === 3 && ld <= 8 && rd <= 8 && ld > 1 && rd > 1 && level <= 3 ? { type: "fracbar", n: ln, d: ld, bars: [{ n: ln, d: ld }, { n: rn, d: rd }] } : undefined,
        hints: [ld === 1 || rd === 1 ? "A whole number w equals w × d parts of size 1/d." : `Compare the numbers you know: what was ${up ? "multiplied" : "divided"} to get from one to the other?`, ld === 1 || rd === 1 ? "Use multiplication or division by the denominator." : `${up ? "Multiply" : "Divide"} both numerator and denominator by ${k}.`],
        steps: ld === 1 || rd === 1
          ? [ld === 1 ? `${ln} wholes, each cut into ${rd} parts, make ${m(`${ln} ${T} ${rd} = ${ln * rd}`)} parts.` : `${m(`${ln} ${DV} ${ld} = ${ln / ld}`)} wholes.`, `Answer: **${ans}**.`]
          : [`${up ? "Multiply" : "Divide"} the top and bottom by ${k}: ${m(`${ft(ln, ld)} = ${ft(rn, rd)}`)}.`, `The missing number is **${ans}**.`],
        data: { ln, ld, rn, rd, blank },
      };
    },
  },

  "el.fracCompare": {
    lesson: (p) => [
      "**Same denominator:** the parts are the same size, so more parts means more. $\\frac{5}{8} > \\frac{3}{8}$.",
      "**Same numerator:** the same number of parts, but bigger parts win. Fewer pieces in the whole means bigger pieces, so $\\frac{3}{4} > \\frac{3}{8}$.",
      p && p.mode === "unlike"
        ? "**Different numerators and denominators:** rewrite both with a common denominator, or compare each with a benchmark like $\\frac{1}{2}$. $\\frac{2}{5}$ is less than a half and $\\frac{4}{7}$ is more, so $\\frac{2}{5} < \\frac{4}{7}$."
        : "Fractions can only be compared fairly when they refer to the same size whole.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const unlike = p.mode === "unlike";
      let a, b, how;
      if (!unlike) {
        const dens = level <= 3 ? [2, 3, 4, 6, 8] : [2, 3, 4, 5, 6, 8, 10, 12];
        how = L(level, ["den", "num", r.pick(["den", "num"]), r.pick(["den", "num"]), r.pick(["den", "num", "eq"])]);
        if (how === "den") { const d = r.pick(dens.filter((x) => x > 2)); const [x, y] = r.sample(Array.from({ length: d - 1 }, (_, i) => i + 1), 2); a = [x, d]; b = [y, d]; }
        else if (how === "num") { const [d1, d2] = r.sample(dens, 2); const n = r.int(1, Math.min(d1, d2) - 1 || 1); a = [n, d1]; b = [n, d2]; }
        else { const d = r.pick([2, 3, 4]), k = r.int(2, 3), n = r.int(1, d - 1); a = [n, d]; b = [n * k, d * k]; }
      } else {
        how = L(level, ["mult", "small", "bench", "general", "general"]);
        if (how === "mult") { const d = r.pick([2, 3, 4, 5, 6]), k = r.int(2, 3); const D = d * k; a = [r.int(1, d - 1), d]; b = [r.int(1, D - 1), D]; }
        else if (how === "small") { const [d1, d2] = r.sample([2, 3, 4, 5], 2); a = [r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2]; }
        else if (how === "bench") { const d1 = r.pick([5, 7, 9]), d2 = r.pick([6, 8, 10, 12]); a = [r.int(1, Math.floor(d1 / 2)), d1]; b = [r.int(Math.floor(d2 / 2) + 1, d2 - 1), d2]; if (r.chance()) [a, b] = [b, a]; }
        else { const [d1, d2] = r.sample([3, 4, 5, 6, 8, 10, 12], 2); a = [r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2]; if (level === 5 && r.chance(0.15)) { const k = r.int(2, 3); b = [a[0] * k, a[1] * k]; } }
        if (r.chance()) [a, b] = [b, a];
      }
      const c = fCmp(fv(a[0], a[1]), fv(b[0], b[1]));
      const sym = c < 0 ? "<" : c > 0 ? ">" : "=";
      const D = lcm(a[1], b[1]);
      const steps = a[1] === b[1]
        ? [`Same denominator: compare numerators ${a[0]} and ${b[0]}.`]
        : a[0] === b[0]
          ? [`Same numerator: the fraction with the smaller denominator has bigger parts.`]
          : [`Common denominator ${D}: ${m(`${ft(a[0], a[1])} = ${ft(a[0] * D / a[1], D)}`)} and ${m(`${ft(b[0], b[1])} = ${ft(b[0] * D / b[1], D)}`)}.`];
      steps.push(`${m(`${ft(a[0], a[1])} ${sym} ${ft(b[0], b[1])}`)}.`);
      return {
        q: `Compare. Write >, < or =.\n\n${m(`${ft(a[0], a[1])} \\ ${BL} \\ ${ft(b[0], b[1])}`)}`,
        a: { kind: "compare", value: sym }, keypad: "compare",
        visual: !unlike && level <= 3 ? { type: "fracbar", n: a[0], d: a[1], bars: [{ n: a[0], d: a[1] }, { n: b[0], d: b[1] }] } : undefined,
        hints: [a[1] === b[1] ? "The pieces are the same size. Which has more pieces?" : a[0] === b[0] ? "Same number of pieces. Which pieces are bigger?" : `Rewrite both fractions with denominator ${D}.`, steps[0]],
        steps, data: { a, b },
      };
    },
  },

  "el.fracAddSub": {
    lesson: (p) => (p && p.like
      ? [
        "To add or subtract fractions with the **same denominator**, add or subtract the numerators and keep the denominator. The size of the pieces does not change.",
        "$\\frac{3}{8} + \\frac{4}{8} = \\frac{7}{8}$ and $\\frac{7}{10} - \\frac{2}{10} = \\frac{5}{10}$.",
        "If the answer is more than 1 you can write it as a mixed number: $\\frac{5}{6} + \\frac{3}{6} = \\frac{8}{6} = 1\\frac{2}{6}$.",
      ]
      : [
        "Fractions with **different denominators** have different-sized pieces, so first rename them with a **common denominator**. The least common multiple of the denominators is the easiest choice.",
        "$\\frac{2}{3} + \\frac{1}{4}$: the common denominator is 12. $\\frac{8}{12} + \\frac{3}{12} = \\frac{11}{12}$.",
        "Then add or subtract the numerators, and simplify the result. Write answers greater than 1 as mixed numbers if you like.",
      ]).join("\n\n"),
    gen(r, level, p = {}) {
      const op = p.op || "add";
      let a, b;
      if (p.like) {
        const d = r.int(...L(level, [[3, 6], [4, 8], [5, 10], [6, 12], [6, 12]]));
        const allowOver = level >= 4;
        let n1 = r.int(1, d - 1), n2 = r.int(1, d - 1);
        if (op === "add" && !allowOver) { n1 = r.int(1, d - 2); n2 = r.int(1, d - n1 - 1); }
        if (op === "add" && allowOver && level === 5) { n1 = r.int(Math.ceil(d / 2), d + 3); }
        if (op === "sub") { if (level === 5) n1 = r.int(d, 2 * d - 1); if (n2 >= n1) [n1, n2] = [n2 + 1, Math.max(1, n1)]; if (n2 >= n1) n2 = n1 - 1; if (n2 < 1) { n1 = 2; n2 = 1; } }
        a = [n1, d]; b = [n2, d];
      } else {
        let d1, d2;
        const lv = L(level, ["mult", "small", "gen", "gen", "big"]);
        if (lv === "mult") { d1 = r.pick([2, 3, 4, 5]); d2 = d1 * r.int(2, 3); }
        else if (lv === "small") [d1, d2] = r.sample([2, 3, 4, 5], 2);
        else if (lv === "gen") { [d1, d2] = r.sample([2, 3, 4, 5, 6, 8, 10], 2); }
        else [d1, d2] = r.sample([3, 4, 5, 6, 7, 8, 9, 10, 12], 2);
        if (r.chance()) [d1, d2] = [d2, d1];
        a = [r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2];
        if (op === "add" && level <= 2) {
          for (let t = 0; t < 20 && fCmp(fAdd(fv(...a), fv(...b)), frac(1)) >= 0; t++) { a = [r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2]; }
        }
        if (op === "sub") { if (fCmp(fv(...a), fv(...b)) < 0) [a, b] = [b, a]; if (fCmp(fv(...a), fv(...b)) === 0) a = [a[0] + a[1], a[1]]; }
      }
      const fa_ = fv(...a), fb_ = fv(...b);
      const res = op === "add" ? fAdd(fa_, fb_) : fSub(fa_, fb_);
      const sym = op === "add" ? "+" : "-";
      const D = lcm(a[1], b[1]);
      const an = a[0] * D / a[1], bn = b[0] * D / b[1], rn = op === "add" ? an + bn : an - bn;
      const steps = [];
      if (a[1] !== b[1]) steps.push(`Common denominator: ${D}. ${m(`${ft(a[0], a[1])} = ${ft(an, D)}`)} and ${m(`${ft(b[0], b[1])} = ${ft(bn, D)}`)}.`);
      steps.push(`${op === "add" ? "Add" : "Subtract"} the numerators: ${m(`${ft(an, D)} ${sym} ${ft(bn, D)} = ${ft(rn, D)}`)}.`);
      steps.push(...simplifySteps(rn, D));
      steps.push(`Answer: ${m(rn % D === 0 ? String(rn / D) : ftexMixed(res))}.`);
      return {
        q: `${op === "add" ? "Add" : "Subtract"}.${p.like ? "" : " Give your answer in simplest form."}\n\n${m(`${ft(a[0], a[1])} ${sym} ${ft(b[0], b[1])} = ${BL}`)}`,
        a: fracAns(res, !p.like),
        hints: [a[1] === b[1] ? "The denominators match, so the pieces are the same size." : `Find a common denominator for ${a[1]} and ${b[1]}: try ${D}.`, steps[0]],
        steps, data: { op, a, b },
      };
    },
  },

  "el.mixedImproper": {
    lesson: [
      "A **mixed number** like $2\\frac{3}{5}$ has a whole-number part and a fraction part. An **improper fraction** like $\\frac{13}{5}$ has a numerator at least as big as its denominator.",
      "**Mixed → improper:** each whole is $\\frac{5}{5}$, so 2 wholes are $\\frac{10}{5}$. Add the 3 fifths: $\\frac{13}{5}$. Shortcut: whole × denominator + numerator.",
      "**Improper → mixed:** divide the numerator by the denominator. $13 \\div 5 = 2$ R 3, so $\\frac{13}{5} = 2\\frac{3}{5}$.",
    ].join("\n\n"),
    gen(r, level) {
      const d = r.int(...L(level, [[2, 4], [2, 6], [3, 8], [4, 10], [5, 12]]));
      const w = r.int(1, L(level, [3, 4, 6, 9, 12]));
      const n = r.int(1, d - 1);
      const toImp = r.chance();
      const N = w * d + n;
      if (toImp) {
        return {
          q: `Write ${m(mixT(w, n, d))} as an improper fraction. What is the numerator?\n\n${m(`${mixT(w, n, d)} = \\frac{${BL}}{${d}}`)}`,
          a: num(N),
          hints: [`Each whole is ${m(ft(d, d))}.`, `Work out ${m(`${w} ${T} ${d} + ${n}`)}.`],
          steps: [`${w} wholes = ${m(ft(w * d, d))}.`, `${m(`${ft(w * d, d)} + ${ft(n, d)} = ${ft(N, d)}`)}. The numerator is **${N}**.`],
          data: { w, n, d, dir: "toImproper" },
        };
      }
      return {
        q: `Write ${m(ft(N, d))} as a mixed number.`,
        a: { kind: "frac", n: frac(N, d).n, d: frac(N, d).d, mixed: true, mixedOnly: true, simplest: false, display: m(mixT(w, n, d)) },
        hints: [`How many whole groups of ${d} are in ${N}?`, `${m(`${N} ${DV} ${d} = ${w}`)} remainder ${n}.`],
        steps: [`${m(`${N} ${DV} ${d} = ${w}`)} R ${n}.`, `So ${m(`${ft(N, d)} = ${mixT(w, n, d)}`)}.`],
        data: { w, n, d, dir: "toMixed" },
      };
    },
  },

  "el.mixedAddSub": {
    lesson: (p) => [
      "To add mixed numbers, add the whole numbers and add the fractions. If the fractions add to more than 1, regroup: $\\frac{7}{6} = 1\\frac{1}{6}$, so carry the 1 to the wholes.",
      "To subtract, subtract the fractions and then the wholes. If the first fraction is too small, borrow 1 whole: $4\\frac{1}{5} = 3\\frac{6}{5}$.",
      p && p.like ? "Another way: change both to improper fractions, add or subtract, then change back." : "With different denominators, rename the fractions with a common denominator first: $2\\frac{1}{2} + 1\\frac{2}{3} = 2\\frac{3}{6} + 1\\frac{4}{6} = 3\\frac{7}{6} = 4\\frac{1}{6}$.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const op = p.op || r.pick(["add", "sub"]);
      let d1, d2;
      if (p.like) { d1 = d2 = r.int(...L(level, [[3, 6], [4, 8], [4, 10], [5, 12], [6, 12]])); }
      else { [d1, d2] = level <= 2 ? (() => { const x = r.pick([2, 3, 4]); return [x, x * 2]; })() : r.sample(L(level, [[2, 3, 4], [2, 3, 4], [2, 3, 4, 5, 6], [3, 4, 5, 6, 8], [3, 4, 5, 6, 8, 10, 12]]), 2); }
      const wmax = L(level, [4, 5, 7, 9, 12]);
      const regroup = level >= 3;
      let a, b;
      for (let t = 0; t < 60; t++) {
        a = [r.int(1, wmax), r.int(1, d1 - 1), d1]; b = [r.int(1, wmax), r.int(1, d2 - 1), d2];
        const fa1 = fv(a[1], a[2]), fb1 = fv(b[1], b[2]);
        if (op === "sub") {
          if (a[0] < b[0] || (a[0] === b[0])) { a[0] = b[0] + r.int(1, 3); }
          const needBorrow = fCmp(fa1, fb1) < 0;
          if (!regroup && needBorrow) continue;
          if (regroup && level >= 4 && !needBorrow && t < 40) continue;
        } else {
          const over = fCmp(fAdd(fa1, fb1), frac(1)) >= 0;
          if (!regroup && over) continue;
          if (regroup && level >= 4 && !over && t < 40) continue;
        }
        break;
      }
      const A = fAdd(frac(a[0]), fv(a[1], a[2])), B = fAdd(frac(b[0]), fv(b[1], b[2]));
      const res = op === "add" ? fAdd(A, B) : fSub(A, B);
      const D = lcm(d1, d2);
      const an = a[1] * D / d1, bn = b[1] * D / d2;
      const sym = op === "add" ? "+" : "-";
      const steps = [];
      if (d1 !== d2) steps.push(`Rename with denominator ${D}: ${m(`${mixT(a[0], an, D)} ${sym} ${mixT(b[0], bn, D)}`)}.`);
      if (op === "add") {
        steps.push(`Wholes: ${m(`${a[0]} + ${b[0]} = ${a[0] + b[0]}`)}. Fractions: ${m(`${ft(an, D)} + ${ft(bn, D)} = ${ft(an + bn, D)}`)}.`);
        if (an + bn >= D) steps.push(`${m(ft(an + bn, D))} is at least 1 whole, so regroup: ${m(`${a[0] + b[0]} + ${mixT(1, an + bn - D, D)} = ${mixT(a[0] + b[0] + 1, an + bn - D, D)}`)}.`);
      } else {
        if (an < bn) steps.push(`${m(ft(an, D))} is less than ${m(ft(bn, D))}, so borrow 1 whole: ${m(`${mixT(a[0], an, D)} = ${mixT(a[0] - 1, an + D, D)}`)}.`);
        const top = an < bn ? an + D : an, wt = an < bn ? a[0] - 1 : a[0];
        steps.push(`Wholes: ${m(`${wt} - ${b[0]} = ${wt - b[0]}`)}. Fractions: ${m(`${ft(top, D)} - ${ft(bn, D)} = ${ft(top - bn, D)}`)}.`);
      }
      steps.push(`Answer: ${m(ftexMixed(res))}${p.like ? "" : " (simplest form)"}.`);
      return {
        q: `${op === "add" ? "Add" : "Subtract"}. Write your answer as a mixed number${p.like ? "" : " in simplest form"}.\n\n${m(`${mixT(...a)} ${sym} ${mixT(...b)} = ${BL}`)}`,
        a: { ...fracAns(res, !p.like), ...(res.d !== 1 && res.n > res.d ? { mixed: true } : {}) },
        hints: [d1 !== d2 ? `First give both fractions the denominator ${D}.` : op === "add" ? "Add the whole numbers, then add the fractions." : "Subtract the fractions, then the whole numbers.", steps[0]],
        steps, data: { op, a, b },
      };
    },
  },

  "el.fracMult": {
    lesson: (p) => (p && p.whole
      ? [
        "Multiplying a fraction by a whole number is repeated addition: $3 \\times \\frac{2}{5} = \\frac{2}{5} + \\frac{2}{5} + \\frac{2}{5} = \\frac{6}{5}$.",
        "Shortcut: multiply the whole number by the numerator and keep the denominator. $4 \\times \\frac{3}{8} = \\frac{12}{8}$, which is $1\\frac{4}{8}$ (or $1\\frac{1}{2}$).",
        "Thinking of $\\frac{3}{8}$ as $3 \\times \\frac{1}{8}$ shows why: four groups of three eighths is twelve eighths.",
      ]
      : [
        "To multiply two fractions, multiply the numerators and multiply the denominators: $\\frac{2}{3} \\times \\frac{4}{5} = \\frac{8}{15}$.",
        "Picture it: $\\frac{2}{3}$ of $\\frac{4}{5}$ of a rectangle. Split one way into fifths and the other into thirds. The overlap is 8 of the 15 small pieces.",
        "You can simplify before multiplying by cancelling common factors between any numerator and any denominator. With mixed numbers, change them to improper fractions first.",
      ]).join("\n\n"),
    gen(r, level, p = {}) {
      let a, b, mode;
      if (p.whole) {
        const d = r.int(...L(level, [[2, 5], [3, 8], [3, 10], [4, 12], [5, 12]]));
        const n = level <= 1 ? 1 : r.int(1, d - 1);
        const w = r.int(2, L(level, [5, 6, 9, 10, 12]));
        a = [w, 1]; b = [n, d]; mode = "whole";
      } else {
        mode = L(level, ["unit", "proper", "proper", "whole", "mixed"]);
        if (mode === "unit") { a = [1, r.int(2, 6)]; b = [1, r.int(2, 6)]; }
        else if (mode === "proper") { const d1 = r.int(2, L(level, [6, 6, 10])), d2 = r.int(2, L(level, [6, 6, 10])); a = [r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2]; }
        else if (mode === "whole") { const d = r.int(3, 12); a = [r.int(2, 12), 1]; b = [r.int(1, d - 1), d]; }
        else { const d1 = r.int(2, 6), d2 = r.int(2, 8); const w1 = r.int(1, 3); a = [w1 * d1 + r.int(1, d1 - 1), d1]; b = [r.int(1, d2 - 1), d2]; }
      }
      const res = fMul(fv(...a), fv(...b));
      const show = (x) => (x[1] === 1 ? String(x[0]) : mode === "mixed" && x === a ? mixT(Math.floor(x[0] / x[1]), x[0] % x[1], x[1]) : ft(x[0], x[1]));
      const pn = a[0] * b[0], pd = a[1] * b[1];
      const steps = [];
      if (mode === "mixed") steps.push(`Change the mixed number to an improper fraction: ${m(`${show(a)} = ${ft(a[0], a[1])}`)}.`);
      steps.push(`Multiply numerators and denominators: ${m(`${a[1] === 1 ? a[0] : ft(a[0], a[1])} ${T} ${ft(b[0], b[1])} = ${ft(pn, pd)}`)}.`);
      steps.push(...simplifySteps(pn, pd));
      steps.push(`Answer: ${m(pn % pd === 0 ? String(pn / pd) : ftexMixed(res))}.`);
      return {
        q: `Multiply.${p.whole ? "" : " Give your answer in simplest form."}\n\n${m(`${show(a)} ${T} ${show(b)} = ${BL}`)}`,
        a: fracAns(res, !p.whole),
        visual: mode === "unit" || (mode === "proper" && level <= 2 && a[1] <= 6 && b[1] <= 6)
          ? { type: "grid", rows: b[1], cols: a[1], shaded: (() => { const s = []; for (let i = 0; i < b[0]; i++) for (let j = 0; j < a[0]; j++) s.push([i, j]); return s; })() }
          : undefined,
        hints: [p.whole ? `Think of it as ${a[0]} groups of ${m(ft(b[0], b[1]))}.` : "Multiply the numerators together and the denominators together.", steps[mode === "mixed" ? 1 : 0]],
        steps, data: { a, b, mode },
      };
    },
  },

  "el.fracDiv": {
    lesson: [
      "**Unit fraction ÷ whole number:** sharing a piece makes smaller pieces. $\\frac{1}{3} \\div 4$ means splitting a third into 4 equal parts; each is $\\frac{1}{12}$ of the whole. So $\\frac{1}{3} \\div 4 = \\frac{1}{12}$.",
      "**Whole number ÷ unit fraction:** how many small pieces fit? $5 \\div \\frac{1}{4}$ asks how many quarters are in 5 wholes. Each whole has 4, so $5 \\times 4 = 20$.",
      "Check with multiplication: $\\frac{1}{12} \\times 4 = \\frac{1}{3}$ and $20 \\times \\frac{1}{4} = 5$.",
    ].join("\n\n"),
    gen(r, level) {
      const mode = level === 1 ? "unitByWhole" : level === 2 ? "wholeByUnit" : r.pick(["unitByWhole", "wholeByUnit"]);
      const d = r.int(2, L(level, [5, 6, 8, 10, 12])), w = r.int(2, L(level, [5, 6, 8, 10, 12]));
      const story = level >= 4;
      const n = who(r);
      if (mode === "unitByWhole") {
        const q = story ? `${n} has ${m(ft(1, d))} of a pan of lasagne and shares it equally among ${w} people. What fraction of the whole pan does each person get?` : `Divide.\n\n${m(`${ft(1, d)} ${DV} ${w} = ${BL}`)}`;
        return {
          q, a: fracAns(fv(1, d * w)),
          hints: [`Splitting ${m(ft(1, d))} into ${w} equal parts makes each part smaller.`, `There will be ${m(`${d} ${T} ${w}`)} such parts in the whole.`],
          steps: [`Each of the ${d} pieces is cut into ${w}, so the whole has ${d * w} equal parts.`, `${m(`${ft(1, d)} ${DV} ${w} = ${ft(1, d * w)}`)}. Check: ${m(`${ft(1, d * w)} ${T} ${w} = ${ft(w, d * w)} = ${fTex(frac(1, d))}`)}.`],
          data: { mode, d, w },
        };
      }
      const q = story ? `${n} has ${w} kg of rice and fills bags that each hold ${m(ft(1, d))} kg. How many bags can ${n} fill?` : `Divide.\n\n${m(`${w} ${DV} ${ft(1, d)} = ${BL}`)}`;
      return {
        q, a: num(w * d),
        hints: [`How many pieces of size ${m(ft(1, d))} fit in 1 whole?`, `There are ${d} in each whole, and there are ${w} wholes.`],
        steps: [`Each whole holds ${d} pieces of size ${m(ft(1, d))}.`, `${m(`${w} ${DV} ${ft(1, d)} = ${w} ${T} ${d} = ${w * d}`)}.`],
        data: { mode, d, w },
      };
    },
  },

  "el.simplify": {
    lesson: [
      "A fraction is in **simplest form** when the numerator and denominator have no common factor except 1.",
      "To simplify, divide both by a common factor. Using the **greatest** common factor finishes in one step: $\\frac{18}{24}$, the GCF is 6, so $\\frac{18}{24} = \\frac{3}{4}$.",
      "You can also simplify in stages: $\\frac{18}{24} = \\frac{9}{12} = \\frac{3}{4}$. Keep going until no common factor is left.",
    ].join("\n\n"),
    gen(r, level) {
      const b = r.int(2, L(level, [5, 8, 10, 12, 12])); let a = r.int(1, b - 1);
      while (gcd(a, b) !== 1) a--;
      const g = r.int(...L(level, [[2, 2], [2, 3], [2, 5], [3, 9], [6, 12]]));
      const n = a * g, d = b * g;
      return {
        q: `Write ${m(ft(n, d))} in simplest form.`, a: fa(frac(n, d), { simplest: true }),
        hints: [`Find a number that divides both ${n} and ${d}.`, `The greatest common factor of ${n} and ${d} is ${gcd(n, d)}.`],
        steps: [`GCF of ${n} and ${d} is ${gcd(n, d)}.`, `${m(`${ft(n, d)} = \\frac{${n} ${DV} ${gcd(n, d)}}{${d} ${DV} ${gcd(n, d)}} = ${ft(a, b)}`)}.`],
        data: { n, d },
      };
    },
  },

  "el.fracWord": {
    lesson: (p) => [
      "Fraction word problems use the same operations as whole-number problems. Decide first whether you are combining (add), comparing or taking away (subtract), making equal groups (multiply) or sharing (divide).",
      "'Of' usually means multiply: $\\frac{2}{3}$ of 12 is $\\frac{2}{3} \\times 12 = 8$.",
      p && p.grade === 5 ? "Sharing a fraction among people is division: $\\frac{1}{2}$ of a pizza shared by 3 friends is $\\frac{1}{2} \\div 3 = \\frac{1}{6}$ of the pizza each." : "Label your answer with the units from the story (miles, cups, hours…).",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 4;
      const n = who(r);
      const ts = g === 4 ? L(level, [["addLike"], ["addLike", "subLike"], ["subLike", "mulWhole"], ["mulWhole", "addLike", "subLike"], ["mulWhole", "mixedAdd"]]) : L(level, [["addUnlike"], ["addUnlike", "subUnlike"], ["ofWhole", "subUnlike"], ["ofFrac", "divShare", "ofWhole"], ["ofFrac", "divShare", "wholeDiv", "subUnlike"]]);
      const t = r.pick(ts);
      let q, res, data, steps;
      const dmax = L(level, [6, 8, 10, 12, 12]);
      if (t === "addLike" || t === "subLike") {
        const d = r.int(3, dmax); let x = r.int(1, d - 1), y = r.int(1, d - 1);
        if (t === "subLike" && y >= x) [x, y] = [Math.max(x, y), Math.min(x, y)];
        if (x === y && t === "subLike") { x = d - 1; y = Math.max(1, Math.floor(d / 3)); if (y >= x) y = x - 1; }
        res = t === "addLike" ? fv(x + y, d) : fv(x - y, d);
        q = t === "addLike" ? `${n} walked ${m(ft(x, d))} mile to the park and then ${m(ft(y, d))} mile to the library. How far did ${n} walk in all?`
          : `A jug held ${m(ft(x, d))} litre of lemonade. ${n} poured out ${m(ft(y, d))} litre. How much lemonade is left in the jug?`;
        steps = [`${m(`${ft(x, d)} ${t === "addLike" ? "+" : "-"} ${ft(y, d)} = ${ft(t === "addLike" ? x + y : x - y, d)}`)}.`];
        data = { t, a: [x, d], b: [y, d] };
      } else if (t === "mulWhole") {
        const d = r.int(2, dmax), x = r.int(1, d - 1), w = r.int(2, 9);
        res = fv(w * x, d);
        q = `A recipe uses ${m(ft(x, d))} cup of oats for one batch. ${n} makes ${w} batches. How many cups of oats are needed?`;
        steps = [`${m(`${w} ${T} ${ft(x, d)} = ${ft(w * x, d)}`)}.`];
        data = { t, a: [w, 1], b: [x, d] };
      } else if (t === "mixedAdd") {
        const d = r.int(3, dmax), w1 = r.int(1, 5), w2 = r.int(1, 5), x = r.int(1, d - 1), y = r.int(1, d - 1);
        res = fAdd(fv(w1 * d + x, d), fv(w2 * d + y, d));
        q = `A carpenter cuts a board ${m(mixT(w1, x, d))} feet long and another ${m(mixT(w2, y, d))} feet long. What is their total length?`;
        steps = [`Add wholes and fractions: ${m(`${w1 + w2} + ${ft(x + y, d)}`)}.`];
        data = { t, a: [w1 * d + x, d], b: [w2 * d + y, d] };
      } else if (t === "addUnlike" || t === "subUnlike") {
        let [d1, d2] = r.sample([2, 3, 4, 5, 6, 8, 10, 12].filter((x) => x <= dmax), 2);
        let A = [r.int(1, d1 - 1), d1], B = [r.int(1, d2 - 1), d2];
        if (t === "subUnlike" && fCmp(fv(...A), fv(...B)) <= 0) { [A, B] = [B, A]; if (fCmp(fv(...A), fv(...B)) === 0) A = [A[1] - 0, A[1]]; }
        res = t === "addUnlike" ? fAdd(fv(...A), fv(...B)) : fSub(fv(...A), fv(...B));
        const D = lcm(A[1], B[1]);
        q = t === "addUnlike" ? `${n} spent ${m(ft(...A))} hour reading and ${m(ft(...B))} hour practising piano. How many hours is that altogether?`
          : `${n} had ${m(ft(...A))} of a bag of birdseed and used ${m(ft(...B))} of the bag. What fraction of the bag is left?`;
        steps = [`Common denominator ${D}: ${m(`${ft(A[0] * D / A[1], D)} ${t === "addUnlike" ? "+" : "-"} ${ft(B[0] * D / B[1], D)} = ${ft(t === "addUnlike" ? A[0] * D / A[1] + B[0] * D / B[1] : A[0] * D / A[1] - B[0] * D / B[1], D)}`)}.`];
        data = { t, a: A, b: B };
      } else if (t === "ofWhole") {
        const d = r.int(2, dmax), x = r.int(1, d - 1), W = d * r.int(2, 9);
        res = fv(x * W, d);
        q = `There are ${W} students in the hall and ${m(ft(x, d))} of them are wearing trainers. How many students are wearing trainers?`;
        steps = [`${m(`${ft(x, d)} ${T} ${W} = ${ft(x * W, d)}`)}; or ${W} ÷ ${d} = ${W / d}, then × ${x}.`];
        data = { t, a: [x, d], b: [W, 1] };
      } else if (t === "ofFrac") {
        const d1 = r.int(2, 6), d2 = r.int(2, 8); const A = [r.int(1, d1 - 1), d1], B = [r.int(1, d2 - 1), d2];
        res = fMul(fv(...A), fv(...B));
        q = `${m(ft(...B))} of a garden is planted with vegetables. ${m(ft(...A))} of the vegetable part is carrots. What fraction of the whole garden is carrots?`;
        steps = [`${m(`${ft(...A)} ${T} ${ft(...B)} = ${ft(A[0] * B[0], A[1] * B[1])}`)}.`];
        data = { t, a: A, b: B };
      } else if (t === "divShare") {
        const d = r.int(2, 6), w = r.int(2, 6);
        res = fv(1, d * w);
        q = `${m(ft(1, d))} of a cake is left. ${w} friends share it equally. What fraction of the whole cake does each friend get?`;
        steps = [`${m(`${ft(1, d)} ${DV} ${w} = ${ft(1, d * w)}`)}.`];
        data = { t, a: [1, d], b: [w, 1] };
      } else {
        const d = r.int(2, 8), w = r.int(2, 9);
        res = fv(w * d, 1);
        q = `A ribbon is ${w} metres long. ${n} cuts it into pieces that are each ${m(ft(1, d))} metre long. How many pieces are there?`;
        steps = [`${m(`${w} ${DV} ${ft(1, d)} = ${w} ${T} ${d} = ${w * d}`)}.`];
        data = { t, a: [w, 1], b: [1, d] };
      }
      steps.push(`Answer: ${m(res.d === 1 ? String(res.n) : ftexMixed(res))}${g === 5 ? "" : " (an equivalent form is fine)"}.`);
      return {
        q: q + (g === 5 && res.d !== 1 ? " Give your answer in simplest form." : ""),
        a: fracAns(res, g === 5),
        hints: [{ addLike: "Combine the two amounts: add.", subLike: "Taking some away: subtract.", mulWhole: "Equal groups of a fraction: multiply.", mixedAdd: "Add the whole numbers, then the fractions.", addUnlike: "Add, using a common denominator.", subUnlike: "Subtract, using a common denominator.", ofWhole: "'Of' means multiply.", ofFrac: "A fraction of a fraction: multiply.", divShare: "Sharing equally: divide.", wholeDiv: "How many small pieces fit: divide by the piece size." }[t], steps[0]],
        steps, data,
      };
    },
  },

  "el.decFrac": {
    lesson: (p) => [
      "Decimals are another way to write fractions with denominators 10, 100, 1000. $0.7 = \\frac{7}{10}$, $0.07 = \\frac{7}{100}$, $0.007 = \\frac{7}{1000}$.",
      "Read the decimal aloud to get the fraction: 0.43 is 'forty-three hundredths', so it is $\\frac{43}{100}$.",
      "Tenths can be renamed as hundredths: $\\frac{6}{10} = \\frac{60}{100}$, so 0.6 and 0.60 are equal.",
      p && p.grade === 5 ? "Other fractions can become decimals by finding an equivalent with denominator 10, 100 or 1000: $\\frac{3}{4} = \\frac{75}{100} = 0.75$; $\\frac{3}{8} = \\frac{375}{1000} = 0.375$." : "",
    ].filter(Boolean).join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 4;
      const modes = g === 4 ? L(level, [["toFrac10", "toDec10"], ["toFrac100", "toDec100"], ["tenToHund", "toDec100", "toFrac100"], ["toDec100", "toFrac100", "mixedToDec"], ["mixedToDec", "tenToHund", "toFrac100"]])
        : L(level, [["toFrac1000", "toDec1000"], ["toDec1000", "toFrac1000"], ["fracToDec"], ["fracToDec", "decToSimplest"], ["decToSimplest", "fracToDec", "mixedToDec"]]);
      const mode = r.pick(modes);
      let n, d, w = 0;
      if (mode === "toFrac10" || mode === "toDec10") { d = 10; n = r.int(1, 9); }
      else if (mode === "toFrac100" || mode === "toDec100") { d = 100; n = r.int(1, 99); if (n % 10 === 0) n += r.int(1, 9); if (n > 99) n = 99; }
      else if (mode === "toFrac1000" || mode === "toDec1000") { d = 1000; n = r.int(1, 999); if (n % 10 === 0) n += r.int(1, 9); }
      else if (mode === "tenToHund") { d = 10; n = r.int(1, 9); }
      else if (mode === "mixedToDec") { d = g === 4 ? 100 : 1000; n = r.int(1, g === 4 ? 99 : 999); if (n % 10 === 0) n += 1; w = r.int(1, 20); }
      else { // fracToDec / decToSimplest: denominators that terminate
        d = r.pick(level >= 4 ? [2, 4, 5, 8, 20, 25, 40, 50] : [2, 4, 5, 20, 25, 50]); n = r.int(1, d - 1); while (gcd(n, d) !== 1) n++;
      }
      const val = fAdd(frac(w), frac(n, d));
      const k = String(d).length - 1;
      const s = (w + n / d).toFixed(mode === "fracToDec" || mode === "decToSimplest" ? 3 : k).replace(/0+$/, "").replace(/\.$/, "");
      const ds = (w * d + n) / d;
      if (mode === "tenToHund") {
        return {
          q: `Fill in the blank.\n\n${m(`${ft(n, 10)} = \\frac{${BL}}{100}`)}`, a: num(n * 10),
          hints: ["How many hundredths are in one tenth?", "Multiply the numerator and denominator by 10."],
          steps: [`${m(`${ft(n, 10)} = \\frac{${n} ${T} 10}{10 ${T} 10} = ${ft(n * 10, 100)}`)}.`, `Answer: **${n * 10}**.`],
          data: { mode, n, d: 10, w },
        };
      }
      if (mode.startsWith("toFrac") || mode === "decToSimplest") {
        const simplest = mode === "decToSimplest";
        const ans = simplest ? { ...fa(val, { simplest: true, decimal: false }) } : { kind: "frac", n, d, simplest: false, decimal: false };
        return {
          q: `Write ${m(s)} as a fraction${simplest ? " in simplest form" : ""}.`, a: ans,
          hints: [`What is the place of the last digit of ${s}? That gives the denominator.`, `${m(s)} = ${m(ft(Math.round(Number(s) * 10 ** (s.split(".")[1] || "").length), 10 ** (s.split(".")[1] || "").length))}.`],
          steps: [`${m(s)} is read as ${words(Math.round(Number(s) * 10 ** (s.split(".")[1] || "").length))} ${["", "tenths", "hundredths", "thousandths"][(s.split(".")[1] || "").length]}.`,
            ...(simplest ? simplifySteps(Math.round(Number(s) * 10 ** (s.split(".")[1] || "").length), 10 ** (s.split(".")[1] || "").length).slice(0, 1) : []),
            `Answer: ${m(simplest ? fTex(val) : ft(n, d))}.`],
          data: { mode, n, d, w, s },
        };
      }
      const show = w ? mixT(w, n, d) : ft(n, d);
      const scale = d === 10 || d === 100 || d === 1000 ? 1 : (d === 2 || d === 5 ? 10 / d : d === 4 || d === 20 || d === 25 || d === 50 ? 100 / d : 1000 / d);
      return {
        q: `Write ${m(show)} as a decimal.`, a: num(Number(fmt(ds)), { frac: false }),
        hints: [scale === 1 ? `The denominator ${d} tells you the last digit is in the ${["", "tenths", "hundredths", "thousandths"][k]} place.` : `Find an equivalent fraction with denominator 10, 100 or 1000: multiply by ${scale}.`, scale === 1 ? `${n} ${["", "tenths", "hundredths", "thousandths"][k]}.` : `${m(`${ft(n, d)} = ${ft(n * scale, d * scale)}`)}`],
        steps: [scale === 1 ? `${m(ft(n, d))} is ${n} ${["", "tenths", "hundredths", "thousandths"][k]}.` : `${m(`${ft(n, d)} = ${ft(n * scale, d * scale)}`)}.`, `Answer: **${fmt(ds)}**.`],
        data: { mode, n, d, w },
      };
    },
  },

  "el.decArith": {
    lesson: (p) => ({
      add: ["To add decimals, **line up the decimal points** so that tenths are under tenths, hundredths under hundredths. Fill empty places with zeros.", "Then add as with whole numbers and bring the decimal point straight down: $3.45 + 2.8 = 3.45 + 2.80 = 6.25$."],
      sub: ["To subtract decimals, line up the decimal points and write zeros so both numbers have the same number of places.", "Subtract as with whole numbers, regrouping as needed: $5 - 1.37 = 5.00 - 1.37 = 3.63$."],
      mul: ["To multiply decimals, first ignore the decimal points and multiply as whole numbers.", "Then count the digits after the decimal point in both factors together. The product has that many decimal places: $0.6 \\times 0.4$: $6 \\times 4 = 24$, two places, so $0.24$.", "Estimate to check: $2.1 \\times 3.9$ is about $2 \\times 4 = 8$, so 8.19 is reasonable."],
      div: ["To divide by a whole number, divide as usual and put the decimal point in the quotient straight above the one in the dividend: $7.2 \\div 3 = 2.4$.", "To divide by a decimal, multiply both numbers by 10 (or 100) until the divisor is a whole number. The quotient does not change: $4.8 \\div 0.6 = 48 \\div 6 = 8$."],
    }[(p && p.op) || "add"].join("\n\n")),
    gen(r, level, p = {}) {
      const op = p.op || "add";
      let A, B; // [i, k]
      const wh = L(level, [9, 20, 99, 99, 999]);
      if (op === "add" || op === "sub") {
        const [ka, kb] = L(level, [[1, 1], [r.pick([1, 2]), 2], [2, r.pick([0, 1, 2])], [r.pick([2, 3]), r.pick([1, 3])], [3, r.pick([2, 3])]]);
        A = [r.int(1, wh) * 10 ** ka + r.int(1, 10 ** ka - 1 || 1) * (ka ? 1 : 0), ka];
        B = [r.int(0, wh) * 10 ** kb + (kb ? r.int(1, 10 ** kb - 1) : r.int(1, 9)), kb];
        if (op === "sub") { const K = Math.max(ka, kb); if (A[0] * 10 ** (K - ka) <= B[0] * 10 ** (K - kb)) [A, B] = [B, A]; if (A[0] * 10 ** (K - A[1]) === B[0] * 10 ** (K - B[1])) A = [A[0] + 10 ** A[1], A[1]]; }
      } else if (op === "mul") {
        const kind = L(level, ["tw", "tt", "dw", "ht", "hh"]);
        if (kind === "tw") { A = [r.int(1, 9) + (r.chance(0.3) ? 10 : 0), 1]; B = [r.int(2, 9), 0]; }
        else if (kind === "tt") { A = [r.int(1, 9), 1]; B = [r.int(1, 9), 1]; }
        else if (kind === "dw") { A = [r.int(11, 99), r.pick([1, 2])]; B = [r.int(2, 19), 0]; }
        else if (kind === "ht") { A = [r.int(11, 99), 2]; B = [r.int(2, 9), 1]; }
        else { A = [r.int(11, 99), 1]; B = [r.int(11, 49), 1]; }
      } else {
        const kind = L(level, ["tw", "hw", "wt", "tt", "ht"]);
        let qv, bv; // quotient [i,k], divisor [i,k]
        if (kind === "tw") { bv = [r.int(2, 9), 0]; qv = [r.int(2, 30), 1]; }
        else if (kind === "hw") { bv = [r.int(2, 9), 0]; qv = [r.int(11, 250), 2]; }
        else if (kind === "wt") { bv = [r.int(1, 9), 1]; qv = [r.int(2, 9) * 10, 0]; if (bv[0] === 5 || bv[0] === 2) qv = [r.int(2, 40), 0]; }
        else if (kind === "tt") { bv = [r.int(2, 9), 1]; qv = [r.int(2, 12), 0]; }
        else { bv = [r.int(11, 25), 1]; qv = [r.int(2, 19), r.pick([0, 1])]; }
        // dividend = divisor * quotient
        A = [bv[0] * qv[0], bv[1] + qv[1]];
        B = bv;
        // tidy dividend trailing zeros
        while (A[1] > 0 && A[0] % 10 === 0) A = [A[0] / 10, A[1] - 1];
      }
      const as = dStr(...A), bs = dStr(...B);
      // exact result via rationals
      const fa_ = frac(A[0], 10 ** A[1]), fb_ = frac(B[0], 10 ** B[1]);
      const res = op === "add" ? fAdd(fa_, fb_) : op === "sub" ? fSub(fa_, fb_) : op === "mul" ? fMul(fa_, fb_) : fDiv(fa_, fb_);
      const val = Number(fmt(res.n / res.d, 6));
      const sym = { add: "+", sub: "-", mul: T, div: DV }[op];
      let steps;
      if (op === "add" || op === "sub") {
        const K = Math.max(A[1], B[1]);
        const pa = Number(as).toFixed(K), pb = Number(bs).toFixed(K);
        steps = [`Line up the decimal points: ${m(`${pa} ${sym} ${pb}`)}.`, `${op === "add" ? "Add" : "Subtract"} as whole numbers (${C(Number(pa.replace(".", "")))} ${sym} ${C(Number(pb.replace(".", "")))} = ${C(Math.round(val * 10 ** K))}) and keep ${K} decimal place${K === 1 ? "" : "s"}.`, `Answer: **${fmt(val)}**.`];
      } else if (op === "mul") {
        steps = [`Multiply without the decimal points: ${m(`${A[0]} ${T} ${B[0]} = ${A[0] * B[0]}`)}.`, `Decimal places: ${A[1]} + ${B[1]} = ${A[1] + B[1]}, so the product is ${m(dStr(A[0] * B[0], A[1] + B[1]))}.`, `Answer: **${fmt(val)}**.`];
      } else {
        const sh = B[1];
        const a2 = Number(fmt(Number(as) * 10 ** sh)), b2 = Number(fmt(Number(bs) * 10 ** sh));
        steps = [sh ? `Multiply both numbers by ${10 ** sh} so the divisor is whole: ${m(`${fmt(a2)} ${DV} ${b2}`)}.` : `The divisor is already a whole number.`, `${m(`${fmt(a2)} ${DV} ${b2} = ${fmt(val)}`)}. Check: ${m(`${fmt(val)} ${T} ${b2} = ${fmt(a2)}`)}.`, `Answer: **${fmt(val)}**.`];
      }
      return {
        q: m(`${as} ${sym} ${bs} = ${BL}`), a: num(val),
        hints: [{ add: "Line up the decimal points first.", sub: "Line up the decimal points and fill in zeros.", mul: "Multiply as whole numbers, then count decimal places.", div: B[1] ? "Make the divisor a whole number by multiplying both numbers by the same power of 10." : "Divide as usual; the decimal point goes straight up into the quotient." }[op], steps[0]],
        steps, data: { op, a: as, b: bs },
      };
    },
  },

  "el.powersOf10": {
    lesson: [
      "Multiplying by 10 makes every digit worth ten times more, so each digit moves one place to the left. Multiplying by 100 moves digits two places, by 1000 three places.",
      "Dividing by 10, 100 or 1000 moves digits to the right by 1, 2 or 3 places. $45.6 \\div 100 = 0.456$.",
      "Exponents count the zeros: $10^{2} = 100$ and $10^{3} = 1000$. So $3.7 \\times 10^{3} = 3{,}700$.",
    ].join("\n\n"),
    gen(r, level) {
      const xk = L(level, [0, 1, r.pick([1, 2]), r.pick([1, 2]), r.pick([1, 2, 3])]);
      const xi = xk === 0 ? r.int(2, 99) : r.int(11, 9999 >> (level < 3 ? 4 : 0)) * 1;
      let I = xi; let K = xk;
      while (K > 0 && I % 10 === 0) { I /= 10; K--; }
      const xs = dStr(I, K);
      const k = r.int(1, level <= 1 ? 2 : 3);
      let op = L(level, ["mul", "mul", r.pick(["mul", "div"]), r.pick(["mul", "div"]), r.pick(["mul", "div"])]);
      if (op === "div" && K + k > 4) op = "mul";
      const expo = level >= 4;
      const missing = level === 5 && r.chance(0.35);
      const p10 = expo ? `10^{${k}}` : C(10 ** k);
      const res = op === "mul" ? fMul(frac(I, 10 ** K), frac(10 ** k)) : fDiv(frac(I, 10 ** K), frac(10 ** k));
      const val = Number(fmt(res.n / res.d, 8));
      const sym = op === "mul" ? T : DV;
      if (missing) {
        return {
          q: `What power of 10 makes this true? Give the exponent.\n\n${m(`${xs} ${sym} 10^{${BL}} = ${fmt(val)}`)}`, a: num(k),
          hints: ["Count how many places each digit moved.", `The digits moved ${k} place${k > 1 ? "s" : ""} to the ${op === "mul" ? "left" : "right"}.`],
          steps: [`From ${xs} to ${fmt(val)}, the digits move ${k} place${k > 1 ? "s" : ""}.`, `So the exponent is **${k}** (${m(`10^{${k}} = ${C(10 ** k)}`)}).`],
          data: { x: xs, k, op, missing: true },
        };
      }
      return {
        q: m(`${xs} ${sym} ${p10} = ${BL}`), a: num(val),
        hints: [expo ? `${m(`10^{${k}}`)} is 1 followed by ${k} zero${k > 1 ? "s" : ""}.` : `${C(10 ** k)} has ${k} zero${k > 1 ? "s" : ""}.`, `Move each digit ${k} place${k > 1 ? "s" : ""} to the ${op === "mul" ? "left" : "right"}.`],
        steps: [`${op === "mul" ? "Multiplying" : "Dividing"} by ${C(10 ** k)} moves the digits ${k} place${k > 1 ? "s" : ""} ${op === "mul" ? "left" : "right"}.`, `${m(`${xs} ${sym} ${p10} = ${fmt(val)}`)}. Answer: **${fmt(val)}**.`],
        data: { x: xs, k, op, missing: false },
      };
    },
  },
};

/* ================================================ MEASUREMENT, GEOMETRY, DATA */

const toMin = (h, mm) => (h % 12) * 60 + mm;
const fromMin = (t) => { t = ((t % 720) + 720) % 720; const h = Math.floor(t / 60); return { h: h === 0 ? 12 : h, m: t % 60 }; };
const tStr = ({ h, m: mm }) => `${h}:${String(mm).padStart(2, "0")}`;

const UNITS = {
  "km>m": 1000, "m>cm": 100, "cm>mm": 10, "kg>g": 1000, "L>mL": 1000, "m>mm": 1000,
  "ft>in": 12, "yd>ft": 3, "yd>in": 36, "lb>oz": 16, "gal>qt": 4, "qt>pt": 2, "pt>c": 2, "gal>pt": 8, "km>cm": 100000,
  "hr>min": 60, "min>s": 60, "day>hr": 24, "week>day": 7,
};
const UNIT_WORD = { km: "km", m: "m", cm: "cm", mm: "mm", kg: "kg", g: "g", L: "L", mL: "mL", ft: "feet", in: "inches", yd: "yards", lb: "pounds", oz: "ounces", gal: "gallons", qt: "quarts", pt: "pints", c: "cups", hr: "hours", min: "minutes", s: "seconds", day: "days", week: "weeks" };

const SYM_SHAPES = (() => {
  const reg = (k, R = 3) => Array.from({ length: k }, (_, i) => [roundTo(R + R * Math.cos(Math.PI / 2 + (2 * Math.PI * i) / k), 3), roundTo(R + R * Math.sin(Math.PI / 2 + (2 * Math.PI * i) / k), 3)]);
  return {
    square: [[0, 0], [4, 0], [4, 4], [0, 4]],
    rectangle: [[0, 0], [6, 0], [6, 3], [0, 3]],
    "isosceles triangle": [[0, 0], [4, 0], [2, 5]],
    "equilateral triangle": [[0, 0], [4, 0], [2, 3.464]],
    "scalene triangle": [[0, 0], [5, 0], [1.5, 3]],
    "rhombus": [[0, 2], [3, 0], [6, 2], [3, 4]],
    "parallelogram": [[0, 0], [5, 0], [7, 3], [2, 3]],
    "kite": [[0, 2], [2, 4], [6, 2], [2, 0]],
    "isosceles trapezoid": [[0, 0], [6, 0], [4.5, 3], [1.5, 3]],
    "regular pentagon": reg(5), "regular hexagon": reg(6), "regular octagon": reg(8),
  };
})();
const SYM_LINES = { square: 4, rectangle: 2, "isosceles triangle": 1, "equilateral triangle": 3, "scalene triangle": 0, rhombus: 2, parallelogram: 0, kite: 1, "isosceles trapezoid": 1, "regular pentagon": 5, "regular hexagon": 6, "regular octagon": 8 };

const QUADS = {
  square: { pts: (s) => [[0, 0], [s, 0], [s, s], [0, s]], right: [0, 1, 2, 3], ticks: [1, 1, 1, 1], desc: "4 equal sides and 4 right angles" },
  rectangle: { pts: (s) => [[0, 0], [s + 3, 0], [s + 3, s], [0, s]], right: [0, 1, 2, 3], ticks: [1, 2, 1, 2], desc: "4 right angles, but its sides are not all equal" },
  rhombus: { pts: () => [[0, 0], [5, 0], [8, 4], [3, 4]], right: [], ticks: [1, 1, 1, 1], desc: "4 equal sides and no right angles" },
  parallelogram: { pts: () => [[0, 0], [6, 0], [8, 3], [2, 3]], right: [], ticks: [1, 2, 1, 2], desc: "2 pairs of parallel sides, opposite sides equal, no right angles and not all sides equal" },
  trapezoid: { pts: () => [[0, 0], [8, 0], [6, 3], [2, 3]], right: [], ticks: [0, 0, 0, 0], desc: "exactly one pair of parallel sides" },
};
// "is every X a Y?" knowledge for the hierarchy questions
const QSUB = { square: ["rectangle", "rhombus", "parallelogram", "quadrilateral"], rectangle: ["parallelogram", "quadrilateral"], rhombus: ["parallelogram", "quadrilateral"], parallelogram: ["quadrilateral"], quadrilateral: [] };

function triPoints(a, b, c) { // sides a=BC, b=CA, c=AB
  const x = (b * b + c * c - a * a) / (2 * c);
  const y = Math.sqrt(Math.max(0, b * b - x * x));
  return [[0, 0], [roundTo(c, 3), 0], [roundTo(x, 3), roundTo(y, 3)]];
}

const G4 = {
  "el.area": {
    lesson: [
      "**Area** is the amount of flat space a shape covers. It is measured in **square units**: square centimetres (cm²), square metres (m²), square inches, square feet…",
      "You can find area by counting unit squares. For a rectangle, the squares make rows and columns, so multiply: **area = length × width**.",
      "If you know the area and one side, divide to find the other side: a 36 m² rectangle that is 4 m wide is $36 \\div 4 = 9$ m long.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const mode = p.mode || "rect";
      const unit = r.pick(["cm", "m", "in", "ft"]);
      if (mode === "count") {
        const rows = r.int(...L(level, [[2, 4], [3, 5], [3, 6], [4, 7], [5, 8]])), cols = r.int(...L(level, [[2, 5], [3, 6], [4, 7], [5, 8], [6, 9]]));
        let shaded = [];
        if (level <= 2) { const h = r.int(1, rows), w = r.int(2, cols); for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) shaded.push([i, j]); }
        else {
          // irregular: a staircase / random columns heights
          for (let j = 0; j < cols; j++) { const h = r.int(level >= 5 ? 0 : 1, rows); for (let i = rows - h; i < rows; i++) shaded.push([i, j]); }
          if (!shaded.length) shaded.push([0, 0]);
        }
        return {
          q: "Each small square is 1 square unit. What is the area of the shaded part?", a: num(shaded.length, { unit: "square units" }), unit: "square units",
          visual: { type: "grid", rows, cols, shaded },
          hints: ["Count the shaded squares.", level <= 2 ? "Count one row, then multiply by the number of rows." : "Count column by column and add."],
          steps: [`There are ${shaded.length} shaded unit squares.`, `Area: **${shaded.length}** square units.`],
          data: { mode, rows, cols, shaded },
        };
      }
      const max = L(level, p.max || [5, 9, 12, 20, 30]);
      const w = r.int(2, max), h = r.int(2, max);
      if (mode === "missing") {
        const ask = r.pick(["w", "h"]);
        const known = ask === "w" ? h : w, ans = ask === "w" ? w : h;
        return {
          q: `A rectangle has an area of ${w * h} ${unit}². One side is ${known} ${unit} long. How long is the other side?`, a: num(ans, { unit }), unit,
          visual: { type: "polygon", points: [[0, 0], [w, 0], [w, h], [0, h]], sides: [ask === "w" ? "?" : `${w} ${unit}`, ask === "h" ? "?" : `${h} ${unit}`, "", ""], rightAngles: [0, 1, 2, 3] },
          hints: ["Area = length × width.", m(`${known} ${T} ${BL} = ${w * h}`)],
          steps: [`${m(`${w * h} ${DV} ${known} = ${ans}`)}.`, `The other side is **${ans} ${unit}**.`],
          data: { mode, w, h, area: w * h, ask },
        };
      }
      return {
        q: `Find the area of the rectangle.`, a: num(w * h, { unit: `${unit}²` }), unit: `${unit}²`,
        visual: { type: "rect", w, h, labels: true, unit, grid: level <= 1 },
        hints: ["Area of a rectangle = length × width.", m(`${w} ${T} ${h}`)],
        steps: [`${m(`${w} ${T} ${h} = ${w * h}`)}.`, `Area: **${w * h} ${unit}²**.`],
        data: { mode, w, h },
      };
    },
  },

  "el.perimeter": {
    lesson: [
      "**Perimeter** is the distance all the way around a shape. Add the lengths of all the sides.",
      "For a rectangle, opposite sides are equal: perimeter $= 2 \\times (\\text{length} + \\text{width})$. A 7 cm by 3 cm rectangle has perimeter $2 \\times 10 = 20$ cm.",
      "If the perimeter is known but one side is missing, subtract the known sides from the perimeter.",
      "Perimeter is a length (cm, m), while area is measured in square units. Shapes with the same area can have different perimeters.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 3;
      const unit = r.pick(["cm", "m", "in", "ft"]);
      const max = g === 3 ? L(level, [9, 12, 15, 20, 25]) : L(level, [15, 25, 40, 60, 99]);
      const shape = r.pick(level <= 2 ? ["rect", "tri", "rect"] : ["rect", "tri", "pent", "rect"]);
      let sides, pts;
      if (shape === "rect") { const w = r.int(2, max), h = r.int(2, max); sides = [w, h, w, h]; pts = [[0, 0], [w, 0], [w, h], [0, h]]; }
      else if (shape === "tri") { const a = r.int(3, max), b = r.int(3, max); const c = r.int(Math.abs(a - b) + 1, a + b - 1); sides = [a, b, c]; pts = triPoints(b, c, a).map(([x, y]) => [x, y]); }
      else { sides = Array.from({ length: 5 }, () => r.int(2, max)); pts = SYM_SHAPES["regular pentagon"]; }
      const P = sides.reduce((s, x) => s + x, 0);
      const missing = level >= 4 ? r.int(0, shape === "rect" ? 1 : sides.length - 1) : null;
      if (missing === null) {
        return {
          q: `Find the perimeter of the ${shape === "rect" ? "rectangle" : shape === "tri" ? "triangle" : "pentagon"}.${shape === "rect" ? "" : " (Not drawn to scale.)"}`,
          a: num(P, { unit }), unit,
          visual: shape === "rect" ? { type: "rect", w: sides[0], h: sides[1], labels: true, unit } : { type: "polygon", points: pts, sides: sides.map((s) => `${s} ${unit}`) },
          hints: ["Add the lengths of all the sides.", shape === "rect" ? "A rectangle has two pairs of equal sides." : `There are ${sides.length} sides.`],
          steps: [`${m(sides.join(" + ") + ` = ${P}`)}.`, `Perimeter: **${P} ${unit}**.`],
          data: { sides, missing },
        };
      }
      const ans = sides[missing];
      const lbl = sides.map((s, i) => (i === missing || (shape === "rect" && i === missing + 2) ? "?" : `${s} ${unit}`));
      return {
        q: `The perimeter of this ${shape === "rect" ? "rectangle" : shape === "tri" ? "triangle" : "pentagon"} is ${P} ${unit}. What is the length of the side marked **?**`,
        a: num(ans, { unit }), unit,
        visual: { type: "polygon", points: pts, sides: lbl },
        hints: [shape === "rect" ? "Opposite sides of a rectangle are equal, so two sides are unknown but they match." : "Add the sides you know.", "Subtract from the perimeter."],
        steps: shape === "rect"
          ? [`The two known sides add to ${m(`2 ${T} ${sides[1 - missing]} = ${2 * sides[1 - missing]}`)}.`, `The two unknown sides total ${m(`${P} - ${2 * sides[1 - missing]} = ${P - 2 * sides[1 - missing]}`)}, so each is ${m(`${P - 2 * sides[1 - missing]} ${DV} 2 = ${ans}`)}.`, `Answer: **${ans} ${unit}**.`]
          : [`Known sides: ${m(sides.filter((_, i) => i !== missing).join(" + ") + ` = ${P - ans}`)}.`, `${m(`${P} - ${P - ans} = ${ans}`)}. Answer: **${ans} ${unit}**.`],
        data: { sides, missing, P, rect: shape === "rect" },
      };
    },
  },

  "el.compositeArea": {
    lesson: [
      "A **rectilinear** shape has only right-angle corners. You can find its area by splitting it into rectangles and adding their areas.",
      "Or subtract: find the area of the big rectangle around the shape, then take away the missing corner.",
      "Missing side lengths can be found from the others: opposite walls of the shape add up to the same total.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const max = L(level, [6, 9, 12, 16, 24]);
      const W = r.int(4, max), H = r.int(4, max);
      const w = r.int(1, W - 2), h = r.int(1, H - 2);
      const unit = r.pick(["cm", "m", "ft"]);
      const ask = p.ask === "perimeter" || (level === 5 && r.chance(0.3)) ? "perimeter" : "area";
      const hide = level >= 3;
      const pts = [[0, 0], [W, 0], [W, H - h], [W - w, H - h], [W - w, H], [0, H]];
      const sides = [`${W} ${unit}`, `${H - h} ${unit}`, hide ? "" : `${w} ${unit}`, hide ? "" : `${h} ${unit}`, `${W - w} ${unit}`, `${H} ${unit}`];
      const area = W * H - w * h, per = 2 * (W + H);
      const ans = ask === "area" ? area : per;
      return {
        q: `Find the ${ask} of the shape. All corners are right angles.`, a: num(ans, { unit: ask === "area" ? `${unit}²` : unit }), unit: ask === "area" ? `${unit}²` : unit,
        visual: { type: "polygon", points: pts, sides, rightAngles: [0, 1, 2, 3, 4, 5] },
        hints: [hide ? `First find the unlabelled sides: ${W} − ${W - w} and ${H} − ${H - h}.` : "Split the shape into two rectangles, or subtract the missing corner from a big rectangle.", ask === "area" ? `Big rectangle ${W} × ${H}, missing corner ${w} × ${h}.` : "Add all six sides."],
        steps: ask === "area"
          ? [hide ? `Missing sides: ${m(`${W} - ${W - w} = ${w}`)} and ${m(`${H} - ${H - h} = ${h}`)}.` : `The corner cut out is ${w} by ${h}.`, `Big rectangle: ${m(`${W} ${T} ${H} = ${W * H}`)}. Corner: ${m(`${w} ${T} ${h} = ${w * h}`)}.`, `Area: ${m(`${W * H} - ${w * h} = ${area}`)} ${unit}². Answer: **${area}**.`]
          : [`Missing sides: ${w} and ${h}.`, `${m(`${W} + ${H - h} + ${w} + ${h} + ${W - w} + ${H} = ${per}`)}.`, `Perimeter: **${per} ${unit}**.`],
        data: { W, H, w, h, ask },
      };
    },
  },

  "el.elapsedTime": {
    lesson: [
      "**Elapsed time** is how much time passes between a start time and an end time.",
      "Count on in friendly jumps: from 2:40 to 3:00 is 20 minutes, then from 3:00 to 3:25 is 25 minutes. Total: 45 minutes.",
      "To find an end time, add the hours first, then the minutes. Remember 60 minutes make 1 hour: 4:50 plus 25 minutes is 5:15.",
      "A number line marked in hours can help you see the jumps.",
    ].join("\n\n"),
    gen(r, level) {
      const sh = r.int(1, 12);
      const sm = L(level, [r.pick([0, 15, 30]), r.int(0, 11) * 5, r.int(0, 11) * 5, r.int(0, 59), r.int(0, 59)]);
      const dur = L(level, [r.pick([15, 30, 45]), r.int(1, 11) * 5, r.int(2, 18) * 5, r.int(25, 150), r.int(61, 240)]);
      const ask = level === 1 ? "end" : r.pick(["end", "dur"]);
      const st = { h: sh, m: sm }, en = fromMin(toMin(sh, sm) + dur);
      const n = who(r);
      const act = r.pick(["a swimming lesson", "a film", "a bike ride", "baking bread", "a football match", "a piano practice"]);
      const hm = (x) => (x >= 60 ? `${Math.floor(x / 60)} h ${x % 60} min` : `${x} min`);
      if (ask === "end") {
        return {
          q: `${n} starts ${act} at ${tStr(st)}. It lasts ${dur >= 60 ? `${Math.floor(dur / 60)} hour${dur >= 120 ? "s" : ""}${dur % 60 ? ` ${dur % 60} minutes` : ""}` : `${dur} minutes`}. What time does it end?`,
          a: { kind: "time", h: en.h, m: en.m }, keypad: "time",
          visual: { type: "clock", h: st.h, m: st.m },
          hints: ["Add whole hours first, then minutes.", "If the minutes reach 60 or more, that makes another hour."],
          steps: [`Start ${tStr(st)} + ${hm(dur)}.`, `End time: **${tStr(en)}**.`],
          data: { sh, sm, dur, ask },
        };
      }
      return {
        q: `${n} started ${act} at ${tStr(st)} and finished at ${tStr(en)}. How many minutes did it take?`,
        a: num(dur, { unit: "minutes" }), unit: "minutes",
        hints: [`Count on from ${tStr(st)} to the next o'clock time.`, "Then count on to the end time and add the jumps."],
        steps: [`From ${tStr(st)} to ${tStr(en)}: ${hm(dur)}.`, `That is **${dur} minutes**.`],
        data: { sh, sm, dur, ask, eh: en.h, em: en.m },
      };
    },
  },

  "el.clockRead": {
    lesson: [
      "The short hand shows the **hour**; the long hand shows the **minutes**.",
      "The numbers 1 to 12 also mark every 5 minutes for the long hand: at the 3 it is 15 minutes past, at the 7 it is 35 minutes past.",
      "The small marks between numbers are single minutes. Count by fives to the last number, then count on by ones.",
      "When the minute hand is past the 6, the hour hand has moved more than halfway toward the next number, but the hour is still the one it has passed.",
    ].join("\n\n"),
    gen(r, level) {
      const h = r.int(1, 12);
      const mm = L(level, [r.pick([0, 30]), r.pick([0, 15, 30, 45]), r.int(0, 11) * 5, r.int(0, 59), r.int(0, 59)]);
      return {
        q: "What time does the clock show?", a: { kind: "time", h, m: mm }, keypad: "time",
        visual: { type: "clock", h, m: mm },
        hints: ["Read the hour from the short hand: the last number it has passed.", "Count the minutes on the long hand by fives, then ones."],
        steps: [`Hour hand: just past ${h}. Minute hand: ${mm} minutes.`, `The time is **${tStr({ h, m: mm })}**.`],
        data: { h, m: mm },
      };
    },
  },

  "el.measureWord": {
    lesson: [
      "**Mass** tells how heavy something is: grams (g) for light things like a paper clip, kilograms (kg) for heavier things like a bag of potatoes.",
      "**Liquid volume** (capacity) tells how much a container holds: millilitres (mL) for small amounts, litres (L) for larger ones.",
      "Solve these problems like any other: decide whether to add, subtract, multiply or divide, and keep the same unit throughout.",
    ].join("\n\n"),
    gen(r, level) {
      const kind = r.pick(["g", "kg", "mL", "L"]);
      const big = kind === "g" || kind === "mL";
      const op = L(level, ["add", r.pick(["add", "sub"]), r.pick(["sub", "mul"]), r.pick(["mul", "div"]), r.pick(["add", "sub", "mul", "div"])]);
      const sc = big ? L(level, [10, 10, 50, 100, 100]) : 1;
      const lim = big ? L(level, [20, 40, 18, 9, 9]) : L(level, [9, 20, 30, 50, 90]);
      let a = r.int(2, lim) * sc, b = r.int(2, lim) * sc;
      const n = who(r);
      let q, ans, eq;
      const what = kind === "g" || kind === "kg" ? { thing: r.pick(["a box of apples", "a bag of sand", "a parcel", "a bag of rice"]), word: "mass" } : { thing: r.pick(["a fish tank", "a water jug", "a paddling pool", "a soup pot"]), word: "liquid" };
      if (op === "add") { q = what.word === "mass" ? `${n} carries ${what.thing} with a mass of ${a} ${kind} and another with a mass of ${b} ${kind}. What is the total mass?` : `${n} pours ${a} ${kind} of water into ${what.thing}, then adds ${b} ${kind} more. How much water is in it now?`; ans = a + b; eq = `${a} + ${b} = ${ans}`; }
      else if (op === "sub") { if (b > a) [a, b] = [b, a]; if (a === b) a += sc; q = what.word === "mass" ? `${what.thing[0].toUpperCase() + what.thing.slice(1)} has a mass of ${a} ${kind}. ${n} removes ${b} ${kind}. What mass is left?` : `${what.thing[0].toUpperCase() + what.thing.slice(1)} holds ${a} ${kind}. ${n} uses ${b} ${kind}. How much is left?`; ans = a - b; eq = `${a} - ${b} = ${ans}`; }
      else if (op === "mul") { b = r.int(2, 9); q = what.word === "mass" ? `Each bag of flour has a mass of ${a} ${kind}. What is the mass of ${b} bags?` : `Each bottle holds ${a} ${kind}. How much do ${b} bottles hold altogether?`; ans = a * b; eq = `${a} ${T} ${b} = ${ans}`; }
      else { b = r.int(2, 9); const tot = a * b; q = what.word === "mass" ? `${tot} ${kind} of clay is split into ${b} equal lumps. What is the mass of each lump?` : `${tot} ${kind} of juice is poured equally into ${b} jugs. How much juice is in each jug?`; ans = a; eq = `${tot} ${DV} ${b} = ${a}`; a = tot; }
      return {
        q, a: num(ans, { unit: kind }), unit: kind,
        hints: [{ add: "Putting amounts together: add.", sub: "Taking some away: subtract.", mul: "Several equal amounts: multiply.", div: "Splitting into equal parts: divide." }[op], m(eq.replace(/= \d+$/, `= ${BL}`))],
        steps: [`${m(eq)}.`, `Answer: **${ans} ${kind}**.`],
        data: { op, a, b, kind },
      };
    },
  },

  "el.convert": {
    lesson: (p) => [
      "To change a **larger unit into a smaller unit**, multiply: there are more of the smaller units. $3 \\text{ m} = 3 \\times 100 = 300 \\text{ cm}$.",
      "To change a **smaller unit into a larger unit**, divide: $450 \\text{ cm} = 450 \\div 100 = 4.5 \\text{ m}$.",
      "Key facts: 1 km = 1000 m, 1 m = 100 cm, 1 cm = 10 mm, 1 kg = 1000 g, 1 L = 1000 mL; 1 ft = 12 in, 1 yd = 3 ft, 1 lb = 16 oz, 1 gal = 4 qt, 1 qt = 2 pt, 1 pt = 2 cups; 1 hour = 60 min, 1 min = 60 s, 1 day = 24 h.",
      p && p.grade === 5 ? "Some conversions take two steps: 1 gallon = 4 quarts = 8 pints." : "Mixed units like 3 ft 5 in: convert the larger unit, then add the rest: $3 \\times 12 + 5 = 41$ in.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 4;
      const metric = ["km>m", "m>cm", "cm>mm", "kg>g", "L>mL"], cust = ["ft>in", "yd>ft", "lb>oz", "gal>qt", "qt>pt", "pt>c"], time = ["hr>min", "min>s", "day>hr", "week>day"];
      let key, v, extra = 0, dir = "down";
      if (g === 4) {
        key = r.pick(L(level, [metric.slice(1, 3).concat(["hr>min"]), cust.concat(time), metric.concat(cust), metric.concat(cust, time), cust.concat(time)]));
        v = r.int(2, L(level, [9, 9, 12, 25, 40]));
        if (level >= 3 && r.chance(0.5) && UNITS[key] <= 60) extra = r.int(1, UNITS[key] - 1);
      } else {
        dir = level === 1 ? "down" : r.pick(["down", "up"]);
        key = r.pick(L(level, [metric, metric, metric.concat(cust), metric.concat(cust, ["gal>pt", "m>mm"]), metric.concat(cust, ["gal>pt", "km>cm", "m>mm"])]));
        const f = UNITS[key];
        if (dir === "down") { // a decimal amount of the larger unit -> smaller unit (exact)
          if (f % 10 === 0) { const k = Math.min(3, String(f).length - 1, r.int(1, 2)); v = Number(fmt(r.int(1, 99 * 10 ** k) / 10 ** k)); if (v === Math.floor(v)) v = Number(fmt(v + 0.5)); }
          else { const den = f % 4 === 0 ? 4 : f % 2 === 0 ? 2 : 1; v = Number(fmt(r.int(den + 1, 12 * den) / den)); }
        } else { // whole amount of the smaller unit -> larger unit (terminating decimal)
          const stepS = f === 100000 ? 100 : f % 10 === 0 ? 1 : f % 4 === 0 ? f / 4 : f % 2 === 0 ? f / 2 : f;
          v = stepS * r.int(Math.ceil(f / stepS / 2), Math.ceil((L(level, [3, 3, 6, 9, 12]) * f) / stepS));
        }
      }
      const [from, to] = key.split(">");
      const f = UNITS[key];
      const ans = dir === "down" ? Number(fmt(v * f + extra)) : Number(fmt(v / f));
      const vs = fmt(v);
      const realQ = dir === "down"
        ? (extra ? `${m(vs)} ${UNIT_WORD[from]} ${extra} ${UNIT_WORD[to]} = ? ${UNIT_WORD[to]}` : `${m(vs)} ${UNIT_WORD[from]} = ? ${UNIT_WORD[to]}`)
        : `${m(C(v))} ${UNIT_WORD[to]} = ? ${UNIT_WORD[from]}`;
      return {
        q: `Convert.\n\n${realQ}`, a: num(ans, { unit: dir === "down" ? to : from }), unit: UNIT_WORD[dir === "down" ? to : from],
        hints: [`1 ${UNIT_WORD[from].replace(/s$/, "")} = ${C(f)} ${UNIT_WORD[to]}.`, dir === "down" ? `Going to a smaller unit: multiply by ${C(f)}${extra ? `, then add ${extra}` : ""}.` : `Going to a larger unit: divide by ${C(f)}.`],
        steps: dir === "down"
          ? [`${m(`${vs} ${T} ${C(f)} = ${fmt(v * f)}`)}${extra ? `, then ${m(`${fmt(v * f)} + ${extra} = ${fmt(ans)}`)}` : ""}.`, `Answer: **${fmt(ans)} ${UNIT_WORD[to]}**.`]
          : [`${m(`${C(v)} ${DV} ${C(f)} = ${fmt(ans)}`)}.`, `Answer: **${fmt(ans)} ${UNIT_WORD[from]}**.`],
        data: { from, to, v, extra, dir },
      };
    },
  },

  "el.money": {
    lesson: [
      "Money uses decimals: \\$4.35 means 4 dollars and 35 cents. 100 cents make 1 dollar.",
      "**Making change:** count up from the price to the amount paid. Price \\$6.45, paid \\$10: up to \\$6.50 is 5¢, up to \\$7 is 50¢, up to \\$10 is \\$3. Change: \\$3.55.",
      "**Multi-step:** find the cost of each kind of item (quantity × price), add them up, then subtract from what was paid if the question asks for change.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const mode = p.mode || "change";
      const n = who(r);
      const goods = r.shuffle(["notebook", "pen", "apple", "sandwich", "juice box", "ruler", "comic", "yo-yo", "muffin", "eraser"]);
      let items;
      if (mode === "change") {
        const k = L(level, [1, 1, 1, 2, 3]);
        const maxC = L(level, [95, 500, 999, 900, 1500]);
        items = Array.from({ length: k }, () => [1, r.int(L(level, [5, 50, 100, 100, 100]) / 5, maxC / 5) * 5 + (level >= 3 ? r.int(0, 4) : 0)]);
      } else {
        const k = L(level, [2, 2, 2, 3, 3]);
        items = Array.from({ length: k }, () => [r.int(level <= 1 ? 1 : 2, L(level, [3, 4, 6, 8, 12])), r.int(L(level, [1, 2, 10, 25, 50]), L(level, [9, 20, 60, 120, 300])) * 5]);
      }
      const total = items.reduce((s, [q, c]) => s + q * c, 0);
      const wantChange = mode === "change" || level >= 3;
      const paid = wantChange ? [100, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((x) => x > total) : null;
      const list = items.map(([q, c], i) => (q === 1 ? `${/^[aeiou]/.test(goods[i]) ? "an" : "a"} ${goods[i]} for ${dollars(c)}` : `${q} ${goods[i]}${/(x|ch)$/.test(goods[i]) ? "es" : "s"} at ${dollars(c)} each`));
      const listTxt = list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0];
      const ans = wantChange ? paid - total : total;
      const q = wantChange ? `${n} buys ${listTxt}, and pays with ${dollars(paid)}. How much change should ${n} get?` : `${n} buys ${listTxt}. What is the total cost?`;
      const steps = [];
      if (items.length > 1 || items[0][0] > 1) steps.push(...items.filter(([q]) => q > 1).map(([q, c]) => `${m(`${q} ${T} ${dollars(c)} = ${dollars(q * c)}`)}.`), `Total cost: ${dollars(total)}.`);
      if (wantChange) steps.push(`Change: ${m(`${dollars(paid)} - ${dollars(total)} = ${dollars(paid - total)}`)}.`);
      steps.push(`Answer: **${dollars(ans)}**.`);
      return {
        q, a: { kind: "money", value: ans / 100 }, keypad: "money",
        hints: [items.length > 1 || items[0][0] > 1 ? "Find the cost of each item, then add." : "Count up from the price to the amount paid.", steps[0]],
        steps, data: { items, paid },
      };
    },
  },

  "el.angle": {
    lesson: (p) => (p && p.mode === "measure"
      ? [
        "Angles are measured in **degrees** (°) with a protractor. A full turn is 360°, a straight line is 180°, a right angle is 90°.",
        "Put the protractor's centre on the vertex and line up one ray with 0°. Read where the other ray crosses the scale, using the set of numbers that starts at 0 on your ray.",
        "Check if your answer is sensible: an angle smaller than a right angle must be less than 90°.",
      ]
      : [
        "An **angle** is formed by two rays from one point (the vertex). We sort angles by size:",
        "**Acute**: less than 90°. **Right**: exactly 90° (a square corner). **Obtuse**: more than 90° but less than 180°. **Straight**: exactly 180°, a straight line.",
        "Compare with the corner of a sheet of paper: smaller than the corner is acute, bigger is obtuse.",
      ]).join("\n\n"),
    gen(r, level, p = {}) {
      if (p.mode === "measure") {
        const stepDeg = L(level, [30, 15, 10, 5, 1]);
        let deg = r.int(1, Math.floor(175 / stepDeg)) * stepDeg;
        if (deg < 5) deg = stepDeg * 2;
        return {
          q: "Use the protractor. What is the measure of the angle in degrees?", a: num(deg, { unit: "°" }), unit: "°",
          visual: { type: "angle", deg, protractor: true },
          hints: ["Start from the ray lined up with 0°.", deg < 90 ? "The angle is acute, so the answer is less than 90°." : deg > 90 ? "The angle is obtuse, so the answer is more than 90°." : "It looks like a square corner."],
          steps: [`The second ray crosses the scale at ${deg}°.`, `The angle measures **${deg}°**.`],
          data: { deg },
        };
      }
      const cls = r.pick(["acute", "right", "obtuse", level >= 3 ? "straight" : "acute"]);
      const near = level >= 4;
      const deg = cls === "right" ? 90 : cls === "straight" ? 180 : cls === "acute" ? (near ? r.int(70, 89) : r.int(15, 70)) : (near ? r.int(91, 115) : r.int(110, 170));
      const showDeg = level >= 4;
      const ch = mc(r, cls[0].toUpperCase() + cls.slice(1), ["Acute", "Right", "Obtuse", "Straight"], 4);
      return {
        q: showDeg ? `An angle measures ${deg}°. What kind of angle is it?` : "What kind of angle is this?", ...ch,
        visual: { type: "angle", deg },
        hints: ["Compare the angle with a right angle (90°).", "Less than 90°: acute. Exactly 90°: right. Between 90° and 180°: obtuse. 180°: straight."],
        steps: [`The angle is ${deg}°.`, `So it is **${cls}**.`],
        data: { deg },
      };
    },
  },

  "el.angleAdd": {
    lesson: [
      "Angles **add**: if a ray splits an angle into two parts, the two parts add up to the whole angle.",
      "A right angle is 90°, so two angles that make a right angle add to 90°. Angles on a straight line add to 180°. Angles all the way around a point add to 360°.",
      "To find a missing part, subtract the known parts from the total: on a straight line with one angle of 115°, the other is $180° - 115° = 65°$.",
    ].join("\n\n"),
    gen(r, level) {
      const kind = L(level, ["split", "split", "right", "straight", r.pick(["around", "straight", "right"])]);
      const askWhole = kind === "split" && (level === 1 || r.chance(0.5));
      let parts, total, missing;
      if (kind === "split") { parts = [r.int(10, 80), r.int(10, 80)]; total = parts[0] + parts[1]; missing = askWhole ? -1 : r.int(0, 1); }
      else if (kind === "right") { const a = r.int(5, 85); parts = [a, 90 - a]; total = 90; missing = 1; }
      else if (kind === "straight") { const a = r.int(15, 165); parts = [a, 180 - a]; total = 180; missing = 1; }
      else { const a = r.int(60, 150), b = r.int(60, 150); parts = [a, b, 360 - a - b]; total = 360; missing = 2; }
      const ans = missing === -1 ? total : parts[missing];
      let q, visual;
      if (kind === "split") {
        q = askWhole ? `Ray BD splits ∠ABC into two angles: ∠ABD = ${parts[0]}° and ∠DBC = ${parts[1]}°. What is the measure of ∠ABC?`
          : `∠ABC = ${total}°. Ray BD splits it so that ${missing === 0 ? `∠DBC = ${parts[1]}°` : `∠ABD = ${parts[0]}°`}. What is the measure of ${missing === 0 ? "∠ABD" : "∠DBC"}?`;
        visual = { type: "angle", deg: total, label: askWhole ? "?" : `${total}°` };
      } else if (kind === "right") {
        q = `Two angles together make a right angle. One of them is ${parts[0]}°. What is the other angle?`;
        visual = { type: "angle", deg: 90, label: "90°" };
      } else if (kind === "straight") {
        q = `Two angles sit side by side on a straight line. One is ${parts[0]}°. What is the other angle, x?`;
        visual = { type: "lines", kind: "linear-pair", angles: { a: `${parts[0]}°`, b: "x" } };
      } else {
        q = `Three angles fit together around a point. Two of them are ${parts[0]}° and ${parts[1]}°. What is the third angle?`;
      }
      return {
        q, a: num(ans, { unit: "°" }), unit: "°", visual,
        hints: [kind === "split" ? "The two smaller angles add up to the whole angle." : `The angles add up to ${total}°.`, missing === -1 ? `Add ${parts[0]}° and ${parts[1]}°.` : `Subtract the known angle${parts.length > 2 ? "s" : ""} from ${total}°.`],
        steps: missing === -1
          ? [`${m(`${parts[0]} + ${parts[1]} = ${total}`)}.`, `∠ABC = **${total}°**.`]
          : [`${m(`${total} - ${parts.filter((_, i) => i !== missing).join(" - ")} = ${ans}`)}.`, `The missing angle is **${ans}°**.`],
        data: { kind, parts, total, missing },
      };
    },
  },

  "el.linesRel": {
    lesson: [
      "**Parallel** lines run in the same direction and never meet, like the rails of a train track. We write $AB \\parallel CD$.",
      "**Perpendicular** lines meet at a right angle (90°), like the corner of a page. We write $AB \\perp CD$.",
      "Lines that cross at any other angle are **intersecting** but not perpendicular. On a grid, check the steps: parallel segments move the same way (for example 2 right, 1 up); perpendicular ones swap the steps and flip one direction (1 left, 2 up).",
    ].join("\n\n"),
    gen(r, level) {
      const dirs = L(level, [[[1, 0], [0, 1]], [[1, 0], [0, 1], [1, 1], [1, -1]], [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2]], [[2, 1], [1, 2], [1, -2], [2, -1], [1, 1], [1, -1]], [[3, 1], [1, 3], [2, 1], [1, -2], [3, -1], [1, 1]]]);
      const rel = r.pick(["parallel", "perpendicular", "intersecting"]);
      const d1 = r.pick(dirs);
      let d2;
      if (rel === "parallel") d2 = d1;
      else if (rel === "perpendicular") d2 = [-d1[1], d1[0]];
      else { const opts = [[1, 0], [0, 1], [1, 1], [1, -1], [2, 1], [1, 2], [2, -1], [1, -2], [3, 1]].filter((d) => d[0] * d1[1] - d[1] * d1[0] !== 0 && d[0] * d1[0] + d[1] * d1[1] !== 0); d2 = r.pick(opts); }
      const k1 = Math.max(1, Math.floor(4 / Math.max(Math.abs(d1[0]), Math.abs(d1[1])))), k2 = Math.max(1, Math.floor(4 / Math.max(Math.abs(d2[0]), Math.abs(d2[1]))));
      const p1 = [r.int(1, 3), r.int(4, 6)];
      const s1 = [p1[0], p1[1], p1[0] + d1[0] * k1, p1[1] + d1[1] * k1];
      const kk = Math.ceil(3 / Math.max(Math.abs(d1[0]), Math.abs(d1[1])));
      const p2 = rel === "parallel" ? [p1[0] - d1[1] * kk, p1[1] + d1[0] * kk] : [s1[0] + d1[0] * Math.floor(k1 / 2), s1[1] + d1[1] * Math.floor(k1 / 2)];
      const s2 = rel === "parallel" ? [p2[0], p2[1], p2[0] + d2[0] * k2, p2[1] + d2[1] * k2] : [p2[0] - d2[0] * Math.ceil(k2 / 2), p2[1] - d2[1] * Math.ceil(k2 / 2), p2[0] + d2[0] * Math.ceil(k2 / 2), p2[1] + d2[1] * Math.ceil(k2 / 2)];
      const xs = [s1[0], s1[2], s2[0], s2[2]], ys = [s1[1], s1[3], s2[1], s2[3]];
      const shift = [Math.min(0, ...xs), Math.min(0, ...ys)];
      const S1 = [s1[0] - shift[0], s1[1] - shift[1], s1[2] - shift[0], s1[3] - shift[1]];
      const S2 = [s2[0] - shift[0], s2[1] - shift[1], s2[2] - shift[0], s2[3] - shift[1]];
      const hi = Math.max(10, ...S1, ...S2);
      const label = { parallel: "Parallel", perpendicular: "Perpendicular", intersecting: "Intersecting, but not perpendicular" }[rel];
      const ch = mc(r, label, ["Parallel", "Perpendicular", "Intersecting, but not perpendicular"], 3);
      return {
        q: "How are the two line segments related? (Imagine extending them as lines.)", ...ch,
        visual: { type: "plane", xmin: 0, xmax: hi, ymin: 0, ymax: hi, grid: true, segments: [S1, S2] },
        hints: ["Count the grid steps along each segment: how far across and how far up or down?", "Same steps: parallel. Steps swapped with one sign flipped: perpendicular."],
        steps: [`Segment 1 moves ${d1[0]} across and ${d1[1]} up; segment 2 moves ${d2[0]} across and ${d2[1]} up.`, `The segments are **${label.toLowerCase()}**.`],
        data: { d1, d2, s1: S1, s2: S2 },
      };
    },
  },

  "el.classifyTriangle": {
    lesson: [
      "Triangles can be named by their **sides**: **equilateral** (all 3 sides equal), **isosceles** (at least 2 sides equal), **scalene** (no sides equal).",
      "Or by their **angles**: **acute** (all angles less than 90°), **right** (one angle exactly 90°), **obtuse** (one angle more than 90°).",
      "The three angles of any triangle add up to 180°. If you know two angles, subtract their sum from 180° to find the third.",
      "Equal sides sit opposite equal angles, so a triangle with two equal angles is isosceles.",
    ].join("\n\n"),
    gen(r, level) {
      const by = L(level, ["sides", "angles", r.pick(["sides", "angles"]), "angles2", "both"]);
      if (by === "sides") {
        const kind = r.pick(["equilateral", "isosceles", "scalene"]);
        const s = r.int(3, 12);
        let sides;
        if (kind === "equilateral") sides = [s, s, s];
        else if (kind === "isosceles") { let t = r.int(2, 2 * s - 1); if (t === s) t = s + 1; sides = r.shuffle([s, s, t]); }
        else { let a = r.int(3, 12), b, c; do { b = r.int(3, 12); c = r.int(Math.abs(a - b) + 1, a + b - 1); } while (a === b || b === c || a === c); sides = [a, b, c]; }
        const ch = mc(r, kind[0].toUpperCase() + kind.slice(1), ["Equilateral", "Isosceles", "Scalene"], 3);
        return {
          q: "Classify the triangle by its side lengths. (Not drawn to scale.)", ...ch,
          visual: { type: "polygon", points: triPoints(sides[0], sides[1], sides[2]), sides: [`${sides[2]}`, `${sides[0]}`, `${sides[1]}`] },
          hints: ["How many of the side lengths are equal?", "3 equal: equilateral. Exactly 2 equal: isosceles. None equal: scalene."],
          steps: [`Side lengths: ${sides.join(", ")}.`, `The triangle is **${kind}**.`],
          data: { by, sides },
        };
      }
      // angles
      const kind = r.pick(["acute", "right", "obtuse"]);
      let A;
      if (kind === "right") { const a = r.int(20, 70); A = [90, a, 90 - a]; }
      else if (kind === "obtuse") { const big = r.int(level >= 4 ? 95 : 100, 150); const a = r.int(5, 180 - big - 5); A = [big, a, 180 - big - a]; }
      else { let a, b, c; do { a = r.int(level >= 4 ? 30 : 40, 85); b = r.int(Math.max(10, 95 - a), 85); c = 180 - a - b; } while (c >= 90 || c <= 5); A = [a, b, c]; }
      if (by === "both" && r.chance(0.5)) { // isosceles versions
        if (kind === "right") A = [90, 45, 45];
        else if (kind === "acute") { const t = r.chance(0.3) ? 60 : r.int(46, 80); A = [180 - 2 * t, t, t]; }
        else { const t = r.int(10, 40); A = [180 - 2 * t, t, t]; }
      }
      r.shuffle(A);
      const hideOne = by === "angles2" || by === "both";
      const hidden = hideOne ? r.int(0, 2) : -1;
      const shown = A.map((x, i) => (i === hidden ? "?" : `${x}°`));
      const sideKind = A[0] === A[1] && A[1] === A[2] ? "equilateral" : A[0] === A[1] || A[1] === A[2] || A[0] === A[2] ? "isosceles" : "scalene";
      const sinS = A.map((x) => Math.sin((x * Math.PI) / 180));
      const sc = 6 / Math.max(...sinS);
      // A[0] at vertex P0 etc; side opposite vertex i has length ∝ sin(A[i])
      const pts = triPoints(sinS[0] * sc, sinS[1] * sc, sinS[2] * sc);
      let correct, wrongs;
      if (by === "both") {
        correct = `${kind[0].toUpperCase() + kind.slice(1)} ${sideKind}`;
        wrongs = ["Acute scalene", "Acute isosceles", "Right scalene", "Right isosceles", "Obtuse scalene", "Obtuse isosceles", "Acute equilateral"].filter((x) => x !== correct);
        wrongs = r.shuffle(wrongs);
      } else { correct = kind[0].toUpperCase() + kind.slice(1); wrongs = ["Acute", "Right", "Obtuse"]; }
      const ch = mc(r, correct, wrongs, by === "both" ? 4 : 3);
      return {
        q: `${hideOne ? "Two angles of a triangle are given. " : ""}Classify the triangle by its ${by === "both" ? "angles and its sides" : "angles"}.${hideOne ? " (Find the missing angle first.)" : ""}`, ...ch,
        visual: { type: "polygon", points: pts, angles: shown },
        hints: [hideOne ? `The angles add to 180°: ${180} − ${A.filter((_, i) => i !== hidden).join(" − ")}.` : "Look for an angle of 90° or more.", by === "both" ? "Equal angles mean equal sides." : "One angle of 90°: right. One angle over 90°: obtuse. All under 90°: acute."],
        steps: [hideOne ? `Missing angle: ${m(`180 - ${A.filter((_, i) => i !== hidden).join(" - ")} = ${A[hidden]}`)}°.` : `Angles: ${A.join("°, ")}°.`, `Largest angle ${Math.max(...A)}°, so it is ${kind}${by === "both" ? `; equal angles: ${sideKind === "scalene" ? "none, so scalene" : sideKind}` : ""}.`, `Answer: **${correct}**.`],
        data: { by, angles: A, hidden },
      };
    },
  },

  "el.classifyQuad": {
    lesson: (p) => [
      "Quadrilaterals have 4 sides. Some have special names:",
      "**Trapezoid**: exactly one pair of parallel sides. **Parallelogram**: two pairs of parallel sides. **Rectangle**: a parallelogram with 4 right angles. **Rhombus**: a parallelogram with 4 equal sides. **Square**: 4 equal sides and 4 right angles.",
      p && p.grade === 5
        ? "Shapes belong to families. Every square is also a rectangle and a rhombus, every rectangle and rhombus is a parallelogram, and every parallelogram is a quadrilateral. But not every rectangle is a square!"
        : "The **best** name is the most specific one. A square is also a rectangle, but 'square' tells you more.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      if ((p.grade || 3) === 5) {
        const all = L(level, [["square", "rectangle", "quadrilateral"], ["square", "rectangle", "parallelogram", "quadrilateral"], ["square", "rectangle", "rhombus", "parallelogram", "quadrilateral"], ["square", "rectangle", "rhombus", "parallelogram", "quadrilateral"], ["square", "rectangle", "rhombus", "parallelogram", "quadrilateral"]]);
        const extra = ["triangle", "pentagon"];
        const useExtra = level >= 4 && r.chance(level === 4 ? 0.15 : 0.25);
        let X, Y;
        if (useExtra) { X = r.pick(extra); Y = r.pick(["quadrilateral", "parallelogram", "rectangle"]); }
        else { do { X = r.pick(all); Y = r.pick(all); } while (X === Y); }
        const ans = extra.includes(X) ? "Never" : QSUB[X].includes(Y) ? "Always" : "Sometimes";
        const art = (w) => (/^[aeiou]/.test(w) ? "an" : "a");
        const ch = mc(r, ans, ["Always", "Sometimes", "Never"], 3);
        return {
          q: `Is this statement always, sometimes, or never true?\n\n*${art(X)[0].toUpperCase() + art(X).slice(1)} ${X} is ${art(Y)} ${Y}.*`, ...ch,
          hints: [`List what every ${X} must have.`, `Does that guarantee all the properties of ${art(Y)} ${Y}?`],
          steps: [ans === "Always" ? `Every ${X} has all the properties of ${art(Y)} ${Y}.` : ans === "Never" ? `${art(X)[0].toUpperCase() + art(X).slice(1)} ${X} does not even have 4 sides.` : `Some ${X}s are ${Y}s, but not all of them.`, `Answer: **${ans}**.`],
          data: { X, Y, pool: all.length + (level >= 4 ? 2 : 0) },
        };
      }
      const pool = L(level, [["square", "rectangle", "trapezoid"], ["square", "rectangle", "rhombus", "trapezoid"], ["square", "rectangle", "rhombus", "parallelogram", "trapezoid"], ["square", "rectangle", "rhombus", "parallelogram", "trapezoid"], ["square", "rectangle", "rhombus", "parallelogram", "trapezoid"]]);
      const shape = r.pick(pool);
      const describe = level >= 4 && r.chance(0.6);
      const info = QUADS[shape];
      const s = r.int(3, 5);
      const nm = (w) => w[0].toUpperCase() + w.slice(1);
      const ch = mc(r, nm(shape), r.shuffle(["Square", "Rectangle", "Rhombus", "Parallelogram", "Trapezoid"].filter((x) => x !== nm(shape))), 4);
      return {
        q: describe ? `A quadrilateral has ${info.desc}. What is the best name for it?` : "What is the best name for this quadrilateral? (Tick marks show equal sides; small squares show right angles.)",
        ...ch,
        visual: describe ? undefined : { type: "polygon", points: info.pts(s), rightAngles: info.right, ticks: info.ticks },
        hints: ["Check for right angles and for equal sides.", "Then check how many pairs of sides are parallel."],
        steps: [`It has ${info.desc}.`, `Best name: **${shape}**.`],
        data: { shape },
      };
    },
  },

  "el.symmetry": {
    lesson: [
      "A **line of symmetry** folds a shape into two halves that match exactly.",
      "Some shapes have several: a square has 4 (two through the middles of the sides and two along the diagonals). A rectangle that is not a square has only 2: its diagonals do not work.",
      "A regular polygon (all sides and angles equal) has as many lines of symmetry as it has sides. Some shapes, like most parallelograms, have none.",
    ].join("\n\n"),
    gen(r, level) {
      const pool = L(level, [["square", "rectangle", "isosceles triangle"], ["square", "rectangle", "isosceles triangle", "equilateral triangle", "scalene triangle"], ["rectangle", "equilateral triangle", "rhombus", "parallelogram", "kite", "scalene triangle"], ["rhombus", "kite", "isosceles trapezoid", "regular pentagon", "regular hexagon", "parallelogram"], Object.keys(SYM_LINES)]);
      const shape = r.pick(pool);
      const k = SYM_LINES[shape];
      return {
        q: `How many lines of symmetry does this ${shape} have?`, a: num(k),
        visual: { type: "polygon", points: SYM_SHAPES[shape] },
        hints: ["Imagine folding the shape so the two halves land exactly on top of each other.", "Try lines through corners and through the middles of sides."],
        steps: [k === 0 ? `No fold makes the halves match.` : `There ${k === 1 ? "is" : "are"} ${k} fold line${k === 1 ? "" : "s"} that match the halves.`, `Answer: **${k}**.`],
        data: { shape },
      };
    },
  },

  "el.volume": {
    lesson: [
      "**Volume** measures the space inside a solid. It is counted in **cubic units**: unit cubes, cm³, m³, in³.",
      "A rectangular prism is layers of cubes. One layer has length × width cubes, and there are height layers, so **V = l × w × h** (or base area × height).",
      "Volumes add: a solid made of two prisms has volume equal to the sum of their volumes.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const mode = p.mode || "prism";
      const max = L(level, [4, 5, 8, 10, 12]);
      const l = r.int(2, max), w = r.int(2, max), h = r.int(2, max);
      const unit = r.pick(["cm", "m", "in", "ft"]);
      if (mode === "cubes") {
        return {
          q: `This rectangular prism is built from unit cubes. It is ${l} cubes long, ${w} cubes wide and ${h} cubes high. How many unit cubes make up the prism?`,
          a: num(l * w * h, { unit: "cubic units" }), unit: "cubic units",
          visual: { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: `${l}`, w: `${w}`, h: `${h}` } },
          hints: [`One layer has ${m(`${l} ${T} ${w}`)} cubes.`, `There are ${h} layers.`],
          steps: [`One layer: ${m(`${l} ${T} ${w} = ${l * w}`)} cubes.`, `${h} layers: ${m(`${l * w} ${T} ${h} = ${l * w * h}`)}.`, `Answer: **${l * w * h}** unit cubes.`],
          data: { mode, l, w, h },
        };
      }
      const missing = level >= 4 && r.chance(0.5);
      const composite = level === 5 && !missing && r.chance(0.6);
      if (missing) {
        const V = l * w * h;
        return {
          q: `A rectangular prism has a volume of ${V} ${unit}³. Its length is ${l} ${unit} and its width is ${w} ${unit}. What is its height?`, a: num(h, { unit }), unit,
          visual: { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: `${l} ${unit}`, w: `${w} ${unit}`, h: "?" } },
          hints: ["V = l × w × h.", `Base area: ${m(`${l} ${T} ${w} = ${l * w}`)}.`],
          steps: [`Base area: ${m(`${l} ${T} ${w} = ${l * w}`)}.`, `Height: ${m(`${V} ${DV} ${l * w} = ${h}`)}.`, `Answer: **${h} ${unit}**.`],
          data: { mode, l, w, h, missing: true },
        };
      }
      if (composite) {
        const l2 = r.int(2, max), w2 = r.int(2, max), h2 = r.int(2, max);
        const V = l * w * h + l2 * w2 * h2;
        return {
          q: `A solid is made of two rectangular prisms joined together. Prism A is ${l} ${unit} × ${w} ${unit} × ${h} ${unit}. Prism B is ${l2} ${unit} × ${w2} ${unit} × ${h2} ${unit}. What is the total volume?`,
          a: num(V, { unit: `${unit}³` }), unit: `${unit}³`,
          hints: ["Find each prism's volume separately.", "Add the two volumes."],
          steps: [`A: ${m(`${l} ${T} ${w} ${T} ${h} = ${l * w * h}`)}.`, `B: ${m(`${l2} ${T} ${w2} ${T} ${h2} = ${l2 * w2 * h2}`)}.`, `Total: ${m(`${l * w * h} + ${l2 * w2 * h2} = ${V}`)} ${unit}³. Answer: **${V}**.`],
          data: { mode, l, w, h, l2, w2, h2 },
        };
      }
      return {
        q: `Find the volume of the rectangular prism.`, a: num(l * w * h, { unit: `${unit}³` }), unit: `${unit}³`,
        visual: { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: `${l} ${unit}`, w: `${w} ${unit}`, h: `${h} ${unit}` } },
        hints: ["V = length × width × height.", m(`${l} ${T} ${w} ${T} ${h}`)],
        steps: [`${m(`${l} ${T} ${w} = ${l * w}`)}, then ${m(`${l * w} ${T} ${h} = ${l * w * h}`)}.`, `Volume: **${l * w * h} ${unit}³**.`],
        data: { mode, l, w, h },
      };
    },
  },

  "el.coord": {
    lesson: [
      "A **coordinate plane** has a horizontal x-axis and a vertical y-axis that meet at the **origin**, (0, 0).",
      "An **ordered pair** (x, y) gives a location: start at the origin, move x units **right**, then y units **up**. The order matters: (2, 5) and (5, 2) are different points.",
      "Points on the same horizontal line share a y-coordinate; the distance between them is the difference of their x-coordinates. Points on the same vertical line work the same way with y.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const mode = p.mode || "read";
      const max = L(level, [5, 6, 8, 10, 10]);
      if (mode === "dist") {
        const horiz = r.chance();
        const c = r.int(0, max), a = r.int(0, max - 2), b = r.int(a + 1, max);
        const P = horiz ? [a, c] : [c, a], Q = horiz ? [b, c] : [c, b];
        const pic = level <= 3;
        return {
          q: `How far apart are the points ${m(`A(${P[0]}, ${P[1]})`)} and ${m(`B(${Q[0]}, ${Q[1]})`)}, moving along the grid line?`, a: num(b - a, { unit: "units" }), unit: "units",
          visual: pic ? { type: "plane", xmin: 0, xmax: max, ymin: 0, ymax: max, grid: true, points: [{ x: P[0], y: P[1], label: "A" }, { x: Q[0], y: Q[1], label: "B" }], segments: [[P[0], P[1], Q[0], Q[1]]] } : undefined,
          hints: [`Which coordinate is the same for both points?`, `Subtract the coordinates that differ: ${b} − ${a}.`],
          steps: [`Both points have ${horiz ? "y" : "x"} = ${c}, so they are on a ${horiz ? "horizontal" : "vertical"} line.`, `${m(`${b} - ${a} = ${b - a}`)}. The distance is **${b - a}** units.`],
          data: { mode, P, Q },
        };
      }
      const pts = [];
      const lab = ["A", "B", "C", "D"];
      while (pts.length < 4) {
        const x = r.int(level <= 1 ? 1 : 0, max), y = r.int(level <= 1 ? 1 : 0, max);
        if (!pts.some((q) => q[0] === x && q[1] === y)) pts.push([x, y]);
      }
      if (mode === "plot") {
        // make one distractor the swapped point when possible
        const [tx, ty] = pts[0];
        if (tx !== ty && !pts.slice(1).some((q) => q[0] === ty && q[1] === tx)) pts[1] = [ty, tx];
        const order = r.shuffle([0, 1, 2, 3]);
        const labelled = order.map((i, k) => ({ x: pts[i][0], y: pts[i][1], label: lab[k] }));
        const correct = lab[order.indexOf(0)];
        return {
          q: `Which point is at ${m(`(${tx}, ${ty})`)}?`, choices: lab.slice(), a: { kind: "choice", index: lab.indexOf(correct) },
          visual: { type: "plane", xmin: 0, xmax: max, ymin: 0, ymax: max, grid: true, points: labelled },
          hints: [`Start at (0, 0). Move ${tx} right first.`, `Then move ${ty} up.`],
          steps: [`${tx} right and ${ty} up lands on point **${correct}**.`],
          data: { mode, target: [tx, ty], points: labelled },
        };
      }
      const [x, y] = pts[0];
      return {
        q: "What are the coordinates of point **A**? Write them as (x, y).", a: { kind: "tuple", items: [num(x), num(y)] }, keypad: "point",
        visual: { type: "plane", xmin: 0, xmax: max, ymin: 0, ymax: max, grid: true, points: [{ x, y, label: "A" }, ...pts.slice(1, level >= 3 ? 4 : 1).map((q, i) => ({ x: q[0], y: q[1], label: lab[i + 1] }))] },
        hints: ["Read the x-coordinate first: how far right is A?", "Then read the y-coordinate: how far up is A?"],
        steps: [`A is ${x} units right and ${y} units up.`, `A = **(${x}, ${y})**.`],
        data: { mode, x, y },
      };
    },
  },

  "el.pictograph": {
    lesson: [
      "A **pictograph** uses pictures to show data. The **key** tells how many each picture stands for.",
      "If one star stands for 4 books, then 3 stars mean $3 \\times 4 = 12$ books, and half a star means 2 books.",
      "Always read the key first, then count the pictures and multiply.",
    ].join("\n\n"),
    gen(r, level) {
      const key = L(level, [2, r.pick([2, 5]), r.pick([5, 10]), r.pick([4, 10]), r.pick([4, 6, 10])]);
      const half = level >= 4;
      const cats = r.pick([["Apples", "Bananas", "Grapes", "Pears"], ["Soccer", "Tennis", "Swimming", "Hockey"], ["Mon", "Tue", "Wed", "Thu"], ["Red", "Blue", "Green", "Yellow"]]);
      const unitW = r.pick(["votes", "books", "students", "points"]);
      const values = cats.map(() => r.int(1, 7) * key + (half && r.chance(0.4) ? key / 2 : 0));
      const ask = L(level, ["one", r.pick(["one", "more"]), r.pick(["more", "total"]), r.pick(["more", "total"]), r.pick(["more", "total", "two"])]);
      let i = r.int(0, 3), j = (i + r.int(1, 3)) % 4;
      if (values[i] === values[j]) values[i] += key;
      if (ask === "more" && values[i] < values[j]) [i, j] = [j, i];
      let q, ans, steps;
      if (ask === "one") { q = `How many ${unitW} are shown for **${cats[i]}**?`; ans = values[i]; steps = [`${cats[i]} has ${values[i] / key} pictures; each is ${key}.`, `${m(`${values[i] / key} ${T} ${key} = ${ans}`)}. Answer: **${ans}**.`]; }
      else if (ask === "more") { q = `How many more ${unitW} does **${cats[i]}** have than **${cats[j]}**?`; ans = values[i] - values[j]; steps = [`${cats[i]}: ${values[i]}. ${cats[j]}: ${values[j]}.`, `${m(`${values[i]} - ${values[j]} = ${ans}`)}. Answer: **${ans}**.`]; }
      else if (ask === "two") { q = `How many ${unitW} do **${cats[i]}** and **${cats[j]}** have together?`; ans = values[i] + values[j]; steps = [`${cats[i]}: ${values[i]}. ${cats[j]}: ${values[j]}.`, `${m(`${values[i]} + ${values[j]} = ${ans}`)}. Answer: **${ans}**.`]; }
      else { q = `How many ${unitW} are shown altogether?`; ans = values.reduce((s, x) => s + x, 0); steps = [`Values: ${values.join(", ")}.`, `Total: **${ans}**.`]; }
      return {
        q: `Each picture stands for ${key} ${unitW}.${half ? " Half a picture stands for " + key / 2 + "." : ""}\n\n${q}`, a: num(ans),
        visual: { type: "pictograph", labels: cats, values, key, icon: "star" },
        hints: [`Each picture = ${key}. Count pictures and multiply.`, steps[0]],
        steps, data: { values, key, ask, i, j },
      };
    },
  },

  "el.barGraph": {
    lesson: [
      "A **bar graph** shows data with bars. Read the value of a bar by looking across from its top to the scale.",
      "Check the scale: it may count by 2s, 5s or 10s. A bar ending halfway between two lines is halfway between their values.",
      "To compare, subtract the values. To find a total, add them.",
    ].join("\n\n"),
    gen(r, level) {
      const sc = L(level, [1, 2, 5, 10, 25]);
      const cats = r.pick([["Cats", "Dogs", "Fish", "Birds", "Rabbits"], ["Spring", "Summer", "Autumn", "Winter"], ["Mon", "Tue", "Wed", "Thu", "Fri"], ["Art", "Music", "PE", "Science"]]);
      const values = cats.map(() => r.int(1, 10) * sc);
      const ask = L(level, ["one", "more", r.pick(["more", "total"]), r.pick(["more", "total", "fewest"]), r.pick(["total", "more", "fewest"])]);
      let i = r.int(0, cats.length - 1), j = (i + r.int(1, cats.length - 1)) % cats.length;
      if (values[i] === values[j]) values[i] += sc;
      if (values[i] < values[j]) [i, j] = [j, i];
      let q, ans;
      if (ask === "one") { q = `What value does the bar for **${cats[i]}** show?`; ans = values[i]; }
      else if (ask === "more") { q = `How much greater is **${cats[i]}** than **${cats[j]}**?`; ans = values[i] - values[j]; }
      else if (ask === "total") { q = `What is the total of all the bars?`; ans = values.reduce((s, x) => s + x, 0); }
      else { const mx = Math.max(...values), mn = Math.min(...values); q = `What is the difference between the tallest and shortest bars?`; ans = mx - mn; }
      return {
        q, a: num(ans),
        visual: { type: "bars", labels: cats, values, title: "Survey results" },
        hints: [`The scale counts by ${sc}.`, ask === "total" ? "Add every bar's value." : "Read the bars you need, then subtract."],
        steps: [`Bar values: ${cats.map((c, k) => `${c} ${values[k]}`).join(", ")}.`, `Answer: **${ans}**.`],
        data: { values, ask, i, j },
      };
    },
  },

  "el.linePlot": {
    lesson: (p) => [
      "A **line plot** shows each data value as an X above a number line. Several X's above the same mark mean that value appears several times.",
      "Data can be measured in fractions, such as lengths to the nearest $\\frac{1}{2}$, $\\frac{1}{4}$ or $\\frac{1}{8}$ inch.",
      (p && p.grade) === 5 ? "To share a total equally, add all the values and divide by how many there are: this is the **fair share** (or mean)." : "Count X's to answer 'how many' questions; use fraction subtraction for 'how much longer'.",
    ].join("\n\n"),
    gen(r, level, p = {}) {
      const g = p.grade || 3;
      const D = g === 3 ? L(level, [2, 2, 4, 4, 4]) : L(level, [2, 4, 4, 8, 8]);
      const lo = r.int(1, 3) * D, span = r.int(3, 5);
      const cnt = r.int(L(level, [5, 6, 8, 9, 10]), L(level, [7, 9, 10, 12, 14]));
      const vals = Array.from({ length: cnt }, () => lo + r.int(0, span)).sort((a, b) => a - b);
      const sum = vals.reduce((s, x) => s + x, 0);
      const ask = g === 3 ? L(level, ["count", "atLeast", "atLeast", "count", "atLeast"]) : g === 4 ? L(level, ["diff", "atLeast", "diff", "sumAt", "diff"]) : L(level, ["sumAt", "total", "total", "share", "share"]);
      const thing = r.pick(["pencils", "leaves", "worms", "ribbons"]);
      const lab = (x) => ftexMixed(frac(x, D));
      let q, ans;
      const x0 = r.pick(vals);
      if (ask === "count") { q = `The line plot shows the lengths of some ${thing} in inches. How many ${thing} were measured?`; ans = num(cnt); }
      else if (ask === "atLeast") { q = `The line plot shows the lengths of some ${thing} in inches. How many ${thing} are at least ${m(lab(x0))} inches long?`; ans = num(vals.filter((v) => v >= x0).length); }
      else if (ask === "diff") { q = `The line plot shows the lengths of some ${thing} in inches. How much longer is the longest than the shortest? Answer in inches.`; ans = fracAns(frac(vals[vals.length - 1] - vals[0], D), false); }
      else if (ask === "sumAt") { const k = vals.filter((v) => v === x0).length; q = `The line plot shows the lengths of some ${thing} in inches. What is the total length of all the ${thing} that are ${m(lab(x0))} inches long?`; ans = fracAns(frac(k * x0, D), g === 5); }
      else if (ask === "total") { q = `The line plot shows the lengths of some ${thing} in inches. If they were laid end to end, what would the total length be?`; ans = fracAns(frac(sum, D), true); }
      else { q = `The line plot shows how much water (in litres) is in each of several jugs. If the water were shared equally among all the jugs, how much would each jug hold?`; ans = fracAns(frac(sum, D * cnt), true); }
      const vf = frac(vals[0], D);
      return {
        q: q + (ans.kind === "frac" && g === 5 ? " Give your answer in simplest form." : ""), a: ans,
        visual: { type: "lineplot", min: lo / D, max: (lo + span) / D, step: 1 / D, values: vals.map((v) => v / D), label: ask === "share" ? "litres" : "inches" },
        hints: [ask === "count" ? "Count every X." : ask === "atLeast" ? `Count the X's at ${m(lab(x0))} and to its right.` : "Read the values from the plot; each X is one item.", ask === "share" ? `Add all ${cnt} values, then divide by ${cnt}.` : `The smallest value is ${m(fMixedTex(vf))}.`],
        steps: [`Values (in ${D === 2 ? "halves" : D === 4 ? "quarters" : "eighths"}): ${vals.map((v) => m(lab(v))).join(", ")}.`,
          ask === "share" ? `Total: ${m(`${ft(sum, D)}`)}; shared among ${cnt}: ${m(`${ft(sum, D)} ${DV} ${cnt} = ${fTex(frac(sum, D * cnt))}`)}.` : ask === "total" ? `Total: ${m(`${ft(sum, D)} = ${ftexMixed(frac(sum, D))}`)}.` : "",
          `Answer: ${ans.kind === "num" ? `**${ans.value}**` : m(ftexMixed(frac(ans.n, ans.d)))}.`].filter(Boolean),
        data: { D, vals, ask, x0 },
      };
    },
  },
};

export const GENERATORS = { ...G1, ...G2, ...G3, ...G4 };

/* ==================================================================== SKILLS */

const S = (id, name, grade, subject, topic, std, gen, params, keywords, fact) => {
  const o = { id, name, grade, subject, topic, std, gen, params, keywords };
  if (fact) o.fact = true;
  return o;
};
const ALL13 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const SKILLS = [
  // ---------------------------------------------------------------- GRADE 3
  ...ALL13.map((f) => S(`g3-mult-facts-${f}`, `Multiply by ${f}`, "3", "operations", "Multiplication facts", "3.OA.C.7", "el.multFact", { factors: [f] }, ["times tables", `${f} times table`, "multiplication"], true)),
  S("g3-mult-facts-mixed", "Multiplication facts to 12 × 12", "3", "mental", "Multiplication facts", "3.OA.C.7", "el.multFact", { factors: ALL13 }, ["times tables", "mixed facts"], true),
  S("g3-div-facts-2-5-10", "Divide by 2, 5 and 10", "3", "operations", "Division facts", "3.OA.C.7", "el.divFact", { divisors: [2, 5, 10] }, ["division facts"], true),
  S("g3-div-facts-3-4-6", "Divide by 3, 4 and 6", "3", "operations", "Division facts", "3.OA.C.7", "el.divFact", { divisors: [3, 4, 6] }, ["division facts"], true),
  S("g3-div-facts-7-8-9", "Divide by 7, 8 and 9", "3", "operations", "Division facts", "3.OA.C.7", "el.divFact", { divisors: [7, 8, 9] }, ["division facts"], true),
  S("g3-div-facts-11-12", "Divide by 1, 11 and 12", "3", "operations", "Division facts", "3.OA.C.7", "el.divFact", { divisors: [1, 11, 12] }, ["division facts"], true),
  S("g3-div-facts-mixed", "Division facts to 144 ÷ 12", "3", "mental", "Division facts", "3.OA.C.7", "el.divFact", { divisors: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }, ["division facts", "mixed facts"], true),
  S("g3-mult-properties", "Properties of multiplication", "3", "operations", "Properties", "3.OA.B.5", "el.properties", {}, ["commutative", "associative", "distributive", "identity", "zero property"]),
  S("g3-mult-div-word", "Multiplication & division word problems", "3", "operations", "Word problems", "3.OA.A.3", "el.multDivWord", {}, ["equal groups", "arrays", "sharing"]),
  S("g3-unknown-number", "Find the unknown number in × and ÷ equations", "3", "algebra", "Equations", "3.OA.A.4", "el.unknownNum", {}, ["missing factor", "unknown", "equation"]),
  S("g3-mult-tens", "Multiply by multiples of 10", "3", "operations", "Multiplication", "3.NBT.A.3", "el.multTens", {}, ["tens", "place value"]),
  S("g3-add-1000", "Add within 1,000", "3", "operations", "Addition & subtraction", "3.NBT.A.2", "el.addSub", { max: 1000, op: "add" }, ["column addition", "regrouping"]),
  S("g3-sub-1000", "Subtract within 1,000", "3", "operations", "Addition & subtraction", "3.NBT.A.2", "el.addSub", { max: 1000, op: "sub" }, ["column subtraction", "borrowing"]),
  S("g3-round-10-100", "Round to the nearest 10 or 100", "3", "number", "Rounding", "3.NBT.A.1", "el.round", { places: [10, 100], digits: [2, 3, 3, 3, 4] }, ["rounding"]),
  S("g3-estimate", "Estimate sums and differences", "3", "number", "Estimation", "3.OA.D.8", "el.estimate", { ops: ["add", "sub"] }, ["estimate", "rounding"]),
  S("g3-two-step", "Two-step word problems", "3", "operations", "Word problems", "3.OA.D.8", "el.multiStep", { grade: 3 }, ["two-step", "word problems"]),
  S("g3-io-tables", "Input/output tables", "3", "algebra", "Patterns", "3.OA.D.9", "el.ioTable", { grade: 3 }, ["rule", "function table", "patterns"]),
  S("g3-frac-unit", "Name fractions and unit fractions", "3", "fractions", "Understanding fractions", "3.NF.A.1", "el.fracIdentify", {}, ["unit fraction", "shaded", "numerator", "denominator"]),
  S("g3-frac-numberline", "Fractions on a number line", "3", "fractions", "Understanding fractions", "3.NF.A.2", "el.fracNumberLine", {}, ["number line"]),
  S("g3-frac-equiv", "Equivalent fractions and whole numbers", "3", "fractions", "Equivalent fractions", "3.NF.A.3", "el.fracEquiv", { grade: 3 }, ["equivalent", "whole numbers as fractions"]),
  S("g3-frac-compare", "Compare fractions (same numerator or denominator)", "3", "fractions", "Comparing fractions", "3.NF.A.3.D", "el.fracCompare", { mode: "same" }, ["compare", "greater than", "less than"]),
  S("g3-area-count", "Area by counting unit squares", "3", "measurement", "Area", "3.MD.C.6", "el.area", { mode: "count" }, ["area", "square units"]),
  S("g3-area-rect", "Area of rectangles", "3", "measurement", "Area", "3.MD.C.7", "el.area", { mode: "rect", max: [5, 7, 9, 10, 12] }, ["area", "length times width"]),
  S("g3-area-composite", "Area of rectilinear shapes", "3", "measurement", "Area", "3.MD.C.7.D", "el.compositeArea", {}, ["composite area", "L-shape"]),
  S("g3-perimeter", "Perimeter of polygons", "3", "measurement", "Perimeter", "3.MD.D.8", "el.perimeter", { grade: 3 }, ["perimeter", "missing side"]),
  S("g3-tell-time", "Tell time to the nearest minute", "3", "measurement", "Time", "3.MD.A.1", "el.clockRead", {}, ["clock", "time"]),
  S("g3-elapsed-time", "Elapsed time", "3", "measurement", "Time", "3.MD.A.1", "el.elapsedTime", {}, ["elapsed time", "minutes"]),
  S("g3-mass-volume", "Mass and liquid volume problems", "3", "measurement", "Mass & volume", "3.MD.A.2", "el.measureWord", {}, ["grams", "kilograms", "litres", "millilitres"]),
  S("g3-quadrilaterals", "Name quadrilaterals", "3", "geometry", "Shapes", "3.G.A.1", "el.classifyQuad", { grade: 3 }, ["square", "rectangle", "rhombus", "trapezoid", "parallelogram"]),
  S("g3-pictographs", "Read scaled pictographs", "3", "data", "Graphs", "3.MD.B.3", "el.pictograph", {}, ["pictograph", "key"]),
  S("g3-bar-graphs", "Read scaled bar graphs", "3", "data", "Graphs", "3.MD.B.3", "el.barGraph", {}, ["bar graph", "scale"]),
  S("g3-line-plots", "Line plots with halves and quarters", "3", "data", "Line plots", "3.MD.B.4", "el.linePlot", { grade: 3 }, ["line plot", "measurement data"]),

  // ---------------------------------------------------------------- GRADE 4
  S("g4-place-value", "Place value to millions", "4", "number", "Place value", "4.NBT.A.1", "el.placeValue", {}, ["digit value", "millions"]),
  S("g4-number-forms", "Standard, expanded and word form", "4", "number", "Place value", "4.NBT.A.2", "el.expandedForm", {}, ["expanded form", "word form"]),
  S("g4-compare-whole", "Compare multi-digit numbers", "4", "number", "Place value", "4.NBT.A.2", "el.compare", {}, ["compare", "greater than"]),
  S("g4-round-any", "Round multi-digit numbers to any place", "4", "number", "Rounding", "4.NBT.A.3", "el.round", { places: [10, 100, 1000, 10000, 100000], digits: [3, 4, 5, 6, 6] }, ["rounding"]),
  S("g4-add-multi", "Add multi-digit numbers", "4", "operations", "Addition & subtraction", "4.NBT.B.4", "el.addSub", { max: 1000000, op: "add" }, ["column addition"]),
  S("g4-sub-multi", "Subtract multi-digit numbers", "4", "operations", "Addition & subtraction", "4.NBT.B.4", "el.addSub", { max: 1000000, op: "sub" }, ["column subtraction"]),
  S("g4-mult-2x1", "Multiply 2-digit by 1-digit numbers", "4", "operations", "Multi-digit multiplication", "4.NBT.B.5", "el.multiDigit", { a: 2, b: 1 }, ["partial products", "area model"]),
  S("g4-mult-3x1", "Multiply 3-digit by 1-digit numbers", "4", "operations", "Multi-digit multiplication", "4.NBT.B.5", "el.multiDigit", { a: 3, b: 1 }, ["partial products"]),
  S("g4-mult-4x1", "Multiply 4-digit by 1-digit numbers", "4", "operations", "Multi-digit multiplication", "4.NBT.B.5", "el.multiDigit", { a: 4, b: 1 }, ["partial products"]),
  S("g4-mult-2x2", "Multiply 2-digit by 2-digit numbers", "4", "operations", "Multi-digit multiplication", "4.NBT.B.5", "el.multiDigit", { a: 2, b: 2 }, ["area model", "partial products"]),
  S("g4-estimate-products", "Estimate sums, differences and products", "4", "number", "Estimation", "4.OA.A.3", "el.estimate", { ops: ["add", "sub", "mul"] }, ["estimate"]),
  S("g4-long-div", "Divide by 1-digit numbers (no remainder)", "4", "operations", "Division", "4.NBT.B.6", "el.longDiv", { dd: [2, 3, 3, 4, 4] }, ["long division"]),
  S("g4-long-div-rem", "Divide with remainders", "4", "operations", "Division", "4.NBT.B.6", "el.longDiv", { dd: [2, 2, 3, 4, 4], rem: true }, ["long division", "remainder"]),
  S("g4-interpret-rem", "Interpret remainders in word problems", "4", "operations", "Division", "4.OA.A.3", "el.interpretRem", {}, ["remainder", "word problems"]),
  S("g4-mult-compare", "Multiplicative comparison", "4", "operations", "Word problems", "4.OA.A.2", "el.multCompare", {}, ["times as many"]),
  S("g4-multi-step", "Multi-step word problems", "4", "operations", "Word problems", "4.OA.A.3", "el.multiStep", { grade: 4 }, ["multi-step"]),
  S("g4-factors", "List factor pairs", "4", "numtheory", "Factors & multiples", "4.OA.B.4", "el.factors", { mode: "list" }, ["factors", "factor pairs"]),
  S("g4-multiples", "Identify multiples", "4", "numtheory", "Factors & multiples", "4.OA.B.4", "el.factors", { mode: "multiple" }, ["multiples"]),
  S("g4-prime-composite", "Prime and composite numbers", "4", "numtheory", "Factors & multiples", "4.OA.B.4", "el.primeComposite", {}, ["prime", "composite"]),
  S("g4-number-patterns", "Number patterns", "4", "algebra", "Patterns", "4.OA.C.5", "el.sequence", {}, ["pattern", "rule", "next term"]),
  S("g4-io-tables", "Input/output tables with two-step rules", "4", "algebra", "Patterns", "4.OA.C.5", "el.ioTable", { grade: 4 }, ["rule", "function table"]),
  S("g4-frac-equiv", "Equivalent fractions", "4", "fractions", "Equivalent fractions", "4.NF.A.1", "el.fracEquiv", { grade: 4 }, ["equivalent fractions"]),
  S("g4-frac-compare", "Compare fractions with unlike denominators", "4", "fractions", "Comparing fractions", "4.NF.A.2", "el.fracCompare", { mode: "unlike" }, ["compare", "benchmark", "common denominator"]),
  S("g4-frac-add-like", "Add fractions with like denominators", "4", "fractions", "Adding & subtracting fractions", "4.NF.B.3.A", "el.fracAddSub", { like: true, op: "add" }, ["add fractions"]),
  S("g4-frac-sub-like", "Subtract fractions with like denominators", "4", "fractions", "Adding & subtracting fractions", "4.NF.B.3.A", "el.fracAddSub", { like: true, op: "sub" }, ["subtract fractions"]),
  S("g4-mixed-improper", "Mixed numbers and improper fractions", "4", "fractions", "Mixed numbers", "4.NF.B.3.B", "el.mixedImproper", {}, ["mixed number", "improper fraction"]),
  S("g4-mixed-add-sub", "Add and subtract mixed numbers (like denominators)", "4", "fractions", "Mixed numbers", "4.NF.B.3.C", "el.mixedAddSub", { like: true }, ["mixed numbers", "regrouping"]),
  S("g4-frac-times-whole", "Multiply a fraction by a whole number", "4", "fractions", "Multiplying fractions", "4.NF.B.4", "el.fracMult", { whole: true }, ["fraction times whole"]),
  S("g4-frac-word", "Fraction word problems", "4", "fractions", "Fraction word problems", "4.NF.B.3.D", "el.fracWord", { grade: 4 }, ["word problems"]),
  S("g4-dec-frac", "Decimals and fractions (tenths & hundredths)", "4", "fractions", "Decimals", "4.NF.C.6", "el.decFrac", { grade: 4 }, ["tenths", "hundredths", "decimal notation"]),
  S("g4-dec-compare", "Compare decimals to hundredths", "4", "fractions", "Decimals", "4.NF.C.7", "el.compare", { dec: true, dp: 2 }, ["compare decimals"]),
  S("g4-area-missing", "Area: find a missing side", "4", "measurement", "Area & perimeter", "4.MD.A.3", "el.area", { mode: "missing", max: [9, 12, 15, 20, 30] }, ["area", "missing side"]),
  S("g4-area-perimeter", "Perimeter with larger numbers", "4", "measurement", "Area & perimeter", "4.MD.A.3", "el.perimeter", { grade: 4 }, ["perimeter"]),
  S("g4-convert", "Convert measurement units", "4", "measurement", "Unit conversion", "4.MD.A.1", "el.convert", { grade: 4 }, ["metric", "customary", "time units"]),
  S("g4-money", "Money: making change", "4", "measurement", "Money", "4.MD.A.2", "el.money", { mode: "change" }, ["change", "dollars", "cents"]),
  S("g4-line-plots", "Line plots with fractions", "4", "data", "Line plots", "4.MD.B.4", "el.linePlot", { grade: 4 }, ["line plot", "fractions"]),
  S("g4-angle-classify", "Classify angles", "4", "geometry", "Angles", "4.G.A.1", "el.angle", { mode: "classify" }, ["acute", "right", "obtuse", "straight"]),
  S("g4-angle-measure", "Measure angles with a protractor", "4", "geometry", "Angles", "4.MD.C.6", "el.angle", { mode: "measure" }, ["protractor", "degrees"]),
  S("g4-angle-add", "Add angles and find missing angles", "4", "geometry", "Angles", "4.MD.C.7", "el.angleAdd", {}, ["angle addition", "missing angle"]),
  S("g4-lines", "Parallel and perpendicular lines", "4", "geometry", "Lines", "4.G.A.1", "el.linesRel", {}, ["parallel", "perpendicular"]),
  S("g4-triangles", "Classify triangles", "4", "geometry", "Shapes", "4.G.A.2", "el.classifyTriangle", {}, ["equilateral", "isosceles", "scalene", "acute", "obtuse", "right triangle"]),
  S("g4-symmetry", "Lines of symmetry", "4", "geometry", "Symmetry", "4.G.A.3", "el.symmetry", {}, ["line of symmetry"]),

  // ---------------------------------------------------------------- GRADE 5
  S("g5-place-value-dec", "Decimal place value to thousandths", "5", "number", "Place value", "5.NBT.A.1", "el.placeValue", { dec: true }, ["tenths", "hundredths", "thousandths"]),
  S("g5-dec-forms", "Decimals in expanded and word form", "5", "number", "Place value", "5.NBT.A.3.A", "el.expandedForm", { dec: true }, ["expanded form", "word form", "decimals"]),
  S("g5-powers-of-10", "Multiply and divide by powers of 10", "5", "number", "Place value", "5.NBT.A.2", "el.powersOf10", {}, ["powers of ten", "exponents"]),
  S("g5-dec-compare", "Compare decimals to thousandths", "5", "fractions", "Decimals", "5.NBT.A.3.B", "el.compare", { dec: true, dp: 3 }, ["compare decimals"]),
  S("g5-dec-order", "Order decimals", "5", "fractions", "Decimals", "5.NBT.A.3.B", "el.order", { kind: "dec" }, ["order decimals"]),
  S("g5-round-dec", "Round decimals", "5", "fractions", "Decimals", "5.NBT.A.4", "el.round", { dec: true }, ["round decimals"]),
  S("g5-dec-add", "Add decimals", "5", "fractions", "Decimal operations", "5.NBT.B.7", "el.decArith", { op: "add" }, ["add decimals"]),
  S("g5-dec-sub", "Subtract decimals", "5", "fractions", "Decimal operations", "5.NBT.B.7", "el.decArith", { op: "sub" }, ["subtract decimals"]),
  S("g5-dec-mult", "Multiply decimals", "5", "fractions", "Decimal operations", "5.NBT.B.7", "el.decArith", { op: "mul" }, ["multiply decimals"]),
  S("g5-dec-div", "Divide decimals", "5", "fractions", "Decimal operations", "5.NBT.B.7", "el.decArith", { op: "div" }, ["divide decimals"]),
  S("g5-dec-frac", "Decimals and fractions to thousandths", "5", "fractions", "Decimals", "5.NBT.A.3.A", "el.decFrac", { grade: 5 }, ["thousandths", "convert fractions"]),
  S("g5-mult-multi", "Multiply multi-digit numbers", "5", "operations", "Multi-digit multiplication", "5.NBT.B.5", "el.multiDigit", { a: [3, 4], b: 2 }, ["standard algorithm"]),
  S("g5-long-div-2digit", "Divide by 2-digit divisors", "5", "operations", "Division", "5.NBT.B.6", "el.longDiv", { ds: 2, dd: [3, 3, 4, 4, 4] }, ["long division", "two-digit divisor"]),
  S("g5-order-ops", "Order of operations", "5", "algebra", "Expressions", "5.OA.A.1", "el.orderOps", { brackets: false }, ["order of operations"]),
  S("g5-order-ops-brackets", "Order of operations with brackets", "5", "algebra", "Expressions", "5.OA.A.1", "el.orderOps", { brackets: true }, ["parentheses", "brackets"]),
  S("g5-num-expr", "Write and interpret numerical expressions", "5", "algebra", "Expressions", "5.OA.A.2", "el.numExpr", {}, ["expressions", "words to symbols"]),
  S("g5-io-tables", "Patterns and rules", "5", "algebra", "Patterns", "5.OA.B.3", "el.ioTable", { grade: 5 }, ["rule", "function table"]),
  S("g5-frac-simplify", "Simplify fractions", "5", "fractions", "Equivalent fractions", "5.NF.A.1", "el.simplify", {}, ["simplest form", "GCF"]),
  S("g5-frac-order", "Order fractions", "5", "fractions", "Comparing fractions", "5.NF.A.1", "el.order", { kind: "frac" }, ["order fractions"]),
  S("g5-frac-add-unlike", "Add fractions with unlike denominators", "5", "fractions", "Adding & subtracting fractions", "5.NF.A.1", "el.fracAddSub", { like: false, op: "add" }, ["common denominator"]),
  S("g5-frac-sub-unlike", "Subtract fractions with unlike denominators", "5", "fractions", "Adding & subtracting fractions", "5.NF.A.1", "el.fracAddSub", { like: false, op: "sub" }, ["common denominator"]),
  S("g5-mixed-add-sub", "Add and subtract mixed numbers (unlike denominators)", "5", "fractions", "Mixed numbers", "5.NF.A.1", "el.mixedAddSub", { like: false }, ["mixed numbers"]),
  S("g5-frac-mult", "Multiply fractions", "5", "fractions", "Multiplying fractions", "5.NF.B.4", "el.fracMult", { whole: false }, ["fraction times fraction", "area model"]),
  S("g5-frac-div", "Divide unit fractions and whole numbers", "5", "fractions", "Dividing fractions", "5.NF.B.7", "el.fracDiv", {}, ["divide fractions"]),
  S("g5-frac-word", "Fraction word problems", "5", "fractions", "Fraction word problems", "5.NF.B.6", "el.fracWord", { grade: 5 }, ["word problems"]),
  S("g5-volume-cubes", "Volume with unit cubes", "5", "measurement", "Volume", "5.MD.C.4", "el.volume", { mode: "cubes" }, ["unit cubes", "volume"]),
  S("g5-volume", "Volume of rectangular prisms", "5", "measurement", "Volume", "5.MD.C.5", "el.volume", { mode: "prism" }, ["volume", "l × w × h"]),
  S("g5-convert", "Convert units (with decimals)", "5", "measurement", "Unit conversion", "5.MD.A.1", "el.convert", { grade: 5 }, ["metric", "customary", "conversion"]),
  S("g5-money", "Multi-step money problems", "5", "measurement", "Money", "4.MD.A.2", "el.money", { mode: "multi" }, ["money", "total cost", "change"]),
  S("g5-coord-read", "Read points on the coordinate plane", "5", "geometry", "Coordinate plane", "5.G.A.1", "el.coord", { mode: "read" }, ["ordered pair", "coordinates"]),
  S("g5-coord-plot", "Find points from ordered pairs", "5", "geometry", "Coordinate plane", "5.G.A.1", "el.coord", { mode: "plot" }, ["plot points"]),
  S("g5-coord-dist", "Distance along grid lines", "5", "geometry", "Coordinate plane", "5.G.A.2", "el.coord", { mode: "dist" }, ["distance", "coordinates"]),
  S("g5-quad-hierarchy", "Quadrilateral families", "5", "geometry", "Shapes", "5.G.B.3", "el.classifyQuad", { grade: 5 }, ["hierarchy", "always sometimes never"]),
  S("g5-line-plots", "Line plots: totals and fair shares", "5", "data", "Line plots", "5.MD.B.2", "el.linePlot", { grade: 5 }, ["line plot", "fractions", "fair share"]),
  S("g5-multi-step", "Multi-step word problems", "5", "operations", "Word problems", "5.NBT.B.5", "el.multiStep", { grade: 5 }, ["multi-step"]),
];
