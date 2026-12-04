// FreeArithmetic: Money & life skills, part 2 (more skills for every grade). Generator prefix "fl.", skill ids "fl-".
// Pure ES module, no DOM. See engine/contract.js. Merged into subjects/finlit/index.js.
// Educational content only: made-up people, prices and rates; concepts, never personal financial advice.
import { L, sum, num, mc, fmt, roundTo, usd, NAMES, bankGen, classifyGen, orderGen } from "./util.js";
import { commas } from "../../engine/num.js";
import { vocabGen } from "../../engine/vocab.js";
import { MORE_BANKS, MORE_SETS, MORE_ORDERS } from "./more-banks.js";
import { GLOSSARY } from "./glossary.js";

export { MORE_BANKS, MORE_SETS, MORE_ORDERS, GLOSSARY };

const G = {};
G["fl.mc2"] = bankGen(MORE_BANKS);
G["fl.classify2"] = classifyGen(MORE_SETS);
G["fl.order2"] = orderGen(MORE_ORDERS);
G["fl.vocab"] = vocabGen(GLOSSARY);

/* ------------------------------------------------------------ helpers */
const r2 = (x) => roundTo(x, 2);
const cash = (v) => ({ kind: "money", value: r2(v) });
const M_ = { keypad: "money" };
const rateD = (c) => "\\$" + (c / 100).toFixed(Number.isInteger(c) ? 2 : 3);
// true when x sits on (or extremely near) a rounding tie at dp decimals, e.g. 1.235 for cents
export const isTie = (x, dp = 2) => { const k = Math.abs(x) * 10 ** dp; return Math.abs(k - Math.floor(k) - 0.5) < 1e-6; };
const who = (r) => r.pick(NAMES);
const pc = (x) => `${fmt(x)}%`;
const amt = (r, lo, hi, step = 1) => r2((r.int(Math.round((lo * 100) / step), Math.round((hi * 100) / step)) * step) / 100);
// Draw until ok(x) (capped); every caller's ok() is satisfied by most draws.
function draw(f, ok, n = 300) { let x; for (let i = 0; i < n; i++) { x = f(i); if (ok(x)) return x; } return x; }
const big = (x) => commas(x);
const ORD = ["first", "second", "third", "fourth", "fifth", "sixth"];
const P = (q, a, hints, steps, data, extra = {}) => ({ q, a, hints, steps, data, ...(a.kind === "money" ? M_ : {}), ...extra });
const choiceP = (q, opts, correctIdx, hints, steps, data, extra = {}) => ({ q, a: { kind: "choice", index: correctIdx }, choices: opts, keypad: "choice", hints, steps, data, ...extra });

// Time: minutes after midnight -> "7:05" (12-hour clock; all times stay inside one morning or afternoon)
export const tstr = (min) => { let h = Math.floor(min / 60) % 12; if (h === 0) h = 12; return `${h}:${String(min % 60).padStart(2, "0")}`; };
const tans = (min) => { let h = Math.floor(min / 60) % 12; if (h === 0) h = 12; return { kind: "time", h, m: min % 60 }; };
const dur = (m) => (m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? "s" : ""}${m % 60 ? ` ${m % 60} minutes` : ""}`);

/* ============================================================ PRE-K / K: which costs more? */
const TOYS = [["ball", "⚽"], ["teddy bear", "🧸"], ["kite", "🪁"], ["book", "📘"], ["apple", "🍎"], ["crayons", "🖍️"], ["toy car", "🚗"], ["balloon", "🎈"], ["drum", "🥁"], ["cookie", "🍪"]];
G["fl.priceMore"] = {
  lesson: (p = {}) => (p.band === "k"
    ? "A **price** tells how much something costs. Small prices are written in **cents** with the ¢ sign: 15¢ means fifteen cents.\n\nTo find what costs **more**, compare the numbers: the bigger number of cents costs more. 18¢ is more than 12¢ because 18 comes after 12 when you count.\n\nTo find what costs **less**, look for the smaller number."
    : "Things in a shop have a **price**: the number tells how much money you need. A sign like \\$3 means three dollars.\n\nA **bigger** number means it **costs more**. A ball for \\$5 costs more than an apple for \\$2, because 5 is more than 2.\n\nWhen you count, the number you say later is the bigger one."),
  gen(r, level, p = {}) {
    const k = p.band === "k";
    const n = L(level, [2, 2, 3, 3, 4]);
    const hi = k ? L(level, [10, 20, 30, 50, 99]) : L(level, [5, 9, 10, 10, 15]);
    const items = r.sample(TOYS, n);
    const prices = r.sample(Array.from({ length: hi }, (_, i) => i + 1), n);
    const ask = level >= 4 && (level === 5 || r.chance()) ? "least" : "most";
    const lab = (x) => (k ? `${x}¢` : usd(x));
    const tgt = ask === "most" ? Math.max(...prices) : Math.min(...prices);
    const idx = prices.indexOf(tgt);
    const choices = items.map(([nm, e], i) => `${e} ${nm}: ${lab(prices[i])}`);
    const word = n === 2 ? (ask === "most" ? "more" : "less") : "the " + ask;
    return choiceP(`Which one costs ${n === 2 ? `**${word}**` : `the **${ask}**`}?`, choices, idx,
      [ask === "most" ? "A bigger number costs more." : "A smaller number costs less.", "Compare the prices two at a time."],
      [`The prices are ${prices.map(lab).join(", ")}.`, `${lab(tgt)} is the ${ask === "most" ? "biggest" : "smallest"}.`, `**Answer:** ${choices[idx]}`],
      { items: items.map((x) => x[0]), prices, ask });
  },
};

/* ============================================================ PRE-K: pennies to buy stickers */
G["fl.buyCount"] = {
  lesson: "When each thing costs **1¢** (one penny), you need **one penny for each thing**.\n\nTo buy 4 stickers at 1¢ each, count the stickers: 1, 2, 3, 4. You need 4 pennies.\n\nIf each thing costs **2¢**, give two pennies for each one and count by twos: 2, 4, 6.",
  gen(r, level) {
    const price = level >= 4 ? 2 : 1;
    const n = r.int(L(level, [1, 2, 3, 2, 3]), L(level, [3, 5, 8, 4, 6]));
    const thing = r.pick([["sticker", "star"], ["sweet", "heart"], ["marble", "ball"], ["fish cracker", "fish"]]);
    const tot = price * n;
    return P(`[[img:🏪]]\n\nEach ${thing[0]} costs **${price === 1 ? "one penny" : "two pennies"} (${price}¢)**. How many cents do you need to buy all of these?`, num(tot, { unit: "¢" }),
      [price === 1 ? "One penny for each one. Count them." : "Two pennies for each one. Count by twos.", `There are ${n}.`],
      [price === 1 ? `${n} ${thing[0]}s × 1¢ = ${tot}¢.` : `Count by twos ${n} times: ${Array.from({ length: n }, (_, i) => 2 * (i + 1)).join(", ")}.`, `**Answer:** ${tot}¢`],
      { price, n }, { unit: "¢", visual: { type: "objects", groups: [{ n, shape: thing[1] }] } });
  },
};

/* ============================================================ K / 1: adding prices */
const SNACKS = ["a pencil", "an eraser", "a sticker", "a lollipop", "a bouncy ball", "a bookmark", "a ribbon", "a whistle", "a postcard", "a toy ring"];
G["fl.addPrices"] = {
  lesson: "To find how much two or more things cost **together**, **add** their prices.\n\nA pencil for 8¢ and an eraser for 5¢ cost 8¢ + 5¢ = **13¢** together. A good trick: start with the bigger price and count on.\n\nIf you buy two of the same thing, add its price twice.",
  gen(r, level, p = {}) {
    const one = p.band === "1";
    const max = one ? L(level, [30, 50, 99, 99, 99]) : L(level, [5, 10, 15, 20, 20]);
    const three = level >= 4;
    const parts = draw(() => {
      const a = r.int(1, Math.max(1, Math.floor(max / (three ? 3 : 2)))), b = r.int(1, Math.max(1, Math.floor(max / (three ? 3 : 2))));
      if (!three) return [a, r.int(1, max - a)];
      if (level === 5) return [a, a, b];
      return [a, b, r.int(1, Math.max(1, max - a - b))];
    }, (ps) => sum(ps) <= max && ps.every((x) => x >= 1));
    const names = r.sample(SNACKS, 3);
    const lines = level === 5 ? `**2 × ${names[0]}** at ${parts[0]}¢ each and **${names[2]}** for ${parts[2]}¢` : parts.map((x, i) => `**${names[i]}** for ${x}¢`).join(", ").replace(/, ([^,]*)$/, " and $1");
    const tot = sum(parts);
    return P(`${who(r)} buys ${lines}. How many cents is that in all?`, num(tot, { unit: "¢" }),
      ["Add the prices together.", level === 5 ? "Two of the same thing means adding that price twice." : "Start with the biggest price and count on."],
      [`${parts.map((x) => x + "¢").join(" + ")} = ${tot}¢.`, `**Answer:** ${tot}¢`], { prices: parts }, { unit: "¢" });
  },
};

/* ============================================================ K / 1: do I have enough? */
const CC = { penny: 1, nickel: 5, dime: 10, quarter: 25 };
G["fl.enough"] = {
  lesson: "Before you buy something, check: **do I have enough money?**\n\nCount your coins. If your money is the **same as or more than** the price, you have enough. If it is **less**, you need more.\n\nExample: you have 9¢ and a sticker costs 6¢. 9 is more than 6, so you have enough, and you get 9 − 6 = 3¢ back. If the sticker cost 12¢, you would need 12 − 9 = 3¢ more.",
  gen(r, level, p = {}) {
    const one = p.band === "1";
    const set = one ? ["penny", "nickel", "dime"] : ["penny", "nickel"];
    const k = r.int(2, L(level, [3, 4, 4, 5, 5]));
    const coins = Array.from({ length: k }, () => r.pick(set)).sort((a, b) => CC[b] - CC[a]);
    const have = sum(coins.map((c) => CC[c]));
    const ask = level <= 2 ? "yn" : level === 3 ? "left" : level === 4 ? "more" : r.pick(["left", "more"]);
    let cost;
    if (ask === "yn") cost = draw(() => r.int(1, have + 6), (c) => c !== have || level === 2);
    else if (ask === "left") cost = r.int(1, Math.max(1, have - 1));
    else cost = have + r.int(1, one ? 15 : 6);
    const item = r.pick(["a sticker", "a toy car", "a yo-yo", "a bookmark", "a cupcake", "a small ball"]);
    const vis = { type: "coins", coins };
    if (ask === "yn") {
      const ok = have >= cost;
      return choiceP(`You have these coins. ${item[0].toUpperCase() + item.slice(1)} costs **${cost}¢**. Do you have enough money?`, ["Yes", "No"], ok ? 0 : 1,
        ["Count your coins first.", `Your coins make ${have}¢. Compare ${have} with ${cost}.`], [`You have ${have}¢. ${have >= cost ? `${have}¢ is ${have === cost ? "the same as" : "more than"} ${cost}¢.` : `${have}¢ is less than ${cost}¢.`}`, `**Answer:** ${ok ? "Yes" : "No"}`],
        { coins, cost, ask }, { visual: vis });
    }
    const v = ask === "left" ? have - cost : cost - have;
    return P(ask === "left" ? `You have these coins and buy ${item} for **${cost}¢**. How many cents will you have left?` : `You have these coins. ${item[0].toUpperCase() + item.slice(1)} costs **${cost}¢**. How many more cents do you need?`,
      num(v, { unit: "¢" }), ["Count your coins first.", ask === "left" ? "Take the price away from what you have." : "Count up from what you have to the price."],
      [`Your coins make ${have}¢.`, ask === "left" ? `${have}¢ − ${cost}¢ = ${v}¢.` : `${cost}¢ − ${have}¢ = ${v}¢.`, `**Answer:** ${v}¢`], { coins, cost, ask }, { unit: "¢", visual: vis });
  },
};

/* ============================================================ GRADE 1: equal coin trades */
const CNAME = { penny: "pennies", nickel: "nickels", dime: "dimes", quarter: "quarters" };
const TNAME = (t) => (t === 100 ? "one dollar (100¢)" : t === 5 ? "one nickel (5¢)" : t === 10 ? "one dime (10¢)" : t === 25 ? "one quarter (25¢)" : `${t}¢`);
G["fl.coinsEq"] = {
  lesson: "Different coins can make the **same amount**. A dime is worth 10¢, and so are 2 nickels or 10 pennies.\n\nTo find how many small coins equal a bigger amount, **skip-count** by the small coin's value until you reach the amount. Nickels to make 25¢: 5, 10, 15, 20, 25. That's **5 nickels**.\n\nUseful facts: 4 quarters, 10 dimes, 20 nickels or 100 pennies each make one dollar.",
  gen(r, level) {
    if (level === 5) {
      const d = draw(() => { const target = r.pick([50, 100]), A = r.pick(["quarter", "dime"]), B = r.pick(["nickel", "dime"]); const k = r.int(1, Math.max(1, Math.floor(target / CC[A]) - 1)); return { target, A, B, k }; },
        (d) => d.A !== d.B && d.target - d.k * CC[d.A] > 0 && (d.target - d.k * CC[d.A]) % CC[d.B] === 0);
      const rest = d.target - d.k * CC[d.A], v = rest / CC[d.B];
      return P(`You have **${d.k} ${d.k === 1 ? d.A : CNAME[d.A]}**. How many **${CNAME[d.B]}** do you need to add to make ${TNAME(d.target)}?`, num(v),
        [`First find what your ${CNAME[d.A]} are worth.`, `Then skip-count by ${CC[d.B]} up to the rest.`],
        [`${d.k} × ${CC[d.A]}¢ = ${d.k * CC[d.A]}¢.`, `${d.target}¢ − ${d.k * CC[d.A]}¢ = ${rest}¢.`, `${rest}¢ ÷ ${CC[d.B]}¢ = ${v} ${CNAME[d.B]}.`], { target: d.target, small: d.B, have: [d.A, d.k] });
    }
    const opts = L(level, [[["penny", 5], ["penny", 10], ["penny", 25]], [["nickel", 10], ["nickel", 25], ["nickel", 50]], [["dime", 50], ["dime", 100], ["nickel", 100]], [["quarter", 100], ["quarter", 50], ["penny", 100]]]);
    const [small, target] = r.pick(opts);
    const v = target / CC[small];
    return P(`How many **${CNAME[small]}** make ${TNAME(target)}?`, num(v),
      [`A ${small} is worth ${CC[small]}¢.`, `Skip-count by ${CC[small]} until you reach ${target}.`],
      [`${target} ÷ ${CC[small]} = ${v}.`, `**Answer:** ${v} ${CNAME[small]}`], { target, small, have: null });
  },
};

/* ============================================================ K-2: schedules and elapsed time */
const ACTS = [["soccer practice", "soccer practice"], ["piano lesson", "a piano lesson"], ["movie", "a movie"], ["art class", "art class"], ["swim lesson", "a swim lesson"], ["bike ride", "a bike ride"], ["visit to Grandma", "a visit to Grandma"], ["story time", "story time"]];
G["fl.schedule"] = {
  lesson: (p = {}) => (p.band === "2"
    ? "Planning your day means knowing **when** things start and end.\n\nTo find an end time, **count forward** from the start time: first jump the hours, then the minutes. A lesson that starts at 3:40 and lasts 35 minutes: 3:40 + 20 minutes = 4:00, then 15 more minutes = **4:15**.\n\nTo find a start time, count **backward** from the end time. Two activities in a row? Add both lengths.\n\nA schedule helps you leave on time and avoid rushing."
    : p.band === "1"
      ? "A **schedule** tells when things happen. Clocks help us plan.\n\nOne hour is 60 minutes, and half an hour is 30 minutes. If art class starts at 2:00 and lasts half an hour, it ends at **2:30**. If it starts at 2:30 and lasts half an hour, it ends at **3:00**.\n\nCount forward on the clock to find the end time."
      : "Clocks tell us **when** to do things, like eating lunch or going to the park.\n\nWhen the long hand points straight up at 12, it is something **o'clock**. If you start playing at 2 o'clock and play for 1 hour, you stop at **3 o'clock**.\n\nCount forward one hour at a time: 2, 3, 4."),
  gen(r, level, p = {}) {
    const band = p.band || "k", [act, actA] = r.pick(ACTS), name = who(r);
    let start, durs = [], ask = "end";
    if (band === "k") {
      start = 60 * r.int(1, 7);
      if (level <= 3) durs = [60 * level];
      else if (level === 4) { durs = [60 * r.int(1, 3)]; ask = "hours"; }
      else { durs = [60 * r.int(1, 3)]; ask = "start"; }
    } else if (band === "1") {
      start = 60 * r.int(1, 8) + (level === 1 ? 0 : level === 2 ? 30 : r.pick([0, 30]));
      if (level <= 2) durs = [30];
      else if (level === 3) durs = [r.pick([60, 90])];
      else if (level === 4) { durs = [r.pick([30, 60, 90])]; ask = "mins"; }
      else durs = [r.pick([30, 60]), r.pick([30, 60])];
    } else {
      if (level === 1) { start = 60 * r.int(1, 9) + 15 * r.int(0, 3); durs = [r.pick([15, 30, 45])]; }
      else if (level === 2) { start = 60 * r.int(1, 9) + 5 * r.int(0, 11); durs = [5 * r.int(2, 11)]; }
      else if (level === 3) { start = 60 * r.int(1, 8) + 5 * r.int(0, 11); durs = [5 * r.int(13, 24)]; }
      else if (level === 4) { start = 60 * r.int(1, 8) + 5 * r.int(0, 11); durs = [5 * r.int(3, 12), 5 * r.int(3, 12)]; }
      else { start = 60 * r.int(1, 8) + 5 * r.int(0, 11); durs = [5 * r.int(5, 20)]; ask = "start"; }
    }
    const end = start + sum(durs);
    const vis = band !== "2" ? { type: "clock", h: tans(ask === "start" ? end : start).h, m: tans(ask === "start" ? end : start).m } : undefined;
    const ex = vis ? { visual: vis } : {};
    if (ask === "hours" || ask === "mins") {
      const v = ask === "hours" ? sum(durs) / 60 : sum(durs);
      return P(`${name}'s ${act} starts at **${tstr(start)}** and ends at **${tstr(end)}**. How many ${ask === "hours" ? "hours" : "minutes"} long is it?`, num(v, { unit: ask }),
        ["Count forward from the start time to the end time.", ask === "hours" ? "Count one hour at a time." : "Each half hour is 30 minutes."],
        [`From ${tstr(start)} to ${tstr(end)} is ${dur(sum(durs))}.`, `**Answer:** ${v} ${ask === "hours" ? "hours" : "minutes"}`], { start, durs, ask }, { unit: ask === "hours" ? "hours" : "minutes", ...ex });
    }
    if (ask === "start") {
      return P(`${name}'s ${act} lasts **${dur(durs[0])}** and ends at **${tstr(end)}**. What time did it start?`, tans(start),
        ["Count backward from the end time.", "Take away the hours first, then the minutes."],
        [`${tstr(end)} − ${dur(durs[0])} = ${tstr(start)}.`, `**Answer:** ${tstr(start)}`], { start, durs, ask }, { keypad: "time", ...ex });
    }
    const q = durs.length === 1 ? `${name}'s ${act} starts at **${tstr(start)}** and lasts **${dur(durs[0])}**. What time does it end?`
      : `${name} starts ${actA} at **${tstr(start)}**. It lasts **${dur(durs[0])}**. Right after, ${name} has ${r.pick(["lunch", "a snack", "reading time", "a music lesson"])} for **${dur(durs[1])}**. What time is ${name} finished?`;
    return P(q, tans(end), ["Count forward from the start time.", durs.length > 1 ? "Add the two lengths together first." : "Jump the hours first, then the minutes."],
      [...(durs.length > 1 ? [`Total time: ${dur(durs[0])} + ${dur(durs[1])} = ${dur(sum(durs))}.`] : []), `${tstr(start)} + ${dur(sum(durs))} = ${tstr(end)}.`, `**Answer:** ${tstr(end)}`],
      { start, durs, ask }, { keypad: "time", ...ex });
  },
};

/* ============================================================ GRADE 2: price differences, sharing money */
G["fl.priceDiff"] = {
  lesson: "To find **how much more** one thing costs than another, **subtract** the smaller price from the bigger one.\n\nA backpack costs \\$14 and a lunch box costs \\$9. The backpack costs \\$14 − \\$9 = **\\$5 more**.\n\nWith dollars and cents, line up the decimal points or count up: from \\$2.75 to \\$4.00 is 25¢ + \\$1 = \\$1.25.",
  gen(r, level) {
    const it = r.sample(["a backpack", "a lunch box", "a water bottle", "a puzzle", "a jump rope", "a comic book", "a paint set", "a flashlight"], 3);
    const Cap = (x) => x[0].toUpperCase() + x.slice(1);
    if (level === 4) {
      const a = amt(r, 1, 9, 5), d = amt(r, 0.25, 5, 5);
      return P(`${Cap(it[0])} costs **${usd(a)}**. ${Cap(it[1])} costs **${usd(d)} more** than that. How much does ${it[1]} cost?`, cash(a + d),
        ["\"More\" means add.", `${usd(a)} + ${usd(d)}`], [`${usd(a)} + ${usd(d)} = ${usd(a + d)}.`], { a, d, ask: "add" });
    }
    if (level === 5) {
      const d = draw(() => [amt(r, 6, 20, 5), amt(r, 1, 5, 5), amt(r, 1, 5, 5)], ([x, y, z]) => x - y - z >= 0.25);
      const v = d[0] - d[1] - d[2];
      return P(`${Cap(it[0])} costs **${usd(d[0])}**. ${Cap(it[1])} costs **${usd(d[1])}** and ${it[2]} costs **${usd(d[2])}**. How much more does ${it[0]} cost than the other two **together**?`, cash(v),
        ["First add the two cheaper prices.", "Then subtract that from the bigger price."], [`${usd(d[1])} + ${usd(d[2])} = ${usd(d[1] + d[2])}.`, `${usd(d[0])} − ${usd(d[1] + d[2])} = ${usd(v)}.`], { a: d[0], b: [d[1], d[2]], ask: "more2" });
    }
    const [x, y] = draw(() => (level === 1 ? [r.int(2, 20), r.int(1, 19)] : level === 2 ? [r.int(10, 99) / 100, r.int(5, 95) / 100] : [amt(r, 1, 10, 5), amt(r, 0.5, 9.5, 5)]), ([a, b]) => a > b);
    return P(`${Cap(it[0])} costs **${usd(x)}** and ${it[1]} costs **${usd(y)}**. How much more does ${it[0]} cost?`, cash(x - y),
      ["\"How much more\" means subtract.", "Bigger price − smaller price."], [`${usd(x)} − ${usd(y)} = ${usd(x - y)}.`], { a: x, b: [y], ask: "more" });
  },
};

G["fl.shareSplit"] = {
  lesson: "When friends **share a cost equally**, each person pays the same part. **Divide** the total by the number of people.\n\nThree friends buy a pizza for \\$12. Each pays \\$12 ÷ 3 = **\\$4**. Check: \\$4 + \\$4 + \\$4 = \\$12.\n\nIf you know what each person pays, **multiply** to find the total: 4 friends × \\$3 each = \\$12.",
  gen(r, level) {
    const thing = r.pick(["a pizza", "a gift for their teacher", "a pack of trading cards", "a game", "a bag of oranges", "a kite"]);
    const n = level === 1 ? 2 : r.int(2, level <= 2 ? 5 : 4);
    if (level === 4) {
      const per = amt(r, 1, 6, 25);
      return P(`**${n} friends** each pay **${usd(per)}** for ${thing}. How much does ${thing} cost?`, cash(per * n),
        ["Each person pays the same amount.", "Multiply what one person pays by the number of people."], [`${usd(per)} × ${n} = ${usd(per * n)}.`], { n, per, ask: "total" });
    }
    const per = level <= 2 ? r.int(2, 10) : amt(r, 1, 6, 25);
    const coupon = level === 5 ? r.int(1, 5) : 0;
    const total = per * n + coupon;
    return P(level === 5 ? `${thing[0].toUpperCase() + thing.slice(1)} costs **${usd(total)}**. A coupon takes **${usd(coupon)} off**. **${n} friends** split the rest equally. How much does each friend pay?`
      : `**${n} friends** share the cost of ${thing} equally. It costs **${usd(total)}**. How much does each friend pay?`, cash(per),
      [coupon ? "First take off the coupon." : "Sharing equally means dividing.", `Divide by ${n}.`],
      [...(coupon ? [`${usd(total)} − ${usd(coupon)} = ${usd(total - coupon)}.`] : []), `${usd(total - coupon)} ÷ ${n} = ${usd(per)}.`], { n, total, coupon, ask: "each" });
  },
};

/* ============================================================ GRADES 2-3: fewest coins and bills */
const DEN = [[2000, "\\$20 bill", "\\$20 bills"], [1000, "\\$10 bill", "\\$10 bills"], [500, "\\$5 bill", "\\$5 bills"], [100, "\\$1 bill", "\\$1 bills"], [25, "quarter", "quarters"], [10, "dime", "dimes"], [5, "nickel", "nickels"], [1, "penny", "pennies"]];
function greedy(c, allowed) { const out = []; for (const [v, one, many] of DEN) if (allowed.includes(v)) { const k = Math.floor(c / v); if (k) { out.push(`${k} ${k === 1 ? one : many}`); c -= k * v; } } return out; }
const greedyCount = (c, allowed) => { let n = 0; for (const [v] of DEN) if (allowed.includes(v)) { n += Math.floor(c / v); c %= v; } return n; };
const centsTxt = (c) => (c < 100 ? `${c}¢` : usd(c / 100));
G["fl.fewest"] = {
  lesson: (p = {}) => (p.mode === "change"
    ? "Cashiers try to give change using the **fewest bills and coins**. The trick: always use the **biggest** bill or coin that still fits, then repeat with what is left.\n\nChange of \\$7.40: a \\$5 bill (\\$2.40 left), two \\$1 bills (40¢ left), a quarter (15¢ left), a dime (5¢ left), a nickel. That's **6 pieces**.\n\nFirst find the change (paid − price), then break it into bills and coins."
    : "You can make the same amount with many different coins. To use the **fewest coins**, start with the **biggest coin that fits**, use as many as you can, and then move to the next coin.\n\n41¢: one quarter (16¢ left), one dime (6¢ left), one nickel (1¢ left), one penny. That's **4 coins**.\n\nUsing big coins first keeps your pocket light!"),
  gen(r, level, p = {}) {
    if (p.mode === "change") {
      const paid = L(level, [1, 5, 10, 20, 50]);
      const priceC = draw(() => r.int(level === 1 ? 5 : 100, paid * 100 - 1), (x) => x % 100 !== 0 || level > 1);
      const c = paid * 100 - priceC, allowed = DEN.map((d) => d[0]);
      const v = greedyCount(c, allowed);
      return P(`An item costs **${usd(priceC / 100)}** and you pay with **${paid === 1 ? "one dollar" : usd(paid)}**. The cashier gives your change using the **fewest** bills and coins. How many bills and coins do you get in all?`, num(v),
        ["First find the change: amount paid − price.", "Then use the biggest bill or coin that fits, again and again."],
        [`Change: ${usd(paid)} − ${usd(priceC / 100)} = ${centsTxt(c)}.`, `Fewest pieces: ${greedy(c, allowed).join(", ")}.`, `**Answer:** ${v}`], { cents: c, allowed, price: priceC, paid });
    }
    const noQ = level === 5;
    const allowed = noQ ? [10, 5, 1] : [25, 10, 5, 1];
    const c = r.int(L(level, [6, 15, 40, 60, 30]), L(level, [20, 45, 99, 99, 95]));
    const v = greedyCount(c, allowed);
    return P(noQ ? `The shop has **no quarters** today. What is the fewest number of coins (dimes, nickels and pennies) that make **${c}¢**?` : `What is the **fewest** number of coins that make **${c}¢**?`, num(v),
      ["Start with the biggest coin that fits.", noQ ? "Use as many dimes as you can, then nickels, then pennies." : "Quarter 25¢, dime 10¢, nickel 5¢, penny 1¢."],
      [`${greedy(c, allowed).join(", ")}.`, `**Answer:** ${v} coins`], { cents: c, allowed });
  },
};

