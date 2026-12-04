// Social studies (expansion): procedural generators. Every number is computed from problem.data,
// so tests can recompute each answer independently. All data sets are invented sample data.
import { L, mcq, num, usd, fmt, roundTo, commas, cap, NAMES } from "./util.js";

const G = {};
const money = (value) => ({ kind: "money", value });
const choiceOut = (r, correct, wrongs, n) => { const o = mcq(r, correct, wrongs, n); return { choices: o.choices, a: o.a, keypad: "choice" }; };
const r1 = (x) => roundTo(x, 1), r2 = (x) => roundTo(x, 2);
const distinctInts = (r, k, lo, hi) => r.sample(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), k);

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* ----------------------------------------------------------------- class vote (Pre-K, K) */
const VOTE_SETS = [
  ["favourite fruit", ["apples", "bananas", "grapes", "pears"]],
  ["favourite pet", ["dogs", "cats", "fish", "birds"]],
  ["favourite colour", ["red", "blue", "green", "yellow"]],
  ["favourite playground game", ["tag", "hopscotch", "swings", "slide"]],
  ["snack for the class party", ["popcorn", "crackers", "carrots", "cheese"]],
  ["name for the class fish", ["Bubbles", "Finn", "Goldie", "Splash"]],
  ["story for story time", ["the bear story", "the train story", "the moon story", "the farm story"]],
];
G["soc.classVote"] = {
  lesson: "A **vote** is a fair way for a group to choose. Everyone gets **one** vote, and every vote counts the same.\n\nAfter voting, we **count** the votes for each choice. The choice with the **most** votes wins. The choice with the **fewest** votes has the smallest number.\n\nExample: a class votes on a name for the class fish. Goldie gets 5 votes, Bubbles gets 3 and Splash gets 2. Goldie has the most votes, so the fish is named Goldie!",
  gen(r, level, p = {}) {
    const max = p.max || 5;
    const [topic, all] = r.pick(VOTE_SETS);
    const k = level <= 2 ? 3 : (max <= 5 ? 3 : 4);
    const labels = r.sample(all, k);
    const values = distinctInts(r, k, 1, max);
    const mode = L(level, ["most", "fewest", "count", "more", "total"]);
    const visual = max <= 5 ? { type: "pictograph", labels, values, key: 1, icon: "star" } : { type: "bars", labels, values, title: `Votes for ${topic}` };
    const stem = `A class voted for its **${topic}**. Each ${max <= 5 ? "star" : "bar"} shows the votes.`;
    if (mode === "most" || mode === "fewest") {
      const target = mode === "most" ? labels[values.indexOf(Math.max(...values))] : labels[values.indexOf(Math.min(...values))];
      const o = choiceOut(r, target, labels, k);
      return { q: `${stem}\n\nWhich got the **${mode}** votes?`, ...o, visual,
        hints: [mode === "most" ? "Look for the longest row or tallest bar." : "Look for the shortest row or bar.", "Count the votes for each choice and compare."],
        steps: labels.map((l, i) => `${cap(l)}: ${values[i]}.`).concat([`**${cap(target)}** got the ${mode} votes.`]), data: { mode, labels, values } };
    }
    const i = r.int(0, k - 1);
    let j = r.int(0, k - 1); if (j === i) j = (i + 1) % k;
    if (values[i] < values[j] && mode === "more") j = values.indexOf(Math.min(...values.filter((v, t) => t !== i)));
    if (mode === "count") return { q: `${stem}\n\nHow many votes did **${labels[i]}** get?`, a: num(values[i]), keypad: "num", visual,
      hints: [`Find the row for ${labels[i]}.`, "Count each mark one at a time."], steps: [`${cap(labels[i])} got **${values[i]}** votes.`], data: { mode, labels, values, i } };
    if (mode === "more") {
      const [hi, lo] = values[i] >= values[j] ? [i, j] : [j, i];
      return { q: `${stem}\n\nHow many **more** votes did **${labels[hi]}** get than **${labels[lo]}**?`, a: num(values[hi] - values[lo]), keypad: "num", visual,
        hints: [`Count the votes for ${labels[hi]} and for ${labels[lo]}.`, "Take the smaller number away from the bigger number."],
        steps: [`${values[hi]} − ${values[lo]} = **${values[hi] - values[lo]}**.`], data: { mode, labels, values, i: hi, j: lo } };
    }
    const tot = values.reduce((s, x) => s + x, 0);
    return { q: `${stem}\n\nHow many children voted in all?`, a: num(tot), keypad: "num", visual,
      hints: ["Each child voted once, so add up all the votes.", "Add the numbers one at a time."], steps: [`${values.join(" + ")} = **${tot}**.`], data: { mode, labels, values } };
  },
};

/* ----------------------------------------------------------------- calendar */
G["soc.calendar"] = {
  lesson: (p = {}) => (p.mode === "months"
    ? "A **year** has **12 months**. They always come in the same order: January, February, March, April, May, June, July, August, September, October, November, December.\n\nAfter December, a new year starts again with January.\n\nExample: your birthday is in May. The month before is April and the month after is June. Two months after May is July."
    : "A **week** has **7 days**: Sunday, Monday, Tuesday, Wednesday, Thursday, Friday and Saturday. After Saturday, the week starts again with Sunday.\n\n**Today** is the day it is now. **Tomorrow** is the day after today. **Yesterday** was the day before today.\n\nExample: if today is Wednesday, tomorrow will be Thursday and yesterday was Tuesday."),
  gen(r, level, p = {}) {
    const months = p.mode === "months";
    const list = months ? MONTHS : WEEKDAYS;
    const n = list.length;
    const start = r.int(0, n - 1);
    let k, q;
    const unit = months ? "month" : "day";
    if (p.mode === "days") {
      k = L(level, [1, -1, 1, 2, -2]);
      q = k === 1 ? `Which day comes **right after** ${list[start]}?` : k === -1 ? `Which day comes **right before** ${list[start]}?`
        : k === 2 ? `Count on two days. Which day is **two days after** ${list[start]}?` : `Count back two days. Which day is **two days before** ${list[start]}?`;
    } else if (p.mode === "week") {
      k = L(level, [1, -1, 2, -2, r.int(3, 6)]);
      q = k === 1 ? `Today is **${list[start]}**. What day will it be **tomorrow**?` : k === -1 ? `Today is **${list[start]}**. What day was it **yesterday**?`
        : k === 2 ? `Today is **${list[start]}**. What day will it be the **day after tomorrow**?` : k === -2 ? `Today is **${list[start]}**. What day was it the **day before yesterday**?`
          : `Today is **${list[start]}**. What day will it be **${k} days from today**?`;
    } else {
      k = L(level, [1, -1, 2, r.int(3, 5), r.int(5, 10)]);
      q = k === 1 ? `Which month comes **right after** ${list[start]}?` : k === -1 ? `Which month comes **right before** ${list[start]}?`
        : `Which month is **${k} months after** ${list[start]}?`;
    }
    const ans = list[(((start + k) % n) + n) % n];
    const nCh = Math.min(4, L(level, [3, 3, 4, 4, 4]));
    const near = [-2, -1, 1, 2, 3, 0].map((d) => list[(((start + k + d) % n) + n) % n]);
    const o = choiceOut(r, ans, near, nCh);
    return { q, ...o,
      hints: [months ? "Say the months in order: January, February, March..." : "Say the days in order: Sunday, Monday, Tuesday...", k > 0 ? `Start at ${list[start]} and count forward ${k} ${unit}${k > 1 ? "s" : ""}.` : `Start at ${list[start]} and count back ${-k} ${unit}${k < -1 ? "s" : ""}.`],
      steps: [`Start at ${list[start]} and count ${k > 0 ? "forward" : "back"} ${Math.abs(k)}.`, `The answer is **${ans}**.`], data: { mode: p.mode, start, k } };
  },
};

/* ----------------------------------------------------------------- data reading (sample data) */
const DATASETS = {
  picto: [["Books read by four friends this month", ["Mia", "Leo", "Ava", "Sam"]], ["Kinds of trucks seen on our street", ["fire trucks", "mail trucks", "dump trucks", "ice-cream trucks"]],
    ["Classroom jobs chosen", ["line leader", "plant helper", "door holder", "paper passer"]], ["Visitors to the town library by day", ["Monday", "Tuesday", "Wednesday", "Thursday"]]],
  bars: [["Cans collected for the food drive", ["Room 1", "Room 2", "Room 3", "Room 4"]], ["How students get to school", ["walk", "bus", "car", "bike"]],
    ["Trees planted in the park", ["oak", "maple", "pine", "birch"]], ["Tickets sold for the town fair", ["Friday", "Saturday", "Sunday", "Monday"]]],
  table: [["Books checked out at a town library (sample data)", ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]], ["Visitors to a history museum (sample data)", ["June", "July", "August", "September", "October"]],
    ["Riders on a city bus line (sample data)", ["Route A", "Route B", "Route C", "Route D", "Route E"]]],
  line: [["Average monthly rainfall in a sample town (mm)", ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]], ["Average monthly high temperature in a sample city (°F)", ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]],
    ["Hikers on a state park trail by month (hundreds)", ["Mar", "Apr", "May", "Jun", "Jul", "Aug"]]],
  pctline: [["Population of a sample city (thousands)", ["1970", "1980", "1990", "2000", "2010", "2020"]], ["Factory jobs in a sample county (hundreds)", ["1970", "1980", "1990", "2000", "2010", "2020"]],
    ["Farms in a sample state (hundreds)", ["1950", "1960", "1970", "1980", "1990", "2000"]]],
};
const QT = {
  picto: ["most", "fewest", "count", "more", "total"], bars: ["most", "count", "more", "total", "total2"], table: ["most", "fewest", "more", "total", "range"],
  line: ["most", "change", "updown", "range", "total3"], double: ["year", "compare", "growth", "bigger", "total"], pctline: ["most", "bigjump", "pct", "pctdrop", "avg"],
};
function picksDistinct(r, k, lo, hi, step = 1) { return distinctInts(r, k, Math.ceil(lo / step), Math.floor(hi / step)).map((x) => x * step); }
G["soc.dataRead"] = {
  lesson: (p = {}) => ({
    picto: "A **pictograph** uses little pictures to show numbers. The **key** tells how many each picture stands for.\n\nIf the key says each star = 2, then 3 stars mean 2 + 2 + 2 = 6.\n\nTo read a pictograph, find the row, count the pictures and use the key. Then you can compare rows: which is most, which is fewest and how many more.",
    bars: "A **bar graph** uses bars of different lengths to compare amounts. Read the number at the end of each bar using the scale along the side.\n\nThe tallest bar is the greatest amount, and the shortest bar is the least. To find **how many more**, subtract the smaller amount from the larger one. To find the **total**, add the amounts.\n\nExample: a graph of cans collected for a food drive shows Room 2 with 18 cans and Room 4 with 11 cans. Room 2 collected 18 − 11 = 7 more cans.",
    table: "A **data table** organises numbers into rows and columns, each with a label. Read the labels first so you know what the numbers mean.\n\nYou can compare values, find the greatest and least, add them up, or find the **range** (greatest − least).\n\nSocial scientists use tables to record things like visitors, riders or votes so they can look for patterns. The data in these questions is invented sample data.",
    line: "A **line graph** shows how something changes over time. Each point is one value, and the line connects the points in order.\n\nWhen the line goes **up**, the amount increased; when it goes **down**, it decreased. The steeper the line, the bigger the change.\n\nGeographers use line graphs to show climate (such as monthly rainfall) and how places change over the year. These graphs use sample data.",
    double: "A **double data table** compares two groups side by side, such as two towns over several years.\n\nRead across a row to follow one year, or down a column to follow one town. To find growth, subtract the earlier value from the later value.\n\nHistorians use tables like these to study how colonies and towns grew. The numbers here are sample data, not real records.",
    pctline: "Historians and economists often study **change over time** with line graphs.\n\n**Percent change** = (new − old) ÷ old × 100. A positive answer is an increase; a negative answer is a decrease.\n\nThe **average change per decade** is the total change divided by the number of decades. The biggest jump is where the line is steepest.\n\nAll graphs here use invented sample data so the focus stays on the skill of reading trends.",
  }[p.kind] || "Read the data carefully: labels first, then numbers."),
  gen(r, level, p = {}) {
    const kind = p.kind;
    const qt = L(level, QT[kind]);
    if (kind === "double") {
      const towns = r.sample(["Millbrook", "Riverton", "Oakdale", "Fairview", "Cedar Falls", "Brookside"], 2);
      const years = [1700, 1720, 1740, 1760];
      const step = L(level, [10, 50, 100, 100, 250]);
      const A = [], B = [];
      let a = r.int(4, 20) * step, b = r.int(4, 20) * step;
      for (let i = 0; i < 4; i++) { A.push(a); B.push(b); a += r.int(1, 8) * step; b += r.int(1, 8) * step; }
      if (A[3] - A[0] === B[3] - B[0]) A[3] += step;
      const visual = { type: "table", head: ["Year", towns[0], towns[1]], rows: years.map((y, i) => [y, commas(A[i]), commas(B[i])]) };
      const stem = "The table shows the populations of two colonial towns (sample data).";
      const yi = r.int(0, 3);
      const data = { kind, towns, years, A, B, qt, yi };
      if (qt === "year") return { q: `${stem}\n\nWhat was the population of **${towns[0]}** in **${years[yi]}**?`, a: num(A[yi]), keypad: "num", visual, data,
        hints: [`Find the row for ${years[yi]}.`, `Read across to the ${towns[0]} column.`], steps: [`In ${years[yi]}, ${towns[0]} had **${commas(A[yi])}** people.`] };
      if (qt === "compare") { const d = Math.abs(A[yi] - B[yi]); return { q: `${stem}\n\nIn **${years[yi]}**, how many more people lived in the larger town than in the smaller town?`, a: num(d), keypad: "num", visual, data,
        hints: [`Read both numbers in the ${years[yi]} row.`, "Subtract the smaller from the larger."], steps: [`|${commas(A[yi])} − ${commas(B[yi])}| = **${commas(d)}**.`] }; }
      if (qt === "growth") return { q: `${stem}\n\nBy how many people did **${towns[1]}** grow from 1700 to 1760?`, a: num(B[3] - B[0]), keypad: "num", visual, data,
        hints: [`Read ${towns[1]} in 1700 and in 1760.`, "Subtract the 1700 value from the 1760 value."], steps: [`${commas(B[3])} − ${commas(B[0])} = **${commas(B[3] - B[0])}**.`] };
      if (qt === "bigger") { const win = A[3] - A[0] > B[3] - B[0] ? towns[0] : towns[1]; const o = choiceOut(r, win, towns, 2);
        return { q: `${stem}\n\nWhich town **gained more people** from 1700 to 1760?`, ...o, visual, data,
          hints: ["Find each town's growth: 1760 value − 1700 value.", "Compare the two growths, not the final sizes."],
          steps: [`${towns[0]}: ${commas(A[3])} − ${commas(A[0])} = ${commas(A[3] - A[0])}.`, `${towns[1]}: ${commas(B[3])} − ${commas(B[0])} = ${commas(B[3] - B[0])}.`, `**${win}** gained more.`] }; }
      return { q: `${stem}\n\nWhat was the **combined** population of both towns in **${years[yi]}**?`, a: num(A[yi] + B[yi]), keypad: "num", visual, data,
        hints: [`Use the ${years[yi]} row.`, "Add the two numbers."], steps: [`${commas(A[yi])} + ${commas(B[yi])} = **${commas(A[yi] + B[yi])}**.`] };
    }
    const [title, all] = r.pick(DATASETS[kind]);
    const k = kind === "picto" ? (level <= 2 ? 3 : 4) : kind === "bars" ? 4 : kind === "table" ? 5 : 6;
    const labels = kind === "line" || kind === "pctline" || kind === "table" ? all.slice(0, k) : r.sample(all, k);
    const key = kind === "picto" ? (level >= 3 ? 2 : 1) : 1;
    let values;
    if (kind === "picto") values = picksDistinct(r, k, key, 8 * key, key);
    else if (kind === "bars") values = picksDistinct(r, k, 2, L(level, [12, 20, 30, 40, 50]));
    else if (kind === "table") values = picksDistinct(r, k, 20, L(level, [99, 150, 300, 500, 900]));
    else if (kind === "line") values = picksDistinct(r, k, 10, L(level, [40, 60, 80, 90, 99]));
    else { values = picksDistinct(r, k, 40, 400, 2); if (qt === "pctdrop" || qt === "pct") values = values.slice(); }
    const visual = kind === "picto" ? { type: "pictograph", labels, values, key, icon: "star", title }
      : kind === "bars" ? { type: "bars", labels, values, title }
        : kind === "table" ? { type: "table", head: ["", "Count"], rows: labels.map((l, i) => [l, commas(values[i])]) }
          : { type: "linegraph", labels, values, title };
    const ttl = title.charAt(0).toLowerCase() + title.slice(1);
    const stem = kind === "table" ? `The table shows **${ttl}**.` : `The graph shows **${ttl}**${kind === "picto" ? ` (key: each star = ${key})` : ""}.`;
    const i = r.int(0, k - 2), j = r.int(i + 1, k - 1);
    const data = { kind, labels, values, qt, i, j };
    const mx = Math.max(...values), mn = Math.min(...values);
    if (qt === "most" || qt === "fewest") {
      const t = labels[values.indexOf(qt === "most" ? mx : mn)];
      const o = choiceOut(r, t, labels, Math.min(k, kind === "picto" ? 4 : L(level, [3, 4, 4, 5, 5])));
      return { q: `${stem}\n\nWhich ${kind === "line" || kind === "pctline" ? "time" : "one"} had the **${qt === "most" ? "greatest" : "least"}** value?`, ...o, visual, data,
        hints: [qt === "most" ? "Look for the biggest number (the tallest bar or highest point)." : "Look for the smallest number.", "Compare the values one by one."],
        steps: [`The ${qt === "most" ? "greatest" : "least"} value is ${commas(qt === "most" ? mx : mn)}, for **${t}**.`] };
    }
    if (qt === "count") return { q: `${stem}\n\nWhat is the value for **${labels[i]}**?`, a: num(values[i]), keypad: "num", visual, data,
      hints: [`Find ${labels[i]}.`, kind === "picto" ? `Count the stars and multiply by ${key}.` : "Read the number using the scale."], steps: [`${labels[i]}: **${values[i]}**.`] };
    if (qt === "more" || qt === "change") {
      const d = values[j] - values[i];
      if (qt === "change") return { q: `${stem}\n\nBy how much did the value change from **${labels[i]}** to **${labels[j]}**? (Use a negative number for a decrease.)`, a: num(d), keypad: "num", visual, data,
        hints: [`Read the values for ${labels[i]} and ${labels[j]}.`, "Change = later value − earlier value."], steps: [`${values[j]} − ${values[i]} = **${d}**.`] };
      return { q: `${stem}\n\nHow much **greater** is the larger of **${labels[i]}** and **${labels[j]}** than the smaller?`, a: num(Math.abs(d)), keypad: "num", visual, data,
        hints: ["Read both values.", "Subtract the smaller from the larger."], steps: [`${Math.max(values[i], values[j])} − ${Math.min(values[i], values[j])} = **${Math.abs(d)}**.`] };
    }
    if (qt === "updown") {
      const ans = values[j] > values[i] ? "increased" : "decreased";
      const o = choiceOut(r, ans, ["increased", "decreased", "stayed the same"], 3);
      return { q: `${stem}\n\nFrom **${labels[i]}** to **${labels[j]}**, did the value increase, decrease or stay the same?`, ...o, visual, data,
        hints: ["Compare the two points, not the points in between.", "Higher later value means an increase."], steps: [`${labels[i]}: ${values[i]}; ${labels[j]}: ${values[j]}.`, `It **${ans}**.`] };
    }
    if (qt === "range") return { q: `${stem}\n\nWhat is the **range** of the data (greatest − least)?`, a: num(mx - mn), keypad: "num", visual, data,
      hints: ["Find the greatest and the least values.", "Subtract: greatest − least."], steps: [`${mx} − ${mn} = **${mx - mn}**.`] };
    if (qt === "total" || qt === "total2" || qt === "total3") {
      const idx = qt === "total3" ? [i, i + 1 > k - 1 ? i - 1 : i + 1, j].filter((v, t, a) => a.indexOf(v) === t) : labels.map((_, t) => t);
      const tot = idx.reduce((s, t) => s + values[t], 0);
      return { q: `${stem}\n\nWhat is the **total** for ${qt === "total3" ? idx.map((t) => `**${labels[t]}**`).join(", ") : "all of them together"}?`, a: num(tot), keypad: "num", visual, data: { ...data, idx },
        hints: ["Read each value you need.", "Add them."], steps: [`${idx.map((t) => values[t]).join(" + ")} = **${commas(tot)}**.`] };
    }
    if (qt === "bigjump") {
      const diffs = values.slice(1).map((v, t) => v - values[t]);
      const best = Math.max(...diffs.map(Math.abs));
      const which = diffs.map((d, t) => (Math.abs(d) === best ? t : -1)).filter((t) => t >= 0);
      if (which.length > 1) return this.gen(r, level, p);
      const t = which[0];
      const lab = `${labels[t]} to ${labels[t + 1]}`;
      const o = choiceOut(r, lab, labels.slice(1).map((l, s) => `${labels[s]} to ${l}`), 5);
      return { q: `${stem}\n\nBetween which two neighbouring years was the **biggest change** (up or down)?`, ...o, visual, data,
        hints: ["Find the change between each pair of neighbouring points.", "The steepest piece of the line has the biggest change."],
        steps: [...diffs.map((d, s) => `${labels[s]} to ${labels[s + 1]}: ${d > 0 ? "+" : ""}${d}.`), `Biggest: **${lab}**.`] };
    }
    if (qt === "pct" || qt === "pctdrop") {
      let a = values[i], b = values[j];
      if (qt === "pctdrop" && b > a) { values[i] = b; values[j] = a; [a, b] = [b, a]; }
      if (qt === "pct" && b < a) { values[i] = b; values[j] = a; [a, b] = [b, a]; }
      const v = r1(((b - a) / a) * 100);
      return { q: `${stem}\n\nWhat was the **percent change** from **${labels[i]}** to **${labels[j]}**? Round to the nearest tenth of a percent${qt === "pctdrop" ? " (negative for a decrease)" : ""}.`,
        a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data: { ...data, values: values.slice() },
        hints: ["Percent change = (new − old) ÷ old × 100.", `(${b} − ${a}) ÷ ${a} × 100`], steps: [`(${b} − ${a}) ÷ ${a} × 100 ≈ **${fmt(v)}%**.`] };
    }
    // avg change per decade from first to last
    const decades = k - 1;
    const v = r1((values[k - 1] - values[0]) / decades);
    return { q: `${stem}\n\nWhat was the **average change per decade** from ${labels[0]} to ${labels[k - 1]}? Round to the nearest tenth (negative for a decrease).`,
      a: num(v, { tol: 0.05 }), keypad: "num", visual, data,
      hints: ["Total change = last value − first value.", `There are ${decades} decades between them; divide the total change by ${decades}.`],
      steps: [`${values[k - 1]} − ${values[0]} = ${values[k - 1] - values[0]}.`, `${values[k - 1] - values[0]} ÷ ${decades} ≈ **${fmt(v)}**.`] };
  },
};

