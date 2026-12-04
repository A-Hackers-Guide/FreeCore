// Social studies: population data, charts and voting methods.
import { L, mcq, num, fmt, roundTo, commas, NAMES } from "./util.js";

const G = {};
const TOWNS = ["Riverton", "Maple Falls", "Cedar Bay", "Oakdale", "Pine Hill", "Stonebridge", "Willow Creek", "Ashford", "Brookside", "Lakeview"];

G["soc.popDensity"] = {
  lesson: "**Population density** tells how crowded a place is: how many people live in each square kilometre (or square mile) on average.\n\nPopulation density = population ÷ land area.\n\nA city of 90,000 people on 30 square kilometres has a density of 90,000 ÷ 30 = 3,000 people per square kilometre. A big country can have a low density if most of its land is empty, and a small country can have a high density.\n\nYou can rearrange the formula: population = density × area.",
  gen(r, level) {
    const [A, B] = r.sample(TOWNS, 2);
    const unit = level >= 3 ? r.pick(["square km", "square miles"]) : "square km";
    if (level === 5) {
      let a1, p1, a2, p2;
      do { a1 = r.int(10, 400); p1 = r.int(5, 900) * 100; a2 = r.int(10, 400); p2 = r.int(5, 900) * 100; } while (Math.abs(p1 / a1 - p2 / a2) < 5 || p1 / a1 < 1);
      const choices = [A, B];
      const right = p1 / a1 > p2 / a2 ? A : B;
      return { q: `${A}: population ${commas(p1)}, area ${a1} ${unit}.\n${B}: population ${commas(p2)}, area ${a2} ${unit}.\nWhich place is more densely populated?`,
        a: { kind: "choice", index: choices.indexOf(right) }, choices, keypad: "choice",
        hints: ["Divide each population by its area.", "The bigger result is more crowded."],
        steps: [`${A}: ${commas(p1)} ÷ ${a1} ≈ ${commas(roundTo(p1 / a1, 1))} per ${unit.replace("square ", "sq ")}.`, `${B}: ${commas(p2)} ÷ ${a2} ≈ ${commas(roundTo(p2 / a2, 1))}.`, `**${right}** is denser.`],
        data: { mode: "compare", A: [p1, a1], B: [p2, a2], names: choices } };
    }
    const area = r.int(L(level, [2, 5, 10, 10, 10]), L(level, [10, 50, 300, 500, 500]));
    const dens = r.int(L(level, [5, 10, 20, 20, 20]), L(level, [50, 500, 3000, 5000, 5000]));
    if (level === 4) {
      return { q: `${A} covers ${area} ${unit} and has a population density of ${commas(dens)} people per ${unit.replace("square ", "square ")}. What is its population?`,
        a: num(dens * area), keypad: "num", unit: "people",
        hints: ["Population = density × area.", `${commas(dens)} × ${area}`], steps: [`${commas(dens)} × ${area} = **${commas(dens * area)}** people.`], data: { mode: "pop", dens, area } };
    }
    let pop = dens * area;
    let ans = dens;
    const round = level === 3;
    if (round) { pop += r.int(1, area - 1 > 0 ? area - 1 : 1); ans = Math.round(pop / area); }
    return { q: `${A} has ${commas(pop)} people living on ${area} ${unit}. What is its population density, in people per ${unit.replace("square ", "square ")}?${round ? " Round to the nearest whole number." : ""}`,
      a: num(ans, round ? { tol: 0.5 } : {}), keypad: "num", unit: `people per ${unit}`,
      hints: ["Population density = population ÷ area.", `${commas(pop)} ÷ ${area}`],
      steps: [`${commas(pop)} ÷ ${area} = ${round ? fmt(roundTo(pop / area, 2)) + " ≈ " : ""}**${commas(ans)}** people per ${unit}.`], data: { mode: "density", pop, area } };
  },
};

