// FreeArithmetic: Money & life skills subject. Generator prefix "fl.", skill ids "fl-".
// Pure ES module, no DOM. See engine/contract.js (sections 2-5 and 7).
// Educational content only; examples use made-up people, prices and rates, never personal advice.
import { L, sum, num, mc, nChoices, esc, fmt, roundTo, usd, usdRaw, NAMES, bankGen, classifyGen, orderGen, polishGenerators } from "./util.js";
import { words } from "../../engine/num.js";
import { BANKS, SETS, ORDERS } from "./banks.js";
import { GENERATORS as MORE_GENERATORS, SKILLS as MORE_SKILLS } from "./more.js";

export { BANKS, SETS, ORDERS };

export const SUBJECT = {
  id: "finlit", name: "Money & life skills", categories: [
    { id: "basics", name: "Money basics" }, { id: "earning", name: "Earning & careers" }, { id: "saving", name: "Saving & budgeting" },
    { id: "banking", name: "Banking & payments" }, { id: "credit", name: "Credit & borrowing" }, { id: "investing", name: "Investing concepts" },
    { id: "protect", name: "Insurance, taxes & protection" }, { id: "consumer", name: "Smart shopping & life skills" }],
};

const G = {};
G["fl.mc"] = bankGen(BANKS);
G["fl.classify"] = classifyGen(SETS);
G["fl.order"] = orderGen(ORDERS);

const r2 = (x) => roundTo(x, 2);
const cash = (value) => ({ kind: "money", value: r2(value) });
const nearHalf = (x, dp = 0) => { const k = Math.abs(x) * 10 ** dp; return Math.abs(k - Math.floor(k) - 0.5) < 1e-6; };
const who = (r) => r.pick(NAMES);
const pct = (x) => `${fmt(x)}%`;
// Random money amount between lo and hi dollars in steps of `step` cents.
const amt = (r, lo, hi, step = 1) => r2((r.int(Math.round((lo * 100) / step), Math.round((hi * 100) / step)) * step) / 100);

/* ============================================================ COINS & BILLS */
export const COIN_CENTS = { penny: 1, nickel: 5, dime: 10, quarter: 25 };
export const BILL_DOLLARS = { dollar: 1, five: 5, ten: 10, twenty: 20 };
const COIN_NAMES = Object.keys(COIN_CENTS);
const coinWord = (c, n) => (n === 1 ? c : c === "penny" ? "pennies" : c + "s");
const billWord = (b) => ({ dollar: "\\$1 bill", five: "\\$5 bill", ten: "\\$10 bill", twenty: "\\$20 bill" }[b]);

G["fl.coins"] = {
  lesson: (p = {}) => (p.mode === "bills"
    ? "US paper money comes in **bills**: the \\$1 bill, \\$5 bill, \\$10 bill and \\$20 bill (and bigger ones too).\n\nTo count bills, start with the biggest and count on: a \\$10 bill, then a \\$5 bill makes \\$15, then two \\$1 bills make \\$16, \\$17.\n\nWhen there are coins too, count the dollars first and then add the cents."
    : "US coins have different sizes and values.\n\n**Penny** = 1 cent (1¢), copper coloured. **Nickel** = 5¢, bigger and silver. **Dime** = 10¢, the smallest silver coin. **Quarter** = 25¢, a big silver coin. (100¢ makes one dollar.)\n\nA coin's size does not tell its value: the dime is smaller than the penny but worth more!\n\nTo count coins, start with the coin worth the most and **count on**: quarter 25, dime 35, nickel 40, penny 41."),
  gen(r, level, p = {}) {
    const mode = p.mode || "count";
    if (mode === "name") {
      if (level <= 3) {
        const c = r.pick(COIN_NAMES);
        return mc(r, { q: "What is the name of this coin?", correct: c, wrongs: COIN_NAMES.filter((x) => x !== c), n: L(level, [2, 3, 4]),
          visual: { type: "coins", coins: [c] }, hints: ["Look at the colour and size.", "The copper coin is the penny. The smallest silver coin is the dime."],
          steps: [`This coin is a ${c}. It is worth ${COIN_CENTS[c]}¢.`, `**Answer:** ${c}`], data: { mode, ask: "name", coin: c } });
      }
      if (level === 4) {
        const c = r.pick(COIN_NAMES);
        return mc(r, { q: `[[img:🪙]]\n\nWhich coin is worth **${COIN_CENTS[c]}¢**?`, correct: c, wrongs: COIN_NAMES.filter((x) => x !== c), n: 4,
          hints: ["Penny 1¢, nickel 5¢, dime 10¢, quarter 25¢.", "Which one matches the number?"], steps: [`A ${c} is worth ${COIN_CENTS[c]}¢.`, `**Answer:** ${c}`], data: { mode, ask: "byValue", coin: c } });
      }
      const set = r.sample(COIN_NAMES, 3);
      const best = set.slice().sort((a, b) => COIN_CENTS[b] - COIN_CENTS[a])[0];
      return mc(r, { q: "Which of these coins is worth the **most**?", correct: best, wrongs: set.filter((x) => x !== best), n: 3, visual: { type: "coins", coins: r.shuffle(set.slice()) },
        hints: ["Name each coin first.", "Remember: size doesn't tell value. A dime is small but worth 10¢."], steps: [set.map((c) => `${c} = ${COIN_CENTS[c]}¢`).join(", ") + ".", `**Answer:** ${best}`], data: { mode, ask: "most", set } });
    }
    if (mode === "value") {
      const c = r.pick(COIN_NAMES);
      if (level <= 2) return { q: "How many cents is this coin worth?", a: num(COIN_CENTS[c], { unit: "¢" }), unit: "¢", visual: { type: "coins", coins: [c] },
        hints: ["First name the coin.", `This coin is a ${c}.`], steps: [`A ${c} is worth ${COIN_CENTS[c]}¢.`], data: { mode, ask: "value", coin: c } };
      if (level === 3) return { q: `How many cents is a **${c}** worth?`, a: num(COIN_CENTS[c], { unit: "¢" }), unit: "¢",
        hints: ["Penny, nickel, dime, quarter: 1, 5, 10, 25.", `Think of the ${c}.`], steps: [`A ${c} is worth ${COIN_CENTS[c]}¢.`], data: { mode, ask: "value", coin: c } };
      if (level === 4) {
        const [a, b] = r.sample(COIN_NAMES, 2);
        const more = COIN_CENTS[a] > COIN_CENTS[b] ? a : b;
        return mc(r, { q: `Which is worth more: a **${a}** or a **${b}**?`, correct: more, wrongs: [a === more ? b : a], n: 2,
          hints: ["Think about how many cents each is worth.", `${a}: ${COIN_CENTS[a]}¢. ${b}: ${COIN_CENTS[b]}¢.`], steps: [`${a} = ${COIN_CENTS[a]}¢ and ${b} = ${COIN_CENTS[b]}¢.`, `**Answer:** ${more}`], data: { mode, ask: "more", a, b } });
      }
      const big = r.pick(["nickel", "dime", "quarter"]);
      return { q: `How many **pennies** have the same value as one **${big}**?`, a: num(COIN_CENTS[big]), unit: "pennies",
        hints: ["Each penny is 1¢.", `A ${big} is worth ${COIN_CENTS[big]}¢.`], steps: [`A ${big} is ${COIN_CENTS[big]}¢, so it takes ${COIN_CENTS[big]} pennies.`], data: { mode, ask: "pennies", coin: big } };
    }
    if (mode === "pennies") {
      const n = r.int(Math.max(1, L(level, [1, 2, 4, 6, 9])), L(level, [3, 5, 8, 12, 20]));
      return { q: "How many cents are these pennies worth?", a: num(n, { unit: "¢" }), unit: "¢", visual: { type: "coins", coins: Array(n).fill("penny") },
        hints: ["Each penny is worth 1¢.", "Count the pennies one at a time."], steps: [`There are ${n} pennies. ${n} × 1¢ = ${n}¢.`], data: { mode, coins: Array(n).fill("penny") } };
    }
    if (mode === "bills") {
      const kinds = L(level, [["dollar"], ["dollar", "five"], ["dollar", "five", "ten"], ["dollar", "five", "ten", "twenty"], ["dollar", "five", "ten", "twenty"]]);
      const k = level === 1 ? r.int(2, 9) : L(level, [3, r.int(3, 4), r.int(3, 5), r.int(4, 5), 4]);
      const bills = Array.from({ length: k }, () => r.pick(kinds)).sort((a, b) => BILL_DOLLARS[b] - BILL_DOLLARS[a]);
      const coins = level === 5 ? Array.from({ length: r.int(2, 4) }, () => r.pick(COIN_NAMES)).sort((a, b) => COIN_CENTS[b] - COIN_CENTS[a]) : [];
      const total = sum(bills.map((b) => BILL_DOLLARS[b])) + sum(coins.map((c) => COIN_CENTS[c])) / 100;
      return { q: "How much money is shown?", a: cash(total), keypad: "money", visual: { type: "coins", coins: [...bills, ...coins] },
        hints: ["Start with the bill worth the most and count on.", coins.length ? "Count the dollars, then add the coins as cents." : "\\$1 bills count by ones, \\$5 bills by fives, \\$10 bills by tens."],
        steps: [`Bills: ${bills.map((b) => usd(BILL_DOLLARS[b])).join(" + ")} = ${usd(sum(bills.map((b) => BILL_DOLLARS[b])))}.`, ...(coins.length ? [`Coins: ${coins.map((c) => COIN_CENTS[c] + "¢").join(" + ")} = ${sum(coins.map((c) => COIN_CENTS[c]))}¢.`] : []), `Total: **${usd(total)}**.`],
        data: { mode, bills, coins } };
    }
    if (mode === "make") {
      const k = L(level, [2, 2, 3, 4, 5]);
      const pool = level <= 2 ? ["penny", "nickel", "dime"] : COIN_NAMES;
      const mk = () => Array.from({ length: k }, () => r.pick(pool)).sort((a, b) => COIN_CENTS[b] - COIN_CENTS[a]);
      const val = (s) => sum(s.map((c) => COIN_CENTS[c]));
      const desc = (s) => { const cnt = {}; s.forEach((c) => { cnt[c] = (cnt[c] || 0) + 1; }); return Object.entries(cnt).map(([c, n]) => `${n} ${coinWord(c, n)}`).join(" and ").replace(/ and (?=.* and )/g, ", "); };
      const good = mk(), target = val(good);
      const wrongs = [];
      for (let t = 0; t < 60 && wrongs.length < 5; t++) { const s = mk(); if (val(s) !== target && !wrongs.some((w) => desc(w) === desc(s))) wrongs.push(s); }
      const res = mc(r, { q: `Which group of coins makes **${target}¢**?`, correct: desc(good), wrongs: wrongs.map(desc), n: L(level, [2, 3, 3, 4, 4]),
        hints: ["Find the value of each group by counting on from the biggest coin.", "Quarter 25¢, dime 10¢, nickel 5¢, penny 1¢."],
        steps: [`${desc(good)}: ${good.map((c) => COIN_CENTS[c]).join(" + ")} = ${target}¢.`, `**Answer:** ${desc(good)}`], data: { mode, target, good } });
      res.data.groups = res.choices.map((lab) => [good, ...wrongs].find((s) => desc(s) === lab));
      return res;
    }
    // count
    const set = p.set || COIN_NAMES;
    const k = L(level, [2, 3, 4, 5, 6]);
    const coins = Array.from({ length: k }, () => r.pick(set));
    if (level < 5) coins.sort((a, b) => COIN_CENTS[b] - COIN_CENTS[a]);
    const tot = sum(coins.map((c) => COIN_CENTS[c]));
    const sorted = coins.slice().sort((a, b) => COIN_CENTS[b] - COIN_CENTS[a]);
    let run = 0;
    return { q: "How many cents are these coins worth in all?", a: num(tot, { unit: "¢" }), unit: "¢", visual: { type: "coins", coins },
      hints: ["Name each coin and its value.", "Start with the coin worth the most and count on."],
      steps: [`Count on: ${sorted.map((c) => { run += COIN_CENTS[c]; return `${run}¢`; }).join(", ")}.`, `Total: **${tot}¢**.`], data: { mode, coins } };
  },
};

/* ============================================================ CHANGE */
G["fl.change"] = {
  lesson: "When you pay more than the price, the shop gives back **change**.\n\n**Change = money paid − price.**\n\nA friendly way is to **count up** from the price, like a cashier: price \\$3.65, you pay \\$5. Count up 35¢ to \\$4.00, then \\$1 more to \\$5.00. Your change is \\$1.35.\n\nAlways check your change before you leave the counter.",
  gen(r, level) {
    const name = who(r);
    let price, paid;
    if (level === 1) { price = r.int(1, 9); paid = 10; }
    else if (level === 2) { price = r.int(5, 95) / 100; paid = 1; }
    else if (level === 3) { price = amt(r, 1, 4.95, 5); paid = 5; }
    else if (level === 4) { paid = r.pick([10, 20]); price = amt(r, 2, paid - 0.5); }
    else { const a = amt(r, 1, 8), b = amt(r, 1, 8); price = r2(a + b); paid = price < 10 ? 10 : 20; return {
      q: `${name} buys a book for **${usd(a)}** and a pen for **${usd(b)}** and pays with a **${usd(paid)}** bill. How much change should ${name} get?`, a: cash(paid - price), keypad: "money",
      hints: ["First add the two prices.", `Then subtract the total from ${usd(paid)}.`], steps: [`Total: ${usd(a)} + ${usd(b)} = ${usd(price)}.`, `Change: ${usd(paid)} − ${usd(price)} = **${usd(paid - price)}**.`], data: { prices: [a, b], paid } }; }
    return { q: `${name} buys a snack for **${usd(price)}** and pays with **${usd(paid)}**. How much change should ${name} get?`, a: cash(paid - price), keypad: "money",
      hints: ["Change = money paid − price.", "Try counting up from the price to the amount paid."], steps: [`${usd(paid)} − ${usd(price)} = **${usd(paid - price)}**.`], data: { prices: [price], paid } };
  },
};

/* ============================================================ EARNING */
const CHORES = [["walk the dog", 2], ["wash the car", 5], ["rake leaves", 4], ["water the plants", 1], ["fold laundry", 2], ["wash dishes", 3], ["weed the garden", 4], ["tidy the garage", 6]];
G["fl.earn"] = {
  lesson: (p = {}) => (p.mode === "hourly"
    ? "Many jobs pay a **wage**: a set amount for each hour worked.\n\n**Pay = hourly rate × hours worked.** At \\$12 an hour for 6 hours, you earn $12 \\times 6 = 72$, so \\$72.\n\nWith two jobs, find the pay for each job and add. Half an hour is 0.5 hour, so 7.5 hours at \\$10 an hour is \\$75. In many places, work over 40 hours a week earns **overtime** at 1.5 times the normal rate."
    : "You can **earn** money by doing work. Some families pay for extra chores, and some kids earn money by selling lemonade or helping neighbours.\n\nTo find what you earn: **pay for one job × number of times**, then add up the different jobs.\n\nEarning money takes effort, so it's worth thinking about how to use it: spend some, save some, share some."),
  gen(r, level, p = {}) {
    const name = who(r);
    if (p.mode === "hourly") {
      if (level <= 3) {
        const rate = level === 3 ? r.int(16, 40) / 2 : r.int(8, 20), hours = level === 1 ? r.int(2, 6) : r.int(5, 25);
        return { q: `${name} earns **${usd(rate)} per hour** at a part-time job and works **${hours} hours** this week. How much does ${name} earn?`, a: cash(rate * hours), keypad: "money",
          hints: ["Pay = rate × hours.", `${usd(rate)} × ${hours}`], steps: [`${usd(rate)} × ${hours} = **${usd(rate * hours)}**.`], data: { jobs: [[rate, hours]] } };
      }
      if (level === 4) {
        const j = [[r.int(9, 18), r.int(3, 12)], [r.int(9, 18), r.int(3, 12)]];
        const tot = j[0][0] * j[0][1] + j[1][0] * j[1][1];
        return { q: `${name} has two jobs. Babysitting pays **${usd(j[0][0])}/hour** for **${j[0][1]} hours**; tutoring pays **${usd(j[1][0])}/hour** for **${j[1][1]} hours**. What is ${name}'s total pay?`, a: cash(tot), keypad: "money",
          hints: ["Find the pay for each job.", "Then add them."], steps: [`Babysitting: ${usd(j[0][0])} × ${j[0][1]} = ${usd(j[0][0] * j[0][1])}.`, `Tutoring: ${usd(j[1][0])} × ${j[1][1]} = ${usd(j[1][0] * j[1][1])}.`, `Total: **${usd(tot)}**.`], data: { jobs: j } };
      }
      const rate = r.int(50, 100) / 5, hours = r.int(9, 19) / 2;
      return { q: `${name} earns **${usd(rate)} per hour** and works **${fmt(hours)} hours**. How much does ${name} earn?`, a: cash(rate * hours), keypad: "money",
        hints: ["Pay = rate × hours.", `${fmt(hours)} hours = ${Math.floor(hours)} hours and ${hours % 1 ? "a half" : "no extra"}.`], steps: [`${usd(rate)} × ${fmt(hours)} = **${usd(rate * hours)}**.`], data: { jobs: [[rate, hours]] } };
    }
    // chores
    const nTypes = L(level, [1, 2, 2, 2, 3]);
    const picks = r.sample(CHORES, nTypes).map(([c, pay]) => [c, level >= 3 ? pay + 0.5 : pay, r.int(1, 5)]);
    const week = sum(picks.map(([, pay, n]) => pay * n));
    const listTxt = picks.map(([c, pay, n]) => `**${c}** ${n} ${n === 1 ? "time" : "times"} (${usd(pay)} each)`).join(", ");
    const work = picks.map(([, pay, n]) => `${usd(pay)} × ${n} = ${usd(pay * n)}`).join("; ");
    if (level <= 3) return { q: `[[img:🧹]]\n\n${name} earns money for chores. This week ${name} did: ${listTxt}. How much did ${name} earn?`, a: cash(week), keypad: "money",
      hints: ["Multiply the pay for each chore by how many times it was done.", "Add the amounts."], steps: [work + ".", `Total: **${usd(week)}**.`], data: { chores: picks, weeks: 1, spend: 0 } };
    const weeks = r.int(2, 4);
    if (level === 4) return { q: `Each week ${name} does: ${listTxt}. How much does ${name} earn in **${weeks} weeks**?`, a: cash(week * weeks), keypad: "money",
      hints: ["Find one week's pay first.", `Then multiply by ${weeks}.`], steps: [work + ".", `One week: ${usd(week)}.`, `${weeks} weeks: ${usd(week)} × ${weeks} = **${usd(week * weeks)}**.`], data: { chores: picks, weeks, spend: 0 } };
    const spend = amt(r, 1, Math.max(1, week - 1), 25);
    return { q: `This week ${name} did: ${listTxt}. ${name} spent **${usd(spend)}** on a comic. How much of this week's earnings is left?`, a: cash(week - spend), keypad: "money",
      hints: ["Find the total earned first.", "Then subtract what was spent."], steps: [work + ".", `Earned: ${usd(week)}.`, `Left: ${usd(week)} − ${usd(spend)} = **${usd(week - spend)}**.`], data: { chores: picks, weeks: 1, spend } };
  },
};