/* ============================================================ GRADE 3: buying several, savings chart, timetable, lemonade profit */
const GOODS = [["notebook", 1, 4, "notebooks"], ["juice box", 0.5, 2, "juice boxes"], ["pencil pack", 1, 3, "pencil packs"], ["toy car", 2, 6, "toy cars"], ["bag of apples", 2, 5, "bags of apples"], ["comic", 2, 5, "comics"], ["marker set", 3, 8, "marker sets"], ["sticker sheet", 0.5, 2, "sticker sheets"]];
G["fl.multiBuy"] = {
  lesson: "When you buy **several of the same thing**, multiply: **number of items × price of one**.\n\n4 juice boxes at \\$1.25 each cost 4 × \\$1.25 = \\$5.00.\n\nTo see **how many you can afford**, divide your money by the price and keep only the whole number: with \\$10 and books at \\$3, you can buy 3 books (\\$9) with \\$1 left over.",
  gen(r, level) {
    const name = who(r);
    const it = r.sample(GOODS, 2);
    const pr = (g) => (level === 1 ? r.int(Math.max(1, Math.ceil(g[1])), g[2]) : amt(r, g[1], g[2], 25));
    if (level === 5) {
      const price = amt(r, 1.25, 4, 25), budget = draw(() => r.int(5, 20), (b) => b >= price);
      const n = Math.floor(budget / price + 1e-9);
      return P(`${name} has **${usd(budget)}**. Each ${it[0][0]} costs **${usd(price)}**. What is the greatest number of ${it[0][3]} ${name} can buy?`, num(n),
        ["Divide the money by the price.", "You can only buy whole items, so drop any remainder."], [`${usd(budget)} ÷ ${usd(price)} = ${fmt(budget / price, 2)}…`, `${n} ${n === 1 ? it[0][0] : it[0][3]} cost${n === 1 ? "s" : ""} ${usd(n * price)}; one more would cost ${usd((n + 1) * price)}, too much.`, `**Answer:** ${n}`],
        { price, budget, ask: "afford" });
    }
    const lines = draw(() => { const ls = [[pr(it[0]), r.int(2, level === 1 ? 5 : 4), it[0][3]]]; if (level >= 3) ls.push([pr(it[1]), r.int(2, 4), it[1][3]]); return ls; },
      (ls) => level !== 4 || sum(ls.map(([p_, n]) => p_ * n)) < 20);
    const tot = sum(lines.map(([p_, n]) => p_ * n));
    const work = lines.map(([p_, n]) => `${n} × ${usd(p_)} = ${usd(p_ * n)}`);
    const txt = lines.map(([p_, n, nm]) => `**${n} ${nm}** at ${usd(p_)} each`).join(" and ");
    if (level === 4) {
      const paid = tot < 10 ? 10 : 20;
      return P(`${name} buys ${txt}, and pays with a **${usd(paid)}** bill. How much change should ${name} get?`, cash(paid - tot),
        ["Find the cost of each kind of item, then add.", "Change = amount paid − total."], [...work, `Total: ${usd(tot)}.`, `Change: ${usd(paid)} − ${usd(tot)} = ${usd(paid - tot)}.`], { lines: lines.map(([a, b]) => [a, b]), paid, ask: "change" });
    }
    return P(`${name} buys ${txt}. What is the total cost?`, cash(tot), ["Multiply the number of items by the price of one.", lines.length > 1 ? "Then add the two amounts." : "Repeated addition works too."],
      [...work, ...(lines.length > 1 ? [`Total: ${usd(tot)}.`] : [])], { lines: lines.map(([a, b]) => [a, b]), ask: "total" });
  },
};

G["fl.savingsTable"] = {
  lesson: "A **savings chart** keeps track of how much you put away each week. Tables make it easy to compare and add.\n\nRead across each row: Week 2, \\$4 means you saved \\$4 in week 2. Add the column to find the **total saved**. Look for the biggest number to find your best week.\n\nThe **average** (mean) is the total shared equally among the weeks: \\$12 over 4 weeks is \\$3 a week.",
  gen(r, level) {
    const n = level <= 3 ? 4 : r.int(5, 6), name = who(r);
    const ask = L(level, ["total", "most", "range", "afterSpend", "avg"]);
    const mk = () => (level <= 3 ? r.int(1, 12) : amt(r, 1, 10, 25));
    const amounts = draw(() => { const a = Array.from({ length: n }, mk); if (ask === "avg") { const avg = amt(r, 2, 8, 25); a[n - 1] = r2(avg * n - sum(a.slice(0, -1))); } return a; },
      (a) => a.every((x) => x >= 0.25) && (ask === "total" || ask === "afterSpend" || ask === "avg" || (a.filter((x) => x === Math.max(...a)).length === 1 && a.filter((x) => x === Math.min(...a)).length === 1)));
    const vis = { type: "table", head: ["Week", "Amount saved"], rows: amounts.map((x, i) => [`Week ${i + 1}`, usd(x)]) };
    const tot = r2(sum(amounts));
    if (ask === "most") {
      const i = amounts.indexOf(Math.max(...amounts));
      return choiceP(`${name} kept this savings chart. In which week did ${name} save the **most**?`, amounts.map((_, k) => `Week ${k + 1}`), i,
        ["Compare the amounts.", "Find the biggest number in the table."], [`The biggest amount is ${usd(amounts[i])}.`, `**Answer:** Week ${i + 1}`], { amounts, ask }, { visual: vis });
    }
    if (ask === "range") {
      const hi = Math.max(...amounts), lo = Math.min(...amounts);
      return P(`${name} kept this savings chart. How much more did ${name} save in the best week than in the worst week?`, cash(hi - lo),
        ["Find the biggest and the smallest amounts.", "Subtract."], [`Best: ${usd(hi)}. Worst: ${usd(lo)}.`, `${usd(hi)} − ${usd(lo)} = ${usd(hi - lo)}.`], { amounts, ask }, { visual: vis });
    }
    if (ask === "afterSpend") {
      const spend = amt(r, 1, Math.max(1, tot - 1), 25);
      return P(`${name} kept this savings chart. Then ${name} spent **${usd(spend)}** on a book. How much savings are left?`, cash(tot - spend),
        ["Add up all the weeks.", "Subtract what was spent."], [`Total saved: ${usd(tot)}.`, `${usd(tot)} − ${usd(spend)} = ${usd(tot - spend)}.`], { amounts, ask, spend }, { visual: vis });
    }
    if (ask === "avg") {
      return P(`${name} kept this savings chart. What is the **average** (mean) amount saved per week?`, cash(tot / n),
        ["Add up all the weeks.", `Divide the total by ${n} weeks.`], [`Total: ${usd(tot)}.`, `${usd(tot)} ÷ ${n} = ${usd(tot / n)}.`], { amounts, ask }, { visual: vis });
    }
    return P(`${name} kept this savings chart. How much did ${name} save in all?`, cash(tot), ["Add the amounts for every week.", "Add two at a time."],
      [`${amounts.map(usd).join(" + ")} = ${usd(tot)}.`], { amounts, ask }, { visual: vis });
  },
};

const STOPS = ["Library", "Park", "School", "Market", "Station", "Museum"];
G["fl.timetable"] = {
  lesson: "A **timetable** shows when a bus or train reaches each stop. Each **column** is one bus; each **row** is one stop.\n\nTo see when a bus arrives somewhere, go down its column to the stop's row. To find a **travel time**, subtract the departure time from the arrival time: leaving at 7:15 and arriving at 7:40 takes 25 minutes.\n\nIf you get to the stop late, look for the **next** time that is after you arrive. If you must arrive by a certain time, pick the **latest** bus that still gets there in time.",
  gen(r, level, p = {}) {
    const b4 = p.band === "4";
    const ns = b4 ? 4 : 3, nt = b4 ? 4 : 3;
    const stops = r.sample(STOPS, ns);
    const legs = Array.from({ length: ns - 1 }, () => 5 * r.int(1, b4 ? 4 : 3));
    const gaps = b4 ? Array.from({ length: nt - 1 }, () => 5 * r.int(2, 5)) : Array(nt - 1).fill(r.pick([15, 20, 30]));
    const first = 60 * r.int(6, 8) + 5 * r.int(0, 3);
    const deps = [first]; gaps.forEach((g) => deps.push(deps[deps.length - 1] + g));
    const trips = deps.map((d) => { const t = [d]; legs.forEach((l) => t.push(t[t.length - 1] + l)); return t; });
    const vis = { type: "table", head: ["Stop", ...trips.map((_, i) => `Bus ${i + 1}`)], rows: stops.map((s, i) => [s, ...trips.map((t) => tstr(t[i]))]) };
    const last = ns - 1;
    const ex = { visual: vis };
    if (level === 1) {
      const t = r.int(0, nt - 1), s = r.int(1, last);
      return P(`Use the timetable. When does **Bus ${t + 1}** reach **${stops[s]}**?`, tans(trips[t][s]), ["Find the Bus column.", `Go down to the ${stops[s]} row.`],
        [`Bus ${t + 1} is at ${stops[s]} at ${tstr(trips[t][s])}.`], { trips, stops, ask: "read", t, s }, { keypad: "time", ...ex });
    }
    if (level === 2) {
      const t = r.int(0, nt - 1);
      return P(`You catch the bus that leaves **${stops[0]}** at **${tstr(trips[t][0])}**. When will you reach **${stops[last]}**?`, tans(trips[t][last]),
        ["Find the column that starts with that time.", "Read down to the last stop."], [`That is Bus ${t + 1}. It reaches ${stops[last]} at ${tstr(trips[t][last])}.`], { trips, stops, ask: "arrive", t }, { keypad: "time", ...ex });
    }
    if (level === 3) {
      const i = r.int(0, last - 1), j = r.int(i + 1, last), t = r.int(0, nt - 1);
      const v = trips[t][j] - trips[t][i];
      return P(`Use the timetable. How many minutes does the bus take to go from **${stops[i]}** to **${stops[j]}**?`, num(v, { unit: "minutes" }),
        ["Pick any bus and read both times.", "Subtract the earlier time from the later time."], [`Bus ${t + 1}: ${tstr(trips[t][i])} to ${tstr(trips[t][j])} is ${v} minutes.`], { trips, stops, ask: "travel", i, j }, { unit: "minutes", ...ex });
    }
    if (level === 4) {
      const t = r.int(1, nt - 1), x = trips[t - 1][0] + r.int(1, trips[t][0] - trips[t - 1][0] - 1);
      return P(`You get to the **${stops[0]}** stop at **${tstr(x)}**. When does the next bus leave ${stops[0]}?`, tans(trips[t][0]),
        ["Look along the first row.", `Find the first time after ${tstr(x)}.`], [`Bus ${t} left at ${tstr(trips[t - 1][0])}, before you arrived.`, `The next bus is Bus ${t + 1} at ${tstr(trips[t][0])}.`], { trips, stops, ask: "next", x }, { keypad: "time", ...ex });
    }
    const t = r.int(0, nt - 2), D = trips[t][last] + r.int(0, trips[t + 1][last] - trips[t][last] - 1);
    return P(`You must be at **${stops[last]}** by **${tstr(D)}**. What is the **latest** time you can leave **${stops[0]}**?`, tans(trips[t][0]),
      [`Look along the ${stops[last]} row for buses that arrive by ${tstr(D)}.`, "Pick the last one of those, then read its first stop time."], [`Bus ${t + 1} arrives at ${tstr(trips[t][last])}${t + 2 <= nt ? `; Bus ${t + 2} arrives at ${tstr(trips[t + 1][last])}, too late` : ""}.`, `So leave ${stops[0]} at ${tstr(trips[t][0])}.`],
      { trips, stops, ask: "latest", D }, { keypad: "time", ...ex });
  },
};

G["fl.profit"] = {
  lesson: "A small business, like a lemonade stand, has **revenue** and **costs**.\n\n**Revenue** is the money that comes in from sales: cups sold × price per cup. **Costs** are what you spend to make the product: lemons, sugar, cups.\n\n**Profit = revenue − costs.** Sell 20 cups at 50¢ (\\$10 revenue) after spending \\$6 on supplies, and your profit is \\$4.\n\nTo **break even**, sell enough to cover your costs.",
  gen(r, level) {
    const name = who(r), thing = r.pick(["cupcakes", "cookies", "bracelets", "bookmarks", "muffins"]); // countable, so "sells 11 cupcakes" reads well
    const price = level === 1 ? r.int(1, 2) : level === 2 ? r.pick([0.25, 0.5, 0.75, 1, 1.25]) : r.pick([0.5, 0.75, 1, 1.25]);
    if (level <= 2) {
      const n = r.int(level === 1 ? 3 : 4, level === 1 ? 10 : 20);
      return P(`${name} sells ${thing} for **${usd(price)}** each and sells **${n}**. How much money (revenue) does ${name} take in?`, cash(n * price),
        ["Revenue = number sold × price.", `${n} × ${usd(price)}`], [`${n} × ${usd(price)} = ${usd(n * price)}.`], { price, n, costs: [], days: 1, ask: "revenue" });
    }
    const costs = [amt(r, 1, 4, 25), amt(r, 1, 4, 25)];
    const cost = sum(costs);
    if (level === 5) {
      const v = Math.ceil(cost / price - 1e-9);
      return P(`${name}'s ${thing} supplies cost **${usd(costs[0])}** and **${usd(costs[1])}**. Each sells for **${usd(price)}**. How many must ${name} sell to **cover the costs** (break even or better)?`, num(v),
        ["Find the total cost.", "Divide by the price, and round up to a whole number."], [`Total cost: ${usd(cost)}.`, `${usd(cost)} ÷ ${usd(price)} = ${fmt(cost / price, 2)}, so ${v}.`], { price, costs, ask: "breakeven" });
    }
    const n = draw(() => r.int(8, 40), (x) => x * price > cost + 0.5);
    const prof = n * price - cost;
    if (level === 3) return P(`${name} sells **${n}** ${thing} at **${usd(price)}** each. Supplies cost **${usd(costs[0])}** and **${usd(costs[1])}**. What is the profit?`, cash(prof),
      ["Profit = revenue − costs.", "Find the revenue and the total cost first."], [`Revenue: ${n} × ${usd(price)} = ${usd(n * price)}.`, `Costs: ${usd(costs[0])} + ${usd(costs[1])} = ${usd(cost)}.`, `Profit: ${usd(n * price)} − ${usd(cost)} = ${usd(prof)}.`], { price, n, costs, days: 1, ask: "profit" });
    const days = r.int(2, 5);
    return P(`Each day ${name} sells **${n}** ${thing} at **${usd(price)}** and spends **${usd(costs[0])}** and **${usd(costs[1])}** on supplies. What is the total profit for **${days} days**?`, cash(prof * days),
      ["Find one day's profit.", `Multiply by ${days}.`], [`One day: ${usd(n * price)} − ${usd(cost)} = ${usd(prof)}.`, `${days} days: ${usd(prof)} × ${days} = ${usd(prof * days)}.`], { price, n, costs, days, ask: "profit" });
  },
};

/* ============================================================ GRADE 4: estimating, recipes, coupons */
G["fl.estimate"] = {
  lesson: "Shoppers often **estimate** a total before reaching the checkout. Round each price to the nearest dollar, then add the easy numbers.\n\n\\$3.79 rounds up to \\$4 (79¢ is more than 50¢). \\$5.25 rounds down to \\$5 (25¢ is less than 50¢). So \\$3.79 + \\$5.25 is about \\$4 + \\$5 = **\\$9**.\n\nFor bigger prices, round to the nearest **ten** dollars: \\$47.20 is about \\$50.\n\nEstimating helps you notice mistakes and know whether you brought enough money.",
  gen(r, level) {
    const n = L(level, [2, 3, 4, 3, 3]);
    const tens = level === 5;
    const prices = Array.from({ length: n }, () => (tens ? r.int(11, 99) : r.int(1, 19)) + draw(() => r.int(1, 99), (c) => c !== 50) / 100);
    const rnd1 = (x) => (tens ? Math.round(x / 10) * 10 : Math.round(x));
    const ests = prices.map(rnd1), est = sum(ests), exact = r2(sum(prices));
    const work = prices.map((x, i) => `${usd(x)} ≈ ${usd(ests[i])}`).join("; ");
    if (level === 4) {
      const B = draw(() => r.int(est - 4, est + 4), (b) => (est <= b && exact <= b) || (est > b && exact > b));
      const ok = est <= B;
      return choiceP(`You have **${usd(B)}**. You want to buy items costing ${prices.map(usd).join(", ")}. Round each price to the nearest dollar. Based on your estimate, do you have enough?`, ["Yes, I have enough", "No, I need more"], ok ? 0 : 1,
        ["Round each price to the nearest dollar.", "Add the rounded prices and compare with your money."], [work + ".", `Estimate: ${usd(est)}. ${ok ? "That is not more than" : "That is more than"} ${usd(B)}.`, `**Answer:** ${ok ? "Yes, I have enough" : "No, I need more"}`],
        { prices, B, ask: "enough" });
    }
    return P(`Estimate the total by rounding each price to the nearest **${tens ? "ten dollars" : "dollar"}**: ${prices.map(usd).join(", ")}. What is your estimate?`, cash(est),
      [tens ? "Look at the ones digit: 5 or more rounds up." : "Look at the cents: more than 50¢ rounds up, less rounds down.", "Add the rounded amounts."],
      [work + ".", `Estimate: ${ests.map((x) => usd(x)).join(" + ")} = ${usd(est)}.`, `(The exact total is ${usd(exact)}, close to the estimate.)`], { prices, tens, ask: "est" });
  },
};

const INGR = [["flour", "cups"], ["sugar", "cups"], ["milk", "cups"], ["oats", "cups"], ["butter", "tablespoons"], ["vanilla", "teaspoons"], ["rice", "cups"], ["water", "cups"]];
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
G["fl.recipe"] = {
  lesson: (p = {}) => (p.band === "5"
    ? "To **scale a recipe**, multiply every ingredient by the same **scale factor**: new servings ÷ old servings.\n\nA recipe for 4 needs 2 cups of flour. For 6 people the factor is 6 ÷ 4 = 1.5, so use 2 × 1.5 = **3 cups**. For 2 people the factor is 2 ÷ 4 = 0.5: use 1 cup.\n\nIt can help to find the amount for **one serving** first (2 ÷ 4 = 0.5 cup), then multiply by the servings you want.\n\nKeep the factor the same for every ingredient, or the dish will taste different."
    : "Recipes say how many people they **serve**. To cook for more or fewer people, change every ingredient by the same amount.\n\n**Double** a recipe (2×) to serve twice as many. **Triple** it (3×) for three times as many. **Halve** it (÷ 2) for half as many.\n\nPancakes for 4 use 1.5 cups of milk. Pancakes for 8 (double) use 1.5 × 2 = **3 cups**. Pancakes for 2 (half) use 0.75 cup."),
  gen(r, level, p = {}) {
    const [ing, unit] = r.pick(INGR);
    const un = (x, u) => (x === 1 ? u.replace(/s$/, "") : u);
    let S, T, q;
    if (p.band === "5") {
      const pairs = L(level, [[[4, 6], [2, 3], [6, 9]], [[4, 10], [6, 8], [8, 12], [6, 15]], [[12, 8], [6, 4], [9, 6], [10, 4]], [[4, 6], [6, 10], [8, 10], [12, 9]], [[3, 5], [5, 8], [8, 20], [10, 25]]]);
      [S, T] = r.pick(pairs);
      const g = gcd(S, T), k = r.int(1, level >= 4 ? 8 : 6);
      q = ((S / g) * k) / (unit === "cups" ? 4 : 2);
    } else {
      S = r.pick([2, 4, 6]);
      const f = L(level, [[2], [3], [0.5], [2, 3, 0.5], [4, 0.5]]);
      T = S * r.pick(f);
      if (!Number.isInteger(T)) T = S * 2;
      q = r.pick([0.5, 1, 1.5, 2, 2.5, 3]);
    }
    const v = (q * T) / S;
    const other = level >= 4 ? r.pick(INGR.filter((x) => x[0] !== ing)) : null;
    const oq = other ? r.pick([1, 2, 3]) : 0;
    return P(`A recipe serves **${S}** and uses **${fmt(q)} ${un(q, unit)} of ${ing}**${other ? ` and ${oq} ${un(oq, other[1])} of ${other[0]}` : ""}. How many ${unit} of ${ing} do you need to serve **${T}**?`, num(v, { unit }),
      [`Scale factor = ${T} ÷ ${S}.`, `Multiply ${fmt(q)} by the factor.`],
      [`Factor: ${T} ÷ ${S}${Number.isInteger((T / S) * 100) ? ` = ${fmt(T / S)}` : ""}.`, `One serving: ${fmt(q)} ÷ ${S}; for ${T}: ${fmt(q)} × ${T} ÷ ${S} = ${fmt(v)} ${unit}.`, `**Answer:** ${fmt(v)}`], { S, T, q }, { unit });
  },
};

G["fl.coupon"] = {
  lesson: "Stores use **deals** to bring in shoppers. Read them carefully!\n\nA **dollar-off coupon** subtracts a set amount: \\$3 off a \\$12 shirt makes it \\$9. **Buy one, get one free** (BOGO) means every second item is free: 4 cans at \\$2 cost only 2 × \\$2 = \\$4. **Buy one, get one half off** means pairs cost 1.5 times the price.\n\nSome coupons work only if you spend at least a certain amount, like \"\\$5 off orders of \\$30 or more\". Compare deals by working out what you would actually pay.",
  gen(r, level) {
    const it = r.pick(["cereal", "shampoo", "pasta sauce", "socks", "notebooks", "juice"]);
    if (level === 1) {
      const pr = amt(r, 4, 15, 25), off = r.int(1, 3);
      return P(`A box of ${it} costs **${usd(pr)}**. You have a coupon for **${usd(off)} off**. What do you pay?`, cash(pr - off), ["A dollar-off coupon is subtracted from the price.", `${usd(pr)} − ${usd(off)}`], [`${usd(pr)} − ${usd(off)} = ${usd(pr - off)}.`], { ask: "off", pr, off });
    }
    if (level === 2) {
      const pr = amt(r, 1, 6, 25), n = 2 * r.int(1, 3);
      return P(`${it[0].toUpperCase() + it.slice(1)} is **buy one, get one free** at **${usd(pr)}** each. How much do you pay for **${n}**?`, cash((n / 2) * pr), ["Every second item is free.", `You pay for ${n / 2} of them.`], [`Pay for ${n / 2}: ${n / 2} × ${usd(pr)} = ${usd((n / 2) * pr)}.`], { ask: "bogo", pr, n });
    }
    if (level === 3) {
      const pr = 2 * amt(r, 1, 5, 25), pairs = r.int(1, 3);
      return P(`${it[0].toUpperCase() + it.slice(1)} costs **${usd(pr)}** each, with **buy one, get one half off**. How much do you pay for **${2 * pairs}**?`, cash(pairs * 1.5 * pr),
        ["In each pair, one is full price and one is half price.", `One pair costs ${usd(pr)} + ${usd(pr / 2)}.`], [`One pair: ${usd(pr)} + ${usd(pr / 2)} = ${usd(1.5 * pr)}.`, `${pairs} pair${pairs > 1 ? "s" : ""}: ${usd(1.5 * pr * pairs)}.`], { ask: "half", pr, pairs });
    }
    if (level === 4) {
      const d = draw(() => ({ pr: r.int(10, 60), off: r.int(3, 10), pct: r.pick([10, 20, 25]) }), (d) => Math.abs((d.pr * d.pct) / 100 - d.off) >= 0.5);
      const pctSave = (d.pr * d.pct) / 100, best = pctSave > d.off ? 1 : 0;
      const opts = [`the ${usd(d.off)}-off coupon`, `the ${d.pct}%-off coupon`];
      return choiceP(`A jacket costs **${usd(d.pr)}**. You may use **one** coupon: **${usd(d.off)} off** or **${d.pct}% off**. Which saves you more?`, opts, best,
        ["Work out how many dollars the percent coupon saves.", `${d.pct}% of ${usd(d.pr)} = ${d.pct} ÷ 100 × ${d.pr}.`], [`${d.pct}% off saves ${usd(pctSave)}; the other saves ${usd(d.off)}.`, `**Answer:** ${opts[best]}`], { ask: "compare", ...d });
    }
    const items = Array.from({ length: 3 }, () => amt(r, 4, 15, 25)), tot = r2(sum(items));
    const off = r.pick([5, 10]), min = draw(() => 5 * r.int(4, 9), (m) => Math.abs(m - tot) >= 1);
    const ok = tot >= min, pay = ok ? tot - off : tot;
    return P(`You buy items for ${items.map(usd).join(", ")}. The store has a coupon: **${usd(off)} off orders of ${usd(min)} or more**. What do you pay?`, cash(pay),
      ["Add the prices first.", `Check whether the total reaches ${usd(min)}.`], [`Total: ${usd(tot)}.`, ok ? `${usd(tot)} is at least ${usd(min)}, so take off ${usd(off)}: ${usd(pay)}.` : `${usd(tot)} is less than ${usd(min)}, so the coupon doesn't apply: ${usd(pay)}.`], { ask: "min", items, off, min });
  },
};