G["soc.popChart"] = {
  lesson: "Population data are often shown in a **bar graph**. Each bar shows the population in one year; read the value where the top of the bar meets the scale.\n\nTo find a **change**, subtract the earlier value from the later one. To find the **percent change**, divide the change by the earlier value and multiply by 100.\n\nTo find when the population grew fastest, compare the change between each pair of neighbouring bars.",
  gen(r, level) {
    const town = r.pick(TOWNS);
    const years = [1980, 1990, 2000, 2010, 2020];
    const step = L(level, [100, 500, 1000, 1000, 1000]);
    let vals;
    for (let t = 0; t < 200; t++) {
      vals = [r.int(5, 20) * step];
      for (let i = 1; i < 5; i++) vals.push(Math.max(step, vals[i - 1] + r.int(level <= 2 ? 1 : -2, 6) * step));
      const diffs = vals.slice(1).map((v, i) => v - vals[i]);
      const mx = Math.max(...vals);
      if (vals.filter((v) => v === mx).length !== 1) continue;
      if (level === 4 && diffs.filter((d) => d === Math.max(...diffs)).length !== 1) continue;
      break;
    }
    const visual = { type: "bars", labels: years.map(String), values: vals, title: `Population of ${town}`, yLabel: "people" };
    const labels = years.map(String);
    if (level === 1) {
      const mx = Math.max(...vals);
      const right = labels[vals.indexOf(mx)];
      const { choices, a } = mcq(r, right, labels, 4);
      return { q: `In which year did ${town} have the most people?`, a, choices, visual, keypad: "choice",
        hints: ["Find the tallest bar.", "Read the year under it."], steps: [`The tallest bar is ${right}, with ${commas(mx)} people.`], data: { mode: "max", vals } };
    }
    if (level === 2 || level === 3) {
      const i = level === 2 ? r.int(0, 3) : 0, j = level === 2 ? i + 1 : 4;
      const d = vals[j] - vals[i];
      return { q: `By how many people did the population of ${town} change from ${years[i]} to ${years[j]}? (Use a negative number for a decrease.)`, a: num(d), visual, keypad: "num",
        hints: ["Read both bars.", `Subtract: ${years[j]} value − ${years[i]} value.`], steps: [`${commas(vals[j])} − ${commas(vals[i])} = **${commas(d)}**.`], data: { mode: "change", vals, i, j } };
    }
    if (level === 4) {
      const diffs = vals.slice(1).map((v, i) => v - vals[i]);
      const k = diffs.indexOf(Math.max(...diffs));
      const decs = years.slice(1).map((y, i) => `${years[i]} to ${y}`);
      const { choices, a } = mcq(r, decs[k], decs, 4);
      return { q: `Between which two census years did ${town}'s population grow the most?`, a, choices, visual, keypad: "choice",
        hints: ["Find the change between each pair of neighbouring bars.", "Pick the largest increase."],
        steps: [...decs.map((dd, i) => `${dd}: ${diffs[i] >= 0 ? "+" : ""}${commas(diffs[i])}.`), `Largest: **${decs[k]}**.`], data: { mode: "maxgrowth", vals } };
    }
    const pct = roundTo(((vals[4] - vals[0]) / vals[0]) * 100, 0);
    return { q: `By what percent did ${town}'s population change from 1980 to 2020? Round to the nearest whole percent (negative for a decrease).`, a: num(pct, { tol: 0.5, unit: "%" }), unit: "%", visual, keypad: "num",
      hints: ["Percent change = (new − old) ÷ old × 100.", `(${commas(vals[4])} − ${commas(vals[0])}) ÷ ${commas(vals[0])} × 100`],
      steps: [`Change: ${commas(vals[4] - vals[0])}.`, `${commas(vals[4] - vals[0])} ÷ ${commas(vals[0])} × 100 ≈ **${pct}%**.`], data: { mode: "pct", vals } };
  },
};