/* ----------------------------------------------------------------- grid steps (Grade 1) */
const GRID_PLACES = [["🏫", "school"], ["🏠", "home"], ["🌳", "park"], ["📚", "library"], ["🏪", "store"], ["🚒", "fire station"], ["🏥", "clinic"], ["📮", "post office"]];
G["soc.gridSteps"] = {
  lesson: "A **map** can be drawn on a grid of squares. We can tell how far apart two places are by **counting squares**.\n\nNorth is up, south is down, east is to the right and west is to the left. To go from one place to another, count the squares you move in each direction.\n\nExample: the park is 3 squares east of the school. If you walk from the school to the park, you move right across 3 squares.\n\nWhen you cannot cut across corners, add the squares you go across and the squares you go up or down.",
  gen(r, level) {
    const rows = L(level, [3, 4, 4, 5, 5]), cols = L(level, [4, 4, 5, 5, 6]);
    const straight = level <= 2, bent = level >= 3;
    let ar, ac, br, bc;
    for (let t = 0; t < 100; t++) {
      ar = r.int(0, rows - 1); ac = r.int(0, cols - 1); br = r.int(0, rows - 1); bc = r.int(0, cols - 1);
      if (straight && r.chance(0.5)) br = ar; else if (straight) bc = ac;
      if ((ar !== br || ac !== bc) && (!bent || (ar !== br && ac !== bc))) break;
    }
    const names = r.sample(GRID_PLACES, L(level, [2, 3, 3, 4, 4]));
    const keep = [{ r: ar, c: ac, icon: names[0][0], label: names[0][1] }, { r: br, c: bc, icon: names[1][0], label: names[1][1] }];
    const free = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) if (!keep.some((P) => P.r === i && P.c === j)) free.push([i, j]);
    r.sample(free, names.length - 2).forEach(([i, j], t) => keep.push({ r: i, c: j, icon: names[t + 2][0], label: names[t + 2][1] }));
    const A = keep[0], B = keep[1];
    const visual = { type: "social-gridmap", rows, cols, places: keep, compass: true };
    const dr = B.r - A.r, dc = B.c - A.c;
    const steps = Math.abs(dr) + Math.abs(dc);
    const data = { places: keep, rows, cols };
    if (level === 4) {
      const ns = dr < 0 ? "north" : "south", ew = dc > 0 ? "east" : "west";
      if (dr !== 0 && dc !== 0) {
        const ans = `${Math.abs(dc)} ${ew} and ${Math.abs(dr)} ${ns}`;
        const wr = [`${Math.abs(dr)} ${ew} and ${Math.abs(dc)} ${ns}`, `${Math.abs(dc)} ${ew === "east" ? "west" : "east"} and ${Math.abs(dr)} ${ns}`, `${Math.abs(dc)} ${ew} and ${Math.abs(dr)} ${ns === "north" ? "south" : "north"}`, `${Math.abs(dc) + 1} ${ew} and ${Math.abs(dr)} ${ns}`];
        const o = choiceOut(r, ans, wr, 4);
        return { q: `How do you get from the **${A.label}** to the **${B.label}**? (squares across, then up or down)`, ...o, visual, data: { ...data, mode: "route" },
          hints: ["East is right, west is left, north is up, south is down.", "Count the squares across first, then up or down."],
          steps: [`Across: ${Math.abs(dc)} square${Math.abs(dc) > 1 ? "s" : ""} ${ew}. Up/down: ${Math.abs(dr)} square${Math.abs(dr) > 1 ? "s" : ""} ${ns}.`, `**${ans}**.`] };
      }
    }
    const q = straight || (dr === 0 || dc === 0)
      ? `How many squares is it from the **${A.label}** to the **${B.label}**?`
      : `You walk from the **${A.label}** to the **${B.label}**, moving only across or up and down (no corners cut). How many squares do you move in all?`;
    return { q, a: num(steps), keypad: "num", visual, data: { ...data, mode: "count" },
      hints: ["Put your finger on the first place.", dr && dc ? "Count the squares across, then the squares up or down, and add." : "Count each square you move into."],
      steps: [dr && dc ? `${Math.abs(dc)} across + ${Math.abs(dr)} up/down = **${steps}**.` : `It is **${steps}** square${steps > 1 ? "s" : ""}.`] };
  },
};

/* ----------------------------------------------------------------- saving goal (Grade 2) */
const ITEMS2 = ["a kite", "a book", "a ball", "a puzzle", "a toy truck", "a jump rope", "paints", "a board game"];
G["soc.saveGoal"] = {
  lesson: "When you want something that costs more money than you have, you can **save**. Saving means keeping some money each week instead of spending it.\n\nTo find how many weeks it takes, think: how much do I save each week, and how much do I need? Count up by the weekly amount until you reach the goal.\n\nExample: Ruby saves \\$3 each week for a \\$12 puzzle. After 1 week she has \\$3, then \\$6, \\$9, \\$12. It takes **4 weeks**.\n\nIf you already have some money, you only need to save the rest. If the count goes past the price, you still need that last week.",
  gen(r, level) {
    const who = r.pick(NAMES), item = r.pick(ITEMS2);
    const s = L(level, [r.int(1, 3), r.int(2, 5), r.int(2, 5), r.int(3, 6), r.int(4, 9)]);
    let weeks = L(level, [r.int(2, 5), r.int(3, 6), r.int(3, 7), r.int(3, 6), r.int(3, 8)]);
    const have = level >= 3 ? r.int(1, 3) * s + (level === 5 ? r.int(1, s - 1) : 0) : 0;
    let price = have + weeks * s;
    if (level >= 4) { price -= r.int(1, s - 1); }
    const need = price - have;
    const w = Math.ceil(need / s);
    return { q: `${who} wants ${item} that costs ${usd(price)}. ${have ? `${who} already has ${usd(have)}. ` : ""}${who} saves ${usd(s)} each week. How many weeks will it take to have enough money?`,
      a: num(w, { unit: "weeks" }), unit: "weeks", keypad: "num",
      hints: [have ? `First find how much more is needed: ${usd(price)} − ${usd(have)}.` : `Count by ${s}s until you reach ${price}.`, level >= 4 ? "If you go past the price, that last week still counts." : `How many groups of ${usd(s)} make the amount needed?`],
      steps: [have ? `Still needed: ${usd(price)} − ${usd(have)} = ${usd(need)}.` : `Needed: ${usd(need)}.`, `Counting by ${s}: ${Array.from({ length: w }, (_, t) => (t + 1) * s).join(", ")}.`, `It takes **${w}** weeks.`],
      data: { price, have, s } };
  },
};