/* ============================================================ SAVING GOALS */
G["fl.saveGoal"] = {
  lesson: "A **savings goal** is an amount you want to save for something.\n\nTo find how many weeks it will take: work out **how much more you need** (goal − what you have), then divide by **how much you save each week**. If it doesn't divide exactly, round **up**: you need one more week to finish.\n\nExample: goal \\$30, have \\$6, save \\$5 a week. Need \\$24; $24 \\div 5 = 4.8$, so it takes **5 weeks**.",
  gen(r, level, p = {}) {
    const young = !!p.young, name = who(r);
    const item = r.pick(["a football", "a puzzle", "a book set", "art supplies", "a scooter", "a board game", "headphones", "a skateboard"]);
    const save = young ? r.int(1, 5) : r.int(3, 15);
    const goal = young ? r.int(6, 30) : r.int(20, 150);
    if (level === 1) {
      const g = save * r.int(2, young ? 6 : 10);
      return { q: `${name} wants ${item} that costs **${usd(g)}** and saves **${usd(save)} every week**. How many weeks will it take?`, a: num(g / save), unit: "weeks",
        hints: ["How many groups of the weekly savings make the goal?", `${usd(g)} ÷ ${usd(save)}`], steps: [`${g} ÷ ${save} = ${g / save} weeks.`], data: { goal: g, have: 0, save, ask: "weeks" } };
    }
    if (level <= 3) {
      const have = level === 3 ? r.int(1, Math.max(1, Math.floor(goal / 3))) : 0;
      const need = goal - have, wk = Math.ceil(need / save);
      return { q: `${name} wants ${item} that costs **${usd(goal)}**.${have ? ` ${name} already has **${usd(have)}**.` : ""} ${name} saves **${usd(save)} each week**. How many weeks until ${name} has enough?`, a: num(wk), unit: "weeks",
        hints: [have ? `First find how much more is needed: ${usd(goal)} − ${usd(have)}.` : "Divide the goal by the weekly savings.", "If it doesn't divide evenly, round up to the next whole week."],
        steps: [...(have ? [`Still needed: ${usd(goal)} − ${usd(have)} = ${usd(need)}.`] : []), `${need} ÷ ${save} = ${fmt(need / save, 2)}.`, `Round up: **${wk} weeks**.`], data: { goal, have, save, ask: "weeks" } };
    }
    if (level === 4) {
      const have = r.int(0, 20), w = r.int(3, 12);
      return { q: `${name} has **${usd(have)}** and saves **${usd(save)}** every week. How much will ${name} have after **${w} weeks**?`, a: cash(have + save * w), keypad: "money",
        hints: ["Find the amount saved over the weeks.", "Add what was there at the start."], steps: [`Saved: ${usd(save)} × ${w} = ${usd(save * w)}.`, `Total: ${usd(have)} + ${usd(save * w)} = **${usd(have + save * w)}**.`], data: { have, save, weeks: w, ask: "after" } };
    }
    const earn = save + r.int(3, 10), spend = earn - save, have = r.int(0, 15);
    const need = goal - have, wk = Math.ceil(need / save);
    return { q: `${name} earns **${usd(earn)}** a week and spends **${usd(spend)}** of it. ${name} has **${usd(have)}** saved and wants ${item} for **${usd(goal)}**. If ${name} saves the rest each week, how many weeks will it take?`, a: num(wk), unit: "weeks",
      hints: [`Weekly savings = ${usd(earn)} − ${usd(spend)}.`, "Divide what's still needed by the weekly savings and round up."],
      steps: [`Saves ${usd(earn)} − ${usd(spend)} = ${usd(save)} a week.`, `Needs ${usd(goal)} − ${usd(have)} = ${usd(need)}.`, `${need} ÷ ${save} = ${fmt(need / save, 2)} → **${wk} weeks**.`], data: { goal, have, save: earn - spend, ask: "weeks" } };
  },
};

/* ============================================================ BUDGETS */
const CATS_YOUNG = ["snacks", "toys", "books", "gifts", "games", "art supplies"];
const CATS = ["rent", "groceries", "transport", "phone", "utilities", "entertainment", "clothes", "eating out", "insurance", "savings"];
G["fl.budget"] = {
  lesson: "A **budget** is a plan for your money. It lists your **income** (money coming in) and your **expenses** (money going out).\n\n**Money left = income − total expenses.** If that number is positive, you can save it; if it's negative, the budget doesn't balance and something needs to change.\n\nA **balanced budget** gives every dollar a job: income = expenses + savings. To find a missing amount, subtract everything else from the income.",
  gen(r, level, p = {}) {
    const young = !!p.young, name = who(r);
    const income = young ? r.int(10, 30) : r.int(18, 45) * 100;
    const n = L(level, [2, 3, 3, 4, 4]);
    const cats = r.sample(young ? CATS_YOUNG : CATS.filter((c) => c !== "savings"), n);
    let vals;
    for (let t = 0; t < 40; t++) {
      vals = cats.map(() => (young ? r.int(1, Math.max(1, Math.floor(income / n))) : (level >= 3 ? amt(r, 40, income / n, 1) : r.int(2, Math.floor(income / n / 25)) * 25)));
      if (sum(vals) < income) break;
    }
    if (sum(vals) >= income) vals = vals.map((v) => r2(v / 2));
    const left = r2(income - sum(vals));
    const visual = { type: "finlit-budget", labels: cats, values: vals, kind: "bar", title: young ? `${name}'s spending` : `${name}'s monthly expenses` };
    if (level <= 3) return { q: `${name} has **${usd(income)}** ${young ? "of birthday money" : "of monthly income"} and plans to spend: ${cats.map((c, i) => `${c} ${usd(vals[i])}`).join(", ")}. How much money is left?`, a: cash(left), keypad: "money", visual,
      hints: ["Add up all the spending.", "Subtract the total from the income."], steps: [`Spending: ${vals.map(usd).join(" + ")} = ${usd(sum(vals))}.`, `Left: ${usd(income)} − ${usd(sum(vals))} = **${usd(left)}**.`], data: { income, vals, ask: "left" } };
    if (level === 4) {
      const save = young ? r.int(0, Math.max(0, Math.floor(left / 2))) : r2(Math.floor(left / 2 / 25) * 25);
      const miss = r.int(0, n - 1);
      const shown = vals.map((v, i) => (i === miss ? "?" : usd(v)));
      const val = r2(income - save - sum(vals.filter((_, i) => i !== miss)));
      return { q: `${name}'s budget must balance: income **${usd(income)}**, savings **${usd(save)}**, and expenses ${cats.map((c, i) => `${c} ${shown[i]}`).join(", ")}. How much can go to **${cats[miss]}**?`, a: cash(val), keypad: "money",
        hints: ["Income = savings + all expenses.", "Subtract the savings and the known expenses from the income."],
        steps: [`Known: ${usd(save)} + ${vals.filter((_, i) => i !== miss).map(usd).join(" + ") || usd(0)} = ${usd(save + sum(vals.filter((_, i) => i !== miss)))}.`, `${usd(income)} − ${usd(save + sum(vals.filter((_, i) => i !== miss)))} = **${usd(val)}**.`],
        data: { income, save, vals, miss, ask: "missing" } };
    }
    const k = r.int(0, n - 1);
    let share = (100 * vals[k]) / income;
    if (nearHalf(share)) { vals[k] = r2(vals[k] + 1); share = (100 * vals[k]) / income; }
    const ans = Math.round(share);
    return { q: `${name}'s monthly income is **${usd(income)}**. Expenses: ${cats.map((c, i) => `${c} ${usd(vals[i])}`).join(", ")}. What percent of income goes to **${cats[k]}**? Round to the nearest whole percent.`, a: num(ans), unit: "%",
      visual: { ...visual, values: vals }, hints: ["Percent = part ÷ whole × 100.", `${usd(vals[k])} ÷ ${usd(income)} × 100`], steps: [`${fmt(vals[k])} ÷ ${income} × 100 ≈ ${fmt(share, 2)}, about **${ans}%**.`], data: { income, vals, k, ask: "pct" } };
  },
};

G["fl.budgetRule"] = {
  lesson: (p = {}) => (p.mode === "college"
    ? "With **irregular income** (gig work, tips, seasonal jobs), budget from your **average** monthly income, or even from a lower-than-average month to be safe.\n\nAverage monthly income = total of several months ÷ number of months. Then apply a guideline such as **50/30/20**: about 50% for needs, 30% for wants, 20% for savings and debt repayment.\n\nSome people keep a buffer in savings so good months cover lean months."
    : "The **50/30/20 guideline** is one simple way to split **take-home (after-tax) income**:\n\n**50% needs** (housing, groceries, transport, minimum debt payments), **30% wants** (eating out, hobbies, entertainment), **20% savings** (emergency fund, future goals, extra debt payments).\n\nFor \\$2,400 a month: needs \\$1,200, wants \\$720, savings \\$480. It's a starting point, not a rule: real budgets depend on where you live and your goals."),
  gen(r, level, p = {}) {
    const name = who(r);
    const share = { needs: 50, wants: 30, savings: 20 };
    const which = r.pick(["needs", "wants", "savings"]);
    if (p.mode === "college") {
      const months = Array.from({ length: L(level, [3, 3, 4, 6, 6]) }, () => amt(r, 900, 3200, 500));
      const avg = sum(months) / months.length;
      const avgR = r2(avg);
      if (level <= 2) return { q: `A student's monthly income from gig work was ${months.map(usd).join(", ")}. What is the average monthly income? Round to the nearest cent.`, a: cash(avgR), keypad: "money",
        hints: ["Add the months.", `Divide by ${months.length}.`], steps: [`Total: ${usd(sum(months))}.`, `${usd(sum(months))} ÷ ${months.length} = **${usd(avgR)}**.`], data: { months, ask: "avg" } };
      const ans = r2((avgR * share[which]) / 100);
      return { q: `A student's monthly income was ${months.map(usd).join(", ")}. Using the average (rounded to the nearest cent) and the 50/30/20 guideline, how much should go to **${which}** each month? Round to the nearest cent.`, a: cash(ans), keypad: "money",
        hints: ["Find the average monthly income first.", `Then take ${share[which]}% of it.`], steps: [`Average: ${usd(sum(months))} ÷ ${months.length} = ${usd(avgR)}.`, `${share[which]}% of ${usd(avgR)} = **${usd(ans)}**.`], data: { months, which, ask: "share" } };
    }
    if (level <= 3) {
      const inc = level === 1 ? r.int(1, 6) * 1000 : level === 2 ? r.int(12, 60) * 100 : amt(r, 1500, 5000);
      const ans = r2((inc * share[which]) / 100);
      return { q: `${name}'s take-home pay is **${usd(inc)}** a month. Using the 50/30/20 guideline, how much goes to **${which}**?${level === 3 ? " Round to the nearest cent." : ""}`, a: cash(ans), keypad: "money",
        visual: { type: "finlit-budget", labels: ["Needs 50%", "Wants 30%", "Savings 20%"], values: [50, 30, 20], kind: "pie" },
        hints: [`${which[0].toUpperCase() + which.slice(1)} get ${share[which]}%.`, `${share[which]}% of ${usd(inc)} = ${share[which] / 100} × ${usd(inc)}.`], steps: [`${share[which] / 100} × ${usd(inc)} = **${usd(ans)}**.`], data: { income: inc, which, ask: "share" } };
    }
    if (level === 4) {
      const inc = r.int(20, 60) * 100, actual = r2((inc * r.pick([38, 40, 42, 44, 45, 46, 48, 52, 54, 55, 56, 58, 60, 62, 65])) / 100);
      const diff = r2(actual - inc / 2);
      const q = `${name}'s take-home pay is **${usd(inc)}** and ${name} spends **${usd(actual)}** on needs. By how much is that ${diff >= 0 ? "**over**" : "**under**"} the 50% guideline?`;
      return { q, a: cash(Math.abs(diff)), keypad: "money", hints: ["50% of income is the guideline for needs.", "Find the difference between the actual amount and the guideline."],
        steps: [`Guideline: 50% of ${usd(inc)} = ${usd(inc / 2)}.`, `Difference: ${usd(Math.abs(diff))} ${diff >= 0 ? "over" : "under"}.`], data: { income: inc, actual, ask: "diff" } };
    }
    const yearly = r.int(30, 90) * 1000;
    const monthly = r2(yearly / 12);
    const ans = r2((monthly * share[which]) / 100);
    return { q: `${name}'s take-home pay is **${usd(yearly)} a year**, paid monthly. Find the monthly pay (rounded to the nearest cent), then the 50/30/20 amount for **${which}**. Round to the nearest cent.`, a: cash(ans), keypad: "money",
      hints: ["Monthly = yearly ÷ 12.", `Then take ${share[which]}%.`], steps: [`Monthly: ${usd(yearly)} ÷ 12 = ${usd(monthly)}.`, `${share[which]}% of ${usd(monthly)} = **${usd(ans)}**.`], data: { yearly, which, ask: "yearly" } };
  },
};

/* ============================================================ CHECK REGISTER & CHEQUES */
const STORES = ["Green Grocer", "Book Nook", "City Gym", "Corner Café", "Bright Pharmacy", "Pet Palace", "Bike Barn", "Fresh Mart"];
G["fl.register"] = {
  lesson: (p = {}) => "A **check register** (or account ledger) keeps a **running balance**: after each line, the balance updates.\n\n**Deposits** (money in) are **added**. **Payments** (cheques, debit card purchases, ATM withdrawals, fees) are **subtracted**.\n\nStart with the opening balance and work down one line at a time. Keeping your own register helps you avoid overdrawing and spot mistakes or fraud." +
    (p.fees ? "\n\nWatch for **bank fees**: some accounts charge a monthly fee if the balance ever drops below a minimum. Check the lowest balance during the month, not just the final one." : ""),
  gen(r, level, p = {}) {
    const fees = !!p.fees;
    const n = L(level, [2, 3, 4, 5, 6]);
    const whole = level === 1 && !fees;
    let bal = whole ? r.int(5, 30) * 10 : amt(r, 200, 900);
    const start = bal;
    const rows = [];
    let lowest = bal;
    for (let i = 0; i < n; i++) {
      const isDep = r.chance(0.35) || bal < 60;
      let v = isDep ? (whole ? r.int(1, 10) * 10 : amt(r, 20, 400)) : (whole ? r.int(1, Math.max(1, Math.floor((bal * 0.6) / 10))) * 10 : amt(r, 5, Math.max(6, bal * 0.6)));
      const desc = isDep ? r.pick(["Paycheck", "Birthday gift", "Cash deposit", "Refund", "Transfer from savings"]) : r.pick([`Cheque #${101 + i} – ${r.pick(STORES)}`, `Debit – ${r.pick(STORES)}`, "ATM withdrawal", `Online bill – ${r.pick(["phone", "electric", "internet"])}`]);
      rows.push({ date: `3/${String(2 + i * 4).padStart(2, "0")}`, desc, pay: isDep ? 0 : v, dep: isDep ? v : 0 });
      bal = r2(bal + (isDep ? v : -v));
      if (fees && level === 4 && desc === "ATM withdrawal") { rows.push({ date: rows[rows.length - 1].date, desc: "ATM fee", pay: 2.5, dep: 0 }); bal = r2(bal - 2.5); }
      lowest = Math.min(lowest, bal);
    }
    let final = bal, extra = "";
    let rule = null;
    if (fees && level >= 3) {
      const min = r.pick([100, 150, 200]), fee = r.pick([8, 10, 12]);
      rule = { min, fee };
      if (lowest < min) final = r2(final - fee);
      extra = ` The bank charges a **${usd(fee)} monthly fee** at the end of the month if the balance drops below **${usd(min)}** at any time.`;
    }
    const steps = [];
    let b = start;
    for (const row of rows) { const nb = r2(b + row.dep - row.pay); steps.push(`${row.desc}: ${usd(b)} ${row.dep ? "+" : "−"} ${usd(row.dep || row.pay)} = ${usd(nb)}.`); b = nb; }
    if (rule) steps.push(lowest < rule.min ? `The balance dropped to ${usd(lowest)}, below ${usd(rule.min)}, so subtract the ${usd(rule.fee)} fee: **${usd(final)}**.` : `The lowest balance was ${usd(lowest)}, never below ${usd(rule.min)}, so no fee: **${usd(final)}**.`);
    else steps.push(`Final balance: **${usd(final)}**.`);
    return { q: `Use the check register. The opening balance is **${usd(start)}**.${extra} What is the balance at the end?`, a: cash(final), keypad: "money",
      visual: { type: "finlit-check", mode: "register", start, rows },
      hints: ["Add deposits and subtract payments, one line at a time.", rule ? "Track the lowest balance as you go to see if the fee applies." : `After the first line the balance is ${usd(r2(start + rows[0].dep - rows[0].pay))}.`],
      steps, data: { start, rows, rule } };
  },
};

function amountWords(x) {
  const d = Math.floor(x + 1e-9), c = Math.round((x - d) * 100);
  const w = d === 0 ? "zero" : words(d);
  return `${w[0].toUpperCase() + w.slice(1)} and ${String(c).padStart(2, "0")}/100 dollars`;
}
G["fl.checkWords"] = {
  lesson: "On a cheque you write the amount **twice**: in numbers (\\$127.50) and in **words** (\"One hundred twenty-seven and 50/100 dollars\").\n\nWrite the **dollars in words**, then **\"and\"**, then the **cents as a fraction over 100**. Use \"and\" only before the cents, and draw a line through any empty space so nobody can add to it.\n\nIf the numbers and the words don't match, banks usually go by the words, so take care!",
  gen(r, level) {
    const d = L(level, [r.int(2, 99), r.int(100, 999), r.int(100, 999), r.int(1000, 9999), r.int(1000, 99999)]);
    const c = level === 1 ? 0 : r.int(1, 99);
    const x = r2(d + c / 100);
    const right = amountWords(x);
    const wr = new Set();
    const add = (v) => { if (v > 0 && Math.abs(v - x) > 1e-9) wr.add(amountWords(r2(v))); };
    add(d * 10 + c / 100); add(Math.floor(d / 10) + c / 100); add(d + 1 + c / 100); add(d - 1 + c / 100);
    add(d + 10 + c / 100);
    if (c) add(d + (((c % 10) * 10 + Math.floor(c / 10)) % 100) / 100);
    if (d >= 100) { const h = Math.floor(d / 100) * 100; add(h + ((d % 100) % 10) * 10 + Math.floor((d % 100) / 10) + c / 100); }
    const name = who(r);
    const res = mc(r, { q: `${name} is writing a cheque for **${usd(x)}**. Which words should go on the amount line?`, correct: right, wrongs: [...wr], n: nChoices(level),
      visual: { type: "finlit-check", mode: "cheque", payee: r.pick(STORES), amount: x, words: "", date: "April 12", number: 100 + r.int(1, 899), name },
      hints: ["Dollars in words, then \"and\", then cents over 100.", `The dollars part is ${words(d)}.`], steps: [`${usd(x)}: ${words(d)} dollars and ${String(c).padStart(2, "0")} cents.`, `**Answer:** ${right}`], data: { x } });
    return res;
  },
};