G["soc.popGrowth"] = {
  lesson: "A population changes in four ways: **births** and **immigrants** add people; **deaths** and **emigrants** (people who leave) subtract people.\n\nNet change = births − deaths + immigrants − emigrants.\n\nThe **rate of natural increase** is (births − deaths) ÷ population × 100, written as a percent per year.\n\nThe **rule of 70** estimates how long it takes a population growing at a steady rate to double: doubling time ≈ 70 ÷ growth rate (in percent). At 2% a year, a population doubles in about 35 years.",
  gen(r, level) {
    const town = r.pick(TOWNS);
    if (level <= 2) {
      const b = r.int(50, 900), d = r.int(30, 800), im = level === 2 ? r.int(0, 400) : 0, em = level === 2 ? r.int(0, 400) : 0;
      const net = b - d + im - em;
      return { q: level === 1 ? `Last year ${town} had ${b} births and ${d} deaths, and nobody moved in or out. By how much did the population change? (Negative for a decrease.)`
        : `Last year ${town} had ${b} births, ${d} deaths, ${im} immigrants and ${em} emigrants. What was the net population change? (Negative for a decrease.)`,
        a: num(net), keypad: "num",
        hints: ["Births and immigrants add; deaths and emigrants subtract.", level === 1 ? `${b} − ${d}` : `${b} − ${d} + ${im} − ${em}`],
        steps: [`${b} − ${d}${level === 2 ? ` + ${im} − ${em}` : ""} = **${net}**.`], data: { mode: "net", b, d, im, em } };
    }
    if (level === 3) {
      const pop = r.int(20, 500) * 1000, b = Math.round(pop * r.int(8, 30) / 1000), d = Math.round(pop * r.int(5, 15) / 1000);
      const v = roundTo(((b - d) / pop) * 100, 2);
      return { q: `A country of ${commas(pop)} people had ${commas(b)} births and ${commas(d)} deaths in a year. What is its rate of natural increase, in percent? Round to the nearest hundredth.`,
        a: num(v, { tol: 0.005, unit: "%" }), unit: "%", keypad: "num",
        hints: ["Natural increase = births − deaths.", "Divide by the population and multiply by 100."],
        steps: [`${commas(b)} − ${commas(d)} = ${commas(b - d)}.`, `${commas(b - d)} ÷ ${commas(pop)} × 100 ≈ **${fmt(v)}%**.`], data: { mode: "rni", pop, b, d } };
    }
    if (level === 4) {
      const rate = r.pick([0.5, 1, 1.4, 2, 2.5, 3.5, 5, 7]);
      const t = 70 / rate;
      return { q: `A country's population grows at a steady ${rate}% per year. Using the rule of 70, about how many years will it take to double?`, a: num(t, { tol: 0.01, unit: "years" }), unit: "years", keypad: "num",
        hints: ["Doubling time ≈ 70 ÷ growth rate.", `70 ÷ ${rate}`], steps: [`70 ÷ ${rate} = **${fmt(t)}** years.`], data: { mode: "double", rate } };
    }
    const years = r.pick([10, 14, 20, 25, 35, 50, 70]);
    const rate = 70 / years;
    return { q: `A city's population doubled in ${years} years. Using the rule of 70, what was its approximate annual growth rate, in percent?`, a: num(roundTo(rate, 2), { tol: 0.01, unit: "%" }), unit: "%", keypad: "num",
      hints: ["Rearrange the rule of 70: rate ≈ 70 ÷ doubling time.", `70 ÷ ${years}`], steps: [`70 ÷ ${years} = **${fmt(roundTo(rate, 2))}%** per year.`], data: { mode: "rate", years } };
  },
};

const AGE = ["0-14", "15-24", "25-34", "35-44", "45-54", "55-64", "65+"];
const SHAPES = { expanding: [30, 20, 16, 12, 9, 7, 6], stationary: [15, 13, 14, 14, 14, 13, 17], constrictive: [10, 10, 12, 14, 15, 16, 23] };
G["soc.pyramid"] = {
  lesson: "A **population pyramid** is a pair of bar graphs back to back: males on one side, females on the other, with age groups stacked from youngest at the bottom to oldest at the top. Each bar shows the percent of the whole population in that group.\n\nThe shape tells a story. An **expanding** pyramid (wide base, narrow top) means many children and fast growth, common where birth rates are high. A **stationary** (column-like) shape means slow or no growth. A **constrictive** pyramid (narrower base than middle) means low birth rates and an ageing population.\n\nThe **dependency ratio** compares people usually too young or old to work with working-age people: (aged 0-14 + aged 65+) ÷ (aged 15-64) × 100.",
  gen(r, level) {
    const shape = r.pick(Object.keys(SHAPES));
    let tot;
    for (let t = 0; t < 200; t++) {
      tot = SHAPES[shape].map((v) => Math.max(2, v + r.int(-2, 2)));
      const s = tot.reduce((a, b) => a + b, 0);
      tot[3] += 100 - s;
      const mx = Math.max(...tot);
      if (tot[3] >= 2 && tot.filter((v) => v === mx).length === 1) break;
    }
    const male = tot.map((v) => Math.floor(v / 2) + (v % 2 && r.chance(0.5) ? 1 : 0));
    const female = tot.map((v, i) => v - male[i]);
    const visual = { type: "social-pyramid", groups: AGE, male, female };
    const totals = tot;
    if (level === 1) {
      const mx = Math.max(...totals);
      const right = AGE[totals.indexOf(mx)];
      const { choices, a } = mcq(r, right, AGE, 4);
      return { q: "Which age group makes up the largest share of this population (males and females together)?", a, choices, visual, keypad: "choice",
        hints: ["Add the male and female bars for each age group.", "Find the biggest total."], steps: [`The ${right} group has ${mx}% in all, the largest.`], data: { mode: "max", male, female } };
    }
    if (level === 2 || level === 3) {
      const gi = level === 2 ? 0 : 6;
      return { q: `What percent of the population is aged ${AGE[gi]} (males and females together)?`, a: num(totals[gi], { unit: "%" }), unit: "%", visual, keypad: "num",
        hints: ["Read the male bar and the female bar for that age group.", "Add them."], steps: [`${male[gi]}% + ${female[gi]}% = **${totals[gi]}%**.`], data: { mode: "share", male, female, gi } };
    }
    if (level === 4) {
      const dep = totals[0] + totals[6], work = 100 - dep;
      const v = roundTo((dep / work) * 100, 0);
      return { q: "Using the pyramid, what is the dependency ratio: (aged 0-14 + aged 65+) ÷ (aged 15-64) × 100? Round to the nearest whole number.", a: num(v, { tol: 0.5 }), visual, keypad: "num",
        hints: ["Add the totals for 0-14 and 65+.", "The working-age share is 100 minus that. Divide and multiply by 100."],
        steps: [`Dependants: ${totals[0]} + ${totals[6]} = ${dep}%.`, `Working age: 100 − ${dep} = ${work}%.`, `${dep} ÷ ${work} × 100 ≈ **${v}**.`], data: { mode: "dep", male, female } };
    }
    const choices = ["expanding", "stationary", "constrictive"];
    return { q: "Which best describes the shape of this population pyramid?", a: { kind: "choice", index: choices.indexOf(shape) }, choices, visual, keypad: "choice",
      hints: ["Compare the width of the bottom bars with the middle and top bars.", "Wide base = expanding; even column = stationary; narrow base, wide top = constrictive."],
      steps: [`The youngest group is ${totals[0]}% and the oldest is ${totals[6]}%.`, `That shape is **${shape}**.`], data: { mode: "shape", male, female, shape } };
  },
};

