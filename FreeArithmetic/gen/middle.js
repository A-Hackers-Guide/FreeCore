// FreeArithmetic content module: grades 6-8 / pre-algebra.
// Generator prefix "m.", skill ids "g6-", "g7-", "g8-". Pure (no DOM).
// See engine/contract.js for the module format.
import {
  gcd, lcm, gcdAll, lcmAll, frac, fAdd, fSub, fMul, fDiv, fNeg, fAbs, fCmp, fVal, fPow, fStr, fTex, fMixedTex,
  fmt, fixed, roundTo, commas, paren,
} from "../engine/num.js";

const G = {};

/* ============================================================ helpers */

const NAMES = ["Aisha", "Bruno", "Chen", "Dalia", "Emeka", "Freya", "Gus", "Hana", "Ivan", "Jade", "Kofi", "Lena",
  "Mateo", "Nia", "Omar", "Priya", "Quinn", "Rosa", "Sven", "Tariq", "Uma", "Viktor", "Wren", "Ximena", "Yusuf", "Zoe",
  "Imani", "Luca", "Sora", "Farah", "Diego", "Maren"];
const nm = (r) => r.pick(NAMES);
const byL = (level, arr) => arr[Math.max(1, Math.min(arr.length, level)) - 1];
const cl = (x) => Number(Number(x).toPrecision(12));
const N = (value, extra) => ({ kind: "num", value: cl(value), ...(extra || {}) });
const Q = (f, extra) => { f = frac(f); return f.d === 1 ? N(f.n, extra) : { kind: "frac", n: f.n, d: f.d, ...(extra || {}) }; };
const M = (v) => ({ kind: "money", value: roundTo(v, 2) });
const F = (n, d = 1) => frac(n, d);
// TeX of a fraction object (or integer)
const T = (f) => fTex(frac(f));
const TM = (f) => fMixedTex(frac(f));
// plain expr syntax of a fraction, bracketed
const E = (f) => { f = frac(f); return f.d === 1 ? `(${f.n})` : `(${f.n}/${f.d})`; };
const cash = (v) => { v = roundTo(v, 2); const s = Number.isInteger(v) ? commas(v) : commas(Math.trunc(v)) + "." + fixed(Math.abs(v), 2).split(".")[1]; return "\\$" + s; };
const cashC = (c) => cash(c / 100); // from cents
const deg = (x) => `${fmt(x)}^{\\circ}`;
const isIntish = (x) => Math.abs(x - Math.round(x)) < 1e-9;
const dps = (x) => { const s = fmt(x); return s.includes(".") ? s.split(".")[1].length : 0; };

// Multiple choice: correct + distinct wrongs (max total `max`), shuffled.
function choice(r, correct, wrongs, max = 4) {
  const opts = [correct];
  for (const w of wrongs) {
    if (opts.length >= max) break;
    if (w == null || opts.includes(w)) continue;
    opts.push(w);
  }
  r.shuffle(opts);
  return { choices: opts, a: { kind: "choice", index: opts.indexOf(correct) } };
}
function coprimePair(r, max, min = 1) {
  for (let i = 0; i < 60; i++) {
    const a = r.int(min, max), b = r.int(min, max);
    if (a !== b && gcd(a, b) === 1) return [a, b];
  }
  return [2, 3];
}
function distinctInts(r, k, lo, hi) {
  const s = new Set();
  for (let i = 0; i < 500 && s.size < k; i++) s.add(r.int(lo, hi));
  let x = hi + 1;
  while (s.size < k) s.add(x++);
  return [...s];
}
// Signed integer in [lo, hi] magnitude with random sign
const sgnInt = (r, lo, hi) => r.int(lo, hi) * r.sign();
const lesson = (map) => (p) => map[(p && (p.mode || p.kind || p.op || (p.ops && p.ops[0]) || p.shape || p.solid || p.stat || p.rule || p.method)) || "_"] || map._;

/* ============================================================ ratios */

const PAIRS = [
  ["red beads", "blue beads", "beads"], ["cats", "dogs", "pets"], ["violins", "cellos", "instruments"],
  ["sunflowers", "tulips", "flowers"], ["mystery novels", "comics", "books"], ["vans", "trucks", "vehicles"],
  ["lemons", "limes", "pieces of fruit"], ["goldfish", "guppies", "fish"], ["hikers", "cyclists", "people"],
  ["oak trees", "pine trees", "trees"],
];

G["m.ratio"] = {
  lesson: lesson({
    simplify: "A **ratio** compares two amounts, written $a : b$ or \"a to b\".\n\nTo write a ratio in **simplest form**, divide both parts by their greatest common factor (GCF). The comparison stays the same, only the numbers get smaller.\n\nExample: $18 : 24$. The GCF is 6, so $18 : 24 = 3 : 4$.",
    equiv: "**Equivalent ratios** describe the same comparison. You get one by multiplying (or dividing) *both* parts by the same number.\n\nTo fill a gap in $a : b = c : \\blank$, find what turned $a$ into $c$ and do the same to $b$.\n\nExample: $3 : 5 = 12 : \\blank$. Since $3 \\times 4 = 12$, the gap is $5 \\times 4 = 20$.",
    partWhole: "A **part-to-part** ratio compares one group with another group. A **part-to-whole** ratio compares one group with the total.\n\nTo get a part-to-whole fraction, add all the parts to find the whole, then write $\\dfrac{\\text{part}}{\\text{whole}}$ and simplify.\n\nExample: 4 apples and 6 pears. The whole is 10 pieces of fruit, so the fraction that are pears is $\\frac{6}{10} = \\frac{3}{5}$.",
    _: "Ratios compare quantities.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "simplify") {
      const [a0, b0] = coprimePair(r, byL(level, [5, 6, 9, 12, 15]));
      const k = r.int(2, byL(level, [4, 6, 9, 12, 16]));
      const a = a0 * k, b = b0 * k;
      const [A, B] = r.pick(PAIRS);
      const ctx = level >= 3 && r.chance(0.5);
      const q = ctx ? `A club counted ${a} ${A} and ${b} ${B}. Write the ratio of ${A} to ${B} in simplest form (like 2:3).`
        : `Write the ratio $${a} : ${b}$ in simplest form (like 2:3).`;
      return {
        q, a: { kind: "text", accept: [`${a0}:${b0}`, `${a0}to${b0}`], display: `$${a0} : ${b0}$` },
        hints: [`Look for the greatest number that divides both ${a} and ${b}.`, `The GCF of ${a} and ${b} is ${k}. Divide both parts by it.`],
        steps: [`GCF$(${a}, ${b}) = ${k}$.`, `$${a} \\div ${k} = ${a0}$ and $${b} \\div ${k} = ${b0}$.`, `Simplest form: $${a0} : ${b0}$.`],
        data: { mode, a, b }, keypad: "text",
      };
    }
    if (mode === "equiv") {
      const [a0, b0] = coprimePair(r, byL(level, [5, 6, 9, 10, 12]));
      const j = level >= 4 ? r.int(2, 4) : 1;
      let k = r.int(2, byL(level, [5, 8, 10, 12, 15]));
      if (k === j) k = j + 1;
      const vals = [a0 * j, b0 * j, a0 * k, b0 * k];
      const hide = level <= 2 ? 3 : r.int(0, 3);
      const show = vals.map((v, i) => (i === hide ? "\\blank" : String(v)));
      const known = hide < 2 ? [2, 3] : [0, 1];
      const other = hide < 2 ? [0, 1] : [2, 3];
      const sameCol = hide % 2;
      const from = known[sameCol], to = hide;
      const partner = other.find((i) => i !== hide);
      const partnerKnown = known.find((i) => i % 2 === partner % 2);
      const factor = frac(vals[partner], vals[partnerKnown]);
      return {
        q: `Find the missing number so the ratios are equivalent: $${show[0]} : ${show[1]} = ${show[2]} : ${show[3]}$`,
        a: N(vals[hide]),
        hints: [`Compare the two numbers that are in the same position and both known: ${vals[partnerKnown]} and ${vals[partner]}.`,
          `${vals[partnerKnown]} is multiplied by $${T(factor)}$ to give ${vals[partner]}. Do the same to ${vals[from]}.`],
        steps: [`Scale factor: $${vals[partner]} \\div ${vals[partnerKnown]} = ${T(factor)}$.`, `Missing number: $${vals[from]} \\times ${T(factor)} = ${vals[to]}$.`,
          `Check: $${vals[0]} \\times ${vals[3]} = ${vals[1]} \\times ${vals[2]} = ${vals[0] * vals[3]}$.`],
        data: { mode, vals, hide },
      };
    }
    // partWhole
    const cols = r.sample(["red", "green", "yellow", "blue", "white", "purple", "orange"], level >= 5 ? 3 : 2);
    const max = byL(level, [6, 9, 12, 15, 15]);
    let parts = cols.map(() => r.int(1, max));
    if (parts.every((x) => x === parts[0])) parts[0] += 1;
    const ask = r.int(0, cols.length - 1);
    const total = parts.reduce((s, x) => s + x, 0);
    const list = cols.map((c, i) => `${parts[i]} ${c}`).join(cols.length === 3 ? ", " : " and ").replace(/, ([^,]*)$/, ", and $1");
    const f = frac(parts[ask], total);
    return {
      q: `A jar holds ${list} counters. What fraction of all the counters are ${cols[ask]}?`,
      a: Q(f),
      hints: [`First find the whole: add all the counters.`, `There are ${total} counters in all, and ${parts[ask]} are ${cols[ask]}.`],
      steps: [`Whole: $${parts.join(" + ")} = ${total}$.`, `Part to whole: $\\dfrac{${parts[ask]}}{${total}}${f.n !== parts[ask] ? " = " + T(f) : ""}$.`],
      data: { mode, parts, ask },
    };
  },
};

const TABLE_CTX = [["Cups of flour", "Cups of milk"], ["Laps swum", "Minutes"], ["Tickets", "Cost (\\$)"], ["Boxes", "Pencils"],
  ["Gallons of paint", "Walls painted"], ["Scoops of powder", "Cups of water"]];

G["m.ratioTable"] = {
  lesson: lesson({
    table: "A **ratio table** lists equivalent ratios. Every row is the first row multiplied by the same number.\n\nTo fill a gap, find a complete row, work out the multiplier that turns one column into the other (or one row into another), and apply it.\n\nExample: if 2 cups of flour go with 3 cups of milk, then 8 cups of flour go with $3 \\times 4 = 12$ cups of milk.",
    tape: "A **tape diagram** splits a total into equal units. If the ratio is $a : b$, draw $a$ units for the first group and $b$ units for the second.\n\n1. Count all the units: $a + b$ (or the difference $b - a$ if you know how many more).\n2. Divide to find one unit.\n3. Multiply to find the group you need.\n\nExample: ratio $2 : 3$, total 40. There are 5 units, so one unit is 8, and the groups are 16 and 24.",
    _: "Ratio tables.",
  }),
  gen(r, level, p) {
    if (p.mode === "table") {
      const f = level >= 5 ? 2 : 1;
      const [a0, b0] = coprimePair(r, byL(level, [5, 6, 8, 10, 6]));
      const a = a0 * f, b = b0 * f;
      const pool = level >= 5 ? [0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6] : Array.from({ length: byL(level, [5, 8, 10, 12, 12]) }, (_, i) => i + 1);
      const mults = r.sample(pool, 4).sort((x, y) => x - y);
      const hideCol = r.int(1, 3), hideRow = r.int(0, 1);
      const [A, B] = r.pick(TABLE_CTX);
      const rows = mults.map((m, i) => [i === hideCol && hideRow === 0 ? "?" : fmt(a * m), i === hideCol && hideRow === 1 ? "?" : fmt(b * m)]);
      const ref = mults.findIndex((_, i) => i !== hideCol);
      const known = hideRow === 0 ? b * mults[hideCol] : a * mults[hideCol];
      const ans = hideRow === 0 ? a * mults[hideCol] : b * mults[hideCol];
      const rate = hideRow === 0 ? frac(a, b) : frac(b, a);
      return {
        q: `The table shows equivalent ratios. What number replaces the **?**`,
        a: N(ans),
        visual: { type: "table", head: [A, B], rows },
        hints: [`Use the row ${fmt(a * mults[ref])}, ${fmt(b * mults[ref])} to see how the columns are related.`,
          `Each ${hideRow === 0 ? A : B} value is $${T(rate)}$ times the ${hideRow === 0 ? B : A} value in its row.`],
        steps: [`Each ${hideRow === 0 ? A : B} value is $${T(rate)}$ times the other value in its row.`,
          `$${fmt(known)} \\times ${T(rate)} = ${fmt(ans)}$.`],
        data: { mode: "table", a, b, mults, hideRow, hideCol },
      };
    }
    // tape
    const [a, b] = coprimePair(r, byL(level, [4, 5, 7, 9, 11]));
    const k = r.int(2, byL(level, [5, 8, 10, 15, 20]));
    const given = level >= 4 && r.chance(0.5) ? "diff" : "total";
    const ask = level >= 5 && given === "diff" && r.chance(0.5) ? "total" : r.pick(["A", "B"]);
    const [A, B, W] = r.pick(PAIRS);
    const total = (a + b) * k, diff = Math.abs(a - b) * k;
    const more = a > b ? A : B, fewer = a > b ? B : A;
    const giv = given === "total" ? `There are ${total} ${W} altogether.` : `There are ${diff} more ${more} than ${fewer}.`;
    const askTxt = ask === "total" ? `How many ${W} are there altogether?` : `How many ${ask === "A" ? A : B} are there?`;
    const units = given === "total" ? a + b : Math.abs(a - b);
    const gv = given === "total" ? total : diff;
    const ans = ask === "A" ? a * k : ask === "B" ? b * k : total;
    return {
      q: `The ratio of ${A} to ${B} is $${a} : ${b}$. ${giv} ${askTxt}`,
      a: N(ans),
      visual: { type: "table", head: ["", "Units", "Amount"], rows: [[A, a, "?"], [B, b, "?"], [given === "total" ? "Total" : "Difference", units, gv]] },
      hints: [`Draw ${a} equal units for ${A} and ${b} for ${B}. ${given === "total" ? `All together that is ${units} units.` : `The difference is ${units} unit${units > 1 ? "s" : ""}.`}`,
        `One unit is $${gv} \\div ${units} = ${k}$.`],
      steps: [`Units ${given === "total" ? "in all" : "of difference"}: ${units}.`, `One unit: $${gv} \\div ${units} = ${k}$.`,
        ask === "total" ? `Total: $${a + b} \\times ${k} = ${ans}$.` : `${ask === "A" ? A : B}: $${ask === "A" ? a : b} \\times ${k} = ${ans}$.`],
      data: { mode: "tape", a, b, given, ask, gv },
    };
  },
};

const RATE_CTX = [
  { u: "miles", t: "hours", per: "miles per hour", s: (n, x, t) => `${n} drove ${x} miles in ${t} hours.` },
  { u: "pages", t: "minutes", per: "pages per minute", s: (n, x, t) => `${n} read ${x} pages in ${t} minutes.` },
  { u: "liters", t: "minutes", per: "liters per minute", s: (n, x, t) => `A pump moved ${x} liters of water in ${t} minutes.` },
  { u: "dollars", t: "hours", per: "dollars per hour", s: (n, x, t) => `${n} earned ${x} dollars for ${t} hours of work.` },
  { u: "kilometers", t: "hours", per: "kilometers per hour", s: (n, x, t) => `A cyclist rode ${x} kilometers in ${t} hours.` },
  { u: "words", t: "minutes", per: "words per minute", s: (n, x, t) => `${n} typed ${x} words in ${t} minutes.` },
];
const ITEMS = [["notebook", "notebooks"], ["pen", "pens"], ["mango", "mangoes"], ["sticker sheet", "sticker sheets"], ["bus ticket", "bus tickets"], ["candle", "candles"], ["muffin", "muffins"]];
const BULK = [["bottle", "bottles", "juice"], ["roll", "rolls", "paper towels"], ["bar", "bars", "granola"], ["can", "cans", "soup"], ["pack", "packs", "batteries"]];

G["m.unitRate"] = {
  lesson: lesson({
    rate: "A **rate** compares two quantities with different units, like miles and hours. A **unit rate** tells you how much for **one** unit of the second quantity.\n\nTo find it, divide: $\\text{unit rate} = \\dfrac{\\text{amount}}{\\text{number of units}}$.\n\nExample: 150 miles in 3 hours is $150 \\div 3 = 50$ miles per hour.",
    price: "The **unit price** is the cost of one item: divide the total cost by the number of items.\n\nOnce you know the unit price you can find the cost of any number of items by multiplying.\n\nExample: 4 pens cost \\$6.00, so one pen costs $6 \\div 4 = 1.50$ dollars, and 7 pens cost \\$10.50.",
    best: "To find the **better buy**, compare unit prices. Divide each total price by the number of items; the offer with the *smallest* price per item is the best deal.\n\nTip: work in cents to avoid long decimals.",
    fracRate: "Rates can involve fractions. A unit rate is still \"amount ÷ units\", even when both are fractions.\n\nDividing by a fraction means multiplying by its reciprocal: $\\dfrac{a}{b} \\div \\dfrac{c}{d} = \\dfrac{a}{b} \\times \\dfrac{d}{c}$.\n\nExample: $\\frac{1}{2}$ mile in $\\frac{1}{4}$ hour is $\\frac{1}{2} \\div \\frac{1}{4} = 2$ miles per hour.",
    _: "Rates.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "rate") {
      const c = r.pick(RATE_CTX);
      let u, t;
      if (level === 1) { u = r.int(2, 12); t = r.int(2, 6); }
      else if (level === 2) { u = r.int(8, 40); t = r.int(3, 9); }
      else if (level === 3) { u = r.int(11, 99) / 10 + r.int(0, 2) * 10; t = r.int(2, 8); }
      else if (level === 4) { u = r.int(101, 999) / 100 * (r.chance(0.5) ? 1 : 10); t = r.int(3, 12); }
      else { u = r.int(12, 60) + r.pick([0.25, 0.5, 0.75]); t = r.int(2, 9) + 0.5; }
      u = cl(u);
      const total = cl(u * t);
      return {
        q: `${c.s(nm(r), fmt(total), fmt(t))} What is the unit rate in ${c.per}?`,
        a: N(u), unit: c.per,
        hints: [`A unit rate is the amount for 1 ${c.t.replace(/s$/, "")}. Divide the ${c.u} by the ${c.t}.`, `Compute $${fmt(total)} \\div ${fmt(t)}$.`],
        steps: [`$${fmt(total)} \\div ${fmt(t)} = ${fmt(u)}$`, `The unit rate is ${fmt(u)} ${c.per}.`],
        data: { mode, total, qty: t },
      };
    }
    if (mode === "price") {
      const [one, many] = r.pick(ITEMS);
      const pc = byL(level, [r.int(1, 9) * 100, r.int(2, 24) * 25, r.int(51, 999), r.int(101, 2499), r.int(51, 1499)]);
      const n = r.int(2, byL(level, [6, 8, 9, 12, 12]));
      const tot = pc * n;
      const m = level >= 5 ? (() => { let x = r.int(2, 15); if (x === n) x++; return x; })() : null;
      const ans = m ? pc * m : pc;
      return {
        q: `${n} ${many} cost ${cashC(tot)}. ` + (m ? `At the same price, how much do ${m} ${many} cost?` : `What is the price of one ${one}?`),
        a: M(ans / 100),
        hints: [`Find the price of one ${one}: divide the total by ${n}.`, `One ${one} costs $${fixed(tot / 100, 2)} \\div ${n} = ${fixed(pc / 100, 2)}$ dollars.` + (m ? ` Now multiply by ${m}.` : "")],
        steps: [`Unit price: ${cashC(tot)} ÷ ${n} = ${cashC(pc)} per ${one}.`].concat(m ? [`${m} ${many}: ${m} × ${cashC(pc)} = ${cashC(ans)}.`] : []),
        data: { mode, totC: tot, n, m },
      };
    }
    if (mode === "best") {
      const [one, many, what] = r.pick(BULK);
      const k = level >= 5 ? 4 : 3;
      const lo = byL(level, [20, 30, 40, 45, 50]);
      const units = distinctInts(r, k, lo, lo + byL(level, [40, 50, 60, 60, 60]));
      const sizes = units.map(() => r.int(2, byL(level, [6, 10, 12, 18, 24])));
      if (level <= 2) for (let i = 0; i < k; i++) units[i] = Math.round(units[i] / 5) * 5;
      // keep unit prices distinct after rounding
      for (let i = 1; i < k; i++) while (units.slice(0, i).includes(units[i])) units[i] += 5;
      const labels = ["Offer A", "Offer B", "Offer C", "Offer D"].slice(0, k);
      const offers = labels.map((label, i) => ({ label, n: sizes[i], costC: units[i] * sizes[i] }));
      const best = offers.reduce((b, o) => (o.costC / o.n < b.costC / b.n ? o : b), offers[0]);
      const ch = choice(r, best.label, labels, k);
      return {
        q: `Which offer of ${what} has the lowest price per ${one}?\n\n` + offers.map((o) => `**${o.label}:** ${o.n} ${many} for ${cashC(o.costC)}`).join("\n"),
        ...ch,
        hints: [`Find the unit price of each offer: total ÷ number of ${many}.`, offers.map((o) => `${o.label}: ${cashC(o.costC / o.n)} each`).join("; ") + "."],
        steps: offers.map((o) => `${o.label}: ${cashC(o.costC)} ÷ ${o.n} = ${cashC(o.costC / o.n)} per ${one}.`).concat([`Lowest: **${best.label}**.`]),
        data: { mode, offers },
      };
    }
    // fracRate
    let x, y;
    if (level <= 1) { x = F(r.int(1, 3), r.pick([2, 3, 4])); y = F(1, r.pick([2, 3, 4, 5])); }
    else if (level === 2) { x = F(r.int(1, 5), r.pick([3, 4, 6, 8])); y = F(1, r.pick([2, 3, 4, 6])); }
    else if (level <= 4) { x = F(r.int(1, 7), r.pick([3, 4, 5, 8, 10])); y = F(r.int(1, 5), r.pick([2, 3, 4, 6, 8])); }
    else { x = F(r.int(5, 23), r.pick([2, 3, 4])); y = F(r.int(1, 7), r.pick([3, 4, 5, 6])); }
    if (fVal(y) >= 1 && level < 5) y = F(1, 2);
    const ctx = r.pick([
      [(a, b) => `${nm(r)} walks $${TM(a)}$ mile in $${TM(b)}$ hour.`, "miles per hour"],
      [(a, b) => `A recipe uses $${TM(a)}$ cup of sugar for $${TM(b)}$ of a batch.`, "cups of sugar per batch"],
      [(a, b) => `A painter covers $${TM(a)}$ of a wall in $${TM(b)}$ hour.`, "walls per hour"],
      [(a, b) => `A snail crawls $${TM(a)}$ meter in $${TM(b)}$ minute.`, "meters per minute"],
    ]);
    const ans = fDiv(x, y);
    return {
      q: `${ctx[0](x, y)} What is the unit rate in ${ctx[1]}? Give a fraction or whole number.`,
      a: Q(ans),
      hints: [`Unit rate = amount ÷ units: $${T(x)} \\div ${T(y)}$.`, `Multiply by the reciprocal: $${T(x)} \\times ${T(fDiv(F(1), y))}$.`],
      steps: [`$${T(x)} \\div ${T(y)} = ${T(x)} \\times ${T(fDiv(F(1), y))} = ${T(ans)}$`, `Unit rate: $${T(ans)}$ ${ctx[1]}.`],
      data: { mode, x, y },
    };
  },
};

/* ============================================================ percents */

function pickNForPercent(r, p, lo, hi, dp) {
  for (let i = 0; i < 300; i++) {
    const n = r.int(lo, hi);
    if (isIntish(p * n / 100 * 10 ** dp)) return n;
  }
  return 100 * Math.max(1, Math.round(lo / 100));
}

G["m.percent"] = {
  lesson: lesson({
    bench: "**Percent** means \"out of 100\". Some percents are easy to find in your head:\n\n• $50\\%$ is half: divide by 2.\n• $25\\%$ is a quarter: divide by 4.  $75\\%$ is three quarters.\n• $10\\%$: divide by 10.  $20\\%$ is double $10\\%$.\n• $1\\%$: divide by 100.  $5\\%$ is half of $10\\%$.\n\nExample: $10\\%$ of 340 is 34, so $20\\%$ is 68.",
    of: "To find a **percent of a number**, change the percent to a decimal (or fraction) and multiply.\n\n$p\\%$ of $n$ $= \\dfrac{p}{100} \\times n$.\n\nExample: $35\\%$ of 80 is $0.35 \\times 80 = 28$.",
    what: "To find **what percent** one number is of another, divide the part by the whole and multiply by 100.\n\n$\\text{percent} = \\dfrac{\\text{part}}{\\text{whole}} \\times 100$.\n\nExample: 18 out of 24 is $\\frac{18}{24} = 0.75$, which is $75\\%$.",
    whole: "If you know a **part** and what **percent** it is, you can find the whole.\n\n$\\text{whole} = \\text{part} \\div \\dfrac{p}{100}$, or find $1\\%$ first and multiply by 100.\n\nExample: 12 is $30\\%$ of what? $1\\%$ is $12 \\div 30 = 0.4$, so the whole is $0.4 \\times 100 = 40$.",
    _: "Percents.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "bench") {
      const pc = r.pick(byL(level, [[10, 50], [10, 25, 50], [10, 20, 25, 50, 75], [1, 5, 10, 20, 25, 50, 75], [1, 5, 15, 30, 75, 150, 200]]));
      const step = 100 / gcd(pc, 100);
      const n = step * r.int(1, Math.max(2, Math.floor(byL(level, [100, 200, 400, 800, 1200]) / step)));
      const ans = pc * n / 100;
      return {
        q: `Find $${pc}\\%$ of ${commas(n)}.`, a: N(ans),
        hints: [pc === 50 ? "50% is half." : pc === 25 ? "25% is a quarter: divide by 4." : `Start from 10% (divide by 10) or 1% (divide by 100).`,
          `$1\\%$ of ${commas(n)} is ${fmt(n / 100)}, so multiply that by ${pc}.`],
        steps: [`$${pc}\\% = \\dfrac{${pc}}{100}$`, `$\\dfrac{${pc}}{100} \\times ${n} = ${fmt(ans)}$`],
        data: { mode, p: pc, n },
      };
    }
    if (mode === "of") {
      let pc, dp = 0;
      if (level === 1) pc = r.int(1, 9) * 10;
      else if (level === 2) pc = r.int(1, 19) * 5;
      else if (level === 3) pc = r.int(1, 99);
      else if (level === 4) { pc = r.int(1, 99); dp = 1; }
      else { pc = r.pick([12.5, 2.5, 0.5, 7.5, 125, 150, 110, 37.5]); dp = 2; }
      const n = pickNForPercent(r, pc, byL(level, [10, 20, 20, 30, 40]), byL(level, [100, 200, 400, 500, 800]), dp);
      const ans = cl(pc * n / 100);
      return {
        q: `What is $${fmt(pc)}\\%$ of ${commas(n)}?`, a: N(ans),
        hints: [`Write $${fmt(pc)}\\%$ as a decimal: $${fmt(pc / 100)}$.`, `Multiply: $${fmt(pc / 100)} \\times ${n}$.`],
        steps: [`$${fmt(pc)}\\% = ${fmt(pc / 100)}$`, `$${fmt(pc / 100)} \\times ${n} = ${fmt(ans)}$`],
        data: { mode, p: pc, n },
      };
    }
    if (mode === "what") {
      const pc = level >= 5 ? r.pick([12.5, 37.5, 62.5, 87.5, 2.5, 120, 150]) : level === 1 ? r.int(1, 9) * 10 : level === 2 ? r.int(1, 19) * 5 : r.int(1, 99);
      const W = pickNForPercent(r, pc, byL(level, [10, 20, 20, 40, 40]), byL(level, [100, 200, 300, 500, 800]), 0);
      const part = cl(pc * W / 100);
      const ctx = r.chance(0.5) && level >= 2;
      return {
        q: ctx ? `${nm(r)} answered ${part} of ${W} quiz questions correctly. What percent is that?` : `What percent of ${commas(W)} is ${commas(part)}?`,
        a: N(pc), unit: "%",
        hints: [`Divide the part by the whole: $\\dfrac{${part}}{${W}}$.`, `$\\dfrac{${part}}{${W}} = ${fmt(part / W)}$. Multiply by 100.`],
        steps: [`$\\dfrac{${part}}{${W}} = ${fmt(part / W)}$`, `$${fmt(part / W)} \\times 100 = ${fmt(pc)}\\%$`],
        data: { mode, part, whole: W },
      };
    }
    // whole
    const pc = level >= 5 ? r.pick([12.5, 2.5, 7.5, 120, 150, 0.5]) : level === 1 ? r.pick([10, 20, 25, 50]) : level === 2 ? r.int(1, 19) * 5 : r.int(2, 99);
    const W = pickNForPercent(r, pc, byL(level, [10, 20, 20, 40, 40]), byL(level, [100, 200, 300, 600, 800]), 0);
    const part = cl(pc * W / 100);
    return {
      q: `${commas(part)} is $${fmt(pc)}\\%$ of what number?`, a: N(W),
      hints: [`Find $1\\%$ first: $${fmt(part)} \\div ${fmt(pc)}$.`, `$1\\%$ is ${fmt(part / pc)}. The whole is $100\\%$.`],
      steps: [`$1\\% = ${fmt(part)} \\div ${fmt(pc)} = ${fmt(part / pc)}$`, `$100\\% = ${fmt(part / pc)} \\times 100 = ${fmt(W)}$`],
      data: { mode, part, p: pc },
    };
  },
};

G["m.percentChange"] = {
  lesson: lesson({
    change: "**Percent change** compares the change with the *original* amount.\n\n$\\text{percent change} = \\dfrac{\\text{new} - \\text{original}}{\\text{original}} \\times 100$.\n\nA positive result is an increase, a negative one a decrease. Always divide by the original, not the new amount.\n\nExample: 40 to 50 is a change of 10, and $\\frac{10}{40} = 25\\%$ increase.",
    incdec: "To **increase** an amount by $p\\%$, multiply by $1 + \\frac{p}{100}$. To **decrease** by $p\\%$, multiply by $1 - \\frac{p}{100}$.\n\nExample: 80 increased by $15\\%$ is $80 \\times 1.15 = 92$.\n\nTwo changes in a row are applied one after the other: each percent is taken of the *latest* amount.",
    error: "**Percent error** measures how far an estimate or measurement is from the actual value.\n\n$\\text{percent error} = \\dfrac{|\\text{estimate} - \\text{actual}|}{\\text{actual}} \\times 100$.\n\nIt is never negative. Example: guessing 45 when the actual is 50 gives $\\frac{5}{50} = 10\\%$ error.",
    _: "Percent change.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const CTX = [["The price of a jacket", "dollars"], ["A town's population", "people"], ["A plant's height", "cm"], ["The number of club members", "members"], ["Weekly visitors to a museum", "visitors"]];
    if (mode === "change") {
      const up = r.chance(0.5);
      let pc = level === 1 ? r.int(1, 9) * 10 : level === 2 ? r.int(1, 19) * 5 : r.int(1, 95);
      if (level >= 4 && up && r.chance(0.3)) pc = r.int(101, 250);
      if (!up && pc >= 100) pc = 50;
      const O = pickNForPercent(r, pc, byL(level, [10, 20, 20, 50, 80]), byL(level, [100, 200, 300, 800, 2000]), 0);
      const nw = cl(up ? O + pc * O / 100 : O - pc * O / 100);
      const [what] = r.pick(CTX);
      return {
        q: `${what} went from ${commas(O)} to ${commas(nw)}. What is the percent ${up ? "increase" : "decrease"}?`,
        a: N(pc), unit: "%",
        hints: [`Find the change: $${fmt(Math.max(nw, O))} - ${fmt(Math.min(nw, O))}$.`, `Divide the change (${fmt(Math.abs(nw - O))}) by the **original** amount, ${O}.`],
        steps: [`Change: ${fmt(Math.abs(nw - O))}.`, `$\\dfrac{${fmt(Math.abs(nw - O))}}{${O}} = ${fmt(Math.abs(nw - O) / O)}$`, `That is a ${fmt(pc)}% ${up ? "increase" : "decrease"}.`],
        data: { mode, old: O, nw },
      };
    }
    if (mode === "incdec") {
      const nCh = level >= 5 ? 2 : 1;
      const changes = [];
      let cur = null;
      const O = byL(level, [r.int(2, 9) * 10, r.int(2, 20) * 20, r.int(20, 400), r.int(50, 900), r.int(1, 9) * 200]);
      cur = O;
      for (let i = 0; i < nCh; i++) {
        const dir = r.chance(0.5) ? 1 : -1;
        const pc = level === 1 ? r.pick([10, 20, 50]) : level === 2 ? r.int(1, 10) * 5 : r.int(1, 40);
        changes.push([pc, dir]);
        cur = cur * (1 + dir * pc / 100);
      }
      cur = cl(cur);
      const desc = changes.map(([pc, dir], i) => `${i ? "then " : ""}${dir > 0 ? "increased" : "decreased"} by $${pc}\\%$`).join(", ");
      const fac = changes.map(([pc, dir]) => fmt(1 + dir * pc / 100));
      return {
        q: `A number starts at ${commas(O)} and is ${desc}. What is the new value?`, a: N(cur),
        hints: [`An increase of $p\\%$ multiplies by $1 + \\frac{p}{100}$; a decrease multiplies by $1 - \\frac{p}{100}$.`, `Multiply ${O} by ${fac.join(nCh > 1 ? " and then by " : "")}.`],
        steps: [`$${O} \\times ${fac.join(" \\times ")} = ${fmt(cur)}$`],
        data: { mode, orig: O, changes },
      };
    }
    // error
    const round = level >= 4;
    let act, est;
    if (!round) {
      const pc = level === 1 ? r.int(1, 5) * 5 : r.int(1, 30);
      act = pickNForPercent(r, pc, 10, byL(level, [100, 200, 400]), 0);
      est = cl(act + r.sign() * pc * act / 100);
    } else {
      act = r.int(30, byL(level, [0, 0, 0, 400, 2000]));
      est = act + r.sign() * r.int(1, Math.max(2, Math.floor(act / 5)));
      if (level >= 5) { act = cl(act / 10); est = cl(est / 10); }
    }
    const pe = Math.abs(est - act) / act * 100;
    const ctx = r.pick([`${nm(r)} estimated a crowd of ${fmt(est)} people; the actual count was ${fmt(act)}.`,
      `A scale showed ${fmt(est)} g for a mass that is actually ${fmt(act)} g.`, `${nm(r)} guessed there were ${fmt(est)} beans in a jar; there were ${fmt(act)}.`]);
    return {
      q: `${ctx} What is the percent error?${round ? " Round to the nearest tenth of a percent." : ""}`,
      a: round ? N(roundTo(pe, 1), { tol: 1e-9 }) : N(pe), unit: "%",
      hints: [`Find how far off the estimate was: $|${fmt(est)} - ${fmt(act)}|$.`, `Divide that by the **actual** value, ${fmt(act)}, then multiply by 100.`],
      steps: [`Error: $|${fmt(est)} - ${fmt(act)}| = ${fmt(Math.abs(est - act))}$`, `$\\dfrac{${fmt(Math.abs(est - act))}}{${fmt(act)}} \\times 100 ${round ? "\\approx" : "="} ${fmt(round ? roundTo(pe, 1) : pe)}\\%$`],
      data: { mode, est, act, round },
    };
  },
};

function exactCents(r, lo, hi, pcts) {
  for (let i = 0; i < 400; i++) {
    const C = r.int(lo, hi);
    if (pcts.every((pc) => isIntish(C * pc / 100))) return C;
  }
  return 10000;
}

G["m.percentMoney"] = {
  lesson: lesson({
    discount: "A **discount** is an amount taken off the price. A $p\\%$ discount saves $\\frac{p}{100}$ of the original price.\n\n• Discount amount $= \\text{price} \\times \\frac{p}{100}$\n• Sale price $= \\text{price} - \\text{discount}$, or $\\text{price} \\times (1 - \\frac{p}{100})$\n\nExample: $30\\%$ off \\$50 saves \\$15, so you pay \\$35.",
    tax: "**Sales tax** is a percent of the price that is *added* on.\n\n• Tax $= \\text{price} \\times \\frac{\\text{rate}}{100}$\n• Total $= \\text{price} + \\text{tax}$, or $\\text{price} \\times (1 + \\frac{\\text{rate}}{100})$\n\nExample: $8\\%$ tax on \\$25 is \\$2, for a total of \\$27.",
    tip: "A **tip** (gratuity) is a percent of the bill given for service.\n\nA quick way: find $10\\%$ by moving the decimal point one place left, then build the percent you want ($15\\% = 10\\% + 5\\%$, $20\\% = 2 \\times 10\\%$).\n\nTotal paid $=$ bill $+$ tip.",
    markup: "Shops buy items at a **cost** and sell them for more. The increase is the **markup**, often given as a percent of the cost.\n\n• Selling price $= \\text{cost} \\times (1 + \\frac{p}{100})$\n• Markup percent $= \\dfrac{\\text{price} - \\text{cost}}{\\text{cost}} \\times 100$\n\nExample: a \\$40 item marked up $25\\%$ sells for \\$50.",
    interest: "**Simple interest** is paid only on the original amount (the principal).\n\n$I = P \\times r \\times t$, where $P$ is the principal, $r$ the yearly rate as a decimal, and $t$ the time in **years**.\n\nThe balance at the end is $P + I$. Example: \\$500 at $4\\%$ for 3 years earns $500 \\times 0.04 \\times 3 = \\$60$.",
    _: "Money percents.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const item = r.pick(["bike", "jacket", "lamp", "backpack", "pair of headphones", "board game", "tent", "guitar"]);
    if (mode === "discount" || mode === "tax" || mode === "tip" || mode === "markup") {
      let pc;
      if (mode === "discount") pc = level <= 2 ? r.pick([10, 20, 25, 50]) : r.int(1, 15) * 5;
      else if (mode === "tax") pc = level <= 2 ? r.pick([5, 6, 8, 10]) : level === 3 ? r.int(3, 10) : r.pick([6.5, 7.5, 8.25, 4.5, 9.5]);
      else if (mode === "tip") pc = level <= 2 ? r.pick([10, 20]) : r.pick([15, 18, 20, 22, 25]);
      else pc = level <= 2 ? r.pick([20, 25, 50]) : r.int(1, 30) * 5;
      const hi = byL(level, [100, 200, 500, 2000, 5000]) * 100;
      const C = level <= 2 ? exactCents(r, 10, hi / 100, [pc]) * 100 : exactCents(r, 500, hi, [pc]);
      const amt = C * pc / 100;
      if (mode === "markup" && level >= 5) {
        const price = C + amt;
        return {
          q: `A store buys a ${item} for ${cashC(C)} and sells it for ${cashC(price)}. What is the markup as a percent of the cost?`,
          a: N(pc), unit: "%",
          hints: [`Markup in dollars: ${cashC(price)} − ${cashC(C)}.`, `Divide the markup (${cashC(amt)}) by the cost and multiply by 100.`],
          steps: [`Markup: ${cashC(amt)}.`, `$\\dfrac{${fixed(amt / 100, 2)}}{${fixed(C / 100, 2)}} \\times 100 = ${pc}\\%$`],
          data: { mode, C, p: pc, ask: "percent" },
        };
      }
      const askAmt = level <= 2 && mode !== "markup";
      const final = mode === "discount" ? C - amt : C + amt;
      const word = { discount: "discount", tax: "sales tax", tip: "tip", markup: "markup" }[mode];
      const q = {
        discount: `A ${item} costs ${cashC(C)} and is on sale for $${pc}\\%$ off. ` + (askAmt ? `How much money do you save?` : `What is the sale price?`),
        tax: `A ${item} costs ${cashC(C)}. The sales tax rate is $${fmt(pc)}\\%$. ` + (askAmt ? `How much is the tax?` : `What is the total cost including tax?`),
        tip: `A restaurant bill is ${cashC(C)}. ${nm(r)} leaves a $${pc}\\%$ tip. ` + (askAmt ? `How much is the tip?` : `What is the total amount paid?`),
        markup: `A store buys a ${item} for ${cashC(C)} and marks the price up by $${pc}\\%$. What is the selling price?`,
      }[mode];
      const ans = askAmt ? amt : final;
      return {
        q, a: M(ans / 100),
        hints: [`Find the ${word}: $${fixed(C / 100, 2)} \\times ${fmt(pc / 100)}$.`, askAmt ? `That product is the answer.` : `The ${word} is ${cashC(amt)}. Now ${mode === "discount" ? "subtract it from" : "add it to"} the price.`],
        steps: [`${word[0].toUpperCase() + word.slice(1)}: $${fixed(C / 100, 2)} \\times ${fmt(pc / 100)} = ${fixed(amt / 100, 2)}$ → ${cashC(amt)}.`].concat(askAmt ? [] : [`${mode === "discount" ? "Sale price" : mode === "markup" ? "Selling price" : "Total"}: ${cashC(C)} ${mode === "discount" ? "−" : "+"} ${cashC(amt)} = ${cashC(final)}.`]),
        data: { mode, C, p: pc, ask: askAmt ? "amount" : "final" },
      };
    }
    // interest
    let P = byL(level, [r.int(1, 10) * 100, r.int(2, 30) * 100, r.int(5, 80) * 100, r.int(10, 200) * 50, r.int(10, 300) * 100]);
    const rate = level <= 3 ? r.int(1, 9) : r.pick([1.5, 2.5, 3.5, 4.5, 5.5, 6, 7]);
    const months = level >= 5 && r.chance(0.6) ? r.pick([6, 18, 30, 9]) : null;
    const t = months ? months / 12 : r.int(1, byL(level, [3, 5, 6, 8, 10]));
    for (let i = 0; i < 4 && !isIntish(P * rate * t); i++) P *= 2;
    const I = cl(P * rate / 100 * t);
    const askTot = level >= 3 && r.chance(0.5);
    const ans = askTot ? P + I : I;
    return {
      q: `${nm(r)} puts ${cash(P)} in an account that pays $${fmt(rate)}\\%$ simple interest per year. ` + (askTot ? `What is the balance after ${months ? months + " months" : t + " year" + (t > 1 ? "s" : "")}?` : `How much interest is earned in ${months ? months + " months" : t + " year" + (t > 1 ? "s" : "")}?`),
      a: M(ans),
      hints: [`Use $I = Prt$ with $r = ${fmt(rate / 100)}$` + (months ? ` and $t = \\frac{${months}}{12} = ${fmt(t)}$ years.` : ` and $t = ${t}$.`), `$I = ${P} \\times ${fmt(rate / 100)} \\times ${fmt(t)}$` + (askTot ? `; then add the principal.` : ".")],
      steps: [`$I = ${P} \\times ${fmt(rate / 100)} \\times ${fmt(t)} = ${fmt(I)}$`].concat(askTot ? [`Balance: ${cash(P)} + ${cash(I)} = ${cash(P + I)}.`] : [`Interest: ${cash(I)}.`]),
      data: { mode, P, rate, t, ask: askTot ? "total" : "interest" },
    };
  },
};

/* ============================================================ fractions & decimals */

const QM = (f) => { f = frac(f); return f.d !== 1 && Math.abs(f.n) > f.d ? Q(f, { mixed: true }) : Q(f); };

G["m.fracDiv"] = {
  lesson: lesson({
    calc: "To **divide by a fraction**, multiply by its **reciprocal** (flip the divisor upside down): $\\dfrac{a}{b} \\div \\dfrac{c}{d} = \\dfrac{a}{b} \\times \\dfrac{d}{c}$.\n\nWhole numbers can be written over 1, and mixed numbers must be changed to improper fractions first.\n\nExample: $\\frac{3}{4} \\div \\frac{1}{8} = \\frac{3}{4} \\times \\frac{8}{1} = 6$. Check: six eighths make three quarters.",
    word: "Many \"how many fit?\" questions are fraction divisions. \"How many $\\frac{2}{3}$-cup servings are in 4 cups?\" means $4 \\div \\frac{2}{3}$.\n\nSharing an amount equally among a number of groups is also division: $\\frac{3}{4}$ pound shared by 3 people is $\\frac{3}{4} \\div 3 = \\frac{1}{4}$ pound each.\n\nMultiply by the reciprocal, then simplify.",
    _: "Fraction division.",
  }),
  gen(r, level, p) {
    let x, y;
    const prop = (maxD) => { const d = r.int(2, maxD); return F(r.int(1, d - 1), d); };
    const mixed = (maxW, maxD) => fAdd(F(r.int(1, maxW)), prop(maxD));
    if (p.mode === "word") {
      const t = r.int(0, 2);
      if (t === 0 || t === 1) {
        y = level <= 2 ? F(1, r.pick([2, 3, 4, 8])) : level === 3 ? prop(6) : level === 4 ? prop(8) : mixed(2, 4);
        const cnt = r.int(2, byL(level, [6, 8, 9, 10, 8]));
        x = level <= 3 ? fMul(y, F(cnt)) : fAdd(fMul(y, F(cnt)), level === 4 ? F(0) : fMul(y, F(1, 2)));
        if (level === 4 && fVal(x) === Math.floor(fVal(x)) && r.chance(0.5)) x = fAdd(x, fMul(y, F(1, 2)));
      } else {
        x = level <= 2 ? prop(6) : mixed(byL(level, [1, 1, 3, 4, 6]), 8);
        y = F(r.int(2, byL(level, [4, 5, 6, 8, 9])));
      }
      const ans = fDiv(x, y);
      const q = t === 0 ? `${nm(r)} has $${TM(x)}$ cups of rice. Each serving uses $${TM(y)}$ cup. How many servings can be made? (A fraction or mixed number is fine.)`
        : t === 1 ? `A ribbon is $${TM(x)}$ meters long. It is cut into pieces that are each $${TM(y)}$ meter long. How many pieces are there? (A fraction or mixed number is fine.)`
          : `$${TM(x)}$ pounds of trail mix is shared equally among ${y.n} bags. How many pounds go in each bag?`;
      return {
        q, a: QM(ans),
        hints: [`Write the division: $${TM(x)} \\div ${TM(y)}$.`, `Change mixed numbers to improper fractions and multiply by the reciprocal of $${T(y)}$, which is $${T(fDiv(F(1), y))}$.`],
        steps: [`$${T(x)} \\div ${T(y)} = ${T(x)} \\times ${T(fDiv(F(1), y))}$`, `$= ${T(ans)}${ans.d !== 1 && ans.n > ans.d ? " = " + TM(ans) : ""}$`],
        data: { mode: "word", x, y },
      };
    }
    if (level === 1) { x = F(r.int(1, 6)); y = F(1, r.int(2, 8)); }
    else if (level === 2) { x = prop(9); y = F(r.int(2, 6)); }
    else if (level === 3) { x = prop(9); y = prop(9); }
    else if (level === 4) { x = mixed(4, 6); y = prop(8); }
    else { x = mixed(6, 8); y = mixed(3, 6); }
    const ans = fDiv(x, y);
    return {
      q: `Divide. Write your answer in simplest form: $${TM(x)} \\div ${TM(y)}$`, a: QM(ans),
      hints: [level >= 4 ? `First change mixed numbers to improper fractions: $${T(x)} \\div ${T(y)}$.` : `Keep the first number, change ÷ to ×, and flip the second number.`,
        `$${T(x)} \\times ${T(fDiv(F(1), y))}$ — multiply the tops and the bottoms, then simplify.`],
      steps: [`$${T(x)} \\div ${T(y)} = ${T(x)} \\times ${T(fDiv(F(1), y))}$`, `$= ${T(ans)}${ans.d !== 1 && ans.n > ans.d ? " = " + TM(ans) : ""}$`],
      data: { mode: "calc", x, y },
    };
  },
};

// decimal with dp decimals in [lo, hi]
const dec = (r, lo, hi, dp) => cl(r.int(Math.round(lo * 10 ** dp), Math.round(hi * 10 ** dp)) / 10 ** dp);

G["m.decimal"] = {
  lesson: lesson({
    add: "To **add or subtract decimals**, line up the decimal points so tenths sit under tenths and hundredths under hundredths. Fill empty places with zeros if it helps ($4 = 4.00$).\n\nThen add or subtract as with whole numbers and bring the decimal point straight down.\n\nExample: $12.5 - 3.75 = 12.50 - 3.75 = 8.75$.",
    mul: "To **multiply decimals**, ignore the decimal points and multiply the whole numbers. Then count the decimal places in *both* factors together; the product has that many decimal places.\n\nExample: $0.6 \\times 1.25$: $6 \\times 125 = 750$, and there are $1 + 2 = 3$ decimal places, so the product is $0.750 = 0.75$.\n\nEstimate first to check: $0.6 \\times 1.25$ is a bit more than half of 1.25.",
    div: "To **divide by a decimal**, make the divisor a whole number: move its decimal point to the right, and move the dividend's point the same number of places. Then divide as usual, keeping the point lined up in the quotient.\n\nExample: $4.5 \\div 0.15 = 450 \\div 15 = 30$.\n\nYou can keep dividing past the decimal point by adding zeros to the dividend.",
    longdiv: "**Long division** repeats four steps: *divide, multiply, subtract, bring down*.\n\nWork from the left. At each step ask how many times the divisor fits into the current number, write that digit in the quotient, multiply, subtract, and bring down the next digit.\n\nIf something is left over at the end, write a decimal point and zeros and keep going until the remainder is 0.",
    _: "Decimals.",
  }),
  gen(r, level, p) {
    const op = p.op || r.pick(p.ops);
    let a, b, ans, q, hints, steps;
    if (op === "add" || op === "sub") {
      const [da, db] = byL(level, [[1, 1], [2, 2], [r.int(1, 2), r.int(1, 3)], [3, r.int(1, 2)], [r.int(0, 1), 3]]);
      const hi = byL(level, [50, 100, 200, 1000, 100]);
      a = dec(r, 1, hi, da); b = dec(r, 1, hi, db);
      if (level === 5 && op === "sub") a = r.int(2, 9) * 10;
      if (op === "sub" && a < b) [a, b] = [b, a];
      if (op === "sub" && a === b) a = cl(a + 1);
      ans = op === "add" ? cl(a + b) : cl(a - b);
      const w = Math.max(dps(a), dps(b));
      q = `$${fmt(a)} ${op === "add" ? "+" : "-"} ${fmt(b)} = \\blank$`;
      hints = [`Line up the decimal points. Write both with ${w} decimal places: ${fixed(a, w)} and ${fixed(b, w)}.`, `Now ${op === "add" ? "add" : "subtract"} column by column from the right.`];
      steps = [`$${fixed(a, w)} ${op === "add" ? "+" : "-"} ${fixed(b, w)} = ${fixed(ans, w)}$`, `Answer: ${fmt(ans)}.`];
    } else if (op === "mul") {
      const [da, db] = byL(level, [[1, 0], [1, 1], [2, 1], [2, 2], [1, 3]]);
      a = dec(r, 0.1, byL(level, [20, 10, 20, 30, 100]), da); b = db === 0 ? r.int(2, 9) : dec(r, 0.1, byL(level, [1, 10, 10, 10, 2]), db);
      if (isIntish(a)) a = cl(a + 0.5);
      if (db && isIntish(b)) b = cl(b + 0.1 ** db * 3);
      ans = cl(a * b);
      const ia = Math.round(a * 10 ** dps(a)), ib = Math.round(b * 10 ** dps(b));
      q = `$${fmt(a)} \\times ${fmt(b)} = \\blank$`;
      hints = [`Multiply without the decimal points: $${ia} \\times ${ib}$.`, `Count decimal places: ${dps(a)} + ${dps(b)} = ${dps(a) + dps(b)}. Put that many in the product.`];
      steps = [`$${ia} \\times ${ib} = ${ia * ib}$`, `${dps(a) + dps(b)} decimal places: $${fmt(a)} \\times ${fmt(b)} = ${fmt(ans)}$`];
    } else if (op === "div") {
      const [dq, dbv] = byL(level, [[1, 0], [2, 0], [1, 1], [2, 2], [2, 1]]);
      const qq = dec(r, 0.2, byL(level, [12, 30, 40, 50, 99]), dq);
      b = dbv === 0 ? r.int(2, 9) : dec(r, 0.1, byL(level, [1, 1, 9, 5, 20]), dbv);
      if (dbv && isIntish(b)) b = cl(b + (dbv === 1 ? 0.5 : 0.25));
      a = cl(qq * b); ans = qq;
      if (level === 5) { a = Math.round(a) || 3; ans = cl(a / b); }
      const k = 10 ** dps(b);
      q = `$${fmt(a)} \\div ${fmt(b)} = \\blank$`;
      hints = dps(b) ? [`Move the decimal point ${dps(b)} place${dps(b) > 1 ? "s" : ""} right in both numbers: $${fmt(a * k)} \\div ${fmt(b * k)}$.`, `Divide as usual, keeping the decimal point lined up.`]
        : [`Divide as with whole numbers and put the decimal point in the quotient straight above the one in ${fmt(a)}.`, `Estimate: about $${Math.round(a)} \\div ${b}$.`];
      steps = [dps(b) ? `$${fmt(a)} \\div ${fmt(b)} = ${fmt(a * k)} \\div ${fmt(b * k)}$` : `Divide ${fmt(a)} by ${b}.`, `$= ${fmt(ans)}$`];
      if (level === 5 && !isIntish(ans * 10000)) { // keep terminating
        a = cl(qq * b); ans = qq;
        q = `$${fmt(a)} \\div ${fmt(b)} = \\blank$`;
        steps = [`$${fmt(a)} \\div ${fmt(b)} = ${fmt(a * k)} \\div ${fmt(b * k)}$`, `$= ${fmt(ans)}$`];
        hints[0] = `Move the decimal point ${dps(b)} place${dps(b) > 1 ? "s" : ""} right in both numbers: $${fmt(a * k)} \\div ${fmt(b * k)}$.`;
      }
    } else { // longdiv
      b = byL(level, [r.int(2, 9), r.int(3, 9), r.int(11, 35), r.int(12, 89), r.pick([4, 8, 16, 20, 25, 40, 12, 24, 15])]);
      const qq = level === 5 ? cl(r.int(100, 9999) / 4) : r.int(byL(level, [12, 120, 12, 102, 0]), byL(level, [99, 999, 99, 999, 0]));
      a = cl(qq * b); ans = qq;
      if (!isIntish(a)) { a = Math.round(a); ans = cl(a / b); }
      if (!isIntish(ans * 100)) { a = Math.round(qq) * b; ans = Math.round(qq); }
      q = `$${commas(a)} \\div ${b} = \\blank$` + (isIntish(ans) ? "" : "  (Keep dividing past the decimal point.)");
      hints = [`Start with the leftmost digits of ${a} that ${b} fits into.`, `Estimate: ${b} × ${Math.round(ans / 10) * 10 || 1} is about ${b * (Math.round(ans / 10) * 10 || 1)}.`];
      steps = [`Divide, multiply, subtract, bring down until nothing is left.`, `$${a} \\div ${b} = ${fmt(ans)}$`, `Check: $${b} \\times ${fmt(ans)} = ${a}$.`];
    }
    return { q, a: N(ans), hints, steps, data: { op, a, b } };
  },
};

/* ============================================================ number theory */

G["m.gcfLcm"] = {
  lesson: lesson({
    gcf: "The **greatest common factor** (GCF) of two numbers is the biggest number that divides both of them exactly.\n\nOne way: list the factors of each and pick the largest shared one. Another: write prime factorizations and multiply the primes they share.\n\nExample: $24 = 2^3 \\cdot 3$ and $36 = 2^2 \\cdot 3^2$ share $2^2 \\cdot 3 = 12$.",
    lcm: "The **least common multiple** (LCM) is the smallest positive number that is a multiple of each number.\n\nList multiples of the larger number until you reach one the other number divides. Or use prime factors: take each prime the *most* times it appears.\n\nExample: multiples of 8 are 8, 16, 24 … and 6 divides 24, so LCM$(6, 8) = 24$.",
    word: "Real problems often hide a GCF or an LCM.\n\n• **GCF** questions split things into the *largest* equal groups with nothing left over (\"greatest number of identical kits\").\n• **LCM** questions ask when repeating events *line up again* (\"next time both happen together\").\n\nDecide which kind it is before you calculate.",
    _: "GCF and LCM.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const mkGcf = (k) => {
      const g = r.int(2, byL(level, [6, 10, 12, 15, 12]));
      let ms;
      for (let i = 0; i < 50; i++) { ms = distinctInts(r, k, 1, byL(level, [5, 7, 9, 12, 9])); if (gcdAll(ms) === 1) break; }
      if (gcdAll(ms) !== 1) ms = [2, 3, 5].slice(0, k);
      return ms.map((m) => m * g);
    };
    if (mode === "gcf" || mode === "lcm") {
      const k = level >= 5 ? 3 : 2;
      const nums = mode === "gcf" ? mkGcf(k) : distinctInts(r, k, 2, byL(level, [10, 12, 16, 20, 15]));
      const ans = mode === "gcf" ? gcdAll(nums) : lcmAll(nums);
      const list = nums.join(", ");
      return {
        q: `Find the ${mode === "gcf" ? "greatest common factor" : "least common multiple"} of ${list}.`, a: N(ans),
        hints: mode === "gcf" ? [`List the factors of the smallest number, ${Math.min(...nums)}, from largest down.`, `Check which of those also divides ${nums.filter((n) => n !== Math.min(...nums)).join(" and ")}.`]
          : [`List multiples of the largest number, ${Math.max(...nums)}.`, `Stop at the first one that ${nums.filter((n) => n !== Math.max(...nums)).join(" and ")} also divide${k > 2 ? "" : "s"}.`],
        steps: mode === "gcf" ? [`${ans} divides ${nums.map((n) => `${n} (${n} = ${ans} × ${n / ans})`).join(", ")}.`, `The quotients ${nums.map((n) => n / ans).join(", ")} share no common factor except 1, so GCF = ${ans}.`]
          : [nums.map((n) => `${ans} = ${n} × ${ans / n}`).join("; ") + ".", `No smaller positive number is a multiple of all of them, so LCM = ${ans}.`],
        data: { mode, nums },
      };
    }
    // word
    const type = r.chance(0.5) ? "gcf" : "lcm";
    if (type === "gcf") {
      const nums = mkGcf(level >= 5 ? 3 : 2);
      const ans = gcdAll(nums);
      const things = r.pick([["pencils", "erasers", "rulers"], ["red roses", "white roses", "pink roses"], ["apples", "oranges", "bananas"], ["blue beads", "gold beads", "green beads"]]);
      const list = nums.map((n, i) => `${n} ${things[i]}`).join(nums.length > 2 ? ", " : " and ").replace(/, ([^,]*)$/, ", and $1");
      return {
        q: `${nm(r)} has ${list}. They want to pack them into identical gift bags with nothing left over. What is the greatest number of bags they can make?`,
        a: N(ans),
        hints: [`Each item count must split evenly among the bags, so the number of bags divides every count.`, `You want the greatest such number: the GCF of ${nums.join(", ")}.`],
        steps: [`GCF$(${nums.join(", ")}) = ${ans}$.`, `${ans} bags, each with ${nums.map((n, i) => `${n / ans} ${things[i]}`).join(", ")}.`],
        data: { mode, nums, type },
      };
    }
    const nums = distinctInts(r, level >= 5 ? 3 : 2, byL(level, [2, 3, 4, 6, 3]), byL(level, [8, 12, 15, 20, 12]));
    const ans = lcmAll(nums);
    const ctx = r.pick([(l) => `Buses leave a station every ${l.join(" and every ")} minutes. They all leave together at 8:00. How many minutes later will they next leave together?`,
      (l) => `Hot dogs come in packs of ${l[0]} and buns in packs of ${l[1]}${l[2] ? `, and pickles in jars of ${l[2]}` : ""}. What is the smallest number of hot dogs you can buy to have exactly the same number of each?`,
      (l) => `Three lighthouses flash every ${l.join(", ")} seconds`.replace(/^Three/, l.length === 2 ? "Two" : "Three") + `. They flash together now. After how many seconds will they next flash together?`]);
    return {
      q: ctx(nums), a: N(ans),
      hints: [`The events line up again at a common multiple of ${nums.join(", ")}.`, `You want the *least* common multiple.`],
      steps: [`Multiples of ${Math.max(...nums)}: ${[1, 2, 3, 4].map((i) => i * Math.max(...nums)).join(", ")}, …`, `LCM$(${nums.join(", ")}) = ${ans}$.`],
      data: { mode, nums, type },
    };
  },
};

/* ============================================================ integers & rationals on the number line */

// random rational by level for number-line work
function ratByLevel(r, level, mag) {
  if (level <= 2) return F(sgnInt(r, 1, mag));
  if (level === 3) return F(sgnInt(r, 1, mag * 10), r.pick([10, 2, 4, 5]));
  return F(sgnInt(r, 1, mag * 4), r.pick([2, 3, 4, 5, 6, 8]));
}
// show a rational as decimal when it terminates nicely and level suggests decimals, else fraction
const showRat = (f, asDec) => { f = frac(f); return asDec && [1, 2, 4, 5, 10, 20, 25, 50, 100].includes(f.d) ? fmt(fVal(f)) : T(f); };

G["m.intLine"] = {
  lesson: lesson({
    opposite: "Two numbers are **opposites** if they are the same distance from 0 on opposite sides of the number line, like $5$ and $-5$.\n\nThe sign $-$ in front of a number can be read as \"the opposite of\". So $-(-4)$ is the opposite of $-4$, which is $4$.\n\nEach extra \"opposite of\" flips the number to the other side of 0 again.",
    abs: "The **absolute value** $|a|$ is the distance from $a$ to 0 on the number line. Distance is never negative, so $|-7| = 7$ and $|7| = 7$.\n\nWork out what is inside the bars first, then take the absolute value. A minus sign *outside* the bars stays: $-|-3| = -3$.\n\nThe distance between two numbers $a$ and $b$ is $|a - b|$.",
    compare: "On a number line, numbers get **greater** as you move right. Every negative number is less than every positive number.\n\nFor two negatives, the one closer to 0 is greater: $-2 > -9$.\n\nTo compare fractions and decimals, rewrite them in the same form (both decimals, or fractions with a common denominator).",
    order: "To **order** rational numbers, picture them on a number line: the one farthest left is least.\n\n1. Put negatives first (most negative is least), then 0, then positives.\n2. Convert fractions to decimals if that makes comparing easier.\n\nExample, least to greatest: $-3, -\\frac{1}{2}, 0.4, 2$.",
    read: "To read a point on a number line, find the labelled numbers on either side, work out how much each small tick is worth (the gap between labels ÷ the number of spaces), then count ticks from a label.\n\nLeft of 0 the values are negative.",
    _: "Number line.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "opposite") {
      const x = level <= 1 ? F(sgnInt(r, 1, 20)) : level === 2 ? F(sgnInt(r, 10, 150)) : level === 3 ? F(sgnInt(r, 1, 99), 10) : ratByLevel(r, 4, 3);
      const k = level >= 5 ? r.int(2, 4) : level >= 4 ? r.int(1, 2) : 1;
      const ans = k % 2 ? fNeg(x) : x;
      const xs = showRat(x, level === 3);
      const expr = "-(".repeat(k) + xs + ")".repeat(k);
      return {
        q: k === 1 ? `What is the opposite of $${xs}$?` : `Simplify: $${expr}$`,
        a: Q(ans),
        hints: [`The opposite is the same distance from 0 on the other side.`, k > 1 ? `Work from the inside out: each "$-($" flips the sign once. There are ${k} flips.` : `Change the sign of $${xs}$.`],
        steps: [k > 1 ? `${k} sign changes: an ${k % 2 ? "odd" : "even"} number, so the sign ${k % 2 ? "flips" : "stays the same"}.` : `Flip the sign.`, `Answer: $${showRat(ans, level === 3)}$`],
        data: { mode, x, k },
      };
    }
    if (mode === "abs") {
      const t = level <= 1 ? "abs" : level === 2 ? r.pick(["abs", "negabs"]) : level === 3 ? r.pick(["sum", "diff"]) : r.pick(["inside", "diff", "negabs"]);
      const asDec = level >= 4;
      const a = asDec ? F(sgnInt(r, 1, 120), r.pick([1, 10])) : F(sgnInt(r, 1, byL(level, [20, 50, 30, 0, 0])));
      let b = asDec ? F(sgnInt(r, 1, 120), r.pick([1, 10])) : F(sgnInt(r, 1, 30));
      const A = showRat(a, true), B = showRat(b, true);
      let tex, expr, ans;
      if (t === "abs") { tex = `|${A}|`; expr = `abs(${E(a)})`; ans = fAbs(a); }
      else if (t === "negabs") { tex = `-|${A}|`; expr = `-abs(${E(a)})`; ans = fNeg(fAbs(a)); }
      else if (t === "sum") { tex = `|${A}| + |${B}|`; expr = `abs(${E(a)})+abs(${E(b)})`; ans = fAdd(fAbs(a), fAbs(b)); }
      else if (t === "diff") { tex = `|${A}| - |${B}|`; expr = `abs(${E(a)})-abs(${E(b)})`; ans = fSub(fAbs(a), fAbs(b)); }
      else { tex = `|${A} - ${paren(fVal(b))}|`; expr = `abs(${E(a)}-${E(b)})`; ans = fAbs(fSub(a, b)); }
      const word = level >= 5 && t === "inside";
      return {
        q: word ? `What is the distance between $${A}$ and $${B}$ on the number line?` : `Evaluate: $${tex}$`,
        a: Q(ans),
        hints: [t === "inside" ? `Work out the inside first: $${A} - ${paren(fVal(b))} = ${showRat(fSub(a, b), true)}$.` : `Absolute value is distance from 0, so it is never negative.`,
          t === "negabs" ? `Find $|${A}|$ first, then keep the minus sign that is outside the bars.` : `Replace each absolute value by the number without its sign.`],
        steps: [`$${tex} = ${showRat(ans, true)}$`],
        data: { mode, t, a, b, expr },
      };
    }
    if (mode === "compare") {
      const asDec = level === 2 || level === 3;
      const mk = () => level === 1 ? F(sgnInt(r, 0, 20)) : level === 2 ? F(sgnInt(r, 1, 99), 10) : level === 3 ? F(sgnInt(r, 1, 999), 100) : ratByLevel(r, 4, 2);
      let x = mk(), y = mk();
      for (let i = 0; i < 20 && fCmp(x, y) === 0; i++) y = mk();
      if (level >= 5 && r.chance(0.25)) y = x; // sometimes equal in different forms
      const xs = showRat(x, asDec || level >= 5);
      const ys = level >= 5 ? T(y) : showRat(y, asDec);
      const c = fCmp(x, y);
      return {
        q: `Compare using $<$, $>$, or $=$: $${xs} \\;\\blank\\; ${ys}$`,
        a: { kind: "compare", value: c < 0 ? "<" : c > 0 ? ">" : "=" },
        hints: [`Imagine both numbers on a number line. Which one is farther right?`, level >= 4 ? `Write both as decimals: $${fmt(fVal(x), 4)}$ and $${fmt(fVal(y), 4)}$.` : `Remember: for negatives, the one closer to 0 is greater.`],
        steps: [`$${fmt(fVal(x), 4)}$ is ${c < 0 ? "left of" : c > 0 ? "right of" : "at the same point as"} $${fmt(fVal(y), 4)}$.`, `So $${xs} ${c < 0 ? "<" : c > 0 ? ">" : "="} ${ys}$.`],
        data: { mode, x, y }, keypad: "compare",
      };
    }
    if (mode === "order") {
      const k = level >= 4 ? 5 : 4;
      const vals = [];
      for (let i = 0; i < 80 && vals.length < k; i++) {
        const v = level <= 1 ? F(sgnInt(r, 0, 15)) : level === 2 ? F(sgnInt(r, 1, 60)) : level === 3 ? F(sgnInt(r, 1, 50), 10) : ratByLevel(r, 4, 2);
        if (!vals.some((u) => fCmp(u, v) === 0)) vals.push(v);
      }
      const desc = level >= 4 && r.chance(0.5);
      const shown = vals.map((v, i) => (level >= 4 ? (i % 2 ? T(v) : showRat(v, true)) : showRat(v, level === 3)));
      const sorted = vals.map((v, i) => [v, shown[i]]).sort((u, w) => (desc ? -1 : 1) * fCmp(u[0], w[0]));
      return {
        q: `Order from ${desc ? "greatest to least" : "least to greatest"}: $${shown.join(",\\; ")}$`,
        a: { kind: "list", items: sorted.map(([v]) => Q(v)), display: `$${sorted.map((s) => s[1]).join(",\\; ")}$` },
        hints: [`Negatives are less than positives; the most negative number is the least.`, level >= 4 ? `As decimals: ${vals.map((v, i) => `$${shown[i]} \\approx ${fmt(fVal(v), 3)}$`).join(", ")}.` : `Picture them on a number line from left to right.`],
        steps: [`From ${desc ? "greatest to least" : "least to greatest"}: $${sorted.map((s) => s[1]).join(",\\; ")}$`],
        data: { mode, vals, desc },
      };
    }
    // read
    const d = byL(level, [1, 1, 2, 4, 3]);
    const lo = level === 1 ? -5 : level === 2 ? -10 : -3;
    const hi = level === 1 ? 5 : level === 2 ? 10 : 3;
    let x;
    for (let i = 0; i < 30; i++) { x = F(r.int(lo * d, hi * d), d); if (level < 3 || x.d !== 1) break; }
    if (level === 2) x = F(r.int(-10, 10));
    return {
      q: `What number does the point **A** show? ${level >= 3 ? "(Give a fraction or decimal.)" : ""}`.trim(),
      a: Q(x),
      visual: { type: "numberline", min: lo, max: hi, step: 1 / d, labelEvery: d, points: [{ x: fVal(x), label: "A" }], ...(d > 1 ? { fractions: d } : {}) },
      hints: [`Each small tick is worth $${T(F(1, d))}$.`, `Count the ticks from the nearest whole number to A.`],
      steps: [`A is at $${level >= 3 ? TM(x) : T(x)}$.`],
      data: { mode, x },
    };
  },
};

G["m.coordPlane"] = {
  lesson: lesson({
    quadrant: "The x- and y-axes split the coordinate plane into four **quadrants**, numbered counter-clockwise starting at the top right.\n\n• Quadrant I: $(+, +)$  • Quadrant II: $(-, +)$\n• Quadrant III: $(-, -)$  • Quadrant IV: $(+, -)$\n\nA point with a 0 coordinate lies on an axis, not in a quadrant. Reflecting across the x-axis changes the sign of $y$; across the y-axis changes the sign of $x$.",
    dist: "When two points share an x-coordinate (a vertical segment) or a y-coordinate (a horizontal segment), the distance is the difference of the other coordinates.\n\nIf the points are on opposite sides of an axis, add the absolute values: from $(-3, 2)$ to $(5, 2)$ is $3 + 5 = 8$ units.\n\nIn general the distance is $|a - b|$.",
    _: "Coordinate plane.",
  }),
  gen(r, level, p) {
    if (p.mode === "quadrant") {
      const v = () => (level >= 3 ? F(sgnInt(r, 1, 19), 2) : F(sgnInt(r, 1, byL(level, [9, 15]))));
      let x = v(), y = v();
      if (level >= 5 && r.chance(0.3)) { if (r.chance(0.5)) x = F(0); else y = F(0); }
      const refl = level >= 4 && x.n !== 0 && y.n !== 0 ? r.pick(["x", "y", "both"]) : null;
      const X = refl === "y" || refl === "both" ? fNeg(x) : x, Y = refl === "x" || refl === "both" ? fNeg(y) : y;
      const quad = X.n === 0 || Y.n === 0 ? "On an axis" : X.n > 0 ? (Y.n > 0 ? "Quadrant I" : "Quadrant IV") : (Y.n > 0 ? "Quadrant II" : "Quadrant III");
      const opts = ["Quadrant I", "Quadrant II", "Quadrant III", "Quadrant IV"].concat(level >= 5 ? ["On an axis"] : []);
      const ch = choice(r, quad, opts, opts.length);
      const pt = `(${showRat(x, true)}, ${showRat(y, true)})`;
      const rw = { x: "across the x-axis", y: "across the y-axis", both: "across the x-axis and then across the y-axis" }[refl];
      return {
        q: refl ? `The point $${pt}$ is reflected ${rw}. Where is the image?` : `Where is the point $${pt}$?`,
        ...ch,
        hints: [refl ? `Reflecting across the x-axis changes the sign of y; across the y-axis changes the sign of x.` : `Look at the signs of the two coordinates.`, `Signs of the ${refl ? "image" : "point"}: x is ${X.n > 0 ? "positive" : X.n < 0 ? "negative" : "zero"}, y is ${Y.n > 0 ? "positive" : Y.n < 0 ? "negative" : "zero"}.`],
        steps: [refl ? `Image: $(${showRat(X, true)}, ${showRat(Y, true)})$.` : `Point: $${pt}$.`, `${quad}.`],
        data: { mode: "quadrant", x, y, refl },
      };
    }
    // dist
    if (level >= 5) {
      const x1 = sgnInt(r, 1, 8), x2 = x1 + r.nz(-12, 12) , y1 = sgnInt(r, 1, 8), y2 = y1 + r.nz(-10, 10);
      const pts = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
      const per = 2 * (Math.abs(x2 - x1) + Math.abs(y2 - y1));
      return {
        q: `A rectangle has vertices $${pts.map(([a, b]) => `(${a}, ${b})`).join(", ")}$. What is its perimeter?`,
        a: N(per), unit: "units",
        visual: { type: "plane", xmin: Math.min(-2, x1, x2) - 1, xmax: Math.max(2, x1, x2) + 1, ymin: Math.min(-2, y1, y2) - 1, ymax: Math.max(2, y1, y2) + 1, polygons: [pts] },
        hints: [`The horizontal sides have length $|${x2} - ${paren(x1)}|$.`, `The vertical sides have length $|${y2} - ${paren(y1)}|$. Perimeter is twice their sum.`],
        steps: [`Width $= ${Math.abs(x2 - x1)}$, height $= ${Math.abs(y2 - y1)}$.`, `Perimeter $= 2(${Math.abs(x2 - x1)} + ${Math.abs(y2 - y1)}) = ${per}$.`],
        data: { mode: "dist", pts, ask: "perim" },
      };
    }
    const vert = r.chance(0.5);
    const den = level === 4 ? 2 : level === 3 ? 10 : 1;
    const c = F(sgnInt(r, 1, 8 * den), den);
    let a = F(r.int(1, 9 * den), den), b = F(-r.int(1, 9 * den), den);
    if (level === 1) { a = F(r.int(1, 9)); b = F(r.int(1, 9)); if (a.n === b.n) b = F(b.n + 2); }
    if (r.chance(0.5)) [a, b] = [b, a];
    const P1 = vert ? [c, a] : [a, c], P2 = vert ? [c, b] : [b, c];
    const s = (P) => `(${showRat(P[0], true)}, ${showRat(P[1], true)})`;
    const dist = fAbs(fSub(a, b));
    return {
      q: `What is the distance between $${s(P1)}$ and $${s(P2)}$?`, a: Q(dist), unit: "units",
      visual: { type: "plane", xmin: -10, xmax: 10, ymin: -10, ymax: 10, points: [{ x: fVal(P1[0]), y: fVal(P1[1]), label: "P" }, { x: fVal(P2[0]), y: fVal(P2[1]), label: "Q" }] },
      hints: [`The points share their ${vert ? "x" : "y"}-coordinate, so the segment is ${vert ? "vertical" : "horizontal"}.`, `Find the distance between ${showRat(a, true)} and ${showRat(b, true)}: $|${showRat(a, true)} - ${paren(fVal(b))}|$.`],
      steps: [`$|${showRat(a, true)} - ${paren(fVal(b))}| = ${showRat(dist, true)}$`],
      data: { mode: "dist", p1: P1, p2: P2 },
    };
  },
};

/* ============================================================ integer & rational operations */

// Builds integer order-of-operations expressions: returns [tex, expr]
function intExpr(r, level) {
  const n = (lo, hi) => sgnInt(r, lo, hi);
  const P = (v) => paren(v);
  const t = level <= 1 ? 0 : level === 2 ? 1 : level === 3 ? 2 : level === 4 ? 3 : 4;
  if (t === 0) { const a = n(1, 9), b = n(1, 9), c = n(1, 9); return [`${a} + ${P(b)} \\times ${P(c)}`, `${a}+(${b})*(${c})`]; }
  if (t === 1) { const a = n(1, 9), b = n(1, 9), c = n(1, 9), d = n(1, 9); return [`${a} \\times ${P(b)} - ${P(c)} \\times ${P(d)}`, `(${a})*(${b})-(${c})*(${d})`]; }
  if (t === 2) { const a = n(1, 12), b = n(1, 12), c = n(1, 6), d = n(1, 20); return [`(${a} - ${P(b)}) \\times ${P(c)} + ${P(d)}`, `((${a})-(${b}))*(${c})+(${d})`]; }
  if (t === 3) { const b = n(2, 6), q = n(1, 9), a = b * q, c = n(1, 6), d = n(1, 9), e = n(1, 9); return [`${a} \\div ${P(b)} + ${P(c)} \\times (${d} - ${P(e)})`, `(${a})/(${b})+(${c})*((${d})-(${e}))`]; }
  const a = n(2, 6), c = n(1, 8), d = n(1, 8); let e = n(2, 5); const b = e * n(1, 4);
  return [`(${a})^{2} - ${P(b)} \\times (${c} + ${P(d)}) \\div ${P(e)}`, `(${a})^2-(${b})*((${c})+(${d}))/(${e})`];
}

const INT_RULES = "**Signs when multiplying or dividing:** same signs give a positive result, different signs give a negative result.\n\n$(-6) \\times (-3) = 18$, $\\;(-6) \\times 3 = -18$, $\\;(-18) \\div (-3) = 6$, $\\;18 \\div (-3) = -6$.\n\nWith several factors, count the negatives: an even number of them makes the product positive, an odd number makes it negative.";

G["m.intOps"] = {
  lesson: lesson({
    add: "**Adding integers.** If the signs are the same, add the sizes and keep the sign: $-4 + (-5) = -9$.\n\nIf the signs are different, subtract the smaller size from the larger and keep the sign of the number with the larger size: $-9 + 4 = -5$, $\\;9 + (-4) = 5$.\n\nOn a number line, adding a positive moves right and adding a negative moves left.",
    sub: "**Subtracting integers.** Subtracting a number is the same as adding its opposite: $a - b = a + (-b)$.\n\nSo $3 - 8 = 3 + (-8) = -5$ and $-2 - (-7) = -2 + 7 = 5$.\n\nKeep the first number, change the subtraction to addition, and flip the sign of the second number. Then use the addition rules.",
    mul: INT_RULES,
    div: INT_RULES + "\n\nDivision undoes multiplication: $-24 \\div 6 = -4$ because $6 \\times (-4) = -24$.",
    mixed: "**Order of operations** works the same with negative numbers:\n\n1. Brackets\n2. Exponents\n3. Multiplication and division, left to right\n4. Addition and subtraction, left to right\n\nTake care with signs at every step. Note that $(-3)^2 = 9$ but $-3^2 = -9$: the exponent only applies to what it touches.",
    _: "Integer operations.",
  }),
  gen(r, level, p) {
    const op = p.op;
    if (op === "mixed") {
      const [tex, expr] = intExpr(r, level);
      const val = evalPlain(expr);
      return {
        q: `Evaluate: $${tex}$`, a: N(val),
        hints: [`Brackets and exponents first, then × and ÷ from left to right, then + and −.`, `Watch the signs: same signs give + when multiplying or dividing.`],
        steps: [`Following the order of operations: $${tex} = ${fmt(val)}$`],
        data: { op, expr },
      };
    }
    let a, b, tex, expr, val;
    if (op === "add" || op === "sub") {
      const mag = byL(level, [10, 20, 50, 100, 1000]);
      a = sgnInt(r, 1, mag); b = sgnInt(r, 1, mag);
      if (level === 1 && a > 0 && b > 0) b = -b;
      const s = op === "add" ? "+" : "-";
      tex = `${a} ${s} ${paren(b)}`; expr = `(${a})${s}(${b})`;
      val = op === "add" ? a + b : a - b;
    } else {
      const m = byL(level, [5, 9, 12, 12, 12]);
      a = sgnInt(r, 1, m); b = sgnInt(r, 1, m);
      if (level === 4) a = sgnInt(r, 11, 25);
      if (level <= 2 && a > 0 && b > 0) a = -a;
      if (op === "mul") {
        if (level === 5) { const c = sgnInt(r, 1, 6); tex = `${a} \\times ${paren(b)} \\times ${paren(c)}`; expr = `(${a})*(${b})*(${c})`; val = a * b * c; }
        else { tex = `${a} \\times ${paren(b)}`; expr = `(${a})*(${b})`; val = a * b; }
      } else {
        if (level === 5) a = sgnInt(r, 11, 30);
        tex = `${a * b} \\div ${paren(b)}`; expr = `(${a * b})/(${b})`; val = a;
      }
    }
    return {
      q: `$${tex} = \\blank$`, a: N(val),
      hints: [op === "sub" ? `Change subtracting to adding the opposite: $${a} + ${paren(-b)}$.` : op === "add" ? `Are the signs the same or different?` : `First find the size of the answer, ignoring signs.`,
        op === "add" || op === "sub" ? `Use the rule for adding integers.` : `Count the negative signs: even → positive, odd → negative.`],
      steps: [op === "sub" ? `$${tex} = ${a} + ${paren(-b)} = ${val}$` : `$${tex} = ${val}$`],
      data: { op, expr }, keypad: "num",
    };
  },
};

G["m.ratOps"] = {
  lesson: lesson({
    addsub: "Positive and negative **fractions and decimals** follow exactly the same sign rules as integers.\n\n• Subtracting is adding the opposite.\n• Fractions need a common denominator before you add or subtract.\n• Line up decimal points for decimals.\n\nExample: $-\\frac{1}{2} + \\frac{3}{4} = -\\frac{2}{4} + \\frac{3}{4} = \\frac{1}{4}$.",
    muldiv: "To **multiply or divide rational numbers**, first decide the sign (same signs positive, different signs negative), then work with the sizes.\n\n• Fractions: multiply tops and bottoms; to divide, multiply by the reciprocal.\n• Mixed numbers: change to improper fractions first.\n\nExample: $-\\frac{2}{3} \\div \\frac{4}{9} = -\\frac{2}{3} \\times \\frac{9}{4} = -\\frac{3}{2}$.",
    word: "Negative numbers describe real situations: temperatures below zero, depths below sea level, money owed, losses.\n\nDecide what the starting value is, whether each change adds or subtracts, and write an expression before calculating. A drop of 3 degrees per hour for 4 hours is a change of $4 \\times (-3) = -12$ degrees.",
    _: "Rational operations.",
  }),
  gen(r, level, p) {
    if (p.mode === "word") {
      const t = r.int(0, 2);
      if (t === 0) {
        const s = level <= 2 ? sgnInt(r, 1, 15) : cl(sgnInt(r, 1, 150) / 10), d = level <= 2 ? r.int(2, 20) : cl(r.int(5, 200) / byL(level, [1, 1, 10, 10, 100]));
        const ans = cl(s - d);
        return {
          q: `At 6 p.m. the temperature was $${fmt(s)}^{\\circ}$C. By midnight it had fallen ${fmt(d)} degrees. What was the temperature at midnight (°C)?`,
          a: N(ans), unit: "°C",
          hints: [`Falling means subtracting: $${fmt(s)} - ${fmt(d)}$.`, `Think of moving ${fmt(d)} units left from ${fmt(s)} on a number line.`],
          steps: [`$${fmt(s)} - ${fmt(d)} = ${fmt(ans)}$`, `The temperature was $${fmt(ans)}^{\\circ}$C.`],
          data: { mode: "word", expr: `(${s})-(${d})` },
        };
      }
      if (t === 1) {
        const rate = level <= 2 ? r.int(2, 9) : cl(r.int(5, 45) / byL(level, [1, 1, 10, 4, 4])), hrs = r.int(2, byL(level, [5, 6, 8, 9, 12]));
        const ans = cl(-rate * hrs);
        return {
          q: `A submarine descends at ${fmt(rate)} meters per minute. What is its change in depth after ${hrs} minutes? (Use a negative number for going down.)`,
          a: N(ans), unit: "m",
          hints: [`Going down is negative: the change each minute is $-${fmt(rate)}$.`, `Multiply: $${hrs} \\times (-${fmt(rate)})$.`],
          steps: [`$${hrs} \\times (-${fmt(rate)}) = ${fmt(ans)}$`, `The change in depth is ${fmt(ans)} m.`],
          data: { mode: "word", expr: `(${hrs})*(-${rate})` },
        };
      }
      const owe = level <= 2 ? r.int(5, 60) : cl(r.int(500, 9000) / 100), dep = level <= 2 ? r.int(5, 80) : cl(r.int(500, 9000) / 100), fee = level >= 4 ? cl(r.int(100, 1500) / 100) : 0;
      const ans = cl(-owe + dep - fee);
      return {
        q: `${nm(r)}'s account balance is ${cash(-owe).replace("\\$-", "−\\$")}. They deposit ${cash(dep)}${fee ? ` and then pay a ${cash(fee)} fee` : ""}. What is the new balance in dollars? (Use a negative number if it is below zero.)`,
        a: N(ans),
        hints: [`Start at $-${fmt(owe)}$, add the deposit${fee ? ", subtract the fee" : ""}.`, `$-${fmt(owe)} + ${fmt(dep)}${fee ? ` - ${fmt(fee)}` : ""}$`],
        steps: [`$-${fmt(owe)} + ${fmt(dep)}${fee ? ` - ${fmt(fee)}` : ""} = ${fmt(ans)}$`],
        data: { mode: "word", expr: `-(${owe})+(${dep})-(${fee})` },
      };
    }
    const isAdd = p.mode === "addsub";
    const op = isAdd ? r.pick(["+", "-"]) : r.pick(["*", "/"]);
    const decMode = level <= 2;
    let x, y;
    if (level === 1) { x = F(sgnInt(r, 1, 99), 10); y = F(sgnInt(r, 1, 99), 10); if (!isAdd) y = F(sgnInt(r, 1, 9)); }
    else if (level === 2) { x = F(sgnInt(r, 1, 999), 100); y = F(sgnInt(r, 1, 99), 10); if (!isAdd) { x = F(sgnInt(r, 1, 99), 10); y = F(sgnInt(r, 1, 99), 10); } }
    else if (level === 3) { const d = r.pick([3, 4, 5, 6, 8]); x = F(sgnInt(r, 1, d * 2), d); y = isAdd ? F(sgnInt(r, 1, d * 2), d) : F(sgnInt(r, 2, 9)); }
    else if (level === 4) { x = F(sgnInt(r, 1, 11), r.pick([2, 3, 4, 5, 6])); y = F(sgnInt(r, 1, 11), r.pick([3, 4, 6, 8, 9])); }
    else { x = fMul(F(r.sign()), fAdd(F(r.int(1, 4)), F(r.int(1, 3), 4))); y = fMul(F(r.sign()), fAdd(F(r.int(1, 3)), F(r.int(1, 2), 3))); }
    if (decMode && op === "/") { // make quotient terminate cleanly: x = q*y
      const qq = F(sgnInt(r, 1, 99), 10); x = fMul(qq, y);
    }
    const ans = op === "+" ? fAdd(x, y) : op === "-" ? fSub(x, y) : op === "*" ? fMul(x, y) : fDiv(x, y);
    const sx = decMode ? fmt(fVal(x)) : TM(x), sy = decMode ? fmt(fVal(y)) : TM(y);
    const syP = fVal(y) < 0 ? `\\left(${sy}\\right)` : sy;
    const sym = { "+": "+", "-": "-", "*": "\\times", "/": "\\div" }[op];
    return {
      q: `Calculate: $${sx} ${sym} ${syP}$` + (decMode ? "" : "  (Write fractions in simplest form.)"),
      a: decMode ? N(fVal(ans)) : QM(ans),
      hints: [op === "-" ? `Subtracting is adding the opposite: $${sx} + ${fVal(y) < 0 ? sy.replace(/^-/, "") : `\\left(-${sy}\\right)`}$.` : op === "+" ? `Different signs? Subtract the sizes and keep the sign of the larger size.` : `Decide the sign first: ${Math.sign(fVal(x)) === Math.sign(fVal(y)) ? "same signs, so positive" : "different signs, so negative"}.`,
        decMode ? `Line up the decimal points (or count decimal places when multiplying).` : level >= 5 ? `Change mixed numbers to improper fractions: $${T(x)}$ and $${T(y)}$.` : op === "/" ? `Multiply by the reciprocal of $${T(y)}$.` : `Use a common denominator of ${lcm(x.d, y.d)}.`],
      steps: [`$${decMode ? sx : T(x)} ${sym} ${decMode ? syP : (fVal(y) < 0 ? `\\left(${T(y)}\\right)` : T(y))} = ${decMode ? fmt(fVal(ans)) : T(ans)}$`].concat(!decMode && ans.d !== 1 && Math.abs(ans.n) > ans.d ? [`$= ${TM(ans)}$`] : []),
      data: { mode: p.mode, x, y, op, expr: `${E(x)}${op}${E(y)}` },
    };
  },
};

G["m.decExp"] = {
  lesson: lesson({
    toDec: "A fraction is a division: $\\dfrac{a}{b} = a \\div b$.\n\nTo write it as a decimal, divide the numerator by the denominator, adding zeros after the decimal point as needed. Or scale to a denominator of 10, 100 or 1000: $\\frac{3}{8} = \\frac{375}{1000} = 0.375$.\n\nFor improper fractions and mixed numbers the whole part goes before the decimal point.",
    terminate: "Every fraction becomes a decimal that either **terminates** (stops, like $0.625$) or **repeats** forever (like $0.\\overline{36}$).\n\nThe rule: simplify the fraction first. If the denominator's only prime factors are 2 and 5, the decimal terminates. Any other prime factor (3, 7, 11, …) makes it repeat.\n\nExample: $\\frac{9}{12} = \\frac{3}{4}$ terminates; $\\frac{5}{12}$ repeats because $12 = 2^2 \\cdot 3$.",
    repeat: "A **repeating decimal** can always be written as a fraction.\n\n1. Let $x$ equal the decimal.\n2. Multiply by $10^k$ where $k$ is the length of the repeating block, so the repeats line up.\n3. Subtract to cancel the endless part, then solve for $x$.\n\nExample: $x = 0.\\overline{45}$, $100x = 45.\\overline{45}$, so $99x = 45$ and $x = \\frac{45}{99} = \\frac{5}{11}$.\n\nIf some digits come before the repeat, first multiply to move them in front of the decimal point.",
    _: "Decimal expansions.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "toDec") {
      const d = r.pick(byL(level, [[2, 4, 5, 10], [8, 20, 25, 4], [8, 16, 20, 25, 40], [8, 16, 40, 50, 25], [16, 32, 80, 125, 40]]));
      let n = level >= 3 ? r.int(d + 1, 3 * d) : r.int(1, d - 1);
      if (gcd(n, d) === d) n += 1;
      if (level >= 4 && r.chance(0.5)) n = -n;
      const val = n / d;
      return {
        q: `Write $${T(F(n, d)).replace(/\\frac\{(\d+)\}\{(\d+)\}/, `\\frac{${Math.abs(n)}}{${d}}`)}$ as a decimal.`,
        a: N(val, { frac: false }),
        hints: [`Divide: $${Math.abs(n)} \\div ${d}$.`, `Or scale the denominator to a power of 10.`],
        steps: [`$${Math.abs(n)} \\div ${d} = ${fmt(Math.abs(val))}$`, `So the decimal is ${fmt(val)}.`],
        data: { mode, n, d },
      };
    }
    if (mode === "terminate") {
      const term = r.chance(0.5);
      let d = term ? r.pick([2, 4, 5, 8, 10, 16, 20, 25, 40]) : r.pick([3, 6, 7, 9, 11, 12, 15, 18]);
      let n = r.int(1, d - 1);
      while (gcd(n, d) !== 1) n = r.int(1, d - 1);
      if (level >= 3) { const k = r.pick([3, 7, 9]); if (level >= 4 || r.chance(0.5)) { n *= k; d *= k; } }
      const fr = frac(n, d);
      const isTerm = ((x) => { while (x % 2 === 0) x /= 2; while (x % 5 === 0) x /= 5; return x === 1; })(fr.d);
      const ans = isTerm ? "Terminating" : "Repeating";
      const ch = choice(r, ans, ["Terminating", "Repeating", "Neither: it never ends or repeats"], 3);
      return {
        q: `Is the decimal form of $\\dfrac{${n}}{${d}}$ terminating or repeating?`, ...ch,
        hints: [`Simplify first: $\\dfrac{${n}}{${d}} = ${T(fr)}$.`, `Factor the simplified denominator ${fr.d}. Are 2 and 5 its only prime factors?`],
        steps: [`$\\dfrac{${n}}{${d}} = ${T(fr)}$, denominator ${fr.d}.`, isTerm ? `Only 2s and 5s, so it terminates: ${fmt(fVal(fr))}.` : `It has a prime factor other than 2 or 5, so it repeats.`],
        data: { mode, n, d },
      };
    }
    // repeat
    let ip = 0, nonrep = "", rep;
    const digits = (k) => { let s = ""; for (let i = 0; i < k; i++) s += r.int(0, 9); return s; };
    const goodRep = (s) => !/^0+$/.test(s) && !/^9+$/.test(s);
    const mkRep = (k) => { for (let i = 0; i < 30; i++) { const s = digits(k); if (goodRep(s) && (k === 1 || new Set(s).size > 1)) return s; } return "3".padEnd(k, "6"); };
    if (level === 1) rep = mkRep(1);
    else if (level === 2) rep = mkRep(2);
    else if (level === 3) { ip = r.int(1, 5); rep = mkRep(r.int(1, 2)); }
    else if (level === 4) { nonrep = String(r.int(1, 9)); rep = mkRep(1); }
    else { nonrep = digits(r.int(1, 2)); if (/^0+$/.test(nonrep)) nonrep = "1"; rep = mkRep(r.int(2, 3)); }
    const k = rep.length, m = nonrep.length;
    const num = parseInt(nonrep + rep, 10) - (m ? parseInt(nonrep, 10) : 0);
    const den = 10 ** m * (10 ** k - 1);
    const ans = fAdd(F(ip), F(num, den));
    const shown = `${ip}.${nonrep}\\overline{${rep}}`;
    return {
      q: `Write $${shown}$ as a fraction in simplest form.`, a: Q(ans),
      hints: [m ? `Let $x = ${shown}$. Multiply by $${10 ** m}$ to move the non-repeating digit${m > 1 ? "s" : ""} in front of the point, and by $${10 ** (m + k)}$ to move one full repeat too.` : `Let $x = ${shown}$. The repeating block has ${k} digit${k > 1 ? "s" : ""}, so multiply by $${10 ** k}$.`,
        m ? `Subtract: $${10 ** (m + k)}x - ${10 ** m}x = ${den}x$, and the endless tails cancel.` : `Subtract $x$ from $${10 ** k}x$: you get $${10 ** k - 1}x$ equal to a whole number.`],
      steps: [m ? `$${10 ** (m + k)}x - ${10 ** m}x = ${fmt(ip * den + num)}$, so $${den}x = ${ip * den + num}$.` : `$${10 ** k}x - x = ${fmt(ip * den + num)}$, so $${den}x = ${ip * den + num}$.`,
        `$x = \\dfrac{${ip * den + num}}{${den}} = ${T(ans)}$`],
      data: { mode, ip, nonrep, rep },
    };
  },
};

/* ============================================================ tiny evaluator (for answers built from expr strings) */

// Plain-syntax evaluator: numbers, + - * / ^, unary minus, ( ), abs(), variables from scope.
function evalPlain(src, scope = {}) {
  let i = 0;
  const s = src.replace(/\s+/g, "");
  const peek = () => s[i];
  function prim() {
    if (peek() === "(") { i++; const v = add(); i++; return v; }
    if (s.startsWith("abs(", i)) { i += 4; const v = add(); i++; return Math.abs(v); }
    let m = /^\d+(\.\d+)?/.exec(s.slice(i));
    if (m) { i += m[0].length; return parseFloat(m[0]); }
    m = /^[a-z]/.exec(s.slice(i));
    if (m) { i++; return scope[m[0]]; }
    throw new Error("bad expr " + src);
  }
  function pow() { const b = prim(); if (peek() === "^") { i++; const e = unary(); return b ** e; } return b; }
  function unary() { if (peek() === "-") { i++; return -unary(); } if (peek() === "+") { i++; return unary(); } return pow(); }
  function mul() { let v = unary(); while (peek() === "*" || peek() === "/") { const o = s[i++]; const w = unary(); v = o === "*" ? v * w : v / w; } return v; }
  function add() { let v = mul(); while (peek() === "+" || peek() === "-") { const o = s[i++]; const w = mul(); v = o === "+" ? v + w : v - w; } return v; }
  return add();
}

/* ============================================================ exponents */

G["m.exponents"] = {
  lesson: lesson({
    square: "A **perfect square** is a whole number times itself: $n^2 = n \\times n$.\n\nKnowing the squares up to $20^2 = 400$ makes square roots, area and the Pythagorean theorem much faster.\n\nTip: $15^2 = 225$, and squares of numbers ending in 5 always end in 25.",
    eval: "An **exponent** says how many times to use the base as a factor: $2^5 = 2 \\times 2 \\times 2 \\times 2 \\times 2 = 32$.\n\n• A negative base in brackets: $(-3)^2 = 9$ but $(-3)^3 = -27$ (even power positive, odd power negative).\n• Without brackets the exponent applies first: $-3^2 = -(3^2) = -9$.\n• Fractions and decimals: $\\left(\\frac{2}{3}\\right)^2 = \\frac{4}{9}$, $\\;0.5^3 = 0.125$.",
    orderops: "**Order of operations** with exponents:\n\n1. Work inside brackets (innermost first).\n2. Evaluate exponents.\n3. Multiply and divide from left to right.\n4. Add and subtract from left to right.\n\nExample: $3 + 2^3 \\times 4 = 3 + 8 \\times 4 = 3 + 32 = 35$.",
    _: "Exponents.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "square") {
      const n = r.int(byL(level, [1, 4, 6, 11, 13]), byL(level, [10, 12, 15, 20, 25]));
      return {
        q: `$${n}^{2} = \\blank$`, a: N(n * n),
        hints: [`$${n}^2$ means $${n} \\times ${n}$.`], steps: [`$${n} \\times ${n} = ${n * n}$`],
        data: { mode, expr: `(${n})^2` },
      };
    }
    if (mode === "eval") {
      let tex, expr, val;
      if (level === 1) { const b = r.int(2, 10), e = b <= 5 ? r.int(2, 3) : 2; tex = `${b}^{${e}}`; expr = `${b}^${e}`; val = F(b ** e); }
      else if (level === 2) { if (r.chance(0.3)) { const e = r.int(3, 6); tex = `10^{${e}}`; expr = `10^${e}`; val = F(10 ** e); } else { const b = r.int(2, 5), e = r.int(3, b === 2 ? 7 : 5 - (b > 3 ? 1 : 0)); tex = `${b}^{${e}}`; expr = `${b}^${e}`; val = F(b ** e); } }
      else if (level === 3) { const b = r.int(2, 6), e = r.int(2, b <= 3 ? 5 : 3); tex = `(-${b})^{${e}}`; expr = `(-${b})^${e}`; val = F((-b) ** e); }
      else if (level === 4) {
        if (r.chance(0.5)) { const b = r.int(2, 5), e = r.int(2, 4); const br = r.chance(0.5); tex = br ? `(-${b})^{${e}}` : `-${b}^{${e}}`; expr = br ? `(-${b})^${e}` : `-(${b}^${e})`; val = F(br ? (-b) ** e : -(b ** e)); }
        else { const n = r.int(1, 5), d = r.int(n + 1, 9), e = r.int(2, 3); const f = frac(n, d); tex = `\\left(${T(f)}\\right)^{${e}}`; expr = `(${f.n}/${f.d})^${e}`; val = fPow(f, e); }
      } else {
        if (r.chance(0.5)) { const x = r.pick([0.5, 0.2, 0.3, 1.5, 0.1, 1.2, 0.4]), e = x >= 1 ? 2 : r.int(2, 3); tex = `${fmt(x)}^{${e}}`; expr = `${x}^${e}`; val = fPow(F(x), e); }
        else { const n = r.int(1, 4), d = r.int(n + 1, 7), e = r.int(2, 4); const f = fMul(F(-1), frac(n, d)); tex = `\\left(${T(f)}\\right)^{${e}}`; expr = `(${f.n}/${f.d})^${e}`; val = fPow(f, e); }
      }
      const dec = level === 5 && /\./.test(expr) && !/\//.test(expr);
      return {
        q: `Evaluate: $${tex}$`, a: dec ? N(fVal(val)) : Q(val),
        hints: [`The exponent tells you how many times to multiply the base by itself.`, /^-\d/.test(tex) ? `There are no brackets, so find the power first and then apply the minus sign.` : `Write it out as repeated multiplication and multiply step by step.`],
        steps: [`$${tex} = ${dec ? fmt(fVal(val)) : T(val)}$`],
        data: { mode, expr },
      };
    }
    // orderops
    let tex, expr, val;
    for (let tries = 0; tries < 40; tries++) {
      const a = r.int(1, 12), b = r.int(2, byL(level, [5, 5, 6, 6, 4])), c = r.int(1, 9), d = r.int(1, 9);
      if (level === 1) { tex = r.chance(0.5) ? `${a} + ${b}^{2}` : `${c} \\times ${b}^{2}`; expr = tex.startsWith(`${a} +`) ? `${a}+${b}^2` : `${c}*${b}^2`; }
      else if (level === 2) { tex = `${a} + ${b}^{2} \\times ${c} - ${d}`; expr = `${a}+${b}^2*${c}-${d}`; }
      else if (level === 3) { tex = `(${a} + ${b})^{2} - ${c} \\times ${d}`; expr = `(${a}+${b})^2-${c}*${d}`; }
      else if (level === 4) {
        const bb = r.int(4, 12), cc = r.int(1, bb - 1), sq = (bb - cc) ** 2;
        const e = r.pick([2, 3, 4, 5, 6].filter((x) => (a * sq) % x === 0)) || 1;
        tex = `${a} \\times (${bb} - ${cc})^{2} \\div ${e} + ${d}`; expr = `${a}*(${bb}-${cc})^2/${e}+${d}`;
      } else {
        const bb = r.int(3, 8), cc = r.int(1, bb - 1), cu = (bb - cc) ** 3;
        const e = r.pick([2, 3, 4, 5].filter((x) => (a + cu) % x === 0)) || 1;
        tex = `\\left[${a} + (${bb} - ${cc})^{3}\\right] \\div ${e} - ${b}^{2}`; expr = `(${a}+(${bb}-${cc})^3)/${e}-${b}^2`;
      }
      val = evalPlain(expr);
      if (val >= 0 && isIntish(val)) break;
    }
    return {
      q: `Evaluate: $${tex}$`, a: N(val),
      hints: [`Start inside brackets, then do exponents.`, `Next multiply and divide from left to right, then add and subtract.`],
      steps: [`Brackets, then exponents, then × ÷, then + −.`, `$${tex} = ${fmt(val)}$`],
      data: { mode, expr },
    };
  },
};

// monomial c * x^a * y^b  -> [tex, expr]
function mono(c, ex) {
  const vars = Object.keys(ex).filter((v) => ex[v] !== 0);
  const cf = frac(c);
  let tex = "", exp = "";
  const num = [], den = [];
  for (const v of vars) (ex[v] > 0 ? num : den).push([v, Math.abs(ex[v])]);
  const vt = (arr) => arr.map(([v, e]) => (e === 1 ? v : `${v}^{${e}}`)).join("");
  const ve = (arr) => arr.map(([v, e]) => (e === 1 ? v : `${v}^${e}`)).join("*");
  const top = (Math.abs(cf.n) === 1 && num.length ? (cf.n < 0 ? "-" : "") : String(cf.n)) + vt(num);
  if (!den.length && cf.d === 1) tex = top;
  else tex = (cf.n < 0 ? "-" : "") + `\\dfrac{${(Math.abs(cf.n) === 1 && num.length ? "" : Math.abs(cf.n)) + vt(num)}}{${(cf.d === 1 ? "" : cf.d) + vt(den)}}`;
  exp = `${E(cf)}` + (num.length ? "*" + ve(num) : "") + (den.length ? "/(" + ve(den) + ")" : "");
  return [tex, exp];
}

G["m.expRules"] = {
  lesson: lesson({
    product: "**Product rule:** when you multiply powers with the same base, *add* the exponents: $a^m \\cdot a^n = a^{m+n}$.\n\nWhy: $x^3 \\cdot x^2 = (x \\cdot x \\cdot x)(x \\cdot x) = x^5$.\n\nMultiply any number coefficients as usual: $(4x^2)(3x^5) = 12x^7$. Different bases are handled separately.",
    quotient: "**Quotient rule:** when you divide powers with the same base, *subtract* the exponents: $\\dfrac{a^m}{a^n} = a^{m-n}$.\n\nWhy: $\\dfrac{x^5}{x^2} = \\dfrac{x \\cdot x \\cdot x \\cdot x \\cdot x}{x \\cdot x} = x^3$.\n\nDivide the coefficients too: $\\dfrac{12x^7}{4x^3} = 3x^4$. If the bottom exponent is bigger, the result has a negative exponent.",
    power: "**Power rule:** a power raised to a power *multiplies* the exponents: $(a^m)^n = a^{mn}$.\n\nWhen a product is raised to a power, every factor gets the power: $(3x^2)^3 = 3^3 \\cdot x^6 = 27x^6$.\n\nWatch negative coefficients: $(-2x)^2 = 4x^2$ but $(-2x)^3 = -8x^3$.",
    zeroneg: "**Zero exponent:** any non-zero number to the power 0 is 1: $a^0 = 1$.\n\n**Negative exponent:** a negative exponent means a reciprocal: $a^{-n} = \\dfrac{1}{a^n}$. So $2^{-3} = \\frac{1}{8}$ and $\\left(\\frac{2}{5}\\right)^{-2} = \\left(\\frac{5}{2}\\right)^2 = \\frac{25}{4}$.\n\nThese rules keep the product and quotient rules working: $\\frac{a^3}{a^3} = a^0 = 1$.",
    mixed: "Combine the exponent rules one step at a time:\n\n• Product: add exponents.  • Quotient: subtract exponents.\n• Power of a power: multiply exponents.  • $a^0 = 1$, $a^{-n} = \\frac{1}{a^n}$.\n\nDo powers of powers first, then multiply, then divide. Handle number coefficients separately from the variables.",
    _: "Exponent rules.",
  }),
  gen(r, level, p) {
    const rule = p.rule;
    if (rule === "zeroneg") {
      let tex, expr, val;
      const b = r.int(2, byL(level, [9, 6, 5, 4, 4]));
      if (level === 1) { if (r.chance(0.5)) { const bb = r.pick([b, -b, 37, 1000, r.int(11, 99)]); tex = bb < 0 ? `(${bb})^{0}` : `${bb}^{0}`; expr = `(${bb})^0`; val = F(1); } else { tex = `${b}^{-1}`; expr = `${b}^(-1)`; val = F(1, b); } }
      else if (level === 2) { const e = r.int(2, 3); const bb = r.chance(0.3) ? 10 : b; tex = `${bb}^{-${e}}`; expr = `${bb}^(-${e})`; val = F(1, bb ** e); }
      else if (level === 3) { const [n, d] = coprimePair(r, 6, 1); const e = r.int(1, 2); tex = `\\left(\\frac{${n}}{${d}}\\right)^{-${e}}`; expr = `(${n}/${d})^(-${e})`; val = fPow(F(d, n), e); }
      else if (level === 4) { const m = r.int(-5, -1), n = r.int(2, 6); tex = `${b}^{${m}} \\cdot ${b}^{${n}}`; expr = `${b}^(${m})*${b}^(${n})`; val = fPow(F(b), m + n); }
      else {
        if (r.chance(0.5)) { const e = r.int(2, 3); const br = r.chance(0.5); tex = br ? `(-${b})^{-${e}}` : `-${b}^{-${e}}`; expr = br ? `(-${b})^(-${e})` : `-(${b}^(-${e}))`; val = br ? fPow(F(-b), -e) : fNeg(fPow(F(b), -e)); }
        else { const m = r.int(-4, 2), n = r.int(-4, -1); tex = `\\dfrac{${b}^{${m}}}{${b}^{${n}}} \\cdot ${b}^{0}`; expr = `${b}^(${m})/${b}^(${n})*${b}^0`; val = fPow(F(b), m - n); }
      }
      return {
        q: `Evaluate. Write your answer as a whole number or fraction: $${tex}$`, a: Q(val),
        hints: [`Remember $a^0 = 1$ and $a^{-n} = \\frac{1}{a^n}$.`, level >= 4 ? `Combine exponents with the product/quotient rules first, then evaluate.` : `Flip to the reciprocal, then evaluate the positive power.`],
        steps: [`$${tex} = ${T(val)}$`], data: { rule, expr },
      };
    }
    if (level <= 2) { // numeric base, answer = exponent
      const b = r.int(2, 9);
      let m = r.int(2, byL(level, [6, 9])), n = r.int(2, byL(level, [5, 8])), k = r.int(2, 4);
      let tex, expr, ans, why;
      if (rule === "product") { tex = `${b}^{${m}} \\cdot ${b}^{${n}}`; expr = `${b}^${m}*${b}^${n}`; ans = m + n; why = `add: $${m} + ${n} = ${ans}$`; }
      else if (rule === "quotient") { if (level === 1 && m <= n) m = n + r.int(1, 4); tex = `\\dfrac{${b}^{${m}}}{${b}^{${n}}}`; expr = `${b}^${m}/${b}^${n}`; ans = m - n; why = `subtract: $${m} - ${n} = ${ans}$`; }
      else if (rule === "power") { n = r.int(2, 4); tex = `(${b}^{${m}})^{${n}}`; expr = `(${b}^${m})^${n}`; ans = m * n; why = `multiply: $${m} \\times ${n} = ${ans}$`; }
      else { tex = `\\dfrac{${b}^{${m}} \\cdot ${b}^{${n}}}{${b}^{${k}}}`; expr = `${b}^${m}*${b}^${n}/${b}^${k}`; ans = m + n - k; why = `$${m} + ${n} - ${k} = ${ans}$`; }
      return {
        q: `Write as a single power of ${b}: $${tex} = ${b}^{\\blank}$. What is the exponent?`, a: N(ans), prompt: "exponent =",
        hints: [{ product: "Same base, multiplying: add the exponents.", quotient: "Same base, dividing: subtract the exponents (top minus bottom).", power: "Power of a power: multiply the exponents.", mixed: "Add the exponents in the numerator, then subtract the denominator's exponent." }[rule], `Exponent: ${why.replace(/\$/g, "")}`],
        steps: [`Exponent: ${why}.`, `$${tex} = ${b}^{${ans}}$`], data: { rule, b, expr, numeric: true },
      };
    }
    const two = level >= 5;
    const vs = two ? ["x", "y"] : ["x"];
    const rnd = (lo, hi) => (level >= 4 ? r.nz(lo - 3, hi) : r.int(lo, hi));
    let tex, expr, c, ex = {};
    if (rule === "product") {
      const c1 = r.int(1, 7), c2 = r.int(2, 8) * (level >= 4 && r.chance(0.4) ? -1 : 1);
      const e1 = {}, e2 = {};
      vs.forEach((v) => { e1[v] = rnd(1, 7); e2[v] = rnd(1, 7); ex[v] = e1[v] + e2[v]; });
      const [t1, x1] = mono(c1, e1), [t2, x2] = mono(c2, e2);
      tex = `(${t1})(${t2})`; expr = `(${x1})*(${x2})`; c = c1 * c2;
    } else if (rule === "quotient") {
      const c2 = r.int(1, 6), c1 = c2 * r.int(1, 6) * (level >= 4 && r.chance(0.4) ? -1 : 1);
      const e1 = {}, e2 = {};
      vs.forEach((v) => { e1[v] = r.int(3, 10); e2[v] = level >= 4 ? r.int(1, 12) : r.int(1, e1[v] - 1); ex[v] = e1[v] - e2[v]; });
      if (vs.every((v) => ex[v] === 0)) { e1.x += 2; ex.x = 2; }
      const [t1, x1] = mono(c1, e1), [t2, x2] = mono(c2, e2);
      tex = `\\dfrac{${t1}}{${t2}}`; expr = `(${x1})/(${x2})`; c = c1 / c2;
    } else if (rule === "power") {
      const c1 = r.int(1, 3) * (level >= 4 && r.chance(0.5) ? -1 : 1), n = r.int(2, 3);
      const e1 = {};
      vs.forEach((v) => { e1[v] = level >= 4 ? r.nz(-3, 5) : r.int(1, 6); ex[v] = e1[v] * n; });
      const [t1, x1] = mono(c1, e1);
      tex = `\\left(${t1}\\right)^{${n}}`; expr = `(${x1})^${n}`; c = c1 ** n;
    } else {
      const a = r.int(2, 4), b = r.int(2, 3), cc = r.int(1, 6), d = r.int(1, 8), k1 = r.int(1, 4), k2 = r.int(1, 3);
      const ye = two ? r.int(2, 5) : 0, yd = two ? r.int(1, 6) : 0;
      tex = `\\dfrac{${k1 * k2 === 1 ? "" : k1 * k2}(x^{${a}})^{${b}} \\cdot x^{${cc}}${two ? ` y^{${ye}}` : ""}}{${k2 === 1 ? "" : k2}x^{${d}}${two ? `y^{${yd}}` : ""}}`;
      expr = `(${k1 * k2})*(x^${a})^${b}*x^${cc}${two ? `*y^${ye}` : ""}/((${k2})*x^${d}${two ? `*y^${yd}` : ""})`;
      c = k1; ex = { x: a * b + cc - d };
      if (two) ex.y = ye - yd;
    }
    const [atex, aexp] = mono(c, ex);
    return {
      q: `Simplify: $${tex}$`, a: { kind: "expr", value: aexp, vars: vs, display: `$${atex}$` },
      hints: [{ product: "Multiply the coefficients, and add exponents of the same base.", quotient: "Divide the coefficients, and subtract exponents of the same base (top minus bottom).", power: "Raise the coefficient to the power, and multiply each exponent by the power.", mixed: "Power of a power first (multiply), then add exponents for the product, then subtract for the quotient." }[rule],
        `Exponents of the answer: ${vs.map((v) => `${v}: ${ex[v]}`).join(", ")}. A negative exponent can be written as a fraction.`],
      steps: [`Coefficient: ${fmt(c)}. ${vs.map((v) => `Exponent of ${v}: ${ex[v]}`).join("; ")}.`, `$${tex} = ${atex}$`],
      data: { rule, expr, vars: vs },
    };
  },
};

G["m.roots"] = {
  lesson: lesson({
    square: "The **square root** $\\sqrt{a}$ is the non-negative number that, multiplied by itself, gives $a$. Since $9^2 = 81$, $\\sqrt{81} = 9$.\n\nFor fractions take the root of top and bottom: $\\sqrt{\\frac{25}{36}} = \\frac{5}{6}$. For decimals think of a fraction: $\\sqrt{0.49} = 0.7$ because $0.7^2 = 0.49$.",
    cube: "The **cube root** $\\sqrt[3]{a}$ is the number that, used three times as a factor, gives $a$: $\\sqrt[3]{64} = 4$ since $4^3 = 64$.\n\nUnlike square roots, cube roots of negative numbers exist: $\\sqrt[3]{-27} = -3$ because $(-3)^3 = -27$.\n\nLearn the cubes $1, 8, 27, 64, 125, 216, 343, 512, 729, 1000$.",
    solve: "To solve $x^2 = k$ (with $k > 0$), take the square root of both sides, remembering **both** signs: $x = \\pm\\sqrt{k}$. Both $7^2$ and $(-7)^2$ equal 49.\n\nTo solve $x^3 = k$, take the cube root: there is exactly one real answer, and it has the same sign as $k$.\n\nFirst get the power by itself: $2x^2 + 3 = 35$ becomes $x^2 = 16$.",
    _: "Roots.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "square" || mode === "cube") {
      const sq = mode === "square";
      let root;
      if (level <= 4) {
        root = F(r.int(byL(level, [1, 4, 6, 10]), sq ? byL(level, [10, 12, 15, 25]) : byL(level, [5, 10, 10, 12])));
        if (!sq && level >= 3 && r.chance(0.5)) root = fNeg(root);
      } else if (r.chance(0.5)) { root = F(r.int(sq ? 15 : 8, sq ? 30 : 15)); if (!sq && r.chance(0.5)) root = fNeg(root); }
      else { root = F(r.int(1, sq ? 15 : 5), 10); if (root.d === 1) root = F(3, 10); }
      const rad = sq ? fMul(root, root) : fMul(fMul(root, root), root);
      const decForm = level >= 5 && rad.d !== 1;
      const radTex = decForm ? fmt(fVal(rad)) : T(rad);
      const sym = sq ? `\\sqrt{${radTex}}` : `\\sqrt[3]{${radTex}}`;
      return {
        q: `$${sym} = \\blank$`, a: decForm ? N(fVal(root)) : Q(root),
        hints: [sq ? `Which non-negative number times itself gives ${radTex}?` : `Which number used three times as a factor gives ${radTex}?`, rad.d !== 1 ? `Take the root of the numerator and the denominator separately.` : sq ? `Try squares near it: $${Math.max(1, Math.abs(root.n) - 1)}^2$, $${Math.abs(root.n)}^2$, …` : `Remember the sign: a negative number cubed is negative.`],
        steps: [`$${decForm ? fmt(fVal(root)) : T(root)}${sq ? "^2" : "^3"} = ${radTex}$, so $${sym} = ${decForm ? fmt(fVal(root)) : T(root)}$.`],
        data: { mode, rad }, keypad: "num",
      };
    }
    // solve a*x^pow + c = rhs
    const pw = level === 1 ? 2 : level === 2 ? 3 : r.pick([2, 3]);
    let root = level <= 4 ? F(r.int(1, pw === 2 ? 15 : 6)) : (() => { const [n, d] = coprimePair(r, pw === 2 ? 11 : 5, 1); return F(n, d); })();
    if (pw === 3 && r.chance(0.5)) root = fNeg(root);
    const a = level === 4 ? r.int(2, 5) : 1, c = level === 3 || level === 4 ? sgnInt(r, 1, 20) : 0;
    const rhs = fAdd(fMul(F(a), fPow(root, pw)), F(c));
    const lhsT = `${a === 1 ? "" : a}x^{${pw}}${c ? (c > 0 ? ` + ${c}` : ` - ${-c}`) : ""}`;
    const iso = fPow(root, pw);
    const ans = pw === 2 ? { kind: "set", items: [Q(fAbs(root)), Q(fNeg(fAbs(root)))], display: `$x = \\pm ${T(fAbs(root))}$` } : Q(root);
    return {
      q: `Solve for $x$: $${lhsT} = ${T(rhs)}$` + (pw === 2 ? "  (Give all real solutions, separated by a comma.)" : ""), a: ans, prompt: "x =",
      hints: [c || a !== 1 ? `Get $x^{${pw}}$ by itself: $x^{${pw}} = ${T(iso)}$.` : `Take the ${pw === 2 ? "square" : "cube"} root of both sides.`, pw === 2 ? `Square roots come in pairs: positive and negative.` : `A cube root keeps the sign of the number.`],
      steps: [`$x^{${pw}} = ${T(iso)}$`, pw === 2 ? `$x = \\pm\\sqrt{${T(iso)}} = \\pm ${T(fAbs(root))}$` : `$x = \\sqrt[3]{${T(iso)}} = ${T(root)}$`],
      data: { mode, pw, a, c, rhs },
    };
  },
};

// classify-able number items: { k, ... } -> tex
function numItem(r, kind) {
  const nonSq = () => { let n; do n = r.int(2, 99); while (Number.isInteger(Math.sqrt(n))); return n; };
  switch (kind) {
    case "int": { const v = sgnInt(r, 1, 30); return { k: kind, v, tex: String(v) }; }
    case "frac": { const [n, d] = coprimePair(r, 12, 1); const s = r.sign(); return { k: kind, n: s * n, d, tex: T(F(s * n, d)) }; }
    case "termdec": { const v = cl(sgnInt(r, 1, 999) / 100); return { k: kind, v, tex: fmt(v) }; }
    case "repdec": { const a = r.int(0, 9), b = r.int(1, 9); return { k: kind, a, b, tex: `${a}.\\overline{${b}}` }; }
    case "sqrtPerfect": { const s = r.int(2, 15); return { k: kind, rad: s * s, tex: `\\sqrt{${s * s}}` }; }
    case "negSqrtPerfect": { const s = r.int(2, 12); return { k: kind, rad: s * s, tex: `-\\sqrt{${s * s}}` }; }
    case "sqrtNon": { const n = nonSq(); return { k: kind, rad: n, tex: `\\sqrt{${n}}` }; }
    case "pi": return { k: kind, tex: r.pick(["\\pi", "2\\pi", "\\frac{\\pi}{2}"]) };
    case "nonrep": { const a = r.int(1, 9); return { k: kind, a, tex: `0.${a}0${a}00${a}000${a}\\ldots` + "\\text{ (pattern continues, never repeating)}" }; }
    case "sqrtFrac": { const n = r.int(1, 9), d = r.int(n + 1, 12); const ok = r.chance(0.5); const N2 = ok ? n * n : nonSq(), D2 = ok ? d * d : d * d; return { k: kind, n: N2, d: D2, tex: `\\sqrt{\\frac{${N2}}{${D2}}}` }; }
    case "sqrtProd": { const a = r.pick([2, 3, 5, 6, 7]); const b = r.chance(0.5) ? a * r.pick([1, 4, 9]) : a * r.pick([2, 3]) ; return { k: kind, a, b, tex: `\\sqrt{${a}} \\cdot \\sqrt{${b}}` }; }
    default: return { k: "int", v: 1, tex: "1" };
  }
}
const isSq = (n) => Number.isInteger(Math.sqrt(n)) && Math.sqrt(n) ** 2 === n;
function itemRational(it) {
  if (["int", "frac", "termdec", "repdec"].includes(it.k)) return true;
  if (it.k === "sqrtPerfect" || it.k === "negSqrtPerfect" || it.k === "sqrtNon") return isSq(it.rad);
  if (it.k === "sqrtFrac") { const f = frac(it.n, it.d); return isSq(f.n) && isSq(f.d); }
  if (it.k === "sqrtProd") return isSq(it.a * it.b);
  return false; // pi, nonrep
}

G["m.irrational"] = {
  lesson: lesson({
    classify: "A **rational number** can be written as a fraction of two integers: integers, fractions, terminating decimals and repeating decimals are all rational.\n\nAn **irrational number** cannot: its decimal goes on forever *without* repeating. Examples: $\\pi$, and the square root of any whole number that is not a perfect square, like $\\sqrt{2}$ or $\\sqrt{50}$.\n\nCareful: $\\sqrt{49} = 7$ is rational, and so is $\\sqrt{2} \\cdot \\sqrt{8} = \\sqrt{16} = 4$.",
    estimate: "To **estimate a square root**, find the perfect squares on either side. $\\sqrt{50}$ is between $\\sqrt{49} = 7$ and $\\sqrt{64} = 8$, and much closer to 7.\n\nTo get the nearest tenth, square some tenths: $7.0^2 = 49$, $7.1^2 = 50.41$. Since 50 is between them and closer to $50.41$, $\\sqrt{50} \\approx 7.1$.\n\nCheck halfway values ($7.05^2 \\approx 49.70$) when it is close.",
    between: "Every square root of a positive whole number lies between two consecutive whole numbers. Find the perfect squares just below and just above the number.\n\nExample: $30$ is between $25 = 5^2$ and $36 = 6^2$, so $\\sqrt{30}$ is between 5 and 6.\n\nThe same idea works for cube roots using perfect cubes, and for negatives the order flips: $-\\sqrt{30}$ is between $-6$ and $-5$.",
    _: "Irrational numbers.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "classify") {
      const ratK = byL(level, [["int", "frac", "termdec"], ["int", "frac", "termdec", "repdec"], ["repdec", "sqrtPerfect", "frac", "termdec"], ["sqrtPerfect", "negSqrtPerfect", "repdec", "sqrtFrac"], ["sqrtPerfect", "repdec", "sqrtFrac", "sqrtProd", "negSqrtPerfect"]]);
      const irrK = byL(level, [["pi", "nonrep"], ["pi", "nonrep", "sqrtNon"], ["sqrtNon", "pi"], ["sqrtNon", "sqrtFrac", "pi"], ["sqrtNon", "sqrtFrac", "sqrtProd", "nonrep"]]);
      const askIrr = level <= 3 || r.chance(0.6);
      const mk = (pool, wantRat) => { for (let i = 0; i < 40; i++) { const it = numItem(r, r.pick(pool)); if (itemRational(it) === wantRat) return it; } return wantRat ? numItem(r, "int") : numItem(r, "pi"); };
      const target = mk(askIrr ? irrK : ratK, !askIrr);
      const items = [target];
      for (let i = 0; i < 60 && items.length < 4; i++) { const it = mk(askIrr ? ratK : irrK, askIrr); if (!items.some((u) => u.tex === it.tex)) items.push(it); }
      const ch = choice(r, `$${target.tex}$`, items.slice(1).map((it) => `$${it.tex}$`), 4);
      return {
        q: `Which number is **${askIrr ? "irrational" : "rational"}**?`, ...ch,
        hints: [`Rational numbers can be written as a fraction of integers; their decimals stop or repeat.`, `Square roots of perfect squares are rational. Square roots of other whole numbers, and $\\pi$, are irrational.`],
        steps: [`$${target.tex}$ is ${askIrr ? "irrational" : "rational"}; each of the others is ${askIrr ? "rational" : "irrational"}.`],
        data: { mode, items: ch.choices.map((c) => items.find((it) => `$${it.tex}$` === c)), ask: askIrr ? "irrational" : "rational" },
      };
    }
    const nonSq = (lo, hi) => { let n; for (let i = 0; i < 50; i++) { n = r.int(lo, hi); if (!isSq(n)) return n; } return lo + 1 === 4 ? 5 : 2; };
    if (mode === "estimate") {
      const dp = level === 1 ? 0 : 1;
      const n = nonSq(byL(level, [2, 2, 10, 50, 120]), byL(level, [99, 50, 120, 250, 500]));
      const s = Math.sqrt(n), lo = Math.floor(s);
      const ans = roundTo(s, dp);
      const t1 = Math.floor(s * 10) / 10;
      return {
        q: dp === 0 ? `Which whole number is $\\sqrt{${n}}$ closest to?` : `Estimate $\\sqrt{${n}}$ to the nearest tenth.`,
        a: N(ans, { tol: 1e-9 }),
        hints: [`$${lo}^2 = ${lo * lo}$ and $${lo + 1}^2 = ${(lo + 1) ** 2}$, so $\\sqrt{${n}}$ is between ${lo} and ${lo + 1}.`,
          dp === 0 ? `Is ${n} closer to ${lo * lo} or to ${(lo + 1) ** 2}? Compare with the halfway square $${lo}.5^2 = ${fmt((lo + 0.5) ** 2)}$.` : `Try tenths: $${fmt(t1)}^2 = ${fmt(t1 * t1)}$ and $${fmt(t1 + 0.1)}^2 = ${fmt((t1 + 0.1) ** 2)}$. Check the halfway value $${fmt(t1 + 0.05)}^2 = ${fmt((t1 + 0.05) ** 2, 4)}$.`],
        steps: [dp === 0 ? `$${lo}.5^2 = ${fmt((lo + 0.5) ** 2)}$, and ${n} is ${n < (lo + 0.5) ** 2 ? "below" : "above"} it.` : `$${fmt(t1 + 0.05)}^2 = ${fmt((t1 + 0.05) ** 2, 4)}$, and ${n} is ${n < (t1 + 0.05) ** 2 ? "below" : "above"} it.`, `$\\sqrt{${n}} \\approx ${fmt(ans)}$`],
        data: { mode, n, dp },
      };
    }
    // between
    const cube = level >= 4 && r.chance(0.5);
    const neg = level >= 5 && r.chance(0.5);
    let n;
    if (cube) { for (let i = 0; i < 50; i++) { n = r.int(2, 999); if (Math.round(Math.cbrt(n)) ** 3 !== n) break; } }
    else n = nonSq(2, byL(level, [50, 100, 200, 400, 400]));
    const v = cube ? Math.cbrt(n) : Math.sqrt(n);
    const lo = neg ? -Math.floor(v) - 1 : Math.floor(v);
    const opt = (a) => `$${a}$ and $${a + 1}$`;
    const ch = choice(r, opt(lo), [opt(lo - 1), opt(lo + 1), opt(lo + 2), opt(lo - 2)].sort(() => 0).filter((x, i) => i < 4), 4);
    const sym = (neg ? "-" : "") + (cube ? `\\sqrt[3]{${n}}` : `\\sqrt{${n}}`);
    const k = Math.floor(v);
    return {
      q: `Between which two consecutive integers does $${sym}$ lie?`, ...ch,
      hints: [`Find the perfect ${cube ? "cubes" : "squares"} just below and above ${n}.`, `$${k}^${cube ? 3 : 2} = ${k ** (cube ? 3 : 2)}$ and $${k + 1}^${cube ? 3 : 2} = ${(k + 1) ** (cube ? 3 : 2)}$.` + (neg ? " Then make both negative and swap their order." : "")],
      steps: [`$${k ** (cube ? 3 : 2)} < ${n} < ${(k + 1) ** (cube ? 3 : 2)}$, so $${k} < ${cube ? `\\sqrt[3]{${n}}` : `\\sqrt{${n}}`} < ${k + 1}$.`].concat(neg ? [`So $${-k - 1} < ${sym} < ${-k}$.`] : []),
      data: { mode, n, cube, neg },
    };
  },
};

/* ============================================================ scientific notation */

const sciTex = (c, k) => `${fmt(c)} \\times 10^{${k}}`;
function stdStr(c, k) {
  const v = Number(`${c}e${k}`);
  if (k >= 0) { const d = Math.max(0, dps(c) - k); return d === 0 ? commas(Math.round(v)) : commas(Math.trunc(v)) + "." + v.toFixed(d).split(".")[1]; }
  return v.toFixed(-k + dps(c));
}

G["m.sciNot"] = {
  lesson: lesson({
    toSci: "**Scientific notation** writes a number as $c \\times 10^{k}$ where $1 \\le c < 10$ and $k$ is an integer.\n\nCount how many places the decimal point must move to make a number between 1 and 10. Moving it left (a big number) gives a positive $k$; moving it right (a small number) gives a negative $k$.\n\nExamples: $45{,}000 = 4.5 \\times 10^{4}$ and $0.0062 = 6.2 \\times 10^{-3}$.",
    toStd: "To write $c \\times 10^{k}$ in **standard form**, move the decimal point of $c$:\n\n• $k$ positive: move it $k$ places to the right (the number gets bigger).\n• $k$ negative: move it $|k|$ places to the left (the number gets smaller).\n\nFill gaps with zeros. Example: $3.07 \\times 10^{-4} = 0.000307$.",
    compare: "To **compare** numbers in scientific notation, look at the powers of 10 first: the bigger exponent means the bigger number (for positive numbers), whatever the coefficients are.\n\nOnly when the exponents are equal do you compare the coefficients.\n\nRemember $10^{-3}$ is bigger than $10^{-5}$.",
    muldiv: "To **multiply**, multiply the coefficients and *add* the exponents. To **divide**, divide the coefficients and *subtract* the exponents.\n\nThen fix the result so the coefficient is between 1 and 10: $(4 \\times 10^{3})(5 \\times 10^{6}) = 20 \\times 10^{9} = 2 \\times 10^{10}$.\n\nIf the coefficient drops below 1, move the point right and lower the exponent.",
    _: "Scientific notation.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const coef = (sig) => { const c = cl(r.int(10 ** (sig - 1), 10 ** sig - 1) / 10 ** (sig - 1)); return c; };
    const expo = () => byL(level, [r.int(3, 5), r.int(6, 9), -r.int(2, 5), r.nz(-9, 9), r.nz(-12, 12)]);
    if (mode === "toSci") {
      const c = coef(byL(level, [2, 2, 2, 3, 3])), k = expo();
      const std = stdStr(c, k);
      if (level <= 3) {
        return {
          q: `Write ${std} in scientific notation: $${fmt(c)} \\times 10^{\\blank}$. What is the exponent?`, a: N(k), prompt: "exponent =",
          hints: [`Move the decimal point until the number is ${fmt(c)}.`, `It moves ${Math.abs(k)} places to the ${k > 0 ? "left, so the exponent is positive" : "right, so the exponent is negative"}.`],
          steps: [`${std} $= ${sciTex(c, k)}$`], data: { mode, c, k, std },
        };
      }
      const wr = [sciTex(c, k + 1), sciTex(c, k - 1), sciTex(c, -k), sciTex(cl(c / 10), k), sciTex(c, k + 2)];
      const ch = choice(r, `$${sciTex(c, k)}$`, wr.filter((w) => !w.startsWith("0.")).map((w) => `$${w}$`), 4);
      return {
        q: `Which is ${std} written in scientific notation?`, ...ch,
        hints: [`The coefficient must be at least 1 and less than 10: here it is ${fmt(c)}.`, `Count the places the decimal point moves: ${Math.abs(k)}, to the ${k > 0 ? "left" : "right"}.`],
        steps: [`${std} $= ${sciTex(c, k)}$`], data: { mode, c, k, std },
      };
    }
    if (mode === "toStd") {
      const c = coef(byL(level, [2, 2, 3, 3, 4])), k = expo();
      const std = stdStr(c, k);
      return {
        q: `Write $${sciTex(c, k)}$ in standard form.`, a: N(Number(`${c}e${k}`)),
        hints: [`The exponent is ${k}: move the decimal point ${Math.abs(k)} places to the ${k > 0 ? "right" : "left"}.`, `Fill empty places with zeros.`],
        steps: [`$${sciTex(c, k)} = $ ${std}`], data: { mode, c, k },
      };
    }
    if (mode === "compare") {
      let c1 = coef(2), c2 = coef(2), k1 = expo(), k2 = level >= 4 && r.chance(0.5) ? k1 : expo();
      if (k1 === k2 && c1 === c2) c2 = cl(c2 === 9.9 ? 1.1 : c2 + 0.1);
      if (level <= 2 && k1 === k2) k2 = k1 + 1;
      const v1 = Number(`${c1}e${k1}`), v2 = Number(`${c2}e${k2}`);
      const c = v1 < v2 ? "<" : v1 > v2 ? ">" : "=";
      return {
        q: `Compare using $<$, $>$ or $=$: $${sciTex(c1, k1)} \\;\\blank\\; ${sciTex(c2, k2)}$`, a: { kind: "compare", value: c },
        hints: [`Compare the exponents first: ${k1} and ${k2}.`, k1 === k2 ? `The exponents are equal, so compare the coefficients ${fmt(c1)} and ${fmt(c2)}.` : `The larger exponent gives the larger number.`],
        steps: [k1 === k2 ? `Same power of 10; $${fmt(c1)} ${c} ${fmt(c2)}$.` : `$10^{${k1}} ${k1 < k2 ? "<" : ">"} 10^{${k2}}$.`, `So $${sciTex(c1, k1)} ${c} ${sciTex(c2, k2)}$.`],
        data: { mode, c1, k1, c2, k2 }, keypad: "compare",
      };
    }
    // muldiv
    const op = level <= 2 ? "mul" : r.pick(["mul", "div"]);
    const nice = [1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 1.1, 3.5, 7, 9];
    const k1 = byL(level, [r.int(2, 6), r.int(3, 9), r.nz(-6, 9), r.nz(-9, 9), r.nz(-12, 12)]);
    const k2 = byL(level, [r.int(2, 6), r.int(2, 8), r.nz(-6, 6), r.nz(-9, 9), r.nz(-12, 12)]);
    let c1, c2, cr, kr;
    if (op === "mul") { c1 = r.pick(nice); c2 = r.pick(nice); cr = cl(c1 * c2); kr = k1 + k2; }
    else { cr = r.pick(nice); c2 = r.pick(nice); c1 = cl(cr * c2); kr = k1 - k2; }
    let C1 = c1, K1 = k1;
    if (op === "div" && C1 >= 10) { C1 = cl(C1 / 10); K1 = k1 + 1; kr = K1 - k2 - 1; }
    let C = cr, K = kr;
    if (op === "mul") { if (C >= 10) { C = cl(C / 10); K += 1; } }
    else { K = K1 - k2; C = cl(C1 / c2); if (C < 1) { C = cl(C * 10); K -= 1; } }
    const sym = op === "mul" ? "\\times" : "\\div";
    const qtex = `(${sciTex(C1, K1)}) ${sym} (${sciTex(c2, k2)})`;
    const wrongs = [sciTex(C, K + 1), sciTex(C, K - 1), op === "mul" ? sciTex(C, K1 * k2) : sciTex(C, K1 + k2), sciTex(cl(C * 10) >= 10 ? cl(C / 10 * 3) : cl(C * 10), K)];
    const ch = choice(r, `$${sciTex(C, K)}$`, wrongs.map((w) => `$${w}$`), 4);
    return {
      q: `Calculate and choose the answer in scientific notation: $${qtex}$`, ...ch,
      hints: [op === "mul" ? `Multiply the coefficients and add the exponents.` : `Divide the coefficients and subtract the exponents.`,
        `That gives $${fmt(op === "mul" ? cl(C1 * c2) : cl(C1 / c2))} \\times 10^{${op === "mul" ? K1 + k2 : K1 - k2}}$. Adjust so the coefficient is between 1 and 10.`],
      steps: [`$${fmt(op === "mul" ? cl(C1 * c2) : cl(C1 / c2))} \\times 10^{${op === "mul" ? K1 + k2 : K1 - k2}} = ${sciTex(C, K)}$`],
      data: { mode, op, c1: C1, k1: K1, c2, k2 },
    };
  },
};

/* ============================================================ expressions */

// TeX for a leading term c·v and a trailing "+ c·v"
const lt = (c, v = "") => { c = frac(c); if (!v) return T(c); const a = fAbs(c); const body = (a.n === 1 && a.d === 1 ? "" : T(a)) + v; return (c.n < 0 ? "-" : "") + body; };
const tt = (c, v = "") => { c = frac(c); if (c.n === 0) return ""; return (c.n < 0 ? " - " : " + ") + lt(fAbs(c), v); };
const linT = (terms) => { const t = terms.filter(([c]) => frac(c).n !== 0); if (!t.length) return "0"; return lt(t[0][0], t[0][1]) + t.slice(1).map(([c, v]) => tt(c, v)).join(""); };
// bracket-free expr string: [[c, v], ...]
function linStr(terms) {
  let s = "";
  for (const [c0, v] of terms) {
    const c = frac(c0); if (c.n === 0) continue;
    const coef = fStr(fAbs(c));
    const body = v ? (coef === "1" ? v : `${coef}*${v}`) : coef;
    s += (c.n < 0 ? "-" : s ? "+" : "") + body;
  }
  return s || "0";
}
// combine [[c, v]] by variable (v order kept, constant last)
function combine(terms) {
  const m = new Map();
  for (const [c, v] of terms) m.set(v, fAdd(m.get(v) || F(0), frac(c)));
  const keys = [...m.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a < b ? -1 : 1));
  return keys.map((k) => [m.get(k), k]).filter(([c]) => c.n !== 0);
}
function toFrac(x) { // float -> nearby simple fraction
  for (let d = 1; d <= 1000; d++) { const n = Math.round(x * d); if (Math.abs(n / d - x) < 1e-9) return F(n, d); }
  return F(roundTo(x, 6));
}
const VARS = ["x", "y", "n", "m", "k", "p", "t", "w", "a", "b"];

const WRITE_T = {
  sum: [(v, a, b) => `the sum of ${v} and ${b}`, (v, a, b) => `${v}+${b}`, (v, a, b) => `${v} + ${b}`],
  less: [(v, a, b) => `${b} less than ${v}`, (v, a, b) => `${v}-${b}`, (v, a, b) => `${v} - ${b}`],
  product: [(v, a, b) => `the product of ${a} and ${v}`, (v, a, b) => `${a}*${v}`, (v, a, b) => `${a}${v}`],
  quot: [(v, a, b) => `${v} divided by ${a}`, (v, a, b) => `${v}/${a}`, (v, a, b) => `\\frac{${v}}{${a}}`],
  timesPlus: [(v, a, b) => `${a} times ${v}, increased by ${b}`, (v, a, b) => `${a}*${v}+${b}`, (v, a, b) => `${a}${v} + ${b}`],
  lessTimes: [(v, a, b) => `${b} less than ${a} times ${v}`, (v, a, b) => `${a}*${v}-${b}`, (v, a, b) => `${a}${v} - ${b}`],
  decBy: [(v, a, b) => `${b} decreased by ${v}`, (v, a, b) => `${b}-${v}`, (v, a, b) => `${b} - ${v}`],
  timesSum: [(v, a, b) => `${a} times the sum of ${v} and ${b}`, (v, a, b) => `${a}*(${v}+${b})`, (v, a, b) => `${a}(${v} + ${b})`],
  sumOver: [(v, a, b) => `the sum of ${v} and ${b}, divided by ${a}`, (v, a, b) => `(${v}+${b})/${a}`, (v, a, b) => `\\frac{${v} + ${b}}{${a}}`],
  halfMinus: [(v, a, b) => `half of ${v}, minus ${b}`, (v, a, b) => `${v}/2-${b}`, (v, a, b) => `\\frac{${v}}{2} - ${b}`],
  timesDiff: [(v, a, b) => `${a} times the difference of ${v} and ${b}`, (v, a, b) => `${a}*(${v}-${b})`, (v, a, b) => `${a}(${v} - ${b})`],
  tickets: [(v, a, b) => `the total cost, in dollars, of ${v} concert tickets that cost \\$${a} each plus a single \\$${b} booking fee`, (v, a, b) => `${a}*${v}+${b}`, (v, a, b) => `${a}${v} + ${b}`],
  older: [(v, a, b) => `the age of someone who is ${b} years older than ${a} times their cousin's age, ${v}`, (v, a, b) => `${a}*${v}+${b}`, (v, a, b) => `${a}${v} + ${b}`],
  sqPlus: [(v, a, b) => `the square of ${v}, plus ${a} times ${v}`, (v, a, b) => `${v}^2+${a}*${v}`, (v, a, b) => `${v}^{2} + ${a}${v}`],
  prodSq: [(v, a, b) => `${b} less than the product of ${a} and the square of ${v}`, (v, a, b) => `${a}*${v}^2-${b}`, (v, a, b) => `${a}${v}^{2} - ${b}`],
  perim: [(v, a, b) => `the perimeter of a rectangle with length ${v} and width ${b}`, (v, a, b) => `2*${v}+2*${b}`, (v, a, b) => `2${v} + ${2 * b}`],
};

G["m.writeExpr"] = {
  lesson: "Turning words into an **algebraic expression** is like translating a sentence.\n\n• *sum, more than, increased by* → $+$  • *difference, less than, decreased by* → $-$\n• *product, times, of* → $\\times$  • *quotient, divided by, per* → $\\div$\n\nWatch the order with \"less than\": \"5 less than $n$\" is $n - 5$, not $5 - n$. Use brackets when a sum or difference is multiplied as a whole: \"3 times the sum of $n$ and 2\" is $3(n + 2)$.",
  gen(r, level, p) {
    const pool = byL(level, [["sum", "less", "product", "quot"], ["timesPlus", "lessTimes", "decBy", "less"], ["timesSum", "sumOver", "halfMinus", "lessTimes"], ["timesDiff", "tickets", "older", "timesSum"], ["sqPlus", "prodSq", "perim", "timesDiff"]]);
    const tpl = r.pick(pool);
    const v = r.pick(["n", "x", "y", "m", "k", "t", "w", "p"]);
    const a = r.int(2, byL(level, [9, 9, 9, 12, 12])), b = r.int(1, byL(level, [12, 20, 20, 30, 40]));
    const [ph, ex, tx] = WRITE_T[tpl];
    return {
      q: `Write an expression for: *${ph(v, a, b)}*.`,
      a: { kind: "expr", value: ex(v, a, b), vars: [v], display: `$${tx(v, a, b)}$` },
      hints: [`Find the operation words (sum, less than, times, divided by …).`, tpl === "less" || tpl === "lessTimes" || tpl === "prodSq" ? `"${b} less than something" means start with the something and subtract ${b}.` : /Sum|Diff|Over/.test(tpl) ? `The words "the sum/difference of … " act as one quantity: put it in brackets.` : `Write the parts in the order the operations happen.`],
      steps: [`$${tx(v, a, b)}$`],
      data: { tpl, v, a, b }, keypad: "expr",
    };
  },
};

function evalTemplate(r, level, vals) {
  const a = r.int(2, 9), b = r.int(1, 9), c = r.int(1, 12);
  const [x, y] = vals;
  if (level <= 1) return { tex: `${a}x + ${c}`, expr: `${a}*x+${c}`, vars: ["x"] };
  if (level === 2) return { tex: `${a}x - ${b}y`, expr: `${a}*x-${b}*y`, vars: ["x", "y"] };
  if (level === 3) return r.chance(0.5) ? { tex: `x^{2} + ${a}y`, expr: `x^2+${a}*y`, vars: ["x", "y"] } : { tex: `${a}(x + y)`, expr: `${a}*(x+y)`, vars: ["x", "y"] };
  if (level === 4) {
    const num = a * fVal(x) + fVal(y);
    const ds = num === 0 ? [2, 3] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((d) => isIntish(num / d) && d !== 1);
    const z = ds.length ? r.pick(ds) * (r.chance(0.3) ? -1 : 1) : 1;
    return { tex: `\\dfrac{${a}x + y}{z}`, expr: `(${a}*x+y)/z`, vars: ["x", "y", "z"], z };
  }
  return { tex: `${a}x^{2} - ${b}xy + ${c}`, expr: `${a}*x^2-${b}*x*y+${c}`, vars: ["x", "y"] };
}

G["m.evalExpr"] = {
  lesson: "To **evaluate** an expression, replace each variable by its value and calculate.\n\n• Put each substituted value in brackets, especially negatives: if $x = -3$, then $x^2 = (-3)^2 = 9$.\n• A number next to a variable means multiply: $4y$ with $y = 5$ is $4 \\times 5 = 20$.\n• Then follow the order of operations.",
  gen(r, level, p) {
    const neg = !!p.neg;
    let t, vals, val;
    for (let tries = 0; tries < 30; tries++) {
      const mk = () => (neg ? (level >= 5 && r.chance(0.5) ? F(r.sign(), 2) : F(sgnInt(r, 1, byL(level, [6, 8, 9, 9, 6])))) : F(r.int(1, byL(level, [9, 10, 10, 12, 6]))));
      vals = [mk(), mk()];
      t = evalTemplate(r, level, vals);
      const scope = { x: fVal(vals[0]), y: fVal(vals[1]), z: t.z };
      val = evalPlain(t.expr, scope);
      if (neg || val >= 0) break;
    }
    const names = t.vars;
    const scope = { x: vals[0], y: vals[1], z: F(t.z || 1) };
    const given = names.map((v) => `$${v} = ${T(scope[v])}$`).join(", ");
    const sub = t.tex.replace(/x|y|z/g, (m) => `(${T(scope[m])})`).replace(/(\d)\(/g, "$1 \\cdot (").replace(/\)\(/g, ") \\cdot (");
    const ans = toFrac(val);
    return {
      q: `Evaluate $${t.tex}$ when ${given}.`, a: Q(ans),
      hints: [`Substitute: $${sub}$.`, `Now use the order of operations: powers, then × and ÷, then + and −.`],
      steps: [`$${sub}$`, `$= ${T(ans)}$`],
      data: { expr: t.expr, scope: Object.fromEntries(names.map((v) => [v, fVal(scope[v])])) },
    };
  },
};

G["m.likeTerms"] = {
  lesson: "**Like terms** have exactly the same variable part: $3x$ and $-5x$ are like terms; $3x$ and $3y$ are not; numbers on their own (constants) are like terms with each other.\n\nTo **combine like terms**, add their coefficients and keep the variable part: $4x + 7 - x + 2 = 3x + 9$.\n\nThe sign in front of a term belongs to it. A variable on its own has coefficient 1 ($x = 1x$).",
  gen(r, level, p) {
    const neg = !!p.neg;
    const vs = level >= 4 ? ["x", "y", ""] : ["x", ""];
    const k = byL(level, [3, 4, 4, 5, 6]);
    let terms;
    for (let tries = 0; tries < 30; tries++) {
      terms = [];
      for (let i = 0; i < k; i++) {
        const v = i < vs.length ? vs[i] : r.pick(vs);
        let c = level >= 5 ? (neg ? F(sgnInt(r, 1, 9), r.pick([1, 2, 4])) : F(r.int(1, 19), r.pick([1, 10]))) : F(neg ? sgnInt(r, 1, byL(level, [9, 9, 12, 12, 12])) : r.int(1, byL(level, [9, 9, 12, 15, 15])));
        if (neg && level === 1 && i === 1) c = fNeg(fAbs(c));
        terms.push([c, v]);
      }
      r.shuffle(terms);
      if (combine(terms).length >= 2) break;
    }
    const res = combine(terms);
    const shown = linT(terms);
    const ansStr = linStr(res);
    return {
      q: `Simplify by combining like terms: $${shown}$`,
      a: { kind: "expr", value: ansStr, vars: vs.filter(Boolean), form: "expanded", display: `$${linT(res)}$` },
      hints: [`Group the terms with the same variable part${vs.length > 2 ? " (x-terms, y-terms, constants)" : " (x-terms and constants)"}.`, res.map(([c, v]) => `${v ? v + "-terms" : "constants"}: ${terms.filter((t) => t[1] === v).map((t) => fStr(t[0])).join(", ")}`).join("; ") + "."],
      steps: res.map(([c, v]) => `${v ? `$${v}$` : "Constants"}: $${terms.filter((t) => t[1] === v).map((t) => `(${T(t[0])})`).join(" + ")} = ${T(c)}$`).concat([`$${linT(res)}$`]),
      data: { terms, expr: terms.map(([c, v]) => E(c) + (v ? "*" + v : "")).join("+"), vars: vs.filter(Boolean) }, keypad: "expr",
    };
  },
};

G["m.distribute"] = {
  lesson: lesson({
    expand: "The **distributive property** says $a(b + c) = ab + ac$: the number outside the brackets multiplies *every* term inside.\n\nExample: $4(3x + 5) = 12x + 20$.\n\nAfter expanding, combine any like terms: $2(x + 3) + 5x = 2x + 6 + 5x = 7x + 6$.",
    expandNeg: "When the factor outside is negative, multiply each term inside by it and watch the signs: $-3(2x - 4) = -6x + 12$.\n\nA minus sign in front of brackets is a factor of $-1$: $-(x - 7) = -x + 7$.\n\nWhen subtracting a bracket, distribute the minus to every term: $5x - 2(x + 1) = 5x - 2x - 2 = 3x - 2$.",
    factor: "**Factoring** reverses the distributive property. Find the greatest common factor (GCF) of all the terms, write it outside, and write what is left inside the brackets.\n\nExample: $12x + 18$: the GCF of 12 and 18 is 6, so $12x + 18 = 6(2x + 3)$.\n\nCheck by expanding: $6 \\cdot 2x + 6 \\cdot 3 = 12x + 18$.",
    equiv: "**Equivalent expressions** have the same value for every value of the variable. You can test one by:\n\n• using properties (distributive, combining like terms) to rewrite it, or\n• substituting a number: if two expressions give different values for even one number, they are *not* equivalent.\n\nExample: $3(x + 2)$ and $3x + 6$ are equivalent; $3x + 2$ is not.",
    _: "Distributive property.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const v = "x";
    if (mode === "factor") {
      const g = r.int(2, byL(level, [5, 8, 10, 12, 12]));
      let b, c, d = 0;
      for (let i = 0; i < 40; i++) {
        b = r.int(1, byL(level, [6, 9, 9, 9, 9])); c = r.int(1, byL(level, [9, 9, 12, 12, 12])) * (level >= 3 && r.chance(0.5) ? -1 : 1);
        d = level >= 4 ? r.int(1, 9) * r.sign() : 0;
        if (gcdAll([b, c, d].filter((z) => z)) === 1) break;
      }
      if (gcdAll([b, c, d].filter((z) => z)) !== 1) { b = 2; c = 3; d = level >= 4 ? 5 : 0; }
      const negLead = level >= 5 && r.chance(0.5);
      const G0 = negLead ? -g : g;
      const inner = d ? [[b, "x"], [d, "y"], [c, ""]] : [[b, "x"], [c, ""]];
      const outer = inner.map(([k, w]) => [k * G0, w]);
      return {
        q: `Factor out the greatest common factor${negLead ? " (make the first term inside the brackets positive)" : ""}: $${linT(outer)}$`,
        a: { kind: "expr", value: `${G0}*(${linStr(inner)})`, vars: d ? ["x", "y"] : ["x"], form: "factored", display: `$${G0}(${linT(inner)})$` },
        hints: [`Find the GCF of ${outer.map(([k]) => Math.abs(k)).join(", ")}.`, `The GCF is ${g}. Divide each term by ${G0}.`],
        steps: [`GCF $= ${g}$.`, `$${linT(outer)} = ${G0}(${linT(inner)})$`, `Check: $${G0} \\cdot ${lt(b, "x")} = ${lt(b * G0, "x")}$ …`],
        data: { mode, expr: linStr(outer), g, G0, vars: d ? ["x", "y"] : ["x"] }, keypad: "expr",
      };
    }
    if (mode === "equiv") {
      const a = r.int(2, 9), b = r.int(1, 9), c = r.int(2, 7);
      const t = byL(level, [0, r.int(0, 1), r.int(0, 2), r.int(1, 3), r.int(2, 3)]);
      let qt, qe, good, wrongs;
      if (t === 0) { qt = `${a}(x + ${b})`; qe = `${a}*(x+${b})`; good = [`${a}x + ${a * b}`, `${a}*x+${a * b}`]; wrongs = [[`${a}x + ${b}`, `${a}*x+${b}`], [`x + ${a * b}`, `x+${a * b}`], [`${a}x + ${a + b}`, `${a}*x+${a + b}`], [`${a + b}x`, `${a + b}*x`]]; }
      else if (t === 1) { qt = `${a}x + ${c}x + ${b}`; qe = `${a}*x+${c}*x+${b}`; good = [`${a + c}x + ${b}`, `${a + c}*x+${b}`]; wrongs = [[`${a + b + c}x`, `${a + b + c}*x`], [`${a * c}x + ${b}`, `${a * c}*x+${b}`], [`${a + c}x^{2} + ${b}`, `${a + c}*x^2+${b}`], [`${a}x + ${b + c}`, `${a}*x+${b + c}`]]; }
      else if (t === 2) { qt = `${a}(${c}x - ${b})`; qe = `${a}*(${c}*x-${b})`; good = [`${a * c}x - ${a * b}`, `${a * c}*x-${a * b}`]; wrongs = [[`${a * c}x - ${b}`, `${a * c}*x-${b}`], [`${a + c}x - ${a * b}`, `${a + c}*x-${a * b}`], [`${a * c}x + ${a * b}`, `${a * c}*x+${a * b}`], [`${c}x - ${a * b}`, `${c}*x-${a * b}`]]; }
      else { qt = `${a}(x + ${b}) + ${c}x`; qe = `${a}*(x+${b})+${c}*x`; good = [`${a + c}x + ${a * b}`, `${a + c}*x+${a * b}`]; wrongs = [[`${a + c}x + ${b}`, `${a + c}*x+${b}`], [`${a * c}x + ${a * b}`, `${a * c}*x+${a * b}`], [`${a}x + ${a * b + c}`, `${a}*x+${a * b + c}`], [`${a + b + c}x`, `${a + b + c}*x`]]; }
      const same = (e1, e2) => [1.5, -2.3, 4.1].every((x) => Math.abs(evalPlain(e1, { x }) - evalPlain(e2, { x })) < 1e-9);
      wrongs = wrongs.filter(([, e]) => !same(e, qe));
      const ch = choice(r, `$${good[0]}$`, wrongs.map(([tx]) => `$${tx}$`), 4);
      const all = [good].concat(wrongs);
      return {
        q: `Which expression is equivalent to $${qt}$?`, ...ch,
        hints: [t === 1 ? `Combine the like terms.` : `Distribute: multiply every term in the brackets by ${a}.`, `Or test a value: with $x = 1$, $${qt}$ equals ${fmt(evalPlain(qe, { x: 1 }))}.`],
        steps: [`$${qt} = ${good[0]}$`],
        data: { mode, expr: qe, choiceExprs: ch.choices.map((c) => all.find(([tx]) => `$${tx}$` === c)[1]) },
      };
    }
    // expand / expandNeg
    const neg = mode === "expandNeg";
    const sg = () => (neg ? r.sign() : 1);
    let tex, terms;
    const A = () => r.int(2, byL(level, [9, 9, 9, 9, 9]));
    if (level === 1) { const a = neg ? -A() : A(), c = r.int(1, 9) * sg(); tex = `${a === -1 ? "-" : a}(x${tt(c)})`; terms = [[a, "x"], [a * c, ""]]; }
    else if (level === 2) { const a = A() * sg(), b = r.int(2, 9), c = r.int(1, 9) * sg(); tex = `${a}(${lt(b, "x")}${tt(c)})`; terms = [[a * b, "x"], [a * c, ""]]; }
    else if (level === 3) { const a = A() * sg(), b = r.int(1, 6), c = r.int(1, 9) * sg(), d = r.int(1, 9) * sg(); tex = `${a}(${lt(b, "x")}${tt(c)})${tt(d, "x")}`; terms = [[a * b, "x"], [a * c, ""], [d, "x"]]; }
    else if (level === 4) {
      if (neg) { const a = A(), b = r.int(1, 5), c = r.int(1, 9) * r.sign(), d = r.int(2, 6), e = r.int(1, 5), f = r.int(1, 9) * r.sign(); tex = `${a}(${lt(b, "x")}${tt(c)}) - ${d}(${lt(e, "x")}${tt(f)})`; terms = [[a * b, "x"], [a * c, ""], [-d * e, "x"], [-d * f, ""]]; }
      else { const a = A(), b = r.int(1, 6), c = r.int(1, 6), d = r.int(1, 9); tex = `${a}(${lt(b, "x")} + ${lt(c, "y")} + ${d})`; terms = [[a * b, "x"], [a * c, "y"], [a * d, ""]]; }
    } else {
      const den = r.pick([2, 3, 4]), num = r.int(1, den - 1) || 1;
      const a = fMul(F(num, den), F(neg ? -1 : 1));
      const b = den * r.int(1, 4), c = den * r.int(1, 5) * sg();
      tex = `${neg ? "-" : ""}\\frac{${num}}{${den}}(${lt(b, "x")}${tt(c)})`; terms = [[fMul(a, F(b)), "x"], [fMul(a, F(c)), ""]];
    }
    const res = combine(terms);
    const expr = terms.map(([c, w]) => E(c) + (w ? "*" + w : "")).join("+");
    const vs = res.some(([, w]) => w === "y") ? ["x", "y"] : ["x"];
    return {
      q: `Expand and simplify: $${tex}$`,
      a: { kind: "expr", value: linStr(res), vars: vs, form: "expanded", display: `$${linT(res)}$` },
      hints: [`Multiply the number outside each bracket by every term inside it${neg ? ", keeping track of signs" : ""}.`, `After distributing you get $${linT(terms)}$. Combine like terms if there are any.`],
      steps: [`$${tex} = ${linT(terms)}$`].concat(res.length < terms.length ? [`$= ${linT(res)}$`] : []),
      data: { mode, expr, vars: vs }, keypad: "expr",
    };
  },
};

/* ============================================================ equations */

const eqData = (lhs, rhs, v) => ({ lhs, rhs, v });
const EQ_LESSON = {
  add: "An **equation** is like a balanced scale. To solve it, do the same thing to both sides until the variable is alone.\n\n**Addition and subtraction undo each other.** For $x + 7 = 19$, subtract 7 from both sides: $x = 12$. For $x - 4 = 9$, add 4 to both sides: $x = 13$.\n\nAlways check by substituting your answer back into the original equation.",
  mul: "**Multiplication and division undo each other.** For $6x = 42$, divide both sides by 6: $x = 7$. For $\\frac{x}{5} = 3$, multiply both sides by 5: $x = 15$.\n\nIf the coefficient is a fraction, multiply by its reciprocal: $\\frac{2}{3}x = 8$ gives $x = 8 \\times \\frac{3}{2} = 12$.\n\nCheck your answer in the original equation.",
};

G["m.eqOneStep"] = {
  lesson: lesson(EQ_LESSON),
  gen(r, level, p) {
    const v = r.pick(VARS.slice(0, 8));
    let x, tex, lhs, rhs, hint, step;
    const num = () => (level <= 2 ? F(r.int(1, byL(level, [12, 50]))) : level === 3 ? F(r.int(1, 199), 10) : level === 4 ? F(r.int(1, 999), 100) : F(r.int(1, 11), r.pick([2, 3, 4, 5, 6])));
    const sh = (f) => (level === 3 || level === 4 ? fmt(fVal(f)) : T(f));
    if (p.op === "add") {
      x = num(); const a = num();
      const f = r.int(0, 2);
      if (f === 0) { const b = fAdd(x, a); tex = `${v} + ${sh(a)} = ${sh(b)}`; lhs = `${v}+${E(a)}`; rhs = E(b); hint = `Subtract ${sh(a)} from both sides.`; step = `$${v} = ${sh(b)} - ${sh(a)} = ${sh(x)}$`; }
      else if (f === 1) { const b = fSub(x, a); if (b.n <= 0) { x = fAdd(x, fAdd(a, F(1))); } const bb = fSub(x, a); tex = `${v} - ${sh(a)} = ${sh(bb)}`; lhs = `${v}-${E(a)}`; rhs = E(bb); hint = `Add ${sh(a)} to both sides.`; step = `$${v} = ${sh(bb)} + ${sh(a)} = ${sh(x)}$`; }
      else { const b = fAdd(x, a); tex = `${sh(a)} + ${v} = ${sh(b)}`; lhs = `${E(a)}+${v}`; rhs = E(b); hint = `Subtract ${sh(a)} from both sides.`; step = `$${v} = ${sh(b)} - ${sh(a)} = ${sh(x)}$`; }
    } else {
      const f = r.int(0, 1);
      if (level <= 2) {
        const a = r.int(2, byL(level, [9, 12])); x = F(r.int(1, byL(level, [10, 25])));
        if (f === 0) { tex = `${a}${v} = ${a * x.n}`; lhs = `${a}*${v}`; rhs = `${a * x.n}`; hint = `Divide both sides by ${a}.`; step = `$${v} = ${a * x.n} \\div ${a} = ${x.n}$`; }
        else { x = F(a * r.int(1, byL(level, [10, 25]))); const b = x.n / a; tex = `\\frac{${v}}{${a}} = ${b}`; lhs = `${v}/${a}`; rhs = `${b}`; hint = `Multiply both sides by ${a}.`; step = `$${v} = ${b} \\times ${a} = ${x.n}$`; }
      } else if (level === 3) {
        const a = F(r.int(2, 9), 10), xx = F(r.int(1, 40)); x = xx; const b = fMul(a, x);
        tex = `${fmt(fVal(a))}${v} = ${fmt(fVal(b))}`; lhs = `${E(a)}*${v}`; rhs = E(b); hint = `Divide both sides by ${fmt(fVal(a))}.`; step = `$${v} = ${fmt(fVal(b))} \\div ${fmt(fVal(a))} = ${fmt(fVal(x))}$`;
      } else if (level === 4) {
        const [n, d] = coprimePair(r, 9, 1); const a = F(n, d); x = F(d * r.int(1, 8)); const b = fMul(a, x);
        tex = `${T(a)}${v} = ${T(b)}`; lhs = `${E(a)}*${v}`; rhs = E(b); hint = `Multiply both sides by the reciprocal, $${T(fDiv(F(1), a))}$.`; step = `$${v} = ${T(b)} \\times ${T(fDiv(F(1), a))} = ${T(x)}$`;
      } else {
        const a = r.chance(0.5) ? F(r.int(2, 9)) : F(r.int(2, 7), r.int(2, 5)); let b = F(r.int(1, 15), r.pick([1, 3, 5]));
        x = fDiv(b, a); if (x.d === 1) { b = fAdd(b, F(1)); x = fDiv(b, a); }
        tex = `${T(a)}${v} = ${T(b)}`; lhs = `${E(a)}*${v}`; rhs = E(b); hint = a.d === 1 ? `Divide both sides by ${a.n}.` : `Multiply both sides by $${T(fDiv(F(1), a))}$.`; step = `$${v} = ${T(b)} \\div ${T(a)} = ${T(x)}$`;
      }
    }
    return {
      q: `Solve for $${v}$: $${tex}$`, a: level === 3 || (level === 4 && p.op === "add") ? N(fVal(x)) : Q(x), prompt: `${v} =`,
      hints: [hint, `Check: put your answer back into $${tex}$.`], steps: [step],
      data: eqData(lhs, rhs, v),
    };
  },
};

// tex helpers for equations
const cT = (c) => T(c); // constant
G["m.eqTwoStep"] = {
  lesson: lesson({
    calc: "A **two-step equation** like $3x + 5 = 26$ needs two inverse operations. Undo them in reverse order of how they were done to $x$:\n\n1. Undo the addition or subtraction: $3x = 21$.\n2. Undo the multiplication or division: $x = 7$.\n\nWith negatives, be careful dividing: $-4x = 20$ gives $x = -5$. Check by substituting.",
    word: "To solve a word problem with an equation:\n\n1. Choose a letter for the unknown and say what it means.\n2. Write an equation from the story: usually *starting amount + rate × unknown = total*.\n3. Solve with inverse operations, then check that the answer makes sense in the story.",
    _: "Two-step equations.",
  }),
  gen(r, level, p) {
    if (p.mode === "word") {
      const t = r.int(0, 3);
      const x = r.int(2, byL(level, [8, 12, 15, 20, 30]));
      const a = level >= 4 ? cl(r.int(5, 60) / 4) : r.int(2, byL(level, [9, 12, 15, 20, 25]));
      const b = level >= 5 ? cl(r.int(100, 5000) / 100) : r.int(5, byL(level, [20, 40, 60, 80, 100]));
      const c = cl(a * x + b);
      const who = nm(r);
      const story = [
        [`${who} has ${cash(b)} saved and adds ${cash(a)} each week. After how many weeks will ${who} have ${cash(c)}?`, "w", "weeks"],
        [`A phone plan costs ${cash(b)} to join plus ${cash(a)} per month. ${who} has paid ${cash(c)} in total. For how many months has ${who} had the plan?`, "m", "months"],
        [`A taxi charges ${cash(b)} plus ${cash(a)} per mile. A ride cost ${cash(c)}. How many miles long was the ride?`, "d", "miles"],
        [`A gym charges a ${cash(b)} sign-up fee and ${cash(a)} per class. ${who} spent ${cash(c)}. How many classes did ${who} take?`, "n", "classes"],
      ][t];
      const v = story[1];
      return {
        q: story[0], a: N(x), unit: story[2],
        hints: [`Let $${v}$ be the number of ${story[2]}. The equation is $${fmt(a)}${v} + ${fmt(b)} = ${fmt(c)}$.`, `Subtract ${fmt(b)} from both sides, then divide by ${fmt(a)}.`],
        steps: [`$${fmt(a)}${v} + ${fmt(b)} = ${fmt(c)}$`, `$${fmt(a)}${v} = ${fmt(cl(c - b))}$`, `$${v} = ${fmt(cl(c - b))} \\div ${fmt(a)} = ${x}$`],
        data: eqData(`${a}*${v}+${b}`, `${c}`, v),
      };
    }
    const v = r.pick(VARS.slice(0, 8));
    let x = F(sgnInt(r, 1, byL(level, [10, 12, 12, 15, 12])));
    if (level === 1) x = F(r.int(1, 12));
    let tex, lhs, rhs, s1, s2, h1;
    if (level <= 3) {
      let a = r.int(2, 9), b = r.int(1, 20) * (level >= 2 ? r.sign() : 1);
      if (level === 3 && r.chance(0.6)) a = -a;
      const c = a * x.n + b;
      tex = `${lt(a, v)}${tt(b)} = ${c}`; lhs = `(${a})*${v}+(${b})`; rhs = `${c}`;
      h1 = `${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} ${b > 0 ? "from" : "to"} both sides.`;
      s1 = `$${lt(a, v)} = ${c - b}$`; s2 = `$${v} = ${c - b} \\div ${paren(a)} = ${x.n}$`;
    } else if (level === 4) {
      if (r.chance(0.5)) {
        const a = r.int(2, 6) * r.sign(), q0 = r.int(1, 9) * r.sign(); x = F(a * q0); const b = sgnInt(r, 1, 15), c = q0 + b;
        tex = `\\frac{${v}}{${a}}${tt(b)} = ${c}`; lhs = `${v}/(${a})+(${b})`; rhs = `${c}`;
        h1 = `${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} ${b > 0 ? "from" : "to"} both sides.`; s1 = `$\\frac{${v}}{${a}} = ${q0}$`; s2 = `$${v} = ${q0} \\times ${paren(a)} = ${x.n}$`;
      } else {
        const a = r.int(2, 9) * r.sign(), b = sgnInt(r, 1, 9), c = a * (x.n + b);
        tex = `${a}(${v}${tt(b)}) = ${c}`; lhs = `(${a})*(${v}+(${b}))`; rhs = `${c}`;
        h1 = `Divide both sides by ${a} first (or distribute).`; s1 = `$${v}${tt(b)} = ${c / a}$`; s2 = `$${v} = ${c / a - b}$`;
      }
    } else {
      const [n, d] = coprimePair(r, 7, 1); const a = F(n * r.sign(), d); x = F(d * sgnInt(r, 1, 6)); const b = sgnInt(r, 1, 12); const c = fAdd(fMul(a, x), F(b));
      tex = `${lt(a, v)}${tt(b)} = ${T(c)}`; lhs = `${E(a)}*${v}+(${b})`; rhs = E(c);
      h1 = `${b > 0 ? "Subtract" : "Add"} ${Math.abs(b)} ${b > 0 ? "from" : "to"} both sides.`; s1 = `$${lt(a, v)} = ${T(fSub(c, F(b)))}$`; s2 = `$${v} = ${T(fSub(c, F(b)))} \\times ${T(fDiv(F(1), a))} = ${T(x)}$`;
    }
    return {
      q: `Solve for $${v}$: $${tex}$`, a: Q(x), prompt: `${v} =`,
      hints: [h1, `Then undo the multiplication or division to get $${v}$ alone.`],
      steps: [s1, s2, `Check by substituting $${v} = ${T(x)}$.`],
      data: eqData(lhs, rhs, v),
    };
  },
};

G["m.eqMulti"] = {
  lesson: lesson({
    multi: "For **multi-step equations**, tidy each side first:\n\n1. Distribute to remove brackets.\n2. Combine like terms on each side.\n3. Undo addition/subtraction, then multiplication/division.\n\nExample: $3(x + 2) + 4x = 41 \\Rightarrow 3x + 6 + 4x = 41 \\Rightarrow 7x = 35 \\Rightarrow x = 5$.",
    both: "When the variable is on **both sides**, collect the variable terms on one side by adding or subtracting a variable term from both sides. Then collect the numbers on the other side.\n\nExample: $7x - 4 = 3x + 12$. Subtract $3x$: $4x - 4 = 12$. Add 4: $4x = 16$, so $x = 4$.\n\nIt often helps to move the smaller variable term so the coefficient stays positive.",
    fractions: "Equations with **fractions or decimals** become easier if you clear them first.\n\n• Fractions: multiply *every* term on both sides by the least common denominator.\n• Decimals: multiply every term by 10, 100, … to make whole numbers.\n\nExample: $\\frac{x}{3} + \\frac{x}{4} = 7$. Multiply by 12: $4x + 3x = 84$, so $x = 12$.",
    _: "Multi-step equations.",
  }),
  gen(r, level, p) {
    const v = r.pick(VARS.slice(0, 8));
    const mode = p.mode;
    const x = F(level <= 1 ? r.int(1, 10) : sgnInt(r, 1, 12));
    const X = x.n;
    let tex, lhs, rhs, steps;
    if (mode === "multi") {
      if (level === 1) { const a = r.int(2, 9), b = r.int(1, 9); const c = a * (X + b); tex = `${a}(${v} + ${b}) = ${c}`; lhs = `${a}*(${v}+${b})`; rhs = `${c}`; steps = [`$${a}${v} + ${a * b} = ${c}$`, `$${a}${v} = ${c - a * b}$`]; }
      else if (level === 2) { const a = r.int(2, 9), b = sgnInt(r, 1, 9), c = sgnInt(r, 1, 15); const d = a * (X + b) + c; tex = `${a}(${v}${tt(b)})${tt(c)} = ${d}`; lhs = `${a}*(${v}+(${b}))+(${c})`; rhs = `${d}`; steps = [`$${a}${v}${tt(a * b + c)} = ${d}$`, `$${a}${v} = ${d - a * b - c}$`]; }
      else if (level === 3) { const a = r.int(2, 7), b = sgnInt(r, 1, 9); let cc = r.nz(-6, 8); if (a + cc === 0) cc += 1; const d = a * (X + b) + cc * X; tex = `${a}(${v}${tt(b)})${tt(cc, v)} = ${d}`; lhs = `${a}*(${v}+(${b}))+(${cc})*${v}`; rhs = `${d}`; steps = [`$${a}${v}${tt(a * b)}${tt(cc, v)} = ${d}$`, `$${lt(a + cc, v)}${tt(a * b)} = ${d}$`, `$${lt(a + cc, v)} = ${d - a * b}$`]; }
      else if (level === 4) { const a = r.int(2, 6) * r.sign(), b = r.int(1, 4), c = sgnInt(r, 1, 9); let d = r.int(1, 9); if (a * b - d === 0) d += 1; const e = a * (b * X + c) - d * X; tex = `${a}(${lt(b, v)}${tt(c)}) - ${lt(d, v)} = ${e}`; lhs = `(${a})*(${b}*${v}+(${c}))-${d}*${v}`; rhs = `${e}`; steps = [`$${lt(a * b, v)}${tt(a * c)} - ${lt(d, v)} = ${e}$`, `$${lt(a * b - d, v)}${tt(a * c)} = ${e}$`, `$${lt(a * b - d, v)} = ${e - a * c}$`]; }
      else { const a = r.int(2, 8); let c = r.int(1, 6); if (a === c) c++; const b = sgnInt(r, 1, 9), d = sgnInt(r, 1, 9); const e = a * (X + b) - c * (X - d); tex = `${a}(${v}${tt(b)}) - ${c}(${v}${tt(-d)}) = ${e}`; lhs = `${a}*(${v}+(${b}))-${c}*(${v}-(${d}))`; rhs = `${e}`; steps = [`$${a}${v}${tt(a * b)} - ${c}${v}${tt(c * d)} = ${e}$`, `$${lt(a - c, v)}${tt(a * b + c * d)} = ${e}$`, `$${lt(a - c, v)} = ${e - a * b - c * d}$`]; }
    } else if (mode === "both") {
      let a = r.int(2, 9), c = r.int(1, 8); if (a === c) a++;
      if (level >= 2 && r.chance(0.5)) c = -c;
      const b = level === 1 ? r.int(1, 15) : sgnInt(r, 1, 15);
      if (level <= 2) { const d = (a - c) * X + b; tex = `${lt(a, v)}${tt(b)} = ${lt(c, v)}${tt(d)}`; lhs = `(${a})*${v}+(${b})`; rhs = `(${c})*${v}+(${d})`; steps = [`Subtract $${lt(c, v)}$ from both sides: $${lt(a - c, v)}${tt(b)} = ${d}$`, `$${lt(a - c, v)} = ${d - b}$`]; }
      else if (level === 3) { let k = r.int(2, 5); if (k === c) k = c + 1; const m = sgnInt(r, 1, 6); const d = k * (X + m) - c * X; tex = `${k}(${v}${tt(m)}) = ${lt(c, v)}${tt(d)}`; lhs = `${k}*(${v}+(${m}))`; rhs = `(${c})*${v}+(${d})`; steps = [`$${lt(k, v)}${tt(k * m)} = ${lt(c, v)}${tt(d)}$`, `$${lt(k - c, v)} = ${d - k * m}$`]; }
      else if (level === 4) { const k = r.int(2, 5), m = sgnInt(r, 1, 6); let j = r.int(2, 5); if (j === k) j++; const n = sgnInt(r, 1, 6); const e = k * (X + m) - j * (X + n); tex = `${k}(${v}${tt(m)}) = ${j}(${v}${tt(n)})${tt(e)}`; lhs = `${k}*(${v}+(${m}))`; rhs = `${j}*(${v}+(${n}))+(${e})`; steps = [`$${lt(k, v)}${tt(k * m)} = ${lt(j, v)}${tt(j * n + e)}$`, `$${lt(k - j, v)} = ${j * n + e - k * m}$`]; }
      else { const A = F(r.int(1, 9), 2); let C = F(r.int(1, 9), 4); if (fCmp(A, C) === 0) C = fAdd(C, F(1, 4)); const xs = 4 * sgnInt(r, 1, 5); const B = F(sgnInt(r, 1, 20), 2); const D = fAdd(fMul(fSub(A, C), F(xs)), B); const dv = (f) => fmt(fVal(f)); const sg = (f) => (fVal(f) < 0 ? " - " : " + ") + fmt(Math.abs(fVal(f))); tex = `${dv(A)}${v}${sg(B)} = ${dv(C)}${v}${sg(D)}`; lhs = `${fVal(A)}*${v}+(${fVal(B)})`; rhs = `${fVal(C)}*${v}+(${fVal(D)})`; return { q: `Solve for $${v}$: $${tex}$`, a: N(xs), prompt: `${v} =`, hints: [`Collect the $${v}$ terms on one side: subtract $${dv(C)}${v}$ from both sides.`, `Then collect the numbers on the other side and divide.`], steps: [`$${dv(fSub(A, C))}${v} = ${dv(fSub(D, B))}$`, `$${v} = ${xs}$`], data: eqData(lhs, rhs, v) }; }
    } else { // fractions
      if (level === 1) { const a = r.int(2, 9), b = r.int(1, 12); const xx = a * r.int(1, 9); const c = xx / a + b; tex = `\\frac{${v}}{${a}} + ${b} = ${c}`; lhs = `${v}/${a}+${b}`; rhs = `${c}`; steps = [`$\\frac{${v}}{${a}} = ${c - b}$`, `$${v} = ${(c - b) * a}$`]; return { q: `Solve for $${v}$: $${tex}$`, a: N(xx), prompt: `${v} =`, hints: [`Subtract ${b} from both sides.`, `Multiply both sides by ${a}.`], steps: steps, data: eqData(lhs, rhs, v) }; }
      if (level === 2) { const a = cl(r.int(2, 19) / 10) , b = cl(r.int(1, 99) / 4); const c = cl(a * X + b); tex = `${fmt(a)}${v} + ${fmt(b)} = ${fmt(c)}`; lhs = `${a}*${v}+${b}`; rhs = `${c}`; steps = [`Multiply every term by 100 to clear decimals, or subtract first: $${fmt(a)}${v} = ${fmt(cl(c - b))}$`]; }
      else if (level === 3) { const [n, d] = coprimePair(r, 7, 1); const xx = d * sgnInt(r, 1, 6); const b = sgnInt(r, 1, 9); const c = n * xx / d + b; tex = `\\frac{${n}}{${d}}${v}${tt(b)} = ${c}`; lhs = `(${n}/${d})*${v}+(${b})`; rhs = `${c}`; steps = [`$\\frac{${n}}{${d}}${v} = ${c - b}$`, `$${v} = ${c - b} \\times \\frac{${d}}{${n}}$`]; return { q: `Solve for $${v}$: $${tex}$`, a: N(xx), prompt: `${v} =`, hints: [`Get the ${v}-term alone first.`, `Multiply by the reciprocal $\\frac{${d}}{${n}}$.`], steps: steps.concat([`$${v} = ${xx}$`]), data: eqData(lhs, rhs, v) }; }
      else if (level === 4) { const b = r.int(2, 6), a = sgnInt(r, 1, 9); const d = r.pick([2, 3, 4, 5]); const cnum = r.int(1, 9) * r.sign(); const xx = F(b * cnum, d); const X2 = fSub(xx, F(a)); const ans = X2; tex = `\\frac{${v}${tt(a)}}{${b}} = ${T(F(cnum, d))}`; lhs = `(${v}+(${a}))/${b}`; rhs = E(F(cnum, d)); steps = [`Multiply both sides by ${b}: $${v}${tt(a)} = ${T(xx)}$`, `$${v} = ${T(xx)}${tt(-a)} = ${T(ans)}$`]; return { q: `Solve for $${v}$: $${tex}$`, a: Q(ans), prompt: `${v} =`, hints: [`Multiply both sides by ${b}.`, `Then ${a > 0 ? "subtract" : "add"} ${Math.abs(a)}.`], steps, data: eqData(lhs, rhs, v) }; }
      else { const [a, b] = coprimePair(r, 6, 2); const L = a * b; const xx = L * sgnInt(r, 1, 4); const c = xx / a + xx / b; tex = `\\frac{${v}}{${a}} + \\frac{${v}}{${b}} = ${c}`; lhs = `${v}/${a}+${v}/${b}`; rhs = `${c}`; steps = [`Multiply every term by ${L}: $${b}${v} + ${a}${v} = ${c * L}$`, `$${a + b}${v} = ${c * L}$`]; return { q: `Solve for $${v}$: $${tex}$`, a: N(xx), prompt: `${v} =`, hints: [`The least common denominator is ${L}. Multiply every term by it.`, `Combine like terms and divide.`], steps: steps.concat([`$${v} = ${xx}$`]), data: eqData(lhs, rhs, v) }; }
    }
    return {
      q: `Solve for $${v}$: $${tex}$`, a: Q(x), prompt: `${v} =`,
      hints: [mode === "both" ? `Collect the $${v}$ terms on one side of the equals sign.` : `Distribute and combine like terms first.`, `Then undo addition/subtraction, then multiplication/division.`],
      steps: steps.concat([`$${v} = ${X}$`, `Check by substituting $${v} = ${X}$ into the original equation.`]),
      data: eqData(lhs, rhs, v),
    };
  },
};

G["m.eqNumSol"] = {
  lesson: "A linear equation can have **one solution**, **no solution**, or **infinitely many solutions**. Simplify both sides completely to see which:\n\n• Different coefficients of $x$ on the two sides → exactly one solution.\n• Same coefficient, different constants (like $4x + 1 = 4x + 7$) → no value works: **no solution**.\n• Same coefficient *and* same constant (both sides identical) → every value works: **infinitely many**.",
  gen(r, level, p) {
    const outcome = r.pick(["one", "none", "inf"]);
    let a = r.int(2, 6) * (level >= 3 ? r.sign() : 1), b = sgnInt(r, 1, 9), c = level >= 2 ? sgnInt(r, 1, 9) : 0;
    let L, Lt, k0 = a * b + c, d = a, e;
    if (outcome === "one") { d = a + r.nz(-4, 4); if (d === a) d = a + 1; e = sgnInt(r, 1, 20); }
    else if (outcome === "none") e = k0 + r.nz(-6, 6);
    else e = k0;
    if (level === 1) { Lt = `${lt(a, "x")}${tt(k0)}`; L = `(${a})*x+(${k0})`; }
    else { Lt = `${a}(x${tt(b)})${tt(c)}`; L = `(${a})*(x+(${b}))+(${c})`; }
    let Rt = `${lt(d, "x")}${tt(e)}`, R = `(${d})*x+(${e})`;
    if (level >= 4) { // right side also has a bracket: d x + e = m(x + n) + (d-m)x + (e - m n)
      const m = r.int(2, 4), n = sgnInt(r, 1, 6), rest = d - m, cons = e - m * n;
      Rt = `${m}(x${tt(n)})${tt(rest, "x")}${tt(cons)}`; R = `${m}*(x+(${n}))+(${rest})*x+(${cons})`;
    }
    const opts = ["Exactly one solution", "No solution", "Infinitely many solutions"];
    const correct = { one: opts[0], none: opts[1], inf: opts[2] }[outcome];
    const ch = choice(r, correct, opts, 3);
    return {
      q: `How many solutions does this equation have?\n\n$${Lt} = ${Rt}$`, ...ch,
      hints: [`Simplify each side: left $= ${lt(a, "x")}${tt(k0)}$, right $= ${lt(d, "x")}${tt(e)}$.`, `Compare the coefficients of $x$, then the constants.`],
      steps: [`$${lt(a, "x")}${tt(k0)} = ${lt(d, "x")}${tt(e)}$`, outcome === "one" ? `The x-coefficients differ (${a} and ${d}), so there is exactly one solution.` : outcome === "none" ? `Same x-coefficient but different constants (${k0} ≠ ${e}): no solution.` : `Both sides are identical: infinitely many solutions.`],
      data: { lhs: L, rhs: R, v: "x" },
    };
  },
};

/* ============================================================ inequalities */

const OPT = { "<": "<", ">": ">", "<=": "\\le", ">=": "\\ge" };
const FLIP = { "<": ">", ">": "<", "<=": ">=", ">=": "<=" };
const PHRASES = [
  ["at least", ">="], ["at most", "<="], ["more than", ">"], ["fewer than", "<"], ["no more than", "<="], ["a minimum of", ">="], ["less than", "<"], ["greater than", ">"],
];
function ineqAns(v, op, val) { val = frac(val); return { kind: "ineq", v, op, value: val.d === 1 ? val.n : { n: val.n, d: val.d }, display: `$${v} ${OPT[op]} ${T(val)}$` }; }

G["m.ineq"] = {
  lesson: lesson({
    write: "An **inequality** compares with $<$, $>$, $\\le$ (at most) or $\\ge$ (at least).\n\nOn a number line:\n• an **open circle** means the endpoint is *not* included ($<$ or $>$);\n• a **closed (filled) circle** means it *is* included ($\\le$ or $\\ge$);\n• shading to the right means greater, to the left means less.\n\nWords: \"at least\" is $\\ge$, \"at most\" / \"no more than\" is $\\le$, \"more than\" is $>$, \"fewer than\" is $<$.",
    solve1: "Solve a one-step inequality just like an equation: use the inverse operation on both sides.\n\n$x + 6 > 11 \\Rightarrow x > 5$, and $\\;4x \\le 28 \\Rightarrow x \\le 7$.\n\nThe answer is a whole set of numbers. Check by testing a number from your answer in the original inequality.",
    solve2: "Two-step inequalities are solved like two-step equations, with one extra rule:\n\n**When you multiply or divide both sides by a negative number, reverse the inequality sign.**\n\nWhy: $2 < 5$, but $-2 > -5$. Example: $-3x + 4 > 19 \\Rightarrow -3x > 15 \\Rightarrow x < -5$.",
    graph: "To graph the solution of an inequality, solve it first, then:\n\n• draw a circle at the boundary number: **open** for $<$ or $>$, **closed** for $\\le$ or $\\ge$;\n• shade **right** for \"greater than\" and **left** for \"less than\" (with the variable written on the left).\n\nRemember to flip the sign if you divide by a negative.",
    word: "For inequality word problems, look for limit words: *at least* ($\\ge$), *at most*, *no more than* ($\\le$), *more than* ($>$), *less than* ($<$).\n\nWrite the inequality, solve it like an equation (flipping the sign if you divide by a negative), then interpret: often only whole numbers make sense.",
    _: "Inequalities.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const op = r.pick(["<", ">", "<=", ">="]);
    const v = r.pick(["x", "y", "n", "t", "k"]);
    if (mode === "write") {
      if (level >= 3 && r.chance(0.5)) {
        const [ph, o] = r.pick(PHRASES);
        const val = r.int(2, 99);
        const ctx = r.pick([(w) => `To ride the coaster you must be ${w} ${val} inches tall. Let $${v}$ be a rider's height.`, (w) => `A bag can hold ${w} ${val} pounds. Let $${v}$ be the weight it holds.`, (w) => `The class needs ${w} ${val} signatures. Let $${v}$ be the number of signatures.`, (w) => `A number $${v}$ is ${w} ${val}.`]);
        const okCtx = ph === "fewer than" || ph === "less than" || ph === "more than" || ph === "greater than" ? (w) => `A number $${v}$ is ${w} ${val}.` : ctx;
        return {
          q: `${okCtx(ph)} Write an inequality for $${v}$.`, a: ineqAns(v, o, val),
          hints: [`What does "${ph}" mean: is ${val} itself allowed?`, `"${ph}" uses the symbol $${OPT[o]}$.`],
          steps: [`$${v} ${OPT[o]} ${val}$`], data: { mode, phrase: ph, val, v },
        };
      }
      const half = level >= 5;
      const val = half ? F(sgnInt(r, 1, 15), 2) : F(sgnInt(r, 0, byL(level, [5, 9, 12, 15])));
      const open = op === "<" || op === ">", dir = op === ">" || op === ">=" ? 1 : -1;
      const c = Math.round(fVal(val));
      return {
        q: `Write the inequality shown on the number line, using $${v}$.`, a: ineqAns(v, op, val),
        visual: { type: "numberline", min: c - 6, max: c + 6, step: half ? 0.5 : 1, labelEvery: half ? 2 : 1, points: [{ x: fVal(val), open }], ray: { from: fVal(val), dir, open } },
        hints: [`The circle is at $${T(val)}$ and it is ${open ? "open (not included)" : "closed (included)"}.`, `The shading goes to the ${dir > 0 ? "right (greater)" : "left (less)"}.`],
        steps: [`$${v} ${OPT[op]} ${T(val)}$`], data: { mode, val, op, v },
      };
    }
    if (mode === "word") {
      const t = level <= 1 ? 0 : level === 2 ? r.int(0, 1) : r.int(0, 2), who = nm(r);
      const big = byL(level, [1, 2, 3, 5, 8]);
      if (t === 0) { const a = level >= 4 ? cl(r.int(10, 50) / 2) : r.int(5, 8 + 3 * big), b = r.int(0, 20 * big), s = r.int(2, 6 + 2 * big); const c = cl(a * s + b); return { q: `${who} has ${cash(b)} and earns ${cash(a)} per hour babysitting. ${who} wants at least ${cash(c)}. Write and solve an inequality for the number of hours $h$.`, a: ineqAns("h", ">=", s), hints: [`Inequality: $${fmt(a)}h + ${b} \\ge ${fmt(c)}$.`, `Subtract ${b}, then divide by ${fmt(a)}.`], steps: [`$${fmt(a)}h + ${b} \\ge ${fmt(c)}$`, `$${fmt(a)}h \\ge ${fmt(cl(c - b))}$`, `$h \\ge ${s}$`], data: { mode, lhs: `${a}*h+${b}`, op: ">=", rhs: `${c}`, v: "h" } }; }
      if (t === 1) { const w0 = r.int(60, 100), k = level >= 4 ? cl(r.int(25, 90) / 2) : r.int(10, 10 + 6 * big), s = r.int(3, 6 + 3 * big); const W = cl(w0 + k * s); return { q: `An elevator can carry at most ${fmt(W)} kg. The operator weighs ${w0} kg and each box weighs ${fmt(k)} kg. Write and solve an inequality for the number of boxes $b$ that can be carried with the operator.`, a: ineqAns("b", "<=", s), hints: [`Inequality: $${fmt(k)}b + ${w0} \\le ${fmt(W)}$.`, `Subtract ${w0}, then divide by ${fmt(k)}.`], steps: [`$${fmt(k)}b + ${w0} \\le ${fmt(W)}$`, `$${fmt(k)}b \\le ${fmt(cl(W - w0))}$`, `$b \\le ${s}$`], data: { mode, lhs: `${k}*b+${w0}`, op: "<=", rhs: `${W}`, v: "b" } }; }
      const start = r.int(100, 100 + 50 * big), drop = level >= 5 ? cl(r.int(9, 31) / 2) : r.int(5, 15), s = r.int(3, 4 + 2 * big); const lim = cl(start - drop * s);
      return { q: `A tank holds ${start} liters and drains ${fmt(drop)} liters per minute. For how many minutes $m$ will it still hold more than ${fmt(lim)} liters? Write and solve an inequality.`, a: ineqAns("m", "<", s), hints: [`Inequality: $${start} - ${fmt(drop)}m > ${fmt(lim)}$.`, `Subtract ${start}, then divide by $-${fmt(drop)}$ and **reverse** the sign.`], steps: [`$${start} - ${fmt(drop)}m > ${fmt(lim)}$`, `$-${fmt(drop)}m > ${fmt(cl(lim - start))}$`, `$m < ${s}$`], data: { mode, lhs: `${start}-${drop}*m`, op: ">", rhs: `${lim}`, v: "m" } };
    }
    // solve1 / solve2 / graph
    let tex, lhs, rhs, sol, solOp = op, steps;
    if (mode === "solve1") {
      const f = r.int(0, 3);
      const S = level <= 3 ? F(r.int(byL(level, [1, -10, -15]), byL(level, [12, 20, 30]))) : level === 4 ? F(r.int(1, 99), 10) : null;
      if (f <= 1 || level === 4) {
        const a = level === 4 ? F(r.int(1, 99), 10) : F(r.int(1, byL(level, [10, 20, 25, 0, 30])));
        const s = S || F(sgnInt(r, 1, 30));
        const sh = (x) => (level === 4 ? fmt(fVal(x)) : T(x));
        if (f === 0 || f === 2) { const b = fAdd(s, a); tex = `${v} + ${sh(a)} ${OPT[op]} ${sh(b)}`; lhs = `${v}+${E(a)}`; rhs = E(b); steps = [`Subtract ${sh(a)} from both sides.`]; }
        else { const b = fSub(s, a); tex = `${v} - ${sh(a)} ${OPT[op]} ${sh(b)}`; lhs = `${v}-${E(a)}`; rhs = E(b); steps = [`Add ${sh(a)} to both sides.`]; }
        sol = s;
      } else if (f === 2) {
        const a = r.int(2, 9);
        if (level >= 5) { let b = r.int(1, 40); if (b % a === 0) b++; sol = F(b, a); tex = `${a}${v} ${OPT[op]} ${b}`; lhs = `${a}*${v}`; rhs = `${b}`; }
        else { sol = S; const b = a * S.n; tex = `${a}${v} ${OPT[op]} ${b}`; lhs = `${a}*${v}`; rhs = `${b}`; }
        steps = [`Divide both sides by ${a} (positive, so the sign stays).`];
      } else {
        const a = r.int(2, 9);
        const b = level >= 5 ? F(r.int(1, 9), r.int(2, 5)) : S;
        sol = fMul(b, F(a)); tex = `\\frac{${v}}{${a}} ${OPT[op]} ${T(b)}`; lhs = `${v}/${a}`; rhs = E(b);
        steps = [`Multiply both sides by ${a}.`];
      }
    } else {
      // two-step, possibly negative coefficient
      const s = level >= 5 ? F(sgnInt(r, 1, 12)) : F(sgnInt(r, 1, byL(level, [10, 12, 12, 15])));
      sol = s;
      if (level <= 3 || mode === "graph") {
        let a = r.int(2, 9); if (level >= 2 && r.chance(0.6)) a = -a;
        const b = sgnInt(r, 1, 20), c = a * s.n + b;
        tex = `${lt(a, v)}${tt(b)} ${OPT[op]} ${c}`; lhs = `(${a})*${v}+(${b})`; rhs = `${c}`;
        if (a < 0) solOp = FLIP[op];
        steps = [`$${lt(a, v)} ${OPT[op]} ${c - b}$`, a < 0 ? `Divide by ${a}: dividing by a negative **reverses** the sign.` : `Divide by ${a}.`];
      } else if (level === 4) {
        const a = r.int(2, 6) * r.sign(), q0 = sgnInt(r, 1, 9); sol = F(a * q0); const b = sgnInt(r, 1, 12), c = q0 + b;
        tex = `\\frac{${v}}{${a}}${tt(b)} ${OPT[op]} ${c}`; lhs = `${v}/(${a})+(${b})`; rhs = `${c}`;
        if (a < 0) solOp = FLIP[op];
        steps = [`$\\frac{${v}}{${a}} ${OPT[op]} ${q0}$`, a < 0 ? `Multiply by ${a} and **reverse** the sign.` : `Multiply by ${a}.`];
      } else {
        let a = r.int(2, 9), c = r.int(1, 9) * r.sign(); if (a === c) a++;
        const b = sgnInt(r, 1, 15), d = (a - c) * s.n + b;
        tex = `${lt(a, v)}${tt(b)} ${OPT[op]} ${lt(c, v)}${tt(d)}`; lhs = `(${a})*${v}+(${b})`; rhs = `(${c})*${v}+(${d})`;
        if (a - c < 0) solOp = FLIP[op];
        steps = [`Subtract $${lt(c, v)}$ from both sides: $${lt(a - c, v)}${tt(b)} ${OPT[op]} ${d}$`, `$${lt(a - c, v)} ${OPT[op]} ${d - b}$`];
      }
    }
    if (mode === "graph") {
      const open = solOp === "<" || solOp === ">", dir = solOp === ">" || solOp === ">=" ? 1 : -1;
      const desc = (o, d) => `${o ? "Open" : "Closed"} circle at $${T(sol)}$, shaded to the ${d > 0 ? "right" : "left"}`;
      const specs = [[open, dir], [!open, dir], [open, -dir], [!open, -dir]];
      const ch = choice(r, desc(open, dir), specs.slice(1).map(([o, d]) => desc(o, d)), 4);
      return {
        q: `Solve $${tex}$. Which graph shows the solution?`, ...ch,
        hints: [`Solve first: ${steps[0].replace(/\.$/, "")}.`, `The solution is $${v} ${OPT[solOp]} ${T(sol)}$. Is the endpoint included? Which way is ${solOp.includes(">") ? "greater" : "less"}?`],
        steps: steps.concat([`$${v} ${OPT[solOp]} ${T(sol)}$`, `${desc(open, dir)}.`]),
        visual: undefined,
        data: { mode, lhs, op, rhs, v, specs: ch.choices.map((c) => { const s = specs.find(([o, d]) => desc(o, d) === c); return { at: fVal(sol), open: s[0], dir: s[1] }; }) },
      };
    }
    return {
      q: `Solve: $${tex}$`, a: ineqAns(v, solOp, sol),
      hints: [steps[0], mode === "solve2" ? `If you divide or multiply by a negative number, reverse the inequality sign.` : `Do the same to both sides, just like an equation.`],
      steps: steps.concat([`$${v} ${OPT[solOp]} ${T(sol)}$`]),
      data: { mode, lhs, op, rhs, v },
    };
  },
};

/* ============================================================ proportional relationships */

function propK(r, level) {
  if (level === 1) return F(r.int(2, 9));
  if (level === 2) return F(r.int(2, 15));
  if (level === 3) return F(r.int(3, 39) * 25, 100); // 0.75, 1.25 ...
  const [n, d] = coprimePair(r, level === 4 ? 6 : 9, 1);
  return F(n, Math.max(d, 2));
}
const kShow = (k, level) => (level === 3 ? fmt(fVal(k)) : T(k));

G["m.proportional"] = {
  lesson: lesson({
    kTable: "Two quantities are **proportional** if $y = kx$ for a fixed number $k$, the **constant of proportionality** (also called the unit rate).\n\nIn a table, find $k$ by dividing: $k = \\dfrac{y}{x}$ for any row. If the relationship is proportional, every row gives the same value.\n\nExample: (2, 7) and (6, 21) both give $k = 3.5$.",
    kGraph: "The graph of a proportional relationship is a **straight line through the origin** $(0, 0)$.\n\nThe constant of proportionality is the $y$-value when $x = 1$, or $\\dfrac{y}{x}$ for any point on the line (other than the origin).\n\nPick a point where the line crosses grid corners exactly, and divide its $y$ by its $x$.",
    kEq: "A proportional relationship can be written as an **equation** $y = kx$.\n\n1. Find $k = \\frac{y}{x}$ from any pair.\n2. Write $y = kx$ with that number in place of $k$.\n\nCheck with another row: $y$ should equal $k$ times $x$.",
    isTable: "To test whether a set of pairs is **proportional**, compute $\\dfrac{y}{x}$ for every pair. If all the ratios are equal, it is proportional.\n\nA relationship like $y = 2x + 1$ is *not* proportional even though it is a straight line, because it does not pass through $(0, 0)$ and the ratios $\\frac{y}{x}$ change.",
    word: "Proportion problems keep a ratio the same. Find the **unit rate** first (the amount for one), then multiply.\n\nOr set up equal ratios: $\\dfrac{a}{b} = \\dfrac{c}{x}$ and cross-multiply.\n\nExample: 4 bottles cost \\$6, so 1 bottle costs \\$1.50 and 10 bottles cost \\$15.",
    _: "Proportional relationships.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "kTable" || mode === "kEq") {
      const k = propK(r, level);
      const xs = distinctInts(r, 4, 1, byL(level, [10, 10, 12, 6, 6])).sort((a, b) => a - b).map((x) => x * (level === 3 ? 4 : k.d));
      const rows = xs.map((x) => [x, fVal(fMul(F(x), k))]);
      const vis = { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [fmt(x), fmt(y)]) };
      if (mode === "kEq") {
        return {
          q: `The table shows a proportional relationship. Write an equation for $y$ in terms of $x$.`,
          a: { kind: "eq", value: `y=${fStr(k)}*x`, vars: ["x", "y"], display: `$y = ${kShow(k, level)}x$` }, visual: vis,
          hints: [`Find $k = \\frac{y}{x}$ using any row, e.g. $\\frac{${fmt(rows[0][1])}}{${rows[0][0]}}$.`, `$k = ${kShow(k, level)}$. The equation has the form $y = kx$.`],
          steps: [`$k = \\dfrac{${fmt(rows[0][1])}}{${rows[0][0]}} = ${kShow(k, level)}$`, `$y = ${kShow(k, level)}x$`],
          data: { mode, rows }, keypad: "expr",
        };
      }
      return {
        q: `The table shows a proportional relationship between $x$ and $y$. What is the constant of proportionality?`,
        a: level === 3 ? N(fVal(k)) : Q(k), visual: vis,
        hints: [`Divide $y$ by $x$ in any row.`, `$\\frac{${fmt(rows[0][1])}}{${rows[0][0]}} = ${kShow(k, level)}$. Check another row.`],
        steps: [`$k = \\dfrac{y}{x} = \\dfrac{${fmt(rows[1][1])}}{${rows[1][0]}} = ${kShow(k, level)}$`], data: { mode, rows },
      };
    }
    if (mode === "kGraph") {
      const k = level === 3 ? F(r.int(1, 7), 2) : propK(r, Math.min(level, 4));
      const x1 = k.d, x2 = 2 * k.d;
      const pts = [[x1, k.n], [x2, 2 * k.n]];
      const top = Math.max(2 * k.n, 4) + 1, right = Math.max(x2, 4) + 1;
      return {
        q: `The graph shows a proportional relationship. What is the constant of proportionality $k$ in $y = kx$?`,
        a: Q(k),
        visual: { type: "plane", xmin: -1, xmax: right, ymin: -1, ymax: top, lines: [{ m: fVal(k), b: 0 }], points: pts.map(([x, y]) => ({ x, y, label: `(${x}, ${y})` })) },
        hints: [`Use a point on the line, such as $(${x1}, ${k.n})$.`, `$k = \\frac{y}{x} = \\frac{${k.n}}{${x1}}$.`],
        steps: [`$k = \\dfrac{${k.n}}{${x1}} = ${T(k)}$`], data: { mode, pts },
      };
    }
    if (mode === "isTable") {
      const mkSet = (prop) => {
        const k = F(r.int(2, byL(level, [5, 8, 9, 12, 12])), level >= 4 ? r.pick([1, 2]) : 1);
        const xs = distinctInts(r, 3, 1, 8).sort((a, b) => a - b).map((x) => x * k.d);
        let ys = xs.map((x) => fVal(fMul(F(x), k)));
        if (!prop) { const b = r.nz(-3, 4); if (r.chance(0.5)) ys = ys.map((y) => y + b); else ys[r.int(1, 2)] += r.nz(-2, 2); }
        return xs.map((x, i) => [x, ys[i]]);
      };
      const good = mkSet(true);
      const bad = [mkSet(false), mkSet(false), mkSet(false)].filter((s) => { const q0 = s[0][1] / s[0][0]; return s.some(([x, y]) => Math.abs(y / x - q0) > 1e-9); });
      const fmtSet = (s) => `$${s.map(([x, y]) => `(${fmt(x)}, ${fmt(y)})`).join(",\\; ")}$`;
      const ch = choice(r, fmtSet(good), bad.map(fmtSet), 4);
      const all = [good].concat(bad);
      return {
        q: `Which set of $(x, y)$ pairs shows a **proportional** relationship?`, ...ch,
        hints: [`For each set compute $\\frac{y}{x}$ for every pair.`, `In a proportional set all the ratios are equal.`],
        steps: [`${fmtSet(good)}: every ratio $\\frac{y}{x}$ equals ${fmt(good[0][1] / good[0][0])}.`, `The other sets have ratios that change.`],
        data: { mode, sets: ch.choices.map((c) => all.find((s) => fmtSet(s) === c)) },
      };
    }
    // word
    const money = r.chance(0.5);
    const a = r.int(2, byL(level, [5, 8, 10, 12, 16]));
    const unitC = money ? byL(level, [r.int(1, 9) * 100, r.int(2, 30) * 25, r.int(51, 499), r.int(101, 999), r.int(101, 2499)]) : r.int(2, byL(level, [6, 9, 12, 15, 20]));
    const b = unitC * a;
    let c = r.int(2, byL(level, [10, 15, 20, 30, 50])); if (c === a) c++;
    const ans = unitC * c;
    if (money) {
      const [one, many] = r.pick(ITEMS);
      return {
        q: `${a} ${many} cost ${cashC(b)}. At the same rate, how much do ${c} ${many} cost?`, a: M(ans / 100),
        hints: [`Find the cost of one ${one}: ${cashC(b)} ÷ ${a}.`, `One costs ${cashC(unitC)}. Multiply by ${c}.`],
        steps: [`Unit price: ${cashC(b)} ÷ ${a} = ${cashC(unitC)}.`, `${c} × ${cashC(unitC)} = ${cashC(ans)}.`], data: { mode, a, b: b / 100, c, money },
      };
    }
    const ctx = r.pick([["cups of flour", "muffins", (x, y) => `A recipe uses ${y} cups of flour for ${x} batches of muffins. How many cups are needed for ${c} batches?`],
      ["km", "liters", (x, y) => `A car travels ${y} km on ${x} liters of fuel. How far can it travel on ${c} liters?`],
      ["laps", "minutes", (x, y) => `A swimmer swims ${y} laps in ${x} minutes. At that pace, how many laps in ${c} minutes?`]]);
    return {
      q: ctx[2](a, b), a: N(ans),
      hints: [`Find the amount for 1: $${b} \\div ${a} = ${unitC}$.`, `Multiply by ${c}.`],
      steps: [`Unit rate: $${b} \\div ${a} = ${unitC}$.`, `$${unitC} \\times ${c} = ${ans}$`], data: { mode, a, b, c, money },
    };
  },
};

G["m.scale"] = {
  lesson: "A **scale drawing** shows a real object smaller (or larger) by a fixed ratio called the **scale**, such as $1 \\text{ cm} : 5 \\text{ m}$.\n\n• Drawing → actual: multiply by how much each drawing unit represents.\n• Actual → drawing: divide.\n• If the scale is like $2 \\text{ cm} : 15 \\text{ km}$, first find what 1 cm represents ($7.5$ km).\n\nAreas scale by the *square* of the factor: each side is scaled, so find the actual lengths first, then the area.",
  gen(r, level, p) {
    const unit = r.pick([["cm", "m"], ["cm", "km"], ["in", "ft"]]);
    const place = r.pick(["a park", "a garden", "a school", "a city block", "a farm", "an island"]);
    if (level >= 5) {
      const s = r.int(2, 10), w = r.int(2, 9), h = r.int(2, 9);
      const area = w * s * h * s;
      return {
        q: `On a map of ${place}, the scale is $1 \\text{ ${unit[0]}} : ${s} \\text{ ${unit[1]}}$. A rectangular field is ${w} ${unit[0]} by ${h} ${unit[0]} on the map. What is the actual area of the field in square ${unit[1]}?`,
        a: N(area), unit: `${unit[1]}²`,
        hints: [`Find the actual side lengths first: ${w} × ${s} and ${h} × ${s}.`, `Actual sides: ${w * s} ${unit[1]} and ${h * s} ${unit[1]}. Multiply them.`],
        steps: [`Actual: ${w * s} ${unit[1]} by ${h * s} ${unit[1]}.`, `Area $= ${w * s} \\times ${h * s} = ${area}$ square ${unit[1]}.`],
        data: { u: 1, s, w, h, ask: "area" },
      };
    }
    const u = level === 4 ? r.pick([2, 4, 5]) : 1;
    const s = r.int(2, byL(level, [10, 20, 25, 30]));
    const d = level === 1 ? r.int(2, 12) : level === 4 ? u * r.int(2, 9) + (r.chance(0.5) ? u / 2 : 0) : cl(r.int(3, 25) / 2);
    const actual = cl(d / u * s);
    const ask = level === 3 ? "drawing" : "actual";
    const sc = `${u} \\text{ ${unit[0]}} : ${s} \\text{ ${unit[1]}}`;
    if (ask === "drawing") {
      return {
        q: `A scale drawing of ${place} uses the scale $${sc}$. A path is actually ${fmt(actual)} ${unit[1]} long. How long is it on the drawing, in ${unit[0]}?`,
        a: N(d), unit: unit[0],
        hints: [`Each ${unit[0]} on the drawing stands for ${s} ${unit[1]}.`, `Divide: $${fmt(actual)} \\div ${s}$.`],
        steps: [`$${fmt(actual)} \\div ${s} = ${fmt(d)}$ ${unit[0]}`], data: { u, s, actual, ask },
      };
    }
    return {
      q: `A scale drawing of ${place} uses the scale $${sc}$. A wall measures ${fmt(d)} ${unit[0]} on the drawing. How long is the actual wall, in ${unit[1]}?`,
      a: N(actual), unit: unit[1],
      hints: [u > 1 ? `First find what 1 ${unit[0]} stands for: $${s} \\div ${u} = ${fmt(s / u)}$ ${unit[1]}.` : `Each ${unit[0]} on the drawing stands for ${s} ${unit[1]}.`, `Multiply ${fmt(d)} by ${fmt(s / u)}.`],
      steps: [`$${fmt(d)} \\times ${fmt(s / u)} = ${fmt(actual)}$ ${unit[1]}`], data: { u, s, d, ask },
    };
  },
};

/* ============================================================ slope & lines */

function slopeByLevel(r, level) {
  if (level === 1) return F(r.int(1, 5));
  if (level === 2) return F(r.nz(-6, 6));
  if (level === 3) { const [n, d] = coprimePair(r, 5, 1); return F(n, Math.max(2, d)); }
  if (level === 4) { const [n, d] = coprimePair(r, 7, 1); return F(n * r.sign(), Math.max(2, d)); }
  return r.chance(0.15) ? F(0) : (() => { const [n, d] = coprimePair(r, 9, 1); return F(n * r.sign(), d); })();
}
const pt = (P) => `(${fmt(P[0])}, ${fmt(P[1])})`;
const eqAns = (m, b) => ({ kind: "eq", value: `y=${linStr([[m, "x"], [b, ""]])}`, vars: ["x", "y"], display: `$y = ${linT([[m, "x"], [b, ""]])}$` });

G["m.slope"] = {
  lesson: lesson({
    points: "The **slope** of a line measures its steepness: $m = \\dfrac{\\text{rise}}{\\text{run}} = \\dfrac{y_2 - y_1}{x_2 - x_1}$.\n\n• Positive slope: the line goes up to the right. Negative: down to the right.\n• Horizontal lines have slope 0.\n\nSubtract in the same order on top and bottom. Example: $(1, 2)$ and $(4, 11)$: $m = \\frac{11 - 2}{4 - 1} = 3$.",
    table: "For a linear table, the slope is the **change in y divided by the change in x** between any two rows: $m = \\dfrac{\\Delta y}{\\Delta x}$.\n\nIf $x$ goes up by 2 each row and $y$ goes up by 6, the slope is $\\frac{6}{2} = 3$. If $y$ goes down, the slope is negative.",
    graph: "To read a slope from a graph, pick two points where the line crosses grid corners exactly. Count the **rise** (up is positive, down is negative) and the **run** (to the right) from one to the other.\n\n$m = \\dfrac{\\text{rise}}{\\text{run}}$. Simplify the fraction.",
    _: "Slope.",
  }),
  gen(r, level, p) {
    const m = slopeByLevel(r, level);
    const mode = p.mode;
    const k = r.int(1, level >= 4 ? 2 : 3);
    const x1 = level <= 1 ? r.int(0, 5) : sgnInt(r, 0, 6), y1 = level <= 1 ? r.int(0, 5) : sgnInt(r, 0, 6);
    const dx = m.d * k * (level >= 4 && r.chance(0.3) ? -1 : 1), dy = m.n * k * Math.sign(dx);
    const P1 = [x1, y1], P2 = [x1 + dx, y1 + dy];
    const hints = [`Slope $= \\dfrac{\\text{change in } y}{\\text{change in } x}$.`, `Change in y: ${dy}; change in x: ${dx}.`];
    const steps = [`$m = \\dfrac{${fmt(P2[1])} - ${paren(P1[1])}}{${fmt(P2[0])} - ${paren(P1[0])}} = \\dfrac{${dy}}{${dx}} = ${T(m)}$`];
    if (mode === "points") return { q: `Find the slope of the line through $${pt(P1)}$ and $${pt(P2)}$.`, a: Q(m), hints, steps, data: { mode, pts: [P1, P2] } };
    if (mode === "table") {
      const b = sgnInt(r, 0, 10), step = m.d * (level >= 3 ? 1 : r.int(1, 2));
      const x0 = sgnInt(r, 0, 4);
      const rows = [0, 1, 2, 3].map((i) => [x0 + i * step, fVal(fAdd(fMul(m, F(x0 + i * step)), F(b)))]);
      return {
        q: `The table shows a linear function. What is its slope?`, a: Q(m),
        visual: { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [fmt(x), fmt(y)]) },
        hints: [`Compare two rows: how much do $x$ and $y$ change?`, `Each row, $x$ changes by ${step} and $y$ changes by ${fmt(rows[1][1] - rows[0][1])}.`],
        steps: [`$m = \\dfrac{${fmt(rows[1][1] - rows[0][1])}}{${step}} = ${T(m)}$`], data: { mode, rows },
      };
    }
    // graph
    const b = sgnInt(r, 0, 4);
    const A = [-m.d, b - m.n], B = [m.d, b + m.n];
    const lim = Math.max(6, Math.abs(A[1]), Math.abs(B[1]), Math.abs(A[0])) + 1;
    return {
      q: `What is the slope of the line shown?`, a: Q(m),
      visual: { type: "plane", xmin: -lim, xmax: lim, ymin: -lim, ymax: lim, lines: [{ m: fVal(m), b }], points: [{ x: A[0], y: A[1] }, { x: B[0], y: B[1] }] },
      hints: [`Use the two marked points $${pt(A)}$ and $${pt(B)}$.`, `Rise: ${B[1] - A[1]}; run: ${B[0] - A[0]}.`],
      steps: [`$m = \\dfrac{${B[1] - A[1]}}{${B[0] - A[0]}} = ${T(m)}$`], data: { mode, pts: [A, B] },
    };
  },
};

G["m.lineEq"] = {
  lesson: lesson({
    intercept: "The **y-intercept** is where a line crosses the y-axis, the value of $y$ when $x = 0$. In $y = mx + b$ it is $b$.\n\nFrom a table: step back to $x = 0$ using the slope. From two points: find the slope $m$, then solve $y_1 = m x_1 + b$ for $b$.\n\nIf the equation is in another form (like $3x + y = 7$), rearrange to $y = \\ldots$ first.",
    si: "**Slope-intercept form** is $y = mx + b$, where $m$ is the slope and $b$ is the y-intercept.\n\nGiven the slope and one point $(x_1, y_1)$: substitute into $y_1 = m x_1 + b$ and solve for $b$. Then write $y = mx + b$.\n\nExample: slope 2 through $(3, 1)$: $1 = 6 + b$, so $b = -5$ and $y = 2x - 5$.",
    points: "To write the equation of a line through two points:\n\n1. Slope: $m = \\dfrac{y_2 - y_1}{x_2 - x_1}$.\n2. Intercept: substitute either point into $y = mx + b$ and solve for $b$.\n3. Write $y = mx + b$, then check with the other point.",
    table: "A linear table gives you everything for $y = mx + b$:\n\n• slope $m$ = change in $y$ ÷ change in $x$;\n• intercept $b$ = the $y$-value at $x = 0$ (work backwards with the slope if $x = 0$ is not shown).\n\nCheck your equation with a row of the table.",
    graph: "To write the equation of a graphed line, read the **y-intercept** where it crosses the y-axis and the **slope** from rise over run between two grid points.\n\nThen write $y = mx + b$.",
    _: "Linear equations.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const m = mode === "graph" ? (level <= 2 ? F(r.nz(-3, 3)) : F(r.nz(-3, 3), 2)) : slopeByLevel(r, Math.min(level, 4));
    const b = mode === "graph" ? F(sgnInt(r, 0, 5)) : level >= 5 ? F(sgnInt(r, 1, 15), r.pick([1, 2, 3])) : F(sgnInt(r, 0, 12));
    const yAt = (x) => fVal(fAdd(fMul(m, F(x)), b));
    const step = m.d;
    let x1 = step * sgnInt(r, 1, 3); let x2 = x1 + step * r.int(1, 3);
    if (b.d !== 1) { x1 = 1; x2 = 1 + m.d * 3; }
    const P1 = [x1, yAt(x1)], P2 = [x2, yAt(x2)];
    if (mode === "intercept") {
      if (level <= 2) {
        const form = level === 1 ? `y = ${T(b)}${tt(m, "x")}` : `${lt(fNeg(m), "x")} + y = ${T(b)}`;
        return {
          q: `What is the y-intercept of the line $${form}$?`, a: Q(b),
          hints: [level === 1 ? `The y-intercept is the constant term (the value of $y$ when $x = 0$).` : `Rearrange to $y = mx + b$: add $${lt(m, "x")}$ to both sides.`, `Set $x = 0$ and find $y$.`],
          steps: [`When $x = 0$: $y = ${T(b)}$.`], data: { mode, pts: [P1, P2] },
        };
      }
      if (level <= 3) {
        const rows = [1, 2, 3, 4].map((i) => [i * step, yAt(i * step)]);
        return {
          q: `The table shows a linear function. What is its y-intercept?`, a: Q(b),
          visual: { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [fmt(x), fmt(y)]) },
          hints: [`Find the slope: $y$ changes by ${fmt(rows[1][1] - rows[0][1])} when $x$ changes by ${step}.`, `Work backwards from $x = ${step}$ to $x = 0$.`],
          steps: [`Slope $${T(m)}$.`, `$b = ${fmt(rows[0][1])} - ${T(m)} \\cdot ${step} = ${T(b)}$`], data: { mode, pts: [rows[0], rows[1]] },
        };
      }
      return {
        q: `A line passes through $${pt(P1)}$ and $${pt(P2)}$. What is its y-intercept?`, a: Q(b),
        hints: [`Slope: $\\dfrac{${fmt(P2[1])} - ${paren(P1[1])}}{${P2[0]} - ${paren(P1[0])}} = ${T(m)}$.`, `Substitute $${pt(P1)}$ into $y = ${T(m)}x + b$ and solve for $b$.`],
        steps: [`$m = ${T(m)}$`, `$${fmt(P1[1])} = ${T(m)} \\cdot ${paren(P1[0])} + b \\Rightarrow b = ${T(b)}$`], data: { mode, pts: [P1, P2] },
      };
    }
    if (mode === "si") {
      return {
        q: `Write the equation, in slope-intercept form, of the line with slope $${T(m)}$ through $${pt(P1)}$.`, a: eqAns(m, b),
        hints: [`Substitute into $y = mx + b$: $${fmt(P1[1])} = ${T(m)} \\cdot ${paren(P1[0])} + b$.`, `Solve for $b$, then write $y = ${T(m)}x + b$.`],
        steps: [`$b = ${fmt(P1[1])} - ${T(m)} \\cdot ${paren(P1[0])} = ${T(b)}$`, `$y = ${linT([[m, "x"], [b, ""]])}$`], data: { mode, m, pt: P1 }, keypad: "expr",
      };
    }
    if (mode === "points") {
      return {
        q: `Write the equation of the line through $${pt(P1)}$ and $${pt(P2)}$ in the form $y = mx + b$.`, a: eqAns(m, b),
        hints: [`Slope: $m = \\dfrac{${fmt(P2[1])} - ${paren(P1[1])}}{${P2[0]} - ${paren(P1[0])}}$.`, `$m = ${T(m)}$. Substitute a point to find $b$.`],
        steps: [`$m = ${T(m)}$`, `$b = ${fmt(P1[1])} - ${T(m)} \\cdot ${paren(P1[0])} = ${T(b)}$`, `$y = ${linT([[m, "x"], [b, ""]])}$`], data: { mode, pts: [P1, P2] }, keypad: "expr",
      };
    }
    if (mode === "table") {
      const x0 = level >= 3 ? step : 0;
      const rows = [0, 1, 2, 3].map((i) => [x0 + i * step, yAt(x0 + i * step)]);
      return {
        q: `Write an equation in the form $y = mx + b$ for the linear function in the table.`, a: eqAns(m, b),
        visual: { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [fmt(x), fmt(y)]) },
        hints: [`Slope: change in $y$ ÷ change in $x$ $= \\frac{${fmt(rows[1][1] - rows[0][1])}}{${step}}$.`, x0 === 0 ? `The row with $x = 0$ gives $b$.` : `Work back to $x = 0$ to find $b$.`],
        steps: [`$m = ${T(m)}$, $b = ${T(b)}$`, `$y = ${linT([[m, "x"], [b, ""]])}$`], data: { mode, rows }, keypad: "expr",
      };
    }
    // graph
    const A = [0, b.n], B = [m.d, b.n + m.n];
    return {
      q: `Write the equation of the line shown in the form $y = mx + b$.`, a: eqAns(m, b),
      visual: { type: "plane", xmin: -7, xmax: 7, ymin: -9, ymax: 9, lines: [{ m: fVal(m), b: b.n }], points: [{ x: A[0], y: A[1] }, { x: B[0], y: B[1] }] },
      hints: [`The line crosses the y-axis at $${pt(A)}$, so $b = ${b.n}$.`, `From $${pt(A)}$ to $${pt(B)}$ the rise is ${m.n} and the run is ${m.d}.`],
      steps: [`$b = ${b.n}$, $m = ${T(m)}$`, `$y = ${linT([[m, "x"], [b, ""]])}$`], data: { mode, pts: [A, B] }, keypad: "expr",
    };
  },
};

/* ============================================================ functions */

const LIN_EQ = [
  (r) => { const a = r.nz(-6, 6), b = sgnInt(r, 0, 9); return { tex: `y = ${linT([[a, "x"], [b, ""]])}`, expr: `${a}*x+(${b})`, lin: true }; },
  (r) => { const a = r.int(2, 5), b = r.int(1, 9); return { tex: `y = \\frac{x}{${a}} + ${b}`, expr: `x/${a}+${b}`, lin: true }; },
  (r) => { const c = sgnInt(r, 1, 9); return { tex: `y = ${c}`, expr: `${c}+0*x`, lin: true }; },
  (r) => { const a = r.int(1, 5), b = r.int(1, 5), c = a * b * r.int(1, 3); return { tex: `${a}x + ${b}y = ${c}`, expr: `(${c}-${a}*x)/${b}`, lin: true }; },
];
const NONLIN_EQ = [
  (r) => { const b = sgnInt(r, 0, 9); return { tex: `y = x^{2}${tt(b)}`, expr: `x^2+(${b})`, lin: false }; },
  (r) => { const a = r.int(1, 12); return { tex: `y = \\frac{${a}}{x}`, expr: `${a}/x`, lin: false }; },
  (r) => ({ tex: `y = x^{3}`, expr: `x^3`, lin: false }),
  (r) => { const a = r.int(2, 3); return { tex: `y = ${a}^{x}`, expr: `${a}^x`, lin: false }; },
  (r) => { const a = r.int(1, 4); return { tex: `y = x(x + ${a})`, expr: `x*(x+${a})`, lin: false }; },
];

G["m.functions"] = {
  lesson: lesson({
    table: "A **function** is a rule that gives exactly one output for each input. Writing $f(x) = 3x - 2$ means \"to get the output, multiply the input by 3 and subtract 2\".\n\n$f(4)$ means the output when the input is 4: $f(4) = 3(4) - 2 = 10$.\n\nTo find the input for a given output, set the rule equal to the output and solve.",
    isFunc: "A relation is a **function** if every input ($x$) has **exactly one** output ($y$).\n\n• If the same $x$ appears with two different $y$-values, it is *not* a function.\n• Different inputs sharing the same output is fine: $(1, 5)$ and $(2, 5)$ can both be in a function.\n\nFor an equation, ask: can one $x$ give two $y$'s? $x = y^2$ fails, since $x = 4$ gives $y = 2$ and $y = -2$.",
    compare: "Functions can be shown as tables, graphs or equations. To **compare** them, find the same feature for each:\n\n• **rate of change** (slope): change in $y$ ÷ change in $x$;\n• **initial value** (y-intercept): the output when $x = 0$.\n\nFor an equation $y = mx + b$, read $m$ and $b$ directly.",
    linear: "A **linear function** has a constant rate of change; its graph is a straight line and its equation can be written $y = mx + b$.\n\nIn a table with evenly spaced $x$-values, a linear function has equal differences in $y$.\n\nEquations with $x^2$, $x^3$, $x$ in a denominator, or $x$ as an exponent are **nonlinear**.",
    _: "Functions.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "table") {
      let tex, expr;
      if (level <= 2) { const a = level === 1 ? r.int(2, 9) : r.nz(-9, 9), b = level === 1 ? r.int(0, 12) : sgnInt(r, 0, 12); tex = linT([[a, "x"], [b, ""]]); expr = `(${a})*x+(${b})`; }
      else if (level <= 4) { const a = level === 4 ? F(r.nz(-5, 5), r.pick([2, 3])) : F(r.nz(-9, 9)), b = sgnInt(r, 0, 12); tex = linT([[a, "x"], [b, ""]]); expr = `${E(a)}*x+(${b})`; }
      else { const c = sgnInt(r, 0, 15), k = r.pick([1, 2, 3, -1, -2]); tex = `${k === 1 ? "" : k === -1 ? "-" : k}x^{2}${tt(c)}`; expr = `(${k})*x^2+(${c})`; }
      const den = level === 4 ? (/\/(\d)\)/.exec(expr) || [0, 1])[1] * 1 : 1;
      const x = den * sgnInt(r, 0, byL(level, [9, 9, 9, 4, 9]));
      const y = evalPlain(expr, { x });
      const askX = level === 3;
      if (askX) {
        return {
          q: `For $f(x) = ${tex}$, find the input $x$ that gives $f(x) = ${fmt(y)}$.`, a: N(x), prompt: "x =",
          hints: [`Set up the equation $${tex} = ${fmt(y)}$.`, `Solve it with inverse operations.`],
          steps: [`$${tex} = ${fmt(y)}$`, `$x = ${x}$`], data: { mode, expr, y, ask: "x" },
        };
      }
      return {
        q: level >= 3 ? `If $f(x) = ${tex}$, what is $f(${x})$?` : `The rule is $y = ${tex}$. What is $y$ when $x = ${x}$?`, a: N(y),
        hints: [`Replace $x$ with $${paren(x)}$.`, `Then follow the order of operations.`],
        steps: [`$${tex.replace(/x/g, `(${x})`)} = ${fmt(y)}$`], data: { mode, expr, x },
      };
    }
    if (mode === "isFunc") {
      const isF = r.chance(0.5);
      const opts = ["Yes: each input has exactly one output", "No: an input has more than one output", "No: two inputs share the same output"];
      if (level >= 5 && r.chance(0.5)) {
        const pool = [["y = x^{2}", true], ["x = y^{2}", false], ["y = |x|", true], ["x = |y|", false], ["y = 3x - 1", true], ["x = 4", false], ["y = -2", true], ["x^{2} + y^{2} = 25", false]];
        const [tex, f] = r.pick(pool.filter(([, f]) => f === isF));
        const ch = choice(r, f ? opts[0] : opts[1], opts, 3);
        return {
          q: `Is $${tex}$ a function of $x$ (does each $x$ give exactly one $y$)?`, ...ch,
          hints: [`Try a value of $x$ and see how many $y$-values work.`, `If some $x$ gives two different $y$-values, it is not a function.`],
          steps: [f ? `Each $x$ gives one $y$, so it is a function.` : `Some $x$ gives two (or more) $y$-values, so it is not a function.`],
          data: { mode, eq: tex, isF: f },
        };
      }
      const n = byL(level, [4, 4, 5, 6, 7]);
      const xs = distinctInts(r, n, -9, 9);
      const pairs = xs.map((x) => [x, r.int(-9, 9)]);
      if (level >= 2) pairs[1][1] = pairs[0][1]; // shared output (distractor)
      if (!isF) { const i = r.int(0, n - 1); let y2 = r.int(-9, 9); if (y2 === pairs[i][1]) y2 += 1; pairs.push([pairs[i][0], y2]); }
      r.shuffle(pairs);
      const ch = choice(r, isF ? opts[0] : opts[1], opts, 3);
      const asTable = level >= 3 && r.chance(0.5);
      return {
        q: asTable ? `Does the table represent $y$ as a function of $x$?` : `Is this relation a function? $\\{${pairs.map(([x, y]) => `(${x}, ${y})`).join(",\\; ")}\\}$`, ...ch,
        visual: asTable ? { type: "table", head: ["$x$", "$y$"], rows: pairs.map(([x, y]) => [x, y]) } : undefined,
        hints: [`Look for an $x$-value that appears more than once.`, `Repeated outputs are allowed; repeated inputs with different outputs are not.`],
        steps: [isF ? `No $x$-value repeats with a different $y$, so it is a function.` : `An $x$-value appears with two different $y$-values, so it is not a function.`],
        data: { mode, pairs },
      };
    }
    if (mode === "compare") {
      const ask = r.pick(["rate", "initial"]);
      const mA = F(r.nz(-6, 6)), bA = F(sgnInt(r, 0, 10));
      let mB = F(r.nz(-6, 6)), bB = F(sgnInt(r, 0, 10));
      const allowEq = level >= 4 && r.chance(0.2);
      if (ask === "rate") { if (allowEq) mB = mA; else while (fCmp(mA, mB) === 0) mB = F(r.nz(-7, 7)); }
      else { if (allowEq) bB = bA; else while (fCmp(bA, bB) === 0) bB = F(sgnInt(r, 0, 11)); }
      const x0 = level >= 3 ? r.int(1, 3) : 0;
      const rows = [0, 1, 2, 3].map((i) => [x0 + i, fVal(fAdd(fMul(mA, F(x0 + i)), bA))]);
      const cA = ask === "rate" ? mA : bA, cB = ask === "rate" ? mB : bB;
      const ans = fCmp(cA, cB) > 0 ? "Function A" : fCmp(cA, cB) < 0 ? "Function B" : "They are equal";
      const ch = choice(r, ans, ["Function A", "Function B", "They are equal"], 3);
      return {
        q: `Function A is shown in the table. Function B is $y = ${linT([[mB, "x"], [bB, ""]])}$. Which function has the greater ${ask === "rate" ? "rate of change" : "initial value (y-intercept)"}?`, ...ch,
        visual: { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [x, fmt(y)]) },
        hints: [ask === "rate" ? `Function A's rate: change in $y$ per 1 step in $x$ = ${fmt(rows[1][1] - rows[0][1])}.` : x0 === 0 ? `Function A's initial value is the $y$ when $x = 0$: ${fmt(rows[0][1])}.` : `Work back to $x = 0$ in the table using the rate ${fmt(rows[1][1] - rows[0][1])}.`, `Function B: rate $${T(mB)}$, initial value $${T(bB)}$.`],
        steps: [`A: ${ask === "rate" ? "rate" : "initial value"} $${T(cA)}$. B: $${T(cB)}$.`, `${ans}.`],
        data: { mode, ask, rows, mB, bB },
      };
    }
    // linear
    const lin = r.chance(0.5);
    const asTable = level >= 3 && r.chance(0.5);
    const e = lin ? r.pick(level >= 4 ? LIN_EQ : LIN_EQ.slice(0, 2))(r) : r.pick(level >= 4 ? NONLIN_EQ : NONLIN_EQ.slice(0, 3))(r);
    const opts = ["Linear", "Nonlinear", "Not a function"];
    const ch = choice(r, lin ? "Linear" : "Nonlinear", opts, 3);
    if (asTable) {
      const xs = [1, 2, 3, 4];
      const rows = xs.map((x) => [x, evalPlain(e.expr, { x })]);
      return {
        q: `Is the function in the table linear or nonlinear?`, ...ch,
        visual: { type: "table", head: ["$x$", "$y$"], rows: rows.map(([x, y]) => [x, fmt(y, 4)]) },
        hints: [`The $x$-values go up by 1 each time. Find how much $y$ changes each time.`, `Differences: ${rows.slice(1).map(([, y], i) => fmt(y - rows[i][1], 4)).join(", ")}.`],
        steps: [lin ? `The differences are all equal, so it is linear.` : `The differences change, so it is nonlinear.`], data: { mode, expr: e.expr, rows },
      };
    }
    return {
      q: `Is the function $${e.tex}$ linear or nonlinear?`, ...ch,
      hints: [`Can it be written as $y = mx + b$?`, `Powers of $x$ other than 1, $x$ in a denominator, or $x$ as an exponent make a function nonlinear.`],
      steps: [lin ? `It can be written as $y = mx + b$, so it is linear.` : `It cannot be written as $y = mx + b$, so it is nonlinear.`], data: { mode, expr: e.expr },
    };
  },
};

/* ============================================================ systems */

const stdT = ([a, b, c]) => `${linT([[a, "x"], [b, "y"]])} = ${c}`;

G["m.systems"] = {
  lesson: lesson({
    sub: "A **system of equations** is two equations that must both be true. Its solution is the point $(x, y)$ where the lines cross.\n\n**Substitution:** if one equation already says $y = \\ldots$ (or $x = \\ldots$), replace that variable in the other equation. Solve the one-variable equation, then substitute back to find the other variable.\n\nAlways check the pair in *both* original equations.",
    elim: "**Elimination:** add or subtract the equations so one variable disappears.\n\n• If the $y$-coefficients are opposites ($+3y$ and $-3y$), add the equations.\n• If they are equal, subtract.\n• Otherwise multiply one or both equations first so the coefficients match.\n\nSolve for the remaining variable, then substitute back.",
    graph: "The solution of a system is the point where the two graphs **intersect**. Read its coordinates from the grid.\n\nCheck it in both equations: the point must make both true.",
    count: "A system of two linear equations has:\n\n• **one solution** if the lines have different slopes (they cross once);\n• **no solution** if the lines are parallel: same slope, different intercepts;\n• **infinitely many** if they are the same line (one equation is a multiple of the other).\n\nRewrite both in $y = mx + b$ form to compare.",
    _: "Systems.",
  }),
  gen(r, level, p) {
    const method = p.method;
    const X = sgnInt(r, 0, byL(level, [5, 6, 8, 9, 10])), Y = sgnInt(r, 0, byL(level, [5, 6, 8, 9, 10]));
    const tup = { kind: "tuple", items: [N(X), N(Y)], display: `$(${X}, ${Y})$` };
    if (method === "count") {
      const outcome = r.pick(["one", "none", "inf"]);
      const a = r.nz(-5, 5), b = r.nz(-5, 5) || 1;
      const e1 = [a, b, a * X + b * Y];
      let e2;
      const k = r.pick([2, 3, -2, -1, 4]);
      if (outcome === "inf") e2 = e1.map((z) => z * k);
      else if (outcome === "none") e2 = [a * k, b * k, e1[2] * k + r.nz(-5, 5)];
      else { let c = r.nz(-5, 5), d = r.nz(-5, 5); if (a * d - b * c === 0) d += 1; if (a * d - b * c === 0) c += 1; e2 = [c, d, c * X + d * Y]; }
      const opts = ["Exactly one solution", "No solution", "Infinitely many solutions"];
      const ch = choice(r, { one: opts[0], none: opts[1], inf: opts[2] }[outcome], opts, 3);
      return {
        q: `How many solutions does the system have?\n\n$${stdT(e1)}$\n$${stdT(e2)}$`, ...ch,
        hints: [`Compare the equations: is the second one a multiple of the first on the left side?`, `Same left side multiple but different right side → parallel lines. Fully a multiple → the same line.`],
        steps: [outcome === "one" ? `The slopes differ, so the lines cross once.` : outcome === "none" ? `The left sides are proportional but the right sides are not: parallel lines, no solution.` : `The second equation is ${k} times the first: same line, infinitely many solutions.`],
        data: { method, eqs: [e1, e2] },
      };
    }
    if (method === "graph") {
      const m1 = level <= 2 ? F(r.nz(-3, 3)) : F(r.nz(-4, 4), r.pick([1, 2])); let m2 = level <= 2 ? F(r.nz(-3, 3)) : F(r.nz(-4, 4), r.pick([1, 2]));
      while (fCmp(m1, m2) === 0) m2 = F(r.nz(-3, 3));
      const x0 = sgnInt(r, 0, 4) * (m1.d === 2 || m2.d === 2 ? 2 : 1) / (m1.d === 2 || m2.d === 2 ? 1 : 1), y0 = sgnInt(r, 0, 4);
      const xs = (m1.d === 2 || m2.d === 2) ? 2 * Math.round(x0 / 2) : x0;
      const b1 = fSub(F(y0), fMul(m1, F(xs))), b2 = fSub(F(y0), fMul(m2, F(xs)));
      const e1 = [fNeg(m1), F(1), b1], e2 = [fNeg(m2), F(1), b2];
      const toInt = (e) => { const L = lcmAll(e.map((f) => frac(f).d)); return e.map((f) => fVal(fMul(f, F(L)))); };
      return {
        q: `The graph shows $y = ${linT([[m1, "x"], [b1, ""]])}$ and $y = ${linT([[m2, "x"], [b2, ""]])}$. What is the solution of the system?`,
        a: { kind: "tuple", items: [N(xs), N(y0)], display: `$(${xs}, ${y0})$` },
        visual: { type: "plane", xmin: -10, xmax: 10, ymin: -10, ymax: 10, lines: [{ m: fVal(m1), b: fVal(b1) }, { m: fVal(m2), b: fVal(b2) }] },
        hints: [`Find the point where the two lines cross.`, `Check your point in both equations.`],
        steps: [`The lines intersect at $(${xs}, ${y0})$.`, `Check: $${linT([[m1, `(${xs})`], [b1, ""]])} = ${y0}$ and $${linT([[m2, `(${xs})`], [b2, ""]])} = ${y0}$.`],
        data: { method, eqs: [toInt(e1), toInt(e2)] },
      };
    }
    if (method === "sub") {
      let m = r.nz(-4, 5);
      const a = r.nz(-5, 6), c = level === 1 ? 1 : r.nz(-4, 5);
      const A = level === 1 ? 1 : a;
      for (const alt of [m, 1, 2, -1, 3, -2, 4]) { m = alt; if (A + m * c !== 0 && c + A * m !== 0) break; }
      const b = Y - m * X;
      const d = A * X + c * Y;
      const flip = level >= 5 && r.chance(0.5);
      const e1t = flip ? `x = ${linT([[m, "y"], [X - m * Y, ""]])}` : `y = ${linT([[m, "x"], [b, ""]])}`;
      const e1 = flip ? [1, -m, X - m * Y] : [-m, 1, b];
      const e2 = [A, c, d];
      const sub = flip ? `${linT([[A, `(${linT([[m, "y"], [X - m * Y, ""]])})`]])}${tt(c, "y")} = ${d}` : `${lt(A, "x")}${c < 0 ? " - " : " + "}${Math.abs(c) === 1 ? "" : Math.abs(c)}(${linT([[m, "x"], [b, ""]])}) = ${d}`;
      return {
        q: `Solve the system by substitution:\n\n$${e1t}$\n$${stdT(e2)}$`, a: tup,
        hints: [`Replace $${flip ? "x" : "y"}$ in the second equation with $${flip ? linT([[m, "y"], [X - m * Y, ""]]) : linT([[m, "x"], [b, ""]])}$.`, `$${sub}$. Solve for $${flip ? "y" : "x"}$.`],
        steps: [`$${sub}$`, flip ? `$y = ${Y}$, then $x = ${X}$.` : `$x = ${X}$, then $y = ${m}(${X})${tt(b)} = ${Y}$.`, `Solution: $(${X}, ${Y})$`],
        data: { method, eqs: [e1, e2] },
      };
    }
    // elimination
    let e1, e2, how;
    if (level <= 1) { const a1 = r.int(1, 5), a2 = r.int(1, 5), b = r.int(1, 5); e1 = [a1, b, a1 * X + b * Y]; e2 = [a2, -b, a2 * X - b * Y]; if (a1 + a2 === 0) e2[0] += 1, e2[2] += X; how = `Add the equations: the $y$-terms cancel.`; }
    else if (level === 2) { const a1 = r.int(2, 6); let a2 = r.int(1, 5); if (a1 === a2) a2++; const b = r.nz(-5, 5); e1 = [a1, b, a1 * X + b * Y]; e2 = [a2, b, a2 * X + b * Y]; how = `Subtract the equations: the $y$-terms cancel.`; }
    else if (level === 3) { const a1 = r.nz(-4, 4), b1 = r.nz(-4, 4), k = r.pick([2, 3, -2]), a2 = r.nz(-5, 5); let b2 = b1 * k; e1 = [a1, b1, a1 * X + b1 * Y]; let A2 = a2; if (A2 === a1 * k) A2 += 1; e2 = [A2, b2, A2 * X + b2 * Y]; how = `Multiply the first equation by ${k} so the $y$-coefficients match, then subtract.`; }
    else { let a1, b1, a2, b2; do { a1 = r.nz(-6, 6); b1 = r.nz(-6, 6); a2 = r.nz(-6, 6); b2 = r.nz(-6, 6); } while (a1 * b2 - a2 * b1 === 0 || Math.abs(b1) === Math.abs(b2) || Math.abs(a1) === Math.abs(a2)); e1 = [a1, b1, a1 * X + b1 * Y]; e2 = [a2, b2, a2 * X + b2 * Y]; how = `Multiply both equations so the coefficients of one variable match (e.g. by ${Math.abs(b2)} and ${Math.abs(b1)} for $y$), then add or subtract.`; }
    if (e1[0] * e2[1] - e2[0] * e1[1] === 0) { e2 = [e2[0] + 1, e2[1], e2[2] + X]; }
    return {
      q: `Solve the system by elimination:\n\n$${stdT(e1)}$\n$${stdT(e2)}$`, a: tup,
      hints: [how, `After eliminating, solve for one variable and substitute it back into either equation.`],
      steps: [how, `$x = ${X}$, $y = ${Y}$.`, `Check: $${stdT(e1).replace(/x/g, `(${X})`).replace(/y/g, `(${Y})`)}$ ✓`],
      data: { method, eqs: [e1, e2] },
    };
  },
};

/* ============================================================ Pythagorean theorem */

const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41], [12, 35, 37]];
function triple(r, level) {
  const t = level <= 1 ? [3, 4, 5] : r.pick(TRIPLES.slice(0, level === 2 ? 3 : 7));
  const k = r.int(1, byL(level, [4, 3, 2, 2, 2]));
  return t.map((x) => x * k);
}
const RND_NOTE = " Round to the nearest tenth.";

G["m.pythag"] = {
  lesson: lesson({
    hyp: "In a right triangle the side opposite the right angle is the **hypotenuse** $c$ (the longest side); the other two are the **legs** $a$ and $b$.\n\n**Pythagorean theorem:** $a^2 + b^2 = c^2$.\n\nTo find the hypotenuse: square the legs, add, take the square root. Example: legs 6 and 8: $36 + 64 = 100$, so $c = 10$.",
    leg: "To find a missing **leg**, rearrange the theorem: $b^2 = c^2 - a^2$.\n\nSquare the hypotenuse, subtract the square of the known leg, then take the square root. Example: $c = 13$, $a = 5$: $169 - 25 = 144$, so $b = 12$.\n\nThe hypotenuse is always the longest side, so a leg must come out shorter than it.",
    dist: "The **distance** between two points is the hypotenuse of a right triangle whose legs are the horizontal and vertical gaps.\n\n$d = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$.\n\nExample: $(1, 2)$ to $(4, 6)$: legs 3 and 4, distance 5.",
    converse: "**Converse of the Pythagorean theorem:** if the sides of a triangle satisfy $a^2 + b^2 = c^2$, where $c$ is the longest side, then the triangle is a right triangle. If not, it is not.\n\nAlways test with the *longest* side as $c$. Example: $9, 12, 15$: $81 + 144 = 225 = 15^2$, so it is a right triangle.",
    word: "Many real situations hide a right triangle: a ladder against a wall, the diagonal of a screen or a field, a ramp, a direct path across a park.\n\nSketch the triangle, label the legs and the hypotenuse, and decide which side you are finding. Then use $a^2 + b^2 = c^2$.",
    _: "Pythagorean theorem.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const round = level >= 4;
    let a, b, c;
    if (!round) [a, b, c] = triple(r, level);
    else {
      a = level === 5 ? cl(r.int(10, 150) / 10) : r.int(2, 20); b = level === 5 ? r.int(2, 25) : r.int(2, 20);
      c = Math.sqrt(a * a + b * b);
      if (isIntish(c)) { b += 1; c = Math.sqrt(a * a + b * b); }
    }
    const R = (x) => (round ? roundTo(x, 1) : x);
    const ansN = (x) => (round ? N(roundTo(x, 1), { tol: 1e-9 }) : N(x));
    if (mode === "hyp" || (mode === "word" && r.chance(0.5))) {
      if (mode === "word") {
        const t = r.int(0, 2);
        const q = [`A ladder's foot is ${fmt(b)} ft from a wall and it reaches ${fmt(a)} ft up the wall. How long is the ladder?`,
          `A rectangular screen is ${fmt(b)} in wide and ${fmt(a)} in tall. How long is its diagonal?`,
          `${nm(r)} walks ${fmt(a)} m north and then ${fmt(b)} m east. How far is ${nm(r)} from the start, in a straight line?`][t];
        return {
          q: q.replace(/How far is \w+ from/, "How far is the walker from") + (round ? RND_NOTE : ""), a: ansN(c),
          hints: [`The two given lengths are the legs; you want the hypotenuse.`, `$c^2 = ${fmt(a)}^2 + ${fmt(b)}^2 = ${fmt(a * a + b * b)}$.`],
          steps: [`$c = \\sqrt{${fmt(a * a + b * b)}} ${round ? "\\approx" : "="} ${fmt(R(c))}$`], data: { mode, a, b, ask: "c", round },
        };
      }
      return {
        q: `A right triangle has legs ${fmt(a)} and ${fmt(b)}. Find the length of the hypotenuse.${round ? RND_NOTE : ""}`, a: ansN(c),
        visual: { type: "righttri", a: fmt(a), b: fmt(b), c: "?" },
        hints: [`Use $a^2 + b^2 = c^2$.`, `$${fmt(a)}^2 + ${fmt(b)}^2 = ${fmt(a * a)} + ${fmt(b * b)} = ${fmt(a * a + b * b)}$.`],
        steps: [`$c^2 = ${fmt(a * a + b * b)}$`, `$c = \\sqrt{${fmt(a * a + b * b)}} ${round ? "\\approx" : "="} ${fmt(R(c))}$`], data: { mode, a, b, ask: "c", round },
      };
    }
    if (mode === "leg" || mode === "word") {
      let C = round ? (level === 5 ? cl(r.int(150, 300) / 10) : r.int(12, 30)) : c, A = a;
      if (C <= A) C = cl(A + r.int(2, 9));
      let B = Math.sqrt(C * C - A * A);
      if (round && isIntish(B)) { C += 1; B = Math.sqrt(C * C - A * A); }
      if (mode === "word") {
        return {
          q: `A ${fmt(C)} ft ladder leans against a wall. Its foot is ${fmt(A)} ft from the wall. How high up the wall does it reach?${round ? RND_NOTE : ""}`, a: ansN(B),
          hints: [`The ladder is the hypotenuse; the ground distance is a leg.`, `$h^2 = ${fmt(C)}^2 - ${fmt(A)}^2 = ${fmt(C * C - A * A)}$.`],
          steps: [`$h = \\sqrt{${fmt(C * C - A * A)}} ${round ? "\\approx" : "="} ${fmt(R(B))}$`], data: { mode, a: A, c: C, ask: "b", round },
        };
      }
      return {
        q: `A right triangle has hypotenuse ${fmt(C)} and one leg ${fmt(A)}. Find the other leg.${round ? RND_NOTE : ""}`, a: ansN(B),
        visual: { type: "righttri", a: fmt(A), b: "?", c: fmt(C) },
        hints: [`Use $b^2 = c^2 - a^2$.`, `$${fmt(C)}^2 - ${fmt(A)}^2 = ${fmt(C * C)} - ${fmt(A * A)} = ${fmt(C * C - A * A)}$.`],
        steps: [`$b^2 = ${fmt(C * C - A * A)}$`, `$b = \\sqrt{${fmt(C * C - A * A)}} ${round ? "\\approx" : "="} ${fmt(R(B))}$`], data: { mode, a: A, c: C, ask: "b", round },
      };
    }
    if (mode === "dist") {
      const rr = byL(level, [9, 9, 9, 12, 15]), dx = round ? r.nz(-rr, rr) : a * r.sign(), dy = round ? r.nz(-rr, rr) : b * r.sign();
      if (round && isIntish(Math.hypot(dx, dy))) return this.gen(r, 3, p);
      const x1 = sgnInt(r, 0, 5), y1 = sgnInt(r, 0, 5);
      const P = [x1, y1], Qp = [x1 + dx, y1 + dy];
      const d = Math.hypot(dx, dy);
      const lim = Math.max(10, ...P.map(Math.abs), ...Qp.map(Math.abs)) + 1;
      return {
        q: `Find the distance between $${pt(P)}$ and $${pt(Qp)}$.${round ? RND_NOTE : ""}`, a: ansN(d),
        visual: { type: "plane", xmin: -lim, xmax: lim, ymin: -lim, ymax: lim, points: [{ x: P[0], y: P[1], label: "A" }, { x: Qp[0], y: Qp[1], label: "B" }], segments: [[P[0], P[1], Qp[0], Qp[1]]] },
        hints: [`Horizontal gap: ${Math.abs(dx)}; vertical gap: ${Math.abs(dy)}.`, `$d = \\sqrt{${Math.abs(dx)}^2 + ${Math.abs(dy)}^2} = \\sqrt{${dx * dx + dy * dy}}$.`],
        steps: [`$d = \\sqrt{${dx * dx} + ${dy * dy}} = \\sqrt{${dx * dx + dy * dy}} ${round ? "\\approx" : "="} ${fmt(R(d))}$`], data: { mode, p1: P, p2: Qp, round },
      };
    }
    // converse: which set is a right triangle
    const good = triple(r, Math.min(level + 1, 5));
    const bads = [];
    for (let i = 0; i < 30 && bads.length < 3; i++) {
      const t = triple(r, Math.min(level + 1, 5)).slice();
      t[r.int(0, 2)] += r.nz(-2, 2);
      const s = t.slice().sort((x, y) => x - y);
      if (s[0] > 0 && s[0] + s[1] > s[2] && s[0] ** 2 + s[1] ** 2 !== s[2] ** 2 && !bads.some((u) => u.join() === t.join())) bads.push(t);
    }
    const show = (t) => (level >= 3 ? r.shuffle(t.slice()) : t.slice().sort((x, y) => x - y));
    const gs = show(good), bs = bads.map(show);
    const str = (t) => t.join(", ");
    const ch = choice(r, str(gs), bs.map(str), 4);
    return {
      q: `Which set of side lengths makes a **right** triangle?`, ...ch,
      hints: [`For each set, let $c$ be the longest side and test $a^2 + b^2 = c^2$.`, `Example: for ${str(gs)}: $${good[0]}^2 + ${good[1]}^2 = ${good[0] ** 2 + good[1] ** 2}$ and $${good[2]}^2 = ${good[2] ** 2}$.`],
      steps: [`${str(gs)}: $${good[0] ** 2} + ${good[1] ** 2} = ${good[2] ** 2}$ ✓`, `The other sets fail the test.`],
      data: { mode, sets: ch.choices.map((c) => c.split(", ").map(Number)) },
    };
  },
};

/* ============================================================ transformations */

function applyT(t, [x, y]) {
  switch (t.kind) {
    case "translate": return [x + t.dx, y + t.dy];
    case "reflect": return t.line === "x-axis" ? [x, -y] : t.line === "y-axis" ? [-x, y] : t.line === "y=x" ? [y, x] : t.line === "y=-x" ? [-y, -x] : t.line.startsWith("x=") ? [2 * t.k - x, y] : [x, 2 * t.k - y];
    case "rotate": { const a = ((t.deg % 360) + 360) % 360; return a === 90 ? [-y, x] : a === 180 ? [-x, -y] : a === 270 ? [y, -x] : [x, y]; }
    case "dilate": { const k = frac(t.k), cx = t.cx || 0, cy = t.cy || 0; return [fVal(fAdd(F(cx), fMul(k, F(x - cx)))), fVal(fAdd(F(cy), fMul(k, F(y - cy))))]; }
    default: return [x, y];
  }
}

G["m.transform"] = {
  lesson: lesson({
    translate: "A **translation** slides every point the same distance in the same direction. Right/left changes $x$, up/down changes $y$.\n\nRule: $(x, y) \\to (x + a, y + b)$. Example: 3 left and 2 up sends $(5, 1)$ to $(2, 3)$.\n\nThe image has the same size, shape and orientation as the original.",
    reflect: "A **reflection** flips a figure over a line, like a mirror.\n\n• Over the x-axis: $(x, y) \\to (x, -y)$.  • Over the y-axis: $(x, y) \\to (-x, y)$.\n• Over $y = x$: $(x, y) \\to (y, x)$.  • Over $y = -x$: $(x, y) \\to (-y, -x)$.\n\nOver a line like $x = 2$, the image is the same distance from the line on the other side.",
    rotate: "A **rotation** turns a figure about a point. About the origin:\n\n• $90^{\\circ}$ counterclockwise: $(x, y) \\to (-y, x)$\n• $180^{\\circ}$: $(x, y) \\to (-x, -y)$\n• $90^{\\circ}$ clockwise (same as $270^{\\circ}$ counterclockwise): $(x, y) \\to (y, -x)$\n\nTip: turn your page and watch where the point goes.",
    dilate: "A **dilation** with scale factor $k$ centred at the origin multiplies both coordinates by $k$: $(x, y) \\to (kx, ky)$.\n\n$k > 1$ enlarges, $0 < k < 1$ shrinks. The image has the same shape but a different size.\n\nWith a different centre $(a, b)$: find how far the point is from the centre, multiply that by $k$, and add it back to the centre.",
    _: "Transformations.",
  }),
  gen(r, level, p) {
    const kind = p.kind;
    let P = [sgnInt(r, 1, 7), sgnInt(r, 1, 7)];
    let t, desc;
    if (kind === "translate") {
      const dx = r.nz(-6, 6), dy = r.nz(-6, 6);
      t = { kind, dx, dy };
      if (level <= 2) desc = `translated ${Math.abs(dx)} unit${Math.abs(dx) > 1 ? "s" : ""} ${dx > 0 ? "right" : "left"} and ${Math.abs(dy)} unit${Math.abs(dy) > 1 ? "s" : ""} ${dy > 0 ? "up" : "down"}`;
      else if (level <= 4) desc = `translated by the rule $(x, y) \\to (x ${dx > 0 ? "+" : "-"} ${Math.abs(dx)}, y ${dy > 0 ? "+" : "-"} ${Math.abs(dy)})$`;
      else { const d1 = r.nz(-5, 5), d2 = dx - d1 || 1; t.dx = d1 + d2; desc = `translated ${Math.abs(d1)} ${d1 > 0 ? "right" : "left"} and ${Math.abs(dy)} ${dy > 0 ? "up" : "down"}, then ${Math.abs(d2)} ${d2 > 0 ? "right" : "left"}`; }
    } else if (kind === "reflect") {
      const line = byL(level, [r.pick(["x-axis", "y-axis"]), r.pick(["x-axis", "y-axis"]), "y=x", r.pick(["y=-x", "y=x"]), r.pick(["x=", "y="])]);
      t = { kind, line };
      if (line === "x=" || line === "y=") { t.k = sgnInt(r, 1, 4); t.line = `${line}${t.k}`; }
      desc = `reflected over ${t.line.includes("axis") ? `the ${t.line}` : `the line $${t.line.replace("=-", " = -").replace(/=(?!\s)/, " = ")}$`}`;
    } else if (kind === "rotate") {
      const opts = byL(level, [[180], [90], [-90], [270, -90, 90], [90, 180, -90, 270]]);
      const d = r.pick(opts);
      t = { kind, deg: d };
      desc = `rotated ${Math.abs(d)}° ${d === 180 ? "" : d > 0 ? "counterclockwise " : "clockwise "}about the origin`.replace("  ", " ");
    } else {
      const k = byL(level, [F(r.int(2, 3)), F(r.int(2, 4)), F(1, 2), F(r.pick([3, 5]), 2), F(r.int(2, 3))]);
      t = { kind, k };
      if (k.d === 2) P = [2 * sgnInt(r, 1, 4), 2 * sgnInt(r, 1, 4)];
      if (level >= 5) { t.cx = sgnInt(r, 0, 3); t.cy = sgnInt(r, 0, 3); }
      desc = `dilated by a scale factor of $${T(k)}$ ${level >= 5 ? `with centre $(${t.cx}, ${t.cy})$` : "centred at the origin"}`;
    }
    const tri = level >= 4 && kind !== "dilate";
    let shape = null, label = "P";
    if (tri) {
      shape = [P, [P[0] + r.nz(-3, 3), P[1] + r.int(1, 3)], [P[0] + r.int(1, 4), P[1] - r.int(0, 3)]];
      const i = r.int(0, 2); P = shape[i]; label = ["A", "B", "C"][i];
    }
    const img = applyT(t, P);
    const lim = Math.max(8, ...[...P, ...img].map((v) => Math.abs(v) + 1));
    return {
      q: tri ? `Triangle $ABC$ has vertices $A${pt(shape[0])}$, $B${pt(shape[1])}$, $C${pt(shape[2])}$. It is ${desc}. What are the coordinates of $${label}'$?`
        : `The point $P${pt(P)}$ is ${desc}. What are the coordinates of the image $P'$?`,
      a: { kind: "tuple", items: [N(img[0]), N(img[1])], display: `$${pt(img)}$` }, keypad: "point",
      visual: { type: "plane", xmin: -lim, xmax: lim, ymin: -lim, ymax: lim, ...(tri ? { polygons: [shape] } : {}), points: [{ x: P[0], y: P[1], label }] },
      hints: [{ translate: "Add the horizontal move to x and the vertical move to y.", reflect: "Use the reflection rule for that line.", rotate: "Use the rotation rule about the origin.", dilate: level >= 5 ? "Find the point's offset from the centre, scale it, add it back." : "Multiply both coordinates by the scale factor." }[kind],
        { translate: `$(${P[0]} ${t.dx >= 0 ? "+" : "-"} ${Math.abs(t.dx)}, ${P[1]} ${t.dy >= 0 ? "+" : "-"} ${Math.abs(t.dy)})$`, reflect: `Start from $${pt(P)}$ and apply the rule from the lesson.`, rotate: `For this turn, the rule is ${t.deg === 180 ? "$(x, y) \\to (-x, -y)$" : t.deg === 90 ? "$(x, y) \\to (-y, x)$" : "$(x, y) \\to (y, -x)$"}.`, dilate: kind !== "dilate" ? "" : level >= 5 ? `Offset from the centre: $(${P[0] - t.cx}, ${P[1] - t.cy})$.` : `$(${T(t.k)} \\cdot ${paren(P[0])}, ${T(t.k)} \\cdot ${paren(P[1])})$` }[kind]],
      steps: [`$${label}${pt(P)} \\to ${label}'${pt(img)}$`],
      data: { t, pt: P },
    };
  },
};

/* ============================================================ angles */

G["m.angles"] = {
  lesson: lesson({
    comp: "Two angles are **complementary** if they add up to $90^{\\circ}$ (together they make a right angle).\n\nTo find the complement of an angle, subtract it from 90: the complement of $34^{\\circ}$ is $56^{\\circ}$.",
    supp: "Two angles are **supplementary** if they add up to $180^{\\circ}$ (together they make a straight line).\n\nAngles that sit side by side on a straight line form a **linear pair** and are supplementary. The supplement of $112^{\\circ}$ is $68^{\\circ}$.",
    vert: "When two lines cross, they make two pairs of **vertical angles**, opposite each other. Vertical angles are always **equal**.\n\nNeighbouring angles at the crossing form linear pairs, so they add to $180^{\\circ}$.\n\nIf vertical angles are given as expressions, set them equal and solve.",
    adjacent: "**Adjacent angles** share a vertex and a side but do not overlap. Their measures add: if $\\angle AOB$ and $\\angle BOC$ are adjacent, $\\angle AOC = \\angle AOB + \\angle BOC$.\n\nSo a missing part is the whole angle minus the known part.",
    tri: "The three interior angles of any triangle add up to $180^{\\circ}$.\n\nTo find a missing angle, subtract the other two from 180. If the angles are given as expressions, add them, set the sum equal to 180, and solve.",
    ext: "An **exterior angle** of a triangle is formed by extending one side. It equals the **sum of the two remote (non-adjacent) interior angles**.\n\nIt also forms a linear pair with the interior angle next to it, so the two add to $180^{\\circ}$.",
    parallel: "When a transversal crosses two **parallel lines**:\n\n• **corresponding** angles are equal;\n• **alternate interior** and **alternate exterior** angles are equal;\n• **same-side (consecutive) interior** angles are supplementary (add to $180^{\\circ}$).\n\nEvery angle in the picture is either equal to the given angle or $180^{\\circ}$ minus it.",
    algebra: "Angle facts give equations. Decide the relationship, then write the equation:\n\n• complementary: sum $= 90$;  • supplementary or linear pair: sum $= 180$;\n• vertical angles: the two expressions are **equal**.\n\nSolve for $x$, then substitute back if you need an angle measure.",
    _: "Angles.",
  }),
  gen(r, level, p) {
    const kind = p.kind;
    const ang = (lo, hi) => (level >= 4 ? cl(r.int(lo * 2, hi * 2) / 2) : level <= 1 ? r.int(Math.ceil(lo / 5), Math.floor(hi / 5)) * 5 : r.int(lo, hi));
    if (kind === "comp" || kind === "supp") {
      const tot = kind === "comp" ? 90 : 180;
      const a = ang(5, tot - 5);
      const ans = cl(tot - a);
      return {
        q: level >= 3 && r.chance(0.5) ? `Angles $A$ and $B$ are ${kind === "comp" ? "complementary" : "supplementary"}. If $m\\angle A = ${deg(a)}$, what is $m\\angle B$?` : `What is the measure of the ${kind === "comp" ? "complement" : "supplement"} of a $${deg(a)}$ angle?`,
        a: N(ans), unit: "°",
        visual: kind === "supp" ? { type: "lines", kind: "linear-pair", angles: { a: `${fmt(a)}°`, b: "?" } } : { type: "angle", deg: 90, label: `${fmt(a)}° + ?` },
        hints: [`${kind === "comp" ? "Complementary" : "Supplementary"} angles add up to ${tot}°.`, `Compute $${tot} - ${fmt(a)}$.`],
        steps: [`$${tot}^{\\circ} - ${deg(a)} = ${deg(ans)}$`], data: { kind, a, rel: kind },
      };
    }
    if (kind === "adjacent") {
      const tot = level <= 2 ? r.pick([90, 180]) : r.int(40, 170);
      const a = ang(5, tot - 5);
      if (a >= tot) return this.gen(r, 1, p);
      return {
        q: `$\\angle AOB$ and $\\angle BOC$ are adjacent, and $m\\angle AOC = ${deg(tot)}$. If $m\\angle AOB = ${deg(a)}$, find $m\\angle BOC$.`, a: N(cl(tot - a)), unit: "°",
        hints: [`The two adjacent angles together make $\\angle AOC$.`, `$m\\angle BOC = ${tot} - ${fmt(a)}$.`],
        steps: [`$${deg(tot)} - ${deg(a)} = ${deg(cl(tot - a))}$`], data: { kind, tot, a },
      };
    }
    if (kind === "vert" || kind === "algebra") {
      const rel = kind === "vert" ? (level <= 2 ? "vert" : "vertx") : r.pick(["comp", "supp", "vertx"]);
      if (rel === "vert") {
        const a = ang(20, 160), other = r.chance(0.5);
        return {
          q: `Two lines intersect. One angle measures $${deg(a)}$. What is the measure of the angle ${other ? "next to it (forming a linear pair)" : "vertical to it"}?`,
          a: N(other ? cl(180 - a) : a), unit: "°", visual: { type: "lines", kind: "vertical", angles: { a: `${fmt(a)}°`, b: "?" } },
          hints: [other ? `A linear pair adds to 180°.` : `Vertical angles are equal.`, other ? `$180 - ${fmt(a)}$` : `They have the same measure.`],
          steps: [other ? `$180^{\\circ} - ${deg(a)} = ${deg(cl(180 - a))}$` : `Vertical angles: $${deg(a)}$.`], data: { kind, a, rel: other ? "supp" : "vert" },
        };
      }
      const x = r.int(byL(level, [5, 5, 5, 4, 3]), byL(level, [20, 25, 30, 30, 35]));
      const tot = rel === "comp" ? 90 : rel === "supp" ? 180 : null;
      let p1 = r.int(1, 5), q1, p2 = r.int(1, 5), q2;
      if (rel === "vertx") { while (p2 === p1) p2 = r.int(1, 6); q1 = r.int(-10, 30); q2 = p1 * x + q1 - p2 * x; }
      else { q1 = r.int(-10, 20); q2 = tot - (p1 + p2) * x - q1; }
      const A1 = p1 * x + q1, A2 = p2 * x + q2;
      if (A1 <= 0 || A2 <= 0 || (tot && (A1 >= tot || A2 >= tot)) || A1 >= 180) return this.gen(r, Math.max(1, level - 1), p);
      const e1 = `${lt(p1, "x")}${tt(q1)}`, e2 = `${lt(p2, "x")}${tt(q2)}`;
      const askAngle = kind === "vert";
      const relTxt = rel === "comp" ? "complementary" : rel === "supp" ? "supplementary" : "vertical angles";
      return {
        q: `Two angles are ${relTxt}. Their measures are $(${e1})^{\\circ}$ and $(${e2})^{\\circ}$. ${askAngle ? "What is the measure of each angle?" : "Find $x$."}`,
        a: N(askAngle ? A1 : x), unit: askAngle ? "°" : undefined, prompt: askAngle ? undefined : "x =",
        hints: [rel === "vertx" ? `Vertical angles are equal: $${e1} = ${e2}$.` : `The angles add to ${tot}: $(${e1}) + (${e2}) = ${tot}$.`, `Solve for $x$${askAngle ? ", then substitute to find the angle" : ""}.`],
        steps: [rel === "vertx" ? `$${e1} = ${e2} \\Rightarrow x = ${x}$` : `$${lt(p1 + p2, "x")}${tt(q1 + q2)} = ${tot} \\Rightarrow x = ${x}$`].concat(askAngle ? [`Angle: $${p1}(${x})${tt(q1)} = ${deg(A1)}$`] : []),
        data: { kind, rel, x, p1, q1, p2, q2, ask: askAngle ? "angle" : "x" },
      };
    }
    if (kind === "tri") {
      if (level >= 4) {
        const x = r.int(5, 25), co = [r.int(1, 4), r.int(1, 4)], cs = [r.int(-5, 20), r.int(-5, 20)];
        const third = 180 - (co[0] + co[1]) * x - cs[0] - cs[1];
        const A = [co[0] * x + cs[0], co[1] * x + cs[1], third];
        if (A.some((v) => v <= 0)) return this.gen(r, 3, p);
        return {
          q: `The angles of a triangle measure $(${lt(co[0], "x")}${tt(cs[0])})^{\\circ}$, $(${lt(co[1], "x")}${tt(cs[1])})^{\\circ}$ and $${deg(third)}$. Find $x$.`, a: N(x), prompt: "x =",
          hints: [`The angles add to 180°.`, `$${lt(co[0] + co[1], "x")}${tt(cs[0] + cs[1] + third)} = 180$.`],
          steps: [`$${lt(co[0] + co[1], "x")} = ${180 - cs[0] - cs[1] - third}$`, `$x = ${x}$`], data: { kind, co, cs, third, ask: "x" },
        };
      }
      const a = ang(20, 100), b = ang(15, Math.max(20, 160 - a));
      if (a + b >= 175) return this.gen(r, 1, p);
      const c = cl(180 - a - b);
      return {
        q: `Two angles of a triangle measure $${deg(a)}$ and $${deg(b)}$. Find the third angle.`, a: N(c), unit: "°",
        visual: { type: "polygon", points: [[0, 0], [6, 0], [2, 4]], angles: [`${fmt(a)}°`, `${fmt(b)}°`, "?"] },
        hints: [`The angles of a triangle add to 180°.`, `$180 - ${fmt(a)} - ${fmt(b)}$`],
        steps: [`$180^{\\circ} - ${deg(a)} - ${deg(b)} = ${deg(c)}$`], data: { kind, a, b },
      };
    }
    if (kind === "ext") {
      const a = ang(20, 80), b = ang(20, 80);
      const e = cl(a + b);
      const findInt = level >= 4 && r.chance(0.6);
      return {
        q: findInt ? `An exterior angle of a triangle measures $${deg(e)}$. One of the remote interior angles measures $${deg(a)}$. Find the other remote interior angle.` : `A triangle has interior angles $${deg(a)}$ and $${deg(b)}$. Find the exterior angle at the third vertex.`,
        a: N(findInt ? b : e), unit: "°",
        visual: { type: "lines", kind: "triangle-ext", angles: findInt ? { a: `${fmt(a)}°`, b: "?", ext: `${fmt(e)}°` } : { a: `${fmt(a)}°`, b: `${fmt(b)}°`, ext: "?" } },
        hints: [`An exterior angle equals the sum of the two remote interior angles.`, findInt ? `$${fmt(e)} = ${fmt(a)} + ?$` : `$${fmt(a)} + ${fmt(b)}$`],
        steps: [findInt ? `$${deg(e)} - ${deg(a)} = ${deg(b)}$` : `$${deg(a)} + ${deg(b)} = ${deg(e)}$`], data: { kind, a, b, e, ask: findInt ? "int" : "ext" },
      };
    }
    // parallel
    const rels = [["corresponding", true], ["alternate interior", true], ["alternate exterior", true], ["same-side interior", false]];
    const [rn, eq] = r.pick(level <= 1 ? rels.slice(0, 1).concat(rels.slice(3)) : rels);
    if (level >= 4) {
      const x = r.int(5, 30), p1 = r.int(2, 6), q1 = r.int(-10, 20);
      let p2 = r.int(1, 5); while (p2 === p1) p2 = r.int(1, 6);
      const A1 = p1 * x + q1;
      const q2 = eq ? A1 - p2 * x : 180 - A1 - p2 * x;
      const A2 = p2 * x + q2;
      if (A1 <= 0 || A2 <= 0 || A1 >= 180) return this.gen(r, 3, p);
      return {
        q: `Two parallel lines are cut by a transversal. A pair of ${rn} angles measure $(${lt(p1, "x")}${tt(q1)})^{\\circ}$ and $(${lt(p2, "x")}${tt(q2)})^{\\circ}$. Find $x$.`, a: N(x), prompt: "x =",
        visual: { type: "lines", kind: "parallel-transversal", angles: { a: `(${p1}x${q1 >= 0 ? "+" : "−"}${Math.abs(q1)})°`, b: `(${p2}x${q2 >= 0 ? "+" : "−"}${Math.abs(q2)})°` } },
        hints: [`${rn[0].toUpperCase() + rn.slice(1)} angles are ${eq ? "equal" : "supplementary"}.`, eq ? `$${lt(p1, "x")}${tt(q1)} = ${lt(p2, "x")}${tt(q2)}$` : `$${lt(p1 + p2, "x")}${tt(q1 + q2)} = 180$`],
        steps: [`$x = ${x}$`], data: { kind, rel: eq ? "eq" : "supp", x, p1, q1, p2, q2, ask: "x" },
      };
    }
    const a = ang(25, 155);
    const ans = eq ? a : cl(180 - a);
    return {
      q: `Two parallel lines are cut by a transversal. Angle $a$ measures $${deg(a)}$. Angle $b$ and angle $a$ are ${rn} angles. Find the measure of angle $b$.`, a: N(ans), unit: "°",
      visual: { type: "lines", kind: "parallel-transversal", angles: { a: `${fmt(a)}°`, b: "?" } },
      hints: [`${rn[0].toUpperCase() + rn.slice(1)} angles are ${eq ? "equal" : "supplementary (they add to 180°)"}.`, eq ? `So $b = ${fmt(a)}$.` : `$b = 180 - ${fmt(a)}$.`],
      steps: [eq ? `$b = ${deg(a)}$` : `$b = 180^{\\circ} - ${deg(a)} = ${deg(ans)}$`], data: { kind, a, rel: eq ? "eq" : "supp" },
    };
  },
};

/* ============================================================ area */

const shoelace = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return s + x * y2 - x2 * y; }, 0)) / 2;

G["m.area"] = {
  lesson: lesson({
    tri: "The **area of a triangle** is half of base times height: $A = \\frac{1}{2}bh$.\n\nThe height must be **perpendicular** to the base (it may fall outside the triangle). Any triangle is half of a parallelogram with the same base and height.\n\nTo find a missing height: $h = \\dfrac{2A}{b}$.",
    para: "A **parallelogram** can be cut and rearranged into a rectangle, so its area is $A = bh$, base times perpendicular height (not the slanted side).\n\nTo find a missing base: $b = A \\div h$.",
    trap: "A **trapezoid** has two parallel sides, $b_1$ and $b_2$. Its area is the average of the bases times the height:\n\n$A = \\dfrac{b_1 + b_2}{2} \\cdot h$.\n\nExample: bases 6 and 10, height 4: $\\frac{16}{2} \\cdot 4 = 32$.",
    composite: "A **composite figure** is made of simpler shapes. Split it into rectangles and triangles (or see it as a big shape with a piece removed), find each area, then add (or subtract).\n\nMark every length you need; missing side lengths can often be found by subtracting.",
    coord: "To find the area of a polygon on a grid, find side lengths by counting (or subtracting coordinates), then use the usual formula.\n\nFor triangles, choose a horizontal or vertical base so the height is easy to count. Odd shapes can be split into rectangles and triangles.",
    _: "Area.",
  }),
  gen(r, level, p) {
    const shape = p.shape;
    const len = (lo, hi) => (level >= 4 ? cl(r.int(lo * 10, hi * 10) / 10) : r.int(lo, hi));
    const U = r.pick(["cm", "m", "in", "ft"]);
    if (shape === "tri" || shape === "para" || shape === "trap") {
      let b = len(2, byL(level, [10, 15, 20, 20, 20])), h = len(2, byL(level, [10, 15, 20, 20, 20]));
      if (shape === "tri" && level === 1 && b % 2) b += 1;
      const b2 = shape === "trap" ? len(1, byL(level, [10, 15, 20, 20, 20])) : 0;
      let A = shape === "tri" ? cl(b * h / 2) : shape === "para" ? cl(b * h) : cl((b + b2) / 2 * h);
      const missing = level >= 5;
      if (missing) { b = r.int(2, 20); h = r.int(2, 20); A = shape === "tri" ? cl(b * h / 2) : shape === "para" ? cl(b * h) : cl((b + b2) / 2 * h); }
      const nm2 = { tri: "triangle", para: "parallelogram", trap: "trapezoid" }[shape];
      const vis = shape === "tri" ? { type: "polygon", points: [[0, 0], [b, 0], [b * 0.35, h]], sides: [`${fmt(b)} ${U}`, "", ""], dims: true }
        : shape === "para" ? { type: "polygon", points: [[0, 0], [b, 0], [b + h * 0.4, h], [h * 0.4, h]], sides: [`${fmt(b)} ${U}`, "", "", ""], dims: true }
          : { type: "polygon", points: [[0, 0], [b, 0], [b * 0.5 + b2 / 2, h], [b * 0.5 - b2 / 2, h]], sides: [`${fmt(b)} ${U}`, "", `${fmt(b2)} ${U}`, ""], dims: true };
      if (missing) {
        const ask = shape === "para" ? "base" : "height";
        const ans = ask === "base" ? b : h;
        return {
          q: `A ${nm2} has area ${fmt(A)} ${U}² and ${ask === "base" ? `height ${h}` : shape === "trap" ? `bases ${b} and ${fmt(b2)}` : `base ${b}`} ${U}. Find its ${ask}.`, a: N(ans), unit: U,
          hints: [shape === "tri" ? `$A = \\frac{1}{2}bh$, so $h = \\frac{2A}{b}$.` : shape === "para" ? `$A = bh$, so $b = A \\div h$.` : `$A = \\frac{b_1 + b_2}{2}h$, so $h = A \\div \\frac{b_1 + b_2}{2}$.`, shape === "tri" ? `$h = \\frac{2 \\times ${fmt(A)}}{${b}}$` : shape === "para" ? `$b = ${fmt(A)} \\div ${h}$` : `$h = ${fmt(A)} \\div ${fmt((b + b2) / 2)}$`],
          steps: [`${ask} $= ${fmt(ans)}$ ${U}`], data: { shape, b, h, b2, A, ask },
        };
      }
      return {
        q: `Find the area of a ${nm2} with ${shape === "trap" ? `bases ${fmt(b)} ${U} and ${fmt(b2)} ${U}` : `base ${fmt(b)} ${U}`} and height ${fmt(h)} ${U}.`, a: N(A), unit: `${U}²`, visual: vis,
        hints: [shape === "tri" ? `$A = \\frac{1}{2}bh$` : shape === "para" ? `$A = bh$` : `$A = \\frac{b_1 + b_2}{2} \\cdot h$`, shape === "tri" ? `$\\frac{1}{2} \\times ${fmt(b)} \\times ${fmt(h)}$` : shape === "para" ? `$${fmt(b)} \\times ${fmt(h)}$` : `$\\frac{${fmt(b)} + ${fmt(b2)}}{2} \\times ${fmt(h)}$`],
        steps: [`$A = ${fmt(A)}$ ${U}²`], data: { shape, b, h, b2, ask: "area" },
      };
    }
    if (shape === "composite") {
      const kind = level <= 2 ? "house" : level === 3 ? "L" : level === 4 ? r.pick(["L", "notch"]) : r.pick(["house", "notch", "L"]);
      if (kind === "house") {
        const w = r.int(2, 8) * 2, h = r.int(2, 9), t = r.int(2, 8);
        const A = w * h + w * t / 2;
        return {
          q: `The figure is a rectangle ${w} ${U} wide and ${h} ${U} tall with a triangle of height ${t} ${U} on top (its base is the top of the rectangle). Find the total area.`, a: N(A), unit: `${U}²`,
          visual: { type: "polygon", points: [[0, 0], [w, 0], [w, h], [w / 2, h + t], [0, h]], sides: [`${w} ${U}`, `${h} ${U}`, "", "", ""], dims: true },
          hints: [`Rectangle: $${w} \\times ${h}$. Triangle: $\\frac{1}{2} \\times ${w} \\times ${t}$.`, `Add the two areas.`],
          steps: [`Rectangle $= ${w * h}$, triangle $= ${w * t / 2}$.`, `Total $= ${A}$ ${U}²`], data: { shape, kind, w, h, t },
        };
      }
      const W = r.int(6, 15), H = r.int(6, 15), a = r.int(2, W - 3), b = r.int(2, H - 3);
      if (kind === "L") {
        const A = W * H - a * b;
        return {
          q: `An L-shaped room is a ${W} by ${H} ${U} rectangle with a ${a} by ${b} ${U} rectangle cut out of one corner. What is its area?`, a: N(A), unit: `${U}²`,
          visual: { type: "polygon", points: [[0, 0], [W, 0], [W, H - b], [W - a, H - b], [W - a, H], [0, H]], sides: [`${W}`, `${H - b}`, `${a}`, `${b}`, `${W - a}`, `${H}`], dims: true },
          hints: [`Find the big rectangle's area, then subtract the cut-out.`, `$${W} \\times ${H} - ${a} \\times ${b}$`],
          steps: [`$${W * H} - ${a * b} = ${A}$ ${U}²`], data: { shape, kind, W, H, a, b },
        };
      }
      const tb = r.int(2, W - 1) , th = r.int(2, H - 1);
      const A = W * H - tb * th / 2;
      return {
        q: `A ${W} by ${H} ${U} rectangular sign has a triangular notch cut from one edge. The triangle has base ${tb} ${U} (along the edge) and height ${th} ${U}. What area is left?`, a: N(A), unit: `${U}²`,
        hints: [`Rectangle minus triangle.`, `$${W} \\times ${H} - \\frac{1}{2} \\times ${tb} \\times ${th}$`],
        steps: [`$${W * H} - ${fmt(tb * th / 2)} = ${fmt(A)}$ ${U}²`], data: { shape, kind, W, H, tb, th },
      };
    }
    // coord
    let pts;
    const x0 = sgnInt(r, 0, 5), y0 = sgnInt(r, 0, 5), w = r.int(2, 8), h = r.int(2, 8);
    if (level <= 2) pts = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
    else if (level === 3) pts = [[x0, y0], [x0 + w, y0], [x0, y0 + h]];
    else if (level === 4) pts = [[x0, y0], [x0 + w, y0], [x0 + r.int(-3, w + 3), y0 + h]];
    else { const t = r.int(1, w - 1); pts = [[x0, y0], [x0 + w + t, y0], [x0 + w, y0 + h], [x0 + r.int(0, 2), y0 + h]]; }
    const A = shoelace(pts);
    const L = Math.max(9, ...pts.flat().map((v) => Math.abs(v) + 1));
    return {
      q: `Find the area of the polygon with vertices ${pts.map((P) => `$${pt(P)}$`).join(", ")}.`, a: N(A), unit: "square units",
      visual: { type: "plane", xmin: -L, xmax: L, ymin: -L, ymax: L, polygons: [pts] },
      hints: [`Find a horizontal side to use as the base: from $${pt(pts[0])}$ to $${pt(pts[1])}$, length ${pts[1][0] - pts[0][0]}.`, `The height is the vertical distance to the top: ${h}.`],
      steps: [pts.length === 4 && level <= 2 ? `Rectangle: $${w} \\times ${h} = ${A}$` : pts.length === 3 ? `Triangle: $\\frac{1}{2} \\times ${w} \\times ${h} = ${fmt(A)}$` : `Trapezoid: $\\frac{${pts[1][0] - pts[0][0]} + ${pts[2][0] - pts[3][0]}}{2} \\times ${h} = ${fmt(A)}$`],
      data: { shape, pts },
    };
  },
};

/* ============================================================ circles */

G["m.circle"] = {
  lesson: lesson({
    circ: "The **circumference** is the distance around a circle. It is always $\\pi$ times the diameter: $C = \\pi d = 2\\pi r$.\n\n$\\pi \\approx 3.14$. The diameter is twice the radius.\n\nA semicircle's curved edge is half the circumference; its full perimeter also includes the diameter.",
    area: "The **area of a circle** is $A = \\pi r^2$: square the radius, then multiply by $\\pi$.\n\nIf you are given the diameter, halve it first. Example: $d = 10$, so $r = 5$ and $A \\approx 3.14 \\times 25 = 78.5$.",
    exact: "An answer **in terms of $\\pi$** keeps $\\pi$ as a symbol instead of using a decimal. It is exact.\n\n$C = 2\\pi r$: radius 7 gives $C = 14\\pi$.\n$A = \\pi r^2$: radius 7 gives $A = 49\\pi$.\n\nType it like 14pi or 14π.",
    reverse: "You can work backwards from a circumference or an area:\n\n• From $C$: $d = \\dfrac{C}{\\pi}$, and $r = \\dfrac{d}{2}$.\n• From $A$: $r^2 = \\dfrac{A}{\\pi}$, so $r = \\sqrt{A \\div \\pi}$.\n\nIf $C = 18\\pi$, then $d = 18$ and $r = 9$.",
    _: "Circles.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const U = r.pick(["cm", "m", "in", "ft"]);
    const rad = level === 3 ? cl(r.int(11, 99) / 10) : level === 4 ? cl(r.int(5, 39) / 2) : r.int(1, byL(level, [10, 12, 15, 20, 15]));
    const giveD = level === 2 || level === 4 || (level === 5 && r.chance(0.5));
    const given = giveD ? `diameter ${fmt(2 * rad)} ${U}` : `radius ${fmt(rad)} ${U}`;
    if (mode === "circ" || mode === "area") {
      const semi = level >= 5;
      const isC = mode === "circ";
      const full = isC ? cl(2 * 3.14 * rad) : cl(3.14 * rad * rad);
      const ans = semi ? (isC ? cl(full / 2 + 2 * rad) : cl(full / 2)) : full;
      const what = semi ? (isC ? "perimeter of a semicircle (curved edge plus diameter)" : "area of a semicircle") : isC ? "circumference of a circle" : "area of a circle";
      return {
        q: `Find the ${what} with ${given}. Use 3.14 for $\\pi$.`, a: N(ans), unit: isC ? U : `${U}²`,
        visual: { type: "circle", r: rad, show: giveD ? "diameter" : "radius", label: giveD ? `${fmt(2 * rad)} ${U}` : `${fmt(rad)} ${U}` },
        hints: [isC ? `$C = 2\\pi r$ (or $\\pi d$).` : `$A = \\pi r^2$.` + (giveD ? " Halve the diameter first." : ""), isC ? `$2 \\times 3.14 \\times ${fmt(rad)}$` + (semi ? `, then halve it and add the diameter ${fmt(2 * rad)}.` : "") : `$3.14 \\times ${fmt(rad)}^2$` + (semi ? `, then halve it.` : "")],
        steps: [isC ? `$C = 2 \\times 3.14 \\times ${fmt(rad)} = ${fmt(full)}$` : `$A = 3.14 \\times ${fmt(rad * rad)} = ${fmt(full)}$`].concat(semi ? [isC ? `$${fmt(full)} \\div 2 + ${fmt(2 * rad)} = ${fmt(ans)}$` : `$${fmt(full)} \\div 2 = ${fmt(ans)}$`] : []),
        data: { mode, r: rad, semi },
      };
    }
    if (mode === "exact") {
      const isC = r.chance(0.5);
      const R = r.int(1, byL(level, [9, 12, 15, 20, 25]));
      const k = isC ? 2 * R : R * R;
      const D = level >= 2 && r.chance(0.5);
      return {
        q: `Find the ${isC ? "circumference" : "area"} of a circle with ${D ? `diameter ${2 * R}` : `radius ${R}`} ${U}. Give an exact answer in terms of $\\pi$.`,
        a: { kind: "expr", value: `${k}*pi`, vars: [], exact: true, noVars: true, display: `$${k}\\pi$` }, unit: isC ? U : `${U}²`, keypad: "expr",
        hints: [isC ? `$C = 2\\pi r$ or $\\pi d$.` : `$A = \\pi r^2$${D ? "; halve the diameter first" : ""}.`, isC ? `$2 \\times ${R} = ${k}$, so $C = ${k}\\pi$ … keep the $\\pi$.` : `$${R}^2 = ${k}$; keep the $\\pi$.`],
        steps: [isC ? `$C = 2\\pi(${R}) = ${k}\\pi$` : `$A = \\pi(${R})^2 = ${k}\\pi$`], data: { mode, r: R, ask: isC ? "C" : "A" },
      };
    }
    // reverse
    const R = r.int(1, byL(level, [10, 12, 15, 15, 12]));
    const t = level <= 2 ? "C" : level <= 4 ? r.pick(["C", "A"]) : "C314";
    if (t === "C314") {
      const C = cl(2 * 3.14 * R);
      return {
        q: `A circle has circumference ${fmt(C)} ${U}. Using 3.14 for $\\pi$, find its radius.`, a: N(R), unit: U,
        hints: [`$C = 2\\pi r$, so $r = C \\div (2 \\times 3.14)$.`, `$${fmt(C)} \\div 6.28$`],
        steps: [`$r = ${fmt(C)} \\div 6.28 = ${R}$ ${U}`], data: { mode, C, pi: 3.14, ask: "r" },
      };
    }
    const askD = t === "C" && r.chance(0.5);
    return {
      q: t === "C" ? `A circle has circumference $${2 * R}\\pi$ ${U}. What is its ${askD ? "diameter" : "radius"}?` : `A circle has area $${R * R}\\pi$ ${U}². What is its radius?`,
      a: N(askD ? 2 * R : R), unit: U,
      hints: [t === "C" ? `$C = \\pi d$, so the diameter is the number in front of $\\pi$.` : `$A = \\pi r^2$, so $r^2 = ${R * R}$.`, t === "C" ? `$d = ${2 * R}$${askD ? "" : "; the radius is half of that"}.` : `$r = \\sqrt{${R * R}}$`],
      steps: [t === "C" ? `$d = ${2 * R}$, $r = ${R}$` : `$r = \\sqrt{${R * R}} = ${R}$`], data: { mode, t, k: t === "C" ? 2 * R : R * R, ask: askD ? "d" : "r" },
    };
  },
};

/* ============================================================ volume & surface area */

const piAns = (coef, U) => ({ kind: "expr", value: `${fStr(coef)}*pi`, vars: [], exact: true, noVars: true, display: `$${coef.d === 1 ? coef.n : T(coef)}\\pi$` });

G["m.volume"] = {
  lesson: lesson({
    cubeFrac: "The **volume** of a rectangular prism is $V = l \\times w \\times h$, even when the edges are fractions.\n\nYou can picture packing the prism with small cubes of side $\\frac{1}{2}$ (each has volume $\\frac{1}{8}$); the formula gives the same answer.\n\nChange mixed numbers to improper fractions, multiply numerators and denominators, then simplify.",
    prism: "**Volume** measures the space inside a solid, in cubic units.\n\nFor any prism, $V = B \\times h$: the area of the base times the height. For a rectangular prism, $V = l \\times w \\times h$.\n\nIf the volume is known, a missing edge is $V$ divided by the product of the other two.",
    triPrism: "A **triangular prism** has two identical triangular bases. Its volume is the triangle's area times the prism's length:\n\n$V = \\left(\\frac{1}{2} b h\\right) \\times \\ell$.\n\nBe careful to use the triangle's height (perpendicular to its base), not a slanted side.",
    cyl: "A **cylinder** is like a prism with a circular base: $V = \\pi r^2 h$.\n\nSquare the radius, multiply by the height, and keep $\\pi$ (exact answer) or multiply by 3.14 (approximate answer).",
    cone: "A **cone** holds exactly one third of the cylinder with the same base and height:\n\n$V = \\frac{1}{3}\\pi r^2 h$.\n\nWork out $r^2 h$, divide by 3, and attach $\\pi$.",
    sphere: "The volume of a **sphere** of radius $r$ is $V = \\frac{4}{3}\\pi r^3$.\n\nCube the radius, multiply by 4, divide by 3, and attach $\\pi$. If the diameter is given, halve it first.",
    _: "Volume.",
  }),
  gen(r, level, p) {
    const solid = p.solid;
    const U = r.pick(["cm", "m", "in", "ft"]);
    if (solid === "cubeFrac") {
      const fr = () => { const d = r.pick([2, 4]); return fAdd(F(r.int(level >= 4 ? 1 : 0, byL(level, [3, 4, 4, 4, 5]))), F(r.int(1, d - 1), d)); };
      const nFrac = byL(level, [1, 1, 2, 3, 3]);
      const dims = [0, 1, 2].map((i) => (i < nFrac ? fr() : F(r.int(1, 8))));
      if (level === 1) dims[0] = F(r.int(1, 7) * 2 + 1, 2);
      r.shuffle(dims);
      const V = fMul(fMul(dims[0], dims[1]), dims[2]);
      return {
        q: `A rectangular prism measures $${TM(dims[0])}$ ${U} by $${TM(dims[1])}$ ${U} by $${TM(dims[2])}$ ${U}. What is its volume in cubic ${U}?`, a: QM(V), unit: `${U}³`,
        visual: { type: "solid", name: "prism", dims: { l: fVal(dims[0]), w: fVal(dims[1]), h: fVal(dims[2]) }, labels: { l: fStr(dims[0]), w: fStr(dims[1]), h: fStr(dims[2]) } },
        hints: [`$V = l \\times w \\times h$. Write mixed numbers as improper fractions: $${dims.map(T).join(", ")}$.`, `$${dims.map(T).join(" \\times ")}$`],
        steps: [`$V = ${dims.map(T).join(" \\times ")} = ${T(V)}${V.d !== 1 && V.n > V.d ? " = " + TM(V) : ""}$ ${U}³`], data: { solid, dims },
      };
    }
    if (solid === "prism") {
      const dd = () => (level === 3 || level === 4 ? cl(r.int(10, 120) / 10) : r.int(2, byL(level, [6, 12, 0, 0, 15])));
      const l = dd(), w = dd(), h = dd();
      const V = cl(l * w * h);
      if (level >= 5) {
        return {
          q: `A rectangular prism has volume ${V} ${U}³, length ${l} ${U} and width ${w} ${U}. What is its height?`, a: N(h), unit: U,
          hints: [`$V = lwh$, so $h = V \\div (lw)$.`, `$${V} \\div ${l * w}$`], steps: [`$h = ${V} \\div ${l * w} = ${h}$ ${U}`], data: { solid, l, w, V, ask: "h" },
        };
      }
      return {
        q: `Find the volume of a rectangular prism ${fmt(l)} ${U} long, ${fmt(w)} ${U} wide and ${fmt(h)} ${U} high.`, a: N(V), unit: `${U}³`,
        visual: { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: fmt(l), w: fmt(w), h: fmt(h) } },
        hints: [`$V = l \\times w \\times h$`, `$${fmt(l)} \\times ${fmt(w)} \\times ${fmt(h)}$`], steps: [`$V = ${fmt(V)}$ ${U}³`], data: { solid, l, w, h, ask: "V" },
      };
    }
    if (solid === "triPrism") {
      let b = r.int(2, byL(level, [8, 10, 12, 14, 16])), h = r.int(2, byL(level, [8, 10, 12, 14, 16])), L = level >= 4 ? cl(r.int(15, 150) / 10) : r.int(2, 15);
      const V = cl(b * h / 2 * L);
      return {
        q: `A triangular prism has a triangular base with base ${b} ${U} and height ${h} ${U}. The prism is ${fmt(L)} ${U} long. Find its volume.`, a: N(V), unit: `${U}³`,
        visual: { type: "solid", name: "prism", dims: { l: L, w: b, h } },
        hints: [`Area of the triangle: $\\frac{1}{2} \\times ${b} \\times ${h} = ${fmt(b * h / 2)}$.`, `Multiply by the length ${fmt(L)}.`],
        steps: [`$V = ${fmt(b * h / 2)} \\times ${fmt(L)} = ${fmt(V)}$ ${U}³`], data: { solid, b, h, L },
      };
    }
    // cyl, cone, sphere
    const exact = level <= 3;
    let R = r.int(1, byL(level, [6, 8, 10, 10, 12])), H = r.int(2, byL(level, [10, 12, 15, 15, 20]));
    if (solid === "cone" && exact && (R * R * H) % 3 !== 0 && level <= 2) H = 3 * r.int(1, 5);
    const giveD = level === 3 || level === 5;
    const coef = solid === "cyl" ? F(R * R * H) : solid === "cone" ? F(R * R * H, 3) : F(4 * R ** 3, 3);
    const approx = roundTo(fVal(coef) * 3.14, 1);
    const name = { cyl: "cylinder", cone: "cone", sphere: "sphere" }[solid];
    const dimTxt = (giveD ? `diameter ${2 * R}` : `radius ${R}`) + ` ${U}` + (solid === "sphere" ? "" : ` and height ${H} ${U}`);
    const formula = { cyl: "V = \\pi r^2 h", cone: "V = \\frac{1}{3}\\pi r^2 h", sphere: "V = \\frac{4}{3}\\pi r^3" }[solid];
    const sub = { cyl: `\\pi \\cdot ${R}^2 \\cdot ${H}`, cone: `\\frac{1}{3} \\pi \\cdot ${R}^2 \\cdot ${H}`, sphere: `\\frac{4}{3}\\pi \\cdot ${R}^3` }[solid];
    return {
      q: `Find the volume of a ${name} with ${dimTxt}. ` + (exact ? `Give an exact answer in terms of $\\pi$.` : `Use 3.14 for $\\pi$ and round to the nearest tenth.`),
      a: exact ? piAns(coef) : N(approx, { tol: 1e-9 }), unit: `${U}³`, keypad: exact ? "expr" : "num",
      visual: { type: "solid", name, dims: { r: R, h: H }, labels: { r: giveD ? `d = ${2 * R}` : `${R}`, h: `${H}` } },
      hints: [`$${formula}$` + (giveD ? `; the radius is half the diameter: ${R}.` : "."), `$V = ${sub}$`],
      steps: [`$V = ${sub} = ${T(coef)}\\pi$`].concat(exact ? [] : [`$\\approx ${T(coef)} \\times 3.14 \\approx ${fmt(approx)}$ ${U}³`]),
      data: { solid, r: R, h: H, exact },
    };
  },
};

G["m.surfaceArea"] = {
  lesson: lesson({
    prism: "The **surface area** of a solid is the total area of all its faces, like the amount of wrapping paper needed. Unfolding the solid into a **net** helps.\n\nA rectangular prism has three pairs of identical faces: $SA = 2lw + 2lh + 2wh$. A cube has 6 identical square faces: $SA = 6s^2$.\n\nAn open box (no lid) is missing one $l \\times w$ face.",
    triPrism: "For a **triangular prism**, add the two triangular bases and the three rectangular sides:\n\n$SA = 2 \\cdot \\left(\\frac{1}{2}ab\\right) + (a + b + c)\\,\\ell$ for a right-triangle base with sides $a, b, c$,\n\nbecause the three rectangles together are as wide as the triangle's perimeter.",
    cyl: "Unroll a **cylinder** and you get two circles and a rectangle. The rectangle's width is the circle's circumference.\n\n$SA = 2\\pi r^2 + 2\\pi r h$.\n\nExample: $r = 3$, $h = 5$: $18\\pi + 30\\pi = 48\\pi$.",
    _: "Surface area.",
  }),
  gen(r, level, p) {
    const solid = p.solid;
    const U = r.pick(["cm", "m", "in", "ft"]);
    if (solid === "cyl") {
      const R = r.int(1, byL(level, [5, 8, 10, 10, 12])), H = r.int(1, byL(level, [8, 10, 12, 15, 20]));
      const exact = level <= 3;
      const coef = F(2 * R * R + 2 * R * H);
      return {
        q: `Find the surface area of a closed cylinder with radius ${R} ${U} and height ${H} ${U}. ` + (exact ? `Give an exact answer in terms of $\\pi$.` : `Use 3.14 for $\\pi$ and round to the nearest tenth.`),
        a: exact ? piAns(coef) : N(roundTo(coef.n * 3.14, 1), { tol: 1e-9 }), unit: `${U}²`, keypad: exact ? "expr" : "num",
        visual: { type: "solid", name: "cylinder", dims: { r: R, h: H }, labels: { r: `${R}`, h: `${H}` } },
        hints: [`Two circles: $2\\pi r^2 = ${2 * R * R}\\pi$.`, `The curved side: $2\\pi r h = ${2 * R * H}\\pi$.`],
        steps: [`$SA = ${2 * R * R}\\pi + ${2 * R * H}\\pi = ${coef.n}\\pi$`].concat(exact ? [] : [`$\\approx ${fmt(roundTo(coef.n * 3.14, 1))}$ ${U}²`]), data: { solid, r: R, h: H, exact },
      };
    }
    if (solid === "triPrism" && level >= 3) {
      const [a, b, c] = triple(r, Math.min(level - 1, 3));
      const L = r.int(2, byL(level, [0, 0, 10, 15, 20]));
      const SA = a * b + (a + b + c) * L;
      return {
        q: `A triangular prism has right-triangle bases with sides ${a}, ${b} and ${c} ${U}. The prism is ${L} ${U} long. Find its surface area.`, a: N(SA), unit: `${U}²`,
        visual: { type: "solid", name: "prism", dims: { l: L, w: b, h: a } },
        hints: [`Two triangles: $2 \\times \\frac{1}{2} \\times ${a} \\times ${b} = ${a * b}$.`, `Three rectangles: $(${a} + ${b} + ${c}) \\times ${L} = ${(a + b + c) * L}$.`],
        steps: [`$SA = ${a * b} + ${(a + b + c) * L} = ${SA}$ ${U}²`], data: { solid, a, b, c, L },
      };
    }
    const cube = level === 1 || (solid === "prism" && level === 2 && r.chance(0.5));
    if (cube) {
      const s = r.int(2, 12);
      return {
        q: `Find the surface area of a cube with edges ${s} ${U} long.`, a: N(6 * s * s), unit: `${U}²`,
        visual: { type: "solid", name: "cube", dims: { l: s, w: s, h: s }, labels: { l: `${s}` } },
        hints: [`A cube has 6 identical square faces.`, `One face: $${s}^2 = ${s * s}$.`], steps: [`$SA = 6 \\times ${s * s} = ${6 * s * s}$ ${U}²`], data: { solid: "cube", s },
      };
    }
    const dd = () => (level === 4 ? cl(r.int(10, 99) / 10) : r.int(2, byL(level, [8, 10, 12, 0, 15])));
    const l = dd(), w = dd(), h = dd();
    const open = level >= 5 && solid === "prism";
    const SA = cl(open ? l * w + 2 * l * h + 2 * w * h : 2 * (l * w + l * h + w * h));
    return {
      q: `Find the surface area of ${open ? "an open box (no lid)" : "a rectangular prism"} ${fmt(l)} ${U} long, ${fmt(w)} ${U} wide and ${fmt(h)} ${U} high.`, a: N(SA), unit: `${U}²`,
      visual: { type: "solid", name: "prism", dims: { l, w, h }, labels: { l: fmt(l), w: fmt(w), h: fmt(h) } },
      hints: [`Face areas: $lw = ${fmt(l * w)}$, $lh = ${fmt(l * h)}$, $wh = ${fmt(w * h)}$.`, open ? `There is only one $l \\times w$ face (the bottom).` : `Each face appears twice.`],
      steps: [open ? `$SA = ${fmt(l * w)} + 2(${fmt(l * h)}) + 2(${fmt(w * h)}) = ${fmt(SA)}$` : `$SA = 2(${fmt(l * w)} + ${fmt(l * h)} + ${fmt(w * h)}) = ${fmt(SA)}$`], data: { solid: open ? "open" : "prism", l, w, h },
    };
  },
};

/* ============================================================ statistics */

const sum = (a) => a.reduce((s, x) => s + x, 0);
const sorted = (a) => a.slice().sort((x, y) => x - y);
function median(a) { const s = sorted(a), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
function quartiles(a) { const s = sorted(a), n = s.length, h = Math.floor(n / 2); return [median(s.slice(0, h)), median(s), median(s.slice(n - h))]; }
function valsWithMean(r, n, M, lo, hi) {
  for (let t = 0; t < 200; t++) {
    const v = Array.from({ length: n - 1 }, () => r.int(lo, hi));
    const last = n * M - sum(v);
    if (last >= lo && last <= hi) { v.push(last); return r.shuffle(v); }
  }
  return Array.from({ length: n }, () => M);
}
const CTX_STATS = ["quiz scores", "minutes spent reading", "goals scored per game", "daily high temperatures (°C)", "plant heights (cm)", "points in a video game", "pages read"];
const listTex = (v) => v.map((x) => fmt(x)).join(",\\; ");

G["m.stats"] = {
  lesson: lesson({
    mean: "The **mean** (average) shares the total equally: add all the values, then divide by how many there are.\n\n$\\text{mean} = \\dfrac{\\text{sum of values}}{\\text{number of values}}$.\n\nExample: 4, 7, 10: sum 21, three values, mean 7.",
    median: "The **median** is the middle value when the data are in order.\n\n• Odd number of values: the single middle one.\n• Even number: the mean of the two middle values.\n\nAlways sort the data first. The median is not pulled around by extreme values the way the mean is.",
    modeRange: "The **mode** is the value that appears most often (there can be none, one, or several).\n\nThe **range** measures spread: $\\text{range} = \\text{maximum} - \\text{minimum}$.\n\nExample: 3, 5, 5, 8, 12: mode 5, range $12 - 3 = 9$.",
    mad: "The **mean absolute deviation** (MAD) is the average distance of the data from the mean.\n\n1. Find the mean.\n2. Find each value's distance from the mean (ignore signs).\n3. Find the mean of those distances.\n\nA small MAD means the data are bunched close to the mean.",
    iqr: "**Quartiles** split ordered data into four equal parts. $Q_2$ is the median; $Q_1$ is the median of the lower half and $Q_3$ the median of the upper half. (With an odd count, leave the middle value out of both halves.)\n\nThe **interquartile range** is $\\text{IQR} = Q_3 - Q_1$: the spread of the middle half of the data.",
    missing: "If you know the mean you want and all values but one, work backwards:\n\n1. Required total $= \\text{mean} \\times \\text{number of values}$.\n2. Missing value $=$ required total $-$ sum of the known values.\n\nExample: to average 80 over 4 tests with 75, 82, 79 so far, you need $320 - 236 = 84$.",
    _: "Statistics.",
  }),
  gen(r, level, p) {
    const stat = p.stat;
    const ctx = r.pick(CTX_STATS);
    const neg = level >= 5 && ctx.includes("temperatures");
    const lo = neg ? -10 : 1, hi = byL(level, [12, 20, 40, 60, 90]);
    if (stat === "mean" || stat === "missing") {
      const n = byL(level, [3, 5, 6, 6, 8]);
      if (stat === "mean") {
        let vals = level === 4 ? Array.from({ length: n }, () => r.int(lo, hi)) : valsWithMean(r, n, r.int(lo + 3, hi - 3), lo, hi);
        if (level === 4) { while (!isIntish(sum(vals) / n * 100)) vals[0]++; }
        const m = sum(vals) / n;
        return {
          q: `Find the mean of these ${ctx}: $${listTex(vals)}$${level === 4 ? " (the answer may be a decimal)" : ""}.`, a: N(m),
          hints: [`Add the values: the sum is ${sum(vals)}.`, `Divide by the number of values, ${n}.`],
          steps: [`Sum $= ${sum(vals)}$`, `Mean $= ${sum(vals)} \\div ${n} = ${fmt(m)}$`], data: { stat, vals },
        };
      }
      const M = r.int(lo + 5, hi - 5);
      const vals = valsWithMean(r, n, M, lo, hi);
      const known = vals.slice(0, n - 1);
      return {
        q: `${nm(r)} wants the mean of ${n} ${ctx} to be ${M}. The first ${n - 1} are $${listTex(known)}$. What must the last one be?`, a: N(vals[n - 1]),
        hints: [`The total needed is $${M} \\times ${n} = ${M * n}$.`, `The known values add to ${sum(known)}.`],
        steps: [`Needed total: ${M * n}. Known sum: ${sum(known)}.`, `Missing value $= ${M * n} - ${sum(known)} = ${vals[n - 1]}$`], data: { stat, known, target: M, n },
      };
    }
    if (stat === "median") {
      const n = byL(level, [5, 7, 6, 8, r.pick([9, 10])]);
      const vals = Array.from({ length: n }, () => r.int(lo, hi));
      const m = median(vals);
      return {
        q: `Find the median of these ${ctx}: $${listTex(vals)}$`, a: N(m),
        hints: [`Put the values in order: $${listTex(sorted(vals))}$.`, n % 2 ? `There are ${n} values, so the median is value number ${(n + 1) / 2}.` : `There are ${n} values, so average the ${n / 2}th and ${n / 2 + 1}th values.`],
        steps: [`Ordered: $${listTex(sorted(vals))}$`, `Median $= ${fmt(m)}$`], data: { stat, vals },
        visual: hi <= 20 && !neg ? { type: "lineplot", min: Math.min(...vals), max: Math.max(...vals), values: vals, label: ctx } : undefined,
      };
    }
    if (stat === "modeRange") {
      const ask = level <= 1 ? "mode" : level === 2 ? "range" : r.pick(["mode", "range"]);
      const n = byL(level, [6, 7, 8, 9, 10]);
      const modeV = r.int(lo, hi);
      let vals = [modeV, modeV, modeV];
      const others = distinctInts(r, n - 3, lo, hi).filter((x) => x !== modeV);
      vals = vals.concat(others.slice(0, n - 3));
      while (vals.length < n) vals.push(hi + vals.length);
      r.shuffle(vals);
      const ans = ask === "mode" ? modeV : Math.max(...vals) - Math.min(...vals);
      return {
        q: `Find the ${ask} of these ${ctx}: $${listTex(vals)}$`, a: N(ans),
        hints: [ask === "mode" ? `Which value appears most often?` : `Find the largest and smallest values.`, ask === "mode" ? `Sorting helps: $${listTex(sorted(vals))}$.` : `Range = max − min = $${Math.max(...vals)} - ${paren(Math.min(...vals))}$.`],
        steps: [ask === "mode" ? `${modeV} appears 3 times, more than any other value.` : `$${Math.max(...vals)} - ${paren(Math.min(...vals))} = ${ans}$`], data: { stat, vals, ask },
      };
    }
    if (stat === "mad") {
      const n = byL(level, [4, 5, 5, 6, 8]);
      const vals = valsWithMean(r, n, r.int(5, byL(level, [12, 20, 30, 40, 60])), 1, byL(level, [16, 25, 40, 50, 80]));
      const m = sum(vals) / n;
      const devs = vals.map((v) => Math.abs(v - m));
      const mad = sum(devs) / n;
      return {
        q: `Find the mean absolute deviation (MAD) of: $${listTex(vals)}$${isIntish(mad) ? "" : " (the answer may be a decimal)"}`, a: N(mad),
        hints: [`The mean is $${sum(vals)} \\div ${n} = ${fmt(m)}$.`, `Distances from the mean: ${devs.map((d) => fmt(d)).join(", ")}. Find their mean.`],
        steps: [`Mean $= ${fmt(m)}$`, `Distances: ${devs.map((d) => fmt(d)).join(", ")} (sum ${fmt(sum(devs))})`, `MAD $= ${fmt(sum(devs))} \\div ${n} = ${fmt(mad)}$`], data: { stat, vals },
      };
    }
    // iqr
    const n = byL(level, [8, 8, 10, 12, r.pick([9, 11])]);
    const vals = Array.from({ length: n }, () => r.int(lo, hi));
    const [q1, , q3] = quartiles(vals);
    const s = sorted(vals), h = Math.floor(n / 2);
    return {
      q: `Find the interquartile range (IQR) of: $${listTex(vals)}$`, a: N(q3 - q1),
      hints: [`Order the data: $${listTex(s)}$.`, `Lower half: $${listTex(s.slice(0, h))}$; upper half: $${listTex(s.slice(n - h))}$${n % 2 ? " (the middle value is left out)" : ""}. Find the median of each.`],
      steps: [`$Q_1 = ${fmt(q1)}$, $Q_3 = ${fmt(q3)}$`, `IQR $= ${fmt(q3)} - ${fmt(q1)} = ${fmt(q3 - q1)}$`], data: { stat, vals },
    };
  },
};

G["m.boxplot"] = {
  lesson: lesson({
    read: "A **box plot** shows the five-number summary: minimum, $Q_1$, median, $Q_3$, maximum.\n\n• The box runs from $Q_1$ to $Q_3$ and holds the middle 50% of the data; the line inside is the median.\n• Each whisker holds about 25% of the data.\n• Range $= \\max - \\min$; IQR $= Q_3 - Q_1$ (the width of the box).",
    summary: "To build a box plot you need the **five-number summary**. Order the data, then find:\n\nminimum, $Q_1$ (median of the lower half), median, $Q_3$ (median of the upper half), maximum.\n\nWith an odd number of values, leave the median out of both halves.",
    outlier: "An **outlier** is a value far from the rest. A common test uses the IQR:\n\n• lower fence $= Q_1 - 1.5 \\times \\text{IQR}$\n• upper fence $= Q_3 + 1.5 \\times \\text{IQR}$\n\nAny value below the lower fence or above the upper fence is an outlier. (Use the median-of-halves method for quartiles.)",
    _: "Box plots.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "read") {
      const mn = r.int(0, 20), steps = [r.int(2, 10), r.int(2, 10), r.int(2, 10), r.int(2, 10)].map((x) => x * byL(level, [1, 1, 2, 2, 5]));
      const five = [mn]; steps.forEach((s) => five.push(five[five.length - 1] + s));
      const pool = byL(level, [["median", "min", "max"], ["q1", "q3", "median"], ["range", "iqr"], ["above-q3", "below-median", "between", "above-q1"], ["range", "iqr", "between", "above-q1"]]);
      const ask = r.pick(pool);
      const [a0, b0, c0, d0, e0] = five;
      const ans = { median: c0, min: a0, max: e0, q1: b0, q3: d0, range: e0 - a0, iqr: d0 - b0, "above-q3": 25, "below-median": 50, between: 50, "above-q1": 75 }[ask];
      const qtxt = { median: "What is the median?", min: "What is the minimum?", max: "What is the maximum?", q1: "What is the first quartile ($Q_1$)?", q3: "What is the third quartile ($Q_3$)?", range: "What is the range?", iqr: "What is the interquartile range?", "above-q3": `About what percent of the data is greater than ${d0}?`, "below-median": `About what percent of the data is less than ${c0}?`, between: `About what percent of the data is between ${b0} and ${d0}?`, "above-q1": `About what percent of the data is greater than ${b0}?` }[ask];
      return {
        q: `The box plot summarizes a data set. ${qtxt}`, a: N(ans), unit: ask.includes("-") || ask === "between" ? "%" : undefined,
        visual: { type: "boxplot", min: a0, q1: b0, med: c0, q3: d0, max: e0, axis: [Math.max(0, a0 - 5), e0 + 5] },
        hints: [`Read the five numbers: min ${a0}, $Q_1$ ${b0}, median ${c0}, $Q_3$ ${d0}, max ${e0}.`, ask.includes("-") || ask === "between" ? `Each of the four sections holds about 25% of the data.` : ask === "range" ? `Range = max − min.` : ask === "iqr" ? `IQR = $Q_3 - Q_1$.` : `Find the right line on the plot.`],
        steps: [`Answer: ${ans}${ask.includes("-") || ask === "between" ? "%" : ""}.`], data: { mode, five, ask },
      };
    }
    if (mode === "summary") {
      const n = byL(level, [7, 8, 9, 10, 11]);
      const vals = Array.from({ length: n }, () => r.int(1, byL(level, [20, 30, 50, 60, 99])));
      const ask = r.pick(byL(level, [["median"], ["median", "q1"], ["q1", "q3"], ["q1", "q3", "median"], ["q1", "q3"]]));
      const [q1, md, q3] = quartiles(vals);
      const ans = { q1, median: md, q3 }[ask];
      const s = sorted(vals), h = Math.floor(n / 2);
      return {
        q: `For a box plot of this data, what is ${ask === "median" ? "the median" : ask === "q1" ? "the first quartile $Q_1$" : "the third quartile $Q_3$"}? $${listTex(vals)}$`, a: N(ans),
        hints: [`Order the data: $${listTex(s)}$.`, ask === "median" ? `Find the middle value${n % 2 ? "" : " (average the two middle values)"}.` : `${ask === "q1" ? "Lower" : "Upper"} half: $${listTex(ask === "q1" ? s.slice(0, h) : s.slice(n - h))}$. Find its median.`],
        steps: [`${ask === "median" ? "Median" : ask === "q1" ? "$Q_1$" : "$Q_3$"} $= ${fmt(ans)}$`], data: { mode, vals, ask },
      };
    }
    // outlier
    for (let t = 0; t < 100; t++) {
      const n = byL(level, [7, 8, 9, 10, 11]) - 1;
      const base = r.int(10, 50), spread = byL(level, [6, 8, 10, 12, 15]);
      const vals = Array.from({ length: n }, () => base + r.int(0, spread));
      const hiSide = r.chance(0.7);
      const out = hiSide ? base + spread + r.int(3, 6) * spread : Math.max(0, base - r.int(3, 5) * spread);
      const all = r.shuffle(vals.concat([out]));
      const [q1, , q3] = quartiles(all), iqr = q3 - q1;
      const outs = all.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr);
      if (outs.length !== 1 || outs[0] !== out || iqr === 0) continue;
      const others = [...new Set(all.filter((v) => v !== out))];
      const pickOthers = [Math.min(...others), Math.max(...others), median(others)].filter((v, i, a) => a.indexOf(v) === i && Number.isInteger(v));
      while (pickOthers.length < 3) { const v = r.pick(others); if (!pickOthers.includes(v)) pickOthers.push(v); if (others.length < 3) break; }
      const ch = choice(r, String(out), pickOthers.map(String), 4);
      if (ch.choices.length < 3) continue;
      return {
        q: `Which value in this data set is an outlier (using the $1.5 \\times \\text{IQR}$ rule)? $${listTex(all)}$`, ...ch,
        hints: [`$Q_1 = ${fmt(q1)}$ and $Q_3 = ${fmt(q3)}$, so IQR $= ${fmt(iqr)}$.`, `Fences: $${fmt(q1)} - 1.5(${fmt(iqr)}) = ${fmt(q1 - 1.5 * iqr)}$ and $${fmt(q3)} + 1.5(${fmt(iqr)}) = ${fmt(q3 + 1.5 * iqr)}$.`],
        steps: [`Fences: ${fmt(q1 - 1.5 * iqr)} and ${fmt(q3 + 1.5 * iqr)}.`, `Only ${out} lies outside them.`], data: { mode, vals: all },
      };
    }
    // deterministic fallback
    const all = [12, 14, 15, 15, 16, 18, 19, 45];
    const ch = choice(r, "45", ["12", "19", "16"], 4);
    return { q: `Which value in this data set is an outlier (using the $1.5 \\times \\text{IQR}$ rule)? $${listTex(all)}$`, ...ch, hints: [`$Q_1 = 14.5$, $Q_3 = 18.5$, IQR $= 4$.`, `Fences: 8.5 and 24.5.`], steps: [`Only 45 lies outside the fences.`], data: { mode, vals: all } };
  },
};

G["m.dataDisplay"] = {
  lesson: lesson({
    lineplot: "A **dot plot** (line plot) puts one dot or ✕ above a number line for each data value. Stacks show how many times each value occurs.\n\nCount dots carefully: the total number of dots is the number of data values. You can read the mode (tallest stack), the median (middle dot) and compute the mean from the plot.",
    histogram: "A **histogram** groups data into equal-width intervals (bins) and draws a bar for how many values fall in each.\n\nTo answer questions, add the heights of the bars you need. You cannot read exact values from a histogram, only how many fall in each interval.",
    _: "Data displays.",
  }),
  gen(r, level, p) {
    if (p.kind === "lineplot") {
      const mn = r.int(0, 5), mx = mn + byL(level, [5, 6, 7, 8, 8]);
      const n = byL(level, [8, 10, 12, 14, 15]);
      let vals = Array.from({ length: n }, () => r.int(mn, mx));
      const ask = byL(level, ["count", "greater", "mode", "median", "mean"]);
      if (ask === "mode") { const m = r.int(mn, mx); vals = vals.concat([m, m, m, m]); }
      if (ask === "mean") { while (!isIntish(sum(vals) / vals.length)) vals[r.int(0, vals.length - 1)] = r.int(mn, mx); }
      const cnt = (v) => vals.filter((x) => x === v).length;
      const modes = () => { const mxC = Math.max(...vals.map(cnt)); return [...new Set(vals.filter((x) => cnt(x) === mxC))]; };
      if (ask === "mode" && modes().length > 1) return this.gen(r, level, p);
      const v = r.int(mn + 1, mx - 1);
      const label = r.pick(["Books read last month", "Pets per family", "Hours of sleep beyond 4", "Siblings", "Goals per match"]);
      const ans = { count: cnt(v), greater: vals.filter((x) => x > v).length, mode: modes()[0], median: median(vals), mean: sum(vals) / vals.length }[ask];
      const qt = { count: `How many data values equal ${v}?`, greater: `How many data values are greater than ${v}?`, mode: `What is the mode?`, median: `What is the median?`, mean: `What is the mean?` }[ask];
      return {
        q: `The dot plot shows "${label}". ${qt}`, a: N(ans),
        visual: { type: "lineplot", min: mn, max: mx, values: vals, label },
        hints: [`There are ${vals.length} dots in total.`, ask === "count" ? `Count the dots above ${v}.` : ask === "greater" ? `Count the dots to the right of ${v}.` : ask === "mode" ? `Find the tallest stack.` : ask === "median" ? `Find the middle dot(s) when counting from the left.` : `Multiply each value by its number of dots, add, and divide by ${vals.length}.`],
        steps: [`Answer: ${fmt(ans)}.`], data: { kind: "lineplot", vals, ask, v },
      };
    }
    const w = r.pick([5, 10, 20]), start = r.int(0, 5) * w, k = byL(level, [4, 5, 5, 6, 5]);
    const bins = Array.from({ length: k }, (_, i) => [start + i * w, start + (i + 1) * w]);
    let counts = bins.map(() => r.int(1, byL(level, [8, 10, 12, 15, 10])));
    const ask = byL(level, ["bin", "total", "atleast", "fewer", "percent"]);
    if (ask === "percent") { const tot = r.pick([20, 25, 50]); counts = counts.map(() => 1); let rest = tot - k; while (rest > 0) { counts[r.int(0, k - 1)]++; rest--; } }
    const i = r.int(1, k - 2);
    const total = sum(counts);
    const ans = { bin: counts[i], total, atleast: sum(counts.slice(i)), fewer: sum(counts.slice(0, i)), percent: counts[i] / total * 100 }[ask];
    const ctx = r.pick(["test scores", "minutes on a bus", "heights of seedlings (mm)", "ages of visitors"]);
    const qt = { bin: `How many values are in the interval ${bins[i][0]}–${bins[i][1]}?`, total: `How many values are there in total?`, atleast: `How many values are at least ${bins[i][0]}?`, fewer: `How many values are less than ${bins[i][0]}?`, percent: `What percent of the values are in the interval ${bins[i][0]}–${bins[i][1]}?` }[ask];
    return {
      q: `The histogram shows ${ctx}. Each interval includes its left end but not its right end. ${qt}`, a: N(ans), unit: ask === "percent" ? "%" : undefined,
      visual: { type: "histogram", bins, counts },
      hints: [`Bar heights from left to right: ${counts.join(", ")}.`, ask === "percent" ? `Divide the bar's count by the total (${total}) and multiply by 100.` : `Add the bars that match the question.`],
      steps: [`Answer: ${fmt(ans)}.`], data: { kind: "histogram", bins, counts, ask, i },
    };
  },
};

G["m.sampling"] = {
  lesson: lesson({
    predict: "A **random sample** gives every member of a population the same chance of being chosen, so it tends to represent the population well.\n\nIf a random sample shows a certain fraction with some property, predict the same fraction of the whole population:\n\n$\\text{prediction} = \\dfrac{\\text{count in sample}}{\\text{sample size}} \\times \\text{population}$.",
    compare: "To compare two groups, look at how far apart their centres are compared with their spread.\n\nDivide the difference of the means by the MAD (when both groups have a similar MAD). A result of 2 or more suggests a real, noticeable difference between the groups; a result under 1 means lots of overlap.",
    _: "Sampling.",
  }),
  gen(r, level, p) {
    if (p.mode === "predict") {
      for (let t = 0; t < 200; t++) {
        const s = r.pick(byL(level, [[10, 20, 25], [20, 25, 40, 50], [40, 50, 60, 80], [60, 75, 80, 120], [80, 120, 150, 200]]));
        const P = r.pick(byL(level, [[100, 200, 500], [400, 500, 600, 1000], [600, 800, 1200, 1500], [900, 1500, 2400, 3000], [1800, 2500, 3600, 4800, 6000]]));
        const c = r.int(1, s - 1);
        if ((c * P) % s !== 0) continue;
        const what = r.pick([["students", "prefer pizza for lunch"], ["voters", "support a new park"], ["shoppers", "use a reusable bag"], ["light bulbs", "are faulty"], ["trees", "show signs of disease"]]);
        const ans = c * P / s;
        return {
          q: `In a random sample of ${s} ${what[0]}, ${c} ${what[1]}. Predict how many of all ${commas(P)} ${what[0]} ${what[1]}.`, a: N(ans),
          hints: [`The fraction in the sample is $\\frac{${c}}{${s}}$.`, `Multiply that fraction by ${commas(P)}.`],
          steps: [`$\\dfrac{${c}}{${s}} \\times ${P} = ${ans}$`], data: { mode: "predict", s, c, P },
        };
      }
    }
    const mad = r.int(2, byL(level, [4, 5, 6, 8, 10]));
    const k = byL(level, [r.int(1, 4), r.int(1, 5), r.int(2, 9) / 2, r.int(2, 11) / 2, r.int(2, 16) / 4]);
    const mA = r.int(20, 80), mB = cl(mA + k * mad);
    return {
      q: `Group A has mean ${mA} and group B has mean ${fmt(mB)}. Both groups have a MAD of ${mad}. The difference between the means is how many MADs?`, a: N(k),
      hints: [`Difference of means: $${fmt(mB)} - ${mA} = ${fmt(mB - mA)}$.`, `Divide by the MAD, ${mad}.`],
      steps: [`$${fmt(mB - mA)} \\div ${mad} = ${fmt(k)}$`], data: { mode: "compare", mA, mB, mad },
    };
  },
};

/* ============================================================ probability */

G["m.prob"] = {
  lesson: lesson({
    simple: "The **probability** of an event measures how likely it is, from 0 (impossible) to 1 (certain).\n\nWhen all outcomes are equally likely:\n$P(\\text{event}) = \\dfrac{\\text{number of favourable outcomes}}{\\text{total number of outcomes}}$.\n\nExample: a bag with 3 red and 5 blue marbles: $P(\\text{red}) = \\frac{3}{8}$.",
    complement: "The **complement** of an event is \"the event does not happen\". The two probabilities always add to 1:\n\n$P(\\text{not } A) = 1 - P(A)$.\n\nExample: if $P(\\text{rain}) = 0.3$, then $P(\\text{no rain}) = 0.7$.",
    compound: "For **independent events** (one does not affect the other), multiply the probabilities:\n\n$P(A \\text{ and } B) = P(A) \\times P(B)$.\n\nExample: heads on a coin and a 6 on a die: $\\frac{1}{2} \\times \\frac{1}{6} = \\frac{1}{12}$.\n\nIf you draw *without replacement*, the second draw has one fewer item, so adjust the second fraction.",
    space: "The **sample space** is the set of all possible outcomes. A tree diagram or a list shows them.\n\n**Counting principle:** if one choice has $m$ options and another has $n$, together there are $m \\times n$ outcomes. With more choices, keep multiplying.",
    experimental: "**Theoretical probability** comes from reasoning about equally likely outcomes. **Experimental probability** comes from actually doing trials:\n\n$P_{\\text{exp}} = \\dfrac{\\text{times the event happened}}{\\text{number of trials}}$.\n\nWith more trials, the experimental probability usually gets closer to the theoretical one.",
    expected: "To **predict** how often an event will happen, multiply its probability by the number of trials:\n\n$\\text{expected count} = P(\\text{event}) \\times \\text{trials}$.\n\nExample: rolling a die 120 times, expect about $\\frac{1}{6} \\times 120 = 20$ fours.",
    _: "Probability.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    const COL = ["red", "blue", "green", "yellow", "purple"];
    const mkSituation = () => {
      const t = byL(level, ["bag", "bag", "spinner", "die", "word"]);
      if (t === "bag") { const cols = r.sample(COL, level === 1 ? 2 : 3); const counts = cols.map(() => r.int(1, byL(level, [6, 9]))); const outcomes = cols.flatMap((c, i) => Array(counts[i]).fill(c)); const target = r.pick(cols); return { outcomes, fav: [target], desc: `A bag holds ${cols.map((c, i) => `${counts[i]} ${c}`).join(", ").replace(/, ([^,]*)$/, " and $1")} marbles. One marble is picked at random.`, ev: `it is ${target}`, notEv: `it is not ${target}` }; }
      if (t === "spinner") { const k = r.pick([4, 5, 6, 8]); const cols = r.sample(COL, 3); const sections = Array.from({ length: k }, (_, i) => (i < 3 ? cols[i] : r.pick(cols))); r.shuffle(sections); const target = r.pick(cols); return { outcomes: sections, fav: [target], desc: `The spinner has ${k} equal sections.`, ev: `it lands on ${target}`, notEv: `it does not land on ${target}`, visual: { type: "spinner", sections } }; }
      if (t === "die") { const e = r.pick(["gt", "even", "prime", "mult3"]); const k = r.int(1, 4); const fav = [1, 2, 3, 4, 5, 6].filter((v) => (e === "gt" ? v > k : e === "even" ? v % 2 === 0 : e === "prime" ? [2, 3, 5].includes(v) : v % 3 === 0)).map(String); return { outcomes: ["1", "2", "3", "4", "5", "6"], fav, desc: `A fair six-sided die is rolled.`, ev: e === "gt" ? `the number is greater than ${k}` : e === "even" ? `the number is even` : e === "prime" ? `the number is prime` : `the number is a multiple of 3`, notEv: e === "gt" ? `the number is not greater than ${k}` : e === "even" ? `the number is not even` : e === "prime" ? `the number is not prime` : `the number is not a multiple of 3`, visual: { type: "dice", values: [6] } }; }
      const word = r.pick(["MISSISSIPPI", "BANANA", "PROBABILITY", "TENNESSEE", "COMMITTEE", "STATISTICS"]); const letter = r.pick([...new Set(word)]);
      return { outcomes: [...word], fav: [letter], desc: `Each letter of the word ${word} is written on a card, and one card is drawn at random.`, ev: `the letter is ${letter}`, notEv: `the letter is not ${letter}` };
    };
    if (mode === "simple" || mode === "complement") {
      if (mode === "complement" && (level === 2 || level === 3) && r.chance(0.5)) {
        const asPct = level === 3 && r.chance(0.5);
        const pr = asPct ? r.int(1, 99) : r.int(1, 99) / 100;
        const what = r.pick(["it rains tomorrow", "the bus is late", "a seed sprouts", "a team wins its next game"]);
        return {
          q: `The probability that ${what} is ${asPct ? `${pr}%` : fmt(pr)}. What is the probability that it does not happen? Give your answer as a ${asPct ? "percent" : "decimal"}.`,
          a: N(asPct ? 100 - pr : cl(1 - pr), { frac: !asPct }), unit: asPct ? "%" : undefined,
          hints: [`The probabilities of an event and its complement add to ${asPct ? "100%" : "1"}.`, `Compute $${asPct ? 100 : 1} - ${fmt(pr)}$.`],
          steps: [`$${asPct ? 100 : 1} - ${fmt(pr)} = ${fmt(asPct ? 100 - pr : cl(1 - pr))}$`], data: { mode, p: pr, pct: asPct },
        };
      }
      const s = mkSituation();
      const fav = s.outcomes.filter((o) => s.fav.includes(o)).length, tot = s.outcomes.length;
      const not = mode === "complement";
      const P = not ? F(tot - fav, tot) : F(fav, tot);
      return {
        q: `${s.desc} What is the probability that ${not ? s.notEv : s.ev}? Write a fraction in simplest form.`, a: Q(P), visual: s.visual,
        hints: [`There are ${tot} equally likely outcomes.`, not ? `${fav} outcome${fav > 1 ? "s" : ""} give the event, so ${tot - fav} do not.` : `${fav} of them are favourable.`],
        steps: [`$P = \\dfrac{${not ? tot - fav : fav}}{${tot}}${frac(not ? tot - fav : fav, tot).d !== tot ? " = " + T(P) : ""}$`], data: { mode, outcomes: s.outcomes, fav: s.fav, not },
      };
    }
    if (mode === "compound") {
      const kind = byL(level, ["coinDie", "spinners", "replace", "coins", "noreplace"]);
      let events, desc, ev;
      if (kind === "coinDie") { const k = r.int(1, 3); events = [{ fav: 1, total: 2 }, { fav: k, total: 6 }]; desc = `A coin is flipped and a die is rolled.`; ev = `heads and a number less than ${k + 1}`; }
      else if (kind === "spinners") { const a = r.int(3, 6), b = r.int(3, 8), fa = r.int(1, a - 1), fb = r.int(1, b - 1); events = [{ fav: fa, total: a }, { fav: fb, total: b }]; desc = `Spinner 1 has ${a} equal sections, ${fa} of them red. Spinner 2 has ${b} equal sections, ${fb} of them blue. Both are spun.`; ev = `red on spinner 1 and blue on spinner 2`; }
      else if (kind === "replace") { const g = r.int(1, 6), o = r.int(1, 8), t = g + o; events = [{ fav: g, total: t }, { fav: g, total: t }]; desc = `A box has ${g} green and ${o} orange tokens. A token is drawn, replaced, and a second token is drawn.`; ev = `both tokens are green`; }
      else if (kind === "coins") { const n = 3; events = Array.from({ length: n }, () => ({ fav: 1, total: 2 })); desc = `Three fair coins are flipped.`; ev = `all three land tails`; }
      else { const g = r.int(2, 6), o = r.int(2, 8), t = g + o; events = [{ fav: g, total: t }, { fav: g - 1, total: t - 1 }]; desc = `A box has ${g} green and ${o} orange tokens. Two tokens are drawn without replacement.`; ev = `both tokens are green`; }
      const P = events.reduce((acc, e) => fMul(acc, F(e.fav, e.total)), F(1));
      return {
        q: `${desc} What is the probability of ${ev}? Write a fraction in simplest form.`, a: Q(P),
        visual: kind === "coinDie" ? { type: "tree", levels: [["H", "T"], ["1", "2", "3", "4", "5", "6"]] } : kind === "coins" ? { type: "tree", levels: [["H", "T"], ["H", "T"], ["H", "T"]] } : undefined,
        hints: [kind === "noreplace" ? `After the first green token is taken, there are ${events[1].fav} green out of ${events[1].total}.` : `The events are independent: multiply their probabilities.`, `$${events.map((e) => `\\frac{${e.fav}}{${e.total}}`).join(" \\times ")}$`],
        steps: [`$P = ${events.map((e) => `\\frac{${e.fav}}{${e.total}}`).join(" \\times ")} = ${T(P)}$`], data: { mode, events },
      };
    }
    if (mode === "space") {
      const k = byL(level, [2, 2, 3, 3, 4]);
      const sizes = Array.from({ length: k }, () => r.int(2, byL(level, [3, 5, 5, 6, 8])));
      const items = ["shirts", "pairs of pants", "hats", "pairs of shoes"];
      const menu = ["starters", "main courses", "desserts", "drinks"];
      const use = r.chance(0.5) ? items : menu;
      const total = sizes.reduce((a, b) => a * b, 1);
      return {
        q: `${nm(r)} chooses one from each group: ${sizes.map((s, i) => `${s} ${use[i]}`).join(", ")}. How many different combinations are possible?`, a: N(total),
        visual: k === 2 && sizes[0] * sizes[1] <= 12 ? { type: "tree", levels: sizes.map((s, i) => Array.from({ length: s }, (_, j) => `${use[i][0].toUpperCase()}${j + 1}`)) } : undefined,
        hints: [`Use the counting principle: multiply the number of options in each group.`, `$${sizes.join(" \\times ")}$`],
        steps: [`$${sizes.join(" \\times ")} = ${total}$`], data: { mode, sizes },
      };
    }
    if (mode === "experimental") {
      const k = r.pick([3, 4, 5]);
      const labels = r.sample(COL, k);
      const trials = byL(level, [20, 30, 50, 60, 100]);
      const counts = labels.map(() => 1); let rest = trials - k; while (rest > 0) { counts[r.int(0, k - 1)]++; rest--; }
      const i = r.int(0, k - 1);
      const diff = level >= 4;
      const exp = F(counts[i], trials), theo = F(1, k);
      const ans = diff ? fAbs(fSub(exp, theo)) : exp;
      return {
        q: `A spinner with ${k} equal sections (${labels.join(", ")}) was spun ${trials} times. The table shows the results. ` + (diff ? `What is the difference between the experimental and the theoretical probability of ${labels[i]}? (Give a positive fraction.)` : `What is the experimental probability of landing on ${labels[i]}?`),
        a: Q(ans), visual: { type: "table", head: ["Colour", "Times"], rows: labels.map((l, j) => [l, counts[j]]) },
        hints: [`Experimental probability: $\\frac{${counts[i]}}{${trials}}$.`, diff ? `Theoretical probability: $\\frac{1}{${k}}$. Subtract the smaller from the larger.` : `Simplify the fraction.`],
        steps: [`$P_{\\text{exp}} = \\dfrac{${counts[i]}}{${trials}} = ${T(exp)}$`].concat(diff ? [`$\\left|${T(exp)} - ${T(theo)}\\right| = ${T(ans)}$`] : []), data: { mode, counts, trials, i, k, diff },
      };
    }
    // expected
    const s = r.pick(byL(level, [["coin"], ["coin", "die"], ["die", "spinner"], ["die", "spinner", "bag"], ["spinner", "bag"]]));
    let fav, total, desc, ev;
    if (s === "coin") { fav = 1; total = 2; desc = "A fair coin is flipped"; ev = "heads"; }
    else if (s === "die") { fav = r.int(1, 3); total = 6; desc = "A fair die is rolled"; ev = fav === 1 ? "a 6" : fav === 2 ? "a 5 or a 6" : "an even number"; }
    else if (s === "spinner") { total = r.pick([4, 5, 8, 10]); fav = r.int(1, total - 1); desc = `A spinner with ${total} equal sections, ${fav} of them red, is spun`; ev = "red"; }
    else { const g = r.int(1, 5), o = r.int(1, 7); fav = g; total = g + o; desc = `A marble is drawn from a bag of ${g} green and ${o} white marbles and put back,`; ev = "green"; }
    const trials = total * r.int(byL(level, [5, 10, 10, 20, 20]), byL(level, [20, 30, 50, 60, 100])) / gcd(fav, total) * (gcd(fav, total) === 1 ? 1 : 1);
    const ans = fav * trials / total;
    return {
      q: `${desc} ${trials} times. About how many times should you expect ${ev}?`, a: N(ans),
      hints: [`$P(\\text{${ev.replace(/^an? /, "")}}) = \\frac{${fav}}{${total}}$.`, `Multiply by the number of trials: $\\frac{${fav}}{${total}} \\times ${trials}$.`],
      steps: [`$\\dfrac{${fav}}{${total}} \\times ${trials} = ${fmt(ans)}$`], data: { mode, fav, total, trials },
    };
  },
};

/* ============================================================ bivariate data */

function corr(pts) {
  const n = pts.length, mx = sum(pts.map((q) => q[0])) / n, my = sum(pts.map((q) => q[1])) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

G["m.scatter"] = {
  lesson: lesson({
    assoc: "A **scatter plot** shows pairs of data as points. Look at the overall pattern:\n\n• **Positive association**: as $x$ increases, $y$ tends to increase (points rise to the right).\n• **Negative association**: as $x$ increases, $y$ tends to decrease.\n• **No association**: no clear pattern, the points are scattered everywhere.\n\nIf the points lie close to a straight line, the association is **linear**.",
    predict: "A **line of best fit** (trend line) passes close to most points of a scatter plot. Its equation $y = mx + b$ lets you **predict**: substitute an $x$-value and calculate $y$.\n\nPredictions are most reliable inside the range of the data.",
    slope: "The **slope** of a trend line is the predicted change in $y$ for each increase of 1 in $x$. Find it from two points on the line: $m = \\dfrac{y_2 - y_1}{x_2 - x_1}$.\n\nExample: if a line through $(2, 60)$ and $(6, 80)$ models test score vs. hours studied, each extra hour predicts 5 more points.",
    _: "Scatter plots.",
  }),
  gen(r, level, p) {
    const mode = p.mode;
    if (mode === "assoc") {
      const kind = r.pick(["Positive association", "Negative association", "No association"]);
      const n = byL(level, [10, 12, 12, 14, 15]);
      const noise = byL(level, [1, 2, 3, 3, 4]);
      let pts;
      for (let t = 0; t < 200; t++) {
        const m = (kind === "Negative association" ? -1 : 1) * r.int(1, 3) / 2;
        pts = Array.from({ length: n }, () => { const x = r.int(1, 20); const y = kind === "No association" ? r.int(1, 20) : Math.round(m * x + 10 + r.int(-noise, noise) * 1.0); return [x, y]; });
        const c = corr(pts);
        if (kind === "Positive association" ? c > 0.7 : kind === "Negative association" ? c < -0.7 : Math.abs(c) < 0.25) break;
      }
      const ch = choice(r, kind, ["Positive association", "Negative association", "No association"], 3);
      return {
        q: `What kind of association does the scatter plot show?`, ...ch, visual: { type: "scatter", points: pts },
        hints: [`Follow the points from left to right.`, `Do they rise, fall, or show no pattern?`],
        steps: [`The points ${kind === "Positive association" ? "rise" : kind === "Negative association" ? "fall" : "show no clear trend"} from left to right: ${kind.toLowerCase()}.`], data: { mode, points: pts },
      };
    }
    if (mode === "predict") {
      const m = r.pick(byL(level, [[1, 2, 3], [2, 3, 0.5, 4], [1.5, 2.5, -2, 0.5], [-1.5, 2.5, 0.8, 1.2], [-0.8, 1.25, 2.4, -3.5]]));
      const b = r.int(5, 40), x = r.int(2, 25);
      const y = cl(m * x + b);
      const ctx = r.pick([["hours studied", "test score"], ["temperature (°C)", "drinks sold"], ["age of a car (years)", "value (thousand dollars)"], ["minutes of exercise", "calories burned"]]);
      const pts = Array.from({ length: 10 }, () => { const xx = r.int(1, 25); return [xx, cl(m * xx + b + r.int(-3, 3))]; });
      return {
        q: `A trend line for ${ctx[1]} ($y$) against ${ctx[0]} ($x$) is $y = ${fmt(m)}x + ${b}$. Predict $y$ when $x = ${x}$.`, a: N(y),
        visual: { type: "scatter", points: pts, line: { m, b } },
        hints: [`Substitute $x = ${x}$ into the equation.`, `$${fmt(m)} \\times ${x} + ${b}$`],
        steps: [`$y = ${fmt(m)}(${x}) + ${b} = ${fmt(y)}$`], data: { mode, m, b, x },
      };
    }
    const m = level <= 2 ? F(r.int(1, 6)) : level <= 4 ? F(r.nz(-8, 8), r.pick([1, 2, 4])) : F(r.nz(-15, 15), r.pick([2, 3, 4, 5]));
    const x1 = r.int(0, 4) * m.d, dx = m.d * r.int(1, 3), b = r.int(20, 60);
    const P1 = [x1, fVal(fAdd(fMul(m, F(x1)), F(b)))], P2 = [x1 + dx, fVal(fAdd(fMul(m, F(x1 + dx)), F(b)))];
    const ctx = r.pick([["hours practised", "points scored"], ["weeks", "plant height (cm)"], ["price (\\$)", "number sold"]]);
    return {
      q: `A trend line modelling ${ctx[1]} against ${ctx[0]} passes through $${pt(P1)}$ and $${pt(P2)}$. What is its slope (the predicted change in ${ctx[1]} for each extra unit of ${ctx[0]})?`, a: Q(m),
      hints: [`$m = \\dfrac{y_2 - y_1}{x_2 - x_1}$`, `$\\dfrac{${fmt(P2[1])} - ${fmt(P1[1])}}{${P2[0]} - ${P1[0]}}$`],
      steps: [`$m = \\dfrac{${fmt(P2[1] - P1[1])}}{${dx}} = ${T(m)}$`], data: { mode, pts: [P1, P2] },
    };
  },
};

G["m.bivariate"] = {
  lesson: lesson({
    missing: "A **two-way table** counts data sorted by two categories at once. Each row and column has a total, and the corner holds the grand total.\n\nEvery row adds across to its row total and every column adds down to its column total, so a missing cell is a total minus the cells you know.",
    relfreq: "A **relative frequency** is a count divided by a total.\n\n• Divide by the **grand total** for \"what fraction of everyone…\".\n• Divide by a **row total** (or column total) for \"of those who…, what fraction…\". This is a conditional relative frequency.\n\nRead the question carefully to choose the right total.",
    _: "Two-way tables.",
  }),
  gen(r, level, p) {
    const C = r.pick([[["Plays a sport", "No sport"], ["Has a pet", "No pet"], "students"], [["Grade 7", "Grade 8"], ["Walks to school", "Rides"], "students"], [["Adults", "Children"], ["Liked the film", "Did not"], "viewers"], [["Morning", "Evening"], ["Tea", "Coffee"], "customers"]]);
    const [rowsN, colsN, who] = C;
    let cells;
    if (p.mode === "relfreq" && level === 4) {
      const tot = r.pick([20, 25, 50, 100]);
      const v = [1, 1, 1, 1]; let rest = tot - 4; while (rest > 0) { v[r.int(0, 3)]++; rest--; }
      cells = [[v[0], v[1]], [v[2], v[3]]];
    } else cells = [[r.int(2, byL(level, [12, 20, 30, 40, 60])), r.int(2, byL(level, [12, 20, 30, 40, 60]))], [r.int(2, byL(level, [12, 20, 30, 40, 60])), r.int(2, byL(level, [12, 20, 30, 40, 60]))]];
    const full = [[cells[0][0], cells[0][1], cells[0][0] + cells[0][1]], [cells[1][0], cells[1][1], cells[1][0] + cells[1][1]], [cells[0][0] + cells[1][0], cells[0][1] + cells[1][1], sum(cells.flat())]];
    const head = ["", colsN[0], colsN[1], "Total"];
    const rowLabels = [rowsN[0], rowsN[1], "Total"];
    if (p.mode === "missing") {
      const hides = level <= 2 ? [[0, 0], [0, 1], [1, 0], [1, 1]] : [[0, 0], [1, 1], [2, 0], [0, 2], [2, 2]];
      const [hr, hc] = r.pick(hides);
      const second = level >= 4 ? r.pick([[0, 0], [0, 1], [1, 0], [1, 1]].filter(([a, b]) => a !== hr && b !== hc)) : null;
      const rows = full.map((row, i) => [rowLabels[i]].concat(row.map((v, j) => ((i === hr && j === hc) ? "?" : second && i === second[0] && j === second[1] ? "" : String(v)))));
      return {
        q: `The two-way table shows ${who}. What number belongs in the cell marked **?**`, a: N(full[hr][hc]),
        visual: { type: "table", head, rows },
        hints: [`Each row adds up to its total, and each column adds up to its total.`, `Use a row or column where the other numbers are known.`],
        steps: [`The missing value is ${full[hr][hc]}.`], data: { mode: "missing", cells, hide: [hr, hc] },
      };
    }
    const rows = full.map((row, i) => [rowLabels[i]].concat(row.map(String)));
    const i = r.int(0, 1), j = r.int(0, 1);
    if (level >= 5) {
      const byRow = r.chance(0.5), den = byRow ? full[i][2] : full[2][j];
      const exact = cells[i][j] / den * 100, ans = roundTo(exact, 1);
      return {
        q: `The two-way table shows ${who}. ${byRow ? `Of the ${who} in the group "${rowsN[i]}", what percent are "${colsN[j]}"?` : `Of the ${who} in the group "${colsN[j]}", what percent are "${rowsN[i]}"?`} Round to the nearest tenth of a percent.`, a: N(ans, { tol: 1e-9 }), unit: "\\%",
        visual: { type: "table", head, rows },
        hints: [`This is a conditional relative frequency: divide by the ${byRow ? "row" : "column"} total, ${den}, not the grand total.`, `$\\frac{${cells[i][j]}}{${den}} \\times 100$, then round.`],
        steps: [`$\\dfrac{${cells[i][j]}}{${den}} \\times 100 \\approx ${fmt(ans)}\\%$`], data: { mode: "relfreq", cells, ask: { type: byRow ? "rowpct" : "colpct", i, j } },
      };
    }
    if (level >= 4) {
      const ans = cells[i][j] / full[2][2] * 100;
      return {
        q: `The two-way table shows ${who}. What percent of all ${who} are in the group "${rowsN[i]}" and "${colsN[j]}"?`, a: N(ans), unit: "%",
        visual: { type: "table", head, rows },
        hints: [`Divide the cell by the grand total: $\\frac{${cells[i][j]}}{${full[2][2]}}$.`, `Multiply by 100.`],
        steps: [`$\\dfrac{${cells[i][j]}}{${full[2][2]}} \\times 100 = ${fmt(ans)}\\%$`], data: { mode: "relfreq", cells, ask: { type: "totalpct", i, j } },
      };
    }
    const type = level <= 1 ? "total" : level === 2 ? "row" : r.pick(["row", "col"]);
    const den = type === "total" ? full[2][2] : type === "row" ? full[i][2] : full[2][j];
    const ans = F(cells[i][j], den);
    const qt = type === "total" ? `What fraction of all ${who} are "${rowsN[i]}" and "${colsN[j]}"?` : type === "row" ? `Of the ${who} in the group "${rowsN[i]}", what fraction are "${colsN[j]}"?` : `Of the ${who} in the group "${colsN[j]}", what fraction are "${rowsN[i]}"?`;
    return {
      q: `The two-way table shows ${who}. ${qt} Write a fraction in simplest form.`, a: Q(ans), visual: { type: "table", head, rows },
      hints: [`Which total do you divide by? Here it is the ${type === "total" ? "grand total" : type === "row" ? "row total" : "column total"}, ${den}.`, `$\\frac{${cells[i][j]}}{${den}}$, then simplify.`],
      steps: [`$\\dfrac{${cells[i][j]}}{${den}} = ${T(ans)}$`], data: { mode: "relfreq", cells, ask: { type, i, j } },
    };
  },
};

/* ============================================================ skills */

const S = (id, name, grade, subject, topic, std, gen, params, extra) => ({ id, name, grade, subject, topic, std, gen, params, ...(extra || {}) });

export const SKILLS = [
  // ---------------- Grade 6
  S("g6-ratio-simplify", "Write ratios in simplest form", "6", "ratios", "Ratios", "6.RP.A.1", "m.ratio", { mode: "simplify" }, { keywords: ["ratio", "simplify"] }),
  S("g6-ratio-equivalent", "Equivalent ratios", "6", "ratios", "Ratios", "6.RP.A.3a", "m.ratio", { mode: "equiv" }, { keywords: ["equivalent ratio", "proportion"] }),
  S("g6-ratio-part-whole", "Part-to-whole ratios", "6", "ratios", "Ratios", "6.RP.A.1", "m.ratio", { mode: "partWhole" }, { keywords: ["part to whole", "fraction of a group"] }),
  S("g6-ratio-tables", "Ratio tables", "6", "ratios", "Ratios", "6.RP.A.3a", "m.ratioTable", { mode: "table" }, { keywords: ["ratio table"] }),
  S("g6-ratio-tape", "Ratio problems with tape diagrams", "6", "ratios", "Ratios", "6.RP.A.3", "m.ratioTable", { mode: "tape" }, { keywords: ["tape diagram", "share in a ratio"] }),
  S("g6-unit-rate", "Find unit rates", "6", "ratios", "Rates", "6.RP.A.2", "m.unitRate", { mode: "rate" }, { keywords: ["unit rate", "speed", "per"] }),
  S("g6-unit-price", "Unit price", "6", "ratios", "Rates", "6.RP.A.3b", "m.unitRate", { mode: "price" }, { keywords: ["unit price", "cost per item"] }),
  S("g6-best-buy", "Compare unit prices (best buy)", "6", "ratios", "Rates", "6.RP.A.3b", "m.unitRate", { mode: "best" }, { keywords: ["better buy", "compare prices"] }),
  S("g6-percent-benchmark", "Benchmark percents (10%, 25%, 50% …)", "6", "ratios", "Percents", "6.RP.A.3c", "m.percent", { mode: "bench" }, { keywords: ["percent of", "mental math"], fact: true }),
  S("g6-percent-of", "Percent of a number", "6", "ratios", "Percents", "6.RP.A.3c", "m.percent", { mode: "of" }, { keywords: ["percent of a number"] }),
  S("g6-percent-what", "What percent is it?", "6", "ratios", "Percents", "6.RP.A.3c", "m.percent", { mode: "what" }, { keywords: ["find the percent"] }),
  S("g6-percent-whole", "Find the whole from a percent", "6", "ratios", "Percents", "6.RP.A.3c", "m.percent", { mode: "whole" }, { keywords: ["find the whole", "percent"] }),
  S("g6-frac-divide", "Divide fractions", "6", "fractions", "Fraction division", "6.NS.A.1", "m.fracDiv", { mode: "calc" }, { keywords: ["divide fractions", "reciprocal"] }),
  S("g6-frac-divide-word", "Fraction division word problems", "6", "fractions", "Fraction division", "6.NS.A.1", "m.fracDiv", { mode: "word" }, { keywords: ["how many fit", "fraction word problem"] }),
  S("g6-dec-add-sub", "Add and subtract decimals", "6", "fractions", "Decimal operations", "6.NS.B.3", "m.decimal", { ops: ["add", "sub"] }, { keywords: ["decimals", "line up decimal points"] }),
  S("g6-dec-multiply", "Multiply decimals", "6", "fractions", "Decimal operations", "6.NS.B.3", "m.decimal", { op: "mul" }, { keywords: ["multiply decimals"] }),
  S("g6-dec-divide", "Divide decimals", "6", "fractions", "Decimal operations", "6.NS.B.3", "m.decimal", { op: "div" }, { keywords: ["divide decimals"] }),
  S("g6-long-division", "Multi-digit division", "6", "operations", "Multi-digit operations", "6.NS.B.2", "m.decimal", { op: "longdiv" }, { keywords: ["long division"] }),
  S("g6-gcf", "Greatest common factor", "6", "number", "Factors and multiples", "6.NS.B.4", "m.gcfLcm", { mode: "gcf" }, { keywords: ["GCF", "HCF"] }),
  S("g6-lcm", "Least common multiple", "6", "number", "Factors and multiples", "6.NS.B.4", "m.gcfLcm", { mode: "lcm" }, { keywords: ["LCM"] }),
  S("g6-gcf-lcm-word", "GCF and LCM word problems", "6", "number", "Factors and multiples", "6.NS.B.4", "m.gcfLcm", { mode: "word" }, { keywords: ["GCF word problem", "LCM word problem"] }),
  S("g6-int-opposite", "Opposites of numbers", "6", "integers", "Integers and the number line", "6.NS.C.6a", "m.intLine", { mode: "opposite" }, { keywords: ["opposite", "negative"] }),
  S("g6-abs-value", "Absolute value", "6", "integers", "Integers and the number line", "6.NS.C.7c", "m.intLine", { mode: "abs" }, { keywords: ["absolute value", "distance from zero"] }),
  S("g6-rational-compare", "Compare rational numbers", "6", "integers", "Integers and the number line", "6.NS.C.7a", "m.intLine", { mode: "compare" }, { keywords: ["compare negatives"] }),
  S("g6-rational-order", "Order rational numbers", "6", "integers", "Integers and the number line", "6.NS.C.7b", "m.intLine", { mode: "order" }, { keywords: ["order numbers", "least to greatest"] }),
  S("g6-numberline-read", "Read points on a number line", "6", "integers", "Integers and the number line", "6.NS.C.6c", "m.intLine", { mode: "read" }, { keywords: ["number line"] }),
  S("g6-quadrants", "Quadrants and reflections of points", "6", "integers", "Coordinate plane", "6.NS.C.6b", "m.coordPlane", { mode: "quadrant" }, { keywords: ["quadrant", "coordinate plane"] }),
  S("g6-coord-distance", "Distance on the coordinate plane", "6", "geometry", "Coordinate plane", "6.NS.C.8", "m.coordPlane", { mode: "dist" }, { keywords: ["distance between points", "same x"] }),
  S("g6-perfect-squares", "Perfect squares", "6", "operations", "Exponents", "6.EE.A.1", "m.exponents", { mode: "square" }, { keywords: ["squares", "n squared"], fact: true }),
  S("g6-exponents", "Evaluate powers", "6", "algebra", "Exponents", "6.EE.A.1", "m.exponents", { mode: "eval" }, { keywords: ["exponent", "power"] }),
  S("g6-order-ops-exp", "Order of operations with exponents", "6", "algebra", "Exponents", "6.EE.A.2c", "m.exponents", { mode: "orderops" }, { keywords: ["order of operations", "PEMDAS", "BODMAS"] }),
  S("g6-write-expr", "Write expressions from words", "6", "algebra", "Expressions", "6.EE.A.2a", "m.writeExpr", {}, { keywords: ["write an expression", "translate words"] }),
  S("g6-evaluate-expr", "Evaluate expressions", "6", "algebra", "Expressions", "6.EE.A.2c", "m.evalExpr", { neg: false }, { keywords: ["substitute", "evaluate"] }),
  S("g6-like-terms", "Combine like terms", "6", "algebra", "Expressions", "6.EE.A.3", "m.likeTerms", { neg: false }, { keywords: ["like terms", "simplify"] }),
  S("g6-distributive", "Distributive property", "6", "algebra", "Expressions", "6.EE.A.3", "m.distribute", { mode: "expand" }, { keywords: ["distributive property", "expand"] }),
  S("g6-equivalent-expr", "Equivalent expressions", "6", "algebra", "Expressions", "6.EE.A.4", "m.distribute", { mode: "equiv" }, { keywords: ["equivalent expressions"] }),
  S("g6-one-step-add", "One-step equations: add and subtract", "6", "algebra", "Equations", "6.EE.B.7", "m.eqOneStep", { op: "add" }, { keywords: ["one-step equation"] }),
  S("g6-one-step-mult", "One-step equations: multiply and divide", "6", "algebra", "Equations", "6.EE.B.7", "m.eqOneStep", { op: "mul" }, { keywords: ["one-step equation"] }),
  S("g6-ineq-write", "Write inequalities", "6", "algebra", "Inequalities", "6.EE.B.8", "m.ineq", { mode: "write" }, { keywords: ["inequality", "number line"] }),
  S("g6-ineq-one-step", "Solve one-step inequalities", "6", "algebra", "Inequalities", "6.EE.B.8", "m.ineq", { mode: "solve1" }, { keywords: ["solve inequality"] }),
  S("g6-area-triangle", "Area of triangles", "6", "geometry", "Area", "6.G.A.1", "m.area", { shape: "tri" }, { keywords: ["area of a triangle"] }),
  S("g6-area-parallelogram", "Area of parallelograms", "6", "geometry", "Area", "6.G.A.1", "m.area", { shape: "para" }, { keywords: ["parallelogram area"] }),
  S("g6-area-trapezoid", "Area of trapezoids", "6", "geometry", "Area", "6.G.A.1", "m.area", { shape: "trap" }, { keywords: ["trapezoid area"] }),
  S("g6-area-composite", "Area of composite figures", "6", "geometry", "Area", "6.G.A.1", "m.area", { shape: "composite" }, { keywords: ["composite figure", "compound shape"] }),
  S("g6-area-coord", "Area of polygons on the coordinate plane", "6", "geometry", "Area", "6.G.A.3", "m.area", { shape: "coord" }, { keywords: ["polygon", "coordinate plane"] }),
  S("g6-volume-frac-edges", "Volume with fractional edges", "6", "geometry", "Volume and surface area", "6.G.A.2", "m.volume", { solid: "cubeFrac" }, { keywords: ["volume", "rectangular prism", "fractions"] }),
  S("g6-surface-area", "Surface area of prisms and cubes", "6", "geometry", "Volume and surface area", "6.G.A.4", "m.surfaceArea", { solid: "prism" }, { keywords: ["surface area", "net"] }),
  S("g6-mean", "Mean", "6", "data", "Statistics", "6.SP.B.5c", "m.stats", { stat: "mean" }, { keywords: ["average", "mean"] }),
  S("g6-median", "Median", "6", "data", "Statistics", "6.SP.B.5c", "m.stats", { stat: "median" }, { keywords: ["median", "middle"] }),
  S("g6-mode-range", "Mode and range", "6", "data", "Statistics", "6.SP.A.3", "m.stats", { stat: "modeRange" }, { keywords: ["mode", "range"] }),
  S("g6-mean-missing", "Find a missing value from the mean", "6", "data", "Statistics", "6.SP.B.5c", "m.stats", { stat: "missing" }, { keywords: ["missing value", "target average"] }),
  S("g6-mad", "Mean absolute deviation", "6", "data", "Statistics", "6.SP.B.5c", "m.stats", { stat: "mad" }, { keywords: ["MAD", "variability"] }),
  S("g6-iqr", "Interquartile range", "6", "data", "Statistics", "6.SP.B.5c", "m.stats", { stat: "iqr" }, { keywords: ["IQR", "quartiles"] }),
  S("g6-boxplot-read", "Read box plots", "6", "data", "Data displays", "6.SP.B.4", "m.boxplot", { mode: "read" }, { keywords: ["box plot", "box and whisker"] }),
  S("g6-boxplot-summary", "Five-number summary", "6", "data", "Data displays", "6.SP.B.4", "m.boxplot", { mode: "summary" }, { keywords: ["five-number summary", "quartiles"] }),
  S("g6-dot-plot", "Dot plots", "6", "data", "Data displays", "6.SP.B.4", "m.dataDisplay", { kind: "lineplot" }, { keywords: ["dot plot", "line plot"] }),
  S("g6-histogram", "Histograms", "6", "data", "Data displays", "6.SP.B.4", "m.dataDisplay", { kind: "histogram" }, { keywords: ["histogram", "frequency"] }),
  // ---------------- Grade 7
  S("g7-unit-rate-fractions", "Unit rates with fractions", "7", "ratios", "Proportional relationships", "7.RP.A.1", "m.unitRate", { mode: "fracRate" }, { keywords: ["complex fraction", "unit rate"] }),
  S("g7-const-prop-table", "Constant of proportionality from a table", "7", "ratios", "Proportional relationships", "7.RP.A.2b", "m.proportional", { mode: "kTable" }, { keywords: ["constant of proportionality", "k"] }),
  S("g7-const-prop-graph", "Constant of proportionality from a graph", "7", "ratios", "Proportional relationships", "7.RP.A.2b", "m.proportional", { mode: "kGraph" }, { keywords: ["proportional graph", "origin"] }),
  S("g7-prop-equation", "Write equations for proportional relationships", "7", "ratios", "Proportional relationships", "7.RP.A.2c", "m.proportional", { mode: "kEq" }, { keywords: ["y = kx"] }),
  S("g7-is-proportional", "Identify proportional relationships", "7", "ratios", "Proportional relationships", "7.RP.A.2a", "m.proportional", { mode: "isTable" }, { keywords: ["is it proportional"] }),
  S("g7-proportion-word", "Proportion word problems", "7", "ratios", "Proportional relationships", "7.RP.A.3", "m.proportional", { mode: "word" }, { keywords: ["proportion", "scale up"] }),
  S("g7-scale-drawing", "Scale drawings and maps", "7", "geometry", "Scale drawings", "7.G.A.1", "m.scale", {}, { keywords: ["scale drawing", "map scale"] }),
  S("g7-percent-change", "Percent increase and decrease", "7", "ratios", "Percent applications", "7.RP.A.3", "m.percentChange", { mode: "change" }, { keywords: ["percent change"] }),
  S("g7-percent-inc-dec", "Increase or decrease by a percent", "7", "ratios", "Percent applications", "7.RP.A.3", "m.percentChange", { mode: "incdec" }, { keywords: ["increase by percent", "multiplier"] }),
  S("g7-percent-error", "Percent error", "7", "ratios", "Percent applications", "7.RP.A.3", "m.percentChange", { mode: "error" }, { keywords: ["percent error"] }),
  S("g7-discount", "Discounts and sale prices", "7", "finance", "Percent applications", "7.RP.A.3", "m.percentMoney", { mode: "discount" }, { keywords: ["discount", "sale"] }),
  S("g7-sales-tax", "Sales tax", "7", "finance", "Percent applications", "7.RP.A.3", "m.percentMoney", { mode: "tax" }, { keywords: ["sales tax"] }),
  S("g7-tip", "Tips", "7", "finance", "Percent applications", "7.RP.A.3", "m.percentMoney", { mode: "tip" }, { keywords: ["tip", "gratuity"] }),
  S("g7-markup", "Markup", "7", "finance", "Percent applications", "7.RP.A.3", "m.percentMoney", { mode: "markup" }, { keywords: ["markup", "retail price"] }),
  S("g7-simple-interest", "Simple interest", "7", "finance", "Percent applications", "7.RP.A.3", "m.percentMoney", { mode: "interest" }, { keywords: ["simple interest", "I = Prt"] }),
  S("g7-int-add", "Add integers", "7", "integers", "Integer operations", "7.NS.A.1", "m.intOps", { op: "add" }, { keywords: ["adding negatives"], fact: true }),
  S("g7-int-sub", "Subtract integers", "7", "integers", "Integer operations", "7.NS.A.1c", "m.intOps", { op: "sub" }, { keywords: ["subtracting negatives"], fact: true }),
  S("g7-int-mult", "Multiply integers", "7", "integers", "Integer operations", "7.NS.A.2a", "m.intOps", { op: "mul" }, { keywords: ["multiplying negatives"], fact: true }),
  S("g7-int-div", "Divide integers", "7", "integers", "Integer operations", "7.NS.A.2b", "m.intOps", { op: "div" }, { keywords: ["dividing negatives"], fact: true }),
  S("g7-int-order-ops", "Order of operations with integers", "7", "integers", "Integer operations", "7.NS.A.3", "m.intOps", { op: "mixed" }, { keywords: ["order of operations", "negative numbers"] }),
  S("g7-rational-add-sub", "Add and subtract rational numbers", "7", "integers", "Rational number operations", "7.NS.A.1d", "m.ratOps", { mode: "addsub" }, { keywords: ["negative fractions", "negative decimals"] }),
  S("g7-rational-mult-div", "Multiply and divide rational numbers", "7", "integers", "Rational number operations", "7.NS.A.2c", "m.ratOps", { mode: "muldiv" }, { keywords: ["negative fractions"] }),
  S("g7-rational-word", "Rational number word problems", "7", "integers", "Rational number operations", "7.NS.A.3", "m.ratOps", { mode: "word" }, { keywords: ["temperature", "elevation", "balance"] }),
  S("g7-frac-to-dec", "Convert fractions to decimals", "7", "fractions", "Rational numbers", "7.NS.A.2d", "m.decExp", { mode: "toDec" }, { keywords: ["fraction to decimal"] }),
  S("g7-terminating-repeating", "Terminating or repeating decimals", "7", "fractions", "Rational numbers", "7.NS.A.2d", "m.decExp", { mode: "terminate" }, { keywords: ["repeating decimal", "terminating"] }),
  S("g7-evaluate-expr", "Evaluate expressions with negatives", "7", "algebra", "Expressions", "7.EE.B.3", "m.evalExpr", { neg: true }, { keywords: ["substitute negative"] }),
  S("g7-like-terms", "Combine like terms with negatives", "7", "algebra", "Expressions", "7.EE.A.1", "m.likeTerms", { neg: true }, { keywords: ["like terms"] }),
  S("g7-distributive-neg", "Expand with negative factors", "7", "algebra", "Expressions", "7.EE.A.1", "m.distribute", { mode: "expandNeg" }, { keywords: ["distribute negative"] }),
  S("g7-factor-gcf", "Factor out the GCF", "7", "algebra", "Expressions", "7.EE.A.1", "m.distribute", { mode: "factor" }, { keywords: ["factor", "GCF"] }),
  S("g7-two-step-eq", "Two-step equations", "7", "algebra", "Equations", "7.EE.B.4a", "m.eqTwoStep", { mode: "calc" }, { keywords: ["two-step equation"] }),
  S("g7-two-step-word", "Two-step equation word problems", "7", "algebra", "Equations", "7.EE.B.4a", "m.eqTwoStep", { mode: "word" }, { keywords: ["equation word problem"] }),
  S("g7-ineq-two-step", "Two-step inequalities", "7", "algebra", "Inequalities", "7.EE.B.4b", "m.ineq", { mode: "solve2" }, { keywords: ["flip the sign", "inequality"] }),
  S("g7-ineq-graph", "Graph inequality solutions", "7", "algebra", "Inequalities", "7.EE.B.4b", "m.ineq", { mode: "graph" }, { keywords: ["graph inequality", "open circle"] }),
  S("g7-ineq-word", "Inequality word problems", "7", "algebra", "Inequalities", "7.EE.B.4b", "m.ineq", { mode: "word" }, { keywords: ["at least", "at most"] }),
  S("g7-complementary", "Complementary angles", "7", "geometry", "Angle relationships", "7.G.B.5", "m.angles", { kind: "comp" }, { keywords: ["complement", "90 degrees"] }),
  S("g7-supplementary", "Supplementary angles", "7", "geometry", "Angle relationships", "7.G.B.5", "m.angles", { kind: "supp" }, { keywords: ["supplement", "linear pair"] }),
  S("g7-vertical", "Vertical angles", "7", "geometry", "Angle relationships", "7.G.B.5", "m.angles", { kind: "vert" }, { keywords: ["vertical angles"] }),
  S("g7-adjacent", "Adjacent angles", "7", "geometry", "Angle relationships", "7.G.B.5", "m.angles", { kind: "adjacent" }, { keywords: ["adjacent angles"] }),
  S("g7-angle-equation", "Solve for x with angle relationships", "7", "geometry", "Angle relationships", "7.G.B.5", "m.angles", { kind: "algebra" }, { keywords: ["angle equation"] }),
  S("g7-circumference", "Circumference", "7", "geometry", "Circles", "7.G.B.4", "m.circle", { mode: "circ" }, { keywords: ["circumference", "pi"] }),
  S("g7-circle-area", "Area of circles", "7", "geometry", "Circles", "7.G.B.4", "m.circle", { mode: "area" }, { keywords: ["area of a circle"] }),
  S("g7-circle-exact", "Circles in terms of pi", "7", "geometry", "Circles", "7.G.B.4", "m.circle", { mode: "exact" }, { keywords: ["exact answer", "in terms of pi"] }),
  S("g7-circle-reverse", "Radius from circumference or area", "7", "geometry", "Circles", "7.G.B.4", "m.circle", { mode: "reverse" }, { keywords: ["find the radius"] }),
  S("g7-volume-prism", "Volume of rectangular prisms", "7", "geometry", "Volume and surface area", "7.G.B.6", "m.volume", { solid: "prism" }, { keywords: ["volume"] }),
  S("g7-volume-tri-prism", "Volume of triangular prisms", "7", "geometry", "Volume and surface area", "7.G.B.6", "m.volume", { solid: "triPrism" }, { keywords: ["triangular prism"] }),
  S("g7-surface-area", "Surface area of prisms", "7", "geometry", "Volume and surface area", "7.G.B.6", "m.surfaceArea", { solid: "triPrism" }, { keywords: ["surface area", "triangular prism"] }),
  S("g7-sampling-predict", "Predict from a random sample", "7", "data", "Sampling and inference", "7.SP.A.2", "m.sampling", { mode: "predict" }, { keywords: ["random sample", "inference"] }),
  S("g7-compare-populations", "Compare populations with mean and MAD", "7", "data", "Sampling and inference", "7.SP.B.3", "m.sampling", { mode: "compare" }, { keywords: ["compare groups", "MAD"] }),
  S("g7-prob-simple", "Simple probability", "7", "data", "Probability", "7.SP.C.7a", "m.prob", { mode: "simple" }, { keywords: ["probability"] }),
  S("g7-prob-complement", "Complementary events", "7", "data", "Probability", "7.SP.C.5", "m.prob", { mode: "complement" }, { keywords: ["complement", "not"] }),
  S("g7-prob-compound", "Compound events", "7", "data", "Probability", "7.SP.C.8a", "m.prob", { mode: "compound" }, { keywords: ["independent events", "and"] }),
  S("g7-sample-space", "Sample spaces and counting", "7", "data", "Probability", "7.SP.C.8b", "m.prob", { mode: "space" }, { keywords: ["counting principle", "tree diagram"] }),
  S("g7-experimental-prob", "Experimental probability", "7", "data", "Probability", "7.SP.C.6", "m.prob", { mode: "experimental" }, { keywords: ["experimental", "relative frequency"] }),
  S("g7-prob-predict", "Predict outcomes with probability", "7", "data", "Probability", "7.SP.C.6", "m.prob", { mode: "expected" }, { keywords: ["expected number", "predict"] }),
  // ---------------- Grade 8
  S("g8-repeating-to-frac", "Repeating decimals to fractions", "8", "integers", "Real numbers", "8.NS.A.1", "m.decExp", { mode: "repeat" }, { keywords: ["repeating decimal", "bar notation"] }),
  S("g8-rational-irrational", "Rational and irrational numbers", "8", "integers", "Real numbers", "8.NS.A.1", "m.irrational", { mode: "classify" }, { keywords: ["irrational", "real numbers"] }),
  S("g8-estimate-roots", "Estimate square roots", "8", "integers", "Real numbers", "8.NS.A.2", "m.irrational", { mode: "estimate" }, { keywords: ["estimate square root"] }),
  S("g8-root-between", "Square roots between integers", "8", "integers", "Real numbers", "8.NS.A.2", "m.irrational", { mode: "between" }, { keywords: ["between which integers"] }),
  S("g8-exp-product", "Product rule for exponents", "8", "algebra", "Exponent rules", "8.EE.A.1", "m.expRules", { rule: "product" }, { keywords: ["multiply powers", "add exponents"] }),
  S("g8-exp-quotient", "Quotient rule for exponents", "8", "algebra", "Exponent rules", "8.EE.A.1", "m.expRules", { rule: "quotient" }, { keywords: ["divide powers"] }),
  S("g8-exp-power", "Power of a power", "8", "algebra", "Exponent rules", "8.EE.A.1", "m.expRules", { rule: "power" }, { keywords: ["power of a power"] }),
  S("g8-exp-zero-neg", "Zero and negative exponents", "8", "algebra", "Exponent rules", "8.EE.A.1", "m.expRules", { rule: "zeroneg" }, { keywords: ["negative exponent", "zero exponent"] }),
  S("g8-exp-mixed", "Mixed exponent rules", "8", "algebra", "Exponent rules", "8.EE.A.1", "m.expRules", { rule: "mixed" }, { keywords: ["simplify exponents"] }),
  S("g8-square-roots", "Square roots", "8", "integers", "Roots", "8.EE.A.2", "m.roots", { mode: "square" }, { keywords: ["square root"], fact: true }),
  S("g8-cube-roots", "Cube roots", "8", "integers", "Roots", "8.EE.A.2", "m.roots", { mode: "cube" }, { keywords: ["cube root"], fact: true }),
  S("g8-solve-powers", "Solve x² = p and x³ = p", "8", "algebra", "Roots", "8.EE.A.2", "m.roots", { mode: "solve" }, { keywords: ["square root equation"] }),
  S("g8-sci-write", "Write numbers in scientific notation", "8", "number", "Scientific notation", "8.EE.A.3", "m.sciNot", { mode: "toSci" }, { keywords: ["scientific notation"] }),
  S("g8-sci-standard", "Scientific notation to standard form", "8", "number", "Scientific notation", "8.EE.A.3", "m.sciNot", { mode: "toStd" }, { keywords: ["standard form"] }),
  S("g8-sci-compare", "Compare numbers in scientific notation", "8", "number", "Scientific notation", "8.EE.A.3", "m.sciNot", { mode: "compare" }, { keywords: ["compare scientific notation"] }),
  S("g8-sci-operations", "Multiply and divide in scientific notation", "8", "number", "Scientific notation", "8.EE.A.4", "m.sciNot", { mode: "muldiv" }, { keywords: ["operations scientific notation"] }),
  S("g8-multi-step-eq", "Multi-step equations", "8", "algebra", "Linear equations", "8.EE.C.7b", "m.eqMulti", { mode: "multi" }, { keywords: ["multi-step equation"] }),
  S("g8-vars-both-sides", "Variables on both sides", "8", "algebra", "Linear equations", "8.EE.C.7b", "m.eqMulti", { mode: "both" }, { keywords: ["variables on both sides"] }),
  S("g8-eq-fractions", "Equations with fractions and decimals", "8", "algebra", "Linear equations", "8.EE.C.7b", "m.eqMulti", { mode: "fractions" }, { keywords: ["clear fractions"] }),
  S("g8-num-solutions", "Number of solutions of an equation", "8", "algebra", "Linear equations", "8.EE.C.7a", "m.eqNumSol", {}, { keywords: ["no solution", "infinitely many"] }),
  S("g8-function-table", "Evaluate functions", "8", "algebra", "Functions", "8.F.A.1", "m.functions", { mode: "table" }, { keywords: ["function notation", "input output"] }),
  S("g8-is-function", "Is it a function?", "8", "algebra", "Functions", "8.F.A.1", "m.functions", { mode: "isFunc" }, { keywords: ["function", "relation"] }),
  S("g8-compare-functions", "Compare functions", "8", "algebra", "Functions", "8.F.A.2", "m.functions", { mode: "compare" }, { keywords: ["rate of change", "compare"] }),
  S("g8-linear-nonlinear", "Linear and nonlinear functions", "8", "algebra", "Functions", "8.F.A.3", "m.functions", { mode: "linear" }, { keywords: ["linear", "nonlinear"] }),
  S("g8-slope-points", "Slope from two points", "8", "algebra", "Slope and lines", "8.EE.B.6", "m.slope", { mode: "points" }, { keywords: ["slope", "rise over run"] }),
  S("g8-slope-table", "Slope from a table", "8", "algebra", "Slope and lines", "8.F.B.4", "m.slope", { mode: "table" }, { keywords: ["rate of change", "table"] }),
  S("g8-slope-graph", "Slope from a graph", "8", "algebra", "Slope and lines", "8.EE.B.5", "m.slope", { mode: "graph" }, { keywords: ["slope", "graph"] }),
  S("g8-y-intercept", "Find the y-intercept", "8", "algebra", "Slope and lines", "8.F.B.4", "m.lineEq", { mode: "intercept" }, { keywords: ["y-intercept", "initial value"] }),
  S("g8-slope-intercept", "Slope-intercept form from slope and a point", "8", "algebra", "Slope and lines", "8.F.B.4", "m.lineEq", { mode: "si" }, { keywords: ["y = mx + b"] }),
  S("g8-line-two-points", "Equation of a line through two points", "8", "algebra", "Slope and lines", "8.F.B.4", "m.lineEq", { mode: "points" }, { keywords: ["line through two points"] }),
  S("g8-line-table", "Equation of a line from a table", "8", "algebra", "Slope and lines", "8.F.B.4", "m.lineEq", { mode: "table" }, { keywords: ["linear function table"] }),
  S("g8-line-graph", "Equation of a line from a graph", "8", "algebra", "Slope and lines", "8.F.B.4", "m.lineEq", { mode: "graph" }, { keywords: ["graph to equation"] }),
  S("g8-system-substitution", "Systems by substitution", "8", "algebra", "Systems of equations", "8.EE.C.8b", "m.systems", { method: "sub" }, { keywords: ["system of equations", "substitution"] }),
  S("g8-system-elimination", "Systems by elimination", "8", "algebra", "Systems of equations", "8.EE.C.8b", "m.systems", { method: "elim" }, { keywords: ["elimination"] }),
  S("g8-system-graph", "Systems by graphing", "8", "algebra", "Systems of equations", "8.EE.C.8a", "m.systems", { method: "graph" }, { keywords: ["intersection", "graph"] }),
  S("g8-system-solutions", "Number of solutions of a system", "8", "algebra", "Systems of equations", "8.EE.C.8b", "m.systems", { method: "count" }, { keywords: ["parallel lines", "no solution"] }),
  S("g8-pythag-hyp", "Pythagorean theorem: hypotenuse", "8", "geometry", "Pythagorean theorem", "8.G.B.7", "m.pythag", { mode: "hyp" }, { keywords: ["Pythagoras", "hypotenuse"] }),
  S("g8-pythag-leg", "Pythagorean theorem: missing leg", "8", "geometry", "Pythagorean theorem", "8.G.B.7", "m.pythag", { mode: "leg" }, { keywords: ["Pythagoras", "leg"] }),
  S("g8-distance-points", "Distance between two points", "8", "geometry", "Pythagorean theorem", "8.G.B.8", "m.pythag", { mode: "dist" }, { keywords: ["distance formula"] }),
  S("g8-pythag-converse", "Converse of the Pythagorean theorem", "8", "geometry", "Pythagorean theorem", "8.G.B.6", "m.pythag", { mode: "converse" }, { keywords: ["is it a right triangle"] }),
  S("g8-pythag-word", "Pythagorean theorem word problems", "8", "geometry", "Pythagorean theorem", "8.G.B.7", "m.pythag", { mode: "word" }, { keywords: ["ladder", "diagonal"] }),
  S("g8-translate", "Translations", "8", "geometry", "Transformations", "8.G.A.3", "m.transform", { kind: "translate" }, { keywords: ["translation", "slide"] }),
  S("g8-reflect", "Reflections", "8", "geometry", "Transformations", "8.G.A.3", "m.transform", { kind: "reflect" }, { keywords: ["reflection", "flip"] }),
  S("g8-rotate", "Rotations", "8", "geometry", "Transformations", "8.G.A.3", "m.transform", { kind: "rotate" }, { keywords: ["rotation", "turn"] }),
  S("g8-dilate", "Dilations", "8", "geometry", "Transformations", "8.G.A.3", "m.transform", { kind: "dilate" }, { keywords: ["dilation", "scale factor"] }),
  S("g8-triangle-sum", "Triangle angle sum", "8", "geometry", "Angles", "8.G.A.5", "m.angles", { kind: "tri" }, { keywords: ["angles in a triangle", "180"] }),
  S("g8-exterior-angle", "Exterior angles of triangles", "8", "geometry", "Angles", "8.G.A.5", "m.angles", { kind: "ext" }, { keywords: ["exterior angle"] }),
  S("g8-parallel-lines", "Parallel lines and transversals", "8", "geometry", "Angles", "8.G.A.5", "m.angles", { kind: "parallel" }, { keywords: ["transversal", "alternate angles", "corresponding angles"] }),
  S("g8-volume-cylinder", "Volume of cylinders", "8", "geometry", "Volume", "8.G.C.9", "m.volume", { solid: "cyl" }, { keywords: ["cylinder volume"] }),
  S("g8-volume-cone", "Volume of cones", "8", "geometry", "Volume", "8.G.C.9", "m.volume", { solid: "cone" }, { keywords: ["cone volume"] }),
  S("g8-volume-sphere", "Volume of spheres", "8", "geometry", "Volume", "8.G.C.9", "m.volume", { solid: "sphere" }, { keywords: ["sphere volume"] }),
  S("g8-surface-cylinder", "Surface area of cylinders", "8", "geometry", "Volume", "8.G.C.9", "m.surfaceArea", { solid: "cyl" }, { keywords: ["cylinder surface area"] }),
  S("g8-scatter-association", "Scatter plot association", "8", "data", "Bivariate data", "8.SP.A.1", "m.scatter", { mode: "assoc" }, { keywords: ["scatter plot", "correlation"] }),
  S("g8-best-fit-predict", "Predict with a line of best fit", "8", "data", "Bivariate data", "8.SP.A.3", "m.scatter", { mode: "predict" }, { keywords: ["trend line", "line of best fit"] }),
  S("g8-best-fit-slope", "Slope of a trend line", "8", "data", "Bivariate data", "8.SP.A.3", "m.scatter", { mode: "slope" }, { keywords: ["interpret slope"] }),
  S("g8-two-way-missing", "Complete two-way tables", "8", "data", "Bivariate data", "8.SP.A.4", "m.bivariate", { mode: "missing" }, { keywords: ["two-way table"] }),
  S("g8-two-way-relfreq", "Relative frequency in two-way tables", "8", "data", "Bivariate data", "8.SP.A.4", "m.bivariate", { mode: "relfreq" }, { keywords: ["relative frequency", "conditional"] }),
];

export const GENERATORS = G;