/* ============================================================ INTEREST */
G["fl.simple"] = {
  lesson: (p = {}) => (p.young
    ? "When you keep money in a bank savings account, the bank pays you a little extra called **interest**.\n\nImagine a bank that adds **10¢ for every \\$1** you keep there for a whole year. If you keep \\$8 there for a year, you get $8 \\times 10 = 80$ cents of interest, and you'll have \\$8.80.\n\nThe more you save, and the longer you leave it, the more interest you get."
    : "**Simple interest** is interest paid only on the original amount (the **principal**).\n\n**I = P × r × t**, where P is the principal, r is the yearly rate as a decimal (5% = 0.05) and t is the time in years. The total at the end is **A = P + I**.\n\nExample: \\$500 at 4% for 3 years: $500 \\times 0.04 \\times 3 = 60$, so \\$60 interest and \\$560 in total. Time in months must be changed to years: 6 months = 0.5 year."),
  gen(r, level, p = {}) {
    const name = who(r);
    if (p.young) {
      const per = L(level, [10, 5, 10, 5, 2]), P = r.int(2, level === 5 ? 50 : 20), yrs = level === 4 ? 2 : 1;
      const I = r2((P * per * yrs) / 100);
      const total = level >= 3;
      return { q: `[[img:🏦]]\n\nA bank adds **${per}¢ for every \\$1** you keep in savings for a year. ${name} keeps **${usd(P)}** there for **${yrs} year${yrs > 1 ? "s" : ""}**. ${total ? `How much will ${name} have in all?` : "How much interest does the bank add?"}`, a: cash(total ? P + I : I), keypad: "money",
        hints: [`Each dollar earns ${per}¢ a year.`, `${P} × ${per}¢ = ${P * per}¢${yrs > 1 ? " each year" : ""}.`],
        steps: [`Interest: ${P} × ${per}¢ × ${yrs} = ${P * per * yrs}¢ = ${usd(I)}.`, ...(total ? [`Total: ${usd(P)} + ${usd(I)} = **${usd(P + I)}**.`] : [])], data: { P, rate: per, t: yrs, ask: total ? "total" : "interest" } };
    }
    const P = r.int(2, 60) * 50, rate = r.pick([2, 2.5, 3, 4, 5, 6, 7.5, 8]);
    if (level === 5) {
      const t = r.int(2, 6), I = r2((P * rate * t) / 100);
      return { q: `${name} deposited **${usd(P)}** and earned **${usd(I)}** in simple interest over **${t} years**. What was the yearly interest rate?`, a: num(rate), unit: "%",
        hints: ["I = P × r × t, so r = I ÷ (P × t).", `${usd(I)} ÷ (${usd(P)} × ${t})`], steps: [`r = ${fmt(I)} ÷ (${P} × ${t}) = ${fmt(rate / 100)} = **${pct(rate)}**.`], data: { P, I, t, ask: "rate" } };
    }
    const t = L(level, [1, r.int(2, 5), r.int(2, 5), r.pick([3, 6, 9, 18]) / 12, 1]);
    const I = r2((P * rate * t) / 100);
    const total = level === 3;
    const tTxt = level === 4 ? `${t * 12} months` : `${t} year${t > 1 ? "s" : ""}`;
    return { q: `${name} puts **${usd(P)}** in an account paying **${pct(rate)} simple interest** per year for **${tTxt}**. ${total ? "What is the total amount at the end?" : "How much interest is earned?"}`, a: cash(total ? P + I : I), keypad: "money",
      hints: ["I = P × r × t (rate as a decimal, time in years).", level === 4 ? `${t * 12} months = ${fmt(t)} years.` : `${usd(P)} × ${fmt(rate / 100)} × ${fmt(t)}`],
      steps: [`I = ${usd(P)} × ${fmt(rate / 100)} × ${fmt(t)} = ${usd(I)}.`, ...(total ? [`A = ${usd(P)} + ${usd(I)} = **${usd(P + I)}**.`] : [])], data: { P, rate, t, ask: total ? "total" : "interest" } };
  },
};

G["fl.compound"] = {
  lesson: "With **compound interest**, interest is added to the balance, and later interest is earned on that interest too.\n\n**A = P(1 + r/n)^{nt}**, where P is the principal, r the yearly rate as a decimal, n the number of compounding periods per year (1 yearly, 4 quarterly, 12 monthly) and t the years.\n\nExample: \\$1,000 at 6% compounded yearly for 2 years: $1000 \\times 1.06^2 = 1123.60$. Interest earned = A − P = \\$123.60. Over long periods compounding makes a big difference, which is why starting early helps.",
  gen(r, level, p = {}) {
    const name = who(r);
    const monthly = p.mode === "monthly";
    const [n, t, ask] = monthly ? L(level, [[4, 1, "A"], [12, 1, "A"], [12, 3, "A"], [4, 5, "I"], [12, 10, "A"]]) : L(level, [[1, 1, "A"], [1, 2, "A"], [1, 3, "A"], [1, 5, "I"], [1, 10, "A"]]);
    let P, rate, A, tries = 0;
    do { P = r.int(4, 100) * 50; rate = r.pick([2, 3, 4, 4.5, 5, 6, 7, 8]); A = P * (1 + rate / 100 / n) ** (n * t); } while ((nearHalf(A, 2) || nearHalf(A - P, 2)) && ++tries < 40);
    const val = ask === "A" ? r2(A) : r2(A - P);
    const nWord = { 1: "yearly", 4: "quarterly", 12: "monthly" }[n];
    return { q: `${name} invests **${usd(P)}** at **${pct(rate)}** interest compounded **${nWord}** for **${t} year${t > 1 ? "s" : ""}**. ${ask === "A" ? "What is the balance at the end" : "How much interest is earned"}? Round to the nearest cent.`, a: cash(val), keypad: "money",
      hints: ["A = P(1 + r/n)^(nt).", `Here r = ${fmt(rate / 100)}, n = ${n}, t = ${t}: A = ${fmt(P)} × (1 + ${fmt(rate / 100)}/${n})^${n * t}.`, ...(ask === "I" ? ["Interest = A − P."] : [])],
      steps: [`A = ${fmt(P)} × (1 + ${fmt(rate / 100)}/${n})^{${n * t}} ≈ ${fmt(A, 4)}.`, ask === "A" ? `Balance ≈ **${usd(val)}**.` : `Interest = ${fmt(A, 4)} − ${fmt(P)} ≈ **${usd(val)}**.`],
      data: { P, rate, n, t, ask } };
  },
};

G["fl.apy"] = {
  lesson: "**APY (annual percentage yield)** shows what you really earn in a year once compounding is included.\n\n**APY = (1 + APR ÷ n)ⁿ − 1**, with the APR as a decimal and n the compounding periods per year.\n\nExample: 6% APR compounded monthly: $(1 + 0.06 \\div 12)^{12} - 1 \\approx 0.061678$, so the APY is about **6.17%**. The more often interest compounds, the higher the APY, though the gains from going beyond monthly are small.",
  gen(r, level) {
    if (level <= 4) {
      const n = L(level, [2, 4, 12, 365]);
      let apr, apy, t = 0;
      do { apr = r.int(4, 40) / 4; apy = ((1 + apr / 100 / n) ** n - 1) * 100; } while (nearHalf(apy, 2) && ++t < 40);
      const ans = r2(apy);
      const nWord = { 2: "twice a year", 4: "quarterly", 12: "monthly", 365: "daily (365 times a year)" }[n];
      return { q: `A savings account pays **${pct(apr)} APR** compounded **${nWord}**. What is the APY? Give a percent rounded to two decimal places.`, a: num(ans, { tol: 0.0051 }), unit: "%",
        hints: ["APY = (1 + APR/n)^n − 1.", `(1 + ${fmt(apr / 100)}/${n})^${n} − 1, then × 100.`], steps: [`(1 + ${fmt(apr / 100)}/${n})^{${n}} − 1 ≈ ${fmt(apy / 100, 6)}.`, `APY ≈ **${fmt(ans)}%**.`], data: { apr, n } };
    }
    let a, b, ya, yb, t = 0;
    do { a = r.int(12, 32) / 4; b = r2(a + r.int(1, 3) / 20); ya = ((1 + a / 100 / 12) ** 12 - 1) * 100; yb = b; } while (Math.abs(ya - yb) < 0.02 && ++t < 40);
    const best = ya > yb ? "Bank A" : "Bank B";
    return mc(r, { q: `**Bank A** pays ${pct(a)} APR compounded monthly. **Bank B** pays ${pct(b)} APR compounded once a year. Which account earns more in a year?`, correct: best, wrongs: [best === "Bank A" ? "Bank B" : "Bank A", "They earn exactly the same"], n: 3,
      hints: ["Compare APYs, not APRs.", "With yearly compounding, APY = APR."], steps: [`Bank A APY ≈ ${fmt(ya, 3)}%. Bank B APY = ${fmt(yb)}%.`, `**Answer:** ${best}`], data: { a, b } });
  },
};

/* ============================================================ PAYCHECKS */
G["fl.paycheck"] = {
  lesson: (p = {}) => (p.mode === "full"
    ? "**Gross pay** is what you earn before deductions; **net pay** (take-home pay) is what you actually receive.\n\nCommon deductions in the US: **federal income tax** withholding, **Social Security** (6.2% of wages, up to a yearly wage limit), **Medicare** (1.45%), **state income tax** (in many states), health insurance premiums and retirement contributions.\n\n**Net pay = gross pay − all deductions.** A salary paid every two weeks is split into **26** paychecks: gross per paycheck = salary ÷ 26. In these problems, each percentage deduction is a percent of gross pay, rounded to the nearest cent."
    : "Your **gross pay** is the full amount you earned: hourly rate × hours. Your **net pay** is what's left after **deductions** such as taxes.\n\nIn many places, hours over 40 in a week are paid at **time and a half**: 1.5 × the normal rate for each overtime hour.\n\nExample: \\$14/hour, 44 hours: regular $40 \\times 14 = 560$; overtime $4 \\times 21 = 84$; gross \\$644."),
  gen(r, level, p = {}) {
    const name = who(r);
    if (p.mode === "full") {
      let gross, grossTxt;
      if (level <= 2) { const rate = r.int(28, 60) / 2, hrs = r.int(20, 40); gross = r2(rate * hrs); grossTxt = `${name} earns ${usd(rate)}/hour and worked ${hrs} hours this pay period`; }
      else { const sal = r.int(30, 95) * 1000; gross = r2(sal / 26); grossTxt = `${name} earns a salary of ${usd(sal)} a year, paid every two weeks (26 paychecks)`; }
      const fed = r.int(8, 15), state = r.int(3, 6), health = amt(r, 25, 90, 50), ret = r.pick([3, 4, 5, 6]);
      const ded = [["Federal income tax", fed]];
      if (level >= 2) ded.push(["Social Security", 6.2], ["Medicare", 1.45]);
      if (level >= 4) ded.push(["State income tax", state]);
      if (level >= 5) ded.push(["Retirement (401k)", ret]);
      const amounts = ded.map(([, pc]) => r2((gross * pc) / 100));
      const flat = level >= 4 ? health : 0;
      const net = r2(gross - sum(amounts) - flat);
      const rows = [["Gross pay", usdRaw(gross)], ...ded.map(([nm, pc]) => [`${nm} (${fmt(pc)}%)`, "?"]), ...(flat ? [["Health insurance", usdRaw(flat)]] : []), ["Net pay", "?"]];
      return { q: `${grossTxt}.${level >= 3 ? " First find gross pay per paycheck (rounded to the nearest cent)." : ""} Using the pay stub, what is the **net pay**? Each percentage deduction is a percent of gross pay, rounded to the nearest cent.`, a: cash(net), keypad: "money",
        visual: { type: "table", head: ["Item", "Amount"], rows: level >= 3 ? rows.map((rw, i) => (i === 0 ? ["Gross pay", "?"] : rw)) : rows },
        hints: ["Find each percentage deduction: gross × percent ÷ 100, rounded to the cent.", "Net pay = gross − all deductions."],
        steps: [`Gross: ${usd(gross)}.`, ...ded.map(([nm, pc], i) => `${nm}: ${fmt(pc)}% of ${usd(gross)} = ${usd(amounts[i])}.`), ...(flat ? [`Health insurance: ${usd(flat)}.`] : []), `Net: ${usd(gross)} − ${usd(sum(amounts) + flat)} = **${usd(net)}**.`],
        data: { gross, pcts: ded.map((d) => d[1]), flat } };
    }
    if (level <= 2) {
      const rate = level === 1 ? r.int(8, 20) : r.int(32, 80) / 4, hrs = r.int(4, 30);
      return { q: `${name} earns **${usd(rate)} an hour** and worked **${hrs} hours**. What is ${name}'s gross pay?`, a: cash(rate * hrs), keypad: "money",
        hints: ["Gross pay = rate × hours.", `${usd(rate)} × ${hrs}`], steps: [`${usd(rate)} × ${hrs} = **${usd(rate * hrs)}**.`], data: { rate, hrs, ask: "gross" } };
    }
    if (level <= 4) {
      const rate = r.int(10, 22), hrs = r.int(10, 35), gross = rate * hrs;
      if (level === 3) { const d = amt(r, 10, gross * 0.25); return { q: `${name} earned **${usd(gross)}** gross (${hrs} hours at ${usd(rate)}). A deduction of **${usd(d)}** is taken out. What is the net pay?`, a: cash(gross - d), keypad: "money",
        hints: ["Net = gross − deductions.", `${usd(gross)} − ${usd(d)}`], steps: [`${usd(gross)} − ${usd(d)} = **${usd(gross - d)}**.`], data: { gross, deds: [d], ask: "net" } }; }
      const tax = r.int(8, 18), tx = r2((gross * tax) / 100);
      return { q: `${name} worked **${hrs} hours** at **${usd(rate)}/hour**. **${tax}%** is withheld for taxes. What is the net pay? Round to the nearest cent.`, a: cash(gross - tx), keypad: "money",
        hints: ["Find gross pay first.", `Tax = ${tax}% of gross; net = gross − tax.`], steps: [`Gross: ${usd(gross)}.`, `Tax: ${tax}% × ${usd(gross)} = ${usd(tx)}.`, `Net: **${usd(gross - tx)}**.`], data: { gross, taxPct: tax, ask: "netPct" } };
    }
    const rate = r.int(24, 48) / 2, hrs = r.int(41, 52);
    const gross = r2(40 * rate + (hrs - 40) * rate * 1.5);
    return { q: `${name} earns **${usd(rate)}/hour** with time and a half for hours over 40. This week ${name} worked **${hrs} hours**. What is the gross pay?`, a: cash(gross), keypad: "money",
      hints: ["Regular pay: 40 × rate.", `Overtime: ${hrs - 40} × 1.5 × ${usd(rate)}.`], steps: [`Regular: 40 × ${usd(rate)} = ${usd(40 * rate)}.`, `Overtime: ${hrs - 40} × ${usd(rate * 1.5)} = ${usd((hrs - 40) * rate * 1.5)}.`, `Gross: **${usd(gross)}**.`], data: { rate, hrs, ask: "ot" } };
  },
};

/* ============================================================ SHOPPING: receipts, tax, unit price, discounts, tips */
const SHOP = [["notebook", 2, 6], ["pencils (pack)", 1, 4], ["apples (bag)", 3, 6], ["bread", 2, 5], ["milk", 2, 5], ["T-shirt", 8, 20], ["socks", 3, 9], ["markers", 3, 8],
  ["cereal", 3, 6], ["toothpaste", 2, 5], ["batteries", 4, 12], ["water bottle", 6, 15], ["backpack", 15, 40], ["headphones", 12, 40]];
G["fl.receipt"] = {
  lesson: "A **receipt** lists what you bought, the price of each item, and the **total**.\n\nIf you buy more than one of something, multiply: **quantity × price**. Then add every line to get the total. A **coupon** takes money off the total.\n\nAlways check your receipt: mistakes happen, and it is proof of what you paid if you need to return something.",
  gen(r, level) {
    const n = L(level, [2, 3, 3, 4, 4]);
    const items = r.sample(SHOP, n).map(([nm, lo, hi]) => [nm, level <= 2 ? r.int(lo, hi) : amt(r, lo, hi - 0.01), level >= 4 ? r.int(1, 3) : 1]);
    const lines = items.map(([, pr, q]) => r2(pr * q));
    const sub = r2(sum(lines));
    const coupon = level === 5 ? r.pick([1, 2, 3, 5]) : 0;
    const tot = r2(sub - coupon);
    return { q: `Use the receipt.${coupon ? ` A coupon takes **${usd(coupon)}** off.` : ""} What is the total?`, a: cash(tot), keypad: "money",
      visual: { type: "finlit-receipt", store: r.pick(STORES), items, coupon, show: { total: false } },
      hints: [level >= 4 ? "Multiply quantity × price for each line." : "Add the prices.", coupon ? "Then subtract the coupon." : "Line up the decimal points when you add."],
      steps: [...items.map(([nm, pr, q], i) => `${nm}: ${q > 1 ? `${q} × ${usd(pr)} = ` : ""}${usd(lines[i])}.`), `Subtotal: ${usd(sub)}.`, ...(coupon ? [`Total: ${usd(sub)} − ${usd(coupon)} = **${usd(tot)}**.`] : [`Total: **${usd(tot)}**.`])],
      data: { items, coupon } };
  },
};

G["fl.salesTax"] = {
  lesson: "**Sales tax** is a percentage added to the price of many things you buy. Rates depend on where you live.\n\n**Tax = price × tax rate** (5% = 0.05). **Total = price + tax**, or price × (1 + rate).\n\nExample: a \\$40 jacket with 7% tax: $40 \\times 0.07 = 2.80$, so the total is \\$42.80. When the tax isn't a whole number of cents, round to the nearest cent.",
  gen(r, level) {
    const name = who(r);
    if (level <= 3) {
      const rate = L(level, [10, r.pick([5, 6, 8]), r.pick([4.5, 6.25, 7, 8.25, 9.5])]);
      let price, t = 0;
      do { price = level === 1 ? r.int(2, 60) : amt(r, 3, 80); } while (nearHalf((price * rate) / 100, 2) && ++t < 40);
      const tax = r2((price * rate) / 100);
      const total = level === 3;
      return { q: `${name} buys an item for **${usd(price)}**. The sales tax rate is **${pct(rate)}**. ${total ? "What is the total cost including tax?" : "How much is the sales tax?"} Round to the nearest cent.`, a: cash(total ? price + tax : tax), keypad: "money",
        hints: ["Tax = price × rate (as a decimal).", `${usd(price)} × ${fmt(rate / 100)}`, ...(total ? ["Add the tax to the price."] : [])],
        steps: [`Tax: ${usd(price)} × ${fmt(rate / 100)} = ${fmt((price * rate) / 100, 4)} ≈ ${usd(tax)}.`, ...(total ? [`Total: ${usd(price)} + ${usd(tax)} = **${usd(price + tax)}**.`] : [])], data: { price, rate, ask: total ? "total" : "tax" } };
    }
    const items = r.sample(SHOP, 3).map(([nm, lo, hi]) => [nm, amt(r, lo, hi - 0.01), 1]);
    const sub = r2(sum(items.map((i) => i[1])));
    if (level === 4) {
      let rate = r.pick([5, 6, 7, 8]), t = 0;
      while (nearHalf((sub * rate) / 100, 2) && ++t < 10) rate = r.pick([5, 6, 7, 8, 9]);
      const tax = r2((sub * rate) / 100);
      return { q: `Use the receipt. The sales tax rate is **${pct(rate)}** on the whole subtotal. What is the total with tax? Round the tax to the nearest cent.`, a: cash(sub + tax), keypad: "money",
        visual: { type: "finlit-receipt", store: r.pick(STORES), items, taxRate: rate, show: { total: false, tax: false } },
        hints: ["Add the items for the subtotal.", "Tax = subtotal × rate; total = subtotal + tax."], steps: [`Subtotal: ${usd(sub)}.`, `Tax: ${usd(sub)} × ${fmt(rate / 100)} ≈ ${usd(tax)}.`, `Total: **${usd(sub + tax)}**.`], data: { items, rate, ask: "receipt" } };
    }
    const rate = r.pick([4, 5, 6, 7, 8, 9, 10]);
    const base = r.int(10, 200) * 2;
    const tax = r2((base * rate) / 100);
    return { q: `A receipt shows a subtotal of **${usd(base)}** and sales tax of **${usd(tax)}**. What is the sales tax rate?`, a: num(rate), unit: "%",
      hints: ["Rate = tax ÷ subtotal.", "Multiply by 100 to get a percent."], steps: [`${fmt(tax)} ÷ ${base} = ${fmt(rate / 100)} = **${rate}%**.`], data: { base, tax, ask: "rate" } };
  },
};