// Voting methods on ranked ballots.
const CANDS = ["Avery", "Blake", "Casey", "Dana"];
export function tallyFirst(profile, alive) {
  const t = Object.fromEntries(alive.map((c) => [c, 0]));
  for (const { n, rank } of profile) { const top = rank.find((c) => alive.includes(c)); t[top] += n; }
  return t;
}
export function plurality(profile, cands) { const t = tallyFirst(profile, cands); return { t, winner: uniqueMax(t) }; }
export function borda(profile, cands) {
  const t = Object.fromEntries(cands.map((c) => [c, 0]));
  for (const { n, rank } of profile) rank.forEach((c, i) => { t[c] += n * (cands.length - 1 - i); });
  return { t, winner: uniqueMax(t) };
}
export function irv(profile, cands) {
  let alive = cands.slice();
  const total = profile.reduce((s, b) => s + b.n, 0);
  const rounds = [];
  while (alive.length > 1) {
    const t = tallyFirst(profile, alive);
    rounds.push(t);
    const top = uniqueMax(t);
    if (top && t[top] * 2 > total) return { winner: top, rounds };
    const mn = Math.min(...alive.map((c) => t[c]));
    const losers = alive.filter((c) => t[c] === mn);
    if (losers.length > 1) return { winner: null, rounds };
    alive = alive.filter((c) => c !== losers[0]);
  }
  return { winner: alive[0], rounds };
}
export function condorcet(profile, cands) {
  for (const c of cands) {
    if (cands.every((d) => d === c || profile.reduce((s, b) => s + (b.rank.indexOf(c) < b.rank.indexOf(d) ? b.n : -b.n), 0) > 0)) return c;
  }
  return null;
}
function uniqueMax(t) {
  const vals = Object.values(t), mx = Math.max(...vals);
  const w = Object.keys(t).filter((k) => t[k] === mx);
  return w.length === 1 ? w[0] : null;
}