/* ============================================================ GRADE 5: percent saved, utility bills, trip budgets */
G["fl.percentSave"] = {
  lesson: "A simple saving habit: **save a percent of everything you earn**.\n\n**Percent** means \"out of 100\". To save 10% of \\$40, find 10 ÷ 100 × 40 = **\\$4**. Shortcut: 10% moves the decimal point one place left; 20% is double 10%; 25% is one quarter; 50% is half.\n\nIf you know the amount you want to save and the percent, work backwards: saving \\$6 at 20% means you earned \\$6 ÷ 0.20 = \\$30.",
  gen(r, level) {
    const name = who(r);
    if (level === 5) {
      const p_ = r.pick([10, 20, 25, 50]), E = r.pick([10, 20, 40]) * r.int(1, 6), S = (E * p_) / 100;
      return P(`${name} always saves **${p_}%** of earnings. This month ${name} saved **${usd(S)}**. How much did ${name} earn?`, cash(E),
        [`${usd(S)} is ${p_}% of the earnings.`, `Divide ${usd(S)} by ${p_ / 100}.`], [`${usd(S)} ÷ ${fmt(p_ / 100)} = ${usd(E)}.`], { p: p_, S, ask: "earned" });
    }
    const p_ = L(level, [[10], [20, 25, 50], [15, 12, 30], [10, 20, 25], [10]]);
    const pp = r.pick(p_);
    const E = level === 1 ? 10 * r.int(2, 20) : level === 2 ? 4 * r.int(5, 25) : draw(() => r.int(20, 150), (e) => ((e * pp) % 1 === 0));
    const s = (E * pp) / 100;
    if (level === 4) {
      const spend = amt(r, 1, Math.max(1, E - s - 1), 25);
      return P(`${name} earns **${usd(E)}**, saves **${pp}%** of it, and spends **${usd(spend)}** on a gift. How much money is left to spend?`, cash(E - s - spend),
        [`First find ${pp}% of ${usd(E)}.`, "Subtract the savings and the gift from the earnings."], [`Saved: ${pp}% of ${usd(E)} = ${usd(s)}.`, `Left: ${usd(E)} − ${usd(s)} − ${usd(spend)} = ${usd(E - s - spend)}.`], { E, p: pp, spend, ask: "left" });
    }
    return P(`${name} earns **${usd(E)}** and saves **${pp}%** of it. How much does ${name} save?`, cash(s), [`${pp}% means ${pp} out of every 100.`, `${pp} ÷ 100 × ${E}`], [`${pp}% of ${usd(E)} = ${usd(s)}.`], { E, p: pp, ask: "save" });
  },
};

G["fl.utility"] = {
  lesson: (p = {}) => (p.band === "7"
    ? "Some utilities charge **tiered rates**: the first block of energy costs one price and anything above it costs more. This encourages saving energy.\n\nExample plan: first 500 kWh at 12¢, every kWh above 500 at 18¢, plus a \\$10 service fee. Using 650 kWh: 500 × \\$0.12 = \\$60, 150 × \\$0.18 = \\$27, total \\$60 + \\$27 + \\$10 = **\\$97**.\n\nCutting usage saves money at the **top** tier rate first."
    : p.band === "6"
      ? "Meters measure what you use. Your bill shows a **previous reading** and a **current reading**; usage is the difference.\n\nIf the electric meter read 18,240 last month and 18,795 now, you used 18,795 − 18,240 = 555 kWh. At 14¢ per kWh that is 555 × \\$0.14 = \\$77.70, plus any **fixed service fee**.\n\nWater is often billed per **1,000 gallons** or per **unit** of 100 cubic feet."
      : "Electricity is measured in **kilowatt-hours** (kWh). A utility bill multiplies how much you used by the **rate**, then adds a fixed **service fee**.\n\n**Bill = usage × rate + fee.** Using 400 kWh at 15¢ per kWh costs 400 × \\$0.15 = \\$60; with a \\$9 fee the bill is **\\$69**.\n\nTurning off lights and unplugging chargers lowers the usage part of the bill."),
  gen(r, level, p = {}) {
    const band = p.band || "5";
    const fee = r.pick([5, 8, 9, 10, 12]);
    const rateTxt = (c) => `${fmt(c)}¢ per kWh`;
    if (band === "7") {
      const T = r.pick([400, 500, 600]), a = r.pick([10, 11, 12, 13]), b = a + r.pick([4, 5, 6, 7]);
      const card = { type: "table", head: ["Usage", "Rate"], rows: [[`First ${T} kWh`, `${a}¢ per kWh`], [`Each kWh above ${T}`, `${b}¢ per kWh`], ["Service fee", usd(fee)]] };
      const u = level === 1 ? r.int(15, T / 10 - 1) * 10 : T + 10 * r.int(5, 40);
      const cost = (x) => (Math.min(x, T) * a + Math.max(0, x - T) * b) / 100;
      const ex = { visual: card };
      if (level <= 2) return P(`Use the rate card. A home uses **${u} kWh**. What is the energy charge (before the service fee)?`, cash(cost(u)),
        ["Split the usage into the two tiers.", "Multiply each part by its rate."], [`${Math.min(u, T)} × ${rateD(a)} = ${usd((Math.min(u, T) * a) / 100)}.`, ...(u > T ? [`${u - T} × ${rateD(b)} = ${usd(((u - T) * b) / 100)}.`] : []), `Energy charge: ${usd(cost(u))}.`], { T, a, b, fee: 0, u, ask: "charge" }, ex);
      if (level === 3) return P(`Use the rate card. A home uses **${u} kWh**. What is the total bill, including the service fee?`, cash(cost(u) + fee),
        ["Split the usage into the two tiers.", "Add the service fee at the end."], [`${T} × ${rateD(a)} = ${usd((T * a) / 100)}.`, `${u - T} × ${rateD(b)} = ${usd(((u - T) * b) / 100)}.`, `Total: ${usd(cost(u))} + ${usd(fee)} = ${usd(cost(u) + fee)}.`], { T, a, b, fee, u, ask: "total" }, ex);
      if (level === 4) {
        const tax = draw(() => r.pick([4, 5, 6, 7]), (t) => !isTie(((cost(u) + fee) * t) / 100));
        const sub = cost(u) + fee, tx = r2((sub * tax) / 100);
        return P(`Use the rate card. A home uses **${u} kWh**, and a **${tax}% utility tax** is added to the whole bill. What is the total? Round the tax to the nearest cent.`, cash(sub + tx),
          ["Find the bill with the fee first.", `Then add ${tax}% of it.`], [`Bill before tax: ${usd(sub)}.`, `Tax: ${tax}% × ${usd(sub)} = ${usd(tx)}.`, `Total: ${usd(sub + tx)}.`], { T, a, b, fee, u, tax, ask: "tax" }, ex);
      }
      const cut = draw(() => 10 * r.int(3, 20), (c) => u - c > T);
      return P(`Use the rate card. A home normally uses **${u} kWh**. By line-drying clothes it uses **${cut} kWh less**. How much does it save on the bill?`, cash((cut * b) / 100),
        ["The kWh you cut come off the top tier.", `Each saved kWh is worth ${b}¢.`], [`Still above ${T} kWh, so every saved kWh is at ${b}¢.`, `${cut} × ${rateD(b)} = ${usd((cut * b) / 100)}.`], { T, a, b, fee, u, cut, ask: "save" }, ex);
    }
    if (band === "6") {
      if (level === 4) {
        const prev = r.int(1000, 4000), use = r.int(5, 25), rate = r.pick([3.5, 4, 4.25, 5.1, 6]);
        const cur = prev + use;
        return P(`A water meter read **${prev}** units last month and **${cur}** units this month (1 unit = 100 cubic feet). Water costs **${usd(rate)} per unit** plus a **${usd(fee)}** service fee. What is the water bill?`, cash(use * rate + fee),
          ["Usage = current − previous reading.", "Multiply by the rate, then add the fee."], [`Usage: ${cur} − ${prev} = ${use} units.`, `${use} × ${usd(rate)} = ${usd(use * rate)}.`, `Bill: ${usd(use * rate + fee)}.`], { prev, cur, rate: Math.round(rate * 100), fee, unitRate: true, ask: "total" });
      }
      const prev = r.int(10000, 60000), use = r.int(250, 950), cur = prev + use, rate = r.pick([11, 12, 13, 14, 15, 16]);
      const vis = { type: "table", head: ["Reading", "kWh"], rows: [["Previous", big(prev)], ["Current", big(cur)]] };
      if (level === 1) return P(`Use the meter readings. How many kWh were used this month?`, num(use, { unit: "kWh" }), ["Usage = current reading − previous reading.", `${big(cur)} − ${big(prev)}`], [`${big(cur)} − ${big(prev)} = ${use} kWh.`], { prev, cur, ask: "use" }, { unit: "kWh", visual: vis });
      if (level === 2) return P(`Use the meter readings. Electricity costs **${rateTxt(rate)}**. What is the energy charge?`, cash((use * rate) / 100), ["First find the usage.", "Multiply the usage by the rate in dollars."], [`Usage: ${use} kWh.`, `${use} × ${rateD(rate)} = ${usd((use * rate) / 100)}.`], { prev, cur, rate, fee: 0, ask: "charge" }, { visual: vis });
      if (level === 3) return P(`Use the meter readings. Electricity costs **${rateTxt(rate)}** plus a **${usd(fee)}** service fee. What is the total bill?`, cash((use * rate) / 100 + fee), ["Usage × rate, then add the fee.", "Find the usage from the readings first."], [`Usage: ${use} kWh.`, `${use} × ${rateD(rate)} = ${usd((use * rate) / 100)}.`, `Total: ${usd((use * rate) / 100 + fee)}.`], { prev, cur, rate, fee, ask: "total" }, { visual: vis });
      const tax = draw(() => r.pick([3, 5, 6, 8]), (t) => !isTie((((use * rate) / 100 + fee) * t) / 100));
      const sub = (use * rate) / 100 + fee, tx = r2((sub * tax) / 100);
      return P(`Use the meter readings. Electricity costs **${rateTxt(rate)}** plus a **${usd(fee)}** fee, and then **${tax}% tax** is added. What is the total? Round the tax to the nearest cent.`, cash(sub + tx),
        ["Find the bill before tax.", `Add ${tax}% of it.`], [`Before tax: ${usd(sub)}.`, `Tax: ${usd(tx)}.`, `Total: ${usd(sub + tx)}.`], { prev, cur, rate, fee, tax, ask: "tax" }, { visual: vis });
    }
    // band 5
    if (level === 4) {
      const k = r.int(3, 12), rate = r.pick([4, 5, 6, 7.5, 8]);
      return P(`A family used **${big(k * 1000)} gallons** of water. Water costs **${usd(rate)} per 1,000 gallons** plus a **${usd(fee)}** service fee. What is the water bill?`, cash(k * rate + fee),
        ["How many thousands of gallons were used?", "Multiply by the rate, then add the fee."], [`${big(k * 1000)} gallons = ${k} thousand gallons.`, `${k} × ${usd(rate)} = ${usd(k * rate)}.`, `Bill: ${usd(k * rate + fee)}.`], { k, rate: Math.round(rate * 100), fee, water: true, ask: "total" });
    }
    const rate = level === 3 ? r.pick([12.5, 13.5, 15.5]) : r.pick([10, 12, 14, 15, 16, 18]);
    const u = level === 3 ? 2 * r.int(100, 450) : 10 * r.int(20, 90);
    const ch = (u * rate) / 100;
    if (level === 5) {
      const u2 = draw(() => 10 * r.int(20, 90), (x) => x !== u);
      return P(`At **${rateTxt(rate)}**, a home used **${u} kWh** in June and **${u2} kWh** in July. How much more or less did July's energy charge cost? Give the difference.`, cash((Math.abs(u - u2) * rate) / 100),
        ["Find the difference in kWh first.", "Multiply that difference by the rate."], [`Difference: ${Math.abs(u - u2)} kWh.`, `${Math.abs(u - u2)} × ${rateD(rate)} = ${usd((Math.abs(u - u2) * rate) / 100)}.`], { u, u2, rate, ask: "diff" });
    }
    if (level === 1) return P(`A home used **${u} kWh** of electricity at **${rateTxt(rate)}**. What is the energy charge?`, cash(ch), ["Change the rate to dollars.", "Multiply usage × rate."], [`${rate}¢ = ${rateD(rate)}.`, `${u} × ${rateD(rate)} = ${usd(ch)}.`], { u, rate, fee: 0, ask: "charge" });
    return P(`A home used **${u} kWh** of electricity at **${rateTxt(rate)}**, plus a **${usd(fee)}** monthly service fee. What is the total bill?`, cash(ch + fee), ["Bill = usage × rate + fee.", "Change the rate to dollars first."], [`${u} × ${rateD(rate)} = ${usd(ch)}.`, `Total: ${usd(ch)} + ${usd(fee)} = ${usd(ch + fee)}.`], { u, rate, fee, ask: "total" });
  },
};

G["fl.trip"] = {
  lesson: (p = {}) => (p.band === "6"
    ? "A **road trip budget** starts with fuel. **Gallons needed = miles ÷ miles per gallon (mpg)**. **Fuel cost = gallons × price per gallon**.\n\nA 300-mile trip in a car that gets 30 mpg uses 300 ÷ 30 = 10 gallons; at \\$3.60 a gallon that is \\$36. Remember the drive **home** too!\n\nThen add lodging, food and activities, and split the total among the travellers."
    : "Planning a trip means adding up all the costs **before** you go.\n\nList each part: **fuel** (gallons × price), **lodging** (nights × cost per night), **food** (days × cost per day) and **tickets** (people × price).\n\nA family trip with 12 gallons of gas at \\$3.50, 2 nights at \\$90 and \\$40 of food a day for 3 days costs \\$42 + \\$180 + \\$120 = **\\$342**."),
  gen(r, level, p = {}) {
    const gas = amt(r, 2.8, 4.6, 10);
    if (p.band === "6") {
      const mpg = r.pick([20, 24, 25, 28, 30, 32, 35]), gal = r.int(4, 15), miles = mpg * gal;
      if (level === 1) return P(`A car gets **${mpg} miles per gallon**. How many gallons does it need for a **${miles}-mile** trip?`, num(gal, { unit: "gallons" }), ["Gallons = miles ÷ mpg.", `${miles} ÷ ${mpg}`], [`${miles} ÷ ${mpg} = ${gal} gallons.`], { mpg, miles, ask: "gal" }, { unit: "gallons" });
      if (level === 2) return P(`A car gets **${mpg} mpg**. Gas costs **${usd(gas)} per gallon**. What does fuel cost for a **${miles}-mile** drive?`, cash(gal * gas), ["Find the gallons first.", "Multiply gallons by the price."], [`${miles} ÷ ${mpg} = ${gal} gallons.`, `${gal} × ${usd(gas)} = ${usd(gal * gas)}.`], { mpg, miles, gas, trip: 1, ask: "fuel" });
      if (level === 3) {
        const m = mpg * r.int(2, 8);
        return P(`A city is **${m} miles** away. The car gets **${mpg} mpg** and gas costs **${usd(gas)}**. What is the fuel cost for the **round trip** (there and back)?`, cash(((2 * m) / mpg) * gas),
          ["A round trip doubles the miles.", "Gallons = miles ÷ mpg."], [`Round trip: ${2 * m} miles.`, `${2 * m} ÷ ${mpg} = ${(2 * m) / mpg} gallons.`, `${(2 * m) / mpg} × ${usd(gas)} = ${usd(((2 * m) / mpg) * gas)}.`], { mpg, miles: m, gas, trip: 2, ask: "fuel" });
      }
      const nights = r.int(1, 3), room = 5 * r.int(14, 30), food = 5 * r.int(6, 16), days = nights + 1;
      const tot = gal * gas + nights * room + days * food;
      if (level === 4) return P(`Trip plan: **${miles} miles** total in a **${mpg}-mpg** car with gas at **${usd(gas)}**, **${nights} night${nights > 1 ? "s" : ""}** at **${usd(room)}** per night, and food at **${usd(food)} per day** for **${days} days**. What is the total trip budget?`, cash(tot),
        ["Work out fuel, lodging and food separately.", "Then add them."], [`Fuel: ${gal} gal × ${usd(gas)} = ${usd(gal * gas)}.`, `Lodging: ${nights} × ${usd(room)} = ${usd(nights * room)}.`, `Food: ${days} × ${usd(food)} = ${usd(days * food)}.`, `Total: ${usd(tot)}.`], { mpg, miles, gas, nights, room, food, days, ask: "total" });
      const ppl = r.int(2, 5);
      if (Math.round(tot * 100) % ppl !== 0) { const d = draw(() => 5 * r.int(6, 16), (f) => Math.round((gal * gas + nights * room + days * f) * 100) % ppl === 0); if (Math.round((gal * gas + nights * room + days * d) * 100) % ppl === 0) return tripEach(gal, gas, mpg, miles, nights, room, d, days, ppl); }
      return tripEach(gal, gas, mpg, miles, nights, room, food, days, ppl);
      function tripEach(gal, gas, mpg, miles, nights, room, food, days, ppl) { const tot = gal * gas + nights * room + days * food; if (Math.round(tot * 100) % ppl !== 0) ppl = 1;
      return P(`**${ppl} friends** share a trip: **${miles} miles** in a **${mpg}-mpg** car with gas at **${usd(gas)}**, **${nights} night${nights > 1 ? "s" : ""}** at **${usd(room)}**, and food at **${usd(food)} per day** for the group for **${days} days**. They split everything equally. How much does each pay?`, cash(tot / ppl),
        ["Find the total budget first.", `Divide by ${ppl}.`], [`Fuel ${usd(gal * gas)} + lodging ${usd(nights * room)} + food ${usd(days * food)} = ${usd(tot)}.`, `${usd(tot)} ÷ ${ppl} = ${usd(tot / ppl)}.`], { mpg, miles, gas, nights, room, food, days, ppl, ask: "each" }); }
    }
    const gal = r.int(6, 18), nights = r.int(1, 3), room = 5 * r.int(14, 30), food = 5 * r.int(6, 16), days = nights + 1, ppl = r.int(2, 5), tix = r.int(8, 30);
    const parts = [["Fuel", gal * gas, `${gal} gallons × ${usd(gas)}`]];
    if (level >= 2) parts.push(["Lodging", nights * room, `${nights} night${nights > 1 ? "s" : ""} × ${usd(room)}`]);
    if (level >= 3) parts.push(["Food", days * food, `${days} days × ${usd(food)}`]);
    if (level >= 4) parts.push(["Tickets", ppl * tix, `${ppl} people × ${usd(tix)}`]);
    const tot = sum(parts.map((x) => x[1]));
    const desc = parts.map(([nm, , d]) => `${nm.toLowerCase()}: ${d}`).join("; ");
    if (level === 5) {
      const budget = 50 * Math.ceil((tot + 20) / 50);
      return P(`A family has **${usd(budget)}** for a trip. Costs: ${desc}. How much of the budget is left after the trip?`, cash(budget - tot),
        ["Find each cost, then add.", "Subtract the total from the budget."], [...parts.map(([nm, v, d]) => `${nm}: ${d} = ${usd(v)}.`), `Total: ${usd(tot)}.`, `Left: ${usd(budget)} − ${usd(tot)} = ${usd(budget - tot)}.`], { gal, gas, nights, room, food, days, ppl, tix, n: parts.length, budget, ask: "left" });
    }
    return P(`Plan a trip budget. Costs: ${desc}. What is the total?`, cash(tot), ["Multiply to find each cost.", "Add all the costs."], [...parts.map(([nm, v, d]) => `${nm}: ${d} = ${usd(v)}.`), `Total: ${usd(tot)}.`], { gal, gas, nights, room, food, days, ppl, tix, n: parts.length, ask: "total" });
  },
};


/* ============================================================ GRADE 6: unit conversion buys, commission, phone plans */
const CONV = [["oz", "lb", 16, "peanuts", "ounces", "pound"], ["oz", "lb", 16, "coffee beans", "ounces", "pound"], ["qt", "gal", 4, "milk", "quarts", "gallon"], ["g", "kg", 1000, "rice", "grams", "kilogram"], ["mL", "L", 1000, "olive oil", "millilitres", "litre"], ["oz", "lb", 16, "cheddar cheese", "ounces", "pound"]];
G["fl.unitConv"] = {
  lesson: "Packages are often labelled in **different units**, which makes the better buy hard to see. Convert to the **same unit** first.\n\n16 ounces = 1 pound, 4 quarts = 1 gallon, 1,000 grams = 1 kilogram, 1,000 millilitres = 1 litre.\n\nExample: peanuts cost \\$3.00 for a 12-oz jar or \\$7.20 for a 2-lb bag. The jar is 12 ÷ 16 = 0.75 lb, so it costs \\$3.00 ÷ 0.75 = \\$4.00 per pound. The bag costs \\$7.20 ÷ 2 = \\$3.60 per pound: the bag is the better buy.\n\nA lower **price per unit** means more for your money (if you will really use it all).",
  gen(r, level) {
    const [sm, lg, k, item, smW, lgW] = r.pick(CONV);
    if (level <= 2) {
      const per = amt(r, 1, 9, 5), Q = r.int(2, 5);
      const qty = level === 1 ? Q : Q * k, price = r2(per * Q);
      return P(`A package of ${item} holds **${level === 1 ? `${Q} ${lg}` : `${big(qty)} ${sm}`}** and costs **${usd(price)}**.${level === 2 ? ` (1 ${lgW} = ${big(k)} ${smW}.)` : ""} What is the price per **${lgW}**?`, cash(per),
        [level === 2 ? `First change ${big(qty)} ${sm} into ${lg}.` : "Unit price = price ÷ quantity.", `Divide the price by the number of ${lg}.`],
        [...(level === 2 ? [`${big(qty)} ÷ ${big(k)} = ${Q} ${lg}.`] : []), `${usd(price)} ÷ ${Q} = ${usd(per)} per ${lgW}.`], { opts: [[price, qty, level === 1]], k, ask: "per" });
    }
    const mk = (large) => { const per = amt(r, 2, 9, 1); const qty = large ? r.int(1, 4) : k * r.pick([0.25, 0.5, 0.75, 1.5]); return [r2((per * qty) / (large ? 1 : k)), qty, large]; };
    const perL = ([pr, q, large]) => (large ? pr / q : (pr * k) / q);
    const nOpt = level === 4 ? 3 : 2;
    const opts = draw(() => { const o = [mk(false), mk(true)]; if (nOpt === 3) o.push(mk(r.chance())); return r.shuffle(o); },
      (o) => { const v = o.map(perL).sort((a, b) => a - b); return v[1] / v[0] > 1.03 && o.every((x) => x[0] >= 0.5) && new Set(o.map((x) => x.join())).size === o.length && (level !== 5 || (!isTie(perL(o[0])) && !isTie(perL(o[1])))); });
    const labs = opts.map(([pr, q, large], i) => `Pack ${"ABC"[i]}: ${big(q)} ${large ? lg : sm} for ${usd(pr)}`);
    const per = opts.map(perL), best = per.indexOf(Math.min(...per));
    const work = opts.map((o, i) => `Pack ${"ABC"[i]}: ${usd(o[0])} ÷ ${o[2] ? o[1] : fmt(o[1] / k)} ${lg} ≈ ${usd(per[i])} per ${lgW}.`);
    if (level === 5) {
      const d = Math.abs(r2(per[0]) - r2(per[1]));
      return P(`${item[0].toUpperCase() + item.slice(1)}: **${labs[0]}**, **${labs[1]}** (1 ${lgW} = ${big(k)} ${smW}). Find each price per ${lgW}, rounded to the nearest cent. How much less per ${lgW} is the better buy?`, cash(d),
        ["Change both packs to the larger unit.", "Find each price per unit, round, then subtract."], [...work, `Difference: ${usd(d)}.`], { opts, k, ask: "diff" });
    }
    return choiceP(`Which is the better buy for ${item}? (1 ${lgW} = ${big(k)} ${smW}.)`, labs, best,
      ["Change every pack to the same unit.", `Find the price per ${lgW} for each.`], [...work, `**Answer:** ${labs[best]}`], { opts, k, ask: "best" });
  },
};

G["fl.commission"] = {
  lesson: "Many salespeople earn a **commission**: a percent of what they sell.\n\n**Commission = sales × rate.** Selling \\$4,000 of furniture at a 5% commission earns 0.05 × 4,000 = \\$200.\n\nSome jobs pay a **base salary plus commission**: \\$300 a week + 5% of sales. Others use **tiers**, such as 4% on the first \\$5,000 of sales and 6% on everything above.\n\nTo find the sales needed for a target, work backwards: (target − base) ÷ rate.",
  gen(r, level) {
    const name = who(r), rate = r.pick([2, 3, 4, 5, 6, 8, 10]), S = 50 * r.int(20, 200), base = 25 * r.int(8, 24);
    const com = (S * rate) / 100;
    if (level === 1) return P(`${name} sells **${usd(S)}** of electronics and earns a **${rate}%** commission. How much commission does ${name} earn?`, cash(com), ["Commission = sales × rate.", `${rate}% = ${rate / 100}`], [`${usd(S)} × ${rate / 100} = ${usd(com)}.`], { S, rate, base: 0, ask: "com" });
    if (level === 2) return P(`${name} earns **${usd(base)} per week** plus **${rate}%** of sales. This week ${name} sold **${usd(S)}**. What is ${name}'s pay?`, cash(base + com), ["Find the commission first.", "Add the base pay."], [`Commission: ${usd(S)} × ${rate / 100} = ${usd(com)}.`, `Pay: ${usd(base)} + ${usd(com)} = ${usd(base + com)}.`], { S, rate, base, ask: "pay" });
    if (level === 3) {
      const X = draw(() => 25 * r.int(10, 40), (x) => Math.abs(x - base - com) >= 5);
      const best = base + com > X ? 1 : 0, opts = [`Plan A: ${usd(X)} salary`, `Plan B: ${usd(base)} + ${rate}% commission`];
      return choiceP(`A shop offers two weekly pay plans. **Plan A:** ${usd(X)} salary. **Plan B:** ${usd(base)} plus ${rate}% of sales. With weekly sales of **${usd(S)}**, which plan pays more?`, opts, best,
        ["Work out Plan B's pay for these sales.", "Compare it with Plan A."], [`Plan B: ${usd(base)} + ${usd(com)} = ${usd(base + com)}.`, `**Answer:** ${opts[best]}`], { S, rate, base, X, ask: "compare" });
    }
    if (level === 4) {
      const S2 = 100 * r.int(10, 100), T = base + (S2 * rate) / 100;
      return P(`${name} earns **${usd(base)}** a week plus **${rate}%** of sales. How much must ${name} sell to earn **${usd(T)}** in a week?`, cash(S2), ["Subtract the base pay from the target.", `Divide what is left by ${rate / 100}.`], [`${usd(T)} − ${usd(base)} = ${usd(T - base)}.`, `${usd(T - base)} ÷ ${rate / 100} = ${usd(S2)}.`], { T, rate, base, ask: "sales" });
    }
    const X = 1000 * r.int(2, 6), r1 = r.pick([3, 4, 5]), r2_ = r1 + r.pick([2, 3, 4]), S3 = X + 100 * r.int(5, 60);
    const v = (X * r1) / 100 + ((S3 - X) * r2_) / 100;
    return P(`${name} earns **${r1}%** on the first **${usd(X)}** of monthly sales and **${r2_}%** on sales above that. Sales this month: **${usd(S3)}**. What is the commission?`, cash(v),
      ["Split the sales at the tier line.", "Apply each rate to its own part."], [`${usd(X)} × ${r1 / 100} = ${usd((X * r1) / 100)}.`, `${usd(S3 - X)} × ${r2_ / 100} = ${usd(((S3 - X) * r2_) / 100)}.`, `Total: ${usd(v)}.`], { X, r1, r2: r2_, S: S3, ask: "tier" });
  },
};