/* ----------------------------------------------------------------- decades and centuries */
const ord = (n) => { const t = n % 100; return n + (t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"); };
G["soc.decade"] = {
  lesson: (p = {}) => (p.mode === "century"
    ? "A **century** is 100 years. We count centuries starting from the year 1, so the **1st century** is years 1 to 100 and the **2nd century** is years 101 to 200.\n\nThat means the century number is one more than the first digits of most years: the **1700s** (like 1776) are the **18th century**, and the **1900s** are the **20th century**. We live in the **21st century**.\n\nQuick rule: drop the last two digits and add 1. 1492 → 14 + 1 → the **15th century**. (Years ending in 00, like 1800, are the last year of a century, so this set avoids them.)"
    : "A **decade** is 10 years. We name decades by their first year: the **1960s** means 1960 to 1969.\n\nTo find the decade of a year, change its last digit to 0 and add an **s**: 1776 is in the **1770s**, and 1848 is in the **1840s**.\n\nThree decades is 3 × 10 = 30 years. Historians use decades to group events: the **1920s** had radio and jazz; the **1960s** had the space race."),
  gen(r, level, p = {}) {
    if (p.mode === "century") {
      let y = L(level, [r.int(1601, 2025), r.int(1001, 2025), r.int(10, 20), r.int(11, 21), r.int(101, 999)]);
      if (level <= 2 || level === 5) { if (y % 100 === 0) y += r.int(1, 50); }
      if (level === 3) { // the 1600s → which century
        const c = y + 1;
        const o = choiceOut(r, `the ${ord(c)} century`, [`the ${ord(y)} century`, `the ${ord(c + 1)} century`, `the ${ord(c - 2)} century`], 4);
        return { q: `The years **${y}01 to ${y + 1}00** (we often say "the ${y}00s") make up which century?`, ...o, data: { mode: "hundreds", h: y },
          hints: ["Centuries are numbered one more than their first digits.", `${y} + 1 = ${y + 1}.`], steps: [`${y} + 1 = ${c}, so it is **the ${ord(c)} century**.`] };
      }
      if (level === 4) {
        const c = y, lo = (c - 1) * 100 + 1, hi = c * 100;
        const o = choiceOut(r, `${lo} to ${hi}`, [`${lo + 100} to ${hi + 100}`, `${lo - 100} to ${hi - 100}`, `${lo + 1000} to ${hi + 1000}`], 4);
        return { q: `Which years make up **the ${ord(c)} century**?`, ...o, data: { mode: "range", c },
          hints: ["The 1st century is years 1 to 100.", `The ${ord(c)} century ends with year ${c}00.`], steps: [`The ${ord(c)} century runs from **${lo} to ${hi}**.`] };
      }
      const c = Math.ceil(y / 100);
      const o = choiceOut(r, `the ${ord(c)} century`, [`the ${ord(c - 1)} century`, `the ${ord(c + 1)} century`, `the ${ord(c + 2)} century`], level === 1 ? 3 : 4);
      return { q: `In which century is the year **${y}**${y < 1000 ? " CE" : ""}?`, ...o, data: { mode: "which", y },
        hints: ["Drop the last two digits, then add 1.", `${Math.floor(y / 100)} + 1 = ${Math.floor(y / 100) + 1}.`], steps: [`${y} → ${Math.floor(y / 100)} + 1 = ${c}: **the ${ord(c)} century**.`] };
    }
    const good = (y) => !(y >= 1900 && y <= 1909) && !(y >= 2000 && y <= 2009);
    let y = L(level, [r.int(1910, 1999), r.int(1610, 1899), r.int(1610, 1999), 0, 0]);
    while (level <= 3 && !good(y)) y += 10;
    if (level === 1 || level === 2) {
      const d = y - (y % 10);
      const o = choiceOut(r, `the ${d}s`, [`the ${d - 10}s`, `the ${d + 10}s`, `the ${d - 100}s`, `the ${d + 100}s`].filter((x) => !/the (190|200)0s/.test(x)), level === 1 ? 3 : 4);
      return { q: `In which **decade** is the year **${y}**?`, ...o, data: { mode: "decade", y },
        hints: ["Change the last digit to 0 and add an s.", `${y} → ${d}`], steps: [`${y} is between ${d} and ${d + 9}, so it is in **the ${d}s**.`] };
    }
    if (level === 3) {
      const d = y - (y % 10);
      const ans = String(d + r.int(0, 9));
      const o = choiceOut(r, ans, [String(d - r.int(1, 9)), String(d + 10 + r.int(0, 9)), String(d + 100 + r.int(0, 9)), String(d - 10 + r.int(0, 9))], 4);
      return { q: `Which year is in **the ${d}s**?`, ...o, data: { mode: "member", d },
        hints: [`The ${d}s run from ${d} to ${d + 9}.`, "Find the year that starts with the same first three digits."], steps: [`**${ans}** is between ${d} and ${d + 9}.`] };
    }
    if (level === 4) {
      const n = r.int(2, 9);
      return { q: `How many years are in **${n} decades**?`, a: num(n * 10, { unit: "years" }), unit: "years", keypad: "num", data: { mode: "years", n },
        hints: ["One decade is 10 years.", `${n} × 10`], steps: [`${n} × 10 = **${n * 10}** years.`] };
    }
    const a = r.int(170, 199) * 10, n = r.int(2, 8), b = a + n * 10;
    return { q: `How many **decades** are there from the start of ${a} to the start of ${b}?`, a: num(n, { unit: "decades" }), unit: "decades", keypad: "num", data: { mode: "between", a, b },
      hints: [`First find the years: ${b} − ${a}.`, "Divide by 10."], steps: [`${b} − ${a} = ${b - a} years.`, `${b - a} ÷ 10 = **${n}** decades.`] };
  },
};

/* ----------------------------------------------------------------- coordinates comparison (Grade 5) */
const latS = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "N" : "S"}`);
const lonS = (v) => (v === 0 ? "0°" : `${Math.abs(v)}°${v > 0 ? "E" : "W"}`);
G["soc.coordCompare"] = {
  lesson: "**Latitude** tells how far north or south of the equator a place is (0° at the equator, up to 90°N or 90°S at the poles). **Longitude** tells how far east or west of the prime meridian it is (0° up to 180°E or 180°W).\n\nThe bigger a north latitude, the farther north the place is. For south latitudes, a bigger number means farther **south**. A place at 10°S is farther north than a place at 40°S.\n\nTo find how many degrees apart two latitudes are: subtract if both are N (or both S); **add** if one is N and one is S. 20°N and 15°S are 35° apart.\n\nIn these questions, all places are labelled points on a practice map, not real cities.",
  gen(r, level) {
    const n = L(level, [3, 4, 4, 4, 4]);
    const lats = distinctInts(r, n, -12, 12).map((x) => x * 5), lonBase = r.int(-10, 4) * 10;
    const lons = distinctInts(r, n, 0, 12).map((x) => lonBase + x * 5);
    const names = ["A", "B", "C", "D"].slice(0, n).map((x) => "Point " + x);
    const pts = names.map((nm, i) => ({ name: nm, lat: lats[i], lon: lons[i] }));
    const visual = { type: "table", head: ["Place", "Latitude", "Longitude"], rows: pts.map((t) => [t.name, latS(t.lat), lonS(t.lon)]) };
    const qt = L(level, ["north", "south", "east", "hemi", "apart"]);
    const data = { pts, qt };
    if (qt === "north" || qt === "south" || qt === "east") {
      const key = qt === "east" ? "lon" : "lat";
      const best = qt === "south" ? pts.reduce((a, b) => (b.lat < a.lat ? b : a)) : pts.reduce((a, b) => (b[key] > a[key] ? b : a));
      const o = choiceOut(r, best.name, names, n);
      return { q: `Which place is farthest **${qt}**?`, ...o, visual, data,
        hints: [qt === "east" ? "East longitudes grow going east; for west longitudes a smaller number is farther east." : "Northern latitudes (N) are north of the equator; southern (S) are south of it.", qt === "south" ? "The largest S value is farthest south." : qt === "north" ? "The largest N value is farthest north." : "Compare the longitudes as positions on a number line (W is negative)."],
        steps: [`**${best.name}** (${latS(best.lat)}, ${lonS(best.lon)}) is farthest ${qt}.`] };
    }
    if (qt === "hemi") {
      const t = r.pick(pts.filter((x) => x.lat !== 0 && x.lon !== 0).length ? pts.filter((x) => x.lat !== 0 && x.lon !== 0) : pts);
      if (t.lat === 0) t.lat = 5; if (t.lon === 0) t.lon = 5;
      visual.rows = pts.map((x) => [x.name, latS(x.lat), lonS(x.lon)]);
      const ans = `${t.lat > 0 ? "Northern" : "Southern"} and ${t.lon > 0 ? "Eastern" : "Western"}`;
      const o = choiceOut(r, ans, ["Northern and Eastern", "Northern and Western", "Southern and Eastern", "Southern and Western"], 4);
      return { q: `In which two hemispheres is **${t.name}**?`, ...o, visual, data: { pts, qt, t: t.name },
        hints: ["N latitude = Northern Hemisphere; S = Southern.", "E longitude = Eastern Hemisphere; W = Western."], steps: [`${t.name} is at ${latS(t.lat)}, ${lonS(t.lon)}: **${ans}**.`] };
    }
    let [P, Q] = r.sample(pts, 2);
    if (Math.sign(P.lat) === Math.sign(Q.lat) && r.chance(0.6)) { Q.lat = -Q.lat || 10; if (pts.filter((x) => x.lat === Q.lat).length > 1) Q.lat += Q.lat > 0 ? 2 : -2; visual.rows = pts.map((x) => [x.name, latS(x.lat), lonS(x.lon)]); }
    const d = Math.abs(P.lat - Q.lat);
    return { q: `How many degrees of latitude apart are **${P.name}** and **${Q.name}**?`, a: num(d, { unit: "°" }), unit: "degrees", keypad: "num", visual, data: { pts, qt, P: P.name, Q: Q.name },
      hints: ["If both are N (or both S), subtract.", "If one is N and the other is S, add."], steps: [`${latS(P.lat)} and ${latS(Q.lat)} are **${d}°** apart.`] };
  },
};

/* ----------------------------------------------------------------- elections: plurality and majority (Grade 6) */
const CANDS = ["Ortiz", "Nguyen", "Okafor", "Lindqvist", "Patel", "Moreau"];
G["soc.election"] = {
  lesson: "In an election, a **plurality** means having the most votes, even if that is less than half. A **majority** means **more than half** of all the votes cast.\n\nWith two candidates, the winner always has a majority (unless there is a tie). With three or more, the winner might have only a plurality.\n\nThe smallest majority is half the total, rounded down, plus 1. With 900 votes, a majority is at least 451.\n\nExample: in a made-up race, Ortiz gets 420, Nguyen 380 and Patel 200 of 1,000 votes. Ortiz wins by plurality but has only 42%, not a majority. Some places hold a **runoff** when nobody has a majority.",
  gen(r, level) {
    const nc = L(level, [3, 3, 3, 4, 4]);
    const cands = r.sample(CANDS, nc);
    const scale = L(level, [10, 10, 25, 50, 100]);
    let votes;
    for (let t = 0; t < 50; t++) { votes = distinctInts(r, nc, 4, 40).map((x) => x * scale); if (level !== 4 || 2 * Math.max(...votes) <= votes.reduce((s, x) => s + x, 0)) break; }
    if (level === 4 && 2 * Math.max(...votes) > votes.reduce((s, x) => s + x, 0)) votes = [12, 11, 10, 9].map((x) => x * scale);
    const total = votes.reduce((s, x) => s + x, 0);
    const top = Math.max(...votes), win = cands[votes.indexOf(top)];
    const visual = { type: "table", head: ["Candidate", "Votes"], rows: cands.map((c, i) => [c, commas(votes[i])]) };
    const stem = "Results of a made-up election for town council:";
    const qt = L(level, ["winner", "total", "majority", "need", "share"]);
    const data = { cands, votes, qt };
    if (qt === "winner") { const o = choiceOut(r, win, cands, nc); return { q: `${stem}\n\nWho won by **plurality** (most votes)?`, ...o, visual, data, hints: ["Plurality = the most votes.", "Find the largest number."], steps: [`**${win}** has the most votes (${commas(top)}).`] }; }
    if (qt === "total") return { q: `${stem}\n\nHow many votes were cast in all?`, a: num(total), keypad: "num", visual, data, hints: ["Add every candidate's votes.", votes.map(commas).join(" + ")], steps: [`${votes.map(commas).join(" + ")} = **${commas(total)}**.`] };
    if (qt === "majority") {
      const yes = 2 * top > total;
      const o = choiceOut(r, yes ? "Yes, a majority" : "No, only a plurality", ["Yes, a majority", "No, only a plurality"], 2);
      return { q: `${stem}\n\nDid the winner, ${win}, get a **majority** of the votes?`, ...o, visual, data,
        hints: ["Find the total, then half of it.", "A majority is MORE than half."], steps: [`Total: ${commas(total)}; half is ${fmt(total / 2)}.`, `${win} has ${commas(top)}, which is ${yes ? "more" : "not more"} than half: **${yes ? "a majority" : "only a plurality"}**.`] };
    }
    if (qt === "need") {
      const need = Math.floor(total / 2) + 1 - top;
      return { q: `${stem}\n\nNobody has a majority. How many **more** votes would ${win} have needed for a majority (if the total stayed ${commas(total)})?`, a: num(need), keypad: "num", visual, data,
        hints: ["Smallest majority = half the total rounded down, plus 1.", `Then subtract ${win}'s votes.`], steps: [`Majority: ${Math.floor(total / 2)} + 1 = ${Math.floor(total / 2) + 1}.`, `${Math.floor(total / 2) + 1} − ${commas(top)} = **${commas(need)}**.`] };
    }
    const v = r1((top / total) * 100);
    return { q: `${stem}\n\nWhat percent of the votes did the winner get? Round to the nearest tenth.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data,
      hints: ["Percent = winner's votes ÷ total × 100.", `First find the total: ${commas(total)}.`], steps: [`${commas(top)} ÷ ${commas(total)} × 100 ≈ **${fmt(v)}%**.`] };
  },
};

/* ----------------------------------------------------------------- town budget (Grade 6) */
const BUDGET = ["schools", "roads", "police", "fire department", "parks", "library", "water system"];
G["soc.budget"] = {
  lesson: "Governments collect money, mostly through **taxes**, and spend it on **public services** that everyone shares, such as schools, roads, parks and fire protection. A plan for collecting and spending money is a **budget**.\n\nBudgets are often shown as a **circle graph** where each slice is a percent of the total. All the slices add up to 100%.\n\nTo find how many dollars go to one service, multiply the total budget by its percent: 30% of \\$2,000,000 is 0.30 × 2,000,000 = \\$600,000.\n\nThe town budgets in these questions are made-up examples.",
  gen(r, level) {
    const k = L(level, [3, 4, 4, 5, 5]);
    const labels = r.sample(BUDGET, k);
    let pcts;
    for (let t = 0; t < 100; t++) { const cuts = distinctInts(r, k - 1, 1, 19).map((x) => x * 5).sort((a, b) => a - b); pcts = [...cuts, 100].map((c, i, a) => c - (i ? a[i - 1] : 0)); if (new Set(pcts).size === k) break; }
    const total = L(level, [1, 2, 5, 8, 12]) * 1000000;
    const qt = L(level, ["largest", "missing", "amount", "diff", "amount"]);
    const i = r.int(0, k - 1); let j = (i + 1 + r.int(0, k - 2)) % k;
    const show = qt === "missing" ? { type: "table", head: ["Service", "Percent"], rows: labels.map((l, t) => [l, t === i ? "?" : pcts[t] + "%"]) } : { type: "pie", labels: labels.map((l, t) => `${l} ${pcts[t]}%`), values: pcts };
    const stem = `A made-up town plans to spend ${usd(total)} this year.`;
    const data = { labels, pcts, total, qt, i, j };
    if (qt === "largest") { const t = labels[pcts.indexOf(Math.max(...pcts))]; const o = choiceOut(r, t, labels, k); return { q: `${stem} Which service gets the **largest share**?`, ...o, visual: show, data, hints: ["The biggest slice has the biggest percent.", "Compare the percents."], steps: [`**${t}** has the largest percent (${Math.max(...pcts)}%).`] }; }
    if (qt === "missing") return { q: `${stem} The table shows each service's share. What percent goes to **${labels[i]}**?`, a: num(pcts[i], { unit: "%" }), unit: "%", keypad: "num", visual: show, data,
      hints: ["All parts of a budget add up to 100%.", "Add the known percents and subtract from 100."], steps: [`100 − (${pcts.filter((_, t) => t !== i).join(" + ")}) = **${pcts[i]}%**.`] };
    if (qt === "amount") { const v = total * pcts[i] / 100; return { q: `${stem} How many dollars go to **${labels[i]}**?`, a: money(v), keypad: "money", prompt: "\\$", visual: show, data,
      hints: [`${labels[i]} gets ${pcts[i]}%.`, `${pcts[i]}% of ${usd(total)} = ${fmt(pcts[i] / 100)} × ${commas(total)}.`], steps: [`${fmt(pcts[i] / 100)} × ${commas(total)} = **${usd(v)}**.`] }; }
    const d = Math.abs(pcts[i] - pcts[j]) * total / 100;
    return { q: `${stem} How many more dollars go to the bigger of **${labels[i]}** and **${labels[j]}** than to the smaller?`, a: money(d), keypad: "money", prompt: "\\$", visual: show, data,
      hints: ["Find the difference in percents first.", `Then take that percent of ${usd(total)}.`], steps: [`${Math.max(pcts[i], pcts[j])}% − ${Math.min(pcts[i], pcts[j])}% = ${Math.abs(pcts[i] - pcts[j])}%.`, `${Math.abs(pcts[i] - pcts[j])}% of ${usd(total)} = **${usd(d)}**.`] };
  },
};