G["soc.voting"] = {
  lesson: "When voters **rank** candidates, different counting methods can pick different winners.\n\n**Plurality**: the candidate with the most first-place votes wins, even without a majority. **Majority** means more than half of all votes.\n\n**Borda count**: with n candidates, a voter's 1st choice gets n − 1 points, 2nd gets n − 2, and so on down to 0; the most points wins.\n\n**Instant runoff (ranked-choice)**: if nobody has a majority of first-place votes, eliminate the candidate with the fewest, move those ballots to their next surviving choice, and repeat.\n\nA **Condorcet winner** beats every other candidate head-to-head (preferred by more voters in each one-on-one comparison).",
  gen(r, level) {
    const method = L(level, ["plurality", "majority", "borda", "irv", "condorcet"]);
    for (let t = 0; t < 2000; t++) {
      const nc = method === "plurality" || method === "majority" ? 3 : r.chance(0.5) ? 3 : 4;
      const cands = CANDS.slice(0, nc);
      const nb = r.int(3, nc === 3 ? 4 : 5);
      const profile = [];
      const seen = new Set();
      while (profile.length < nb) {
        const rank = r.shuffle(cands.slice());
        const k = rank.join(">");
        if (seen.has(k)) continue;
        seen.add(k);
        profile.push({ n: r.int(2, 30), rank });
      }
      const total = profile.reduce((s, b) => s + b.n, 0);
      const table = { type: "table", head: ["Number of voters", ...cands.map((_, i) => `${i + 1}${["st", "nd", "rd", "th"][i]} choice`)], rows: profile.map((b) => [b.n, ...b.rank]) };
      const base = { visual: table, keypad: "choice" };
      if (method === "plurality" || method === "majority") {
        const { t: tl, winner } = plurality(profile, cands);
        if (!winner) continue;
        if (method === "plurality") {
          return { ...base, q: "The table shows how voters ranked the candidates. Who wins by **plurality** (most first-place votes)?", a: { kind: "choice", index: cands.indexOf(winner) }, choices: cands.slice(),
            hints: ["Look only at the 1st-choice column.", "Add up the voters for each candidate's first-place votes."],
            steps: [...cands.map((c) => `${c}: ${tl[c]} first-place votes.`), `**${winner}** has the most.`], data: { method, profile, cands } };
        }
        const maj = tl[winner] * 2 > total;
        const choices = [`Yes, ${winner} has a majority`, `No, ${winner} has a plurality but not a majority`];
        return { ...base, q: `${winner} has the most first-place votes. Does ${winner} have a **majority** (more than half of all ${total} votes)?`, a: { kind: "choice", index: maj ? 0 : 1 }, choices,
          hints: [`Count ${winner}'s first-place votes.`, `A majority needs more than ${total} ÷ 2 = ${fmt(total / 2)}.`],
          steps: [`${winner} has ${tl[winner]} of ${total} votes.`, `${tl[winner]} is ${maj ? "more" : "not more"} than ${fmt(total / 2)}, so: **${maj ? "yes" : "no"}**.`], data: { method, profile, cands } };
      }
      if (method === "borda") {
        const { t: tl, winner } = borda(profile, cands);
        if (!winner) continue;
        return { ...base, q: `Who wins using a **Borda count** (with ${nc} candidates: 1st = ${nc - 1} points, 2nd = ${nc - 2}, ... last = 0)?`, a: { kind: "choice", index: cands.indexOf(winner) }, choices: cands.slice(),
          hints: ["For each row, give points by position and multiply by the number of voters.", "Add each candidate's points over all rows."],
          steps: [...cands.map((c) => `${c}: ${tl[c]} points.`), `**${winner}** has the most points.`], data: { method, profile, cands } };
      }
      if (method === "irv") {
        const res = irv(profile, cands);
        if (!res.winner || res.rounds.length < 2) continue;
        return { ...base, q: "Who wins by **instant-runoff** (ranked-choice) voting?", a: { kind: "choice", index: cands.indexOf(res.winner) }, choices: cands.slice(),
          hints: [`Count first-place votes. A winner needs more than ${fmt(total / 2)}.`, "If no one has a majority, remove the last-place candidate and move those ballots to their next choice."],
          steps: [...res.rounds.map((rd, i) => `Round ${i + 1}: ${Object.entries(rd).map(([c, v]) => `${c} ${v}`).join(", ")}.`), `**${res.winner}** wins with a majority.`], data: { method, profile, cands } };
      }
      const cw = condorcet(profile, cands);
      if (!cw) continue;
      return { ...base, q: "Which candidate is the **Condorcet winner** (beats every other candidate head-to-head)?", a: { kind: "choice", index: cands.indexOf(cw) }, choices: cands.slice(),
        hints: ["For each pair of candidates, count the voters who rank one above the other.", "The Condorcet winner wins every one of its pairs."],
        steps: [...cands.filter((c) => c !== cw).map((d) => { const s = profile.reduce((acc, b) => acc + (b.rank.indexOf(cw) < b.rank.indexOf(d) ? b.n : 0), 0); return `${cw} vs ${d}: ${s} to ${total - s}.`; }), `**${cw}** wins every head-to-head matchup.`],
        data: { method, profile, cands } };
    }
    throw new Error("voting: no profile");
  },
};

export const GENERATORS = G;
export { NAMES };