G["fl.planCompare"] = {
  lesson: (p = {}) => (p.band === "7"
    ? "Two plans cost the same at the **break-even point**. Below it one plan is cheaper; above it, the other.\n\nPlan A: \\$45 a month, unlimited data. Plan B: \\$15 + \\$5 per GB. They are equal when 15 + 5x = 45, so x = 6 GB. Use less than 6 GB and Plan B wins; use more and Plan A wins.\n\nThe same idea works for a gym: a \\$40 membership versus \\$6 per visit. 40 ÷ 6 ≈ 6.7, so from the 7th visit in a month the membership is cheaper."
    : "Phone and internet plans are priced in different ways: a **flat** monthly price, or a **base fee plus a charge per gigabyte (GB)**.\n\nTo compare, work out what **each plan would cost for the way you actually use it**. Plan B at \\$12 + \\$4 per GB costs 12 + 4 × 5 = \\$32 if you use 5 GB; if Plan A is a flat \\$40, Plan B saves \\$8 a month, or \\$96 a year.\n\nCheck your past bills to estimate your usage honestly."),
  gen(r, level, p = {}) {
    if (p.band === "7") {
      if (level === 5) {
        const pv = r.pick([5, 6, 7, 8, 9, 10, 12]), Mb = draw(() => r.int(20, 80), (m) => m > 2 * pv);
        const v = Math.floor(Mb / pv) + 1;
        return P(`A gym charges **${usd(pv)} per visit**, or **${usd(Mb)} a month** for unlimited visits. What is the smallest number of visits in a month for which the membership is **cheaper** than paying per visit?`, num(v),
          ["Find how many visits cost the same as the membership.", "The membership is cheaper only when visits cost more than it."], [`${usd(Mb)} ÷ ${usd(pv)} = ${fmt(Mb / pv, 2)}.`, `${v - 1} visits cost ${usd((v - 1) * pv)}, not more than ${usd(Mb)}; ${v} visits cost ${usd(v * pv)}.`, `**Answer:** ${v}`], { pv, Mb, ask: "gym" });
      }
      if (level === 4) {
        const d = draw(() => { const c1 = r.int(3, 10), c2 = r.int(1, 9), x = r.int(3, 15), b1 = r.int(5, 20); return { c1, c2, x, b1, b2: b1 + (c1 - c2) * x }; }, (d) => d.c1 > d.c2);
        return P(`**Plan X:** ${usd(d.b1)} a month + ${usd(d.c1)} per GB. **Plan Y:** ${usd(d.b2)} a month + ${usd(d.c2)} per GB. At how many GB do the two plans cost the same?`, num(d.x, { unit: "GB" }),
          ["Write each cost with x GB.", `Solve ${d.b1} + ${d.c1}x = ${d.b2} + ${d.c2}x.`], [`${d.c1}x − ${d.c2}x = ${d.b2} − ${d.b1}.`, `${d.c1 - d.c2}x = ${d.b2 - d.b1}, so x = ${d.x}.`], { ...d, ask: "even2" }, { unit: "GB" });
      }
      const b = r.int(5, 20), c = amt(r, 2, 6, 50), x = r.int(3, 12), F = r2(b + c * x);
      if (level === 1) { const u = r.int(1, 12); return P(`A plan costs **${usd(b)} a month + ${usd(c)} per GB**. What is the bill for **${u} GB**?`, cash(b + c * u), ["Multiply GB by the price per GB.", "Add the monthly base."], [`${usd(b)} + ${u} × ${usd(c)} = ${usd(b + c * u)}.`], { b, c, u, ask: "cost" }); }
      if (level === 2) return P(`**Plan A:** ${usd(F)} a month, unlimited data. **Plan B:** ${usd(b)} a month + ${usd(c)} per GB. At how many GB do the plans cost the same?`, num(x, { unit: "GB" }),
        ["Set the two costs equal.", `${b} + ${fmt(c)}x = ${fmt(F)}`], [`${fmt(c)}x = ${fmt(F)} − ${b} = ${fmt(F - b)}.`, `x = ${fmt(F - b)} ÷ ${fmt(c)} = ${x} GB.`], { b, c, F, ask: "even" }, { unit: "GB" });
      const u = draw(() => r.int(1, 20), (u) => u !== x);
      const best = b + c * u < F ? 1 : 0, opts = ["Plan A (unlimited)", "Plan B (pay per GB)"];
      return choiceP(`**Plan A:** ${usd(F)} a month, unlimited. **Plan B:** ${usd(b)} + ${usd(c)} per GB. The plans cost the same at ${x} GB. Which is cheaper for someone who uses **${u} GB**?`, opts, best,
        ["Below the break-even point the pay-per-GB plan is cheaper.", `Is ${u} more or less than ${x}?`], [`Plan B for ${u} GB: ${usd(b + c * u)}; Plan A: ${usd(F)}.`, `**Answer:** ${opts[best]}`], { b, c, F, u, ask: "which" });
    }
    const F = 5 * r.int(6, 14), b = r.int(10, 25), c = r.int(3, 10);
    const u = draw(() => r.int(1, 12), (u) => b + c * u !== F);
    const B = b + c * u;
    if (level === 1) return P(`A phone plan costs **${usd(b)} a month + ${usd(c)} per GB** of data. What is the bill for a month with **${u} GB**?`, cash(B), ["Multiply the GB used by the price per GB.", "Then add the base fee."], [`${u} × ${usd(c)} = ${usd(c * u)}.`, `${usd(b)} + ${usd(c * u)} = ${usd(B)}.`], { F, b, c, u, ask: "cost" });
    if (level === 2 || level === 3) {
      const best = B < F ? 1 : 0, opts = ["Plan A (unlimited)", "Plan B (pay per GB)"];
      if (level === 2) return choiceP(`**Plan A:** ${usd(F)} a month, unlimited data. **Plan B:** ${usd(b)} a month + ${usd(c)} per GB. You use about **${u} GB** a month. Which plan is cheaper?`, opts, best,
        ["Work out Plan B for your usage.", "Compare it with Plan A."], [`Plan B: ${usd(b)} + ${u} × ${usd(c)} = ${usd(B)}.`, `Plan A: ${usd(F)}.`, `**Answer:** ${opts[best]}`], { F, b, c, u, ask: "which" });
      return P(`**Plan A:** ${usd(F)} a month, unlimited data. **Plan B:** ${usd(b)} a month + ${usd(c)} per GB. You use **${u} GB** a month. How much do you save each month by choosing the cheaper plan?`, cash(Math.abs(F - B)),
        ["Find the cost of each plan.", "Subtract the smaller from the larger."], [`Plan B: ${usd(B)}. Plan A: ${usd(F)}.`, `Savings: ${usd(Math.abs(F - B))}.`], { F, b, c, u, ask: "save" });
    }
    if (level === 5) return P(`**Plan A:** ${usd(F)} a month, unlimited data. **Plan B:** ${usd(b)} a month + ${usd(c)} per GB. You use **${u} GB** every month. How much do you save in a **year** with the cheaper plan?`, cash(12 * Math.abs(F - B)),
      ["Find the monthly difference.", "Multiply by 12 months."], [`Plan A ${usd(F)}, Plan B ${usd(B)}: difference ${usd(Math.abs(F - B))} a month.`, `× 12 = ${usd(12 * Math.abs(F - B))}.`], { F, b, c, u, ask: "year" });
    const d = draw(() => ({ base: 5 * r.int(3, 8), inc: r.int(2, 6), over: r.int(5, 12) }), (d) => { const C = d.base + Math.max(0, u - d.inc) * d.over; return new Set([F, B, C]).size === 3; });
    const C = d.base + Math.max(0, u - d.inc) * d.over, costs = [F, B, C], best = costs.indexOf(Math.min(...costs));
    const opts = ["Plan A", "Plan B", "Plan C"];
    return choiceP(`You use **${u} GB** a month. **Plan A:** ${usd(F)}, unlimited. **Plan B:** ${usd(b)} + ${usd(c)} per GB. **Plan C:** ${usd(d.base)} including ${d.inc} GB, then ${usd(d.over)} per extra GB. Which plan is cheapest?`, opts, best,
      ["Work out all three costs for your usage.", "Plan C only charges for GB above the included amount."], [`A: ${usd(F)}. B: ${usd(B)}. C: ${usd(d.base)} + ${Math.max(0, u - d.inc)} × ${usd(d.over)} = ${usd(C)}.`, `**Answer:** ${opts[best]}`], { F, b, c, u, ...d, ask: "three" });
  },
};

/* ============================================================ GRADE 7: markup, monthly saving */
G["fl.markup"] = {
  lesson: "Stores buy goods at a **cost** and sell them at a higher **retail price**. The difference is the **markup**, often given as a percent of the cost.\n\nA store pays \\$20 for a lamp and marks it up 50%: markup = 0.50 × \\$20 = \\$10, retail price = \\$30.\n\nIf the lamp later goes on sale for 20% off, it sells for \\$30 × 0.80 = \\$24 and the store's profit per lamp shrinks to \\$4. Sales tax, if any, is added on top of the price the customer pays.",
  gen(r, level) {
    const item = r.pick(["lamp", "backpack", "jacket", "desk chair", "board game"]);
    const m = r.pick([20, 25, 40, 50, 60, 75, 100]);
    const C = level === 3 ? r.int(8, 120) : draw(() => amt(r, 6, 120, 25), (c) => !isTie((c * m) / 100));
    const mu = r2((C * m) / 100), R = r2(C + mu);
    if (level === 1) return P(`A store buys a ${item} for **${usd(C)}** and marks it up **${m}%**. What is the markup in dollars? Round to the nearest cent.`, cash(mu), ["Markup = cost × markup percent.", `${m}% = ${m / 100}`], [`${usd(C)} × ${m / 100} = ${usd(mu)}.`], { C, m, ask: "mu" });
    if (level === 2) return P(`A store buys a ${item} for **${usd(C)}** and marks it up **${m}%**. What is the retail price? Round to the nearest cent.`, cash(R), ["Find the markup first.", "Retail = cost + markup."], [`Markup: ${usd(mu)}.`, `Retail: ${usd(C)} + ${usd(mu)} = ${usd(R)}.`], { C, m, ask: "retail" });
    if (level === 3) return P(`A store pays **${usd(C)}** for a ${item} and sells it for **${usd(R)}**. What is the markup as a percent of the cost?`, num(m, { unit: "%" }), ["Find the markup in dollars.", "Divide by the cost and write as a percent."], [`${usd(R)} − ${usd(C)} = ${usd(mu)}.`, `${usd(mu)} ÷ ${usd(C)} = ${m / 100} = ${m}%.`], { C, R, ask: "pct" }, { unit: "%" });
    if (level === 4) {
      const d = draw(() => r.pick([10, 15, 20, 25, 30]), (d) => !isTie((R * (100 - d)) / 100) && r2((R * (100 - d)) / 100) > C);
      const sale = r2((R * (100 - d)) / 100);
      return P(`A store buys a ${item} for **${usd(C)}**, marks it up **${m}%**, then puts it on sale at **${d}% off**. What profit does the store make on one sale? Round each price to the nearest cent.`, cash(sale - C),
        ["Find the retail price, then the sale price.", "Profit = sale price − cost."], [`Retail: ${usd(R)}.`, `Sale: ${usd(R)} × ${(100 - d) / 100} = ${usd(sale)}.`, `Profit: ${usd(sale)} − ${usd(C)} = ${usd(sale - C)}.`], { C, m, d, ask: "profit" });
    }
    const t = draw(() => r.pick([4, 5, 6, 7, 8, 9]), (t) => !isTie((R * t) / 100));
    const tx = r2((R * t) / 100);
    return P(`A store buys a ${item} for **${usd(C)}** and marks it up **${m}%**. A customer pays the retail price plus **${t}%** sales tax. What does the customer pay? Round to the nearest cent at each step.`, cash(R + tx),
      ["Find the retail price.", `Add ${t}% tax on the retail price.`], [`Retail: ${usd(R)}.`, `Tax: ${usd(tx)}.`, `Total: ${usd(R + tx)}.`], { C, m, t, ask: "tax" });
  },
};

const ceilC = (x) => Math.ceil(Math.round(x * 1e6) / 1e4 - 1e-9) / 100; // round UP to the next cent
G["fl.saveMonthly"] = {
  lesson: "To reach a savings goal **by a deadline**, divide the amount you still need by the time you have.\n\n**Monthly saving = (goal − what you have) ÷ months.** For a \\$900 laptop in 8 months with \\$180 already saved: (900 − 180) ÷ 8 = \\$90 a month.\n\nIf the division doesn't come out even, **round up** to the next cent so you don't fall short. And if you know how much you can save, divide the other way to find **how many months** it will take (rounding up to a whole month).",
  gen(r, level) {
    const name = who(r), goal = r.pick(["a laptop", "a used bike", "a trip", "a guitar", "a phone", "concert tickets"]);
    const H = level >= 2 ? 10 * r.int(0, 30) : 0;
    if (level === 5) {
      const d = draw(() => ({ G_: 25 * r.int(20, 80), S: 5 * r.int(5, 40) }), (d) => d.G_ > H && (d.G_ - H) % d.S !== 0);
      const { G_, S } = d, v = Math.ceil((G_ - H) / S);
      return P(`${name} wants ${goal} costing **${usd(G_)}** and has **${usd(H)}** saved. Saving **${usd(S)} a month**, how many months until ${name} has enough?`, num(v, { unit: "months" }),
        ["Find how much is still needed.", "Divide by the monthly saving and round up."], [`Needed: ${usd(G_ - H)}.`, `${usd(G_ - H)} ÷ ${usd(S)} = ${fmt((G_ - H) / S, 2)} → ${v} months.`], { G: G_, H, S, ask: "months" }, { unit: "months" });
    }
    const n = level === 4 ? r.int(6, 20) : r.int(3, 12);
    let G_;
    if (level <= 2) G_ = H + n * 5 * r.int(4, 40);
    else G_ = draw(() => 25 * r.int(12, 60), (g) => g > H && ((g - H) * 100) % n !== 0);
    const v = ceilC((G_ - H) / n);
    const unit = level === 4 ? "week" : "month";
    return P(`${name} wants ${goal} costing **${usd(G_)}** in **${n} ${unit}s**.${H ? ` ${name} has already saved **${usd(H)}**.` : ""} How much must ${name} save each ${unit}?${level >= 3 ? " Round up to the next cent." : ""}`, cash(v),
      [H ? "Subtract what is already saved." : `Share the cost evenly over the ${n} ${unit}s.`, level >= 3 ? "Round up so the goal is reached." : `Divide by ${n}.`],
      [...(H ? [`Needed: ${usd(G_)} − ${usd(H)} = ${usd(G_ - H)}.`] : []), `${usd(G_ - H)} ÷ ${n} = ${fmt((G_ - H) / n, 4)}${level >= 3 ? ` → ${usd(v)}` : ""}.`, `**Answer:** ${usd(v)} per ${unit}`], { G: G_, H, n, ask: "per" });
  },
};

/* ============================================================ GRADE 8: break-even, car costs, annual pay, recipe cost */
G["fl.breakEven"] = {
  lesson: "A business **breaks even** when its income exactly covers its costs. **Fixed costs** (equipment, a stall fee) stay the same however much you sell; **variable costs** (ingredients, materials) are paid for each item.\n\nEach item sold earns its **contribution margin** = price − variable cost. **Break-even units = fixed costs ÷ margin**, rounded **up** to a whole item.\n\nA T-shirt business with \\$600 of fixed costs, shirts selling at \\$18 that cost \\$8 to make: margin \\$10, so it must sell 600 ÷ 10 = **60 shirts** to break even. Shirt 61 is the first profit.",
  gen(r, level) {
    const prod = r.pick(["T-shirts", "candles", "phone cases", "cupcakes", "bird houses", "keychains"]);
    const F = 25 * r.int(8, 80);
    const p_ = level === 5 ? amt(r, 3, 25, 25) : r.int(5, 30);
    const v = level === 1 ? 0 : level === 5 ? amt(r, 0.5, p_ - 0.75, 25) : r.int(1, p_ - 2);
    const mgn = r2(p_ - v);
    if (level === 3) {
      const be = Math.ceil(F / mgn - 1e-9), q = be + r.int(5, 60);
      return P(`Selling ${prod}: fixed costs **${usd(F)}**, price **${usd(p_)}** each, variable cost **${usd(v)}** each. What is the profit if **${q}** are sold?`, cash(q * mgn - F),
        ["Profit = units × (price − variable cost) − fixed costs.", `Margin per item: ${usd(p_)} − ${usd(v)}.`], [`Margin: ${usd(mgn)}.`, `${q} × ${usd(mgn)} = ${usd(q * mgn)}.`, `Profit: ${usd(q * mgn)} − ${usd(F)} = ${usd(q * mgn - F)}.`], { F, p: p_, v, q, ask: "profit" });
    }
    const T = level === 4 ? 50 * r.int(2, 20) : 0;
    const be = Math.ceil(Math.round((F + T) * 100) / Math.round(mgn * 100) - 1e-9);
    return P(`Selling ${prod}: fixed costs **${usd(F)}**, price **${usd(p_)}** each${v ? `, variable cost **${usd(v)}** each` : ""}. How many must be sold to ${T ? `make a profit of at least **${usd(T)}**` : "break even (cover all costs)"}?`, num(be),
      [v ? "Margin per item = price − variable cost." : "Each sale brings in the full price.", T ? "Units = (fixed costs + target profit) ÷ margin, rounded up." : "Units = fixed costs ÷ margin, rounded up."],
      [`Margin: ${usd(mgn)}.`, `${usd(F + T)} ÷ ${usd(mgn)} = ${fmt((F + T) / mgn, 2)} → ${be}.`, `**Answer:** ${be}`], { F, p: p_, v, T, ask: "units" });
  },
};

G["fl.carCost"] = {
  lesson: "The price tag is only the start of what a car costs. The yearly **cost of ownership** includes:\n\n**Fuel** = (miles ÷ mpg) × price per gallon. **Insurance**, **maintenance** (oil changes, tyres, repairs) and **registration** fees.\n\nDriving 12,000 miles a year at 30 mpg uses 400 gallons; at \\$3.50 that is \\$1,400. Add \\$1,500 insurance, \\$600 maintenance and \\$120 registration: **\\$3,620 a year**, about \\$301.67 a month or 30¢ per mile.",
  gen(r, level) {
    const d = draw(() => { const mpg = r.pick([20, 24, 25, 28, 30, 32, 35, 40]), gal = r.int(200, 600); return { mpg, gal, miles: mpg * gal, gas: amt(r, 2.8, 4.6, 10), ins: 10 * r.int(80, 250), mnt: 10 * r.int(30, 120), reg: r.int(40, 200) }; },
      (d) => { const tot = r2(r2(d.gal * d.gas) + d.ins + d.mnt + d.reg); return !isTie(tot / 12) && !isTie(tot / d.miles); });
    const { mpg, gal, miles, gas, ins, mnt, reg } = d;
    const fuel = r2(gal * gas), tot = r2(fuel + ins + mnt + reg);
    const info = `A car is driven **${big(miles)} miles** a year and gets **${mpg} mpg**; gas costs **${usd(gas)}** a gallon`;
    if (level === 1) return P(`${info}. How many gallons of gas does it use in a year?`, num(gal, { unit: "gallons" }), ["Gallons = miles ÷ mpg.", `${big(miles)} ÷ ${mpg}`], [`${big(miles)} ÷ ${mpg} = ${gal} gallons.`], { mpg, miles, ask: "gal" }, { unit: "gallons" });
    if (level === 2) return P(`${info}. What is the yearly fuel cost?`, cash(fuel), ["Find the gallons first.", "Multiply by the price per gallon."], [`${gal} gallons × ${usd(gas)} = ${usd(fuel)}.`], { mpg, miles, gas, ask: "fuel" });
    const rest = `Insurance is **${usd(ins)}** a year, maintenance **${usd(mnt)}** and registration **${usd(reg)}**.`;
    if (level === 3) return P(`${info}. ${rest} What is the total yearly cost of owning the car?`, cash(tot), ["Find the fuel cost.", "Add every yearly cost."], [`Fuel: ${usd(fuel)}.`, `${usd(fuel)} + ${usd(ins)} + ${usd(mnt)} + ${usd(reg)} = ${usd(tot)}.`], { mpg, miles, gas, ins, mnt, reg, ask: "year" });
    if (level === 4) return P(`${info}. ${rest} What is the average cost **per month**? Round to the nearest cent.`, cash(tot / 12), ["Find the yearly total.", "Divide by 12."], [`Yearly: ${usd(tot)}.`, `${usd(tot)} ÷ 12 = ${usd(tot / 12)}.`], { mpg, miles, gas, ins, mnt, reg, ask: "month" });
    return P(`${info}. ${rest} What does the car cost **per mile** driven? Round to the nearest cent.`, cash(tot / miles), ["Find the yearly total.", "Divide by the miles driven."], [`Yearly: ${usd(tot)}.`, `${usd(tot)} ÷ ${big(miles)} = ${usd(tot / miles)} per mile.`], { mpg, miles, gas, ins, mnt, reg, ask: "mile" });
  },
};

G["fl.annualize"] = {
  lesson: "Job offers are written in different ways: **hourly** wages or a yearly **salary**. Convert them to compare.\n\nA full-time year is about **40 hours × 52 weeks = 2,080 hours**. \\$18 an hour full time is 18 × 2,080 = **\\$37,440 a year**. A \\$41,600 salary is 41,600 ÷ 2,080 = \\$20 an hour.\n\nPart-time pay is hourly rate × hours per week × weeks worked. Monthly gross pay is the yearly amount ÷ 12.",
  gen(r, level) {
    const rate = level === 5 ? draw(() => amt(r, 12, 40, 50), (x) => !isTie((x * 2080) / 12)) : amt(r, 12, 40, 50);
    if (level === 1) return P(`A full-time job pays **${usd(rate)} an hour** for 40 hours a week, 52 weeks a year. What is the yearly pay?`, cash(rate * 2080), ["40 × 52 = 2,080 hours a year.", `${usd(rate)} × 2,080`], [`${usd(rate)} × 2,080 = ${usd(rate * 2080)}.`], { rate, h: 40, w: 52, ask: "year" });
    if (level === 2) return P(`A full-time job (40 hours a week, 52 weeks) pays a salary of **${usd(rate * 2080)}** a year. What is the equivalent hourly wage?`, cash(rate), ["Find the hours in a year: 40 × 52.", "Divide the salary by 2,080."], [`${usd(rate * 2080)} ÷ 2,080 = ${usd(rate)}.`], { S: rate * 2080, ask: "hourly" });
    if (level === 3) { const h = r.int(10, 30), w = r.int(20, 50); return P(`A part-time job pays **${usd(rate)} an hour**. You work **${h} hours a week** for **${w} weeks**. What do you earn?`, cash(rate * h * w), ["Hours worked = hours per week × weeks.", "Multiply by the hourly rate."], [`${h} × ${w} = ${h * w} hours.`, `${h * w} × ${usd(rate)} = ${usd(rate * h * w)}.`], { rate, h, w, ask: "year" }); }
    if (level === 4) {
      const S = draw(() => 500 * r.int(50, 160), (s) => Math.abs(s - rate * 2080) >= 500);
      const best = rate * 2080 > S ? 0 : 1, opts = [`${usd(rate)} an hour`, `${usd(S)} a year`];
      return choiceP(`Two full-time offers (40 hours a week, 52 weeks): **${usd(rate)} an hour** or a salary of **${usd(S)}** a year. Which pays more per year?`, opts, best,
        ["Convert the hourly wage to a yearly amount.", "Hours per year = 2,080."], [`${usd(rate)} × 2,080 = ${usd(rate * 2080)}.`, `**Answer:** ${opts[best]}`], { rate, S, ask: "compare" });
    }
    return P(`A full-time job pays **${usd(rate)} an hour** (40 hours a week, 52 weeks). What is the gross pay per **month**? Round to the nearest cent.`, cash((rate * 2080) / 12), ["Find the yearly pay first.", "Divide by 12."], [`${usd(rate)} × 2,080 = ${usd(rate * 2080)}.`, `÷ 12 = ${usd((rate * 2080) / 12)}.`], { rate, ask: "month" });
  },
};

const PANTRY = [["eggs", 12, "eggs", [2, 3, 4, 6]], ["butter", 4, "sticks", [1, 2]], ["milk", 16, "cups", [1, 2, 3]], ["flour", 20, "cups", [2, 3, 4]], ["sugar", 10, "cups", [1, 2]], ["cheese", 16, "ounces", [4, 8]], ["pasta", 16, "ounces", [8, 12]], ["tomato sauce", 24, "ounces", [8, 12]]];
const PK = { eggs: "dozen", sticks: "4-stick pack", cups: "pack", ounces: "pack" };
G["fl.recipeCost"] = {
  lesson: "To find what a home-cooked meal really costs, count only the **part of each package you use**.\n\n**Cost used = package price × (amount used ÷ package size).** A dozen eggs for \\$3.60 means each egg costs \\$0.30, so 3 eggs cost \\$0.90.\n\nAdd the cost of every ingredient, then divide by the number of servings for the **cost per serving**. Comparing that with a take-out price shows how much cooking at home saves.",
  gen(r, level) {
    const n = L(level, [1, 2, 3, 3, 3]);
    const ings = draw(() => r.sample(PANTRY, n).map(([nm, size, unit, uses]) => [nm, amt(r, 1.5, 7, 1), size, unit, r.pick(uses)]), (is) => !isTie(sum(is.map(([, pr, sz, , u]) => (pr * u) / sz))));
    const cost = sum(ings.map(([, pr, sz, , u]) => (pr * u) / sz));
    const one = (unit) => unit.replace(/s$/, "");
    const desc = ings.map(([nm, pr, sz, unit, u]) => `**${u} ${u === 1 ? one(unit) : unit}${unit === nm ? "" : ` of ${nm}`}** (a ${sz}-${one(unit)} package costs ${usd(pr)})`).join(", ").replace(/, ([^,]*)$/, " and $1");
    const work = ings.map(([nm, pr, sz, , u]) => `${nm}: ${usd(pr)} × ${u} ÷ ${sz} ≈ ${fmt((pr * u) / sz, 4)}`);
    if (level <= 3) return P(`A recipe uses ${desc}. What is the cost of the ingredients used? Round your final answer to the nearest cent.`, cash(cost),
      ["Cost used = price × amount used ÷ package size.", "Add the ingredients, then round."], [...work, `Total ≈ ${usd(cost)}.`], { ings, ask: "cost" });
    const sv = draw(() => r.int(3, 8), (s) => !isTie(cost / s));
    const per = r2(cost / sv);
    if (level === 4) return P(`A recipe makes **${sv} servings** and uses ${desc}. What is the cost per serving? Round to the nearest cent.`, cash(per), ["Find the total cost of the ingredients used (don't round yet).", `Divide by ${sv}.`], [...work, `Total ≈ ${fmt(cost, 4)}.`, `÷ ${sv} ≈ ${usd(per)}.`], { ings, sv, ask: "per" });
    const T = amt(r, Math.max(per + 1, 4), per + 12, 25);
    return P(`A recipe makes **${sv} servings** and uses ${desc}. A similar take-out meal costs **${usd(T)}** per serving. Round the home cost per serving to the nearest cent. How much is saved per serving by cooking?`, cash(T - per),
      ["Find the home cost per serving.", "Subtract it from the take-out price."], [...work, `Per serving ≈ ${usd(per)}.`, `${usd(T)} − ${usd(per)} = ${usd(T - per)}.`], { ings, sv, T, ask: "save" });
  },
};