/* ----------------------------------------------------------------- map ratio scales (Grade 7) */
G["soc.mapRatio"] = {
  lesson: "Many maps give their scale as a **ratio**, like **1:50,000**. This means 1 unit on the map stands for 50,000 of the same units on the ground.\n\nSo 1 cm on a 1:50,000 map is 50,000 cm = 500 m = 0.5 km in real life. Remember: 100 cm = 1 m and 100,000 cm = 1 km.\n\nTo find a real distance: map distance × scale number, then convert units. To go the other way: real distance (in cm) ÷ scale number.\n\nA **large-scale** map (like 1:10,000) shows a small area in great detail; a **small-scale** map (like 1:5,000,000) shows a big area with less detail. The smaller the number after the colon, the larger the scale.",
  gen(r, level) {
    if (level === 5) {
      const ns = r.sample([10000, 25000, 50000, 100000, 250000, 1000000, 5000000], 3);
      const best = Math.min(...ns);
      const labs = ns.map((x) => "1:" + commas(x));
      const o = choiceOut(r, "1:" + commas(best), labs, 3);
      return { q: "Which map scale shows the **most detail** (the largest scale)?", ...o, data: { mode: "detail", ns },
        hints: ["Large scale = small area shown in more detail.", "Look for the smallest number after the colon."], steps: [`**1:${commas(best)}** has the smallest ratio number, so it shows the most detail.`] };
    }
    const n = L(level, [100000, r.pick([25000, 50000, 200000, 250000]), r.pick([50000, 100000, 250000]), r.pick([500000, 1000000, 2000000]), 0]);
    if (level === 3) {
      const km = r.int(1, 12) * n / 100000 * r.pick([1, 2]);
      const cm = km * 100000 / n;
      return { q: `On a map with a scale of **1:${commas(n)}**, how many centimetres long is a real distance of **${fmt(km)} km**?`, a: num(cm, { unit: "cm" }), unit: "cm", keypad: "num", data: { mode: "toMap", n, km },
        hints: ["Change km to cm: 1 km = 100,000 cm.", `Then divide by ${commas(n)}.`], steps: [`${fmt(km)} km = ${commas(km * 100000)} cm.`, `${commas(km * 100000)} ÷ ${commas(n)} = **${fmt(cm)} cm**.`] };
    }
    const cm = level === 4 ? r.int(2, 12) / 2 : r.int(2, 15);
    const km = cm * n / 100000;
    return { q: `On a map with a scale of **1:${commas(n)}**, two villages are **${fmt(cm)} cm** apart. How far apart are they in real life, in kilometres?`, a: num(km, { unit: "km" }), unit: "km", keypad: "num", data: { mode: "toReal", n, cm },
      hints: [`1 cm on the map = ${commas(n)} cm on the ground = ${fmt(n / 100000)} km.`, `Multiply ${fmt(cm)} by ${fmt(n / 100000)}.`], steps: [`${fmt(cm)} × ${commas(n)} = ${commas(cm * n)} cm.`, `${commas(cm * n)} cm ÷ 100,000 = **${fmt(km)} km**.`] };
  },
};

/* ----------------------------------------------------------------- percent change (Grade 7) */
const TOWNS = ["Ashford", "Bellmont", "Clearwater", "Dunmore", "Elmwood", "Granton", "Hillsdale", "Kingsbridge"];
G["soc.pctChange"] = {
  lesson: "Geographers compare how places grow or shrink using **percent change**:\n\npercent change = (new − old) ÷ old × 100\n\nA positive result is growth; a negative result is a decline. Always divide by the **old** (starting) value.\n\nExample: a town grows from 20,000 to 23,000 people. The change is 3,000, and 3,000 ÷ 20,000 × 100 = **15%** growth.\n\nTo go forward, multiply: a town of 40,000 that grows 5% will have 40,000 × 1.05 = 42,000 people. The towns in these problems are invented.",
  gen(r, level) {
    const town = r.pick(TOWNS);
    const old = r.int(4, 60) * 1000;
    const pct = L(level, [0, r.pick([5, 10, 20, 25, 50]), -r.pick([5, 10, 20, 25]), 0, r.pick([4, 6, 8, 12, 15, -6, -8])]);
    if (level === 1) { const nw = old + r.int(1, 9) * 500; return { q: `${town} had ${commas(old)} people in 2000 and ${commas(nw)} people in 2020. By how many people did it grow?`, a: num(nw - old), keypad: "num", data: { mode: "amount", old, nw },
      hints: ["Growth = new − old.", `${commas(nw)} − ${commas(old)}`], steps: [`${commas(nw)} − ${commas(old)} = **${commas(nw - old)}**.`] }; }
    if (level === 4) { const nw = old + r.int(-30, 60) * 97 + 13; const v = r1(((nw - old) / old) * 100); return { q: `${town}'s population changed from ${commas(old)} to ${commas(nw)}. What was the percent change? Round to the nearest tenth (negative for a decrease).`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", data: { mode: "pct", old, nw },
      hints: ["(new − old) ÷ old × 100", `(${commas(nw)} − ${commas(old)}) ÷ ${commas(old)} × 100`], steps: [`${commas(nw - old)} ÷ ${commas(old)} × 100 ≈ **${fmt(v)}%**.`] }; }
    if (level === 5) { const nw = Math.round(old * (1 + pct / 100)); return { q: `${town} has ${commas(old)} people. If its population ${pct > 0 ? "grows" : "shrinks"} by ${Math.abs(pct)}%, how many people will it have?`, a: num(nw), keypad: "num", data: { mode: "forward", old, pct },
      hints: [`Find ${Math.abs(pct)}% of ${commas(old)}.`, pct > 0 ? "Add it to the old population." : "Subtract it from the old population."], steps: [`${Math.abs(pct)}% of ${commas(old)} = ${commas(Math.abs(nw - old))}.`, `${commas(old)} ${pct > 0 ? "+" : "−"} ${commas(Math.abs(nw - old))} = **${commas(nw)}**.`] }; }
    const nw = old * (1 + pct / 100);
    return { q: `${town}'s population went from ${commas(old)} to ${commas(nw)}. What was the percent change? (Use a negative number for a decrease.)`, a: num(pct, { unit: "%" }), unit: "%", keypad: "num", data: { mode: "pct", old, nw },
      hints: ["Find the change: new − old.", "Divide by the old population and multiply by 100."], steps: [`${commas(nw)} − ${commas(old)} = ${commas(nw - old)}.`, `${commas(nw - old)} ÷ ${commas(old)} × 100 = **${pct}%**.`] };
  },
};

/* ----------------------------------------------------------------- vote thresholds (Grade 8) */
const RULES = { majority: ["a simple majority (more than half)", (n) => Math.floor(n / 2) + 1], twothirds: ["two-thirds", (n) => Math.ceil((2 * n) / 3)],
  threefifths: ["three-fifths", (n) => Math.ceil((3 * n) / 5)], threefourths: ["three-fourths", (n) => Math.ceil((3 * n) / 4)] };
const BODIES = ["city council", "state senate", "school board", "student congress", "national assembly", "club committee"];
G["soc.voteThreshold"] = {
  lesson: "Different decisions need different numbers of votes. A **simple majority** is more than half. A **supermajority** is a larger share, such as **two-thirds** or **three-fifths**, used for big decisions.\n\nIn the U.S., Congress needs a **two-thirds** vote in each house to override a presidential veto or to propose a constitutional amendment, and **three-fourths** of the states (38 of 50) must ratify an amendment.\n\nTo find the smallest number of votes that meets a fraction of all members, multiply and **round up** if the answer is not whole: two-thirds of 100 is 66.67, so 67 votes are needed. For a simple majority, take half, round down, and add 1.\n\nThe bodies in these questions are made-up examples where the rule counts **all members**.",
  gen(r, level) {
    const body = r.pick(BODIES);
    const n = L(level, [r.int(5, 40), r.int(9, 120), r.int(20, 200), r.int(20, 200), r.int(20, 200)]);
    const rule = L(level, ["majority", "twothirds", r.pick(["threefifths", "threefourths"]), r.pick(["majority", "twothirds", "threefifths", "threefourths"]), r.pick(["twothirds", "threefifths", "threefourths"])]);
    const [rname, f] = RULES[rule];
    const need = f(n);
    if (level <= 3) return { q: `A made-up ${body} has **${n}** members. A motion needs **${rname}** of all members to pass. What is the smallest number of "yes" votes that passes it?`, a: num(need), keypad: "num", data: { mode: "need", n, rule },
      hints: [rule === "majority" ? "Half of the members, rounded down, plus 1." : `Multiply ${n} by the fraction.`, rule === "majority" ? `${n} ÷ 2 = ${fmt(n / 2)}` : "If the result is not a whole number, round up."],
      steps: [rule === "majority" ? `${Math.floor(n / 2)} + 1 = **${need}**.` : `${n} × ${rname} = ${fmt(n * { twothirds: 2 / 3, threefifths: 3 / 5, threefourths: 3 / 4 }[rule], 2)} → **${need}**.`] };
    const yes = Math.max(0, Math.min(n, need + r.int(-4, 3)));
    if (level === 4) {
      const ok = yes >= need;
      const o = choiceOut(r, ok ? "It passes" : "It fails", ["It passes", "It fails"], 2);
      return { q: `A made-up ${body} has **${n}** members. A motion needs **${rname}** of all members. It gets **${yes}** yes votes. Does it pass?`, ...o, data: { mode: "pass", n, rule, yes },
        hints: ["First find the smallest number of votes needed.", "Compare it with the yes votes."], steps: [`Needed: ${need}. Yes votes: ${yes}.`, `**${ok ? "It passes" : "It fails"}**.`] };
    }
    const y2 = Math.min(yes, need - 1 - r.int(0, 3));
    const more = need - Math.max(0, y2);
    return { q: `A made-up ${body} has **${n}** members and needs **${rname}** of all members to pass a change. So far **${Math.max(0, y2)}** members support it. How many more supporters are needed?`, a: num(more), keypad: "num", data: { mode: "more", n, rule, yes: Math.max(0, y2) },
      hints: ["Find the votes needed first (round up if needed).", "Subtract the current supporters."], steps: [`Needed: ${need}.`, `${need} − ${Math.max(0, y2)} = **${more}**.`] };
  },
};

/* ----------------------------------------------------------------- exchange rates (Grade 8) */
const CURR = [["zed", "zeds"], ["lumo", "lumos"], ["crona", "cronas"], ["pell", "pells"]];
G["soc.exchange"] = {
  lesson: "Countries use different **currencies**. An **exchange rate** tells how much of one currency you get for another. If 1 dollar = 20 zeds, then 5 dollars = 100 zeds, and 60 zeds = 3 dollars.\n\nDollars → other currency: **multiply** by the rate. Other currency → dollars: **divide** by the rate.\n\nIf the rate changes so that 1 dollar buys **more** of the other currency, the dollar has **strengthened** (appreciated); trips abroad get cheaper for Americans, and American exports get pricier for foreign buyers.\n\nThe currencies here (zeds, lumos...) are invented, so the rates are just examples.",
  gen(r, level) {
    const [one, many] = r.pick(CURR);
    if (level === 5) {
      const r1v = r.int(8, 40), r2v = r1v + r.nz(-6, 6);
      const ans = r2v > r1v ? "The dollar strengthened" : "The dollar weakened";
      const o = choiceOut(r, ans, ["The dollar strengthened", "The dollar weakened", "No change in value"], 3);
      return { q: `Last year 1 U.S. dollar bought ${r1v} ${many}. This year 1 dollar buys ${r2v} ${many}. What happened to the value of the dollar compared with the ${one}?`, ...o, data: { mode: "strength", r1: r1v, r2: r2v },
        hints: ["Does one dollar buy more or fewer " + many + " now?", "Buying more means the dollar is stronger."], steps: [`${r2v} is ${r2v > r1v ? "more" : "fewer"} ${many} than ${r1v}: **${ans.toLowerCase()}**.`] };
    }
    const rate = level === 3 ? r.int(11, 49) / 10 : r.int(2, 30);
    if (level === 1) { const d = r.int(2, 40); return { q: `Suppose 1 U.S. dollar = ${rate} ${many}. How many ${many} do you get for ${usd(d)}?`, a: num(d * rate, { unit: many }), unit: many, keypad: "num", data: { mode: "toF", rate, amt: d },
      hints: ["Dollars → " + many + ": multiply.", `${d} × ${rate}`], steps: [`${d} × ${rate} = **${commas(d * rate)}** ${many}.`] }; }
    if (level === 2 || level === 3) {
      const d = level === 2 ? r.int(2, 40) : r.int(4, 80);
      const f = level === 2 ? d * rate : r.int(20, 400);
      const v = r2(f / rate);
      return { q: `Suppose 1 U.S. dollar = ${fmt(rate)} ${many}. A souvenir costs ${commas(f)} ${many}. How much is that in dollars?${level === 3 ? " Round to the nearest cent." : ""}`, a: money(v), keypad: "money", prompt: "\\$", data: { mode: "toD", rate, amt: f },
        hints: [`${cap(many)} → dollars: divide by ${fmt(rate)}.`, `${commas(f)} ÷ ${fmt(rate)}`], steps: [`${commas(f)} ÷ ${fmt(rate)} ≈ **${usd(v, true)}**.`] };
    }
    const priceF = r.int(5, 60) * rate, home = r.int(4, 70);
    const dollars = priceF / rate;
    if (dollars === home) return this.gen(r, level);
    const ans = dollars < home ? `Abroad (${usd(dollars)})` : `At home (${usd(home)})`;
    const o = choiceOut(r, ans, [`Abroad (${usd(dollars)})`, `At home (${usd(home)})`], 2);
    return { q: `Suppose 1 U.S. dollar = ${rate} ${many}. The same jacket costs ${commas(priceF)} ${many} abroad or ${usd(home)} at home. Where is it cheaper?`, ...o, data: { mode: "compare", rate, priceF, home },
      hints: ["Convert the foreign price to dollars first.", `${commas(priceF)} ÷ ${rate}`], steps: [`${commas(priceF)} ÷ ${rate} = ${usd(dollars)}.`, `Cheaper: **${ans}**.`] };
  },
};

/* ----------------------------------------------------------------- UTC offsets (Grade 9) */
export function clock12(mins) { const m = ((mins % 1440) + 1440) % 1440; const h = Math.floor(m / 60); return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; }
const offS = (o) => { const s = o < 0 ? "−" : "+"; const a = Math.abs(o); return `UTC${s}${Math.floor(a)}${a % 1 ? ":" + String(Math.round((a % 1) * 60)).padStart(2, "0") : ""}`; };
G["soc.utc"] = {
  lesson: "Clocks around the world are set relative to **Coordinated Universal Time (UTC)**. A place on **UTC+3** is 3 hours ahead of UTC; a place on **UTC−5** is 5 hours behind.\n\nTo convert a time from place A to place B: find the difference **offset B − offset A** and add it to A's time. From UTC−5 to UTC+3 the difference is +8 hours.\n\nIf the new time passes midnight, the **date changes**: add a day going forward past midnight, or go back a day if you pass midnight backward.\n\nFor travel: arrival time (local) = departure time + flight length + time-zone difference. A few places use half-hour offsets, like UTC+5:30. The cities in these questions are labelled only by their offsets.",
  gen(r, level) {
    const offs = level === 5 ? [-8, -5, -3.5, 0, 1, 3, 4.5, 5.5, 9.5, 10] : [-10, -8, -7, -6, -5, -4, -3, 0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 12];
    let [oa, ob] = r.sample(offs, 2);
    const diff = ob - oa;
    if (level === 1) return { q: `City A uses **${offS(oa)}** and City B uses **${offS(ob)}**. How many hours ahead of City A is City B? (Negative if City B is behind.)`, a: num(diff, { unit: "hours" }), unit: "hours", keypad: "num", data: { mode: "diff", oa, ob },
      hints: ["Difference = B's offset − A's offset.", `${ob} − (${oa})`], steps: [`${ob} − (${oa}) = **${fmt(diff)}** hours.`] };
    const day = r.int(0, 6);
    let t = r.int(0, 47) * 30;
    if (level === 2) { const lo = Math.max(0, -diff * 60), hi = Math.min(1410, 1410 - diff * 60); t = lo + Math.floor(r() * ((hi - lo) / 30 + 1)) * 30; }
    const dur = level === 4 ? r.int(2, 14) * 60 + r.pick([0, 30]) : 0;
    const totalB = t + dur + diff * 60;
    const dShift = Math.floor(totalB / 1440);
    const ansDay = WEEKDAYS[(((day + dShift) % 7) + 7) % 7];
    const ans = level === 2 ? clock12(totalB) : `${ansDay}, ${clock12(totalB)}`;
    const wr = level === 2 ? [clock12(t - diff * 60), clock12(totalB + 60), clock12(totalB - 60), clock12(t)]
      : [`${WEEKDAYS[(day + dShift + 1) % 7]}, ${clock12(totalB)}`, `${WEEKDAYS[(((day + dShift - 1) % 7) + 7) % 7]}, ${clock12(totalB)}`, `${ansDay}, ${clock12(t + dur - diff * 60)}`, `${WEEKDAYS[day]}, ${clock12(t + dur)}`];
    const o = choiceOut(r, ans, wr, 4);
    const when = level === 2 ? clock12(t) : `${WEEKDAYS[day]} at ${clock12(t)}`;
    const q = level === 4
      ? `A flight leaves City A (**${offS(oa)}**) on ${when} local time and flies for **${Math.floor(dur / 60)} h${dur % 60 ? " 30 min" : ""}**. City B uses **${offS(ob)}**. What is the local time in City B when it lands?`
      : `It is ${when} in City A (**${offS(oa)}**). What is the local ${level === 2 ? "time" : "day and time"} in City B (**${offS(ob)}**)?`;
    return { q, ...o, data: { mode: level === 2 ? "time" : level === 4 ? "flight" : "dayTime", oa, ob, t, day, dur },
      hints: [`City B is ${fmt(Math.abs(diff))} hours ${diff >= 0 ? "ahead of" : "behind"} City A.`, level === 4 ? "Add the flight time first (City A clock), then adjust for the time difference." : "Watch for passing midnight: the day changes."],
      steps: [level === 4 ? `Landing on City A's clock: ${clock12(t + dur)}${t + dur >= 1440 ? " (next day)" : ""}.` : `Shift by ${diff >= 0 ? "+" : "−"}${fmt(Math.abs(diff))} hours.`, `**${ans}**.`] };
  },
};