G["fl.unit"] = {
  lesson: "The **unit price** is the cost for one unit (one ounce, one item, one litre...).\n\n**Unit price = total price ÷ number of units.** To compare packages of different sizes, compare their unit prices: the lower unit price is the better buy, if you'll actually use it all.\n\nExample: 12 oz for \\$3.60 is $3.60 \\div 12 = 0.30$ per ounce; 20 oz for \\$5.40 is \\$0.27 per ounce, so the bigger package is cheaper per ounce. Many shelf tags show the unit price for you.",
  gen(r, level) {
    const prod = r.pick([["cereal", "oz"], ["juice", "fl oz"], ["rice", "lb"], ["pasta", "oz"], ["yogurt", "oz"], ["laundry soap", "fl oz"], ["granola bars", "bars"]]);
    if (level <= 2) {
      const units = r.int(2, 12) * (level === 1 ? 1 : 2), per = level === 1 ? r.int(1, 6) : r.int(10, 95) / 100;
      const price = r2(units * per);
      return { q: `A package of ${prod[0]} has **${units} ${prod[1]}** and costs **${usd(price)}**. What is the price per ${prod[1] === "bars" ? "bar" : prod[1]}?`, a: cash(per), keypad: "money",
        hints: ["Unit price = price ÷ units.", `${usd(price)} ÷ ${units}`], steps: [`${usd(price)} ÷ ${units} = **${usd(per)}** per ${prod[1] === "bars" ? "bar" : prod[1]}.`], data: { pkgs: [[units, price]], ask: "unit" } };
    }
    if (level === 4) {
      let units, price, t = 0;
      do { units = r.int(6, 64); price = amt(r, 1, 12); } while (nearHalf((100 * price) / units) && ++t < 40);
      const up = r2(price / units);
      return { q: `A ${prod[0]} package has **${units} ${prod[1]}** for **${usd(price)}**. What is the unit price per ${prod[1] === "bars" ? "bar" : prod[1]}? Round to the nearest cent.`, a: cash(up), keypad: "money",
        hints: ["Divide price by units.", "Round to two decimal places."], steps: [`${usd(price)} ÷ ${units} ≈ ${fmt(price / units, 4)} → **${usd(up)}**.`], data: { pkgs: [[units, price]], ask: "unitRound" } };
    }
    const k = level === 3 ? 2 : 3;
    let pkgs, t = 0;
    do {
      pkgs = Array.from({ length: k }, () => { const u = r.int(4, 48); return [u, amt(r, Math.max(1, u * 0.08), u * 0.4)]; });
      const ups = pkgs.map(([u, pr]) => pr / u).sort((a, b) => a - b);
      if (ups[1] - ups[0] > 0.006 && new Set(pkgs.map((x) => x[0])).size === k) break;
    } while (++t < 60);
    const labels = pkgs.map(([u, pr], i) => `Package ${"ABC"[i]}: ${u} ${prod[1]} for ${usd(pr)}`);
    const best = pkgs.map(([u, pr]) => pr / u).reduce((bi, v, i, a) => (v < a[bi] ? i : bi), 0);
    const res = mc(r, { q: `Which package of ${prod[0]} is the better buy (lowest price per ${prod[1] === "bars" ? "bar" : prod[1]})?`, correct: labels[best], wrongs: labels.filter((_, i) => i !== best), n: k,
      hints: ["Find the unit price of each package.", "The lowest unit price is the better buy."], steps: [...pkgs.map(([u, pr], i) => `${"ABC"[i]}: ${usd(pr)} ÷ ${u} ≈ ${usd(pr / u)} (${fmt(pr / u, 4)}).`), `**Answer:** ${labels[best]}`], data: { pkgs, ask: "best" } });
    res.data.labels = labels;
    return res;
  },
};

G["fl.discount"] = {
  lesson: (p = {}) => (p.mode === "tip"
    ? "In many places it's customary to leave a **tip** for restaurant service, often 15% to 20% of the bill.\n\n**Tip = bill × tip rate.** 10% is easy: move the decimal point one place left (\\$46.00 → \\$4.60). 20% is double 10%. 15% is 10% plus half of 10%.\n\nTo split a bill fairly, add the tip to the bill and divide by the number of people."
    : "A **discount** lowers the price. For a percent off: **discount = price × percent**, and **sale price = price − discount** (or price × (1 − percent)).\n\nExample: 25% off \\$48: the discount is $48 \\times 0.25 = 12$, so the sale price is \\$36.\n\nTwo discounts in a row (\"30% off, then an extra 10% off\") are applied one after the other: the second discount is taken from the already-reduced price, so it is **not** the same as 40% off."),
  gen(r, level, p = {}) {
    const name = who(r);
    if (p.mode === "tip") {
      const tipPct = L(level, [10, 20, 15, 18, r.pick([15, 18, 20])]);
      let bill, t = 0;
      do { bill = level <= 2 ? r.int(10, 90) : amt(r, 18, 140); } while ((nearHalf((bill * tipPct) / 100, 2)) && ++t < 40);
      const tip = r2((bill * tipPct) / 100);
      if (level <= 3) return { q: `${name}'s restaurant bill is **${usd(bill)}**. How much is a **${tipPct}%** tip? Round to the nearest cent.`, a: cash(tip), keypad: "money",
        hints: ["Tip = bill × rate.", tipPct === 15 ? "15% = 10% + 5% (half of 10%)." : `${tipPct}% = ${fmt(tipPct / 100)}.`], steps: [`${usd(bill)} × ${fmt(tipPct / 100)} = **${usd(tip)}**.`], data: { bill, tipPct, ask: "tip" } };
      if (level === 4) return { q: `A bill is **${usd(bill)}**. ${name} leaves an **${tipPct}%** tip. What is the total paid? Round the tip to the nearest cent.`, a: cash(bill + tip), keypad: "money",
        hints: ["Find the tip first.", "Add it to the bill."], steps: [`Tip: ${usd(tip)}.`, `Total: ${usd(bill)} + ${usd(tip)} = **${usd(bill + tip)}**.`], data: { bill, tipPct, ask: "total" } };
      const people = r.int(2, 6);
      const share = r2((bill + tip) / people);
      return { q: `${people} friends share a bill of **${usd(bill)}** and add a **${tipPct}%** tip (rounded to the nearest cent). If they split the total equally, how much does each person pay? Round to the nearest cent.`, a: cash(share), keypad: "money",
        hints: ["Find the tip and the total.", `Divide the total by ${people}.`], steps: [`Tip: ${usd(tip)}. Total: ${usd(bill + tip)}.`, `${usd(bill + tip)} ÷ ${people} ≈ **${usd(share)}**.`], data: { bill, tipPct, people, ask: "split" } };
    }
    const item = r.pick(["jacket", "pair of trainers", "video game", "lamp", "backpack", "bike helmet", "phone case"]);
    if (level <= 3) {
      const off = level === 1 ? r.pick([10, 20, 25, 50]) : r.pick([15, 20, 30, 35, 40]);
      let price, t = 0;
      do { price = level === 3 ? amt(r, 10, 120) : r.int(4, 40) * (level === 1 ? 4 : 1); } while (nearHalf((price * off) / 100, 2) && ++t < 40);
      const disc = r2((price * off) / 100);
      const askSale = level !== 2;
      return { q: `A ${item} costs **${usd(price)}** and is **${off}% off**. ${askSale ? "What is the sale price?" : "How much is the discount?"}${level === 3 ? " Round to the nearest cent." : ""}`, a: cash(askSale ? price - disc : disc), keypad: "money",
        hints: ["Discount = price × percent off.", askSale ? "Sale price = price − discount." : `${usd(price)} × ${fmt(off / 100)}`],
        steps: [`Discount: ${usd(price)} × ${fmt(off / 100)} = ${usd(disc)}.`, ...(askSale ? [`Sale price: ${usd(price)} − ${usd(disc)} = **${usd(price - disc)}**.`] : [])], data: { price, offs: [off], coupon: 0, ask: askSale ? "sale" : "disc" } };
    }
    const price = r.int(10, 60) * 2;
    if (level === 4) {
      const off = r.pick([10, 20, 25, 30]), coupon = r.pick([2, 3, 5, 10]);
      const after = r2(price * (1 - off / 100));
      return { q: `A ${item} costs **${usd(price)}**. It's **${off}% off**, and then ${name} uses a **${usd(coupon)} coupon** on the sale price. What does ${name} pay?`, a: cash(after - coupon), keypad: "money",
        hints: ["Apply the percent off first.", "Then subtract the coupon."], steps: [`Sale price: ${usd(price)} × ${fmt(1 - off / 100)} = ${usd(after)}.`, `After coupon: ${usd(after)} − ${usd(coupon)} = **${usd(after - coupon)}**.`], data: { price, offs: [off], coupon, ask: "coupon" } };
    }
    const o1 = r.pick([20, 25, 30, 40]), o2 = r.pick([10, 15, 20]);
    let p1 = r2(price * (1 - o1 / 100));
    const fin = r2(p1 * (1 - o2 / 100));
    return { q: `A ${item} costs **${usd(price)}**. It's **${o1}% off**, with an **extra ${o2}% off** the sale price at the register. What is the final price? Round to the nearest cent.`, a: cash(fin), keypad: "money",
      hints: ["Take the first discount, then take the second discount from the new price.", `It is not ${o1 + o2}% off!`], steps: [`After ${o1}% off: ${usd(price)} × ${fmt(1 - o1 / 100)} = ${usd(p1)}.`, `After extra ${o2}% off: ${usd(p1)} × ${fmt(1 - o2 / 100)} = **${usd(fin)}**.`], data: { price, offs: [o1, o2], coupon: 0, ask: "double" } };
  },
};

/* ============================================================ CREDIT & LOANS */
G["fl.card"] = {
  lesson: "If you don't pay a credit card in full, the card company charges **interest** on the balance.\n\nThe **monthly interest rate** is the **APR ÷ 12**. For 24% APR, the monthly rate is 2%. **Interest for the month = balance × monthly rate.**\n\nIf you make no payment, next month's interest is charged on the bigger balance, so debt can grow quickly. In these problems, interest is rounded to the nearest cent each month. Paying the full statement balance each month avoids purchase interest entirely.",
  gen(r, level) {
    const name = who(r);
    const bal = amt(r, 150, 2500), apr = r.pick([15, 18, 19.8, 21, 22.8, 24, 27]);
    const mr = apr / 12 / 100;
    if (level === 1) {
      const m = r.pick([1, 1.25, 1.5, 1.75, 2]);
      const I = r2((bal * m) / 100);
      return { q: `${name}'s credit card charges **${pct(m)} interest per month**. The balance is **${usd(bal)}**. How much interest is charged this month? Round to the nearest cent.`, a: cash(I), keypad: "money",
        hints: ["Interest = balance × monthly rate.", `${usd(bal)} × ${fmt(m / 100)}`], steps: [`${usd(bal)} × ${fmt(m / 100)} ≈ **${usd(I)}**.`], data: { bal, monthlyPct: m, ask: "m" } };
    }
    const I1 = r2(bal * mr);
    if (level === 2) return { q: `A credit card has an APR of **${pct(apr)}** and a balance of **${usd(bal)}**. How much interest is charged for one month? Round to the nearest cent.`, a: cash(I1), keypad: "money",
      hints: [`Monthly rate = ${pct(apr)} ÷ 12 = ${fmt(apr / 12, 4)}%.`, "Interest = balance × monthly rate."], steps: [`Monthly rate: ${fmt(apr / 12, 4)}%.`, `${usd(bal)} × ${fmt(mr, 6)} ≈ **${usd(I1)}**.`], data: { bal, apr, ask: "one" } };
    if (level === 3) {
      const buy = amt(r, 10, 200);
      return { q: `A card has an APR of **${pct(apr)}** and a balance of **${usd(bal)}**. One month's interest is added, and ${name} also makes a **${usd(buy)}** purchase. No payment is made. What is the new balance? Round interest to the nearest cent.`, a: cash(bal + I1 + buy), keypad: "money",
        hints: ["Find one month's interest (APR ÷ 12).", "Add the interest and the purchase to the balance."], steps: [`Interest: ${usd(I1)}.`, `New balance: ${usd(bal)} + ${usd(I1)} + ${usd(buy)} = **${usd(bal + I1 + buy)}**.`], data: { bal, apr, buy, ask: "buy" } };
    }
    if (level === 4) {
      const b1 = r2(bal + I1), I2 = r2(b1 * mr), b2 = r2(b1 + I2);
      return { q: `A card with **${pct(apr)} APR** has a balance of **${usd(bal)}**. If ${name} makes no payments or purchases for **2 months**, what will the balance be? Interest is added monthly, rounded to the nearest cent.`, a: cash(b2), keypad: "money",
        hints: ["Month 1: add interest on the balance.", "Month 2: add interest on the new, bigger balance."], steps: [`Month 1: ${usd(bal)} + ${usd(I1)} = ${usd(b1)}.`, `Month 2: ${usd(b1)} + ${usd(I2)} = **${usd(b2)}**.`], data: { bal, apr, months: 2, ask: "two" } };
    }
    const minPay = Math.max(25, r2(bal * 0.03));
    const after = r2(bal - minPay), I = r2(after * mr), next = r2(after + I);
    return { q: `A card with **${pct(apr)} APR** has a balance of **${usd(bal)}**. The minimum payment is **3% of the balance (to the nearest cent) or \\$25, whichever is greater**. ${name} pays only the minimum, then a month of interest is added (rounded to the nearest cent). What is the new balance?`, a: cash(next), keypad: "money",
      hints: [`3% of ${usd(bal)} = ${usd(r2(bal * 0.03))}; compare with \\$25.`, "Subtract the payment, then add a month's interest."], steps: [`Minimum: ${usd(minPay)}.`, `After payment: ${usd(after)}.`, `Interest: ${usd(I)}.`, `New balance: **${usd(next)}**.`], data: { bal, apr, ask: "min" } };
  },
};

const payment = (P, aprPct, n) => { const i = aprPct / 100 / 12; return i === 0 ? P / n : (P * i) / (1 - (1 + i) ** -n); };
G["fl.loan"] = {
  lesson: (p = {}) => (p.mode === "formula"
    ? "A fixed-rate installment loan is paid back in equal monthly payments. The payment is\n\n**M = P × i ÷ (1 − (1 + i)^{−n})**,\n\nwhere P is the amount borrowed, i is the monthly rate (APR ÷ 12 as a decimal) and n is the number of monthly payments.\n\nThe **total paid** is M × n, and the **total interest** is M × n − P. Longer loans have smaller payments but usually much more total interest."
    : "When you borrow money, you pay it back plus **interest**. The **total cost** of a loan shows how much the borrowing really costs.\n\n**Total paid = monthly payment × number of payments.** **Interest paid = total paid − amount borrowed.** If you also made a **down payment**, the total cost of the purchase is down payment + total of the loan payments.\n\nComparing loans by total cost, not just the monthly payment, avoids surprises."),
  gen(r, level, p = {}) {
    const name = who(r);
    const thing = r.pick(["a used car", "a laptop", "new furniture", "a motorbike", "a home repair"]);
    if (p.mode === "formula") {
      const [n, lo, hi] = L(level, [[12, 1000, 5000], [36, 5000, 20000], [60, 10000, 35000], [48, 8000, 30000], [360, 150000, 400000]]);
      let P, apr, M, t = 0;
      do { P = r.int(lo / 100, hi / 100) * 100; apr = r.pick([3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9]); M = payment(P, apr, n); } while (nearHalf(M, 2) && ++t < 40);
      const Mr = r2(M);
      if (level === 4) {
        const tot = r2(Mr * n - P);
        return { q: `${name} borrows **${usd(P)}** at **${pct(apr)} APR** for **${n} months**. Find the monthly payment (rounded to the nearest cent), then the **total interest** paid over the loan.`, a: cash(tot), keypad: "money",
          hints: ["M = P·i ÷ (1 − (1 + i)^(−n)), with i = APR ÷ 12.", "Total interest = M × n − P."], steps: [`i = ${fmt(apr / 1200, 6)}; M ≈ ${usd(Mr)}.`, `Total paid: ${usd(Mr)} × ${n} = ${usd(Mr * n)}.`, `Interest: ${usd(Mr * n)} − ${usd(P)} = **${usd(tot)}**.`], data: { P, apr, n, ask: "interest" } };
      }
      return { q: `${name} borrows **${usd(P)}** at **${pct(apr)} APR** for **${n} months**${n === 360 ? " (a 30-year mortgage)" : ""}. What is the monthly payment? Round to the nearest cent.`, a: cash(Mr), keypad: "money",
        hints: ["M = P·i ÷ (1 − (1 + i)^(−n)).", `i = ${pct(apr)} ÷ 12 = ${fmt(apr / 1200, 6)}, n = ${n}.`], steps: [`i = ${fmt(apr / 1200, 6)}.`, `M = ${P} × ${fmt(apr / 1200, 6)} ÷ (1 − (1 + ${fmt(apr / 1200, 6)})^{−${n}}) ≈ **${usd(Mr)}**.`], data: { P, apr, n, ask: "M" } };
    }
    const n = r.pick([12, 24, 36, 48]);
    const P = r.int(10, 150) * 100;
    const M = r2(r.int(Math.ceil((P * 1.02) / n), Math.floor((P * 1.25) / n)) + r.int(0, 99) / 100);
    if (level <= 2) {
      const tot = r2(M * n);
      return { q: `${name} borrows **${usd(P)}** for ${thing} and repays **${usd(M)} a month for ${n} months**. ${level === 1 ? "How much is paid back in total?" : "How much interest is paid?"}`, a: cash(level === 1 ? tot : tot - P), keypad: "money",
        hints: ["Total paid = monthly payment × number of months.", ...(level === 2 ? ["Interest = total paid − amount borrowed."] : [])], steps: [`Total: ${usd(M)} × ${n} = ${usd(tot)}.`, ...(level === 2 ? [`Interest: ${usd(tot)} − ${usd(P)} = **${usd(tot - P)}**.`] : [])], data: { P, M, n, down: 0, ask: level === 1 ? "total" : "interest" } };
    }
    if (level === 3) {
      const down = r.int(5, 30) * 50;
      return { q: `${name} buys ${thing}, paying **${usd(down)} down** and then **${usd(M)} a month for ${n} months**. What is the total cost of the purchase?`, a: cash(down + M * n), keypad: "money",
        hints: ["Find the total of the monthly payments.", "Add the down payment."], steps: [`Payments: ${usd(M)} × ${n} = ${usd(M * n)}.`, `Total: ${usd(down)} + ${usd(M * n)} = **${usd(down + M * n)}**.`], data: { P, M, n, down, ask: "withDown" } };
    }
    const n2 = n === 48 ? 24 : n + 12;
    const M2 = r2(r.int(Math.ceil((P * 1.02) / n2), Math.floor((P * 1.25) / n2)) + r.int(0, 99) / 100);
    const t1 = r2(M * n), t2 = r2(M2 * n2);
    if (level === 4) return { q: `To borrow **${usd(P)}**, Offer A is **${usd(M)}/month for ${n} months** and Offer B is **${usd(M2)}/month for ${n2} months**. What is the difference in total amount paid between the two offers?`, a: cash(Math.abs(t1 - t2)), keypad: "money",
      hints: ["Find each offer's total paid.", "Subtract the smaller total from the larger."], steps: [`A: ${usd(M)} × ${n} = ${usd(t1)}.`, `B: ${usd(M2)} × ${n2} = ${usd(t2)}.`, `Difference: **${usd(Math.abs(t1 - t2))}**.`], data: { offers: [[M, n], [M2, n2]], ask: "compare" } };
    const apr = r.pick([5, 6, 7, 8, 9, 10, 12]);
    let Mx = payment(P, apr, n), t = 0, PP = P;
    while (nearHalf(Mx, 2) && ++t < 20) { PP += 100; Mx = payment(PP, apr, n); }
    return { q: `${name} borrows **${usd(PP)}** at **${pct(apr)} APR** for **${n} months**. Use M = P·i ÷ (1 − (1 + i)^(−n)) with i = APR ÷ 12. What is the monthly payment? Round to the nearest cent.`, a: cash(r2(Mx)), keypad: "money",
      hints: [`i = ${fmt(apr / 1200, 6)}.`, "Substitute P, i and n into the formula."], steps: [`M ≈ **${usd(r2(Mx))}**.`], data: { P: PP, apr, n, ask: "M" } };
  },
};

