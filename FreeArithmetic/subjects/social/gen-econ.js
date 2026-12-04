// Social studies: economics generators (procedural, numbers computed from data).
import { L, mcq, num, usd, fmt, roundTo, commas, cap, NAMES } from "./util.js";
import { SD_EVENTS } from "./banks-time.js";

const G = {};
const money = (value) => ({ kind: "money", value });

const OPTIONS = [["read a new book", "book"], ["go to the movies", "movie"], ["buy a kite", "kite"], ["play at the park", "park"],
  ["get ice cream", "ice cream"], ["visit a friend", "friend visit"], ["buy art supplies", "art supplies"], ["go swimming", "swim"]];

G["soc.oppCost"] = {
  lesson: (p = {}) => (p.mode === "compute"
    ? "Because of **scarcity**, we cannot have everything we want, so every choice has a cost. The **opportunity cost** of a choice is the value of the **next best alternative** you give up, not everything you give up.\n\nTo find it: list the alternatives you did *not* choose, find the one with the highest value, and that value is the opportunity cost.\n\nExample: you can earn 12 dollars babysitting, 9 dollars walking dogs or 15 dollars tutoring, and you choose babysitting. The next best alternative is tutoring, so the opportunity cost is 15 dollars."
    : "We cannot have everything we want. This is called **scarcity**. So we must make **choices**.\n\nWhen you choose one thing, you give up something else. The thing you would have picked **next**, your second choice, is called the **opportunity cost**.\n\nIf Mia's first choice is a book and her second choice is a kite, and she buys the book, her opportunity cost is the kite."),
  gen(r, level, p = {}) {
    const name = r.pick(NAMES);
    if (p.mode !== "compute") {
      const k = L(level, [2, 2, 3, 3, 4]);
      const opts = r.sample(OPTIONS, k);
      const ranks = opts.map((o, i) => `${i + 1}. ${o[0]}`).join("\n");
      const chosenIdx = level === 5 ? 1 : 0;
      const nextIdx = chosenIdx === 0 ? 1 : 0;
      const q = level === 5
        ? `${name} ranked these choices for Saturday:\n${ranks}\nBut choice 1 was not possible this week, so ${name} chose to ${opts[1][0]}. What is the opportunity cost of that choice?`
        : `${name} has time for only one thing on Saturday. ${name}'s choices, from favourite down, are:\n${ranks}\n${name} decides to ${opts[0][0]}. What is the opportunity cost?`;
      const alts = level === 5 ? [opts[0], ...opts.slice(2)] : opts.slice(1);
      const right = level === 5 ? opts[2] ? opts[2][1] : null : opts[1][1];
      const ans = level === 5 ? (opts.length > 2 ? opts[2][1] : null) : opts[1][1];
      const labels = opts.map((o) => o[1]);
      const pool = [...labels, "nothing"];
      const { choices, a } = mcq(r, ans, pool, Math.min(pool.length, L(level, [3, 3, 4, 4, 5])));
      return { q, a, choices, keypad: "choice",
        hints: ["The opportunity cost is the next best choice that you give up.", level === 5 ? "Choice 1 was not possible, so it is not given up by this decision." : "Look at the choice just below the one picked."],
        steps: [level === 5 ? `Choice 1 was not available, so the real alternatives were the remaining choices.` : `${name} chose ${opts[0][1]}.`, `The next best alternative given up is **${ans}**.`],
        data: { mode: "simple", ranked: labels, chosen: chosenIdx, unavailable: level === 5 ? [0] : [] } };
    }
    const k = L(level, [3, 3, 3, 4, 4]);
    const jobs = r.sample(["babysitting", "walking dogs", "tutoring", "mowing lawns", "washing cars", "selling lemonade", "raking leaves", "helping at a café"], k);
    const scale = L(level, [1, 2, 5, 10, 20]);
    let vals;
    do { vals = jobs.map(() => r.int(3, 20) * scale); } while (new Set(vals).size !== vals.length);
    const hours = level >= 4 ? r.int(2, 4) : 0;
    const chosen = r.int(0, k - 1);
    const total = vals.map((v) => (hours ? v * hours : v));
    const others = total.filter((_, i) => i !== chosen);
    const ans = Math.max(...others);
    const list = jobs.map((j, i) => `${j}: ${usd(vals[i])}${hours ? " per hour" : ""}`).join("\n");
    return { q: `${name} has ${hours ? `${hours} free hours` : "one free afternoon"} and can earn money in only one way:\n${list}\n${name} chooses **${jobs[chosen]}**. What is the opportunity cost of this choice, in dollars?`,
      a: money(ans), keypad: "money", prompt: "\\$",
      hints: ["The opportunity cost is the value of the next best alternative, not the total of all alternatives.", hours ? `Find each alternative's total for ${hours} hours, then pick the biggest.` : "Find the highest-paying job that was NOT chosen."],
      steps: [...(hours ? jobs.map((j, i) => i === chosen ? null : `${j}: ${usd(vals[i])} × ${hours} = ${usd(total[i])}.`).filter(Boolean) : [`Alternatives not chosen: ${jobs.filter((_, i) => i !== chosen).join(", ")}.`]),
        `The best of these is worth ${usd(ans)}, so the opportunity cost is **${usd(ans)}**.`],
      data: { mode: "compute", vals, chosen, hours } };
  },
};