/* ============================================================ GRADE 9: depreciation, pre-tax pay, emergency fund, total compensation */
G["fl.depreciation"] = {
  lesson: "Most things lose value as they age: that loss is **depreciation**.\n\n**Straight-line**: the same dollar amount every year. Yearly depreciation = (cost − final value) ÷ years. A \\$1,200 laptop worth \\$200 after 5 years loses \\$200 a year.\n\n**Declining balance**: the same **percent** every year, so the dollar drop gets smaller. A \\$20,000 car losing 15% a year is worth 20,000 × 0.85 = \\$17,000 after one year and 20,000 × 0.85² = \\$14,450 after two.\n\nCars, phones and computers usually depreciate fastest in their first years.",
  gen(r, level) {
    // Realistic price ranges, in hundreds of dollars (a laptop never costs \$31,200).
    const ITEMS = { car: [80, 400], laptop: [5, 30], "delivery van": [150, 450], tractor: [200, 600], camera: [4, 25], "pizza oven": [10, 60] };
    const item = level === 5 ? r.pick(["car", "delivery van", "tractor"]) : r.pick(Object.keys(ITEMS));
    const [lo, hi] = ITEMS[item];
    if (level <= 2) {
      const d = draw(() => { const life = r.int(3, 10), C = 100 * r.int(lo, hi); return { life, C, sal: 100 * r.int(0, Math.floor(C / 200)) }; }, (d) => ((d.C - d.sal) % d.life) === 0);
      const { life, C, sal } = d, dep = (C - sal) / life;
      if (level === 1) return P(`A ${item} costs **${usd(C)}** and will be worth **${usd(sal)}** after **${life} years**. Using straight-line depreciation, how much value does it lose each year?`, cash(dep), ["Total loss = cost − final value.", `Divide by ${life} years.`], [`${usd(C)} − ${usd(sal)} = ${usd(C - sal)}.`, `÷ ${life} = ${usd(dep)} per year.`], { C, sal, life, ask: "dep" });
      const k = r.int(1, life - 1);
      return P(`A ${item} costs **${usd(C)}** and will be worth **${usd(sal)}** after **${life} years** (straight-line). What is it worth after **${k} year${k > 1 ? "s" : ""}**?`, cash(C - k * dep), ["Find the yearly depreciation.", `Subtract ${k} years of it from the cost.`], [`Yearly: ${usd(dep)}.`, `${usd(C)} − ${k} × ${usd(dep)} = ${usd(C - k * dep)}.`], { C, sal, life, k, ask: "valueSL" });
    }
    if (level === 5) {
      const d5 = draw(() => ({ C: 1000 * r.int(Math.ceil(lo / 10), Math.floor(hi / 10)), k: r.int(2, 4), d: r.pick([10, 15, 20, 25, 30]), f: r.pick([5, 8]) }), (x) => !isTie(x.C * (1 - x.d / 100) ** x.k));
      const dep2 = (d5.C * d5.f) / 100, sl = d5.C - d5.k * dep2, db = r2(d5.C * (1 - d5.d / 100) ** d5.k);
      return P(`A ${item} costs **${usd(d5.C)}**. Method A: straight-line, losing **${usd(dep2)}** a year. Method B: losing **${d5.d}%** of its value each year. After **${d5.k} years**, what is the difference between the two values? Round Method B's value to the nearest cent.`, cash(Math.abs(sl - db)),
        ["Find each value after the given years.", "Subtract the smaller from the larger."], [`A: ${usd(d5.C)} − ${d5.k} × ${usd(dep2)} = ${usd(sl)}.`, `B: ${usd(d5.C)} × ${fmt(1 - d5.d / 100)}^${d5.k} = ${usd(db)}.`, `Difference: ${usd(Math.abs(sl - db))}.`], { C: d5.C, dep: dep2, d: d5.d, k: d5.k, ask: "diff" });
    }
    const x = draw(() => ({ C: 100 * r.int(lo, hi), d: r.pick([10, 15, 20, 25, 30]), k: level === 3 ? 1 : r.int(2, 5) }), (x) => !isTie(x.C * (1 - x.d / 100) ** x.k));
    const { C, d, k } = x, val = C * (1 - d / 100) ** k;
    return P(`A ${item} costs **${usd(C)}** and loses **${d}%** of its value each year. What is it worth after **${k} year${k > 1 ? "s" : ""}**?${k > 1 ? " Round to the nearest cent." : ""}`, cash(val),
      [`Each year the value is multiplied by ${fmt(1 - d / 100)}.`, k > 1 ? `Multiply by ${fmt(1 - d / 100)} a total of ${k} times.` : `${usd(C)} × ${fmt(1 - d / 100)}`], [`${usd(C)} × ${fmt(1 - d / 100)}${k > 1 ? `^${k}` : ""} = ${usd(val)}.`], { C, d, k, ask: "valueDB" });
  },
};

G["fl.pretax"] = {
  lesson: "Some paycheck deductions come out **before** income tax is figured. These **pre-tax deductions** (often retirement-plan contributions and health premiums) lower your **taxable pay**.\n\n**Taxable pay = gross pay − pre-tax deductions.** Income tax is then a percent of the taxable pay.\n\nExample (made-up rates): gross \\$2,000, 5% retirement (\\$100) and a \\$60 health premium, so taxable pay is \\$1,840. A 12% income tax takes \\$220.80, which is \\$12 less than if the \\$100 retirement contribution had been taxed.\n\nSocial Security and Medicare (7.65% together in the US) are usually figured separately.",
  gen(r, level) {
    const d = draw(() => ({ G: 10 * r.int(80, 400), p: r.int(3, 8), H: r.int(20, 120), t: r.pick([10, 12, 15, 18, 20]) }), (d) => {
      const ret = (d.G * d.p) / 100, tax = ((d.G - r2(ret) - d.H) * d.t) / 100;
      return !isTie(ret) && !isTie(tax) && !isTie((d.G * 7.65) / 100) && !isTie(((d.G - d.H) * d.t) / 100);
    });
    const ret = r2((d.G * d.p) / 100), taxable = r2(d.G - ret - d.H), tax = r2((taxable * d.t) / 100), fica = r2((d.G * 7.65) / 100);
    const info = `Gross pay: **${usd(d.G)}**. Pre-tax deductions: **${d.p}%** to a retirement plan and a **${usd(d.H)}** health premium. Income tax (example rate): **${d.t}%** of taxable pay.`;
    const round = " Round each amount to the nearest cent.";
    if (level === 1) return P(`${info} What is the taxable pay?${round}`, cash(taxable), ["Find the retirement contribution.", "Subtract both pre-tax deductions from gross pay."], [`Retirement: ${d.p}% × ${usd(d.G)} = ${usd(ret)}.`, `Taxable: ${usd(d.G)} − ${usd(ret)} − ${usd(d.H)} = ${usd(taxable)}.`], { ...d, ask: "taxable" });
    if (level === 2) return P(`${info} How much income tax is withheld?${round}`, cash(tax), ["Find the taxable pay first.", `Take ${d.t}% of it.`], [`Taxable: ${usd(taxable)}.`, `Tax: ${d.t}% × ${usd(taxable)} = ${usd(tax)}.`], { ...d, ask: "tax" });
    if (level === 3) return P(`${info} If income tax is the only other deduction, what is the net (take-home) pay?${round}`, cash(taxable - tax), ["Net = gross − pre-tax deductions − tax.", "That is the same as taxable pay − tax."], [`Taxable: ${usd(taxable)}.`, `Tax: ${usd(tax)}.`, `Net: ${usd(taxable - tax)}.`], { ...d, ask: "net" });
    if (level === 4) {
      const without = r2(((d.G - d.H) * d.t) / 100);
      return P(`${info} How much income tax does the retirement contribution save this paycheck, compared with having no retirement deduction?${round}`, cash(without - tax),
        ["Find the tax with the contribution and without it.", "Subtract."], [`With: ${usd(tax)}.`, `Without: ${d.t}% × ${usd(d.G - d.H)} = ${usd(without)}.`, `Saved: ${usd(without - tax)}.`], { ...d, ask: "saved" });
    }
    return P(`${info} Social Security and Medicare take **7.65%** of gross pay. What is the net pay?${round}`, cash(taxable - tax - fica),
      ["Find the taxable pay and the income tax.", "Also subtract 7.65% of gross pay."], [`Taxable: ${usd(taxable)}. Income tax: ${usd(tax)}.`, `7.65% × ${usd(d.G)} = ${usd(fica)}.`, `Net: ${usd(taxable)} − ${usd(tax)} − ${usd(fica)} = ${usd(taxable - tax - fica)}.`], { ...d, ask: "full" });
  },
};

G["fl.emergency"] = {
  lesson: "An **emergency fund** is money set aside for surprises: a car repair, a medical bill, or losing a job. A common guideline is enough to cover **3 to 6 months of essential expenses**.\n\nFirst add up monthly essentials (housing, food, utilities, transport, insurance). Multiply by the number of months for your target.\n\nEssentials of \\$1,800 a month × 3 months = a \\$5,400 target. Saving \\$300 a month, that takes 18 months. Keep it somewhere safe and easy to reach, like a savings account.",
  gen(r, level) {
    const ex = [["housing", 25 * r.int(24, 60)], ["food", 10 * r.int(20, 60)], ["utilities", 5 * r.int(16, 50)], ["transport", 10 * r.int(8, 40)]];
    const mo = sum(ex.map((x) => x[1])), m = r.int(3, 6), target = mo * m;
    const vis = { type: "table", head: ["Essential expense", "Per month"], rows: ex.map(([a, b]) => [a, usd(b)]) };
    const exx = { visual: vis };
    if (level === 1) return P(`Use the table. What are the total essential expenses per month?`, cash(mo), ["Add the four amounts.", "Housing + food + utilities + transport."], [`${ex.map((x) => usd(x[1])).join(" + ")} = ${usd(mo)}.`], { ex: ex.map((x) => x[1]), ask: "month" }, exx);
    if (level === 2) return P(`Use the table. An emergency fund should cover **${m} months** of these essentials. What is the target?`, cash(target), ["Find the monthly total.", `Multiply by ${m}.`], [`Monthly: ${usd(mo)}.`, `× ${m} = ${usd(target)}.`], { ex: ex.map((x) => x[1]), m, ask: "target" }, exx);
    const s = 25 * r.int(4, 30);
    if (level === 5) {
      const W = 50 * r.int(6, 40), v = Math.ceil(W / s - 1e-9);
      return P(`A family's full emergency fund pays a **${usd(W)}** car repair. Saving **${usd(s)} a month**, how many months will it take to refill the fund?`, num(v, { unit: "months" }), ["Divide the amount used by the monthly saving.", "Round up to a whole month."], [`${usd(W)} ÷ ${usd(s)} = ${fmt(W / s, 2)} → ${v} months.`], { W, s, ask: "refill" }, { unit: "months" });
    }
    const have = level === 4 ? 50 * r.int(1, Math.floor(target / 100)) : 0;
    const v = Math.ceil((target - have) / s - 1e-9);
    return P(`Use the table. The goal is **${m} months** of essentials.${have ? ` You already have **${usd(have)}** saved.` : ""} Saving **${usd(s)} a month**, how many months until you reach the goal?`, num(v, { unit: "months" }),
      ["Find the target: monthly total × months.", have ? "Subtract what you have, divide by the monthly saving, round up." : "Divide by the monthly saving and round up."], [`Target: ${usd(mo)} × ${m} = ${usd(target)}.`, ...(have ? [`Still needed: ${usd(target - have)}.`] : []), `${usd(target - have)} ÷ ${usd(s)} = ${fmt((target - have) / s, 2)} → ${v} months.`],
      { ex: ex.map((x) => x[1]), m, s, have, ask: "months" }, { unit: "months", ...exx });
  },
};

G["fl.totalComp"] = {
  lesson: "A job's **total compensation** is more than the salary. Benefits have real dollar value.\n\n**Employer retirement match**: e.g. \"50% of what you contribute, up to 6% of salary\". If you put in at least 6% of a \\$50,000 salary (\\$3,000), the employer adds half of that: \\$1,500.\n\n**Health insurance**: the part of the premium your employer pays is money you don't have to spend.\n\nCosts count too: a long commute costs fuel, fares and time. Compare offers by adding salary and benefits and subtracting job-related costs.",
  gen(r, level) {
    const mk = () => ({ S: 1000 * r.int(35, 95), H: 500 * r.int(4, 16), m: r.pick([50, 100]), c: r.pick([3, 4, 5, 6]), com: 10 * r.int(5, 40) });
    const matchOf = (o) => (((o.S * o.c) / 100) * o.m) / 100;
    const val = (o) => o.S + o.H + matchOf(o) - 12 * o.com;
    const desc = (o, nm) => `**${nm}:** salary ${usd(o.S)}; employer pays ${usd(o.H)} a year toward health insurance; matches ${o.m}% of contributions up to ${o.c}% of salary; commute costs ${usd(o.com)} a month`;
    const o = mk(), match = matchOf(o);
    if (level === 1) return P(`An employer matches **${o.m}%** of what you contribute, up to **${o.c}%** of your **${usd(o.S)}** salary. You contribute ${o.c}%. How much does the employer add in a year?`, cash(match), [`Your contribution: ${o.c}% of ${usd(o.S)}.`, `The employer adds ${o.m}% of that.`], [`${o.c}% × ${usd(o.S)} = ${usd((o.S * o.c) / 100)}.`, `${o.m}% of that = ${usd(match)}.`], { A: o, ask: "match" });
    if (level === 2) return P(`${desc(o, "Offer")}. You contribute enough to get the full match. Ignoring the commute, what is the yearly value of salary + health contribution + match?`, cash(o.S + o.H + match), ["Find the match.", "Add salary, health contribution and match."], [`Match: ${usd(match)}.`, `${usd(o.S)} + ${usd(o.H)} + ${usd(match)} = ${usd(o.S + o.H + match)}.`], { A: o, ask: "value" });
    if (level === 3) return P(`${desc(o, "Offer")}. You get the full match. What is the yearly value after subtracting commute costs?`, cash(val(o)), ["Add salary, health contribution and match.", "Subtract 12 months of commute costs."], [`Match: ${usd(match)}.`, `Commute: 12 × ${usd(o.com)} = ${usd(12 * o.com)}.`, `Value: ${usd(val(o))}.`], { A: o, ask: "net" });
    const o2 = draw(mk, (x) => Math.abs(val(x) - val(o)) >= 200);
    if (level === 4) {
      const best = val(o) >= val(o2) ? 0 : 1, opts = ["Offer A", "Offer B"];
      return choiceP(`Compare two offers (you always get the full match). ${desc(o, "Offer A")}. ${desc(o2, "Offer B")}. Which is worth more per year after commute costs?`, opts, best,
        ["Find salary + health + match − yearly commute for each.", "Compare the totals."], [`A: ${usd(val(o))}.`, `B: ${usd(val(o2))}.`, `**Answer:** ${opts[best]}`], { A: o, B: o2, ask: "which" });
    }
    return P(`Compare two offers (you always get the full match). ${desc(o, "Offer A")}. ${desc(o2, "Offer B")}. By how much per year does the better offer beat the other, after commute costs?`, cash(Math.abs(val(o) - val(o2))),
      ["Find each offer's yearly value.", "Subtract."], [`A: ${usd(val(o))}.`, `B: ${usd(val(o2))}.`, `Difference: ${usd(Math.abs(val(o) - val(o2)))}.`], { A: o, B: o2, ask: "diff" });
  },
};

/* ============================================================ GRADE 10 / COLLEGE: paying off a credit card (simulation) */
export function simCard(B, apr, pay) {
  let b = B, months = 0, interest = 0;
  while (b > 0.004 && months < 1200) { const I = r2((b * apr) / 1200); interest = r2(interest + I); b = r2(b + I); const p_ = Math.min(pay(b), b); b = r2(b - p_); months++; }
  return { months, interest };
}
G["fl.minPay"] = {
  lesson: (p = {}) => (p.mode === "pct"
    ? "Credit cards set a **minimum payment**, often a small percent of the balance (like 2% or 3%) or a dollar floor (like \\$25), whichever is larger. Paying only the minimum keeps you in good standing, but it can take **years** to clear the debt.\n\nWhy? Each month, interest (balance × APR ÷ 12) is added. Because the minimum shrinks as the balance shrinks, most of each payment goes to interest early on, and the last few dollars take forever.\n\nExample: \\$3,000 at 20% APR with a 2% minimum (floor \\$25) takes well over a decade and costs thousands in interest. Paying a fixed, larger amount every month cuts both the time and the interest dramatically."
    : "When you carry a credit card balance, interest is charged every month: **monthly interest = balance × APR ÷ 12**.\n\nWith a fixed payment, each month: add the interest, then subtract your payment. Repeat until the balance reaches zero (the last payment is just what is left).\n\nExample: \\$1,000 at 18% APR → interest is \\$15 the first month. Paying \\$100 leaves \\$915. Next month's interest is \\$13.73, and so on. The bigger the payment, the fewer months and the less total interest you pay."),
  gen(r, level, p = {}) {
    const pctMode = p.mode === "pct";
    const round = "Each month, interest = balance × APR ÷ 12 (rounded to the nearest cent) is added, then the payment is subtracted.";
    if (pctMode) {
      const d = draw(() => { const pp = r.pick([2, 3, 4]); return { B: 10 * r.int(100, 600), apr: r.pick([12, 15, 18, 20, 22, 24].filter((a) => a / 12 < pp - 0.4)), pp, F: r.pick([15, 25, 35]) }; },
        (d) => d.apr && !isTie((d.B * d.apr) / 1200) && !isTie(((d.B + r2((d.B * d.apr) / 1200)) * d.pp) / 100));
      const pay = (b) => Math.max(r2((b * d.pp) / 100), d.F);
      const rule = `The minimum payment is ${d.pp}% of the balance (after interest, rounded to the nearest cent) or ${usd(d.F)}, whichever is larger (or the whole balance if it is smaller).`;
      const intro = `A card has a balance of **${usd(d.B)}** at **${d.apr}% APR**. No new purchases are made. ${round} ${rule}`;
      const I1 = r2((d.B * d.apr) / 1200), b1 = r2(d.B + I1), m1 = Math.min(pay(b1), b1);
      if (level === 1) return P(`${intro} What is the first month's interest?`, cash(I1), ["Monthly rate = APR ÷ 12.", `${usd(d.B)} × ${d.apr}% ÷ 12`], [`${usd(d.B)} × ${d.apr / 100} ÷ 12 = ${usd(I1)}.`], { ...d, mode: "pct", ask: "I1" });
      if (level === 2) return P(`${intro} What is the first minimum payment?`, cash(m1), ["Add the first month's interest.", `Take ${d.pp}% of the new balance and compare with ${usd(d.F)}.`], [`Interest: ${usd(I1)}; balance ${usd(b1)}.`, `${d.pp}% of ${usd(b1)} = ${usd(r2((b1 * d.pp) / 100))}; minimum = ${usd(m1)}.`], { ...d, mode: "pct", ask: "m1" });
      if (level === 3) {
        const s = simCard(d.B, d.apr, pay);
        let b = d.B; for (let k = 0; k < 2; k++) { b = r2(b + r2((b * d.apr) / 1200)); b = r2(b - Math.min(pay(b), b)); }
        return P(`${intro} What is the balance after **2** minimum payments?`, cash(b), ["Do one month at a time: interest, then payment.", "Use the new balance for the second month."], [`Month 1 ends at ${usd(r2(b1 - m1))}.`, `Month 2 ends at ${usd(b)}.`, `(Paying only the minimum, it takes ${s.months} months in all.)`], { ...d, mode: "pct", ask: "b2" });
      }
      const s = simCard(d.B, d.apr, pay);
      if (level === 4) return P(`${intro} Paying only the minimum each month, how many months does it take to pay off the card? (A spreadsheet or calculator loop helps.)`, num(s.months, { unit: "months" }),
        ["Repeat: add interest, subtract the minimum, until the balance is 0.", "Count the payments, including the small final one."], [`Simulating month by month gives ${s.months} payments (about ${fmt(s.months / 12, 1)} years).`, `Total interest: ${usd(s.interest)}.`], { ...d, mode: "pct", ask: "months" }, { unit: "months" });
      return P(`${intro} Paying only the minimum each month until it is paid off, how much interest is paid in total? (A spreadsheet or calculator loop helps.)`, cash(s.interest),
        ["Repeat: add interest, subtract the minimum, until the balance is 0.", "Add up every month's interest."], [`It takes ${s.months} months.`, `Total interest: ${usd(s.interest)}.`], { ...d, mode: "pct", ask: "interest" });
    }
    const d = draw(() => { const B = 10 * r.int(50, 500), apr = r.pick([12, 15, 18, 21, 24]); return { B, apr, M: 5 * Math.ceil((B / r.int(6, 30) + (B * apr) / 1200) / 5) }; }, (d) => !isTie((d.B * d.apr) / 1200) && d.M < d.B);
    const pay = () => d.M;
    const intro = `A card has a balance of **${usd(d.B)}** at **${d.apr}% APR**. You stop using it and pay **${usd(d.M)}** every month. ${round}`;
    const I1 = r2((d.B * d.apr) / 1200);
    if (level === 1) return P(`${intro} What is the interest for the first month?`, cash(I1), ["Monthly rate = APR ÷ 12.", `${usd(d.B)} × ${d.apr / 100} ÷ 12`], [`${usd(d.B)} × ${d.apr / 100} ÷ 12 = ${usd(I1)}.`], { ...d, ask: "I1" });
    if (level === 2) return P(`${intro} What is the balance after the first payment?`, cash(d.B + I1 - d.M), ["Add the first month's interest.", "Subtract the payment."], [`Interest: ${usd(I1)}.`, `${usd(d.B)} + ${usd(I1)} − ${usd(d.M)} = ${usd(d.B + I1 - d.M)}.`], { ...d, ask: "b1" });
    if (level === 3) {
      let b = d.B; const rows = [];
      for (let k = 1; k <= 3; k++) { const I = r2((b * d.apr) / 1200); b = r2(b + I); b = r2(b - Math.min(d.M, b)); rows.push(`Month ${k}: interest ${usd(I)}, balance ${usd(b)}.`); }
      return P(`${intro} What is the balance after **3** payments?`, cash(b), ["Work one month at a time.", "Interest is figured on the balance at the start of each month."], rows, { ...d, ask: "b3" });
    }
    const s = simCard(d.B, d.apr, pay);
    if (level === 4) return P(`${intro} How many monthly payments does it take to pay off the card (the last one may be smaller)?`, num(s.months, { unit: "months" }),
      ["Repeat: add interest, subtract the payment.", "Count the payments until the balance reaches 0."], [`Month by month, the balance reaches 0 after ${s.months} payments.`, `Total interest: ${usd(s.interest)}.`], { ...d, ask: "months" }, { unit: "months" });
    return P(`${intro} How much interest is paid in total by the time the card is paid off?`, cash(s.interest),
      ["Repeat: add interest, subtract the payment, until the balance is 0.", "Add up the interest from every month."], [`It takes ${s.months} payments.`, `Total interest: ${usd(s.interest)}.`], { ...d, ask: "interest" });
  },
};