G["fl.amort"] = {
  lesson: (p = {}) => (p.mode === "schedule"
    ? "An **amortisation schedule** shows how each payment splits into **interest** and **principal**.\n\nEach month: interest = balance × i (i = APR ÷ 12); principal = payment − interest; new balance = balance − principal. Early payments are mostly interest; later ones are mostly principal.\n\nThe balance after k payments has a closed form: **B_k = P(1 + i)^k − M[(1 + i)^k − 1] ÷ i**. In these problems, use the payment M rounded to the nearest cent and don't round in between steps."
    : "Each loan payment covers that month's **interest** first; the rest pays down the **principal** (the amount still owed).\n\n1. Interest = balance × monthly rate (APR ÷ 12), rounded to the nearest cent. 2. Principal paid = payment − interest. 3. New balance = old balance − principal paid.\n\nRepeat for each month. Because the balance shrinks, the interest part shrinks too and more of each payment goes to principal."),
  gen(r, level, p = {}) {
    const name = who(r);
    if (p.mode === "schedule") {
      const n = r.pick([36, 48, 60, 120, 180]);
      let P, apr, M, t = 0;
      do { P = r.int(50, 400) * 100; apr = r.pick([4, 4.5, 5, 5.5, 6, 6.5, 7, 8]); M = r2(payment(P, apr, n)); } while (nearHalf(payment(P, apr, n), 2) && ++t < 40);
      const i = apr / 1200;
      const Bk = (k) => P * (1 + i) ** k - (M * ((1 + i) ** k - 1)) / i;
      if (level === 1) return { q: `A loan of **${usd(P)}** at **${pct(apr)} APR** is repaid monthly over **${n} months**. What is the monthly payment? Round to the nearest cent.`, a: cash(M), keypad: "money",
        hints: ["M = P·i ÷ (1 − (1 + i)^(−n)).", `i = ${fmt(i, 6)}.`], steps: [`M ≈ **${usd(M)}**.`], data: { P, apr, n, ask: "M" } };
      if (level === 2) return { q: `A loan of **${usd(P)}** at **${pct(apr)} APR** for **${n} months** has a payment of **${usd(M)}**. What is the total interest paid over the life of the loan?`, a: cash(M * n - P), keypad: "money",
        hints: ["Total paid = M × n.", "Interest = total paid − P."], steps: [`${usd(M)} × ${n} = ${usd(M * n)}.`, `Interest: **${usd(M * n - P)}**.`], data: { P, apr, n, M, ask: "life" } };
      const k = level === 3 ? r.pick([6, 12, 24]) : 12;
      let v = level === 3 ? Bk(k) : level === 4 ? 12 * M - (P - Bk(12)) : null;
      if (level === 5) { const kk = r.int(2, 24); v = M - Bk(kk - 1) * i;
        return { q: `A **${usd(P)}** loan at **${pct(apr)} APR** with payment **${usd(M)}**. How much of payment number **${kk}** goes to principal? (Don't round between steps; round the answer to the nearest cent.)`, a: cash(r2(v)), keypad: "money",
          hints: [`Find the balance after ${kk - 1} payments with B = P(1+i)^k − M[(1+i)^k − 1]/i.`, "Principal part = M − balance × i."], steps: [`Balance after ${kk - 1}: ≈ ${usd(Bk(kk - 1))}.`, `Interest: ≈ ${usd(Bk(kk - 1) * i)}.`, `Principal: ${usd(M)} − ${usd(Bk(kk - 1) * i)} ≈ **${usd(r2(v))}**.`],
          data: { P, apr, M, k: kk, ask: "princ" } }; }
      return { q: level === 3 ? `A **${usd(P)}** loan at **${pct(apr)} APR** has monthly payments of **${usd(M)}**. What is the balance after **${k} payments**? (Don't round between steps; round the answer to the nearest cent.)`
        : `A **${usd(P)}** loan at **${pct(apr)} APR** has monthly payments of **${usd(M)}**. How much **interest** is paid during the first 12 payments? (Don't round between steps; round to the nearest cent.)`, a: cash(r2(v)), keypad: "money",
        hints: ["B_k = P(1 + i)^k − M[(1 + i)^k − 1] ÷ i.", level === 4 ? "Interest in year 1 = 12M − (principal repaid) = 12M − (P − B_12)." : `Use k = ${k}, i = ${fmt(i, 6)}.`],
        steps: [`B_${k} ≈ ${usd(Bk(k))}.`, ...(level === 4 ? [`Interest = 12 × ${usd(M)} − (${usd(P)} − ${usd(Bk(12))}) ≈ **${usd(r2(v))}**.`] : [`Balance ≈ **${usd(r2(v))}**.`])], data: { P, apr, M, k, ask: level === 3 ? "bal" : "yr1" } };
    }
    const n = r.pick([24, 36, 48, 60]);
    const P = r.int(30, 300) * 100, apr = r.pick([3, 4, 5, 6, 7, 8, 9]);
    const M = r2(payment(P, apr, n)), i = apr / 1200;
    const rows = [];
    let b = P;
    for (let k = 0; k < 3; k++) { const I = r2(b * i), pr = r2(M - I); const nb = r2(b - pr); rows.push([I, pr, nb]); b = nb; }
    const ask = L(level, ["I1", "P1", "B1", "B2", "B3"]);
    const val = { I1: rows[0][0], P1: rows[0][1], B1: rows[0][2], B2: rows[1][2], B3: rows[2][2] }[ask];
    const text = { I1: "How much of the **first** payment is interest", P1: "How much of the **first** payment goes to principal", B1: "What is the balance after the **first** payment", B2: "What is the balance after **two** payments", B3: "What is the balance after **three** payments" }[ask];
    const k = { I1: 1, P1: 1, B1: 1, B2: 2, B3: 3 }[ask];
    return { q: `${name} borrows **${usd(P)}** at **${pct(apr)} APR** with monthly payments of **${usd(M)}**. ${text}? Round each month's interest to the nearest cent.`, a: cash(val), keypad: "money",
      visual: { type: "table", head: ["Payment", "Interest", "Principal", "Balance"], rows: [["0", "", "", usdRaw(P)], ...rows.slice(0, k).map((_, j) => [String(j + 1), "?", "?", "?"])] },
      hints: [`Interest = balance × ${fmt(i, 6)} (APR ÷ 12).`, "Principal = payment − interest; new balance = balance − principal."],
      steps: rows.slice(0, k).map(([I, pr, nb], j) => `Payment ${j + 1}: interest ${usd(I)}, principal ${usd(pr)}, balance ${usd(nb)}.`).concat([`**Answer:** ${usd(val)}`]), data: { P, apr, M, ask } };
  },
};

G["fl.student"] = {
  lesson: "In the US, **unsubsidised** federal student loans start building interest from the day they're paid out, even while you're in school. (**Subsidised** loans, available based on financial need, don't charge interest while you're enrolled at least half time.)\n\nWith simple interest, a loan of P at rate r builds **P × r** interest per year. Unpaid interest is often **capitalised** at graduation: added to the balance, so you then pay interest on it too.\n\nA loan taken in year 1 of a 4-year course builds interest for 4 years; one taken in year 4 builds interest for about 1 year. After graduation the balance is usually repaid in monthly payments (often over 10 years).",
  gen(r, level) {
    const P = r.int(20, 75) * 100, rate = r.pick([4.5, 5, 5.5, 6, 6.5, 7]);
    if (level <= 3) {
      const yrs = level === 1 ? 1 : 4;
      const I = r2((P * rate * yrs) / 100);
      return { q: `A student takes an **unsubsidised** loan of **${usd(P)}** at **${pct(rate)}** simple interest and makes no payments during **${yrs} year${yrs > 1 ? "s" : ""}** of school. ${level === 3 ? "If the interest is capitalised, what is the balance at graduation?" : "How much interest builds up?"}`, a: cash(level === 3 ? P + I : I), keypad: "money",
        hints: ["Simple interest = P × r × t.", ...(level === 3 ? ["Capitalised: add the interest to the principal."] : [])], steps: [`Interest: ${usd(P)} × ${fmt(rate / 100)} × ${yrs} = ${usd(I)}.`, ...(level === 3 ? [`Balance: ${usd(P)} + ${usd(I)} = **${usd(P + I)}**.`] : [])], data: { loans: [[P, yrs]], rate, ask: level === 3 ? "bal" : "int" } };
    }
    const loans = [4, 3, 2, 1].map((y) => [r.int(20, 60) * 100, y]);
    const bal = r2(sum(loans.map(([a, y]) => a + (a * rate * y) / 100)));
    if (level === 4) return { q: `A student borrows an **unsubsidised** loan at the start of each year of a 4-year course: ${loans.map(([a], i) => `year ${i + 1} ${usd(a)}`).join(", ")}. The rate is **${pct(rate)}** simple interest, nothing is paid during school, and interest is capitalised at graduation (end of year 4). What is the total balance at graduation?`, a: cash(bal), keypad: "money",
      hints: ["Year 1's loan builds interest for 4 years, year 2's for 3, and so on.", "Add each loan plus its interest."], steps: [...loans.map(([a, y], i) => `Year ${i + 1}: ${usd(a)} + ${usd(a)} × ${fmt(rate / 100)} × ${y} = ${usd(a + (a * rate * y) / 100)}.`), `Total: **${usd(bal)}**.`], data: { loans, rate, ask: "bal" } };
    let M = payment(bal, rate, 120), t = 0;
    while (nearHalf(M, 2) && ++t < 5) M = payment(bal, rate, 120);
    return { q: `After graduation, a student owes **${usd(bal)}** at **${pct(rate)} APR** and repays it over a standard **10-year** plan (120 monthly payments). Use M = P·i ÷ (1 − (1 + i)^(−n)). What is the monthly payment? Round to the nearest cent.`, a: cash(r2(M)), keypad: "money",
      hints: [`i = ${pct(rate)} ÷ 12 = ${fmt(rate / 1200, 6)}, n = 120.`, "Substitute into the payment formula."], steps: [`M ≈ **${usd(r2(M))}**.`], data: { P: bal, rate, n: 120, ask: "M" } };
  },
};

/* ============================================================ INVESTING */
G["fl.inflation"] = {
  lesson: (p = {}) => (p.mode === "real"
    ? "**Nominal** returns are the raw percentage gains; **real** returns adjust for **inflation** (rising prices), showing the change in what your money can actually buy.\n\nQuick approximation: **real ≈ nominal − inflation**. Exact: **1 + real = (1 + nominal) ÷ (1 + inflation)**.\n\nExample: 7% nominal and 3% inflation: approximately 4% real; exactly $1.07 \\div 1.03 - 1 \\approx 3.88\\%$. To express a future amount in today's dollars, divide by $(1 + \\text{inflation})^t$."
    : "**Inflation** means prices in general rise over time, so each dollar buys a little less.\n\nIf prices rise by i% a year, something that costs P today will cost about **P × (1 + i)^t** in t years. A \\$50 item with 3% inflation costs $50 \\times 1.03 = 51.50$ next year.\n\nWorking backwards, the **purchasing power** of an amount X received in t years, in today's dollars, is **X ÷ (1 + i)^t**. Savings that earn less than inflation lose purchasing power."),
  gen(r, level, p = {}) {
    if (p.mode === "real") {
      const nom = r.pick([4, 5, 6, 7, 8, 9, 10]), inf = r.pick([1.5, 2, 2.5, 3, 3.5, 4]);
      if (level === 1) return { q: `An investment earns **${pct(nom)}** in a year when inflation is **${pct(inf)}**. Using the approximation, what is the real return?`, a: num(nom - inf), unit: "%",
        hints: ["Real ≈ nominal − inflation.", `${nom} − ${inf}`], steps: [`${nom} − ${inf} = **${fmt(nom - inf)}%** (approximately).`], data: { nom, inf, ask: "approx" } };
      if (level === 2) { const real = ((1 + nom / 100) / (1 + inf / 100) - 1) * 100;
        return { q: `Nominal return **${pct(nom)}**, inflation **${pct(inf)}**. What is the **exact** real return? Give a percent to two decimal places.`, a: num(r2(real), { tol: 0.0051 }), unit: "%",
          hints: ["1 + real = (1 + nominal) ÷ (1 + inflation).", `${fmt(1 + nom / 100)} ÷ ${fmt(1 + inf / 100)} − 1`], steps: [`${fmt(1 + nom / 100)} ÷ ${fmt(1 + inf / 100)} − 1 ≈ ${fmt(real / 100, 6)} → **${fmt(r2(real))}%**.`], data: { nom, inf, ask: "exact" } }; }
      const P = r.int(10, 100) * 100, t = r.int(5, 20);
      if (level === 3) { const v = (P * (1 + nom / 100) ** t) / (1 + inf / 100) ** t;
        return { q: `**${usd(P)}** grows at **${pct(nom)}** a year for **${t} years** while inflation averages **${pct(inf)}**. What is the final amount in **today's dollars**? Round to the nearest cent.`, a: cash(r2(v)), keypad: "money",
          hints: ["Grow it: P(1 + nominal)^t.", "Deflate it: divide by (1 + inflation)^t."], steps: [`${usd(P)} × ${fmt(1 + nom / 100)}^{${t}} ÷ ${fmt(1 + inf / 100)}^{${t}} ≈ **${usd(r2(v))}**.`], data: { P, nom, inf, t, ask: "realValue" } }; }
      if (level === 4) { const target = r.pick([2, 3, 4, 5]); const need = ((1 + target / 100) * (1 + inf / 100) - 1) * 100;
        return { q: `To earn a **${target}%** real return when inflation is **${pct(inf)}**, what nominal return is needed (exact)? Give a percent to two decimal places.`, a: num(r2(need), { tol: 0.0051 }), unit: "%",
          hints: ["1 + nominal = (1 + real)(1 + inflation).", `${fmt(1 + target / 100)} × ${fmt(1 + inf / 100)} − 1`], steps: [`${fmt(1 + target / 100)} × ${fmt(1 + inf / 100)} − 1 = ${fmt(need / 100, 6)} → **${fmt(r2(need))}%**.`], data: { target, inf, ask: "need" } }; }
      const S = r.int(30, 90) * 1000; const v = S / (1 + inf / 100) ** t;
      return { q: `A salary stays at **${usd(S)}** for **${t} years** while inflation averages **${pct(inf)}** a year. What is it worth at the end in today's dollars? Round to the nearest cent.`, a: cash(r2(v)), keypad: "money",
        hints: ["Divide by (1 + inflation)^t.", `${usd(S)} ÷ ${fmt(1 + inf / 100)}^${t}`], steps: [`${usd(S)} ÷ ${fmt(1 + inf / 100)}^{${t}} ≈ **${usd(r2(v))}**.`], data: { S, inf, t, ask: "salary" } };
    }
    const item = r.pick(["a movie ticket", "a loaf of bread", "a bike", "a concert ticket", "a pair of jeans", "a week of groceries"]);
    let P, i, t, v, tries = 0;
    const [tt, ask] = L(level, [[1, "price"], [2, "price"], [5, "price"], [r.int(3, 10), "more"], [r.int(5, 20), "power"]]);
    do { P = level === 5 ? r.int(10, 100) * 100 : amt(r, 3, 120); i = r.pick([2, 2.5, 3, 3.5, 4, 5, 6]); t = tt;
      v = ask === "power" ? P / (1 + i / 100) ** t : P * (1 + i / 100) ** t; } while ((nearHalf(v, 2) || nearHalf(v - P, 2)) && ++tries < 40);
    if (ask === "power") return { q: `With inflation of **${pct(i)}** a year, what will **${usd(P)}** received in **${t} years** be worth in today's dollars? Round to the nearest cent.`, a: cash(r2(v)), keypad: "money",
      hints: ["Today's value = future amount ÷ (1 + i)^t.", `${usd(P)} ÷ ${fmt(1 + i / 100)}^${t}`], steps: [`${usd(P)} ÷ ${fmt(1 + i / 100)}^{${t}} ≈ **${usd(r2(v))}**.`], data: { P, i, t, ask } };
    const val = ask === "more" ? r2(v - P) : r2(v);
    return { q: `${item[0].toUpperCase() + item.slice(1)} costs **${usd(P)}** today. If prices rise **${pct(i)}** a year, ${ask === "more" ? `how much **more** will it cost in **${t} years**` : `what will it cost in **${t} year${t > 1 ? "s" : ""}**`}? Round to the nearest cent.`, a: cash(val), keypad: "money",
      hints: ["Future price = P × (1 + i)^t.", ask === "more" ? "Then subtract today's price." : `${usd(P)} × ${fmt(1 + i / 100)}^${t}`],
      steps: [`${usd(P)} × ${fmt(1 + i / 100)}^{${t}} ≈ ${usd(v)}.`, ask === "more" ? `Increase ≈ ${usd(v)} − ${usd(P)} = **${usd(val)}**.` : `About **${usd(val)}**.`], data: { P, i, t, ask } };
  },
};