G["soc.profit"] = {
  lesson: "A business sells goods or services to earn money. **Revenue** is the money that comes in from sales: price × quantity sold. **Costs** are the money spent to run the business, like supplies, rent and wages.\n\n**Profit** = revenue − costs. If costs are bigger than revenue, the business has a **loss**.\n\nThe **break-even** point is the number of sales where revenue just covers costs. If each item earns more than it costs to make, each sale chips away at fixed costs like rent.",
  gen(r, level) {
    const name = r.pick(NAMES);
    const item = r.pick([["cups of lemonade", "lemonade stand"], ["bracelets", "bracelet stall"], ["cookies", "bake sale"], ["bird feeders", "craft table"], ["car washes", "car-wash fundraiser"]]);
    const price = L(level, [r.int(1, 5), r.int(2, 6), r.int(2, 9), r.int(3, 9), r.int(4, 12)]);
    const qty = r.int(L(level, [5, 10, 12, 15, 20]), L(level, [12, 30, 50, 60, 80]));
    const rev = price * qty;
    if (level === 1) return { q: `${name}'s ${item[1]} sells ${qty} ${item[0]} for ${usd(price)} each. What is the total revenue?`, a: money(rev), keypad: "money", prompt: "\\$",
      hints: ["Revenue = price × quantity.", `${usd(price)} × ${qty}`], steps: [`${usd(price)} × ${qty} = **${usd(rev)}**.`], data: { mode: "rev", price, qty } };
    if (level <= 3) {
      const costs = level === 2 ? [r.int(2, Math.max(3, Math.floor(rev * 0.8)))] : [r.int(2, Math.max(3, Math.floor(rev / 3))), r.int(2, Math.max(3, Math.floor(rev / 3)))];
      const tot = costs.reduce((s, x) => s + x, 0);
      const names = ["supplies", "a table rental"];
      return { q: `${name}'s ${item[1]} sells ${qty} ${item[0]} for ${usd(price)} each. Costs were ${costs.map((c, i) => `${usd(c)} for ${names[i]}`).join(" and ")}. What is the profit?`,
        a: money(rev - tot), keypad: "money", prompt: "\\$",
        hints: ["First find revenue: price × quantity.", "Profit = revenue − total costs."],
        steps: [`Revenue: ${usd(price)} × ${qty} = ${usd(rev)}.`, ...(costs.length > 1 ? [`Total costs: ${costs.map(usd).join(" + ")} = ${usd(tot)}.`] : []), `Profit: ${usd(rev)} − ${usd(tot)} = **${usd(rev - tot)}**.`],
        data: { mode: "profit", price, qty, costs } };
    }
    // break-even quantity: fixed cost / (price - unit cost), chosen to divide evenly
    const unit = r.int(1, price - 1);
    const margin = price - unit;
    const be = r.int(L(level, [0, 0, 0, 8, 15]), L(level, [0, 0, 0, 30, 60]));
    const fixed = margin * be;
    return { q: `${name}'s ${item[1]} pays ${usd(fixed)} in fixed costs. Each of the ${item[0]} costs ${usd(unit)} to make and sells for ${usd(price)}. How many must be sold to break even?`,
      a: num(be), keypad: "num",
      hints: ["Each sale earns price − cost per item toward the fixed costs.", `Divide the fixed costs by ${usd(margin)}.`],
      steps: [`Each sale contributes ${usd(price)} − ${usd(unit)} = ${usd(margin)}.`, `${usd(fixed)} ÷ ${usd(margin)} = **${be}** items.`], data: { mode: "breakeven", price, unit, fixed } };
  },
};

export const sdEffect = (curve, dir) => (curve === "D" ? { P: dir, Q: dir } : { P: -dir, Q: dir });
const word = (s) => (s > 0 ? "rises" : s < 0 ? "falls" : "cannot be determined");
G["soc.supplyDemand"] = {
  lesson: "**Demand** is how much buyers want to buy at each price; **supply** is how much sellers offer at each price. Where the two curves cross is the **equilibrium** price and quantity.\n\nDemand **shifts** when something other than the good's own price changes: tastes, income, the price of substitutes or complements, the number of buyers, or expectations. Supply shifts with production costs, technology, the number of sellers, taxes and subsidies, or weather.\n\nAn **increase** shifts a curve **right**; a decrease shifts it left. The results:\n- Demand up: price up, quantity up.\n- Demand down: price down, quantity down.\n- Supply up: price down, quantity up.\n- Supply down: price up, quantity down.\n\nIf both curves shift at once, one of the two results (price or quantity) may be impossible to predict without numbers.",
  gen(r, level, p = {}) {
    const kind = p.mode === "basic" ? L(level, [1, 1, 2, 2, 3]) : L(level, [2, 3, 4, 4, 5]);
    if (kind === 5) {
      const dD = r.pick([1, -1]), dS = r.pick([1, -1]);
      const P = dD - dS, Q = dD + dS;
      const ask = r.pick(["price", "quantity"]);
      const val = ask === "price" ? Math.sign(P) : Math.sign(Q);
      const choices = ["rises", "falls", "cannot be determined"];
      const mkt = r.pick(SD_EVENTS)[0];
      return { q: `In the market for ${mkt}, demand ${dD > 0 ? "increases" : "decreases"} and supply ${dS > 0 ? "increases" : "decreases"} at the same time. What happens to the equilibrium **${ask}**?`,
        a: { kind: "choice", index: choices.indexOf(word(val)) }, choices, keypad: "choice",
        visual: { type: "social-supplydemand", shifts: [{ curve: "D", dir: dD }, { curve: "S", dir: dS }] },
        hints: ["Work out each shift's effect on price and quantity separately.", "If the two effects push in opposite directions, the result cannot be determined without numbers."],
        steps: [`Demand ${dD > 0 ? "up" : "down"}: price ${dD > 0 ? "up" : "down"}, quantity ${dD > 0 ? "up" : "down"}.`, `Supply ${dS > 0 ? "up" : "down"}: price ${dS > 0 ? "down" : "up"}, quantity ${dS > 0 ? "up" : "down"}.`,
          `For ${ask}, the effects ${val === 0 ? "conflict" : "agree"}, so the ${ask} **${word(val)}**.`], data: { kind, dD, dS, ask } };
    }
    const idx = r.int(0, SD_EVENTS.length - 1);
    const [mkt, ev, curve, dir, why] = SD_EVENTS[idx];
    const eff = sdEffect(curve, dir);
    const cName = curve === "D" ? "demand" : "supply";
    const shiftText = `${cName} ${dir > 0 ? "increases (shifts right)" : "decreases (shifts left)"}`;
    const base = { hints: ["First decide: does this change affect buyers (demand) or sellers (supply)?", `${why}`],
      data: { kind, idx } };
    const pre = `Market for **${mkt}**: ${ev}`;
    if (kind === 1) {
      const choices = ["the price rises", "the price falls", "the price stays the same"];
      return { ...base, q: `${pre} What will most likely happen to the price of ${mkt}?`, a: { kind: "choice", index: eff.P > 0 ? 0 : 1 }, choices, keypad: "choice",
        visual: { type: "social-supplydemand", shifts: [] },
        steps: [why, `So ${shiftText}, and the price **${eff.P > 0 ? "rises" : "falls"}**.`] };
    }
    if (kind === 2) {
      const choices = ["demand increases", "demand decreases", "supply increases", "supply decreases"];
      const right = `${cName} ${dir > 0 ? "increases" : "decreases"}`;
      return { ...base, q: `${pre} Which change happens in this market?`, a: { kind: "choice", index: choices.indexOf(right) }, choices, keypad: "choice",
        visual: { type: "social-supplydemand", shifts: [] }, steps: [why, `So **${right}**.`] };
    }
    if (kind === 3) {
      const choices = ["demand shifts right", "demand shifts left", "supply shifts right", "supply shifts left"];
      const right = `${cName} shifts ${dir > 0 ? "right" : "left"}`;
      return { ...base, q: `${pre} How does the graph change?`, a: { kind: "choice", index: choices.indexOf(right) }, choices, keypad: "choice",
        visual: { type: "social-supplydemand", shifts: [] }, steps: [why, `An ${dir > 0 ? "increase" : "decrease"} in ${cName} moves the curve to the **${dir > 0 ? "right" : "left"}**.`] };
    }
    const choices = ["price rises, quantity rises", "price rises, quantity falls", "price falls, quantity rises", "price falls, quantity falls"];
    const right = `price ${eff.P > 0 ? "rises" : "falls"}, quantity ${eff.Q > 0 ? "rises" : "falls"}`;
    return { ...base, q: `${pre} What happens to the equilibrium price and quantity?`, a: { kind: "choice", index: choices.indexOf(right) }, choices, keypad: "choice",
      visual: { type: "social-supplydemand", shifts: [{ curve, dir }] },
      steps: [why, `So ${shiftText}.`, `The new equilibrium: **${right}**.`] };
  },
};