/* ----------------------------------------------------------------- demography (Grade 9) */
G["soc.demog"] = {
  lesson: "Demographers describe populations with **rates per 1,000 people**. The **crude birth rate** is births ÷ population × 1,000; the **crude death rate** is deaths ÷ population × 1,000.\n\nThe **rate of natural increase** in percent is (birth rate − death rate) ÷ 10. A birth rate of 18 and a death rate of 8 give (18 − 8) ÷ 10 = 1.0% growth per year (ignoring migration).\n\nThe **dependency ratio** compares people usually too young or too old to work with people of working age: (ages 0-14 + ages 65+) ÷ (ages 15-64) × 100. A high ratio means each worker supports more dependents.\n\nThe **percent urban** is the share of people living in cities. All countries here are invented.",
  gen(r, level) {
    const c = r.pick(["Country X", "Country Y", "Country Z", "Northland", "Southland"]);
    if (level === 1 || level === 2) {
      const pop = r.int(2, 90) * 100000, rate = level === 1 ? r.int(8, 40) : r.int(50, 200) / 10;
      const ev = Math.round(pop * rate / 1000);
      const what = level === 1 ? "births" : "deaths";
      const v = r1((ev / pop) * 1000);
      return { q: `${c} has ${commas(pop)} people and had ${commas(ev)} ${what} last year. What is its crude ${level === 1 ? "birth" : "death"} rate per 1,000 people? Round to the nearest tenth.`, a: num(v, { tol: 0.05 }), keypad: "num", data: { mode: "rate", pop, ev },
        hints: [`Rate = ${what} ÷ population × 1,000.`, `${commas(ev)} ÷ ${commas(pop)} × 1,000`], steps: [`${commas(ev)} ÷ ${commas(pop)} × 1,000 ≈ **${fmt(v)}**.`] };
    }
    if (level === 3) {
      const b = r.int(8, 45), d = r.int(5, 15);
      const v = (b - d) / 10;
      return { q: `${c} has a crude birth rate of ${b} and a crude death rate of ${d} (per 1,000). What is its rate of natural increase, in percent?`, a: num(v, { unit: "%" }), unit: "%", keypad: "num", data: { mode: "rni", b, d },
        hints: ["Subtract the death rate from the birth rate.", "Divide by 10 to turn 'per 1,000' into a percent."], steps: [`(${b} − ${d}) ÷ 10 = **${fmt(v)}%**.`] };
    }
    if (level === 4) {
      const y = r.int(10, 45) * 100000, w = r.int(40, 120) * 100000, o = r.int(3, 30) * 100000;
      const v = r1(((y + o) / w) * 100);
      return { q: `${c} has ${commas(y)} people aged 0-14, ${commas(w)} aged 15-64 and ${commas(o)} aged 65 and over. What is its dependency ratio? Round to the nearest tenth.`, a: num(v, { tol: 0.05 }), keypad: "num", data: { mode: "dep", y, w, o },
        hints: ["Add the young and the old.", "Divide by the working-age group and multiply by 100."], steps: [`(${commas(y)} + ${commas(o)}) ÷ ${commas(w)} × 100 ≈ **${fmt(v)}**.`] };
    }
    const pop = r.int(10, 99) * 100000, urb = Math.round(pop * r.int(20, 90) / 100 / 1000) * 1000;
    const v = r1((urb / pop) * 100);
    return { q: `${c} has ${commas(pop)} people, and ${commas(urb)} of them live in cities. What percent of the population is urban? Round to the nearest tenth.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", data: { mode: "urban", pop, urb },
      hints: ["Percent = part ÷ whole × 100.", `${commas(urb)} ÷ ${commas(pop)} × 100`], steps: [`${commas(urb)} ÷ ${commas(pop)} × 100 ≈ **${fmt(v)}%**.`] };
  },
};

/* ----------------------------------------------------------------- ranked-choice rounds (Grade 10) */
const RC = ["Ames", "Brook", "Cruz", "Diaz"];
export function rcvRun(profile, cands) {
  const total = profile.reduce((s, b) => s + b.n, 0);
  let alive = cands.slice();
  const rounds = [], out = [];
  for (let k = 0; k < cands.length; k++) {
    const t = Object.fromEntries(alive.map((c) => [c, 0]));
    for (const b of profile) t[b.rank.find((c) => alive.includes(c))] += b.n;
    rounds.push(t);
    const mx = Math.max(...Object.values(t));
    if (mx * 2 > total) return { ok: true, rounds, out, winner: alive.find((c) => t[c] === mx) };
    const mn = Math.min(...Object.values(t));
    const lo = alive.filter((c) => t[c] === mn);
    if (lo.length > 1) return { ok: false };
    out.push(lo[0]); alive = alive.filter((c) => c !== lo[0]);
  }
  return { ok: false };
}
G["soc.rcvRounds"] = {
  lesson: "In **ranked-choice voting** (also called instant-runoff voting), each voter ranks the candidates: 1st choice, 2nd choice and so on.\n\n**Round 1:** count everyone's 1st choices. If a candidate has a **majority** (more than half), they win.\n\nIf not, the candidate with the **fewest** votes is eliminated. Each ballot for that candidate now counts for its **next** choice still in the race. Count again, and repeat until someone has a majority.\n\nThis can produce a different winner than plurality voting, because voters whose favourite is eliminated still help choose between the remaining candidates. The elections here are made-up examples in which every voter ranked every candidate.",
  gen(r, level) {
    for (let tries = 0; tries < 400; tries++) {
      const nc = level <= 2 ? 3 : 4;
      const cands = RC.slice(0, nc);
      const ng = L(level, [3, 4, 4, 5, 6]);
      const profile = [];
      const used = new Set();
      while (profile.length < ng) {
        const rank = r.shuffle(cands.slice());
        if (used.has(rank.join())) continue;
        used.add(rank.join()); profile.push({ n: r.int(2, 30) * (level >= 4 ? 10 : 1), rank });
      }
      const res = rcvRun(profile, cands);
      if (!res.ok || res.rounds.length < 2) continue;
      if (level >= 4 && res.rounds.length < 3 && r.chance(0.7)) continue;
      const first = res.rounds[0];
      const vals = Object.values(first);
      if (new Set(vals).size !== vals.length) continue;
      const visual = { type: "table", head: ["Voters", ...cands.map((_, i) => ord(i + 1) + " choice")], rows: profile.map((b) => [b.n, ...b.rank]) };
      const stem = "Ranked ballots from a made-up election (each row is a group of voters with the same ranking):";
      const data = { profile, cands };
      if (level === 1) {
        const x = r.pick(cands);
        return { q: `${stem}\n\nHow many **first-choice** votes does **${x}** have in round 1?`, a: num(first[x]), keypad: "num", visual, data: { ...data, mode: "first", x },
          hints: ["Look only at the 1st choice column.", `Add the voters in rows where ${x} is 1st.`], steps: [`${x}: **${first[x]}** first-choice votes.`] };
      }
      if (level === 2) {
        const o = choiceOut(r, res.out[0], cands, nc);
        return { q: `${stem}\n\nNobody has a majority in round 1. Who is **eliminated first**?`, ...o, visual, data: { ...data, mode: "out" },
          hints: ["Count each candidate's 1st-choice votes.", "The candidate with the fewest is eliminated."], steps: [`Round 1: ${Object.entries(first).map(([c, v]) => `${c} ${v}`).join(", ")}.`, `**${res.out[0]}** has the fewest.`] };
      }
      if (level === 3) {
        const alive = cands.filter((c) => c !== res.out[0]);
        const x = r.pick(alive);
        return { q: `${stem}\n\nAfter **${res.out[0]}** is eliminated, how many votes does **${x}** have in round 2?`, a: num(res.rounds[1][x]), keypad: "num", visual, data: { ...data, mode: "round2", x },
          hints: [`Ballots for ${res.out[0]} move to their next choice.`, `Count ${x}'s 1st-choice votes plus moved ballots.`], steps: [`Round 1: ${Object.entries(first).map(([c, v]) => `${c} ${v}`).join(", ")}.`, `Round 2: ${Object.entries(res.rounds[1]).map(([c, v]) => `${c} ${v}`).join(", ")}.`, `${x}: **${res.rounds[1][x]}**.`] };
      }
      if (level === 4) {
        const n = res.rounds.length;
        return { q: `${stem}\n\nHow many **rounds of counting** does it take until someone has a majority?`, a: num(n), keypad: "num", visual, data: { ...data, mode: "rounds" },
          hints: ["Count round 1; check for a majority.", "Eliminate the lowest and recount until someone has more than half."], steps: [...res.rounds.map((t, i) => `Round ${i + 1}: ${Object.entries(t).map(([c, v]) => `${c} ${v}`).join(", ")}.`), `**${n}** rounds.`] };
      }
      const o = choiceOut(r, res.winner, cands, nc);
      return { q: `${stem}\n\nWho wins under **ranked-choice voting**?`, ...o, visual, data: { ...data, mode: "winner" },
        hints: ["Eliminate the last-place candidate each round and move their ballots.", "Stop when someone has more than half of all votes."], steps: [...res.rounds.map((t, i) => `Round ${i + 1}: ${Object.entries(t).map(([c, v]) => `${c} ${v}`).join(", ")}.`), `**${res.winner}** wins with a majority.`] };
    }
    throw new Error("rcvRounds: no profile");
  },
};

/* ----------------------------------------------------------------- economic growth (Grade 10) */
G["soc.growth"] = {
  lesson: "**Economic growth** is usually measured as the percent change in **real GDP** (GDP adjusted for inflation) from one year to the next:\n\ngrowth rate = (this year − last year) ÷ last year × 100\n\nA negative growth rate means the economy shrank. Two or more quarters of shrinking output is a common rough sign of a **recession**.\n\nBecause population also grows, economists look at **real GDP per person**: GDP ÷ population. If GDP grows 3% but population grows 3% too, the average person is not better off.\n\nThe countries and numbers here are invented.",
  gen(r, level) {
    const c = r.pick(["Country A", "Country B", "Arland", "Belmar", "Corvia"]);
    if (level <= 3) {
      const y1 = level === 1 ? r.int(2, 90) * 100 : r.int(20, 900) * 10;
      const pct = level === 1 ? r.pick([1, 2, 3, 4, 5, 10]) : 0;
      const y2 = level === 1 ? y1 + (y1 * pct) / 100 : level === 2 ? y1 + r.int(1, Math.max(2, Math.floor(y1 / 15))) : y1 - r.int(1, Math.max(2, Math.floor(y1 / 20)));
      const v = level === 1 ? pct : r1(((y2 - y1) / y1) * 100);
      return { q: `${c}'s real GDP was ${commas(y1)} billion dollars last year and ${commas(y2)} billion this year. What was the growth rate?${level > 1 ? " Round to the nearest tenth of a percent (negative if it shrank)." : ""}`, a: num(v, { tol: level > 1 ? 0.05 : 0, unit: "%" }), unit: "%", keypad: "num", data: { mode: "rate", y1, y2 },
        hints: ["Growth rate = (this year − last year) ÷ last year × 100.", `(${commas(y2)} − ${commas(y1)}) ÷ ${commas(y1)} × 100`], steps: [`(${commas(y2)} − ${commas(y1)}) ÷ ${commas(y1)} × 100 ≈ **${fmt(v)}%**.`] };
    }
    if (level === 4) {
      const y1 = r.int(50, 900) * 10, g = r.pick([1.5, 2, 2.5, 3, 4, -1, -2]);
      const v = r1(y1 * (1 + g / 100));
      return { q: `${c}'s real GDP is ${commas(y1)} billion dollars. If it grows by ${g}% next year, what will it be? Round to the nearest tenth of a billion.`, a: num(v, { tol: 0.05, unit: "billion" }), unit: "billion", keypad: "num", data: { mode: "next", y1, g },
        hints: [`Multiply by (1 + ${g} ÷ 100).`, `${commas(y1)} × ${fmt(1 + g / 100)}`], steps: [`${commas(y1)} × ${fmt(1 + g / 100)} ≈ **${fmt(v)}** billion.`] };
    }
    const g1 = r.int(100, 900) * 1000000000, p1 = r.int(5, 60) * 1000000;
    const g2 = Math.round(g1 * (1 + r.int(0, 60) / 1000)), p2 = Math.round(p1 * (1 + r.int(0, 40) / 1000));
    const v = r1(((g2 / p2 - g1 / p1) / (g1 / p1)) * 100);
    return { q: `${c}: last year real GDP was ${usd(g1)} with ${commas(p1)} people; this year it is ${usd(g2)} with ${commas(p2)} people. By what percent did real GDP **per person** change? Round to the nearest tenth.`,
      a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", data: { mode: "pc", g1, p1, g2, p2 },
      hints: ["Find GDP per person for each year (GDP ÷ population).", "Then find the percent change between them."], steps: [`Last year: ${usd(roundTo(g1 / p1, 2), true)}; this year: ${usd(roundTo(g2 / p2, 2), true)}.`, `Percent change ≈ **${fmt(v)}%**.`] };
  },
};