G["fl.portfolio"] = {
  lesson: "**Diversification** means spreading money across different investments so that one bad result doesn't sink everything.\n\nThe return of a whole portfolio is the **weighted average** of its parts: multiply each investment's share (as a decimal) by its return, then add. A portfolio that is 60% stocks returning 8% and 40% bonds returning 3% returns $0.6 \\times 8 + 0.4 \\times 3 = 6\\%$.\n\nThe returns here are made-up examples for practising the maths, not predictions or advice.",
  gen(r, level) {
    const assets = ["a stock fund", "a bond fund", "an international fund", "a real-estate fund", "cash savings"];
    if (level === 4) {
      const parts = r.sample(assets, 3).map((a) => [a, r.int(4, 40) * 50, r.int(-10, 15)]);
      const end = r2(sum(parts.map(([, v, ret]) => v * (1 + ret / 100))));
      return { q: `An example portfolio holds ${parts.map(([a, v]) => `${usd(v)} in ${a}`).join(", ")}. Over a year the returns are ${parts.map(([a, , ret]) => `${a} ${ret}%`).join(", ")}. What is the portfolio worth at the end?`, a: cash(end), keypad: "money",
        hints: ["New value of each part = amount × (1 + return).", "Add the new values."], steps: [...parts.map(([a, v, ret]) => `${a}: ${usd(v)} × ${fmt(1 + ret / 100)} = ${usd(v * (1 + ret / 100))}.`), `Total: **${usd(end)}**.`], data: { parts, ask: "value" } };
    }
    const k = L(level, [2, 2, 3, 0, 4]);
    let w;
    if (level === 1) w = [50, 50];
    else { for (let t = 0; t < 50; t++) { w = Array.from({ length: k - 1 }, () => r.int(1, 7) * 10); if (sum(w) < 100) break; } if (sum(w) >= 100) w = Array(k - 1).fill(Math.floor(90 / k / 10) * 10); w.push(100 - sum(w)); }
    const rets = w.map(() => (level === 5 ? r.int(-8, 14) : r.int(1, 12)));
    const pr = sum(w.map((x, i) => (x * rets[i]) / 100));
    const names = r.sample(assets, k);
    return { q: `An example portfolio is ${names.map((a, i) => `**${w[i]}%** in ${a} (return ${rets[i]}%)`).join(", ")}. What is the portfolio's overall return for the year? Give a percent to two decimal places if needed.`, a: num(r2(pr), { tol: 0.0051 }), unit: "%",
      visual: { type: "finlit-budget", labels: names, values: w, kind: "pie", title: "Portfolio mix" },
      hints: ["Weighted average: share × return for each part.", names.map((a, i) => `${fmt(w[i] / 100)} × ${rets[i]}`).join(" + ")], steps: [`${names.map((a, i) => `${fmt(w[i] / 100)} × ${rets[i]}`).join(" + ")} = **${fmt(r2(pr))}%**.`], data: { w, rets, ask: "ret" } };
  },
};

G["fl.rule72"] = {
  lesson: "The **Rule of 72** is a mental-maths shortcut: money growing at r% a year (compounded) roughly **doubles in 72 ÷ r years**.\n\nAt 6%, money doubles in about $72 \\div 6 = 12$ years; at 8%, about 9 years. It works backwards too: to double in 10 years you need about 7.2% a year.\n\nThe exact doubling time is **ln 2 ÷ ln(1 + r)**. The rule is close for rates between about 4% and 12%.",
  gen(r, level) {
    if (level === 1) { const rate = r.pick([2, 3, 4, 6, 8, 9, 12]);
      return { q: `Using the Rule of 72, about how many years does it take money to double at **${rate}%** a year?`, a: num(72 / rate), unit: "years", hints: ["Years ≈ 72 ÷ rate.", `72 ÷ ${rate}`], steps: [`72 ÷ ${rate} = **${72 / rate}** years.`], data: { rate, ask: "years" } }; }
    if (level === 2) { let rate, t = 0; do { rate = r.pick([5, 7, 10, 11, 5.5, 7.5]); } while (nearHalf(72 / rate, 1) && ++t < 10);
      return { q: `Using the Rule of 72, about how many years to double at **${pct(rate)}**? Round to one decimal place.`, a: num(roundTo(72 / rate, 1), { tol: 0.051 }), unit: "years", hints: ["Years ≈ 72 ÷ rate.", `72 ÷ ${rate}`], steps: [`72 ÷ ${rate} ≈ **${fmt(roundTo(72 / rate, 1))}** years.`], data: { rate, ask: "years1" } }; }
    if (level === 3) { const yrs = r.pick([6, 8, 9, 12, 18, 24]);
      return { q: `Using the Rule of 72, what yearly rate would double money in about **${yrs} years**?`, a: num(72 / yrs), unit: "%", hints: ["Rate ≈ 72 ÷ years.", `72 ÷ ${yrs}`], steps: [`72 ÷ ${yrs} = **${72 / yrs}%**.`], data: { yrs, ask: "rate" } }; }
    if (level === 4) { const rate = r.pick([6, 8, 9, 12]), d = 72 / rate, k = r.int(2, 4), P = r.int(1, 20) * 500;
      return { q: `At **${rate}%** a year, money doubles about every ${d} years (Rule of 72). Roughly how much will **${usd(P)}** grow to in **${d * k} years**?`, a: cash(P * 2 ** k), keypad: "money",
        hints: [`${d * k} years is ${k} doubling periods.`, `Double ${usd(P)} ${k} times.`], steps: [`${d * k} ÷ ${d} = ${k} doublings.`, `${usd(P)} × 2^{${k}} = **${usd(P * 2 ** k)}**.`], data: { rate, k, P, ask: "grow" } }; }
    let rate, ex, t = 0; do { rate = r.pick([3, 4, 5, 6, 7, 8, 9, 10, 12]); ex = Math.log(2) / Math.log(1 + rate / 100); } while (nearHalf(ex, 1) && ++t < 10);
    return { q: `What is the **exact** doubling time at **${rate}%** compounded yearly, using ln 2 ÷ ln(1 + r)? Round to one decimal place.`, a: num(roundTo(ex, 1), { tol: 0.051 }), unit: "years",
      hints: ["Exact time = ln 2 ÷ ln(1 + r), r as a decimal.", `ln 2 ÷ ln ${fmt(1 + rate / 100)}`], steps: [`ln 2 ÷ ln ${fmt(1 + rate / 100)} ≈ ${fmt(ex, 4)} → **${fmt(roundTo(ex, 1))}** years (Rule of 72 gives ${fmt(72 / rate, 2)}).`], data: { rate, ask: "exact" } };
  },
};

G["fl.stock"] = {
  lesson: "When you sell an investment, your **gain** (or loss) is the selling value minus the buying cost.\n\n**Gain = (sell price − buy price) × number of shares.** **Percent return = gain ÷ cost × 100.** If the company also paid **dividends**, the **total return** includes them: (gain + dividends) ÷ cost × 100.\n\nA negative return is a loss. Past returns don't predict future ones; the examples here are for practising the calculation only.",
  gen(r, level) {
    const sh = r.int(5, 200), buy = amt(r, 8, 150);
    let sell = r2(buy * (1 + r.int(level === 5 ? -40 : 2, level === 5 ? -5 : 60) / 100));
    if (sell === buy) sell = r2(buy + 1);
    const gain = r2((sell - buy) * sh), cost = r2(buy * sh);
    if (level === 1) return { q: `A share bought for **${usd(buy)}** is sold for **${usd(sell)}**. What is the gain per share?`, a: cash(sell - buy), keypad: "money",
      hints: ["Gain = sell − buy.", `${usd(sell)} − ${usd(buy)}`], steps: [`${usd(sell)} − ${usd(buy)} = **${usd(sell - buy)}**.`], data: { buy, sell, sh: 1, ask: "per" } };
    if (level === 2) return { q: `An investor buys **${sh} shares** at **${usd(buy)}** and sells them at **${usd(sell)}**. What is the total gain?`, a: cash(gain), keypad: "money",
      hints: ["Gain per share × number of shares.", `(${usd(sell)} − ${usd(buy)}) × ${sh}`], steps: [`Per share: ${usd(sell - buy)}.`, `× ${sh} = **${usd(gain)}**.`], data: { buy, sell, sh, ask: "total" } };
    const div = level === 4 ? amt(r, 0.2, 3) : 0;
    let ret = ((gain + div * sh) / cost) * 100;
    let tries = 0;
    while (nearHalf(ret, 1) && ++tries < 10) { sell = r2(sell + 0.01); ret = (((sell - buy) * sh + div * sh) / cost) * 100; }
    const g2 = r2((sell - buy) * sh);
    return { q: `An investor buys **${sh} shares** at **${usd(buy)}** and sells at **${usd(sell)}**${div ? `, receiving **${usd(div)} per share** in dividends along the way` : ""}. What is the ${div ? "total " : ""}percent return? Round to one decimal place${level === 5 ? " (a loss is negative)" : ""}.`, a: num(roundTo(ret, 1), { tol: 0.051 }), unit: "%",
      hints: [`Cost: ${sh} × ${usd(buy)} = ${usd(cost)}.`, div ? "Return = (gain + dividends) ÷ cost × 100." : "Return = gain ÷ cost × 100."], steps: [`Gain: ${usd(g2)}${div ? `; dividends: ${usd(div * sh)}` : ""}.`, `${fmt(r2(g2 + div * sh))} ÷ ${fmt(cost)} × 100 ≈ **${roundTo(ret, 1).toFixed(1)}%**.`], data: { buy, sell, sh, div, ask: "pct" } };
  },
};

G["fl.match"] = {
  lesson: "Many employers **match** part of what you put into a workplace retirement plan such as a 401(k).\n\nA typical rule: \"**50% match on contributions up to 6% of salary**\". If you earn \\$50,000 and contribute 6% (\\$3,000), the employer adds 50% of \\$3,000 = \\$1,500. If you contribute 8%, the match still only applies to the first 6%. If you contribute 4%, the match is 50% of 4%.\n\n**Employer match = salary × min(your %, cap %) × match rate.** Not contributing enough to get the full match leaves that extra money unclaimed.",
  gen(r, level) {
    const S = r.int(30, 120) * 1000;
    const [mRate, cap] = L(level, [[100, r.pick([3, 4, 5])], [50, 6], [r.pick([50, 100]), r.pick([4, 5, 6])], [r.pick([50, 100]), r.pick([4, 6])], [r.pick([50, 100]), r.pick([3, 4, 6])]]);
    const c = level === 3 ? r.int(1, cap - 1) : r.int(cap, cap + 4);
    const match = r2((S * Math.min(c, cap) * mRate) / 10000);
    const own = r2((S * c) / 100);
    const rule = `${mRate === 100 ? "matches 100% (dollar for dollar)" : "matches 50%"} of contributions up to **${cap}%** of salary`;
    if (level <= 3) return { q: `An employee earns **${usd(S)}** and contributes **${c}%** to a workplace retirement plan (a 401(k) in the US). The employer ${rule}. How much does the employer contribute in a year?`, a: cash(match), keypad: "money",
      hints: [`Only contributions up to ${cap}% are matched.`, `Match = ${usd(S)} × ${Math.min(c, cap)}% × ${mRate}%.`], steps: [`Matched part: ${Math.min(c, cap)}% of ${usd(S)} = ${usd((S * Math.min(c, cap)) / 100)}.`, `× ${mRate}% = **${usd(match)}**.`], data: { S, c, cap, mRate, ask: "match" } };
    if (level === 4) return { q: `An employee earns **${usd(S)}** and contributes **${c}%**. The employer ${rule}. What is the **total** going into the account in a year (employee + employer)?`, a: cash(own + match), keypad: "money",
      hints: ["Employee part = salary × their %.", "Add the employer match."], steps: [`Employee: ${usd(own)}.`, `Employer: ${usd(match)}.`, `Total: **${usd(own + match)}**.`], data: { S, c, cap, mRate, ask: "total" } };
    const per = r2((own + match) / 26);
    return { q: `An employee earns **${usd(S)}**, contributes **${c}%**, and the employer ${rule}. Pay is every two weeks (26 paychecks). How much goes into the account **per paycheck** in total? Round to the nearest cent.`, a: cash(per), keypad: "money",
      hints: ["Find the yearly total (employee + employer).", "Divide by 26."], steps: [`Yearly: ${usd(own)} + ${usd(match)} = ${usd(own + match)}.`, `÷ 26 ≈ **${usd(per)}**.`], data: { S, c, cap, mRate, ask: "per" } };
  },
};

/* ============================================================ NET WORTH */
G["fl.networth"] = {
  lesson: "**Net worth = total assets − total liabilities.**\n\nAssets are what you own (cash, savings, investments, a car's current value). Liabilities are what you owe (loans, credit card balances).\n\nTracking net worth once or twice a year shows whether you're moving in the right direction, whatever your starting point.",
  gen(r, level) {
    const A = [["Checking account", 100, 3000], ["Savings account", 200, 8000], ["Car (current value)", 2000, 15000], ["Investment account", 500, 12000], ["Laptop and phone", 300, 2000]];
    const Lb = [["Credit card balance", 100, 2500], ["Car loan", 1000, 9000], ["Student loan", 2000, 15000], ["Loan from family", 100, 1500]];
    const na = L(level, [2, 3, 3, 4, 5]), nl = L(level, [1, 1, 2, 2, 3]);
    let as, ls, t = 0;
    do { as = r.sample(A, na).map(([n, lo, hi]) => [n, level >= 3 ? amt(r, lo, hi) : r.int(lo / 50, hi / 50) * 50]); ls = r.sample(Lb, nl).map(([n, lo, hi]) => [n, level >= 3 ? amt(r, lo, hi) : r.int(lo / 50, hi / 50) * 50]); } while (sum(as.map((x) => x[1])) <= sum(ls.map((x) => x[1])) && ++t < 40);
    if (sum(as.map((x) => x[1])) <= sum(ls.map((x) => x[1]))) as[0][1] = r2(sum(ls.map((x) => x[1])) + 500);
    const ta = r2(sum(as.map((x) => x[1]))), tl = r2(sum(ls.map((x) => x[1])));
    return { q: "Use the table. What is this person's net worth?", a: cash(ta - tl), keypad: "money",
      visual: { type: "table", head: ["Item", "Asset", "Liability"], rows: [...as.map(([n, v]) => [n, usdRaw(v), ""]), ...ls.map(([n, v]) => [n, "", usdRaw(v)])] },
      hints: ["Add the assets; add the liabilities.", "Net worth = assets − liabilities."], steps: [`Assets: ${usd(ta)}.`, `Liabilities: ${usd(tl)}.`, `Net worth: ${usd(ta)} − ${usd(tl)} = **${usd(ta - tl)}**.`], data: { assets: as.map((x) => x[1]), liabs: ls.map((x) => x[1]) } };
  },
};

/* ============================================================ TAXES (fictional brackets) */
export const BRACKETS = [[0, 10000, 5], [10000, 40000, 10], [40000, 100000, 20], [100000, Infinity, 30]];
export const STD_DEDUCTION = 12000;
const taxOf = (inc) => { let t = 0; for (const [lo, hi, rt] of BRACKETS) if (inc > lo) t += ((Math.min(inc, hi) - lo) * rt) / 100; return r2(t); };
const BR_TABLE = { type: "table", head: ["Taxable income", "Rate on income in this band"], rows: [["\\$0 to \\$10,000", "5%"], ["\\$10,000 to \\$40,000", "10%"], ["\\$40,000 to \\$100,000", "20%"], ["over \\$100,000", "30%"]] };
G["fl.tax"] = {
  lesson: (p = {}) => "In a **progressive** income tax, income is split into **bands (brackets)**, and each band is taxed at its own rate. Higher income doesn't make *all* your income taxed at the higher rate: only the part inside each band.\n\nThese problems use the fictional country of **Examplia**: 5% on the first \\$10,000; 10% on income from \\$10,000 to \\$40,000; 20% from \\$40,000 to \\$100,000; and 30% above \\$100,000.\n\nExample: \\$50,000 → $0.05 \\times 10000 + 0.10 \\times 30000 + 0.20 \\times 10000 = 500 + 3000 + 2000 = 5500$." +
    (p.mode === "effective" ? "\n\nThe **marginal rate** is the rate on your *last* dollar (the top band you reach). The **effective rate** is total tax ÷ income × 100. Examplia also has a **standard deduction** of \\$12,000: taxable income = gross income − \\$12,000." : ""),
  gen(r, level, p = {}) {
    const name = who(r);
    const vis = BR_TABLE;
    if (p.mode === "effective") {
      if (level === 3) {
        const inc = r.int(1, 160) * 1000;
        const marg = BRACKETS.find(([lo, hi]) => inc > lo && inc <= hi)[2];
        return mc(r, { q: `In Examplia, ${name} has a taxable income of **${usd(inc)}**. What is ${name}'s **marginal** tax rate?`, correct: `${marg}%`, wrongs: ["5%", "10%", "20%", "30%"], n: 4, visual: vis,
          hints: ["The marginal rate is the rate of the highest band your income reaches.", "Find the band that contains the last dollar."], steps: [`${usd(inc)} is in the band taxed at ${marg}%.`, `**Answer:** ${marg}%`], data: { inc, ask: "marginal" } });
      }
      const gross = r.int(25, 180) * 1000;
      const ded = level >= 4;
      const taxable = ded ? gross - STD_DEDUCTION : gross;
      const tax = taxOf(taxable);
      if (level === 1 || level === 4) return { q: `In Examplia, ${name} has a ${ded ? "gross" : "taxable"} income of **${usd(gross)}**.${ded ? " Subtract the \\$12,000 standard deduction to get taxable income." : ""} How much income tax does ${name} owe?`, a: cash(tax), keypad: "money", visual: vis,
        hints: [ded ? `Taxable income: ${usd(gross)} − \\$12,000 = ${usd(taxable)}.` : "Tax each band separately.", "Add the tax from each band."], steps: [...(ded ? [`Taxable: ${usd(taxable)}.`] : []), ...bandSteps(taxable), `Tax: **${usd(tax)}**.`], data: { gross, ded, ask: "tax" } };
      let eff = (100 * tax) / gross, t = 0, g = gross;
      while (nearHalf(eff, 1) && ++t < 20) { g += 1000; eff = (100 * taxOf(ded ? g - STD_DEDUCTION : g)) / g; }
      const tx = taxOf(ded ? g - STD_DEDUCTION : g);
      return { q: `In Examplia, ${name}'s ${ded ? "gross income" : "taxable income"} is **${usd(g)}**${ded ? " (standard deduction \\$12,000)" : ""}. What is the **effective** tax rate (total tax ÷ ${ded ? "gross " : ""}income)? Give a percent to one decimal place.`, a: num(roundTo(eff, 1), { tol: 0.051 }), unit: "%", visual: vis,
        hints: ["Find the total tax first.", "Effective rate = tax ÷ income × 100."], steps: [...(ded ? [`Taxable: ${usd(g - STD_DEDUCTION)}.`] : []), ...bandSteps(ded ? g - STD_DEDUCTION : g), `Tax: ${usd(tx)}.`, `${fmt(tx)} ÷ ${g} × 100 ≈ **${fmt(roundTo(eff, 1))}%**.`], data: { gross: g, ded, ask: "eff" } };
    }
    const [lo, hi] = L(level, [[2, 10], [11, 40], [41, 100], [101, 200], [15, 150]]);
    const inc = r.int(lo, hi) * 1000;
    const tax = taxOf(inc);
    if (level <= 4) return { q: `In Examplia, ${name} has a taxable income of **${usd(inc)}**. Using the tax table, how much income tax is owed?`, a: cash(tax), keypad: "money", visual: vis,
      hints: ["Split the income into the bands.", "Multiply each band's amount by its rate, then add."], steps: [...bandSteps(inc), `Tax: **${usd(tax)}**.`], data: { gross: inc, ded: false, ask: "tax" } };
    let eff = (100 * tax) / inc, g = inc, t = 0;
    while (nearHalf(eff, 1) && ++t < 20) { g += 1000; eff = (100 * taxOf(g)) / g; }
    return { q: `In Examplia, ${name} has a taxable income of **${usd(g)}**. What percent of the income is paid in tax (the effective rate)? Round to one decimal place.`, a: num(roundTo(eff, 1), { tol: 0.051 }), unit: "%", visual: vis,
      hints: ["Find the total tax using the bands.", "Divide the tax by the income and multiply by 100."], steps: [...bandSteps(g), `Tax: ${usd(taxOf(g))}.`, `${fmt(taxOf(g))} ÷ ${g} × 100 ≈ **${fmt(roundTo(eff, 1))}%**.`], data: { gross: g, ded: false, ask: "eff" } };
  },
};
function bandSteps(inc) {
  const out = [];
  for (const [lo, hi, rt] of BRACKETS) if (inc > lo) { const part = Math.min(inc, hi) - lo; out.push(`${rt}% of ${usd(part)} (${usd(lo)} to ${hi === Infinity ? usd(inc) : usd(Math.min(inc, hi))}) = ${usd((part * rt) / 100)}.`); }
  return out;
}