/* ============================================================ GRADE 10: ownership costs, working backwards from percents, pay frequency */
G["fl.ownership"] = {
  lesson: "The **total cost of ownership** of a car over several years counts more than the purchase price.\n\n**Depreciation** = what you paid − what you can sell it for later. Then add the running costs for every year: **fuel, insurance and maintenance**.\n\nExample: buy for \\$24,000, sell after 5 years for \\$11,000 (\\$13,000 depreciation). Fuel \\$1,500, insurance \\$1,300 and maintenance \\$700 a year add \\$3,500 × 5 = \\$17,500. Total: **\\$30,500**, or \\$6,100 a year.\n\nA cheaper car with poor fuel economy can end up costing more than a pricier efficient one.",
  gen(r, level) {
    const mkCar = () => { const P_ = 500 * r.int(30, 80), Y = r.int(3, 8), mpg = r.pick([20, 25, 30, 35, 40, 50]), gal = r.int(250, 600); return { P: P_, Y, resale: 100 * Math.round((P_ * r.pick([0.35, 0.45, 0.55, 0.65])) / 100), mpg, miles: mpg * gal, gas: amt(r, 2.8, 4.5, 10), ins: 50 * r.int(18, 40), mnt: 50 * r.int(6, 20) }; };
    const fuelOf = (c) => r2((c.miles / c.mpg) * c.gas);
    const totOf = (c) => r2(c.P - c.resale + c.Y * (fuelOf(c) + c.ins + c.mnt));
    const desc = (c) => `bought for **${usd(c.P)}**, sold after **${c.Y} years** for **${usd(c.resale)}**; driven **${big(c.miles)} miles** a year at **${c.mpg} mpg** with gas at **${usd(c.gas)}**; insurance **${usd(c.ins)}** and maintenance **${usd(c.mnt)}** a year`;
    const c = draw(mkCar, (c) => !isTie(totOf(c) / c.Y));
    if (level === 1) return P(`A car is ${desc(c)}. How much value does it lose (depreciation)?`, cash(c.P - c.resale), ["Depreciation = purchase price − resale value.", `${usd(c.P)} − ${usd(c.resale)}`], [`${usd(c.P)} − ${usd(c.resale)} = ${usd(c.P - c.resale)}.`], { A: c, ask: "dep" });
    if (level === 2) return P(`A car is ${desc(c)}. What is the yearly fuel cost?`, cash(fuelOf(c)), ["Gallons per year = miles ÷ mpg.", "Multiply by the gas price."], [`${big(c.miles)} ÷ ${c.mpg} = ${c.miles / c.mpg} gallons.`, `× ${usd(c.gas)} = ${usd(fuelOf(c))}.`], { A: c, ask: "fuel" });
    const work = [`Depreciation: ${usd(c.P - c.resale)}.`, `Yearly running cost: ${usd(fuelOf(c))} + ${usd(c.ins)} + ${usd(c.mnt)} = ${usd(fuelOf(c) + c.ins + c.mnt)}.`, `× ${c.Y} years = ${usd(c.Y * (fuelOf(c) + c.ins + c.mnt))}.`, `Total: ${usd(totOf(c))}.`];
    if (level === 3) return P(`A car is ${desc(c)}. What is the total cost of owning it for those years?`, cash(totOf(c)), ["Total = depreciation + years × (fuel + insurance + maintenance).", "Find the yearly fuel cost first."], work, { A: c, ask: "total" });
    if (level === 4) return P(`A car is ${desc(c)}. What is the average cost of ownership **per year**? Round to the nearest cent.`, cash(totOf(c) / c.Y), ["Find the total cost of ownership.", `Divide by ${c.Y} years.`], [...work, `÷ ${c.Y} = ${usd(totOf(c) / c.Y)} per year.`], { A: c, ask: "perYear" });
    // Same years, gas price and yearly miles as Car A, so the comparison is fair.
    const c2 = draw(() => { const x = mkCar(); const ok = [20, 25, 30, 35, 40, 50].filter((m) => m !== c.mpg && c.miles % m === 0); return { ...x, Y: c.Y, gas: c.gas, miles: c.miles, mpg: ok.length ? r.pick(ok) : c.mpg }; }, (x) => x.P !== c.P && Math.abs(totOf(x) - totOf(c)) >= 100);
    return P(`Compare two cars over the same years. **Car A** is ${desc(c)}. **Car B** is ${desc(c2)}. How much less does the cheaper one cost to own in total?`, cash(Math.abs(totOf(c) - totOf(c2))),
      ["Find each car's total cost of ownership.", "Subtract the smaller total from the larger."], [`Car A: ${usd(totOf(c))}.`, `Car B: ${usd(totOf(c2))}.`, `Difference: ${usd(Math.abs(totOf(c) - totOf(c2)))}.`], { A: c, B: c2, ask: "diff" });
  },
};

G["fl.reversePct"] = {
  lesson: "Sometimes you know the price **after** a percent change and need the price **before** it. Don't subtract the percent from the new price: **divide** by the multiplier instead.\n\nA jacket is \\$48 after 20% off. The sale price is 80% of the original, so original = 48 ÷ 0.80 = **\\$60**. (Taking 20% of \\$48 and adding it back gives \\$57.60, which is wrong.)\n\nA receipt total of \\$53.50 with 7% tax: price before tax = 53.50 ÷ 1.07 = \\$50.\n\n**Percent change** = (new − old) ÷ old × 100.",
  gen(r, level) {
    const item = r.pick(["jacket", "bike", "tablet", "pair of boots", "tent", "printer"]);
    if (level <= 2) {
      const orig = r.int(10, 240), d = r.pick(level === 1 ? [10, 20, 25, 40, 50] : [15, 30, 35, 45, 60, 65]), sale = r2((orig * (100 - d)) / 100);
      return P(`A ${item} is on sale for **${usd(sale)}** after **${d}% off**. What was the original price?`, cash(orig), [`The sale price is ${100 - d}% of the original.`, `Original = ${usd(sale)} ÷ ${(100 - d) / 100}`], [`${usd(sale)} ÷ ${(100 - d) / 100} = ${usd(orig)}.`, `Check: ${d}% of ${usd(orig)} is ${usd((orig * d) / 100)}; ${usd(orig)} − ${usd((orig * d) / 100)} = ${usd(sale)}.`], { sale, d, ask: "orig" });
    }
    if (level === 3) {
      const x = draw(() => { const pre = amt(r, 5, 300, 1), t = r.pick([4, 5, 6, 7, 8, 9]); return { pre, t, tot: r2((pre * (100 + t)) / 100) }; }, (x) => !isTie((x.pre * (100 + x.t)) / 100) && !isTie((x.tot * 100) / (100 + x.t)) && r2((x.tot * 100) / (100 + x.t)) === x.pre);
      return P(`A receipt shows a total of **${usd(x.tot)}**, including **${x.t}%** sales tax. What was the price before tax? Round to the nearest cent.`, cash(x.pre), [`The total is ${100 + x.t}% of the price.`, `Divide by ${(100 + x.t) / 100}.`], [`${usd(x.tot)} ÷ ${(100 + x.t) / 100} = ${usd(x.pre)}.`], { tot: x.tot, t: x.t, ask: "pre" });
    }
    if (level === 4) {
      const x = draw(() => ({ old: amt(r, 2, 80, 5), nw: amt(r, 2, 80, 5) }), (x) => x.old !== x.nw && !isTie((Math.abs(x.nw - x.old) / x.old) * 100, 1));
      const up = x.nw > x.old, v = roundTo((Math.abs(x.nw - x.old) / x.old) * 100, 1);
      return P(`The price of ${r.pick(["a sandwich", "a notebook", "a bus pass", "a movie ticket", "a box of cereal", "a haircut"])} changed from **${usd(x.old)}** to **${usd(x.nw)}**. What is the percent ${up ? "increase" : "decrease"}? Round to the nearest tenth of a percent.`, num(v, { unit: "%" }),
        ["Percent change = change ÷ original × 100.", "Use the OLD price as the original."], [`Change: ${usd(Math.abs(x.nw - x.old))}.`, `${usd(Math.abs(x.nw - x.old))} ÷ ${usd(x.old)} × 100 ≈ ${fmt(v)}%.`], { ...x, ask: "pct" }, { unit: "%" });
    }
    const x = draw(() => ({ orig: r.int(20, 400), d1: r.pick([10, 20, 25, 30, 40, 50]), d2: r.pick([10, 20, 25, 50]) }), (x) => { const f = (x.orig * (100 - x.d1) * (100 - x.d2)) / 10000; return Math.abs(f * 100 - Math.round(f * 100)) < 1e-6; });
    const fin = r2((x.orig * (100 - x.d1) * (100 - x.d2)) / 10000);
    return P(`A ${item} was marked down **${x.d1}%**, and then the sale price was cut by another **${x.d2}%**. It now costs **${usd(fin)}**. What was the original price?`, cash(x.orig),
      ["Each discount multiplies the price.", `Original × ${(100 - x.d1) / 100} × ${(100 - x.d2) / 100} = ${usd(fin)}.`], [`Combined multiplier: ${(100 - x.d1) / 100} × ${(100 - x.d2) / 100} = ${fmt(((100 - x.d1) * (100 - x.d2)) / 10000)}.`, `${usd(fin)} ÷ ${fmt(((100 - x.d1) * (100 - x.d2)) / 10000)} = ${usd(x.orig)}.`], { fin, d1: x.d1, d2: x.d2, ask: "orig2" });
  },
};

const FREQ = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 };
G["fl.payFreq"] = {
  lesson: "Employers pay on different schedules. The yearly salary is the same; only the size of each paycheck changes.\n\n**Weekly** = 52 paychecks a year. **Biweekly** (every two weeks) = 26. **Semimonthly** (twice a month) = 24. **Monthly** = 12.\n\nA \\$52,000 salary is \\$2,000 biweekly but \\$2,166.67 semimonthly. Biweekly workers get two \"extra\" paychecks a year compared with semimonthly ones, which helps when budgeting month by month: most months have two paychecks, but two months have three.",
  gen(r, level) {
    const keys = L(level, [["monthly"], ["semimonthly"], ["biweekly", "weekly"], null, null]);
    if (level === 4) {
      const S = draw(() => 100 * r.int(250, 1200), (s) => !isTie(s / 24) && !isTie(s / 26));
      const a = r2(S / 24), b = r2(S / 26);
      return P(`A salary of **${usd(S)}** a year could be paid **semimonthly** or **biweekly**. How much bigger is each semimonthly paycheck? Round each paycheck to the nearest cent first.`, cash(a - b),
        ["Semimonthly = 24 paychecks; biweekly = 26.", "Find both paychecks, then subtract."], [`Semimonthly: ${usd(S)} ÷ 24 = ${usd(a)}.`, `Biweekly: ${usd(S)} ÷ 26 = ${usd(b)}.`, `Difference: ${usd(a - b)}.`], { S, ask: "diff" });
    }
    if (level === 5) {
      const X = draw(() => amt(r, 900, 4000, 1), (x) => !isTie((x * 26) / 12));
      return P(`A worker's **biweekly** gross paycheck is **${usd(X)}**. What is the average gross pay per **month**? Round to the nearest cent.`, cash((X * 26) / 12), ["Find the yearly pay: 26 paychecks.", "Divide by 12 months."], [`${usd(X)} × 26 = ${usd(X * 26)}.`, `÷ 12 = ${usd((X * 26) / 12)}.`], { X, ask: "avgMonth" });
    }
    const f = r.pick(keys), n = FREQ[f];
    const S = draw(() => 100 * r.int(250, 1200), (s) => !isTie(s / n));
    return P(`An annual salary of **${usd(S)}** is paid **${f}**. What is the gross amount of each paycheck? Round to the nearest cent.`, cash(S / n), [`${f[0].toUpperCase() + f.slice(1)} means ${n} paychecks a year.`, `${usd(S)} ÷ ${n}`], [`${usd(S)} ÷ ${n} = ${usd(S / n)}.`], { S, n, ask: "check" });
  },
};

/* ============================================================ GRADE 11: annuities, rebate vs low rate, refinancing, deductibles */
export const pmt = (P_, apr, n) => { const i = apr / 1200; return i === 0 ? P_ / n : (P_ * i) / (1 - (1 + i) ** -n); };
G["fl.annuityFV"] = {
  lesson: "Saving the same amount regularly while earning compound interest is called an **annuity** (or a savings plan). Each deposit earns interest for a different length of time, so the total grows faster than the deposits alone.\n\nWith deposits at the **end** of each period: balance = previous balance × (1 + i) + deposit, where i is the interest rate per period. The shortcut formula is **FV = D × ((1 + i)ⁿ − 1) ÷ i**.\n\nExample: \\$1,000 a year at 5% for 3 years: \\$1,000, then \\$2,050, then \\$3,152.50. Only \\$3,000 was deposited; \\$152.50 is interest.\n\nStarting early matters: time does much of the work.",
  gen(r, level) {
    const yearly = level <= 2;
    const d = draw(() => ({ D: yearly ? 100 * r.int(5, 30) : 10 * r.int(5, 50), rate: r.pick([2, 3, 4, 5, 6, 7]), n: yearly ? (level === 1 ? r.int(2, 3) : r.int(3, 5)) : level === 3 ? 12 * r.int(1, 3) : level === 4 ? 12 * r.int(2, 5) : 12 * r.pick([10, 15, 20, 25, 30, 40]) }),
      (d) => { const i = d.rate / (yearly ? 100 : 1200); let b = 0; for (let k = 0; k < d.n; k++) b = b * (1 + i) + d.D; return !isTie(b); });
    const i = d.rate / (yearly ? 100 : 1200);
    let b = 0; for (let k = 0; k < d.n; k++) b = b * (1 + i) + d.D;
    const FV = r2(b), dep = d.D * d.n;
    const per = yearly ? "year" : "month";
    const intro = `You deposit **${usd(d.D)}** at the end of every ${per} into an account earning **${d.rate}%** a year${yearly ? ", compounded yearly" : ", compounded monthly"}, for **${yearly ? d.n + " years" : d.n / 12 + " year" + (d.n > 12 ? "s" : "")}**.`;
    const formula = `FV = ${usd(d.D)} × ((1 + ${fmt(i, 6)})^${d.n} − 1) ÷ ${fmt(i, 6)} = ${usd(FV)}.`;
    if (level === 2 || level === 4) return P(`${intro} How much interest do you earn in total? Round to the nearest cent.`, cash(FV - dep), ["Find the final balance.", "Subtract the total you deposited."], [formula, `Deposits: ${d.n} × ${usd(d.D)} = ${usd(dep)}.`, `Interest: ${usd(FV - dep)}.`], { ...d, yearly, ask: "interest" });
    return P(`${intro} How much is in the account at the end? Round to the nearest cent.`, cash(FV), [yearly ? "Each year: balance × (1 + rate) + deposit." : "Use i = annual rate ÷ 12 and n = number of months.", "Or use FV = D × ((1 + i)ⁿ − 1) ÷ i."], [formula], { ...d, yearly, ask: "fv" });
  },
};

G["fl.rebate"] = {
  lesson: "Car dealers sometimes offer a choice: **0% financing** or a **cash rebate** (money off the price) if you borrow elsewhere at a normal rate.\n\nTo compare, find the **total you would pay** each way. 0% on \\$24,000 over 48 months is \\$500 a month, \\$24,000 in total. A \\$2,500 rebate with a 5% loan on \\$21,500 over 48 months is about \\$495.13 a month, about \\$23,766 in total: the rebate wins here.\n\nMonthly payment formula: **M = P × i ÷ (1 − (1 + i)^(−n))**, with i = APR ÷ 12 and n months. A bigger rebate or a lower outside rate favours the rebate.",
  gen(r, level) {
    const d = draw(() => ({ P: 500 * r.int(30, 80), R: 500 * r.int(2, 8), a: r.pick([2.9, 3.9, 4.9, 5.9, 6.9]), n: r.pick([36, 48, 60]) }), (d) => {
      const A = d.P / d.n, B = pmt(d.P - d.R, d.a, d.n); return !isTie(A) && !isTie(B) && Math.abs(r2(A) * d.n - r2(B) * d.n) >= 50;
    });
    const payA = r2(d.P / d.n), payB = r2(pmt(d.P - d.R, d.a, d.n)), totA = r2(payA * d.n), totB = r2(payB * d.n);
    const intro = `A **${usd(d.P)}** car: **Option A** is 0% financing for **${d.n} months**. **Option B** is a **${usd(d.R)}** rebate, then a **${d.a}% APR** loan for **${d.n} months** on the rest.`;
    const rnd = " Round payments to the nearest cent; totals use the rounded payment.";
    if (level === 1) return P(`${intro} What is the monthly payment for Option A?${rnd}`, cash(payA), ["With 0% interest, just divide.", `${usd(d.P)} ÷ ${d.n}`], [`${usd(d.P)} ÷ ${d.n} = ${usd(payA)}.`], { ...d, ask: "payA" });
    if (level === 2) return P(`${intro} What is the monthly payment for Option B?${rnd}`, cash(payB), [`Loan amount: ${usd(d.P)} − ${usd(d.R)}.`, "M = P × i ÷ (1 − (1 + i)^(−n)), i = APR ÷ 12."], [`P = ${usd(d.P - d.R)}, i = ${fmt(d.a / 1200, 6)}, n = ${d.n}.`, `M = ${usd(payB)}.`], { ...d, ask: "payB" });
    if (level === 3) return P(`${intro} What is the total of all payments for Option B?${rnd}`, cash(totB), ["Find Option B's monthly payment.", `Multiply by ${d.n}.`], [`M = ${usd(payB)}.`, `${usd(payB)} × ${d.n} = ${usd(totB)}.`], { ...d, ask: "totB" });
    if (level === 4) {
      const best = totA < totB ? 0 : 1, opts = ["Option A (0% financing)", "Option B (rebate + loan)"];
      return choiceP(`${intro} Which option costs less in total?${rnd}`, opts, best, ["Total A = payment × months.", "Total B = Option B payment × months."], [`A: ${usd(payA)} × ${d.n} = ${usd(totA)}.`, `B: ${usd(payB)} × ${d.n} = ${usd(totB)}.`, `**Answer:** ${opts[best]}`], { ...d, ask: "which" });
    }
    return P(`${intro} How much do you save in total by choosing the cheaper option?${rnd}`, cash(Math.abs(totA - totB)), ["Find the total paid each way.", "Subtract."], [`A: ${usd(totA)}.`, `B: ${usd(totB)}.`, `Savings: ${usd(Math.abs(totA - totB))}.`], { ...d, ask: "diff" });
  },
};

G["fl.refi"] = {
  lesson: "**Refinancing** replaces a loan with a new one, usually at a lower rate. It lowers the monthly payment but often has **closing costs**.\n\nThe **break-even point** is how long it takes for the monthly savings to repay those costs: **months = closing costs ÷ monthly savings**, rounded up.\n\nExample: payment drops from \\$1,450 to \\$1,300 (saving \\$150) and closing costs are \\$3,600. Break-even = 3,600 ÷ 150 = **24 months**. If you expect to keep the loan longer than that, refinancing saves money overall.",
  gen(r, level) {
    if (level <= 3) {
      const C = 10 * r.int(60, 250), s = 5 * r.int(5, 60), N = C - s, K = 100 * r.int(10, 60);
      const be = Math.ceil(K / s - 1e-9);
      if (level === 1) return P(`A loan payment is **${usd(C)}** a month. Refinancing would make it **${usd(N)}**. How much is saved each month?`, cash(s), ["Subtract the new payment from the old one.", `${usd(C)} − ${usd(N)}`], [`${usd(C)} − ${usd(N)} = ${usd(s)}.`], { C, N, ask: "save" });
      if (level === 2) return P(`Refinancing lowers a payment from **${usd(C)}** to **${usd(N)}** a month and has **${usd(K)}** in closing costs. How many months until the savings cover the costs (break-even)?`, num(be, { unit: "months" }), ["Find the monthly savings.", "Divide the closing costs by it and round up."], [`Savings: ${usd(s)} a month.`, `${usd(K)} ÷ ${usd(s)} = ${fmt(K / s, 2)} → ${be} months.`], { C, N, K, ask: "be" }, { unit: "months" });
      const m = be + r.int(6, 120);
      return P(`Refinancing lowers a payment from **${usd(C)}** to **${usd(N)}** a month and costs **${usd(K)}** to set up. If you keep the loan **${m} more months**, what are the net savings?`, cash(s * m - K), ["Monthly savings × months.", "Subtract the closing costs."], [`${usd(s)} × ${m} = ${usd(s * m)}.`, `− ${usd(K)} = ${usd(s * m - K)}.`], { C, N, K, m, ask: "net" });
    }
    const d = draw(() => ({ P: 1000 * r.int(80, 400), aOld: r.pick([6.5, 7, 7.5, 8]), aNew: r.pick([4.5, 5, 5.5, 6]), n: 12 * r.pick([15, 20, 25, 30]), K: 500 * r.int(4, 14) }), (d) => d.aNew < d.aOld && !isTie(pmt(d.P, d.aOld, d.n)) && !isTie(pmt(d.P, d.aNew, d.n)));
    const C = r2(pmt(d.P, d.aOld, d.n)), N = r2(pmt(d.P, d.aNew, d.n)), s = r2(C - N);
    const intro = `You owe **${usd(d.P)}** with **${d.n} months** left, paying **${usd(C)}** a month. A new **${d.n}-month** loan at **${d.aNew}% APR** would cost **${usd(d.K)}** in closing costs.`;
    if (level === 4) return P(`${intro} What would the new monthly payment be? Round to the nearest cent.`, cash(N), ["M = P × i ÷ (1 − (1 + i)^(−n)).", `i = ${d.aNew}% ÷ 12.`], [`i = ${fmt(d.aNew / 1200, 6)}, n = ${d.n}.`, `M = ${usd(N)}.`], { ...d, C, ask: "N" });
    const be = Math.ceil(Math.round(d.K * 100) / Math.round(s * 100) - 1e-9);
    return P(`${intro} How many months until the payment savings cover the closing costs? Round the new payment to the nearest cent.`, num(be, { unit: "months" }), ["Find the new payment with the formula.", "Savings per month = old − new; divide the costs by it and round up."], [`New payment: ${usd(N)}.`, `Savings: ${usd(s)} a month.`, `${usd(d.K)} ÷ ${usd(s)} = ${fmt(d.K / s, 2)} → ${be} months.`], { ...d, C, ask: "be" }, { unit: "months" });
  },
};

G["fl.deductible"] = {
  lesson: "Insurance policies trade a lower **premium** (what you pay every year) for a higher **deductible** (what you pay on each claim before insurance pays the rest).\n\nYour yearly cost = premium + deductibles you pay on claims. With no claims, the low-premium, high-deductible policy is cheaper. With many claims, the low-deductible policy can win.\n\nExample: Policy A costs \\$1,400 a year with a \\$250 deductible; Policy B costs \\$1,100 with a \\$1,000 deductible. With no claims B saves \\$300. With one claim: A costs \\$1,650, B costs \\$2,100. Knowing your emergency savings helps you decide which risk you can handle.",
  gen(r, level) {
    const d = draw(() => { const dA = r.pick([250, 500]), dB = r.pick([1000, 1500, 2000]), pB = 50 * r.int(16, 40); return { dA, dB, pB, pA: pB + 50 * r.int(2, 12) }; }, (d) => { const k = Math.floor((d.pA - d.pB) / (d.dB - d.dA)) + 1; return k >= 1 && k <= 4 && (d.pA - d.pB) % (d.dB - d.dA) !== 0; });
    const cost = (prem, ded, k) => prem + k * ded;
    const vis = { type: "table", head: ["Policy", "Yearly premium", "Deductible per claim"], rows: [["A", usd(d.pA), usd(d.dA)], ["B", usd(d.pB), usd(d.dB)]] };
    const ex = { visual: vis };
    const note = `Every claim is larger than both deductibles.`;
    if (level === 1) return P(`Use the table. ${note} What would you pay in a year with Policy A and **one** claim?`, cash(cost(d.pA, d.dA, 1)), ["Yearly cost = premium + deductibles paid.", "One claim means one deductible."], [`${usd(d.pA)} + ${usd(d.dA)} = ${usd(cost(d.pA, d.dA, 1))}.`], { ...d, k: 1, pol: "A", ask: "cost" }, ex);
    const k = r.int(0, 3);
    if (level === 2) return P(`Use the table. ${note} What would you pay in a year with Policy B and **${k}** claim${k === 1 ? "" : "s"}?`, cash(cost(d.pB, d.dB, k)), ["Yearly cost = premium + deductible × claims.", `${k} × ${usd(d.dB)}`], [`${usd(d.pB)} + ${k} × ${usd(d.dB)} = ${usd(cost(d.pB, d.dB, k))}.`], { ...d, k, pol: "B", ask: "cost" }, ex);
    const ca = cost(d.pA, d.dA, k), cb = cost(d.pB, d.dB, k);
    if (level === 3) {
      const best = ca < cb ? 0 : 1, opts = ["Policy A", "Policy B"];
      return choiceP(`Use the table. ${note} If you have **${k}** claim${k === 1 ? "" : "s"} this year, which policy costs you less in total?`, opts, best, ["Find premium + deductibles for each policy.", "Compare the totals."], [`A: ${usd(ca)}. B: ${usd(cb)}.`, `**Answer:** ${opts[best]}`], { ...d, k, ask: "which" }, ex);
    }
    if (level === 4) return P(`Use the table. ${note} With **${k}** claim${k === 1 ? "" : "s"} this year, how much less does the cheaper policy cost?`, cash(Math.abs(ca - cb)), ["Find each yearly total.", "Subtract."], [`A: ${usd(ca)}. B: ${usd(cb)}.`, `Difference: ${usd(Math.abs(ca - cb))}.`], { ...d, k, ask: "diff" }, ex);
    const kk = Math.floor((d.pA - d.pB) / (d.dB - d.dA)) + 1;
    return P(`Use the table. ${note} What is the smallest number of claims in a year for which Policy A (the low deductible) costs less than Policy B?`, num(kk),
      ["Each claim makes B cost more than A by the difference in deductibles.", "Compare that with the difference in premiums."], [`A's premium is ${usd(d.pA - d.pB)} higher; each claim saves ${usd(d.dB - d.dA)} with A.`, `${usd(d.pA - d.pB)} ÷ ${usd(d.dB - d.dA)} = ${fmt((d.pA - d.pB) / (d.dB - d.dA), 3)}, so A is cheaper from ${kk} claim${kk === 1 ? "" : "s"}.`], { ...d, ask: "count" }, ex);
  },
};

/* ============================================================ GRADE 12: extra payments, affordability, deductions vs credits, DTI, cost of living, payoff order */
export function simLoan(P_, apr, pay) { let b = P_, months = 0, interest = 0; while (b > 0.004 && months < 1200) { const I = r2((b * apr) / 1200); interest = r2(interest + I); b = r2(b + I); b = r2(b - Math.min(pay, b)); months++; } return { months, interest }; }
G["fl.extraPay"] = {
  lesson: "Paying **extra** toward a loan's principal each month shortens the loan and cuts total interest, because next month's interest is figured on a smaller balance.\n\nEach month: interest = balance × APR ÷ 12; your payment covers that interest first, and **everything else** (including the extra) reduces the balance.\n\nExample: a \\$20,000 loan at 7% for 5 years has a payment of about \\$396.02. Adding \\$100 a month pays it off in roughly 4 years instead of 5 and saves several hundred dollars of interest. Check that your lender applies extra money to principal and has no prepayment penalty.",
  gen(r, level) {
    const d = draw(() => { const P_ = 500 * r.int(10, 80), apr = r.pick([4, 5, 6, 7, 8, 9, 10, 12]), n = 12 * r.int(3, 6); return { P: P_, apr, n, M: ceilC(pmt(P_, apr, n)), E: 25 * r.int(1, 12) }; }, (d) => !isTie((d.P * d.apr) / 1200));
    const intro = `A **${usd(d.P)}** loan at **${d.apr}% APR** has a payment of **${usd(d.M)}** a month (${d.n} months). You add **${usd(d.E)}** extra every month. Interest each month = balance × APR ÷ 12, rounded to the nearest cent; the last payment is whatever is left.`;
    const I1 = r2((d.P * d.apr) / 1200);
    if (level === 1) return P(`${intro} What is the interest in the first month?`, cash(I1), ["Monthly rate = APR ÷ 12.", `${usd(d.P)} × ${d.apr / 100} ÷ 12`], [`${usd(d.P)} × ${d.apr / 100} ÷ 12 = ${usd(I1)}.`], { ...d, ask: "I1" });
    if (level === 2) return P(`${intro} How much of the first month's total payment goes to principal?`, cash(d.M + d.E - I1), ["Total payment = regular payment + extra.", "Principal = total payment − interest."], [`Interest: ${usd(I1)}.`, `${usd(d.M + d.E)} − ${usd(I1)} = ${usd(d.M + d.E - I1)}.`], { ...d, ask: "P1" });
    const base = simLoan(d.P, d.apr, d.M), fast = simLoan(d.P, d.apr, d.M + d.E);
    if (level === 3) return P(`${intro} How many monthly payments does it now take to pay off the loan? (A spreadsheet or calculator loop helps.)`, num(fast.months, { unit: "months" }), ["Simulate: add interest, subtract (payment + extra).", "Count payments until the balance is 0."], [`With the extra, the loan is paid in ${fast.months} months (instead of ${base.months}).`], { ...d, ask: "months" }, { unit: "months" });
    if (level === 4) return P(`${intro} How many months sooner is the loan paid off than with the regular payment alone? (A spreadsheet or calculator loop helps.)`, num(base.months - fast.months, { unit: "months" }), ["Simulate both ways.", "Subtract the month counts."], [`Regular: ${base.months} months. With extra: ${fast.months} months.`, `Sooner by ${base.months - fast.months} months.`], { ...d, ask: "saved" }, { unit: "months" });
    return P(`${intro} How much total interest does the extra payment save? (A spreadsheet or calculator loop helps.)`, cash(base.interest - fast.interest), ["Simulate both ways, adding up the interest.", "Subtract."], [`Regular: ${usd(base.interest)} interest. With extra: ${usd(fast.interest)}.`, `Saved: ${usd(base.interest - fast.interest)}.`], { ...d, ask: "intSaved" });
  },
};