/* ----------------------------------------------------------------- progressive tax brackets (Grade 11) */
export function taxOwed(income, br) { let t = 0; for (const b of br) { const hi = b.to == null ? Infinity : b.to; if (income > b.from) t += (Math.min(income, hi) - b.from) * b.rate / 100; } return t; }
G["soc.taxBrackets"] = {
  lesson: "A **progressive income tax** charges higher rates on higher slices of income. Each rate applies only to the income **inside its bracket**, not to all of your income.\n\nExample (made-up brackets): 10% on the first \\$10,000, 20% on income from \\$10,000 to \\$40,000, and 30% above \\$40,000. Someone earning \\$50,000 pays 10% × 10,000 + 20% × 30,000 + 30% × 10,000 = 1,000 + 6,000 + 3,000 = \\$10,000.\n\nThe **marginal rate** is the rate on your next dollar (30% here). The **effective (average) rate** is total tax ÷ income = 10,000 ÷ 50,000 = 20%.\n\nA raise that moves you into a higher bracket only taxes the **extra** income at the higher rate, so you never take home less by earning more. Real tax codes are more complicated; these brackets are invented.",
  gen(r, level) {
    const a = r.pick([10000, 15000, 20000]), b = a + r.pick([20000, 30000, 40000]);
    const rates = r.pick([[10, 20, 30], [5, 15, 25], [10, 15, 25], [8, 18, 28]]);
    const br = [{ from: 0, to: a, rate: rates[0] }, { from: a, to: b, rate: rates[1] }, { from: b, to: null, rate: rates[2] }];
    const desc = `${rates[0]}% on the first ${usd(a)}, ${rates[1]}% on income from ${usd(a)} to ${usd(b)}, and ${rates[2]}% on income above ${usd(b)}`;
    const income = L(level, [r.int(2, a / 1000 - 1) * 1000, r.int(a / 1000 + 1, b / 1000 - 1) * 1000, r.int(b / 1000 + 1, b / 1000 + 60) * 1000, r.int(a / 1000 + 1, b / 1000 + 60) * 1000, r.int(b / 1000 + 1, b / 1000 + 60) * 1000]);
    const tax = taxOwed(income, br);
    const visual = { type: "table", head: ["Taxable income", "Rate"], rows: [[`\\$0 to ${usd(a)}`, rates[0] + "%"], [`${usd(a)} to ${usd(b)}`, rates[1] + "%"], [`over ${usd(b)}`, rates[2] + "%"]] };
    const stem = `A made-up country taxes income at ${desc}.`;
    const data = { br, income };
    if (level <= 3) return { q: `${stem} How much tax does someone with ${usd(income)} of taxable income owe?`, a: money(tax), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "tax" },
      hints: ["Split the income into the bracket slices.", "Multiply each slice by its own rate, then add."],
      steps: [...br.filter((x) => income > x.from).map((x) => `${x.rate}% × ${usd(Math.min(income, x.to == null ? Infinity : x.to) - x.from)} = ${usd((Math.min(income, x.to == null ? Infinity : x.to) - x.from) * x.rate / 100, true)}`), `Total: **${usd(tax, true)}**.`] };
    if (level === 4) { const v = r1((tax / income) * 100); return { q: `${stem} What is the **effective (average) tax rate** for someone with ${usd(income)} of taxable income? Round to the nearest tenth of a percent.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data: { ...data, mode: "eff" },
      hints: ["First find the total tax owed bracket by bracket.", "Effective rate = tax ÷ income × 100."], steps: [`Tax = ${usd(tax, true)}.`, `${fmt(tax)} ÷ ${commas(income)} × 100 ≈ **${fmt(v)}%**.`] }; }
    const raise = r.int(1, 9) * 500;
    const extra = taxOwed(income + raise, br) - tax;
    return { q: `${stem} Someone earning ${usd(income)} gets a raise of ${usd(raise)}. How much **extra** tax will they owe?`, a: money(extra), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "raise", raise },
      hints: ["The extra income is taxed at the marginal rate (the top bracket it falls in).", `Both incomes are above ${usd(b)}.`], steps: [`${rates[2]}% × ${usd(raise)} = **${usd(extra, true)}**.`] };
  },
};

/* ----------------------------------------------------------------- real vs nominal (Grade 11) */
G["soc.realNominal"] = {
  lesson: "A **nominal** amount is in the dollars of its own time. A **real** amount is adjusted for inflation so different years can be compared fairly.\n\nUsing a price index such as the CPI: value in year B dollars = value in year A × (CPI in year B ÷ CPI in year A).\n\nExample: a movie ticket cost \\$2 when the CPI was 80. Today the CPI is 300, so that \\$2 is worth 2 × 300 ÷ 80 = \\$7.50 in today's dollars.\n\nA wage that rises more slowly than prices is a **fall** in the real wage: workers can buy less. The CPI values in these questions are invented round numbers.",
  gen(r, level) {
    const [item, lo, hi] = r.pick([["a gallon of gas", 1, 4], ["a movie ticket", 2, 10], ["a loaf of bread", 1, 4], ["a pair of sneakers", 20, 70], ["a bicycle", 60, 200], ["a college textbook", 20, 90]]);
    const cA = level === 1 ? 100 : level === 2 ? r.int(30, 150) : r.int(100, 200);
    const cB = level <= 2 ? r.int(Math.max(cA + 20, 160), 320) : Math.round(cA * (1 + r.int(5, 60) / 100));
    if (level <= 2) { const p = level === 1 ? r.int(lo, hi) : r.int(lo * 2, hi * 2) / 2; const v = r2(p * cB / cA);
      return { q: `${cap(item)} cost ${usd(p, !Number.isInteger(p))} when the CPI was ${cA}. Now the CPI is ${cB}. What is that old price in today's dollars? Round to the nearest cent.`, a: money(v), keypad: "money", prompt: "\\$", data: { mode: "convert", p, cA, cB },
        hints: ["Multiply by (CPI now ÷ CPI then).", `${fmt(p)} × ${cB} ÷ ${cA}`], steps: [`${fmt(p)} × ${cB} ÷ ${cA} ≈ **${usd(v, true)}**.`] }; }
    if (level === 3) {
      const old = r.int(lo, hi), now = r.int(lo, Math.round(hi * 1.6));
      const real = old * cB / cA;
      if (Math.abs(real - now) < 0.5) return this.gen(r, level);
      const ans = real > now ? "It was more expensive back then" : "It is more expensive now";
      const o = choiceOut(r, ans, ["It was more expensive back then", "It is more expensive now"], 2);
      return { q: `${cap(item)} cost ${usd(old)} when the CPI was ${cA} and costs ${usd(now)} now, when the CPI is ${cB}. In **real** terms, when was it more expensive?`, ...o, data: { mode: "compare", old, now, cA, cB },
        hints: ["Convert the old price to today's dollars.", `${old} × ${cB} ÷ ${cA}`], steps: [`Old price in today's dollars: ${usd(roundTo(real, 2), true)}, versus ${usd(now)} now.`, `**${ans}**.`] };
    }
    const w1 = r.int(20, 80) * 1000, w2 = Math.round(w1 * (1 + r.int(5, 60) / 100) / 100) * 100;
    if (level === 4) { const v = r1(((w2 / cB) / (w1 / cA) - 1) * 100);
      return { q: `A worker's salary rose from ${usd(w1)} (CPI ${cA}) to ${usd(w2)} (CPI ${cB}). By what percent did the **real** salary change? Round to the nearest tenth (negative for a fall).`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", data: { mode: "realwage", w1, w2, cA, cB },
        hints: ["Divide each salary by its CPI to put them on the same footing.", "Then find the percent change."], steps: [`Real ratio: (${commas(w2)} ÷ ${cB}) ÷ (${commas(w1)} ÷ ${cA}) ≈ ${fmt(roundTo((w2 / cB) / (w1 / cA), 4))}.`, `Change ≈ **${fmt(v)}%**.`] }; }
    const v = Math.round(w1 * cB / cA);
    return { q: `A worker earned ${usd(w1)} when the CPI was ${cA}. Now the CPI is ${cB}. What salary would they need now just to keep the **same purchasing power**? Round to the nearest dollar.`, a: money(v), keypad: "money", prompt: "\\$", data: { mode: "keep", w1, cA, cB },
      hints: ["Scale the old salary by the change in prices.", `${commas(w1)} × ${cB} ÷ ${cA}`], steps: [`${commas(w1)} × ${cB} ÷ ${cA} ≈ **${usd(v)}**.`] };
  },
};

/* ----------------------------------------------------------------- Hamilton apportionment (Grade 12) */
export function hamilton(pops, seats) {
  const tot = pops.reduce((s, x) => s + x, 0), D = tot / seats;
  const q = pops.map((p) => p / D), lower = q.map(Math.floor);
  let left = seats - lower.reduce((s, x) => s + x, 0);
  const order = q.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  const out = lower.slice();
  for (let k = 0; k < left; k++) out[order[k][1]]++;
  return { D, q, lower, left, out, order };
}
const STATES5 = ["Avalon", "Brenton", "Calder", "Dorset", "Emberly"];
G["soc.apportion"] = {
  lesson: "**Apportionment** divides a fixed number of seats among states by population. The U.S. House of Representatives has 435 seats shared this way after each census (today a different formula, the Huntington-Hill method, is used). **Hamilton's method** is a simple classic method:\n\n1. **Standard divisor** D = total population ÷ number of seats.\n2. Each state's **standard quota** = its population ÷ D.\n3. Give each state its **lower quota** (the quota rounded down).\n4. Hand out any leftover seats one at a time to the states with the **largest decimal remainders**.\n\nExample: 10 seats, populations 5,250, 3,350 and 1,400 (total 10,000). D = 1,000; quotas 5.25, 3.35, 1.40; lower quotas 5 + 3 + 1 = 9, so 1 seat is left and goes to the largest remainder (0.40): the third state gets 2. The states here are invented.",
  gen(r, level) {
    for (let t = 0; t < 300; t++) {
      const k = L(level, [3, 3, 4, 4, 5]), seats = r.int(10, 30);
      const D = r.int(10, 99) * 100;
      const pops = [];
      for (let i = 0; i < k - 1; i++) pops.push(r.int(2 * D / 10, Math.floor(seats * D / k / 10 * 1.6)) * 10);
      const rest = seats * D - pops.reduce((s, x) => s + x, 0);
      if (rest < D) continue;
      pops.push(rest);
      const h = hamilton(pops, seats);
      const rem = h.q.map((x) => roundTo(x - Math.floor(x), 6));
      if (new Set(rem).size !== k || rem.some((x) => x < 0.01 || x > 0.99)) continue;
      if (level >= 3 && h.left < 1) continue;
      const names = STATES5.slice(0, k);
      const visual = { type: "table", head: ["State", "Population"], rows: names.map((n, i) => [n, commas(pops[i])]) };
      const stem = `A made-up country with ${k} states has **${seats}** seats in its legislature.`;
      const data = { pops, seats, names };
      if (level === 1) return { q: `${stem} What is the **standard divisor** (people per seat)?`, a: num(h.D), keypad: "num", visual, data: { ...data, mode: "D" },
        hints: ["Add all the populations.", `Divide by ${seats} seats.`], steps: [`Total = ${commas(seats * D)}.`, `${commas(seats * D)} ÷ ${seats} = **${commas(h.D)}**.`] };
      const i = r.int(0, k - 1);
      if (level === 2) { const v = r2(h.q[i]); return { q: `${stem} What is **${names[i]}'s** standard quota? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", visual, data: { ...data, mode: "quota", i },
        hints: ["Standard divisor = total ÷ seats.", `Quota = ${commas(pops[i])} ÷ divisor.`], steps: [`D = ${commas(h.D)}.`, `${commas(pops[i])} ÷ ${commas(h.D)} ≈ **${fmt(v)}**.`] }; }
      if (level === 3) return { q: `${stem} After giving every state its **lower quota** (quota rounded down), how many seats are **left over**?`, a: num(h.left), keypad: "num", visual, data: { ...data, mode: "left" },
        hints: ["Find each quota and round it down.", `Subtract their sum from ${seats}.`], steps: [`Quotas: ${h.q.map((x) => fmt(roundTo(x, 2))).join(", ")}.`, `Lower quotas sum to ${seats - h.left}; ${seats} − ${seats - h.left} = **${h.left}**.`] };
      if (level === 4) return { q: `${stem} Using **Hamilton's method**, how many seats does **${names[i]}** get?`, a: num(h.out[i]), keypad: "num", visual, data: { ...data, mode: "seats", i },
        hints: ["Lower quotas first, then leftover seats go to the largest remainders.", `Quotas: ${h.q.map((x) => fmt(roundTo(x, 2))).join(", ")}.`], steps: [`Lower quotas: ${h.lower.join(", ")}; ${h.left} seat(s) left.`, `Final seats: ${names.map((n, s) => `${n} ${h.out[s]}`).join(", ")}.`, `**${names[i]}: ${h.out[i]}**.`] };
      const last = names[h.order[h.left - 1][1]];
      const o = choiceOut(r, last, names, k);
      return { q: `${stem} Using **Hamilton's method**, which state receives the **last** leftover seat handed out (the one with the smallest remainder that still gets a seat)?`, ...o, visual, data: { ...data, mode: "lastSeat" },
        hints: ["Rank the decimal remainders of the quotas from largest to smallest.", "Leftover seats go down that list; find the last one to get a seat."], steps: [`Quotas: ${names.map((n, s) => `${n} ${fmt(roundTo(h.q[s], 3))}`).join(", ")}.`, `${h.left} leftover seat(s); the last goes to **${last}**.`] };
    }
    throw new Error("apportion: no data");
  },
};

/* ----------------------------------------------------------------- price ceilings and floors (Grade 12) */
G["soc.priceControls"] = {
  lesson: "Sometimes governments set legal limits on prices. A **price ceiling** is a maximum price (for example, rent control). A **price floor** is a minimum price (for example, a minimum wage).\n\nA ceiling only matters (is **binding**) when it is set **below** the equilibrium price; then buyers want more than sellers offer, causing a **shortage**. A floor is binding when set **above** equilibrium; then sellers offer more than buyers want, causing a **surplus**.\n\nWith demand Qd = a − bP and supply Qs = c + dP, equilibrium is where Qd = Qs. At a controlled price, shortage = Qd − Qs and surplus = Qs − Qd.\n\nThe markets in these questions are made-up linear examples.",
  gen(r, level) {
    let a, b, c, d, P;
    for (let t = 0; t < 200; t++) { b = r.int(1, 6); d = r.int(1, 6); P = r.int(4, 20); const Q = r.int(20, 120); a = Q + b * P; c = Q - d * P; if (c >= 0 || level >= 3) break; }
    const Q = a - b * P;
    const eqS = (x) => `${x < 0 ? "−" : ""}${Math.abs(x)}`;
    const dem = `Qd = ${a} − ${b}P`, sup = c >= 0 ? `Qs = ${c} + ${d}P` : `Qs = ${d}P − ${Math.abs(c)}`;
    const stem = `In a made-up market, demand is **${dem}** and supply is **${sup}**.`;
    if (level === 1) return { q: `${stem} What is the equilibrium price?`, a: num(P), keypad: "num", data: { mode: "P", a, b, c, d },
      hints: ["Set Qd = Qs.", `${a} − ${b}P = ${eqS(c)} + ${d}P`], steps: [`${a - c} = ${b + d}P`, `P = **${P}**.`] };
    const kind = level === 2 ? "ceiling" : level === 3 ? "floor" : r.pick(["ceiling", "floor"]);
    const binding = level === 4 ? r.chance(0.5) : true;
    let pc = kind === "ceiling" ? (binding ? P - r.int(1, Math.min(3, P - 1)) : P + r.int(1, 3)) : (binding ? P + r.int(1, 3) : P - r.int(1, Math.min(3, P - 1)));
    const qd = a - b * pc, qs = c + d * pc;
    if (qd < 0 || qs < 0) return this.gen(r, level);
    if (level === 4) {
      const ans = binding ? (kind === "ceiling" ? "A shortage" : "A surplus") : "No effect (it is not binding)";
      const o = choiceOut(r, ans, ["A shortage", "A surplus", "No effect (it is not binding)"], 3);
      return { q: `${stem} The government sets a price **${kind}** of ${pc}. What happens?`, ...o, data: { mode: "effect", a, b, c, d, kind, pc },
        hints: ["First find the equilibrium price.", "A ceiling binds only below equilibrium; a floor binds only above it."], steps: [`Equilibrium price = ${P}.`, `A ${kind} at ${pc} → **${ans}**.`] };
    }
    if (level === 5) {
      const v = Math.min(qd, qs);
      return { q: `${stem} With a binding price **${kind}** of ${pc}, how many units are actually **bought and sold**? (Trade is limited by the smaller side of the market.)`, a: num(v), keypad: "num", data: { mode: "traded", a, b, c, d, kind, pc },
        hints: ["Find Qd and Qs at the controlled price.", "Only the smaller amount can be traded."], steps: [`Qd = ${qd}, Qs = ${qs}.`, `Traded: **${v}**.`] };
    }
    const v = Math.abs(qd - qs);
    return { q: `${stem} The government sets a price ${kind} of ${pc}. How big is the ${kind === "ceiling" ? "shortage" : "surplus"}, in units?`, a: num(v), keypad: "num", data: { mode: "gap", a, b, c, d, kind, pc },
      hints: [`Find Qd and Qs at P = ${pc}.`, kind === "ceiling" ? "Shortage = Qd − Qs." : "Surplus = Qs − Qd."], steps: [`Qd = ${a} − ${b}(${pc}) = ${qd}; Qs = ${qs}.`, `**${v}** units.`] };
  },
};

/* ----------------------------------------------------------------- CPI from a basket (college) */
const BASKET = [["bread (loaves)", 2, 6], ["milk (gallons)", 2, 6], ["bus rides", 1, 4], ["movie tickets", 6, 15], ["haircuts", 10, 30], ["notebooks", 1, 5]];
G["soc.cpiBasket"] = {
  lesson: "The **Consumer Price Index** compares the cost of a fixed **market basket** of goods in different years. The quantities stay the same; only the prices change.\n\nCPI in year t = (cost of basket in year t ÷ cost of basket in the base year) × 100. The base year always has CPI = 100.\n\nThe **inflation rate** between two years is the percent change in the CPI: (CPI₂ − CPI₁) ÷ CPI₁ × 100.\n\nExample: a basket costs \\$200 in the base year and \\$230 now, so CPI = 115. If next year it costs \\$241.50, CPI = 120.75 and inflation ≈ 5.0%. Real CPI baskets hold hundreds of items; these baskets are tiny invented examples.",
  gen(r, level) {
    const k = L(level, [2, 3, 3, 3, 4]);
    const items = r.sample(BASKET, k);
    const qty = items.map(() => r.int(1, 10));
    const p0 = items.map(([, lo, hi]) => r.int(lo * 2, hi * 2) / 2);
    const p1 = p0.map((x) => x + r.int(0, 6) / 2);
    const p2 = p1.map((x) => x + r.int(0, 5) / 2);
    const cost = (p) => p.reduce((s, x, i) => s + x * qty[i], 0);
    const c0 = cost(p0), c1 = cost(p1), c2 = cost(p2);
    const visual = { type: "table", head: ["Item", "Quantity", "Base-year price", "Year 1 price", "Year 2 price"], rows: items.map((it, i) => [it[0], qty[i], usd(p0[i], true), usd(p1[i], true), usd(p2[i], true)]) };
    const stem = "A tiny made-up market basket:";
    const data = { qty, p0, p1, p2 };
    if (level === 1) return { q: `${stem}\n\nWhat does the basket cost in the **base year**?`, a: money(c0), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "cost" },
      hints: ["Multiply each quantity by its base-year price.", "Add the results."], steps: [`${items.map((_, i) => `${qty[i]} × ${fmt(p0[i])}`).join(" + ")} = **${usd(c0, true)}**.`] };
    if (level <= 3) { const v = r1((c1 / c0) * 100); return { q: `${stem}\n\nUsing the base year, what is the **CPI in year 1**? Round to the nearest tenth.`, a: num(v, { tol: 0.05 }), keypad: "num", visual, data: { ...data, mode: "cpi1" },
      hints: ["Find the basket cost in the base year and in year 1.", "CPI = year-1 cost ÷ base cost × 100."], steps: [`Base cost ${usd(c0, true)}; year-1 cost ${usd(c1, true)}.`, `${fmt(c1)} ÷ ${fmt(c0)} × 100 ≈ **${fmt(v)}**.`] }; }
    if (level === 4) { const v = r1(((c2 - c1) / c1) * 100); return { q: `${stem}\n\nWhat was the **inflation rate from year 1 to year 2**? Round to the nearest tenth of a percent.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data: { ...data, mode: "infl" },
      hints: ["The base cost cancels out: you can compare the year-1 and year-2 basket costs directly.", "(cost₂ − cost₁) ÷ cost₁ × 100"], steps: [`Year 1: ${usd(c1, true)}; year 2: ${usd(c2, true)}.`, `(${fmt(c2)} − ${fmt(c1)}) ÷ ${fmt(c1)} × 100 ≈ **${fmt(v)}%**.`] }; }
    const w = r.int(30, 90) * 1000;
    const v = Math.round(w * c0 / c2);
    return { q: `${stem}\n\nA salary of ${usd(w)} is earned in year 2. What is it worth in **base-year dollars** (using this basket's CPI)? Round to the nearest dollar.`, a: money(v), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "real", w },
      hints: ["CPI in year 2 = cost₂ ÷ cost₀ × 100.", "Real value = salary × 100 ÷ CPI."], steps: [`CPI₂ = ${fmt(roundTo((c2 / c0) * 100, 2))}.`, `${commas(w)} × ${fmt(c0)} ÷ ${fmt(c2)} ≈ **${usd(v)}**.`] };
  },
};

/* ----------------------------------------------------------------- marginal analysis (college) */
G["soc.marginal"] = {
  lesson: "Economists think **at the margin**: what happens if we make **one more** unit?\n\n**Marginal cost (MC)** = change in total cost from one more unit. **Marginal revenue (MR)** = change in total revenue from one more unit; for a price-taking firm, MR equals the market price.\n\n**Profit** = total revenue − total cost. A firm maximises profit by producing more as long as MR ≥ MC, which is the same as picking the output with the highest profit.\n\n**Average total cost (ATC)** = total cost ÷ quantity. Example: if TC is \\$50 at 0 units and \\$62 at 1 unit, the MC of the first unit is \\$12; at 4 units with TC = \\$98, ATC = \\$24.50. The firms here are invented.",
  gen(r, level) {
    for (let t = 0; t < 200; t++) {
      const n = 6, fixed = r.int(4, 20) * 5;
      const mc = []; let m = r.int(4, 12);
      for (let q = 0; q < n; q++) { mc.push(m); m += r.int(q < 1 ? -2 : 1, 6); if (m < 1) m = 1; }
      const tc = [fixed]; for (let q = 0; q < n; q++) tc.push(tc[q] + mc[q]);
      const price = r.int(mc[1] + 1, mc[n - 1] + 2);
      const priceList = level === 5 ? Array.from({ length: n + 1 }, (_, q) => price + 3 * (n - q)) : null;
      const TR = (q) => (priceList ? priceList[q] * q : price * q);
      const prof = tc.map((c, q) => TR(q) - c);
      const best = Math.max(...prof);
      if (level >= 3 && prof.filter((x) => x === best).length > 1) continue;
      const visual = { type: "table", head: priceList ? ["Quantity", "Price", "Total cost"] : ["Quantity", "Total cost"], rows: tc.map((c, q) => (priceList ? [q, usd(priceList[q]), usd(c)] : [q, usd(c)])) };
      const stem = priceList ? "A made-up firm faces the prices shown (it must lower its price to sell more):" : `A made-up firm sells in a competitive market at a price of ${usd(price)} per unit. Its costs:`;
      const data = { tc, price, priceList };
      const q = r.int(1, n);
      if (level === 1) return { q: `${stem}\n\nWhat is the **marginal cost** of unit ${q}?`, a: money(tc[q] - tc[q - 1]), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "mc", q },
        hints: ["MC = change in total cost.", `TC at ${q} − TC at ${q - 1}.`], steps: [`${tc[q]} − ${tc[q - 1]} = **${usd(tc[q] - tc[q - 1])}**.`] };
      if (level === 2) return { q: `${stem}\n\nWhat is the firm's **profit** if it produces ${q} unit${q > 1 ? "s" : ""}? (Negative for a loss.)`, a: money(prof[q]), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "profit", q },
        hints: ["Total revenue = price × quantity.", "Profit = TR − TC."], steps: [`TR = ${usd(price)} × ${q} = ${usd(price * q)}.`, `${price * q} − ${tc[q]} = **${usd(prof[q])}**.`] };
      if (level === 4) { const v = r2(tc[q] / q); return { q: `${stem}\n\nWhat is the **average total cost** at ${q} units? Round to the nearest cent.`, a: money(v), keypad: "money", prompt: "\\$", visual, data: { ...data, mode: "atc", q },
        hints: ["ATC = TC ÷ Q.", `${tc[q]} ÷ ${q}`], steps: [`${tc[q]} ÷ ${q} ≈ **${usd(v, true)}**.`] }; }
      const qb = prof.indexOf(best);
      return { q: `${stem}\n\nWhich quantity **maximises profit**?`, a: num(qb), keypad: "num", visual, data: { ...data, mode: "best" },
        hints: ["Find profit (TR − TC) at each quantity, or compare MR with MC.", "Keep producing while the next unit adds more revenue than cost."], steps: [...prof.map((p, s) => `Q = ${s}: profit ${usd(p)}.`), `Best: **${qb}** units.`] };
    }
    throw new Error("marginal: no data");
  },
};