/* ============================================================ INSURANCE */
G["fl.insurance"] = {
  lesson: (p = {}) => "Health insurance cost-sharing works in layers:\n\n**Copay**: a fixed fee for certain services (for example \\$25 per doctor visit or \\$10 per prescription). **Deductible**: what you pay for covered care before the plan starts sharing costs. **Coinsurance**: after the deductible, you pay a percentage (for example 20%) and the plan pays the rest. **Out-of-pocket maximum**: the most you'll pay in a year for covered care; after that the plan pays 100%.\n\nFor a bill B with deductible D and coinsurance c (and nothing paid yet): you pay **D + c × (B − D)** if B > D, or all of B if B ≤ D, but never more than the out-of-pocket maximum." +
    (p.mode === "coins" ? "\n\nThe **premium** is separate: it's what you pay every month just to have the plan. **Total yearly cost = 12 × monthly premium + what you pay for care.** A plan with a low premium often has a high deductible, and vice versa." : ""),
  gen(r, level, p = {}) {
    const name = who(r);
    const D = r.pick([500, 1000, 1500, 2000, 2500]), c = r.pick([10, 20, 25, 30]), oop = D + r.pick([2000, 3000, 4000]);
    const youPay = (B, Drem = D, max = oop) => Math.min(B <= Drem ? B : Drem + (c * (B - Drem)) / 100, max);
    if (p.mode === "coins") {
      if (level === 1) { const B = r.int(Math.ceil(D / 100) + 2, 120) * 100; return { q: `${name}'s plan has a **${usd(D)}** deductible and **${c}%** coinsurance. Nothing has been paid yet this year. A covered hospital bill is **${usd(B)}**. How much does ${name} pay?`, a: cash(youPay(B, D, Infinity)), keypad: "money",
        hints: ["Pay the deductible first.", `Then ${c}% of the rest.`], steps: [`${usd(D)} + ${c}% × (${usd(B)} − ${usd(D)}) = ${usd(D)} + ${usd((c * (B - D)) / 100)} = **${usd(youPay(B, D, Infinity))}**.`], data: { B, D, met: 0, c, oop: null, ask: "pay" } }; }
      if (level === 2) { const met = r.int(1, D / 100 - 1) * 100, B = r.int(Math.ceil(D / 100), 80) * 100; const pay = youPay(B, D - met, Infinity);
        return { q: `${name}'s plan: **${usd(D)}** deductible, **${c}%** coinsurance. ${name} has already paid **${usd(met)}** toward the deductible this year. A new covered bill is **${usd(B)}**. How much does ${name} pay for it?`, a: cash(pay), keypad: "money",
          hints: [`Deductible left: ${usd(D)} − ${usd(met)} = ${usd(D - met)}.`, "Pay what's left of the deductible, then coinsurance on the rest."], steps: [`Remaining deductible: ${usd(D - met)}.`, B <= D - met ? `The bill is within the remaining deductible: **${usd(pay)}**.` : `${usd(D - met)} + ${c}% × ${usd(B - (D - met))} = **${usd(pay)}**.`], data: { B, D, met, c, oop: null, ask: "pay" } }; }
      if (level === 3) { const B = r.int(Math.ceil((oop * 1.2) / 1000), 90) * 1000; const pay = youPay(B);
        return { q: `${name}'s plan: **${usd(D)}** deductible, **${c}%** coinsurance, out-of-pocket maximum **${usd(oop)}**. Nothing has been paid this year. A covered surgery costs **${usd(B)}**. How much does ${name} pay?`, a: cash(pay), keypad: "money",
          hints: ["Work out deductible + coinsurance.", "Compare with the out-of-pocket maximum: you never pay more than it."], steps: [`Without the cap: ${usd(D + (c * (B - D)) / 100)}.`, `Cap: ${usd(oop)}. You pay **${usd(pay)}**.`], data: { B, D, met: 0, c, oop, ask: "pay" } }; }
      const prem = r.int(15, 60) * 10;
      const B = r.int(Math.ceil(D / 100), 150) * 100;
      if (level === 4) { const tot = 12 * prem + youPay(B);
        return { q: `${name}'s plan costs **${usd(prem)} a month**, with a **${usd(D)}** deductible, **${c}%** coinsurance and a **${usd(oop)}** out-of-pocket maximum. This year ${name} has one covered bill of **${usd(B)}**. What is ${name}'s total cost for the year (premiums + care)?`, a: cash(tot), keypad: "money",
          hints: ["Premiums: 12 × monthly premium.", "Add what ${name} pays for the bill (deductible, coinsurance, cap)."].map((h) => h.replace("${name}", name)), steps: [`Premiums: ${usd(12 * prem)}.`, `Care: ${usd(youPay(B))}.`, `Total: **${usd(tot)}**.`], data: { B, D, met: 0, c, oop, prem, ask: "year" } }; }
      // compare two plans
      const pA = { prem: r.int(35, 70) * 10, D: r.pick([250, 500, 1000]), c: 20, oop: 3000 };
      const pB = { prem: r.int(10, 30) * 10, D: r.pick([3000, 4000, 5000]), c: 20, oop: 7000 };
      const cost = (pl) => 12 * pl.prem + Math.min(B <= pl.D ? B : pl.D + (pl.c * (B - pl.D)) / 100, pl.oop);
      const dA = cost(pA), dB = cost(pB);
      return { q: `Plan A: **${usd(pA.prem)}/month**, **${usd(pA.D)}** deductible, 20% coinsurance, **${usd(pA.oop)}** max. Plan B: **${usd(pB.prem)}/month**, **${usd(pB.D)}** deductible, 20% coinsurance, **${usd(pB.oop)}** max. If ${name} has **${usd(B)}** of covered care this year, what is the difference in total yearly cost between the plans?`, a: cash(Math.abs(dA - dB)), keypad: "money",
        hints: ["For each plan: 12 × premium + cost of care (deductible, 20%, cap).", "Subtract the smaller total from the larger."], steps: [`Plan A: ${usd(dA)}.`, `Plan B: ${usd(dB)}.`, `Difference: **${usd(Math.abs(dA - dB))}**.`], data: { B, plans: [pA, pB], ask: "compare" } };
    }
    if (level === 1) { const cp = r.pick([15, 20, 25, 30, 40]), v = r.int(2, 8);
      return { q: `${name}'s plan has a **${usd(cp)} copay** for each doctor visit. ${name} visits the doctor **${v} times** this year. How much does ${name} pay in copays?`, a: cash(cp * v), keypad: "money",
        hints: ["Copay × number of visits.", `${usd(cp)} × ${v}`], steps: [`${usd(cp)} × ${v} = **${usd(cp * v)}**.`], data: { copays: [[cp, v]], ask: "copay" } }; }
    if (level === 2) { const cp = r.pick([20, 25, 30]), v = r.int(1, 5), rx = r.pick([5, 10, 15]), m = r.int(2, 12);
      return { q: `${name} pays a **${usd(cp)}** copay per doctor visit and **${usd(rx)}** per prescription refill. This year: **${v} visits** and **${m} refills**. What is the total in copays?`, a: cash(cp * v + rx * m), keypad: "money",
        hints: ["Find visit copays and refill copays separately.", "Add them."], steps: [`Visits: ${usd(cp)} × ${v} = ${usd(cp * v)}.`, `Refills: ${usd(rx)} × ${m} = ${usd(rx * m)}.`, `Total: **${usd(cp * v + rx * m)}**.`], data: { copays: [[cp, v], [rx, m]], ask: "copay" } }; }
    if (level === 3) { const B = r.int(1, D / 50 - 1) * 50;
      return { q: `${name}'s plan has a **${usd(D)} deductible** and ${c}% coinsurance. Nothing has been paid yet this year. A covered bill is **${usd(B)}**. How much does ${name} pay?`, a: cash(B), keypad: "money",
        hints: ["Is the bill bigger than the deductible?", "Until the deductible is met, you pay the full cost."], steps: [`${usd(B)} is less than the ${usd(D)} deductible, so ${name} pays all of it: **${usd(B)}**.`], data: { B, D, met: 0, c, oop: null, ask: "pay" } }; }
    const B = level === 4 ? r.int(D / 100 + 1, 60) * 100 : r.int(Math.ceil((oop * 1.3) / 1000), 80) * 1000;
    const pay = level === 4 ? youPay(B, D, Infinity) : youPay(B);
    return { q: `${name}'s plan: **${usd(D)}** deductible, **${c}%** coinsurance${level === 5 ? `, out-of-pocket maximum **${usd(oop)}**` : ""}. Nothing has been paid yet this year. A covered bill is **${usd(B)}**. How much does ${name} pay?`, a: cash(pay), keypad: "money",
      hints: ["Pay the deductible first, then the coinsurance percent of the rest.", level === 5 ? "You never pay more than the out-of-pocket maximum." : `${c}% of (${usd(B)} − ${usd(D)}).`],
      steps: [`${usd(D)} + ${c}% × ${usd(B - D)} = ${usd(D + (c * (B - D)) / 100)}.`, ...(level === 5 ? [`Capped at ${usd(oop)}: **${usd(pay)}**.`] : [`**${usd(pay)}**.`])], data: { B, D, met: 0, c, oop: level === 5 ? oop : null, ask: "pay" } };
  },
};

/* ============================================================ RENT vs BUY numbers */
G["fl.rentbuy"] = {
  lesson: "Comparing renting and buying starts with the numbers.\n\n**Renting, upfront:** typically the first month's rent plus a **security deposit** (often one month's rent). **Buying, upfront:** the **down payment** (a percent of the price) plus **closing costs** (often 2% to 5% of the price).\n\n**Monthly cost of owning** ≈ mortgage payment + property tax ÷ 12 + homeowners insurance ÷ 12 (plus maintenance). Compare that with monthly rent, and remember that owning builds equity while renting is more flexible.",
  gen(r, level) {
    const rent = r.int(16, 40) * 50, price = r.int(15, 60) * 10000;
    if (level === 1) return { q: `An apartment rents for **${usd(rent)} a month**. To move in, the landlord asks for the first month's rent plus a security deposit equal to one month's rent. How much is due at move-in?`, a: cash(2 * rent), keypad: "money",
      hints: ["First month + deposit.", `${usd(rent)} + ${usd(rent)}`], steps: [`${usd(rent)} + ${usd(rent)} = **${usd(2 * rent)}**.`], data: { rent, ask: "movein" } };
    const dp = r.pick([3, 5, 10, 15, 20]), cc = r.pick([2, 3, 4]);
    const down = (price * dp) / 100, close = (price * cc) / 100;
    if (level === 2) return { q: `A home costs **${usd(price)}**. The buyer makes a **${dp}%** down payment. How much is the down payment?`, a: cash(down), keypad: "money",
      hints: ["Down payment = price × percent.", `${usd(price)} × ${fmt(dp / 100)}`], steps: [`${usd(price)} × ${fmt(dp / 100)} = **${usd(down)}**.`], data: { price, dp, ask: "down" } };
    if (level === 3) return { q: `A home costs **${usd(price)}**. The buyer pays **${dp}%** down and closing costs of **${cc}%** of the price. How much cash is needed upfront?`, a: cash(down + close), keypad: "money",
      hints: ["Find the down payment and the closing costs.", "Add them."], steps: [`Down: ${usd(down)}. Closing: ${usd(close)}.`, `Total: **${usd(down + close)}**.`], data: { price, dp, cc, ask: "upfront" } };
    const mort = r.int(80, 300) * 10, tax = r.int(20, 90) * 100, ins = r.int(8, 24) * 100;
    const own = r2(mort + tax / 12 + ins / 12);
    if (level === 4) return { q: `Owning a home would cost a **${usd(mort)}** monthly mortgage payment, **${usd(tax)}** a year in property tax and **${usd(ins)}** a year in insurance. Renting a similar home costs **${usd(rent)}** a month. What is the difference in monthly cost? Round to the nearest cent.`, a: cash(Math.abs(own - rent)), keypad: "money",
      hints: ["Monthly owning cost = mortgage + tax ÷ 12 + insurance ÷ 12.", "Subtract the smaller monthly cost from the larger."], steps: [`Owning: ${usd(mort)} + ${usd(tax / 12)} + ${usd(ins / 12)} = ${usd(own)}.`, `Difference from ${usd(rent)}: **${usd(Math.abs(own - rent))}**.`], data: { mort, tax, ins, rent, ask: "monthly" } };
    return { q: `Buying: a **${usd(price)}** home with **${dp}%** down and **${cc}%** closing costs. Renting: first month's rent of **${usd(rent)}** plus a deposit equal to one month. How much **more** cash is needed upfront to buy than to rent?`, a: cash(down + close - 2 * rent), keypad: "money",
      hints: ["Upfront buying cost = down payment + closing costs.", "Upfront renting cost = 2 × rent."], steps: [`Buy: ${usd(down + close)}. Rent: ${usd(2 * rent)}.`, `Difference: **${usd(down + close - 2 * rent)}**.`], data: { price, dp, cc, rent, ask: "diff" } };
  },
};