G["soc.equilibrium"] = {
  lesson: "A simple market can be described with equations. The **demand** equation gives the quantity buyers want at price P, like Qd = 120 − 4P (higher price, fewer buyers). The **supply** equation gives the quantity sellers offer, like Qs = 20 + 6P.\n\nAt **equilibrium**, Qd = Qs. Set the two expressions equal and solve for P, then substitute P back into either equation to find the equilibrium quantity.\n\nIf the price is set **above** equilibrium, Qs > Qd and there is a **surplus** of Qs − Qd. If it is set **below** equilibrium (for example by a price ceiling), Qd > Qs and there is a **shortage** of Qd − Qs.",
  gen(r, level) {
    const b = r.int(1, L(level, [3, 4, 5, 6, 8])), d = r.int(1, L(level, [3, 4, 5, 6, 8]));
    const P = r.int(L(level, [2, 3, 4, 5, 6]), L(level, [10, 15, 20, 25, 40]));
    const Q = r.int(10, 30) * L(level, [1, 2, 2, 3, 5]);
    const a = Q + b * P, c = Q - d * P;
    const qs = c >= 0 ? `Qs = ${c} + ${d}P` : `Qs = ${d}P − ${-c}`;
    const qd = `Qd = ${a} − ${b}P`;
    const intro = `In a market, demand is **${qd}** and supply is **${qs}** (P in dollars).`;
    if (level <= 3) {
      const askQ = level === 3;
      return { q: `${intro} What is the equilibrium ${askQ ? "quantity" : "price"}?`, a: askQ ? num(Q) : money(P), keypad: askQ ? "num" : "money", ...(askQ ? {} : { prompt: "\\$" }),
        hints: ["At equilibrium, quantity demanded equals quantity supplied.", `Solve ${a} − ${b}P = ${c} + ${d}P.`],
        steps: [`${a} − ${b}P = ${c} + ${d}P → ${a - c} = ${b + d}P → P = ${P}.`, ...(askQ ? [`Q = ${a} − ${b}(${P}) = **${Q}**.`] : [`Equilibrium price: **${usd(P)}**.`])],
        data: { a, b, c, d, ask: askQ ? "Q" : "P" } };
    }
    const above = level === 4;
    // Keep both quantities non-negative and the price positive.
    const off = r.int(1, Math.max(1, Math.min(P - 1, Math.floor(Q / (above ? b : d)))));
    const price = above ? P + off : P - off;
    const Qd = a - b * price, Qs = c + d * price;
    const gap = Math.abs(Qs - Qd);
    return { q: `${intro} If the price is set at ${usd(price)}, how big is the ${above ? "surplus" : "shortage"} (in units)?`, a: num(gap), keypad: "num",
      hints: [`Find Qd and Qs at P = ${price}.`, above ? "Surplus = Qs − Qd." : "Shortage = Qd − Qs."],
      steps: [`Qd = ${a} − ${b}(${price}) = ${Qd}.`, `Qs = ${c} + ${d}(${price}) = ${Qs}.`, `${above ? "Surplus" : "Shortage"} = **${gap}** units.`],
      data: { a, b, c, d, price, ask: above ? "surplus" : "shortage" } };
  },
};