const pvAnn = (M, apr, n) => { const i = apr / 1200; return i === 0 ? M * n : (M * (1 - (1 + i) ** -n)) / i; };
G["fl.afford"] = {
  lesson: "Before shopping for a car or home, work out **how much you can borrow** for a payment you can afford. This is the loan formula run backwards (the **present value** of the payments):\n\n**Loan = M × (1 − (1 + i)^(−n)) ÷ i**, with M the monthly payment, i = APR ÷ 12 and n months.\n\nExample: \\$400 a month for 60 months at 6% APR supports a loan of about \\$20,690. Add your **down payment** to get the most you could spend.\n\nLenders often look at payments as a percent of income; staying well below their limit leaves room for savings and surprises.",
  gen(r, level) {
    const d = draw(() => { const inc = 1200 * r.int(30, 90), c = r.pick([8, 10, 12, 15]); return { M: level === 5 ? (inc / 12) * (c / 100) : 25 * r.int(8, 30), apr: level === 1 ? 0 : r.pick([3, 4, 5, 6, 7, 8]), n: level === 1 ? r.pick([24, 36, 48]) : level === 2 ? 36 : r.pick([48, 60, 72]), down: level === 4 ? 500 * r.int(2, 12) : 0, inc, c }; }, (d) => !isTie(pvAnn(d.M, d.apr, d.n), 0));
    const L_ = pvAnn(d.M, d.apr, d.n), Lr = roundTo(L_, 0);
    const rnd = " Round to the nearest dollar.";
    const loanSteps = d.apr ? [`i = ${fmt(d.apr / 1200, 6)}, n = ${d.n}.`, `${usd(d.M)} × (1 − (1 + i)^(−${d.n})) ÷ i ≈ ${usd(L_)}.`] : [`${usd(d.M)} × ${d.n} = ${usd(L_)}.`];
    if (level === 1) return P(`A store offers **0% financing** for **${d.n} months**. If you can pay **${usd(d.M)}** a month, what is the most you can borrow?`, cash(Lr), ["With no interest, the loan is just the sum of the payments.", `${usd(d.M)} × ${d.n}`], loanSteps, { ...d, ask: "loan" });
    if (level <= 3) return P(`You can afford **${usd(d.M)}** a month for **${d.n} months** at **${d.apr}% APR**. What is the largest loan you can take?${rnd}`, cash(Lr), ["Loan = M × (1 − (1 + i)^(−n)) ÷ i.", `i = ${d.apr}% ÷ 12.`], [...loanSteps, `**Answer:** ${usd(Lr)}`], { ...d, ask: "loan" });
    if (level === 4) return P(`You can afford **${usd(d.M)}** a month for **${d.n} months** at **${d.apr}% APR**, and you have a **${usd(d.down)}** down payment. What is the most you can spend on the car? Round the loan to the nearest dollar.`, cash(Lr + d.down), ["Find the largest loan.", "Add the down payment."], [...loanSteps, `Loan ≈ ${usd(Lr)}; + ${usd(d.down)} = ${usd(Lr + d.down)}.`], { ...d, ask: "price" });
    return P(`You earn **${usd(d.inc)}** a year and want a car payment of no more than **${d.c}%** of your gross monthly income. With a **${d.n}-month** loan at **${d.apr}% APR**, what is the largest loan?${rnd}`, cash(Lr), ["Monthly income = yearly ÷ 12; take the percent for the payment.", "Then use the loan formula."], [`Payment limit: ${usd(d.inc / 12)} × ${d.c / 100} = ${usd(d.M)}.`, ...loanSteps, `**Answer:** ${usd(Lr)}`], { ...d, ask: "loan" });
  },
};

export const TAXLAND = [[0, 12000, 10], [12000, 50000, 15], [50000, 120000, 25], [120000, Infinity, 35]];
const taxland = (inc) => { let t = 0; for (const [lo, hi, rt] of TAXLAND) if (inc > lo) t += ((Math.min(inc, hi) - lo) * rt) / 100; return r2(t); };
const TL_TABLE = { type: "table", head: ["Taxable income (Taxland, invented)", "Rate on the part in this band"], rows: [["\\$0 to \\$12,000", "10%"], ["\\$12,000 to \\$50,000", "15%"], ["\\$50,000 to \\$120,000", "25%"], ["over \\$120,000", "35%"]] };
G["fl.deduction"] = {
  lesson: "A **tax deduction** lowers your **taxable income**; a **tax credit** lowers your **tax bill** directly, dollar for dollar.\n\nA \\$1,000 deduction for someone whose top (marginal) rate is 25% saves about \\$250 of tax. A \\$1,000 credit saves the full \\$1,000.\n\nWith **progressive brackets**, each band of income is taxed at its own rate, so a deduction saves tax at the rate(s) of the income it removes from the top.\n\nThe examples here use the invented country of **Taxland**, not any real tax system.",
  gen(r, level) {
    if (level === 1) { const D = 100 * r.int(5, 60), m = r.pick([10, 12, 15, 22, 24, 25, 30]); return P(`A taxpayer's marginal rate is **${m}%**. A **${usd(D)}** deduction lowers taxable income by that amount. About how much tax does it save?`, cash((D * m) / 100), ["A deduction saves the deduction × the marginal rate.", `${usd(D)} × ${m / 100}`], [`${usd(D)} × ${m / 100} = ${usd((D * m) / 100)}.`], { D, m, ask: "dedSave" }); }
    if (level === 2) { const T = 100 * r.int(20, 120), C = 100 * r.int(2, 15); return P(`Before credits, a family owes **${usd(T)}** in tax. They qualify for a **${usd(C)}** tax credit. How much tax do they owe now?`, cash(T - C), ["A credit is subtracted straight from the tax.", `${usd(T)} − ${usd(C)}`], [`${usd(T)} − ${usd(C)} = ${usd(T - C)}.`], { T, C, ask: "credit" }); }
    if (level === 3) {
      const x = draw(() => ({ D: 100 * r.int(10, 60), m: r.pick([10, 12, 15, 22, 24, 30]), C: 50 * r.int(4, 30) }), (x) => Math.abs((x.D * x.m) / 100 - x.C) >= 20);
      const best = (x.D * x.m) / 100 > x.C ? 0 : 1, opts = [`the ${usd(x.D)} deduction`, `the ${usd(x.C)} credit`];
      return choiceP(`Your marginal tax rate is **${x.m}%**. You can claim **one** of these: a **${usd(x.D)} deduction** or a **${usd(x.C)} credit**. Which lowers your tax more?`, opts, best, ["A deduction saves deduction × marginal rate.", "A credit saves its full amount."], [`Deduction saves ${usd((x.D * x.m) / 100)}; credit saves ${usd(x.C)}.`, `**Answer:** ${opts[best]}`], { ...x, ask: "which" });
    }
    const I = 500 * r.int(30, 300), D = 500 * r.int(2, 30);
    if (level === 4) return P(`In Taxland (invented brackets in the table), a person earns **${usd(I)}** and has a **${usd(D)}** deduction. How much tax do they owe?`, cash(taxland(I - D)), ["Subtract the deduction to get taxable income.", "Tax each band at its own rate and add."], [`Taxable income: ${usd(I - D)}.`, `Tax: ${usd(taxland(I - D))}.`], { I, D, ask: "tax" }, { visual: TL_TABLE });
    return P(`In Taxland (invented brackets in the table), a person earns **${usd(I)}**. How much tax does a **${usd(D)}** deduction save them?`, cash(taxland(I) - taxland(I - D)), ["Find the tax with and without the deduction.", "The saving depends on which bands the removed income was in."], [`Without: tax on ${usd(I)} = ${usd(taxland(I))}.`, `With: tax on ${usd(I - D)} = ${usd(taxland(I - D))}.`, `Saved: ${usd(taxland(I) - taxland(I - D))}.`], { I, D, ask: "save" }, { visual: TL_TABLE });
  },
};

G["fl.dti"] = {
  lesson: "Lenders use the **debt-to-income ratio (DTI)** to judge how stretched a borrower is.\n\n**DTI = total monthly debt payments ÷ gross monthly income × 100%.** Debt payments include rent or mortgage, car loans, student loans and minimum card payments (not groceries or utilities).\n\nExample: \\$1,500 of payments on \\$5,000 a month is a 30% DTI. Many lenders prefer DTI at or below roughly 36%, though limits vary.\n\nA lower DTI means more breathing room in your budget, whatever a lender allows.",
  gen(r, level) {
    const debts = [["car loan", 10 * r.int(15, 60)], ["student loan", 10 * r.int(10, 50)], ["credit card minimum", 5 * r.int(5, 40)]];
    const k = level === 1 ? 2 : 3;
    const ds = debts.slice(0, k), tot = sum(ds.map((x) => x[1]));
    const inc = draw(() => 100 * r.int(30, 120), (i) => !isTie(((tot + (level === 5 ? 0 : 0)) / i) * 100, 1));
    const desc = ds.map(([n, v]) => `${n} ${usd(v)}`).join(", ");
    if (level === 4) {
      const lim = 36, room = r2((inc * lim) / 100 - tot);
      if (room <= 0) return P(`Monthly debt payments: ${desc}. Gross monthly income: **${usd(inc)}**. What is the DTI? Round to the nearest tenth of a percent.`, num(roundTo((tot / inc) * 100, 1), { unit: "%" }), ["Add the debt payments.", "Divide by income, × 100."], [`${usd(tot)} ÷ ${usd(inc)} × 100 ≈ ${fmt(roundTo((tot / inc) * 100, 1))}%.`], { debts: ds.map((x) => x[1]), inc, ask: "dti" }, { unit: "%" });
      return P(`Monthly debt payments: ${desc}. Gross monthly income: **${usd(inc)}**. A lender's limit is a DTI of **${lim}%**. What is the largest **new** monthly payment that keeps DTI at or below ${lim}%?`, cash(room), [`${lim}% of income is the most total debt allowed.`, "Subtract the current payments."], [`${lim}% × ${usd(inc)} = ${usd((inc * lim) / 100)}.`, `${usd((inc * lim) / 100)} − ${usd(tot)} = ${usd(room)}.`], { debts: ds.map((x) => x[1]), inc, lim, ask: "room" });
    }
    if (level === 5) {
      const rent = draw(() => 25 * r.int(30, 80), (h) => !isTie(((tot + h) / inc) * 100, 1));
      const v = roundTo(((tot + rent) / inc) * 100, 1);
      return P(`Monthly payments: rent **${usd(rent)}**, ${desc}. Gross monthly income: **${usd(inc)}**. What is the total DTI including housing? Round to the nearest tenth of a percent.`, num(v, { unit: "%" }), ["Include the rent with the debt payments.", "Divide by gross monthly income, × 100."], [`Total: ${usd(tot + rent)}.`, `${usd(tot + rent)} ÷ ${usd(inc)} × 100 ≈ ${fmt(v)}%.`], { debts: [...ds.map((x) => x[1]), rent], inc, ask: "dti" }, { unit: "%" });
    }
    const yearly = level === 3;
    const v = roundTo((tot / inc) * 100, 1);
    return P(`Monthly debt payments: ${desc}. Gross ${yearly ? "yearly" : "monthly"} income: **${usd(yearly ? inc * 12 : inc)}**. What is the debt-to-income ratio? Round to the nearest tenth of a percent.`, num(v, { unit: "%" }),
      [yearly ? "First divide yearly income by 12." : "Add the debt payments.", "DTI = debts ÷ income × 100."], [...(yearly ? [`Monthly income: ${usd(inc * 12)} ÷ 12 = ${usd(inc)}.`] : []), `Debts: ${usd(tot)}.`, `${usd(tot)} ÷ ${usd(inc)} × 100 ≈ ${fmt(v)}%.`], { debts: ds.map((x) => x[1]), inc, ask: "dti" }, { unit: "%" });
  },
};

const CITIES = ["Riverton", "Lakeview", "Maple City", "Port Ellis", "Cedar Falls", "Northgate", "Sunvale"];
G["fl.col"] = {
  lesson: "The same salary buys different amounts in different places. A **cost-of-living index** compares prices: if a national average city is 100, a city at 130 costs about 30% more.\n\n**Equivalent salary = salary × (new city's index ÷ old city's index).** \\$50,000 in a city at 100 is like \\$65,000 in a city at 130.\n\nTo compare two offers, convert both to the **same city's prices**. A bigger paycheck in an expensive city can buy less than a smaller one somewhere cheaper. (These cities and indexes are invented.)",
  gen(r, level) {
    const [cA, cB] = r.sample(CITIES, 2);
    const d = draw(() => ({ S: 1000 * r.int(35, 120), a: level === 1 ? 100 : r.int(80, 180), b: r.int(80, 180) }), (d) => d.a !== d.b && !isTie((d.S * d.b) / d.a, 0) && !isTie(((d.b - d.a) / d.a) * 100, 1));
    d.S2 = draw(() => 1000 * Math.round((((d.S * d.b) / d.a) * r.float(0.85, 1.15)) / 1000), (x) => x > 0 && Math.abs(d.S / d.a - x / d.b) * 100 > 1 && !isTie((x * d.a) / d.b, 0));
    const eq = roundTo((d.S * d.b) / d.a, 0);
    const info = `Cost-of-living index: **${cA} ${d.a}**, **${cB} ${d.b}**.`;
    if (level <= 2) return P(`${info} You earn **${usd(d.S)}** in ${cA}. What salary in ${cB} would give the same buying power? Round to the nearest dollar.`, cash(eq), ["Multiply by new index ÷ old index.", `${usd(d.S)} × ${d.b} ÷ ${d.a}`], [`${usd(d.S)} × ${d.b} ÷ ${d.a} ≈ ${usd(eq)}.`], { ...d, ask: "eq" });
    if (level === 3) {
      const vA = d.S / d.a, vB = d.S2 / d.b, best = vA > vB ? 0 : 1, opts = [`${usd(d.S)} in ${cA}`, `${usd(d.S2)} in ${cB}`];
      return choiceP(`${info} Which offer gives more buying power: **${usd(d.S)} in ${cA}** or **${usd(d.S2)} in ${cB}**?`, opts, best, ["Divide each salary by its city's index.", "The bigger result buys more."], [`${cA}: ${usd(d.S)} ÷ ${d.a} ≈ ${fmt(vA, 1)}; ${cB}: ${usd(d.S2)} ÷ ${d.b} ≈ ${fmt(vB, 1)}.`, `**Answer:** ${opts[best]}`], { ...d, ask: "which" });
    }
    if (level === 4) { const v = roundTo((Math.abs(d.b - d.a) / d.a) * 100, 1); return P(`${info} By what percent is ${cB} ${d.b > d.a ? "more" : "less"} expensive than ${cA}? Round to the nearest tenth of a percent.`, num(v, { unit: "%" }), ["Percent difference = (B − A) ÷ A × 100.", `Use ${cA} as the base.`], [`(${d.b} − ${d.a}) ÷ ${d.a} × 100 ≈ ${d.b > d.a ? "" : "−"}${fmt(v)}%.`], { ...d, ask: "pct" }, { unit: "%" }); }
    const conv = roundTo((d.S2 * d.a) / d.b, 0);
    return P(`${info} Offer 1: **${usd(d.S)} in ${cA}**. Offer 2: **${usd(d.S2)} in ${cB}**. Convert Offer 2 to ${cA} prices (round to the nearest dollar). How far apart are the offers in ${cA} dollars?`, cash(Math.abs(d.S - conv)),
      [`Offer 2 in ${cA} terms = ${usd(d.S2)} × ${d.a} ÷ ${d.b}.`, "Subtract the smaller from the larger."], [`Offer 2 ≈ ${usd(conv)} in ${cA} prices.`, `Difference: ${usd(Math.abs(d.S - conv))}.`], { ...d, ask: "diff" });
  },
};

G["fl.avalanche"] = {
  lesson: "With several debts, pay the minimum on all of them and put every extra dollar toward **one target debt** at a time.\n\nThe **avalanche** method targets the debt with the **highest interest rate** first. It saves the most interest.\n\nThe **snowball** method targets the **smallest balance** first. Quick wins can keep people motivated, even though it usually costs a bit more interest.\n\nExample: card A \\$2,400 at 24%, card B \\$600 at 18%, car loan \\$7,000 at 6%. Avalanche order: A, B, car. Snowball order: B, A, car.",
  gen(r, level) {
    const n = L(level, [3, 3, 4, 5, 5]);
    const method = level <= 2 ? "avalanche" : level <= 4 ? "snowball" : r.pick(["avalanche", "snowball"]);
    const names = r.sample(["Store card", "Visa card", "Car loan", "Student loan", "Medical bill", "Personal loan", "Furniture loan"], n);
    const aprs = r.sample([3, 4.5, 6, 7.5, 9, 11, 13, 15, 18, 21, 24, 27], n);
    const bals = r.sample(Array.from({ length: 60 }, (_, i) => 250 * (i + 2)), n);
    const debts = names.map((nm, i) => ({ nm, apr: aprs[i], bal: bals[i] }));
    const labels = debts.map((x) => `${x.nm}: ${usd(x.bal)} at ${fmt(x.apr)}%`);
    const sorted = debts.map((_, i) => i).sort((a, b) => (method === "avalanche" ? debts[b].apr - debts[a].apr : debts[a].bal - debts[b].bal));
    return {
      q: `Using the **${method}** method, put these debts in the order you would pay them off (first target first).`, a: { kind: "order", order: sorted }, choices: labels, keypad: "choice",
      hints: [method === "avalanche" ? "Avalanche: highest interest rate first." : "Snowball: smallest balance first.", method === "avalanche" ? "Ignore the balances; compare the percents." : "Ignore the rates; compare the balances."],
      steps: [method === "avalanche" ? "Order by interest rate, highest to lowest." : "Order by balance, smallest to largest.", ...sorted.map((i, k) => `${k + 1}. ${labels[i]}`)],
      data: { debts, method },
    };
  },
};

/* ============================================================ COLLEGE: NPV, continuous compounding, sinking funds, bond prices */
G["fl.npv"] = {
  lesson: "Money today is worth more than the same amount later, because today's money can earn interest. This is the **time value of money**.\n\n**Present value**: PV = FV ÷ (1 + r)ⁿ. \\$1,100 a year from now at 10% is worth \\$1,000 today.\n\n**Net present value** adds the present values of all cash flows, with money paid out counted as negative: NPV = −C₀ + C₁/(1 + r) + C₂/(1 + r)² + …\n\nIf NPV > 0 at your required rate, a project earns more than that rate; if NPV < 0, it earns less. Businesses use this to compare investments; it is a calculation, not a guarantee of future results.",
  gen(r, level) {
    const rate = r.pick([3, 4, 5, 6, 8, 10, 12]);
    const disc = (cf) => cf.reduce((s, c, t) => s + c / (1 + rate / 100) ** t, 0);
    if (level <= 2) {
      const x = draw(() => ({ F: 100 * r.int(5, 200), n: level === 1 ? 1 : r.int(2, 10) }), (x) => !isTie(x.F / (1 + rate / 100) ** x.n));
      const v = x.F / (1 + rate / 100) ** x.n;
      return P(`What is the present value of **${usd(x.F)}** received in **${x.n} year${x.n > 1 ? "s" : ""}**, at a **${rate}%** annual discount rate? Round to the nearest cent.`, cash(v), ["PV = FV ÷ (1 + r)ⁿ.", `${usd(x.F)} ÷ ${fmt(1 + rate / 100)}^${x.n}`], [`${usd(x.F)} ÷ ${fmt(1 + rate / 100)}^${x.n} = ${usd(v)}.`], { cf: [0, ...Array(x.n - 1).fill(0), x.F], rate, ask: "npv" });
    }
    const n = L(level, [0, 0, 1, r.int(2, 3), r.int(2, 4)]);
    const cf = draw(() => { const C0 = 500 * r.int(4, 40); return [-C0, ...Array.from({ length: n }, () => 50 * r.int(Math.ceil((C0 / n) * 0.016), Math.ceil((C0 / n) * 0.026)))]; }, (cf) => !isTie(disc(cf)) && Math.abs(disc(cf)) >= 1);
    const v = disc(cf);
    const desc = `Pay **${usd(-cf[0])}** now, then receive ${cf.slice(1).map((c, t) => `**${usd(c)}** at the end of year ${t + 1}`).join(", ")}. Discount rate: **${rate}%** a year.`;
    const work = [`NPV = −${usd(-cf[0])} ${cf.slice(1).map((c, t) => `+ ${usd(c)} ÷ ${fmt(1 + rate / 100)}^${t + 1}`).join(" ")}`, `NPV ≈ ${v < 0 ? "−" : ""}${usd(Math.abs(v))}.`];
    if (level === 5) {
      const ok = v > 0, opts = ["Accept: NPV is positive", "Reject: NPV is negative"];
      return choiceP(`${desc} Based on net present value, should the project be accepted?`, opts, ok ? 0 : 1, ["Discount every future cash flow to today.", "Add them to the (negative) cost and look at the sign."], [...work, `**Answer:** ${opts[ok ? 0 : 1]}`], { cf, rate, ask: "decide" });
    }
    if (v < 0) return P(`${desc} What is the net present value? Round to the nearest cent. (It is negative; give its size.)`, cash(-v), ["NPV = −cost + Σ Cₜ ÷ (1 + r)ᵗ.", "Discount each cash flow separately."], work, { cf, rate, ask: "npvNeg" });
    return P(`${desc} What is the net present value? Round to the nearest cent.`, cash(v), ["NPV = −cost + Σ Cₜ ÷ (1 + r)ᵗ.", "Discount each cash flow separately."], work, { cf, rate, ask: "npv" });
  },
};

G["fl.continuous"] = {
  lesson: "Compounding more often makes money grow a little faster. In the limit of compounding every instant, we get **continuous compounding**: **A = P·e^(rt)**, where e ≈ 2.71828.\n\n\\$1,000 at 5% for 10 years: yearly compounding gives \\$1,628.89; continuous gives 1,000·e^(0.5) ≈ \\$1,648.72.\n\nThe doubling time with continuous compounding is exactly **ln 2 ÷ r** ≈ 0.693 ÷ r, which is where quick rules like the Rule of 72 (or 69.3) come from.",
  gen(r, level) {
    const x = draw(() => ({ P: 500 * r.int(1, 40), rate: r.pick([2, 3, 4, 4.5, 5, 6, 7, 8]), t: r.int(2, 30), T: r.int(6, 25) }), (x) => {
      const A = x.P * Math.exp((x.rate / 100) * x.t); return !isTie(A) && !isTie(A - x.P) && !isTie(x.P * (1 + x.rate / 100) ** x.t) && !isTie(Math.log(2) / (x.rate / 100), 2) && !isTie((Math.log(2) / x.T) * 100, 2);
    });
    const A = x.P * Math.exp((x.rate / 100) * x.t), Ay = x.P * (1 + x.rate / 100) ** x.t;
    const intro = `**${usd(x.P)}** is invested at **${fmt(x.rate)}%** a year, compounded continuously, for **${x.t} years**.`;
    if (level === 1) return P(`${intro} What is it worth at the end? Round to the nearest cent.`, cash(A), ["A = P·e^(rt).", `r = ${x.rate / 100}, t = ${x.t}`], [`${usd(x.P)} × e^(${fmt((x.rate / 100) * x.t, 4)}) = ${usd(A)}.`], { ...x, ask: "A" });
    if (level === 2) return P(`${intro} How much interest does it earn? Round to the nearest cent.`, cash(A - x.P), ["Find A = P·e^(rt).", "Interest = A − P."], [`A = ${usd(A)}.`, `Interest: ${usd(A - x.P)}.`], { ...x, ask: "I" });
    if (level === 3) return P(`${intro} How much more is that than with **yearly** compounding at the same rate? Round each value to the nearest cent first.`, cash(r2(A) - r2(Ay)), ["Continuous: P·e^(rt). Yearly: P(1 + r)ᵗ.", "Subtract."], [`Continuous: ${usd(A)}. Yearly: ${usd(Ay)}.`, `Difference: ${usd(r2(A) - r2(Ay))}.`], { ...x, ask: "diff" });
    if (level === 4) { const v = roundTo(Math.log(2) / (x.rate / 100), 2); return P(`At **${fmt(x.rate)}%** compounded continuously, how many years does it take money to double? Round to the nearest hundredth.`, num(v, { unit: "years" }), ["Solve e^(rt) = 2.", "t = ln 2 ÷ r."], [`t = ${fmt(Math.log(2), 4)} ÷ ${x.rate / 100} ≈ ${fmt(v)} years.`], { ...x, ask: "double" }, { unit: "years" }); }
    const v = roundTo((Math.log(2) / x.T) * 100, 2);
    return P(`What continuously compounded annual rate doubles money in **${x.T} years**? Give a percent rounded to the nearest hundredth.`, num(v, { unit: "%" }), ["Solve e^(r·T) = 2 for r.", "r = ln 2 ÷ T."], [`r = ${fmt(Math.log(2), 4)} ÷ ${x.T} ≈ ${fmt(v / 100, 6)} = ${fmt(v)}%.`], { ...x, ask: "rate" }, { unit: "%" });
  },
};