/* ============================================================ VISUALS */
const BAR_COLORS = ["#2563eb", "#16a34a", "#f59e0b", "#db2777", "#7c3aed", "#0891b2", "#dc2626", "#65a30d"];
export const VISUALS = {
  "finlit-check": (v = {}) => {
    if (v.mode === "register") {
      const cell = "padding:4px 6px;border:1px solid var(--line);";
      let h = `<div class="fl-register" style="max-width:100%;overflow-x:auto"><table style="border-collapse:collapse;font-size:13px;color:var(--text);background:var(--panel);font-variant-numeric:tabular-nums">`;
      h += `<thead><tr>${["Date", "Description", "Payment (−)", "Deposit (+)", "Balance"].map((t) => `<th style="${cell}text-align:left;background:var(--line)">${t}</th>`).join("")}</tr></thead><tbody>`;
      h += `<tr><td style="${cell}"></td><td style="${cell}"><i>Opening balance</i></td><td style="${cell}"></td><td style="${cell}"></td><td style="${cell}text-align:right"><b>${esc(usdRaw(v.start || 0))}</b></td></tr>`;
      for (const row of v.rows || []) h += `<tr><td style="${cell}">${esc(row.date || "")}</td><td style="${cell}">${esc(row.desc || "")}</td><td style="${cell}text-align:right">${row.pay ? esc(usdRaw(row.pay)) : ""}</td><td style="${cell}text-align:right">${row.dep ? esc(usdRaw(row.dep)) : ""}</td><td style="${cell}text-align:right;color:var(--muted)">?</td></tr>`;
      return h + "</tbody></table></div>";
    }
    const amtTxt = v.amount == null ? "?" : usdRaw(v.amount).replace("$", "");
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 180" width="400" height="180" style="max-width:100%" role="img" aria-label="Blank cheque" font-family="sans-serif">`;
    s += `<rect x="2" y="2" width="396" height="176" rx="8" fill="var(--panel)" stroke="var(--line)" stroke-width="2"/>`;
    s += `<text x="16" y="26" font-size="13" font-weight="700" fill="var(--text)">${esc(v.name || "Account holder")}</text>`;
    s += `<text x="380" y="24" font-size="12" text-anchor="end" fill="var(--muted)">No. ${esc(v.number || 101)}</text>`;
    s += `<text x="250" y="48" font-size="11" fill="var(--muted)">Date</text><line x1="280" y1="50" x2="380" y2="50" stroke="var(--line)"/><text x="284" y="47" font-size="12" fill="var(--text)">${esc(v.date || "")}</text>`;
    s += `<text x="16" y="80" font-size="10" fill="var(--muted)">PAY TO THE</text><text x="16" y="91" font-size="10" fill="var(--muted)">ORDER OF</text>`;
    s += `<line x1="76" y1="92" x2="290" y2="92" stroke="var(--line)"/><text x="80" y="88" font-size="13" fill="var(--text)">${esc(v.payee || "")}</text>`;
    s += `<rect x="300" y="72" width="82" height="24" rx="3" fill="none" stroke="var(--line)"/><text x="306" y="89" font-size="13" fill="var(--text)">$ ${esc(amtTxt)}</text>`;
    s += `<line x1="16" y1="122" x2="330" y2="122" stroke="var(--line)"/><text x="20" y="118" font-size="12" fill="var(--text)">${esc(v.words || "")}</text><text x="336" y="122" font-size="11" fill="var(--muted)">DOLLARS</text>`;
    s += `<text x="16" y="160" font-size="10" fill="var(--muted)">MEMO</text><line x1="50" y1="162" x2="170" y2="162" stroke="var(--line)"/><text x="54" y="158" font-size="11" fill="var(--text)">${esc(v.memo || "")}</text>`;
    s += `<line x1="230" y1="162" x2="384" y2="162" stroke="var(--line)"/><text x="232" y="174" font-size="9" fill="var(--muted)">SIGNATURE</text>`;
    return s + "</svg>";
  },
  "finlit-budget": (v = {}) => {
    const labels = v.labels || [], vals = (v.values || []).map(Number);
    const tot = sum(vals) || 1;
    if (v.kind === "pie") {
      let a0 = -Math.PI / 2;
      const cx = 90, cy = 95, R = 78;
      let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 ${Math.max(190, 30 + labels.length * 22)}" width="360" style="max-width:100%" role="img" aria-label="${esc(v.title || "Budget pie chart")}" font-family="sans-serif">`;
      if (v.title) s += `<text x="180" y="14" font-size="13" font-weight="700" text-anchor="middle" fill="var(--text)">${esc(v.title)}</text>`;
      vals.forEach((x, i) => {
        const a1 = a0 + (2 * Math.PI * x) / tot;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p0 = [cx + R * Math.cos(a0), cy + R * Math.sin(a0)], p1 = [cx + R * Math.cos(a1), cy + R * Math.sin(a1)];
        s += vals.length === 1 ? `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${BAR_COLORS[0]}"/>`
          : `<path d="M${cx} ${cy} L${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A${R} ${R} 0 ${large} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} Z" fill="${BAR_COLORS[i % BAR_COLORS.length]}" stroke="var(--panel)" stroke-width="2"/>`;
        a0 = a1;
      });
      labels.forEach((l, i) => {
        const y = 34 + i * 22;
        s += `<rect x="190" y="${y - 11}" width="14" height="14" rx="3" fill="${BAR_COLORS[i % BAR_COLORS.length]}"/><text x="210" y="${y}" font-size="12" fill="var(--text)">${esc(l)}</text>`;
      });
      return s + "</svg>";
    }
    const W = 360, rowH = 28, top = v.title ? 26 : 8, max = Math.max(...vals, 1);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${top + labels.length * rowH + 8}" width="${W}" style="max-width:100%" role="img" aria-label="${esc(v.title || "Budget bar chart")}" font-family="sans-serif">`;
    if (v.title) s += `<text x="${W / 2}" y="16" font-size="13" font-weight="700" text-anchor="middle" fill="var(--text)">${esc(v.title)}</text>`;
    labels.forEach((l, i) => {
      const y = top + i * rowH, w = (vals[i] / max) * 170;
      s += `<text x="104" y="${y + 17}" font-size="12" text-anchor="end" fill="var(--text)">${esc(l)}</text>`;
      s += `<rect x="110" y="${y + 4}" width="${w.toFixed(1)}" height="18" rx="3" fill="${BAR_COLORS[i % BAR_COLORS.length]}"/>`;
      s += `<text x="${(114 + w).toFixed(1)}" y="${y + 17}" font-size="12" fill="var(--text)">${esc(v.money === false ? fmt(vals[i]) : usdRaw(vals[i]))}</text>`;
    });
    return s + "</svg>";
  },
  "finlit-receipt": (v = {}) => {
    const items = v.items || [], show = v.show || {};
    const sub = r2(sum(items.map(([, pr, q = 1]) => pr * q)));
    const line = (l, rt, b) => `<div style="display:flex;justify-content:space-between;gap:12px${b ? ";font-weight:700" : ""}"><span>${l}</span><span>${rt}</span></div>`;
    let h = `<div class="fl-receipt" style="display:inline-block;box-sizing:border-box;width:250px;max-width:100%;padding:10px 12px;background:var(--panel);color:var(--text);border:1px dashed var(--line);font-family:ui-monospace,Consolas,monospace;font-size:13px;line-height:1.5">`;
    h += `<div style="text-align:center;font-weight:700">${esc(v.store || "Store")}</div><div style="text-align:center;color:var(--muted);font-size:11px">RECEIPT</div><div style="border-top:1px dashed var(--line);margin:4px 0"></div>`;
    for (const [nm, pr, q = 1] of items) h += line(esc(q > 1 ? `${q} × ${nm} @ ${usdRaw(pr)}` : nm), esc(usdRaw(pr * q)));
    h += `<div style="border-top:1px dashed var(--line);margin:4px 0"></div>`;
    h += line("Subtotal", show.subtotal === false ? "?" : esc(usdRaw(sub)));
    if (v.coupon) h += line("Coupon", "−" + esc(usdRaw(v.coupon)));
    if (v.taxRate != null) h += line(`Tax (${esc(fmt(v.taxRate))}%)`, show.tax === false ? "?" : esc(usdRaw(r2((sub * v.taxRate) / 100))));
    h += line("TOTAL", show.total === false ? "?" : esc(usdRaw(sub - (v.coupon || 0) + (v.taxRate != null ? r2((sub * v.taxRate) / 100) : 0))), true);
    return h + `<div style="text-align:center;color:var(--muted);font-size:11px;margin-top:4px">Thank you!</div></div>`;
  },
};

/* ============================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, gen, params, ...extra });
const B = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "fl.mc", { bank }, extra);
const C = (id, name, grade, category, topic, set, cats, extra) => S(id, name, grade, category, topic, "fl.classify", cats ? { set, cats } : { set }, extra);
const O = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "fl.order", { bank }, extra);

export const SKILLS = [
  /* ---- Pre-K ---- */
  S("fl-pk-coin-names", "Name the coin", "prek", "basics", "Coins", "fl.coins", { mode: "name" }, { keywords: ["penny", "nickel", "dime", "quarter"] }),
  S("fl-pk-pennies", "Count pennies", "prek", "basics", "Coins", "fl.coins", { mode: "pennies" }, { keywords: ["cents", "count"] }),
  C("fl-pk-needs-wants", "Needs and wants", "prek", "consumer", "Needs & wants", "needs", null, { keywords: ["need", "want"] }),
  B("fl-pk-what-is-money", "What is money for?", "prek", "basics", "Money basics", "money_use", { keywords: ["money", "piggy bank"] }),
  B("fl-pk-saving", "Saving for later", "prek", "saving", "Saving", "save_young", { keywords: ["save", "piggy bank"] }),

  /* ---- Kindergarten ---- */
  S("fl-k-coin-values", "How much is each coin worth?", "k", "basics", "Coins", "fl.coins", { mode: "value" }, { std: "K.MD", keywords: ["cents", "value"] }),
  S("fl-k-pennies-nickels", "Count pennies and nickels", "k", "basics", "Counting money", "fl.coins", { mode: "count", set: ["penny", "nickel"] }, { keywords: ["count coins"] }),
  S("fl-k-pennies-dimes", "Count pennies and dimes", "k", "basics", "Counting money", "fl.coins", { mode: "count", set: ["penny", "dime"] }, { keywords: ["count coins"] }),
  B("fl-k-jobs", "Jobs people do", "k", "earning", "Jobs & work", "jobs_young", { keywords: ["jobs", "community helpers"] }),
  C("fl-k-needs-wants", "Sort needs and wants", "k", "consumer", "Needs & wants", "needs", null, { keywords: ["need", "want"] }),

  /* ---- Grade 1 ---- */
  S("fl-1-count-coins", "Count mixed coins", "1", "basics", "Counting money", "fl.coins", { mode: "count" }, { keywords: ["quarter", "count coins"] }),
  S("fl-1-bills", "Count dollar bills", "1", "basics", "Counting money", "fl.coins", { mode: "bills" }, { keywords: ["dollars", "bills"] }),
  S("fl-1-save-weeks", "Weeks to save for a toy", "1", "saving", "Saving goals", "fl.saveGoal", { young: true }, { keywords: ["save", "weeks"] }),
  B("fl-1-choices", "Making spending choices", "1", "consumer", "Spending choices", "choices_young", { keywords: ["choose", "spend"] }),
  B("fl-1-scams-young", "Too good to be true?", "1", "protect", "Online safety", "scams_young", { keywords: ["scam", "password"] }),

  /* ---- Grade 2 ---- */
  S("fl-2-change", "Making change", "2", "consumer", "Paying & change", "fl.change", {}, { std: "2.MD.C.8", keywords: ["change", "count up"] }),
  S("fl-2-coin-combos", "Which coins make the amount?", "2", "basics", "Counting money", "fl.coins", { mode: "make" }, { keywords: ["coin combinations"] }),
  S("fl-2-chores", "Earning money for chores", "2", "earning", "Earning money", "fl.earn", { mode: "chores" }, { keywords: ["chores", "allowance"] }),
  B("fl-2-bank", "Piggy bank or bank?", "2", "banking", "Banks", "bank_why", { keywords: ["deposit", "withdraw", "interest"] }),
  S("fl-2-save-goal", "Saving goals", "2", "saving", "Saving goals", "fl.saveGoal", {}, { keywords: ["goal", "weeks"] }),

  /* ---- Grade 3 ---- */
  B("fl-3-opportunity-cost", "Opportunity cost", "3", "consumer", "Spending choices", "opportunity_cost", { keywords: ["trade-off", "choice"] }),
  S("fl-3-budget-simple", "Plan a simple budget", "3", "saving", "Budgets", "fl.budget", { young: true }, { keywords: ["budget", "left over"] }),
  S("fl-3-hourly", "Earning by the hour", "3", "earning", "Earning money", "fl.earn", { mode: "hourly" }, { keywords: ["wage", "hourly"] }),
  S("fl-3-bank-interest", "Banks pay interest", "3", "banking", "Banks", "fl.simple", { young: true }, { keywords: ["interest", "savings"] }),
  S("fl-3-receipts", "Reading a receipt", "3", "consumer", "Shopping", "fl.receipt", {}, { keywords: ["receipt", "total"] }),

  /* ---- Grade 4 ---- */
  S("fl-4-sales-tax", "Sales tax", "4", "protect", "Taxes", "fl.salesTax", {}, { keywords: ["sales tax", "percent"] }),
  S("fl-4-unit-price", "Unit price and the better buy", "4", "consumer", "Smart shopping", "fl.unit", {}, { keywords: ["unit price", "compare"] }),
  B("fl-4-debit-credit", "Debit cards and credit cards", "4", "banking", "Payments", "debit_credit", { keywords: ["debit", "credit", "PIN"] }),
  B("fl-4-careers", "Careers and skills", "4", "earning", "Careers", "careers", { keywords: ["career", "human capital"] }),
  C("fl-4-needs-wants", "Needs, wants and the odd one out", "4", "consumer", "Needs & wants", "needs", null, { keywords: ["need", "want"] }),

  /* ---- Grade 5 ---- */
  S("fl-5-register", "Check register: running balance", "5", "banking", "Bank accounts", "fl.register", {}, { keywords: ["balance", "deposit", "withdrawal"] }),
  S("fl-5-discounts", "Discounts and sale prices", "5", "consumer", "Smart shopping", "fl.discount", {}, { keywords: ["percent off", "sale"] }),
  S("fl-5-budget", "Monthly budgets", "5", "saving", "Budgets", "fl.budget", {}, { keywords: ["budget", "expenses"] }),
  S("fl-5-simple-interest", "Simple interest", "5", "banking", "Interest", "fl.simple", {}, { keywords: ["simple interest", "principal"] }),
  B("fl-5-income-types", "Types of income", "5", "earning", "Income", "income_types", { keywords: ["wages", "salary", "commission"] }),

  /* ---- Grade 6 ---- */
  S("fl-6-cheque-words", "Writing a cheque amount in words", "6", "banking", "Cheques", "fl.checkWords", {}, { keywords: ["check", "cheque"] }),
  O("fl-6-cheque-steps", "Steps to write a cheque", "6", "banking", "Cheques", "cheque", { keywords: ["check", "cheque"] }),
  S("fl-6-50-30-20", "The 50/30/20 budget guideline", "6", "saving", "Budgets", "fl.budgetRule", {}, { keywords: ["50/30/20", "needs", "wants"] }),
  B("fl-6-credit-intro", "What is credit?", "6", "credit", "Credit basics", "credit_intro", { keywords: ["borrow", "interest"] }),
  B("fl-6-risk-return", "Risk and return", "6", "investing", "Investing basics", "risk_return", { keywords: ["risk", "return"] }),
  B("fl-6-identity", "Protecting your identity", "6", "protect", "Identity protection", "identity", { keywords: ["identity theft", "passwords"] }),

  /* ---- Grade 7 ---- */
  S("fl-7-compound", "Compound interest (yearly)", "7", "saving", "Interest", "fl.compound", {}, { keywords: ["compound interest"] }),
  S("fl-7-paycheck", "Gross pay, net pay and overtime", "7", "earning", "Paychecks", "fl.paycheck", {}, { keywords: ["gross", "net", "overtime"] }),
  S("fl-7-tips", "Tips and splitting a bill", "7", "consumer", "Smart shopping", "fl.discount", { mode: "tip" }, { keywords: ["tip", "gratuity"] }),
  S("fl-7-card-interest", "Credit card interest", "7", "credit", "Credit cards", "fl.card", {}, { keywords: ["APR", "credit card"] }),
  B("fl-7-insurance", "Insurance words", "7", "protect", "Insurance", "insurance_intro", { keywords: ["premium", "deductible"] }),

  /* ---- Grade 8 ---- */
  S("fl-8-loan-cost", "The total cost of a loan", "8", "credit", "Loans", "fl.loan", {}, { keywords: ["loan", "interest", "total cost"] }),
  S("fl-8-inflation", "Inflation and prices", "8", "investing", "Inflation", "fl.inflation", {}, { keywords: ["inflation", "purchasing power"] }),
  B("fl-8-stocks-bonds", "Stocks, bonds and funds", "8", "investing", "Investing basics", "stocks_bonds", { keywords: ["stocks", "bonds", "index fund"] }),
  S("fl-8-register-fees", "Account fees and minimum balances", "8", "banking", "Bank accounts", "fl.register", { fees: true }, { keywords: ["fees", "minimum balance"] }),
  B("fl-8-scams", "Spotting scams and fraud", "8", "protect", "Fraud", "scams", { keywords: ["phishing", "fraud"] }),
  C("fl-8-fixed-variable", "Fixed and variable expenses", "8", "saving", "Budgets", "expenses", null, { keywords: ["fixed", "variable"] }),

  /* ---- Grade 9 ---- */
  S("fl-9-pay-stub", "Reading a pay stub", "9", "earning", "Paychecks", "fl.paycheck", { mode: "full" }, { keywords: ["deductions", "Social Security", "Medicare"] }),
  B("fl-9-credit-score", "Credit score factors", "9", "credit", "Credit scores", "credit_score", { keywords: ["credit score", "utilisation"] }),
  S("fl-9-copays", "Copays and deductibles", "9", "protect", "Insurance", "fl.insurance", {}, { keywords: ["copay", "deductible", "coinsurance"] }),
  S("fl-9-portfolio", "Diversification and portfolio return", "9", "investing", "Investing basics", "fl.portfolio", {}, { keywords: ["diversification", "weighted average"] }),
  S("fl-9-net-worth", "Net worth", "9", "saving", "Net worth", "fl.networth", {}, { keywords: ["assets", "liabilities"] }),
  C("fl-9-assets-liabilities", "Assets and liabilities", "9", "saving", "Net worth", "assets", null, { keywords: ["asset", "liability"] }),

  /* ---- Grade 10 ---- */
  S("fl-10-tax-brackets", "Progressive tax brackets", "10", "protect", "Taxes", "fl.tax", {}, { keywords: ["tax brackets", "progressive"] }),
  S("fl-10-apy", "APR and APY", "10", "banking", "Interest", "fl.apy", {}, { keywords: ["APY", "APR", "compounding"] }),
  S("fl-10-compound-monthly", "Compound interest (monthly and quarterly)", "10", "saving", "Interest", "fl.compound", { mode: "monthly" }, { keywords: ["compound interest", "monthly"] }),
  S("fl-10-rent-buy-costs", "Renting vs buying: the costs", "10", "consumer", "Housing", "fl.rentbuy", {}, { keywords: ["down payment", "deposit"] }),
  S("fl-10-rule-72", "The Rule of 72", "10", "investing", "Growth", "fl.rule72", {}, { keywords: ["doubling time"] }),

  /* ---- Grade 11 ---- */
  S("fl-11-coinsurance", "Health plans: deductibles, coinsurance and premiums", "11", "protect", "Insurance", "fl.insurance", { mode: "coins" }, { keywords: ["coinsurance", "out-of-pocket maximum"] }),
  S("fl-11-amortisation", "How loan payments split", "11", "credit", "Loans", "fl.amort", {}, { keywords: ["amortization", "principal", "interest"] }),
  S("fl-11-effective-rate", "Marginal and effective tax rates", "11", "protect", "Taxes", "fl.tax", { mode: "effective" }, { keywords: ["marginal rate", "effective rate", "deduction"] }),
  B("fl-11-rent-or-buy", "Renting vs buying: pros and cons", "11", "consumer", "Housing", "rent_buy", { keywords: ["rent", "equity"] }),
  B("fl-11-card-terms", "Credit card terms", "11", "credit", "Credit cards", "card_terms", { keywords: ["grace period", "minimum payment"] }),
  O("fl-11-scam-response", "What to do after a scam", "11", "protect", "Fraud", "scam_steps", { keywords: ["fraud", "report"] }),

  /* ---- Grade 12 ---- */
  S("fl-12-loan-payment", "Monthly loan payments", "12", "credit", "Loans", "fl.loan", { mode: "formula" }, { keywords: ["mortgage", "payment formula"] }),
  S("fl-12-401k-match", "Retirement plan matching", "12", "investing", "Retirement", "fl.match", {}, { keywords: ["401k", "employer match"] }),
  B("fl-12-student-aid", "Paying for college", "12", "credit", "Student aid", "student_aid", { keywords: ["FAFSA", "grants", "scholarships"] }),
  B("fl-12-tax-forms", "Tax forms, deductions and credits", "12", "protect", "Taxes", "tax_concepts", { keywords: ["W-2", "W-4", "refund"] }),
  S("fl-12-stock-return", "Investment gains and percent return", "12", "investing", "Investing basics", "fl.stock", {}, { keywords: ["return", "dividends"] }),

  /* ---- College ---- */
  S("fl-c-amortisation", "Amortisation schedules", "college", "credit", "Loans", "fl.amort", { mode: "schedule" }, { keywords: ["amortization", "balance formula"] }),
  S("fl-c-student-loans", "Student loan interest and repayment", "college", "credit", "Student loans", "fl.student", {}, { keywords: ["unsubsidized", "capitalized interest"] }),
  B("fl-c-retirement", "Retirement accounts", "college", "investing", "Retirement", "retirement", { keywords: ["Roth", "IRA", "vesting"] }),
  B("fl-c-apr-apy", "APR vs APY concepts", "college", "banking", "Interest", "apr_apy", { keywords: ["APR", "APY"] }),
  S("fl-c-real-returns", "Real vs nominal returns", "college", "investing", "Inflation", "fl.inflation", { mode: "real" }, { keywords: ["real return", "inflation"] }),
  S("fl-c-irregular-income", "Budgeting with irregular income", "college", "saving", "Budgets", "fl.budgetRule", { mode: "college" }, { keywords: ["gig income", "average"] }),
  ...MORE_SKILLS, // more.js: extra skills for every grade
];

export const GENERATORS = polishGenerators(Object.assign(G, MORE_GENERATORS));