/* ----------------------------------------------------------------- consumer / producer surplus (college) */
G["soc.surplus"] = {
  lesson: "**Consumer surplus** is the gap between what buyers were willing to pay and what they actually pay. On a graph it is the triangle **below the demand curve and above the price**. **Producer surplus** is the triangle **above the supply curve and below the price**.\n\nWith inverse demand P = a − bQ and inverse supply P = c + dQ, equilibrium is where a − bQ = c + dQ.\n\nCS = ½ × Q* × (a − P*), PS = ½ × Q* × (P* − c), and total surplus = CS + PS.\n\nA per-unit **tax** t drives a wedge between buyers' and sellers' prices, lowering quantity to Q_t = (a − c − t) ÷ (b + d). The lost surplus, the **deadweight loss**, is ½ × t × (Q* − Q_t). The markets here are made-up examples.",
  gen(r, level) {
    let a, b, c, d, Q;
    for (let t = 0; t < 200; t++) { b = r.int(1, 4); d = r.int(1, 4); Q = r.int(2, 20) * 2; c = r.int(1, 20); a = c + (b + d) * Q; if (a <= 200) break; }
    const P = a - b * Q;
    const stem = `In a made-up market, inverse demand is **P = ${a} − ${b === 1 ? "" : b}Q** and inverse supply is **P = ${c} + ${d === 1 ? "" : d}Q**.`;
    const data = { a, b, c, d };
    if (level === 1) return { q: `${stem} What is the equilibrium quantity?`, a: num(Q), keypad: "num", data: { ...data, mode: "Q" },
      hints: ["Set the two prices equal.", `${a} − ${b}Q = ${c} + ${d}Q`], steps: [`${a - c} = ${b + d}Q → Q = **${Q}**.`] };
    const cs = 0.5 * Q * (a - P), ps = 0.5 * Q * (P - c);
    if (level === 2) return { q: `${stem} What is **consumer surplus** at equilibrium?`, a: num(cs), keypad: "num", data: { ...data, mode: "CS" },
      hints: [`Equilibrium: Q* = ${Q}, P* = ${P}.`, "CS = ½ × Q* × (a − P*)"], steps: [`½ × ${Q} × (${a} − ${P}) = **${fmt(cs)}**.`] };
    if (level === 3) return { q: `${stem} What is **producer surplus** at equilibrium?`, a: num(ps), keypad: "num", data: { ...data, mode: "PS" },
      hints: [`Equilibrium: Q* = ${Q}, P* = ${P}.`, "PS = ½ × Q* × (P* − c)"], steps: [`½ × ${Q} × (${P} − ${c}) = **${fmt(ps)}**.`] };
    if (level === 4) return { q: `${stem} What is **total surplus** at equilibrium?`, a: num(cs + ps), keypad: "num", data: { ...data, mode: "TS" },
      hints: ["Total surplus = CS + PS.", "Or ½ × Q* × (a − c)."], steps: [`½ × ${Q} × (${a} − ${c}) = **${fmt(cs + ps)}**.`] };
    const tax = (b + d) * r.int(1, Math.max(1, Q / 2 - 1));
    const Qt = (a - c - tax) / (b + d);
    const dwl = 0.5 * tax * (Q - Qt);
    return { q: `${stem} A tax of **${tax}** per unit is placed on this good. What is the **deadweight loss**?`, a: num(dwl), keypad: "num", data: { ...data, mode: "DWL", tax },
      hints: ["New quantity: Q_t = (a − c − t) ÷ (b + d).", "DWL = ½ × t × (Q* − Q_t)."], steps: [`Q* = ${Q}; Q_t = (${a} − ${c} − ${tax}) ÷ ${b + d} = ${fmt(Qt)}.`, `½ × ${tax} × (${Q} − ${fmt(Qt)}) = **${fmt(dwl)}**.`] };
  },
};