G["fl.sinking"] = {
  lesson: "A **sinking fund** is a plan to save toward a known future cost (a car, tuition, replacing a roof) with equal regular deposits.\n\nIt is the annuity formula solved for the deposit: **D = FV × i ÷ ((1 + i)ⁿ − 1)**, with i the rate per period and n the number of deposits (made at the end of each period).\n\nExample: to have \\$10,000 in 4 years with yearly deposits at 5%: D = 10,000 × 0.05 ÷ (1.05⁴ − 1) ≈ \\$2,320.12 a year. If you already have some money saved, first subtract what that lump sum will grow to on its own.",
  gen(r, level) {
    const yearly = level <= 2;
    const x = draw(() => ({ FV: 500 * r.int(10, 120), rate: r.pick([2, 3, 4, 5, 6]), n: yearly ? (level === 1 ? r.int(3, 5) : r.int(5, 10)) : level === 3 ? 12 * r.int(1, 3) : 12 * r.int(4, 10), L0: level === 5 ? 500 * r.int(1, 8) : 0 }), (x) => {
      const i = x.rate / (yearly ? 100 : 1200), need = x.FV - x.L0 * (1 + i) ** x.n; return need > 0 && !isTie((need * i) / ((1 + i) ** x.n - 1));
    });
    const i = x.rate / (yearly ? 100 : 1200), grown = x.L0 * (1 + i) ** x.n, need = x.FV - grown, D = (need * i) / ((1 + i) ** x.n - 1);
    const per = yearly ? "year" : "month";
    return P(`You want **${usd(x.FV)}** in **${yearly ? x.n + " years" : x.n / 12 + " year" + (x.n > 12 ? "s" : "")}**.${x.L0 ? ` You already have **${usd(x.L0)}** in the account.` : ""} The account earns **${x.rate}%** a year${yearly ? ", compounded yearly" : ", compounded monthly"}. What deposit at the end of each ${per} reaches the goal? Round to the nearest cent.`, cash(D),
      [x.L0 ? `First find what ${usd(x.L0)} grows to; the deposits must cover the rest.` : "D = FV × i ÷ ((1 + i)ⁿ − 1).", `i = ${fmt(i, 6)}, n = ${x.n}.`],
      [...(x.L0 ? [`${usd(x.L0)} grows to ${usd(grown)}; still needed ${usd(need)}.`] : []), `D = ${usd(need)} × ${fmt(i, 6)} ÷ ((1 + ${fmt(i, 6)})^${x.n} − 1) ≈ ${usd(D)}.`], { ...x, yearly, ask: "D" });
  },
};

G["fl.bond"] = {
  lesson: "A **bond** is a loan to a company or government. It pays a fixed **coupon** each year (coupon rate × face value) and returns the **face value** (often \\$1,000) at maturity.\n\nA bond's **price** is the present value of those payments at the market's required yield: Price = Σ C ÷ (1 + y)ᵗ + F ÷ (1 + y)ⁿ.\n\nIf the coupon rate is **above** the market yield, the bond sells at a **premium** (above face). **Below** the yield: a **discount**. Equal: at **par**. So when market rates rise, existing bond prices fall.\n\nThe **current yield** = annual coupon ÷ price.",
  gen(r, level) {
    const F = 1000, x = draw(() => ({ c: r.pick([2, 3, 4, 5, 6, 7]), y: r.pick([2, 3, 4, 5, 6, 7, 8]), n: level <= 3 ? r.int(2, 3) : r.int(5, 10), price: 10 * r.int(85, 115) }), (x) => {
      let p_ = 0; for (let t = 1; t <= x.n; t++) p_ += (F * x.c) / 100 / (1 + x.y / 100) ** t; p_ += F / (1 + x.y / 100) ** x.n; return !isTie(p_) && (level !== 5 || x.c !== x.y || r.chance(0.2)) && !isTie(((F * x.c) / 100 / x.price) * 100, 2);
    });
    const C = (F * x.c) / 100;
    let price = 0; for (let t = 1; t <= x.n; t++) price += C / (1 + x.y / 100) ** t; price += F / (1 + x.y / 100) ** x.n;
    if (level === 1) return P(`A **${usd(F)}** face-value bond has a **${x.c}%** coupon rate, paid yearly. How much does it pay in coupons each year?`, cash(C), ["Coupon = coupon rate × face value.", `${x.c}% × ${usd(F)}`], [`${x.c / 100} × ${usd(F)} = ${usd(C)}.`], { ...x, F, ask: "C" });
    if (level === 2) { const v = roundTo((C / x.price) * 100, 2); return P(`A **${usd(F)}** bond with a **${x.c}%** yearly coupon is trading at **${usd(x.price)}**. What is its current yield? Round to the nearest hundredth of a percent.`, num(v, { unit: "%" }), ["Current yield = annual coupon ÷ price.", `Coupon = ${usd(C)}.`], [`${usd(C)} ÷ ${usd(x.price)} × 100 ≈ ${fmt(v)}%.`], { ...x, F, ask: "cy" }, { unit: "%" }); }
    const desc = `A **${usd(F)}** bond pays a **${x.c}%** coupon once a year and matures in **${x.n} years**. The market yield for similar bonds is **${x.y}%**.`;
    if (level === 5) {
      const lab = x.c > x.y ? 0 : x.c < x.y ? 1 : 2, opts = ["At a premium (above face value)", "At a discount (below face value)", "At par (face value)"];
      return choiceP(`${desc} Will it trade at a premium, a discount, or par?`, opts, lab, ["Compare the coupon rate with the market yield.", "A higher coupon than the market pays makes the bond more valuable."], [`Coupon ${x.c}% vs yield ${x.y}%. Price ≈ ${usd(price)}.`, `**Answer:** ${opts[lab]}`], { ...x, F, ask: "type" });
    }
    return P(`${desc} What is the bond's price? Round to the nearest cent.`, cash(price), ["Discount each coupon and the face value at the market yield.", "Price = Σ C ÷ (1 + y)ᵗ + F ÷ (1 + y)ⁿ."], [`Coupon C = ${usd(C)}, y = ${x.y / 100}.`, `Price ≈ ${usd(price)}.`], { ...x, F, ask: "price" });
  },
};

/* ============================================================ SKILLS */
const S = (id, name, grade, category, topic, gen, params = {}, extra = {}) => ({ id, name, grade, category, topic, gen, params, ...extra });
const B = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "fl.mc2", { bank }, extra);
const C = (id, name, grade, category, topic, set, extra) => S(id, name, grade, category, topic, "fl.classify2", { set }, extra);
const O = (id, name, grade, category, topic, bank, extra) => S(id, name, grade, category, topic, "fl.order2", { bank }, extra);
const V = (id, grade, from, to) => S(id, "Money & life skills vocabulary", grade, "basics", "Vocabulary", "fl.vocab", { from, to }, { keywords: ["vocabulary", "words", "glossary"] });

export const SKILLS = [
  /* ---- Pre-K ---- */
  V("fl-pk-vocab", "prek", "prek", "prek"),
  S("fl-pk-costs-more", "Which costs more?", "prek", "basics", "Prices", "fl.priceMore", { band: "prek" }, { keywords: ["price", "more", "less"] }),
  S("fl-pk-pennies-buy", "Pennies to buy stickers", "prek", "basics", "Coins", "fl.buyCount", {}, { keywords: ["penny", "buy", "count"] }),
  C("fl-pk-money-or-not", "Money or not money?", "prek", "basics", "Money basics", "money_or_not", { keywords: ["coins", "bills", "money"] }),
  B("fl-pk-sharing", "Sharing and giving", "prek", "saving", "Sharing", "sharing_young", { keywords: ["share", "give", "kind"] }),
  B("fl-pk-at-the-store", "At the store", "prek", "consumer", "Shopping", "store_young", { keywords: ["shop", "cashier", "price tag"] }),
  B("fl-pk-care-things", "Taking care of our things", "prek", "consumer", "Life skills", "care_young", { keywords: ["tidy", "toys", "take care"] }),
  B("fl-pk-home-safety", "Staying safe at home", "prek", "protect", "Safety", "safety_young", { keywords: ["safe", "hot", "grown-up"] }),
  O("fl-pk-routine", "Steps in a daily routine", "prek", "consumer", "Life skills", "routine", { keywords: ["routine", "wash hands", "bedtime"] }),

  /* ---- Kindergarten ---- */
  V("fl-k-vocab", "k", "prek", "k"),
  S("fl-k-cents-compare", "Which price is more? (cents)", "k", "basics", "Prices", "fl.priceMore", { band: "k" }, { keywords: ["cents", "compare"] }),
  S("fl-k-add-prices", "Add two prices", "k", "basics", "Shopping", "fl.addPrices", { band: "k" }, { keywords: ["add", "cents", "total"] }),
  S("fl-k-enough-money", "Do I have enough money?", "k", "consumer", "Shopping", "fl.enough", { band: "k" }, { keywords: ["enough", "coins"] }),
  S("fl-k-clock-hours", "How long does it last? (hours)", "k", "consumer", "Time & schedules", "fl.schedule", { band: "k" }, { keywords: ["o'clock", "hour", "schedule"] }),
  C("fl-k-goods-services", "Goods and services", "k", "earning", "Goods & services", "goods_services", { keywords: ["goods", "services"] }),
  B("fl-k-kitchen-safety", "Helping safely at home", "k", "protect", "Safety", "home_safety", { keywords: ["kitchen", "safety", "helping"] }),
  O("fl-k-shopping-steps", "Steps for buying something", "k", "consumer", "Shopping", "shop_steps", { keywords: ["shopping", "pay"] }),

  /* ---- Grade 1 ---- */
  V("fl-1-vocab", "1", "k", "1"),
  S("fl-1-add-prices", "Add prices up to 99¢", "1", "basics", "Shopping", "fl.addPrices", { band: "1" }, { keywords: ["add", "cents"] }),
  S("fl-1-enough-money", "Enough money? How much more?", "1", "consumer", "Shopping", "fl.enough", { band: "1" }, { keywords: ["enough", "left over", "more"] }),
  S("fl-1-coin-trades", "Equal coin trades", "1", "basics", "Coins", "fl.coinsEq", {}, { keywords: ["nickels", "dimes", "quarters", "dollar"] }),
  S("fl-1-schedules", "Schedules: hours and half hours", "1", "consumer", "Time & schedules", "fl.schedule", { band: "1" }, { keywords: ["half hour", "schedule"] }),
  C("fl-1-spend-save-share", "Spend, save, share or earn?", "1", "saving", "Using money", "uses", { keywords: ["spend", "save", "share", "earn"] }),
  B("fl-1-producers", "Producers and consumers", "1", "earning", "Goods & services", "producers", { keywords: ["producer", "consumer"] }),
  B("fl-1-barter", "Trading and barter", "1", "basics", "Money basics", "barter", { keywords: ["trade", "barter"] }),

  /* ---- Grade 2 ---- */
  V("fl-2-vocab", "2", "1", "2"),
  S("fl-2-fewest-coins", "Fewest coins", "2", "basics", "Counting money", "fl.fewest", {}, { keywords: ["fewest coins", "quarters"] }),
  S("fl-2-price-difference", "How much more does it cost?", "2", "consumer", "Shopping", "fl.priceDiff", {}, { keywords: ["difference", "subtract"] }),
  S("fl-2-share-cost", "Sharing a cost equally", "2", "consumer", "Shopping", "fl.shareSplit", {}, { keywords: ["split", "share", "divide"] }),
  S("fl-2-schedules", "Schedules: start and end times", "2", "consumer", "Time & schedules", "fl.schedule", { band: "2" }, { keywords: ["elapsed time", "schedule"] }),
  B("fl-2-public-services", "What communities pay for", "2", "protect", "Taxes", "public_services", { keywords: ["taxes", "library", "park"] }),
  B("fl-2-ads", "Ads and commercials", "2", "consumer", "Advertising", "ads_young", { keywords: ["ads", "commercials"] }),
  O("fl-2-goal-steps", "Steps to reach a savings goal", "2", "saving", "Saving goals", "goal_steps", { keywords: ["goal", "save"] }),

  /* ---- Grade 3 ---- */
  V("fl-3-vocab", "3", "2", "3"),
  S("fl-3-change-pieces", "Giving change with fewest bills and coins", "3", "consumer", "Paying & change", "fl.fewest", { mode: "change" }, { keywords: ["change", "fewest"] }),
  S("fl-3-buy-several", "Buying several items", "3", "consumer", "Shopping", "fl.multiBuy", {}, { keywords: ["multiply", "afford"] }),
  S("fl-3-savings-chart", "Reading a savings chart", "3", "saving", "Saving goals", "fl.savingsTable", {}, { keywords: ["table", "average", "savings"] }),
  S("fl-3-bus-timetable", "Reading a bus timetable", "3", "consumer", "Time & schedules", "fl.timetable", { band: "3" }, { keywords: ["timetable", "bus", "schedule"] }),
  S("fl-3-lemonade-profit", "Lemonade stand profit", "3", "earning", "Small business", "fl.profit", {}, { keywords: ["revenue", "profit", "costs"] }),
  B("fl-3-ways-to-pay", "Ways to pay", "3", "banking", "Payments", "ways_to_pay", { keywords: ["cash", "card", "check"] }),
  B("fl-3-scarcity", "Scarcity and choices", "3", "consumer", "Spending choices", "scarcity", { keywords: ["scarcity", "resources"] }),

  /* ---- Grade 4 ---- */
  V("fl-4-vocab", "4", "3", "4"),
  S("fl-4-estimate-total", "Estimating a shopping total", "4", "consumer", "Smart shopping", "fl.estimate", {}, { keywords: ["estimate", "round"] }),
  S("fl-4-scale-recipe", "Doubling and halving recipes", "4", "consumer", "Cooking", "fl.recipe", { band: "4" }, { keywords: ["recipe", "double", "half"] }),
  S("fl-4-timetable", "Planning with timetables", "4", "consumer", "Time & schedules", "fl.timetable", { band: "4" }, { keywords: ["timetable", "next bus", "latest"] }),
  S("fl-4-coupons", "Coupons and BOGO deals", "4", "consumer", "Smart shopping", "fl.coupon", {}, { keywords: ["coupon", "BOGO"] }),
  B("fl-4-kid-business", "Running a small business", "4", "earning", "Small business", "entrepreneur_young", { keywords: ["business", "profit", "customers"] }),
  B("fl-4-map-reading", "Reading a map", "4", "consumer", "Life skills", "map_reading", { keywords: ["map", "compass rose", "legend"] }),
  C("fl-4-income-expense", "Income or expense?", "4", "saving", "Budgets", "income_expense", { keywords: ["income", "expense"] }),

  /* ---- Grade 5 ---- */
  V("fl-5-vocab", "5", "4", "5"),
  S("fl-5-scale-recipe", "Scaling recipes for any number of servings", "5", "consumer", "Cooking", "fl.recipe", { band: "5" }, { keywords: ["scale factor", "servings"] }),
  S("fl-5-save-percent", "Saving a percent of earnings", "5", "saving", "Saving", "fl.percentSave", {}, { keywords: ["percent", "save"] }),
  S("fl-5-utility-bill", "Electric and water bills", "5", "consumer", "Household bills", "fl.utility", { band: "5" }, { keywords: ["kWh", "utility bill"] }),
  S("fl-5-trip-budget", "Planning a trip budget", "5", "saving", "Budgets", "fl.trip", { band: "5" }, { keywords: ["trip", "budget", "travel"] }),
  B("fl-5-bank-products", "Checking, savings and CDs", "5", "banking", "Bank accounts", "bank_products", { keywords: ["checking", "savings", "CD"] }),
  B("fl-5-smart-shopping", "Smart shopping habits", "5", "consumer", "Smart shopping", "smart_shopping", { keywords: ["compare", "reviews", "impulse"] }),
  B("fl-5-household", "Household maintenance", "5", "consumer", "Life skills", "household", { keywords: ["smoke alarm", "laundry", "maintenance"] }),
  O("fl-5-open-account", "Steps to open a bank account", "5", "banking", "Bank accounts", "open_account", { keywords: ["open account", "ID"] }),

  /* ---- Grade 6 ---- */
  V("fl-6-vocab", "6", "5", "6"),
  S("fl-6-unit-conversion-buy", "Better buy with different units", "6", "consumer", "Smart shopping", "fl.unitConv", {}, { keywords: ["ounces", "pounds", "unit price"] }),
  S("fl-6-commission", "Commission and base pay", "6", "earning", "Income", "fl.commission", {}, { keywords: ["commission", "sales"] }),
  S("fl-6-road-trip", "Road trip fuel and budget", "6", "saving", "Budgets", "fl.trip", { band: "6" }, { keywords: ["mpg", "gallons", "trip"] }),
  S("fl-6-meter-readings", "Meter readings and utility bills", "6", "consumer", "Household bills", "fl.utility", { band: "6" }, { keywords: ["meter", "kWh", "water"] }),
  S("fl-6-phone-plans", "Comparing phone plans", "6", "consumer", "Smart shopping", "fl.planCompare", {}, { keywords: ["phone plan", "GB"] }),
  B("fl-6-saving-strategies", "Saving strategies", "6", "saving", "Saving", "saving_strategies", { keywords: ["pay yourself first", "emergency fund"] }),
  B("fl-6-marketing", "Marketing and persuasion", "6", "consumer", "Advertising", "marketing", { keywords: ["marketing", "influencer", "limited time"] }),
  O("fl-6-comparison-steps", "Steps for comparison shopping", "6", "consumer", "Smart shopping", "compare_steps", { keywords: ["compare", "research"] }),

  /* ---- Grade 7 ---- */
  V("fl-7-vocab", "7", "6", "7"),
  S("fl-7-markup", "Markup and retail price", "7", "earning", "Business math", "fl.markup", {}, { keywords: ["markup", "retail"] }),
  S("fl-7-save-by-deadline", "Saving by a deadline", "7", "saving", "Saving goals", "fl.saveMonthly", {}, { keywords: ["monthly saving", "goal"] }),
  S("fl-7-tiered-rates", "Tiered utility rates", "7", "consumer", "Household bills", "fl.utility", { band: "7" }, { keywords: ["tiered rates", "kWh"] }),
  S("fl-7-break-even-plans", "Break-even point for plans", "7", "consumer", "Smart shopping", "fl.planCompare", { band: "7" }, { keywords: ["break-even", "membership"] }),
  B("fl-7-digital-money", "Digital payments and online safety", "7", "banking", "Payments", "digital_money", { keywords: ["mobile pay", "scam", "P2P"] }),
  B("fl-7-career-planning", "Planning a career", "7", "earning", "Careers", "career_planning", { keywords: ["career", "résumé", "training"] }),
  O("fl-7-budget-steps", "Steps to make a budget", "7", "saving", "Budgets", "budget_steps", { keywords: ["budget", "plan"] }),
  C("fl-7-needs-wants-savings", "Needs, wants and savings", "7", "saving", "Budgets", "nws", { keywords: ["50/30/20", "needs", "wants"] }),

  /* ---- Grade 8 ---- */
  V("fl-8-vocab", "8", "7", "8"),
  S("fl-8-break-even", "Break-even for a small business", "8", "earning", "Small business", "fl.breakEven", {}, { keywords: ["break-even", "fixed costs", "margin"] }),
  S("fl-8-car-costs", "The yearly cost of a car", "8", "consumer", "Transportation", "fl.carCost", {}, { keywords: ["car", "insurance", "fuel"] }),
  S("fl-8-hourly-salary", "Hourly wage vs yearly salary", "8", "earning", "Income", "fl.annualize", {}, { keywords: ["salary", "hourly", "2080"] }),
  S("fl-8-recipe-cost", "Cost per serving", "8", "consumer", "Cooking", "fl.recipeCost", {}, { keywords: ["cost per serving", "groceries"] }),
  B("fl-8-renting", "Renting basics", "8", "consumer", "Housing", "renting", { keywords: ["lease", "security deposit"] }),
  B("fl-8-entrepreneurship", "Starting a business", "8", "earning", "Small business", "entrepreneurship", { keywords: ["business plan", "startup costs"] }),
  B("fl-8-contracts", "Contracts and fine print", "8", "consumer", "Consumer rights", "contracts", { keywords: ["subscription", "auto-renew", "warranty"] }),
  O("fl-8-job-steps", "Steps to apply for a job", "8", "earning", "Careers", "job_steps", { keywords: ["job application", "interview"] }),

  /* ---- Grade 9 ---- */
  V("fl-9-vocab", "9", "8", "9"),
  S("fl-9-depreciation", "Depreciation", "9", "consumer", "Transportation", "fl.depreciation", {}, { keywords: ["depreciation", "straight-line"] }),
  S("fl-9-pretax", "Pre-tax deductions and taxable pay", "9", "earning", "Paychecks", "fl.pretax", {}, { keywords: ["pre-tax", "taxable pay"] }),
  S("fl-9-emergency-fund", "Building an emergency fund", "9", "saving", "Saving", "fl.emergency", {}, { keywords: ["emergency fund", "months of expenses"] }),
  S("fl-9-total-comp", "Comparing job offers: total compensation", "9", "earning", "Careers", "fl.totalComp", {}, { keywords: ["benefits", "employer match"] }),
  B("fl-9-investing-concepts", "Investing concepts", "9", "investing", "Investing basics", "investing_concepts", { keywords: ["diversification", "index fund", "liquidity"] }),
  B("fl-9-credit-reports", "Credit reports", "9", "credit", "Credit scores", "credit_reports", { keywords: ["credit report", "bureau", "dispute"] }),
  O("fl-9-rent-steps", "Steps to rent an apartment", "9", "consumer", "Housing", "rent_steps", { keywords: ["apartment", "lease"] }),
  C("fl-9-liquidity", "Liquid and illiquid assets", "9", "investing", "Investing basics", "liquidity", { keywords: ["liquidity", "assets"] }),

  /* ---- Grade 10 ---- */
  V("fl-10-vocab", "10", "9", "10"),
  S("fl-10-card-payoff", "Paying off a credit card", "10", "credit", "Credit cards", "fl.minPay", {}, { keywords: ["payoff", "credit card", "interest"] }),
  S("fl-10-ownership", "Total cost of owning a car", "10", "consumer", "Transportation", "fl.ownership", {}, { keywords: ["cost of ownership", "resale"] }),
  S("fl-10-reverse-percent", "Original price from a sale or tax", "10", "consumer", "Smart shopping", "fl.reversePct", {}, { keywords: ["original price", "percent change"] }),
  S("fl-10-pay-frequency", "Paychecks: weekly, biweekly, semimonthly", "10", "earning", "Paychecks", "fl.payFreq", {}, { keywords: ["biweekly", "semimonthly"] }),
  B("fl-10-insurance-types", "Types of insurance", "10", "protect", "Insurance", "insurance_types", { keywords: ["liability", "collision", "renters"] }),
  B("fl-10-consumer-rights", "Consumer rights and protection", "10", "consumer", "Consumer rights", "consumer_rights", { keywords: ["refund", "warranty", "recall"] }),
  O("fl-10-lost-card", "What to do about a lost card", "10", "protect", "Fraud", "card_lost", { keywords: ["lost card", "stolen"] }),
  C("fl-10-secured-unsecured", "Secured and unsecured debt", "10", "credit", "Loans", "loans", { keywords: ["collateral", "secured"] }),

  /* ---- Grade 11 ---- */
  V("fl-11-vocab", "11", "10", "11"),
  S("fl-11-savings-plan", "Growth of regular savings (annuities)", "11", "saving", "Interest", "fl.annuityFV", {}, { keywords: ["annuity", "future value"] }),
  S("fl-11-rebate-vs-rate", "0% financing or a cash rebate?", "11", "credit", "Loans", "fl.rebate", {}, { keywords: ["rebate", "financing", "car loan"] }),
  S("fl-11-refinance", "Refinancing break-even", "11", "credit", "Loans", "fl.refi", {}, { keywords: ["refinance", "closing costs"] }),
  S("fl-11-deductible-choice", "Choosing a deductible", "11", "protect", "Insurance", "fl.deductible", {}, { keywords: ["deductible", "premium"] }),
  B("fl-11-credit-management", "Managing credit", "11", "credit", "Credit scores", "credit_management", { keywords: ["utilization", "secured card"] }),
  B("fl-11-money-psychology", "Money and behaviour", "11", "investing", "Behavioural finance", "money_psychology", { keywords: ["loss aversion", "anchoring", "bias"] }),
  O("fl-11-car-buying", "Steps to buy a used car", "11", "consumer", "Transportation", "car_steps", { keywords: ["used car", "inspection"] }),

  /* ---- Grade 12 ---- */
  V("fl-12-vocab", "12", "11", "12"),
  S("fl-12-extra-payments", "Paying extra on a loan", "12", "credit", "Loans", "fl.extraPay", {}, { keywords: ["extra payment", "principal"] }),
  S("fl-12-affordability", "How much can you borrow?", "12", "credit", "Loans", "fl.afford", {}, { keywords: ["present value", "affordability"] }),
  S("fl-12-deduction-credit", "Tax deductions vs tax credits", "12", "protect", "Taxes", "fl.deduction", {}, { keywords: ["deduction", "credit", "brackets"] }),
  S("fl-12-dti", "Debt-to-income ratio", "12", "credit", "Credit scores", "fl.dti", {}, { keywords: ["DTI", "lender"] }),
  S("fl-12-cost-of-living", "Cost of living between cities", "12", "earning", "Careers", "fl.col", {}, { keywords: ["cost of living", "index"] }),
  S("fl-12-debt-payoff-order", "Avalanche and snowball payoff order", "12", "credit", "Debt", "fl.avalanche", {}, { keywords: ["avalanche", "snowball"] }),
  B("fl-12-adult-paperwork", "Important papers and records", "12", "protect", "Life skills", "adult_paperwork", { keywords: ["records", "W-4", "beneficiary"] }),
  B("fl-12-debt-strategies", "Strategies for handling debt", "12", "credit", "Debt", "debt_strategies", { keywords: ["consolidation", "payday loans"] }),

  /* ---- College ---- */
  V("fl-c-vocab", "college", "12", "college"),
  S("fl-c-npv", "Present value and NPV", "college", "investing", "Time value of money", "fl.npv", {}, { keywords: ["NPV", "present value", "discount rate"] }),
  S("fl-c-continuous", "Continuous compounding", "college", "saving", "Interest", "fl.continuous", {}, { keywords: ["continuous", "e", "doubling time"] }),
  S("fl-c-sinking-fund", "Sinking funds", "college", "saving", "Time value of money", "fl.sinking", {}, { keywords: ["sinking fund", "deposit"] }),
  S("fl-c-bond-price", "Bond prices and yields", "college", "investing", "Investing basics", "fl.bond", {}, { keywords: ["bond", "coupon", "yield"] }),
  S("fl-c-minimum-payments", "The cost of minimum payments", "college", "credit", "Credit cards", "fl.minPay", { mode: "pct" }, { keywords: ["minimum payment", "credit card"] }),
  B("fl-c-workplace-benefits", "Workplace benefits", "college", "earning", "Benefits", "workplace_benefits", { keywords: ["HSA", "FSA", "vesting"] }),
  B("fl-c-decisions", "Economic decision-making", "college", "basics", "Decisions", "decision_concepts", { keywords: ["sunk cost", "marginal", "opportunity cost"] }),
];

export const GENERATORS = G;
