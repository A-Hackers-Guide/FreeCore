/* =============================================================================
   FreeArithmetic content module: misc (prefix "x.")
   Statistics & probability, discrete maths / logic / sets, linear algebra,
   number theory, financial maths, mental maths, measurement & units.
   Pure ES module (no DOM). See engine/contract.js for the format.

   Conventions used here:
   - Rounded answers: the question says how to round, a.value is the rounded
     value and a.tol is one unit in the last requested place (so a learner
     whose last digit differs because of a different-but-valid rounding route
     is still accepted).
   - Money answers use kind "money" (rounded to the cent, tol 0.01 when a
     formula with powers/division is involved). A possibly negative dollar
     amount (expected winnings) uses kind "num" with unit "dollars".
   - Prime factorisations use kind "list" (primes least to greatest, repeated),
     because an "expr" answer would also accept the unfactored number itself.
   - 2x2 inverses use matrices with determinant +-1 (integer inverse) at
     levels 1-3 and +-2 at levels 4-5 (entries are multiples of 0.5, the
     question asks for decimals).
   - Yes/no style questions are multiple choice with the reason built into
     each option, so there are always 3-4 options.
============================================================================= */
import {
  gcd, lcm, isPrime, primeFactors, divisors, nCr, nPr, factorial,
  frac, fAdd, fSub, fMul, fDiv, fTex, fStr, fmt, roundTo, money, commas,
} from "../engine/num.js";

export const GENERATORS = {};
export const SKILLS = [];

/* ------------------------------------------------------------- helpers */
const T = String.raw;
const L = (...paras) => paras.join("\n\n");
const N = (value, tol) => (tol ? { kind: "num", value: value + 0, tol } : { kind: "num", value: value + 0 }); // + 0 turns -0 into 0
const FR = (n, d) => { const f = frac(n, d); return { kind: "frac", n: f.n, d: f.d }; };
const CASH = (v, tol = 0.01) => (tol ? { kind: "money", value: roundTo(v, 2), tol } : { kind: "money", value: roundTo(v, 2) });
const D = (x) => money(x).replace("$", "\\$"); // money as text (escaped dollar)
const LIST = (arr) => ({ kind: "list", items: arr.map((v) => N(v)) });
const SET = (arr) => ({ kind: "set", items: arr.map((v) => N(v)) });
const TUP = (arr) => ({ kind: "tuple", items: arr.map((v) => N(v)) });
const TXT = (...accept) => ({ kind: "text", accept: [...new Set(accept)] });
const pct = (x) => fmt(x) + "%";
const sum = (a) => a.reduce((s, x) => s + x, 0);
const range = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(i); return o; };
const sq = (x) => x * x;
const ptex = (n) => (n < 0 ? `(${fmt(n)})` : fmt(n)); // bracket negatives

// Multiple choice: correct + up to k distinct distractors, shuffled.
function mc(r, correct, wrongs, k = 3) {
  const w = [];
  for (const x of wrongs) if (x !== correct && !w.includes(x)) w.push(x);
  const choices = r.shuffle([correct, ...r.shuffle(w).slice(0, k)]);
  return { choices, a: { kind: "choice", index: choices.indexOf(correct) } };
}
function prob(q, a, hints, steps, data, extra = {}) {
  // Drop a redundant trailing "= same fraction" (e.g. \frac{5}{13} = \frac{5}{13}) when it is already simplest.
  steps = steps.map((s) => s.replace(/(\\frac\{-?\d+\}\{\d+\}) = \1(?=\$)/g, "$1"));
  return { q, a, hints, steps, data, ...extra };
}
function add(gens, skills) {
  Object.assign(GENERATORS, gens);
  SKILLS.push(...skills);
}

// Standard normal CDF (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7).
function erf(x) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normalCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

/* =============================================================================
   STATISTICS & PROBABILITY  (subject "data")
============================================================================= */

const SPREAD_CTX = [
  ["goals scored by a hockey team in its games", "goals"],
  ["minutes a bus was late on several mornings", "minutes"],
  ["books read by members of a book club this year", "books"],
  ["daily high temperatures (°C) during a week of camping", "°C"],
  ["points scored by a basketball player in recent games", "points"],
  ["hours of sleep logged by a student on several nights", "hours"],
  ["text messages a person sent on several days", "messages"],
  ["kilograms of tomatoes harvested from each garden bed", "kg"],
];

const STATS = {
  "x.variance": {
    lesson: (p = {}) => L(
      T`**Variance** and **standard deviation** measure how spread out data are around the mean. Values that sit close to the mean give a small spread; values scattered far away give a large one.`,
      T`Recipe: (1) find the mean; (2) subtract the mean from every value (the *deviations*); (3) square each deviation so negatives stop cancelling positives; (4) add the squares; (5) divide; (6) take the square root to get the standard deviation.`,
      p.sample
        ? T`For a **sample** divide the sum of squares by $n - 1$, not $n$: $s^2 = \frac{\sum (x - \bar{x})^2}{n - 1}$. A sample tends to be a little less spread than its whole population, and dividing by the smaller number corrects for that. Then $s = \sqrt{s^2}$.`
        : T`For a whole **population** divide by $n$: $\sigma^2 = \frac{\sum (x - \mu)^2}{n}$, and $\sigma = \sqrt{\sigma^2}$.`,
      T`The standard deviation is in the same units as the data, which is why it is usually the one reported.`,
    ),
    gen(r, level, { sample = false, what = "sd" } = {}) {
      const n = [4, 5, 6, 7, 8][level - 1];
      const [lo, hi] = [[1, 10], [1, 20], [10, 40], [20, 80], [40, 150]][level - 1];
      const vals = [];
      for (let i = 0; i < n - 1; i++) vals.push(r.int(lo, hi));
      let last = r.int(lo, hi);
      for (let i = 0; i < hi - lo + 1 && (sum(vals) + last) % n !== 0; i++) last = last + 1 > hi ? lo : last + 1;
      vals.push(last);
      const m = sum(vals) / n;
      const dev = vals.map((v) => v - m), sqs = dev.map(sq), SS = sum(sqs);
      const div = sample ? n - 1 : n;
      const variance = SS / div, sd = Math.sqrt(variance);
      const want = what === "var" ? variance : sd;
      const ans = roundTo(want, 2);
      const [ctx, unit] = r.pick(SPREAD_CTX);
      const who = sample ? "A random sample of the" : "Here are all of the";
      const sym = sample ? (what === "var" ? "s^2" : "s") : what === "var" ? T`\sigma^2` : T`\sigma`;
      const mean = sample ? T`\bar{x}` : T`\mu`;
      const name = (sample ? "sample " : "population ") + (what === "var" ? "variance" : "standard deviation");
      const q = `${who} ${ctx}:\n\n$${vals.join(", ")}$\n\nFind the **${name}** $${sym}$. Round to the nearest hundredth if needed.`;
      const steps = [
        T`Mean: $${mean} = \frac{${sum(vals)}}{${n}} = ${fmt(m)}$.`,
        `Deviations $x - ${mean}$: $${dev.map((x) => fmt(x)).join(", ")}$.`,
        `Squared deviations: $${sqs.map((x) => fmt(x)).join(", ")}$, which add to $${fmt(SS)}$.`,
        T`Divide by ${sample ? `$n - 1 = ${div}$` : `$n = ${n}$`}: $${sample ? "s^2" : T`\sigma^2`} = \frac{${fmt(SS)}}{${div}} \approx ${fmt(variance, 4)}$.`,
      ];
      if (what === "sd") steps.push(T`Square root: $${sym} = \sqrt{${fmt(variance, 4)}} \approx ${fmt(ans)}$.`);
      else steps.push(`So $${sym} \\approx ${fmt(ans)}$.`);
      return prob(q, N(ans, 0.01), [
        `Start with the mean of the ${n} values.`,
        `Square each distance from the mean, add them, then divide by ${sample ? "$n - 1$" : "$n$"}.`,
        what === "sd" ? "Finish by taking the square root of the variance." : `The sum of squared deviations is $${fmt(SS)}$.`,
      ], steps, { values: vals, sample, what }, { unit: what === "sd" ? unit : undefined });
    },
  },

  "x.zScore": {
    lesson: L(
      T`A **z-score** says how many standard deviations a value lies above or below the mean: $z = \frac{x - \mu}{\sigma}$.`,
      T`A positive z means above average, negative means below, and $z = 0$ is exactly average. Because z-scores have no units, they let you compare results from completely different scales, such as a test score and a race time.`,
      T`Working backwards, a value with a known z-score is $x = \mu + z\sigma$.`,
    ),
    gen(r, level) {
      const ctxs = [["a maths exam", "points"], ["a reaction-time test", "ms"], ["the heights of a sunflower crop", "cm"], ["a typing speed test", "words per minute"], ["a long-jump competition", "cm"]];
      const [ctx, unit] = r.pick(ctxs);
      if (level === 4) {
        // Compare two people on different scales.
        for (let t = 0; t < 50; t++) {
          const m1 = r.int(50, 80), s1 = r.int(3, 10), m2 = r.int(50, 80), s2 = r.int(3, 10);
          const z1 = r.pick([-1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5]), z2 = r.pick([-1.5, -1, -0.5, 0.5, 1, 1.5, 2, 2.5]);
          const x1 = m1 + z1 * s1, x2 = m2 + z2 * s2;
          if (Math.abs(z1 - z2) < 0.5 || !Number.isInteger(x1) || !Number.isInteger(x2)) continue;
          const [a, b] = r.sample(["Ana", "Ben", "Chloe", "Dev", "Emeka", "Fatima"], 2);
          const better = z1 > z2 ? a : b;
          const ch = mc(r, `${better} did relatively better`, [`${z1 > z2 ? b : a} did relatively better`, "They did equally well", "It cannot be compared because the tests differ"]);
          return prob(
            `${a} scored $${x1}$ on a history test where the mean was $${m1}$ and the standard deviation $${s1}$. ${b} scored $${x2}$ on a science test with mean $${m2}$ and standard deviation $${s2}$. Who did better compared with their own class?`,
            ch.a,
            ["Turn each score into a z-score so they are on the same scale.", T`$z = \frac{x - \mu}{\sigma}$ for each person, then compare.`],
            [T`${a}: $z = \frac{${x1} - ${m1}}{${s1}} = ${fmt(z1)}$.`, T`${b}: $z = \frac{${x2} - ${m2}}{${s2}} = ${fmt(z2)}$.`, `The larger z-score is ${fmt(Math.max(z1, z2))}, so ${better} did relatively better.`],
            { mode: "compare", m1, s1, x1, m2, s2, x2, names: [a, b] }, { choices: ch.choices });
        }
      }
      const mu = r.int(4, 20) * 5;
      let sigma = level >= 5 ? r.int(3, 17) : r.int(2, 8);
      if (level === 3) {
        const z = r.pick([-2.5, -2, -1.5, -1, 0.5, 1, 1.5, 2, 2.5, 3]);
        const x = mu + z * sigma;
        return prob(`In ${ctx} the mean is $${mu}$ ${unit} and the standard deviation is $${sigma}$ ${unit}. What value has a z-score of $${fmt(z)}$?`, N(x),
          [T`Rearrange $z = \frac{x - \mu}{\sigma}$ to get $x = \mu + z\sigma$.`, `Multiply $${fmt(z)} \\times ${sigma}$ first.`],
          [T`$x = \mu + z\sigma = ${mu} + (${fmt(z)})(${sigma})$.`, `$= ${mu} ${z < 0 ? "-" : "+"} ${fmt(Math.abs(z * sigma))} = ${fmt(x)}$.`],
          { mode: "x", mu, sigma, z }, { unit });
      }
      let z, x, tol;
      if (level === 1) { z = r.pick([-3, -2, -1, 1, 2, 3]); x = mu + z * sigma; }
      else if (level === 2) { z = r.pick([-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]); if (sigma % 2) sigma *= 2; x = mu + z * sigma; }
      else { x = mu + r.nz(-3 * sigma, 3 * sigma); z = (x - mu) / sigma; }
      const ans = level >= 4 ? roundTo(z, 2) : z;
      tol = level >= 4 ? 0.01 : undefined;
      return prob(`In ${ctx} the mean is $${mu}$ ${unit} with a standard deviation of $${sigma}$ ${unit}. Find the z-score of a result of $${x}$ ${unit}.${level >= 4 ? " Round to the nearest hundredth." : ""}`,
        N(ans, tol),
        ["Subtract the mean from the value first.", "Then divide that difference by the standard deviation."],
        [T`$z = \frac{x - \mu}{\sigma} = \frac{${x} - ${mu}}{${sigma}} = \frac{${x - mu}}{${sigma}}$.`, `$z ${level >= 4 && !Number.isInteger(z * 100) ? "\\approx" : "="} ${fmt(ans)}$.`],
        { mode: "z", mu, sigma, x });
    },
  },

  "x.empiricalRule": {
    lesson: L(
      T`Many measurements (heights, test scores, errors) follow a bell-shaped **normal distribution**. For any normal distribution with mean $\mu$ and standard deviation $\sigma$:`,
      T`about **68%** of values lie within $1\sigma$ of the mean, about **95%** within $2\sigma$, and about **99.7%** within $3\sigma$.`,
      T`Because the curve is symmetric you can split these into pieces: $34\%$ between $\mu$ and $\mu + \sigma$, $13.5\%$ between $\mu + \sigma$ and $\mu + 2\sigma$, $2.35\%$ between $\mu + 2\sigma$ and $\mu + 3\sigma$, and $0.15\%$ beyond $3\sigma$ (the same on the left side).`,
      `Mark the mean and the steps of one standard deviation on a number line, then add up the pieces you need.`,
    ),
    gen(r, level) {
      const ctxs = [["The lifetimes of a brand of light bulb", "hours"], ["Adult resting heart rates in a study", "beats per minute"], ["The masses of apples from an orchard", "g"], ["Commute times in a city", "minutes"], ["Scores on a national aptitude test", "points"]];
      const [ctx, unit] = r.pick(ctxs);
      const mu = r.int(6, 40) * 5, sigma = r.int(1, 6) * (level >= 3 ? 2 : 5);
      const BAND = [0.15, 2.35, 13.5, 34, 34, 13.5, 2.35, 0.15]; // pieces from -inf..-3, -3..-2, ... , 3..inf
      const cum = (k) => (k <= -4 ? 0 : k >= 4 ? 100 : sum(BAND.slice(0, k + 4))); // % below mu + k sigma (k in -3..3)
      let a, b; // in sigma units, -4 means -inf, 4 means +inf
      if (level === 1) { const k = r.int(1, 3); a = -k; b = k; }
      else if (level === 2) { const k = r.int(1, 3); if (r.chance()) { a = 0; b = k; } else { a = -k; b = 0; } }
      else if (level === 3) { do { a = r.int(-3, 2); b = r.int(a + 1, 3); } while (b === -a || (a === 0 || b === 0)); }
      else { const k = r.int(-3, 3); if (r.chance()) { a = k; b = 4; } else { a = -4; b = k; } if (k === 0 && r.chance()) { a = r.pick([-1, -2]); b = 4; } }
      const p = roundTo(cum(b) - cum(a), 2);
      const val = (k) => mu + k * sigma;
      let desc;
      if (a === -4) desc = `less than $${val(b)}$ ${unit}`;
      else if (b === 4) desc = `more than $${val(a)}$ ${unit}`;
      else desc = `between $${val(a)}$ and $${val(b)}$ ${unit}`;
      const pieces = [];
      for (let i = Math.max(a, -4); i < Math.min(b, 4); i++) pieces.push(fmt(BAND[i + 4]));
      const steps = [
        `Write the values in standard deviations: ${a === -4 ? "" : `$${val(a)} = \\mu ${a < 0 ? "-" : "+"} ${Math.abs(a)}\\sigma$`}${a !== -4 && b !== 4 ? " and " : ""}${b === 4 ? "" : `$${val(b)} = \\mu ${b < 0 ? "-" : "+"} ${Math.abs(b)}\\sigma$`}.`,
        pieces.length > 1 ? `Add the pieces of the curve in that range: $${pieces.join(" + ")} = ${fmt(p)}$.` : `That range is a single piece of the curve: $${fmt(p)}\\%$.`,
      ];
      let q, ans, data = { mu, sigma, a, b };
      if (level === 5) {
        const total = r.pick([2000, 4000, 10000, 6000]);
        ans = roundTo(total * p / 100, 6);
        q = `${ctx} are approximately normal with mean $${mu}$ ${unit} and standard deviation $${sigma}$ ${unit}. Out of $${commas(total)}$ measurements, about how many are ${desc}? Use the 68-95-99.7 rule.`;
        steps.push(`$${fmt(p)}\\%$ of $${commas(total)}$ is $${fmt(p / 100)} \\times ${total} = ${fmt(ans)}$.`);
        data.total = total;
      } else {
        ans = p;
        q = `${ctx} are approximately normal with mean $${mu}$ ${unit} and standard deviation $${sigma}$ ${unit}. Using the 68-95-99.7 rule, what percent of values are ${desc}?`;
        steps.push(`About $${fmt(p)}\\%$.`);
      }
      return prob(q, N(ans), [
        T`Mark $\mu$ and the points $\mu \pm \sigma$, $\mu \pm 2\sigma$, $\mu \pm 3\sigma$.`,
        T`The pieces from the centre outwards are $34\%$, $13.5\%$, $2.35\%$ and $0.15\%$ on each side.`,
      ], steps, data, { unit: level === 5 ? undefined : "%" });
    },
  },

  "x.normalPercentile": {
    lesson: L(
      T`To find the proportion of a normal distribution below a value, convert it to a z-score $z = \frac{x - \mu}{\sigma}$ and look up the **standard normal cumulative probability** $\Phi(z)$, the area under the bell curve to the left of $z$. (A z-table or a calculator's normalcdf gives it.)`,
      T`Useful facts: $\Phi(0) = 0.5$; area to the right is $1 - \Phi(z)$; the area between two values is $\Phi(z_2) - \Phi(z_1)$; and by symmetry $\Phi(-z) = 1 - \Phi(z)$.`,
      T`A value's **percentile** is the percent of the distribution below it: $\Phi(z) \times 100$.`,
    ),
    gen(r, level) {
      const ctxs = [["The battery lives of a phone model", "hours"], ["The wingspans of a bird species", "cm"], ["Times to finish a 5 km fun run", "minutes"], ["Daily water use per household", "litres"], ["Scores on a university entrance exam", "points"]];
      const [ctx, unit] = r.pick(ctxs);
      const mu = r.int(10, 60) * 5, sigma = r.int(2, 15);
      const zr = (dp) => roundTo(r.int(-250, 250) / 100, dp);
      let mode, z1, z2, x1, x2, p, q, steps;
      const P = (z) => normalCdf(z) * 100;
      if (level === 1) {
        mode = "below"; z1 = roundTo(r.int(-25, 25) / 10, 1) || 0.5;
        p = P(z1);
        q = T`For a standard normal variable $Z$, what percent of the distribution lies below $z = ${fmt(z1)}$? Round to the nearest tenth of a percent.`;
        steps = [T`The percent below is $\Phi(${fmt(z1)}) \times 100$.`, T`$\Phi(${fmt(z1)}) \approx ${fmt(normalCdf(z1), 4)}$, so about $${fmt(roundTo(p, 1))}\%$.`];
        return prob(q, N(roundTo(p, 1), 0.1), ["Use a z-table or normalcdf for the area to the left.", T`Negative z means less than half: $\Phi(-z) = 1 - \Phi(z)$.`], steps, { mode, z1, mu: 0, sigma: 1 }, { unit: "%" });
      }
      const dp = level >= 4 ? 2 : 1;
      const xFor = () => { let z = zr(dp); if (z === 0) z = 0.5; return mu + z * sigma; };
      x1 = roundTo(xFor(), 2);
      if (level === 2) mode = "below";
      else if (level === 3) mode = r.pick(["above", "below"]);
      else { mode = level === 4 ? r.pick(["above", "between"]) : "between"; }
      if (mode === "between") { for (let t = 0; t < 100; t++) { x2 = roundTo(xFor(), 2); if (Math.abs(x2 - x1) >= sigma * 0.3) break; } if (x2 === x1) x2 = x1 + sigma; if (x2 < x1) [x1, x2] = [x2, x1]; }
      z1 = (x1 - mu) / sigma;
      if (mode === "below") p = P(z1);
      else if (mode === "above") p = 100 - P(z1);
      else { z2 = (x2 - mu) / sigma; p = P(z2) - P(z1); }
      const ans = roundTo(p, 1);
      const ztex = (x, z) => T`z = \frac{${fmt(x)} - ${mu}}{${sigma}} = ${fmt(z, 4)}`;
      const desc = mode === "between" ? `between $${fmt(x1)}$ and $${fmt(x2)}$` : `${mode === "below" ? "less" : "more"} than $${fmt(x1)}$`;
      q = `${ctx} are normally distributed with mean $${mu}$ ${unit} and standard deviation $${sigma}$ ${unit}. What percent are ${desc} ${unit}? Round to the nearest tenth of a percent.`;
      steps = [`$${ztex(x1, z1)}$${mode === "between" ? `, and $${ztex(x2, z2)}$` : ""}.`];
      if (mode === "below") steps.push(T`Area to the left: $\Phi(${fmt(z1, 2)}) \approx ${fmt(normalCdf(z1), 4)}$.`);
      else if (mode === "above") steps.push(T`Area to the right: $1 - \Phi(${fmt(z1, 2)}) \approx 1 - ${fmt(normalCdf(z1), 4)} = ${fmt(1 - normalCdf(z1), 4)}$.`);
      else steps.push(T`Area between: $\Phi(${fmt(z2, 2)}) - \Phi(${fmt(z1, 2)}) \approx ${fmt(normalCdf(z2), 4)} - ${fmt(normalCdf(z1), 4)} = ${fmt(normalCdf(z2) - normalCdf(z1), 4)}$.`);
      steps.push(`As a percent: about $${fmt(ans)}\\%$.`);
      return prob(q, N(ans, 0.1), ["Convert each value to a z-score first.", mode === "above" ? "The area to the right is 1 minus the area to the left." : mode === "between" ? "Subtract the smaller left-area from the larger one." : "The percent below is the left area times 100."], steps, { mode, mu, sigma, x1, x2 }, { unit: "%" });
    },
  },

  "x.twoWay": {
    lesson: L(
      `A **two-way table** counts the same group in two ways at once, for example by year group and by whether people play a sport. The last row and column hold the totals.`,
      T`For a probability, the numerator is the count of the cell(s) you want and the denominator is the size of the group you are choosing from. For "and" use one cell over the grand total.`,
      T`A **conditional probability** $P(A \mid B)$ ("A given B") restricts attention to group $B$ only: $P(A \mid B) = \frac{\text{number in both } A \text{ and } B}{\text{number in } B}$. Read the denominator from the row or column for $B$, not the grand total.`,
    ),
    gen(r, level) {
      const ctxs = [
        { who: "students", rows: ["Year 9", "Year 10", "Year 11"], cols: ["Cycles to school", "Does not cycle"] },
        { who: "visitors to a museum", rows: ["Adult", "Child", "Senior"], cols: ["Bought a guidebook", "No guidebook"] },
        { who: "people surveyed", rows: ["Prefers tea", "Prefers coffee", "Prefers juice"], cols: ["Morning person", "Night owl"] },
        { who: "dogs at a shelter", rows: ["Small", "Medium", "Large"], cols: ["Adopted this month", "Still waiting"] },
      ];
      const c = r.pick(ctxs);
      const nr = level >= 4 ? 3 : 2;
      const rows = c.rows.slice(0, nr), cols = c.cols;
      const hi = [15, 25, 35, 45, 60][level - 1];
      const cells = rows.map(() => cols.map(() => r.int(3, hi)));
      const rt = cells.map((row) => sum(row)), ct = cols.map((_, j) => sum(cells.map((row) => row[j]))), tot = sum(rt);
      const table = { type: "table", head: ["", ...cols, "Total"], rows: [...rows.map((nm, i) => [nm, ...cells[i].map(String), String(rt[i])]), ["Total", ...ct.map(String), String(tot)]] };
      const i = r.int(0, nr - 1), j = r.int(0, 1);
      const rn = rows[i], cn = cols[j];
      let num, den, q, mode;
      const intro = `The table shows ${tot} ${c.who}. One is chosen at random.`;
      if (level === 1) { mode = "row"; num = rt[i]; den = tot; q = `${intro} What is $P(\\text{${rn}})$?`; }
      else if (level === 2) { mode = "and"; num = cells[i][j]; den = tot; q = `${intro} What is the probability the person is in "${rn}" **and** "${cn}"?`; }
      else if (level === 3) { mode = "colGivenRow"; num = cells[i][j]; den = rt[i]; q = `${intro} Given that the person is in "${rn}", what is the probability they are in "${cn}"?`; }
      else if (level === 4) { mode = r.pick(["rowGivenCol", "colGivenRow"]); num = cells[i][j]; den = mode === "rowGivenCol" ? ct[j] : rt[i]; q = mode === "rowGivenCol" ? `${intro} Find $P(\\text{${rn}} \\mid \\text{${cn}})$.` : `${intro} Find $P(\\text{${cn}} \\mid \\text{${rn}})$.`; }
      else { mode = "or"; num = rt[i] + ct[j] - cells[i][j]; den = tot; q = `${intro} What is the probability the person is in "${rn}" **or** "${cn}" (or both)?`; }
      q += " Give your answer as a fraction in simplest form.";
      const f = frac(num, den);
      const steps = [];
      if (mode === "or") steps.push(`"${rn}" total $${rt[i]}$, "${cn}" total $${ct[j]}$, both $${cells[i][j]}$.`, `Count once: $${rt[i]} + ${ct[j]} - ${cells[i][j]} = ${num}$ out of $${tot}$.`);
      else if (mode === "colGivenRow") steps.push(`Only look at the "${rn}" row: $${rt[i]}$ in total.`, `Of those, $${num}$ are "${cn}".`);
      else if (mode === "rowGivenCol") steps.push(`Only look at the "${cn}" column: $${ct[j]}$ in total.`, `Of those, $${num}$ are "${rn}".`);
      else steps.push(`Favourable count: $${num}$; everyone: $${tot}$.`);
      steps.push(f.n === num ? `$\\frac{${num}}{${den}}$ (already in simplest form).` : `$\\frac{${num}}{${den}} = ${fTex(f)}$.`);
      return prob(q, FR(num, den), [
        mode.includes("Given") ? "A condition shrinks the group: the denominator is the total of that row or column." : "The denominator is the grand total.",
        mode === "or" ? "Add the row total and column total, then subtract the overlap cell so it is not counted twice." : "Find the numerator in the table, then simplify.",
      ], steps, { cells, i, j, mode }, { visual: table });
    },
  },

  "x.independence": {
    lesson: L(
      T`Two events are **independent** when knowing one happened does not change the chance of the other. The test: $A$ and $B$ are independent exactly when $P(A \text{ and } B) = P(A) \cdot P(B)$.`,
      T`An equivalent check is $P(A \mid B) = P(A)$. From a table of counts, compare the proportion of $A$ inside group $B$ with the proportion of $A$ overall.`,
      T`Do not confuse independent with **mutually exclusive** (cannot happen together). Events that cannot happen together are actually dependent, because one happening forces the other's probability to $0$.`,
    ),
    gen(r, level) {
      const indep = r.chance();
      const C_YES = T`Independent, because $P(A \text{ and } B) = P(A) \cdot P(B)$`;
      const C_NO = T`Not independent, because $P(A \text{ and } B) \ne P(A) \cdot P(B)$`;
      const C_CANT = "It cannot be decided from this information";
      const C_EXCL = indep ? T`Not independent, because $P(A) \ne P(B)$` : T`Independent, because $P(A \text{ and } B) > 0$`;
      if (level <= 2) {
        const pa = r.int(1, 9) / 10, pb = r.int(1, 9) / 10;
        let pab = roundTo(pa * pb, 4);
        if (!indep) {
          const opts = [-0.1, -0.05, 0.05, 0.1].map((d) => roundTo(pab + d, 4)).filter((v) => v > 0 && v <= Math.min(pa, pb) && v >= pa + pb - 1 && v !== roundTo(pa * pb, 4));
          if (opts.length) pab = r.pick(opts); else return STATS["x.independence"].gen(r, 3);
        }
        const ch = mc(r, indep ? C_YES : C_NO, [indep ? C_NO : C_YES, C_CANT, C_EXCL]);
        return prob(T`For two events, $P(A) = ${fmt(pa)}$, $P(B) = ${fmt(pb)}$ and $P(A \text{ and } B) = ${fmt(pab)}$. Are $A$ and $B$ independent?`, ch.a,
          [T`Multiply $P(A)$ by $P(B)$.`, T`Compare the product with $P(A \text{ and } B)$.`],
          [T`$P(A) \cdot P(B) = ${fmt(pa)} \times ${fmt(pb)} = ${fmt(pa * pb, 4)}$.`, T`$P(A \text{ and } B) = ${fmt(pab)}$, which is ${indep ? "equal" : "not equal"} to the product, so the events are ${indep ? "independent" : "not independent"}.`],
          { mode: "probs", pa, pb, pab }, { choices: ch.choices });
      }
      const ctx = r.pick([
        { rows: ["Owns a pet", "No pet"], cols: ["Likes hiking", "Dislikes hiking"], A: "owns a pet", B: "likes hiking" },
        { rows: ["Left-handed", "Right-handed"], cols: ["Plays an instrument", "No instrument"], A: "is left-handed", B: "plays an instrument" },
        { rows: ["Wears glasses", "No glasses"], cols: ["Reads daily", "Rarely reads"], A: "wears glasses", B: "reads daily" },
      ]);
      const k = level === 3 ? 1 : r.int(2, 4);
      let cells;
      for (let t = 0; t < 50; t++) {
        const r1 = r.int(1, 5), r2 = r.int(1, 5), c1 = r.int(1, 5), c2 = r.int(1, 5);
        cells = [[r1 * c1 * k * 2, r1 * c2 * k * 2], [r2 * c1 * k * 2, r2 * c2 * k * 2]];
        if (!indep) { const d = r.pick([-2, -1, 1, 2, 3]) * k; cells[0][0] += d; }
        if (cells.flat().every((v) => v > 0)) break;
      }
      if (!cells.flat().every((v) => v > 0)) cells = indep ? [[12, 18], [8, 12]] : [[14, 18], [8, 12]];
      const rt = cells.map(sum), ct = [cells[0][0] + cells[1][0], cells[0][1] + cells[1][1]], tot = sum(rt);
      const isInd = cells[0][0] * tot === rt[0] * ct[0];
      const table = { type: "table", head: ["", ...ctx.cols, "Total"], rows: [[ctx.rows[0], ...cells[0].map(String), String(rt[0])], [ctx.rows[1], ...cells[1].map(String), String(rt[1])], ["Total", ...ct.map(String), String(tot)]] };
      const C_EX2 = isInd ? T`Not independent, because $P(A) \ne P(B)$` : T`Independent, because $P(A \text{ and } B) > 0$`;
      const ch = mc(r, isInd ? C_YES : C_NO, [isInd ? C_NO : C_YES, C_CANT, C_EX2]);
      return prob(`Let $A$ be the event that a person ${ctx.A} and $B$ the event that the person ${ctx.B}. Using the table, are $A$ and $B$ independent?`, ch.a,
        [T`Find $P(A)$, $P(B)$ and $P(A \text{ and } B)$ using the grand total.`, "Check whether the product of the first two equals the third."],
        [T`$P(A) = \frac{${rt[0]}}{${tot}}$, $P(B) = \frac{${ct[0]}}{${tot}}$, $P(A \text{ and } B) = \frac{${cells[0][0]}}{${tot}}$.`,
          T`$P(A) \cdot P(B) = \frac{${rt[0]} \times ${ct[0]}}{${tot}^2} = ${fTex(frac(rt[0] * ct[0], tot * tot))}$ and $P(A \text{ and } B) = ${fTex(frac(cells[0][0], tot))}$.`,
          isInd ? "They are equal, so the events are independent." : "They differ, so the events are not independent."],
        { mode: "table", cells }, { choices: ch.choices, visual: table });
    },
  },
};

/* ---- events on a standard deck (for the addition rule) */
const SUITS = ["hearts", "diamonds", "clubs", "spades"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const CARD_EVENTS = {
  heart: ["a heart", (s, k) => s === "hearts"],
  red: ["a red card", (s, k) => s === "hearts" || s === "diamonds"],
  spade: ["a spade", (s, k) => s === "spades"],
  black: ["a black card", (s, k) => s === "clubs" || s === "spades"],
  face: ["a face card (J, Q or K)", (s, k) => k === "J" || k === "Q" || k === "K"],
  king: ["a king", (s, k) => k === "K"],
  ace: ["an ace", (s, k) => k === "A"],
  even: ["an even-numbered card (2, 4, 6, 8, 10)", (s, k) => ["2", "4", "6", "8", "10"].includes(k)],
  low: ["a numbered card less than 5 (2, 3 or 4)", (s, k) => ["2", "3", "4"].includes(k)],
};

Object.assign(STATS, {
  "x.additionRule": {
    lesson: L(
      T`The **addition rule**: $P(A \text{ or } B) = P(A) + P(B) - P(A \text{ and } B)$.`,
      `Why subtract? Outcomes in both $A$ and $B$ get counted once in $P(A)$ and again in $P(B)$; subtracting the overlap counts them just once.`,
      T`If $A$ and $B$ are **mutually exclusive** (they cannot happen together) the overlap is $0$ and the rule simplifies to $P(A) + P(B)$.`,
    ),
    gen(r, level) {
      if (level === 1) {
        const n = r.pick([6, 8, 10, 12]);
        const k1 = r.int(2, Math.floor(n / 2) - 1), k2 = r.int(Math.floor(n / 2) + 1, n - 1);
        const count = (k1 - 1) + (n - k2);
        return prob(`A fair spinner has ${n} equal sections numbered 1 to ${n}. What is the probability of spinning a number less than ${k1} or greater than ${k2}? Give a fraction in simplest form.`, FR(count, n),
          ["Can a number be both less than " + k1 + " and greater than " + k2 + "? If not, just add.", "Count the outcomes in each event."],
          [`Less than ${k1}: ${k1 - 1} outcome${k1 - 1 === 1 ? "" : "s"}. Greater than ${k2}: ${n - k2} outcome${n - k2 === 1 ? "" : "s"}. No overlap.`, `$P = \\frac{${k1 - 1} + ${n - k2}}{${n}} = ${fTex(frac(count, n))}$.`],
          { mode: "spinner", n, k1, k2 }, { visual: { type: "spinner", sections: range(1, n).map(String) } });
      }
      if (level === 2) {
        const keys = Object.keys(CARD_EVENTS);
        let e1, e2;
        do { [e1, e2] = r.sample(keys, 2); } while ((e1 === "heart" && e2 === "red") || (e1 === "red" && e2 === "heart") || (e1 === "spade" && e2 === "black") || (e1 === "black" && e2 === "spade"));
        let a = 0, b = 0, ab = 0;
        for (const s of SUITS) for (const k of RANKS) { const x = CARD_EVENTS[e1][1](s, k), y = CARD_EVENTS[e2][1](s, k); a += x; b += y; ab += x && y; }
        const u = a + b - ab;
        return prob(`One card is drawn from a standard 52-card deck. What is the probability it is ${CARD_EVENTS[e1][0]} or ${CARD_EVENTS[e2][0]}? Give a fraction in simplest form.`, FR(u, 52),
          ["Count the cards in each event, then look for cards that are in both.", "Subtract the overlap once."],
          [`${CARD_EVENTS[e1][0]}: $${a}$ cards; ${CARD_EVENTS[e2][0]}: $${b}$ cards; both: $${ab}$.`, T`$P = \frac{${a} + ${b} - ${ab}}{52} = \frac{${u}}{52} = ${fTex(frac(u, 52))}$.`],
          { mode: "cards", e1, e2 });
      }
      if (level === 3) {
        const n = r.pick([20, 24, 30, 36, 40, 50]);
        const [m1, m2] = r.sample([2, 3, 4, 5, 6], 2).sort((x, y) => x - y);
        const a = Math.floor(n / m1), b = Math.floor(n / m2), ab = Math.floor(n / lcm(m1, m2)), u = a + b - ab;
        return prob(`A number is picked at random from the whole numbers 1 to ${n}. What is the probability it is a multiple of ${m1} or a multiple of ${m2}? Give a fraction in simplest form.`, FR(u, n),
          [`Count the multiples of ${m1}, the multiples of ${m2}, and the numbers that are multiples of both.`, `Multiples of both ${m1} and ${m2} are multiples of ${lcm(m1, m2)}.`],
          [`Multiples of ${m1}: $${a}$. Multiples of ${m2}: $${b}$. Multiples of ${lcm(m1, m2)}: $${ab}$.`, T`$P = \frac{${a} + ${b} - ${ab}}{${n}} = \frac{${u}}{${n}} = ${fTex(frac(u, n))}$.`],
          { mode: "multiples", n, m1, m2 });
      }
      // levels 4-5: decimal probabilities
      let pa, pb, pab;
      do { pa = r.int(10, 80) / 100; pb = r.int(10, 80) / 100; pab = r.int(1, Math.round(Math.min(pa, pb) * 100) - 1) / 100; } while (pa + pb - pab > 1);
      const pu = roundTo(pa + pb - pab, 4);
      const ctx = r.pick([["a shopper buys bread", "a shopper buys milk"], ["it rains on Saturday", "it rains on Sunday"], ["a student takes art", "a student takes music"], ["a phone needs a screen repair", "a phone needs a battery replacement"]]);
      if (level === 4)
        return prob(T`Let $A$: ${ctx[0]}, and $B$: ${ctx[1]}. If $P(A) = ${fmt(pa)}$, $P(B) = ${fmt(pb)}$ and $P(A \text{ and } B) = ${fmt(pab)}$, find $P(A \text{ or } B)$.`, N(pu),
          ["Use the addition rule.", T`$P(A) + P(B) - P(A \text{ and } B)$.`],
          [T`$P(A \text{ or } B) = ${fmt(pa)} + ${fmt(pb)} - ${fmt(pab)} = ${fmt(pu)}$.`], { mode: "or", pa, pb, pab });
      return prob(T`Let $A$: ${ctx[0]}, and $B$: ${ctx[1]}. If $P(A) = ${fmt(pa)}$, $P(B) = ${fmt(pb)}$ and $P(A \text{ or } B) = ${fmt(pu)}$, find $P(A \text{ and } B)$.`, N(pab),
        ["Write the addition rule and substitute what you know.", T`Rearrange: $P(A \text{ and } B) = P(A) + P(B) - P(A \text{ or } B)$.`],
        [T`$${fmt(pu)} = ${fmt(pa)} + ${fmt(pb)} - P(A \text{ and } B)$.`, T`$P(A \text{ and } B) = ${fmt(roundTo(pa + pb, 4))} - ${fmt(pu)} = ${fmt(pab)}$.`], { mode: "and", pa, pb, pu });
    },
  },

  "x.multRule": {
    lesson: L(
      T`The **multiplication rule** finds the probability that two things both happen in sequence: $P(A \text{ and } B) = P(A) \cdot P(B \mid A)$.`,
      T`If the events are **independent** (like separate coin tosses, or drawing *with* replacement), $P(B \mid A) = P(B)$ and you just multiply.`,
      `When drawing **without replacement**, the second draw comes from a smaller collection: one fewer item in total, and one fewer of whatever was taken first. Update both the numerator and the denominator before multiplying.`,
    ),
    gen(r, level) {
      const COL = ["red", "blue", "green", "yellow"];
      if (level === 1) {
        const n = r.pick([4, 6, 8]); const k = r.int(1, n);
        const coin = r.pick(["heads", "tails"]);
        return prob(`A fair coin is tossed and a fair ${n}-sided die (faces 1 to ${n}) is rolled. What is the probability of ${coin} and a ${k}? Give a fraction.`, FR(1, 2 * n),
          ["The coin and the die do not affect each other, so multiply.", `$P(\\text{${coin}}) = \\frac{1}{2}$ and $P(${k}) = \\frac{1}{${n}}$.`],
          [T`$\frac{1}{2} \times \frac{1}{${n}} = \frac{1}{${2 * n}}$.`], { mode: "coinDie", n });
      }
      const ncol = level >= 5 ? 3 : 2;
      const cols = r.sample(COL, ncol);
      const counts = cols.map(() => r.int(2, level >= 4 ? 9 : 6));
      const tot = sum(counts);
      const bag = cols.map((c, i) => `${counts[i]} ${c}`).join(", ").replace(/, ([^,]*)$/, " and $1");
      const repl = level <= 3;
      if (level <= 4) {
        const i1 = r.int(0, ncol - 1), i2 = r.int(0, ncol - 1);
        const n1 = counts[i1], d1 = tot;
        const n2 = repl ? counts[i2] : counts[i2] - (i1 === i2 ? 1 : 0), d2 = repl ? tot : tot - 1;
        const num = n1 * n2, den = d1 * d2;
        return prob(`A bag holds ${bag} marbles. One marble is drawn ${repl ? "and put back, then a second marble is drawn" : "and kept out, then a second marble is drawn"}. What is the probability the first is ${cols[i1]} and the second is ${cols[i2]}? Give a fraction in simplest form.`, FR(num, den),
          [repl ? "Putting the marble back means the second draw is exactly like the first." : "After the first draw there is one fewer marble in the bag" + (i1 === i2 ? ", and one fewer " + cols[i1] + "." : "."), "Multiply the two probabilities."],
          [T`$P(\text{first ${cols[i1]}}) = \frac{${n1}}{${d1}}$.`, T`$P(\text{second ${cols[i2]}}${repl ? "" : T` \mid \text{first ${cols[i1]}}`}) = \frac{${n2}}{${d2}}$.`, T`$\frac{${n1}}{${d1}} \times \frac{${n2}}{${d2}} = \frac{${num}}{${den}} = ${fTex(frac(num, den))}$.`],
          { mode: repl ? "with" : "without", counts, i1, i2 });
      }
      // level 5: both the same colour, without replacement
      let num = 0; const parts = [];
      for (let i = 0; i < ncol; i++) { num += counts[i] * (counts[i] - 1); parts.push(T`\frac{${counts[i]}}{${tot}} \cdot \frac{${counts[i] - 1}}{${tot - 1}}`); }
      const den = tot * (tot - 1);
      return prob(`A bag holds ${bag} marbles. Two marbles are drawn without replacement. What is the probability that both are the same colour? Give a fraction in simplest form.`, FR(num, den),
        ["Split into cases: both " + cols.join(", both ") + ".", "Find each case with the multiplication rule, then add the cases."],
        [`Cases: $${parts.join(" + ")}$.`, T`$= \frac{${num}}{${den}} = ${fTex(frac(num, den))}$.`],
        { mode: "same", counts });
    },
  },

  "x.permComb": {
    lesson: (p = {}) => L(
      T`Counting arrangements comes down to one question: **does order matter?**`,
      T`**Permutations** (order matters, e.g. gold/silver/bronze, a PIN, seats in a row): choosing $r$ from $n$ gives $_nP_r = \frac{n!}{(n - r)!} = n(n-1)(n-2)\cdots$ ($r$ factors).`,
      T`**Combinations** (order does not matter, e.g. a team, a hand of cards, toppings): $_nC_r = \binom{n}{r} = \frac{n!}{r!\,(n - r)!}$. Each group of $r$ can be ordered in $r!$ ways, so divide the permutation count by $r!$.`,
      p.mode === "word" ? T`Bigger problems are built from these pieces: multiply when you make one choice **and** another, use $\frac{n!}{a!\,b!\cdots}$ for arranging letters with repeats, and for "at least one" count everything and subtract the cases with none.` : T`Quick check: $_nC_r \le {}_nP_r$, and they are equal only when $r \le 1$.`,
    ),
    gen(r, level, { mode = "perm" } = {}) {
      const nr = [[4, 6], [5, 8], [6, 10], [8, 12], [10, 15]][level - 1];
      if (mode === "perm" || mode === "comb") {
        const n = r.int(nr[0], nr[1]);
        const k = r.int(2, Math.min(level + 2, n - 1));
        const ans = mode === "perm" ? nPr(n, k) : nCr(n, k);
        const ctxP = [[`In a race with ${n} runners, how many ways can first, second${k > 2 ? ", third" : ""}${k > 3 ? " and so on down to place " + k : ""} be awarded?`, k <= 3], [`A club of ${n} members must choose ${k} different officers (each with a different job). How many ways can this be done?`, true], [`How many ${k}-letter codes can be made from ${n} different letters if no letter is repeated?`, true]];
        const ctxC = [`A coach must pick ${k} players from a squad of ${n} for a training drill. How many different groups are possible?`, `A pizza shop offers ${n} toppings. How many different pizzas have exactly ${k} different toppings?`, `How many ways can a reading group choose ${k} books from a list of ${n}?`];
        let q = mode === "perm" ? r.pick(ctxP)[0] : r.pick(ctxC);
        if (level === 1) q = mode === "perm" ? T`Evaluate $_{${n}}P_{${k}}$.` : T`Evaluate $\binom{${n}}{${k}}$.`;
        const fac = range(n - k + 1, n).reverse();
        const steps = mode === "perm"
          ? [`Order matters: ${n} choices for the first spot, ${n - 1} for the next, and so on for ${k} spots.`, T`$_{${n}}P_{${k}} = ${fac.join(T` \times `)} = ${commas(ans)}$.`]
          : [`Order does not matter, so count ordered selections and divide by the $${k}!$ orders of each group.`, T`$\binom{${n}}{${k}} = \frac{${fac.join(T` \times `)}}{${k}!} = \frac{${commas(nPr(n, k))}}{${factorial(k)}} = ${commas(ans)}$.`];
        return prob(q, N(ans), [mode === "perm" ? "Different orders count as different outcomes here." : "Swapping two chosen items gives the same group, so order does not matter.", mode === "perm" ? `Multiply ${k} decreasing numbers starting at ${n}.` : T`Use $\frac{n!}{r!(n - r)!}$.`], steps, { mode, n, k });
      }
      // word problems
      const kind = level === 1 ? "pair" : level === 2 ? r.pick(["pair", "letters"]) : level === 3 ? r.pick(["letters", "twoGroups"]) : level === 4 ? r.pick(["twoGroups", "atLeast"]) : r.pick(["atLeast", "roles"]);
      if (kind === "pair") {
        const n = r.int(5, 9 + level * 2);
        const order = r.chance();
        const ans = order ? n * (n - 1) : n * (n - 1) / 2;
        const q = order ? `${n} friends enter a pie-baking contest. In how many ways can a winner and a runner-up be chosen?` : `${n} friends each shake hands once with every other friend. How many handshakes happen?`;
        return prob(q, N(ans), ["Decide whether order matters.", order ? "Winner then runner-up is different from the reverse." : "A handshake between Ana and Ben is the same as one between Ben and Ana."],
          [order ? T`$_{${n}}P_2 = ${n} \times ${n - 1} = ${ans}$.` : T`$\binom{${n}}{2} = \frac{${n} \times ${n - 1}}{2} = ${ans}$.`], { mode: "word", kind, n, order });
      }
      if (kind === "letters") {
        const words = ["LEVEL", "BANANA", "PEPPER", "TATTOO", "COFFEE", "BALLOON", "LETTER", "SEESAW", "COOKBOOK", "MISSISSIPPI", "STATISTICS", "ADDRESS"];
        const w = level <= 2 ? r.pick(words.slice(0, 6)) : r.pick(words);
        const cnt = {}; for (const ch of w) cnt[ch] = (cnt[ch] || 0) + 1;
        const reps = Object.values(cnt).filter((c) => c > 1);
        let ans = factorial(w.length); for (const c of reps) ans /= factorial(c);
        return prob(`How many different arrangements are there of the letters in the word **${w}**?`, N(ans),
          [`Start with $${w.length}!$ as if every letter were different.`, "Divide by the factorial of each repeated letter's count, because swapping identical letters changes nothing."],
          [`Repeated letters: ${Object.entries(cnt).filter(([, c]) => c > 1).map(([l, c]) => `${l} ×${c}`).join(", ")}.`, T`$\frac{${w.length}!}{${reps.map((c) => c + "!").join(T` \cdot `)}} = ${commas(ans)}$.`], { mode: "word", kind, word: w });
      }
      if (kind === "twoGroups") {
        const g = r.int(4, 6 + level), b = r.int(4, 6 + level), kg = r.int(1, 3), kb = r.int(1, 3);
        const ans = nCr(g, kg) * nCr(b, kb);
        return prob(`A committee is formed with ${kg} teacher${kg > 1 ? "s" : ""} chosen from ${g} and ${kb} parent${kb > 1 ? "s" : ""} chosen from ${b}. How many different committees are possible?`, N(ans),
          ["Choose the teachers, then choose the parents.", "Multiply the two combination counts."],
          [T`Teachers: $\binom{${g}}{${kg}} = ${nCr(g, kg)}$. Parents: $\binom{${b}}{${kb}} = ${nCr(b, kb)}$.`, `Total: $${nCr(g, kg)} \\times ${nCr(b, kb)} = ${commas(ans)}$.`], { mode: "word", kind, g, b, kg, kb });
      }
      if (kind === "atLeast") {
        const a = r.int(3, 6), b = r.int(4, 8), k = r.int(2, Math.min(4, b));
        const ans = nCr(a + b, k) - nCr(b, k);
        return prob(`A box has ${a} chocolate and ${b} vanilla cupcakes. In how many ways can you choose ${k} cupcakes so that **at least one** is chocolate? (Cupcakes are all different.)`, N(ans),
          ["Count all possible choices, then remove the ones with no chocolate.", `"No chocolate" means all ${k} come from the ${b} vanilla cupcakes.`],
          [T`All choices: $\binom{${a + b}}{${k}} = ${nCr(a + b, k)}$. No chocolate: $\binom{${b}}{${k}} = ${nCr(b, k)}$.`, `At least one chocolate: $${nCr(a + b, k)} - ${nCr(b, k)} = ${commas(ans)}$.`], { mode: "word", kind, a, b, k });
      }
      const n = r.int(8, 14), k = r.int(2, 4);
      const ans = n * nCr(n - 1, k);
      return prob(`From ${n} volunteers, an event needs one team leader and a crew of ${k} helpers (the helpers have identical jobs). How many ways can this be done?`, N(ans),
        ["The leader is one special role: pick the leader first.", `Then choose ${k} helpers from the ${n - 1} people left; their order does not matter.`],
        [`Leader: $${n}$ ways.`, T`Helpers: $\binom{${n - 1}}{${k}} = ${nCr(n - 1, k)}$.`, `Total: $${n} \\times ${nCr(n - 1, k)} = ${commas(ans)}$.`], { mode: "word", kind: "roles", n, k });
    },
  },

  "x.binomial": {
    lesson: L(
      T`A **binomial setting** has a fixed number $n$ of independent trials, each a success with the same probability $p$. The number of successes $X$ is binomial.`,
      T`$P(X = k) = \binom{n}{k} p^k (1 - p)^{n - k}$. The $\binom{n}{k}$ counts the different positions the $k$ successes could take; $p^k(1 - p)^{n - k}$ is the chance of any one such arrangement.`,
      T`For "at most" or "at least", add several of these terms, or use the complement: $P(X \ge 1) = 1 - P(X = 0)$.`,
    ),
    gen(r, level) {
      const n = r.int(3 + level, 5 + level * 2);
      const p = r.pick(level <= 2 ? [0.5, 0.2, 0.25, 0.4] : [0.1, 0.2, 0.3, 0.35, 0.6, 0.7, 0.75, 0.9]);
      const term = (k) => nCr(n, k) * p ** k * (1 - p) ** (n - k);
      const ctx = r.pick([[`a basketball player who makes ${pct(p * 100)} of free throws takes ${n} shots`, "shots made"], [`${n} seeds are planted and each germinates with probability ${fmt(p)}`, "seeds that germinate"], [`a quiz has ${n} questions and a student guesses each with a ${pct(p * 100)} chance of being right`, "correct answers"], [`${n} customers each buy a drink with probability ${fmt(p)}`, "customers who buy a drink"]]);
      let mode, k, val, desc, steps;
      if (level <= 3) { mode = "eq"; k = r.int(level === 1 ? 0 : 1, n - 1); val = term(k); desc = `exactly ${k}`; steps = [T`$P(X = ${k}) = \binom{${n}}{${k}} (${fmt(p)})^{${k}} (${fmt(1 - p)})^{${n - k}}$.`, T`$= ${nCr(n, k)} \times ${fmt(p ** k, 6)} \times ${fmt((1 - p) ** (n - k), 6)} \approx ${fmt(val, 4)}$.`]; }
      else if (level === 4) { mode = "le"; k = r.int(1, 2); val = 0; const ts = []; for (let i = 0; i <= k; i++) { val += term(i); ts.push(`P(X = ${i})`); } desc = `at most ${k}`; steps = [`$P(X \\le ${k}) = ${ts.join(" + ")}$.`, `$= ${range(0, k).map((i) => fmt(term(i), 4)).join(" + ")} \\approx ${fmt(val, 4)}$.`]; }
      else { mode = "ge"; k = r.int(1, 2); let below = 0; for (let i = 0; i < k; i++) below += term(i); val = 1 - below; desc = `at least ${k}`; steps = [`Use the complement: $P(X \\ge ${k}) = 1 - ${k === 1 ? "P(X = 0)" : "[P(X = 0) + P(X = 1)]"}$.`, `$P(X = 0) \\approx ${fmt(term(0), 4)}$${k === 2 ? `, $P(X = 1) \\approx ${fmt(term(1), 4)}$` : ""}.`, `$1 - ${fmt(below, 4)} \\approx ${fmt(val, 4)}$.`]; }
      const ans = roundTo(val, 4);
      steps.push(`Rounded: $${fmt(ans)}$.`);
      return prob(`Suppose ${ctx[0]}. What is the probability of ${desc} ${ctx[1]}? Round to four decimal places.`, N(ans, 0.0001),
        [T`Identify $n = ${n}$, $p = ${fmt(p)}$.`, mode === "eq" ? T`Use $\binom{n}{k}p^k(1-p)^{n-k}$ with $k = ${k}$.` : mode === "le" ? "Add the probabilities for 0 up to " + k + "." : "The complement (fewer than " + k + ") has fewer terms."],
        steps, { n, p, k, mode });
    },
  },

  "x.expectedValue": {
    lesson: L(
      T`The **expected value** of a random quantity is its long-run average: multiply each possible value by its probability and add, $E(X) = \sum x \cdot P(x)$.`,
      `It need not be a value that can actually happen (the expected roll of a die is 3.5). For a game, a negative expected value means you lose money on average if you keep playing.`,
      `For a game, use **net** amounts: a prize minus what you paid to play.`,
    ),
    gen(r, level) {
      if (level === 1) {
        const vals = r.sample(range(1, 12), r.int(3, 4)).sort((a, b) => a - b);
        const sp = vals.map(String);
        const ev = frac(sum(vals), vals.length);
        return prob(`A fair spinner has ${vals.length} equal sections labelled $${vals.join(", ")}$. What is the expected value of a spin? (Give an exact decimal or fraction.)`, ev.d === 1 ? N(ev.n) : { kind: "frac", n: ev.n, d: ev.d },
          ["Each section has the same probability.", "The expected value is the average of the labels."],
          [T`$E = \frac{${vals.join(" + ")}}{${vals.length}} = ${fTex(ev)}$${ev.d !== 1 ? ` $= ${fmt(ev.n / ev.d, 4)}$` : ""}.`], { mode: "spinner", vals }, { visual: { type: "spinner", sections: sp } });
      }
      if (level === 2 || level === 4) {
        const k = level === 2 ? 3 : 4;
        let ps; do { ps = range(1, k - 1).map(() => r.int(1, 5) / 10); } while (sum(ps) >= 0.95);
        ps.push(roundTo(1 - sum(ps), 2));
        const xs = r.sample(range(0, level === 2 ? 6 : 12), k).sort((a, b) => a - b);
        const ev = roundTo(sum(xs.map((x, i) => x * ps[i])), 4);
        const ctx = level === 2 ? "The table shows the number of goals $X$ a team scores in a match and the probability of each." : "The table shows the number of customers $X$ arriving in a minute at a café and the probability of each.";
        return prob(`${ctx} Find the expected value $E(X)$.`, N(ev),
          ["Multiply each value by its probability.", "Add the products."],
          [`$E(X) = ${xs.map((x, i) => `${x}(${fmt(ps[i])})`).join(" + ")}$.`, `$= ${xs.map((x, i) => fmt(x * ps[i])).join(" + ")} = ${fmt(ev)}$.`],
          { mode: "table", xs, ps }, { visual: { type: "table", head: ["$x$", ...xs.map(String)], rows: [["$P(x)$", ...ps.map((v) => fmt(v))]] } });
      }
      if (level === 3) {
        const cost = r.pick([1, 2, 5]), prize = r.pick([5, 10, 20, 25]);
        const p = r.pick([0.05, 0.1, 0.15, 0.2, 0.25]);
        const ev = roundTo(p * (prize - cost) + (1 - p) * -cost, 4);
        return prob(`It costs ${D(cost)} to play a fairground game. You win a prize worth ${D(prize)} with probability $${fmt(p)}$; otherwise you win nothing. What is the expected net gain (in dollars) per game? Use a negative number for a loss.`, { kind: "num", value: ev, unit: "dollars" },
          [`If you win, your net gain is ${D(prize)} − ${D(cost)}. If you lose, it is −${D(cost)}.`, "Multiply each net amount by its probability and add."],
          [`Win: $${prize - cost}$ with probability $${fmt(p)}$; lose: $-${cost}$ with probability $${fmt(1 - p)}$.`, `$E = ${prize - cost}(${fmt(p)}) + (-${cost})(${fmt(1 - p)}) = ${fmt(p * (prize - cost))} - ${fmt((1 - p) * cost)} = ${fmt(ev)}$.`, ev < 0 ? `On average you lose ${D(-ev)} per game.` : `On average you gain ${D(ev)} per game.`],
          { mode: "game", cost, prize, p }, { unit: "dollars" });
      }
      // level 5: raffle with several prizes
      const tickets = r.pick([200, 500, 1000]), price = r.pick([2, 5, 10]);
      const prizes = [r.pick([100, 200, 250, 500]), r.pick([25, 50]), r.pick([10, 20])];
      const counts = [1, r.int(2, 4), r.int(5, 10)];
      const totalPrize = sum(prizes.map((v, i) => v * counts[i]));
      const ev = roundTo(totalPrize / tickets - price, 4);
      return prob(`A raffle sells ${tickets} tickets at ${D(price)} each. Prizes: ${counts[0]} prize of ${D(prizes[0])}, ${counts[1]} prizes of ${D(prizes[1])} and ${counts[2]} prizes of ${D(prizes[2])}. Each ticket can win at most one prize. What is the expected net gain (in dollars) of buying one ticket? Use a negative number for a loss.`, { kind: "num", value: ev, unit: "dollars" },
        ["Find the expected prize money for one ticket: total prize money divided by the number of tickets.", "Subtract the ticket price."],
        [`Total prizes: $${counts[0]}(${prizes[0]}) + ${counts[1]}(${prizes[1]}) + ${counts[2]}(${prizes[2]}) = ${totalPrize}$.`, T`Expected winnings per ticket: $\frac{${totalPrize}}{${tickets}} = ${fmt(totalPrize / tickets)}$.`, `Net: $${fmt(totalPrize / tickets)} - ${price} = ${fmt(ev)}$ dollars.`],
        { mode: "raffle", tickets, price, prizes, counts }, { unit: "dollars" });
    },
  },

  "x.geomProb": {
    lesson: L(
      T`In **geometric probability** outcomes are points chosen at random in a length, area or region, so $P = \frac{\text{favourable length or area}}{\text{total length or area}}$.`,
      `For a dart that always hits a board at a random spot, the chance of landing in a region is that region's share of the board's area.`,
      T`Circles bring in $\pi$: a circle of radius $r$ has area $\pi r^2$. For rings and circles inside circles, $\pi$ cancels and the answer is a plain fraction.`,
    ),
    gen(r, level) {
      if (level === 1) {
        const Lg = r.int(6, 20), a = r.int(0, Lg - 3), b = r.int(a + 1, Lg);
        return prob(`A point is chosen at random on a segment from $0$ to $${Lg}$ on a number line. What is the probability it lies between $${a}$ and $${b}$? Give a fraction in simplest form.`, FR(b - a, Lg),
          ["Compare the length of the target part with the whole length.", `The target part has length $${b} - ${a}$.`], [T`$P = \frac{${b - a}}{${Lg}} = ${fTex(frac(b - a, Lg))}$.`], { mode: "segment", L: Lg, a, b },
          { visual: { type: "numberline", min: 0, max: Lg, step: 1, labelEvery: Lg > 12 ? 2 : 1, points: [{ x: a }, { x: b }] } });
      }
      if (level === 2) {
        const s = r.int(6, 15), t = r.int(2, s - 2);
        return prob(`A square dartboard has side $${s}$ cm and a square bullseye of side $${t}$ cm. A dart lands at a random point on the board. What is the probability it hits the bullseye? Give a fraction in simplest form.`, FR(t * t, s * s),
          ["Find both areas.", "Divide the small area by the large one."], [T`$P = \frac{${t}^2}{${s}^2} = \frac{${t * t}}{${s * s}} = ${fTex(frac(t * t, s * s))}$.`], { mode: "squares", s, t });
      }
      if (level === 4) {
        const R = r.int(4, 12), q = r.int(1, R - 1);
        return prob(`A circular target has radius $${R}$ and a central circle of radius $${q}$, both with the same centre. A dart hits the target at random. What is the probability it lands in the outer ring (outside the central circle)? Give a fraction in simplest form.`, FR(R * R - q * q, R * R),
          [T`Ring area = big circle − small circle = $\pi(${R}^2 - ${q}^2)$.`, T`Divide by $\pi \cdot ${R}^2$; the $\pi$ cancels.`], [T`$P = \frac{\pi(${R * R} - ${q * q})}{\pi \cdot ${R * R}} = \frac{${R * R - q * q}}{${R * R}} = ${fTex(frac(R * R - q * q, R * R))}$.`], { mode: "ring", R, q });
      }
      const w = r.int(8, 20), h = level === 3 ? w : r.int(8, 20), rad = r.int(1, Math.floor(Math.min(w, h) / 2));
      const p = Math.PI * rad * rad / (w * h), ans = roundTo(p, 3);
      return prob(`A circle of radius $${rad}$ cm is painted inside a ${w === h ? `square of side $${w}$ cm` : `rectangle measuring $${w}$ cm by $${h}$ cm`}. A point inside the ${w === h ? "square" : "rectangle"} is chosen at random. What is the probability it lies inside the circle? Round to three decimal places.`, N(ans, 0.001),
        [T`Circle area is $\pi r^2$.`, "Divide the circle's area by the area of the whole shape."], [T`$P = \frac{\pi \cdot ${rad}^2}{${w} \times ${h}} = ${(() => { const f = frac(rad * rad, w * h); return f.d === 1 ? `${f.n === 1 ? "" : f.n}\\pi` : `\\frac{${f.n === 1 ? "" : f.n}\\pi}{${f.d}}`; })()} \approx ${fmt(ans)}$.`], { mode: "circleIn", w, h, rad });
    },
  },
});

/* ---- regression / correlation helpers */
function linfit(pts) {
  const n = pts.length, mx = sum(pts.map((p) => p[0])) / n, my = sum(pts.map((p) => p[1])) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  const m = sxy / sxx;
  return { m, b: my - m * mx, r: syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy), mx, my, sxy, sxx };
}

Object.assign(STATS, {
  "x.regression": {
    lesson: L(
      T`The **least-squares regression line** $\hat{y} = a + bx$ is the line that makes the sum of squared vertical distances from the points as small as possible.`,
      T`Slope: $b = \frac{\sum (x - \bar{x})(y - \bar{y})}{\sum (x - \bar{x})^2}$. Intercept: $a = \bar{y} - b\bar{x}$ (the line always passes through the point of means $(\bar{x}, \bar{y})$).`,
      `A table with columns for $x - \\bar{x}$, $y - \\bar{y}$, their product and $(x - \\bar{x})^2$ keeps the arithmetic organised. Keep full precision until the final answer.`,
      T`Use the line to **predict** by substituting an $x$-value, ideally one inside the range of the data.`,
    ),
    gen(r, level) {
      const n = [4, 5, 5, 6, 7][level - 1];
      const xs = r.sample(range(1, level >= 4 ? 15 : 10), n).sort((a, b) => a - b);
      const m0 = r.nz(-4, 4), b0 = r.int(-5, 20);
      const noise = level === 1 ? 0 : level <= 3 ? 2 : 4;
      const pts = xs.map((x) => [x, m0 * x + b0 + (noise ? r.int(-noise, noise) : 0)]);
      if (new Set(pts.map((p) => p[1])).size === 1) pts[0][1] += 1;
      const f = linfit(pts);
      const ask = level <= 2 ? "slope" : level === 3 ? r.pick(["slope", "intercept"]) : level === 4 ? "intercept" : "predict";
      const x0 = ask === "predict" ? r.int(xs[0], xs[n - 1]) : null;
      const val = ask === "slope" ? f.m : ask === "intercept" ? f.b : f.b + f.m * x0;
      const ans = roundTo(val, 2);
      const head = ["$x$", ...xs.map(String)], row = ["$y$", ...pts.map((p) => String(p[1]))];
      const desc = ask === "slope" ? "the **slope** of the least-squares regression line" : ask === "intercept" ? "the **y-intercept** of the least-squares regression line" : `the predicted value of $y$ when $x = ${x0}$, using the least-squares regression line`;
      const steps = [T`Means: $\bar{x} = ${fmt(f.mx, 4)}$, $\bar{y} = ${fmt(f.my, 4)}$.`, T`$\sum (x - \bar{x})(y - \bar{y}) = ${fmt(f.sxy, 4)}$ and $\sum (x - \bar{x})^2 = ${fmt(f.sxx, 4)}$.`, T`Slope $b = \frac{${fmt(f.sxy, 4)}}{${fmt(f.sxx, 4)}} \approx ${fmt(f.m, 4)}$.`];
      if (ask !== "slope") steps.push(T`Intercept $a = \bar{y} - b\bar{x} = ${fmt(f.my, 4)} - (${fmt(f.m, 4)})(${fmt(f.mx, 4)}) \approx ${fmt(f.b, 4)}$.`);
      if (ask === "predict") steps.push(T`$\hat{y} = ${fmt(f.b, 4)} + ${fmt(f.m, 4)}(${x0}) \approx ${fmt(ans)}$.`);
      else steps.push(`Rounded: $${fmt(ans)}$.`);
      return prob(`Find ${desc} for these data. Round to the nearest hundredth (do not round in the middle of the working).`, N(ans, ask === "slope" ? 0.01 : 0.02),
        [T`Find $\bar{x}$ and $\bar{y}$ first.`, T`$b = \frac{\sum (x - \bar{x})(y - \bar{y})}{\sum (x - \bar{x})^2}$${ask !== "slope" ? T`, then $a = \bar{y} - b\bar{x}$` : ""}.`],
        steps, { pts, ask, x0 }, { visual: { type: "table", head, rows: [row] } });
    },
  },

  "x.correlation": {
    lesson: L(
      T`The **correlation coefficient** $r$ (between $-1$ and $1$) measures the strength and direction of a *linear* relationship.`,
      T`Sign: $r > 0$ means $y$ tends to rise as $x$ rises; $r < 0$ means it tends to fall. Size: values near $\pm 1$ mean the points hug a straight line (strong); values near $0$ mean little or no linear pattern. As a rough guide, $|r| \ge 0.8$ is strong and $0.3$ to $0.7$ is moderate or weak.`,
      `Correlation is not causation: two quantities can move together because of a third factor or by coincidence, so a correlation alone never proves that one thing causes another.`,
    ),
    gen(r, level) {
      const CATS = [["strong positive", 0.85, 1.0001, 1], ["weak positive", 0.35, 0.65, 1], ["no", -0.15, 0.15, 0], ["weak negative", -0.65, -0.35, -1], ["strong negative", -1.0001, -0.85, -1]];
      const RV = { "strong positive": "0.95", "weak positive": "0.5", "no": "0", "weak negative": "-0.5", "strong negative": "-0.95" };
      if (level >= 4) {
        const ctx = r.pick([["hours spent studying", "exam score"], ["daily temperature", "ice creams sold"], ["hours of screen time before bed", "hours of sleep"], ["the age of a car", "its resale value"], ["shoe size", "reading speed"]]);
        const cat = r.pick(CATS);
        let rv = roundTo(r.int(Math.ceil(Math.max(cat[1], -0.99) * 100), Math.floor(Math.min(cat[2], 0.99) * 100)) / 100, 2);
        const dir = rv > 0 ? "increase" : "decrease";
        const strength = Math.abs(rv) >= 0.85 ? "strong" : Math.abs(rv) >= 0.35 ? "weak" : "no";
        const right = strength === "no" ? `There is little or no linear relationship between ${ctx[0]} and ${ctx[1]}.` : `There is a ${strength} ${rv > 0 ? "positive" : "negative"} linear relationship: as ${ctx[0]} increases, ${ctx[1]} tends to ${dir}.`;
        const wrongs = [
          `There is a strong ${rv > 0 ? "negative" : "positive"} linear relationship: as ${ctx[0]} increases, ${ctx[1]} tends to ${rv > 0 ? "decrease" : "increase"}.`,
          `Increasing ${ctx[0]} causes ${ctx[1]} to ${rv >= 0 ? "increase" : "decrease"}.`,
          strength === "no" ? `There is a strong positive linear relationship: as ${ctx[0]} increases, ${ctx[1]} tends to increase.` : `There is little or no linear relationship between ${ctx[0]} and ${ctx[1]}.`,
          strength === "strong" ? `There is a weak ${rv > 0 ? "positive" : "negative"} linear relationship: as ${ctx[0]} increases, ${ctx[1]} tends to ${dir}.` : strength === "weak" ? `There is a strong ${rv > 0 ? "positive" : "negative"} linear relationship: as ${ctx[0]} increases, ${ctx[1]} tends to ${dir}.` : `Every increase in ${ctx[0]} is matched by an equal increase in ${ctx[1]}.`,
        ];
        const ch = mc(r, right, wrongs, level === 4 ? 2 : 3);
        return prob(`A study of ${level === 4 ? 30 : 120} people found a correlation of $r = ${fmt(rv)}$ between ${ctx[0]} and ${ctx[1]}. Which statement is best supported?`, ch.a,
          ["Look at the sign of r for direction and its size for strength.", "Remember that correlation alone does not show cause and effect."],
          [`The sign is ${rv > 0 ? "positive" : rv < 0 ? "negative" : "zero"} and $|r| = ${fmt(Math.abs(rv))}$, which is ${strength === "no" ? "close to 0" : strength}.`, `So: ${right}`], { mode: "interpret", r: rv, strength }, { choices: ch.choices });
      }
      const cat = r.pick(level === 1 ? [CATS[0], CATS[2], CATS[4]] : CATS);
      const n = level === 1 ? 10 : 12;
      let pts, f;
      for (let t = 0; t < 200; t++) {
        const noise = cat[0].startsWith("strong") ? 1.5 : cat[0].startsWith("weak") ? 12 : 8;
        pts = range(1, n).map((x) => [x, cat[3] === 0 ? r.int(2, 18) : Math.round(10 + cat[3] * (x - n / 2) * 1.2 + (r() * 2 - 1) * noise)]);
        f = linfit(pts);
        if (f.r >= cat[1] && f.r <= cat[2]) break;
        pts = null;
      }
      if (!pts) {
        const FALL = { "strong positive": [3, 4, 6, 7, 9, 10, 12, 13, 15, 16, 18, 19], "weak positive": [5, 12, 3, 9, 14, 6, 11, 16, 8, 13, 17, 10], "no": [9, 14, 4, 12, 8, 15, 5, 11, 13, 6, 10, 9], "weak negative": [10, 17, 13, 8, 16, 11, 6, 14, 9, 3, 12, 5], "strong negative": [19, 18, 16, 15, 13, 12, 10, 9, 7, 6, 4, 3] };
        pts = FALL[cat[0]].slice(0, n).map((y, i) => [i + 1, y]);
        f = linfit(pts);
      }
      if (level <= 2) {
        const right = cat[0] === "no" ? "No correlation" : cat[0][0].toUpperCase() + cat[0].slice(1) + " correlation";
        const opts = CATS.map((c) => (c[0] === "no" ? "No correlation" : c[0][0].toUpperCase() + c[0].slice(1) + " correlation"));
        const ch = mc(r, right, opts, level === 1 ? 2 : 4);
        return prob("Which best describes the correlation shown in the scatter plot?", ch.a,
          ["Do the points rise or fall from left to right?", "How tightly do they cluster around a straight line?"],
          [`The points ${cat[3] > 0 ? "rise" : cat[3] < 0 ? "fall" : "show no upward or downward trend"}${cat[3] ? " and are " + (cat[0].startsWith("strong") ? "close to a line" : "loosely scattered") : ""}.`, `(Here $r \\approx ${fmt(f.r, 2)}$.) Answer: ${right}.`], { mode: "describe", pts, cat: cat[0] }, { choices: ch.choices, visual: { type: "scatter", points: pts } });
      }
      const ch = mc(r, RV[cat[0]], Object.values(RV), level === 3 ? 3 : 4);
      ch.choices = ch.choices.map((c) => `$r = ${c}$`);
      return prob("Which value of the correlation coefficient $r$ best matches the scatter plot?", ch.a,
        ["Decide the sign from the direction of the trend.", "Decide whether the points lie close to a line (|r| near 1) or not."],
        [`The trend is ${cat[3] > 0 ? "upward" : cat[3] < 0 ? "downward" : "flat"} and ${cat[0].startsWith("strong") ? "tight" : cat[0] === "no" ? "patternless" : "loose"}.`, `The actual value is $r \\approx ${fmt(f.r, 2)}$, closest to $${RV[cat[0]]}$.`], { mode: "value", pts, cat: cat[0], options: Object.values(RV) }, { choices: ch.choices, visual: { type: "scatter", points: pts } });
    },
  },

  "x.confInterval": {
    lesson: L(
      T`A **confidence interval** estimates a population value as *estimate* $\pm$ *margin of error*.`,
      T`For a mean with known $\sigma$: $E = z^* \frac{\sigma}{\sqrt{n}}$. For a proportion: $E = z^* \sqrt{\frac{\hat{p}(1 - \hat{p})}{n}}$, where $\hat{p}$ is the sample proportion.`,
      T`Critical values: $z^* = 1.645$ for 90%, $1.96$ for 95%, $2.576$ for 99%. Higher confidence means a wider interval; a larger sample means a narrower one.`,
      T`To plan a study, solve the margin formula for the sample size: $n = \left(\frac{z^* \sigma}{E}\right)^2$, always rounded **up**.`,
    ),
    gen(r, level) {
      const ZS = { 90: 1.645, 95: 1.96, 99: 2.576 };
      const conf = level === 1 ? 95 : r.pick([90, 95, 99]);
      const zs = ZS[conf];
      if (level === 3) {
        const n = r.pick([100, 200, 400, 500, 800, 1000]), x = r.int(Math.round(n * 0.15), Math.round(n * 0.85));
        const ph = x / n, E = zs * Math.sqrt(ph * (1 - ph) / n), ans = roundTo(E, 3);
        return prob(`In a random sample of ${n} voters, ${x} support a new park. Find the margin of error for a ${conf}% confidence interval for the proportion of all voters who support it. Round to three decimal places.`, N(ans, 0.001),
          [T`$\hat{p} = \frac{${x}}{${n}}$.`, T`$E = z^*\sqrt{\frac{\hat{p}(1-\hat{p})}{n}}$ with $z^* = ${zs}$.`],
          [T`$\hat{p} = ${fmt(ph)}$.`, T`$E = ${zs}\sqrt{\frac{${fmt(ph)}(${fmt(1 - ph)})}{${n}}} \approx ${fmt(E, 5)}$.`, `Rounded: $${fmt(ans)}$.`], { mode: "prop", n, x, conf });
      }
      const ctx = r.pick([["the mean weight of cereal boxes", "g"], ["the mean commute time of workers", "minutes"], ["the mean length of trout in a lake", "cm"], ["the mean daily screen time of teenagers", "minutes"]]);
      const sigma = r.int(4, 30);
      if (level === 5) {
        const E = r.pick([1, 2, 2.5, 3, 4, 5]);
        let raw = (zs * sigma / E) ** 2;
        if (Math.abs(raw - Math.round(raw)) < 1e-6) raw = Math.round(raw);
        const nn = Math.ceil(raw - 1e-9);
        return prob(`A researcher wants to estimate ${ctx[0]} to within $${fmt(E)}$ ${ctx[1]} with ${conf}% confidence. The population standard deviation is $${sigma}$ ${ctx[1]}. What is the smallest sample size needed?`, N(nn),
          [T`Use $n = \left(\frac{z^*\sigma}{E}\right)^2$ with $z^* = ${zs}$.`, "Always round up, even if the decimal part is small."],
          [T`$n = \left(\frac{${zs} \times ${sigma}}{${fmt(E)}}\right)^2 = (${fmt(zs * sigma / E, 4)})^2 \approx ${fmt(raw, 3)}$.`, `Round up: $n = ${nn}$.`], { mode: "size", E, sigma, conf });
      }
      const n = level <= 2 ? r.pick([16, 25, 36, 49, 64, 81, 100]) : r.int(20, 150);
      const xbar = r.int(30, 400);
      const E = zs * sigma / Math.sqrt(n);
      if (level === 4) {
        const lo = roundTo(xbar - E, 2), hi = roundTo(xbar + E, 2);
        return prob(`A random sample of ${n} gives a sample mean of $${xbar}$ ${ctx[1]} for ${ctx[0]}. The population standard deviation is $${sigma}$ ${ctx[1]}. Find the ${conf}% confidence interval as (lower, upper), each rounded to the nearest hundredth.`, { kind: "tuple", items: [N(lo, 0.01), N(hi, 0.01)] },
          [T`Margin $E = z^*\frac{\sigma}{\sqrt{n}}$ with $z^* = ${zs}$.`, T`The interval is $\bar{x} - E$ to $\bar{x} + E$.`],
          [T`$E = ${zs} \times \frac{${sigma}}{\sqrt{${n}}} \approx ${fmt(E, 4)}$.`, `Lower: $${xbar} - ${fmt(E, 4)} \\approx ${fmt(lo)}$; upper: $${xbar} + ${fmt(E, 4)} \\approx ${fmt(hi)}$.`, `Interval: $(${fmt(lo)}, ${fmt(hi)})$.`], { mode: "interval", n, xbar, sigma, conf });
      }
      const ans = roundTo(E, 2);
      return prob(`A random sample of ${n} is used to estimate ${ctx[0]}. The population standard deviation is $${sigma}$ ${ctx[1]}. Find the margin of error for a ${conf}% confidence interval. Round to the nearest hundredth.`, N(ans, 0.01),
        [`For ${conf}% confidence, $z^* = ${zs}$.`, T`$E = z^*\frac{\sigma}{\sqrt{n}}$.`],
        [T`$E = ${zs} \times \frac{${sigma}}{\sqrt{${n}}} = ${zs} \times ${fmt(sigma / Math.sqrt(n), 4)} \approx ${fmt(ans)}$.`], { mode: "mean", n, sigma, conf }, { unit: ctx[1] });
    },
  },

  "x.hypothesisTest": {
    lesson: L(
      T`A **hypothesis test** weighs evidence against a default claim. The **null hypothesis** $H_0$ states "no change / no effect" with an equals sign (e.g. $\mu = 50$). The **alternative** $H_a$ is what the researcher suspects: $\mu < 50$, $\mu > 50$, or $\mu \ne 50$.`,
      T`For a mean with known $\sigma$, the **test statistic** is $z = \frac{\bar{x} - \mu_0}{\sigma / \sqrt{n}}$: how many standard errors the sample mean is from the claimed value.`,
      T`The **p-value** is the probability of a result at least this extreme if $H_0$ were true. For a two-sided test, $p = 2(1 - \Phi(|z|))$. If $p < \alpha$ (often $0.05$), **reject** $H_0$; otherwise **fail to reject** it (which is not the same as proving it true). At $\alpha = 0.05$ two-sided, that means rejecting when $|z| > 1.96$.`,
    ),
    gen(r, level) {
      const ctx = r.pick([["mean battery life of a laptop", "hours", 8, 12], ["mean fill volume of juice bottles", "mL", 300, 500], ["mean waiting time at a clinic", "minutes", 15, 40], ["mean mass of a chocolate bar", "g", 45, 100]]);
      const mu0 = r.int(ctx[2], ctx[3]);
      if (level === 1) {
        const dir = r.pick(["<", ">", "ne"]);
        const story = dir === "<" ? "suspects it is actually less" : dir === ">" ? "suspects it is actually greater" : "suspects it is different (either way)";
        const H = (a, b) => `$H_0: \\mu ${a} ${mu0}$, $H_a: \\mu ${b} ${mu0}$`;
        const right = H("=", dir === "ne" ? "\\ne" : dir);
        const ch = mc(r, right, [H("=", "<"), H("=", ">"), H("=", "\\ne"), H(dir === "ne" ? "\\ne" : dir, "=")]);
        return prob(`A manufacturer claims the ${ctx[0]} is $${mu0}$ ${ctx[1]}. An inspector ${story}. Which hypotheses should be tested?`, ch.a,
          ["The null hypothesis always contains the equals sign and the claimed value.", "The alternative matches what the inspector suspects."],
          [`$H_0$ is the claim: $\\mu = ${mu0}$.`, `The suspicion gives $H_a: \\mu ${dir === "ne" ? "\\ne" : dir} ${mu0}$.`], { mode: "hyp", dir }, { choices: ch.choices });
      }
      const sigma = r.int(2, 12), n = r.pick([16, 25, 36, 49, 64, 100]);
      if (level === 3) {
        let z; do { z = roundTo(r.int(-350, 350) / 100, 2); } while (Math.abs(Math.abs(z) - 1.96) < 0.06);
        const rej = Math.abs(z) > 1.96;
        const R1 = T`Reject $H_0$, because $|z| > 1.96$`, R2 = T`Fail to reject $H_0$, because $|z| \le 1.96$`;
        const ch = mc(r, rej ? R1 : R2, [rej ? R2 : R1, T`Accept $H_a$ as proven, because $z \ne 0$`, T`Accept $H_0$ as proven true, because $z$ is small`]);
        return prob(T`A two-sided test of $H_0: \mu = ${mu0}$ against $H_a: \mu \ne ${mu0}$ gives a test statistic of $z = ${fmt(z)}$. What is the decision at the $\alpha = 0.05$ level?`, ch.a,
          [T`For a two-sided test at $\alpha = 0.05$, the critical values are $\pm 1.96$.`, "Reject only if the statistic is beyond a critical value."],
          [`$|z| = ${fmt(Math.abs(z))}$, which is ${rej ? "greater than" : "not greater than"} $1.96$.`, rej ? "Reject the null hypothesis." : "Fail to reject the null hypothesis."], { mode: "decide", z }, { choices: ch.choices });
      }
      let xbar, z;
      for (let t = 0; t < 100; t++) { xbar = roundTo(mu0 + r.int(-30, 30) / 10 * sigma / Math.sqrt(n) * 1.2, 1); z = (xbar - mu0) / (sigma / Math.sqrt(n)); if (z !== 0 && Math.abs(Math.abs(z) - 1.96) > 0.08) break; }
      const se = sigma / Math.sqrt(n);
      const zsteps = [T`Standard error: $\frac{\sigma}{\sqrt{n}} = \frac{${sigma}}{\sqrt{${n}}} = ${fmt(se, 4)}$.`, T`$z = \frac{${fmt(xbar)} - ${mu0}}{${fmt(se, 4)}} \approx ${fmt(z, 4)}$.`];
      const intro = `A sample of ${n} gives a mean ${ctx[0].replace("mean ", "")} of $${fmt(xbar)}$ ${ctx[1]}. The population standard deviation is $${sigma}$ ${ctx[1]}. Test $H_0: \\mu = ${mu0}$ against $H_a: \\mu \\ne ${mu0}$.`;
      if (level === 2) {
        const ans = roundTo(z, 2);
        return prob(`${intro} Find the test statistic $z$, rounded to the nearest hundredth.`, N(ans, 0.01),
          [T`First find the standard error $\sigma / \sqrt{n}$.`, T`$z = \frac{\bar{x} - \mu_0}{\sigma / \sqrt{n}}$.`], [...zsteps, `Rounded: $z \\approx ${fmt(ans)}$.`], { mode: "z", xbar, mu0, sigma, n });
      }
      if (level === 4) {
        const rej = Math.abs(z) > 1.96;
        const R1 = "Reject $H_0$: there is significant evidence the mean differs", R2 = "Fail to reject $H_0$: there is not significant evidence the mean differs";
        const ch = mc(r, rej ? R1 : R2, [rej ? R2 : R1, "Accept $H_0$: the mean is proven to equal the claim", "The test cannot be carried out with this information"]);
        return prob(`${intro} What is the conclusion at $\\alpha = 0.05$?`, ch.a,
          ["Compute the z statistic.", "Compare |z| with 1.96."], [...zsteps, `$|z| ${rej ? ">" : "\\le"} 1.96$, so ${rej ? "reject" : "fail to reject"} $H_0$.`], { mode: "zdecide", xbar, mu0, sigma, n }, { choices: ch.choices });
      }
      const pv = 2 * (1 - normalCdf(Math.abs(z))), ans = roundTo(pv, 3);
      return prob(`${intro} Find the p-value, rounded to three decimal places.`, N(ans, 0.002),
        ["Compute z, then the area beyond |z| in one tail.", "Double it because the test is two-sided."], [...zsteps, T`$p = 2(1 - \Phi(${fmt(Math.abs(z), 2)})) \approx ${fmt(pv, 4)}$.`, `Rounded: $${fmt(ans)}$.`], { mode: "p", xbar, mu0, sigma, n });
    },
  },

  "x.bayes": {
    lesson: L(
      T`**Bayes' theorem** reverses a conditional probability: $P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}$.`,
      T`The denominator usually needs the **law of total probability**: $P(B) = P(B \mid A)P(A) + P(B \mid \text{not } A)P(\text{not } A)$.`,
      `A tree diagram or a table of imagined counts (say, 10 000 people) makes it concrete: find everyone who ends up in B, then ask what fraction of them came from A.`,
      `Surprising but true: a fairly accurate test for something rare still gives many false alarms, because the rare group is so small.`,
    ),
    gen(r, level) {
      if (level <= 2) {
        const tot = r.pick([200, 400, 500, 1000]);
        const a = Math.round(tot * r.int(2, 6) / 20);
        const bGivenA = Math.round(a * r.int(10, 18) / 20), bGivenNot = Math.round((tot - a) * r.int(1, 6) / 20);
        const ctx = r.pick([["emails", "are spam", "contain the word \"prize\"", "it is spam"], ["students", "take the bus", "arrive late", "the student takes the bus"], ["plants", "were given fertiliser", "flower early", "the plant was given fertiliser"]]);
        const den = bGivenA + bGivenNot;
        return prob(`Of ${tot} ${ctx[0]}, ${a} ${ctx[1]}. Of those ${a}, ${bGivenA} ${ctx[2]}. Of the other ${tot - a}, ${bGivenNot} ${ctx[2]}. If one of the ${ctx[0]} that ${ctx[2]} is picked at random, what is the probability that ${ctx[3]}? Give a fraction in simplest form.`, FR(bGivenA, den),
          [`First count everything that ${ctx[2]}: both groups.`, `Then find the fraction of those that ${ctx[1]}.`],
          [`Total that ${ctx[2]}: $${bGivenA} + ${bGivenNot} = ${den}$.`, frac(bGivenA, den).d === den ? T`$P = \frac{${bGivenA}}{${den}}$ (already in simplest form).` : T`$P = \frac{${bGivenA}}{${den}} = ${fTex(frac(bGivenA, den))}$.`], { mode: "counts", a, tot, bGivenA, bGivenNot },
          { visual: { type: "tree", levels: [[ctx[1].replace(/^(are|take|were given) /, ""), "other"], ["yes", "no"]] } });
      }
      if (level <= 4) {
        const prev = level === 3 ? r.pick([0.1, 0.2, 0.25, 0.3]) : r.pick([0.01, 0.02, 0.05]);
        const sens = r.pick([0.8, 0.85, 0.9, 0.95, 0.98]), fp = r.pick([0.02, 0.05, 0.1, 0.15]);
        const pB = sens * prev + fp * (1 - prev), post = sens * prev / pB, ans = roundTo(post, 3);
        return prob(`A screening test detects a condition in ${pct(sens * 100)} of people who have it, but also gives a positive result for ${pct(fp * 100)} of people who do not. ${pct(prev * 100)} of the population has the condition. If a randomly chosen person tests positive, what is the probability they have the condition? Round to three decimal places.`, N(ans, 0.001),
          [T`$P(\text{positive}) = P(+ \mid \text{has})P(\text{has}) + P(+ \mid \text{not})P(\text{not})$.`, T`Then $P(\text{has} \mid +) = \frac{P(+ \mid \text{has})P(\text{has})}{P(+)}$.`],
          [T`$P(+) = ${fmt(sens)}(${fmt(prev)}) + ${fmt(fp)}(${fmt(1 - prev)}) = ${fmt(sens * prev, 6)} + ${fmt(fp * (1 - prev), 6)} = ${fmt(pB, 6)}$.`, T`$P(\text{has} \mid +) = \frac{${fmt(sens * prev, 6)}}{${fmt(pB, 6)}} \approx ${fmt(post, 4)}$.`, `Rounded: $${fmt(ans)}$.`],
          { mode: "test", prev, sens, fp }, { visual: { type: "tree", levels: [["has", "does not"], ["+", "−"]] } });
      }
      // level 5: three machines
      let shares; do { shares = [r.int(2, 5) * 10, r.int(2, 5) * 10]; } while (sum(shares) >= 90);
      shares.push(100 - sum(shares));
      const rates = [r.int(1, 5), r.int(1, 5), r.int(1, 5)];
      const k = r.int(0, 2);
      const names = ["A", "B", "C"];
      const pd = sum(shares.map((s, i) => s / 100 * rates[i] / 100));
      const post = (shares[k] / 100 * rates[k] / 100) / pd, ans = roundTo(post, 3);
      return prob(`A factory has three machines. Machine A makes ${shares[0]}% of the parts, B makes ${shares[1]}% and C makes ${shares[2]}%. Their defect rates are ${rates[0]}%, ${rates[1]}% and ${rates[2]}% respectively. A randomly chosen part is defective. What is the probability it came from machine ${names[k]}? Round to three decimal places.`, N(ans, 0.001),
        ["Find the overall probability of a defective part by adding the three machine branches.", `Divide machine ${names[k]}'s branch by that total.`],
        [`$P(\\text{defective}) = ${shares.map((s, i) => `${fmt(s / 100)}(${fmt(rates[i] / 100)})`).join(" + ")} = ${fmt(pd, 6)}$.`, T`$P(${names[k]} \mid \text{defective}) = \frac{${fmt(shares[k] / 100 * rates[k] / 100, 6)}}{${fmt(pd, 6)}} \approx ${fmt(post, 4)}$.`, `Rounded: $${fmt(ans)}$.`],
        { mode: "machines", shares, rates, k }, { visual: { type: "tree", levels: [["A", "B", "C"], ["defective", "fine"]] } });
    },
  },
});

add(STATS, [
  { id: "st-variance-pop", name: "Population variance", grade: "10", subject: "data", topic: "Measures of spread", std: "HSS.ID.A.2", gen: "x.variance", params: { sample: false, what: "var" }, keywords: ["variance", "spread", "sigma squared"] },
  { id: "st-sd-pop", name: "Population standard deviation", grade: "10", subject: "data", topic: "Measures of spread", std: "HSS.ID.A.2", gen: "x.variance", params: { sample: false, what: "sd" }, keywords: ["standard deviation", "sigma", "spread"] },
  { id: "st-sd-sample", name: "Sample standard deviation", grade: "12", subject: "data", topic: "Measures of spread", std: "HSS.ID.A.2", gen: "x.variance", params: { sample: true, what: "sd" }, keywords: ["sample standard deviation", "n-1", "spread"] },
  { id: "st-z-scores", name: "z-scores", grade: "10", subject: "data", topic: "Normal distributions", std: "HSS.ID.A.4", gen: "x.zScore", keywords: ["standard score", "standardize", "z"] },
  { id: "st-empirical-rule", name: "The 68-95-99.7 rule", grade: "11", subject: "data", topic: "Normal distributions", std: "HSS.ID.A.4", gen: "x.empiricalRule", keywords: ["empirical rule", "bell curve", "normal"] },
  { id: "st-normal-percent", name: "Normal distribution percentages", grade: "12", subject: "data", topic: "Normal distributions", std: "HSS.ID.A.4", gen: "x.normalPercentile", keywords: ["normal cdf", "percentile", "z-table", "area under curve"] },
  { id: "st-two-way-tables", name: "Probability from two-way tables", grade: "10", subject: "data", topic: "Conditional probability", std: "HSS.CP.A.4", gen: "x.twoWay", keywords: ["two-way table", "conditional", "given"] },
  { id: "st-independence", name: "Testing for independence", grade: "11", subject: "data", topic: "Conditional probability", std: "HSS.CP.A.2", gen: "x.independence", keywords: ["independent events", "P(A and B)"] },
  { id: "st-addition-rule", name: "Addition rule (A or B)", grade: "10", subject: "data", topic: "Probability rules", std: "HSS.CP.B.7", gen: "x.additionRule", keywords: ["or", "union", "mutually exclusive", "cards"] },
  { id: "st-multiplication-rule", name: "Multiplication rule (A and B)", grade: "10", subject: "data", topic: "Probability rules", std: "HSS.CP.B.8", gen: "x.multRule", keywords: ["and", "without replacement", "marbles"] },
  { id: "st-permutations", name: "Permutations", grade: "11", subject: "data", topic: "Counting", std: "HSS.CP.B.9", gen: "x.permComb", params: { mode: "perm" }, keywords: ["nPr", "arrangements", "order matters"] },
  { id: "st-combinations", name: "Combinations", grade: "11", subject: "data", topic: "Counting", std: "HSS.CP.B.9", gen: "x.permComb", params: { mode: "comb" }, keywords: ["nCr", "choose", "binomial coefficient"] },
  { id: "st-counting-problems", name: "Counting word problems", grade: "12", subject: "data", topic: "Counting", std: "HSS.CP.B.9", gen: "x.permComb", params: { mode: "word" }, keywords: ["permutation", "combination", "at least one", "arrangements of letters"] },
  { id: "st-binomial", name: "Binomial probability", grade: "12", subject: "data", topic: "Probability distributions", std: "HSS.MD.A.3", gen: "x.binomial", keywords: ["binomial", "successes", "trials"] },
  { id: "st-expected-value", name: "Expected value", grade: "11", subject: "data", topic: "Probability distributions", std: "HSS.MD.A.2", gen: "x.expectedValue", keywords: ["expected value", "mean of distribution", "fair game"] },
  { id: "st-geometric-probability", name: "Geometric probability", grade: "10", subject: "data", topic: "Probability rules", std: "HSG.MG.A.3", gen: "x.geomProb", keywords: ["area", "dartboard", "random point"] },
  { id: "st-linear-regression", name: "Least-squares regression line", grade: "college", subject: "data", topic: "Bivariate data", std: "HSS.ID.B.6", gen: "x.regression", keywords: ["line of best fit", "slope", "intercept", "prediction"] },
  { id: "st-correlation", name: "Interpreting correlation", grade: "9", subject: "data", topic: "Bivariate data", std: "HSS.ID.C.8", gen: "x.correlation", keywords: ["correlation coefficient", "r", "scatter plot", "causation"] },
  { id: "st-confidence-intervals", name: "Confidence intervals", grade: "college", subject: "data", topic: "Inference", std: "HSS.IC.B.4", gen: "x.confInterval", keywords: ["margin of error", "z star", "sample size"] },
  { id: "st-hypothesis-tests", name: "Hypothesis test basics", grade: "college", subject: "data", topic: "Inference", std: "HSS.IC.B.5", gen: "x.hypothesisTest", keywords: ["null hypothesis", "p-value", "z test", "significance"] },
  { id: "st-bayes", name: "Bayes' theorem", grade: "college", subject: "data", topic: "Conditional probability", std: "HSS.CP.B.6", gen: "x.bayes", keywords: ["bayes", "false positive", "total probability"] },
]);

/* =============================================================================
   DISCRETE MATHS, LOGIC & SETS  (subject "discrete")
============================================================================= */

const setTex = (arr) => (arr.length ? T`\{` + arr.join(", ") + T`\}` : T`\emptyset`);
const SET_OPS = {
  union: [T`A \cup B`, (A, B) => A.filter((x) => 1) .concat(B.filter((x) => !A.includes(x)))],
  inter: [T`A \cap B`, (A, B) => A.filter((x) => B.includes(x))],
  diff: [T`A - B`, (A, B) => A.filter((x) => !B.includes(x))],
  diffBA: [T`B - A`, (A, B) => B.filter((x) => !A.includes(x))],
  compA: [`A'`, (A, B, C, U) => U.filter((x) => !A.includes(x))],
  compB: [`B'`, (A, B, C, U) => U.filter((x) => !B.includes(x))],
  compUnion: [T`(A \cup B)'`, (A, B, C, U) => U.filter((x) => !A.includes(x) && !B.includes(x))],
  compInter: [T`(A \cap B)'`, (A, B, C, U) => U.filter((x) => !(A.includes(x) && B.includes(x)))],
  compAinterB: [T`A' \cap B`, (A, B, C, U) => B.filter((x) => !A.includes(x))],
  interUnionC: [T`(A \cap B) \cup C`, (A, B, C, U) => U.filter((x) => (A.includes(x) && B.includes(x)) || C.includes(x))],
  aInterBuC: [T`A \cap (B \cup C)`, (A, B, C, U) => A.filter((x) => B.includes(x) || C.includes(x))],
  diffInterC: [T`(A - B) \cap C`, (A, B, C, U) => A.filter((x) => !B.includes(x) && C.includes(x))],
  compAinterBuC: [T`A' \cap (B \cup C)`, (A, B, C, U) => U.filter((x) => !A.includes(x) && (B.includes(x) || C.includes(x)))],
};

/* ---- propositional logic */
const LG = {
  v: (x) => ["var", x], not: (a) => ["not", a], and: (a, b) => ["and", a, b], or: (a, b) => ["or", a, b],
  imp: (a, b) => ["imp", a, b], iff: (a, b) => ["iff", a, b],
};
const LOP = { and: T` \land `, or: T` \lor `, imp: T` \Rightarrow `, iff: T` \Leftrightarrow ` };
function lTex(e, top = true) {
  if (e[0] === "var") return e[1];
  if (e[0] === "not") return T`\neg ` + (e[1][0] === "var" || e[1][0] === "not" ? lTex(e[1], false) : "(" + lTex(e[1], true) + ")");
  const s = lTex(e[1], false) + LOP[e[0]] + lTex(e[2], false);
  return top ? s : "(" + s + ")";
}
function lEval(e, env) {
  switch (e[0]) {
    case "var": return env[e[1]];
    case "not": return !lEval(e[1], env);
    case "and": return lEval(e[1], env) && lEval(e[2], env);
    case "or": return lEval(e[1], env) || lEval(e[2], env);
    case "imp": return !lEval(e[1], env) || lEval(e[2], env);
    case "iff": return lEval(e[1], env) === lEval(e[2], env);
  }
  throw new Error("bad logic node");
}
function lVars(e, out = new Set()) { if (e[0] === "var") out.add(e[1]); else e.slice(1).forEach((c) => lVars(c, out)); return out; }
function lRandom(r, vars, depth, ops) {
  if (depth <= 0) { const v = LG.v(r.pick(vars)); return r.chance(0.3) ? LG.not(v) : v; }
  const op = r.pick(ops);
  if (op === "not") return LG.not(lRandom(r, vars, depth - 1, ops.filter((o) => o !== "not")));
  return [op, lRandom(r, vars, depth - 1, ops), lRandom(r, vars, r.int(0, depth - 1), ops)];
}
const TF = (b) => (b ? "T" : "F");
function lSteps(e, env, out) {
  if (e[0] === "var") return lEval(e, env);
  if (e[0] === "not") { const a = lSteps(e[1], env, out); out.push(`$${lTex(e)}$ is $\\neg ${TF(a)} = ${TF(!a)}$.`); return !a; }
  const a = lSteps(e[1], env, out), b = lSteps(e[2], env, out), v = lEval(e, env);
  out.push(`$${lTex(e)}$ is $${TF(a)}${LOP[e[0]]}${TF(b)} = ${TF(v)}$.`);
  return v;
}
const ENVS = (vars) => { const out = []; for (let m = 0; m < 1 << vars.length; m++) { const env = {}; vars.forEach((v, i) => (env[v] = !((m >> (vars.length - 1 - i)) & 1))); out.push(env); } return out; };
const lEquiv = (a, b) => ENVS(["p", "q", "r"]).every((env) => lEval(a, env) === lEval(b, env));

export const COND_BANK = [
  ["the shape is a square", "the shape is not a square", "the shape has four sides", "the shape does not have four sides"],
  ["it is snowing", "it is not snowing", "the bus runs late", "the bus does not run late"],
  ["the number ends in 0", "the number does not end in 0", "the number is divisible by 5", "the number is not divisible by 5"],
  ["the seeds are watered", "the seeds are not watered", "the seeds sprout", "the seeds do not sprout"],
  ["the animal is a penguin", "the animal is not a penguin", "the animal is a bird", "the animal is not a bird"],
  ["the oven is on", "the oven is not on", "the kitchen is warm", "the kitchen is not warm"],
  ["the triangle has three equal sides", "the triangle does not have three equal sides", "the triangle has three equal angles", "the triangle does not have three equal angles"],
  ["Mia finishes her chores", "Mia does not finish her chores", "Mia can go to the park", "Mia cannot go to the park"],
  ["the phone is charged", "the phone is not charged", "the screen lights up", "the screen does not light up"],
];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export const condForm = (b, form) => {
  const [P, nP, Q, nQ] = b;
  if (form === "original") return `If ${P}, then ${Q}.`;
  if (form === "converse") return `If ${Q}, then ${P}.`;
  if (form === "inverse") return `If ${nP}, then ${nQ}.`;
  if (form === "contrapositive") return `If ${nQ}, then ${nP}.`;
  if (form === "negation") return `${cap(P)} and ${nQ}.`;
  throw new Error(form);
};

/* ---- graphs */
const LETTERS = "ABCDEFGHIJ".split("");
function randGraph(r, n, extra, wmax = 0) {
  const nodes = LETTERS.slice(0, n), edges = [], has = (u, v) => edges.some((e) => (e[0] === u && e[1] === v) || (e[0] === v && e[1] === u));
  for (let i = 1; i < n; i++) { const j = r.int(0, i - 1); edges.push([nodes[j], nodes[i]]); }
  for (let t = 0; t < extra * 4 && edges.length < n - 1 + extra; t++) { const [u, v] = r.sample(nodes, 2); if (!has(u, v)) edges.push(u < v ? [u, v] : [v, u]); }
  if (wmax) edges.forEach((e) => e.push(r.int(1, wmax)));
  return { nodes, edges };
}
const degrees = (g) => { const d = {}; g.nodes.forEach((v) => (d[v] = 0)); g.edges.forEach(([u, v]) => { d[u]++; d[v]++; }); return d; };
function dijkstra(g, src) {
  const dist = {}, prev = {}, done = new Set(), order = [];
  g.nodes.forEach((v) => (dist[v] = Infinity)); dist[src] = 0;
  for (let k = 0; k < g.nodes.length; k++) {
    let u = null;
    for (const v of g.nodes) if (!done.has(v) && (u === null || dist[v] < dist[u])) u = v;
    if (u === null || dist[u] === Infinity) break;
    done.add(u); order.push(u);
    for (const [a, b, w] of g.edges) {
      const o = a === u ? b : b === u ? a : null;
      if (o && dist[u] + w < dist[o]) { dist[o] = dist[u] + w; prev[o] = u; }
    }
  }
  return { dist, prev, order };
}

const DISCRETE = {
  "x.setOps": {
    lesson: L(
      T`A **set** is a collection of distinct objects, written in braces: $\{2, 4, 6\}$. The **universal set** $U$ holds everything under discussion.`,
      T`**Union** $A \cup B$: everything in $A$ or $B$ (or both). **Intersection** $A \cap B$: only what is in both. **Difference** $A - B$: in $A$ but not in $B$. **Complement** $A'$: everything in $U$ that is not in $A$.`,
      `Work inside brackets first, just like arithmetic. List each element once, and the order you list them in does not matter.`,
    ),
    gen(r, level) {
      const n = [8, 10, 12, 14, 15][level - 1];
      const U = range(1, n);
      const ops = level === 1 ? ["union", "inter"] : level === 2 ? ["diff", "diffBA", "inter"] : level === 3 ? ["compA", "compB", "diff"] : level === 4 ? ["compUnion", "compInter", "compAinterB"] : ["interUnionC", "aInterBuC", "diffInterC", "compAinterBuC"];
      let A, B, C, op, res;
      for (let t = 0; t < 100; t++) {
        A = r.sample(U, r.int(3, Math.ceil(n / 2))).sort((a, b) => a - b);
        B = r.sample(U, r.int(3, Math.ceil(n / 2))).sort((a, b) => a - b);
        C = level === 5 ? r.sample(U, r.int(2, 5)).sort((a, b) => a - b) : [];
        op = r.pick(ops);
        res = SET_OPS[op][1](A, B, C, U).sort((a, b) => a - b);
        if (res.length >= 1 && res.length < n) break;
      }
      if (!res.length) { A = [1, 2, 3]; B = [3, 4]; C = level === 5 ? [5] : []; op = ops[0]; res = SET_OPS[op][1](A, B, C, U).sort((a, b) => a - b); }
      const usesU = /'/.test(SET_OPS[op][0]);
      const q = `Let $U = ${setTex(U)}$, $A = ${setTex(A)}$, $B = ${setTex(B)}$${C.length ? `, $C = ${setTex(C)}$` : ""}. List the elements of $${SET_OPS[op][0]}$.`;
      const steps = [];
      if (op === "compAinterBuC") steps.push(`$A' = ${setTex(U.filter((x) => !A.includes(x)))}$ and $B \\cup C = ${setTex(U.filter((x) => B.includes(x) || C.includes(x)))}$.`);
      if (op === "interUnionC") steps.push(`$A \\cap B = ${setTex(A.filter((x) => B.includes(x)))}$.`);
      if (op === "aInterBuC") steps.push(`$B \\cup C = ${setTex(U.filter((x) => B.includes(x) || C.includes(x)))}$.`);
      if (op === "diffInterC") steps.push(`$A - B = ${setTex(A.filter((x) => !B.includes(x)))}$.`);
      if (op === "compUnion") steps.push(`$A \\cup B = ${setTex(U.filter((x) => A.includes(x) || B.includes(x)))}$; take everything in $U$ not in it.`);
      if (op === "compInter") steps.push(`$A \\cap B = ${setTex(A.filter((x) => B.includes(x)))}$; take everything in $U$ not in it.`);
      steps.push(`$${SET_OPS[op][0]} = ${setTex(res)}$.`);
      return prob(q, SET(res), [
        usesU ? "A complement means: everything in U that is NOT in the set." : "Go through the elements one at a time and test each against the rule.",
        op === "union" ? "Combine both lists, writing shared elements only once." : op === "inter" ? "Keep only elements that appear in both lists." : "Do any bracket first, then apply the outer operation.",
      ], steps, { U, A, B, C, op }, { prompt: `$${SET_OPS[op][0]} =$` });
    },
  },

  "x.vennCount": {
    lesson: (p = {}) => L(
      `A **Venn diagram** shows how sets overlap. Each region counts the items that belong to exactly that combination of sets.`,
      T`The **inclusion-exclusion principle** fixes double counting: $n(A \cup B) = n(A) + n(B) - n(A \cap B)$.`,
      p.sets === 3 ? T`With three sets: $n(A \cup B \cup C) = n(A) + n(B) + n(C) - n(A \cap B) - n(A \cap C) - n(B \cap C) + n(A \cap B \cap C)$. The triple overlap is added back because subtracting the three pairs removed it once too often. Filling a diagram from the centre outwards is often the easiest route.` : `"Neither" is the total minus the union. If you know the union and the two set sizes, the overlap is $n(A) + n(B) - n(A \\cup B)$.`,
    ),
    gen(r, level, { sets = 2 } = {}) {
      const hi = [8, 12, 16, 25, 40][level - 1];
      if (sets === 2) {
        const ctx = r.pick([["people at a party", "drink tea", "drink coffee", "Tea", "Coffee"], ["students", "play football", "play chess", "Football", "Chess"], ["gardeners", "grow tomatoes", "grow beans", "Tomatoes", "Beans"], ["readers", "like mysteries", "like science fiction", "Mystery", "Sci-fi"]]);
        const reg = { a: r.int(1, hi), b: r.int(1, hi), ab: r.int(1, hi), out: r.int(1, hi) };
        const nA = reg.a + reg.ab, nB = reg.b + reg.ab, uni = nA + nB - reg.ab, tot = uni + reg.out;
        let q, ans, steps, visual;
        if (level <= 2) {
          const ask = level === 1 ? r.pick(["A", "union"]) : r.pick(["neither", "onlyOne"]);
          visual = { type: "venn", sets: [ctx[3], ctx[4]], regions: { a: String(reg.a), b: String(reg.b), ab: String(reg.ab) } };
          if (ask === "A") { ans = nA; q = `The Venn diagram shows ${ctx[0]} who ${ctx[1]} and who ${ctx[2]}. How many ${ctx[1]}?`; steps = [`Add both parts of the ${ctx[3]} circle: $${reg.a} + ${reg.ab} = ${ans}$.`]; }
          else if (ask === "union") { ans = uni; q = `The Venn diagram shows ${ctx[0]} who ${ctx[1]} and who ${ctx[2]}. How many ${ctx[1]} or ${ctx[2]} (or both)?`; steps = [`Add the three regions inside the circles: $${reg.a} + ${reg.ab} + ${reg.b} = ${ans}$.`]; }
          else if (ask === "neither") { ans = reg.out; q = `There are ${tot} ${ctx[0]}. The Venn diagram shows those who ${ctx[1]} and those who ${ctx[2]}. How many do neither?`; steps = [`Inside the circles: $${reg.a} + ${reg.ab} + ${reg.b} = ${uni}$.`, `Neither: $${tot} - ${uni} = ${ans}$.`]; }
          else { ans = reg.a + reg.b; q = `The Venn diagram shows ${ctx[0]} who ${ctx[1]} and who ${ctx[2]}. How many do exactly one of the two?`; steps = [`Exactly one means the two outer parts, not the overlap: $${reg.a} + ${reg.b} = ${ans}$.`]; }
          return prob(q, N(ans), ["Each number is one region; decide which regions the question includes.", "The overlap belongs to both circles."], steps, { sets, reg, ask }, { visual });
        }
        const ask = level === 3 ? "union" : level === 4 ? "neither" : "both";
        if (ask === "union") { ans = uni; q = `In a group of ${ctx[0]}, ${nA} ${ctx[1]}, ${nB} ${ctx[2]} and ${reg.ab} do both. How many ${ctx[1]} or ${ctx[2]}?`; steps = [T`$n(A \cup B) = ${nA} + ${nB} - ${reg.ab} = ${ans}$.`]; }
        else if (ask === "neither") { ans = reg.out; q = `Of ${tot} ${ctx[0]}, ${nA} ${ctx[1]}, ${nB} ${ctx[2]} and ${reg.ab} do both. How many do neither?`; steps = [T`$n(A \cup B) = ${nA} + ${nB} - ${reg.ab} = ${uni}$.`, `Neither: $${tot} - ${uni} = ${ans}$.`]; }
        else { ans = reg.ab; q = `Of ${tot} ${ctx[0]}, ${nA} ${ctx[1]}, ${nB} ${ctx[2]} and ${reg.out} do neither. How many do both?`; steps = [`At least one: $${tot} - ${reg.out} = ${uni}$.`, T`$n(A \cap B) = n(A) + n(B) - n(A \cup B) = ${nA} + ${nB} - ${uni} = ${ans}$.`]; }
        return prob(q, N(ans), ["Sketch two overlapping circles.", T`Use $n(A \cup B) = n(A) + n(B) - n(A \cap B)$.`], steps, { sets, reg, ask },
          { visual: { type: "venn", sets: [ctx[3], ctx[4]], regions: { a: "?", b: "?", ab: "?" } } });
      }
      // three sets
      const ctx = r.pick([["students", "take Art", "take Biology", "take Chemistry", "Art", "Biology", "Chemistry"], ["guests", "ordered soup", "ordered salad", "ordered dessert", "Soup", "Salad", "Dessert"], ["commuters", "use a bus", "use a train", "cycle", "Bus", "Train", "Bike"]]);
      const h = Math.max(4, Math.round(hi / 2));
      const reg = { a: r.int(1, h * 2), b: r.int(1, h * 2), c: r.int(1, h * 2), ab: r.int(1, h), ac: r.int(1, h), bc: r.int(1, h), abc: r.int(1, h), out: r.int(1, h * 2) };
      const nA = reg.a + reg.ab + reg.ac + reg.abc, nB = reg.b + reg.ab + reg.bc + reg.abc, nC = reg.c + reg.ac + reg.bc + reg.abc;
      const AB = reg.ab + reg.abc, AC = reg.ac + reg.abc, BC = reg.bc + reg.abc;
      const uni = reg.a + reg.b + reg.c + reg.ab + reg.ac + reg.bc + reg.abc, tot = uni + reg.out;
      const visShow = { type: "venn", sets: [ctx[4], ctx[5], ctx[6]], regions: Object.fromEntries(["a", "b", "c", "ab", "ac", "bc", "abc"].map((k) => [k, String(reg[k])])) };
      let q, ans, steps, ask;
      if (level <= 3) {
        ask = level === 1 ? "A" : level === 2 ? "exactlyTwo" : r.pick(["union", "AandB"]);
        const pre = `The Venn diagram shows ${ctx[0]} who ${ctx[1]}, ${ctx[2]} or ${ctx[3]}.`;
        if (ask === "A") { ans = nA; q = `${pre} How many ${ctx[1]}?`; steps = [`Add the four regions inside the ${ctx[4]} circle: $${reg.a} + ${reg.ab} + ${reg.ac} + ${reg.abc} = ${ans}$.`]; }
        else if (ask === "exactlyTwo") { ans = reg.ab + reg.ac + reg.bc; q = `${pre} How many are in exactly two of the groups?`; steps = [`Exactly two: the three pairwise regions, not the centre: $${reg.ab} + ${reg.ac} + ${reg.bc} = ${ans}$.`]; }
        else if (ask === "union") { ans = uni; q = `${pre} How many are in at least one group?`; steps = [`Add all seven regions: $${[reg.a, reg.b, reg.c, reg.ab, reg.ac, reg.bc, reg.abc].join(" + ")} = ${ans}$.`]; }
        else { ans = AB; q = `${pre} How many ${ctx[1]} and ${ctx[2]} (whether or not they are also in ${ctx[6]})?`; steps = [`The ${ctx[4]}-${ctx[5]} overlap has two regions: $${reg.ab} + ${reg.abc} = ${ans}$.`]; }
        return prob(q, N(ans), ["Identify which regions the question describes.", "The centre region belongs to all three circles."], steps, { sets, reg, ask }, { visual: visShow });
      }
      ask = level === 4 ? "union" : r.pick(["neither", "triple"]);
      const facts = `${nA} ${ctx[1]}, ${nB} ${ctx[2]}, ${nC} ${ctx[3]}; ${AB} are in both ${ctx[4]} and ${ctx[5]}, ${AC} in both ${ctx[4]} and ${ctx[6]}, ${BC} in both ${ctx[5]} and ${ctx[6]}`;
      const ie = T`$${nA} + ${nB} + ${nC} - ${AB} - ${AC} - ${BC} + ${reg.abc} = ${uni}$`;
      if (ask === "union") { ans = uni; q = `In a survey of ${ctx[0]}: ${facts}; and ${reg.abc} all three. How many are in at least one group?`; steps = [T`Inclusion-exclusion: ${ie}.`]; }
      else if (ask === "neither") { ans = reg.out; q = `In a survey of ${tot} ${ctx[0]}: ${facts}; and ${reg.abc} all three. How many are in none of the groups?`; steps = [T`At least one: ${ie}.`, `None: $${tot} - ${uni} = ${ans}$.`]; }
      else { ans = reg.abc; q = `In a survey of ${tot} ${ctx[0]}: ${facts}. ${reg.out} are in none of the groups. How many are in all three?`; steps = [`At least one: $${tot} - ${reg.out} = ${uni}$.`, T`$${uni} = ${nA} + ${nB} + ${nC} - ${AB} - ${AC} - ${BC} + x$, so $x = ${uni} - ${nA + nB + nC - AB - AC - BC} = ${ans}$.`]; }
      return prob(q, N(ans), ["Write the three-set inclusion-exclusion formula.", "Substitute the counts; solve for the unknown if needed."], steps, { sets, reg, ask },
        { visual: { type: "venn", sets: [ctx[4], ctx[5], ctx[6]], regions: { a: "?", b: "?", c: "?", ab: "?", ac: "?", bc: "?", abc: "?" } } });
    },
  },

  "x.powerSet": {
    lesson: L(
      T`A **subset** of $S$ is any selection of its elements, including none ($\emptyset$) and all ($S$ itself). The set of all subsets is the **power set** $\mathcal{P}(S)$.`,
      T`For each element you make a yes/no choice (in or out), so a set with $n$ elements has $2^n$ subsets.`,
      T`A **proper subset** is any subset except $S$ itself: $2^n - 1$. Subsets with exactly $k$ elements: $\binom{n}{k}$. Subsets that must contain one particular element: fix it as "in" and choose freely for the rest, giving $2^{n-1}$.`,
    ),
    gen(r, level) {
      const n = r.int([2, 3, 4, 5, 6][level - 1], [3, 5, 6, 8, 10][level - 1]);
      const pool = r.chance() ? "abcdefghijklmnop".split("") : range(1, 20).map(String);
      const S = r.sample(pool, n).sort((a, b) => (isNaN(a) ? a.localeCompare(b) : a - b));
      const ask = level === 1 ? "all" : level === 2 ? r.pick(["proper", "nonempty"]) : level === 3 ? "k" : level === 4 ? r.pick(["contains", "excludes"]) : r.pick(["atLeast2", "k"]);
      const k = ask === "k" ? r.int(1, n - 1) : 0;
      const el = r.pick(S);
      let ans, desc, steps;
      if (ask === "all") { ans = 2 ** n; desc = "subsets does $S$ have"; steps = [`Each of the ${n} elements is either in or out: $2^{${n}} = ${ans}$.`]; }
      else if (ask === "proper") { ans = 2 ** n - 1; desc = "proper subsets does $S$ have"; steps = [`All subsets: $2^{${n}} = ${2 ** n}$.`, `Leave out $S$ itself: $${2 ** n} - 1 = ${ans}$.`]; }
      else if (ask === "nonempty") { ans = 2 ** n - 1; desc = "non-empty subsets does $S$ have"; steps = [`All subsets: $2^{${n}} = ${2 ** n}$.`, T`Leave out $\emptyset$: $${2 ** n} - 1 = ${ans}$.`]; }
      else if (ask === "k") { ans = nCr(n, k); desc = `subsets of $S$ have exactly ${k} element${k > 1 ? "s" : ""}`; steps = [T`Choose ${k} of the ${n} elements: $\binom{${n}}{${k}} = ${ans}$.`]; }
      else if (ask === "contains") { ans = 2 ** (n - 1); desc = `subsets of $S$ contain the element $${el}$`; steps = [`$${el}$ must be in; each of the other ${n - 1} elements is free: $2^{${n - 1}} = ${ans}$.`]; }
      else if (ask === "excludes") { ans = 2 ** (n - 1); desc = `subsets of $S$ do not contain $${el}$`; steps = [`$${el}$ must be out; the other ${n - 1} elements are free: $2^{${n - 1}} = ${ans}$.`]; }
      else { ans = 2 ** n - 1 - n; desc = "subsets of $S$ have at least two elements"; steps = [`All subsets: $2^{${n}} = ${2 ** n}$.`, `Remove the empty set and the ${n} one-element subsets: $${2 ** n} - 1 - ${n} = ${ans}$.`]; }
      return prob(`Let $S = ${setTex(S)}$. How many ${desc}?`, N(ans), [`$S$ has ${n} elements.`, "Think of each element as an in/out switch."], steps, { S, ask, k, el });
    },
  },

  "x.truthValue": {
    lesson: L(
      T`In logic, $p$ and $q$ stand for statements that are either true (T) or false (F). Connectives build compound statements:`,
      T`$\neg p$ (not $p$) flips the truth value. $p \land q$ (and) is true only when both are true. $p \lor q$ (or) is true when at least one is true. $p \Rightarrow q$ (if $p$ then $q$) is false only when $p$ is true and $q$ is false. $p \Leftrightarrow q$ (if and only if) is true when both have the same value.`,
      `Evaluate from the inside out, like order of operations: brackets and negations first, then the outer connective.`,
    ),
    gen(r, level) {
      const vars = level >= 4 ? ["p", "q", "r"] : ["p", "q"];
      const ops = level === 1 ? ["and", "or"] : level === 2 ? ["and", "or", "imp"] : level <= 4 ? ["and", "or", "imp", "not"] : ["and", "or", "imp", "iff", "not"];
      const depth = level <= 2 ? 1 : level <= 4 ? 2 : 3;
      let e;
      for (let t = 0; t < 50; t++) { e = lRandom(r, vars, depth, ops); if (e[0] !== "var" && lVars(e).size >= Math.min(2, vars.length) && (level < 4 || lVars(e).size === 3 || t > 30)) break; }
      if (e[0] === "var") e = LG.and(LG.v("p"), LG.v("q"));
      const env = {}; vars.forEach((v) => (env[v] = r.chance()));
      const val = lEval(e, env);
      const steps = []; lSteps(e, env, steps);
      steps.push(`The statement is **${val ? "true" : "false"}**.`);
      const given = vars.map((v) => `$${v}$ is ${env[v] ? "true" : "false"}`).join(", ");
      return prob(`Suppose ${given}. Is $${lTex(e)}$ true or false?`, val ? TXT("true", "t") : TXT("false", "f"),
        ["Work from the innermost part outwards.", e[0] === "imp" || JSON.stringify(e).includes("imp") ? T`$p \Rightarrow q$ is false only when $p$ is T and $q$ is F.` : T`$\land$ needs both true; $\lor$ needs at least one.`],
        steps, { expr: e, env }, { keypad: "text", prompt: "True or false:" });
    },
  },

  "x.truthTable": {
    lesson: L(
      T`A **truth table** lists every combination of truth values for the variables. With $n$ variables there are $2^n$ rows: 4 rows for $p, q$ and 8 rows for $p, q, r$.`,
      `Add a column for each sub-expression, working outwards, until the last column is the whole statement.`,
      `A statement true in every row is a **tautology**; false in every row, a **contradiction**.`,
    ),
    gen(r, level) {
      const vars = level <= 2 ? ["p", "q"] : ["p", "q", "r"];
      const ops = level === 1 ? ["and", "or", "imp"] : level <= 3 ? ["and", "or", "imp", "not"] : ["and", "or", "imp", "iff", "not"];
      const depth = level <= 1 ? 1 : level <= 3 ? 2 : 3;
      let e;
      for (let t = 0; t < 60; t++) { e = lRandom(r, vars, depth, ops); if (e[0] !== "var" && lVars(e).size === vars.length) break; }
      if (lVars(e).size !== vars.length) e = vars.length === 2 ? LG.imp(LG.v("p"), LG.v("q")) : LG.or(LG.and(LG.v("p"), LG.v("q")), LG.not(LG.v("r")));
      const rows = ENVS(vars), vals = rows.map((env) => lEval(e, env)), cnt = vals.filter(Boolean).length;
      return prob(`Make a truth table for $${lTex(e)}$. In how many of the ${rows.length} rows is the statement true?`, N(cnt),
        [`List all ${rows.length} combinations of ${vars.map((v) => "$" + v + "$").join(", ")}.`, "Evaluate inner parts first, then the whole statement for each row."],
        [...rows.map((env, i) => `${vars.map((v) => `$${v}$=${TF(env[v])}`).join(", ")}: ${TF(vals[i])}`), `True in **${cnt}** row${cnt === 1 ? "" : "s"}.`],
        { expr: e, vars });
    },
  },

  "x.conditionalForms": {
    lesson: L(
      T`A **conditional** statement has the form "If $p$, then $q$" ($p \Rightarrow q$). $p$ is the *hypothesis*, $q$ the *conclusion*.`,
      T`**Converse**: swap them, "If $q$, then $p$." **Inverse**: negate both, "If not $p$, then not $q$." **Contrapositive**: swap *and* negate, "If not $q$, then not $p$."`,
      `A conditional and its contrapositive always have the same truth value: they are logically equivalent. The converse and inverse are equivalent to each other, but not necessarily to the original. ("If it is a penguin, then it is a bird" is true; its converse "If it is a bird, then it is a penguin" is false.)`,
    ),
    gen(r, level) {
      const bi = r.int(0, COND_BANK.length - 1), b = COND_BANK[bi];
      const orig = condForm(b, "original");
      if (level === 4) {
        const form = r.pick(["converse", "inverse", "contrapositive"]);
        const ch = mc(r, `The ${form}`, ["The converse", "The inverse", "The contrapositive"]);
        return prob(`Statement: "${orig}"\n\nNew statement: "${condForm(b, form)}"\n\nThe new statement is which form of the original?`, ch.a,
          ["Compare the two parts: were they swapped, negated, or both?", "Swap only = converse; negate only = inverse; both = contrapositive."],
          [form === "converse" ? "The parts are swapped but not negated." : form === "inverse" ? "Both parts are negated but stay in place." : "The parts are swapped and both negated.", `So it is the ${form}.`], { bank: bi, form, ask: "name" }, { choices: ch.choices });
      }
      const form = level === 1 ? "converse" : level === 2 ? r.pick(["inverse", "converse"]) : level === 3 ? "contrapositive" : "equivalent";
      const target = form === "equivalent" ? "contrapositive" : form;
      const pool = ["converse", "inverse", "contrapositive", level === 5 ? "negation" : "original"];
      const ch = mc(r, condForm(b, target), pool.filter((f) => f !== target).map((f) => condForm(b, f)));
      const q = form === "equivalent" ? `Which statement is logically equivalent to "${orig}"?` : `What is the **${form}** of "${orig}"?`;
      return prob(q, ch.a,
        [form === "equivalent" ? "Only one related form always has the same truth value as the original." : `Recall what the ${form} does to the hypothesis and conclusion.`, T`Converse swaps; inverse negates; contrapositive swaps and negates.`],
        [form === "equivalent" ? "A conditional is equivalent to its contrapositive." : `The ${form} ${form === "converse" ? "swaps the two parts" : form === "inverse" ? "negates both parts" : "swaps and negates both parts"}.`, `"${condForm(b, target)}"`], { bank: bi, form: target, ask: form }, { choices: ch.choices });
    },
  },

  "x.logicEquiv": {
    lesson: L(
      `Two statements are **logically equivalent** ($\\equiv$) when they have the same truth value in every row of a truth table.`,
      T`Key laws: **De Morgan**: $\neg(p \land q) \equiv \neg p \lor \neg q$ and $\neg(p \lor q) \equiv \neg p \land \neg q$. **Conditional**: $p \Rightarrow q \equiv \neg p \lor q \equiv \neg q \Rightarrow \neg p$. **Negated conditional**: $\neg(p \Rightarrow q) \equiv p \land \neg q$.`,
      T`**Biconditional**: $p \Leftrightarrow q \equiv (p \Rightarrow q) \land (q \Rightarrow p)$. **Distributive**: $p \land (q \lor r) \equiv (p \land q) \lor (p \land r)$, and the same with $\land$, $\lor$ swapped. **Exportation**: $p \Rightarrow (q \Rightarrow r) \equiv (p \land q) \Rightarrow r$.`,
    ),
    gen(r, level) {
      const { v, not, and, or, imp, iff } = LG;
      const p = v("p"), q = v("q"), rr = v("r");
      const P2 = [not(and(p, q)), or(not(p), not(q)), and(not(p), not(q)), not(or(p, q)), imp(p, q), or(not(p), q), imp(not(q), not(p)), imp(q, p), imp(not(p), not(q)), and(p, not(q)), not(imp(p, q)),
        iff(p, q), and(imp(p, q), imp(q, p)), or(and(p, q), and(not(p), not(q))), iff(p, not(q)), or(p, not(q)), and(not(p), q), or(p, q), and(p, q), or(not(p), and(p, q))];
      const P3 = [and(p, or(q, rr)), or(and(p, q), and(p, rr)), or(p, and(q, rr)), and(or(p, q), or(p, rr)), imp(p, imp(q, rr)), imp(and(p, q), rr), imp(or(p, q), rr), and(imp(p, rr), imp(q, rr)),
        or(and(p, q), rr), and(p, q), and(or(p, q), rr), imp(imp(p, q), rr), or(p, or(q, rr)), and(p, and(q, rr)), imp(p, and(q, rr)), and(imp(p, q), imp(p, rr)), or(imp(p, q), rr)];
      const targetsBy = { 1: [P2[0], P2[3]], 2: [P2[0], P2[3], P2[1], P2[2]], 3: [P2[4], P2[6], P2[5]], 4: [P2[10], P2[11], P2[7], P2[9]], 5: [P3[0], P3[2], P3[4], P3[6], P3[14]] };
      const pool = level === 5 ? P3 : P2;
      let target, right, wrongs;
      for (let t = 0; t < 50; t++) {
        target = r.pick(targetsBy[level]);
        const tt = lTex(target);
        const eq = pool.filter((x) => lTex(x) !== tt && lEquiv(x, target));
        wrongs = pool.filter((x) => !lEquiv(x, target));
        if (eq.length && wrongs.length >= 3) { right = r.pick(eq); break; }
      }
      const wr = r.sample(wrongs, level <= 2 ? 2 : 3);
      const opts = r.shuffle([right, ...wr]);
      const choices = opts.map((x) => `$${lTex(x)}$`);
      return prob(`Which statement is logically equivalent to $${lTex(target)}$?`, { kind: "choice", index: opts.indexOf(right) },
        ["Try a known law (De Morgan, conditional, distributive...).", "If unsure, compare truth tables: every row must match."],
        [`$${lTex(target)} \\equiv ${lTex(right)}$.`, "Each other option differs from it in at least one row of the truth table."], { target, options: opts }, { choices });
    },
  },

  "x.countingPrinciple": {
    lesson: L(
      T`**The fundamental counting principle**: if one choice can be made in $a$ ways and a second, independent choice in $b$ ways, the two together can be made in $a \times b$ ways. Keep multiplying for more choices.`,
      `Draw one blank per decision and write how many options each blank has, then multiply.`,
      `Watch for restrictions. "No repeats" means each later blank has one option fewer. A code that "cannot start with 0" has only 9 choices for the first digit.`,
    ),
    gen(r, level) {
      if (level <= 2) {
        const cats = level === 1
          ? r.pick([[["shirts", 3, 8], ["pairs of trousers", 2, 6]], [["sandwich fillings", 3, 9], ["types of bread", 2, 5]], [["paint colours", 4, 12], ["brush sizes", 2, 5]]])
          : r.pick([[["starters", 2, 6], ["main courses", 3, 8], ["desserts", 2, 6]], [["frames", 3, 7], ["lens colours", 2, 6], ["cases", 2, 5]], [["routes to the station", 2, 5], ["trains", 3, 8], ["buses from the city", 2, 6]]]);
        const sizes = cats.map((c) => r.int(c[1], c[2]));
        const ans = sizes.reduce((a, b) => a * b, 1);
        return prob(`You choose one from each group: ${cats.map((c, i) => `${sizes[i]} ${c[0]}`).join(", ")}. How many different combinations are possible?`, N(ans),
          ["One blank for each group.", "Multiply the number of options in each group."], [`$${sizes.join(" \\times ")} = ${ans}$.`], { kind: "menu", sizes });
      }
      // codes: pattern of L (letter, 26) / D (digit, 10)
      const pats = level === 3 ? ["DDD", "LDD", "LLD", "DDDD", "LLDD", "DDDDD", "LDDD", "LLL"] : level === 4 ? ["DDD", "LLL", "DDDD", "LLDD"] : ["DDDD", "LLDDD", "DDD"];
      const pattern = r.pick(pats);
      const noRep = level >= 4;
      const noLeadZero = level === 5 && pattern[0] === "D";
      const used = { L: 0, D: 0 }, factors = [];
      for (const [i, ch] of [...pattern].entries()) {
        let opts = ch === "L" ? 26 : 10;
        if (noRep) opts -= used[ch];
        if (i === 0 && noLeadZero) opts -= 1;
        factors.push(opts); used[ch]++;
      }
      if (noLeadZero && noRep) {
        // the zero excluded from first spot is still available later: adjust second digit
        // first digit: 9 options (1-9); next digits: 10 - (digits used) options, which includes 0
        let dUsed = 0; factors.length = 0; used.L = 0;
        for (const [i, ch] of [...pattern].entries()) {
          if (ch === "L") { factors.push(26 - used.L); used.L++; }
          else { factors.push(i === 0 ? 9 : 10 - dUsed); dUsed++; }
        }
      }
      const ans = factors.reduce((a, b) => a * b, 1);
      const desc = [...pattern].map((c) => (c === "L" ? "letter" : "digit"));
      const groups = []; for (const d of desc) { const last = groups[groups.length - 1]; if (last && last[0] === d) last[1]++; else groups.push([d, 1]); }
      const descTxt = groups.map(([d, k]) => `${k} ${d}${k > 1 ? "s" : ""}`).join(" followed by ");
      return prob(`A code is made of ${descTxt} (letters A to Z, digits 0 to 9).${noRep ? " No letter or digit may be repeated." : " Repeats are allowed."}${noLeadZero ? " The first digit cannot be 0." : ""} How many codes are possible?`, N(ans),
        ["Draw one blank per position and fill in the number of choices.", noRep ? "Each time a letter (or digit) is used, there is one fewer for the next position of that type." : "With repeats allowed, every letter position has 26 choices and every digit position 10."],
        [`Choices per position: $${factors.join(" \\times ")}$.`, `$= ${commas(ans)}$.`], { kind: "code", pattern, noRep, noLeadZero });
    },
  },

  "x.pigeonhole": {
    lesson: L(
      `**The pigeonhole principle**: if more than $n$ items go into $n$ boxes, some box gets at least two items. More generally, if more than $n(k - 1)$ items go into $n$ boxes, some box gets at least $k$.`,
      `For "how many must you take to be sure" questions, imagine the unluckiest possible draws: take as many as you can *without* meeting the goal, then add one more. That extra item forces the goal.`,
      `Be careful when a box runs out: if a colour has fewer items than the unlucky plan wants, you can only take what is there.`,
    ),
    gen(r, level) {
      const COLS = ["red", "blue", "green", "black", "white", "yellow"];
      if (level === 2 && r.chance(0.3)) {
        const [what, boxes] = r.pick([["birth month", 12], ["day of the week they were born", 7], ["last digit of their phone number", 10]]);
        return prob(`What is the smallest number of people needed to guarantee that at least two share the same ${what}?`, N(boxes + 1),
          [`There are ${boxes} possible values.`, "With one person per value nobody matches yet; one more forces a match."], [`Unluckiest case: ${boxes} people, all different.`, `One more person must repeat a value: $${boxes} + 1 = ${boxes + 1}$.`], { kind: "boxes", boxes, k: 2 });
      }
      const nc = level <= 1 ? r.int(2, 3) : level === 2 ? r.int(3, 5) : r.int(3, 5);
      const cols = r.sample(COLS, nc);
      let counts = cols.map(() => r.int(level >= 5 ? 1 : 4, 12));
      let k = level <= 2 ? 2 : level === 3 ? r.int(3, 4) : level === 4 ? 2 : r.int(3, 5);
      const specific = level === 4;
      const tgt = r.int(0, nc - 1);
      if (specific) counts[tgt] = Math.max(counts[tgt], 2);
      if (!specific && !counts.some((c) => c >= k)) counts[0] = k + r.int(0, 3);
      const items = r.pick([["socks", "a drawer"], ["marbles", "a bag"], ["pens", "a box"]]);
      const listTxt = cols.map((c, i) => `${counts[i]} ${c}`).join(", ").replace(/, ([^,]*)$/, " and $1");
      let ans, steps;
      if (specific) {
        const others = sum(counts) - counts[tgt];
        ans = others + 2;
        steps = [`Unluckiest case: every non-${cols[tgt]} item first (${others}), plus one ${cols[tgt]}.`, `The next one must be ${cols[tgt]}: $${others} + 1 + 1 = ${ans}$.`];
      } else {
        const take = counts.map((c) => Math.min(c, k - 1));
        ans = sum(take) + 1;
        steps = [`Unluckiest case: take up to ${k - 1} of each colour without reaching ${k}: $${take.join(" + ")} = ${sum(take)}$${counts.some((c) => c < k - 1) ? " (some colours run out early)" : ""}.`, `One more forces ${k} of a colour: $${sum(take)} + 1 = ${ans}$.`];
      }
      const goal = specific ? `at least two ${cols[tgt]} ${items[0]}` : k === 2 ? `two ${items[0]} of the same colour` : `${k} ${items[0]} of the same colour`;
      return prob(`${cap(items[1])} holds ${listTxt} ${items[0]}. You take ${items[0]} out without looking. What is the smallest number you must take to be certain of getting ${goal}?`, N(ans),
        ["Imagine the worst luck possible.", "Count the most you could take while still failing, then add one."], steps, { kind: "draw", counts, k, specific, tgt });
    },
  },

  "x.degreeSum": {
    lesson: L(
      `A **graph** is a set of **vertices** (dots) joined by **edges** (lines). The **degree** of a vertex is the number of edges touching it.`,
      T`**Handshake lemma**: the degrees add up to twice the number of edges, $\sum \deg(v) = 2|E|$, because every edge has two ends.`,
      `Consequences: the number of edges is half the degree sum, and the degree sum is always even, so no graph can have an odd number of odd-degree vertices.`,
    ),
    gen(r, level) {
      const n = r.int(4 + Math.floor(level / 2), 5 + level);
      const g = randGraph(r, Math.min(n, 9), r.int(1, n));
      const deg = degrees(g), ds = g.nodes.map((x) => deg[x]), E = g.edges.length;
      const vis = { type: "graph", nodes: g.nodes, edges: g.edges.map((e) => e.slice(0, 2)) };
      if (level === 1) return prob("What is the sum of the degrees of all the vertices in this graph?", N(2 * E), ["Count the edges.", "Each edge adds 2 to the degree sum."], [`Degrees: ${g.nodes.map((x) => `${x}: ${deg[x]}`).join(", ")}.`, `Sum $= ${ds.join(" + ")} = ${2 * E}$ (twice the ${E} edges).`], { kind: "sum", g }, { visual: vis });
      if (level === 2) { const x = r.pick(g.nodes); return prob(`What is the degree of vertex ${x}?`, N(deg[x]), [`Count the edges that touch ${x}.`, "Each line ending at the vertex counts once."], [`Edges at ${x}: ${g.edges.filter((e) => e.includes(x)).map((e) => e[0] + e[1]).join(", ")}.`, `Degree $= ${deg[x]}$.`], { kind: "deg", g, x }, { visual: vis }); }
      if (level === 3) return prob(`A graph has vertices with degrees $${ds.join(", ")}$. How many edges does it have?`, N(E), ["Add the degrees.", "Each edge was counted twice, once at each end."], [`Sum of degrees: $${ds.join(" + ")} = ${2 * E}$.`, T`Edges: $\frac{${2 * E}}{2} = ${E}$.`], { kind: "edges", ds });
      if (level === 4) {
        let V, d; do { V = r.int(5, 20); d = r.int(2, 6); } while ((V * d) % 2 || d >= V);
        return prob(`A network has $${V}$ computers, and every computer is connected directly to exactly $${d}$ others. How many connections (edges) are there?`, N(V * d / 2), ["Find the degree sum.", "Divide by 2."], [`Degree sum: $${V} \\times ${d} = ${V * d}$.`, T`Edges: $\frac{${V * d}}{2} = ${V * d / 2}$.`], { kind: "regular", V, d });
      }
      const hid = r.pick(g.nodes), known = g.nodes.filter((x) => x !== hid).map((x) => deg[x]);
      return prob(`A graph has $${g.nodes.length}$ vertices and $${E}$ edges. The degrees of ${known.length} of the vertices are $${known.join(", ")}$. What is the degree of the remaining vertex?`, N(deg[hid]),
        ["Use the handshake lemma: degree sum = 2 × edges.", "Subtract the known degrees from the total."],
        [T`Degree sum: $2 \times ${E} = ${2 * E}$.`, `Known degrees add to $${sum(known)}$, so the last vertex has degree $${2 * E} - ${sum(known)} = ${deg[hid]}$.`], { kind: "missing", E, known });
    },
  },

  "x.eulerPath": {
    lesson: L(
      `An **Euler path** travels along every edge of a graph exactly once. An **Euler circuit** is an Euler path that ends where it started.`,
      `For a connected graph, count the vertices with odd degree. **0 odd vertices**: an Euler circuit exists. **Exactly 2**: an Euler path exists (starting at one odd vertex and ending at the other) but no circuit. **More than 2**: neither exists.`,
      `The reason: every time a path passes through a vertex it uses two edges (in and out), so only the start and end can have odd degree.`,
    ),
    gen(r, level) {
      const n = r.int(3 + level, 4 + level);
      const want = r.pick([0, 2, 4]);
      let g, odd;
      for (let t = 0; t < 300; t++) {
        g = randGraph(r, Math.min(n, 9), r.int(1, n + 1));
        const d = degrees(g); odd = g.nodes.filter((x) => d[x] % 2);
        if ((want === 4 && odd.length >= 4) || odd.length === want) break;
      }
      const d = degrees(g);
      odd = g.nodes.filter((x) => d[x] % 2);
      const C1 = "An Euler circuit (every vertex has even degree)", C2 = "An Euler path but no Euler circuit (exactly two odd vertices)", C3 = "Neither (more than two odd vertices)";
      const right = odd.length === 0 ? C1 : odd.length === 2 ? C2 : C3;
      const ch = mc(r, right, [C1, C2, C3, "An Euler circuit but no Euler path"]);
      const vis = { type: "graph", nodes: g.nodes, edges: g.edges.map((e) => e.slice(0, 2)) };
      return prob("Which is true for this connected graph?", ch.a,
        ["Find the degree of every vertex.", "Count how many degrees are odd."],
        [`Degrees: ${g.nodes.map((x) => `${x}: ${d[x]}`).join(", ")}.`, `Odd-degree vertices: ${odd.length ? odd.join(", ") : "none"} (${odd.length}).`, right + "."], { g }, { choices: ch.choices, visual: vis });
    },
  },

  "x.shortestPath": {
    lesson: L(
      `In a **weighted graph** each edge has a number (a distance, time or cost). The shortest path between two vertices is the route with the smallest total weight, which is not always the one with the fewest edges.`,
      `**Dijkstra's algorithm**: give the start distance 0 and every other vertex "infinity". Repeatedly pick the unvisited vertex with the smallest tentative distance, mark it done, and update each neighbour: if (this distance + edge weight) beats the neighbour's current value, replace it.`,
      `When the target is marked done, its distance is final. Tracking which vertex each improvement came from lets you rebuild the route.`,
    ),
    gen(r, level) {
      const n = r.int(4 + level, 5 + level);
      const wmax = [6, 9, 12, 15, 20][level - 1];
      const minEdges = level === 1 ? 1 : level <= 3 ? 2 : 3;
      let g, res, path;
      for (let t = 0; t < 200; t++) {
        g = randGraph(r, Math.min(n, 9), r.int(Math.ceil(n / 2), n + 1), wmax);
        res = dijkstra(g, "A");
        const tgt = g.nodes[g.nodes.length - 1];
        path = [tgt]; while (path[0] !== "A") path.unshift(res.prev[path[0]]);
        const direct = g.edges.find((e) => (e[0] === "A" && e[1] === tgt) || (e[1] === "A" && e[0] === tgt));
        if (path.length - 1 >= minEdges && (!direct || direct[2] > res.dist[tgt])) break;
      }
      const tgt = g.nodes[g.nodes.length - 1];
      const ans = res.dist[tgt];
      return prob(`The numbers on the edges are travel times in minutes. What is the shortest total time from A to ${tgt}?`, N(ans),
        ["Use Dijkstra's algorithm, or carefully compare the possible routes.", "A route with more edges can still be quicker."],
        [`Final shortest times from A: ${res.order.map((x) => `${x} = ${res.dist[x]}`).join(", ")}.`, `Best route: ${path.join(" → ")}, total $${path.slice(1).map((x, i) => { const e = g.edges.find((e) => (e[0] === path[i] && e[1] === x) || (e[1] === path[i] && e[0] === x)); return e[2]; }).join(" + ")} = ${ans}$ minutes.`],
        { g, target: tgt }, { visual: { type: "graph", nodes: g.nodes, edges: g.edges }, unit: "minutes" });
    },
  },

  "x.recurrence": {
    lesson: L(
      T`A **recurrence relation** defines each term of a sequence from earlier terms, e.g. $a_n = 2a_{n-1} + 3$ with $a_1 = 1$. You need the rule *and* the starting value(s).`,
      T`To find later terms, apply the rule repeatedly, writing each new term down before using it.`,
      T`Some recurrences have a **closed form** that jumps straight to $a_n$. For $a_n = c_1 a_{n-1} + c_2 a_{n-2}$, solve the *characteristic equation* $x^2 = c_1 x + c_2$. With distinct roots $r_1, r_2$, $a_n = A r_1^n + B r_2^n$, where $A$ and $B$ are fixed by the starting values.`,
    ),
    gen(r, level) {
      if (level <= 2) {
        const a1 = r.int(-5, 10), c = level === 1 ? 1 : r.pick([2, 3, -2]), d = r.nz(-6, 9);
        const terms = [a1]; for (let i = 0; i < 3; i++) terms.push(c * terms[i] + d);
        const rule = c === 1 ? T`a_n = a_{n-1} ${d < 0 ? "-" : "+"} ${Math.abs(d)}` : T`a_n = ${c}a_{n-1} ${d < 0 ? "-" : "+"} ${Math.abs(d)}`;
        return prob(`A sequence is defined by $a_1 = ${a1}$ and $${rule}$ for $n \\ge 2$. Find $a_2$, $a_3$ and $a_4$ (in order).`, LIST(terms.slice(1)),
          ["Substitute the previous term into the rule.", `$a_2 = ${c === 1 ? "" : c}(${a1}) ${d < 0 ? "-" : "+"} ${Math.abs(d)}$.`],
          terms.slice(1).map((t, i) => `$a_${i + 2} = ${c === 1 ? "" : c}${ptex(terms[i])} ${d < 0 ? "-" : "+"} ${Math.abs(d)} = ${t}$.`), { kind: "linear", a1, c, d }, { prompt: "$a_2, a_3, a_4 =$" });
      }
      if (level <= 4) {
        const c1 = level === 3 ? 1 : r.pick([1, 2, -1, 3]), c2 = level === 3 ? 1 : r.pick([1, 2, -2, -1]);
        const a1 = r.int(1, 5), a2 = r.int(1, 6), k = level === 3 ? r.int(6, 8) : r.int(6, 7);
        const t = [null, a1, a2]; for (let i = 3; i <= k; i++) t.push(c1 * t[i - 1] + c2 * t[i - 2]);
        const term = (c, s) => (c === 1 ? s : c === -1 ? "-" + s : c + s);
        const rule = `a_n = ${term(c1, "a_{n-1}")} ${c2 < 0 ? "-" : "+"} ${term(Math.abs(c2), "a_{n-2}")}`;
        return prob(`Let $a_1 = ${a1}$, $a_2 = ${a2}$ and $${rule}$ for $n \\ge 3$. Find $a_${k}$.`, N(t[k]),
          ["Each term needs the two before it.", "Build a list: a1, a2, a3, ... until you reach the one asked for."],
          range(3, k).map((i) => `$a_${i} = ${c1 === 1 ? "" : c1 === -1 ? "-" : c1}${ptex(t[i - 1])} ${c2 < 0 ? "-" : "+"} ${Math.abs(c2) === 1 ? "" : Math.abs(c2)}${ptex(t[i - 2])} = ${t[i]}$.`), { kind: "second", a1, a2, c1, c2, k });
      }
      let r1, r2; do { r1 = r.pick([-2, -1, 2, 3]); r2 = r.pick([-1, 1, 2, 3, -3]); } while (r1 === r2);
      const A = r.nz(-3, 3), B = r.nz(-3, 3);
      const c1 = r1 + r2, c2 = -r1 * r2, a0 = A + B, a1 = A * r1 + B * r2, k = r.int(8, 10);
      const ans = A * r1 ** k + B * r2 ** k;
      const rule = `a_n = ${c1 === 0 ? "" : (c1 === 1 ? "" : c1 === -1 ? "-" : c1) + "a_{n-1}"} ${c2 < 0 ? "-" : c1 === 0 ? "" : "+"} ${Math.abs(c2) === 1 ? "" : Math.abs(c2)}a_{n-2}`.replace("=  ", "= ");
      return prob(`Let $a_0 = ${a0}$, $a_1 = ${a1}$ and $${rule}$ for $n \\ge 2$. Find $a_{${k}}$ (a closed form is quickest).`, N(ans),
        [`Characteristic equation: $x^2 = ${c1}x ${c2 < 0 ? "-" : "+"} ${Math.abs(c2)}$.`, T`Write $a_n = A r_1^n + B r_2^n$ and use $a_0$, $a_1$ to find $A$ and $B$.`],
        [`$x^2 - ${ptex(c1)}x - ${ptex(c2)} = 0$ has roots $${r1}$ and $${r2}$.`, `$A + B = ${a0}$ and $${r1}A + ${ptex(r2)}B = ${a1}$ give $A = ${A}$, $B = ${B}$.`, `$a_n = ${A}(${r1})^n + ${ptex(B)}(${r2})^n$, so $a_{${k}} = ${A}(${r1})^{${k}} + ${ptex(B)}(${r2})^{${k}} = ${ans}$.`], { kind: "closed", a0, a1, c1, c2, k });
    },
  },

  "x.baseConvert": {
    lesson: (p = {}) => L(
      `In base $b$, each place is worth $b$ times the place to its right. Binary (base 2) places are worth $1, 2, 4, 8, 16, \\ldots$${p.set === "all" ? "; octal (base 8) places $1, 8, 64, 512, \\ldots$; hexadecimal (base 16) places $1, 16, 256, \\ldots$, with digits A=10, B=11, C=12, D=13, E=14, F=15" : ""}.`,
      `**To decimal**: multiply each digit by its place value and add.`,
      `**From decimal**: divide by the base repeatedly and record the remainders; read them from the last to the first. (Or subtract the largest place values that fit.)`,
      p.set === "all" ? `Shortcut between binary and hex: every hex digit is exactly 4 binary digits (and every octal digit is 3), so you can convert group by group from the right.` : `Each binary digit is called a *bit*; 8 bits make a *byte*, which can hold the values 0 to 255.`,
    ),
    gen(r, level, { set = "binary" } = {}) {
      let base, other = 10, n, dir;
      if (set === "binary") {
        base = 2;
        n = level === 1 ? r.int(2, 15) : level === 2 ? r.int(5, 31) : level === 3 ? r.int(32, 127) : level === 4 ? r.int(64, 255) : r.int(256, 1023);
        dir = level === 1 || level === 3 ? "to10" : level === 5 ? r.pick(["to10", "from10"]) : "from10";
      } else {
        if (level === 5) {
          const pair = r.pick([[2, 16], [16, 2], [2, 8], [8, 2]]);
          base = pair[0]; other = pair[1]; n = r.int(40, 4095); dir = "direct";
        } else {
          base = level === 1 || level === 3 ? 8 : r.pick([16, 5, 3].slice(0, level === 4 ? 1 : 3));
          n = level <= 2 ? r.int(9, 255) : r.int(64, 2000);
          dir = level <= 2 ? "to10" : "from10";
        }
      }
      const name = (b) => ({ 2: "binary (base 2)", 8: "octal (base 8)", 16: "hexadecimal (base 16)", 10: "decimal (base 10)", 5: "base 5", 3: "base 3" }[b]);
      const sub = (s, b) => T`${s}_{${b}}`;
      if (dir === "to10") {
        const s = n.toString(base).toUpperCase();
        const terms = [...s].map((ch, i) => `${parseInt(ch, base)} \\times ${base}^{${s.length - 1 - i}}`);
        return prob(`Convert $${sub(s, base)}$ from ${name(base)} to decimal.`, N(n),
          [`List the place values from the right: ${range(0, s.length - 1).map((i) => base ** i).reverse().join(", ")}.`, "Multiply each digit by its place value and add."],
          [`$${sub(s, base)} = ${terms.join(" + ")}$.`, `$= ${[...s].map((ch, i) => parseInt(ch, base) * base ** (s.length - 1 - i)).join(" + ")} = ${n}$.`], { n, base, dir, set }, { keypad: "num" });
      }
      const target = dir === "direct" ? other : base;
      const s = n.toString(target).toUpperCase();
      const steps = [];
      if (dir === "direct") {
        const src = n.toString(base).toUpperCase();
        const groupBits = { 16: 4, 8: 3 };
        const bits = groupBits[base === 2 ? other : base];
        steps.push(`Each ${name(base === 2 ? other : base).split(" ")[0]} digit matches a group of ${bits} binary digits.`);
        steps.push(base === 2 ? `Group the bits from the right: ${n.toString(2).padStart(Math.ceil(n.toString(2).length / bits) * bits, "0").match(new RegExp(`.{${bits}}`, "g")).join(" ")} → ${s}.` : `Write each digit as ${bits} bits: ${[...src].map((ch) => parseInt(ch, base).toString(2).padStart(bits, "0")).join(" ")}.`);
        steps.push(`$${sub(src, base)} = ${sub(s, target)}$.`);
        return prob(`Convert $${sub(src, base)}$ from ${name(base)} to ${name(other)}.`, TXT(s, s.replace(/^0+/, "") || "0"),
          [`Use groups of ${bits} binary digits.`, "Work from the rightmost digit."], steps, { n, base, other, dir, set }, { keypad: "text" });
      }
      let m = n; const rows = [];
      while (m > 0) { rows.push(`$${m} \\div ${target} = ${Math.floor(m / target)}$ remainder $${(m % target).toString(target).toUpperCase()}$`); m = Math.floor(m / target); }
      steps.push(...rows, `Read the remainders from bottom to top: $${sub(s, target)}$.`);
      return prob(`Write the decimal number $${n}$ in ${name(target)}.`, TXT(s),
        [`Divide by ${target} again and again, keeping the remainders.`, "The last remainder is the leftmost digit."], steps, { n, base: target, dir, set }, { keypad: "text" });
    },
  },

  "x.sumFormula": {
    lesson: L(
      T`Adding many terms one by one is slow; closed-form formulas jump to the total. $\sum_{k=1}^{n} k = \frac{n(n+1)}{2}$ (pair the first and last terms: each pair makes $n + 1$).`,
      T`The first $n$ odd numbers add to $n^2$. Squares: $\sum_{k=1}^{n} k^2 = \frac{n(n+1)(2n+1)}{6}$.`,
      T`An **arithmetic series** with first term $a$, common difference $d$ and $n$ terms: $S_n = \frac{n}{2}\left(2a + (n - 1)d\right)$, which is $n$ times the average of the first and last terms.`,
      T`A **geometric series** with first term $a$ and ratio $r \ne 1$: $S_n = a\frac{r^n - 1}{r - 1}$.`,
    ),
    gen(r, level) {
      if (level === 1) { const n = r.int(10, 100); const ans = n * (n + 1) / 2; return prob(`Find $1 + 2 + 3 + \\cdots + ${n}$.`, N(ans), ["Pair the first and last terms.", T`Use $\frac{n(n+1)}{2}$.`], [T`$\frac{${n}(${n + 1})}{2} = ${ans}$.`], { kind: "nat", n }); }
      if (level === 2) { const n = r.int(8, 60); return prob(`Find the sum of the first $${n}$ odd numbers, $1 + 3 + 5 + \\cdots + ${2 * n - 1}$.`, N(n * n), ["Try small cases: 1, 1+3, 1+3+5 ...", "The first n odd numbers add to a perfect square."], [`There are ${n} terms, so the sum is $${n}^2 = ${n * n}$.`], { kind: "odd", n }); }
      if (level === 3) {
        const a = r.int(-10, 20), d = r.nz(-4, 7), n = r.int(10, 40), last = a + (n - 1) * d, ans = n * (2 * a + (n - 1) * d) / 2;
        return prob(`Find the sum of the arithmetic series with first term $${a}$, common difference $${d}$ and $${n}$ terms.`, N(ans), [`Find the last term: $a + (n - 1)d$.`, T`$S_n = \frac{n}{2}(\text{first} + \text{last})$.`], [`Last term: $${a} + ${n - 1}(${d}) = ${last}$.`, T`$S = \frac{${n}}{2}(${a} + ${ptex(last)}) = ${ans}$.`], { kind: "arith", a, d, n });
      }
      if (level === 4) { const n = r.int(5, 30), ans = n * (n + 1) * (2 * n + 1) / 6; return prob(`Find $1^2 + 2^2 + 3^2 + \\cdots + ${n}^2$.`, N(ans), [T`Use $\frac{n(n+1)(2n+1)}{6}$.`, `Here $n = ${n}$.`], [T`$\frac{${n}(${n + 1})(${2 * n + 1})}{6} = ${ans}$.`], { kind: "squares", n }); }
      const a = r.int(1, 5), rt = r.pick([2, 3, -2]), n = r.int(5, rt === 3 ? 8 : 10), ans = a * (rt ** n - 1) / (rt - 1);
      return prob(`Find the sum of the first $${n}$ terms of the geometric series $${a} + ${ptex(a * rt)} + ${ptex(a * rt * rt)} + \\cdots$.`, N(ans), [`The ratio is $r = ${rt}$.`, T`$S_n = a\frac{r^n - 1}{r - 1}$.`], [T`$S_{${n}} = ${a} \cdot \frac{(${rt})^{${n}} - 1}{${rt} - 1} = ${a} \cdot \frac{${rt ** n - 1}}{${rt - 1}} = ${ans}$.`], { kind: "geom", a, r: rt, n });
    },
  },
};

add(DISCRETE, [
  { id: "dm-set-operations", name: "Set operations", grade: "7", subject: "discrete", topic: "Sets", std: "HSS.CP.A.1", gen: "x.setOps", keywords: ["union", "intersection", "complement", "difference"] },
  { id: "dm-venn-two-sets", name: "Venn diagrams with two sets", grade: "7", subject: "discrete", topic: "Sets", std: "HSS.CP.A.1", gen: "x.vennCount", params: { sets: 2 }, keywords: ["venn", "inclusion-exclusion", "neither", "both"] },
  { id: "dm-venn-three-sets", name: "Venn diagrams with three sets", grade: "college", subject: "discrete", topic: "Sets", gen: "x.vennCount", params: { sets: 3 }, keywords: ["venn", "inclusion-exclusion", "three sets"] },
  { id: "dm-power-sets", name: "Counting subsets", grade: "college", subject: "discrete", topic: "Sets", gen: "x.powerSet", keywords: ["power set", "subsets", "2^n", "cardinality"] },
  { id: "dm-truth-values", name: "Truth values of compound statements", grade: "8", subject: "discrete", topic: "Logic", gen: "x.truthValue", keywords: ["and", "or", "not", "implies", "logic"] },
  { id: "dm-truth-tables", name: "Truth tables", grade: "college", subject: "discrete", topic: "Logic", gen: "x.truthTable", keywords: ["truth table", "tautology", "propositional logic"] },
  { id: "dm-conditional-statements", name: "Converse, inverse and contrapositive", grade: "8", subject: "discrete", topic: "Logic", std: "HSG.CO.C.9", gen: "x.conditionalForms", keywords: ["converse", "inverse", "contrapositive", "if then"] },
  { id: "dm-logical-equivalence", name: "Logical equivalence", grade: "college", subject: "discrete", topic: "Logic", gen: "x.logicEquiv", keywords: ["De Morgan", "equivalent", "laws of logic"] },
  { id: "dm-counting-principle", name: "Fundamental counting principle", grade: "7", subject: "discrete", topic: "Counting", std: "7.SP.C.8", gen: "x.countingPrinciple", keywords: ["multiply choices", "outfits", "codes", "license plates"] },
  { id: "dm-pigeonhole", name: "Pigeonhole principle", grade: "college", subject: "discrete", topic: "Counting", gen: "x.pigeonhole", keywords: ["pigeonhole", "guarantee", "worst case"] },
  { id: "dm-graph-degrees", name: "Vertex degrees and the handshake lemma", grade: "college", subject: "discrete", topic: "Graph theory", gen: "x.degreeSum", keywords: ["degree", "edges", "handshake lemma"] },
  { id: "dm-euler-paths", name: "Euler paths and circuits", grade: "college", subject: "discrete", topic: "Graph theory", gen: "x.eulerPath", keywords: ["euler", "odd vertices", "circuit"] },
  { id: "dm-shortest-path", name: "Shortest paths (Dijkstra)", grade: "college", subject: "discrete", topic: "Graph theory", gen: "x.shortestPath", keywords: ["dijkstra", "weighted graph", "shortest route"] },
  { id: "dm-recurrence-relations", name: "Recurrence relations", grade: "college", subject: "discrete", topic: "Sequences", gen: "x.recurrence", keywords: ["recursive", "recurrence", "characteristic equation", "closed form"] },
  { id: "dm-binary", name: "Binary and decimal", grade: "8", subject: "discrete", topic: "Number bases", gen: "x.baseConvert", params: { set: "binary" }, keywords: ["binary", "base 2", "bits"] },
  { id: "dm-number-bases", name: "Octal, hexadecimal and other bases", grade: "college", subject: "discrete", topic: "Number bases", gen: "x.baseConvert", params: { set: "all" }, keywords: ["hexadecimal", "octal", "base conversion"] },
  { id: "dm-sum-formulas", name: "Sums and series formulas", grade: "college", subject: "discrete", topic: "Sequences", gen: "x.sumFormula", keywords: ["sigma notation", "arithmetic series", "geometric series", "sum of squares"] },
]);

/* =============================================================================
   LINEAR ALGEBRA  (subject "linalg", grade "college")
============================================================================= */

const matTex = (M) => T`\mat{` + M.map((row) => row.map((x) => (typeof x === "object" ? fTex(x) : fmt(x))).join(",")).join(";") + "}";
const vecTex = (v) => "(" + v.map((x) => fmt(x)).join(", ") + ")";
const MAT = (M) => ({ kind: "matrix", rows: M.map((row) => row.map((x) => roundTo(x, 10))) });
const randMat = (r, m, n, lo, hi) => range(1, m).map(() => range(1, n).map(() => r.int(lo, hi)));
const matMul = (A, B) => A.map((row) => B[0].map((_, j) => sum(row.map((x, k) => x * B[k][j]))));
const transpose = (A) => A[0].map((_, j) => A.map((row) => row[j]));
const det2 = (M) => M[0][0] * M[1][1] - M[0][1] * M[1][0];
const det3 = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const dot = (u, v) => sum(u.map((x, i) => x * v[i]));

// Gauss-Jordan elimination with exact fractions; records the row operations.
function rref(M) {
  const A = M.map((row) => row.map((x) => frac(x)));
  const m = A.length, n = A[0].length, ops = [];
  let row = 0;
  const coef = (f) => (f.n === f.d ? "" : f.n === -f.d ? "-" : fTex(f));
  for (let col = 0; col < n && row < m; col++) {
    let p = -1;
    for (let i = row; i < m; i++) if (A[i][col].n !== 0) { p = i; break; }
    if (p < 0) continue;
    if (p !== row) { [A[p], A[row]] = [A[row], A[p]]; ops.push(`Swap $R_{${row + 1}}$ and $R_{${p + 1}}$.`); }
    const pv = A[row][col];
    if (!(pv.n === 1 && pv.d === 1)) { A[row] = A[row].map((x) => fDiv(x, pv)); ops.push(T`$R_{${row + 1}} \to ${fTex(fDiv(frac(1), pv)).replace(/^1$/, "")}R_{${row + 1}}$`.replace("\\to -1R", "\\to -R") + "."); }
    for (let i = 0; i < m; i++) {
      if (i === row || A[i][col].n === 0) continue;
      const f = A[i][col];
      A[i] = A[i].map((x, j) => fSub(x, fMul(f, A[row][j])));
      const neg = f.n < 0, af = frac(Math.abs(f.n), f.d);
      ops.push(T`$R_{${i + 1}} \to R_{${i + 1}} ${neg ? "+" : "-"} ${coef(af)}R_{${row + 1}}$.`);
    }
    row++;
  }
  return { R: A, ops, rank: row };
}

const LINALG = {
  "x.vectorOps": {
    lesson: L(
      T`A **vector** such as $\vec{u} = (3, -1, 2)$ has components along each axis. Vectors add **component by component**: $(a_1, a_2) + (b_1, b_2) = (a_1 + b_1, a_2 + b_2)$.`,
      T`**Scalar multiplication** stretches a vector: $k(a_1, a_2) = (ka_1, ka_2)$. A negative scalar also reverses the direction.`,
      T`For a combination like $2\vec{u} - 3\vec{v}$, scale each vector first, then add or subtract matching components.`,
    ),
    gen(r, level) {
      const dim = level <= 2 ? 2 : 3, R = level <= 2 ? 6 : 9;
      const u = range(1, dim).map(() => r.int(-R, R)), v = range(1, dim).map(() => r.int(-R, R)), w = range(1, dim).map(() => r.int(-R, R));
      const [a, b, c] = level === 1 ? [1, 1, 0] : level === 2 ? [1, -1, 0] : level === 3 ? [r.int(2, 4), 1, 0] : level === 4 ? [r.int(2, 4), -r.int(2, 4), 0] : [r.nz(-3, 3), r.nz(-3, 3), -r.int(1, 3)];
      const res = u.map((x, i) => a * x + b * v[i] + c * w[i]);
      const term = (k, s, first) => (k === 1 ? (first ? "" : "+ ") + s : k === -1 ? (first ? "-" : "- ") + s : (k < 0 ? (first ? "-" : "- ") : first ? "" : "+ ") + Math.abs(k) + s);
      const ex = [term(a, T`\vec{u}`, true), term(b, T`\vec{v}`, false), c ? term(c, T`\vec{w}`, false) : ""].join(" ").trim();
      return prob(T`Let $\vec{u} = ${vecTex(u)}$, $\vec{v} = ${vecTex(v)}$${c ? T`, $\vec{w} = ${vecTex(w)}$` : ""}. Find $${ex}$.`, TUP(res),
        ["Scale each vector by its number first.", "Then combine matching components."],
        [...(a !== 1 ? [T`$${a}\vec{u} = ${vecTex(u.map((x) => a * x))}$.`] : []), ...(Math.abs(b) !== 1 ? [T`$${b}\vec{v} = ${vecTex(v.map((x) => b * x))}$.`] : []), ...(c ? [T`$${c}\vec{w} = ${vecTex(w.map((x) => c * x))}$.`] : []), `$${ex} = ${vecTex(res)}$.`],
        { u, v, w, a, b, c }, level <= 2 ? { visual: level === 1 ? { type: "vectors", items: [[u[0], u[1], "u"], [v[0], v[1], "v"], [res[0], res[1], "u+v"]] } : undefined } : {});
    },
  },

  "x.dotProduct": {
    lesson: L(
      T`The **dot product** multiplies matching components and adds: $\vec{u} \cdot \vec{v} = u_1 v_1 + u_2 v_2 + u_3 v_3$. The result is a number, not a vector.`,
      T`Geometrically, $\vec{u} \cdot \vec{v} = |\vec{u}||\vec{v}|\cos\theta$, where $\theta$ is the angle between the vectors. So $\cos\theta = \frac{\vec{u} \cdot \vec{v}}{|\vec{u}||\vec{v}|}$.`,
      T`Two non-zero vectors are **orthogonal** (perpendicular) exactly when their dot product is $0$.`,
    ),
    gen(r, level) {
      if (level === 4) {
        const k = r.nz(-6, 6), c = r.nz(-5, 5), m = r.nz(-3, 3);
        const u = [c * m, -k * m];
        return prob(T`Find $k$ so that $\vec{u} = ${vecTex(u)}$ and $\vec{v} = (k, ${c})$ are orthogonal.`, N(k),
          ["Orthogonal means the dot product is 0.", T`Write $\vec{u} \cdot \vec{v}$ in terms of $k$ and solve.`],
          [T`$\vec{u} \cdot \vec{v} = ${u[0]}k + ${ptex(u[1])}(${c}) = ${u[0]}k ${u[1] * c < 0 ? "-" : "+"} ${Math.abs(u[1] * c)}$.`, `Set it to 0: $${u[0]}k = ${-u[1] * c}$, so $k = ${k}$.`], { mode: "orth", u, c }, { prompt: "$k =$" });
      }
      const dim = level === 1 ? 2 : 3, R = level <= 2 ? 6 : 10;
      let u, v;
      do { u = range(1, dim).map(() => r.int(-R, R)); v = range(1, dim).map(() => r.int(-R, R)); } while (u.every((x) => x === 0) || v.every((x) => x === 0));
      const d = dot(u, v);
      if (level === 5) {
        const nu = Math.sqrt(dot(u, u)), nv = Math.sqrt(dot(v, v));
        const ang = Math.acos(Math.max(-1, Math.min(1, d / (nu * nv)))) * 180 / Math.PI, ans = roundTo(ang, 1);
        return prob(T`Find the angle between $\vec{u} = ${vecTex(u)}$ and $\vec{v} = ${vecTex(v)}$, in degrees, rounded to the nearest tenth.`, N(ans, 0.1),
          [T`$\cos\theta = \frac{\vec{u} \cdot \vec{v}}{|\vec{u}||\vec{v}|}$.`, "Find the dot product and both lengths, then use inverse cosine."],
          [T`$\vec{u} \cdot \vec{v} = ${d}$, $|\vec{u}| = \sqrt{${dot(u, u)}}$, $|\vec{v}| = \sqrt{${dot(v, v)}}$.`, T`$\cos\theta = \frac{${d}}{\sqrt{${dot(u, u)}}\sqrt{${dot(v, v)}}} \approx ${fmt(d / (nu * nv), 4)}$.`, T`$\theta \approx ${fmt(ans)}^{\circ}$.`], { mode: "angle", u, v }, { unit: "°" });
      }
      return prob(T`Find $\vec{u} \cdot \vec{v}$ for $\vec{u} = ${vecTex(u)}$ and $\vec{v} = ${vecTex(v)}$.`, N(d),
        ["Multiply matching components.", "Add the products."], [`$${u.map((x, i) => `${ptex(x)}(${v[i]})`).join(" + ")} = ${u.map((x, i) => ptex(x * v[i])).join(" + ")} = ${d}$.`], { mode: "dot", u, v });
    },
  },

  "x.crossProduct": {
    lesson: L(
      T`The **cross product** of two vectors in $\mathbb{R}^3$ is a vector perpendicular to both: $\vec{u} \times \vec{v} = (u_2 v_3 - u_3 v_2,\ u_3 v_1 - u_1 v_3,\ u_1 v_2 - u_2 v_1)$.`,
      T`One way to remember it: expand the determinant $\vmat{\hat{i},\hat{j},\hat{k};u_1,u_2,u_3;v_1,v_2,v_3}$ along the top row, remembering the minus sign on the middle term.`,
      T`Its length equals the area of the parallelogram spanned by the vectors, and $\vec{v} \times \vec{u} = -(\vec{u} \times \vec{v})$. Check your answer: it should have dot product $0$ with both vectors.`,
    ),
    gen(r, level) {
      const R = [3, 4, 6, 8, 6][level - 1];
      let u, v, c;
      for (let t = 0; t < 50; t++) {
        u = [r.int(level === 1 ? 0 : -R, R), r.int(level === 1 ? 0 : -R, R), r.int(level === 1 ? 0 : -R, R)];
        v = [r.int(level === 1 ? 0 : -R, R), r.int(level === 1 ? 0 : -R, R), r.int(level === 1 ? 0 : -R, R)];
        c = cross(u, v);
        if (c.some((x) => x !== 0)) break;
      }
      if (c.every((x) => x === 0)) { u = [1, 2, 0]; v = [0, 1, 3]; c = cross(u, v); }
      const steps = [`First: $${ptex(u[1])}(${v[2]}) - ${ptex(u[2])}(${v[1]}) = ${c[0]}$.`, `Second: $${ptex(u[2])}(${v[0]}) - ${ptex(u[0])}(${v[2]}) = ${c[1]}$.`, `Third: $${ptex(u[0])}(${v[1]}) - ${ptex(u[1])}(${v[0]}) = ${c[2]}$.`];
      if (level === 5) {
        const area = Math.sqrt(dot(c, c)), ans = roundTo(area, 2);
        return prob(T`Find the area of the parallelogram spanned by $\vec{u} = ${vecTex(u)}$ and $\vec{v} = ${vecTex(v)}$. Round to the nearest hundredth.`, N(ans, 0.01),
          [T`The area is $|\vec{u} \times \vec{v}|$.`, "Compute the cross product, then its length."], [...steps, T`$|${vecTex(c)}| = \sqrt{${dot(c, c)}} \approx ${fmt(ans)}$.`], { mode: "area", u, v }, { unit: "square units" });
      }
      return prob(T`Find $\vec{u} \times \vec{v}$ for $\vec{u} = ${vecTex(u)}$ and $\vec{v} = ${vecTex(v)}$.`, TUP(c),
        [T`Use $(u_2 v_3 - u_3 v_2,\ u_3 v_1 - u_1 v_3,\ u_1 v_2 - u_2 v_1)$.`, "Check: the answer's dot product with each vector is 0."], [...steps, `$${vecTex(c)}$.`], { mode: "cross", u, v });
    },
  },

  "x.vectorNorm": {
    lesson: L(
      T`The **norm** (length, magnitude) of a vector comes from Pythagoras: $|\vec{v}| = \sqrt{v_1^2 + v_2^2}$ in the plane and $\sqrt{v_1^2 + v_2^2 + v_3^2}$ in space.`,
      T`Squares are never negative, so signs of components do not matter for the length.`,
      T`A **unit vector** has length 1. To get the unit vector in the direction of $\vec{v}$, divide every component by $|\vec{v}|$: $\hat{v} = \frac{\vec{v}}{|\vec{v}|}$.`,
    ),
    gen(r, level) {
      const sg = () => r.sign();
      let v;
      if (level === 1) { const t = r.pick([[3, 4], [5, 12], [6, 8], [8, 15], [7, 24], [9, 12], [20, 21]]); v = r.chance() ? t : [t[1], t[0]]; v = v.map((x) => x * sg()); }
      else if (level === 2) { const t = r.pick([[1, 2, 2], [2, 3, 6], [1, 4, 8], [4, 4, 7], [2, 6, 9], [6, 6, 7], [2, 10, 11], [3, 4, 12], [2, 5, 14]]); v = r.shuffle(t.slice()).map((x) => x * sg()); }
      else v = range(1, level === 3 ? 2 : 3).map(() => r.nz(-9, 9));
      const s2 = dot(v, v), nrm = Math.sqrt(s2);
      if (level === 5) {
        const uv = v.map((x) => roundTo(x / nrm, 3));
        return prob(T`Find the unit vector in the direction of $\vec{v} = ${vecTex(v)}$. Round each component to three decimal places.`, { kind: "tuple", items: uv.map((x) => N(x, 0.001)) },
          ["Find the length first.", "Divide each component by the length."], [T`$|\vec{v}| = \sqrt{${s2}} \approx ${fmt(nrm, 4)}$.`, T`$\hat{v} \approx ${vecTex(uv)}$.`], { mode: "unit", v });
      }
      const exact = Number.isInteger(nrm), ans = exact ? nrm : roundTo(nrm, 2);
      return prob(T`Find $|\vec{v}|$ for $\vec{v} = ${vecTex(v)}$.${exact ? "" : " Round to the nearest hundredth."}`, N(ans, exact ? undefined : 0.01),
        ["Square each component.", "Add the squares and take the square root."], [T`$|\vec{v}| = \sqrt{${v.map((x) => ptex(x) + "^2").join(" + ")}} = \sqrt{${s2}}${exact ? " = " + nrm : T` \approx ${fmt(ans)}`}$.`], { mode: "norm", v });
    },
  },

  "x.matrixBasic": {
    lesson: L(
      `A matrix of size $m \\times n$ has $m$ rows and $n$ columns. Matrices of the **same size** add and subtract entry by entry.`,
      T`**Scalar multiplication** multiplies every entry by the number: $3\mat{1,2;0,-1} = \mat{3,6;0,-3}$.`,
      T`The **transpose** $A^T$ turns rows into columns: row 1 of $A$ becomes column 1 of $A^T$. A $2 \times 3$ matrix has a $3 \times 2$ transpose.`,
    ),
    gen(r, level) {
      const R = level <= 2 ? 9 : 12;
      if (level === 1 || level === 2) {
        const [m, n] = level === 1 ? [2, 2] : [2, 3];
        const A = randMat(r, m, n, level === 1 ? 0 : -R, R), B = randMat(r, m, n, level === 1 ? 0 : -R, R), s = level === 1 ? 1 : -1;
        const C = A.map((row, i) => row.map((x, j) => x + s * B[i][j]));
        return prob(`Find $A ${s > 0 ? "+" : "-"} B$ for $A = ${matTex(A)}$ and $B = ${matTex(B)}$.`, MAT(C), ["The matrices are the same size, so combine matching entries.", `Top-left: $${A[0][0]} ${s > 0 ? "+" : "-"} ${ptex(B[0][0])}$.`], [`$${matTex(C)}$.`], { mode: "add", A, B, s });
      }
      if (level === 3) {
        const A = randMat(r, 2, r.int(2, 3), -R, R), k = r.nz(-5, 5);
        const C = A.map((row) => row.map((x) => k * x));
        return prob(`Find $${k}A$ for $A = ${matTex(A)}$.`, MAT(C), ["Multiply every entry by the scalar.", "Watch the signs."], [`$${k}A = ${matTex(C)}$.`], { mode: "scalar", A, k });
      }
      if (level === 4) {
        const [m, n] = r.pick([[2, 3], [3, 2], [3, 3]]);
        const A = randMat(r, m, n, -R, R);
        return prob(`Find $A^T$ for $A = ${matTex(A)}$.`, MAT(transpose(A)), ["Row 1 of A becomes column 1 of the transpose.", `The answer has size $${n} \\times ${m}$.`], [`$A^T = ${matTex(transpose(A))}$.`], { mode: "transpose", A });
      }
      const A = randMat(r, 2, 3, -6, 6), B = randMat(r, 3, 2, -6, 6), a = r.int(2, 3), b = r.int(2, 3);
      const C = A.map((row, i) => row.map((x, j) => a * x - b * B[j][i]));
      return prob(`Find $${a}A - ${b}B^T$ for $A = ${matTex(A)}$ and $B = ${matTex(B)}$.`, MAT(C), ["Transpose B first so the sizes match.", "Scale both, then subtract entry by entry."], [`$B^T = ${matTex(transpose(B))}$.`, `$${a}A = ${matTex(A.map((row) => row.map((x) => a * x)))}$, $${b}B^T = ${matTex(transpose(B).map((row) => row.map((x) => b * x)))}$.`, `$${a}A - ${b}B^T = ${matTex(C)}$.`], { mode: "combo", A, B, a, b });
    },
  },

  "x.matrixMult": {
    lesson: L(
      T`To multiply $AB$, the number of **columns of $A$** must equal the number of **rows of $B$**. An $m \times n$ matrix times an $n \times p$ matrix gives an $m \times p$ matrix.`,
      T`Each entry of the product is a dot product: entry (row $i$, column $j$) = row $i$ of $A$ $\cdot$ column $j$ of $B$. For example $\mat{1,2;3,4}\mat{5;6} = \mat{1 \cdot 5 + 2 \cdot 6;3 \cdot 5 + 4 \cdot 6} = \mat{17;39}$.`,
      T`Order matters: in general $AB \ne BA$.`,
    ),
    gen(r, level) {
      const sz = [[2, 2, 2], [2, 2, 2], [2, 3, 2], [3, 2, 3], [2, 2, 2]][level - 1];
      const R = [4, 6, 5, 5, 4][level - 1];
      const lo = level === 1 ? 0 : -R;
      const A = randMat(r, sz[0], sz[1], lo, R), B = randMat(r, sz[1], sz[2], lo, R);
      if (level === 5) {
        const C = randMat(r, 2, 2, -3, 3), AB = matMul(A, B), ABC = matMul(AB, C);
        return prob(`Find $ABC$ for $A = ${matTex(A)}$, $B = ${matTex(B)}$ and $C = ${matTex(C)}$.`, MAT(ABC), ["Multiply two at a time: first AB, then (AB)C.", "Each entry is a row times a column."], [`$AB = ${matTex(AB)}$.`, `$(AB)C = ${matTex(ABC)}$.`], { A, B, C });
      }
      const P = matMul(A, B);
      return prob(`Find $AB$ for $A = ${matTex(A)}$ and $B = ${matTex(B)}$.`, MAT(P), [`The product has size $${sz[0]} \\times ${sz[2]}$.`, "Entry (i, j) is row i of A times column j of B."],
        [`Row 1 · column 1: $${A[0].map((x, k) => `${ptex(x)}(${B[k][0]})`).join(" + ")} = ${P[0][0]}$.`, `Continuing for every entry: $AB = ${matTex(P)}$.`], { A, B });
    },
  },

  "x.determinant": {
    lesson: L(
      T`For a $2 \times 2$ matrix, $\det\mat{a,b;c,d} = ad - bc$.`,
      T`For a $3 \times 3$ matrix, expand along the first row with alternating signs $+, -, +$: $\det A = a_{11}\vmat{a_{22},a_{23};a_{32},a_{33}} - a_{12}\vmat{a_{21},a_{23};a_{31},a_{33}} + a_{13}\vmat{a_{21},a_{22};a_{31},a_{32}}$. Each small determinant (a *minor*) deletes the row and column of its entry.`,
      `Expanding along a row or column with zeros saves work. A determinant of 0 means the matrix has no inverse.`,
    ),
    gen(r, level) {
      if (level <= 2) {
        const M = randMat(r, 2, 2, level === 1 ? 1 : -9, 9), d = det2(M);
        return prob(T`Find $\det ${matTex(M)}$.`, N(d), ["Multiply down the main diagonal, then the other diagonal.", "Subtract: ad − bc."], [`$(${M[0][0]})(${M[1][1]}) - (${M[0][1]})(${M[1][0]}) = ${M[0][0] * M[1][1]} - ${ptex(M[0][1] * M[1][0])} = ${d}$.`], { M });
      }
      const R = [0, 0, 3, 5, 8][level - 1];
      const M = randMat(r, 3, 3, -R, R);
      if (level === 3) { M[r.int(0, 2)][r.int(0, 2)] = 0; M[r.int(0, 2)][r.int(0, 2)] = 0; }
      const d = det3(M);
      const m = (i, j) => M.filter((_, a) => a !== i).map((row) => row.filter((_, b) => b !== j));
      return prob(T`Find $\det ${matTex(M)}$.`, N(d), ["Expand along the first row with signs +, −, +.", "Each term is an entry times the 2×2 determinant left when its row and column are deleted."],
        [T`$= ${M[0][0]}\cdot(${det2(m(0, 0))}) - ${ptex(M[0][1])}\cdot(${det2(m(0, 1))}) + ${ptex(M[0][2])}\cdot(${det2(m(0, 2))})$.`, `$= ${M[0][0] * det2(m(0, 0))} - ${ptex(M[0][1] * det2(m(0, 1)))} + ${ptex(M[0][2] * det2(m(0, 2)))} = ${d}$.`], { M });
    },
  },

  "x.inverse2": {
    lesson: L(
      T`The **inverse** $A^{-1}$ undoes $A$: $AA^{-1} = A^{-1}A = I$, the identity matrix.`,
      T`For $A = \mat{a,b;c,d}$ with $\det A = ad - bc \ne 0$: $A^{-1} = \frac{1}{ad - bc}\mat{d,-b;-c,a}$. Swap the diagonal entries, negate the off-diagonal entries, and divide everything by the determinant.`,
      `If the determinant is 0, there is no inverse. Always check by multiplying: you should get the identity.`,
    ),
    gen(r, level) {
      const Dt = level <= 3 ? r.pick([1, -1]) : r.pick([2, -2]);
      const R = [4, 6, 8, 6, 9][level - 1];
      let M;
      for (let t = 0; t < 400; t++) {
        const a = r.int(-R, R), d = r.int(-R, R), bc = a * d - Dt;
        if (bc === 0) { M = r.chance() ? [[a, 0], [r.int(-R, R), d]] : [[a, r.int(-R, R)], [0, d]]; break; }
        const divs = divisors(Math.abs(bc)).filter((x) => x <= R && Math.abs(bc) / x <= R);
        if (!divs.length) continue;
        const b = r.pick(divs) * r.sign(), c = bc / b;
        M = [[a, b], [c, d]];
        if (det2(M) === Dt) break;
      }
      if (!M || det2(M) !== Dt) M = Dt === 1 ? [[2, 1], [1, 1]] : Dt === -1 ? [[1, 2], [1, 1]] : Dt === 2 ? [[3, 1], [1, 1]] : [[1, 3], [1, 1]];
      const [[a, b], [c, d]] = M;
      const inv = [[d / Dt, -b / Dt], [-c / Dt, a / Dt]].map((row) => row.map((x) => x + 0));
      return prob(`Find $A^{-1}$ for $A = ${matTex(M)}$.${Math.abs(Dt) === 2 ? " Write any fractions as decimals." : ""}`, MAT(inv),
        [`First find $\\det A = ad - bc$.`, T`Swap $a$ and $d$, negate $b$ and $c$, then divide by the determinant.`],
        [`$\\det A = (${a})(${d}) - (${b})(${c}) = ${Dt}$.`, T`$A^{-1} = \frac{1}{${Dt}}${matTex([[d, -b], [-c, a]])} = ${matTex(inv)}$.`], { M });
    },
  },

  "x.linSystem": {
    lesson: L(
      T`A system of linear equations can be written as an **augmented matrix**: each row is one equation, each column holds the coefficients of one variable, and the last column holds the constants.`,
      `**Gaussian elimination** uses three row operations that never change the solution: swap two rows, multiply a row by a non-zero number, and add a multiple of one row to another.`,
      T`Aim for the form $\mat{1,0,a;0,1,b}$ (or the $3 \times 3$ version): the last column then *is* the solution. Check by substituting back into every original equation.`,
    ),
    gen(r, level) {
      const n = level <= 3 ? 2 : 3, R = [3, 5, 7, 3, 5][level - 1], S = level === 5 ? 9 : 6;
      const sol = range(1, n).map(() => r.int(-S, S));
      let A;
      for (let t = 0; t < 100; t++) {
        A = randMat(r, n, n, -R, R);
        if (level === 1) A = [[1, 1], [1, r.pick([-1, 2, -2, 3])]];
        const d = n === 2 ? det2(A) : det3(A);
        if (d !== 0 && A.every((row) => row.some((x) => x !== 0))) break;
      }
      if ((n === 2 ? det2(A) : det3(A)) === 0) A = n === 2 ? [[1, 1], [1, -1]] : [[1, 1, 1], [1, -1, 2], [2, 1, -1]];
      const bvec = A.map((row) => dot(row, sol));
      const vars = ["x", "y", "z"].slice(0, n);
      const eq = (row, b) => { let s = ""; row.forEach((c, i) => { if (!c) return; const a = Math.abs(c); s += (s ? (c < 0 ? " - " : " + ") : c < 0 ? "-" : "") + (a === 1 ? "" : a) + vars[i]; }); return `${s} = ${b}`; };
      const { R: red, ops } = rref(A.map((row, i) => [...row, bvec[i]]));
      return prob(`Solve the system and give the solution as $(${vars.join(", ")})$:\n\n${A.map((row, i) => "$" + eq(row, bvec[i]) + "$").join("\n")}`, TUP(sol),
        ["Write the augmented matrix.", "Use row operations to create zeros below and above each leading 1."],
        [`Augmented matrix: $${matTex(A.map((row, i) => [...row, bvec[i]]))}$.`, ...ops, `Reduced form: $${matTex(red)}$.`, `Solution: $(${sol.join(", ")})$.`], { A, b: bvec }, { prompt: `$(${vars.join(", ")}) =$` });
    },
  },

  "x.eigen2": {
    lesson: L(
      T`An **eigenvector** of a square matrix $A$ is a non-zero vector that $A$ only stretches: $A\vec{v} = \lambda\vec{v}$. The stretch factor $\lambda$ is an **eigenvalue**.`,
      T`Eigenvalues solve the **characteristic equation** $\det(A - \lambda I) = 0$. For $A = \mat{a,b;c,d}$ this is $\lambda^2 - (a + d)\lambda + (ad - bc) = 0$: the trace and determinant are all you need.`,
      T`Checks: the eigenvalues add to the trace $a + d$ and multiply to $\det A$. For a triangular matrix, the eigenvalues are simply the diagonal entries.`,
    ),
    gen(r, level) {
      const R = [5, 5, 7, 9, 12][level - 1];
      let M, l1, l2;
      for (let t = 0; t < 400; t++) {
        l1 = r.int(-R, R); l2 = r.int(-R, R);
        if (l1 === l2) continue;
        const tr = l1 + l2, dt = l1 * l2;
        const a = r.int(-R, R), d = tr - a, bc = a * d - dt;
        if (level === 1) { M = [[l1, r.int(-R, R)], [0, l2]]; break; }
        if (bc === 0) { if (level <= 2) { M = [[a, r.nz(-R, R)], [0, d]]; break; } continue; }
        const divs = divisors(Math.abs(bc)).filter((x) => x <= R && Math.abs(bc) / x <= R);
        if (!divs.length || Math.abs(d) > R + 6) continue;
        const b = r.pick(divs) * r.sign();
        M = [[a, b], [bc / b, d]];
        break;
      }
      if (!M) { l1 = 3; l2 = 1; M = [[2, 1], [1, 2]]; }
      const tr = M[0][0] + M[1][1], dt = det2(M);
      const [e1, e2] = [l1, l2].sort((x, y) => x - y);
      const fac = (e) => (e === 0 ? T`\lambda` : T`(\lambda ${e < 0 ? "+" : "-"} ${Math.abs(e)})`);
      return prob(`Find the eigenvalues of $A = ${matTex(M)}$.`, SET([e1, e2]),
        [T`Solve $\det(A - \lambda I) = 0$.`, T`That is $\lambda^2 - (\text{trace})\lambda + \det A = 0$.`],
        [`Trace $= ${tr}$, determinant $= ${dt}$.`, T`$\lambda^2${tr ? T` ${tr < 0 ? "+" : "-"} ${Math.abs(tr) === 1 ? "" : Math.abs(tr)}\lambda` : ""}${dt ? ` ${dt < 0 ? "-" : "+"} ${Math.abs(dt)}` : ""} = 0$.`, T`$${fac(e1)}${fac(e2)} = 0$, so $\lambda = ${e1}$ or $\lambda = ${e2}$.`], { M }, { prompt: T`$\lambda =$` });
    },
  },

  "x.rank": {
    lesson: L(
      `The **rank** of a matrix is the number of linearly independent rows (equivalently, columns). It tells you how many "genuinely different" equations or directions the matrix contains.`,
      `To find it, row-reduce to echelon form and count the non-zero rows (the pivots). Rows that are combinations of others turn into rows of zeros.`,
      T`An $m \times n$ matrix has rank at most $\min(m, n)$. A square $n \times n$ matrix has full rank $n$ exactly when its determinant is non-zero.`,
    ),
    gen(r, level) {
      const [m, n] = [[2, 2], [2, 3], [3, 3], [3, 4], [4, 4]][level - 1];
      const maxr = Math.min(m, n);
      const want = r.int(1, maxr);
      let M;
      for (let t = 0; t < 100; t++) {
        const base = randMat(r, want, n, -4, 4);
        if (rref(base).rank !== want) continue;
        M = base.map((row) => row.slice());
        while (M.length < m) { const cs = range(1, want).map(() => r.int(-2, 2)); M.push(range(0, n - 1).map((j) => sum(base.map((row, i) => cs[i] * row[j])))); }
        r.shuffle(M);
        if (M.every((row) => row.some((x) => x !== 0)) || level >= 4) break;
      }
      if (!M) M = range(1, m).map((i) => range(1, n).map((j) => (i === j ? 1 : 0)));
      const { R: red, rank } = rref(M);
      return prob(`Find the rank of $${matTex(M)}$.`, N(rank), ["Row-reduce the matrix.", "Count the rows that are not all zeros."], [`Row-reduced: $${matTex(red)}$.`, `Non-zero rows: ${rank}, so the rank is $${rank}$.`], { M });
    },
  },

  "x.linIndependence": {
    lesson: L(
      T`Vectors are **linearly independent** if none of them can be written as a combination of the others; equivalently, the only way to get $c_1\vec{v}_1 + \cdots + c_k\vec{v}_k = \vec{0}$ is with every $c_i = 0$.`,
      T`For $n$ vectors in $\mathbb{R}^n$, put them as columns of a square matrix: they are independent exactly when the **determinant is not zero**.`,
      `Two vectors are dependent exactly when one is a multiple of the other (they are parallel).`,
    ),
    gen(r, level) {
      const n = level <= 2 ? 2 : 3, R = level <= 3 ? 5 : 8;
      const dep = r.chance();
      let vs;
      for (let t = 0; t < 100; t++) {
        vs = range(1, n).map(() => range(1, n).map(() => r.int(-R, R)));
        if (dep) {
          if (n === 2) { const k = r.nz(-3, 3); vs[1] = vs[0].map((x) => k * x); }
          else { const a = r.nz(-2, 2), b = r.nz(-2, 2); vs[2] = vs[0].map((x, i) => a * x + b * vs[1][i]); }
        }
        const d = n === 2 ? det2(vs) : det3(vs);
        if (vs.every((v) => v.some((x) => x !== 0)) && (dep ? d === 0 : d !== 0)) break;
      }
      const d = n === 2 ? det2(vs) : det3(vs);
      const IND = "Linearly independent: the determinant is not 0", DEP = "Linearly dependent: the determinant is 0";
      const ch = mc(r, d !== 0 ? IND : DEP, [d !== 0 ? DEP : IND, "It cannot be decided without more vectors"]);
      return prob(`Are the vectors ${vs.map((v) => `$${vecTex(v)}$`).join(", ")} linearly independent?`, ch.a,
        ["Make a square matrix with these vectors as its rows (or columns).", "Find its determinant."],
        [`$\\det ${matTex(vs)} = ${d}$.`, d !== 0 ? "Non-zero, so the vectors are independent." : "Zero, so the vectors are dependent" + (dep && n === 3 ? " (the third is a combination of the first two)." : ".")], { vs }, { choices: ch.choices });
    },
  },
};

add(LINALG, [
  { id: "la-vector-operations", name: "Adding and scaling vectors", grade: "college", subject: "linalg", topic: "Vectors", std: "HSN.VM.B.4", gen: "x.vectorOps", keywords: ["vector addition", "scalar multiple", "linear combination"] },
  { id: "la-dot-product", name: "Dot product and angles", grade: "college", subject: "linalg", topic: "Vectors", gen: "x.dotProduct", keywords: ["dot product", "orthogonal", "angle between vectors"] },
  { id: "la-cross-product", name: "Cross product", grade: "college", subject: "linalg", topic: "Vectors", gen: "x.crossProduct", keywords: ["cross product", "perpendicular", "parallelogram area"] },
  { id: "la-vector-norm", name: "Vector length and unit vectors", grade: "college", subject: "linalg", topic: "Vectors", std: "HSN.VM.A.3", gen: "x.vectorNorm", keywords: ["magnitude", "norm", "unit vector"] },
  { id: "la-matrix-basics", name: "Matrix addition, scaling and transpose", grade: "college", subject: "linalg", topic: "Matrices", std: "HSN.VM.C.8", gen: "x.matrixBasic", keywords: ["matrix addition", "scalar", "transpose"] },
  { id: "la-matrix-multiplication", name: "Matrix multiplication", grade: "college", subject: "linalg", topic: "Matrices", std: "HSN.VM.C.8", gen: "x.matrixMult", keywords: ["matrix product", "row times column"] },
  { id: "la-determinants", name: "Determinants (2×2 and 3×3)", grade: "college", subject: "linalg", topic: "Matrices", std: "HSN.VM.C.10", gen: "x.determinant", keywords: ["determinant", "cofactor expansion", "minor"] },
  { id: "la-inverse-2x2", name: "Inverse of a 2×2 matrix", grade: "college", subject: "linalg", topic: "Matrices", std: "HSN.VM.C.10", gen: "x.inverse2", keywords: ["inverse matrix", "identity", "adjugate"] },
  { id: "la-linear-systems", name: "Solving systems by elimination", grade: "college", subject: "linalg", topic: "Linear systems", std: "HSA.REI.C.9", gen: "x.linSystem", keywords: ["gaussian elimination", "augmented matrix", "row reduction"] },
  { id: "la-eigenvalues", name: "Eigenvalues of 2×2 matrices", grade: "college", subject: "linalg", topic: "Eigenvalues", gen: "x.eigen2", keywords: ["eigenvalue", "characteristic polynomial", "trace"] },
  { id: "la-rank", name: "Rank of a matrix", grade: "college", subject: "linalg", topic: "Linear systems", gen: "x.rank", keywords: ["rank", "row echelon", "pivots"] },
  { id: "la-linear-independence", name: "Linear independence", grade: "college", subject: "linalg", topic: "Vector spaces", gen: "x.linIndependence", keywords: ["linearly independent", "dependent", "span"] },
]);

/* =============================================================================
   NUMBER THEORY  (subject "numtheory")
============================================================================= */

const factTex = (n) => { const pf = primeFactors(n), c = {}; pf.forEach((p) => (c[p] = (c[p] || 0) + 1)); return Object.entries(c).map(([p, e]) => (e > 1 ? `${p}^{${e}}` : p)).join(T` \times `); };
const factPairs = (n) => { const c = {}; primeFactors(n).forEach((p) => (c[p] = (c[p] || 0) + 1)); return Object.entries(c).map(([p, e]) => [Number(p), e]); };
const modp = (a, n) => ((a % n) + n) % n;
function powmod(a, k, n) { let res = 1n, b = BigInt(modp(a, n)), e = BigInt(k); const N = BigInt(n); while (e > 0n) { if (e & 1n) res = (res * b) % N; b = (b * b) % N; e >>= 1n; } return Number(res); }
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const NUMTHEORY = {
  "x.primeFact": {
    lesson: L(
      `A **prime** number has exactly two factors, 1 and itself (2, 3, 5, 7, 11, ...). Every whole number greater than 1 can be written as a product of primes in exactly one way (apart from order). This is its **prime factorisation**.`,
      T`Method: keep dividing by the smallest prime that works. $84 \div 2 = 42$, $42 \div 2 = 21$, $21 \div 3 = 7$, and 7 is prime, so $84 = 2 \times 2 \times 3 \times 7 = 2^2 \times 3 \times 7$.`,
      T`You only need to test primes up to $\sqrt{n}$: if none divide it, $n$ itself is prime.`,
    ),
    gen(r, level) {
      const [lo, hi] = [[4, 50], [20, 100], [100, 400], [300, 1500], [1000, 10000]][level - 1];
      let n;
      for (let t = 0; t < 200; t++) { n = r.int(lo, hi); const pf = primeFactors(n); if (pf.length >= Math.min(2 + Math.floor(level / 2), 4) && (level < 4 || pf[pf.length - 1] > 5 || t > 100)) break; }
      if (isPrime(n)) n = lo % 2 ? lo + 1 : lo;
      const pf = primeFactors(n);
      const steps = []; let m = n;
      for (const p of pf) { steps.push(`$${m} \\div ${p} = ${m / p}$`); m /= p; }
      const pfA = pf.join(T` \times `), pfB = factTex(n);
      steps.push(pfA === pfB ? `So $${n} = ${pfA}$.` : `So $${n} = ${pfA} = ${pfB}$.`);
      return prob(`Write the prime factorisation of $${n}$. List the prime factors from least to greatest, repeating any that appear more than once (for example 12 → 2, 2, 3).`, { ...LIST(pf), display: `$${factTex(n)}$` },
        ["Start dividing by 2 as long as you can, then 3, then 5, ...", "Stop when what is left is prime."], steps, { n }, { prompt: "Primes:" });
    },
  },

  "x.gcdEuclid": {
    lesson: (p = {}) => L(
      T`The **greatest common factor** (GCF, or GCD) of two numbers is the largest number that divides both. For small numbers, list the factors of each and pick the biggest shared one, or multiply the shared primes in their factorisations.`,
      p.big ? T`For large numbers use the **Euclidean algorithm**: $\gcd(a, b) = \gcd(b, a \bmod b)$. Divide, keep the remainder, and repeat with the divisor and the remainder. The last non-zero remainder is the GCD.` : `Example: $18 = 2 \\times 3^2$ and $24 = 2^3 \\times 3$ share $2 \\times 3$, so the GCF is 6.`,
      `The GCF is useful for simplifying fractions and for splitting things into the largest equal groups.`,
    ),
    gen(r, level, { big = false } = {}) {
      if (!big) {
        const g = r.int(2, [6, 10, 15, 20, 12][level - 1]);
        let a, b, c = 0;
        do { a = r.int(1, [5, 6, 7, 8, 9][level - 1]); b = r.int(1, [5, 6, 7, 8, 9][level - 1]); } while (a === b || gcd(a, b) !== 1);
        let nums = [a * g, b * g];
        if (level === 5) { do { c = r.int(2, 9); } while (gcd(gcd(a, b), c) !== 1 || c === a || c === b); nums.push(c * g); }
        const G = nums.reduce(gcd);
        const ctx = level === 3 ? `A florist has ${nums[0]} roses and ${nums[1]} tulips and wants identical bouquets using every flower, with as many bouquets as possible. How many bouquets can she make?` : `Find the greatest common factor of ${nums.map((x) => "$" + x + "$").join(level === 5 ? ", " : " and ").replace(/, ([^,]*)$/, " and $1")}.`;
        return prob(ctx, N(G), ["Write each number as a product of primes.", "Multiply the primes they all share (using the smaller power)."],
          [...nums.map((x) => `$${x} = ${factTex(x)}$`), `Shared part: $${G === 1 ? "1" : factTex(G)} = ${G}$.`], { nums, big });
      }
      const g = r.int(2, [15, 30, 60, 120, 250][level - 1]);
      let a, b; do { a = r.int(3, [15, 30, 60, 120, 200][level - 1]); b = r.int(2, a - 1); } while (gcd(a, b) !== 1);
      const A = a * g, B = b * g;
      const steps = []; let x = A, y = B;
      while (y) { steps.push(`$${x} = ${Math.floor(x / y)} \\times ${y} + ${x % y}$`); [x, y] = [y, x % y]; }
      steps.push(`The last non-zero remainder is $${x}$, so $\\gcd(${A}, ${B}) = ${x}$.`);
      return prob(`Use the Euclidean algorithm to find $\\gcd(${A}, ${B})$.`, N(x), [`Divide ${A} by ${B} and find the remainder.`, "Replace the pair with (divisor, remainder) and repeat until the remainder is 0."], steps, { nums: [A, B], big });
    },
  },

  "x.lcm": {
    lesson: L(
      `The **least common multiple** (LCM) is the smallest positive number that is a multiple of each given number.`,
      T`Methods: list multiples of the larger number until one is divisible by the other; or take every prime in either factorisation with its **highest** power; or use $\text{lcm}(a, b) = \frac{a \times b}{\gcd(a, b)}$.`,
      `LCM answers "when do repeating events line up again?" questions and gives the lowest common denominator for adding fractions.`,
    ),
    gen(r, level) {
      const hi = [12, 20, 30, 60, 30][level - 1];
      let nums;
      do { nums = [r.int(2, hi), r.int(2, hi)]; if (level === 5) nums.push(r.int(2, hi)); } while (new Set(nums).size < nums.length || nums.some((x) => nums.some((y) => y !== x && y % x === 0) && level >= 4));
      const Lc = nums.reduce(lcm);
      const q = level === 3 ? `One bus leaves the station every ${nums[0]} minutes and another every ${nums[1]} minutes. They both leave at 9:00. After how many minutes do they next leave together?` : `Find the least common multiple of ${nums.map((x) => "$" + x + "$").join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
      return prob(q, N(Lc), ["Factor each number into primes.", "Take each prime with its highest power and multiply."],
        [...nums.map((x) => `$${x} = ${factTex(x)}$`), `LCM $= ${factTex(Lc)} = ${Lc}$.`], { nums }, level === 3 ? { unit: "minutes" } : {});
    },
  },

  "x.divisibility": {
    lesson: L(
      `Divisibility rules let you test factors without dividing:`,
      `**2**: last digit even. **3**: digit sum divisible by 3. **4**: last two digits form a multiple of 4. **5**: ends in 0 or 5. **6**: divisible by both 2 and 3. **8**: last three digits form a multiple of 8. **9**: digit sum divisible by 9. **10**: ends in 0. **11**: the alternating sum of digits (first − second + third − ...) is a multiple of 11 (including 0).`,
      `For a number like 12 or 15, test its coprime parts: divisible by 12 means divisible by both 3 and 4.`,
    ),
    gen(r, level) {
      const k = r.pick([[2, 5, 10], [3, 4, 9], [6, 8, 9], [11, 8, 12], [12, 15, 11, 18]][level - 1]);
      const [lo, hi] = [[20, 200], [100, 1000], [100, 5000], [1000, 50000], [10000, 999999]][level - 1];
      const right = k * r.int(Math.ceil(lo / k), Math.floor(hi / k));
      const wrongs = [];
      for (let t = 0; t < 200 && wrongs.length < 3; t++) { const w = right + r.nz(-30, 30) * (r.chance() ? 1 : r.int(1, 9)); if (w > 0 && w % k !== 0 && !wrongs.includes(w)) wrongs.push(w); }
      for (let w = right + 1; wrongs.length < 3; w++) if (w % k !== 0 && !wrongs.includes(w)) wrongs.push(w);
      const ch = mc(r, `$${right}$`, wrongs.map((w) => `$${w}$`));
      const ds = String(right).split("").map(Number);
      const why = k % 3 === 0 || k === 9 ? `digit sum $${ds.join(" + ")} = ${sum(ds)}$` : k === 11 ? `alternating sum $${ds.map((d, i) => (i ? (i % 2 ? " - " : " + ") : "") + d).join("")} = ${ds.reduce((s, d, i) => s + (i % 2 ? -d : d), 0)}$` : `last digits $${String(right).slice(-3)}$`;
      return prob(`Which of these numbers is divisible by $${k}$?`, ch.a, [`Use the divisibility rule for ${k}${[6, 12, 15, 18].includes(k) ? " (split it into coprime parts)" : ""}.`, "Exactly one option passes."],
        [`$${right} \\div ${k} = ${right / k}$ exactly (check: ${why}).`, "Each other option leaves a remainder."], { k, options: ch.choices.map((c) => Number(c.replace(/\$/g, ""))) }, { choices: ch.choices });
    },
  },

  "x.divisorFn": {
    lesson: (p = {}) => L(
      T`If $n = p_1^{a_1} p_2^{a_2} \cdots p_k^{a_k}$, every divisor picks an exponent from $0$ to $a_i$ for each prime.`,
      p.what === "sum" ? T`So the **sum of the divisors** factorises: $\sigma(n) = (1 + p_1 + \cdots + p_1^{a_1})(1 + p_2 + \cdots + p_2^{a_2})\cdots$, and each bracket equals $\frac{p^{a + 1} - 1}{p - 1}$.` : T`So the **number of divisors** is $d(n) = (a_1 + 1)(a_2 + 1)\cdots(a_k + 1)$. Example: $72 = 2^3 \times 3^2$ has $(3 + 1)(2 + 1) = 12$ divisors.`,
      `For small numbers you can also list divisors in pairs ($1 \\times n$, $2 \\times \\frac{n}{2}$, ...) up to $\\sqrt{n}$, which is a good way to check.`,
    ),
    gen(r, level, { what = "count" } = {}) {
      const [lo, hi] = [[6, 40], [30, 100], [100, 400], [300, 2000], [1000, 20000]][level - 1];
      let n; for (let t = 0; t < 100; t++) { n = r.int(lo, hi); if (primeFactors(n).length >= (level >= 3 ? 3 : 2)) break; }
      const fp = factPairs(n), ds = divisors(n);
      if (what === "sum") {
        const s = sum(ds);
        return prob(`Find the sum of all positive divisors of $${n}$ (including 1 and ${n}).`, N(s), [`Factor: $${n} = ${factTex(n)}$.`, T`Multiply the brackets $(1 + p + \cdots + p^a)$ for each prime.`],
          [`$${n} = ${factTex(n)}$.`, `$\\sigma(${n}) = ${fp.map(([p, e]) => "(" + range(0, e).map((i) => p ** i).join(" + ") + ")").join("")} = ${fp.map(([p, e]) => (p ** (e + 1) - 1) / (p - 1)).join(T` \times `)} = ${s}$.`], { n, what });
      }
      return prob(`How many positive divisors does $${n}$ have?`, N(ds.length), [`Factor: $${n} = ${factTex(n)}$.`, "Add 1 to each exponent and multiply."],
        [`$${n} = ${factTex(n)}$.`, `$d(${n}) = ${fp.map(([, e]) => `(${e} + 1)`).join("")} = ${ds.length}$.`, ...(level <= 2 ? [`(They are $${ds.join(", ")}$.)`] : [])], { n, what });
    },
  },

  "x.modBasic": {
    lesson: L(
      T`$a \bmod n$ is the **remainder** when $a$ is divided by $n$, always a number from $0$ to $n - 1$. For example $23 \bmod 5 = 3$ because $23 = 4 \times 5 + 3$.`,
      `Clocks and calendars are modular: hours repeat every 12 or 24, weekdays every 7. To move forward a large number of days, only the remainder after dividing by 7 matters.`,
      T`For a negative number, add multiples of $n$ until you land in $0$ to $n - 1$: $-8 \bmod 5 = 2$, since $-8 + 10 = 2$.`,
    ),
    gen(r, level) {
      if (level === 3) {
        const d0 = r.int(0, 6), k = r.int(10, 400), d1 = (d0 + k) % 7;
        return prob(`Today is ${DAYS[d0]}. What day of the week will it be in ${k} days?`, TXT(DAYS[d1], DAYS[d1].slice(0, 3)),
          ["The days repeat every 7.", `Find $${k} \\bmod 7$.`], [`$${k} = ${Math.floor(k / 7)} \\times 7 + ${k % 7}$, so move ${k % 7} day${k % 7 === 1 ? "" : "s"} forward.`, `${DAYS[d0]} + ${k % 7} → **${DAYS[d1]}**.`], { mode: "day", d0, k }, { keypad: "text" });
      }
      if (level === 4) {
        const h0 = r.int(0, 23), k = r.int(25, 500), h1 = (h0 + k) % 24;
        return prob(`On a 24-hour clock it is ${String(h0).padStart(2, "0")}:00. What hour will it be ${k} hours from now? (Answer with a number from 0 to 23.)`, N(h1),
          ["Hours repeat every 24.", `Find $(${h0} + ${k}) \\bmod 24$.`], [`$${h0} + ${k} = ${h0 + k}$.`, `$${h0 + k} = ${Math.floor((h0 + k) / 24)} \\times 24 + ${h1}$, so it will be ${String(h1).padStart(2, "0")}:00.`], { mode: "clock", h0, k });
      }
      const n = r.int(2, level === 1 ? 9 : 25);
      const a = level === 5 ? -r.int(n + 1, 200) : r.int(n + 1, level === 1 ? 60 : 500);
      const ans = modp(a, n), qt = Math.floor(a / n);
      return prob(`Find $${a} \\bmod ${n}$.`, N(ans), [a < 0 ? `Add multiples of ${n} until you reach a number from 0 to ${n - 1}.` : `Divide ${a} by ${n}.`, `The answer must be between 0 and ${n - 1}.`],
        [`$${a} = ${qt} \\times ${n} + ${ans}$${a < 0 ? ` (since $${qt} \\times ${n} = ${qt * n}$)` : ""}.`, `So $${a} \\bmod ${n} = ${ans}$.`], { mode: "mod", a, n });
    },
  },

  "x.modOps": {
    lesson: L(
      T`Two numbers are **congruent modulo $n$**, written $a \equiv b \pmod{n}$, if they leave the same remainder when divided by $n$.`,
      T`You can reduce at any point: $(a + b) \bmod n$ and $(a \times b) \bmod n$ can be found by reducing $a$ and $b$ first. This keeps the numbers small.`,
      T`For powers, use **repeated squaring**: find $a^1, a^2, a^4, a^8, \ldots$ mod $n$ by squaring the previous result, then multiply the ones that make up the exponent in binary.`,
    ),
    gen(r, level) {
      const n = r.int(5, [12, 20, 30, 50, 100][level - 1]);
      if (level <= 2) {
        const a = r.int(n + 1, 50 * level * level), b = r.int(n + 1, 50 * level * level), op = level === 1 ? "+" : r.pick(["+", "\\times"]);
        const ans = op === "+" ? modp(a + b, n) : modp(modp(a, n) * modp(b, n), n);
        return prob(`Find $(${a} ${op} ${b}) \\bmod ${n}$.`, N(ans), [`Reduce each number mod ${n} first.`, `Then ${op === "+" ? "add" : "multiply"} and reduce again.`],
          [`$${a} \\equiv ${modp(a, n)}$ and $${b} \\equiv ${modp(b, n)} \\pmod{${n}}$.`, `$${modp(a, n)} ${op} ${modp(b, n)} = ${op === "+" ? modp(a, n) + modp(b, n) : modp(a, n) * modp(b, n)} \\equiv ${ans} \\pmod{${n}}$.`], { mode: op === "+" ? "add" : "mul", a, b, n });
      }
      const a = r.int(2, 20), k = level === 3 ? r.int(3, 8) : level === 4 ? r.int(20, 200) : r.int(100, 1000);
      const ans = powmod(a, k, n);
      const steps = [];
      if (level === 3) { let v = 1; for (let i = 1; i <= k; i++) { v = (v * a) % n; steps.push(`$${a}^{${i}} \\equiv ${v}$`); } steps.push(`So $${a}^{${k}} \\bmod ${n} = ${ans}$.`); }
      else {
        const bits = k.toString(2), sqs = []; let v = modp(a, n);
        for (let i = 0; i < bits.length; i++) { sqs.push([2 ** i, v]); v = (v * v) % n; }
        steps.push(`$${k} = ${[...bits].reverse().map((b, i) => (b === "1" ? 2 ** i : 0)).filter(Boolean).reverse().join(" + ")}$ (binary $${bits}$).`);
        steps.push(`Squares mod ${n}: ${sqs.map(([e, v]) => `$${a}^{${e}} \\equiv ${v}$`).join(", ")}.`);
        steps.push(`Multiply the needed ones and reduce: $${a}^{${k}} \\equiv ${ans} \\pmod{${n}}$.`);
      }
      return prob(`Find $${a}^{${k}} \\bmod ${n}$.`, N(ans), [level === 3 ? "Multiply by the base one step at a time, reducing each time." : "Use repeated squaring.", `Keep every intermediate result below ${n}.`], steps, { mode: "pow", a, k, n });
    },
  },

  "x.modInverse": {
    lesson: L(
      T`The **inverse of $a$ modulo $n$** is the number $x$ (from $1$ to $n - 1$) with $ax \equiv 1 \pmod{n}$. It exists exactly when $\gcd(a, n) = 1$.`,
      T`For small $n$, try $x = 1, 2, 3, \ldots$ until $ax \bmod n = 1$. For larger $n$, run the **extended Euclidean algorithm** to write $1 = ax + ny$; then $x \bmod n$ is the inverse.`,
      `Inverses let you "divide" in modular arithmetic, for example to solve $7x \\equiv 3 \\pmod{20}$.`,
    ),
    gen(r, level) {
      const n = r.int([5, 10, 20, 40, 100][level - 1], [11, 26, 50, 100, 500][level - 1]);
      let a; do { a = r.int(2, n - 1); } while (gcd(a, n) !== 1);
      let [or, rr] = [a, n], [os, s] = [1, 0];
      const rows = [];
      while (rr !== 0) { const q = Math.floor(or / rr); rows.push(`$${or} = ${q} \\times ${rr} + ${or - q * rr}$`); [or, rr] = [rr, or - q * rr]; [os, s] = [s, os - q * s]; }
      const inv = modp(os, n);
      return prob(`Find the inverse of $${a}$ modulo $${n}$ (a number from 1 to ${n - 1}).`, N(inv),
        [T`You need $${a}x \equiv 1 \pmod{${n}}$.`, n <= 26 ? `Try multiples of ${a} until one is 1 more than a multiple of ${n}.` : "Use the extended Euclidean algorithm and work backwards."],
        [...(n > 26 ? [...rows, `Working backwards gives $1 = ${a}(${os}) + ${n}(\\ldots)$.`] : []), `$x = ${inv}$: check $${a} \\times ${inv} = ${a * inv} = ${Math.floor(a * inv / n)} \\times ${n} + 1$.`], { a, n }, { prompt: "$x =$" });
    },
  },

  "x.linCongruence": {
    lesson: L(
      T`To solve $ax \equiv b \pmod{n}$: if $\gcd(a, n) = 1$, multiply both sides by the inverse of $a$; there is exactly one solution from $0$ to $n - 1$.`,
      T`If $d = \gcd(a, n) > 1$, there are solutions only when $d$ divides $b$. Then divide everything by $d$, solve $\frac{a}{d}x \equiv \frac{b}{d} \pmod{\frac{n}{d}}$, and you get $d$ solutions mod $n$, spaced $\frac{n}{d}$ apart.`,
      `Always check a solution by substituting it back in.`,
    ),
    gen(r, level) {
      let n = r.int([5, 7, 10, 12, 20][level - 1], [11, 15, 26, 30, 60][level - 1]);
      let a, x0, d;
      if (level <= 3) { do { a = r.int(2, n - 1); } while (gcd(a, n) !== 1); x0 = r.int(1, n - 1); d = 1; }
      else { d = r.int(2, level === 4 ? 3 : 6); const m = r.int(4, level === 4 ? 8 : 12); n = d * m; let k; do { k = r.int(1, m - 1); } while (gcd(k, m) !== 1); a = d * k; x0 = r.int(0, n - 1); }
      const b = modp(a * x0, n);
      const sols = range(0, n - 1).filter((x) => modp(a * x - b, n) === 0);
      if (d === 1) {
        let inv = 1; while (modp(a * inv, n) !== 1) inv++;
        return prob(`Solve $${a}x \\equiv ${b} \\pmod{${n}}$, giving $x$ from 0 to ${n - 1}.`, N(sols[0]), [`Find the inverse of ${a} mod ${n}.`, "Multiply both sides by it and reduce."],
          [`The inverse of ${a} mod ${n} is ${inv} (since $${a} \\times ${inv} = ${a * inv} \\equiv 1$).`, `$x \\equiv ${inv} \\times ${b} = ${inv * b} \\equiv ${sols[0]} \\pmod{${n}}$.`], { a, b, n }, { prompt: "$x =$" });
      }
      const m = n / d;
      return prob(`Find all solutions of $${a}x \\equiv ${b} \\pmod{${n}}$ with $0 \\le x < ${n}$.`, SET(sols), [`$\\gcd(${a}, ${n}) = ${d}$, which divides ${b}, so there are ${d} solutions.`, `Divide through by ${d} and solve mod ${m}, then add multiples of ${m}.`],
        [`Divide by ${d}: $${a / d}x \\equiv ${b / d} \\pmod{${m}}$, so $x \\equiv ${sols[0]} \\pmod{${m}}$.`, `Solutions mod ${n}: $${sols.join(", ")}$.`], { a, b, n }, { prompt: "$x =$" });
    },
  },

  "x.totient": {
    lesson: L(
      T`**Euler's totient** $\varphi(n)$ counts the numbers from $1$ to $n$ that share no factor with $n$ (other than 1).`,
      T`For a prime $p$: $\varphi(p) = p - 1$. For a prime power: $\varphi(p^k) = p^k - p^{k-1}$. In general, $\varphi(n) = n\prod_{p \mid n}\left(1 - \frac{1}{p}\right)$ over the distinct primes dividing $n$.`,
      T`Example: $\varphi(12) = 12 \cdot \frac{1}{2} \cdot \frac{2}{3} = 4$ (the numbers 1, 5, 7, 11).`,
    ),
    gen(r, level) {
      const primes = range(2, 100).filter(isPrime);
      let n;
      if (level === 1) n = r.pick(primes.slice(0, 20));
      else if (level === 2) { const p = r.pick([2, 3, 5, 7]); n = p ** r.int(2, p === 2 ? 6 : p === 3 ? 4 : 2); }
      else if (level === 3) { const [p, q] = r.sample(primes.slice(0, 10), 2); n = p * q; }
      else { const hi = level === 4 ? 500 : 5000; for (let t = 0; t < 100; t++) { n = r.int(30, hi); if (factPairs(n).length >= 2) break; } }
      const fp = factPairs(n);
      const phi = fp.reduce((acc, [p, e]) => acc * (p ** e - p ** (e - 1)), 1);
      const ps = fp.map(([p]) => p);
      return prob(T`Find $\varphi(${n})$.`, N(phi), [`Factor: $${n} = ${factTex(n)}$.`, T`Use $\varphi(n) = n\prod(1 - \frac{1}{p})$.`],
        [`$${n} = ${factTex(n)}$.`, T`$\varphi(${n}) = ${n}${ps.map((p) => T`\left(1 - \frac{1}{${p}}\right)`).join("")} = ${phi}$.`], { n });
    },
  },

  "x.lastDigit": {
    lesson: L(
      T`The last digit of a product depends only on the last digits of the factors, so the last digit of $a^k$ only depends on the last digit of $a$. In modular language, we want $a^k \bmod 10$.`,
      T`Last digits of powers repeat in short cycles. Powers of 7 end in $7, 9, 3, 1, 7, 9, 3, 1, \ldots$ (cycle length 4). Find where $k$ falls in the cycle using $k \bmod (\text{cycle length})$; a remainder of 0 means the last position in the cycle.`,
      T`For the last **two** digits, work mod 100 in the same way (cycles are longer, so repeated squaring helps).`,
    ),
    gen(r, level) {
      const a = level === 1 ? r.int(2, 9) : level === 2 ? r.int(11, 99) : r.int(12, 999);
      const k = [r.int(5, 30), r.int(20, 100), r.int(100, 1000), r.int(1000, 1000000), r.int(10, 200)][level - 1];
      const mod = level === 5 ? 100 : 10;
      const ans = powmod(a, k, mod);
      const ld = a % 10, cyc = []; let v = ld;
      do { cyc.push(v); v = (v * ld) % 10; } while (!cyc.includes(v) && cyc.length < 10);
      const steps = level === 5
        ? [`We need $${a}^{${k}} \\bmod 100$. Reduce the base: $${a} \\equiv ${a % 100}$.`, `Repeated squaring mod 100 gives $${a}^{${k}} \\equiv ${ans} \\pmod{100}$.`, `The last two digits are $${String(ans).padStart(2, "0")}$.`]
        : [`Only the last digit of the base matters: ${ld}.`, `Powers of ${ld} end in: $${cyc.join(", ")}$${cyc.length > 1 ? ", repeating" : ""}.`, cyc.length > 1 ? `$${k} \\bmod ${cyc.length} = ${k % cyc.length}$, so the last digit is $${ans}$.` : `So the last digit is always $${ans}$.`];
      return prob(level === 5 ? `What number is formed by the last two digits of $${a}^{${k}}$? (For example, ...07 gives 7.)` : `What is the last digit of $${a}^{${k}}$?`, N(ans), ["Only the last digit(s) of the base matter.", level === 5 ? "Work mod 100 using repeated squaring." : "Write out the first few powers' last digits and look for the cycle."], steps, { a, k, mod });
    },
  },

  "x.specialNumbers": {
    lesson: L(
      T`A **perfect square** is $k^2$ for a whole number $k$ (1, 4, 9, 16, ...); a **perfect cube** is $k^3$ (1, 8, 27, 64, ...). In a prime factorisation, every exponent of a square is even and every exponent of a cube is a multiple of 3.`,
      `A **prime** has exactly two factors. To test, try dividing by primes up to its square root.`,
      T`Compare $n$ with the sum of its **proper divisors** (all divisors except $n$ itself): equal means **perfect** (6 = 1 + 2 + 3), less means **deficient**, more means **abundant**.`,
    ),
    gen(r, level) {
      if (level <= 3) {
        const test = level === 1 ? (x) => Number.isInteger(Math.sqrt(x)) && Math.round(Math.sqrt(x)) ** 2 === x : level === 2 ? (x) => Math.round(Math.cbrt(x)) ** 3 === x : isPrime;
        const right = level === 1 ? r.int(11, 40) ** 2 : level === 2 ? r.int(3, 15) ** 3 : r.pick(range(50, 400).filter(isPrime));
        const wrongs = [];
        for (let t = 0; t < 300 && wrongs.length < 3; t++) { const w = level === 3 ? r.int(50, 400) : right + r.nz(-40, 40) * (level === 2 ? 3 : 1); if (w > 1 && !test(w) && !wrongs.includes(w) && (level !== 3 || (w % 2 && w % 5))) wrongs.push(w); }
        const ch = mc(r, `$${right}$`, wrongs.map((w) => `$${w}$`));
        const what = ["a perfect square", "a perfect cube", "prime"][level - 1];
        return prob(`Which of these numbers is ${what}?`, ch.a, [level === 3 ? "Test small prime divisors: 3, 7, 11, 13, ..." : `Estimate the ${level === 1 ? "square" : "cube"} root of each.`, "Exactly one option qualifies."],
          [level === 1 ? `$${right} = ${Math.sqrt(right)}^2$.` : level === 2 ? `$${right} = ${Math.round(Math.cbrt(right))}^3$.` : `$${right}$ has no prime divisor up to $\\sqrt{${right}} \\approx ${fmt(Math.sqrt(right), 1)}$, so it is prime.`, "Each other option fails the test."], { kind: level, options: ch.choices.map((c) => Number(c.replace(/\$/g, ""))) }, { choices: ch.choices });
      }
      const n = level === 4 ? r.pick([6, 28, 496, 8128, r.int(10, 500), r.int(10, 500)]) : r.int(10, 200);
      const ps = sum(divisors(n)) - n;
      const cls = ps === n ? "Perfect" : ps < n ? "Deficient" : "Abundant";
      const ch = mc(r, cls, ["Perfect", "Deficient", "Abundant"]);
      return prob(`Is $${n}$ perfect, deficient or abundant? (Compare it with the sum of its proper divisors.)`, ch.a, [`List the divisors of ${n} except ${n} itself.`, "Add them and compare with " + n + "."],
        [`Proper divisors: $${divisors(n).slice(0, -1).join(", ")}$, sum $${ps}$.`, `$${ps} ${ps === n ? "=" : ps < n ? "<" : ">"} ${n}$, so ${n} is ${cls.toLowerCase()}.`], { kind: "class", n }, { choices: ch.choices });
    },
  },
};

add(NUMTHEORY, [
  { id: "nt-prime-factorization", name: "Prime factorisation", grade: "6", subject: "numtheory", topic: "Primes and factors", std: "6.NS.B.4", gen: "x.primeFact", keywords: ["prime factors", "factor tree", "factorization"] },
  { id: "nt-gcf", name: "Greatest common factor", grade: "6", subject: "numtheory", topic: "Primes and factors", std: "6.NS.B.4", gen: "x.gcdEuclid", params: { big: false }, keywords: ["GCF", "GCD", "highest common factor"] },
  { id: "nt-euclidean-algorithm", name: "Euclidean algorithm", grade: "college", subject: "numtheory", topic: "Primes and factors", gen: "x.gcdEuclid", params: { big: true }, keywords: ["euclid", "gcd", "remainders"] },
  { id: "nt-lcm", name: "Least common multiple", grade: "6", subject: "numtheory", topic: "Primes and factors", std: "6.NS.B.4", gen: "x.lcm", keywords: ["LCM", "lowest common multiple"] },
  { id: "nt-divisibility-rules", name: "Divisibility rules", grade: "6", subject: "numtheory", topic: "Divisibility", gen: "x.divisibility", keywords: ["divisible", "digit sum", "rules"] },
  { id: "nt-number-of-divisors", name: "Number of divisors", grade: "8", subject: "numtheory", topic: "Divisibility", gen: "x.divisorFn", params: { what: "count" }, keywords: ["divisor count", "tau", "factors"] },
  { id: "nt-sum-of-divisors", name: "Sum of divisors", grade: "college", subject: "numtheory", topic: "Divisibility", gen: "x.divisorFn", params: { what: "sum" }, keywords: ["sigma function", "divisor sum"] },
  { id: "nt-remainders-clock", name: "Remainders and clock arithmetic", grade: "7", subject: "numtheory", topic: "Modular arithmetic", gen: "x.modBasic", keywords: ["mod", "remainder", "day of the week", "clock"] },
  { id: "nt-modular-arithmetic", name: "Modular addition, multiplication and powers", grade: "college", subject: "numtheory", topic: "Modular arithmetic", gen: "x.modOps", keywords: ["congruence", "modular exponentiation", "repeated squaring"] },
  { id: "nt-modular-inverse", name: "Modular inverses", grade: "college", subject: "numtheory", topic: "Modular arithmetic", gen: "x.modInverse", keywords: ["inverse mod", "extended euclidean"] },
  { id: "nt-linear-congruences", name: "Linear congruences", grade: "college", subject: "numtheory", topic: "Modular arithmetic", gen: "x.linCongruence", keywords: ["congruence equation", "solve mod"] },
  { id: "nt-euler-totient", name: "Euler's totient function", grade: "college", subject: "numtheory", topic: "Modular arithmetic", gen: "x.totient", keywords: ["phi", "totient", "coprime"] },
  { id: "nt-last-digit", name: "Last digits of large powers", grade: "8", subject: "numtheory", topic: "Modular arithmetic", gen: "x.lastDigit", keywords: ["units digit", "cycles", "powers"] },
  { id: "nt-special-numbers", name: "Squares, cubes, primes and perfect numbers", grade: "8", subject: "numtheory", topic: "Primes and factors", std: "8.EE.A.2", gen: "x.specialNumbers", keywords: ["perfect square", "perfect cube", "prime", "perfect number", "abundant"] },
]);

/* =============================================================================
   FINANCIAL MATHS  (subject "finance")
============================================================================= */

const NAMES = ["Ava", "Kofi", "Lena", "Mateo", "Priya", "Sam", "Yuki", "Omar", "Zara", "Theo"];
const compPeriods = { 1: "annually", 2: "semiannually", 4: "quarterly", 12: "monthly", 365: "daily" };

const FINANCE = {
  "x.simpleInterest": {
    lesson: L(
      T`**Simple interest** is paid only on the original amount (the *principal*): $I = Prt$, where $P$ is the principal, $r$ the yearly rate as a decimal, and $t$ the time in years.`,
      T`Convert first: $4\%$ is $0.04$, and 18 months is $1.5$ years. The total amount at the end is $A = P + I$.`,
      T`Rearranging finds anything else: $r = \frac{I}{Pt}$ and $t = \frac{I}{Pr}$.`,
    ),
    gen(r, level) {
      const who = r.pick(NAMES);
      const P = r.int(2, level >= 4 ? 80 : 40) * (level >= 3 ? 250 : 100), rate = level <= 2 ? r.int(1, 9) : r.pick([1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6]);
      if (level === 2) {
        const m = r.pick([3, 6, 9, 18, 30]), I = P * rate / 100 * m / 12;
        return prob(`${who} deposits ${D(P)} at a simple interest rate of ${rate}% per year. How much interest is earned in ${m} months? Round to the nearest cent.`, CASH(I),
          ["Change months to years by dividing by 12.", T`Then use $I = Prt$.`], [T`$t = \frac{${m}}{12} = ${fmt(m / 12, 4)}$ years.`, `$I = ${P} \\times ${fmt(rate / 100)} \\times ${fmt(m / 12, 4)} \\approx ${D(roundTo(I, 2))}$.`], { mode: "months", P, rate, m });
      }
      const t = r.int(2, level >= 4 ? 10 : 6), I = roundTo(P * rate / 100 * t, 2);
      if (level === 1) return prob(`${who} puts ${D(P)} in an account paying ${rate}% simple interest per year. How much interest is earned after ${t} years?`, CASH(I, 0),
        [T`Use $I = Prt$ with $r = ${fmt(rate / 100)}$.`, `Multiply all three numbers.`], [`$I = ${P} \\times ${fmt(rate / 100)} \\times ${t} = ${fmt(I)}$, so ${D(I)}.`], { mode: "interest", P, rate, t });
      if (level === 3) return prob(`A loan of ${D(P)} charges ${rate}% simple interest per year. What is the total amount owed after ${t} years?`, CASH(P + I, 0),
        [T`First find $I = Prt$.`, "Add the interest to the principal."], [`$I = ${P} \\times ${fmt(rate / 100)} \\times ${t} = ${fmt(I)}$.`, `$A = ${P} + ${fmt(I)} = ${fmt(P + I)}$, so ${D(P + I)}.`], { mode: "total", P, rate, t });
      if (level === 4) return prob(`${who} invested ${D(P)} and earned ${D(I)} in simple interest over ${t} years. What was the yearly interest rate, as a percent?`, N(rate),
        [T`Rearrange $I = Prt$ to $r = \frac{I}{Pt}$.`, "Convert the decimal to a percent at the end."], [T`$r = \frac{${fmt(I)}}{${P} \times ${t}} = ${fmt(rate / 100)}$.`, `That is ${rate}%.`], { mode: "rate", P, I, t }, { unit: "%" });
      return prob(`How many years will it take ${D(P)} to earn ${D(I)} in simple interest at ${rate}% per year?`, N(t),
        [T`Rearrange to $t = \frac{I}{Pr}$.`, `$r = ${fmt(rate / 100)}$.`], [T`$t = \frac{${fmt(I)}}{${P} \times ${fmt(rate / 100)}} = ${t}$ years.`], { mode: "time", P, I, rate }, { unit: "years" });
    },
  },

  "x.compound": {
    lesson: (p = {}) => L(
      T`With **compound interest**, interest is added to the balance and then earns interest itself. Compounded $n$ times a year at yearly rate $r$ for $t$ years: $A = P\left(1 + \frac{r}{n}\right)^{nt}$.`,
      T`Each period the balance is multiplied by $1 + \frac{r}{n}$; there are $nt$ periods. The interest earned is $A - P$.`,
      p.continuous ? T`Compounding more and more often approaches a limit: **continuous compounding**, $A = Pe^{rt}$ (with $e \approx 2.71828$). The time to double is $t = \frac{\ln 2}{r}$, roughly $\frac{70}{\text{rate in \%}}$ years.` : `Do not round in the middle; round only the final answer to the nearest cent.`,
    ),
    gen(r, level, { continuous = false } = {}) {
      const who = r.pick(NAMES);
      const P = r.int(5, 100) * 100, rate = r.pick([1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8]), rr = rate / 100;
      if (continuous) {
        if (level === 5) {
          const t2 = Math.log(2) / rr, ans = roundTo(t2, 1);
          return prob(`Money is invested at ${rate}% per year compounded continuously. How many years does it take to double? Round to the nearest tenth of a year.`, N(ans, 0.1),
            [T`Solve $2P = Pe^{rt}$, so $e^{rt} = 2$.`, T`Take natural logs: $t = \frac{\ln 2}{r}$.`], [T`$t = \frac{\ln 2}{${fmt(rr)}} \approx \frac{0.6931}{${fmt(rr)}} \approx ${fmt(ans)}$ years.`], { mode: "double", rate }, { unit: "years" });
        }
        const t = r.int(level <= 2 ? 2 : 5, level <= 2 ? 10 : 30);
        const A = P * Math.exp(rr * t);
        if (level === 4) {
          const Am = P * (1 + rr / 12) ** (12 * t), diff = A - Am;
          return prob(`${D(P)} is invested for ${t} years at ${rate}% per year. How much more does it earn with continuous compounding than with monthly compounding? Round to the nearest cent.`, CASH(diff),
            ["Find both final amounts without rounding.", "Subtract."], [T`Continuous: $${P}e^{${fmt(rr)} \times ${t}} \approx ${fmt(A, 4)}$.`, T`Monthly: $${P}\left(1 + \frac{${fmt(rr)}}{12}\right)^{${12 * t}} \approx ${fmt(Am, 4)}$.`, `Difference $\\approx ${D(roundTo(diff, 2))}$.`], { mode: "compare", P, rate, t });
        }
        const ask = level === 3 ? "interest" : "amount";
        const val = ask === "interest" ? A - P : A;
        return prob(`${who} invests ${D(P)} at ${rate}% per year compounded continuously. What is the ${ask === "interest" ? "interest earned" : "balance"} after ${t} years? Round to the nearest cent.`, CASH(val),
          [T`Use $A = Pe^{rt}$.`, ask === "interest" ? "Subtract the principal from the final amount." : `Here $rt = ${fmt(rr)} \\times ${t}$.`],
          [T`$A = ${P}e^{${fmt(rr)} \times ${t}} = ${P}e^{${fmt(rr * t)}} \approx ${fmt(A, 4)}$.`, ...(ask === "interest" ? [`Interest $= ${fmt(A, 4)} - ${P} \\approx ${D(roundTo(val, 2))}$.`] : [`About ${D(roundTo(A, 2))}.`])], { mode: ask, P, rate, t, n: "c" });
      }
      const n = level === 1 ? 1 : level === 2 ? r.pick([2, 4]) : level === 3 ? 12 : level === 4 ? r.pick([4, 12]) : r.pick([12, 365]);
      const t = r.int(level === 1 ? 2 : 3, level <= 2 ? 6 : 25);
      const A = P * (1 + rr / n) ** (n * t);
      const ask = level >= 4 ? "interest" : "amount";
      const val = ask === "interest" ? A - P : A;
      return prob(`${who} deposits ${D(P)} in an account paying ${rate}% per year compounded ${compPeriods[n]}. What is the ${ask === "interest" ? "total interest earned" : "balance"} after ${t} years? Round to the nearest cent.`, CASH(val),
        [T`Use $A = P\left(1 + \frac{r}{n}\right)^{nt}$ with $n = ${n}$.`, ask === "interest" ? "Interest is the final amount minus the deposit." : `There are $${n} \\times ${t} = ${n * t}$ compounding periods.`],
        [T`$A = ${P}\left(1 + \frac{${fmt(rr)}}{${n}}\right)^{${n * t}} \approx ${fmt(A, 4)}$.`, ...(ask === "interest" ? [`Interest $= ${fmt(A, 4)} - ${P} \\approx ${D(roundTo(val, 2))}$.`] : [`About ${D(roundTo(A, 2))}.`])], { mode: ask, P, rate, t, n });
    },
  },

  "x.annuity": {
    lesson: L(
      T`Saving a fixed amount $d$ at the end of every period, with interest rate $i$ per period, builds an **annuity**. After $N$ deposits the future value is $FV = d\,\frac{(1 + i)^N - 1}{i}$.`,
      T`For monthly deposits at yearly rate $r$, use $i = \frac{r}{12}$ and $N = 12t$.`,
      T`The interest earned is $FV$ minus the total deposited ($d \times N$). To reach a goal, solve for the deposit: $d = \frac{FV \cdot i}{(1 + i)^N - 1}$.`,
    ),
    gen(r, level) {
      const who = r.pick(NAMES);
      const rate = r.pick([2, 3, 4, 5, 6, 7, 8]), rr = rate / 100;
      const yearly = level === 1;
      const per = yearly ? 1 : 12, i = rr / per, t = r.int(level <= 2 ? 3 : 10, level <= 2 ? 10 : 40), Nn = per * t;
      const fvf = ((1 + i) ** Nn - 1) / i;
      if (level === 5) {
        const goal = r.int(2, 50) * 10000, dep = goal / fvf;
        return prob(`${who} wants ${D(goal)} in ${t} years and will deposit the same amount at the end of each month into an account paying ${rate}% per year compounded monthly. How much should each deposit be? Round to the nearest cent.`, CASH(dep),
          [T`$i = \frac{${fmt(rr)}}{12}$ and $N = ${Nn}$.`, T`$d = \frac{FV \cdot i}{(1 + i)^N - 1}$.`], [T`$(1 + i)^N - 1 \approx ${fmt((1 + i) ** Nn - 1, 6)}$.`, T`$d = \frac{${goal} \times ${fmt(i, 6)}}{${fmt((1 + i) ** Nn - 1, 6)}} \approx ${D(roundTo(dep, 2))}$.`], { mode: "deposit", goal, rate, t });
      }
      const d = yearly ? r.int(5, 40) * 100 : r.int(2, 40) * 25;
      const FV = d * fvf;
      const ask = level === 4 ? "interest" : "fv";
      const val = ask === "interest" ? FV - d * Nn : FV;
      return prob(`${who} deposits ${D(d)} at the end of every ${yearly ? "year" : "month"} into an account paying ${rate}% per year compounded ${yearly ? "annually" : "monthly"}. ${ask === "interest" ? `How much of the balance after ${t} years is interest?` : `What is the balance after ${t} years?`} Round to the nearest cent.`, CASH(val),
        [T`Use $FV = d\frac{(1 + i)^N - 1}{i}$ with $i = ${yearly ? fmt(rr) : T`\frac{${fmt(rr)}}{12}`}$ and $N = ${Nn}$.`, ask === "interest" ? `Subtract the total deposited, $${d} \\times ${Nn}$.` : "Keep full precision until the end."],
        [T`$FV = ${d} \times \frac{(1 + ${fmt(i, 6)})^{${Nn}} - 1}{${fmt(i, 6)}} \approx ${fmt(FV, 4)}$.`, ...(ask === "interest" ? [`Deposits: $${d} \\times ${Nn} = ${d * Nn}$. Interest $\\approx ${fmt(FV, 4)} - ${d * Nn} \\approx ${D(roundTo(val, 2))}$.`] : [`About ${D(roundTo(FV, 2))}.`])], { mode: ask, d, rate, t, per });
    },
  },

  "x.loan": {
    lesson: (p = {}) => L(
      T`A standard (amortised) loan is repaid with equal monthly payments that cover the interest for the month plus some of the balance. With principal $P$, monthly rate $i = \frac{r}{12}$ and $N$ monthly payments: $M = \frac{P\,i}{1 - (1 + i)^{-N}}$.`,
      `Early payments are mostly interest; later ones mostly pay down the balance.`,
      p.what === "interest" ? `The **total interest** is everything you pay minus what you borrowed: $M \\times N - P$. Use the payment rounded to the cent, since that is what is actually paid.` : `Longer loans have smaller payments but cost much more in total interest.`,
    ),
    gen(r, level, { what = "payment" } = {}) {
      const [item, lo, hi, years] = [["a laptop", 8, 30, [1, 2]], ["a used car", 60, 200, [3, 4, 5]], ["a new car", 150, 450, [4, 5, 6]], ["a renovation", 200, 600, [5, 10, 15]], ["a home", 1500, 5000, [15, 20, 30]]][level - 1];
      const P = r.int(lo, hi) * 100, t = r.pick(years), rate = r.pick([3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9]), i = rate / 1200, Nn = 12 * t;
      const M = P * i / (1 - (1 + i) ** -Nn), Mr = roundTo(M, 2);
      const intro = `A loan of ${D(P)} for ${item} is repaid monthly over ${t} year${t > 1 ? "s" : ""} at ${rate}% per year (compounded monthly).`;
      const steps = [T`$i = \frac{${fmt(rate / 100)}}{12} \approx ${fmt(i, 6)}$ and $N = ${Nn}$.`, T`$M = \frac{${P} \times ${fmt(i, 6)}}{1 - (1 + ${fmt(i, 6)})^{-${Nn}}} \approx ${D(Mr)}$.`];
      if (what === "interest") {
        const tot = roundTo(Mr * Nn - P, 2);
        return prob(`${intro} Using the monthly payment rounded to the nearest cent, how much interest is paid in total?`, CASH(tot),
          ["First find the monthly payment and round it to the cent.", `Total paid = payment × ${Nn}; subtract the amount borrowed.`], [...steps, `Total paid: $${Mr.toFixed(2)} \\times ${Nn} = ${fmt(roundTo(Mr * Nn, 2))}$.`, `Interest: $${fmt(roundTo(Mr * Nn, 2))} - ${P} = ${fmt(tot)}$, so ${D(tot)}.`], { P, rate, t, what });
      }
      return prob(`${intro} What is the monthly payment? Round to the nearest cent.`, CASH(M), [T`Use $M = \frac{Pi}{1 - (1 + i)^{-N}}$.`, `Monthly rate $i = ${fmt(rate / 100)} \\div 12$; number of payments $N = ${Nn}$.`], steps, { P, rate, t, what });
    },
  },

  "x.budget": {
    lesson: L(
      T`A **budget** splits income into categories. A common starting guide is 50% needs, 30% wants and 20% savings, but any split works if it adds to 100%.`,
      T`To find a category's amount: $\text{amount} = \text{percent} \times \text{income}$ (with the percent as a decimal). To find what percent an amount is: $\frac{\text{amount}}{\text{income}} \times 100$.`,
      `What is left over is the income minus the total of all the planned categories.`,
    ),
    gen(r, level) {
      const who = r.pick(NAMES);
      const inc = level <= 2 ? r.int(8, 40) * 100 : r.int(16, 120) * 50;
      if (level === 1) { const p = r.pick([10, 20, 25, 50]); const v = inc * p / 100; return prob(`${who} earns ${D(inc)} a month and puts ${p}% into savings. How much is saved each month?`, CASH(v, 0), [`${p}% is $${fmt(p / 100)}$ as a decimal.`, "Multiply by the income."], [`$${fmt(p / 100)} \\times ${inc} = ${fmt(v)}$, so ${D(v)}.`], { mode: "amount", inc, p }); }
      if (level === 2) { const p = r.int(3, 35); const v = inc * p / 100; return prob(`${who}'s monthly income is ${D(inc)}. The budget gives ${p}% to groceries. How much is that?`, CASH(v, 0), [`Change ${p}% to a decimal.`, "Multiply by the income."], [`$${fmt(p / 100)} \\times ${inc} = ${fmt(v)}$, so ${D(v)}.`], { mode: "amount", inc, p }); }
      if (level === 3) { const p = r.int(4, 40) * 2.5 / 2.5 * 1; const v = inc * p / 100; return prob(`${who} earns ${D(inc)} a month and spends ${D(v)} on transport. What percent of income is that?`, N(p), [T`Percent $= \frac{\text{part}}{\text{whole}} \times 100$.`, `Divide ${fmt(v)} by ${inc}.`], [T`$\frac{${fmt(v)}}{${inc}} \times 100 = ${fmt(p)}\%$.`], { mode: "percent", inc, v }, { unit: "%" }); }
      const cats = ["Housing", "Food", "Transport", "Savings", "Fun"];
      let ps; do { ps = [r.int(25, 40), r.int(10, 20), r.int(5, 15), r.int(5, 20)]; } while (sum(ps) >= 95);
      ps.push(100 - sum(ps));
      if (level === 4) {
        const k = r.int(2, 4), used = ps.slice(0, k), left = inc * (100 - sum(used)) / 100;
        return prob(`${who} earns ${D(inc)} a month and plans ${cats.slice(0, k).map((c, i) => `${used[i]}% for ${c.toLowerCase()}`).join(", ")}. How much is left for everything else?`, CASH(left, 0),
          ["Add the planned percents.", "The rest of the 100% is left; find that percent of the income."], [`Planned: $${used.join(" + ")} = ${sum(used)}\\%$, leaving $${100 - sum(used)}\\%$.`, `$${fmt((100 - sum(used)) / 100)} \\times ${inc} = ${fmt(left)}$, so ${D(left)}.`], { mode: "left", inc, used });
      }
      const [i1, i2] = r.sample([0, 1, 2, 3, 4], 2), diff = Math.abs(ps[i1] - ps[i2]) * inc / 100;
      return prob(`The pie chart shows how ${who} splits a monthly income of ${D(inc)}. How much more goes to the larger of ${cats[i1].toLowerCase()} and ${cats[i2].toLowerCase()} than to the smaller?`, CASH(diff, 0),
        ["Find the difference in percent first.", "Then take that percent of the income."], [`${cats[i1]}: ${ps[i1]}%, ${cats[i2]}: ${ps[i2]}%. Difference: ${Math.abs(ps[i1] - ps[i2])}%.`, `$${fmt(Math.abs(ps[i1] - ps[i2]) / 100)} \\times ${inc} = ${fmt(diff)}$, so ${D(diff)}.`], { mode: "pie", inc, ps, i1, i2 },
        { visual: { type: "pie", labels: cats.map((c, i) => `${c} ${ps[i]}%`), values: ps } });
    },
  },

  "x.taxDiscount": {
    lesson: L(
      T`A **discount** of $d\%$ multiplies the price by $1 - \frac{d}{100}$ (25% off means paying 75%). **Sales tax** of $s\%$ multiplies by $1 + \frac{s}{100}$.`,
      `Apply changes one after another, in the order they happen: discount first, then tax on the discounted price.`,
      `Two discounts in a row do *not* add: 20% off then another 10% off is $0.8 \\times 0.9 = 0.72$, i.e. 28% off, not 30%. Round money to the nearest cent at the end.`,
    ),
    gen(r, level) {
      const item = r.pick(["jacket", "pair of headphones", "bike helmet", "board game", "desk lamp", "pair of trainers", "backpack"]);
      const price = level <= 2 ? r.int(8, 120) : roundTo(r.int(1000, 25000) / 100, 2);
      const disc = r.pick([10, 15, 20, 25, 30, 40]), tax = r.pick([4, 5, 6, 6.5, 7, 7.25, 8, 8.5, 9]);
      if (level === 1) { const v = price * (1 - disc / 100); return prob(`A ${item} costs ${D(price)} and is ${disc}% off. What is the sale price?`, CASH(v), [`You pay ${100 - disc}% of the price.`, `Multiply by $${fmt(1 - disc / 100)}$.`], [`$${price} \\times ${fmt(1 - disc / 100)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "disc", price, disc }); }
      if (level === 2) { const v = price * (1 + tax / 100); return prob(`A ${item} costs ${D(price)} before tax. Sales tax is ${tax}%. What is the total cost? Round to the nearest cent.`, CASH(v), [`Tax adds ${tax}% to the price.`, `Multiply by $${fmt(1 + tax / 100)}$.`], [`$${price} \\times ${fmt(1 + tax / 100)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "tax", price, tax }); }
      if (level === 3) { const s = price * (1 - disc / 100), v = s * (1 + tax / 100); return prob(`A ${item} is marked ${D(price)}. It is ${disc}% off, and then ${tax}% sales tax is added. What is the final cost? Round to the nearest cent.`, CASH(v), ["Apply the discount first.", "Then add tax on the sale price."], [`Sale price: $${fmt(price)} \\times ${fmt(1 - disc / 100)} = ${fmt(s, 4)}$.`, `With tax: $${fmt(s, 4)} \\times ${fmt(1 + tax / 100)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "discTax", price, disc, tax }); }
      if (level === 4) {
        const tip = r.pick([15, 18, 20]), v = price * (1 + tax / 100) + price * tip / 100;
        return prob(`A restaurant bill is ${D(price)} before tax. Tax is ${tax}%, and you leave a ${tip}% tip calculated on the pre-tax bill. What do you pay in total? Round to the nearest cent.`, CASH(v), ["Find the tax and the tip separately, both from the pre-tax bill.", "Add them to the bill."],
          [`Tax: $${fmt(price)} \\times ${fmt(tax / 100)} = ${fmt(price * tax / 100, 4)}$.`, `Tip: $${fmt(price)} \\times ${fmt(tip / 100)} = ${fmt(price * tip / 100, 4)}$.`, `Total: $${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "tip", price, tax, tip });
      }
      const d2 = r.pick([5, 10, 15, 20]), s = price * (1 - disc / 100) * (1 - d2 / 100), v = s * (1 + tax / 100);
      return prob(`A ${item} costs ${D(price)}. It is ${disc}% off, and a coupon takes a further ${d2}% off the sale price. Then ${tax}% sales tax is added. What is the final cost? Round to the nearest cent.`, CASH(v), ["Apply each discount in turn (they do not simply add).", "Add tax last."],
        [`After both discounts: $${fmt(price)} \\times ${fmt(1 - disc / 100)} \\times ${fmt(1 - d2 / 100)} = ${fmt(s, 4)}$.`, `With tax: $${fmt(s, 4)} \\times ${fmt(1 + tax / 100)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "twoDisc", price, disc, d2, tax });
    },
  },

  "x.unitPrice": {
    lesson: L(
      T`The **unit price** is the cost of one unit (one ounce, one litre, one item): $\frac{\text{price}}{\text{quantity}}$.`,
      `To compare deals, find each unit price **in the same unit** and pick the smallest. Bigger packages are often, but not always, cheaper per unit.`,
      `Remember 1 pound = 16 ounces and 1 kilogram = 1000 grams when the packages use different units.`,
    ),
    gen(r, level) {
      const prod = r.pick([["cereal", "oz"], ["olive oil", "fl oz"], ["rice", "oz"], ["shampoo", "fl oz"], ["coffee beans", "oz"]]);
      if (level <= 2) {
        const q = r.int(4, 32), up = level === 1 ? r.int(5, 60) / 20 : r.int(10, 300) / 100;
        const price = level === 1 ? roundTo(q * up, 2) : roundTo(q * up + r.int(1, 9) / 100, 2);
        const u = price / q;
        return prob(`A ${q}-${prod[1]} package of ${prod[0]} costs ${D(price)}. What is the price per ${prod[1]}?${level === 2 ? " Round to the nearest cent." : ""}`, CASH(u, level === 2 ? 0.01 : 0),
          ["Divide the price by the quantity.", "The answer is the cost of one unit."], [T`$\frac{${fmt(price)}}{${q}} ${level === 2 ? "\\approx" : "="} ${fmt(roundTo(u, 2))}$, so ${D(roundTo(u, 2))} per ${prod[1]}.`], { mode: "unit", q, price });
      }
      const k = level === 3 ? 2 : 3;
      let opts;
      for (let t = 0; t < 100; t++) {
        opts = range(1, k).map(() => { const q = r.int(4, 48); return { q, price: roundTo(q * r.int(8, 40) / 100, 2) }; });
        if (level === 5) opts = opts.map((o, i) => (i === 0 ? { q: r.int(1, 3), unit: "lb", price: roundTo(r.int(1, 3) * 16 * r.int(8, 40) / 100, 2) } : o));
        const ups = opts.map((o) => o.price / (o.unit === "lb" ? o.q * 16 : o.q)).sort((a, b) => a - b);
        if (ups[1] / ups[0] > 1.03 && new Set(opts.map((o) => o.q + (o.unit || ""))).size === k) break;
      }
      const label = (o) => `${o.q} ${o.unit || prod[1]} for ${D(o.price)}`;
      const ups = opts.map((o) => o.price / (o.unit === "lb" ? o.q * 16 : o.q));
      const best = ups.indexOf(Math.min(...ups));
      const ch = mc(r, label(opts[best]), [...opts.filter((_, i) => i !== best).map(label), ...(k === 2 ? ["They cost the same per unit"] : [])]);
      return prob(`Which package of ${prod[0]} is the better buy?`, ch.a, [`Find the price per ${prod[1]} for each.`, level === 5 ? "Convert pounds to ounces first (1 lb = 16 oz)." : "The lowest unit price is the best buy."],
        [...opts.map((o, i) => `${label(o)}: ${o.unit === "lb" ? `${o.q * 16} ${prod[1]}, ` : ""}about \\$${ups[i].toFixed(3)} per ${prod[1]}.`), `Cheapest per unit: ${label(opts[best])}.`], { opts }, { choices: ch.choices });
    },
  },

  "x.paycheck": {
    lesson: L(
      T`**Gross pay** is what you earn before deductions: hourly rate $\times$ hours. Many jobs pay **overtime** at $1.5\times$ the normal rate for hours over 40 in a week.`,
      `**Net pay** (take-home pay) is gross pay minus deductions such as income tax, social insurance and health plans. Percentage deductions are taken from the gross pay; flat deductions are simply subtracted.`,
      `A yearly salary paid every two weeks is split into 26 paychecks; paid twice a month, 24.`,
    ),
    gen(r, level) {
      const who = r.pick(NAMES), rate = roundTo(r.int(1200, 3500) / 100 * (level === 1 ? 1 : 1), 2);
      const rateR = level === 1 ? r.int(10, 25) : rate;
      if (level === 1) { const h = r.int(5, 30); return prob(`${who} earns ${D(rateR)} per hour and works ${h} hours. What is the gross pay?`, CASH(rateR * h, 0), ["Multiply the hourly rate by the hours.", "Gross pay is before any deductions."], [`$${rateR} \\times ${h} = ${rateR * h}$, so ${D(rateR * h)}.`], { mode: "gross", rate: rateR, h }); }
      if (level === 2) { const h = r.int(41, 55), g = rate * 40 + rate * 1.5 * (h - 40); return prob(`${who} earns ${D(rate)} per hour, with time-and-a-half for hours over 40. This week ${who} worked ${h} hours. What is the gross pay? Round to the nearest cent.`, CASH(g), ["Split into 40 regular hours and the overtime hours.", `Overtime rate: $1.5 \\times ${fmt(rate)}$.`], [`Regular: $40 \\times ${fmt(rate)} = ${fmt(40 * rate)}$.`, `Overtime: $${h - 40} \\times ${fmt(1.5 * rate, 4)} = ${fmt(rate * 1.5 * (h - 40), 4)}$.`, `Total: ${D(roundTo(g, 2))}.`], { mode: "overtime", rate, h }); }
      if (level === 3) { const h = r.int(20, 40), tx = r.int(8, 25), g = rate * h, nett = g * (1 - tx / 100); return prob(`${who} works ${h} hours at ${D(rate)} per hour. ${tx}% of gross pay is withheld for taxes. What is the net pay? Round to the nearest cent.`, CASH(nett), ["Find the gross pay first.", `Keep ${100 - tx}% of it.`], [`Gross: $${h} \\times ${fmt(rate)} = ${fmt(g, 4)}$.`, `Net: $${fmt(g, 4)} \\times ${fmt(1 - tx / 100)} = ${fmt(nett, 4)}$, so ${D(roundTo(nett, 2))}.`], { mode: "net", rate, h, tx }); }
      if (level === 4) {
        const g = r.int(80, 300) * 10, fed = r.int(8, 15), st = r.int(2, 6), fica = 7.65, ins = r.int(20, 90);
        const nett = g * (1 - (fed + st + fica) / 100) - ins;
        return prob(`${who}'s gross pay for a pay period is ${D(g)}. Deductions: federal tax ${fed}%, state tax ${st}%, social insurance ${fica}% (all of gross pay), and a flat ${D(ins)} health plan. What is the net pay? Round to the nearest cent.`, CASH(nett), ["Add the percentage deductions and apply them to the gross pay.", "Subtract the flat deduction last."],
          [`Percent deductions: $${fed} + ${st} + ${fica} = ${fmt(fed + st + fica)}\\%$, i.e. $${fmt(g * (fed + st + fica) / 100, 4)}$.`, `Net: $${g} - ${fmt(g * (fed + st + fica) / 100, 4)} - ${ins} = ${fmt(nett, 4)}$, so ${D(roundTo(nett, 2))}.`], { mode: "deductions", g, fed, st, fica, ins });
      }
      const sal = r.int(30, 120) * 1000, tx = r.int(15, 30), per = r.pick([26, 24]), nett = sal / per * (1 - tx / 100);
      return prob(`${who} has a yearly salary of ${D(sal)}, paid ${per === 26 ? "every two weeks (26 paychecks)" : "twice a month (24 paychecks)"}. If ${tx}% of each paycheck goes to taxes and deductions, what is the net amount of each paycheck? Round to the nearest cent.`, CASH(nett), [`Divide the salary by ${per}.`, `Keep ${100 - tx}% of each paycheck.`],
        [`Gross per paycheck: $${sal} \\div ${per} = ${fmt(sal / per, 4)}$.`, `Net: $${fmt(sal / per, 4)} \\times ${fmt(1 - tx / 100)} = ${fmt(nett, 4)}$, so ${D(roundTo(nett, 2))}.`], { mode: "salary", sal, tx, per });
    },
  },

  "x.creditCard": {
    lesson: L(
      T`A credit card's **APR** (annual percentage rate) is a yearly rate. The **monthly** interest charge on an unpaid balance is roughly $\text{balance} \times \frac{\text{APR}}{12}$.`,
      `Cards set a **minimum payment**, often a small percent of the balance or a fixed floor amount, whichever is larger. Paying only the minimum keeps most of the balance growing with interest.`,
      `Each month: new balance = old balance + interest − payment (+ any new purchases). Round each month's interest to the cent, as card companies do.`,
    ),
    gen(r, level) {
      const B = roundTo(r.int(30000, 500000) / 100, 2), apr = r.pick([14.99, 17.99, 19.99, 22.99, 24.99, 27.99]);
      const mi = (b) => roundTo(b * apr / 1200, 2);
      if (level === 1) return prob(`A credit card has an APR of ${apr}%. The unpaid balance is ${D(B)}. What is one month's interest charge? Round to the nearest cent.`, CASH(B * apr / 1200), [`Monthly rate: APR ÷ 12.`, "Multiply by the balance."], [T`$${fmt(B)} \times \frac{${fmt(apr / 100)}}{12} \approx ${fmt(B * apr / 1200, 4)}$, so ${D(mi(B))}.`], { mode: "interest", B, apr });
      if (level === 2) {
        const pc = r.pick([2, 3, 4]), floor = r.pick([25, 35, 40]), mp = Math.max(floor, B * pc / 100);
        return prob(`A card's minimum payment is ${pc}% of the balance or ${D(floor)}, whichever is greater. What is the minimum payment on a balance of ${D(B)}? Round to the nearest cent.`, CASH(mp), [`Find ${pc}% of the balance.`, `Compare with ${D(floor)} and take the larger.`], [`$${fmt(pc / 100)} \\times ${fmt(B)} = ${fmt(B * pc / 100, 4)}$.`, `The larger of that and ${floor} is ${D(roundTo(mp, 2))}.`], { mode: "min", B, pc, floor });
      }
      const pay = 25 * r.int(2, Math.max(2, Math.floor(B / 75)));
      if (level <= 4) {
        const months = level === 3 ? 1 : 2;
        let b = B; const steps = [];
        for (let m = 1; m <= months; m++) { const it = mi(b), nb = roundTo(b + it - pay, 2); steps.push(`Month ${m}: interest $${fmt(b)} \\times \\frac{${fmt(apr / 100)}}{12} \\approx ${fmt(it)}$; new balance $${fmt(b)} + ${fmt(it)} - ${pay} = ${fmt(nb)}$.`); b = nb; }
        return prob(`A card with an APR of ${apr}% has a balance of ${D(B)}. Each month, interest is added (rounded to the cent) and then a payment of ${D(pay)} is made. No new purchases are made. What is the balance after ${months} month${months > 1 ? "s" : ""}?`, CASH(b), ["Monthly interest = balance × APR ÷ 12, rounded to the cent.", "Add the interest, subtract the payment, and repeat for each month."], steps, { mode: "balance", B, apr, pay, months });
      }
      const p2 = Math.max(pay, 50);
      const save = mi(B);
      const it = mi(B), extra = r.pick([100, 200, 300].filter((x) => x <= B / 3).concat([50]));
      const diff = roundTo(mi(B - p2) - mi(B - p2 - extra), 2);
      return prob(`A card with an APR of ${apr}% has a balance of ${D(B)}. Next month's interest will be charged on whatever balance remains after this month's payment. How much interest (to the nearest cent) is saved next month by paying ${D(p2 + extra)} instead of ${D(p2)}?`, CASH(diff),
        ["Find next month's interest for each remaining balance.", "Subtract the two interest charges."], [`Paying ${D(p2)} leaves $${fmt(roundTo(B - p2, 2))}$: interest $\\approx ${fmt(mi(B - p2))}$.`, `Paying ${D(p2 + extra)} leaves $${fmt(roundTo(B - p2 - extra, 2))}$: interest $\\approx ${fmt(mi(B - p2 - extra))}$.`, `Saved: ${D(diff)}.`], { mode: "save", B, apr, p2, extra, save, it });
    },
  },

  "x.depreciation": {
    lesson: L(
      T`**Depreciation** is the loss of value over time. With **straight-line** depreciation the value drops by the same amount every year: $\frac{\text{cost} - \text{salvage value}}{\text{useful life}}$.`,
      T`With **percent (declining-balance)** depreciation the value drops by the same *percent* each year: $V = C(1 - r)^t$. The yearly drop in dollars gets smaller as the value falls.`,
      `Total depreciation so far is the original cost minus the current value.`,
    ),
    gen(r, level) {
      const [asset, cLo, cHi] = r.pick([["delivery van", 250, 600], ["laptop", 8, 30], ["tractor", 400, 1500], ["printing press", 200, 900], ["food truck", 300, 1200], ["camera kit", 15, 80]]);
      const C = r.int(cLo, cHi) * 100;
      if (level <= 2) {
        const life = r.int(3, 10), salv = r.int(0, Math.floor(C / 400)) * 100, yr = (C - salv) / life;
        if (level === 1) return prob(`A ${asset} costs ${D(C)}, has a useful life of ${life} years and a salvage value of ${D(salv)}. Using straight-line depreciation, how much does it lose each year? Round to the nearest cent.`, CASH(yr), ["Subtract the salvage value from the cost.", "Divide by the number of years."], [T`$\frac{${C} - ${salv}}{${life}} = ${fmt(yr, 4)}$, so ${D(roundTo(yr, 2))} per year.`], { mode: "slYear", C, salv, life });
        const k = r.int(1, life - 1), v = C - k * yr;
        return prob(`A ${asset} costs ${D(C)}, lasts ${life} years and has a salvage value of ${D(salv)}. Using straight-line depreciation, what is it worth after ${k} year${k > 1 ? "s" : ""}? Round to the nearest cent.`, CASH(v), ["Find the yearly depreciation first.", `Subtract ${k} years of it from the cost.`], [T`Yearly: $\frac{${C} - ${salv}}{${life}} = ${fmt(yr, 4)}$.`, `Value: $${C} - ${k} \\times ${fmt(yr, 4)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "slValue", C, salv, life, k });
      }
      const p = r.pick([10, 12, 15, 18, 20, 25]), k = r.int(2, 8), v = C * (1 - p / 100) ** k;
      if (level === 3) return prob(`A ${asset} bought for ${D(C)} loses ${p}% of its value each year. What is it worth after ${k} years? Round to the nearest cent.`, CASH(v), [T`Use $V = C(1 - r)^t$.`, `Each year keeps ${100 - p}% of the value.`], [`$V = ${C}(${fmt(1 - p / 100)})^{${k}} \\approx ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "pctValue", C, p, k });
      if (level === 4) return prob(`A ${asset} bought for ${D(C)} depreciates by ${p}% per year. What is the total depreciation over the first ${k} years? Round to the nearest cent.`, CASH(C - v), ["Find the value after the given years.", "Subtract it from the purchase price."], [`$V = ${C}(${fmt(1 - p / 100)})^{${k}} \\approx ${fmt(v, 4)}$.`, `Total depreciation: $${C} - ${fmt(v, 4)} \\approx ${D(roundTo(C - v, 2))}$.`], { mode: "pctTotal", C, p, k });
      const frac2 = r.pick([0.5, 0.4, 0.3, 0.25]), target = C * frac2;
      let yrs = 0, val = C; while (val >= target && yrs < 100) { val *= 1 - p / 100; yrs++; }
      return prob(`A ${asset} bought for ${D(C)} loses ${p}% of its value each year. After how many whole years is it first worth less than ${D(target)}?`, N(yrs), [T`Value after $t$ years: $${C}(${fmt(1 - p / 100)})^t$.`, "Try successive years, or solve with logarithms and round up."],
        [T`Need $(${fmt(1 - p / 100)})^t < ${fmt(frac2)}$, so $t > \frac{\ln ${fmt(frac2)}}{\ln ${fmt(1 - p / 100)}} \approx ${fmt(Math.log(frac2) / Math.log(1 - p / 100), 3)}$.`, `The first whole year is ${yrs} (value $\\approx ${fmt(val, 2)}$).`], { mode: "years", C, p, target }, { unit: "years" });
    },
  },

  "x.inflation": {
    lesson: L(
      T`**Inflation** is the general rise in prices. At $i\%$ inflation per year, a price $P$ becomes $P(1 + i)^t$ after $t$ years; it compounds like interest.`,
      T`To express an old price in today's money, multiply by the growth factor; to express a future amount in today's money, divide: $\frac{\text{future amount}}{(1 + i)^t}$.`,
      T`The inflation rate between two years is the percent change in price: $\frac{\text{new} - \text{old}}{\text{old}} \times 100\%$.`,
    ),
    gen(r, level) {
      const [item, pLo, pHi] = r.pick([["a monthly bus pass", 4000, 12000], ["a loaf of bread", 200, 700], ["a cinema ticket", 800, 2000], ["a tank of fuel", 3500, 9000], ["a pair of jeans", 2500, 9000]]);
      const P = roundTo(r.int(pLo, pHi) / 100, 2), i = r.pick([2, 2.5, 3, 3.5, 4, 5, 6]);
      if (level === 1) { const v = P * (1 + i / 100); return prob(`${cap(item)} costs ${D(P)} this year. If prices rise ${i}% over the next year, what will it cost? Round to the nearest cent.`, CASH(v), [`Multiply by $1 + ${fmt(i / 100)}$.`, "Round to the cent at the end."], [`$${fmt(P)} \\times ${fmt(1 + i / 100)} = ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "next", P, i }); }
      const t = r.int(3, 20);
      if (level === 2) { const v = P * (1 + i / 100) ** t; return prob(`${cap(item)} costs ${D(P)} today. With ${i}% inflation every year, what will it cost in ${t} years? Round to the nearest cent.`, CASH(v), [T`Use $P(1 + i)^t$.`, `Here the factor is $${fmt(1 + i / 100)}^{${t}}$.`], [`$${fmt(P)} \\times ${fmt(1 + i / 100)}^{${t}} \\approx ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "future", P, i, t }); }
      if (level === 3) { const v = P / (1 + i / 100) ** t; return prob(`With steady ${i}% yearly inflation, ${item} costs ${D(P)} today. What did it cost ${t} years ago? Round to the nearest cent.`, CASH(v), ["Going back in time, divide by the growth factor.", T`Old price $= \frac{P}{(1 + i)^t}$.`], [T`$\frac{${fmt(P)}}{${fmt(1 + i / 100)}^{${t}}} \approx ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "past", P, i, t }); }
      if (level === 4) { const P2 = roundTo(P * (1 + r.int(5, 120) / 1000), 2), pc = roundTo((P2 - P) / P * 100, 1); return prob(`${cap(item)} cost ${D(P)} last year and costs ${D(P2)} now. What is the percent increase? Round to the nearest tenth of a percent.`, N(pc, 0.1), ["Find the change in price.", "Divide by the old price and multiply by 100."], [T`$\frac{${fmt(P2)} - ${fmt(P)}}{${fmt(P)}} \times 100 \approx ${fmt(pc)}\%$.`], { mode: "rate", P, P2 }, { unit: "%" }); }
      const sal = r.int(30, 90) * 1000, v = sal / (1 + i / 100) ** t;
      return prob(`A salary of ${D(sal)} stays the same for ${t} years while inflation runs at ${i}% per year. What is the salary worth then, in today's money? Round to the nearest cent.`, CASH(v), ["Prices grow by the factor each year, so the same money buys less.", T`Divide by $(1 + i)^t$.`], [T`$\frac{${sal}}{${fmt(1 + i / 100)}^{${t}}} \approx ${fmt(v, 4)}$, so ${D(roundTo(v, 2))}.`], { mode: "real", sal, i, t });
    },
  },

  "x.breakEven": {
    lesson: L(
      T`A business has **fixed costs** (rent, equipment: the same no matter how much it sells) and **variable costs** (materials per item). Revenue is price $\times$ quantity.`,
      T`Profit $= \text{revenue} - \text{costs} = pq - (F + vq) = (p - v)q - F$, where $p - v$ is the profit on each item (the *contribution margin*).`,
      T`The **break-even point** is where profit is zero: $q = \frac{F}{p - v}$. If that is not a whole number, round **up**, because selling a fraction of an item is impossible.`,
    ),
    gen(r, level) {
      const biz = r.pick([["a bakery", "cakes"], ["a T-shirt printer", "shirts"], ["a candle maker", "candles"], ["a phone-case shop", "cases"], ["a soap maker", "bars of soap"]]);
      const v = level <= 2 ? r.int(2, 15) : roundTo(r.int(150, 1500) / 100, 2), mrg = level <= 2 ? r.int(2, 20) : roundTo(r.int(100, 2000) / 100, 2), p = roundTo(v + mrg, 2);
      if (level === 1) return prob(`${cap(biz[0])} sells ${biz[1]} for ${D(p)} each. Each costs ${D(v)} to make. What is the profit on one item?`, CASH(mrg, 0), ["Profit per item is what you charge minus what it costs you.", "Subtract the cost from the price."], [`$${fmt(p)} - ${fmt(v)} = ${fmt(mrg)}$, so ${D(mrg)}.`], { mode: "unit", p, v });
      const F = r.int(5, 100) * 50;
      if (level === 2) { const q = r.int(Math.ceil(F / mrg) + 1, Math.ceil(F / mrg) + 200); const pr = q * mrg - F; return prob(`${cap(biz[0])} has fixed costs of ${D(F)} a month. Each of its ${biz[1]} sells for ${D(p)} and costs ${D(v)} to make. What is the profit if it sells ${q} ${biz[1]} in a month?`, CASH(pr, 0), ["Find the profit per item, times the number sold.", "Subtract the fixed costs."], [`Per item: $${fmt(p)} - ${fmt(v)} = ${fmt(mrg)}$.`, `Profit: $${q} \\times ${fmt(mrg)} - ${F} = ${fmt(pr)}$, so ${D(pr)}.`], { mode: "profit", F, p, v, q }); }
      if (level === 3) {
        const q = r.int(20, 400), F2 = roundTo(q * mrg, 2);
        return prob(`${cap(biz[0])} has fixed costs of ${D(F2)}. Each of its ${biz[1]} sells for ${D(p)} and costs ${D(v)} to make. How many must it sell to break even?`, N(q), [T`Break-even: $q = \frac{F}{p - v}$.`, "The profit per item is the price minus the variable cost."], [`Per item: $${fmt(p)} - ${fmt(v)} = ${fmt(mrg)}$.`, T`$q = \frac{${fmt(F2)}}{${fmt(mrg)}} = ${q}$.`], { mode: "be", F: F2, p, v }, { unit: biz[1] });
      }
      if (level === 4) {
        let q = F / mrg; if (Number.isInteger(roundTo(q, 9))) q += 0; const need = Math.ceil(roundTo(F / mrg, 9));
        return prob(`${cap(biz[0])} has fixed costs of ${D(F)}. Each of its ${biz[1]} sells for ${D(p)} and costs ${D(v)} to make. What is the smallest number it must sell so that it does not make a loss?`, N(need), ["Divide the fixed costs by the profit per item.", "Round up to a whole number of items."], [`Per item: $${fmt(mrg)}$.`, T`$\frac{${F}}{${fmt(mrg)}} \approx ${fmt(F / mrg, 3)}$, so round up to $${need}$.`], { mode: "beUp", F, p, v }, { unit: biz[1] });
      }
      const q = r.int(50, 500), target = r.int(5, 100) * 100, price = (target + F) / q + v;
      return prob(`${cap(biz[0])} has fixed costs of ${D(F)} and a cost of ${D(v)} per item. It expects to sell ${q} ${biz[1]}. What price per item gives a profit of ${D(target)}? Round to the nearest cent.`, CASH(price), [T`Set $(p - v)q - F = \text{target}$.`, T`Solve: $p = \frac{\text{target} + F}{q} + v$.`], [T`$p = \frac{${target} + ${F}}{${q}} + ${fmt(v)} = ${fmt((target + F) / q, 4)} + ${fmt(v)} \approx ${fmt(roundTo(price, 2))}$.`], { mode: "price", F, v, q, target });
    },
  },
};

add(FINANCE, [
  { id: "fin-simple-interest", name: "Simple interest", grade: "7", subject: "finance", topic: "Interest", std: "7.RP.A.3", gen: "x.simpleInterest", keywords: ["I=Prt", "principal", "interest rate"] },
  { id: "fin-compound-interest", name: "Compound interest", grade: "11", subject: "finance", topic: "Interest", std: "HSF.LE.A.2", gen: "x.compound", params: { continuous: false }, keywords: ["compounded monthly", "quarterly", "A=P(1+r/n)^nt"] },
  { id: "fin-continuous-compounding", name: "Continuous compounding", grade: "12", subject: "finance", topic: "Interest", std: "HSF.LE.A.4", gen: "x.compound", params: { continuous: true }, keywords: ["Pe^rt", "doubling time", "continuous"] },
  { id: "fin-annuities", name: "Saving with regular deposits", grade: "12", subject: "finance", topic: "Saving and borrowing", gen: "x.annuity", keywords: ["annuity", "future value", "monthly deposits"] },
  { id: "fin-loan-payments", name: "Loan monthly payments", grade: "college", subject: "finance", topic: "Saving and borrowing", gen: "x.loan", params: { what: "payment" }, keywords: ["amortization", "mortgage", "car loan", "monthly payment"] },
  { id: "fin-loan-interest", name: "Total interest on a loan", grade: "college", subject: "finance", topic: "Saving and borrowing", gen: "x.loan", params: { what: "interest" }, keywords: ["total interest", "cost of borrowing"] },
  { id: "fin-budgeting", name: "Budgeting with percents", grade: "6", subject: "finance", topic: "Personal finance", std: "6.RP.A.3", gen: "x.budget", keywords: ["budget", "income", "50/30/20"] },
  { id: "fin-tax-discount", name: "Sales tax, discounts and tips", grade: "7", subject: "finance", topic: "Personal finance", std: "7.RP.A.3", gen: "x.taxDiscount", keywords: ["sale price", "sales tax", "coupon", "tip"] },
  { id: "fin-unit-price", name: "Unit prices and best buys", grade: "6", subject: "finance", topic: "Personal finance", std: "6.RP.A.3", gen: "x.unitPrice", keywords: ["unit rate", "better buy", "price per ounce"] },
  { id: "fin-paychecks", name: "Gross and net pay", grade: "8", subject: "finance", topic: "Personal finance", gen: "x.paycheck", keywords: ["wages", "overtime", "deductions", "take-home pay"] },
  { id: "fin-credit-cards", name: "Credit card interest and payments", grade: "11", subject: "finance", topic: "Saving and borrowing", gen: "x.creditCard", keywords: ["APR", "minimum payment", "balance"] },
  { id: "fin-depreciation", name: "Depreciation", grade: "9", subject: "finance", topic: "Growth and decay", std: "HSF.LE.A.1", gen: "x.depreciation", keywords: ["straight-line", "declining balance", "value loss"] },
  { id: "fin-inflation", name: "Inflation", grade: "10", subject: "finance", topic: "Growth and decay", gen: "x.inflation", keywords: ["inflation", "purchasing power", "price increase"] },
  { id: "fin-break-even", name: "Profit and break-even", grade: "8", subject: "finance", topic: "Business maths", std: "8.EE.C.7", gen: "x.breakEven", keywords: ["break-even", "fixed costs", "profit", "revenue"] },
]);

/* =============================================================================
   MENTAL MATHS & FLUENCY  (subject "mental", all fact: true)
============================================================================= */

const MENTAL = {
  "x.doubleHalf": {
    lesson: L(
      `**Doubling** means adding a number to itself. Split it into tens and ones, double each part, then put them back together: double 37 = double 30 + double 7 = 60 + 14 = 74.`,
      `**Halving** splits a number into two equal parts. Again split it up: half of 86 = half of 80 + half of 6 = 40 + 3 = 43. For a tricky number, split into easy even parts: half of 74 = half of 60 + half of 14 = 30 + 7 = 37.`,
      `Half of an odd number ends in .5: half of 9 is 4.5.`,
    ),
    gen(r, level) {
      const half = level >= 3 ? r.chance(level === 3 ? 0.7 : 0.5) : false;
      let n;
      if (!half) n = r.int(...[[2, 10], [11, 50], [20, 99], [51, 250], [125, 999]][level - 1]);
      else n = level === 5 ? r.int(101, 999) : 2 * r.int(...[[1, 10], [6, 25], [10, 50], [26, 250], [51, 499]][level - 1]);
      const ans = half ? n / 2 : n * 2;
      const t = Math.floor(n / 10) * 10, o = n % 10;
      const steps = t === 0 || o === 0
        ? [half ? `${n} is even, so half of it is ${fmt(ans)} (check: ${fmt(ans)} + ${fmt(ans)} = ${n}).` : `${n} + ${n} = ${ans}.`]
        : half
        ? [`Split: ${n} = ${t} + ${o}.`, `Half of ${t} is ${fmt(t / 2)}; half of ${o} is ${fmt(o / 2)}.`, `${fmt(t / 2)} + ${fmt(o / 2)} = ${fmt(ans)}.`]
        : [`Split: ${n} = ${t} + ${o}.`, `Double ${t} is ${2 * t}; double ${o} is ${2 * o}.`, `${2 * t} + ${2 * o} = ${ans}.`];
      return prob(half ? `What is half of $${n}$?` : `Double $${n}$.`, N(ans), [half ? "Split the number into easy parts and halve each part." : "Double the tens and the ones separately.", "Add the two results."], steps, { n, half });
    },
  },

  "x.powersOfTen": {
    lesson: L(
      `Multiplying by 10 moves every digit **one place to the left** (each digit becomes worth ten times more); by 100, two places; by 1000, three places. Fill empty places with zeros: $47 \\times 100 = 4700$.`,
      `Dividing by 10, 100 or 1000 moves the digits one, two or three places to the **right**: $3600 \\div 100 = 36$ and $45 \\div 10 = 4.5$.`,
      `With decimals, think of the decimal point as fixed while the digits slide: $0.37 \\times 100 = 37$.`,
    ),
    gen(r, level) {
      const p = level === 1 ? 10 : level === 2 ? r.pick([10, 100]) : r.pick([10, 100, 1000]);
      const div = level >= 4 && r.chance();
      let n;
      if (level <= 3) n = r.int(2, level === 3 ? 999 : 99);
      else if (level === 4) n = div ? r.int(1, 99) * p : r.int(10, 9999);
      else n = div ? r.int(11, 9999) : roundTo(r.int(1, 9999) / 100, 2);
      const ans = roundTo(div ? n / p : n * p, 6);
      const k = Math.log10(p);
      return prob(`$${fmt(n)} ${div ? T`\div` : T`\times`} ${commas(p)} =$ ?`, N(ans), [`${commas(p)} has ${k} zero${k > 1 ? "s" : ""}.`, `Move the digits ${k} place${k > 1 ? "s" : ""} to the ${div ? "right" : "left"}.`],
        [`Shift every digit ${k} place${k > 1 ? "s" : ""} ${div ? "right (smaller)" : "left (bigger)"}: $${fmt(n)} ${div ? "\\div" : "\\times"} ${p} = ${fmt(ans)}$.`], { n, p, div });
    },
  },

  "x.addNearTens": {
    lesson: L(
      `When you add a number close to a multiple of ten, round it up, add, then fix the difference. $47 + 29$: add $30$ instead to get $77$, then take away the extra $1$: $76$.`,
      `The same works for numbers ending in 8 (add 2 too many, then subtract 2) and for near-hundreds: $356 + 98 = 356 + 100 - 2 = 454$.`,
      `This is called **compensation**: you change the problem to an easy one, then compensate for the change.`,
    ),
    gen(r, level) {
      const a = level <= 3 ? r.int(12, 89) : r.int(120, 899);
      let b;
      if (level === 1) b = 9;
      else if (level === 2) b = r.pick([19, 29, 39, 49, 59]);
      else if (level === 3) b = r.int(1, 8) * 10 + r.pick([8, 9]);
      else if (level === 4) b = r.pick([99, 98, 199, 198, 299]);
      else b = r.int(1, 6) * 100 + r.pick([97, 98, 99]);
      const up = Math.ceil(b / 10) * 10 === b + 1 || Math.ceil(b / 10) * 10 === b + 2 ? Math.ceil(b / 10) * 10 : Math.ceil(b / 100) * 100;
      const rnd = level >= 4 ? Math.ceil(b / 100) * 100 : up;
      return prob(`$${a} + ${b} =$ ?`, N(a + b), [`${b} is close to ${rnd}.`, `Add ${rnd}, then subtract ${rnd - b}.`], [`$${a} + ${rnd} = ${a + rnd}$.`, `$${a + rnd} - ${rnd - b} = ${a + b}$.`], { a, b });
    },
  },

  "x.subtractCompensation": {
    lesson: L(
      `Subtracting a number just below a multiple of ten? Subtract the round number instead, then **add back** what you took too much. $63 - 29$: $63 - 30 = 33$, and you took 1 too many, so $33 + 1 = 34$.`,
      `Another trick is to shift both numbers by the same amount, which keeps the difference the same: $63 - 29 = 64 - 30 = 34$.`,
      `Both work for hundreds too: $512 - 198 = 512 - 200 + 2 = 314$.`,
    ),
    gen(r, level) {
      const b = [() => r.pick([9, 19, 29]), () => r.int(2, 8) * 10 + 9, () => r.int(2, 8) * 10 + r.pick([7, 8, 9]), () => r.pick([99, 98, 199, 198]), () => r.int(2, 7) * 100 + r.pick([96, 97, 98, 99])][level - 1]();
      const a = b + r.int(level <= 3 ? 5 : 20, level <= 3 ? 70 : 700);
      const rnd = b >= 96 ? Math.ceil(b / 100) * 100 : Math.ceil(b / 10) * 10;
      return prob(`$${a} - ${b} =$ ?`, N(a - b), [`${b} is ${rnd - b} less than ${rnd}.`, `Subtract ${rnd}, then add ${rnd - b} back.`], [`$${a} - ${rnd} = ${a - rnd}$.`, `$${a - rnd} + ${rnd - b} = ${a - b}$.`], { a, b });
    },
  },

  "x.multTricks": {
    lesson: (p = {}) => L(
      p.by === 9 ? T`**Times 9**: multiply by 10, then subtract the number once. $9 \times 47 = 470 - 47 = 423$.` : p.by === 11 ? T`**Times 11** for a two-digit number: write its digits apart and put their sum in the middle. $11 \times 43$: $4\,(4+3)\,3 = 473$. If the sum is 10 or more, carry the 1 into the first digit: $11 \times 78 = 7\,(15)\,8 = 858$.` : T`**Times 5**: multiply by 10, then halve. $5 \times 46 = 460 \div 2 = 230$. **Times 25**: multiply by 100, then divide by 4 (halve twice). $25 \times 36 = 3600 \div 4 = 900$.`,
      p.by === 11 ? T`For bigger numbers, $11n = 10n + n$: $11 \times 236 = 2360 + 236 = 2596$.` : p.by === 9 ? T`The same idea works for 99: $99 \times 23 = 2300 - 23 = 2277$.` : `These work because $5 = 10 \\div 2$ and $25 = 100 \\div 4$.`,
    ),
    gen(r, level, { by = 5 } = {}) {
      if (by === 11) {
        const n = level <= 2 ? (level === 1 ? r.int(1, 4) * 10 + r.int(0, 9 - 4) : r.int(10, 99)) : level <= 4 ? r.int(10, 99) * (level === 4 ? 1 : 1) : r.int(100, 999);
        let nn = n; if (level === 1) { const t = r.int(1, 8), o = r.int(0, 9 - t); nn = t * 10 + o; }
        if (level === 3 || level === 4) { let t, o; do { t = r.int(1, 9); o = r.int(0, 9); } while ((t + o >= 10) !== (level === 4)); nn = t * 10 + o; }
        const ans = 11 * nn;
        const steps = nn < 100 ? [`Digits ${Math.floor(nn / 10)} and ${nn % 10}; their sum is ${Math.floor(nn / 10) + (nn % 10)}.`, Math.floor(nn / 10) + (nn % 10) >= 10 ? `Carry the 1: the answer is $${ans}$.` : `Put the sum in the middle: $${ans}$.`] : [`$11 \\times ${nn} = ${10 * nn} + ${nn} = ${ans}$.`];
        return prob(`$11 \\times ${nn} =$ ?`, N(ans), [nn < 100 ? "Add the two digits." : "Think 10 times the number, plus the number.", nn < 100 ? "Place the sum between the digits (carry if needed)." : `$${10 * nn} + ${nn}$.`], steps, { n: nn, by });
      }
      if (by === 9) {
        const nn = [r.int(2, 12), r.int(12, 30), r.int(25, 99), r.int(100, 300), r.int(11, 99)][level - 1];
        const m = level === 5 ? 99 : 9;
        return prob(`$${m} \\times ${nn} =$ ?`, N(m * nn), [`Multiply ${nn} by ${m + 1} first.`, `Then subtract ${nn}.`], [`$${m + 1} \\times ${nn} = ${(m + 1) * nn}$.`, `$${(m + 1) * nn} - ${nn} = ${m * nn}$.`], { n: nn, by: m });
      }
      const use25 = level >= 3 && (level === 5 || r.chance());
      const nn = use25 ? r.int(2, level === 3 ? 12 : 48) * (level >= 4 ? 1 : 2) : [r.int(2, 20), r.int(12, 99), r.int(20, 199), r.int(100, 999), r.int(100, 999)][level - 1];
      const m = use25 ? 25 : 5;
      return prob(`$${m} \\times ${nn} =$ ?`, N(m * nn), [use25 ? `Multiply by 100: $${nn * 100}$.` : `Multiply by 10: $${nn * 10}$.`, use25 ? "Divide by 4 (halve, then halve again)." : "Halve it."], [use25 ? `$${nn} \\times 100 = ${nn * 100}$.` : `$${nn} \\times 10 = ${nn * 10}$.`, use25 ? `$${nn * 100} \\div 4 = ${m * nn}$.` : `$${nn * 10} \\div 2 = ${m * nn}$.`], { n: nn, by: m });
    },
  },

  "x.squareFive": {
    lesson: L(
      T`To square a number ending in 5, take the digits before the 5 (call it $n$), multiply $n$ by the next number $n + 1$, and write 25 after it. $65^2$: $6 \times 7 = 42$, so $65^2 = 4225$.`,
      T`Why it works: $(10n + 5)^2 = 100n^2 + 100n + 25 = 100n(n + 1) + 25$.`,
      T`It works for bigger numbers too: $115^2$: $11 \times 12 = 132$, so $13225$.`,
    ),
    gen(r, level) {
      const n = [r.int(1, 3), r.int(1, 6), r.int(4, 9), r.int(10, 14), r.int(15, 25)][level - 1];
      const x = 10 * n + 5;
      return prob(`$${x}^2 =$ ?`, N(x * x), [`The digits before the 5 make ${n}.`, `Work out $${n} \\times ${n + 1}$ and write 25 after it.`], [`$${n} \\times ${n + 1} = ${n * (n + 1)}$.`, `So $${x}^2 = ${x * x}$.`], { x });
    },
  },

  "x.percentBenchmarks": {
    lesson: L(
      T`Benchmark percents are easy fractions: $50\% = \frac{1}{2}$, $25\% = \frac{1}{4}$, $10\% = \frac{1}{10}$, $1\% = \frac{1}{100}$, $75\% = \frac{3}{4}$, $20\% = \frac{1}{5}$.`,
      T`Build others from these: $5\%$ is half of $10\%$; $15\% = 10\% + 5\%$; $30\% = 3 \times 10\%$.`,
      `Example: 15% of 80 → 10% is 8, 5% is 4, so 15% is 12.`,
    ),
    gen(r, level) {
      const p = r.pick([[10, 50], [10, 25, 50], [1, 20, 75, 5], [15, 30, 40, 5, 2], [12.5, 35, 45, 60, 15]][level - 1]);
      const base = { 10: 10, 50: 2, 25: 4, 1: 100, 20: 5, 75: 4, 5: 20, 15: 20, 30: 10, 40: 5, 2: 50, 12.5: 8, 35: 20, 45: 20, 60: 5 }[p];
      const n = base * r.int(1, [10, 20, 30, 50, 60][level - 1]) * (level >= 4 && base < 10 ? 1 : 1);
      const ans = roundTo(n * p / 100, 6);
      const how = { 10: "Divide by 10.", 50: "Halve it.", 25: "Halve, then halve again.", 1: "Divide by 100.", 20: "Find 10% and double it.", 75: "Find 25% and multiply by 3.", 5: "Find 10% and halve it.", 15: "Find 10%, then add half of that (5%).", 30: "Find 10% and multiply by 3.", 40: "Find 10% and multiply by 4.", 2: "Find 1% and double it.", 12.5: "12.5% is 1/8: halve three times.", 35: "Find 10% three times, plus 5%.", 45: "Find 50% and subtract 5%.", 60: "Find 10% and multiply by 6." }[p];
      return prob(`What is $${fmt(p)}\\%$ of $${n}$?`, N(ans), [how, "Check that your answer is sensible compared with 50% and 10%."], [how, `$${fmt(p)}\\%$ of $${n}$ is $${fmt(ans)}$.`], { p, n });
    },
  },

  "x.complements": {
    lesson: (p = {}) => L(
      `Numbers that add up to ${p.to === 1000 ? "1000" : "100"} are **complements**. They are handy for making change and for adding long lists.`,
      p.to === 1000 ? `Quick method for 1000: make each digit up to 9, except the last one, which goes up to 10. For 374: 3→6, 7→2, 4→6, giving 626. Check: 374 + 626 = 1000.` : `Quick method for 100: the tens digits make 9 and the ones digits make 10. For 37: 3→6 and 7→3, giving 63. If the number ends in 0, just make the tens up to 10: 40→60.`,
      `Or count up in jumps: from 37 to 40 is 3, from 40 to 100 is 60, so 63.`,
    ),
    gen(r, level, { to = 100 } = {}) {
      let n;
      if (to === 100) n = level === 1 ? r.int(1, 9) * 10 : level === 2 ? r.int(1, 19) * 5 : level <= 4 ? r.int(11, 89) : r.int(1, 99) + r.pick([0, 0.5]);
      else n = level === 1 ? r.int(1, 9) * 100 : level === 2 ? r.int(1, 19) * 50 : level === 3 ? r.int(1, 99) * 10 : level === 4 ? r.int(101, 989) : r.int(101, 989) + r.pick([0.5, 0.25, 0.75]);
      if (to === 100 && level === 5 && n >= 100) n = 99.5;
      const ans = roundTo(to - n, 6);
      return prob(`$${fmt(n)} + \\blank = ${to}$`, N(ans), [`Count up from ${fmt(n)} to the next ${to === 100 ? "ten" : "hundred"}.`, `Then count on to ${to}.`], [`From ${fmt(n)} up to ${to}: $${to} - ${fmt(n)} = ${fmt(ans)}$.`, `Check: $${fmt(n)} + ${fmt(ans)} = ${to}$.`], { n, to }, { prompt: "Missing number:" });
    },
  },
};

add(MENTAL, [
  { id: "mm-double-half", name: "Doubling and halving", grade: "2", subject: "mental", topic: "Mental strategies", std: "2.OA.B.2", gen: "x.doubleHalf", keywords: ["double", "half", "mental"], fact: true },
  { id: "mm-powers-of-ten", name: "Multiply and divide by 10, 100, 1000", grade: "5", subject: "mental", topic: "Mental strategies", std: "5.NBT.A.2", gen: "x.powersOfTen", keywords: ["times ten", "place value shift"], fact: true },
  { id: "mm-add-near-tens", name: "Adding near tens and hundreds", grade: "2", subject: "mental", topic: "Mental strategies", std: "2.NBT.B.5", gen: "x.addNearTens", keywords: ["compensation", "add 9", "add 99"], fact: true },
  { id: "mm-subtract-compensation", name: "Subtracting by compensation", grade: "3", subject: "mental", topic: "Mental strategies", std: "3.NBT.A.2", gen: "x.subtractCompensation", keywords: ["subtract 9", "constant difference"], fact: true },
  { id: "mm-times-5-25", name: "Multiplying by 5 and 25", grade: "5", subject: "mental", topic: "Multiplication tricks", std: "5.NBT.B.5", gen: "x.multTricks", params: { by: 5 }, keywords: ["times 5", "times 25", "halve"], fact: true },
  { id: "mm-times-9", name: "Multiplying by 9 and 99", grade: "4", subject: "mental", topic: "Multiplication tricks", std: "4.NBT.B.5", gen: "x.multTricks", params: { by: 9 }, keywords: ["times 9", "times 99"], fact: true },
  { id: "mm-times-11", name: "Multiplying by 11", grade: "5", subject: "mental", topic: "Multiplication tricks", std: "5.NBT.B.5", gen: "x.multTricks", params: { by: 11 }, keywords: ["times 11", "digit sum trick"], fact: true },
  { id: "mm-squares-ending-5", name: "Squaring numbers ending in 5", grade: "7", subject: "mental", topic: "Multiplication tricks", gen: "x.squareFive", keywords: ["square", "ends in 5"], fact: true },
  { id: "mm-percent-benchmarks", name: "Benchmark percents", grade: "6", subject: "mental", topic: "Mental strategies", std: "6.RP.A.3", gen: "x.percentBenchmarks", keywords: ["10 percent", "tip", "quick percent"], fact: true },
  { id: "mm-make-100", name: "Complements to 100", grade: "2", subject: "mental", topic: "Mental strategies", std: "2.NBT.B.5", gen: "x.complements", params: { to: 100 }, keywords: ["make 100", "number bonds", "change"], fact: true },
  { id: "mm-make-1000", name: "Complements to 1000", grade: "3", subject: "mental", topic: "Mental strategies", std: "3.NBT.A.2", gen: "x.complements", params: { to: 1000 }, keywords: ["make 1000", "number bonds"], fact: true },
]);

/* =============================================================================
   MEASUREMENT & UNITS  (subject "measurement")
============================================================================= */

const METRIC = {
  length: { base: "m", units: { mm: 0.001, cm: 0.01, m: 1, km: 1000 }, names: { mm: "millimetres", cm: "centimetres", m: "metres", km: "kilometres" } },
  mass: { base: "g", units: { mg: 0.001, g: 1, kg: 1000 }, names: { mg: "milligrams", g: "grams", kg: "kilograms" } },
  volume: { base: "L", units: { mL: 0.001, L: 1, kL: 1000 }, names: { mL: "millilitres", L: "litres", kL: "kilolitres" } },
};
export const CUSTOMARY = {
  in: ["inches", 1, "len"], ft: ["feet", 12, "len"], yd: ["yards", 36, "len"], mi: ["miles", 63360, "len"],
  oz: ["ounces", 1, "wt"], lb: ["pounds", 16, "wt"], ton: ["tons", 32000, "wt"],
  floz: ["fluid ounces", 1, "cap"], cup: ["cups", 8, "cap"], pt: ["pints", 16, "cap"], qt: ["quarts", 32, "cap"], gal: ["gallons", 128, "cap"],
};
const ratio = (a, b) => roundTo(a / b, 10);

const MEASURE = {
  "x.metricConvert": {
    lesson: L(
      `Metric units go up and down in powers of 10, and the prefix tells you the size: **kilo** = 1000, **centi** = $\\frac{1}{100}$, **milli** = $\\frac{1}{1000}$. So 1 km = 1000 m, 1 m = 100 cm, 1 cm = 10 mm, 1 kg = 1000 g, 1 L = 1000 mL.`,
      `Going to a **smaller** unit gives a **bigger** number, so multiply. Going to a **larger** unit gives a smaller number, so divide.`,
      `Multiplying or dividing by 10, 100 or 1000 just moves the digits: 3.5 km = 3500 m; 250 mL = 0.25 L.`,
    ),
    gen(r, level) {
      const kind = r.pick(level === 1 ? ["length"] : ["length", "mass", "volume"]);
      const M = METRIC[kind], us = Object.keys(M.units);
      let from, to;
      do { [from, to] = r.sample(us, 2); } while (level <= 2 && M.units[from] < M.units[to]);
      const f = ratio(M.units[from], M.units[to]);
      const val = level <= 2 ? r.int(1, 30) : level === 3 ? r.int(1, 999) * (f < 1 ? 10 : 1) : level === 4 ? roundTo(r.int(1, 999) / 10, 1) : roundTo(r.int(1, 9999) / 100, 2);
      const ans = roundTo(val * f, 9);
      return prob(`Convert $${fmt(val)}$ ${M.names[from]} to ${M.names[to]}.`, N(ans), [`How many ${M.names[f >= 1 ? to : from]} are in one ${M.names[f >= 1 ? from : to].replace(/s$/, "")}?`, f >= 1 ? "Smaller unit → multiply." : "Larger unit → divide."],
        [`1 ${from} = ${fmt(f)} ${to}.`, `$${fmt(val)} ${f >= 1 ? T`\times ${fmt(f)}` : T`\div ${fmt(1 / f)}`} = ${fmt(ans)}$ ${to}.`], { kind, from, to, val }, { unit: to });
    },
  },

  "x.customaryConvert": {
    lesson: L(
      `US customary units to know: 12 inches (in) = 1 foot (ft); 3 ft = 1 yard (yd); 5280 ft = 1 mile (mi). 16 ounces (oz) = 1 pound (lb); 2000 lb = 1 ton. 8 fluid ounces = 1 cup; 2 cups = 1 pint (pt); 2 pt = 1 quart (qt); 4 qt = 1 gallon (gal).`,
      `Big unit to small unit: multiply. Small unit to big unit: divide.`,
      `For mixed measurements like 5 ft 4 in, convert the big part and add the small part: 5 × 12 + 4 = 64 in. Two-step conversions chain the factors: 1 gal = 4 qt = 8 pt = 16 cups.`,
    ),
    gen(r, level) {
      const sys = r.pick(["len", "wt", "cap"]);
      const us = Object.keys(CUSTOMARY).filter((k) => CUSTOMARY[k][2] === sys && !(level <= 2 && (k === "mi" || k === "ton")));
      let from, to;
      for (let t = 0; t < 50; t++) {
        [from, to] = r.sample(us, 2);
        const f = CUSTOMARY[from][1] / CUSTOMARY[to][1];
        const steps = Math.abs(us.indexOf(from) - us.indexOf(to));
        if (level === 1 && f > 1 && steps === 1) break;
        if (level === 2 && f < 1 && steps === 1) break;
        if (level >= 3 && (steps >= 2 || level === 5) && f > 1 && f <= 5280) break;
        if (level === 4 && f > 1) break;
      }
      if (level === 4 && CUSTOMARY[from][1] < CUSTOMARY[to][1]) [from, to] = [to, from];
      const f = ratio(CUSTOMARY[from][1], CUSTOMARY[to][1]);
      const toAb = to === "cup" ? "cups" : to;
      if (level === 4) {
        const big = r.int(2, 9), small = r.int(1, Math.max(1, Math.round(f) - 1)), ans = roundTo(big * CUSTOMARY[from][1] / CUSTOMARY[to][1] + small, 9);
        return prob(`Convert ${big} ${CUSTOMARY[from][0]} ${small} ${CUSTOMARY[to][0]} to ${CUSTOMARY[to][0]}.`, N(ans), [`1 ${from} = ${fmt(f)} ${to}.`, `Convert the ${CUSTOMARY[from][0]}, then add the ${CUSTOMARY[to][0]}.`], [`$${big} \\times ${fmt(f)} = ${fmt(big * f)}$.`, `$${fmt(big * f)} + ${small} = ${fmt(ans)}$ ${toAb}.`], { from, to, big, small }, { unit: toAb });
      }
      let val;
      if (f >= 1) val = level === 5 ? roundTo(r.int(3, 39) / 2, 1) : r.int(2, 12);
      else val = Math.round(1 / f) * r.int(2, level === 2 ? 12 : 20);
      const ans = roundTo(val * CUSTOMARY[from][1] / CUSTOMARY[to][1], 9);
      return prob(`Convert ${fmt(val)} ${CUSTOMARY[from][0]} to ${CUSTOMARY[to][0]}.`, N(ans), [f >= 1 ? `1 ${from} = ${fmt(f)} ${to}.` : `1 ${to} = ${fmt(1 / f)} ${from}.`, f >= 1 ? "Big unit to small unit: multiply." : "Small unit to big unit: divide."],
        [`$${fmt(val)} ${f >= 1 ? T`\times ${fmt(f)}` : T`\div ${fmt(1 / f)}`} = ${fmt(ans)}$ ${toAb}.`], { from, to, val }, { unit: toAb });
    },
  },

  "x.metricCustomary": {
    lesson: L(
      `Handy conversion factors between the systems: 1 in = 2.54 cm (exact); 1 mi ≈ 1.609 km; 1 kg ≈ 2.205 lb; 1 gal ≈ 3.785 L; 1 L ≈ 1.057 qt; 1 oz ≈ 28.35 g.`,
      `Write the factor as a fraction that cancels the unit you start with: $15 \\text{ gal} \\times \\frac{3.785 \\text{ L}}{1 \\text{ gal}} \\approx 56.8$ L.`,
      `If you are converting the other way, divide by the factor (or flip the fraction).`,
    ),
    gen(r, level) {
      const F = [["in", "cm", 2.54, "inches", "centimetres"], ["mi", "km", 1.609, "miles", "kilometres"], ["kg", "lb", 2.205, "kilograms", "pounds"], ["gal", "L", 3.785, "gallons", "litres"], ["L", "qt", 1.057, "litres", "quarts"], ["oz", "g", 28.35, "ounces", "grams"]];
      const [a, b, k, an, bn] = r.pick(level <= 2 ? F.slice(0, 3) : F);
      const rev = level >= 3 && r.chance();
      const val = level <= 2 ? r.int(2, 30) : level === 3 ? r.int(5, 200) : roundTo(r.int(10, 999) / 10, 1);
      const ans = roundTo(rev ? val / k : val * k, 1);
      return prob(`Use 1 ${a} ≈ ${k} ${b}. Convert ${fmt(val)} ${rev ? bn : an} to ${rev ? an : bn}. Round to the nearest tenth.`, N(ans, 0.1), [rev ? `Going from ${b} to ${a}, divide by ${k}.` : `Multiply by ${k}.`, "Round at the end."],
        [`$${fmt(val)} ${rev ? "\\div" : "\\times"} ${k} \\approx ${fmt(rev ? val / k : val * k, 4)}$, so about $${fmt(ans)}$ ${rev ? a : b}.`], { a, b, k, val, rev }, { unit: rev ? a : b });
    },
  },

  "x.temperature": {
    lesson: L(
      T`Celsius to Fahrenheit: $F = \frac{9}{5}C + 32$. Fahrenheit to Celsius: $C = \frac{5}{9}(F - 32)$.`,
      `Benchmarks: water freezes at 0 °C = 32 °F and boils at 100 °C = 212 °F; body temperature is about 37 °C = 98.6 °F. A change of 5 Celsius degrees equals a change of 9 Fahrenheit degrees.`,
      `Order matters: when going to Celsius, subtract 32 first, then multiply by 5/9.`,
    ),
    gen(r, level) {
      const toF = level <= 2 || (level >= 4 && r.chance());
      let val, ans;
      if (toF) { val = level <= 2 ? r.int(0, 20) * 5 * (level === 2 && r.chance(0.3) ? -1 : 1) : level === 5 ? r.int(-30, 45) : r.int(-8, 12) * 5; ans = val * 9 / 5 + 32; }
      else { val = level <= 4 ? r.int(-4, 46) * 9 / 9 * 1 : r.int(-20, 110); if (level <= 4) val = 32 + 9 * r.int(-6, 10); ans = (val - 32) * 5 / 9; }
      const rounded = !Number.isInteger(roundTo(ans, 9));
      const a = rounded ? roundTo(ans, 1) : roundTo(ans, 9);
      return prob(`Convert ${val} °${toF ? "C" : "F"} to °${toF ? "F" : "C"}.${rounded ? " Round to the nearest tenth." : ""}`, N(a, rounded ? 0.1 : undefined), [toF ? T`Use $F = \frac{9}{5}C + 32$.` : T`Use $C = \frac{5}{9}(F - 32)$.`, toF ? "Multiply by 9/5 first, then add 32." : "Subtract 32 first, then multiply by 5/9."],
        [toF ? T`$\frac{9}{5}(${val}) + 32 = ${fmt(val * 9 / 5)} + 32 = ${fmt(a)}$ °F.` : T`$\frac{5}{9}(${val} - 32) = \frac{5}{9}(${val - 32}) ${rounded ? "\\approx" : "="} ${fmt(a)}$ °C.`], { val, toF }, { unit: toF ? "°F" : "°C" });
    },
  },

  "x.areaVolumeUnits": {
    lesson: L(
      T`Area units are squared, so the conversion factor is squared too: $1 \text{ m} = 100 \text{ cm}$ means $1 \text{ m}^2 = 100 \times 100 = 10\,000 \text{ cm}^2$. Likewise $1 \text{ ft}^2 = 144 \text{ in}^2$ and $1 \text{ yd}^2 = 9 \text{ ft}^2$.`,
      T`Volume units are cubed: $1 \text{ m}^3 = 1\,000\,000 \text{ cm}^3$, $1 \text{ yd}^3 = 27 \text{ ft}^3$.`,
      T`Links between volume and capacity: $1 \text{ cm}^3 = 1 \text{ mL}$, so $1000 \text{ cm}^3 = 1 \text{ L}$, and $1 \text{ m}^3 = 1000 \text{ L}$.`,
    ),
    gen(r, level) {
      const C = [
        ["m^2", "cm^2", 10000, "square metres", "square centimetres", 1],
        ["ft^2", "in^2", 144, "square feet", "square inches", 1],
        ["yd^2", "ft^2", 9, "square yards", "square feet", 1],
        ["cm^2", "mm^2", 100, "square centimetres", "square millimetres", 2],
        ["km^2", "m^2", 1000000, "square kilometres", "square metres", 3],
        ["yd^3", "ft^3", 27, "cubic yards", "cubic feet", 2],
        ["m^3", "cm^3", 1000000, "cubic metres", "cubic centimetres", 3],
        ["L", "cm^3", 1000, "litres", "cubic centimetres", 3],
        ["m^3", "L", 1000, "cubic metres", "litres", 3],
      ].filter((c) => c[5] <= Math.min(level, 3));
      const [a, b, k, an, bn] = r.pick(C);
      const down = level <= 2 ? true : r.chance();
      const val = down ? (level >= 4 ? roundTo(r.int(1, 99) / 10, 1) : r.int(2, 20)) : k * r.int(1, 20) / (level >= 4 ? r.pick([1, 2, 4, 5]) : 1);
      const ans = roundTo(down ? val * k : val / k, 9);
      const tex = (u) => u.replace("^2", "²").replace("^3", "³");
      return prob(`Convert ${commas(val)} ${down ? an : bn} to ${down ? bn : an}.`, N(ans), [`1 ${tex(a)} = ${commas(k)} ${tex(b)}.`, down ? "Larger unit to smaller unit: multiply." : "Smaller unit to larger unit: divide."],
        [`$${fmt(val)} ${down ? "\\times" : "\\div"} ${k} = ${fmt(ans)}$ ${tex(down ? b : a)}.`], { a, b, k, val, down }, { unit: tex(down ? b : a) });
    },
  },

  "x.rateConvert": {
    lesson: L(
      `To convert a rate like km/h to m/s, convert the top and the bottom separately: 1 km = 1000 m and 1 h = 3600 s, so $1 \\text{ km/h} = \\frac{1000}{3600} \\text{ m/s} = \\frac{1}{3.6}$ m/s.`,
      `So: km/h → m/s divide by 3.6; m/s → km/h multiply by 3.6. For miles per hour to feet per second: $1 \\text{ mi/h} = \\frac{5280 \\text{ ft}}{3600 \\text{ s}} = \\frac{22}{15}$ ft/s.`,
      `Sanity check: a sprinter at 10 m/s is going 36 km/h, about the speed of a car in a slow zone.`,
    ),
    gen(r, level) {
      const opts = [
        ["km/h", "m/s", 1 / 3.6, "kilometres per hour", "metres per second", (v) => v / 3.6, 1, "1 km/h = 1000 m per 3600 s, so divide by 3.6.", T`\div 3.6`],
        ["m/s", "km/h", 3.6, "metres per second", "kilometres per hour", (v) => v * 3.6, 1, "1 m/s = 3600 m per hour = 3.6 km/h, so multiply by 3.6.", T`\times 3.6`],
        ["mi/h", "ft/s", 22 / 15, "miles per hour", "feet per second", (v) => v * 22 / 15, 3, "1 mi/h = 5280 ft per 3600 s, so multiply by 5280/3600 = 22/15.", T`\times \frac{22}{15}`],
        ["m/min", "km/h", 0.06, "metres per minute", "kilometres per hour", (v) => v * 0.06, 2, "Multiply by 60 to get metres per hour, then divide by 1000 to get km: a factor of 0.06.", T`\times 0.06`],
        ["L/min", "L/h", 60, "litres per minute", "litres per hour", (v) => v * 60, 2, "There are 60 minutes in an hour, so multiply by 60.", T`\times 60`],
        ["mL/s", "L/h", 3.6, "millilitres per second", "litres per hour", (v) => v * 3.6, 4, "Multiply by 3600 to get mL per hour, then divide by 1000 to get litres: a factor of 3.6.", T`\times 3.6`],
        ["km/h", "m/min", 1000 / 60, "kilometres per hour", "metres per minute", (v) => v * 1000 / 60, 4, "Multiply by 1000 to get metres per hour, then divide by 60 to get per minute.", T`\times \frac{1000}{60}`],
      ].filter((o) => o[6] <= level);
      const [a, b, , an, bn, fn, , why, op] = r.pick(opts);
      let val;
      if (a === "km/h" && b === "m/s") val = level <= 2 ? 18 * r.int(1, 8) : r.int(10, 130);
      else if (a === "mi/h") val = level <= 3 ? 15 * r.int(1, 5) : r.int(10, 80);
      else val = level <= 2 ? r.int(2, 30) * (a === "m/min" ? 50 : 1) : r.int(5, 400);
      const exact = fn(val), isInt = Math.abs(exact * 10 - Math.round(exact * 10)) < 1e-9;
      const ans = roundTo(exact, 1);
      return prob(`Convert ${val} ${an} to ${bn}.${isInt ? "" : " Round to the nearest tenth."}`, N(ans, isInt ? undefined : 0.1), ["Convert the distance (or volume) part and the time part separately.", a === "km/h" && b === "m/s" ? "km/h → m/s: divide by 3.6." : a === "m/s" ? "m/s → km/h: multiply by 3.6." : "Write it as a fraction and multiply by conversion fractions that cancel units."],
        [why, `$${val} ${op} ${isInt ? "=" : "\\approx"} ${fmt(exact, 4)}$ ${b}${isInt ? "" : `, about $${fmt(ans)}$ ${b}`}.`], { a, b, val }, { unit: b });
    },
  },

  "x.dimAnalysis": {
    lesson: L(
      T`**Dimensional analysis** converts units by multiplying by fractions equal to 1, such as $\frac{60 \text{ min}}{1 \text{ h}}$. Arrange each fraction so the unit you want to get rid of appears once on top and once on the bottom, and cancels.`,
      T`Chain as many fractions as you need: $\frac{72 \text{ beats}}{1 \text{ min}} \times \frac{60 \text{ min}}{1 \text{ h}} \times \frac{24 \text{ h}}{1 \text{ day}} = 103\,680$ beats per day.`,
      `Check the units of your final answer before you compute: if they do not come out as asked, a fraction is upside down.`,
    ),
    gen(r, level) {
      const probs = [
        () => { const b = r.int(55, 95); return [`A resting heart beats ${b} times per minute. How many beats is that per day?`, b * 60 * 24, [T`$\frac{${b}\text{ beats}}{1\text{ min}} \times \frac{60\text{ min}}{1\text{ h}} \times \frac{24\text{ h}}{1\text{ day}}$`], "beats", 0, { kind: "heart", b }]; },
        () => { const s = r.int(20, 80); return [`Convert ${s} miles per hour to metres per second (1 mi = 1609.344 m). Round to the nearest tenth.`, s * 1609.344 / 3600, [T`$\frac{${s}\text{ mi}}{1\text{ h}} \times \frac{1609.344\text{ m}}{1\text{ mi}} \times \frac{1\text{ h}}{3600\text{ s}}$`], "m/s", 1, { kind: "mph", s }]; },
        () => { const use = roundTo(r.int(45, 120) / 10, 1), d = r.int(50, 900); return [`A car uses ${use} litres of fuel per 100 km. How many litres does it need for ${d} km? Round to the nearest tenth.`, use * d / 100, [T`$${d}\text{ km} \times \frac{${use}\text{ L}}{100\text{ km}}$`], "L", 1, { kind: "fuel", use, d }]; },
        () => { const g = r.int(2, 30), p = roundTo(r.int(250, 600) / 100, 2), mi = r.int(100, 600), mpg = r.int(20, 45); return [`A car gets ${mpg} miles per gallon and gas costs ${D(p)} per gallon. How much does fuel cost for a ${mi}-mile trip? Round to the nearest cent.`, mi / mpg * p, [T`$${mi}\text{ mi} \times \frac{1\text{ gal}}{${mpg}\text{ mi}} \times \frac{${D(p)}}{1\text{ gal}}$`], "money", 2, { kind: "trip", mi, mpg, p, g }]; },
        () => { const d = r.int(2, 30); return [`A tap drips ${d} millilitres per minute. How many litres is wasted in a 30-day month? Round to the nearest tenth.`, d * 60 * 24 * 30 / 1000, [T`$\frac{${d}\text{ mL}}{1\text{ min}} \times \frac{60\text{ min}}{1\text{ h}} \times \frac{24\text{ h}}{1\text{ day}} \times 30\text{ days} \times \frac{1\text{ L}}{1000\text{ mL}}$`], "L", 1, { kind: "drip", d }]; },
        () => { const c = r.int(2, 12), area = r.int(200, 2000); return [`One litre of paint covers ${c} square metres. A wall measures ${area} square feet (1 m² ≈ 10.764 ft²). How many litres are needed? Round to the nearest tenth.`, area / 10.764 / c, [T`$${area}\text{ ft}^2 \times \frac{1\text{ m}^2}{10.764\text{ ft}^2} \times \frac{1\text{ L}}{${c}\text{ m}^2}$`], "L", 1, { kind: "paint", c, area }]; },
      ];
      const pool = level <= 2 ? probs.slice(0, 3) : level <= 4 ? probs.slice(1, 5) : probs.slice(3);
      const [q, exact, chain, unit, dp, data] = r.pick(pool)();
      const ans = roundTo(exact, dp);
      const a = unit === "money" ? CASH(exact) : N(ans, dp ? 10 ** -dp : undefined);
      return prob(q, a, ["Start with the given quantity and multiply by conversion fractions.", "Arrange each fraction so unwanted units cancel."], [`${chain[0]}.`, `Units cancel, leaving ${unit === "money" ? "dollars" : unit}: ${unit === "money" ? `$\\approx ${fmt(exact, 4)}$, so ${D(roundTo(exact, 2))}` : dp && Math.abs(exact - ans) > 1e-9 ? `$\\approx ${fmt(exact, 4)}$, so about $${ans.toFixed(dp)}$ ${unit}` : `$${fmt(ans)}$ ${unit}`}.`], data, unit === "money" ? {} : { unit });
    },
  },
};

add(MEASURE, [
  { id: "un-metric-conversions", name: "Metric unit conversions", grade: "5", subject: "measurement", topic: "Unit conversions", std: "5.MD.A.1", gen: "x.metricConvert", keywords: ["kilo", "centi", "milli", "metric prefixes"] },
  { id: "un-customary-conversions", name: "Customary unit conversions", grade: "4", subject: "measurement", topic: "Unit conversions", std: "4.MD.A.1", gen: "x.customaryConvert", keywords: ["inches", "feet", "pounds", "gallons", "cups"] },
  { id: "un-metric-customary", name: "Converting between metric and customary", grade: "7", subject: "measurement", topic: "Unit conversions", std: "6.RP.A.3.D", gen: "x.metricCustomary", keywords: ["cm to inches", "miles to km", "kg to lb"] },
  { id: "un-temperature", name: "Celsius and Fahrenheit", grade: "6", subject: "measurement", topic: "Unit conversions", gen: "x.temperature", keywords: ["temperature", "fahrenheit", "celsius"] },
  { id: "un-area-volume-units", name: "Area and volume unit conversions", grade: "7", subject: "measurement", topic: "Unit conversions", std: "7.G.B.6", gen: "x.areaVolumeUnits", keywords: ["square units", "cubic units", "litres"] },
  { id: "un-rate-conversions", name: "Converting rates", grade: "8", subject: "measurement", topic: "Rates", std: "6.RP.A.3.D", gen: "x.rateConvert", keywords: ["km/h to m/s", "speed", "unit rates"] },
  { id: "un-dimensional-analysis", name: "Dimensional analysis", grade: "college", subject: "measurement", topic: "Rates", gen: "x.dimAnalysis", keywords: ["unit fractions", "conversion chain", "factor-label"] },
]);