const COUNTRY_NAMES = ["Aldoria", "Bremia", "Corvala", "Dunmark", "Estria", "Fenwick", "Galdor", "Hesper", "Istova", "Jorvik"];
G["soc.gdpPerCapita"] = {
  lesson: "**Gross domestic product (GDP)** is the total value of all final goods and services produced in a country in a year. Big countries usually have big GDPs, so to compare **living standards** economists use **GDP per capita**: GDP divided by population.\n\nGDP per capita = GDP ÷ population.\n\nBe careful with units. A GDP of 600 billion dollars and a population of 20 million gives 600,000,000,000 ÷ 20,000,000 = 30,000 dollars per person. A quick way: 600 billion ÷ 20 million = (600 ÷ 20) × 1,000 = 30,000.\n\nGDP per capita is an average; it does not show how income is shared.",
  gen(r, level) {
    const per = r.int(L(level, [1, 2, 3, 5, 5]), L(level, [9, 30, 60, 80, 90])) * 1000;
    const popM = r.int(L(level, [2, 2, 5, 10, 10]), L(level, [20, 50, 90, 200, 300]));
    const gdpB = (per * popM) / 1000; // billions
    const [cA, cB] = r.sample(COUNTRY_NAMES, 2);
    if (level === 4) {
      return { q: `The country of ${cA} has a population of ${popM} million and a GDP per capita of ${usd(per)}. What is its total GDP, in billions of dollars?`,
        a: num(gdpB, { unit: "billion" }), unit: "billion dollars", keypad: "num",
        hints: ["GDP = GDP per capita × population.", `${commas(per)} × ${popM} million = ? Then convert to billions (divide by 1,000 million).`],
        steps: [`${usd(per)} × ${popM} million = ${commas(per * popM)} million dollars.`, `= **${commas(gdpB)} billion** dollars.`], data: { mode: "gdp", per, popM } };
    }
    if (level === 5) {
      let per2, popM2;
      do { per2 = r.int(5, 90) * 1000; popM2 = r.int(10, 300); } while (per2 === per);
      const gdp2 = (per2 * popM2) / 1000;
      const choices = [cA, cB];
      const right = per > per2 ? cA : cB;
      return { q: `${cA}: GDP ${commas(gdpB)} billion dollars, population ${popM} million.\n${cB}: GDP ${commas(gdp2)} billion dollars, population ${popM2} million.\nWhich country has the higher GDP per capita?`,
        a: { kind: "choice", index: choices.indexOf(right) }, choices, keypad: "choice",
        hints: ["Divide each GDP by its population.", "Do not just compare total GDP."],
        steps: [`${cA}: ${commas(gdpB)} billion ÷ ${popM} million = ${usd(per)}.`, `${cB}: ${commas(gdp2)} billion ÷ ${popM2} million = ${usd(per2)}.`, `**${right}** is higher.`],
        data: { mode: "compare", A: [gdpB, popM], B: [gdp2, popM2], names: choices } };
    }
    return { q: `The country of ${cA} has a GDP of ${commas(gdpB)} billion dollars and a population of ${popM} million. What is its GDP per capita, in dollars?`,
      a: money(per), keypad: "money", prompt: "\\$",
      hints: ["GDP per capita = GDP ÷ population.", `${commas(gdpB)} billion ÷ ${popM} million = (${commas(gdpB)} ÷ ${popM}) × 1,000.`],
      steps: [`${commas(gdpB)} ÷ ${popM} = ${fmt(gdpB / popM)}.`, `× 1,000 = **${usd(per)}** per person.`], data: { mode: "per", gdpB, popM } };
  },
};

G["soc.compAdv"] = {
  lesson: "**Absolute advantage** means producing more of a good with the same resources. **Comparative advantage** means producing a good at a **lower opportunity cost**.\n\nSuppose a worker in Country A can make 6 shirts or 3 radios in a day. Making 1 radio costs A 6 ÷ 3 = 2 shirts. If a worker in Country B can make 4 shirts or 4 radios, 1 radio costs B only 1 shirt. B has the comparative advantage in radios (lower cost), and A has it in shirts (A gives up ½ radio per shirt, B gives up 1).\n\nWhen each country **specialises** in its comparative-advantage good and trades, both can end up with more. A country can have comparative advantage even with no absolute advantage at all.",
  gen(r, level) {
    const goods = r.sample([["shirts", "shirt"], ["radios", "radio"], ["bushels of wheat", "bushel of wheat"], ["bikes", "bike"], ["chairs", "chair"], ["tons of rice", "ton of rice"]], 2);
    const [A, B] = r.sample(COUNTRY_NAMES, 2);
    let ax, ay, bx, by;
    for (let t = 0; t < 500; t++) {
      ax = r.int(1, 6) * 2; ay = r.int(1, 6) * 2; bx = r.int(1, 6) * 2; by = r.int(1, 6) * 2;
      if (ax * by === ay * bx || ax === bx || ay === by) continue;
      if (level === 2 && (ay % ax !== 0 && ax % ay !== 0 && (2 * ay) % ax !== 0)) continue;
      break;
    }
    const X = goods[0], Y = goods[1];
    const table = { type: "table", head: ["Output per worker per day", cap(X[0]), cap(Y[0])], rows: [[A, ax, ay], [B, bx, by]] };
    const ocA = ay / ax, ocB = by / bx; // cost of 1 X in Y
    const base = { visual: table, keypad: "choice" };
    if (level === 1) {
      const right = ax > bx ? A : B;
      const choices = [A, B];
      return { ...base, q: `Which country has the **absolute advantage** in making ${X[0]}?`, a: { kind: "choice", index: choices.indexOf(right) }, choices,
        hints: ["Absolute advantage = can make more of it.", `Compare ${ax} and ${bx}.`], steps: [`${A} makes ${ax}, ${B} makes ${bx}, so **${right}** has the absolute advantage.`],
        data: { level, ax, ay, bx, by, names: [A, B] } };
    }
    if (level === 2) {
      const v = roundTo(ocA, 2);
      return { q: `In ${A}, what is the opportunity cost of making 1 ${X[1]}, measured in ${Y[0]}?`, a: num(v, { tol: 0.01 }), unit: Y[0], visual: table, keypad: "num",
        hints: [`A worker in ${A} can make ${ax} ${X[0]} or ${ay} ${Y[0]}.`, `Cost of 1 ${X[1]} = ${ay} ÷ ${ax}.`],
        steps: [`${ay} ÷ ${ax} = **${fmt(v)}** ${Y[0]} per ${X[1]}.`], data: { level, ax, ay, bx, by, names: [A, B] } };
    }
    if (level === 3 || level === 4) {
      const good = level === 3 ? X : Y;
      const cA = level === 3 ? ocA : 1 / ocA, cB = level === 3 ? ocB : 1 / ocB;
      const right = cA < cB ? A : B;
      const other = level === 3 ? Y : X;
      const choices = [A, B];
      return { ...base, q: `Which country has the **comparative advantage** in making ${good[0]}?`, a: { kind: "choice", index: choices.indexOf(right) }, choices,
        hints: [`Find what each country gives up to make 1 ${good[1]}.`, "Comparative advantage goes to the lower opportunity cost."],
        steps: [`${A}: 1 ${good[1]} costs ${fmt(roundTo(cA, 2))} ${other[0]}.`, `${B}: 1 ${good[1]} costs ${fmt(roundTo(cB, 2))} ${other[0]}.`, `**${right}** has the lower cost.`],
        data: { level, ax, ay, bx, by, names: [A, B] } };
    }
    const right = ocA < ocB ? `${A} makes ${X[0]}; ${B} makes ${Y[0]}` : `${B} makes ${X[0]}; ${A} makes ${Y[0]}`;
    const wrong = ocA < ocB ? `${B} makes ${X[0]}; ${A} makes ${Y[0]}` : `${A} makes ${X[0]}; ${B} makes ${Y[0]}`;
    const { choices, a } = mcq(r, right, [wrong, `${A} makes both goods`, `${B} makes both goods`], 4);
    return { ...base, q: "To gain the most from trade, how should the two countries specialise?", a, choices,
      hints: ["Each country should make the good it produces at the lower opportunity cost.", `Compare the cost of 1 ${X[1]} in each country.`],
      steps: [`Cost of 1 ${X[1]}: ${A} ${fmt(roundTo(ocA, 2))}, ${B} ${fmt(roundTo(ocB, 2))} ${Y[0]}.`, `So: **${right}**.`],
      data: { level, ax, ay, bx, by, names: [A, B] } };
  },
};