/* ----------------------------------------------------------------- income and cross-price elasticity (college) */
export const mid = (a, b) => (b - a) / ((a + b) / 2);
G["soc.elasticity2"] = {
  lesson: "Elasticities compare percent changes. With the **midpoint method**, % change = (new − old) ÷ average of new and old.\n\n**Income elasticity of demand** = % change in quantity ÷ % change in income. If it is **negative**, the good is **inferior** (people buy less as they get richer). If it is between 0 and 1, it is a **normal necessity**; above 1, a **luxury**.\n\n**Cross-price elasticity** = % change in quantity of good A ÷ % change in price of good B. **Positive** means **substitutes** (tea and coffee: B's price rises, people buy more A). **Negative** means **complements** (printers and ink).\n\nExample: income rises from \\$40,000 to \\$60,000 (40% by midpoint) and restaurant meals rise from 8 to 12 a month (40%): income elasticity 1.0. The figures are invented.",
  gen(r, level) {
    if (level <= 3) {
      const i1 = r.int(3, 8) * 10000, i2 = i1 + r.int(1, 4) * 10000;
      const q1 = r.int(4, 30), kind = level === 3 ? r.pick(["inferior", "necessity", "luxury"]) : r.pick(["inferior", "necessity", "luxury"]);
      let q2 = 0, e = 0;
      for (let t = 0; t < 100; t++) {
        q2 = kind === "inferior" ? q1 - r.int(1, Math.max(1, Math.floor(q1 / 2))) : q1 + r.int(1, q1 * 2);
        e = mid(q1, q2) / mid(i1, i2);
        if (kind === "inferior" || (kind === "necessity" && e < 0.95) || (kind === "luxury" && e > 1.05)) break;
      }
      if (Math.abs(e - 1) < 0.05 || q2 === q1 || q2 <= 0) return this.gen(r, level);
      const cls = e < 0 ? "inferior good" : e < 1 ? "normal good (necessity)" : "normal good (luxury)";
      const stem = `When average income rises from ${usd(i1)} to ${usd(i2)}, the quantity of a good bought per month changes from ${q1} to ${q2}.`;
      const data = { i1, i2, q1, q2 };
      if (level === 1) { const v = r2(mid(i1, i2) * 100); return { q: `${stem} Using the midpoint method, what is the percent change in **income**? Round to the nearest hundredth of a percent.`, a: num(v, { tol: 0.005, unit: "%" }), unit: "%", keypad: "num", data: { ...data, mode: "pctI" },
        hints: ["Midpoint % change = (new − old) ÷ average × 100.", `Average income = ${usd((i1 + i2) / 2)}.`], steps: [`${commas(i2 - i1)} ÷ ${commas((i1 + i2) / 2)} × 100 ≈ **${fmt(v)}%**.`] }; }
      if (level === 2) { const v = r2(e); return { q: `${stem} Using the midpoint method, what is the **income elasticity of demand**? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", data: { ...data, mode: "eI" },
        hints: ["Find the midpoint % change in quantity and in income.", "Divide quantity change by income change (keep the sign)."], steps: [`%ΔQ ≈ ${fmt(roundTo(mid(q1, q2) * 100, 2))}%, %ΔI ≈ ${fmt(roundTo(mid(i1, i2) * 100, 2))}%.`, `Elasticity ≈ **${fmt(v)}**.`] }; }
      const o = choiceOut(r, cls, ["inferior good", "normal good (necessity)", "normal good (luxury)"], 3);
      return { q: `${stem} What kind of good is it, based on its income elasticity (midpoint method)?`, ...o, data: { ...data, mode: "classI" },
        hints: ["Compute the income elasticity.", "Negative → inferior; 0 to 1 → necessity; above 1 → luxury."], steps: [`Income elasticity ≈ ${fmt(roundTo(e, 2))}.`, `So it is an **${cls}**.`] };
    }
    const pb1 = r.int(2, 12), pb2 = pb1 + r.nz(-1, 4) || pb1 + 1;
    const qa1 = r.int(20, 80);
    const rel = r.pick(["substitutes", "complements"]);
    const up = pb2 > pb1;
    const qa2 = (rel === "substitutes") === up ? qa1 + r.int(2, 20) : qa1 - r.int(2, Math.min(19, qa1 - 1));
    const e = mid(qa1, qa2) / mid(pb1, pb2);
    const stem = `When the price of good B changes from ${usd(pb1)} to ${usd(pb2)}, the quantity of good A bought changes from ${qa1} to ${qa2}.`;
    const data = { pb1, pb2, qa1, qa2 };
    if (level === 4) { const v = r2(e); return { q: `${stem} Using the midpoint method, what is the **cross-price elasticity** of A with respect to B's price? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", data: { ...data, mode: "eX" },
      hints: ["% change in quantity of A ÷ % change in price of B (midpoint).", "Keep the sign."], steps: [`%ΔQa ≈ ${fmt(roundTo(mid(qa1, qa2) * 100, 2))}%, %ΔPb ≈ ${fmt(roundTo(mid(pb1, pb2) * 100, 2))}%.`, `≈ **${fmt(v)}**.`] }; }
    const ans = e > 0 ? "substitutes" : "complements";
    const o = choiceOut(r, ans, ["substitutes", "complements", "unrelated goods"], 3);
    return { q: `${stem} Based on the cross-price elasticity, goods A and B are...`, ...o, data: { ...data, mode: "classX" },
      hints: ["Find the sign of the cross-price elasticity.", "Positive → substitutes; negative → complements."], steps: [`Cross-price elasticity ≈ ${fmt(roundTo(e, 2))}.`, `So they are **${ans}**.`] };
  },
};

/* ----------------------------------------------------------------- production possibilities (college) */
const PPF_GOODS = [["robots", "wheat (tons)"], ["laptops", "corn (tons)"], ["tractors", "cloth (bolts)"], ["houses", "cars"]];
G["soc.ppf"] = {
  lesson: "A **production possibilities frontier (PPF)** shows the combinations of two goods an economy can make when it uses all its resources efficiently.\n\nPoints **on** the frontier are **efficient**. Points **inside** are attainable but **inefficient** (some resources are idle). Points **outside** are **unattainable** with today's resources and technology.\n\nMoving along the frontier means giving up some of one good to get more of the other: that loss is the **opportunity cost**. Per-unit opportunity cost = units of Y given up ÷ units of X gained.\n\nMost PPFs bow outward because resources are not equally good at making everything, so opportunity cost **rises** as you make more of one good (the law of increasing opportunity cost). The tables here are invented.",
  gen(r, level) {
    const [X, Y] = r.pick(PPF_GOODS);
    const n = 5, step = r.pick([10, 20, 25]);
    const xs = Array.from({ length: n }, (_, i) => i * step);
    const costs = []; let cst = r.int(1, 4);
    for (let i = 0; i < n - 1; i++) { costs.push(cst * step / 5); cst += r.int(1, 3); }
    const top = costs.reduce((s, x) => s + x, 0) + r.int(0, 4) * 10;
    const ys = [top]; for (let i = 0; i < n - 1; i++) ys.push(ys[i] - costs[i]);
    const names = ["A", "B", "C", "D", "E"];
    const visual = { type: "table", head: ["Point", X, Y], rows: names.map((p, i) => [p, xs[i], ys[i]]) };
    const stem = `A made-up economy's production possibilities (all on the frontier):`;
    const i = r.int(0, n - 2);
    const data = { xs, ys, X, Y };
    if (level === 1) return { q: `${stem}\n\nMoving from point ${names[i]} to point ${names[i + 1]}, how many ${Y} are given up?`, a: num(ys[i] - ys[i + 1]), keypad: "num", visual, data: { ...data, mode: "lost", i },
      hints: [`Compare the ${Y} at ${names[i]} and ${names[i + 1]}.`, "Subtract."], steps: [`${ys[i]} − ${ys[i + 1]} = **${ys[i] - ys[i + 1]}**.`] };
    if (level === 2 || level === 4) { const ii = level === 4 ? n - 2 : i; const v = r2((ys[ii] - ys[ii + 1]) / (xs[ii + 1] - xs[ii]));
      return { q: `${stem}\n\nMoving from ${names[ii]} to ${names[ii + 1]}, what is the opportunity cost of **one** more of the ${X}, in ${Y}? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", visual, data: { ...data, mode: "per", i: ii },
        hints: [`${Y} given up ÷ ${X} gained.`, `(${ys[ii]} − ${ys[ii + 1]}) ÷ (${xs[ii + 1]} − ${xs[ii]})`], steps: [`${ys[ii] - ys[ii + 1]} ÷ ${xs[ii + 1] - xs[ii]} = **${fmt(v)}**.`] }; }
    if (level === 3) {
      const j = r.int(1, n - 2);
      const kind = r.pick(["efficient", "inefficient", "unattainable"]);
      const pt = kind === "efficient" ? [xs[j], ys[j]] : kind === "inefficient" ? [xs[j] - r.int(1, step / 5), ys[j] - r.int(1, Math.min(10, ys[j] - 1))] : [xs[j] + r.int(0, 2), ys[j] + r.int(5, 20)];
      const ans = kind === "efficient" ? "Efficient (on the frontier)" : kind === "inefficient" ? "Attainable but inefficient" : "Unattainable";
      const o = choiceOut(r, ans, ["Efficient (on the frontier)", "Attainable but inefficient", "Unattainable"], 3);
      return { q: `${stem}\n\nHow would you describe producing **${pt[0]} ${X} and ${pt[1]} ${Y}**?`, ...o, visual, data: { ...data, mode: "point", pt, j },
        hints: ["Compare the point with the table point that has a similar amount of X.", "Less of both than a frontier point → inside; more of both → outside."], steps: [`Point ${names[j]} is (${xs[j]}, ${ys[j]}).`, `(${pt[0]}, ${pt[1]}) is **${ans.toLowerCase()}**.`] };
    }
    const v = r2((xs[i + 1] - xs[i]) / (ys[i] - ys[i + 1]));
    return { q: `${stem}\n\nMoving from ${names[i + 1]} back to ${names[i]}, what is the opportunity cost of **one** more of the ${Y}, measured in ${X}? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", visual, data: { ...data, mode: "perY", i },
      hints: ["Now Y is gained and X is given up.", `${X} given up ÷ ${Y} gained.`], steps: [`${xs[i + 1] - xs[i]} ÷ ${ys[i] - ys[i + 1]} ≈ **${fmt(v)}**.`] };
  },
};

/* ----------------------------------------------------------------- money and interest (college) */
G["soc.moneyMacro"] = {
  lesson: "The **Fisher relation** links interest and inflation: **real interest rate ≈ nominal interest rate − inflation rate**. A loan at 7% when inflation is 3% has a real cost of about 4%.\n\nThe **quantity equation** says M × V = P × Y: the money supply (M) times **velocity** (how many times each dollar is spent per year) equals the price level (P) times real output (Y). P × Y is nominal GDP.\n\nIn growth-rate form: %ΔM + %ΔV ≈ %ΔP + %ΔY. If velocity is stable, money growth faster than output growth shows up as **inflation**.\n\nExample: nominal GDP \\$20 trillion with a money supply of \\$5 trillion means V = 4. The economies here are invented.",
  gen(r, level) {
    if (level === 1 || level === 2) {
      const nom = r.int(2, 16), inf = r.int(1, 12);
      if (level === 1) return { q: `A savings account pays a nominal interest rate of ${nom}% and inflation is ${inf}%. What is the approximate **real** interest rate? (Negative if prices rise faster.)`, a: num(nom - inf, { unit: "%" }), unit: "%", keypad: "num", data: { mode: "real", nom, inf },
        hints: ["Real ≈ nominal − inflation.", `${nom} − ${inf}`], steps: [`${nom} − ${inf} = **${nom - inf}%**.`] };
      const real = r.int(-2, 6);
      return { q: `A lender wants a real return of ${real}% and expects ${inf}% inflation. What nominal interest rate should they charge (approximately)?`, a: num(real + inf, { unit: "%" }), unit: "%", keypad: "num", data: { mode: "nominal", real, inf },
        hints: ["Nominal ≈ real + inflation.", `${real} + ${inf}`], steps: [`${real} + ${inf} = **${real + inf}%**.`] };
    }
    if (level === 3 || level === 4) {
      const M = r.int(2, 10), V = r.int(2, 8), Y = r.int(2, 10) * 2;
      const P = M * V / Y;
      if (level === 3) return { q: `In a made-up economy, the money supply is ${M} trillion dollars and nominal GDP is ${M * V} trillion dollars. What is the **velocity of money**?`, a: num(V), keypad: "num", data: { mode: "V", M, NGDP: M * V },
        hints: ["V = nominal GDP ÷ M.", `${M * V} ÷ ${M}`], steps: [`${M * V} ÷ ${M} = **${V}**.`] };
      const v = r2(P);
      return { q: `In a made-up economy, M = ${M}, V = ${V} and real output Y = ${Y} (in consistent units). Using M × V = P × Y, what is the price level P? Round to the nearest hundredth.`, a: num(v, { tol: 0.005 }), keypad: "num", data: { mode: "P", M, V, Y },
        hints: ["P = M × V ÷ Y.", `${M} × ${V} ÷ ${Y}`], steps: [`${M * V} ÷ ${Y} ≈ **${fmt(v)}**.`] };
    }
    const gm = r.int(2, 15), gv = r.int(-2, 2), gy = r.int(0, 5);
    const inf = gm + gv - gy;
    return { q: `In a made-up economy, the money supply grows ${gm}% a year, velocity changes by ${gv}% and real output grows ${gy}%. About what inflation rate does the quantity equation predict?`, a: num(inf, { unit: "%" }), unit: "%", keypad: "num", data: { mode: "growth", gm, gv, gy },
      hints: ["%ΔM + %ΔV ≈ %ΔP + %ΔY.", "Solve for %ΔP."], steps: [`%ΔP ≈ ${gm} + (${gv}) − ${gy} = **${inf}%**.`] };
  },
};

/* ----------------------------------------------------------------- correlation and descriptive stats (college psychology) */
export function pearson(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pts) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}
const STUDIES = [["hours of sleep", "quiz score"], ["minutes of exercise per day", "self-rated mood (1-10 scale)"], ["hours of practice", "errors on a typing test"], ["age of child (years)", "words in vocabulary (hundreds)"], ["shoe size", "reaction time (ms)"]];
G["soc.correlation"] = {
  lesson: "Psychologists use **correlational studies** to see whether two variables move together. A **positive correlation** means both rise together; a **negative correlation** means one rises as the other falls; **no correlation** means no clear pattern.\n\nThe **correlation coefficient r** runs from −1 to +1. Values near +1 or −1 are strong; values near 0 are weak or none.\n\n**Correlation does not prove causation**: a third variable may explain both, so only an **experiment** with random assignment can show cause and effect.\n\nResearchers also summarise data with the **mean** (sum ÷ count) and the **median** (the middle value when sorted; with an even count, the average of the two middle values). The data sets here are invented samples.",
  gen(r, level) {
    if (level <= 3) {
      const [vx, vy] = r.pick(STUDIES);
      const kind = r.pick(["positive", "negative", "none"]);
      let pts = [], ok = false;
      for (let t = 0; t < 200 && !ok; t++) {
        pts = [];
        const n = L(level, [8, 10, 12, 12, 12]);
        for (let i = 0; i < n; i++) {
          const x = r.int(1, 10);
          const y = kind === "none" ? r.int(1, 10) : kind === "positive" ? Math.max(0, Math.min(11, x + r.int(-2, 2))) : Math.max(0, Math.min(11, 11 - x + r.int(-2, 2)));
          pts.push([x, y]);
        }
        const rr = pearson(pts);
        ok = (kind === "positive" && rr > 0.7) || (kind === "negative" && rr < -0.7) || (kind === "none" && Math.abs(rr) < 0.15);
      }
      if (!ok) return this.gen(r, level);
      const visual = { type: "scatter", points: pts };
      const ans = level === 3 ? { positive: "r ≈ +0.8", negative: "r ≈ −0.8", none: "r ≈ 0" }[kind] : { positive: "positive correlation", negative: "negative correlation", none: "no correlation" }[kind];
      const opts = level === 3 ? ["r ≈ +0.8", "r ≈ −0.8", "r ≈ 0"] : ["positive correlation", "negative correlation", "no correlation"];
      const o = choiceOut(r, ans, opts, 3);
      return { q: `A researcher measured **${vx}** (x-axis) and **${vy}** (y-axis) for a sample of people (invented data). ${level === 3 ? "Which correlation coefficient best fits the scatterplot?" : "What does the scatterplot show?"}`, ...o, visual, data: { mode: "dir", pts },
        hints: ["Look at the overall trend from left to right.", "Rising → positive; falling → negative; a shapeless cloud → none."], steps: [`The computed r is about ${fmt(roundTo(pearson(pts), 2))}.`, `**${ans}**.`] };
    }
    const n = level === 4 ? r.int(5, 8) : r.pick([6, 8]);
    const vals = Array.from({ length: n }, () => r.int(180, 420));
    const label = "reaction times (ms) from a small invented sample";
    if (level === 4) { const v = r1(vals.reduce((s, x) => s + x, 0) / n); return { q: `Find the **mean** of these ${label}: ${vals.join(", ")}. Round to the nearest tenth.`, a: num(v, { tol: 0.05 }), keypad: "num", data: { mode: "mean", vals },
      hints: ["Add all the values.", `Divide by ${n}.`], steps: [`Sum = ${vals.reduce((s, x) => s + x, 0)}.`, `÷ ${n} ≈ **${fmt(v)}**.`] }; }
    const s = vals.slice().sort((a, b) => a - b);
    const med = (s[n / 2 - 1] + s[n / 2]) / 2;
    return { q: `Find the **median** of these ${label}: ${vals.join(", ")}.`, a: num(med), keypad: "num", data: { mode: "median", vals },
      hints: ["Sort the values from least to greatest.", "With an even count, average the two middle values."], steps: [`Sorted: ${s.join(", ")}.`, `(${s[n / 2 - 1]} + ${s[n / 2]}) ÷ 2 = **${fmt(med)}**.`] };
  },
};

/* ----------------------------------------------------------------- survey cross-tabulation (sociology) */
const SURVEYS = [["Do you volunteer at least once a month?", ["Ages 18-34", "Ages 35+"]], ["Do you use public transit weekly?", ["City residents", "Rural residents"]],
  ["Do you get most news online?", ["Students", "Non-students"]], ["Did you vote in the last local election?", ["Homeowners", "Renters"]]];
G["soc.crosstab"] = {
  lesson: "Sociologists often summarise surveys in a **cross-tabulation** (contingency table): rows for groups, columns for answers.\n\nTo compare groups fairly, use **percentages within each group**, not raw counts, because the groups may have different sizes. Percent of group A who said yes = yes in A ÷ total in A × 100.\n\nThe difference between two percentages is measured in **percentage points**: 60% versus 45% is a difference of 15 percentage points.\n\nA pattern in a sample suggests, but does not prove, a pattern in the whole population; sampling method and sample size matter. The surveys here use invented data.",
  gen(r, level) {
    const [question, groups] = r.pick(SURVEYS);
    const t = [[r.int(10, 200), r.int(10, 200)], [r.int(10, 200), r.int(10, 200)]];
    const pct = (g) => (t[g][0] / (t[g][0] + t[g][1])) * 100;
    if (Math.abs(pct(0) - pct(1)) < 1) t[0][0] += 15;
    const visual = { type: "table", head: ["Group", "Yes", "No"], rows: groups.map((g, i) => [g, t[i][0], t[i][1]]) };
    const stem = `Survey question: "${question}" (invented sample data)`;
    const data = { t, groups };
    const g = r.int(0, 1);
    if (level === 1) { const tot = t[0][0] + t[0][1] + t[1][0] + t[1][1]; return { q: `${stem}\n\nHow many people answered the survey in all?`, a: num(tot), keypad: "num", visual, data: { ...data, mode: "total" },
      hints: ["Add every cell of the table.", "Yes and No for both groups."], steps: [`${t[0][0]} + ${t[0][1]} + ${t[1][0]} + ${t[1][1]} = **${tot}**.`] }; }
    if (level === 2) { const v = r1(pct(g)); return { q: `${stem}\n\nWhat percent of **${groups[g]}** said yes? Round to the nearest tenth.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data: { ...data, mode: "rowPct", g },
      hints: [`Total for ${groups[g]} = yes + no.`, "Yes ÷ group total × 100."], steps: [`${t[g][0]} ÷ ${t[g][0] + t[g][1]} × 100 ≈ **${fmt(v)}%**.`] }; }
    if (level === 3) { const ans = pct(0) > pct(1) ? groups[0] : groups[1]; const o = choiceOut(r, ans, groups, 2);
      return { q: `${stem}\n\nWhich group had the **higher percentage** of yes answers?`, ...o, visual, data: { ...data, mode: "higher" },
        hints: ["Compare percentages within each group, not raw counts.", "Yes ÷ group total for each row."], steps: [`${groups[0]}: ${fmt(r1(pct(0)))}%; ${groups[1]}: ${fmt(r1(pct(1)))}%.`, `**${ans}**.`] }; }
    if (level === 4) { const v = r1((t[g][0] / (t[0][0] + t[1][0])) * 100); return { q: `${stem}\n\nOf everyone who said **yes**, what percent were **${groups[g]}**? Round to the nearest tenth.`, a: num(v, { tol: 0.05, unit: "%" }), unit: "%", keypad: "num", visual, data: { ...data, mode: "colPct", g },
      hints: ["Now the whole is the Yes column total.", `${t[g][0]} ÷ (${t[0][0]} + ${t[1][0]})`], steps: [`${t[g][0]} ÷ ${t[0][0] + t[1][0]} × 100 ≈ **${fmt(v)}%**.`] }; }
    const v = r1(Math.abs(pct(0) - pct(1)));
    return { q: `${stem}\n\nBy how many **percentage points** do the two groups' yes rates differ? Round to the nearest tenth.`, a: num(v, { tol: 0.05 }), keypad: "num", visual, data: { ...data, mode: "gap" },
      hints: ["Find each group's yes percentage.", "Subtract the smaller from the larger."], steps: [`${fmt(roundTo(pct(0), 3))}% and ${fmt(roundTo(pct(1), 3))}%.`, `Difference ≈ **${fmt(v)}** percentage points.`] };
  },
};

export const GENERATORS = G;