G["soc.inflation"] = {
  lesson: "**Inflation** is a general rise in prices over time. It is often measured with the **Consumer Price Index (CPI)**, which tracks the cost of a typical basket of goods compared with a base year (CPI = 100).\n\n**Percent change** = (new − old) ÷ old × 100. If the CPI goes from 250 to 260, inflation is 10 ÷ 250 × 100 = 4%.\n\nInflation lowers **purchasing power**: the same dollars buy less. To compare money across years, convert to **real** (inflation-adjusted) dollars: real value = nominal value × (CPI of base year ÷ CPI of that year).",
  gen(r, level) {
    const item = r.pick(["a movie ticket", "a gallon of milk", "a loaf of bread", "a bus pass", "a pair of jeans"]);
    if (level === 1) {
      const old = r.int(2, 20), pct = r.pick([5, 10, 20, 25, 50]);
      const nw = old * (1 + pct / 100);
      if (!Number.isInteger(nw * 100)) return this.gen(r, 2);
      return { q: `The price of ${item} rose from ${usd(old)} to ${usd(nw, true)}. By what percent did the price rise?`, a: num(pct, { unit: "%" }), unit: "%", keypad: "num",
        hints: ["Find the change: new − old.", "Divide the change by the old price, then multiply by 100."],
        steps: [`Change: ${usd(nw, true)} − ${usd(old)} = ${usd(nw - old, true)}.`, `${fmt(nw - old)} ÷ ${old} × 100 = **${pct}%**.`], data: { mode: "pct", old, nw } };
    }
    if (level === 2 || level === 3) {
      const c1 = r.int(150, 300), ch = r.int(2, 20);
      const c2 = c1 + ch;
      const v = roundTo((ch / c1) * 100, 1);
      return { q: `The CPI rose from ${c1} to ${c2} in one year. What was the inflation rate? Round to the nearest tenth of a percent.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num",
        hints: ["Inflation rate = (new CPI − old CPI) ÷ old CPI × 100.", `${ch} ÷ ${c1} × 100`], steps: [`${ch} ÷ ${c1} × 100 = ${fmt((ch / c1) * 100, 3)} ≈ **${fmt(v)}%**.`], data: { mode: "cpi", c1, c2 } };
    }
    if (level === 4) {
      const price = r.int(20, 200), rate = r.pick([2, 3, 4, 5, 6, 8, 10]);
      const v = roundTo(price * (1 + rate / 100), 2);
      return { q: `${cap(item)} costs ${usd(price)} this year. If prices rise ${rate}% next year, what will it cost? Round to the nearest cent.`, a: money(v), keypad: "money", prompt: "\\$",
        hints: [`Increase the price by ${rate}%: multiply by 1.${String(rate).padStart(2, "0")}.`, `${price} × ${fmt(1 + rate / 100)}`], steps: [`${usd(price)} × ${fmt(1 + rate / 100)} = **${usd(v, true)}**.`], data: { mode: "next", price, rate } };
    }
    const base = 100, cpiNow = r.int(120, 320), nominal = r.int(20, 90) * 1000;
    const v = roundTo((nominal * base) / cpiNow, 0);
    return { q: `A worker earns ${usd(nominal)} this year, when the CPI is ${cpiNow} (base year CPI = 100). What is the salary in base-year (real) dollars? Round to the nearest dollar.`,
      a: money(v), keypad: "money", prompt: "\\$",
      hints: ["Real value = nominal value × (base CPI ÷ current CPI).", `${commas(nominal)} × 100 ÷ ${cpiNow}`], steps: [`${commas(nominal)} × 100 ÷ ${cpiNow} ≈ **${usd(v)}**.`], data: { mode: "real", nominal, cpiNow } };
  },
};

G["soc.gdpCompute"] = {
  lesson: "The **expenditure approach** adds up spending on a country's final goods and services:\n\nGDP = **C** + **I** + **G** + (**X** − **M**)\n\n**C** is consumer spending by households. **I** is investment by businesses (new equipment, buildings) plus new housing. **G** is government purchases of goods and services (not transfer payments such as pensions or unemployment benefits). **X − M** is **net exports**: exports minus imports. If a country imports more than it exports, net exports are negative and reduce GDP.\n\nIn the U.S., consumption is by far the biggest part, usually around two-thirds of GDP.",
  gen(r, level) {
    const s = L(level, [10, 10, 50, 50, 100]);
    const C = r.int(20, 60) * s, I = r.int(4, 15) * s, Gv = r.int(5, 20) * s;
    let X = r.int(3, 15) * s, M = r.int(3, 15) * s;
    if (level === 2 && X <= M) [X, M] = [M + s, X];
    if (level === 3 && X >= M) [X, M] = [M, X + s];
    const gdp = C + I + Gv + (level === 1 ? 0 : X - M);
    const parts = `consumer spending ${commas(C)}, business investment ${commas(I)}, government purchases ${commas(Gv)}`;
    if (level === 1) return { q: `A country's spending (in billions of dollars): ${parts}. It has no trade. What is its GDP, in billions?`, a: num(gdp, { unit: "billion" }), unit: "billion", keypad: "num",
      hints: ["With no trade, GDP = C + I + G.", "Add the three parts."], steps: [`${commas(C)} + ${commas(I)} + ${commas(Gv)} = **${commas(gdp)}** billion.`], data: { mode: "cig", C, I, G: Gv } };
    if (level <= 3) return { q: `A country's spending (in billions of dollars): ${parts}, exports ${commas(X)}, imports ${commas(M)}. What is its GDP, in billions?`,
      a: num(gdp, { unit: "billion" }), unit: "billion", keypad: "num",
      hints: ["GDP = C + I + G + (X − M).", `Net exports: ${commas(X)} − ${commas(M)} = ${commas(X - M)}.`],
      steps: [`Net exports = ${commas(X)} − ${commas(M)} = ${commas(X - M)}.`, `${commas(C)} + ${commas(I)} + ${commas(Gv)} + (${commas(X - M)}) = **${commas(gdp)}** billion.`], data: { mode: "full", C, I, G: Gv, X, M } };
    if (level === 4) return { q: `A country's GDP is ${commas(gdp)} billion dollars. Investment is ${commas(I)}, government purchases are ${commas(Gv)}, exports are ${commas(X)} and imports are ${commas(M)} (all in billions). What is consumer spending, in billions?`,
      a: num(C, { unit: "billion" }), unit: "billion", keypad: "num",
      hints: ["Start from GDP = C + I + G + (X − M).", "C = GDP − I − G − (X − M)."],
      steps: [`C = ${commas(gdp)} − ${commas(I)} − ${commas(Gv)} − (${commas(X - M)}) = **${commas(C)}** billion.`], data: { mode: "findC", C, I, G: Gv, X, M } };
    const share = roundTo((C / gdp) * 100, 1);
    return { q: `A country's spending (in billions): ${parts}, exports ${commas(X)}, imports ${commas(M)}. What percent of GDP is consumer spending? Round to the nearest tenth.`,
      a: num(share, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num",
      hints: ["First find GDP = C + I + G + (X − M).", "Then divide C by GDP and multiply by 100."],
      steps: [`GDP = ${commas(gdp)} billion.`, `${commas(C)} ÷ ${commas(gdp)} × 100 ≈ **${fmt(share)}%**.`], data: { mode: "share", C, I, G: Gv, X, M } };
  },
};

G["soc.unemployment"] = {
  lesson: "The **labor force** is everyone of working age (in the United States, 16 or older) who either has a job (**employed**) or is actively looking for one (**unemployed**). People not working and not looking (such as many students and retirees) are **not in the labor force**.\n\n**Unemployment rate** = unemployed ÷ labor force × 100.\n\n**Labor force participation rate** = labor force ÷ working-age population × 100.\n\nExample: 9,400 employed and 600 unemployed make a labor force of 10,000, so the unemployment rate is 600 ÷ 10,000 × 100 = 6%.",
  gen(r, level) {
    const k = L(level, [100, 1000, 1000, 1000, 1000]);
    if (level === 1) {
      const lf = r.int(2, 20) * k, rate = r.pick([2, 4, 5, 6, 8, 10]);
      const u = (lf * rate) / 100;
      return { q: `A town's labor force is ${commas(lf)} people, and ${commas(u)} of them are unemployed. What is the unemployment rate?`, a: num(rate, { unit: "%" }), unit: "%", keypad: "num",
        hints: ["Unemployment rate = unemployed ÷ labor force × 100.", `${commas(u)} ÷ ${commas(lf)} × 100`], steps: [`${commas(u)} ÷ ${commas(lf)} × 100 = **${rate}%**.`], data: { mode: "rate", u, lf } };
    }
    if (level === 2 || level === 3) {
      const e = r.int(20, 200) * k / 10, u = r.int(1, 20) * k / 10;
      const v = roundTo((u / (e + u)) * 100, 1);
      return { q: `A city has ${commas(e)} employed people and ${commas(u)} unemployed people. What is the unemployment rate? Round to the nearest tenth of a percent.`,
        a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num",
        hints: ["Labor force = employed + unemployed.", "Then divide unemployed by the labor force and multiply by 100."],
        steps: [`Labor force: ${commas(e)} + ${commas(u)} = ${commas(e + u)}.`, `${commas(u)} ÷ ${commas(e + u)} × 100 ≈ **${fmt(v)}%**.`], data: { mode: "fromE", e, u } };
    }
    if (level === 4) {
      const pop = r.int(50, 300) * k, lf = Math.round(pop * r.int(50, 75) / 100);
      const v = roundTo((lf / pop) * 100, 1);
      return { q: `A country has ${commas(pop)} people of working age, and its labor force is ${commas(lf)}. What is the labor force participation rate? Round to the nearest tenth.`,
        a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num",
        hints: ["Participation rate = labor force ÷ working-age population × 100.", `${commas(lf)} ÷ ${commas(pop)} × 100`], steps: [`${commas(lf)} ÷ ${commas(pop)} × 100 ≈ **${fmt(v)}%**.`], data: { mode: "lfpr", pop, lf } };
    }
    const lf = r.int(10, 200) * k, rate = r.pick([3.5, 4.5, 5.5, 6.5, 7.5, 4, 5, 6]);
    const u = Math.round((lf * rate) / 100);
    return { q: `A state's labor force is ${commas(lf)} and its unemployment rate is ${rate}%. How many people are unemployed?`, a: num(u), keypad: "num",
      hints: ["Unemployed = rate × labor force.", `${rate}% of ${commas(lf)} = ${rate / 100} × ${commas(lf)}`], steps: [`${fmt(rate / 100)} × ${commas(lf)} = **${commas(u)}**.`], data: { mode: "findU", lf, rate } };
  },
};

G["soc.deflator"] = {
  lesson: "**Nominal GDP** is measured in current prices; **real GDP** removes the effect of price changes by using base-year prices. The **GDP deflator** measures the price level:\n\nGDP deflator = nominal GDP ÷ real GDP × 100\n\nRearranged: real GDP = nominal GDP ÷ deflator × 100.\n\n**Growth rate** = (this year − last year) ÷ last year × 100. Growth in nominal GDP mixes real growth and inflation; to measure how much more the economy actually produced, compute the growth rate of **real** GDP.",
  gen(r, level) {
    if (level === 1) {
      const real = r.int(10, 50) * 100, defl = r.pick([105, 110, 115, 120, 125, 130, 150]);
      const nom = (real * defl) / 100;
      return { q: `A country's nominal GDP is ${commas(nom)} billion dollars and its real GDP is ${commas(real)} billion. What is the GDP deflator?`, a: num(defl), keypad: "num",
        hints: ["Deflator = nominal ÷ real × 100.", `${commas(nom)} ÷ ${commas(real)} × 100`], steps: [`${commas(nom)} ÷ ${commas(real)} × 100 = **${defl}**.`], data: { mode: "defl", nom, real } };
    }
    if (level === 2) {
      const real = r.int(10, 50) * 100, defl = r.pick([104, 108, 110, 112, 120, 125, 140]);
      const nom = (real * defl) / 100;
      return { q: `Nominal GDP is ${commas(nom)} billion dollars and the GDP deflator is ${defl}. What is real GDP, in billions?`, a: num(real, { unit: "billion" }), unit: "billion", keypad: "num",
        hints: ["Real GDP = nominal ÷ deflator × 100.", `${commas(nom)} ÷ ${defl} × 100`], steps: [`${commas(nom)} ÷ ${defl} × 100 = **${commas(real)}** billion.`], data: { mode: "real", nom, defl } };
    }
    const y1 = r.int(100, 400) * 10, g = r.int(-30, 80) / 10;
    const y2 = Math.round(y1 * (1 + g / 100));
    const v = roundTo(((y2 - y1) / y1) * 100, 1);
    if (level <= 4) {
      const which = level === 3 ? "nominal" : "real";
      return { q: `${cap(which)} GDP was ${commas(y1)} billion dollars last year and ${commas(y2)} billion this year. What was the ${which} growth rate? Round to the nearest tenth of a percent (negative if it shrank).`,
        a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num",
        hints: ["Growth rate = (this year − last year) ÷ last year × 100.", `(${commas(y2)} − ${commas(y1)}) ÷ ${commas(y1)} × 100`],
        steps: [`(${commas(y2)} − ${commas(y1)}) ÷ ${commas(y1)} × 100 ≈ **${fmt(v)}%**.`], data: { mode: "growth", y1, y2 } };
    }
    const d1 = r.pick([100, 102, 105, 110]), d2 = d1 + r.int(1, 8);
    const n1 = r.int(100, 400) * 10, n2 = n1 + r.int(-5, 40) * 10;
    const r1 = (n1 / d1) * 100, r2 = (n2 / d2) * 100;
    const rv = roundTo(((r2 - r1) / r1) * 100, 1);
    return { q: `Last year nominal GDP was ${commas(n1)} billion with a deflator of ${d1}. This year nominal GDP is ${commas(n2)} billion with a deflator of ${d2}. What was the real GDP growth rate? Round to the nearest tenth of a percent.`,
      a: num(rv, { tol: 0.06, unit: "%" }), unit: "%", keypad: "num",
      hints: ["Convert each year to real GDP: nominal ÷ deflator × 100.", "Then find the percent change in real GDP."],
      steps: [`Real last year: ${commas(n1)} ÷ ${d1} × 100 ≈ ${fmt(r1, 2)}.`, `Real this year: ${commas(n2)} ÷ ${d2} × 100 ≈ ${fmt(r2, 2)}.`, `Growth ≈ **${fmt(rv)}%**.`], data: { mode: "realgrowth", n1, n2, d1, d2 } };
  },
};

G["soc.multiplier"] = {
  lesson: "**Money multiplier.** Banks keep a fraction of deposits as reserves (the **reserve ratio**, rr) and lend the rest, which gets re-deposited and lent again. The maximum money multiplier is **1 ÷ rr**. With rr = 10%, it is 10, so a new 1,000-dollar deposit can support up to 10,000 dollars of money.\n\n**Spending multiplier.** When someone spends a dollar, the receiver spends a share of it, the **marginal propensity to consume (MPC)**, and so on. The spending multiplier is **1 ÷ (1 − MPC)**. With MPC = 0.8 it is 5, so a 10-billion-dollar increase in government spending can raise GDP by up to 50 billion.\n\nThe **tax multiplier** is −MPC ÷ (1 − MPC): a tax increase lowers GDP by MPC ÷ (1 − MPC) times the tax change.",
  gen(r, level) {
    if (level <= 2) {
      const rr = r.pick([5, 10, 20, 25, 50]);
      const mm = 100 / rr;
      if (level === 1) return { q: `The reserve ratio is ${rr}%. What is the money multiplier?`, a: num(mm), keypad: "num",
        hints: ["Money multiplier = 1 ÷ reserve ratio.", `1 ÷ ${rr / 100}`], steps: [`1 ÷ ${fmt(rr / 100)} = **${mm}**.`], data: { mode: "mm", rr } };
      const dep = r.int(1, 20) * 1000;
      return { q: `The reserve ratio is ${rr}%. A new deposit of ${usd(dep)} enters the banking system. What is the maximum total change in the money supply, in dollars?`, a: money(dep * mm), keypad: "money", prompt: "\\$",
        hints: ["First find the money multiplier: 1 ÷ reserve ratio.", "Multiply the deposit by the money multiplier."], steps: [`Multiplier = ${mm}.`, `${usd(dep)} × ${mm} = **${usd(dep * mm)}**.`], data: { mode: "mmdep", rr, dep } };
    }
    const mpc = r.pick([0.5, 0.75, 0.8, 0.9, 0.6]);
    const k = roundTo(1 / (1 - mpc), 4);
    if (level === 3) return { q: `The marginal propensity to consume (MPC) is ${mpc}. What is the spending multiplier?`, a: num(roundTo(k, 2), { tol: 0.01 }), keypad: "num",
      hints: ["Spending multiplier = 1 ÷ (1 − MPC).", `1 ÷ ${fmt(1 - mpc)}`], steps: [`1 ÷ ${fmt(1 - mpc)} = **${fmt(roundTo(k, 2))}**.`], data: { mode: "sm", mpc } };
    const dG = r.int(1, 20) * 6;
    if (level === 4) {
      const v = roundTo(dG * k, 2);
      return { q: `The MPC is ${mpc}. The government increases spending by ${dG} billion dollars. By how much can GDP rise, in billions?`, a: num(v, { tol: 0.01, unit: "billion" }), unit: "billion", keypad: "num",
        hints: ["Find the spending multiplier: 1 ÷ (1 − MPC).", "Multiply it by the change in spending."], steps: [`Multiplier = ${fmt(roundTo(k, 2))}.`, `${dG} × ${fmt(roundTo(k, 2))} = **${fmt(v)}** billion.`], data: { mode: "dG", mpc, dG } };
    }
    const tm = mpc / (1 - mpc);
    const v = roundTo(dG * tm, 2);
    return { q: `The MPC is ${mpc}. The government raises taxes by ${dG} billion dollars. By how much can GDP fall, in billions?`, a: num(v, { tol: 0.01, unit: "billion" }), unit: "billion", keypad: "num",
      hints: ["The tax multiplier is MPC ÷ (1 − MPC) (with a minus sign for the direction).", `${mpc} ÷ ${fmt(1 - mpc)} = ${fmt(roundTo(tm, 2))}`],
      steps: [`Tax multiplier size: ${mpc} ÷ ${fmt(1 - mpc)} = ${fmt(roundTo(tm, 4))}.`, `${dG} × ${fmt(roundTo(tm, 4))} = **${fmt(v)}** billion fall.`], data: { mode: "dT", mpc, dT: dG } };
  },
};

G["soc.elasticity"] = {
  lesson: "**Price elasticity of demand** measures how strongly the quantity demanded responds to a price change:\n\nelasticity = |% change in quantity| ÷ |% change in price|\n\nUsing the **midpoint method**, % change = (new − old) ÷ ((new + old) ÷ 2) × 100, so the answer is the same whether the price goes up or down.\n\nIf elasticity > 1, demand is **elastic** (buyers are sensitive). If < 1, it is **inelastic** (necessities, few substitutes). If exactly 1, it is **unit elastic**.\n\nTotal revenue (P × Q) moves **opposite** to price when demand is elastic, **with** price when demand is inelastic, and stays the same when unit elastic.",
  gen(r, level) {
    const cls = (e) => (Math.abs(e - 1) < 1e-9 ? "unit elastic" : e > 1 ? "elastic" : "inelastic");
    if (level <= 2) {
      let pq, pp, e;
      do { pp = r.pick([2, 4, 5, 8, 10, 20]); pq = r.pick([1, 2, 4, 5, 8, 10, 15, 20, 30, 40]); e = pq / pp; } while (level === 1 ? !Number.isInteger(e * 4) : false);
      if (level === 1) return { q: `When the price of a good rises ${pp}%, the quantity demanded falls ${pq}%. What is the price elasticity of demand?`, a: num(roundTo(e, 2), { tol: 0.01 }), keypad: "num",
        hints: ["Elasticity = % change in quantity ÷ % change in price.", `${pq} ÷ ${pp}`], steps: [`${pq} ÷ ${pp} = **${fmt(roundTo(e, 2))}**.`], data: { mode: "pct", pq, pp } };
      const choices = ["elastic", "inelastic", "unit elastic"];
      return { q: `When the price of a good rises ${pp}%, the quantity demanded falls ${pq}%. Is demand elastic, inelastic or unit elastic?`, a: { kind: "choice", index: choices.indexOf(cls(e)) }, choices, keypad: "choice",
        hints: ["Compute % change in quantity ÷ % change in price.", "Greater than 1: elastic. Less than 1: inelastic. Exactly 1: unit elastic."],
        steps: [`${pq} ÷ ${pp} = ${fmt(roundTo(e, 3))}.`, `So demand is **${cls(e)}**.`], data: { mode: "classpct", pq, pp } };
    }
    let P1, P2, Q1, Q2, e;
    for (let t = 0; t < 500; t++) {
      P1 = r.int(2, 20); P2 = P1 + r.int(1, 6); Q1 = r.int(20, 200); Q2 = Q1 - r.int(2, Math.floor(Q1 * 0.8));
      const pq = (Q1 - Q2) / ((Q1 + Q2) / 2), pp = (P2 - P1) / ((P1 + P2) / 2);
      e = pq / pp;
      if (Math.abs(e - 1) > 0.08 && e < 8) break;
    }
    const steps = [`% change in quantity = (${Q2} − ${Q1}) ÷ ${fmt((Q1 + Q2) / 2)} ≈ ${fmt(((Q2 - Q1) / ((Q1 + Q2) / 2)) * 100, 2)}%.`,
      `% change in price = (${P2} − ${P1}) ÷ ${fmt((P1 + P2) / 2)} ≈ ${fmt(((P2 - P1) / ((P1 + P2) / 2)) * 100, 2)}%.`, `Elasticity ≈ ${fmt(roundTo(e, 2))}.`];
    const stem = `When the price rises from ${usd(P1)} to ${usd(P2)}, the quantity demanded falls from ${Q1} to ${Q2}.`;
    const hints = ["Use the midpoint method: divide each change by the average of the old and new values.", "Elasticity = |% change in quantity| ÷ |% change in price|."];
    if (level === 3) return { q: `${stem} Using the midpoint method, what is the price elasticity of demand? Round to the nearest hundredth.`, a: num(roundTo(e, 2), { tol: 0.011 }), keypad: "num", hints, steps,
      data: { mode: "mid", P1, P2, Q1, Q2 } };
    if (level === 4) {
      const choices = ["elastic", "inelastic", "unit elastic"];
      return { q: `${stem} Using the midpoint method, is demand elastic or inelastic over this range?`, a: { kind: "choice", index: choices.indexOf(cls(e)) }, choices, keypad: "choice", hints,
        steps: [...steps, `So demand is **${cls(e)}**.`], data: { mode: "midclass", P1, P2, Q1, Q2 } };
    }
    const tr1 = P1 * Q1, tr2 = P2 * Q2;
    const choices = ["total revenue rises", "total revenue falls", "total revenue stays the same"];
    const right = tr2 > tr1 ? 0 : tr2 < tr1 ? 1 : 2;
    return { q: `${stem} What happens to the seller's total revenue?`, a: { kind: "choice", index: right }, choices, keypad: "choice",
      hints: ["Total revenue = price × quantity.", "Or: if demand is elastic, revenue moves opposite to price."],
      steps: [`Before: ${usd(P1)} × ${Q1} = ${usd(tr1)}.`, `After: ${usd(P2)} × ${Q2} = ${usd(tr2)}.`, `So **${choices[right]}**.`], data: { mode: "tr", P1, P2, Q1, Q2 } };
  },
};

export const GENERATORS = G;
